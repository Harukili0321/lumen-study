"use client";

import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import { ChevronDown, CircleHelp, ImageIcon, Shapes, SlidersHorizontal } from "lucide-react";
import { useFigureWindow } from "@/components/figure-window-context";
import { demoItemKey, figureItemKey, imageItemKey } from "@/components/figure-window-items";
import { useQuestionWindow } from "@/components/question-window-context";
import { useFigureStrings } from "@/components/i18n/figures";
import { cn } from "@/lib/utils";
import type { LhViewMessage, LhViewPart, TranscriptRefKind } from "@/src/core";

/**
 * The reference chip (transcript-refs.tsx explains the feature): the
 * teacher's words for a `[words](#demo-2)` link, as a button that opens the
 * linked item. Kept apart from the provider and the copies so the markdown
 * renderer (ai-elements/message.tsx) can import it.
 *
 *   - a question opens in the question window (question-window.tsx);
 *   - a demo, figure or image shows in the figure window when the session
 *     has one; without it, inside teacher text (a passage), a copy opens at
 *     the passage's end;
 *   - a label that resolves to nothing, or that has nowhere to open, shows
 *     the words only.
 */

export type ResolvedTranscriptRef =
	| { kind: "demo" | "figure"; message: LhViewMessage }
	| { kind: "image" | "question"; part: LhViewPart };

export type TranscriptRefResolver = (label: string) => ResolvedTranscriptRef | null;

export const TranscriptRefsContext = createContext<TranscriptRefResolver | null>(null);

/** A teacher text passage: the copies it has open (TranscriptText). */
export interface TranscriptRefPassage {
	isOpen: (label: string) => boolean;
	toggle: (label: string) => void;
}
export const TranscriptRefPassageContext = createContext<TranscriptRefPassage | null>(null);

const ICONS: Record<TranscriptRefKind, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
	demo: SlidersHorizontal,
	figure: Shapes,
	image: ImageIcon,
	question: CircleHelp,
};
const NOUNS: Record<TranscriptRefKind, string> = { demo: "demo", figure: "figure", image: "image", question: "question" };

/** The figure window's key for a linked item; null for a question. */
function windowKeyOf(target: ResolvedTranscriptRef): string | null {
	switch (target.kind) {
		case "demo": return demoItemKey(target.message.id);
		case "figure": return figureItemKey(target.message.id);
		case "image": return typeof target.part.toolCallId === "string" ? imageItemKey(target.part.toolCallId) : null;
		case "question": return null;
	}
}

/** The `lh-ref` element (transcript-ref-links.ts): the teacher's words as a chip. */
export function TranscriptRefChip({ children, ...props }: { children?: ReactNode; "data-lh-ref"?: string }) {
	const resolve = useContext(TranscriptRefsContext);
	const passage = useContext(TranscriptRefPassageContext);
	const figureWindow = useFigureWindow();
	const questionWindow = useQuestionWindow();
	const t = useFigureStrings();
	const label = props["data-lh-ref"];
	const target = label && resolve ? resolve(label) : null;
	if (!label || !target) return <span>{children}</span>;

	let open: boolean, title: string, toggle: () => void;
	if (target.kind === "question") {
		const item = questionWindow?.itemOf(label);
		if (!questionWindow || !item) return <span>{children}</span>;
		open = questionWindow.current?.label === label;
		title = open ? t.closeQuestionWindow : t.showInQuestionWindow;
		toggle = () => questionWindow.toggle(item);
	} else {
		const noun = NOUNS[target.kind];
		const windowKey = windowKeyOf(target);
		const windowItem = figureWindow && windowKey ? figureWindow.itemOf(windowKey) : undefined;
		if (figureWindow && windowItem) {
			open = figureWindow.current?.key === windowItem.key;
			title = open ? "Close the figure window" : `Show this ${noun} in the figure window`;
			toggle = () => figureWindow.toggle(windowItem);
		} else if (passage) {
			open = passage.isOpen(label);
			title = open ? `Close the copy of this ${noun}` : `Open this earlier ${noun} here`;
			toggle = () => passage.toggle(label);
		} else {
			return <span>{children}</span>;
		}
	}
	const Icon = ICONS[target.kind];
	// A span, not a <button>: question text can sit inside one (an option
	// row), and a button may not contain another. The chip keeps the click
	// and its keys to itself, so opening a reference never picks the option.
	return (
		<span
			role="button"
			tabIndex={0}
			data-testid="transcript-ref-chip"
			data-ref-label={label}
			aria-expanded={open}
			title={title}
			onClick={(event) => {
				event.preventDefault();
				event.stopPropagation();
				toggle();
			}}
			onKeyDown={(event) => {
				if (event.key !== "Enter" && event.key !== " ") return;
				event.preventDefault();
				event.stopPropagation();
				toggle();
			}}
			className={cn(
				"mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded border px-1.5 py-px align-baseline font-medium text-primary transition-colors hover:bg-muted",
				open ? "bg-muted" : "bg-muted/50",
			)}
		>
			<Icon aria-hidden className="size-3.5 shrink-0" />
			<span>{children}</span>
			<ChevronDown aria-hidden className={cn("size-3 shrink-0 transition-transform", open && "rotate-180")} />
		</span>
	);
}
