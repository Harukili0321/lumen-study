/** Loaded before every test file by scripts/run-tests.mjs: a failed comparison
 *  shows a DOM node as a short piece of its HTML.
 *
 *  Node describes both values in full and diffs the descriptions line by line,
 *  even when the test gives its own message. A linkedom node links to its
 *  whole page and, under React, to the component tree: over a million lines
 *  for the selection toolbar. The diff's memory grows with the square of the
 *  line count, so a failed `assert.equal(node, null)` took several GB and was
 *  killed before it could say which assertion it was.
 *
 *  Node still decides every comparison, on the real values. A failure without
 *  a DOM node reads as before.
 */
import assert from "node:assert";
import { types } from "node:util";

type Comparison = (this: unknown, ...args: unknown[]) => void;

const COMPARISONS = [
	"equal", "notEqual", "strictEqual", "notStrictEqual", "deepEqual", "notDeepEqual",
	"deepStrictEqual", "notDeepStrictEqual", "partialDeepStrictEqual",
];
/** What the loose `equal` and `notEqual` report as; the others report their name. */
const OPERATORS: Record<string, string> = { equal: "==", notEqual: "!=" };
/** Node throws an Error given as the message as it is, and describes nothing. */
const comparisonFailed = new Error("comparison failed");

/** A node has its own toString; a plain object with a `nodeType` field does not. */
const isNode = (value: object) =>
	typeof (value as Node).nodeType === "number" && value.toString !== Object.prototype.toString;

function htmlOf(node: object): string {
	const html = String(node).replace(/="([^"]{40})[^"]+"/g, '="$1…"');
	return html.length > 300 ? `${html.slice(0, 300)}…` : html;
}

/** An empty copy to fill in. Dates, errors, buffers and the like get none: they stay as they are. */
function emptyCopy(value: object): object | undefined {
	if (types.isMap(value)) return new Map();
	if (types.isSet(value)) return new Set();
	const prototype = Object.getPrototypeOf(value);
	if (Array.isArray(value)) return Object.setPrototypeOf(new Array(value.length), prototype);
	return Object.prototype.toString.call(value) === "[object Object]" ? Object.create(prototype) : undefined;
}

/** The same values, with a short stand-in for every DOM node in them. */
function shortened(values: unknown[]): unknown[] {
	const copies = new Map<object, object>();
	let nodes = 0;
	const visit = (value: unknown): unknown => {
		if (typeof value !== "object" || value === null) return value;
		const known = copies.get(value);
		if (known) return known;
		if (isNode(value)) {
			nodes++;
			const standIn = Object.create(Object.getPrototypeOf(value), { html: { value: htmlOf(value), enumerable: true } });
			copies.set(value, standIn);
			return standIn;
		}
		const copy = emptyCopy(value);
		if (!copy) return value;
		copies.set(value, copy);
		if (types.isMap(value)) value.forEach((item, key) => (copy as Map<unknown, unknown>).set(visit(key), visit(item)));
		if (types.isSet(value)) value.forEach(item => (copy as Set<unknown>).add(visit(item)));
		// Also for maps, sets and arrays: a class list, which is a Set, has its element as a property.
		for (const key of Reflect.ownKeys(value)) {
			if (!Object.prototype.propertyIsEnumerable.call(value, key)) continue;
			Object.defineProperty(copy, key, { value: visit(Reflect.get(value, key)), enumerable: true, configurable: true, writable: true });
		}
		return copy;
	};
	try {
		const copied = values.map(value => visit(value));
		return nodes > 0 ? copied : values;
	} catch {
		return values; // Say, a getter that throws: leave the report to Node.
	}
}

function withShortReport(original: Comparison): Comparison {
	return function comparison(...args) {
		const [actual, expected, message] = args;
		// Wrong arguments, or an Error as the message: Node's answer is short already.
		if (args.length < 2 || args.length > 3 || (message !== undefined && typeof message !== "string")) {
			original.apply(this, args);
			return;
		}
		try {
			original.call(this, actual, expected, comparisonFailed);
			return;
		} catch (error) {
			if (error !== comparisonFailed) throw error;
		}
		const [shownActual, shownExpected] = shortened([actual, expected]);
		throw new assert.AssertionError({
			message,
			actual: shownActual,
			expected: shownExpected,
			operator: OPERATORS[original.name] ?? original.name,
			stackStartFn: comparison,
		});
	};
}

// `node:assert/strict`, which the tests import, is the `assert.strict` object.
for (const target of [assert, assert.strict] as unknown as Record<string, Comparison>[]) {
	for (const name of COMPARISONS) target[name] = withShortReport(target[name]!);
}
