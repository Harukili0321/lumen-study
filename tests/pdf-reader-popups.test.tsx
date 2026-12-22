/**
 * The PDF reader's popups (2026-12-17): the Files menu and the box at a
 * clicked spot close on a press outside them, as the app's other menus and
 * the figure comment box do. Either one left open was the foreground popup,
 * and the lesson's question dock ignored Submit until the app restarted.
 */
import React, { act } from "react";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { parseHTML } from "linkedom";
import { InteractionLayersProvider, useInteractionLayers, type InteractionLayersController } from "../components/interaction-layers.tsx";
import { isInteractionScopeEligible } from "../components/plugin-input-focus.ts";
import { PdfFilesButton } from "../components/pdf-reader/pdf-files-button.tsx";
import { SpotPopover } from "../components/pdf-reader/pdf-reader-panel.tsx";
import type { PdfReaderApi } from "../components/pdf-reader/pdf-reader-context.tsx";

let controller: InteractionLayersController | undefined;
function Fixture({ children }: { children: React.ReactNode }) { controller = useInteractionLayers(); return children; }

let dispose: (() => Promise<void>) | undefined;
let restore: (() => void) | undefined;
afterEach(async () => { await dispose?.(); restore?.(); dispose = undefined; restore = undefined; controller = undefined; });

const PIN = "side_pdf_mxtest_0011aabb";

/** The lesson's question dock stands outside the popups: its Submit button. */
async function mount(element: React.ReactNode) {
	const { window: win, document: doc } = parseHTML(
		`<html><body><div id="dock"><button id="submit" type="button">Submit</button></div><span data-pdf-pin="${PIN}"></span><div id="root"></div></body></html>`);
	let active: Element = doc.body;
	Object.defineProperty(doc, "activeElement", { get: () => active });
	Object.assign(win, { innerWidth: 1280, innerHeight: 900 });
	win.HTMLElement.prototype.focus = function () { active = this; };
	win.HTMLElement.prototype.scrollIntoView = () => {};
	win.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 200, bottom: 230, left: 400, right: 500, width: 100, height: 30, x: 400, y: 200, toJSON() {} });
	const previous = new Map<string, PropertyDescriptor | undefined>();
	for (const [name, value] of Object.entries({
		React, window: win, document: doc, Node: win.Node, Element: win.Element, HTMLElement: win.HTMLElement,
		HTMLInputElement: win.HTMLInputElement, HTMLTextAreaElement: win.HTMLTextAreaElement,
		Event: win.Event, CustomEvent: win.CustomEvent, IS_REACT_ACT_ENVIRONMENT: true,
		ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
		requestAnimationFrame: (callback: FrameRequestCallback) => setTimeout(() => callback(0), 0),
		cancelAnimationFrame: clearTimeout,
	})) {
		previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
		Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
	}
	restore = () => {
		for (const [name, descriptor] of previous) {
			if (descriptor) Object.defineProperty(globalThis, name, descriptor);
			else delete (globalThis as Record<string, unknown>)[name];
		}
	};
	const { createRoot } = await import("react-dom/client");
	const root = createRoot(doc.getElementById("root")!);
	const render = async (next: React.ReactNode) => { await act(async () => { root.render(<InteractionLayersProvider><Fixture>{next}</Fixture></InteractionLayersProvider>); }); };
	dispose = async () => { await act(async () => { root.unmount(); }); };
	await render(element);
	return { doc, render };
}

const press = async (target: Element) => { await act(async () => { target.dispatchEvent(new window.Event("pointerdown", { bubbles: true })); }); };
const submitAvailable = () => isInteractionScopeEligible(document.getElementById("submit") as HTMLElement, controller);

test("the Files menu closes on a press outside it, and Submit is reachable again", async () => {
	const opened: string[] = [];
	const api: PdfReaderApi = { current: null, pdfs: ["D:/notes/guide.pdf"], open: (path) => { opened.push(path); }, close: () => {}, notePage: () => {} };
	const { doc } = await mount(<PdfFilesButton api={api} />);
	const menu = () => doc.querySelector('[data-testid="pdf-files-menu"]');
	assert.equal(submitAvailable(), true);

	await act(async () => { doc.querySelector<HTMLButtonElement>('[data-testid="pdf-files-chip"]')!.click(); });
	assert.ok(menu());
	assert.equal(submitAvailable(), false, "the open menu is the foreground popup");

	await press(doc.querySelector('[data-testid="pdf-files-item"]')!);
	assert.ok(menu(), "a press inside the menu keeps it open");
	await press(doc.querySelector('[data-testid="pdf-files-chip"]')!);
	assert.ok(menu(), "the chip's own press leaves the toggle to its click");

	await press(doc.getElementById("submit")!);
	assert.equal(menu(), null);
	assert.equal(controller!.getTopLayer(), null);
	assert.equal(submitAvailable(), true);

	await act(async () => { doc.querySelector<HTMLButtonElement>('[data-testid="pdf-files-chip"]')!.click(); });
	await act(async () => { doc.querySelector<HTMLButtonElement>('[data-testid="pdf-files-item"]')!.click(); });
	assert.deepEqual(opened, ["D:/notes/guide.pdf"]);
	assert.equal(menu(), null, "picking a PDF still closes the menu");
});

test("the box at a clicked spot closes on a press outside it, and Submit is reachable again", async () => {
	let closes = 0;
	const box = <SpotPopover spot={{ threadId: PIN, page: 10, x: 0.5, y: 0.5 }} onAsk={async () => true} onClose={() => { closes++; }} />;
	const { doc, render } = await mount(box);
	const popover = () => doc.querySelector('[data-testid="pdf-spot-popover"]');
	assert.ok(popover());
	assert.equal(submitAvailable(), false, "the open box is the foreground popup");

	await press(doc.querySelector('[data-testid="pdf-spot-input"]')!);
	await press(popover()!);
	assert.equal(closes, 0, "presses inside the box, its padding included, keep it open");

	await press(doc.getElementById("submit")!);
	assert.equal(closes, 1);
	// The reader drops the spot on close.
	await render(null);
	assert.equal(popover(), null);
	assert.equal(controller!.getTopLayer(), null);
	assert.equal(submitAvailable(), true);
});
