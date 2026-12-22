import React from "react";
(globalThis as Record<string, unknown>).React = React;
import assert from "node:assert/strict";
import { it } from "node:test";
import { parseHTML } from "linkedom";
import NotFound from "../app/not-found.tsx";
import { AppLocaleProvider } from "../components/app-locale.tsx";
import { renderWithInteractionLayers as renderToStaticMarkup } from "./interaction-layer-render.tsx";

it("a missing page keeps the app's bar and theme, speaks its language and leads home", () => {
	for (const [language, text, home] of [["en", "This page could not be found.", "Back to home"], ["zh", "找不到这个页面。", "返回首页"]] as const) {
		const html = renderToStaticMarkup(<AppLocaleProvider initialLanguage={language}><NotFound /></AppLocaleProvider>);
		const { document } = parseHTML(html);
		assert.equal(document.querySelector("p")?.textContent, text);
		assert.equal(document.querySelector('a[href="/"]')?.textContent, home);
		assert.ok(document.querySelector("header.lh-drag"), "the window still drags, and the sidebar can be reopened");
		assert.ok(!html.includes("prefers-color-scheme"));
	}
});
