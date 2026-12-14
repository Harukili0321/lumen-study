/**
 * SIDE QUESTIONS: #487's durable threads and quoted visible-lesson model
 * context, combined with #451's shared floating companion and selection.
 *
 * One explanation and its associated question share a tool-less helper
 * conversation. UI history lives in `ChatRecord.sideChats`; main requests
 * append every thread's newly observed exchanges to native history. Published
 * text never changes; later replies and continuations arrive as new entries.
 *
 * This module is the pure half: input validation, thread lookup, and the
 * side model's view of the lesson. The lesson is handed over as a QUOTED
 * DOCUMENT inside the first user turn, never as the model's own history —
 * a forked transcript reads the teacher's words as its own and gets
 * role-confused (the 2026-09-27 side-chat ideation finding).
 *
 * SPOILER RULE (owner, 2026-11-02): the open check (an answerable question
 * call with no result) and the active practice problem appear WITHOUT their
 * hidden half — no answer key, explanation, committed answer or model
 * solution. Answered checks and concluded problems appear in full.
 *
 * Browser-safe: pure logic + types, no node builtins.
 */

import type { AssistantMessage, ToolResultMessage } from "@earendil-works/pi-ai";
import type { ChatRecord, ImageSnapshot, SideChatAnchor, SideChatMessage, SideChatPdfPin, SideChatThread } from "./contracts/chat.ts";
import type { LhMarkerMessage, LhMessage } from "./native-messages.ts";
import type { LhViewMessage, LhViewPart } from "./view.ts";
import { continuesText, seamsOf } from "./view.ts";
import {
	activeProblemOf,
	failedOutputCallIds,
	newMessageId,
	PRACTICE_CONCLUDE_TOOL,
	PRACTICE_PROBLEM_TOOL,
	questionCallsOf,
	pluginQuestionResultMatches,
	recapTextBlocks,
	SEND_TO_USER_TOOL,
	sendToUserText,
	userFacingTextOf,
} from "./native-messages.ts";
import { activeCompactionOf, keptIndexFor } from "./compaction.ts";
import { citationsToReadableText, collectCitations } from "./citations.ts";
import { messageMarkdown } from "./session-markdown.ts";
import { answeredOptionLetters, answerForPresentation, optionReasons } from "./answer-presentation.ts";
import { displayedOptionLetter, questionDisplayOptions, type QuestionAnswerData } from "./question-core.ts";
import { QUESTION_TOOLS, toolQuestionKind } from "./pending.ts";
import { parseQuestionInput } from "./tool-parts.ts";
import { readPluginQuestionMessageAnnotation, readPluginQuestionAnswer, readPluginQuestionCancellation } from "./plugin-questions.ts";
import { pluginProblemForCall, readPluginProblemSubmission } from "./plugin-problems.ts";

// ─── shared segment identity and main-agent history ──────────────────────────

/** One explanation and its check share a thread. Native assistant steps and
 * tool traffic do not create new segments; a real learner input does. Side
 * conversation markers are neutral and never split their own source segment. */
/** Saved occurrence authority, never a current plugin/tool-name guess. This
 * also prevents reused native IDs and unauthenticated results from splitting
 * the helper conversation or supplying another question's Thinking. */
function sidePluginQuestions(messages: readonly LhMessage[]) {
	return messages.flatMap((message, messageIndex) => message.role !== "assistant" ? [] : message.content.flatMap((block, contentIndex) => {
		if (block.type !== "toolCall") return [];
		const annotation = readPluginQuestionMessageAnnotation(message, contentIndex);
		if (annotation.status === "absent") return [];
		const occurrence = { messageId: message.id, contentIndex, toolCallId: block.id, toolName: block.name };
		const result = messages.slice(messageIndex + 1).find(result => pluginQuestionResultMatches(result, occurrence, annotation));
		return [{ annotation, occurrence, result }];
	}));
}

/** Only a submission of the then-active saved plugin problem supplies common
 * Thinking. Opaque payload/submission/processing data is never rendered. */
function sidePluginSubmission(messages: readonly LhMessage[], index: number) {
	const message = messages[index]!;
	if (message.role !== "custom" || message.customType !== "plugin-problem-submission") return null;
	const submission = readPluginProblemSubmission(message.details);
	if (!submission) return null;
	const problem = activeProblemOf(messages.slice(0, index))?.pluginProblem;
	return problem && submission.problemId === problem.problemId && submission.pluginId === problem.pluginId &&
		submission.typeId === problem.typeId && submission.contractVersion === problem.contractVersion ? submission : null;
}

function scanSideSegments(messages: readonly LhMessage[]) {
	const pluginResults = new Set(sidePluginQuestions(messages).flatMap(question => question.result ? [question.result] : []));
	let segment: string | null = null;
	const byMessage = new Map<string, string | null>();
	for (const [index, message] of messages.entries()) {
		if (message.role === "user" || pluginResults.has(message) || sidePluginSubmission(messages, index) || (message.role === "toolResult" &&
			(QUESTION_TOOLS as readonly string[]).includes(message.toolName) && !message.isError) ||
			(message.role === "custom" && ["practice-thinking", "practice-next", "segment-continue", "mock-quiz"].includes(message.customType))) {
			segment = null;
		} else if (message.role === "assistant") {
			segment ??= message.id;
		}
		byMessage.set(message.id, segment);
	}
	return { byMessage, current: segment };
}
export function sideSegmentId(messages: readonly LhMessage[], sourceMessageId?: string): string | null {
	const segments = scanSideSegments(messages);
	return sourceMessageId ? segments.byMessage.get(sourceMessageId) ?? null : segments.current;
}

