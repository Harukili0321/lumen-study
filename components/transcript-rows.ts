import type { LhViewMessage } from "@/src/core";

export function isSubagentSteer(message: LhViewMessage): boolean {
	return (message.metadata as { subagentResult?: unknown } | undefined)?.subagentResult != null;
}

/** Keep the latest learner turn and any live tail fully laid out. Background
 * deliveries and aborts carry teacher-facing text, not a new learner turn. */
/**
 * The rows that are history when the session opens: everything before the
 * newest learner turn. Only these rows are contained
 * (`data-older-transcript-row`, globals.css: content-visibility with an
 * 800px estimate until the browser has measured the row).
 *
 * A row shown live is never contained afterwards, although a later learner
 * message makes it history too. Containment switched on for a row that is
 * off screen replaces its real height with the estimate until it scrolls
 * back into view, so every learner message, sent or interjected mid-turn,
 * shifted the transcript: it showed a place far above, then scrolled back
 * (owner report, 2026-12-15). A reopened session contains those rows.
 */
export function historyRowIds(messages: readonly LhViewMessage[]): ReadonlySet<string> {
	const from = newestLearnerTurnFrom(messages);
	return new Set(messages.slice(0, Math.max(0, from)).flatMap((message) => (message.id ? [message.id] : [])));
}

export function newestLearnerTurnFrom(messages: readonly LhViewMessage[]): number {
	return messages.findLastIndex((message) => message.role === "user" && !isSubagentSteer(message)
		&& message.parts.some((part) => part.type === "text" || part.type === "image"));
}
