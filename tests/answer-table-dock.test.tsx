/**
 * The answer table in the question dock and on the cards
 * (components/answer-table.tsx, components/question-dock.tsx; owner,
 * 2026-12-13): a free-answer question with `answerColumns` shows "Your
 * answer" as a table, sends it as Markdown, and the answered card and a
 * challenge's attempts show it as a table again.
 */
import React, { act } from "react";
(globalThis as Record<string, unknown>).React = React;
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createRoot, type Root } from "react-dom/client";
import { parseHTML } from "linkedom";
import { QuestionDock } from "../components/question-dock.tsx";
import { AnsweredCard } from "../components/answered-card.tsx";
import type { AnswerCheck, DockAnswerAssist } from "../components/use-answer-assist.ts";
import { InteractionLayersProvider } from "../components/interaction-layers.tsx";
import { questionCardTabStops, useFieldCycle } from "../components/field-cycle.ts";
import { appendToPrimaryInput } from "../components/dictation.tsx";
import { installFakeMathlive, typeIntoMathField } from "./helpers/fake-mathlive.ts";
import type { GradeAnswer, QuestionAnswerData, QuestionAssistEntry, QuestionFormDraft } from "../src/core/index.ts";

// The formula row is a MathLive field (components/math-field.tsx): run against a stand-in.
installFakeMathlive();
const { loadMathLive } = await import("../components/math-field.tsx");

const COLUMNS = ["节点", "进入时 $(\\alpha,\\beta)$", "过程", "返回值"];
const HEADER = "| 节点 | 进入时 $(\\alpha,\\beta)$ | 过程 | 返回值 |\n| --- | --- | --- | --- |";
const CHECK = { type: "check", nodeId: "n1", question: "对这棵博弈树做剪枝，逐行写出过程。", correctAnswer: "A 返回 3。", answerColumns: COLUMNS };
const CHALLENGE = { ...CHECK, type: "challenge" };

let root: Root | undefined;
let cleanup: (() => void) | undefined;
/** linkedom tracks no focus: the focus() calls, in order. */
let focusLog: Element[] = [];
function fixture() {
	const dom = parseHTML("<html><head></head><body><div id='root'></div></body></html>");
	Object.assign(dom.window, { getSelection: () => ({ anchorNode: null, anchorOffset: 0, focusNode: null, focusOffset: 0, rangeCount: 0, removeAllRanges() {} }) });
	focusLog = [];
	dom.window.HTMLElement.prototype.focus = function focus(this: Element) { focusLog.push(this); };
	const globals = {
		React, window: dom.window, document: dom.document, HTMLElement: dom.window.HTMLElement, Element: dom.window.Element, Node: dom.window.Node,
		MutationObserver: dom.window.MutationObserver, CustomEvent: dom.window.CustomEvent, IS_REACT_ACT_ENVIRONMENT: true,
		ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
		// The fill-in form focuses its first box a frame after the card opens.
		requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
		cancelAnimationFrame: (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle),
	};
	const saved = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
	Object.assign(globalThis, globals);
	root = createRoot(dom.document.getElementById("root")!);
	cleanup = () => {
		for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
	};
}
afterEach(async () => { await act(async () => root?.unmount()); root = undefined; cleanup?.(); cleanup = undefined; });

const q = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T & HTMLElement>(selector);
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const cell = (row: number, column: number) => q(`[data-testid='answer-field'] [data-answer-cell='${row}:${column}']`)!;
const rowCount = () => all("[data-testid='answer-table'] tbody tr").length;
const submitButton = () => q<HTMLButtonElement>('button[type="submit"]')!;
const submitForm = () => act(async () => { q("form")!.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })); });
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const type = (row: number, column: number, text: string) => act(async () => {
	const editor = cell(row, column);
	editor.textContent = text;
	editor.dispatchEvent(new window.Event("input", { bubbles: true }));
});
const key = async (element: Element, init: Partial<KeyboardEventInit>) => {
	const event = Object.assign(new window.Event("keydown", { bubbles: true, cancelable: true }), { key: "", shiftKey: false, altKey: false, metaKey: false, ctrlKey: false, isComposing: false, ...init });
	await act(async () => { element.dispatchEvent(event); });
	return event;
};