/** Native answer results do not break the continuous assistant view group.
 * Put one quiet entry at each segment boundary within that group, not merely
 * one at the group's end. The final entry is keyed by parts.length. */
export function sideEntryPoints(messages: readonly LhMessage[], view: readonly LhViewMessage[]): ReadonlyMap<string, ReadonlyMap<number, string>> {
	const { byMessage } = scanSideSegments(messages);
	const forParts = (parts: readonly LhViewPart[]) => {
		const entries = new Map<number, string>();
		let source: string | null = null;
		let visible = false;
		for (const [index, part] of parts.entries()) {
			if (part.type === "step-start") {
				const next = byMessage.get(part.sourceMessageId ?? "") ?? null;
				if (next !== source) {
					if (source && visible && !source.startsWith("c_")) entries.set(index, source);
					source = next; visible = false;
				}
			}
			visible ||= (part.type === "text" && !!part.text?.trim()) || !!part.pluginQuestion || !!part.pluginProblem || part.type === "tool-problem" ||
				(part.type.startsWith("tool-") && (QUESTION_TOOLS as readonly string[]).includes(part.type.slice(5)));
		}
		if (source && visible && !source.startsWith("c_")) entries.set(parts.length, source);
		return entries;
	};
	return new Map(view.filter((message) => message.role === "assistant").map((message) => [message.id, forParts(message.parts)]));
}

function replyState(message: SideChatMessage): string {
	return message.pending ? "pending" : message.stopped ? "stopped" : message.error !== undefined ? "failed" : "complete";
}

/** Delivery watermarks live IN immutable native entries, not in a mutable
 * UI-thread cutoff. Recording text and its watermark is therefore one atomic
 * write. Full native history survives compaction, so these stay recoverable.
 * Legacy one-shot markers seed the same ledger without rewriting them. */
function sideDeliveryLedger(messages: readonly LhMessage[]) {
	const delivered = new Map<string, Map<string, SideChatMessage>>();
	const revisions = new Map<string, number>();
	for (const message of messages) {
		if (message.role !== "custom" || message.customType !== "side-question" || !message.details || typeof message.details !== "object") continue;
		const details = message.details as { threadId?: unknown; updates?: unknown; snapshot?: unknown };
		if (typeof details.threadId !== "string") continue;
		const updates = details.updates ?? details.snapshot;
		if (!Array.isArray(updates)) continue;
		const thread = delivered.get(details.threadId) ?? new Map<string, SideChatMessage>();
		for (const update of updates) {
			if (!update || typeof update.id !== "string" || typeof update.text !== "string" || !["user", "assistant"].includes(update.role)) continue;
			const { append, ...entry } = update as SideChatMessage & { append?: boolean };
			thread.set(entry.id, { ...entry, text: append ? (thread.get(entry.id)?.text ?? "") + entry.text : entry.text });
		}
		delivered.set(details.threadId, thread);
		revisions.set(details.threadId, (revisions.get(details.threadId) ?? 0) + 1);
	}
	return { delivered, revisions };
}

/** Capture only new raw text/status from ALL side conversations. The caller
 * supplies current helper snapshots, including in-flight text, at a main
 * model-request or dismissal boundary. No helper completion waits and no changes to prior entries.
 * `after` includes newly appended tool results, keeping their adjacency. */
export function sideConversationEntries(record: Pick<ChatRecord, "messages" | "sideChats">, after: readonly LhMessage[] = record.messages): LhMarkerMessage[] {
	const { delivered, revisions } = sideDeliveryLedger(after);
	const present = new Set(after.map((message) => message.id));
	const pins = new Map((record.sideChats ?? []).flatMap((thread) => thread.pdfPin
		? [[thread.id, { pin: thread.pdfPin, firstQuestionId: thread.messages.find((message) => message.role === "user")?.id }] as const] : []));
	const changes: { threadId: string; message: SideChatMessage; previous?: SideChatMessage }[] = [];
	for (const thread of record.sideChats ?? []) {
		const previous = delivered.get(thread.id);
		const current = new Set(thread.messages.map((message) => message.id));
		for (const message of thread.messages) {
			const old = previous?.get(message.id);
			if (!old || old.text !== message.text || replyState(old) !== replyState(message)) changes.push({ threadId: thread.id, message, previous: old });
		}
		// An already-published partial may outlive its ephemeral run after a
		// restart/save failure. Mark it incomplete once; never silently drop it.
		for (const old of previous?.values() ?? []) {
			if (old.pending && !current.has(old.id)) changes.push({ threadId: thread.id, previous: old,
				message: { ...old, pending: false, error: "Reply interrupted before completion", at: new Date().toISOString() } });
		}
	}
	changes.sort((a, b) => (Date.parse(a.message.at) || 0) - (Date.parse(b.message.at) || 0));
	return changes.map(({ threadId, message, previous }) => {
		let revision = (revisions.get(threadId) ?? 0) + 1;
		let id = `exchange_${threadId}_update_${revision}`;
		while (present.has(id)) id = `exchange_${threadId}_update_${++revision}`;
		present.add(id); revisions.set(threadId, revision);
		const extendsPrevious = previous && message.text.startsWith(previous.text);
		const text = !previous ? message.text : extendsPrevious ? message.text.slice(previous.text.length) : message.text;
		const label = message.role === "user" ? "Learner" : "Helper";
		const kind = !previous ? "" : previous.text === message.text ? " (reply status update)" : extendsPrevious ? " (continued reply)" : " (updated wording of the earlier reply)";
		const pin = pins.get(threadId);
		// A pin's place rides its first question, once (the teacher gets words, never the images).
		const pinned = !previous && pin && message.id === pin.firstQuestionId ? pdfPinPlaceText(pin.pin) : "";
		const quoted = [pinned, ...(!previous ? (message.quotes ?? []).map((quote) => `${pin ? "Text the learner selected on the page" : "Quoted tutor passage"}:\n${quote}`) : [])].filter(Boolean).join("\n\n");
		const status = message.pending ? "\n[This helper reply is still generating; later text will arrive in a subsequent update.]" :
			message.stopped ? "\n[The learner stopped this helper reply; it is incomplete.]" :
			message.error !== undefined ? "\n[This helper reply failed or was interrupted; any recorded text is incomplete.]" :
			previous?.pending ? "\n[This helper reply is now complete.]" : "";
		return {
			id, role: "custom", customType: "side-question",
			content: `Recorded learner–helper conversation update\nConversation: ${threadId}\n\n${quoted ? `${quoted}\n\n` : ""}${label}${kind}:\n${text}${status}\n\nEnd of recorded learner–helper conversation update.`,
			// Store only the new suffix in the ledger too, not a growing full
			// reply copy on every request. Old snapshot entries still decode.
			details: { threadId, updates: [{ ...message, text, append: extendsPrevious === true }] }, display: false, timestamp: Date.parse(message.at) || 0,
		};
	});
}

