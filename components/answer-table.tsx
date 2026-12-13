"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { readAnswerTable, readContentSpans } from "@/src/core";
import { PathInput } from "@/components/path-input";
import { formulaChord, MathPathText } from "@/components/math-field";
import { useQuestionDockStrings } from "@/components/i18n/question-dock";
import { cn } from "@/lib/utils";

/**
 * THE ANSWER TABLE (owner, 2026-12-13): a free-answer question that wants
 * its answer row by row hands over the column headings, and "Your answer"
 * is this table: the headings fixed, every cell a line of plain text (a
 * formula goes in as `$…$`), and always one empty row at the end to write
 * the next one in. The dock keeps the rows and turns them into the answer's
 * text (core answerTableText).
 *
 * A cell shows its formulas rendered once the caret has left it; with the
 * caret in it, it shows what it holds, the `$…$` source, to edit.
 *
 * Keys in a cell: Enter goes to the same column of the next row, Tab and
 * Shift+Tab to the next and the previous cell, Ctrl/⌘+Enter submits,
 * Ctrl/⌘+M asks for a formula.
 */

export type AnswerTableCell = { row: number; column: number };

/** What the dock asks of the table. */
export interface AnswerTableHandle {
	/** Where dictation and an inserted formula go: the focused cell, else the first empty one. */
	targetCell: () => AnswerTableCell;
	/** A cell's own field. */
	element: (cell: AnswerTableCell) => HTMLElement | null;
}

const TABLE = "w-full table-fixed border-collapse text-sm";
const HEADING = "border-b border-border/70 px-2 py-1.5 text-left align-bottom text-xs font-medium text-muted-foreground";
const ROW = "border-b border-border/50 last:border-b-0";
const CELL = "p-0 align-top";
const DIVIDER = "border-l border-border/50 first:border-l-0";
/** A cell's text box: one line of text, wrapped inside its column (the row grows with it). */
const CELL_TEXT = "lh-input min-h-8 whitespace-pre-wrap break-words px-2 py-1.5";
/** Whether a cell's text has a formula to render. */
const hasFormula = (value: string) => readContentSpans(value).some((span) => span.kind === "math");
/** Narrower than this per column, the table scrolls sideways instead. */
const COLUMN_MIN_REM = 6.5;

/** Focus a cell with its caret at the end of what it holds. */
function focusAtEnd(element: HTMLElement) {
	element.focus();
	try {
		const selection = element.ownerDocument.defaultView?.getSelection?.();
		if (!selection) return;
		const range = element.ownerDocument.createRange();
		range.selectNodeContents(element);
		range.collapse(false);
		selection.removeAllRanges();
		selection.addRange(range);
	} catch {
		// No selection to place: the cell still has the focus.
	}
}

