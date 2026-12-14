"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { LhViewPart } from "@/src/core";
import { fitFigureWindowFrame, type FigureWindowFrame } from "@/components/figure-window-items";
import type { FloatViewport } from "@/components/float-viewport";

/**
 * THE QUESTION WINDOW's seam (owner, 2026-12-15: "这个不要在浏览器打开，应用内
 * 开一个新小窗口吧"): a reference link to an answered question
 * (`[words](#question-6)`, core/transcript-refs.ts) opens that question's
 * read-only card in its own floating window, wherever the link is written:
 * the teacher's text, or a question's own text (its stem, options,
 * explanation, hints). ‹ › step through the session's answered questions.
 * It is separate from the figure window, so both can be open.
 *
 * The session's reference provider (transcript-refs.tsx) owns the state;
 * question-window.tsx draws the window. What is open is not saved.
 */

export interface QuestionWindowItem {
	/** The reference label: "question-6". */
	label: string;
	/** The label's number: "6". */
	number: string;
	/** The answered question's tool part. */
	part: LhViewPart;
}

export interface QuestionWindowApi {
	/** Every answered question the transcript shows, in record order. */
	items: readonly QuestionWindowItem[];
	/** The question the window shows; null while it is closed. */
	current: QuestionWindowItem | null;
	itemOf: (label: string) => QuestionWindowItem | undefined;
	show: (item: QuestionWindowItem) => void;
	/** Show the question, or close the window when it already shows it. */
	toggle: (item: QuestionWindowItem) => void;
	close: () => void;
}

export const QuestionWindowContext = createContext<QuestionWindowApi | null>(null);

export function useQuestionWindow(): QuestionWindowApi | null {
	return useContext(QuestionWindowContext);
}

/** "question-6" → "6". */
export function questionNumberOfLabel(label: string): string {
	return /^question-(\d+)$/.exec(label)?.[1] ?? "";
}

/** The window's state over the session's answered questions. A question
 *  that leaves the list closes the window. */
export function useQuestionWindowState(items: readonly QuestionWindowItem[]): QuestionWindowApi {
	const [currentLabel, setCurrentLabel] = useState<string | null>(null);
	const byLabel = useMemo(() => new Map(items.map((item) => [item.label, item])), [items]);
	const current = currentLabel === null ? null : byLabel.get(currentLabel) ?? null;
	const itemOf = useCallback((label: string) => byLabel.get(label), [byLabel]);
	const show = useCallback((item: QuestionWindowItem) => setCurrentLabel(item.label), []);
	const close = useCallback(() => setCurrentLabel(null), []);
	const toggle = useCallback((item: QuestionWindowItem) => setCurrentLabel((label) => (label === item.label ? null : item.label)), []);
	return useMemo(() => ({ items, current, itemOf, show, toggle, close }), [items, current, itemOf, show, toggle, close]);
}

// ─── The window's frame ─────────────────────────────────────────────────────

export const QUESTION_WINDOW_WIDTH = 480;
export const QUESTION_WINDOW_HEIGHT = 520;
/** Remembered per device, across sessions; apart from the figure window's. */
export const QUESTION_WINDOW_FRAME_KEY = "lh:question-window-frame";

/** The first frame: the middle of the app window. */
export function defaultQuestionWindowFrame(viewport: FloatViewport): FigureWindowFrame {
	return fitFigureWindowFrame({
		x: Math.round((viewport.width - QUESTION_WINDOW_WIDTH) / 2),
		y: Math.round((viewport.height - QUESTION_WINDOW_HEIGHT) / 2),
		width: QUESTION_WINDOW_WIDTH,
		height: QUESTION_WINDOW_HEIGHT,
	}, viewport);
}
