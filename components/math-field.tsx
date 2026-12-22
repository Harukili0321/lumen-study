"use client";

import katex from "katex";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { MenuShell } from "@/components/menu-shell";
import { useOptionalInteractionLayers } from "@/components/interaction-layers";
import type { MathfieldElement } from "mathlive";
import { IS_MAC, mathPlainText, readContentSpans } from "@/src/core";
import { PathText } from "@/components/file-path-chip";
import { cn } from "@/lib/utils";
import { useQuestionDockStrings } from "@/components/i18n/question-dock";

/**
 * FORMULA INPUT (owner, 2026-12-06): the card's math boxes — the thinking
 * template's blanks and a numeric question's answer — are MathLive fields:
 * "/" makes a fraction, "sqrt" a root, ^ and _ scripts, the box shows the
 * typeset formula. The value is LaTeX. No virtual keyboard, no menu: the
 * keyboard alone. MathLive loads on first use, client-side only; its fonts
 * are the KaTeX fonts the app's stylesheet already declares (no CDN), and
 * it plays no sounds.
 */

let loading: Promise<typeof import("mathlive")> | null = null;

/** MathLive, configured: before the first field exists (the font and sound
 *  settings only apply to fields created after them). */
export function loadMathLive(): Promise<typeof import("mathlive")> {
	loading ??= import("mathlive").then((mathlive) => {
		const { MathfieldElement } = mathlive;
		MathfieldElement.fontsDirectory = null;
		MathfieldElement.soundsDirectory = null;
		MathfieldElement.keypressSound = null;
		MathfieldElement.plonkSound = null;
		return mathlive;
	}).catch((error: unknown) => {
		loading = null;
		throw error;
	});
	return loading;
}

