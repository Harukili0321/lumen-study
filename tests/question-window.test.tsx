/**
 * The question window (components/question-window-context.tsx,
 * question-window.tsx) and the reference chips that open it
 * (transcript-ref-chip.tsx): a `[words](#question-N)` link, in the teacher's
 * text or in a question's own text, opens that answered question's card in
 * a floating window. Mounted with a DOM (linkedom) so clicks run.
 */

import React, { act } from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { parseHTML } from "linkedom";
import { projectView, type LhMessage } from "../src/core/index.ts";
import { buildAnswer, normalizeOptions, resolveCorrect, type QuestionData } from "../src/core/question-core.ts";
import { ToolContentResponse } from "../components/ai-elements/message.tsx";
import { QUESTION_WINDOW_HEIGHT, QUESTION_WINDOW_WIDTH, QuestionWindowContext, defaultQuestionWindowFrame, type QuestionWindowApi } from "../components/question-window-context.tsx";
import { QuestionWindow } from "../components/question-window.tsx";
import { FloatWindow, FloatWindowLayer } from "../components/float-window.tsx";
import { TranscriptRefsProvider, TranscriptText, questionWindowItems, resolveTranscriptRefs } from "../components/transcript-refs.tsx";
import { AnsweredCard } from "../components/answered-card.tsx";

const dom = parseHTML("<html><body></body></html>");
Object.assign(dom.window, { innerWidth: 1200, innerHeight: 800 });
Object.assign(globalThis, {
	window: dom.window, document: dom.document, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
	IS_REACT_ACT_ENVIRONMENT: true,
	getComputedStyle: () => ({ paddingLeft: "0px", paddingRight: "0px", borderLeftWidth: "0px", borderRightWidth: "0px", overflowX: "visible", overflowY: "visible", width: "", getPropertyValue: () => "" }),
	ResizeObserver: class { observe() {} disconnect() {} },
	IntersectionObserver: class { observe() {} disconnect() {} },
	requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0),
	cancelAnimationFrame: (id: number) => clearTimeout(id),
});

const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };
const assistantCall = (id: string, call: { id: string; name: string; arguments: unknown }) => ({
	id, role: "assistant", content: [{ type: "toolCall", ...call }], api: "x", provider: "x", model: "x", usage, stopReason: "toolUse", timestamp: 1,
}) as unknown as LhMessage;
const toolResult = (toolCallId: string, toolName: string, details: unknown) => ({
	id: `r_${toolCallId}`, role: "toolResult", toolCallId, toolName, content: [{ type: "text", text: "ok" }], details, isError: false, timestamp: 1,
}) as unknown as LhMessage;

function quiz(id: string, question: string, explanation: string) {
	const input = { question, options: [{ label: "Yes" }, { label: "No" }], correctAnswer: "Yes", explanation };
	const options = normalizeOptions(input.options);
	const data: QuestionData = {
		id, kind: "quiz", mode: "single-select", question, options,
		correctIndices: resolveCorrect(input.correctAnswer, options).indices, explanation,
		createdAt: new Date(0).toISOString(),
	};
	return { input, answer: buildAnswer(data, { values: ["Yes"] }) };
}
const first = quiz("q1", "Is the first question first?", "It is.");
const second = quiz("q2", "Is the second question second?", "As in [the first question](#question-1), yes.");
const third = quiz("q3", "Is the third question third?", "See [a missing one](#question-9).");
const record: LhMessage[] = [first, second, third].flatMap((q, i) => [
	assistantCall(`a${i + 1}`, { id: `q${i + 1}`, name: "quiz", arguments: q.input }),
	toolResult(`q${i + 1}`, "quiz", q.answer),
]);
const view = projectView(record);

describe("the question window's items and frame", () => {
	it("lists the answered questions in order, named by their reference labels", () => {
		const items = questionWindowItems(resolveTranscriptRefs(record, view));
		assert.deepEqual(items.map((item) => [item.label, item.number, item.part.toolCallId]), [
			["question-1", "1", "q1"], ["question-2", "2", "q2"], ["question-3", "3", "q3"],
		]);
	});

	it("first opens in the middle of the app window, and stays on screen", () => {
		assert.deepEqual(defaultQuestionWindowFrame({ width: 1200, height: 800 }), { x: 360, y: 140, width: QUESTION_WINDOW_WIDTH, height: QUESTION_WINDOW_HEIGHT });
		const small = defaultQuestionWindowFrame({ width: 400, height: 300 });
		assert.ok(small.x >= 8 && small.x + small.width <= 392 && small.y >= 8 && small.y + small.height <= 292);
	});
});

