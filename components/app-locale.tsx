"use client";

/**
 * THE INTERFACE LANGUAGE (owner 2026-12-06: en / zh). Settings → General →
 * Language stores `general.language`; while nothing is stored the language
 * follows the system (navigator.language: zh-* reads as Chinese, anything
 * else as English). The text itself: components/i18n/ (the app),
 * components/settings/strings.ts, components/verify/i18n.tsx.
 *
 * The root layout seeds the stored choice and the language the request asks
 * for (Accept-Language), so the server render is already in the right one.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { appLanguageOf, type AppLanguage } from "@/src/core";

const subscribe = (onChange: () => void) => {
	window.addEventListener("languagechange", onChange);
	return () => window.removeEventListener("languagechange", onChange);
};
const clientSystemLocale = (): AppLanguage => appLanguageOf(navigator.language);

interface AppLocaleValue {
	/** The language in use: the stored choice, else the system's. */
	locale: AppLanguage;
	/** The stored choice; undefined = follow the system. */
	chosen: AppLanguage | undefined;
	/** Called after Settings saved the general section. */
	setChosen: (language: AppLanguage | undefined) => void;
}

const AppLocaleContext = createContext<AppLocaleValue>({ locale: "en", chosen: undefined, setChosen: () => {} });

/** Reads the system's language once for the whole app, so that text costs a
 *  component no more than a context read. `requestedLanguage`: the system's as
 *  the page request named it, for the server render and hydration; the
 *  browser's own (navigator.language) then takes over. */
export function AppLocaleProvider({ initialLanguage, requestedLanguage = "en", children }: { initialLanguage: AppLanguage | undefined; requestedLanguage?: AppLanguage; children: ReactNode }) {
	const [chosen, setChosenState] = useState(initialLanguage);
	const setChosen = useCallback((language: AppLanguage | undefined) => setChosenState(language), []);
	const system = useSyncExternalStore(subscribe, clientSystemLocale, () => requestedLanguage);
	const locale = chosen ?? system;
	const value = useMemo(() => ({ locale, chosen, setChosen }), [locale, chosen, setChosen]);
	// <html lang> stays on the language in use (documentLocale reads it).
	useEffect(() => { document.documentElement.lang = locale === "zh" ? "zh-CN" : "en"; }, [locale]);
	return <AppLocaleContext.Provider value={value}>{children}</AppLocaleContext.Provider>;
}

/** The language in use. */
export function useAppLocale(): AppLanguage {
	return useContext(AppLocaleContext).locale;
}

/** The stored choice and its setter (Settings → General → Language). */
export function useAppLanguageChoice(): AppLocaleValue {
	return useContext(AppLocaleContext);
}
