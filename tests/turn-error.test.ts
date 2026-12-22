/** The error bar's reading of a failed turn (components/turn-error.ts). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readTurnError } from "../components/turn-error.ts";

describe("readTurnError", () => {
	it("takes the message out of the JSON bodies providers send", () => {
		assert.deepEqual(readTurnError('500: {"message":"Upstream provider error: overloaded","code":500}'), { kind: "server", status: 500, message: "Upstream provider error: overloaded" });
		assert.deepEqual(readTurnError('401 {"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}'), { kind: "key", status: 401, message: "invalid x-api-key" });
		assert.deepEqual(readTurnError('OpenAI API error (429): {"error":{"message":"You exceeded your current quota","type":"insufficient_quota"}}'), { kind: "quota", status: 429, message: "You exceeded your current quota" });
		assert.deepEqual(readTurnError('{"error":{"message":"Rate limit reached","code":429}}'), { kind: "rate", status: 429, message: "Rate limit reached" });
	});

	it("unwraps the app's own refusals", () => {
		assert.deepEqual(readTurnError('{"error":"Answer, ask about, or dismiss the open question first."}'), { kind: "other", status: null, message: "Answer, ask about, or dismiss the open question first." });
	});

	it("reads plain text as it is, and drops a leading status from it", () => {
		assert.deepEqual(readTurnError("OpenRouter 429: rate limited"), { kind: "rate", status: 429, message: "OpenRouter 429: rate limited" });
		assert.deepEqual(readTurnError("503 Service Unavailable"), { kind: "server", status: 503, message: "Service Unavailable" });
		assert.deepEqual(readTurnError("Failed to fetch"), { kind: "network", status: null, message: "Failed to fetch" });
		assert.equal(readTurnError("A turn is already running — try again in a moment.").kind, "busy");
		assert.deepEqual(readTurnError("An error occurred."), { kind: "other", status: null, message: "An error occurred." });
	});

	it("never mistakes a number in the sentence for a status, or braces in prose for a body", () => {
		for (const sentence of ["The prompt is 4500 tokens over the limit", "The prompt is 500 tokens over the limit"]) {
			assert.deepEqual(readTurnError(sentence), { kind: "other", status: null, message: sentence });
		}
		assert.equal(readTurnError("Request failed with status code 502").status, 502);
		assert.equal(readTurnError("Bad template {name in the prompt").message, "Bad template {name in the prompt");
	});
});