// ─── limits ──────────────────────────────────────────────────────────────────

/** The longest question the route accepts (characters). */
export const SIDE_QUESTION_MAX_CHARS = 8_000;
/** At most this many attached quotes per question. */
export const SIDE_QUOTES_MAX = 5;
/** Each attached quote / anchor block is clipped to this many characters. */
export const SIDE_QUOTE_MAX_CHARS = 4_000;

// ─── input ───────────────────────────────────────────────────────────────────

export class SideChatInputError extends Error {}

/** One ask: a follow-up in an existing thread (threadId) OR the first
 *  question of a new thread (anchor) — or a RETRY of a thread's failed
 *  last answer (threadId + retry, no text). */
export interface SideAskInput {
	threadId?: string;
	anchor?: SideChatAnchor;
	text: string;
	quotes: string[];
	quoteCitations?: string[];
	retry?: boolean;
	/** Stable across an uncertain POST retry: never generate twice for one ask. */
	requestId?: string;
	/** Current unsubmitted working; reference context, not a submitted answer. */
	working?: string;
	/** The first question of a new PDF pin thread (instead of `anchor`). */
	pin?: SidePinInput;
}

/** An image the client cut from the rendered page (base64, png or jpeg). */
export interface SidePinImage {
	mimeType: string;
	data: string;
}

/** A new pin: where it is, what the side model sees of it. The client mints
 *  the thread id (`side_pdf_…`) so its open view knows the thread at once. */
export interface SidePinInput {
	threadId: string;
	path: string;
	page: number;
	x: number;
	y: number;
	pageText?: string;
	crop: SidePinImage;
	pageImage: SidePinImage;
}

/** A pin thread's id: the prefix keeps it apart from segment threads (`side_<messageId>`). */
export const SIDE_PIN_THREAD_PREFIX = "side_pdf_";
/** The page text handed to the side model is clipped to this many characters. */
export const SIDE_PIN_PAGE_TEXT_MAX_CHARS = 6_000;
/** Each pin image's base64, at most (about 3 MiB of image). */
export const SIDE_PIN_IMAGE_MAX_CHARS = 4_000_000;

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function clip(text: string, max: number): string {
	return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Validate the anchor shape; the server separately checks it points at
 *  real teacher prose in the record. */
export function parseSideAnchor(raw: unknown): SideChatAnchor {
	if (!raw || typeof raw !== "object") throw new SideChatInputError("anchor must be an object");
	const a = raw as Record<string, unknown>;
	if (typeof a.messageId !== "string" || !ID_RE.test(a.messageId)) throw new SideChatInputError("anchor.messageId is invalid");
	if (typeof a.partId !== "string" || !a.partId.startsWith(`${a.messageId}-t`)) throw new SideChatInputError("anchor.partId must belong to anchor.messageId");
	if (typeof a.blockIndex !== "number" || !Number.isSafeInteger(a.blockIndex) || a.blockIndex < 0) {
		throw new SideChatInputError("anchor.blockIndex must be a non-negative integer");
	}
	if (typeof a.blockText !== "string" || !a.blockText.trim()) throw new SideChatInputError("anchor.blockText must be non-empty");
	return {
		messageId: a.messageId,
		partId: a.partId,
		blockIndex: a.blockIndex,
		blockText: clip(a.blockText, SIDE_QUOTE_MAX_CHARS),
	};
}

function parsePinImage(raw: unknown, name: string): SidePinImage {
	const image = raw as { mimeType?: unknown; data?: unknown } | null;
	if (!image || typeof image !== "object" || (image.mimeType !== "image/png" && image.mimeType !== "image/jpeg")) throw new SideChatInputError(`pin.${name} must be a png or jpeg image`);
	if (typeof image.data !== "string" || !image.data || image.data.length > SIDE_PIN_IMAGE_MAX_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(image.data)) {
		throw new SideChatInputError(`pin.${name} data is invalid or too large`);
	}
	return { mimeType: image.mimeType, data: image.data };
}

/** Validate a new pin's shape; the server separately checks that the PDF is one of the session's. */
export function parseSidePin(raw: unknown): SidePinInput {
	if (!raw || typeof raw !== "object") throw new SideChatInputError("pin must be an object");
	const pin = raw as Record<string, unknown>;
	if (typeof pin.threadId !== "string" || !pin.threadId.startsWith(SIDE_PIN_THREAD_PREFIX) || !ID_RE.test(pin.threadId)) throw new SideChatInputError("pin.threadId is invalid");
	if (typeof pin.path !== "string" || !pin.path.trim() || pin.path.length > 4_096) throw new SideChatInputError("pin.path is invalid");
	if (typeof pin.page !== "number" || !Number.isSafeInteger(pin.page) || pin.page < 1) throw new SideChatInputError("pin.page must be a positive integer");
	for (const axis of ["x", "y"] as const) {
		const value = pin[axis];
		if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) throw new SideChatInputError(`pin.${axis} must be between 0 and 1`);
	}
	if (pin.pageText !== undefined && typeof pin.pageText !== "string") throw new SideChatInputError("pin.pageText must be a string");
	const pageText = typeof pin.pageText === "string" ? clip(pin.pageText.trim(), SIDE_PIN_PAGE_TEXT_MAX_CHARS) : "";
	return {
		threadId: pin.threadId, path: pin.path, page: pin.page, x: pin.x as number, y: pin.y as number,
		...(pageText ? { pageText } : {}),
		crop: parsePinImage(pin.crop, "crop"), pageImage: parsePinImage(pin.pageImage, "pageImage"),
	};
}

