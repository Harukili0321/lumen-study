/**
 * THE TRANSCRIPT CARDS' TEXT (components/artifacts/*: background work, demos,
 * figures, images, memory, assessments, offers and the teaching assistant;
 * also a thought's row, a tool call opened, a sent quote, and a question or
 * diagram that could not be shown), in English and Chinese. The language is
 * the app's (components/app-locale.tsx).
 *
 * Folded work groups have their own table (tool-runs.ts), and so has the
 * figure window (figures.ts). Not covered: what a model wrote.
 */

import { OPENING_LINES, QUESTION_TOOLS, toolActivityLabel, type AppLanguage } from "@/src/core";
import { useAppLocale } from "@/components/app-locale";

const en = {
	// ── Thinking ────────────────────────────────────────────────────────
	thinkingNow: "Thinking…",
	thought: "Thought",
	foldThinking: "Fold thinking",

	// ── A tool call ─────────────────────────────────────────────────────
	input: "Input",
	inputStreaming: "Input (streaming)",
	output: "Output",
	error: "Error",
	running: "running…",
	callFailed: "The tool call failed.",
	imagesAttached: (n: number) => `[${n} image${n > 1 ? "s" : ""} attached to the model]`,
	/** One running tool, while its input is written. */
	activity: (tool: string): string => toolActivityLabel(tool),
	live: (activity: string) => `${activity} — live`,

	// ── Background work ─────────────────────────────────────────────────
	agent: { research: "Research agent", demo: "Demo agent", visual: "Figure agent", pdf: "PDF reader", plugin: "Plugin worker" },
	agentRunning: (label: string) => `${label} running`,
	elapsed: (seconds: number) => `· ${seconds}s`,
	/** A background job's status line, as the server wrote it. */
	jobLine: (line: string): string => line,
	dispatched: "Dispatched…",
	finished: "finished",
	failed: "failed",
	needsModels: "needs model setup",
	setUpModels: "Set up models",
	needsKey: "needs a provider key",
	addKey: "Add a key",
	deliveryFailed: "Background job recovery/delivery failed",
	resultUnreadable: "A sub-agent finished, but its result could not be displayed.",
	jobKind: {} as Record<string, string>,
	aborted: "aborted by the learner",
	viewBrief: "view brief",
	hideBrief: "hide brief",
	pdf: {
		complete: "reading complete",
		pages: (n: number) => `· read ${n} page${n === 1 ? "" : "s"}`,
		unreadable: "PDF reading completed, but the result could not be displayed.",
		brief: "PDF brief",
		read: (pages: string) => `Pages read: ${pages}`,
		consulted: (pages: string) => `Pages consulted: ${pages}`,
	},
	research: {
		badge: "Research",
		complete: "complete",
		sources: (n: number) => `· ${n} sources`,
		unreadable: "Research completed, but the result could not be displayed.",
		brief: "Research brief",
		sourcesHeading: "Sources",
	},
	plugin: {
		details: "Task details",
		formatFailed: (error: string) => `Result formatting failed: ${error}`,
	},

	// ── Demos, figures, images ──────────────────────────────────────────
	demo: {
		label: "interactive demo",
		labelFailed: "Interactive demo",
		unreadable: "Demo completed, but the result could not be displayed.",
		invert: "Invert demo brightness",
		download: "Download demo as HTML",
		downloadShort: "Download as HTML",
		expand: "Expand the demo to the whole window",
		expandShort: "Expand to the whole window",
		collapse: "Exit the expanded demo",
		backToLesson: "Back to the lesson (Esc)",
		backToWindow: "Back to the figure window (Esc)",
		threw: "This demo threw an error",
		sendToTeacher: "Send to teacher",
		/** The learner's message that button sends. */
		errorMessage: (title: string, error: string) => `The demo "${title}" threw an error: ${error}`,
	},
	figure: {
		label: "Figure",
		unreadable: "Figure completed, but the result could not be displayed.",
		invert: "Invert figure brightness",
		download: "Download figure as SVG",
		downloadShort: "Download as SVG",
		fullscreen: "Open figure fullscreen",
	},
	image: {
		label: "Image",
		unreadable: "Image shown, but it could not be displayed.",
		loading: "Loading image…",
		loadFailed: "Image snapshot could not be loaded.",
		download: "Download image",
		fullscreen: "Open image fullscreen",
	},
	invertColors: "Invert colors",
	openFullscreen: "Open fullscreen",
	diagramFailed: "Diagram failed to render",
	showDiagramSource: "Show diagram source",
	retry: "Retry",

	// ── Memory, assessment, offers ──────────────────────────────────────
	memory: {
		retried: "The memory update was malformed; the agent retried.",
		saving: "Saving to memory…",
		unchanged: (error: string) => `Memory was not changed: ${error}`,
		none: "No changes",
		saved: (applied: number, rejected: number) => `${applied} change${applied === 1 ? "" : "s"} saved${rejected > 0 ? ` · ${rejected} rejected` : ""}`,
		updated: "Memory updated",
		rejected: (op: string, error: string) => `Rejected ${op}: ${error}`,
	},
	assessment: {
		title: "Probe assessment",
		retried: (error: string) => `The prober retried: ${error}`,
		malformed: "The assessment was malformed — the prober retried with a corrected one.",
		writing: "Writing the assessment…",
		strands: (n: number) => `${n} strand${n === 1 ? "" : "s"}`,
	},
	offer: {
		practice: "Practice",
		session: "New session",
		message: "Opening message",
		/** The app's own lines in the new session's first message. */
		opening: OPENING_LINES,
		startPractice: "Start practice",
		startSession: "Start session",
		starting: "Starting…",
	},

	// ── The teaching assistant's findings on a reply ────────────────────
	check: {
		title: "Teaching assistant",
		severity: { error: "Error", warning: "Warning", tip: "Tip" },
		yourComment: "Your comment",
		category: { render: "Did not render", presentation: "Display", content: "Content", comment: "Figure" },
		limit: (n: number) => `Still not displaying after ${n} automatic attempts.`,
		backgroundOff: "Automatic fixes are off for this connection.",
		status: {
			fixing: "Fixing…",
			fixed: "The teacher was asked to redo this.",
			"next-turn": "Will be fixed in the teacher's next turn.",
			corrected: "Corrected in place.",
			unchanged: "The teacher checked and changed nothing.",
			failed: "Couldn't fix this in place.",
		} as Record<string, string>,
		optionsChanged: " The question's options changed, so choose again.",
		details: "Details",
		showOriginal: "Show original",
		hideOriginal: "Hide original",
		redoNow: "Redo now",
		redoNext: "Redo next turn",
		dismiss: "Dismiss",
	},

	// ── A sent quote, an unreadable question, a reply's versions ────────
	quote: {
		goToSource: "Go to source",
		view: (label: string) => `View cited tutor text: ${label}`,
		quoted: (label: string) => `Quoted tutor text: ${label}`,
		edit: "Edit citation comment",
		add: "Add comment to citation",
	},
	malformed: {
		line: "This question could not be displayed.",
		canRetry: " Retry it or send a message to continue.",
		hint: "Requests a replacement from the model.",
		retry: "Retry question",
	},
};

