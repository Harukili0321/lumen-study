/**
 * A quiz option's own explanation (`why`): shown after the answer, in the
 * order the card showed the options. A quiz's options are shuffled, so an
 * explanation that went through them in the teacher's order did not match
 * the card (owner report, 2026-12-15).
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AnsweredCard } from "../components/answered-card.tsx";
import { QuestionDock } from "../components/question-dock.tsx";
import { AppearanceProvider } from "../components/settings/appearance.tsx";
import {
	DEFAULT_THEME, answerForPresentation, buildAnswer, buildHintPrompt, collectMistakes, explanationWithReasons, optionReasons, optionWhys,
	parseAskInput, parseQuizInput, questionDisplayOptions, resolveCorrect, sideChatLessonDocument, type LhMessage, type QuestionData,
} from "../src/core/index.ts";

const input = {
	question: "Select every true statement.",
	multiSelect: true,
	options: [
		{ label: "Alpha is even", value: "a", why: "Alpha is $2$, an even number." },
		{ label: "Beta is even", value: "b", why: "Beta is $3$: odd." },
		{ label: "Gamma is even", value: "c", why: "Gamma is $4$." },
		{ label: "Delta is even", value: "d" },
		{ label: "Epsilon is even", value: "e", why: "Epsilon is $5$: odd." },
	],
	explanation: "Check each number's last digit.",
	correctAnswer: ["a", "c"],
};
const authored = input.options.map((o) => o.label);

/** A call id whose shuffle moves the options: the case the field exists for. */
const callId = ["q1", "q2", "q3", "q4", "q5"].find((id) =>
	questionDisplayOptions(input.options, "quiz", true, id).options.map((o) => o.label).join() !== authored.join())!;
const shown = questionDisplayOptions(input.options, "quiz", true, callId).options;

function answered(values: string[]) {
	const qd: QuestionData = {
		id: callId, kind: "quiz", question: input.question, mode: "multi-select", options: shown,
		correctIndices: resolveCorrect(input.correctAnswer, shown).indices, explanation: input.explanation, createdAt: "2026-12-15T00:00:00.000Z",
	};
	return buildAnswer(qd, { values }, "quiz");
}

const open = (node: React.ReactNode) => renderToStaticMarkup(
	<AppearanceProvider initialAppearance={{ expandByDefault: { why: true } }} initialTheme={DEFAULT_THEME}>{node}</AppearanceProvider>,
);

