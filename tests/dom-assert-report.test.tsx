/** Failed comparisons on DOM nodes (tests/helpers/dom-assert-report.ts): the
 *  report is short and names the node, and Node still decides what passes.
 *
 *  Every page here is a single element. If the helper stops working, Node can
 *  still write such a page out, so these tests fail instead of using up the
 *  memory. */
import looseAssert from "node:assert";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { parseHTML } from "linkedom";
import "./helpers/dom-assert-report.ts"; // `npm test` has loaded it already.

const element = (html: string) => parseHTML(html).document.firstElementChild!;

function failure(check: () => void): assert.AssertionError {
	try {
		check();
	} catch (error) {
		return error as assert.AssertionError;
	}
	return assert.fail("the check passed");
}

describe("a failed comparison on a DOM node", () => {
	it("gives the test's message, the node's HTML and the failed line", () => {
		const { message, stack } = failure(() => assert.equal(element('<p class="notice">Still here</p>'), null, "the notice is gone"));
		assert.match(message, /^the notice is gone\n/);
		assert.ok(message.includes('<p class="notice">Still here</p>'), message);
		assert.ok(message.length < 300, `${message.length} characters`);
		assert.match(stack!.split("\n").find(line => /^\s+at /.test(line))!, /dom-assert-report\.test\.tsx/);
	});

	it("shows both nodes, also inside other values", () => {
		const first = element("<p>first</p>");
		const second = element("<p>second</p>");
		for (const [actual, expected] of [
			[first, second],
			[[first], [second]],
			[{ target: first }, { target: second }],
			[new Map([["target", first]]), new Map([["target", second]])],
			[new Set([first]), new Set([second])],
		]) {
			const { message } = failure(() => assert.deepEqual(actual, expected));
			assert.ok(message.includes("<p>first</p>") && message.includes("<p>second</p>"), message.slice(0, 1000));
			assert.ok(message.length < 300, `${message.length} characters`);
		}
	});

	it("shortens the objects that lead back to a node", () => {
		const html = '<p class="notice" style="color:red" data-id="7">Still here</p>';
		const notice = element(html) as HTMLElement;
		const { classList, style, dataset, attributes, parentNode } = notice;
		for (const value of [classList, attributes, parentNode!.childNodes, { notice, style }, { notice, dataset }]) {
			const { message } = failure(() => assert.deepEqual(value, null));
			assert.ok(message.includes(html), message.slice(0, 1000));
			assert.ok(message.length < 600, `${message.length} characters`);
		}
	});

	it("cuts long HTML", () => {
		const { message } = failure(() => assert.equal(element(`<p class="${"a".repeat(500)}">${"text ".repeat(500)}</p>`), null));
		assert.match(message, /<p class="a{40}…">text text /);
		assert.ok(message.length < 600, `${message.length} characters`);
	});

	it("shows the node and both line numbers in the output of `npm test`", () => {
		const root = path.resolve(import.meta.dirname, "..");
		const fixture = "tests/helpers/dom-assert-failure.ts";
		const lines = fs.readFileSync(path.join(root, fixture), "utf8").split("\n");
		const position = (code: string) => `dom-assert-failure.ts:${lines.findIndex(line => line.trimStart().startsWith(code)) + 1}:`;
		const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(root, "scripts", "run-tests.mjs"), fixture], {
			encoding: "utf8",
			timeout: 60_000,
			// With NODE_TEST_CONTEXT, the inner run would count as part of this one and skip the file.
			env: { ...process.env, NODE_TEST_CONTEXT: undefined, FORCE_COLOR: undefined },
		});
		const output = `${stdout}${stderr}`;
		assert.equal(status, 1, output);
		for (const part of ["the notice is gone", '<p class="notice">Still here</p>', position("it("), position("assert.equal(")]) {
			assert.ok(output.includes(part), `${part} is missing from:\n${output.slice(0, 3000)}`);
		}
	});
});

describe("everything else about a comparison", () => {
	const comparisons = [
		"equal", "notEqual", "strictEqual", "notStrictEqual", "deepEqual", "notDeepEqual",
		"deepStrictEqual", "notDeepStrictEqual", "partialDeepStrictEqual",
	] as const;
	type Comparisons = Record<(typeof comparisons)[number], (actual: unknown, expected: unknown, message?: string) => void>;
	// A new Assert has Node's own methods: the helper changes the shared objects only.
	const modes: [string, Comparisons, Comparisons][] = [
		["strict", assert, new assert.Assert()],
		["loose", looseAssert, new assert.Assert({ strict: false })],
	];

	it("passes and fails exactly when Node says so", () => {
		const node = element("<p></p>");
		const twin = element("<p></p>");
		const values = [node, twin, element("<b></b>"), [node], [twin], { node }, { node: twin }, null, undefined, 1, "1", Number.NaN];
		const verdict = (check: () => void) => {
			try {
				check();
				return "passes";
			} catch (error) {
				return (error as assert.AssertionError).operator;
			}
		};
		for (const [mode, ours, native] of modes) {
			for (const name of comparisons) {
				values.forEach((actual, a) => values.forEach((expected, b) => {
					assert.equal(verdict(() => ours[name](actual, expected)), verdict(() => native[name](actual, expected)), `${mode} ${name}, values ${a} and ${b}`);
				}));
			}
		}
	});

	it("reports a failure without a DOM node in Node's words", () => {
		const pairs: [unknown, unknown][] = [
			[1, 2],
			["one\ntwo", "one\nthree"],
			[{ list: [1, 2], when: new Date(0) }, { list: [1, 3], when: new Date(0) }],
			[new Map([["a", 1]]), new Map([["a", 2]])],
			[{ nodeType: 1 }, null],
			[{ get computed() { return 1; } }, { computed: 2 }],
			[1, 1],
		];
		for (const [mode, ours, native] of modes) {
			for (const name of comparisons) {
				for (const [actual, expected] of pairs) {
					for (const message of [[], ["the test's own message"]] as [string?][]) {
						const report = (from: Comparisons) => {
							try {
								from[name](actual, expected, ...message);
								return "passes";
							} catch (error) {
								return { ...(error as assert.AssertionError), message: (error as Error).message };
							}
						};
						assert.deepEqual(report(ours), report(native), `${mode} ${name}`);
					}
				}
			}
		}
	});
});
