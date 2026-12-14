"use client";

import { CircleHelp } from "lucide-react";
import { AnsweredCard } from "@/components/answered-card";
import { FloatWindow } from "@/components/float-window";
import { QUESTION_WINDOW_FRAME_KEY, defaultQuestionWindowFrame, useQuestionWindow, type QuestionWindowApi, type QuestionWindowItem } from "@/components/question-window-context";
import { useFigureStrings } from "@/components/i18n/figures";
import type { QuestionAnswerData } from "@/src/core";

/**
 * THE QUESTION WINDOW (owner, 2026-12-15; question-window-context.tsx
 * explains the feature): one floating window over the session, showing the
 * read-only card of one answered question while the lesson stays readable
 * beside it. It first opens in the middle of the app window; its frame is
 * remembered on this device, apart from the figure window's. ‹ › step
 * through the session's answered questions; × (or Esc inside it) closes it.
 *
 * Rendered inside the session's reference provider, so a reference link in
 * the shown question opens too.
 */
export function QuestionWindow() {
	const api = useQuestionWindow();
	if (!api?.current) return null;
	return <QuestionWindowShell api={api} item={api.current} />;
}

function QuestionWindowShell({ api, item }: { api: QuestionWindowApi; item: QuestionWindowItem }) {
	const t = useFigureStrings();
	const index = api.items.findIndex((other) => other.label === item.label);
	const previous = index > 0 ? api.items[index - 1]! : null;
	const next = index >= 0 ? api.items[index + 1] ?? null : null;
	const name = t.questionName(item.number);
	return (
		<FloatWindow
			testId="question-window"
			label={t.questionWindow(name)}
			attributes={{ "data-ref-label": item.label }}
			frameKey={QUESTION_WINDOW_FRAME_KEY}
			defaultFrame={defaultQuestionWindowFrame}
			onClose={api.close}
			closeLabel={t.closeQuestionWindow}
			closeTitle={t.closeEsc}
			heading={<>
				<CircleHelp aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
				<span className="min-w-0 flex-1 truncate text-sm font-medium" data-testid="question-window-name">{name}</span>
			</>}
			stepper={{
				key: item.label, index, total: api.items.length,
				previous: previous ? () => api.show(previous) : null,
				next: next ? () => api.show(next) : null,
				previousLabel: t.previousQuestion, previousTitle: t.previous, nextLabel: t.nextQuestion, nextTitle: t.next,
			}}
		>
			<div className="min-h-0 flex-1 overflow-y-auto p-3" data-testid="question-window-body">
				{/* No source mark: the original card is the quotable one. */}
				<AnsweredCard key={item.label} answer={item.part.output as QuestionAnswerData} input={item.part.input} toolCallId={item.part.toolCallId as string} />
			</div>
		</FloatWindow>
	);
}
