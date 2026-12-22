/**
 * The transcript's cards in both languages (components/i18n/transcript-cards.ts):
 * the Chinese table is Chinese, the cards read it, and a background job's
 * status line is translated where its phrase is known. Static render, no DOM.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ReactNode } from "react";
import { AppLocaleProvider } from "../components/app-locale.tsx";
import { ReasoningContent, Reasoning } from "../components/ai-elements/reasoning.tsx";
import { BatchCallCard } from "../components/artifacts/batch-call-card.tsx";
import { DemoErrorChip, DemoOutputCard } from "../components/artifacts/demo-card.tsx";
import { DispatchCard } from "../components/artifacts/dispatch-card.tsx";
import { MemoryCommitCard } from "../components/artifacts/memory-commit-card.tsx";
import { ProbeDoneCard } from "../components/artifacts/probe-done-card.tsx";
import { ToolCallCard } from "../components/artifacts/tool-call-card.tsx";
import { VisualOutputCard } from "../components/artifacts/visual-card.tsx";
import { MalformedQuestion } from "../components/malformed-question.tsx";
import { transcriptCardStrings } from "../components/i18n/transcript-cards.ts";
import { practiceOpeningMessage } from "../src/core/practice-offer.ts";
import { startSessionOpeningMessage } from "../src/core/start-session-offer.ts";
import { toBlobs } from "../components/activity-dock.tsx";
import { renderWithInteractionLayers } from "./interaction-layer-render.tsx";

const CHINESE = /[㐀-鿿]/;
const render = (language: "en" | "zh", node: ReactNode) =>
	renderWithInteractionLayers(<AppLocaleProvider initialLanguage={language}>{node}</AppLocaleProvider>);
/** What a reader sees: the words, and those only a screen reader or a tooltip says. */
const words = (html: string) => [...html.matchAll(/ (?:title|aria-label|alt)="([^"]*)"/g)].map((match) => match[1]).join(" ") + " " + html.replace(/<[^>]+>/g, " ");

/** Every string in a table, by its path; functions are called with stand-ins. */
function leaves(value: unknown, path = ""): [path: string, text: string][] {
	if (typeof value === "string") return [[path, value]];
	if (typeof value === "function") {
		for (const args of [["x", "x"], [2, 2], [["x"], 2]]) {
			try {
				const text: unknown = value(...args);
				if (typeof text === "string") return [[path, text]];
			} catch { /* these arguments do not fit: the next ones */ }
		}
		return [];
	}
	if (typeof value !== "object" || value === null) return [];
	return Object.entries(value).flatMap(([key, entry]) => leaves(entry, path ? `${path}.${key}` : key));
}

describe("the transcript cards' text", () => {
	it("is Chinese in the Chinese table and not in the English one", () => {
		const bare = leaves(transcriptCardStrings("zh")).filter(([path, text]) => path !== "jobLine" && !CHINESE.test(text));
		assert.deepEqual(bare, []);
		assert.deepEqual(leaves(transcriptCardStrings("en")).filter(([, text]) => CHINESE.test(text)), []);
	});

	const tool = (name: string, extra: object = {}) => ({ type: `tool-${name}`, state: "output-available", toolCallId: "c1", input: {}, ...extra }) as never;
	const cards: [string, ReactNode][] = [
		["a thought", <Reasoning key="r" isStreaming><ReasoningContent>{""}</ReasoningContent></Reasoning>],
		["a tool call", <ToolCallCard key="t" part={tool("memory_read", { output: "…" })} />],
		["a batch", <BatchCallCard key="b" part={tool("batch", { input: { calls: [{ tool: "read", input: { path: "1" } }] }, state: "output-error", errorText: undefined })} />],
		["a failed demo", <DemoOutputCard key="d" output={{ title: "1", html: "" }} />],
		["a demo's error", <DemoErrorChip key="e" title="1" message="1" onSend={() => {}} />],
		["a failed figure", <VisualOutputCard key="v" output={{ svg: "" }} />],
		["a dispatch", <DispatchCard key="p" toolCallId="c1" kind="research" />],
		["a memory update", <MemoryCommitCard key="m" part={tool("memory_commit", { output: { ok: true, results: [{ op: "add_entry", ok: false, error: "text is required and cannot be empty." }] } })} />],
		["an assessment", <ProbeDoneCard key="a" part={{ state: "input-streaming" }} />],
		["an unreadable question", <MalformedQuestion key="q" onRetry={() => {}} />],
	];
	for (const [name, card] of cards) it(`${name} says nothing in English when the app is Chinese`, () => {
		const text = words(render("zh", card));
		assert.match(text, CHINESE);
		// A call's own input, shown as JSON, is not the app's text.
		assert.doesNotMatch(text.replace(/\{[^}]*\}/g, ""), /[A-Za-z]{2,}/);
		assert.doesNotMatch(words(render("en", card)), CHINESE);
	});

	it("an offered session's first message takes the app's own lines in its language", () => {
		const { opening } = transcriptCardStrings("zh").offer;
		assert.equal(practiceOpeningMessage({ topic: "极限", nodes: [{ id: "a", title: "极限" }, { id: "b", title: "斜率" }], materials: ["notes/limits.pdf"], message: "来练习吧。" }, opening),
			"来练习吧。\n\n主题：极限\n已讲过：极限；斜率\n资料：notes/limits.pdf");
		assert.equal(startSessionOpeningMessage({ message: "开始吧。", materials: ["a.pdf"] }, opening), "开始吧。\n\n资料：a.pdf");
		assert.equal(startSessionOpeningMessage({ message: "Go.", materials: ["a.pdf"] }), "Go.\n\nMaterials: a.pdf");
	});
});

describe("a background job's status line", () => {
	const { jobLine } = transcriptCardStrings("zh");
	it("is said in Chinese where the phrase is known", () => {
		assert.equal(jobLine('web_search: "group theory"'), "正在联网搜索“group theory”");
		assert.equal(jobLine("pdf_extract: 3-7"), "正在提取第 3-7 页");
		assert.equal(jobLine("run_demo: 1 console error, 2 page errors"), "试运行发现问题，正在处理");
		assert.equal(jobLine("something new"), "something new");
		assert.equal(transcriptCardStrings("en").jobLine("reading pdf"), "reading pdf");
	});
	it("in the sidebar's list as on the card", () => {
		const job = { id: "j", chatId: "c", kind: "pdf", title: "T", status: "running", activity: "reading pdf", createdAt: "2026-12-22T00:00:00.000Z", contextLimit: null };
		const line = (language: "en" | "zh") => toBlobs({ jobs: [job], extractions: [] } as never, language)[0]!.activity;
		assert.equal(line("zh"), "正在读 PDF");
		assert.equal(line("en"), "reading pdf");
	});
});
