"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { MessageCircleQuestion, PanelLeftClose, PanelLeftOpen, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import { pdfLabel, type SidePinInput } from "@/src/core";
import { cn } from "@/lib/utils";
import { MenuShell } from "@/components/menu-shell";
import { useInteractionLayers } from "@/components/interaction-layers";
import { isInteractionScopeEligible } from "@/components/plugin-input-focus";
import { Button } from "@/components/ui/button";
import { createTextLayer, cutPinImages, openPdfDocument, pageText, type CutImage } from "./pdfjs-client";
import {
	PDF_READER_DEFAULT_WIDTH, PDF_READER_WIDTH_KEY, clampReaderWidth, currentPageAt, newPinThreadId,
	parsePageInput, parseReaderWidth, releasePageSurface, stepZoom,
} from "./pdf-reader-geometry";
import type { PdfReaderApi, PdfReaderTarget } from "./pdf-reader-context";
import { PinThreadCard, type PinThreadView } from "./pin-thread-card";
import { usePdfReaderStrings } from "@/components/i18n/pdf-reader";
import { useServerText } from "@/components/i18n/server-text";

/**
 * THE PDF READER (owner design 2026-12-11): one of the session's PDFs beside
 * the lesson, in a split the learner can widen. A rail of page thumbnails
 * (click to turn there), the pages one under another, a page box and zoom.
 * A click anywhere on a page opens a small box at that spot — the close-up
 * the side model will see, a red dot on the spot — and Ask starts a side
 * question pinned there (one thread per pin, never in the main chat),
 * answered in a card beside the pin (pin-thread-card.tsx). Selected page
 * text can be asked about the same way. Pins stay on the page; a click on
 * one reopens its card.
 */

export interface PdfPinMark {
	threadId: string;
	page: number;
	x: number;
	y: number;
	/** The pin's number on this PDF (1, 2, …). */
	label: string;
}

/** A spot the learner clicked, waiting for its question. */
interface Spot {
	threadId: string;
	page: number;
	x: number;
	y: number;
	quote?: string;
	cut?: { crop: CutImage; page: CutImage; text: string } | "failed";
}

export interface PdfAskSpot {
	draft: SidePinInput;
	quote?: string;
	text: string;
}

interface PageSize { w: number; h: number }

type DocState =
	| { status: "loading" }
	| { status: "error"; message: string }
	| { status: "ready"; doc: PDFDocumentProxy; sizes: PageSize[] };

const PAGE_GAP = 12;
const PAGE_PADDING = 16;

/** The split: the reader at the row's right edge, its width remembered on this device. */
export function PdfReaderDock({ chatId, api, rowRef, reserve = 0, pins, activeThreadId, activeThread, onOpenPin, onClosePin, onAskSpot }: {
	chatId: string;
	api: PdfReaderApi;
	rowRef: RefObject<HTMLElement | null>;
	/** Width other panels in the row take. */
	reserve?: number;
	pins: readonly PdfPinMark[];
	/** The pin whose card is open, and what its thread holds. */
	activeThreadId: string | null;
	activeThread: PinThreadView | null;
	onOpenPin: (threadId: string) => void;
	onClosePin: () => void;
	onAskSpot: (ask: PdfAskSpot) => Promise<boolean>;
}) {
	const t = usePdfReaderStrings();
	const [width, setWidth] = useState(PDF_READER_DEFAULT_WIDTH);
	const [rowWidth, setRowWidth] = useState(0);
	useLayoutEffect(() => {
		try { setWidth(parseReaderWidth(window.localStorage.getItem(PDF_READER_WIDTH_KEY)) ?? PDF_READER_DEFAULT_WIDTH); } catch { /* storage denied */ }
	}, []);
	useLayoutEffect(() => {
		const row = rowRef.current;
		if (!row) return;
		const measure = () => setRowWidth(row.getBoundingClientRect().width);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(row);
		return () => observer.disconnect();
	}, [rowRef, api.current !== null]);
	if (!api.current) return null;
	const shown = rowWidth > 0 ? clampReaderWidth(width, rowWidth - reserve) : width;
	const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
		if (event.button !== 0) return;
		event.preventDefault();
		const handle = event.currentTarget;
		handle.setPointerCapture(event.pointerId);
		const startX = event.clientX;
		const start = shown;
		let latest = start;
		const move = (next: PointerEvent) => {
			latest = clampReaderWidth(start - (next.clientX - startX), (rowRef.current?.getBoundingClientRect().width ?? rowWidth) - reserve);
			setWidth(latest);
		};
		const end = () => {
			handle.removeEventListener("pointermove", move);
			handle.removeEventListener("pointerup", end);
			handle.removeEventListener("pointercancel", end);
			try { window.localStorage.setItem(PDF_READER_WIDTH_KEY, String(latest)); } catch { /* storage denied */ }
		};
		handle.addEventListener("pointermove", move);
		handle.addEventListener("pointerup", end);
		handle.addEventListener("pointercancel", end);
	};
	return (
		<aside aria-label={t.reader} data-testid="pdf-reader" style={{ width: shown }} className="relative flex min-h-0 shrink-0 flex-col border-l border-border bg-muted/30">
			<div aria-hidden="true" data-testid="pdf-reader-resize" onPointerDown={startResize}
				className="absolute inset-y-0 -left-1 z-20 w-2 cursor-ew-resize touch-none hover:bg-primary/20" />
			<PdfReaderPanel key={`${chatId}:${api.current.path}`} chatId={chatId} target={api.current} onClose={api.close}
				onPage={(page) => api.notePage(api.current!.path, page)} pins={pins} activeThreadId={activeThreadId} activeThread={activeThread}
				onOpenPin={onOpenPin} onClosePin={onClosePin} onAskSpot={onAskSpot} />
		</aside>
	);
}