/** Parse the ask route's body. Throws SideChatInputError on bad shapes. */
export function parseSideAskInput(raw: unknown): SideAskInput {
	if (!raw || typeof raw !== "object") throw new SideChatInputError("body must be an object");
	const body = raw as Record<string, unknown>;
	if (body.requestId !== undefined && (typeof body.requestId !== "string" || !ID_RE.test(body.requestId))) throw new SideChatInputError("requestId is invalid");
	if (body.working !== undefined && (typeof body.working !== "string" || body.working.length > SIDE_QUESTION_MAX_CHARS)) throw new SideChatInputError("working is invalid or too long");
	const extra = { ...(typeof body.requestId === "string" ? { requestId: body.requestId } : {}), ...(typeof body.working === "string" ? { working: body.working } : {}) };
	if (body.retry === true) {
		if (typeof body.threadId !== "string" || !ID_RE.test(body.threadId)) throw new SideChatInputError("retry needs a valid threadId");
		return { threadId: body.threadId, text: "", quotes: [], retry: true, ...extra };
	}
	const text = typeof body.text === "string" ? body.text.trim() : "";
	if (!text) throw new SideChatInputError("text must be a non-empty string");
	if (text.length > SIDE_QUESTION_MAX_CHARS) throw new SideChatInputError(`text exceeds ${SIDE_QUESTION_MAX_CHARS} characters`);
	const quotesRaw = body.quotes ?? [];
	if (!Array.isArray(quotesRaw) || quotesRaw.some((q) => typeof q !== "string")) {
		throw new SideChatInputError("quotes must be an array of strings");
	}
	const quotes = (quotesRaw as string[]).map((q) => q.trim()).filter(Boolean);
	if (quotes.length > SIDE_QUOTES_MAX) throw new SideChatInputError(`at most ${SIDE_QUOTES_MAX} quotes per question`);
	const quoteCitations = body.quoteCitations;
	if (quoteCitations !== undefined) {
		if (!Array.isArray(quoteCitations) || quoteCitations.length !== quotes.length || quotes.length !== quotesRaw.length) throw new SideChatInputError("quoteCitations must match the quotes");
		for (const [index, value] of quoteCitations.entries()) {
			const citation = typeof value === "string" && value.length <= 128_000 ? collectCitations(value) : [];
			if (citation.length !== 1 || citation[0]!.source !== value || citation[0]!.citation.text.trim() !== clip(quotes[index]!, SIDE_QUOTE_MAX_CHARS)) throw new SideChatInputError("quote citation is invalid or does not match its passage");
		}
	}
	const references = quoteCitations === undefined ? {} : { quoteCitations: quoteCitations as string[] };
	const threadId = body.threadId;
	if (threadId !== undefined) {
		if (typeof threadId !== "string" || !ID_RE.test(threadId)) throw new SideChatInputError("threadId is invalid");
		return { threadId, text, quotes: quotes.map((q) => clip(q, SIDE_QUOTE_MAX_CHARS)), ...extra, ...references };
	}
	if (body.pin !== undefined) {
		if (body.anchor !== undefined) throw new SideChatInputError("a question takes an anchor or a pin, not both");
		if (quoteCitations !== undefined) throw new SideChatInputError("a pin's selected text has no tutor citation");
		return { pin: parseSidePin(body.pin), text, quotes: quotes.map((q) => clip(q, SIDE_QUOTE_MAX_CHARS)), ...extra };
	}
	if (body.anchor === undefined) throw new SideChatInputError("either threadId, anchor or pin is required");
	return { anchor: parseSideAnchor(body.anchor), text, quotes: quotes.map((q) => clip(q, SIDE_QUOTE_MAX_CHARS)), ...extra, ...references };
}

/** Parse the window-state body ({open: boolean}). */
export function parseSideOpenInput(raw: unknown): boolean {
	const open = (raw as { open?: unknown } | null)?.open;
	if (typeof open !== "boolean") throw new SideChatInputError("open must be a boolean");
	return open;
}

// ─── threads ─────────────────────────────────────────────────────────────────

export function newSideThreadId(): string {
	return `side_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 8)}`;
}

