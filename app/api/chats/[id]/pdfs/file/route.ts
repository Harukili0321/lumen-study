import { readSessionPdf } from "@/src/server";

export const runtime = "nodejs";

/** One of the session's PDFs as bytes, for the reader beside the lesson.
 *  Only a path the session refers to, and only where File access allows. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	return readSessionPdf(id, new URL(req.url).searchParams.get("path"), req.signal);
}
