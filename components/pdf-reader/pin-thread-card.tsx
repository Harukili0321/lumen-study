"use client";

import type { ReactNode } from "react";
import { FileText, X } from "lucide-react";
import { pdfLabel, type SideChatThread } from "@/src/core";
import { Button } from "@/components/ui/button";
import { useImageSnapshot } from "@/components/artifacts/use-image-snapshot";
import { ForkConversation } from "@/components/fork-fold";
import { usePdfReaderStrings } from "@/components/i18n/pdf-reader";
import type { ForkLive } from "@/components/use-forks";

/**
 * A PDF PIN'S THREAD (owner design 2026-12-13): the card beside a pin on the
 * page. The transcript's forks fold in under a segment; a pin has no segment,
 * so its question and answers show here, in the reader, with the same
 * conversation and follow-up box a fork has. Closing the card detaches the
 * view only: an answer in flight goes on, and the pin reopens it.
 */

/** What the reader's host knows of the open pin's thread. */
export interface PinThreadView {
	/** Absent until the new thread's first snapshot lands. */
	thread?: SideChatThread;
	live?: ForkLive;
	onRetry: () => void;
	/** The follow-up box (a ForkInput). */
	followUp: ReactNode;
}

/** The close-up the side model was shown, with its red dot. */
function PinSpot({ page, snapshotId, dataUrl }: { page: number; snapshotId?: string; dataUrl?: string }) {
	const t = usePdfReaderStrings();
	const snapshot = useImageSnapshot(dataUrl ? undefined : snapshotId);
	const src = dataUrl ?? (snapshot.image ? `data:${snapshot.image.mimeType};base64,${snapshot.image.data}` : undefined);
	if (!src) return null;
	// eslint-disable-next-line @next/next/no-img-element
	return <img src={src} alt={t.spotAlt(page)} data-testid="pdf-pin-spot" draggable={false}
		className="max-h-32 w-full shrink-0 rounded-md border bg-white object-contain" />;
}

export function PinThreadCard({ path, page, cropDataUrl, view, onClose }: {
	path: string;
	page: number;
	/** The draft's own close-up, before the thread (and its stored snapshot) lands. */
	cropDataUrl?: string;
	view: PinThreadView;
	onClose: () => void;
}) {
	const t = usePdfReaderStrings();
	const pin = view.thread?.pdfPin;
	return (
		<div role="dialog" aria-label={t.pinTitle(page, pdfLabel(path))} data-testid="pdf-pin-card" className="flex flex-col gap-2">
			<div className="flex items-center gap-1.5">
				<FileText aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
				<span data-testid="pdf-pin-card-title" className="min-w-0 flex-1 truncate font-ui text-xs text-muted-foreground" title={path}>{t.pinTitle(page, pdfLabel(path))}</span>
				<Button type="button" size="icon-xs" variant="ghost" aria-label={t.closePin} title={t.close} data-testid="pdf-pin-card-close" onClick={onClose}><X aria-hidden="true" /></Button>
			</div>
			<PinSpot page={page} snapshotId={pin?.cropSnapshotId} dataUrl={pin ? undefined : cropDataUrl} />
			<div className="flex flex-col gap-3 font-prose">
				<ForkConversation thread={view.thread} live={view.live} onRetry={view.onRetry} />
				{view.followUp}
			</div>
		</div>
	);
}
