/**
 * The PDF reader (owner design 2026-12-11): the session's PDFs, the reader's
 * pure geometry, side questions pinned on a PDF spot (input, model turns,
 * delivery to the teacher, the service end to end on pi's faux provider),
 * the reader's file routes, the teacher's open_pdf tool and the entry points
 * in the transcript.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

// ── the seam, BEFORE any config-loading import ─────────────────────────────
const TMP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), "lh-pdf-reader-"));
process.env.LH_DATA_DIR = TMP_DATA;

const { chatStore } = await import("../src/store/chats.ts");
const { createSideChatService } = await import("../src/server/side-chat.ts");
const { listSessionPdfs, pdfjsAsset, readSessionPdf } = await import("../src/server/session-pdfs.ts");
const { createOpenPdfTool } = await import("../src/agent/tools/open-pdf.ts");
const core = await import("../src/core/index.ts");
const geometry = await import("../components/pdf-reader/pdf-reader-geometry.ts");
const { PdfReaderContext } = await import("../components/pdf-reader/pdf-reader-context.tsx");
const { OpenPdfCard } = await import("../components/artifacts/open-pdf-card.tsx");
const { PathText } = await import("../components/file-path-chip.tsx");
const { artifactRenderers } = await import("../components/artifacts/index.ts");
import { createFauxCore, fauxAssistantMessage, type AssistantMessage, type ToolCall, type TranscriptContext } from "@earendil-works/pi-ai";
import type { LhMessage, SideChatThread, SidePinImage, ImageSnapshot } from "../src/core/index.ts";
import type { PiEngine } from "../src/agent/models.ts";
import type { PdfReaderApi } from "../components/pdf-reader/pdf-reader-context.tsx";
import { parseHTML } from "linkedom";
import { AppLocaleProvider } from "../components/app-locale.tsx";
import { PinThreadCard, type PinThreadView } from "../components/pdf-reader/pin-thread-card.tsx";
import { pdfReaderStrings } from "../components/i18n/pdf-reader.ts";
import { sessionOutline } from "../components/session-outline-model.ts";

const {
	isOpenPdfDetails, newSidePinThread, newUserMessage, parseSideAskInput, pdfPinPlaceText, sessionPdfPaths,
	sideChatModelTurns, sideConversationEntries, SideChatInputError, SIDE_PIN_THREAD_PREFIX,
} = core;

after(() => {
	fs.rmSync(TMP_DATA, { recursive: true, force: true });
});

// ── fixtures ────────────────────────────────────────────────────────────────

const SAMPLE_PDF = path.resolve(import.meta.dirname, "fixtures", "sample-3page.pdf");
let seq = 0;
function assistant(content: AssistantMessage["content"]): LhMessage {
	const base = fauxAssistantMessage("x");
	return { ...base, content, stopReason: "stop", id: `msg_a${seq++}` } as LhMessage;
}
const text = (t: string) => ({ type: "text" as const, text: t });
const call = (id: string, name: string, args: Record<string, unknown>): ToolCall => ({ type: "toolCall", id, name, arguments: args as ToolCall["arguments"] });
const IMAGE = { mimeType: "image/jpeg" as const, data: "AAAA" };
const PIN_ID = "side_pdf_abc123_0011aabb";
function pinBody(overrides: Record<string, unknown> = {}) {
	return { threadId: PIN_ID, path: "~/books/calc.pdf", page: 3, x: 0.25, y: 0.6, pageText: "  The chain rule.  ", crop: IMAGE, pageImage: IMAGE, ...overrides };
}

// ── the session's PDFs ──────────────────────────────────────────────────────

describe("the session's PDFs", () => {
	it("collects the learner's PDF chips, open_pdf calls and questions' PDF pages, first mention first", () => {
		const messages = [
			newUserMessage("Read `~/books/calc.pdf` and `~/notes.txt`, please."),
			assistant([text("Here."), call("o1", "open_pdf", { path: "~/books/linear.pdf", page: 2 })]),
			assistant([call("q1", "quiz", { attachments: [{ pdf: { path: "~/books/calc.pdf", page: 4 } }, { pdf: { path: "D:/scans/hw.pdf", page: 1 } }] })]),
			newUserMessage("And `~/books/linear.pdf` again"),
		];
		assert.deepEqual(sessionPdfPaths(messages), ["~/books/calc.pdf", "~/books/linear.pdf", "D:/scans/hw.pdf"]);
		assert.deepEqual(sessionPdfPaths([newUserMessage("~/books/calc.pdf without backticks")]), [], "only chips count");
	});

	it("recognizes an open_pdf result", () => {
		assert.equal(isOpenPdfDetails({ path: "~/a.pdf", page: 2, pageCount: 9 }), true);
		assert.equal(isOpenPdfDetails({ path: "~/a.pdf", page: 0, pageCount: 9 }), false);
		assert.equal(isOpenPdfDetails({ path: "~/a.pdf" }), false);
		assert.equal(isOpenPdfDetails(null), false);
	});
});

// ── the reader's geometry ───────────────────────────────────────────────────

describe("the reader's geometry", () => {
	it("keeps the split's width between its minimum and the conversation's share", () => {
		assert.equal(geometry.clampReaderWidth(1000, 1200), 1200 - geometry.PDF_READER_MIN_CONVERSATION);
		assert.equal(geometry.clampReaderWidth(100, 1200), geometry.PDF_READER_MIN_WIDTH);
		assert.equal(geometry.clampReaderWidth(500, 500), geometry.PDF_READER_MIN_WIDTH, "a narrow row still shows the reader");
		assert.equal(geometry.clampReaderWidth(Number.NaN, 2000), geometry.PDF_READER_DEFAULT_WIDTH);
		assert.equal(geometry.parseReaderWidth("600"), 600);
		assert.equal(geometry.parseReaderWidth("wide"), null);
		assert.equal(geometry.parseReaderWidth(null), null);
	});

	it("remembers pages per session, dropping anything that is not a page", () => {
		assert.equal(geometry.pdfPagesKey("chat_1"), "lh:pdf-reader-pages:chat_1");
		assert.deepEqual(geometry.parsePdfPages('{"a.pdf":3,"b.pdf":0,"c.pdf":"x","d.pdf":2.5}'), { "a.pdf": 3 });
		assert.deepEqual(geometry.parsePdfPages("not json"), {});
		assert.deepEqual(geometry.parsePdfPages("[1,2]"), {});
		assert.deepEqual(geometry.parsePdfPages(null), {});
	});

	it("steps the zoom and stops at the ends", () => {
		assert.equal(geometry.stepZoom(1, 1), 1.25);
		assert.equal(geometry.stepZoom(1, -1), 0.8);
		assert.equal(geometry.stepZoom(3, 1), 3);
		assert.equal(geometry.stepZoom(0.5, -1), 0.5);
		assert.equal(geometry.stepZoom(1.1, -1), 1);
	});

	it("reads the current page at a line 30% down the view, else the nearest page", () => {
		const pages = [{ top: 0, height: 100 }, { top: 112, height: 100 }, { top: 224, height: 100 }];
		assert.equal(geometry.currentPageAt(pages, 0, 100), 1);
		assert.equal(geometry.currentPageAt(pages, 100, 100), 2);
		assert.equal(geometry.currentPageAt(pages, 77, 100), 2, "in the gap: the nearer page");
		assert.equal(geometry.currentPageAt(pages, 900, 100), 3);
		assert.equal(geometry.currentPageAt([], 0, 100), 1);
	});

	it("clamps a typed page number to the document", () => {
		assert.equal(geometry.parsePageInput(" 7 ", 5), 5);
		assert.equal(geometry.parsePageInput("0", 5), 1);
		assert.equal(geometry.parsePageInput("two", 5), null);
		assert.equal(geometry.parsePageInput("3", 0), null);
	});

	it("cuts the close-up around the spot, inside the page, with the spot's place in it", () => {
		const middle = geometry.pinCropBox(0.5, 0.5, 1.414);
		assert.equal(middle.width, 0.5);
		assert.ok(Math.abs(middle.height - 0.3 / 1.414) < 1e-9);
		assert.equal(middle.left, 0.25);
		assert.ok(Math.abs(middle.dotX - 0.5) < 1e-9 && Math.abs(middle.dotY - 0.5) < 1e-9);
		const corner = geometry.pinCropBox(0, 0, 1.414);
		assert.deepEqual([corner.left, corner.top, corner.dotX, corner.dotY], [0, 0, 0, 0]);
		const far = geometry.pinCropBox(1, 1, 1.414);
		assert.equal(far.left, 0.5);
		assert.ok(Math.abs(far.top + far.height - 1) < 1e-9);
		assert.ok(Math.abs(far.dotX - 1) < 1e-9 && Math.abs(far.dotY - 1) < 1e-9);
	});

	it("names a new pin's thread so the server takes it as a pin", () => {
		const id = geometry.newPinThreadId(() => "abcd1234");
		assert.match(id, /^side_pdf_[0-9a-z]+_abcd1234$/);
		assert.ok(id.startsWith(SIDE_PIN_THREAD_PREFIX));
		assert.equal(parseSideAskInput({ pin: pinBody({ threadId: id }), text: "?" }).pin?.threadId, id);
	});

	it("a page out of reach gives back its bitmap and its text layer, and keeps its box and pins", () => {
		const { document } = parseHTML(`<html><body><div data-pdf-page="4" style="width:600px;height:800px">
			<canvas width="1200" height="1600"></canvas><div class="textLayer"><span>The chain rule.</span><span>dy/dx</span></div>
			<button data-pdf-pin="side_pdf_a_b">1</button></div></body></html>`);
		const canvas = document.querySelector("canvas") as unknown as HTMLCanvasElement;
		const layer = document.querySelector(".textLayer")!;
		geometry.releasePageSurface(canvas, layer);
		assert.deepEqual([Number(canvas.width), Number(canvas.height)], [0, 0], "a canvas of no size holds no bitmap");
		assert.equal(layer.childNodes.length, 0);
		assert.ok(document.querySelector("[data-pdf-pin]"), "the pin stays");
		assert.match(document.querySelector("[data-pdf-page]")!.getAttribute("style")!, /height:800px/, "the box keeps the page's place in the scroll");
		assert.doesNotThrow(() => geometry.releasePageSurface(null, null), "before the page has mounted");
	});
});

// ── pinned side questions: input, turns, delivery ───────────────────────────

describe("pinned side questions", () => {
	it("parses a new pin: its place, trimmed page text and both images", () => {
		const input = parseSideAskInput({ pin: pinBody(), text: "What is this?", quotes: ["the chain rule"] });
		assert.equal(input.text, "What is this?");
		assert.deepEqual(input.quotes, ["the chain rule"]);
		assert.deepEqual(input.pin, { threadId: PIN_ID, path: "~/books/calc.pdf", page: 3, x: 0.25, y: 0.6, pageText: "The chain rule.", crop: IMAGE, pageImage: IMAGE });
		assert.equal(input.anchor, undefined);
	});

	it("rejects a malformed pin", () => {
		const anchor = { messageId: "m1", partId: "m1-t0", blockIndex: 0, blockText: "x" };
		for (const bad of [
			{ pin: pinBody(), anchor, text: "?" },
			{ pin: pinBody({ threadId: "side_abc" }), text: "?" },
			{ pin: pinBody({ x: 1.2 }), text: "?" },
			{ pin: pinBody({ y: -0.1 }), text: "?" },
			{ pin: pinBody({ page: 0 }), text: "?" },
			{ pin: pinBody({ path: " " }), text: "?" },
			{ pin: pinBody({ crop: { mimeType: "image/gif", data: "AAAA" } }), text: "?" },
			{ pin: pinBody({ pageImage: { mimeType: "image/png", data: "not base64!" } }), text: "?" },
			{ pin: pinBody(), text: "?", quoteCitations: ["x"] },
		]) {
			assert.throws(() => parseSideAskInput(bad), SideChatInputError, JSON.stringify(bad).slice(0, 80));
		}
	});

	it("says where a pin is in words", () => {
		assert.equal(pdfPinPlaceText({ path: "~/books/calc.pdf", page: 3, x: 0.25, y: 0.604 }),
			`Pinned on the learner's PDF "~/books/calc.pdf", page 3, about 25% from the left and 60% from the top.`);
	});

	const pin = { path: "~/books/calc.pdf", page: 3, x: 0.25, y: 0.6, cropSnapshotId: "c".repeat(64), pageSnapshotId: "p".repeat(64), pageText: "The chain rule." };
	function pinThread(): SideChatThread {
		const thread = newSidePinThread(PIN_ID, pin, "2026-12-11T00:00:00.000Z");
		thread.messages.push({ id: "msg_q1", role: "user", text: "What is this?", quotes: ["chain rule"], at: "2026-12-11T00:00:01.000Z" });
		return thread;
	}

	it("opens the side model's first turn with the spot, the page text and the two images", () => {
		const images: ImageSnapshot[] = [{ mimeType: "image/jpeg", data: "AAAA", width: 10, height: 10 }, { mimeType: "image/jpeg", data: "BBBB", width: 10, height: 14 }];
		const [first] = sideChatModelTurns(pinThread(), "LESSON-DOC", images);
		assert.equal(first!.role, "user");
		assert.match(first!.text, /<lesson>\nLESSON-DOC\n<\/lesson>/);
		assert.match(first!.text, /page 3, about 25% from the left and 60% from the top/);
		assert.match(first!.text, /a red dot marks the exact place/);
		assert.match(first!.text, /<page_text>\nThe chain rule.\n<\/page_text>/);
		assert.match(first!.text, /The learner selected this text on the page:/);
		assert.match(first!.text, /Side question: What is this\?$/);
		assert.deepEqual(first!.images, images);
		assert.doesNotMatch(first!.text, /<passage>/);

		const [textOnly] = sideChatModelTurns(pinThread(), "LESSON-DOC");
		assert.equal(textOnly!.images, undefined);
		assert.match(textOnly!.text, /could not be shown to you/);
	});

	it("tells the teacher where the pin is with its first question", () => {
		const thread = pinThread();
		thread.messages.push({ id: "msg_a1", role: "assistant", text: "It is the chain rule.", at: "2026-12-11T00:00:02.000Z" });
		const entries = sideConversationEntries({ messages: [newUserMessage("teach me")], sideChats: [thread] });
		const delivered = JSON.stringify(entries.map((entry) => entry.content));
		assert.match(delivered, /Pinned on the learner's PDF \\"~\/books\/calc.pdf\\", page 3/);
		assert.equal(delivered.split("Pinned on the learner's PDF").length - 1, 1, "once, with the first question");
		assert.match(delivered, /Text the learner selected on the page/);
	});
});

// ── the service, end to end on the faux provider ────────────────────────────

interface Ndjson { type: string; error?: string; thread?: SideChatThread }
async function readAll(res: Response): Promise<Ndjson[]> {
	return (await res.text()).split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line) as Ndjson);
}

function setup({ seesImages = true }: { seesImages?: boolean } = {}) {
	const faux = createFauxCore({});
	const model = faux.getModel();
	const engine: PiEngine = { model: seesImages ? model : { ...model, input: ["text"] }, streamFn: faux.streamSimple };
	const contexts: TranscriptContext[] = [];
	const stored: string[] = [];
	const service = createSideChatService({
		chatStore,
		engineFor: async () => engine,
		instructions: () => "SIDE-INSTRUCTIONS",
		pinImage: async (image: SidePinImage) => {
			stored.push(image.data);
			return { snapshotId: createHash("sha256").update(Buffer.from(image.data, "base64")).digest("hex"), mimeType: image.mimeType as "image/jpeg", data: image.data, width: 40, height: 30 };
		},
	});
	const chat = chatStore.createChat("pdf");
	chatStore.saveMessages(chat.id, [newUserMessage("Teach me from `~/books/calc.pdf`"), assistant([text("Let us start.")])]);
	const answer = (reply: string) => faux.appendResponses([(context) => { contexts.push(context); return fauxAssistantMessage(reply); }]);
	return { service, chatId: chat.id, answer, contexts, stored };
}

const imageCount = (context: TranscriptContext) => (JSON.stringify(context.messages).match(/"type":"image"/g) ?? []).length;

describe("pinned side questions, end to end", () => {
	it("saves the pin's thread with its snapshots and shows the model both images", async () => {
		const { service, chatId, answer, contexts, stored } = setup();
		answer("That is the chain rule.");
		const pinInput = { ...pinBody({ crop: { mimeType: "image/jpeg", data: "Q1JPUA==" }, pageImage: { mimeType: "image/jpeg", data: "UEFHRQ==" } }) };
		const lines = await readAll(await service.ask(chatId, parseSideAskInput({ pin: pinInput, text: "What is this?" })));
		assert.equal(lines.at(-1)!.type, "done", JSON.stringify(lines.at(-1)));
		const record = chatStore.getChat(chatId)!;
		const thread = record.sideChats!.find((entry) => entry.id === PIN_ID)!;
		assert.equal(thread.anchor, undefined);
		assert.deepEqual({ ...thread.pdfPin, cropSnapshotId: undefined, pageSnapshotId: undefined },
			{ path: "~/books/calc.pdf", page: 3, x: 0.25, y: 0.6, pageText: "The chain rule.", cropSnapshotId: undefined, pageSnapshotId: undefined });
		assert.deepEqual(stored, ["Q1JPUA==", "UEFHRQ=="]);
		assert.equal(record.imageSnapshots?.[thread.pdfPin!.cropSnapshotId]?.data, "Q1JPUA==");
		assert.equal(record.imageSnapshots?.[thread.pdfPin!.pageSnapshotId]?.data, "UEFHRQ==");
		assert.equal(imageCount(contexts[0]!), 2);
		assert.equal(thread.messages.at(-1)!.imagesOmitted, undefined);

		// A follow-up continues the same thread by id: no new images are stored.
		answer("Yes, the outer function first.");
		const more = await readAll(await service.ask(chatId, parseSideAskInput({ threadId: PIN_ID, text: "Which comes first?" })));
		assert.equal(more.at(-1)!.type, "done");
		assert.equal(stored.length, 2);
		assert.equal(chatStore.getChat(chatId)!.sideChats!.find((entry) => entry.id === PIN_ID)!.messages.length, 4);
	});

	it("refuses a pin on a PDF the session does not refer to", async () => {
		const { service, chatId, stored } = setup();
		const response = await service.ask(chatId, parseSideAskInput({ pin: pinBody({ path: "~/secret/other.pdf" }), text: "?" }));
		assert.equal(response.status, 400);
		assert.match((await response.json() as { error: string }).error, /not part of this session/);
		assert.deepEqual(stored, []);
		assert.equal(chatStore.getChat(chatId)!.sideChats?.length ?? 0, 0);
	});

	it("answers from the page text when the side model takes no images, and says so", async () => {
		const { service, chatId, answer, contexts } = setup({ seesImages: false });
		answer("From the text: the chain rule.");
		const lines = await readAll(await service.ask(chatId, parseSideAskInput({ pin: pinBody(), text: "What is this?" })));
		assert.equal(lines.at(-1)!.type, "done");
		assert.equal(imageCount(contexts[0]!), 0);
		assert.match(JSON.stringify(contexts[0]!.messages), /could not be shown to you/);
		const thread = chatStore.getChat(chatId)!.sideChats!.find((entry) => entry.id === PIN_ID)!;
		assert.equal(thread.messages.at(-1)!.imagesOmitted, true);
	});
});

// ── the reader's file routes ────────────────────────────────────────────────

describe("the reader's file routes", () => {
	it("hands over only a PDF the session refers to", async () => {
		const fake = path.join(TMP_DATA, "fake.pdf");
		fs.writeFileSync(fake, "plain text, not a PDF");
		const gone = path.join(TMP_DATA, "gone.pdf");
		const chat = chatStore.createChat("files");
		chatStore.saveMessages(chat.id, [newUserMessage(`Read \`${SAMPLE_PDF}\`, \`${fake}\` and \`${gone}\``)]);

		assert.deepEqual(listSessionPdfs(chat.id), [SAMPLE_PDF, fake, gone].map((p) => ({ path: p, name: path.basename(p) })));
		assert.equal(listSessionPdfs("chat_missing"), null);

		const ok = await readSessionPdf(chat.id, SAMPLE_PDF);
		assert.equal(ok.status, 200);
		assert.equal(ok.headers.get("Content-Type"), "application/pdf");
		assert.equal(Buffer.from(await ok.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");

		assert.equal((await readSessionPdf(chat.id, path.join(path.dirname(SAMPLE_PDF), "not-listed.pdf"))).status, 404);
		assert.equal((await readSessionPdf(chat.id, null)).status, 404);
		assert.equal((await readSessionPdf("chat_missing", SAMPLE_PDF)).status, 404);
		assert.equal((await readSessionPdf(chat.id, fake)).status, 415);
		const missing = await readSessionPdf(chat.id, gone);
		assert.equal(missing.status, 404);
		assert.match((await missing.json() as { error: string }).error, /moved or deleted/);
	});

	it("serves pdf.js's runtime files from a fixed allowlist", async () => {
		const worker = await pdfjsAsset(["build", "pdf.worker.min.mjs"]);
		assert.equal(worker.status, 200);
		assert.match(worker.headers.get("Content-Type") ?? "", /javascript/);
		assert.equal((await pdfjsAsset(["cmaps", "UniGB-UCS2-H.bcmap"])).status, 200);
		for (const parts of [["build", "pdf.mjs"], ["..", "package.json"], ["build", "..", "pdf.worker.min.mjs"], ["constructor", "x.bcmap"], ["cmaps"], []]) {
			assert.equal((await pdfjsAsset(parts)).status, 404, parts.join("/"));
		}
	});
});

// ── the teacher's open_pdf ──────────────────────────────────────────────────

describe("open_pdf", () => {
	const tool = createOpenPdfTool();

	it("opens a page and tells the teacher only that", async () => {
		const result = await tool.execute!("t1", { path: SAMPLE_PDF, page: 2 });
		assert.deepEqual(result.details, { path: SAMPLE_PDF, page: 2, pageCount: 3 });
		assert.deepEqual(result.content, [{ type: "text", text: "Opened sample-3page.pdf at page 2 of 3 in the reader beside the lesson." }]);
		const first = await tool.execute!("t2", { path: SAMPLE_PDF });
		assert.equal((first.details as { page: number }).page, 1);
	});

	it("refuses a page past the end and a file that is not a PDF", async () => {
		await assert.rejects(tool.execute!("t3", { path: SAMPLE_PDF, page: 5 }), /has 3 pages; page 5 does not exist/);
		await assert.rejects(tool.execute!("t4", { path: path.join(path.dirname(SAMPLE_PDF), "not-a-pdf.txt") }), /is not a \.pdf file/);
	});
});

// ── the entry points in the transcript ──────────────────────────────────────

function readerApi(pdfs: string[]): PdfReaderApi {
	return { current: null, pdfs, open: () => {}, close: () => {}, notePage: () => {} };
}

describe("opening the reader from the transcript", () => {
	const part = { type: "tool-open_pdf", state: "output-available", toolCallId: "o1", input: { path: "~/books/calc.pdf", page: 2 }, output: { path: "~/books/calc.pdf", page: 2, pageCount: 9 } } as const;

	it("the open_pdf line names the file and the page, and needs the reader", () => {
		assert.equal(artifactRenderers.open_pdf, OpenPdfCard);
		const html = renderToStaticMarkup(<PdfReaderContext.Provider value={readerApi(["~/books/calc.pdf"])}><OpenPdfCard part={part} /></PdfReaderContext.Provider>);
		assert.match(html, /data-testid="open-pdf-row"/);
		assert.match(html, /calc\.pdf/);
		assert.match(html, /Page 2 of 9/);
		assert.doesNotMatch(renderToStaticMarkup(<OpenPdfCard part={part} />), /open-pdf-row/, "no reader: the quiet tool card");
		assert.doesNotMatch(renderToStaticMarkup(
			<PdfReaderContext.Provider value={readerApi(["~/books/calc.pdf"])}><OpenPdfCard part={{ ...part, state: "output-error", output: undefined }} /></PdfReaderContext.Provider>,
		), /open-pdf-row/);
	});

	it("a PDF chip opens the reader only for the session's PDFs", () => {
		const message = "See `~/books/calc.pdf` and `~/books/other.pdf` and `~/notes.txt`";
		const html = renderToStaticMarkup(<PdfReaderContext.Provider value={readerApi(["~/books/calc.pdf"])}><PathText text={message} /></PdfReaderContext.Provider>);
		assert.equal(html.split('data-testid="pdf-chip-open"').length - 1, 1);
		assert.match(html, /aria-label="Open calc\.pdf in the PDF reader"/);
		assert.doesNotMatch(renderToStaticMarkup(<PathText text={message} />), /pdf-chip-open/, "outside a chat page: plain chips");
	});
});

describe("a pin's card in the reader", () => {
	const pinThread: SideChatThread = { id: PIN_ID, pdfPin: { path: "~/books/calc.pdf", page: 3, x: 0.25, y: 0.6, cropSnapshotId: "crop", pageSnapshotId: "page" }, open: true,
		createdAt: "2026-12-13T00:00:00Z", messages: [
			{ id: "q", role: "user", text: "What is this?", quotes: ["chain rule"], at: "2026-12-13T00:00:01Z" },
			{ id: "a", role: "assistant", text: "That is the chain rule.", imagesOmitted: true, at: "2026-12-13T00:00:02Z" },
		] };
	const card = (view: Partial<PinThreadView>, language?: "zh") => parseHTML(`<html><body>${renderToStaticMarkup(
		<AppLocaleProvider initialLanguage={language}>
			<PinThreadCard path="~/books/calc.pdf" page={3} cropDataUrl="data:image/jpeg;base64,Q1JPUA==" onClose={() => {}}
				view={{ onRetry: () => {}, followUp: <div data-testid="follow-up-slot" />, ...view }} />
		</AppLocaleProvider>)}</body></html>`).document;

	it("shows the page, the close-up, the fork's conversation and the follow-up box", () => {
		const doc = card({ thread: pinThread });
		assert.equal(doc.querySelector('[data-testid="pdf-pin-card-title"]')!.textContent, "Page 3 · calc.pdf");
		assert.equal(doc.querySelector('[data-testid="side-learner-message"]')!.textContent, "chain ruleWhat is this?");
		assert.match(doc.querySelector('[data-testid="side-helper-message"]')!.textContent!, /That is the chain rule\./);
		assert.match(doc.querySelector('[data-testid="side-images-omitted"]')!.textContent!, /can't see images/);
		assert.ok(doc.querySelector('[data-testid="follow-up-slot"]'));
		assert.equal(doc.querySelector('[data-testid="fork-retry"]'), null);
	});

	it("before the thread lands: the draft's own close-up and the answer coming", () => {
		const doc = card({ live: { answering: true, text: "" } });
		assert.equal(doc.querySelector('[data-testid="pdf-pin-spot"]')!.getAttribute("src"), "data:image/jpeg;base64,Q1JPUA==");
		assert.ok(doc.querySelector('[data-testid="side-streaming-answer"]'));
		assert.equal(doc.querySelectorAll('[data-testid="side-learner-message"]').length, 0);
	});

	it("offers the retry when the last question has no answer", () => {
		const doc = card({ thread: { ...pinThread, messages: pinThread.messages.slice(0, 1) } });
		assert.ok(doc.querySelector('[data-testid="fork-retry"]'));
	});

	it("speaks Chinese when the app does", () => {
		const doc = card({ thread: pinThread }, "zh");
		assert.equal(doc.querySelector('[data-testid="pdf-pin-card-title"]')!.textContent, "第 3 页 · calc.pdf");
		assert.equal(doc.querySelector('[data-testid="side-images-omitted"]')!.textContent, "这个模型看不了图片，只根据本页文字回答。");
		assert.equal(doc.querySelector('[data-testid="pdf-pin-card-close"]')!.getAttribute("aria-label"), "关闭这个提问");
	});
});

describe("a pin's thread and the transcript", () => {
	it("is not listed in the session's outline", () => {
		const view = [{ id: "m1", role: "assistant" as const, parts: [{ type: "text" as const, text: "Lesson." }] }];
		const pinThread: SideChatThread = { id: PIN_ID, pdfPin: { path: "~/books/calc.pdf", page: 3, x: 0.25, y: 0.6, cropSnapshotId: "crop", pageSnapshotId: "page" }, open: true,
			createdAt: "2026-12-13T00:00:00Z", messages: [{ id: "q", role: "user", text: "What is this?", at: "2026-12-13T00:00:01Z" }] };
		assert.deepEqual(sessionOutline(view as Parameters<typeof sessionOutline>[0], [pinThread]).sides, []);
	});

	it("a resend of the pin's first question finds the thread it opened", async () => {
		const { service, chatId, answer, stored } = setup();
		answer("That is the chain rule.");
		const body = { pin: pinBody({ crop: { mimeType: "image/jpeg", data: "Q1JPUA==" }, pageImage: { mimeType: "image/jpeg", data: "UEFHRQ==" } }), text: "What is this?", requestId: "ask_0123456789abcdef0123456789abcdef" };
		assert.equal((await readAll(await service.ask(chatId, parseSideAskInput(body)))).at(-1)!.type, "done");
		const again = await readAll(await service.ask(chatId, parseSideAskInput(body)));
		assert.equal(again.at(-1)!.type, "done");
		assert.equal(stored.length, 2, "no second pair of images");
		const threads = chatStore.getChat(chatId)!.sideChats!;
		assert.equal(threads.length, 1);
		assert.equal(threads[0]!.messages.length, 2, "one question, one answer");
	});
});

describe("the reader's words in Chinese", () => {
	it("the open_pdf line, the PDF chip and the tool row", () => {
		const part = { type: "tool-open_pdf", state: "output-available", toolCallId: "o1", input: { path: "~/books/calc.pdf", page: 2 }, output: { path: "~/books/calc.pdf", page: 2, pageCount: 9 } } as const;
		const html = renderToStaticMarkup(<AppLocaleProvider initialLanguage="zh"><PdfReaderContext.Provider value={readerApi(["~/books/calc.pdf"])}>
			<OpenPdfCard part={part} /><PathText text={"See `~/books/calc.pdf`"} />
		</PdfReaderContext.Provider></AppLocaleProvider>);
		assert.match(html, /第 2 页 \/ 共 9 页/);
		assert.match(html, /aria-label="在 PDF 阅读器中打开 calc\.pdf"/);
		assert.equal(pdfReaderStrings("zh").files, "文件");
		assert.equal(pdfReaderStrings("zh").placeholderSpot, "就这个位置提问…");
	});
});
