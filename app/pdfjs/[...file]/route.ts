import { pdfjsAsset } from "@/src/server";

export const runtime = "nodejs";

/** pdf.js's runtime files for the PDF reader (worker, CJK character maps,
 *  standard fonts, image decoders, color profiles): a fixed allowlist of
 *  public library files. Deliberately outside /api: the desktop shell adds
 *  its API credential only to the main frame's /api requests, and pdf.js's
 *  worker fetches some of these itself. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string[] }> }) {
	const { file } = await params;
	return pdfjsAsset(file);
}
