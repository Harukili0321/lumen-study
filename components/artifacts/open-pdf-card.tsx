"use client";

import { FileTextIcon, PanelRightOpenIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { ToolCallCard } from "@/components/artifacts/tool-call-card";
import { usePdfReader } from "@/components/pdf-reader/pdf-reader-context";
import { usePdfReaderStrings } from "@/components/i18n/pdf-reader";
import { isOpenPdfDetails, pdfLabel, type ArtifactPartProps } from "@/src/core";

/**
 * The open_pdf line (owner design 2026-12-11): the teacher opened one of the
 * learner's PDFs in the reader beside the lesson. One quiet line — the
 * file and the page — that opens the reader there again. A failed or
 * still-running call, or a surface without the reader, keeps the quiet
 * tool-call card.
 */
export function OpenPdfCard({ part }: ArtifactPartProps) {
	const t = usePdfReaderStrings();
	const reader = usePdfReader();
	if (part.state !== "output-available" || !isOpenPdfDetails(part.output) || !reader) return <ToolCallCard part={part} />;
	const { path, page, pageCount } = part.output;
	const showing = reader.current?.path === path;
	return (
		<button
			type="button"
			data-testid="open-pdf-row"
			title={`${path}\n${t.cardTitle(page)}`}
			onClick={() => reader.open(path, page)}
			className={cn(
				"my-2 flex w-fit max-w-full items-center gap-2 rounded-lg border px-2.5 py-1 text-left text-sm transition-colors hover:bg-muted",
				showing ? "border-primary/40 bg-muted" : "bg-muted/40",
			)}
		>
			<FileTextIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
			<span className="shrink-0 text-xs font-medium uppercase tracking-wide text-muted-foreground">PDF</span>
			<span className="min-w-0 truncate font-medium text-foreground">{pdfLabel(path)}</span>
			<span className="shrink-0 text-xs text-muted-foreground">{t.cardPages(page, pageCount)}</span>
			<span className="ml-1 flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
				<PanelRightOpenIcon aria-hidden className="size-3.5" />
				{t.cardOpen}
			</span>
		</button>
	);
}
