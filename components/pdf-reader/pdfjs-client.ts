"use client";

import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { pinCropBox, renderScaleFor, type PinCrop } from "./pdf-reader-geometry";

/**
 * pdf.js in the browser for the PDF reader: loaded on first use (never on
 * the server), its worker and data files served by app/pdfjs from the
 * installed pdfjs-dist — the same version as this bundle's API.
 */

type PdfjsModule = typeof import("pdfjs-dist");
let loading: Promise<PdfjsModule> | null = null;

export function loadPdfjs(): Promise<PdfjsModule> {
	loading ??= import("pdfjs-dist").then((lib) => {
		lib.GlobalWorkerOptions.workerSrc = "/pdfjs/build/pdf.worker.min.mjs";
		return lib;
	}).catch((error: unknown) => {
		loading = null;
		throw error;
	});
	return loading;
}

/** Open PDF bytes (pdf.js takes ownership of them). Destroy the task when done. */
export async function openPdfDocument(data: Uint8Array): Promise<{ task: PDFDocumentLoadingTask; doc: PDFDocumentProxy }> {
	const lib = await loadPdfjs();
	const task = lib.getDocument({
		data,
		// CJK documents often rely on the predefined character maps.
		cMapUrl: "/pdfjs/cmaps/",
		cMapPacked: true,
		standardFontDataUrl: "/pdfjs/standard_fonts/",
		wasmUrl: "/pdfjs/wasm/",
		iccUrl: "/pdfjs/iccs/",
		verbosity: 0,
	});
	return { task, doc: await task.promise };
}

export async function createTextLayer(...args: ConstructorParameters<PdfjsModule["TextLayer"]>) {
	const lib = await loadPdfjs();
	return new lib.TextLayer(...args);
}

/** The page's text layer as plain text (empty for a scan). */
export async function pageText(page: PDFPageProxy): Promise<string> {
	const content = await page.getTextContent();
	let text = "";
	for (const item of content.items) {
		if (!("str" in item)) continue;
		text += item.str;
		if (item.hasEOL) text += "\n";
	}
	return text.replace(/[ \t]+\n/g, "\n").trim();
}

export interface CutImage {
	mimeType: "image/jpeg";
	/** base64, no data: prefix. */
	data: string;
	dataUrl: string;
}

function canvasImage(canvas: HTMLCanvasElement, quality: number): CutImage {
	const dataUrl = canvas.toDataURL("image/jpeg", quality);
	return { mimeType: "image/jpeg", data: dataUrl.slice(dataUrl.indexOf(",") + 1), dataUrl };
}

/** Paint the page into a white canvas through `viewport` (which may be offset to cut a box out). */
async function paint(page: PDFPageProxy, viewport: ReturnType<PDFPageProxy["getViewport"]>, width: number, height: number): Promise<HTMLCanvasElement> {
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(width));
	canvas.height = Math.max(1, Math.round(height));
	const context = canvas.getContext("2d");
	if (context) { context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); }
	await page.render({ canvas, viewport }).promise;
	return canvas;
}

/** A pin's two pictures: the close-up around (x, y) with a red dot on the
 *  spot, and the whole page, small. */
export async function cutPinImages(page: PDFPageProxy, x: number, y: number): Promise<{ crop: CutImage; page: CutImage; box: PinCrop }> {
	const base = page.getViewport({ scale: 1 });
	const box = pinCropBox(x, y, base.height / base.width);
	// The close-up: about 900 px on its long side.
	const cropScale = renderScaleFor(box.width * base.width, box.height * base.height, 900);
	const cropW = box.width * base.width * cropScale;
	const cropH = box.height * base.height * cropScale;
	const cropView = page.getViewport({ scale: cropScale, offsetX: -box.left * base.width * cropScale, offsetY: -box.top * base.height * cropScale });
	const cropCanvas = await paint(page, cropView, cropW, cropH);
	const context = cropCanvas.getContext("2d");
	if (context) {
		const cx = box.dotX * cropCanvas.width;
		const cy = box.dotY * cropCanvas.height;
		const radius = Math.max(7, Math.round(cropCanvas.width / 90));
		context.beginPath();
		context.arc(cx, cy, radius + 2.5, 0, Math.PI * 2);
		context.fillStyle = "#ffffff";
		context.fill();
		context.beginPath();
		context.arc(cx, cy, radius, 0, Math.PI * 2);
		context.fillStyle = "#e5322d";
		context.fill();
	}
	// The whole page: about 1400 px on its long side.
	const pageScale = renderScaleFor(base.width, base.height, 1400);
	const pageView = page.getViewport({ scale: pageScale });
	const pageCanvas = await paint(page, pageView, pageView.width, pageView.height);
	return { crop: canvasImage(cropCanvas, 0.9), page: canvasImage(pageCanvas, 0.82), box };
}