describe("the question window, drawn", () => {
	const items = questionWindowItems(resolveTranscriptRefs(record, view));
	const apiFor = (current: QuestionWindowApi["current"]): QuestionWindowApi => ({
		items, current, itemOf: (label) => items.find((item) => item.label === label), show() {}, toggle() {}, close() {},
	});
	const draw = (current: QuestionWindowApi["current"]) => renderToStaticMarkup(
		<QuestionWindowContext.Provider value={apiFor(current)}><QuestionWindow /></QuestionWindowContext.Provider>,
	);

	it("renders nothing while closed, or outside a session", () => {
		assert.equal(draw(null), "");
		assert.equal(renderToStaticMarkup(<QuestionWindow />), "");
	});

	it("names the question, its place among the answered ones, and shows its card", () => {
		const html = draw(items[1]!);
		assert.match(html, /data-testid="question-window"[^>]*data-ref-label="question-2"/);
		assert.match(html, /aria-label="Question window: Question 2"/);
		assert.match(html, /data-testid="question-window-name"[^>]*>Question 2</);
		assert.match(html, /data-testid="question-window-position"[^>]*>2 \/ 3</);
		assert.doesNotMatch(html, /data-testid="question-window-(previous|next)"[^>]*disabled=""/);
		assert.match(html, /data-testid="question-window-body".*Is the second question second\?/);
	});

	it("disables stepping past either end", () => {
		assert.match(draw(items[0]!), /data-testid="question-window-previous"[^>]*disabled=""/);
		assert.match(draw(items[2]!), /data-testid="question-window-next"[^>]*disabled=""/);
	});
});

describe("question content", () => {
	it("draws a reference link as a chip inside a session, and as plain words outside", () => {
		const text = "As in [the first question](#question-1) and [the docs](https://example.com).";
		const inSession = renderToStaticMarkup(
			<TranscriptRefsProvider record={record} view={view}><ToolContentResponse>{text}</ToolContentResponse></TranscriptRefsProvider>,
		);
		assert.match(inSession, /role="button"[^>]*data-testid="transcript-ref-chip"[^>]*data-ref-label="question-1"[^>]*aria-expanded="false"[^>]*title="Show this question in the question window"/);
		assert.match(inSession, /data-streamdown="link"[^>]*>the docs</, "other links stay Streamdown's");
		const outside = renderToStaticMarkup(<ToolContentResponse>{text}</ToolContentResponse>);
		assert.doesNotMatch(outside, /transcript-ref-chip|question-1/);
		assert.match(outside, /the first question/);
	});

	it("shows an unknown label's words only", () => {
		const html = renderToStaticMarkup(
			<TranscriptRefsProvider record={record} view={view}><ToolContentResponse>{"See [a missing one](#question-9)."}</ToolContentResponse></TranscriptRefsProvider>,
		);
		assert.doesNotMatch(html, /transcript-ref-chip|href=/);
		assert.match(html, /a missing one/);
	});
});

describe("two floating windows", () => {
	const shell = (testId: string) => (
		<FloatWindow testId={testId} label={testId} frameKey={`test:${testId}`} defaultFrame={() => ({ x: 10, y: 10, width: 300, height: 200 })}
			onClose={() => {}} closeLabel="Close" closeTitle="Close" heading={<span>{testId}</span>}>
			<button type="button" data-testid={`${testId}-inside`}>inside</button>
		</FloatWindow>
	);

	it("puts the one opened, clicked or focused last in front, inside one layer", async () => {
		const host = document.createElement("div");
		document.body.appendChild(host);
		const root = createRoot(host);
		try {
			await act(async () => { root.render(<FloatWindowLayer>{shell("first")}</FloatWindowLayer>); });
			await act(async () => { root.render(<FloatWindowLayer>{shell("first")}{shell("second")}</FloatWindowLayer>); });
			const front = () => [...host.querySelectorAll("[data-front]")].map((el) => el.getAttribute("data-testid"));
			const z = (testId: string) => (host.querySelector(`[data-testid="${testId}"]`) as HTMLElement).style.zIndex;
			assert.deepEqual(front(), ["second"], "the window opened last");
			await act(async () => { host.querySelector('[data-testid="first-inside"]')!.dispatchEvent(new dom.window.Event("pointerdown", { bubbles: true })); });
			assert.deepEqual(front(), ["first"], "a click anywhere in a window raises it");
			assert.deepEqual([z("first"), z("second")], ["51", "50"]);
			await act(async () => { host.querySelector('[data-testid="second-inside"]')!.dispatchEvent(new dom.window.Event("focusin", { bubbles: true })); });
			assert.deepEqual(front(), ["second"], "so does focus moving into it");
			assert.equal((host.querySelector('[data-testid="float-window-layer"]') as HTMLElement).style.zIndex, "50", "the layer keeps one place on the page");
		} finally {
			await act(async () => { root.unmount(); });
			host.remove();
		}
	});
});

