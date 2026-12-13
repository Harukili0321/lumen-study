import React, { act } from "react";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { collectCitations, type LhMessage, type SideChatThread } from "../src/core/index.ts";
import { ServerEventsProvider, type NotifySource } from "../components/server-events.tsx";
import { newForkKey, useForks } from "../components/use-forks.ts";

const messages: LhMessage[] = [
	{ ...fauxAssistantMessage([fauxToolCall("read", { path: "synthetic.md" }, { id: "read" })], { stopReason: "toolUse" }), id: "work" },
	{ id: "read_result", role: "toolResult", toolCallId: "read", toolName: "read", content: [{ type: "text", text: "Synthetic" }], isError: false, timestamp: 1 },
	{ ...fauxAssistantMessage("Quoted actual prose."), id: "lesson" },
];
const forkOf = (id: string, text: string): SideChatThread => ({ id, anchor: { messageId: "work", partId: "work-t0", blockIndex: 0, blockText: "Segment" }, open: true,
	createdAt: "2026-12-11T00:00:00Z", messages: [{ id: `ask_${id}`, role: "user", text, at: "2026-12-11T00:00:00Z" }] });

async function harness(fetcher: typeof fetch) {
	const { document, window } = parseHTML("<html><body><div id='root'></div></body></html>");
	const callbacks = new Map<string, (raw: string) => void>();
	const source: NotifySource = { close() {}, onOpen() {}, onEvent(name, cb) { callbacks.set(name, cb); } };
	const previous = new Map<string, PropertyDescriptor | undefined>();
	for (const [key, value] of Object.entries({ React, document, window, fetch: fetcher, IS_REACT_ACT_ENVIRONMENT: true })) {
		previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
		Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
	}
	const state: { forks?: ReturnType<typeof useForks> } = {};
	function Harness() { state.forks = useForks("chat_test", messages); return null; }
	const { createRoot } = await import("react-dom/client");
	const root = createRoot(document.getElementById("root")!);
	await act(async () => root.render(<ServerEventsProvider connect={() => source}><Harness /></ServerEventsProvider>));
	return {
		forks: () => state.forks!, callbacks,
		async dispose() {
			await act(async () => root.unmount());
			for (const [key, descriptor] of previous) {
				if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key);
			}
		},
	};
}

function ndjson() {
	let writer!: ReadableStreamDefaultController<Uint8Array>;
	const stream = new ReadableStream<Uint8Array>({ start(controller) { writer = controller; } });
	return { stream, frame: (value: unknown) => writer.enqueue(new TextEncoder().encode(`${JSON.stringify(value)}\n`)), close: () => writer.close() };
}