/** A new fork. Its id is its own (several forks share a segment); threads
 *  saved before 2026-12-11 keep their `side_<segment>` ids. */
export function newSideThread(anchor: SideChatAnchor, at = new Date().toISOString()): SideChatThread {
	return { id: newSideThreadId(), anchor, open: true, createdAt: at, messages: [] };
}

/** A new PDF pin thread; its images are already session snapshots. */
export function newSidePinThread(id: string, pin: SideChatPdfPin, at = new Date().toISOString()): SideChatThread {
	return { id, pdfPin: pin, open: true, createdAt: at, messages: [] };
}

/** Where a pin is, in words (for the side model and the teacher). */
export function pdfPinPlaceText(pin: Pick<SideChatPdfPin, "path" | "page" | "x" | "y">): string {
	const percent = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 100);
	return `Pinned on the learner's PDF "${pin.path}", page ${pin.page}, about ${percent(pin.x)}% from the left and ${percent(pin.y)}% from the top.`;
}

export function newSideQuestion(text: string, quotes: readonly string[], at = new Date().toISOString()): SideChatMessage {
	return { id: newMessageId(), role: "user", text, ...(quotes.length > 0 ? { quotes: [...quotes] } : {}), at };
}

/** Is `partId` real, settled teacher prose in this record? The anchor's
 *  message must be a non-failed assistant message with that text part. */
export function anchorPointsAtProse(messages: readonly LhMessage[], anchor: SideChatAnchor): boolean {
	const message = messages.find((m) => m.id === anchor.messageId);
	if (!message || message.role !== "assistant") return false;
	const assistant = message as AssistantMessage;
	if (assistant.stopReason === "pending") return false;
	const suffix = anchor.partId.slice(`${anchor.messageId}-t`.length);
	if (!/^\d+$/.test(suffix)) return false;
	const failedOutputs = failedOutputCallIds(messages);
	return Number(suffix) < textPartCount(assistant, failedOutputs, recapTextBlocks(messages, failedOutputs).get(message.id));
}

/** How many `-t<n>` text parts projectView mints for this message: one per run of
 *  joined text blocks (empty ones too; the same `continuesText` rule as view.ts), plus
 *  delivered send_to_user prose, so anchors agree with the rendering. Folded recaps
 *  (recapTextBlocks) render as thinking and mint no text part. */
function textPartCount(assistant: AssistantMessage, failedOutputs: ReadonlySet<string>, recapIndexes: ReadonlySet<number> | undefined): number {
	const failedGeneration = assistant.stopReason === "error" || assistant.stopReason === "aborted";
	const seams = seamsOf(assistant as LhMessage);
	let n = 0;
	let lastText = -1;
	for (const [index, block] of assistant.content.entries()) {
		if (block.type === "text" && recapIndexes?.has(index)) continue;
		if (block.type === "text") {
			if (lastText < 0 || !continuesText(assistant.content, seams, lastText, index)) n++;
			lastText = index;
		} else if (block.type === "toolCall" && block.name === SEND_TO_USER_TOOL) {
			if (failedGeneration || failedOutputs.has(block.id)) continue;
			if (sendToUserText(block) !== undefined) n++;
		}
	}
	return n;
}

// ─── the lesson document (the side model's view of the session) ─────────────

function quizHeading(answer: QuestionAnswerData, tool: string): string {
	if (tool === "probe") return "Probe";
	if (tool === "recall") return "Recall question";
	if (tool === "explain") return answer.questionType === "challenge" ? "Challenge question" : answer.format === "numeric" ? "Numeric question" : "Explain question";
	if (tool === "ask_user_question") return "Question to the learner";
	if (answer.questionType === "challenge") return "Challenge question";
	return answer.questionType === "predict" ? "Prediction question" : "Check question";
}

/** An ANSWERED question in full: options with the key, the learner's
 *  answer, the verdict and the explanation/committed answer. */
