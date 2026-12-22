"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { LightbulbIcon, MessageCircleQuestionIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { joinDictation, useDictationTarget } from "@/components/dictation";
import { PathInput } from "@/components/path-input";
import { DraftImageStrip } from "@/components/draft-images";
import type { DraftImage } from "@/components/pasted-images";
import type { ImageContent } from "@earendil-works/pi-ai";
import { composingQuestionKey, pluginQuestionKeySuppressed } from "./plugin-question-keys";
import { useOptionalInteractionLayers } from "./interaction-layers";
import { isInteractionScopeEligible } from "./plugin-input-focus";
import { cn } from "@/lib/utils";
import { askReasonText, useQuestionDockStrings } from "@/components/i18n/question-dock";

/** The box's placeholder in English (components/i18n/question-dock.ts has both languages). */
export const ASK_BOX_PLACEHOLDER = "Ask the teacher about this question…";

/** Run `done` once no pointer is pressed: at once, or when the press ends
 *  (its click included). */
function useAfterPress(): (done: () => void) => void {
	const pressed = useRef(false);
	const waiting = useRef<(() => void) | null>(null);
	useEffect(() => {
		const press = () => { pressed.current = true; };
		const release = () => {
			pressed.current = false;
			// The click of this press comes after its pointerup.
			setTimeout(() => {
				const done = waiting.current;
				waiting.current = null;
				done?.();
			});
		};
		window.addEventListener("pointerdown", press, true);
		window.addEventListener("pointerup", release, true);
		window.addEventListener("pointercancel", release, true);
		return () => {
			waiting.current = null;
			window.removeEventListener("pointerdown", press, true);
			window.removeEventListener("pointerup", release, true);
			window.removeEventListener("pointercancel", release, true);
		};
	}, []);
	return useCallback((done) => {
		if (pressed.current) waiting.current = done;
		else done();
	}, []);
}

/**
 * THE QUESTION'S ASK BOX: the learner's way to talk to the teacher without
 * answering. It sits as the last row of the dock shell, under the question
 * card (or its invitation / scroll-folded bar), and offers two things:
 *
 *   Ask teacher  pauses the question and sends the text as a normal message,
 *                with any images pasted into the box (images alone will do).
 *   Hint         asks the cheap helper for a small nudge; the box text, if
 *                any, tells it what he wants. Only when the card is open.
 *                The helper reads text only: pasted images stay in the box.
 *
 * Enter asks (Shift+Enter is a newline), and EVERY Enter here is claimed, so
 * the answer is never submitted from this field. Esc is claimed too: it stops
 * dictation and never opens the Dismiss dialog. The box owns dictation only
 * while it has focus; the buttons keep that focus (no blur on press), so a
 * dictated tail still lands here before the text is sent.
 *
 * ONE LINE UNTIL USED (owner, 2026-12-22): empty and out of focus, the box is
 * its field with Hint beside it, and the lesson keeps the room. Focus, text or
 * an image opens the footer row.
 */