function PdfReaderPanel({ chatId, target, onClose, onPage, pins, activeThreadId, activeThread, onOpenPin, onClosePin, onAskSpot }: {
	chatId: string;
	target: PdfReaderTarget;
	onClose: () => void;
	onPage: (page: number) => void;
	pins: readonly PdfPinMark[];
	activeThreadId: string | null;
	activeThread: PinThreadView | null;
	onOpenPin: (threadId: string) => void;
	onClosePin: () => void;
	onAskSpot: (ask: PdfAskSpot) => Promise<boolean>;
}) {
	const t = usePdfReaderStrings();
	const said = useServerText();
	const tRef = useRef(t);
	tRef.current = t;
	const { path } = target;
	const [state, setState] = useState<DocState>({ status: "loading" });
	const [attempt, setAttempt] = useState(0);
	const [zoom, setZoom] = useState(1);
	const [viewWidth, setViewWidth] = useState(0);
	const [railOpen, setRailOpen] = useState(true);
	const [currentPage, setCurrentPage] = useState(target.page);
	const [pageDraft, setPageDraft] = useState<string | null>(null);
	const [spot, setSpot] = useState<Spot | null>(null);
	const [asked, setAsked] = useState<Spot | null>(null);
	const [selectionAsk, setSelectionAsk] = useState<{ page: number; x: number; y: number; quote: string; left: number; top: number } | null>(null);
	const scrollRef = useRef<HTMLDivElement>(null);
	const pageRefs = useRef(new Map<number, HTMLDivElement>());
	const pagesCache = useRef(new Map<number, Promise<PDFPageProxy>>());
	const currentRef = useRef(currentPage);
	currentRef.current = currentPage;
	const onPageRef = useRef(onPage);
	onPageRef.current = onPage;

	// Load the PDF: the server hands over only a PDF this session refers to.
	useEffect(() => {
		let cancelled = false;
		let task: PDFDocumentLoadingTask | null = null;
		setState({ status: "loading" });
		pagesCache.current = new Map();
		(async () => {
			try {
				const response = await fetch(`/api/chats/${encodeURIComponent(chatId)}/pdfs/file?path=${encodeURIComponent(path)}`, { cache: "no-store" });
				if (!response.ok) {
					const body = await response.json().catch(() => null) as { error?: string } | null;
					throw new Error(body?.error ?? tRef.current.openFailed);
				}
				const bytes = new Uint8Array(await response.arrayBuffer());
				if (cancelled) return;
				const opened = await openPdfDocument(bytes);
				task = opened.task;
				if (cancelled) { void task.destroy(); return; }
				const sizes: PageSize[] = [];
				for (let number = 1; number <= opened.doc.numPages; number++) {
					const page = opened.doc.getPage(number);
					pagesCache.current.set(number, page);
					const viewport = (await page).getViewport({ scale: 1 });
					sizes.push({ w: viewport.width, h: viewport.height });
					if (cancelled) return;
				}
				setState({ status: "ready", doc: opened.doc, sizes });
			} catch (error) {
				if (!cancelled) setState({ status: "error", message: error instanceof Error ? error.message : tRef.current.openFailed });
			}
		})();
		return () => { cancelled = true; if (task) void task.destroy(); };
	}, [chatId, path, attempt]);

	const getPage = useCallback((number: number): Promise<PDFPageProxy> | null => {
		if (state.status !== "ready") return null;
		let page = pagesCache.current.get(number);
		if (!page) { page = state.doc.getPage(number); pagesCache.current.set(number, page); }
		return page;
	}, [state]);

	// Fit the panel's width; zoom multiplies that.
	useLayoutEffect(() => {
		const scroll = scrollRef.current;
		if (!scroll) return;
		const measure = () => setViewWidth(scroll.clientWidth);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(scroll);
		return () => observer.disconnect();
	}, [state.status]);
	const widest = state.status === "ready" ? Math.max(...state.sizes.map((size) => size.w)) : 0;
	const fit = widest > 0 && viewWidth > 0 ? Math.max(0.1, (viewWidth - 2 * PAGE_PADDING) / widest) : 1;
	const scale = fit * zoom;

	const scrollToPage = useCallback((page: number, fraction = 0) => {
		const scroll = scrollRef.current;
		const element = pageRefs.current.get(page);
		if (!scroll || !element) return;
		scroll.scrollTop = element.offsetTop - PAGE_PADDING + fraction * element.offsetHeight;
		setCurrentPage(page);
	}, []);

	// Turn to the requested page when the document is ready, and on every new open.
	const ready = state.status === "ready";
	useLayoutEffect(() => {
		if (!ready || viewWidth === 0) return;
		const count = state.status === "ready" ? state.sizes.length : 1;
		scrollToPage(Math.min(count, Math.max(1, target.page)));
	}, [ready, viewWidth === 0, target.nonce]);

	// Keep the page being read in place when the scale changes.
	const lastScale = useRef(scale);
	useLayoutEffect(() => {
		if (lastScale.current === scale) return;
		lastScale.current = scale;
		const scroll = scrollRef.current;
		const element = pageRefs.current.get(currentRef.current);
		if (!scroll || !element) return;
		scrollToPage(currentRef.current);
	}, [scale, scrollToPage]);

	const onScroll = () => {
		const scroll = scrollRef.current;
		if (!scroll || state.status !== "ready") return;
		const layout = state.sizes.map((_, index) => {
			const element = pageRefs.current.get(index + 1);
			return { top: element?.offsetTop ?? 0, height: element?.offsetHeight ?? 0 };
		});
		const page = currentPageAt(layout, scroll.scrollTop, scroll.clientHeight);
		if (page !== currentRef.current) setCurrentPage(page);
		setSelectionAsk(null);
	};
	useEffect(() => { onPageRef.current(currentPage); }, [currentPage]);

	// A spot: cut its close-up and page picture at once, so the box shows what the model will see.
	const openSpot = useCallback((page: number, x: number, y: number, quote?: string) => {
		const threadId = newPinThreadId();
		setSelectionAsk(null);
		setSpot({ threadId, page, x, y, ...(quote ? { quote } : {}) });
		const proxy = getPage(page);
		if (!proxy) return;
		void (async () => {
			try {
				const loaded = await proxy;
				const [images, text] = await Promise.all([cutPinImages(loaded, x, y), pageText(loaded).catch(() => "")]);
				setSpot((current) => current?.threadId === threadId ? { ...current, cut: { crop: images.crop, page: images.page, text } } : current);
			} catch {
				setSpot((current) => current?.threadId === threadId ? { ...current, cut: "failed" } : current);
			}
		})();
	}, [getPage]);

	const onPageClick = useCallback((page: number, event: React.MouseEvent<HTMLDivElement>) => {
		if (event.button !== 0 || event.defaultPrevented || event.detail > 1) return;
		if (window.getSelection()?.toString().trim()) return; // a drag that selected text
		if (event.target instanceof Element && event.target.closest("a, button, input, textarea, [data-pdf-pin]")) return;
		const rect = event.currentTarget.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return;
		openSpot(page, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
	}, [openSpot]);

	// Selected page text: a small Ask button at the selection's end.
	const onMouseUp = () => {
		requestAnimationFrame(() => {
			const selection = window.getSelection();
			const scroll = scrollRef.current;
			const quote = selection?.toString().trim();
			if (!selection || selection.isCollapsed || !quote || !scroll || selection.rangeCount === 0) return;
			const range = selection.getRangeAt(0);
			const host = (range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement)?.closest<HTMLElement>("[data-pdf-page]");
			if (!host || !scroll.contains(host)) return;
			const rects = [...range.getClientRects()].filter((rect) => rect.width || rect.height);
			const last = rects.at(-1);
			if (!last) return;
			const pageRect = host.getBoundingClientRect();
			const scrollRect = scroll.getBoundingClientRect();
			const page = Number(host.dataset.pdfPage);
			setSelectionAsk({
				page, quote: quote.slice(0, 4_000),
				x: Math.min(1, Math.max(0, (last.right - pageRect.left) / pageRect.width)),
				y: Math.min(1, Math.max(0, (last.top + last.height / 2 - pageRect.top) / pageRect.height)),
				left: last.right - scrollRect.left + scroll.scrollLeft, top: last.bottom - scrollRect.top + scroll.scrollTop + 4,
			});
		});
	};

	// The draft pin stays on the page while its question is being asked, until the thread lands.
	const landed = new Set(pins.map((pin) => pin.threadId));
	useEffect(() => {
		if (asked && (activeThreadId !== asked.threadId || landed.has(asked.threadId))) setAsked(null);
	}, [activeThreadId, asked, pins]);
	const marks = useMemo(() => {
		const all: (PdfPinMark & { draft?: boolean })[] = [...pins];
		for (const extra of [asked, spot]) {
			if (extra && !all.some((mark) => mark.threadId === extra.threadId)) all.push({ threadId: extra.threadId, page: extra.page, x: extra.x, y: extra.y, label: "", draft: true });
		}
		return all;
	}, [pins, asked, spot]);
	const pinnedPages = useMemo(() => new Set(pins.map((pin) => pin.page)), [pins]);

	const ask = async (text: string): Promise<boolean> => {
		if (!spot || !spot.cut || spot.cut === "failed") return false;
		const draft: SidePinInput = {
			threadId: spot.threadId, path, page: spot.page, x: spot.x, y: spot.y,
			...(spot.cut.text ? { pageText: spot.cut.text } : {}),
			crop: { mimeType: spot.cut.crop.mimeType, data: spot.cut.crop.data },
			pageImage: { mimeType: spot.cut.page.mimeType, data: spot.cut.page.data },
		};
		const ok = await onAskSpot({ draft, ...(spot.quote ? { quote: spot.quote } : {}), text });
		if (ok) { setAsked(spot); setSpot(null); }
		return ok;
	};

	// The open pin's card hangs off its marker on the page.
	const activePlace = activeThreadId ? marks.find((mark) => mark.threadId === activeThreadId) ?? null : null;
	const pinMarker = (threadId: string) => scrollRef.current?.querySelector<HTMLElement>(`[data-pdf-pin="${threadId}"]`) ?? null;
	const pinAnchorRef = useRef<HTMLElement | null>(null);
	useLayoutEffect(() => { pinAnchorRef.current = activeThreadId ? pinMarker(activeThreadId) : null; });

	const count = state.status === "ready" ? state.sizes.length : 0;
	const jump = (text: string) => {
		const page = parsePageInput(text, count);
		setPageDraft(null);
		if (page) scrollToPage(page);
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex h-10 shrink-0 items-center gap-1 border-b border-border px-2 font-ui text-xs">
				<Button type="button" size="icon-xs" variant="ghost" aria-label={railOpen ? t.hideThumbnails : t.showThumbnails}
					title={railOpen ? t.hidePages : t.showPages} onClick={() => setRailOpen((open) => !open)}>
					{railOpen ? <PanelLeftClose aria-hidden="true" /> : <PanelLeftOpen aria-hidden="true" />}
				</Button>
				<span className="min-w-0 flex-1 truncate text-sm font-medium" title={path} data-testid="pdf-reader-title">{pdfLabel(path)}</span>
				{count > 0 && (
					<span className="flex shrink-0 items-center gap-1 text-muted-foreground">
						<input aria-label={t.pageNumber} data-testid="pdf-reader-page-input" inputMode="numeric"
							className="h-6 w-10 rounded border bg-background px-1 text-center text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
							value={pageDraft ?? String(currentPage)} onChange={(event) => setPageDraft(event.target.value)}
							onFocus={(event) => event.currentTarget.select()} onBlur={() => setPageDraft(null)}
							onKeyDown={(event) => {
								if (event.key === "Enter") { event.preventDefault(); jump(event.currentTarget.value); event.currentTarget.blur(); }
								else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setPageDraft(null); event.currentTarget.blur(); }
							}} />
						<span data-testid="pdf-reader-page-count">{t.pageCount(count)}</span>
					</span>
				)}
				<Button type="button" size="icon-xs" variant="ghost" aria-label={t.zoomOut} title={t.zoomOut} disabled={count === 0} onClick={() => setZoom((value) => stepZoom(value, -1))}><ZoomOut aria-hidden="true" /></Button>
				<button type="button" className="w-10 shrink-0 rounded text-center text-muted-foreground hover:text-foreground" title={t.fitWidth} aria-label={t.fitWidth} disabled={count === 0} onClick={() => setZoom(1)}>
					{Math.round(zoom * 100)}%
				</button>
				<Button type="button" size="icon-xs" variant="ghost" aria-label={t.zoomIn} title={t.zoomIn} disabled={count === 0} onClick={() => setZoom((value) => stepZoom(value, 1))}><ZoomIn aria-hidden="true" /></Button>
				<Button type="button" size="icon-xs" variant="ghost" aria-label={t.closeReader} title={t.close} data-testid="pdf-reader-close" onClick={onClose}><X aria-hidden="true" /></Button>
			</div>
			<div className="flex min-h-0 flex-1">
				{railOpen && state.status === "ready" && (
					<ThumbnailRail sizes={state.sizes} getPage={getPage} current={currentPage} pinned={pinnedPages} onPick={(page) => scrollToPage(page)} />
				)}
				<div ref={scrollRef} data-testid="pdf-reader-pages" onScroll={onScroll} onMouseUp={onMouseUp}
					className="relative min-h-0 min-w-0 flex-1 overflow-auto">
					{state.status === "loading" && <p role="status" className="p-6 text-sm text-muted-foreground">{t.opening}</p>}
					{state.status === "error" && (
						<div role="alert" className="flex flex-col items-start gap-2 p-6 text-sm">
							<p className="text-destructive">{said(state.message)}</p>
							<Button type="button" size="xs" variant="outline" onClick={() => setAttempt((value) => value + 1)}><RotateCw aria-hidden="true" />{t.tryAgain}</Button>
						</div>
					)}
					{state.status === "ready" && (
						<div className="flex w-max min-w-full flex-col items-center" style={{ gap: PAGE_GAP, padding: PAGE_PADDING }}>
							{state.sizes.map((size, index) => (
								<PdfPage key={index + 1} number={index + 1} size={size} scale={scale} getPage={getPage} scrollRef={scrollRef}
									register={(element) => { if (element) pageRefs.current.set(index + 1, element); else pageRefs.current.delete(index + 1); }}
									marks={marks.filter((mark) => mark.page === index + 1)} activeThreadId={activeThreadId ?? spot?.threadId ?? null}
									onClick={onPageClick} onOpenPin={onOpenPin} />
							))}
						</div>
					)}
					{selectionAsk && (
						<button type="button" data-testid="pdf-selection-ask"
							style={{ position: "absolute", left: selectionAsk.left, top: selectionAsk.top }}
							className="z-10 flex -translate-x-full items-center gap-1 rounded-md border bg-popover px-2 py-1 font-ui text-xs shadow-md hover:bg-accent"
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => openSpot(selectionAsk.page, selectionAsk.x, selectionAsk.y, selectionAsk.quote)}>
							<MessageCircleQuestion aria-hidden="true" className="size-3.5" />{t.ask}
						</button>
					)}
				</div>
			</div>
			{spot && <SpotPopover key={spot.threadId} spot={spot} onAsk={ask} onClose={() => setSpot(null)} />}
			{!spot && activeThreadId && activeThread && activePlace && (
				<MenuShell key={activeThreadId} testid="pdf-pin-popover" anchorRef={pinAnchorRef} getAnchorRect={() => pinMarker(activeThreadId)?.getBoundingClientRect() ?? null}
					preferredSide="down" align="left" menuClass="w-[22rem] rounded-xl border bg-popover p-2.5 text-sm shadow-xl"
					onClose={() => { onClosePin(); return "closed"; }}>
					<PinThreadCard path={path} page={activePlace.page} view={activeThread} onClose={onClosePin}
						cropDataUrl={asked?.threadId === activeThreadId && asked.cut && asked.cut !== "failed" ? asked.cut.crop.dataUrl : undefined} />
				</MenuShell>
			)}
		</div>
	);
}

