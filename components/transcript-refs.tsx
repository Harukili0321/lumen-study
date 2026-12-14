"use client";

import { useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { MessageResponse, refMarkdownProps } from "@/components/ai-elements/message";
import { SubagentSteerCard } from "@/components/artifacts/steer-card";
import { ImageCard } from "@/components/artifacts/image-card";
import { TeacherTextContext } from "@/components/figure-window-context";
import { QuestionWindowContext, questionNumberOfLabel, useQuestionWindowState, type QuestionWindowItem } from "@/components/question-window-context";
import {
	TranscriptRefPassageContext,
	TranscriptRefsContext,
	type ResolvedTranscriptRef,
	type TranscriptRefPassage,
	type TranscriptRefResolver,
} from "@/components/transcript-ref-chip";
import { QUESTION_TOOLS, refLabelsInText, transcriptRefsOf, type ArtifactPartProps, type LhMessage, type LhViewMessage, type LhViewPart } from "@/src/core";

/**
 * Reference links in the session (core/transcript-refs.ts; owner,
 * 2026-12-05): the teacher links an earlier demo, figure, shown image or
 * answered question as `[words](#demo-2)`; the words render as a chip
 * (transcript-ref-chip.tsx) that opens the item, so the learner never
 * scrolls back. Click again to close. What is open is not saved. A label
 * that resolves to nothing shows the words only.
 *
 * Where it opens:
 *   - an answered question: the question window (owner, 2026-12-15;
 *     question-window-context.tsx), its read-only card;
 *   - a demo, figure or image: the figure window (owner, 2026-12-11;
 *     figure-window-items.ts). Outside a session, where there is no figure
 *     window, a copy opens at the end of the teacher's passage instead.
 *
 * Links work in the teacher's text (TranscriptText) and in question
 * content (ToolContentResponse: a question's stem, options, explanation,
 * hints), anywhere inside the provider.
 */

/** The labelled items of the record, resolved against the projected view. */
export function resolveTranscriptRefs(record: readonly LhMessage[], view: readonly LhViewMessage[]): Map<string, ResolvedTranscriptRef> {
	const messages = new Map(view.map((message) => [message.id, message]));
	const parts = new Map<string, LhViewPart>();
	for (const message of view) for (const part of message.parts) {
		if (typeof part.toolCallId === "string" && part.state === "output-available" && part.type.startsWith("tool-")) parts.set(part.toolCallId, part);
	}
	const out = new Map<string, ResolvedTranscriptRef>();
	for (const ref of transcriptRefsOf(record)) {
		if (ref.kind === "demo" || ref.kind === "figure") {
			const message = messages.get(ref.key);
			if (message) out.set(ref.label, { kind: ref.kind, message });
			continue;
		}
		const part = parts.get(ref.key);
		if (!part) continue;
		const tool = part.type.slice("tool-".length);
		const fits = ref.kind === "image" ? tool === "show_image" : (QUESTION_TOOLS as readonly string[]).includes(tool);
		if (fits) out.set(ref.label, { kind: ref.kind, part });
	}
	return out;
}

/** The answered questions among the resolved items, in record order. */
export function questionWindowItems(resolved: ReadonlyMap<string, ResolvedTranscriptRef>): QuestionWindowItem[] {
	const items: QuestionWindowItem[] = [];
	for (const [label, target] of resolved) {
		if (target.kind === "question") items.push({ label, number: questionNumberOfLabel(label), part: target.part });
	}
	return items;
}

/** The session's references: what each label resolves to, and the question
 *  window's state. Everything that renders question content or teacher text
 *  in the session sits inside it, the question window too. */
export function TranscriptRefsProvider({ record, view, children }: { record: readonly LhMessage[]; view: readonly LhViewMessage[]; children: ReactNode }) {
	const resolved = useMemo(() => resolveTranscriptRefs(record, view), [record, view]);
	const resolve = useCallback<TranscriptRefResolver>((label) => resolved.get(label) ?? null, [resolved]);
	const questions = useMemo(() => questionWindowItems(resolved), [resolved]);
	const questionWindow = useQuestionWindowState(questions);
	return (
		<TranscriptRefsContext.Provider value={resolve}>
			<QuestionWindowContext.Provider value={questionWindow}>{children}</QuestionWindowContext.Provider>
		</TranscriptRefsContext.Provider>
	);
}

/** What can open as a copy: everything but a question. */
type CopyTarget = { kind: "demo" | "figure"; message: LhViewMessage } | { kind: "image"; part: LhViewPart };

function RefCopy({ target }: { target: CopyTarget }) {
	switch (target.kind) {
		case "demo":
		case "figure":
			return <SubagentSteerCard message={target.message} />;
		case "image":
			return <ImageCard part={target.part as unknown as ArtifactPartProps["part"]} />;
	}
}

/** A teacher text passage in the transcript: its markdown with reference
 *  chips, then the copies the learner opened, in the order they are linked.
 *  Only a demo, figure or image without a figure window opens a copy. */
export function TranscriptText({ children, isAnimating }: { children?: string; isAnimating?: boolean }) {
	const resolve = useContext(TranscriptRefsContext);
	const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
	const passage = useMemo<TranscriptRefPassage>(() => ({
		isOpen: (label) => open.has(label),
		toggle: (label) => setOpen((prev) => {
			const next = new Set(prev);
			if (!next.delete(label)) next.add(label);
			return next;
		}),
	}), [open]);
	const copies = open.size > 0 && resolve
		? refLabelsInText(children ?? "").filter((label) => open.has(label)).flatMap((label) => {
			const target = resolve(label);
			return target && target.kind !== "question" ? [{ label, target: target as CopyTarget }] : [];
		})
		: [];
	return (
		<TranscriptRefPassageContext.Provider value={passage}>
			{/* The teacher's own text: its diagrams go to the figure window. */}
			<TeacherTextContext.Provider value={true}>
				<MessageResponse isAnimating={isAnimating} {...refMarkdownProps()}>{children}</MessageResponse>
			</TeacherTextContext.Provider>
			{copies.map(({ label, target }) => (
				<div key={label} data-testid="transcript-ref-copy" data-ref-label={label} className="mt-3">
					<RefCopy target={target} />
				</div>
			))}
		</TranscriptRefPassageContext.Provider>
	);
}