describe("opening the question window", () => {
	let root: Root | undefined, host: HTMLElement | undefined;
	async function mount(node: React.ReactNode) {
		host = document.createElement("div");
		document.body.appendChild(host);
		root = createRoot(host);
		await act(async () => { root!.render(<TranscriptRefsProvider record={record} view={view}>{node}<QuestionWindow /></TranscriptRefsProvider>); });
		return host;
	}
	afterEach(async () => {
		await act(async () => { root?.unmount(); });
		root = undefined; host?.remove(); host = undefined;
	});
	const click = async (element: Element | null | undefined) => {
		assert.ok(element, "the element to click exists");
		await act(async () => { element.dispatchEvent(new dom.window.Event("click", { bubbles: true, cancelable: true })); });
	};
	const chip = (root: ParentNode, label: string) => root.querySelector(`[data-testid="transcript-ref-chip"][data-ref-label="${label}"]`);
	const shown = () => host!.querySelector('[data-testid="question-window"]');

	it("opens from the teacher's text, with no copy under the passage; a second click closes it", async () => {
		const page = await mount(<TranscriptText>{"Back to [the second question](#question-2)."}</TranscriptText>);
		assert.equal(shown(), null);
		await click(chip(page, "question-2"));
		assert.equal(shown()?.getAttribute("data-ref-label"), "question-2");
		assert.equal(chip(page, "question-2")?.getAttribute("aria-expanded"), "true");
		assert.equal(chip(page, "question-2")?.getAttribute("title"), "Close the question window");
		assert.equal(page.querySelector('[data-testid="transcript-ref-copy"]'), null);
		await click(chip(page, "question-2"));
		assert.equal(shown(), null);
	});

	it("steps through the answered questions and closes from its title bar", async () => {
		const page = await mount(<TranscriptText>{"Back to [the second question](#question-2)."}</TranscriptText>);
		await click(chip(page, "question-2"));
		await click(page.querySelector('[data-testid="question-window-next"]'));
		assert.equal(shown()?.getAttribute("data-ref-label"), "question-3");
		assert.equal(page.querySelector('[data-testid="question-window-position"]')?.textContent, "3 / 3");
		assert.equal(chip(page, "question-2")?.getAttribute("aria-expanded"), "false", "the chip follows what the window shows");
		await click(page.querySelector('[data-testid="question-window-previous"]'));
		await click(page.querySelector('[data-testid="question-window-previous"]'));
		assert.equal(shown()?.getAttribute("data-ref-label"), "question-1");
		await click(page.querySelector('[data-testid="question-window-close"]'));
		assert.equal(shown(), null);
	});

	it("opens from an answered card's explanation, and from the card inside the window", async () => {
		const page = await mount(<AnsweredCard answer={third.answer} input={third.input} toolCallId="q3" />);
		const why = (root: ParentNode) => root.querySelector('[data-testid="tucked-explanation"] button');
		if (why(page)?.getAttribute("aria-expanded") !== "true") await click(why(page));
		assert.equal(chip(page, "question-9"), null, "an unknown label is words only");
		assert.match(page.querySelector('[data-testid="tucked-explanation"]')!.textContent!, /a missing one/);

		await act(async () => { root!.render(<TranscriptRefsProvider record={record} view={view}><AnsweredCard answer={second.answer} input={second.input} toolCallId="q2" /><QuestionWindow /></TranscriptRefsProvider>); });
		if (why(page)?.getAttribute("aria-expanded") !== "true") await click(why(page));
		await click(chip(page, "question-1"));
		assert.equal(shown()?.getAttribute("data-ref-label"), "question-1");
		assert.match(shown()!.textContent!, /Is the first question first\?/);
	});

	it("a chip inside a button opens the window without pressing the button", async () => {
		let pressed = 0;
		const page = await mount(<button type="button" onClick={() => { pressed++; }}><ToolContentResponse>{"[the first question](#question-1)"}</ToolContentResponse></button>);
		await click(chip(page, "question-1"));
		assert.equal(shown()?.getAttribute("data-ref-label"), "question-1");
		assert.equal(pressed, 0);
	});
});
