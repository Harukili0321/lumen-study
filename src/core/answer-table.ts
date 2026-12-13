/** The answer table (owner, 2026-12-13): a free-answer question that wants
 * its answer written row by row in fixed columns hands over the column
 * headings (`answerColumns`), and the card shows "Your answer" as a table:
 * the headings fixed, the rows his own, as many as he writes. What is sent,
 * graded and kept as the draft is that table as Markdown. Teach-phase
 * `explain` only. Pure, so the dock, the cards and the tests share it. */
import { readContentSpans } from "./content-reader.ts";

export const ANSWER_COLUMNS_MIN = 2;
export const ANSWER_COLUMNS_MAX = 6;

/** A column separator as a question's text writes one: the ASCII bar or the full-width one. */
const BAR = /[|｜]/;

/** The headings, trimmed, when they make a table: 2–6 of them, none empty,
 * none repeated, none with a bar or a line break. Else null. */
function headings(value: unknown): string[] | null {
	if (!Array.isArray(value) || value.length < ANSWER_COLUMNS_MIN || value.length > ANSWER_COLUMNS_MAX) return null;
	const columns: string[] = [];
	for (const item of value) {
		if (typeof item !== "string") return null;
		const heading = item.trim();
		if (!heading || BAR.test(heading) || /[\r\n]/.test(heading) || columns.includes(heading)) return null;
		columns.push(heading);
	}
	return columns;
}

/** The answer table's column headings for a question call: [] when the
 * question has none (any tool but the teacher's `explain`, a numeric
 * answer, a fill-in form, headings that make no table). */
export function answerColumnsOf(tool: string | undefined, input: unknown): string[] {
	if (tool !== "explain" || !input || typeof input !== "object") return [];
	const { answerColumns, format, thinkingTemplate } = input as { answerColumns?: unknown; format?: unknown; thinkingTemplate?: unknown };
	if (format === "numeric" || (typeof thinkingTemplate === "string" && thinkingTemplate.trim())) return [];
	return headings(answerColumns) ?? [];
}

/** The lines of authored text that read as prose: math and code masked out
 * (their bars are not separators), Markdown tables left out (given data). */
function proseLines(text: string): string[] {
	const masked = readContentSpans(text).map((span) => (span.kind === "prose" ? span.raw : "")).join("");
	const lines = masked.split(/\r?\n/);
	const rule = (line: string) => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line) && line.includes("-") && line.includes("|");
	const inTable = new Set<number>();
	lines.forEach((line, i) => {
		if (i === 0 || !rule(line) || !lines[i - 1]!.includes("|")) return;
		inTable.add(i - 1);
		for (let j = i; j < lines.length && lines[j]!.includes("|"); j++) inTable.add(j);
	});
	return lines.filter((_, i) => !inTable.has(i));
}

/** A line that spells a row format out: three or more items separated by bars. */
const rowFormatLine = (line: string) => line.replace(/\\[|｜]/g, "").split(BAR).filter((item) => item.trim()).length >= 3;

/** The call-boundary rules (owner, 2026-12-13). The headings must make a
 * table; a table answer is free text, so it goes with neither a numeric
 * answer nor a fill-in form; and a row format spelled out in the question
 * or its details (a prose line of three or more items separated by |)
 * leaves the learner retyping it, so such a question without
 * `answerColumns` goes back to the teacher. Call time only: the display
 * parse never runs it, so old records still render. */
export function answerColumnsProblems(input: { question?: string; details?: string; answerColumns?: unknown; thinkingTemplate?: string; format?: string }): string[] {
	const problems: string[] = [];
	if (input.answerColumns !== undefined) {
		if (!headings(input.answerColumns)) {
			problems.push(
				`answerColumns takes ${ANSWER_COLUMNS_MIN}–${ANSWER_COLUMNS_MAX} column headings: each one short and different from the others, none empty, ` +
					"and no | or line break inside a heading.",
			);
		}
		if (input.format === "numeric") {
			problems.push('answerColumns needs a free-text answer — with format "numeric" his answer is one value. Keep one of the two.');
		}
		if ((input.thinkingTemplate ?? "").trim()) {
			problems.push(
				"answerColumns and thinkingTemplate cannot go together — his answer is either a table he fills row by row (answerColumns) " +
					"or a fill-in form (thinkingTemplate). Keep one of the two.",
			);
		}
		return problems;
	}
	// A numeric answer is one value: it has no table to move a format into.
	if (input.format === "numeric") return problems;
	const spelledOut = (["question", "details"] as const).find((field) => proseLines(input[field] ?? "").some(rowFormatLine));
	if (spelledOut) {
		problems.push(
			`${spelledOut} spells out a row format (a line of items separated by |) for him to retype — give those column headings in answerColumns ` +
				"(he gets a table with them and adds the rows himself), take the format line out, and send the question again.",
		);
	}
	return problems;
}