export type TranscriptCardStrings = typeof en;

/** One running tool, while its input is written. */
const ACTIVITY_ZH: Readonly<Record<string, string>> = {
	read: "正在读取文件…",
	ls: "正在列出文件夹…",
	find: "正在查找文件…",
	grep: "正在搜索文件内容…",
	research: "正在安排查资料…",
	demo: "正在制作演示…",
	visual: "正在画图…",
	pdf: "正在读 PDF…",
	plan_init: "正在制定计划…",
	plan_cancel: "正在取消计划…",
	probe_done: "正在总结评估…",
	memory_read: "正在读取记忆…",
	memory_commit: "正在写入记忆…",
	offer_practice: "正在准备练习…",
	start_session: "正在准备新会话…",
	list_chats: "正在列出会话…",
	read_chat: "正在读取会话…",
	web_search: "正在联网搜索…",
	web_fetch: "正在抓取网页…",
	calculate: "正在计算…",
	batch: "正在查询…",
	set_session_title: "正在重命名会话…",
	todo: "正在更新清单…",
};

/** The memory's operations (src/core/memory.ts). */
const MEMORY_OPS_ZH: Readonly<Record<string, string>> = {
	create_topic: "新建主题", update_topic: "修改主题", delete_topic: "删除主题",
	add_entry: "添加条目", update_entry: "修改条目", delete_entry: "删除条目",
};

/** The server writes a background job's status line in English
 *  (src/agent/subagents, src/agent/plugin-workers.ts). These are its phrases;
 *  one that is not listed shows as it came. */
