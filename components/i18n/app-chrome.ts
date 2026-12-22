/**
 * THE APP CHROME'S TEXT: the update banner, the keyboard-shortcut cheat
 * sheet (its action names are Settings' kbdAction, components/settings/
 * strings.ts), the plugin shortcuts, the session Find bar and the page for
 * an address with nothing behind it, in English and Chinese. The language is
 * the app's (components/app-locale.tsx).
 */

import { PLUGIN_SHORTCUT_REASONS, type AppLanguage } from "@/src/core";
import { useAppLocale } from "@/components/app-locale";

const en = {
	// The update banner (components/update-banner.tsx).
	updateReady: (version: string | null | undefined) => `Lumen Study ${version ?? "update"} is ready`,
	updateRestartHint: " — restart to finish installing.",
	restart: "Restart",
	dismissUpdate: "Dismiss update notification",

	// The cheat sheet (components/keyboard-shortcuts.tsx).
	keyboardShortcuts: "Keyboard shortcuts",
	escToClose: "Esc to close",
	scope: { global: "Global", chat: "Chat", graph: "Graph view" },
	unbound: "Unbound",
	// A plugin's shortcuts (components/plugin-shortcuts.tsx): where one works
	// and why one is off.
	shortcutScope: {
		app: "App-wide",
		teaching: "Teaching",
		practice: "Practice",
		views: (ids: readonly string[]) => `Views: ${ids.join(", ")}`,
	},
	shortcutReason: PLUGIN_SHORTCUT_REASONS,

	// The session Find bar (components/session-find.tsx).
	sessionFind: "Session Find",
	findInSession: "Find in session",
	findPlaceholder: "Find in session…",
	previousMatch: "Previous match",
	previousMatchTitle: "Previous match (Shift+Enter)",
	nextMatch: "Next match",
	nextMatchTitle: "Next match (Enter)",
	closeFind: "Close Find",
	closeFindTitle: "Close Find (Esc)",

	// The 404 page (components/page-not-found.tsx).
	pageNotFound: "This page could not be found.",
	backToHome: "Back to home",
};

export type AppChromeStrings = typeof en;

const zh: AppChromeStrings = {
	updateReady: (version) => version != null ? `Lumen Study ${version} 已准备好` : "Lumen Study 更新已准备好",
	updateRestartHint: "，重启即可完成安装。",
	restart: "重启",
	dismissUpdate: "关闭更新提示",

	keyboardShortcuts: "快捷键",
	escToClose: "按 Esc 关闭",
	scope: { global: "全局", chat: "会话", graph: "知识图谱" },
	unbound: "未设置",
	shortcutScope: {
		app: "整个应用",
		teaching: "讲解",
		practice: "练习",
		views: (ids) => `页面：${ids.join("、")}`,
	},
	shortcutReason: {
		notAllowed: "插件操作不能使用这个按键",
		core: (action) => `和应用的快捷键冲突：${action}`,
		plugin: (plugin, action) => `和“${plugin} · ${action}”冲突`,
	},

	sessionFind: "会话内查找",
	findInSession: "在会话中查找",
	findPlaceholder: "在会话中查找…",
	previousMatch: "上一个匹配",
	previousMatchTitle: "上一个匹配（Shift+Enter）",
	nextMatch: "下一个匹配",
	nextMatchTitle: "下一个匹配（Enter）",
	closeFind: "关闭查找",
	closeFindTitle: "关闭查找（Esc）",

	pageNotFound: "找不到这个页面。",
	backToHome: "返回首页",
};

export function appChromeStrings(locale: AppLanguage): AppChromeStrings {
	return locale === "zh" ? zh : en;
}

export function useAppChromeStrings(): AppChromeStrings {
	return appChromeStrings(useAppLocale());
}