function answeredQuestionMarkdown(result: ToolResultMessage, input: Record<string, unknown> | undefined): string | null {
	const answer = result.details as QuestionAnswerData | undefined;
	if (!answer || typeof answer !== "object" || typeof answer.questionText !== "string") return null;
	// A paused question is no answer: it reads like an open one, the key hidden.
	if (answer.aside) return pausedQuestionMarkdown(result, answer, input);
	const lines: string[] = [`### ${quizHeading(answer, result.toolName)} (answered)`];
	if (typeof answer.readingThinking === "string" && answer.readingThinking.trim()) {
		lines.push(`*The learner's notes while reading, before this question:* ${answer.readingThinking.trim()}`);
	}
	lines.push(`**Q:** ${answer.questionText}`);
	const details = typeof input?.details === "string" ? input.details.trim() : "";
	if (details) lines.push(details);
	if (answer.dismissed) {
		lines.push("The learner skipped this question.");
		lines.push(...attemptLines(answer));
		return lines.join("\n\n");
	}
	const chosen = new Set((answer.answers ?? []).map((a) => a.index));
	const correct = new Set(answer.correctIndices ?? []);
	const isQuiz = answer.kind === "quiz";
	if (answer.options && answer.options.length > 0) {
		const letters = answeredOptionLetters(answer, input);
		lines.push(
			answer.options
				.map((o) => {
					const marks = [isQuiz && correct.has(o.index) ? "correct" : "", chosen.has(o.index) ? "chosen by the learner" : ""].filter(Boolean);
					const letter = letters.get(o.index);
					return `- ${letter ? `${letter}. ` : ""}${o.label}${marks.length > 0 ? ` *(${marks.join(", ")})*` : ""}`;
				})
				.join("\n"),
		);
	}
	if (answer.other) lines.push(`The learner wrote their own option: "${answer.other}"`);
	if (answer.text) lines.push(`The learner answered: "${answer.text}"`);
	if (answer.dontKnow) lines.push("The learner answered \"I don't know\".");
	if (answer.assist?.gaveUp) lines.push("The learner asked to see the answer.");
	else if (!answer.dontKnow && typeof answer.correct === "boolean") {
		lines.push(`Verdict: ${answer.correct ? "correct" : "incorrect"}.`);
	}
	const grade = answer.assist?.grade;
	if (grade && "error" in grade) lines.push("The answer was not graded automatically.");
	else if (grade?.feedback) lines.push(`*The grader's feedback, shown to the learner:* ${grade.feedback}`);
	lines.push(...attemptLines(answer));
	if (typeof answer.confidence === "number") lines.push(`The learner's stated confidence: ${answer.confidence}%.`);
	const thinking = answer.thinking ?? answer.note;
	if (typeof thinking === "string" && thinking.trim()) lines.push(`*The learner's notes:* ${thinking.trim()}`);
	if (answer.explanation) lines.push(`**Explanation shown to the learner:** ${answer.explanation}`);
	const reasons = optionReasons(answerForPresentation(answer, input));
	if (reasons.length > 0) {
		const letters = answeredOptionLetters(answer, input);
		lines.push(`**Explanation of each option, shown to the learner:**\n${reasons.map((reason) => {
			const letter = letters.get(reason.index);
			return `- ${letter ? `${letter}. ` : ""}${reason.label} *(${reason.correct ? "correct" : "incorrect"})*: ${reason.why}`;
		}).join("\n")}`);
	}
	if (answer.committed) lines.push(`**The teacher's committed answer, shown to the learner:** ${answer.committed}`);
	return lines.join("\n\n");
}

/** A challenge's earlier attempts with the hints he saw after each. */
function attemptLines(answer: QuestionAnswerData): string[] {
	const attempts = answer.assist?.attempts;
	if (!Array.isArray(attempts) || attempts.length === 0) return [];
	return [`*His earlier attempts (all wrong):*\n${attempts.map((attempt, i) => {
		const said = attempt.answer?.dontKnow ? "\"I don't know\""
			: attempt.answer?.answers?.length ? attempt.answer.answers.map((a) => a.label).join("; ")
			: `"${attempt.answer?.text ?? ""}"`;
		return [`${i + 1}. ${said}`, attempt.feedback ? ` — ${attempt.feedback}` : "", attempt.hint ? ` Hint shown: ${attempt.hint}` : ""].join("");
	}).join("\n")}`];
}

/** A question the learner paused to ask the teacher: the learner-visible
 *  half, what he had written and the hints he had — never the key. */
function pausedQuestionMarkdown(result: ToolResultMessage, answer: QuestionAnswerData, input: Record<string, unknown> | undefined): string | null {
	const text = openQuestionMarkdown(result.toolName, input, result.toolCallId, "PAUSED question — the learner paused it to ask the teacher (its answer key is hidden from you)");
	if (!text) return null;
	const lines = [text];
	if (answer.aside?.role === "asked") {
		if (typeof answer.readingThinking === "string" && answer.readingThinking.trim()) lines.push(`*The learner's notes while reading, before this question:* ${answer.readingThinking.trim()}`);
		if (answer.aside.working?.trim()) lines.push(`*His unsubmitted working:* ${answer.aside.working.trim()}`);
		if (answer.hints?.length) lines.push(`*Hints he had been given:*\n${answer.hints.map((h, i) => `${i + 1}. ${h.text}`).join("\n")}`);
	}
	return lines.join("\n\n");
}

/** An OPEN question: the learner-visible half only — never the key. */
function openQuestionMarkdown(
	tool: string,
	input: unknown,
	toolCallId: string,
	heading = "OPEN question — the learner has not answered it yet (its answer key is hidden from you)",
): string | null {
	if (!input || typeof input !== "object") return null;
	const args = input as Record<string, unknown>;
	const question = typeof args.question === "string" ? args.question.trim() : "";
	if (!question) return null;
	const lines = [`### ${heading}`, `**Q:** ${question}`];
	const details = typeof args.details === "string" ? args.details.trim() : "";
	if (details) lines.push(details);
	if (tool !== "explain" && tool !== "recall") {
		// Saved calls can contain encoded fields (e.g. multiSelect: "true").
		// Interpret the options and selection mode exactly as the dock does.
		const parsed = parseQuestionInput(tool, input);
		if (parsed && "options" in parsed) {
			const { options, optionOrder } = questionDisplayOptions(parsed.options, toolQuestionKind(tool), parsed.multiSelect === true, toolCallId);
			if (options.length > 0) lines.push(options.map((o, index) => {
				const letter = displayedOptionLetter(optionOrder, index + 1);
				return letter ? `- ${letter}. ${o.label}` : `${index + 1}. ${o.label}`;
			}).join("\n"));
		}
	}
	return lines.join("\n\n");
}

/** The plugin renderer's answer and grading are opaque, even after submission.
 * The helper gets only the host's common prompt and plain-text Thinking. */
