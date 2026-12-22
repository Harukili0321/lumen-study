/**
 * What a failed turn's raw error says. Providers answer with a status and a
 * JSON body in many shapes ("500: {"message":…}", "401 {"type":"error",
 * "error":{…}}", the app's own `{"error":…}` refusals); the error bar shows a
 * plain headline for the kind of failure and the message inside the body,
 * never the JSON.
 */
export type TurnErrorKind = "key" | "quota" | "rate" | "server" | "network" | "busy" | "other";

export interface TurnErrorReading {
	kind: TurnErrorKind;
	status: number | null;
	/** The provider's own words, without the JSON around them. */
	message: string;
}

/** The first balanced `{…}` in the text (strings respected), parsed. */
function embeddedJson(text: string): { value: Record<string, unknown>; start: number; end: number } | null {
	const start = text.indexOf("{");
	if (start < 0) return null;
	let depth = 0, quoted = false;
	for (let i = start; i < text.length; i++) {
		const c = text[i];
		if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; continue; }
		if (c === '"') quoted = true;
		else if (c === "{") depth++;
		else if (c === "}" && --depth === 0) {
			try {
				const value: unknown = JSON.parse(text.slice(start, i + 1));
				return typeof value === "object" && value !== null ? { value: value as Record<string, unknown>, start, end: i + 1 } : null;
			} catch { return null; }
		}
	}
	return null;
}

const text = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null;

/** The message and status a body carries: `error` may be the text itself or
 *  the object holding it, nested one or more levels. */
function readBody(body: Record<string, unknown>, depth = 0): { message: string | null; status: number | null; type: string } {
	const inner = typeof body.error === "object" && body.error !== null && depth < 4 ? readBody(body.error as Record<string, unknown>, depth + 1) : null;
	const code = [body.status, body.code, body.statusCode].map(Number).find((n) => Number.isInteger(n) && n >= 400 && n < 600) ?? null;
	return {
		message: inner?.message ?? text(body.message) ?? text(body.error) ?? text(body.detail),
		status: inner?.status ?? code,
		type: [inner?.type, text(body.type), text(body.code)].filter(Boolean).join(" "),
	};
}

/** Where a status is written: leading the text ("503 Service…"), in the
 *  provider's prefix ("OpenAI API error (429)", "OpenRouter 429:") or named
 *  ("status code 500"). A bare number in a sentence is not one. */
const STATUS = /^\s*([45]\d\d)\b|\(([45]\d\d)\)|\b([45]\d\d):|\b(?:http|status(?: code)?|code)\s*:?\s*([45]\d\d)\b/i;

export function readTurnError(raw: string): TurnErrorReading {
	const json = embeddedJson(raw);
	const body = json ? readBody(json.value) : null;
	const around = json ? `${raw.slice(0, json.start)} ${raw.slice(json.end)}` : raw;
	const written = STATUS.exec(around)?.slice(1).find(Boolean);
	const status = written ? Number(written) : body?.status ?? null;
	const message = body?.message ?? raw.replace(/^\s*[45]\d\d\s*[:：-]?\s*/, "").trim();
	const said = `${message} ${body?.type ?? ""}`.toLowerCase();
	const kind: TurnErrorKind =
		/a turn is already running/.test(said) ? "busy"
		: status === 402 || /insufficient|quota|out of credit|credit balance|billing|usage limit/.test(said) ? "quota"
		: status === 429 || /rate.?limit|too many requests/.test(said) ? "rate"
		: status === 401 || status === 403 || /invalid.{0,12}(api.?key|x-api-key)|authentication|unauthorized/.test(said) ? "key"
		: (status !== null && status >= 500) || /overloaded|server error|service unavailable/.test(said) ? "server"
		: /failed to fetch|fetch failed|network|connection error|econn|enotfound|etimedout|timed? ?out/.test(said) ? "network"
		: "other";
	return { kind, status, message };
}
