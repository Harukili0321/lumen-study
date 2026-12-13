"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { isOpenPdfDetails, isPdfPath, OPEN_PDF_TOOL, sessionPdfPaths, type LhMessage, type LhViewMessage, type OpenPdfDetails } from "@/src/core";
import { parsePdfPages, pdfPagesKey } from "./pdf-reader-geometry";

/**
 * THE PDF READER's seam (owner design 2026-12-11): the chat page owns which
 * PDF the reader beside the lesson shows; a PDF chip in a message, a
 * question's PDF page, the open_pdf card and the top bar's Files menu open
 * it through this context. Without a provider (previews, tests, other
 * surfaces) they stay as they were.
 */

export interface PdfReaderTarget {
	path: string;
	page: number;
	/** Bumps on every open: the reader turns to `page` again even when it is unchanged. */
	nonce: number;
}

export interface PdfReaderApi {
	/** What the reader shows; null while it is closed. */
	current: PdfReaderTarget | null;
	/** The PDFs the session refers to (core/session-pdfs.ts). */
	pdfs: readonly string[];
	/** Open a PDF at a page (absent: the page last read in this session, else 1). */
	open: (path: string, page?: number) => void;
	close: () => void;
	/** The page the learner reads now (remembered per PDF, per session). */
	notePage: (path: string, page: number) => void;
}

export const PdfReaderContext = createContext<PdfReaderApi | null>(null);

export function usePdfReader(): PdfReaderApi | null {
	return useContext(PdfReaderContext);
}

function openPdfResults(view: readonly LhViewMessage[]): { key: string; details: OpenPdfDetails }[] {
	const out: { key: string; details: OpenPdfDetails }[] = [];
	for (const message of view) {
		for (const part of message.parts) {
			if (part.type === `tool-${OPEN_PDF_TOOL}` && part.state === "output-available" && typeof part.toolCallId === "string" && isOpenPdfDetails(part.output)) {
				out.push({ key: `${message.id}:${part.toolCallId}`, details: part.output });
			}
		}
	}
	return out;
}

/** The chat page's reader state. An open_pdf result already in the record
 *  when the session opened is history; one that arrives later opens the
 *  reader on its page. What is open is not saved: a session switch remounts. */
export function usePdfReaderState({ chatId, record, view }: { chatId: string; record: readonly LhMessage[]; view: readonly LhViewMessage[] }): PdfReaderApi {
	const [current, setCurrent] = useState<PdfReaderTarget | null>(null);
	const nonce = useRef(0);
	const pdfs = useMemo(() => sessionPdfPaths(record), [record]);
	const pagesRef = useRef<Record<string, number> | null>(null);
	const pages = useCallback(() => {
		if (pagesRef.current === null) {
			try { pagesRef.current = parsePdfPages(window.localStorage.getItem(pdfPagesKey(chatId))); } catch { pagesRef.current = {}; }
		}
		return pagesRef.current;
	}, [chatId]);

	const open = useCallback((path: string, page?: number) => {
		if (!isPdfPath(path)) return;
		const target = page ?? pages()[path] ?? 1;
		setCurrent({ path, page: Math.max(1, Math.floor(target)), nonce: ++nonce.current });
	}, [pages]);
	const close = useCallback(() => setCurrent(null), []);
	const notePage = useCallback((path: string, page: number) => {
		const saved = pages();
		if (saved[path] === page) return;
		saved[path] = page;
		try { window.localStorage.setItem(pdfPagesKey(chatId), JSON.stringify(saved)); } catch { /* storage denied */ }
	}, [chatId, pages]);

	// The teacher's open_pdf: a call that lands while the session is open turns the reader to its page.
	const results = useMemo(() => openPdfResults(view), [view]);
	const seenRef = useRef<Set<string> | null>(null);
	if (seenRef.current === null) seenRef.current = new Set(results.map((result) => result.key));
	useEffect(() => {
		const seen = seenRef.current!;
		const arrived = results.filter((result) => !seen.has(result.key)).at(-1);
		for (const result of results) seen.add(result.key);
		if (arrived) open(arrived.details.path, arrived.details.page);
	}, [results, open]);

	return useMemo(() => ({ current, pdfs, open, close, notePage }), [current, pdfs, open, close, notePage]);
}