function sidePluginQuestionMarkdown(question: ReturnType<typeof sidePluginQuestions>[number]): string | null {
	if (question.annotation.status !== "posed") return null;
	const snapshot = question.annotation.snapshot;
	if (!question.result) return openQuestionMarkdown("recall", { question: snapshot.input.question }, question.occurrence.toolCallId);
	const lines = ["### Question (answered)", `**Q:** ${snapshot.input.question}`];
	if (readPluginQuestionCancellation(question.result.role === "toolResult" ? question.result.details : undefined, snapshot)) {
		lines.push("The learner skipped this question.");
	} else {
		const answer = readPluginQuestionAnswer(question.result.role === "toolResult" ? question.result.details : undefined, snapshot);
		if (answer?.readingThinking?.trim()) lines.push(`*The learner's notes while reading, before this question:* ${answer.readingThinking.trim()}`);
		if (answer?.thinking?.trim()) lines.push(`*The learner's notes:* ${answer.thinking.trim()}`);
	}
	return lines.join("\n\n");
}

/** The practice pose: statement only. Open ⇔ it is the active problem. */
function problemMarkdown(args: { statement?: unknown } | undefined, open: boolean): string | null {
	const statement = typeof args?.statement === "string" ? args.statement.trim() : "";
	if (!statement) return null;
	return open
		? `### OPEN problem — the learner is working on it now (its solution is hidden from you)\n\n${statement}`
		: `### Problem\n\n${statement}`;
}

/**
 * The lesson as one markdown document for the side model. Honors the
 * active compaction cut (retained tail, never its private summary).
 * An open assessment is preserved even before the cut. Teacher prose, learner text, practice
 * thinking, answered/open questions and practice problems render; other
 * tool traffic and scaffolding markers do not.
 */
export function sideChatLessonDocument(messages: readonly LhMessage[]): string {
	const blocks: string[] = [];
	let start = 0;
	const marker = activeCompactionOf(messages);
	if (marker) {
		const kept = keptIndexFor(messages, marker);
		if (kept >= 0) {
			start = kept;
			// A model-private summary may contain the open assessment's key.
			blocks.push("### Earlier session history\n\nEarlier history is omitted after compaction; its private summary is not supplied to the helper.");
		}
	}
	const calls = new Map<string, { name: string; args: Record<string, unknown> | undefined }>();
	const answeredInputs = new Map<ToolResultMessage, Record<string, unknown>>();
	for (const m of messages) {
		if (m.role === "assistant") {
			for (const block of (m as AssistantMessage).content) {
				if (block.type === "toolCall") calls.set(block.id, { name: block.name, args: block.arguments as Record<string, unknown> | undefined });
			}
		} else if (m.role === "toolResult" && !m.isError && (QUESTION_TOOLS as readonly string[]).includes(m.toolName)) {
			// Like the transcript, pair the answer with the preceding call,
			// not the last reuse of its ID in the whole session. The call can
			// predate the compaction cut even when the answer is retained.
			const call = calls.get(m.toolCallId);
			if (call?.name === m.toolName && call.args) answeredInputs.set(m, call.args);
		}
	}
	const pluginQuestions = sidePluginQuestions(messages);
	const pluginResults = new Map(pluginQuestions.flatMap(question => question.result ? [[question.result, question] as const] : []));
	const pluginProblems = new Map(messages.flatMap((message, messageIndex) => message.role !== "assistant" ? [] : message.content.flatMap((block, contentIndex) => {
		if (block.type !== "toolCall") return [];
		const snapshot = pluginProblemForCall(messages, { messageId: message.id, contentIndex, toolCallId: block.id, toolName: block.name });
		if (!snapshot) return [];
		const tail = messages.slice(messageIndex + 1);
		const nextAssistant = tail.findIndex(result => result.role === "assistant");
		const result = (nextAssistant < 0 ? tail : tail.slice(0, nextAssistant)).find(result => result.role === "toolResult" && !result.isError && result.toolCallId === block.id && result.toolName === block.name);
		return result ? [[result, snapshot] as const] : [];
	})));
	const openQuestions = new Set(questionCallsOf(messages).filter((c) => c.status === "answerable").map((c) => c.toolCallId));
	const activeProblem = activeProblemOf(messages)?.toolCallId ?? null;
	const failedOutputs = failedOutputCallIds(messages);
	const recap = recapTextBlocks(messages, failedOutputs);
	// An assessment can outlive the retained tail: keep its visible question
	// or statement without recovering the private summary or answer key.
	for (const question of pluginQuestions) {
		if (!question.result && messages.slice(0, start).some(message => message.id === question.occurrence.messageId)) {
			const md = sidePluginQuestionMarkdown(question);
			if (md) blocks.push(md);
		}
	}
	for (const m of messages.slice(0, start)) {
		if (m.role === "assistant") for (const block of m.content) {
			if (block.type === "toolCall" && openQuestions.has(block.id)) {
				const open = openQuestionMarkdown(block.name, block.arguments, block.id);
				if (open) blocks.push(open);
			}
		}
		if (m.role === "toolResult" && m.toolCallId === activeProblem && !m.isError) {
			const problem = problemMarkdown(pluginProblems.get(m)?.input ?? calls.get(m.toolCallId)?.args, true);
			if (problem) blocks.push(problem);
		}
	}

	for (const [offset, m] of messages.slice(start).entries()) {
		if (m.role === "user") {
			for (const text of userFacingTextOf(m.content)) blocks.push(`### Learner\n\n${text.trim()}`);
		} else if (m.role === "assistant") {
			const assistant = m as AssistantMessage;
			for (const text of userFacingTextOf(assistant.content, failedOutputs, recap.get(m.id))) blocks.push(`### Teacher\n\n${text.trim()}`);
			for (const question of pluginQuestions.filter(question => question.occurrence.messageId === m.id && !question.result)) {
				const md = sidePluginQuestionMarkdown(question);
				if (md) blocks.push(md);
			}
			for (const block of assistant.content) {
				if (block.type === "toolCall" && openQuestions.has(block.id)) {
					const open = openQuestionMarkdown(block.name, block.arguments, block.id);
					if (open) blocks.push(open);
				}
			}
		} else if (m.role === "toolResult") {
			const result = m as ToolResultMessage;
			if (result.isError) continue;
			const pluginQuestion = pluginResults.get(m);
			const pluginProblem = pluginProblems.get(m);
			if (pluginQuestion) {
				const md = sidePluginQuestionMarkdown(pluginQuestion);
				if (md) blocks.push(md);
			} else if (pluginProblem) {
				const md = problemMarkdown(pluginProblem.input, result.toolCallId === activeProblem);
				if (md) blocks.push(md);
			} else if ((QUESTION_TOOLS as readonly string[]).includes(result.toolName)) {
				const md = answeredQuestionMarkdown(result, answeredInputs.get(result));
				if (md) blocks.push(md);
			} else if (result.toolName === PRACTICE_PROBLEM_TOOL) {
				const md = problemMarkdown(calls.get(result.toolCallId)?.args, result.toolCallId === activeProblem);
				if (md) blocks.push(md);
			} else if (result.toolName === PRACTICE_CONCLUDE_TOOL) {
				// Concluded: the shared engine reveals the committed solution.
				const md = messageMarkdown(m, m.id, false, { messages, calls, failedOutputCalls: failedOutputs, recap });
				if (md) blocks.push(md);
			}
		} else if (m.role === "custom") {
			const marker = m as LhMarkerMessage;
			if (marker.customType === "plugin-problem-submission") {
				const submission = sidePluginSubmission(messages, start + offset);
				if (submission?.thinking.trim()) blocks.push(`### Learner (notes on the problem)\n\n${submission.thinking.trim()}`);
			} else if (marker.customType === "practice-thinking") {
				const text = (marker.details as { text?: unknown } | null)?.text;
				if (typeof text === "string" && text.trim()) blocks.push(`### Learner (notes on the problem)\n\n${text.trim()}`);
			}
		}
	}
	return citationsToReadableText(blocks.join("\n\n"));
}

