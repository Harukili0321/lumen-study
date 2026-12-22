"use client";

import { useState } from "react";
import { ClipboardCheckIcon } from "lucide-react";
import { ASSISTANT_REPAIR_LIMIT, type AssistantCheckView, type AssistantFindingView, type AssistantSeverity } from "@/src/core";
import { MessageResponse } from "@/components/ai-elements/message";
import { MarkdownDisplayOnlyContext } from "@/components/md-blocks";
import { RenderFailureContext } from "@/components/render-failure-report";
import { FigureCommentContext } from "@/components/figure-comment";
import { useServerText } from "@/components/i18n/server-text";
import { useTranscriptCardStrings } from "@/components/i18n/transcript-cards";

/**
 * The teaching assistant's card: what it found when it checked a teacher
 * turn, shown under that turn. Never a message bubble.
 *
 * Each finding is a row in its severity's color (owner, 2026-12-05):
 *   error (red): redone at once, automatically;
 *   warning (amber): Redo now or Dismiss;
 *   tip (blue): Redo now, Redo next turn or Dismiss.
 * A redo is a note to the teacher, or, with a question open, a correction
 * made in place; the row says where it stands. The learner's own comment on
 * a figure (Fix) is a row of its own, labelled as theirs, redone at once.
 */

const SEVERITY_COLOR: Record<AssistantSeverity, string> = { error: "var(--lh-error)", warning: "var(--lh-warning)", tip: "var(--lh-info)" };

const button = "rounded-md border border-border px-2 py-1 font-ui text-xs font-medium hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50";

function Finding({ finding, onRedo, onDismiss }: {
	finding: AssistantFindingView;
	onRedo: (when: "now" | "next-turn") => Promise<void>;
	onDismiss: () => Promise<void>;
}) {
	const t = useTranscriptCardStrings().check;
	const said = useServerText();
	const [busy, setBusy] = useState(false);
	const [showOriginal, setShowOriginal] = useState(false);
	// The learner's own comment takes the severity's place.
	const severity = finding.category === "comment"
		? { label: t.yourComment, color: "var(--muted-foreground)" }
		: { label: t.severity[finding.severity], color: SEVERITY_COLOR[finding.severity] };
	const act = (work: () => Promise<void>) => () => {
		setBusy(true);
		void work().finally(() => setBusy(false));
	};
	const { status } = finding;
	// "unchanged" keeps the choices "failed" had: the learner may still disagree.
	const retryable = status === "open" || status === "failed" || status === "unchanged";
	const canRedo = retryable || (finding.severity === "tip" && status === "next-turn");
	const canRedoNextTurn = finding.severity === "tip" && retryable;
	const canDismiss = status !== "fixing";
	const statusLine = t.status[status];
	return (
		<li data-testid="assistant-check-finding" data-severity={finding.severity} data-status={status}
			className="min-w-0 border-l-2 pl-3" style={{ borderColor: severity.color }}>
			<div className="flex items-center gap-2 font-ui text-xs">
				<span className="font-semibold uppercase tracking-wide" style={{ color: severity.color }}>{severity.label}</span>
				<span className="text-muted-foreground">{t.category[finding.category]}</span>
			</div>
			{finding.category === "render"
				? <p className="mt-0.5 break-words">{said(finding.summary)}</p>
				: <div className="mt-0.5 break-words"><MessageResponse>{finding.summary}</MessageResponse></div>}
			<details className="mt-0.5">
				<summary className="cursor-pointer select-none font-ui text-xs text-muted-foreground">{t.details}</summary>
				{/* A render diagnosis quotes TeX errors and source, where a stray `$`
				    would pair up as math: plain text. The rest is prose with
				    formulas: markdown, but quoted source stays source (nothing in a
				    card compiles or reports). */}
				{finding.category === "render"
					? <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{finding.detail}</p>
					: <div className="mt-1 text-sm text-muted-foreground"><MessageResponse>{finding.detail}</MessageResponse></div>}
			</details>
			{statusLine && (
				<p data-testid="assistant-check-status" className="mt-1 font-ui text-xs text-muted-foreground">
					{statusLine}
					{finding.reason && <> <span data-testid="assistant-check-reason">{finding.reason}</span></>}
					{finding.optionsChanged && t.optionsChanged}
					{finding.edits && finding.edits.length > 0 && (
						<button type="button" className="ml-2 underline underline-offset-2 hover:text-foreground" onClick={() => setShowOriginal((shown) => !shown)}>
							{showOriginal ? t.hideOriginal : t.showOriginal}
						</button>
					)}
				</p>
			)}
			{showOriginal && finding.edits && (
				<ul data-testid="assistant-check-original" className="mt-1 space-y-1.5 text-xs">
					{finding.edits.map((edit, index) => (
						<li key={index} className="space-y-0.5">
							<p className="whitespace-pre-wrap break-words text-muted-foreground line-through">{edit.original}</p>
							<p className="whitespace-pre-wrap break-words">{edit.replacement}</p>
						</li>
					))}
				</ul>
			)}
			{(canRedo || canDismiss) && (
				<div className="mt-1.5 flex flex-wrap items-center gap-2">
					{canRedo && (
						<button type="button" data-testid="assistant-check-redo" className={button} disabled={busy} onClick={act(() => onRedo("now"))}>
							{t.redoNow}
						</button>
					)}
					{canRedoNextTurn && (
						<button type="button" data-testid="assistant-check-redo-next" className={button} disabled={busy} onClick={act(() => onRedo("next-turn"))}>
							{t.redoNext}
						</button>
					)}
					{canDismiss && (
						<button type="button" data-testid="assistant-check-dismiss" className={`${button} border-transparent text-muted-foreground`} disabled={busy} onClick={act(onDismiss)}>
							{t.dismiss}
						</button>
					)}
				</div>
			)}
		</li>
	);
}

export function AssistantCheckCard({ check, onRedo, onDismiss }: {
	check: AssistantCheckView;
	onRedo: (finding: AssistantFindingView, when: "now" | "next-turn") => Promise<void>;
	onDismiss: (finding: AssistantFindingView) => Promise<void>;
}) {
	const t = useTranscriptCardStrings().check;
	const waitingErrors = check.manual && check.findings.some((finding) => finding.severity === "error" && finding.status === "open");
	return (
		<RenderFailureContext.Provider value={null}>
		<FigureCommentContext.Provider value={null}>
		<MarkdownDisplayOnlyContext.Provider value={true}>
		<div data-testid="assistant-check-card" data-check-id={check.id} className="my-3 space-y-3 rounded-xl border bg-card p-4 text-sm">
			<div className="flex items-center gap-2 font-ui text-xs font-medium uppercase tracking-wide text-muted-foreground">
				<ClipboardCheckIcon aria-hidden className="size-3.5" />
				<span>{t.title}</span>
			</div>
			<ul className="space-y-3">
				{check.findings.map((finding) => (
					<Finding key={finding.index} finding={finding}
						onRedo={(when) => onRedo(finding, when)} onDismiss={() => onDismiss(finding)} />
				))}
			</ul>
			{waitingErrors && check.manual && (
				<p data-testid="assistant-check-manual" className="font-ui text-xs text-muted-foreground">{check.manual === "limit" ? t.limit(ASSISTANT_REPAIR_LIMIT) : t.backgroundOff}</p>
			)}
		</div>
		</MarkdownDisplayOnlyContext.Provider>
		</FigureCommentContext.Provider>
		</RenderFailureContext.Provider>
	);
}