export const AnswerTable = forwardRef<AnswerTableHandle, {
	columns: readonly string[];
	/** The rows, the last one empty (core withSpareRow). */
	rows: ReadonlyArray<readonly string[]>;
	onChange: (cell: AnswerTableCell, value: string) => void;
	/** Ctrl/⌘+Enter in a cell. */
	onSubmit: () => void;
	/** Ctrl/⌘+M in a cell. */
	onFormula: (cell: AnswerTableCell) => void;
	/** Keys the dock handles first (Esc ending dictation); true when handled. */
	onKeyDown?: (event: ReactKeyboardEvent<HTMLElement>) => boolean;
	readOnly?: boolean;
	className?: string;
}>(function AnswerTable({ columns, rows, onChange, onSubmit, onFormula, onKeyDown, readOnly, className }, ref) {
	const t = useQuestionDockStrings();
	const cells = useRef(new Map<string, HTMLDivElement>());
	const focused = useRef<AnswerTableCell | null>(null);
	// The same cell as state: the cell with the caret shows its source.
	const [editing, setEditing] = useState<string | null>(null);
	const id = ({ row, column }: AnswerTableCell) => `${row}:${column}`;
	useImperativeHandle(ref, () => ({
		targetCell: () => {
			if (focused.current) return focused.current;
			for (let row = 0; row < rows.length; row++) {
				const column = rows[row]!.findIndex((value) => !value.trim());
				if (column >= 0) return { row, column };
			}
			return { row: Math.max(0, rows.length - 1), column: 0 };
		},
		element: (cell) => cells.current.get(id(cell)) ?? null,
	}), [rows]);

	const move = (cell: AnswerTableCell) => {
		const element = cells.current.get(id(cell));
		if (!element) return false;
		focusAtEnd(element);
		return true;
	};
	/** The cell `step` places on in reading order. */
	const stepped = ({ row, column }: AnswerTableCell, step: number): AnswerTableCell => {
		const index = row * columns.length + column + step;
		return { row: Math.floor(index / columns.length), column: ((index % columns.length) + columns.length) % columns.length };
	};

	return (
		<div data-testid="answer-table" className={cn("overflow-x-auto", className)}>
			<table className={TABLE} style={{ minWidth: `${columns.length * COLUMN_MIN_REM}rem` }}>
				<thead>
					<tr>
						{columns.map((column, i) => (
							<th key={i} scope="col" className={cn(HEADING, DIVIDER)}><MathPathText text={column} /></th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row, r) => (
						<tr key={r} className={ROW}>
							{columns.map((column, c) => {
								const cell = { row: r, column: c };
								const value = row[c] ?? "";
								// Out of the cell, its formulas show rendered: the field stays
								// on top, unseen, so a click or the Tab still lands in it.
								const rendered = editing !== id(cell) && hasFormula(value);
								return (
									<td key={c} className={cn(CELL, DIVIDER, "relative transition-colors focus-within:bg-primary/[0.06]")}>
										{rendered && <div aria-hidden data-testid="answer-cell-rendered" className={CELL_TEXT}><MathPathText text={value} /></div>}
										<PathInput
											ref={(element) => {
												if (element) cells.current.set(id(cell), element);
												else cells.current.delete(id(cell));
											}}
											singleLine
											fileInsertion={false}
											readOnly={readOnly}
											data-answer-cell={id(cell)}
											aria-label={t.tableCell(r + 1, column)}
											value={value}
											onValueChange={(next) => onChange(cell, next)}
											onFocus={() => { focused.current = cell; setEditing(id(cell)); }}
											onBlur={() => {
												if (focused.current && id(focused.current) === id(cell)) focused.current = null;
												setEditing((current) => (current === id(cell) ? null : current));
											}}
											onKeyDown={(event) => {
												if (onKeyDown?.(event)) return;
												if (formulaChord(event)) {
													event.preventDefault();
													event.stopPropagation();
													onFormula(cell);
													return;
												}
												// Tab / Shift+Tab: the next / previous cell. Tab past the
												// last cell is not the table's: it goes on to the page's
												// next field. Shift+Tab in the first cell stays (the app's
												// global Shift+Tab must not fire from a cell).
												if (event.key === "Tab" && !event.altKey && !event.metaKey && !event.ctrlKey) {
													if (!move(stepped(cell, event.shiftKey ? -1 : 1)) && !event.shiftKey) return;
													event.preventDefault();
													event.stopPropagation();
													return;
												}
												if (event.key !== "Enter") return;
												// A cell's Enter is the table's own: never the card's submit.
												event.preventDefault();
												event.stopPropagation();
												if (event.metaKey || event.ctrlKey) onSubmit();
												else if (!event.shiftKey) move({ row: r + 1, column: c });
											}}
											className={cn("overflow-x-hidden", CELL_TEXT, rendered && "absolute inset-0 overflow-hidden opacity-0")}
										/>
									</td>
								);
							})}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
});

/** A submitted table answer, shown as the table it was written in (math
 *  rendered, read-only). Text that is not this table shows as `fallback`. */
export function SubmittedAnswerTable({ columns, text, fallback, className }: { columns: readonly string[]; text: string; fallback: ReactNode; className?: string }) {
	const rows = useMemo(() => readAnswerTable(columns, text), [columns, text]);
	if (!rows || rows.length === 0) return <>{fallback}</>;
	return (
		<div data-testid="submitted-answer-table" className={cn("overflow-x-auto whitespace-normal", className)}>
			<table className={TABLE} style={{ minWidth: `${columns.length * COLUMN_MIN_REM}rem` }}>
				<thead>
					<tr>
						{columns.map((column, i) => (
							<th key={i} scope="col" className={cn(HEADING, DIVIDER)}><MathPathText text={column} /></th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row, r) => (
						<tr key={r} className={ROW}>
							{row.map((value, c) => (
								<td key={c} className={cn(CELL, DIVIDER, "px-2 py-1.5 break-words")}><MathPathText text={value} /></td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