export function QuestionAskBox({
	value,
	revision,
	focusToken = 0,
	onChange,
	canHint,
	hintEnabled,
	hintPending,
	askDisabledReason,
	onAsk,
	onHint,
	onEscape,
	onFocusChange,
	inputRef,
	images,
	onPasteImages,
	onRemoveImage,
}: {
	/** The draft text and a revision that bumps when the page replaces it. */
	value: string;
	revision: number;
	/** Bumps when the box should take focus (text moved in from elsewhere). */
	focusToken?: number;
	onChange: (value: string) => void;
	/** The question can take hints at all (graded, not a prediction). */
	canHint: boolean;
	/** The Hint button is usable now (card open, turn saved, none in flight). */
	hintEnabled: boolean;
	hintPending: boolean;
	/** Why Ask teacher is off right now, shown in the footer; null = ready. */
	askDisabledReason: string | null;
	/** Ask teacher: the text is the box's text (read live, after any dictation lands). */
	onAsk: () => void;
	onHint: () => void;
	/** Esc stops dictation (the page's hook). */
	onEscape?: () => void;
	onFocusChange?: (focused: boolean) => void;
	inputRef?: RefObject<HTMLDivElement | null>;
	/** The box's pasted images (the page owns them); absent: it takes none. */
	images?: readonly DraftImage[];
	onPasteImages?: (images: ImageContent[]) => void;
	onRemoveImage?: (id: string) => void;
}) {
	const controller = useOptionalInteractionLayers();
	const t = useQuestionDockStrings();
	const [draft, setDraft] = useState(value);
	// Dictation finals can arrive back to back before React commits.
	const draftRef = useRef(value);
	const localRef = useRef<HTMLDivElement>(null);
	const fieldRef = inputRef ?? localRef;
	const [focused, setFocused] = useState(false);
	// Open while in use. A press outside takes the focus at once, but the row
	// closes only when that press ends: the card above must not move under
	// the pointer that is picking an option.
	const [inUse, setInUse] = useState(false);
	const inUseRef = useRef(false);
	const afterPress = useAfterPress();
	useLayoutEffect(() => { draftRef.current = value; setDraft(value); }, [revision, value]);
	const apply = useCallback((next: string) => {
		draftRef.current = next;
		setDraft(next);
		onChange(next);
	}, [onChange]);
	useDictationTarget(useCallback((text: string) => apply(joinDictation(draftRef.current, text)), [apply]), focused);
	const focusRef = useRef(onFocusChange);
	focusRef.current = onFocusChange;
	useEffect(() => { focusRef.current?.(focused); }, [focused]);
	useEffect(() => () => focusRef.current?.(false), []);
	// Only a token that changes while mounted takes focus: a box mounting
	// for a new question never steals it.
	const focusedToken = useRef(focusToken);
	useEffect(() => {
		if (focusToken === focusedToken.current) return;
		focusedToken.current = focusToken;
		if (isInteractionScopeEligible(fieldRef.current, controller)) fieldRef.current?.focus();
	}, [focusToken, fieldRef, controller]);

	const open = inUse || draft.length > 0 || (images?.length ?? 0) > 0;
	const canAsk = askDisabledReason === null && (draft.trim().length > 0 || (images?.length ?? 0) > 0);
	// Pressing a button must not move focus out of the box: the dictation
	// claim and the caret stay where the learner was typing.
	const keepFocus = (event: { preventDefault(): void }) => event.preventDefault();
	return (
		<div data-testid="question-ask-box" className="border-t border-border/60 p-1.5">
			<div
				data-ask-open={open ? "" : undefined}
				className={cn("rounded-[10px] border border-border/70 bg-background/60 transition-colors focus-within:border-primary/50", !open && "flex items-center")}
			>
				{images && onRemoveImage && <DraftImageStrip images={images} onRemove={onRemoveImage} className="px-2.5 pt-2" />}
				<PathInput
					ref={fieldRef}
					value={draft}
					onValueChange={apply}
					onPasteImages={onPasteImages}
					onFocus={() => {
						setFocused(true);
						inUseRef.current = true;
						setInUse(true);
					}}
					onBlur={(e) => {
						setFocused(false);
						// The window lost focus, not the field: it stays as it is.
						if (e.currentTarget.ownerDocument.activeElement === e.currentTarget) return;
						inUseRef.current = false;
						afterPress(() => setInUse(inUseRef.current));
					}}
					onKeyDown={(e) => {
						if (composingQuestionKey(e) || pluginQuestionKeySuppressed(e)) return;
						if (!isInteractionScopeEligible(e.currentTarget, controller)) return;
						if (e.key === "Escape") {
							controller?.claimEscape(e);
							e.preventDefault();
							e.stopPropagation();
							onEscape?.();
							return;
						}
						// Enter (and the universal Mod+Enter) is ALWAYS claimed here:
						// empty text asks nothing, but must never submit the answer.
						if (e.key === "Enter" && (!e.shiftKey || e.metaKey || e.ctrlKey)) {
							e.preventDefault();
							e.stopPropagation();
							if (canAsk) onAsk();
						}
					}}
					aria-label={t.askBox.ariaLabel}
					placeholder={t.askBox.placeholder}
					className={cn(
						"field-sizing-content lh-input max-h-32 min-h-9 w-full resize-none bg-transparent px-2.5 py-2 outline-none placeholder:text-muted-foreground/70",
						!open && "flex-1 overflow-hidden text-ellipsis whitespace-nowrap",
					)}
				/>
				<div className={cn("flex items-center justify-between gap-2", open ? "p-1" : "pr-0.5")}>
					<span aria-hidden={askDisabledReason === null} className={cn("pl-1.5 text-xs text-muted-foreground", !open && "hidden")}>
						{askDisabledReason !== null ? askReasonText(askDisabledReason, t) : t.askBox.idleHint}
					</span>
					<div className="flex items-center gap-1.5">
						{canHint && (
							<Button
								type="button"
								variant="outline"
								size="sm"
								data-testid="question-hint-button"
								disabled={!hintEnabled || hintPending}
								onPointerDown={keepFocus}
								onMouseDown={keepFocus}
								onClick={onHint}
							>
								<LightbulbIcon aria-hidden className="size-3.5" />
								{t.askBox.hint}
							</Button>
						)}
						<Button
							type="button"
							variant="outline"
							size="sm"
							data-testid="question-ask-button"
							disabled={!canAsk}
							onPointerDown={keepFocus}
							onMouseDown={keepFocus}
							onClick={onAsk}
							className={open ? undefined : "hidden"}
						>
							<MessageCircleQuestionIcon aria-hidden className="size-3.5" />
							{t.askBox.askTeacher}
						</Button>
					</div>
				</div>
			</div>
		</div>
	);
}
