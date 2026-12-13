import { listSessionPdfs } from "@/src/server";

/** The PDFs this session refers to (the reader's Files menu): the learner's
 *  attached paths, the teacher's question pages and open_pdf calls. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const pdfs = listSessionPdfs(id);
	if (!pdfs) return Response.json({ error: "Unknown chat" }, { status: 404 });
	return Response.json({ pdfs }, { headers: { "Cache-Control": "private, no-store" } });
}
