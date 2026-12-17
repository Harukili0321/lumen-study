/** Editing a formula chip in a text field (components/math-field.tsx
 *  MathChip, components/path-input.tsx): its box opens on a click, Enter and
 *  Esc end it, and a click elsewhere applies the edit without losing that
 *  click's own target. */
import React, { act } from "react";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createRoot, type Root } from "react-dom/client";
import { parseHTML } from "linkedom";
import { installFakeMathlive, typeIntoMathField } from "./helpers/fake-mathlive.ts";

installFakeMathlive();
const { PathInput } = await import("../components/path-input.tsx");
const { InteractionLayersProvider } = await import("../components/interaction-layers.tsx");

let root: Root | undefined;
let cleanup: (() => void) | undefined;
afterEach(async () => { await act(async () => root?.unmount()); root = undefined; cleanup?.(); cleanup = undefined; });

async function fixture(initial: string) {
	const dom = parseHTML("<html><head></head><body><div id='root'></div><button id='elsewhere'></button></body></html>");
	const selection = {
		anchorNode: null as Node | null, anchorOffset: 0, focusNode: null as Node | null, focusOffset: 0, rangeCount: 0,
		setBaseAndExtent(anchorNode: Node, anchorOffset: number, focusNode: Node, focusOffset: number) { Object.assign(this, { anchorNode, anchorOffset, focusNode, focusOffset }); },
		removeAllRanges() {},
	};
	let active: Element = dom.document.body;
	Object.defineProperty(dom.document, "activeElement", { configurable: true, get: () => active });
	Object.assign(dom.document, { getSelection: () => selection });
	Object.assign(dom.window, { getSelection: () => selection, innerWidth: 1200, innerHeight: 800 });
	dom.window.HTMLElement.prototype.focus = function focus(this: Element) { active = this; };
	const globals = {
		React, window: dom.window, document: dom.document, HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, HTMLTextAreaElement: dom.window.HTMLTextAreaElement, Element: dom.window.Element, Node: dom.window.Node,
		Event: dom.window.Event, MutationObserver: dom.window.MutationObserver, CustomEvent: dom.window.CustomEvent, IS_REACT_ACT_ENVIRONMENT: true,
		ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
		requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
		cancelAnimationFrame: (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle),
	};
	const saved = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
	Object.assign(globalThis, globals);
	cleanup = () => {
		for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
	};
	root = createRoot(dom.document.getElementById("root")!);
	let value = initial;
	const draw = () => root!.render(
		<InteractionLayersProvider>
			<PathInput value={value} onValueChange={(next) => { value = next; draw(); }} />
		</InteractionLayersProvider>,
	);
	await act(async () => { draw(); });
	const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
	const pointer = (type: string, target: Element) => act(async () => { target.dispatchEvent(new dom.window.Event(type, { bubbles: true, cancelable: true })); });
	return {
		doc: dom.document,
		get value() { return value; },
		chips: () => [...dom.document.querySelectorAll("[data-testid='math-chip']")],
		editor: () => dom.document.querySelector("[data-testid='math-chip-editor']"),
		field: () => dom.document.querySelector("[role='textbox']")!,
		settle, pointer,
		/** A key in the open formula box. */
		key: (key: string) => act(async () => {
			const event = Object.assign(new dom.window.Event("keydown", { bubbles: true, cancelable: true }), { key, code: "", keyCode: 0, shiftKey: false, altKey: false, metaKey: false, ctrlKey: false, isComposing: false });
			dom.document.querySelector("[data-testid='math-chip-editor'] math-field")!.dispatchEvent(event);
		}),
		/** A whole click, as a browser sends it. */
		async click(target: Element) {
			await pointer("pointerdown", target);
			await pointer("pointerup", target);
			await pointer("click", target);
			await settle();
		},
	};
}

test("a click on a chip opens its box; Enter applies the edit, Esc leaves the formula as it was", async () => {
	const f = await fixture("a $x$ b");
	await f.click(f.chips()[0]!);
	assert.ok(f.editor(), "the formula box opens");
	await act(async () => { typeIntoMathField(f.editor()!, "x+1"); });
	await f.key("Enter");
	await f.settle();
	assert.equal(f.value, "a $x+1$ b");
	assert.equal(f.editor(), null);
	await f.click(f.chips()[0]!);
	await act(async () => { typeIntoMathField(f.editor()!, "zzz"); });
	await f.key("Escape");
	await f.settle();
	assert.equal(f.value, "a $x+1$ b");
	assert.equal(f.editor(), null);
});

test("clicking another formula in the same field applies the edit and opens that formula", async () => {
	const f = await fixture("$a$ and $b$");
	await f.click(f.chips()[0]!);
	await act(async () => { typeIntoMathField(f.editor()!, "a+10"); });
	const second = f.chips()[1]!;
	await f.pointer("pointerdown", second);
	assert.equal(f.value, "$a$ and $b$", "not applied while the click is still on its way");
	assert.ok(second.isConnected, "the click's target is still in the field");
	await f.pointer("pointerup", second);
	await f.pointer("click", second);
	await f.settle();
	assert.equal(f.value, "$a+10$ and $b$", "applied once the click landed");
	const editor = f.editor();
	assert.ok(editor, "the second formula's box is open");
	assert.equal((editor!.querySelector("math-field") as HTMLElement & { value: string }).value, "b");
	assert.equal(f.chips()[1]!.getAttribute("aria-expanded"), "true", "on the second formula, moved with the text");
});

test("a click outside the field applies the edit at once, before that click acts", async () => {
	const f = await fixture("$a$");
	await f.click(f.chips()[0]!);
	await act(async () => { typeIntoMathField(f.editor()!, "a^2"); });
	await f.pointer("pointerdown", f.doc.getElementById("elsewhere")!);
	assert.equal(f.value, "$a^2$");
	assert.equal(f.editor(), null);
});
