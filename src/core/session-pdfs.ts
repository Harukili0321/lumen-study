import type { LhMessage } from "./native-messages.ts";
import { userFacingTextOf } from "./native-messages.ts";
import { parseComposerTokens } from "./composer-tokens.ts";
import { filePathLabel, isDirectoryReference } from "./file-paths.ts";
import { readQuestionAttachments } from "./question-attachments.ts";

/**
 * THE PDF READER's allowlist (owner, 2026-12-11): the reader beside the
 * lesson opens only PDFs the session itself refers to —
 *  - a quoted path in one of the learner's messages (the chip he attached);
 *  - a `{ pdf: { path, page } }` attachment of one of the teacher's questions;
 *  - the path of one of the teacher's `open_pdf` calls.
 * The server reads a PDF for the reader only when its exact path is in this
 * list (and the file-access settings allow it): the client cannot name any
 * other file. Browser-safe: pure logic, no node builtins.
 */

export const OPEN_PDF_TOOL = "open_pdf";

/** A path that names a PDF file by its extension (not a directory). */
export function isPdfPath(path: string): boolean {
	return !isDirectoryReference(path) && /\.pdf$/i.test(path.trim());
}

/** The file name the reader shows for a path. */
export function pdfLabel(path: string): string {
	return filePathLabel(path);
}

/** Every PDF the session refers to, first mention first, each path once. */
export function sessionPdfPaths(messages: readonly LhMessage[]): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	const add = (path: unknown) => {
		if (typeof path !== "string" || !isPdfPath(path) || seen.has(path)) return;
		seen.add(path);
		out.push(path);
	};
	for (const message of messages) {
		if (message.role === "user") {
			for (const text of userFacingTextOf(message.content)) {
				for (const token of parseComposerTokens(text)) if (token.kind === "path") add(token.path);
			}
		} else if (message.role === "assistant") {
			for (const block of message.content) {
				if (block.type !== "toolCall") continue;
				const args = block.arguments as Record<string, unknown> | undefined;
				if (block.name === OPEN_PDF_TOOL) add(args?.path);
				for (const item of readQuestionAttachments(args).attachments) if ("pdf" in item) add(item.pdf.path);
			}
		}
	}
	return out;
}

/** What an `open_pdf` call left in the record (the tool part's output). */
export interface OpenPdfDetails {
	/** The path as the teacher wrote it: the reader opens it by this path. */
	path: string;
	/** 1-based page the reader turns to. */
	page: number;
	pageCount: number;
}

export function isOpenPdfDetails(value: unknown): value is OpenPdfDetails {
	if (!value || typeof value !== "object") return false;
	const v = value as Record<string, unknown>;
	return typeof v.path === "string" && isPdfPath(v.path) && Number.isSafeInteger(v.page) && (v.page as number) >= 1
		&& Number.isSafeInteger(v.pageCount) && (v.pageCount as number) >= 1;
}
