/**
 * What the Claude CLI's connection is doing while a turn waits (user,
 * 2026-12-23: a dropped connection looked like endless thinking). The CLI
 * retries most failures itself and says so on stdout; a connection that has
 * gone silent shows only as missing output. Both are reported for the live
 * row. Nothing here retries or changes the turn.
 */

import type { SimpleStreamOptions } from "@earendil-works/pi-ai";
import type { ConnectionState, RetryReason } from "../../core/connection-state.ts";

/** How long without output counts as quiet. While the model thinks or writes
 *  the CLI prints a line every few seconds (thinking_tokens, deltas); the wait
 *  for a reply's first line is the longest normal gap, about 10 s. */
export const QUIET_AFTER_MS = 30_000;

export type ReportConnection = (state: ConnectionState | null) => void;

/** The stream options a caller adds to hear about the connection. Providers
 *  other than Claude Code ignore it. */
export type ConnectionOptions = { onConnectionChange?: ReportConnection };

type RawLine = { type?: unknown; subtype?: unknown; attempt?: unknown; max_retries?: unknown; error_status?: unknown; error?: unknown; abandoned_blocks?: unknown };

function retryReason(line: RawLine): RetryReason {
	if (line.error === "overloaded" || line.error === "rate_limit") return "busy";
	return typeof line.error_status === "number" ? "request" : "connection";
}

export class ConnectionWatch {
	private report: ReportConnection | undefined;
	private lastOutputAt = Date.now();
	private shown = false;
	private timer: NodeJS.Timeout | undefined;

	constructor(options: SimpleStreamOptions | undefined) {
		this.report = (options as ConnectionOptions | undefined)?.onConnectionChange;
		if (this.report) this.armTimer(QUIET_AFTER_MS);
	}

	/** One parsed stdout line of the CLI. */
	handle(raw: unknown): void {
		if (!this.report || typeof raw !== "object" || raw === null) return;
		const line = raw as RawLine;
		if (line.type === "system" && line.subtype === "api_retry") {
			this.show({
				kind: "retrying",
				reason: retryReason(line),
				...(typeof line.attempt === "number" && typeof line.max_retries === "number" ? { attempt: line.attempt, maxRetries: line.max_retries } : {}),
			});
		} else if (line.type === "stream_event" && line.abandoned_blocks) {
			// The CLI drops a cut-off reply and asks again, not always with an api_retry line.
			this.show({ kind: "retrying", reason: "connection" });
		} else if (line.type === "stream_event" || (line.type === "system" && line.subtype === "thinking_tokens")) {
			this.lastOutputAt = Date.now();
			if (this.shown) this.clear();
		}
	}

	/** The request has ended: nothing more is reported. */
	close(): void {
		clearTimeout(this.timer);
		if (this.shown) this.report?.(null);
		this.report = undefined;
	}

	private show(state: ConnectionState): void {
		clearTimeout(this.timer);
		this.shown = true;
		this.report?.(state);
	}

	private clear(): void {
		this.shown = false;
		this.report?.(null);
		this.armTimer(QUIET_AFTER_MS);
	}

	private armTimer(delay: number): void {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			const left = this.lastOutputAt + QUIET_AFTER_MS - Date.now();
			if (left > 0) this.armTimer(left);
			else this.show({ kind: "quiet", since: this.lastOutputAt });
		}, delay);
		this.timer.unref();
	}
}
