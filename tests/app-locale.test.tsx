/** The interface language (components/app-locale.tsx): the stored choice, else
 *  the system's, already in the server's HTML. Static render, no DOM. */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AppLocaleProvider, useAppLocale } from "../components/app-locale.tsx";
import { appLanguageOf, type AppLanguage } from "../src/core/settings.ts";

describe("the interface language", () => {
	it("a system's is Chinese for any zh tag that comes first, else English", () => {
		for (const tags of ["zh", "zh-CN", "zh-Hant-TW", "ZH-cn,zh;q=0.9,en;q=0.8", " zh-HK"]) assert.equal(appLanguageOf(tags), "zh", tags);
		for (const tags of ["en-US,en;q=0.9,zh-CN;q=0.8", "ja", "", null, undefined]) assert.equal(appLanguageOf(tags), "en", String(tags));
	});

	it("the server renders the stored choice, else what the request asks for", () => {
		const Used = () => <>{useAppLocale()}</>;
		const render = (chosen?: AppLanguage, requested?: AppLanguage) =>
			renderToStaticMarkup(<AppLocaleProvider initialLanguage={chosen} requestedLanguage={requested}><Used /></AppLocaleProvider>);
		assert.equal(render(undefined, "zh"), "zh", "no English frame before the page runs");
		assert.equal(render("en", "zh"), "en");
		assert.equal(render("zh", "en"), "zh");
		assert.equal(render(), "en");
	});
});