test("each question is its own fork: two at once under one segment, each on its own stream", async () => {
	const posts: Record<string, unknown>[] = [];
	const streams = [ndjson(), ndjson()];
	const h = await harness(async (_url, options) => {
		if (options?.method === "POST") { posts.push(JSON.parse(String(options.body))); return new Response(streams[posts.length - 1]!.stream); }
		return Response.json({ threads: [], answering: {} });
	});
	try {
		await act(async () => { assert.equal(await h.forks().ask({ segmentId: "work", passage: { text: "Quoted actual prose.", sourceMessageId: "lesson", selector: { start: 0, end: 20, prefix: "", suffix: "" } } }, "First?"), true); });
		await act(async () => { assert.equal(await h.forks().ask({ segmentId: "work" }, "Second?"), true); });
		assert.equal(posts.length, 2);
		for (const post of posts) {
			assert.equal(post.threadId, undefined, "a new fork names no thread: the server opens one");
			assert.equal((post.anchor as { messageId: string }).messageId, "work");
		}
		assert.notEqual(posts[0]!.requestId, posts[1]!.requestId);
		const citation = collectCitations((posts[0]!.quoteCitations as string[])[0]!)[0]!.citation;
		assert.equal(citation.messageId, "lesson", "the quote keeps its actual native source");
		const [a, b] = [forkOf("side_a_00000001", "First?"), forkOf("side_b_00000002", "Second?")];
		await act(async () => { streams[0]!.frame({ type: "thread", thread: a }); streams[1]!.frame({ type: "thread", thread: b }); });
		await act(async () => { streams[0]!.frame({ type: "text", text: "Answer A" }); streams[1]!.frame({ type: "text", text: "Answer B" }); });
		assert.deepEqual(h.forks().threads.map((thread) => thread.id), [a.id, b.id]);
		assert.equal(h.forks().live[a.id]!.text, "Answer A");
		assert.equal(h.forks().live[b.id]!.text, "Answer B");
		const doneA = { ...a, messages: [...a.messages, { id: "reply_a", role: "assistant" as const, text: "Answer A", at: "" }] };
		await act(async () => { streams[0]!.frame({ type: "done", thread: doneA }); streams[0]!.close(); });
		assert.equal(h.forks().live[a.id]!.answering, false);
		assert.equal(h.forks().live[b.id]!.answering, true, "the other fork still answers");
		await act(async () => { streams[1]!.frame({ type: "done", thread: b }); streams[1]!.close(); });
	} finally { await h.dispose(); }
});

test("a delayed GET cannot rewind a newer streamed tail", async () => {
	const stream = ndjson();
	let getCount = 0;
	let release!: (response: Response) => void;
	const delayed = new Promise<Response>((resolve) => { release = resolve; });
	const h = await harness(async (_url, options) => {
		if (options?.method === "POST") return new Response(stream.stream);
		return ++getCount === 1 ? Response.json({ threads: [], answering: {} }) : delayed;
	});
	try {
		const thread = forkOf("side_c_00000003", "Clarify");
		await act(async () => { await h.forks().ask({ segmentId: "work" }, "Clarify"); });
		await act(async () => { stream.frame({ type: "thread", thread }); stream.frame({ type: "text", text: "Older partial" }); });
		await act(async () => h.callbacks.get("side-chats-changed")!(JSON.stringify({ chatId: "chat_test" })));
		assert.equal(getCount, 2);
		await act(async () => stream.frame({ type: "text", text: "New streamed tail" }));
		await act(async () => release(Response.json({ threads: [thread], answering: { [thread.id]: "Older partial" } })));
		assert.equal(h.forks().live[thread.id]!.text, "New streamed tail");
		assert.equal(h.forks().live[thread.id]!.answering, true);
		await act(async () => { stream.frame({ type: "done", thread }); stream.close(); });
	} finally { await h.dispose(); }
});

test("a new fork that fails comes back as the open box under its segment, holding the question and the error", async () => {
	const h = await harness(async (_url, options) => options?.method === "POST"
		? Response.json({ error: "The side conversation is busy" }, { status: 409 })
		: Response.json({ threads: [], answering: {} }));
	try {
		const passage = { text: "Quoted actual prose.", sourceMessageId: "lesson" };
		await act(async () => { assert.equal(await h.forks().ask({ segmentId: "work", passage }, "Why?"), false); });
		assert.deepEqual(h.forks().draft, { segmentId: "work", passage });
		assert.equal(h.forks().draftError, "The side conversation is busy");
		assert.equal(h.forks().draftFor(newForkKey("work")), "Why?");
	} finally { await h.dispose(); }
});

test("folding is saved with the thread", async () => {
	const patches: { url: string; body: unknown }[] = [];
	const thread = { ...forkOf("side_d_00000004", "Folded?"), open: true };
	const h = await harness(async (url, options) => {
		if (options?.method === "PATCH") { patches.push({ url: String(url), body: JSON.parse(String(options.body)) }); return Response.json({ ok: true }); }
		return Response.json({ threads: [thread], answering: {} });
	});
	try {
		await act(async () => {});
		await act(async () => h.forks().setOpen(thread.id, false));
		assert.equal(h.forks().threads[0]!.open, false);
		assert.deepEqual(patches, [{ url: `/api/chats/chat_test/side-chats/${thread.id}`, body: { open: false } }]);
	} finally { await h.dispose(); }
});

