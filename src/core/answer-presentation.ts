/** Read-only provenance for historical question cards. Never persist this
 * projection: answer identities, ordering, grading, and learner text remain
 * the recorded facts; only model-authored display text comes from the call. */
import { displayedOptionLetter, normalizeOptions, optionLetterAt, optionWhys, questionDisplayOptions, type QuestionAnswerData } from "./question-core.ts";
import { parseAskInput, parseExplainInput, parseQuizInput } from "./tool-parts.ts";
import { repairMathForDisplay } from "./math-delims.ts";

/** The options of a paused or skipped question as its card showed them
 *  (owner, 2026-12-13): rebuilt from the call in the dock's order, since
 *  such a record carries none. `mark` is the dock's letter, or the option's
 *  number where the dock gave no letters. Never the key. Empty for any
 *  other record, a free-text question, or a call that does not parse. */
export function unansweredOptions(answer: QuestionAnswerData, input: unknown, toolCallId: string | undefined): { mark: string; label: string }[] {
	if ((!answer.dismissed && !answer.aside) || !toolCallId) return [];
	const source = answer.kind === "quiz" ? parseQuizInput(input) : answer.kind === "ask" ? parseAskInput(input) : undefined;
	if (!source?.options?.length) return [];
	const { options, optionOrder } = questionDisplayOptions(source.options, answer.kind, source.multiSelect === true, toolCallId);
	return options.map((option, i) => ({ mark: displayedOptionLetter(optionOrder, i + 1) ?? String(i + 1), label: option.label }));
}

/** Read-only lettering for the transcript and the side-chat lesson view.
 *  Older rows already have their display indices; the call only verifies
 *  eligibility. Never shuffle again or synthesize a model-result mapping. */
export function answeredOptionLetters(answer: QuestionAnswerData, input: unknown): ReadonlyMap<number, string> {
	const letters = new Map<number, string>();
	const options = answer.options;
	if (answer.dismissed || answer.aside || !options?.length) return letters;
	if (answer.optionOrder) {
		for (const { index } of options) {
			const letter = displayedOptionLetter(answer.optionOrder, index);
			if (letter) letters.set(index, letter);
		}
		return letters;
	}
	if (!optionLetterAt(options.length) || options.some(({ index }, i) => index !== i + 1)) return letters;
	const source = answer.kind === "quiz" ? parseQuizInput(input) : answer.kind === "ask" ? parseAskInput(input) : undefined;
	if (!source || source.multiSelect || source.options?.length !== options.length) return letters;
	for (const { index } of options) letters.set(index, optionLetterAt(index)!);
	return letters;
}

export function answerForPresentation(answer: QuestionAnswerData, input: unknown): QuestionAnswerData {
	// A dismissal or a paused question has no key, options or verdict to project.
	if (answer.dismissed || answer.aside) return answer;
	const quiz = answer.kind === "quiz" ? parseQuizInput(input) : undefined;
	const explain = answer.kind === "explain" ? parseExplainInput(input) : undefined;
	const source = quiz ?? explain ?? (answer.kind === "ask" ? parseAskInput(input) : undefined);
	if (!source) return answer;
	const projected = { ...answer, questionText: source.question };
	if (quiz) projected.explanation = quiz.explanation;
	if (explain) projected.committed = explain.correctAnswer;
	if (!answer.options?.length || !("options" in source) || !source.options?.length) return projected;

	const original = normalizeOptions(source.options);
	const saved = answer.options;
	const bindings = new Map<number, number>(); // saved position -> original position
	const used = new Set<number>();
	const bindUnique = (candidates: number[][]) => {
		for (let si = 0; si < saved.length; si++) {
			if (bindings.has(si)) continue;
			const possible = candidates[si]!.filter((oi) => !used.has(oi));
			if (possible.length !== 1) continue;
			const oi = possible[0]!;
			// Two saved rows claiming the same source are ambiguous, even if
			// each row independently has just one candidate.
			if (candidates.some((other, sj) => sj !== si && !bindings.has(sj) && other.includes(oi))) continue;
			bindings.set(si, oi);
			used.add(oi);
		}
	};
	// Selected-answer values are stable identities when the record retained
	// them. Do not normalize those values, recompute a shuffle, or regrade.
	bindUnique(saved.map((option) => {
		const values = answer.answers.filter((a) => a.index === option.index).map((a) => a.value);
		return original.flatMap((o, oi) => values.includes(o.value) ? [oi] : []);
	}));
	const recoveredLabels = original.map((o) => repairMathForDisplay(o.label));
	bindUnique(saved.map((option) => original.flatMap((o, oi) =>
		o.label === option.label || recoveredLabels[oi] === option.label ? [oi] : [])));
	// A bijection with one remaining pair has no ordering ambiguity. With
	// multiple unmatched rows, keep their snapshots rather than guess.
	if (saved.length === original.length && bindings.size === saved.length - 1) {
		const si = saved.findIndex((_, i) => !bindings.has(i));
		const oi = original.findIndex((_, i) => !used.has(i));
		bindings.set(si, oi);
	}
	// A quiz option's own explanation rides its option, so it follows the
	// order the card showed. An option the call cannot be matched to has none.
	const whys = quiz ? optionWhys(quiz.options) : undefined;
	projected.options = saved.map((option, si) => {
		const oi = bindings.get(si);
		if (oi === undefined) return option;
		const why = whys?.get(original[oi]!.value);
		return { ...option, label: original[oi]!.label, ...(why ? { why } : {}) };
	});
	return projected;
}

export interface OptionReason { index: number; label: string; correct: boolean; why: string }

/** A quiz's per-option explanations in the order its card showed the
 *  options: one row per option that has one. `shown` is the answer as
 *  answerForPresentation returns it. */
export function optionReasons(shown: QuestionAnswerData): OptionReason[] {
	if (shown.kind !== "quiz" || shown.dismissed || shown.aside) return [];
	const correct = new Set(shown.correctIndices ?? []);
	return (shown.options ?? []).flatMap((option) => option.why
		? [{ index: option.index, label: option.label, correct: correct.has(option.index), why: option.why }] : []);
}

/** The explanation with the per-option explanations under it, as one
 *  markdown text: for the places that keep a question's explanation as text
 *  (the mistakes book and what it exports). */
export function explanationWithReasons(shown: QuestionAnswerData): string | undefined {
	const hang = (text: string) => text.trim().replace(/\n/g, "\n  ");
	const list = optionReasons(shown).map((reason) => `- ${reason.correct ? "✓" : "✗"} ${hang(reason.label)}\n\n  ${hang(reason.why)}`).join("\n");
	return [shown.explanation?.trim(), list].filter(Boolean).join("\n\n") || undefined;
}
