import React from "react";
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { parseHTML } from "linkedom";
import { AnsweredQuestionSet } from "../components/answered-set.tsx";
import { AppLocaleProvider } from "../components/app-locale.tsx";
import type { AnsweredSetMember } from "../components/question-set.ts";
import type { LhViewPart, QuestionAnswerData } from "../src/core/index.ts";

/** An answered set's lines: an ask question has no verdict, so its line says
 *  "answered" and shows what he answered (owner, 2026-12-15). */

function member(index: number, total: number, tool: string, answer: Partial<QuestionAnswerData>): AnsweredSetMember {
	const output = { kind: "quiz", questionText: `Question ${index}`, dontKnow: false, answers: [], answeredAt: "2026-12-14T14:26:35.000Z", ...answer } as QuestionAnswerData;
	const part = { type: `tool-${tool}`, toolCallId: `q${index}`, state: "output-available", input: { question: `Question ${index}` }, output, sourceMessageId: "set" } as unknown as LhViewPart;
	return { part, position: { index, total } };
}

function rows(members: AnsweredSetMember[], language: "en" | "zh" = "en") {
	const html = renderToStaticMarkup(<AppLocaleProvider initialLanguage={language}><AnsweredQuestionSet members={members} /></AppLocaleProvider>);
	const { document } = parseHTML(`<html><body>${html}</body></html>`);
	return [...document.querySelectorAll("[data-testid='answered-set-row']")].map((row) => ({
		answered: row.getAttribute("data-answered") !== null,
		verdict: row.getAttribute("data-verdict"),
		badge: row.querySelector("[data-slot='status-badge']")?.textContent ?? null,
		answer: row.querySelector("[data-testid='answered-set-answer']")?.textContent ?? null,
		label: row.querySelector("button")!.getAttribute("aria-label"),
	}));
}

test("an ask question's line says answered and shows the picked option; graded lines are unchanged", () => {
	const set = [
		member(1, 3, "ask_user_question", { kind: "ask", answers: [{ label: "上课听过，没怎么复习", value: "上课听过，没怎么复习", index: 2 }] }),
		member(2, 3, "probe", { correct: true }),
		member(3, 3, "probe", { correct: false }),
	];
	assert.deepEqual(rows(set, "zh"), [
		{ answered: true, verdict: null, badge: "已回答", answer: "— 上课听过，没怎么复习", label: "第 1 题：已回答" },
		{ answered: false, verdict: "correct", badge: "正确", answer: null, label: "第 2 题：正确" },
		{ answered: false, verdict: "incorrect", badge: "错误", answer: null, label: "第 3 题：错误" },
	]);
	assert.equal(rows(set)[0]!.badge, "answered");
	assert.equal(rows(set)[0]!.label, "Question 1: answered");
});

test("several picks, his own option and a typed answer all show; a skipped or paused ask keeps its own word", () => {
	const set = [
		member(1, 5, "ask_user_question", { kind: "ask", answers: [{ label: "Notes", value: "notes", index: 1 }, { label: "Slides", value: "slides", index: 3 }], other: "old exams" }),
		member(2, 5, "ask_user_question", { kind: "ask", text: "Two weeks from now." }),
		member(3, 5, "ask_user_question", { kind: "ask", dismissed: true }),
		member(4, 5, "ask_user_question", { kind: "ask", aside: { role: "asked" } }),
		member(5, 5, "explain", { kind: "explain", text: "Because the loop sums to zero." }),
	];
	const [picks, typed, skipped, paused, ungraded] = rows(set);
	assert.deepEqual([picks!.badge, picks!.answer], ["answered", "— Notes, Slides, “old exams”"]);
	assert.deepEqual([typed!.badge, typed!.answer], ["answered", "— “Two weeks from now.”"]);
	assert.deepEqual([skipped!.answered, skipped!.badge, skipped!.answer], [false, "skipped", null]);
	assert.deepEqual([paused!.answered, paused!.badge, paused!.answer], [false, "paused", null]);
	assert.deepEqual([ungraded!.answered, ungraded!.badge, ungraded!.answer], [false, null, null], "an explain answer the teacher grades stays bare");
});
