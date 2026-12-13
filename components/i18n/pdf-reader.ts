/**
 * THE PDF READER'S TEXT (components/pdf-reader, the open_pdf line, and the
 * chips and question figures that open the reader), in English and Chinese.
 * The language is the app's (components/app-locale.tsx).
 */

import type { AppLanguage } from "@/src/core";
import { useAppLocale } from "@/components/app-locale";

const en = {
	reader: "PDF reader",
	hideThumbnails: "Hide page thumbnails",
	showThumbnails: "Show page thumbnails",
	hidePages: "Hide pages",
	showPages: "Show pages",
	pageNumber: "Page number",
	pageCount: (count: number) => `/ ${count}`,
	zoomOut: "Zoom out",
	zoomIn: "Zoom in",
	fitWidth: "Fit the width",
	closeReader: "Close the PDF reader",
	close: "Close",
	opening: "Opening the PDF…",
	openFailed: "The PDF could not be opened.",
	tryAgain: "Try again",
	thumbnail: (page: number) => `Page ${page}`,

	// A spot on a page and its question.
	ask: "Ask",
	cancel: "Cancel",
	page: (page: number) => `Page ${page}`,
	askAboutSpot: (page: number) => `Ask about this spot on page ${page}`,
	preparing: "Preparing the close-up…",
	captureFailed: "This spot could not be captured.",
	spotAlt: (page: number) => `The spot on page ${page}`,
	spotQuestion: "Question about this spot",
	placeholderSpot: "Ask about this spot…",
	placeholderText: "Ask about this text…",
	sendFailed: "Could not send the question. Try again.",

	// Pins and their threads.
	draftPin: "The spot you are asking about",
	pin: (label: string) => `Question ${label} on this page`,
	openPin: "Open this question",
	pinTitle: (page: number, name: string) => `Page ${page} · ${name}`,
	closePin: "Close this question",
	imagesOmitted: "This model can't see images: it answered from the page text only.",

	// The top bar's Files chip.
	files: "Files",
	filesOpen: "Open one of this session's PDFs",
	filesClose: "Close the file list",
	filesMenu: "This session's PDFs",

	// Ways into the reader from the transcript.
	chipOpen: (name: string) => `Open ${name} in the PDF reader`,
	chipTitle: "Open in the PDF reader",
	attachmentOpen: (page: number, name: string) => `Open page ${page} of ${name} in the PDF reader`,
	attachmentTitle: "Open this page in the PDF reader",
	cardTitle: (page: number) => `Open page ${page} in the PDF reader`,
	cardPages: (page: number, count: number) => `Page ${page} of ${count}`,
	cardOpen: "Open",
};

export type PdfReaderStrings = typeof en;

const zh: PdfReaderStrings = {
	reader: "PDF 阅读器",
	hideThumbnails: "隐藏页面缩略图",
	showThumbnails: "显示页面缩略图",
	hidePages: "隐藏缩略图",
	showPages: "显示缩略图",
	pageNumber: "页码",
	pageCount: (count: number) => `/ ${count}`,
	zoomOut: "缩小",
	zoomIn: "放大",
	fitWidth: "适应宽度",
	closeReader: "关闭 PDF 阅读器",
	close: "关闭",
	opening: "正在打开 PDF…",
	openFailed: "无法打开这个 PDF。",
	tryAgain: "重试",
	thumbnail: (page: number) => `第 ${page} 页`,

	ask: "提问",
	cancel: "取消",
	page: (page: number) => `第 ${page} 页`,
	askAboutSpot: (page: number) => `就第 ${page} 页的这个位置提问`,
	preparing: "正在准备局部截图…",
	captureFailed: "这个位置截图失败。",
	spotAlt: (page: number) => `第 ${page} 页上的这个位置`,
	spotQuestion: "关于这个位置的问题",
	placeholderSpot: "就这个位置提问…",
	placeholderText: "就这段文字提问…",
	sendFailed: "问题没有发出去，请重试。",

	draftPin: "你正在提问的位置",
	pin: (label: string) => `本页的第 ${label} 个提问`,
	openPin: "打开这个提问",
	pinTitle: (page: number, name: string) => `第 ${page} 页 · ${name}`,
	closePin: "关闭这个提问",
	imagesOmitted: "这个模型看不了图片，只根据本页文字回答。",

	files: "文件",
	filesOpen: "打开本会话的 PDF",
	filesClose: "关闭文件列表",
	filesMenu: "本会话的 PDF",

	chipOpen: (name: string) => `在 PDF 阅读器中打开 ${name}`,
	chipTitle: "在 PDF 阅读器中打开",
	attachmentOpen: (page: number, name: string) => `在 PDF 阅读器中打开 ${name} 的第 ${page} 页`,
	attachmentTitle: "在 PDF 阅读器中打开这一页",
	cardTitle: (page: number) => `在 PDF 阅读器中打开第 ${page} 页`,
	cardPages: (page: number, count: number) => `第 ${page} 页 / 共 ${count} 页`,
	cardOpen: "打开",
};

export function pdfReaderStrings(locale: AppLanguage): PdfReaderStrings {
	return locale === "zh" ? zh : en;
}

export function usePdfReaderStrings(): PdfReaderStrings {
	return pdfReaderStrings(useAppLocale());
}