// ─── the model turns ─────────────────────────────────────────────────────────

/** One text turn for the side model (the agent layer maps these onto
 *  native user/assistant messages). */
export interface SideModelTurn {
	role: "user" | "assistant";
	text: string;
	/** user only: images after the text (a PDF pin's first question). */
	images?: ImageSnapshot[];
}

function quoteBlocks(quotes: readonly string[] | undefined): string {
	return (quotes ?? []).map((q) => `<quote>\n${q}\n</quote>`).join("\n\n");
}

/** A pin thread's opening: the place, the page text and how to read the images. */
function pinIntroduction(pin: SideChatPdfPin, withImages: boolean): string {
	const lines = [`The learner opened this side question on a spot of one of their PDFs. ${pdfPinPlaceText(pin)}`];
	lines.push(withImages
		? "The first image is a close-up around the spot; a red dot marks the exact place. The second image is the whole page."
		: "Images of the spot could not be shown to you: the selected model does not take images. Work from the page text and the position.");
	lines.push(pin.pageText
		? `The page's text layer:\n\n<page_text>\n${pin.pageText}\n</page_text>`
		: "The page has no text layer (it is probably a scan or a handwritten page)." + (withImages ? " Read it from the images." : ""));
	return lines.join("\n\n");
}

/**
 * The full turn list for answering the thread's LAST (unanswered) user
 * message. The lesson document and the anchor passage ride the first
 * user turn; earlier answers replay as assistant turns (a failed or
 * stopped answer keeps its partial text plus a note, so roles alternate).
 * A pin thread opens with its place and page text instead of a passage, and
 * its two images ride that first turn when `pinImages` supplies them
 * (absent = the model takes no images).
 */
export function sideChatModelTurns(thread: SideChatThread, lessonDocument: string, pinImages?: readonly ImageSnapshot[]): SideModelTurn[] {
	const turns: SideModelTurn[] = [];
	thread.messages.forEach((message, i) => {
		if (message.role === "user") {
			const parts: string[] = [];
			if (i === 0) {
				parts.push(`<lesson>\n${lessonDocument || "(The session has no teaching content yet.)"}\n</lesson>`);
				if (thread.pdfPin) parts.push(pinIntroduction(thread.pdfPin, (pinImages?.length ?? 0) > 0));
				else if (thread.anchor) parts.push(`The learner opened this side question on the following passage of the lesson:\n\n<passage>\n${thread.anchor.blockText}\n</passage>`);
			}
			const quotes = quoteBlocks(message.quotes);
			if (quotes) parts.push(`${thread.pdfPin ? "The learner selected this text on the page" : "The learner highlighted"}:\n\n${quotes}`);
			parts.push(`Side question: ${message.text}`);
			turns.push({ role: "user", text: parts.join("\n\n"), ...(i === 0 && thread.pdfPin && pinImages?.length ? { images: [...pinImages] } : {}) });
		} else {
			const notes: string[] = [];
			if (message.stopped) notes.push("(The learner stopped this answer here.)");
			if (message.error) notes.push("(This answer failed before it finished.)");
			const text = [message.text.trim(), ...notes].filter(Boolean).join("\n\n");
			turns.push({ role: "assistant", text: text || "(No answer was produced.)" });
		}
	});
	return turns;
}

/** Does the thread end in a question still waiting for an answer? */
export function sideThreadAwaitsAnswer(thread: SideChatThread): boolean {
	return thread.messages.at(-1)?.role === "user";
}
