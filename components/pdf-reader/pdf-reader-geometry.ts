/**
 * THE PDF READER's pure half (owner design 2026-12-11; pdf-reader-panel.tsx
 * is the panel): the split's width, the pages remembered per session, the
 * zoom steps, which page is current while scrolling, and the close-up cut
 * around a clicked spot for a pin. No DOM, no pdf.js: unit-testable.
 */

/** The panel's width on this device (localStorage). */
export const PDF_READER_WIDTH_KEY = "lh:pdf-reader-width";
export const PDF_READER_DEFAULT_WIDTH = 560;
export const PDF_READER_MIN_WIDTH = 320;
/** The conversation keeps at least this much of the row. */
export const PDF_READER_MIN_CONVERSATION = 360;

/** The panel's width inside a row this wide: never under its minimum, and
 *  never so wide that the conversation gets less than its share. */
export function clampReaderWidth(width: number, rowWidth: number): number {
	const max = Math.max(PDF_READER_MIN_WIDTH, rowWidth - PDF_READER_MIN_CONVERSATION);
	const value = Number.isFinite(width) ? width : PDF_READER_DEFAULT_WIDTH;
	return Math.round(Math.min(max, Math.max(PDF_READER_MIN_WIDTH, value)));
}

export function parseReaderWidth(raw: string | null): number | null {
	const value = raw === null ? Number.NaN : Number(raw);
	return Number.isFinite(value) && value > 0 ? value : null;
}

/** The last page read of each PDF, per session (localStorage). */
export function pdfPagesKey(chatId: string): string {
	return `lh:pdf-reader-pages:${chatId}`;
}

export function parsePdfPages(raw: string | null): Record<string, number> {
	if (!raw) return {};
	try {
		const value = JSON.parse(raw) as unknown;
		if (!value || typeof value !== "object" || Array.isArray(value)) return {};
		return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => Number.isSafeInteger(entry[1]) && (entry[1] as number) >= 1));
	} catch {
		return {};
	}
}

/** Zoom, as a multiple of "fit the panel's width". */
export const PDF_ZOOM_STEPS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 3] as const;

export function stepZoom(zoom: number, step: -1 | 1): number {
	if (step > 0) return PDF_ZOOM_STEPS.find((value) => value > zoom + 1e-6) ?? PDF_ZOOM_STEPS.at(-1)!;
	return [...PDF_ZOOM_STEPS].reverse().find((value) => value < zoom - 1e-6) ?? PDF_ZOOM_STEPS[0];
}

/** The page being read: the one under a line 30% down the visible area
 *  (else the nearest one). `pages` are tops and heights in scroll space. */
export function currentPageAt(pages: readonly { top: number; height: number }[], scrollTop: number, viewHeight: number): number {
	if (pages.length === 0) return 1;
	const line = scrollTop + viewHeight * 0.3;
	let best = 0;
	let bestDistance = Number.POSITIVE_INFINITY;
	for (const [index, page] of pages.entries()) {
		if (line >= page.top && line < page.top + page.height) return index + 1;
		const distance = Math.min(Math.abs(line - page.top), Math.abs(line - page.top - page.height));
		if (distance < bestDistance) { bestDistance = distance; best = index; }
	}
	return best + 1;
}

/** A page number typed into the box: clamped to the document, else null. */
export function parsePageInput(text: string, pageCount: number): number | null {
	const value = Number.parseInt(text.trim(), 10);
	if (!Number.isFinite(value) || pageCount < 1) return null;
	return Math.min(pageCount, Math.max(1, value));
}

/** A pin's close-up: a box around the spot in page fractions (0–1), and the
 *  spot's place inside that box. Half the page's width, 0.6 of that tall,
 *  kept inside the page. `aspect` = page height / page width. */
export interface PinCrop {
	left: number;
	top: number;
	width: number;
	height: number;
	dotX: number;
	dotY: number;
}

export function pinCropBox(x: number, y: number, aspect: number): PinCrop {
	const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
	const width = 0.5;
	// Height in page-height fractions: the same 0.6 ratio in absolute terms.
	const height = Math.min(1, (width * 0.6) / (aspect > 0 ? aspect : 1.414));
	const left = Math.min(1 - width, Math.max(0, clamp01(x) - width / 2));
	const top = Math.min(1 - height, Math.max(0, clamp01(y) - height / 2));
	return { left, top, width, height, dotX: (clamp01(x) - left) / width, dotY: (clamp01(y) - top) / height };
}

/** A new pin thread's id (core SIDE_PIN_THREAD_PREFIX + time + random). */
export function newPinThreadId(random: () => string = () => crypto.randomUUID().replaceAll("-", "").slice(0, 8)): string {
	return `side_pdf_${Date.now().toString(36)}_${random()}`;
}

/**
 * Give back what a page drew once it is out of reach: a canvas of no size
 * holds no bitmap, and the text layer's spans go. Every page stays mounted
 * as a sized box with its pins, so without this a long PDF keeps one
 * bitmap for each page the learner has scrolled past.
 */
export function releasePageSurface(canvas: { width: number; height: number } | null, text: { replaceChildren: () => void } | null): void {
	if (canvas) {
		canvas.width = 0;
		canvas.height = 0;
	}
	text?.replaceChildren();
}

/** The pixels a cut is rendered at: its long side about `longSide`. */
export function renderScaleFor(widthPt: number, heightPt: number, longSide: number): number {
	const side = Math.max(widthPt, heightPt);
	return side > 0 ? longSide / side : 1;
}