// ─── the table as text ───────────────────────────────────────────────────────

/** Bars inside a formula, as commands: `|` is \vert, `\|` is \Vert. */
function mathBars(body: string): string {
	let out = "";
	for (let i = 0; i < body.length; i++) {
		const c = body[i]!;
		const double = c === "\\" && body[i + 1] === "|";
		if (c === "\\" && !double) { out += c + (body[i + 1] ?? ""); i++; continue; }
		if (!double && c !== "|") { out += c; continue; }
		if (double) i++;
		// A space keeps the command apart from a letter that follows it.
		out += (double ? "\\Vert" : "\\vert") + (/[A-Za-z]/.test(body[i + 1] ?? "") ? " " : "");
	}
	return out;
}

/** A bar in words, escaped as Markdown reads it: the bar as \|, and the
 * backslashes right before it doubled, so they stay backslashes. */
const escapeBars = (text: string) => text.replace(/(\\*)\|/g, (_bar, slashes: string) => slashes + slashes + "\\|");

/** One cell as it is sent: one line, and no bar that would split the row
 * (escaped in words, a command in a formula). */
function cellText(value: string): string {
	const line = value.replace(/\s*[\r\n]+\s*/g, " ").trim();
	if (!line.includes("|")) return line;
	return readContentSpans(line).map((span) => (span.kind === "math" ? span.open + mathBars(span.body) + span.close : escapeBars(span.raw))).join("");
}

const rowLine = (cells: readonly string[]) => `| ${cells.join(" | ")} |`;
const headerLines = (columns: readonly string[]) => [rowLine(columns), rowLine(columns.map(() => "---"))];

/** The table as Markdown: the headings, then every row that has something
 * in it; "" while no cell is filled (nothing sent, nothing to submit). */
export function answerTableText(columns: readonly string[], rows: ReadonlyArray<readonly string[]>): string {
	const filled = rows
		.map((row) => columns.map((_, i) => cellText(row[i] ?? "")))
		.filter((row) => row.some((cell) => cell));
	if (filled.length === 0) return "";
	return [...headerLines(columns), ...filled.map(rowLine)].join("\n");
}

/** The rows the card edits: those given, each as wide as the table, and
 * always one empty row at the end to write the next one in. */
export function withSpareRow(rows: ReadonlyArray<readonly string[]>, width: number): string[][] {
	const out = rows.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ""));
	if (out.length === 0 || out[out.length - 1]!.some((cell) => cell.trim())) out.push(Array.from({ length: width }, () => ""));
	return out;
}

/** The cells of one sent row; null when the line is not a row. */
function rowCells(line: string): string[] | null {
	const text = line.trim();
	if (text.length < 2 || !text.startsWith("|") || !text.endsWith("|")) return null;
	const cells: string[] = [];
	let cell = "";
	for (let i = 1; i < text.length; i++) {
		const c = text[i]!;
		if (c === "|") { cells.push(cell.trim()); cell = ""; continue; }
		if (c !== "\\") { cell += c; continue; }
		// Backslashes before a bar come in escaped pairs; an odd one left
		// over escapes the bar. Anywhere else they are themselves.
		let run = 1;
		while (text[i + run] === "\\") run++;
		const beforeBar = text[i + run] === "|";
		cell += "\\".repeat(beforeBar ? Math.floor(run / 2) : run);
		i += run - 1;
		if (beforeBar && run % 2 === 1) { cell += "|"; i++; }
	}
	return cell === "" ? cells : null;
}

/** The rows back from a sent table (a restored draft, an answered card);
 * [] for no text, null when the text is not this table. */
export function readAnswerTable(columns: readonly string[], text: string): string[][] | null {
	if (!text.trim()) return [];
	const lines = text.trim().split(/\r?\n/);
	const [header, rule] = headerLines(columns);
	if (lines.length < 3 || lines[0] !== header || lines[1] !== rule) return null;
	const rows: string[][] = [];
	for (const line of lines.slice(2)) {
		const cells = rowCells(line);
		if (!cells || cells.length !== columns.length) return null;
		rows.push(cells);
	}
	return rows;
}