/** One page: its canvas and text layer while near the view, and its pins. */
const PdfPage = memo(function PdfPage({ number, size, scale, getPage, scrollRef, register, marks, activeThreadId, onClick, onOpenPin }: {
	number: number;
	size: PageSize;
	scale: number;
	getPage: (number: number) => Promise<PDFPageProxy> | null;
	scrollRef: RefObject<HTMLDivElement | null>;
	register: (element: HTMLDivElement | null) => void;
	marks: readonly (PdfPinMark & { draft?: boolean })[];
	activeThreadId: string | null;
	onClick: (page: number, event: React.MouseEvent<HTMLDivElement>) => void;
	onOpenPin: (threadId: string) => void;
}) {
	const t = usePdfReaderStrings();
	const boxRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const textRef = useRef<HTMLDivElement>(null);
	const [near, setNear] = useState(false);
	const registerRef = useRef(register);
	registerRef.current = register;
	useLayoutEffect(() => {
		registerRef.current(boxRef.current);
		return () => registerRef.current(null);
	}, []);
	useEffect(() => {
		const box = boxRef.current;
		if (!box) return;
		const observer = new IntersectionObserver((entries) => setNear(entries.some((entry) => entry.isIntersecting)), { root: scrollRef.current, rootMargin: "800px 0px" });
		observer.observe(box);
		return () => observer.disconnect();
	}, [scrollRef]);
	useEffect(() => {
		if (!near) {
			// The cleanup below has stopped any drawing; now drop what was drawn.
			releasePageSurface(canvasRef.current, textRef.current);
			return;
		}
		const proxy = getPage(number);
		const canvas = canvasRef.current;
		const text = textRef.current;
		if (!proxy || !canvas || !text) return;
		let cancelled = false;
		let task: RenderTask | null = null;
		let layer: { cancel: () => void } | null = null;
		void (async () => {
			try {
				const page = await proxy;
				if (cancelled) return;
				const ratio = Math.min(window.devicePixelRatio || 1, 3);
				const viewport = page.getViewport({ scale });
				canvas.width = Math.floor(viewport.width * ratio);
				canvas.height = Math.floor(viewport.height * ratio);
				task = page.render({ canvas, viewport, ...(ratio !== 1 ? { transform: [ratio, 0, 0, ratio, 0, 0] } : {}) });
				await task.promise;
				if (cancelled) return;
				text.replaceChildren();
				const textLayer = await createTextLayer({ textContentSource: page.streamTextContent(), container: text, viewport });
				if (cancelled) { textLayer.cancel(); return; }
				layer = textLayer;
				await textLayer.render();
			} catch { /* cancelled or unrenderable: the page stays blank */ }
		})();
		return () => { cancelled = true; task?.cancel(); layer?.cancel(); };
	}, [near, scale, number, getPage]);
	const width = Math.floor(size.w * scale);
	const height = Math.floor(size.h * scale);
	return (
		<div ref={boxRef} data-pdf-page={number} data-testid="pdf-page" onClick={(event) => onClick(number, event)}
			className="lh-pdf-page relative shrink-0 cursor-crosshair bg-white shadow-sm ring-1 ring-black/10"
			style={{ width, height, "--scale-factor": scale, "--total-scale-factor": scale, "--scale-round-x": "1px", "--scale-round-y": "1px" } as React.CSSProperties}>
			<canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
			<div ref={textRef} className="textLayer" />
			{marks.map((mark) => (
				<button key={mark.threadId} type="button" data-pdf-pin={mark.threadId} data-testid={mark.draft ? "pdf-pin-draft" : "pdf-pin"}
					aria-label={mark.draft ? t.draftPin : t.pin(mark.label)}
					title={mark.draft ? undefined : t.openPin}
					style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%` }}
					onClick={(event) => { event.stopPropagation(); if (!mark.draft) onOpenPin(mark.threadId); }}
					className={cn(
						"absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-ui text-[10px] font-semibold shadow-md",
						mark.draft ? "size-3.5 cursor-default bg-[#e5322d] ring-2 ring-white" : "size-5 bg-primary text-primary-foreground ring-2 ring-white hover:scale-110",
						activeThreadId === mark.threadId && !mark.draft && "ring-primary/40 ring-4",
					)}>
					{mark.draft ? null : mark.label}
				</button>
			))}
		</div>
	);
});

/** The rail of page thumbnails: click one to turn to it. */
function ThumbnailRail({ sizes, getPage, current, pinned, onPick }: {
	sizes: readonly PageSize[];
	getPage: (number: number) => Promise<PDFPageProxy> | null;
	current: number;
	pinned: ReadonlySet<number>;
	onPick: (page: number) => void;
}) {
	const railRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		railRef.current?.querySelector<HTMLElement>(`[data-thumb="${current}"]`)?.scrollIntoView({ block: "nearest" });
	}, [current]);
	return (
		<div ref={railRef} data-testid="pdf-thumbnails" className="flex w-[5.5rem] shrink-0 flex-col items-center gap-3 overflow-y-auto border-r border-border py-3">
			{sizes.map((size, index) => (
				<Thumbnail key={index + 1} number={index + 1} size={size} getPage={getPage} railRef={railRef}
					current={current === index + 1} pinned={pinned.has(index + 1)} onPick={onPick} />
			))}
		</div>
	);
}

const THUMB_WIDTH = 64;

const Thumbnail = memo(function Thumbnail({ number, size, getPage, railRef, current, pinned, onPick }: {
	number: number;
	size: PageSize;
	getPage: (number: number) => Promise<PDFPageProxy> | null;
	railRef: RefObject<HTMLDivElement | null>;
	current: boolean;
	pinned: boolean;
	onPick: (page: number) => void;
}) {
	const t = usePdfReaderStrings();
	const buttonRef = useRef<HTMLButtonElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [near, setNear] = useState(false);
	const [drawn, setDrawn] = useState(false);
	useEffect(() => {
		const button = buttonRef.current;
		if (!button || drawn) return;
		const observer = new IntersectionObserver((entries) => setNear(entries.some((entry) => entry.isIntersecting)), { root: railRef.current, rootMargin: "300px 0px" });
		observer.observe(button);
		return () => observer.disconnect();
	}, [railRef, drawn]);
	useEffect(() => {
		if (!near || drawn) return;
		const proxy = getPage(number);
		const canvas = canvasRef.current;
		if (!proxy || !canvas) return;
		let cancelled = false;
		let task: RenderTask | null = null;
		void (async () => {
			try {
				const page = await proxy;
				if (cancelled) return;
				const ratio = Math.min(window.devicePixelRatio || 1, 2);
				const viewport = page.getViewport({ scale: THUMB_WIDTH / size.w });
				canvas.width = Math.floor(viewport.width * ratio);
				canvas.height = Math.floor(viewport.height * ratio);
				task = page.render({ canvas, viewport, ...(ratio !== 1 ? { transform: [ratio, 0, 0, ratio, 0, 0] } : {}) });
				await task.promise;
				if (!cancelled) setDrawn(true);
			} catch { /* cancelled */ }
		})();
		return () => { cancelled = true; task?.cancel(); };
	}, [near, drawn, number, size.w, getPage]);
	return (
		<button ref={buttonRef} type="button" data-thumb={number} data-testid="pdf-thumbnail" aria-label={t.thumbnail(number)} aria-current={current ? "page" : undefined}
			onClick={() => onPick(number)} className="group flex flex-col items-center gap-1 font-ui text-[10px] text-muted-foreground">
			<span className={cn("relative block bg-white ring-1 ring-black/10 transition-shadow", current ? "ring-2 ring-primary" : "group-hover:ring-2 group-hover:ring-primary/40")}
				style={{ width: THUMB_WIDTH, height: Math.round(THUMB_WIDTH * size.h / size.w) }}>
				<canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
				{pinned && <span aria-hidden="true" data-testid="pdf-thumbnail-pinned" className="absolute -right-1 -top-1 size-2.5 rounded-full bg-primary ring-2 ring-background" />}
			</span>
			<span className={current ? "font-medium text-foreground" : undefined}>{number}</span>
		</button>
	);
});

/** The box at a clicked spot: the close-up the side model will see, then the question. */
export function SpotPopover({ spot, onAsk, onClose }: {
	spot: Spot;
	onAsk: (text: string) => Promise<boolean>;
	onClose: () => void;
}) {
	const t = usePdfReaderStrings();
	const controller = useInteractionLayers();
	const rootRef = useRef<HTMLDivElement>(null);
	const areaRef = useRef<HTMLTextAreaElement>(null);
	const anchorRef = useRef<HTMLElement | null>(null);
	const [draft, setDraft] = useState("");
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState<string | null>(null);
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;
	const marker = () => document.querySelector<HTMLElement>(`[data-pdf-pin="${spot.threadId}"]`);
	useLayoutEffect(() => { anchorRef.current = marker(); });
	const ready = spot.cut !== undefined && spot.cut !== "failed";
	// The shell lands focus in the box and closes it on Escape; a press
	// outside closes it here, as the figure comment box does (a click on
	// another spot then opens a new box there). An open box is the
	// foreground popup, so left open it made the lesson's question dock
	// ignore Submit until the app restarted (2026-12-17).
	useEffect(() => {
		const onPointerDown = (event: PointerEvent) => {
			const box = rootRef.current?.closest<HTMLElement>("[data-lh-menu]") ?? rootRef.current;
			if (event.target instanceof Node && box?.contains(event.target)) return;
			if (isInteractionScopeEligible(box, controller)) onCloseRef.current();
		};
		document.addEventListener("pointerdown", onPointerDown);
		return () => document.removeEventListener("pointerdown", onPointerDown);
	}, [controller]);
	const send = async () => {
		if (busy || !draft.trim() || !ready) return;
		setBusy(true);
		setFailed(null);
		const ok = await onAsk(draft.trim());
		setBusy(false);
		if (!ok) setFailed(t.sendFailed);
	};
	return (
		<MenuShell testid="pdf-spot-popover" anchorRef={anchorRef} getAnchorRect={() => marker()?.getBoundingClientRect() ?? null} preferredSide="down" align="left"
			menuClass="w-80 rounded-xl border bg-popover p-2 text-sm shadow-xl" onClose={() => { onCloseRef.current(); return "closed"; }}>
			<div ref={rootRef} role="dialog" aria-label={t.askAboutSpot(spot.page)} className="flex flex-col gap-2">
				<span className="font-ui text-xs text-muted-foreground">{t.page(spot.page)}</span>
				<div className="flex h-28 items-center justify-center overflow-hidden rounded-md border bg-white">
					{spot.cut === undefined ? <span role="status" className="font-ui text-xs text-muted-foreground">{t.preparing}</span>
						: spot.cut === "failed" ? <span role="alert" className="font-ui text-xs text-destructive">{t.captureFailed}</span>
						// eslint-disable-next-line @next/next/no-img-element
						: <img src={spot.cut.crop.dataUrl} alt={t.spotAlt(spot.page)} data-testid="pdf-spot-crop" className="max-h-full max-w-full object-contain" draggable={false} />}
				</div>
				{spot.quote && <blockquote className="line-clamp-3 border-l-2 border-border pl-2 text-xs text-muted-foreground">{spot.quote}</blockquote>}
				<textarea ref={areaRef} value={draft} rows={2} aria-label={t.spotQuestion} data-testid="pdf-spot-input"
					placeholder={spot.quote ? t.placeholderText : t.placeholderSpot}
					className="field-sizing-content max-h-40 min-h-16 w-full resize-none rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
					onChange={(event) => setDraft(event.target.value)}
					onKeyDown={(event) => {
						if (event.nativeEvent.isComposing || !isInteractionScopeEligible(areaRef.current, controller)) return;
						if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); void send(); }
						else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onCloseRef.current(); }
					}} />
				{failed && <p role="status" className="text-xs text-destructive">{failed}</p>}
				<div className="flex justify-end gap-2">
					<Button type="button" size="xs" variant="outline" onPointerDown={(event) => event.preventDefault()} onClick={() => onCloseRef.current()}>{t.cancel}</Button>
					<Button type="button" size="xs" data-testid="pdf-spot-ask" disabled={busy || !draft.trim() || !ready}
						onPointerDown={(event) => event.preventDefault()} onClick={() => { void send(); }}>{t.ask}</Button>
				</div>
			</div>
		</MenuShell>
	);
}
