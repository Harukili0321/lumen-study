import * as fs from "node:fs/promises";
import * as path from "node:path";
import { PATHS } from "../../config.ts";
import { pdfLabel, sessionPdfPaths } from "../core/session-pdfs.ts";
import { resolveSourcePath } from "../agent/tools/fs-shared.ts";
import { readPdfFigureFile } from "../agent/tools/pdf-figure.ts";
import { stores } from "./stores.ts";

/**
 * THE PDF READER's server half (owner, 2026-12-11): the list of the
 * session's PDFs, one of them as bytes for the reader beside the lesson
 * (pdf.js renders it in the browser), and the pdf.js runtime files the
 * browser loads (worker, CJK character maps, fonts, image decoders).
 *
 * A PDF is read only when its exact path is one the session refers to
 * (core/session-pdfs.ts) AND the file-access settings allow it
 * (resolveSourcePath: restricted folders, protected locations). The
 * client can never name another file.
 */

export interface SessionPdfEntry {
	path: string;
	name: string;
}

/** The session's PDFs, first mention first; null for an unknown chat. */
export function listSessionPdfs(chatId: string): SessionPdfEntry[] | null {
	const record = stores.chatStore.getChat(chatId);
	if (!record) return null;
	return sessionPdfPaths(record.messages).map((path) => ({ path, name: pdfLabel(path) }));
}

/** One of the session's PDFs, as the reader's bytes. */
export async function readSessionPdf(chatId: string, requested: string | null, signal?: AbortSignal): Promise<Response> {
	const record = stores.chatStore.getChat(chatId);
	if (!record) return Response.json({ error: "Unknown chat" }, { status: 404 });
	if (!requested || !sessionPdfPaths(record.messages).includes(requested)) {
		return Response.json({ error: "That PDF is not part of this session" }, { status: 404 });
	}
	let bytes: Uint8Array;
	try {
		bytes = await readPdfFigureFile(resolveSourcePath(requested), signal);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		const reason = code === "ENOENT" ? "The file is gone: it was moved or deleted." : error instanceof Error ? error.message : String(error);
		return Response.json({ error: reason }, { status: code === "ENOENT" ? 404 : 403 });
	}
	// pdf.js finds the header within the first KiB; anything else is not a PDF.
	if (!Buffer.from(bytes.subarray(0, 1024)).includes("%PDF-")) return Response.json({ error: "The file is not a PDF." }, { status: 415 });
	return new Response(new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength), {
		headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
	});
}

/** The pdf.js runtime files the reader may load, by folder. */
const PDFJS_ASSETS: Record<string, { pattern: RegExp; type: (file: string) => string }> = {
	build: { pattern: /^pdf\.worker\.min\.mjs$/, type: () => "text/javascript; charset=utf-8" },
	cmaps: { pattern: /^[A-Za-z0-9._-]+\.bcmap$/, type: () => "application/octet-stream" },
	standard_fonts: { pattern: /^[A-Za-z0-9._-]+\.(pfb|ttf|otf)$/, type: () => "application/octet-stream" },
	wasm: { pattern: /^[A-Za-z0-9._-]+\.(wasm|js)$/, type: (file) => file.endsWith(".wasm") ? "application/wasm" : "text/javascript; charset=utf-8" },
	iccs: { pattern: /^[A-Za-z0-9._-]+\.icc$/, type: () => "application/octet-stream" },
};

/** One pdf.js runtime file from node_modules/pdfjs-dist (a fixed allowlist, never a free path). */
export async function pdfjsAsset(parts: readonly string[]): Promise<Response> {
	const [folder, file, ...rest] = parts;
	const kind = folder && Object.hasOwn(PDFJS_ASSETS, folder) ? PDFJS_ASSETS[folder] : undefined;
	if (!kind || !file || rest.length > 0 || !kind.pattern.test(file)) return new Response("Not found", { status: 404 });
	try {
		const bytes = await fs.readFile(path.join(PATHS.root, "node_modules", "pdfjs-dist", folder!, file));
		return new Response(new Uint8Array(bytes), { headers: { "Content-Type": kind.type(file), "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" } });
	} catch {
		return new Response("Not found", { status: 404 });
	}
}