function Dock({ input, assist, onSubmit, draft, onSaveDraft }: {
	input: object; assist?: DockAnswerAssist; onSubmit?: (a: QuestionAnswerData) => void; draft?: QuestionFormDraft; onSaveDraft?: (draft: QuestionFormDraft) => void;
}) {
	return (
		<InteractionLayersProvider>
			<QuestionDock toolName="explain" toolCallId="q1" input={input as never} expanded onExpand={() => {}} phase="teach"
				onSubmit={onSubmit ?? (() => {})} answerAssist={assist} initialDraft={draft} onSaveDraft={onSaveDraft} />
		</InteractionLayersProvider>
	);
}
const render = async (node: React.ReactNode) => {
	await loadMathLive();
	await act(async () => root!.render(node));
	await flush();
};
const draftOf = (text: string): QuestionFormDraft => ({ selection: { selected: new Set<number>(), otherSelected: false, dontKnow: false }, thinking: "", other: "", text, confidenceIndex: 2 });

describe("a question with answerColumns", () => {
	it("Your answer is a table: the headings, one empty row, no plain field", async () => {
		fixture();
		await render(<Dock input={CHECK} />);
		const headings = all("[data-testid='answer-field'] [data-testid='answer-table'] th");
		assert.equal(headings.length, 4);
		assert.equal(headings[0]!.textContent, "节点");
		assert.ok(headings[1]!.querySelector(".katex"), "a heading's formula renders");
		assert.equal(rowCount(), 1);
		assert.equal(q("[data-testid='answer-field'] [data-file-path-input]"), null, "no plain answer field");
		assert.equal(cell(0, 2).getAttribute("aria-label"), "Row 1, 过程");
		assert.match(q("[data-testid='answer-field']")!.textContent!, /↵ next row · ⇥ next cell · .+ submits · .+ formula/);
		assert.equal(submitButton().hasAttribute("disabled"), true, "nothing filled is no answer");
	});

	it("a row written adds the next one; what is sent is the table as Markdown, empty rows left out", async () => {
		fixture();
		const submitted: QuestionAnswerData[] = [];
		const drafts: QuestionFormDraft[] = [];
		await render(<Dock input={CHECK} onSubmit={(a) => submitted.push(a)} onSaveDraft={(d) => drafts.push(d)} />);
		await type(0, 0, "A");
		assert.equal(rowCount(), 2);
		assert.equal(submitButton().hasAttribute("disabled"), false);
		await type(0, 3, "3");
		await type(1, 2, "β 剪枝");
		assert.equal(rowCount(), 3);
		await type(1, 2, "");
		await type(2, 0, "C");
		await submitForm();
		assert.equal(submitted.length, 1);
		const text = `${HEADER}\n| A |  |  | 3 |\n| C |  |  |  |`;
		assert.equal(submitted[0]!.text, text);
		assert.equal(drafts.at(-1)!.text, text, "the draft keeps the same text");
	});

	it("a restored draft of this table refills its rows; any other draft starts empty", async () => {
		fixture();
		await render(<Dock input={CHECK} draft={draftOf(`${HEADER}\n| A | $(1,2)$ | x \\| y | 3 |`)} />);
		assert.equal(rowCount(), 2);
		assert.deepEqual([0, 1, 2, 3].map((column) => cell(0, column).textContent), ["A", "$(1,2)$", "x | y", "3"]);
		assert.equal(submitButton().hasAttribute("disabled"), false);
		await render(<div />);
		await render(<Dock input={CHECK} draft={draftOf("A 返回 3")} />);
		assert.equal(rowCount(), 1);
		assert.equal(cell(0, 0).textContent, "");
		assert.equal(submitButton().hasAttribute("disabled"), true, "the unreadable draft is not sent");
	});

	it("Enter goes to the next row and never submits; Ctrl+Enter submits; Tab walks the cells", async () => {
		fixture();
		const submitted: QuestionAnswerData[] = [];
		await render(<Dock input={CHECK} onSubmit={(a) => submitted.push(a)} />);
		await type(0, 1, "x");
		focusLog = [];
		const enter = await key(cell(0, 1), { key: "Enter" });
		assert.equal(enter.defaultPrevented, true);
		assert.deepEqual(focusLog, [cell(1, 1)]);
		assert.equal(submitted.length, 0, "Enter in a cell is not the card's submit");
		await key(cell(1, 1), { key: "Enter" });
		assert.equal(focusLog.length, 1, "no row below the empty last one");
		focusLog = [];
		assert.equal((await key(cell(0, 3), { key: "Tab" })).defaultPrevented, true);
		assert.equal((await key(cell(1, 0), { key: "Tab", shiftKey: true })).defaultPrevented, true);
		assert.deepEqual(focusLog, [cell(1, 0), cell(0, 3)]);
		assert.equal((await key(cell(0, 0), { key: "Tab", shiftKey: true })).defaultPrevented, true, "Shift+Tab stays in the table");
		await key(cell(1, 3), { key: "Tab" });
		assert.equal(focusLog.length, 2, "Tab past the last cell moves to no cell");
		await key(cell(0, 1), { key: "Enter", ctrlKey: true });
		assert.equal(submitted.length, 1);
		assert.equal(submitted[0]!.text, `${HEADER}\n|  | x |  |  |`);
	});

	it("a cell shows its formulas rendered once the caret has left it, and their source while the caret is in it", async () => {
		fixture();
		await render(<Dock input={CHECK} />);
		const focus = (element: Element, type: "focusin" | "focusout") => act(async () => { element.dispatchEvent(new window.Event(type, { bubbles: true })); });
		const shown = () => all("[data-testid='answer-cell-rendered']");
		await focus(cell(0, 1), "focusin");
		const FORMULA = String.raw`$\left(-\infty,+\infty\right)$`;
		await type(0, 1, FORMULA);
		await type(0, 0, "B");
		assert.equal(shown().length, 0, "the cell being written in shows its source; plain text has nothing to render");
		assert.doesNotMatch(cell(0, 1).className, /opacity-0/);
		await focus(cell(0, 1), "focusout");
		assert.equal(shown().length, 1);
		assert.equal(shown()[0]!.parentElement, cell(0, 1).parentElement, "in the cell that holds the formula");
		assert.ok(shown()[0]!.querySelector(".katex"), "the formula is rendered");
		assert.equal(shown()[0]!.querySelector("annotation"), null, "as HTML only");
		assert.doesNotMatch(shown()[0]!.textContent!, /\$|\\left|\\infty/, "not its source");
		assert.match(cell(0, 1).className, /absolute inset-0.*opacity-0/, "the field stays over it, unseen, for a click or the Tab");
		assert.equal(cell(0, 1).textContent, FORMULA, "and still holds the source");
		await focus(cell(0, 1), "focusin");
		assert.equal(shown().length, 0, "back in the cell: the source again");
		assert.doesNotMatch(cell(0, 1).className, /opacity-0/);
		await focus(cell(0, 1), "focusout");
		await submitForm();
	});

	it("the page's Tab reaches the cells: they are the card's Tab stops, and the last cell hands the Tab on", async () => {
		fixture();
		await render(<Dock input={CHECK} />);
		await type(0, 0, "A");
		const stops = questionCardTabStops();
		const cells = all("[data-testid='answer-table'] [data-answer-cell]");
		assert.equal(cells.length, 8, "two rows of four");
		assert.deepEqual(stops, cells, "every cell, in reading order");

		// The page's field cycle, as the chat wires it (Tab → lh:kbd-cycle-fields).
		let active: Element | null = null;
		Object.defineProperty(document, "activeElement", { configurable: true, get: () => active });
		const host = document.body.appendChild(document.createElement("div"));
		const next = host.appendChild(document.createElement("div"));
		function Cycle() { useFieldCycle(() => [...questionCardTabStops(), next]); return null; }
		const cycleRoot = createRoot(host.appendChild(document.createElement("div")));
		await act(async () => cycleRoot.render(<Cycle />));
		const cycle = async () => { focusLog = []; await act(async () => { window.dispatchEvent(new window.CustomEvent("lh:kbd-cycle-fields")); }); return focusLog.at(-1); };
		try {
			assert.equal(await cycle(), cell(0, 0), "Tab from outside the card lands in the table's first cell");
			active = cell(1, 3);
			assert.equal(await cycle(), next, "from the last cell, the page's next field");
			active = next;
			assert.equal(await cycle(), cell(0, 0), "and round again");
		} finally { await act(async () => cycleRoot.unmount()); }

		// Which Tabs the table keeps to itself: all but the one past its last cell.
		let passed = 0;
		const count = (event: Event) => { if ((event as KeyboardEvent).key === "Tab") passed++; };
		document.addEventListener("keydown", count);
		try {
			await key(cell(0, 0), { key: "Tab" });
			await key(cell(0, 0), { key: "Tab", shiftKey: true });
			assert.equal(passed, 0, "inside the table the Tab is the table's");
			await key(cell(1, 3), { key: "Tab" });
			assert.equal(passed, 1, "past the last cell it goes on to the page");
		} finally { document.removeEventListener("keydown", count); }
	});

	it("dictation goes into the first empty cell, or the focused one", async () => {
		fixture();
		await render(<Dock input={CHECK} />);
		await act(async () => { appendToPrimaryInput("node A"); });
		assert.equal(cell(0, 0).textContent, "node A");
		await act(async () => { cell(0, 2).dispatchEvent(new window.Event("focusin", { bubbles: true })); });
		await act(async () => { appendToPrimaryInput("prune here"); });
		assert.equal(cell(0, 2).textContent, "prune here");
		assert.equal(cell(0, 1).textContent, "");
	});

	it("the formula chord puts the formula in the cell that asked", async () => {
		fixture();
		await render(<Dock input={CHECK} />);
		const chord = { key: "m", ctrlKey: process.platform !== "darwin", metaKey: process.platform === "darwin" };
		await key(cell(0, 1), chord);
		const row = q("[data-testid='formula-insert-row']");
		assert.ok(row, "the formula row opens");
		await flush();
		await act(async () => { typeIntoMathField(row!, "(-\\infty,+\\infty)"); });
		await key(row!.querySelector("math-field")!, { key: "Enter" });
		assert.equal(q("[data-testid='formula-insert-row']"), null);
		assert.equal(cell(0, 1).textContent, "$(-\\infty,+\\infty)$");
		assert.equal(cell(0, 0).textContent, "");
	});

	it("a numeric answer, a fill-in form or another tool keeps its own field", async () => {
		fixture();
		await render(<Dock input={{ ...CHECK, format: "numeric", finalAnswer: "3" }} />);
		assert.equal(q("[data-testid='answer-table']"), null);
		await render(<div />);
		await render(<Dock input={{ ...CHECK, thinkingTemplate: "A = ___" }} />);
		assert.equal(q("[data-testid='answer-table']"), null);
		assert.ok(q("[data-testid='template-fill']"));
		await render(<div />);
		await render(
			<InteractionLayersProvider>
				<QuestionDock toolName="recall" toolCallId="q1" input={CHECK as never} expanded onExpand={() => {}} onSubmit={() => {}} />
			</InteractionLayersProvider>,
		);
		assert.equal(q("[data-testid='answer-table']"), null);
		assert.ok(q("[data-testid='answer-field'] [data-file-path-input]"));
	});
});