test("a PDF pin's first question sends the pin under its own thread id, and follow-ups go by that id", async () => {
	const posts: Record<string, unknown>[] = [];
	const streams = [ndjson(), ndjson()];
	const h = await harness(async (_url, options) => {
		if (options?.method === "POST") { posts.push(JSON.parse(String(options.body))); return new Response(streams[posts.length - 1]!.stream); }
		return Response.json({ threads: [], answering: {} });
	});
	const pin = { threadId: "side_pdf_0123456789abcdef", path: "~/books/calc.pdf", page: 3, x: 0.25, y: 0.6,
		crop: { mimeType: "image/jpeg", data: "Q1JPUA==" }, pageImage: { mimeType: "image/jpeg", data: "UEFHRQ==" } };
	const saved: SideChatThread = { id: pin.threadId, pdfPin: { path: pin.path, page: 3, x: 0.25, y: 0.6, cropSnapshotId: "crop", pageSnapshotId: "page" }, open: true,
		createdAt: "2026-12-13T00:00:00Z", messages: [{ id: "ask_pin", role: "user", text: "What is this?", quotes: ["chain rule"], at: "2026-12-13T00:00:00Z" }] };
	try {
		await act(async () => { assert.equal(await h.forks().ask({ pin, quote: "chain rule" }, "What is this?"), true); });
		assert.deepEqual(posts[0]!.pin, pin);
		assert.equal(posts[0]!.anchor, undefined, "a pin has no segment");
		assert.equal(posts[0]!.threadId, undefined);
		assert.deepEqual(posts[0]!.quotes, ["chain rule"]);
		assert.equal(posts[0]!.quoteCitations, undefined, "selected page text is not a tutor citation");
		assert.equal(h.forks().live[pin.threadId]!.answering, true, "the card shows the answer coming before the thread lands");
		await act(async () => { streams[0]!.frame({ type: "thread", thread: saved }); streams[0]!.frame({ type: "text", text: "The chain rule." }); });
		assert.equal(h.forks().live[pin.threadId]!.text, "The chain rule.");
		const done = { ...saved, messages: [...saved.messages, { id: "reply", role: "assistant" as const, text: "The chain rule.", at: "" }] };
		await act(async () => { streams[0]!.frame({ type: "done", thread: done }); streams[0]!.close(); });
		assert.equal(h.forks().draft, null, "a pin never opens a box in the transcript");

		await act(async () => { assert.equal(await h.forks().ask({ threadId: pin.threadId }, "Which comes first?"), true); });
		assert.equal(posts[1]!.threadId, pin.threadId);
		assert.equal(posts[1]!.pin, undefined);
		assert.equal(posts[1]!.anchor, undefined);
	} finally { await h.dispose(); }
});

test("a pin's question that fails stays out of the transcript: the reason is on its thread id", async () => {
	const h = await harness(async (_url, options) => options?.method === "POST"
		? Response.json({ error: "That PDF is not part of this session" }, { status: 400 }) : Response.json({ threads: [], answering: {} }));
	const pin = { threadId: "side_pdf_fedcba9876543210", path: "~/books/other.pdf", page: 1, x: 0.5, y: 0.5,
		crop: { mimeType: "image/jpeg", data: "Q1JPUA==" }, pageImage: { mimeType: "image/jpeg", data: "UEFHRQ==" } };
	try {
		await act(async () => { assert.equal(await h.forks().ask({ pin }, "What is this?"), false); });
		assert.equal(h.forks().draft, null);
		assert.equal(h.forks().live[pin.threadId]!.error, "That PDF is not part of this session");
	} finally { await h.dispose(); }
});