const JOB_PHRASES_ZH: Readonly<Record<string, string>> = {
	starting: "正在启动",
	queued: "排队中",
	running: "进行中",
	finished: "已完成",
	succeeded: "已完成",
	failed: "失败",
	aborted: "已停止",
	cancelled: "已取消",
	interrupted: "已中断",
	"result accepted": "结果已接受",
	"delivery failed": "结果没能送达",
	"recovery failed": "没能恢复",
	"recovering: re-running": "正在恢复，重新运行",
	researching: "正在查资料",
	web_search: "正在联网搜索",
	web_fetch: "正在抓取网页",
	"building demo": "正在制作演示",
	write_demo: "正在编写演示",
	run_demo: "正在试运行演示",
	"run_demo: clean": "试运行没有问题",
	"run_demo: browser error": "试运行时浏览器出错",
	"run_demo: the model refused the screenshot — using layout reports": "模型不接受截图，改用布局报告",
	"run_demo: showing the final version": "正在查看最终版本",
	"final verification": "正在做最后检查",
	"loading image": "正在加载图片",
	"annotating image": "正在标注图片",
	"finding figure": "正在找图",
	"drawing figure": "正在画图",
	"edit_svg: applied": "已修改图形",
	"render_svg: inspecting render": "正在检查画面",
	"render_svg: inspecting final render": "正在检查最终画面",
	"render_svg: render error": "画面渲染出错",
	"reading pdf": "正在读 PDF",
	"pdf_info: triaging": "正在浏览 PDF",
};
const JOB_FORMS_ZH: readonly (readonly [RegExp, (...parts: string[]) => string])[] = [
	[/^web_search: "(.*)"$/, (query) => `正在联网搜索“${query}”`],
	[/^web_fetch: (.+)$/, (host) => `正在抓取 ${host}`],
	[/^batch: (.+)$/, (tools) => `正在一起运行 ${tools}`],
	[/^tool: (.+)$/, (tool) => `正在使用 ${tool}`],
	[/^write_demo: (.+)$/, (size) => `已写好演示（${size}）`],
	[/^run_demo: \d.*$/, () => "试运行发现问题，正在处理"],
	[/^rendering page (.+)$/, (page) => `正在渲染第 ${page} 页`],
	[/^write_svg: (.+)$/, (size) => `已画好图形（${size}）`],
	[/^crop_page: (.+)$/, (size) => `已裁剪页面（${size}）`],
	[/^pdf_extract: all$/, () => "正在提取全文"],
	[/^pdf_extract: (.+)$/, (pages) => `正在提取第 ${pages} 页`],
	[/^pdf_search: "(.*)"$/, (query) => `正在 PDF 里搜索“${query}”`],
	[/^pdf_render: (.+) @\d+dpi$/, (pages) => `正在查看第 ${pages} 页`],
];
function jobLineZh(line: string): string {
	if (Object.hasOwn(JOB_PHRASES_ZH, line)) return JOB_PHRASES_ZH[line]!;
	for (const [form, say] of JOB_FORMS_ZH) {
		const match = form.exec(line);
		if (match) return say(...match.slice(1));
	}
	return line;
}

