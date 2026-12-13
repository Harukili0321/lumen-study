import { Type } from "typebox";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { serverExecute, type ImageFileResult } from "../tool-execute.ts";
import { pdfPageCount } from "./pdf-figure.ts";
import { isPdfPath, OPEN_PDF_TOOL, pdfLabel, type OpenPdfDetails } from "../../core/session-pdfs.ts";

/**
 * open_pdf (owner, 2026-12-11): turn the PDF reader beside the lesson to a
 * page of one of the learner's PDFs — the teacher's way into the reader
 * (core/session-pdfs.ts; the learner also opens it from a PDF chip, a
 * question's page and the Files menu). Teacher only, like show_image.
 *
 * Nothing is sent back but one line: the page is not shown to the model.
 * The path the teacher wrote joins the session's PDFs, so the reader may
 * read it; the file-access settings still apply.
 */

const openPdfInput = Type.Object({
	path: Type.String({ minLength: 1, description: "Path to the learner's PDF (relative or absolute)" }),
	page: Type.Optional(Type.Integer({ minimum: 1, description: "1-based page to turn to. Default 1." })),
});

export function createOpenPdfTool(): AgentTool<typeof openPdfInput> {
	return {
		name: OPEN_PDF_TOOL,
		label: OPEN_PDF_TOOL,
		description:
			"Opens one of the learner's PDFs in the reader beside the lesson, at that page. Use it when you point the learner to a specific page or figure. " +
			"Instant. The learner can then click any spot on the page to ask about it. The result only confirms what was opened — the page is not sent back to you. " +
			"Local paths follow File access settings; use ls to discover allowed folders.",
		parameters: openPdfInput,
		execute: serverExecute(OPEN_PDF_TOOL, openPdfInput, async ({ path, page }, { signal }): Promise<ImageFileResult> => {
			if (!isPdfPath(path)) throw new Error(`${path} is not a .pdf file`);
			const target = page ?? 1;
			const pageCount = await pdfPageCount(path, signal);
			if (target > pageCount) throw new Error(`${pdfLabel(path)} has ${pageCount} page${pageCount === 1 ? "" : "s"}; page ${target} does not exist`);
			const details: OpenPdfDetails = { path, page: target, pageCount };
			return { text: `Opened ${pdfLabel(path)} at page ${target} of ${pageCount} in the reader beside the lesson.`, details };
		}),
	};
}