describe("a challenge with answerColumns", () => {
	const wrong = (text: string): QuestionAssistEntry => ({
		id: "e1", requestId: "r1", toolCallId: "q1", messageId: "a1", tool: "explain", op: "grade", at: "2026-12-13T00:00:00Z",
		answer: { text }, grade: { correct: false, feedback: "B 的返回值不对。" }, attempt: true, hint: "Look at B again.",
	});

	it("a miss lists the attempt as its table; the same table cannot be checked again", async () => {
		fixture();
		const asked: Array<{ answer: GradeAnswer }> = [];
		const state: { entries: QuestionAssistEntry[] } = { entries: [] };
		const assist = (): DockAnswerAssist => ({
			entries: state.entries, ready: true, busy: false,
			check: async (req): Promise<AnswerCheck> => {
				asked.push(req);
				const entry = wrong((req.answer as { text: string }).text);
				state.entries = [entry];
				return { ok: true, outcome: { correct: false, final: false, feedback: entry.grade!.feedback, entry } };
			},
		});
		await render(<Dock input={CHALLENGE} assist={assist()} />);
		await type(0, 0, "A");
		await type(0, 3, "5");
		await submitForm();
		await flush();
		assert.equal(asked.length, 1);
		assert.equal((asked[0]!.answer as { text: string }).text, `${HEADER}\n| A |  |  | 5 |`, "the helper grades the table");
		await render(<Dock input={CHALLENGE} assist={assist()} />);
		const attempt = q("[data-testid='challenge-attempt'] [data-testid='submitted-answer-table']");
		assert.ok(attempt, "the attempt shows as a table");
		assert.deepEqual([...attempt!.querySelectorAll("tbody td")].map((td) => td.textContent), ["A", "", "", "5"]);
		assert.match(q("[data-testid='challenge-attempt-hint']")!.textContent!, /Look at B again\./);
		assert.equal(cell(0, 3).textContent, "5", "the rows stay to be edited");
		assert.equal(submitButton().hasAttribute("disabled"), true, "unchanged since the attempt");
		await type(0, 3, "3");
		assert.equal(submitButton().hasAttribute("disabled"), false);
	});
});

