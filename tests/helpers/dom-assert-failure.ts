/** Child-process fixture: fails on purpose, so tests/dom-assert-report.test.tsx
 *  can read what `npm test` says about a DOM node that should not be there. */
import assert from "node:assert/strict";
import { it } from "node:test";
import { parseHTML } from "linkedom";

it("dismisses the notice", () => {
	const { document } = parseHTML('<p class="notice">Still here</p>');
	assert.equal(document.querySelector("p"), null, "the notice is gone");
});