/** Spoken words as LaTeX text: `\text{…}` with TeX's specials escaped. */
export function latexText(text: string): string {
	const escaped = text.replace(/[\\{}$%#&_^~]/g, (c) =>
		c === "\\" ? "\\textbackslash{}" : c === "^" ? "\\textasciicircum{}" : c === "~" ? "\\textasciitilde{}" : "\\" + c);
	return `\\text{${escaped}}`;
}

/** A formula value as the text that is sent: `$…$`, or "" when empty. */
export function wrapMath(latex: string): string {
	const body = latex.trim();
	return body ? `$${body}$` : "";
}

/** The field's LaTeX back from sent text (`$…$`); text without the
 *  dollars (an older plain-text draft) is taken as it is. */
export function unwrapMath(text: string): string {
	const trimmed = text.trim();
	const match = /^\$(?!\$)([\s\S]*[^\\])\$$/.exec(trimmed);
	return match ? match[1]!.trim() : trimmed;
}

/** Focus a field at once. MathLive's own focus() moves the keyboard 60 ms
 *  later, so keys typed right after Tab would land in the box just left;
 *  focusing its keyboard sink (MathLive 0.111, pinned) takes them now. */
function focusNow(mf: MathfieldElement) {
	const sink = mf.shadowRoot?.querySelector<HTMLElement>(".ML__keyboard-sink");
	if (sink) sink.focus({ preventScroll: true });
	else mf.focus();
}

/** Keep MathLive's keyboard sink at the caret while an input method composes.
 *  On compositionstart MathLive moves the sink (`position: fixed`) to the
 *  caret's window coordinates one frame later. Under an ancestor with a
 *  transform (the dock's `translate`) those coordinates count from that
 *  ancestor, so the sink landed below the window: the browser scrolled the
 *  whole session up to reveal it, and the candidate list opened far from the
 *  box. The old position is dropped first, so only a fresh one is corrected. */
function keepSinkAtCaret(mf: MathfieldElement) {
	const sink = mf.shadowRoot?.querySelector<HTMLElement>(".ML__keyboard-sink");
	if (!sink) return;
	sink.style.left = "";
	sink.style.top = "";
	// Queued after MathLive's own frame callback: same frame, before paint.
	requestAnimationFrame(() => {
		const left = Number.parseFloat(sink.style.left);
		const top = Number.parseFloat(sink.style.top);
		if (!Number.isFinite(left) || !Number.isFinite(top)) return;
		const box = sink.getBoundingClientRect();
		sink.style.left = `${left - (box.left - left)}px`;
		sink.style.top = `${top - (box.top - top)}px`;
	});
}

export interface MathFieldHandle {
	focus: () => void;
	/** Focus and select everything (Tab into a box). */
	select: () => void;
	/** Dictation: the words as formula text at the caret. */
	insertText: (text: string) => void;
}

export const MathField = forwardRef<MathFieldHandle, {
	/** LaTeX. */
	value: string;
	onChange: (latex: string) => void;
	/** Runs in the capture phase, before MathLive sees the key: stop it
	 *  (preventDefault + stopPropagation) to keep it from the field. */
	onKeyDownCapture?: (event: ReactKeyboardEvent<HTMLSpanElement>) => void;
	onFocus?: (event: ReactFocusEvent<HTMLSpanElement>) => void;
	onBlur?: (event: ReactFocusEvent<HTMLSpanElement>) => void;
	readOnly?: boolean;
	autoFocus?: boolean;
	/** Plain text shown while empty. */
	placeholder?: string;
	ariaLabel?: string;
	className?: string;
	"data-testid"?: string;
	"data-template-blank"?: number;
}>(function MathField({ value, onChange, onKeyDownCapture, onFocus, onBlur, readOnly, autoFocus, placeholder, ariaLabel, className, ...data }, ref) {
	const host = useRef<HTMLSpanElement>(null);
	const field = useRef<MathfieldElement | null>(null);
	// The last value the field and the prop agreed on: an outside change
	// (a restored draft, a reset) is written into the field, the field's own
	// edits are not written back (that would move the caret).
	const known = useRef(value);
	const latest = useRef({ value, onChange, readOnly, ariaLabel, autoFocus, placeholder });
	latest.current = { value, onChange, readOnly, ariaLabel, autoFocus, placeholder };
	/** The field's value to the owner when it moved. MathLive fires no
	 *  "input" for every edit (a completed shortcut — "sqrt" becoming a
	 *  root — changes the value silently), so this also runs on keyup,
	 *  caret moves and blur, and before the owner's own key handling. */
	const sync = () => {
		const mf = field.current;
		if (!mf || mf.value === known.current) return;
		known.current = mf.value;
		latest.current.onChange(mf.value);
	};

	useEffect(() => {
		let gone = false;
		let created: MathfieldElement | null = null;
		void loadMathLive().then(({ MathfieldElement }) => {
			if (gone || !host.current) return;
			const mf = new MathfieldElement();
			mf.mathVirtualKeyboardPolicy = "manual";
			mf.readOnly = !!latest.current.readOnly;
			if (latest.current.ariaLabel) mf.setAttribute("aria-label", latest.current.ariaLabel);
			if (latest.current.placeholder) mf.placeholder = latexText(latest.current.placeholder);
			mf.value = latest.current.value;
			known.current = latest.current.value;
			for (const type of ["input", "change", "selection-change", "keyup", "focusout"]) mf.addEventListener(type, sync);
			mf.addEventListener("compositionstart", () => keepSinkAtCaret(mf));
			// No menu (its button is hidden by CSS; this also drops the
			// right-click menu). Only settable once the field is mounted.
			mf.addEventListener("mount", () => { mf.menuItems = []; }, { once: true });
			host.current.appendChild(mf);
			created = mf;
			field.current = mf;
			if (latest.current.autoFocus) focusNow(mf);
		}).catch((error: unknown) => { console.error("Formula field failed to load", error); });
		return () => {
			gone = true;
			created?.remove();
			field.current = null;
		};
	}, []);

	useEffect(() => {
		const mf = field.current;
		if (!mf || value === known.current) return;
		known.current = value;
		mf.value = value;
	}, [value]);

	useEffect(() => {
		if (field.current) field.current.readOnly = !!readOnly;
	}, [readOnly]);

	useImperativeHandle(ref, () => ({
		focus: () => { if (field.current) focusNow(field.current); },
		select: () => {
			const mf = field.current;
			if (!mf) return;
			focusNow(mf);
			mf.executeCommand("selectAll");
		},
		insertText: (text: string) => {
			const words = text.trim();
			if (!words) return;
			const mf = field.current;
			if (!mf) {
				const next = latest.current.value.trim() ? `${latest.current.value} ${latexText(words)}` : latexText(words);
				latest.current.onChange(next);
				return;
			}
			const spaced = mf.value.trim() ? ` ${words}` : words;
			mf.insert(latexText(spaced), { format: "latex", insertionMode: "replaceSelection", selectionMode: "after", silenceNotifications: true });
			known.current = mf.value;
			latest.current.onChange(mf.value);
		},
	}), []);

	return (
		<span
			ref={host}
			{...data}
			onKeyDownCapture={(event) => { sync(); onKeyDownCapture?.(event); }}
			onFocus={onFocus}
			onBlur={onBlur}
			className={cn("lh-math-field inline-block align-middle", className)}
		/>
	);
});

/** The insert-formula chord: Ctrl+M (⌘M on a Mac). */
export const FORMULA_CHORD_LABEL = IS_MAC ? "⌘M" : "Ctrl+M";
/** Submit from a field whose plain Enter means something else (the answer table): Ctrl+Enter (⌘↵ on a Mac). */
export const SUBMIT_CHORD_LABEL = IS_MAC ? "⌘↵" : "Ctrl+↵";
export function formulaChord(event: { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): boolean {
	const mod = IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
	return mod && !event.altKey && !event.shiftKey && (event.key.toLowerCase() === "m" || event.code === "KeyM");
}

/** The text fields' "insert formula" row (owner, 2026-12-06): opened by
 *  the field's Formula button or Ctrl/⌘+M, a formula box; Enter inserts it
 *  as `$…$` at the field's caret, Esc cancels. */
export function FormulaInsertRow({ onInsert, onCancel, claimEscape, className }: {
	/** The formula as text (`$…$`). */
	onInsert: (text: string) => void;
	onCancel: () => void;
	/** Esc is this row's: the dock claims it (no turn abort behind it). */
	claimEscape?: (event: ReactKeyboardEvent<HTMLSpanElement>) => void;
	className?: string;
}) {
	const t = useQuestionDockStrings().formulaRow;
	const [latex, setLatex] = useState("");
	const latexRef = useRef(latex);
	const insert = () => {
		const text = wrapMath(latexRef.current);
		if (text) onInsert(text);
		else onCancel();
	};
	return (
		<div data-testid="formula-insert-row" className={cn("flex items-center gap-2 rounded-md border border-border bg-background px-2 py-1", className)}>
			<MathField
				autoFocus
				ariaLabel={t.ariaLabel}
				placeholder={t.placeholder}
				value={latex}
				onChange={(next) => { latexRef.current = next; setLatex(next); }}
				onKeyDownCapture={(event) => {
					if (event.nativeEvent.isComposing) return;
					if (event.key === "Escape") {
						event.preventDefault();
						event.stopPropagation();
						claimEscape?.(event);
						onCancel();
						return;
					}
					if (event.key === "Enter" && !event.shiftKey) {
						event.preventDefault();
						event.stopPropagation();
						insert();
					}
				}}
				className="lh-math-field-wide block min-w-0 flex-1 text-sm"
			/>
			<span aria-hidden className="shrink-0 text-xs text-muted-foreground">{t.hint}</span>
		</div>
	);
}

/** A learner's submitted text: its formulas ($…$, \(…\), $$…$$) rendered,
 *  the rest as PathText (paths and citations as chips). */
export function MathPathText({ text }: { text: string }) {
	const spans = useMemo(() => readContentSpans(text), [text]);
	if (!spans.some((span) => span.kind === "math")) return <PathText text={text} />;
	return <>{spans.map((span, i) => span.kind === "math" ? <StaticMath key={i} latex={span.body} /> : <PathText key={i} text={span.raw} />)}</>;
}

/** A formula shown read-only: KaTeX, else its plain text. */
export function StaticMath({ latex, display = false, className }: { latex: string; display?: boolean; className?: string }) {
	const html = useMemo(() => {
		if (!latex.trim()) return "";
		try {
			return katex.renderToString(latex, { throwOnError: true, displayMode: display, output: "html", strict: false, trust: false });
		} catch {
			return null;
		}
	}, [latex, display]);
	if (html === null) return <span className={className}>{mathPlainText(latex)}</span>;
	// dangerouslySetInnerHTML: KaTeX output of the learner's own formula, trust off
	return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** How a formula edit ended: by its own keys (Enter/Esc: the field takes
 *  the caret back, after the formula), or by a click elsewhere (the click
 *  keeps its own target and caret). */
export type MathChipDone = "key" | "outside";

/** A formula in a text field (owner, 2026-12-17): its `$…$` shown typeset,
 *  atomic like a path chip. A click opens a formula box under it with the
 *  formula: Enter applies the edit (an emptied box removes the formula),
 *  Esc cancels, a click elsewhere applies it. `onDone` gets the new source,
 *  or null for no change. The field owns `editing`, so an open box survives
 *  the field repainting its chips. */
export function MathChip({ latex, display, open: openDelimiter, close, readOnly, editing, onOpen, onDone }: {
	latex: string;
	display: boolean;
	open: string;
	close: string;
	readOnly: boolean;
	editing: boolean;
	onOpen: () => void;
	onDone: (source: string | null, how: MathChipDone) => void;
}) {
	const t = useQuestionDockStrings().formulaRow;
	const controller = useOptionalInteractionLayers();
	const chipRef = useRef<HTMLButtonElement>(null);
	const boxRef = useRef<HTMLDivElement>(null);
	const draft = useRef(latex);
	useEffect(() => { if (editing) draft.current = latex; }, [editing, latex]);
	/** The edit's new source, or null for none. */
	const result = (apply: boolean): string | null => {
		const next = draft.current.trim();
		if (!apply || next === latex) return null;
		return next ? (display ? `${openDelimiter}\n${next}\n${close}` : `${openDelimiter}${next}${close}`) : "";
	};
	const latest = useRef({ result, onDone });
	latest.current = { result, onDone };
	useEffect(() => {
		if (!editing) return;
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Node) || chipRef.current?.contains(target) || boxRef.current?.contains(target)) return;
			const { result: read, onDone: done } = latest.current;
			const source = read(true);
			const field = chipRef.current?.closest('[role="textbox"]');
			// Outside this field (another control, a Submit): apply now, so the
			// click acts on the edited text. Inside it (another formula, the
			// text): applying repaints the field's chips, which would detach
			// the click's own target, so apply once the click has landed.
			if (!field?.contains(target)) { done(source, "outside"); return; }
			const later = () => {
				document.removeEventListener("pointerup", later, true);
				document.removeEventListener("pointercancel", later, true);
				setTimeout(() => done(source, "outside"), 0);
			};
			document.addEventListener("pointerup", later, true);
			document.addEventListener("pointercancel", later, true);
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		return () => document.removeEventListener("pointerdown", onPointerDown, true);
	}, [editing]);
	const finish = (apply: boolean) => onDone(result(apply), "key");
	return (
		<>
			<button
				ref={chipRef}
				type="button"
				data-testid="math-chip"
				aria-label={t.chip(latex)}
				title={readOnly ? latex : t.chip(latex)}
				disabled={readOnly}
				aria-expanded={editing}
				onPointerDown={(event) => event.preventDefault()}
				onClick={() => {
					if (readOnly || editing) return;
					onOpen();
				}}
				className={cn(
					"lh-math-chip mx-px inline-block max-w-full rounded px-0.5 align-middle text-inherit enabled:cursor-pointer enabled:hover:bg-muted/70 disabled:cursor-text",
					editing && "bg-muted/70 ring-1 ring-primary/50",
				)}
			>
				<StaticMath latex={latex} display={display} />
			</button>
			{editing && (
				<MenuShell anchorRef={chipRef} testid="math-chip-editor" preferredSide="down" align="left" menuClass="w-80 max-w-[calc(100vw-16px)] rounded-lg border bg-popover p-1.5 shadow-xl" onClose={() => { finish(false); return "closed"; }}>
					<div ref={boxRef} className="flex items-center gap-2">
						<MathField
							autoFocus
							ariaLabel={t.ariaLabel}
							placeholder={t.placeholder}
							value={latex}
							onChange={(next) => { draft.current = next; }}
							onKeyDownCapture={(event) => {
								if (event.nativeEvent.isComposing) return;
								if (event.key === "Escape") {
									event.preventDefault();
									event.stopPropagation();
									controller?.claimEscape(event);
									finish(false);
									return;
								}
								if (event.key === "Enter" && !event.shiftKey) {
									event.preventDefault();
									event.stopPropagation();
									finish(true);
								}
							}}
							className="lh-math-field-wide block min-w-0 flex-1 text-sm"
						/>
						<span aria-hidden className="shrink-0 text-xs text-muted-foreground">{t.editHint}</span>
					</div>
				</MenuShell>
			)}
		</>
	);
}