describe("the answered card", () => {
	const answer = (text: string) => ({
		kind: "explain", tool: "explain", questionType: "check", questionText: CHECK.question, options: [], answers: [], dontKnow: false,
		text, committed: CHECK.correctAnswer, answeredAt: "2026-12-13T00:00:00.000Z",
	}) as unknown as QuestionAnswerData;

	it("shows a table answer as its table, math rendered; other text as written", async () => {
		fixture();
		await render(<AnsweredCard answer={answer(`${HEADER}\n| A | $(1,2)$ | x \\| y | 3 |\n| B |  |  | 3 |`)} input={CHECK} />);
		const table = q("[data-testid='answered-card'] [data-testid='submitted-answer-table']");
		assert.ok(table);
		assert.deepEqual([...table!.querySelectorAll("th")].map((th) => th.textContent!.slice(0, 2)), ["节点", "进入", "过程", "返回"]);
		const cells = [...table!.querySelectorAll("tbody td")];
		assert.equal(cells.length, 8);
		assert.equal(cells[0]!.textContent, "A");
		assert.ok(cells[1]!.querySelector(".katex"), "a cell's formula renders");
		assert.equal(cells[2]!.textContent, "x | y");
		assert.equal(q("[data-testid='answered-card'] [contenteditable]"), null, "read-only");
		await render(<AnsweredCard answer={answer("A 返回 3")} input={CHECK} />);
		assert.equal(q("[data-testid='submitted-answer-table']"), null);
		assert.match(q("[data-testid='answered-card']")!.textContent!, /“A 返回 3”/);
	});

	it("a challenge's earlier attempts show as tables too", async () => {
		fixture();
		const attempts = [{ at: "2026-12-13T00:00:00Z", answer: { text: `${HEADER}\n| A |  |  | 5 |` }, feedback: "B 的返回值不对。", hint: "Look at B again." }];
		await render(<AnsweredCard answer={{ ...answer(`${HEADER}\n| A |  |  | 3 |`), questionType: "challenge", correct: true, assist: { attempts, grade: { correct: true, feedback: "对。" } } } as never} input={CHALLENGE} />);
		assert.equal(all("[data-testid='submitted-answer-table']").length, 2);
		assert.deepEqual([...q("[data-testid='challenge-attempt'] [data-testid='submitted-answer-table']")!.querySelectorAll("tbody td")].map((td) => td.textContent), ["A", "", "", "5"]);
	});
});