const zh: TranscriptCardStrings = {
	thinkingNow: "思考中…",
	thought: "思考",
	foldThinking: "收起思考",

	input: "输入",
	inputStreaming: "输入（生成中）",
	output: "输出",
	error: "错误",
	running: "运行中…",
	callFailed: "工具调用失败。",
	imagesAttached: (n) => `［已给模型附上 ${n} 张图片］`,
	activity: (tool) => (QUESTION_TOOLS as readonly string[]).includes(tool) ? "正在出题…" : ACTIVITY_ZH[tool] ?? "进行中…",
	live: (activity) => `${activity}（进行中）`,

	agent: { research: "资料助手", demo: "演示助手", visual: "画图助手", pdf: "PDF 助手", plugin: "插件助手" },
	agentRunning: (label) => `${label}运行中`,
	elapsed: (seconds) => `· ${seconds} 秒`,
	jobLine: jobLineZh,
	dispatched: "已安排…",
	finished: "已完成",
	failed: "失败",
	needsModels: "需要设置模型",
	setUpModels: "设置模型",
	needsKey: "需要服务商密钥",
	addKey: "添加密钥",
	deliveryFailed: "后台任务没能恢复或送达",
	resultUnreadable: "后台助手已经完成，但结果无法显示。",
	jobKind: { research: "查资料", demo: "演示", visual: "画图", pdf: "读 PDF", plugin: "插件", job: "任务" },
	aborted: "已被你停止",
	viewBrief: "查看摘要",
	hideBrief: "收起摘要",
	pdf: {
		complete: "读完了",
		pages: (n) => `· 读了 ${n} 页`,
		unreadable: "PDF 已读完，但结果无法显示。",
		brief: "PDF 摘要",
		read: (pages) => `读过的页：${pages}`,
		consulted: (pages) => `查阅过的页：${pages}`,
	},
	research: {
		badge: "查资料",
		complete: "完成",
		sources: (n) => `· ${n} 个来源`,
		unreadable: "资料已查完，但结果无法显示。",
		brief: "资料摘要",
		sourcesHeading: "来源",
	},
	plugin: {
		details: "任务详情",
		formatFailed: (error) => `结果排版失败：${error}`,
	},

	demo: {
		label: "交互演示",
		labelFailed: "交互演示",
		unreadable: "演示已完成，但结果无法显示。",
		invert: "反转演示的明暗",
		download: "把演示下载为 HTML",
		downloadShort: "下载为 HTML",
		expand: "把演示放大到整个窗口",
		expandShort: "放大到整个窗口",
		collapse: "退出放大的演示",
		backToLesson: "回到课程（Esc）",
		backToWindow: "回到图示窗口（Esc）",
		threw: "这个演示出错了",
		sendToTeacher: "告诉导师",
		errorMessage: (title, error) => `演示“${title}”出错了：${error}`,
	},
	figure: {
		label: "图",
		unreadable: "图已画好，但无法显示。",
		invert: "反转图的明暗",
		download: "把图下载为 SVG",
		downloadShort: "下载为 SVG",
		fullscreen: "全屏查看这张图",
	},
	image: {
		label: "图片",
		unreadable: "图片已展示，但无法显示。",
		loading: "正在加载图片…",
		loadFailed: "图片加载失败。",
		download: "下载图片",
		fullscreen: "全屏查看图片",
	},
	invertColors: "反转颜色",
	openFullscreen: "全屏查看",
	diagramFailed: "图示没能画出来",
	showDiagramSource: "查看图示源码",
	retry: "重试",

	memory: {
		retried: "这次记忆更新的格式不对，助手已重试。",
		saving: "正在写入记忆…",
		unchanged: (error) => `记忆没有更改：${error}`,
		none: "没有修改",
		saved: (applied, rejected) => `已保存 ${applied} 处修改${rejected > 0 ? ` · ${rejected} 处被拒绝` : ""}`,
		updated: "记忆已更新",
		rejected: (op, error) => `${MEMORY_OPS_ZH[op] ?? op}被拒绝：${error}`,
	},
	assessment: {
		title: "摸底评估",
		retried: (error) => `摸底助手已重试：${error}`,
		malformed: "这份评估的格式不对，摸底助手已重新提交。",
		writing: "正在写评估…",
		strands: (n) => `${n} 个方面`,
	},
	offer: {
		practice: "练习",
		session: "新会话",
		message: "开场消息",
		opening: {
			topic: (topic) => `主题：${topic}`,
			covered: (titles) => `已讲过：${titles.join("；")}`,
			materials: (paths) => `资料：${paths.join("；")}`,
		},
		startPractice: "开始练习",
		startSession: "开始会话",
		starting: "正在开始…",
	},

	check: {
		title: "助教",
		severity: { error: "错误", warning: "提醒", tip: "建议" },
		yourComment: "你的评论",
		category: { render: "没能显示", presentation: "排版", content: "内容", comment: "图" },
		limit: (n) => `自动重试 ${n} 次后仍然无法显示。`,
		backgroundOff: "这个连接没有开启自动修正。",
		status: {
			fixing: "正在修正…",
			fixed: "已让导师重做。",
			"next-turn": "导师会在下一轮修正。",
			corrected: "已原地更正。",
			unchanged: "导师检查过，没有改动。",
			failed: "没能原地更正。",
		},
		optionsChanged: "题目的选项变了，请重新选择。",
		details: "详情",
		showOriginal: "查看原文",
		hideOriginal: "收起原文",
		redoNow: "现在重做",
		redoNext: "下一轮重做",
		dismiss: "忽略",
	},

	quote: {
		goToSource: "跳到原文",
		view: (label) => `查看引用的导师原文：${label}`,
		quoted: (label) => `引用的导师原文：${label}`,
		edit: "编辑引用评论",
		add: "给引用添加评论",
	},
	malformed: {
		line: "这道题无法显示。",
		canRetry: "可以重试，也可以直接发消息继续。",
		hint: "让模型重新出这道题。",
		retry: "重新出题",
	},
};

export function transcriptCardStrings(locale: AppLanguage): TranscriptCardStrings {
	return locale === "zh" ? zh : en;
}

export function useTranscriptCardStrings(): TranscriptCardStrings {
	return transcriptCardStrings(useAppLocale());
}