describe("a quiz option's own explanation", () => {
	it("is part of a quiz option, never of an ask option", () => {
		assert.equal(parseQuizInput(input)?.options[0]?.why, "Alpha is $2$, an even number.");
		const ask = parseAskInput({ question: "Which pace?", options: [{ label: "Fast", why: "x" }, { label: "Slow" }] });
		assert.ok(ask?.options);
		assert.ok(!("why" in ask.options[0]!), "ask is not graded: nothing to explain per option");
		assert.deepEqual([...optionWhys(input.options)], [["a", input.options[0]!.why], ["b", input.options[1]!.why], ["c", input.options[2]!.why], ["e", input.options[4]!.why]]);
		assert.equal(optionWhys(JSON.stringify(input.options)).size, 4, "options sent as a JSON string");
		assert.equal(optionWhys([{ label: "No value", why: " kept " }, { label: "Blank", why: "  " }]).get("No value"), "kept");
		assert.equal(optionWhys(undefined).size, 0);
	});

	it("follows the order the card showed, with the key on each row", () => {
		assert.notDeepEqual(shown.map((o) => o.label), authored, "this call's options are shuffled");
		const saved = answered(["a", "b"]);
		assert.ok(!JSON.stringify(saved).includes("an even number"), "the record does not store it");
		const reasons = optionReasons(answerForPresentation(saved, input));
		const expected = shown.filter((o) => o.value !== "d");
		assert.deepEqual(reasons.map((r) => r.label), expected.map((o) => o.label), "display order; the option without one is left out");
		assert.deepEqual(reasons.map((r) => r.correct), expected.map((o) => o.value === "a" || o.value === "c"));
		assert.deepEqual(reasons.map((r) => r.why), expected.map((o) => input.options.find((x) => x.value === o.value)!.why));
		assert.deepEqual(reasons.map((r) => r.index), expected.map((o) => shown.indexOf(o) + 1));
	});

	it("gives none for a quiz without them, a skipped question, or one whose call does not parse", () => {
		const plain = { ...input, options: input.options.map(({ label, value }) => ({ label, value })) };
		assert.deepEqual(optionReasons(answerForPresentation(answered(["a"]), plain)), []);
		assert.deepEqual(optionReasons(answerForPresentation(answered(["a"]), undefined)), []);
		assert.deepEqual(optionReasons(answerForPresentation({ ...answered(["a"]), dismissed: true }, input)), []);
		assert.equal(explanationWithReasons(answerForPresentation(answered(["a"]), plain)), input.explanation);
	});

	it("reads as one markdown text where the explanation is kept as text", () => {
		const text = explanationWithReasons(answerForPresentation(answered(["a"]), input))!;
		const rows = shown.filter((o) => o.value !== "d").map((o) =>
			`- ${o.value === "a" || o.value === "c" ? "✓" : "✗"} ${o.label}\n\n  ${input.options.find((x) => x.value === o.value)!.why}`);
		assert.equal(text, `${input.explanation}\n\n${rows.join("\n")}`);
	});

	it("is listed in the opened explanation of the answered card, and nowhere before the answer", () => {
		const html = open(<AnsweredCard answer={answered(["a", "b"])} input={input} toolCallId={callId} />);
		const list = html.slice(html.indexOf('data-testid="option-reasons"'));
		assert.ok(html.includes('data-testid="option-reasons"'));
		const rows = [...list.matchAll(/data-testid="option-reason" data-reason-mark="(check|x)"/g)].map((m) => m[1]);
		const expected = shown.filter((o) => o.value !== "d");
		assert.deepEqual(rows, expected.map((o) => (o.value === "a" || o.value === "c" ? "check" : "x")));
		const positions = expected.map((o) => list.indexOf(o.label));
		assert.ok(positions.every((p) => p >= 0), "each row names its option");
		assert.deepEqual([...positions].sort((x, y) => x - y), positions, "in the order of the option rows above");
		assert.ok(list.includes("odd"), "the reason itself");
		assert.ok(html.indexOf("Check each number") < html.indexOf('data-testid="option-reasons"'), "under the explanation");

		const closed = renderToStaticMarkup(<AnsweredCard answer={answered(["a", "b"])} input={input} toolCallId={callId} />);
		assert.ok(!closed.includes("option-reasons") && !closed.includes("an even number"), "behind the Why toggle");
		const plain = { ...input, options: input.options.map(({ label, value }) => ({ label, value })) };
		assert.ok(!open(<AnsweredCard answer={answered(["a"])} input={plain} toolCallId={callId} />).includes("option-reasons"), "no list without them");

		// A quiz whose whole explanation sits in its options still has the toggle.
		const onlyReasons = { ...input, explanation: "" };
		const bare = { ...answered(["a", "b"]), explanation: "" };
		assert.ok(renderToStaticMarkup(<AnsweredCard answer={bare} input={onlyReasons} toolCallId={callId} />).includes("tucked-explanation"));
		const openBare = open(<AnsweredCard answer={bare} input={onlyReasons} toolCallId={callId} />);
		assert.equal([...openBare.matchAll(/data-testid="option-reason"/g)].length, 4);
		assert.ok(!renderToStaticMarkup(<AnsweredCard answer={bare} input={{ ...plain, explanation: "" }} toolCallId={callId} />).includes("tucked-explanation"), "nothing to show: no toggle");

		const dock = renderToStaticMarkup(<QuestionDock toolName="quiz" toolCallId={callId} input={input} expanded onExpand={() => {}} onSubmit={() => {}} />);
		assert.ok(dock.includes("Alpha is even"));
		for (const hidden of ["an even number", "odd", "Check each number"]) assert.ok(!dock.includes(hidden), `the open question hides "${hidden}"`);
	});

	it("is in the mistakes book's explanation and in the lesson a side conversation reads", () => {
		const messages = [
			{ id: "u1", role: "user", content: "Teach me parity", timestamp: 1 },
			{ id: "a1", role: "assistant", content: [{ type: "text", text: "Even numbers end in 0, 2, 4, 6 or 8." }, { type: "toolCall", id: callId, name: "quiz", arguments: input }],
				api: "faux", provider: "faux", model: "m", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0 }, stopReason: "toolUse", timestamp: 2 },
			{ id: "r1", role: "toolResult", toolCallId: callId, toolName: "quiz", content: [{ type: "text", text: "{}" }], isError: false, timestamp: 3,
				details: { ...answered(["a", "b"]), answeredAt: "2026-12-15T00:00:00.000Z" } },
		] as unknown as LhMessage[];
		const expected = shown.filter((o) => o.value !== "d");

		const [mistake] = collectMistakes("chat1", messages);
		assert.ok(mistake?.explanation?.startsWith(`${input.explanation}

- `));
		const inBook = expected.map((o) => mistake!.explanation!.indexOf(o.label));
		assert.ok(inBook.every((p) => p >= 0));
		assert.deepEqual([...inBook].sort((x, y) => x - y), inBook, "the order of the card");

		const lesson = sideChatLessonDocument(messages);
		const section = lesson.slice(lesson.indexOf("**Explanation of each option, shown to the learner:**"));
		assert.ok(lesson.includes("**Explanation of each option, shown to the learner:**"));
		const inLesson = expected.map((o) => section.indexOf(`- ${o.label} *(${o.value === "a" || o.value === "c" ? "correct" : "incorrect"})*: `));
		assert.ok(inLesson.every((p) => p >= 0), section);
		assert.deepEqual([...inLesson].sort((x, y) => x - y), inLesson);
	});

	it("reaches the hint helper with the options as he sees them", () => {
		const prompt = buildHintPrompt({ messages: [] }, { call: { toolCallId: callId, messageId: "m1" } as never, tool: "quiz", input }, { op: "hint", requestId: "r", toolCallId: callId } as never, []);
		const section = prompt.slice(prompt.indexOf("Explanation of each option (hidden from him):"));
		assert.ok(prompt.includes("Explanation of each option (hidden from him):"));
		const positions = shown.filter((o) => o.value !== "d").map((o) => section.indexOf(`${o.label}: `));
		assert.ok(positions.every((p) => p >= 0));
		assert.deepEqual([...positions].sort((x, y) => x - y), positions);
	});
});
