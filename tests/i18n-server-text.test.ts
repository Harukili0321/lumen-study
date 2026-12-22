/** The app's own error sentences in Chinese (components/i18n/server-text.ts):
 *  they are the ones the code still writes, and keep what they carry. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { saidInChinese, serverText } from "../components/i18n/server-text.ts";
import { applyMemoryOps, emptyMemory, memoryLimits, type MemoryActor, type MemoryOp, type MemoryState } from "../src/core/memory.ts";

const CHINESE = /[㐀-鿿]/;

/** The client's own: helpers outside React, whose errors a component shows. */
const CLIENT = ["session-core.ts", "chat.tsx", "use-forks.ts", "source-directory.ts", "move-session.ts", "regenerate-title.ts", "plugin-knowledge-picker.tsx", "mistakes-actions.ts", "pasted-images.ts"].map((file) => join("components", file));

describe("the server's sentences in Chinese", () => {
	const read = (path: string): string => statSync(path).isDirectory()
		? readdirSync(path).filter((name) => /^[^.]/.test(name)).map((name) => read(join(path, name))).join("\n")
		: /\.(?:ts|tsx|cjs)$/.test(path) ? readFileSync(path, "utf8") : "";

	it("are sentences the code still writes", () => {
		const table = readFileSync("components/i18n/server-text.ts", "utf8");
		const listed = [...table.matchAll(/^\t"((?:[^"\\]|\\.)+)": /gm)].map((match) => JSON.parse(`"${match[1]}"`) as string);
		assert.ok(listed.length > 100, `${listed.length} sentences`);
		const code = ["src", "app/api", "electron", "lib/notes-import-limits.ts", ...CLIENT].map(read).join("\n");
		assert.deepEqual(listed.filter((sentence) => !code.includes(sentence)), []);
	});

	it("keep what a sentence carries, and pass on what is not the app's", () => {
		assert.equal(saidInChinese("The send failed (502)."), "没能发送（502）。");
		assert.equal(saidInChinese("GitHub Copilot usage limit reached. Check your provider account and try again later. No API-key fallback was used."), "GitHub Copilot 的用量已用完。请查看账号，稍后再试。没有改用 API 密钥。");
		assert.equal(saidInChinese("ChatGPT request failed (HTTP 502). Check your connection and ChatGPT usage, then retry. No API-key fallback was used."), "ChatGPT 请求失败（HTTP 502）。请检查网络和 ChatGPT 用量，再重试。没有改用 API 密钥。");
		assert.equal(saidInChinese("Scanned pages may have errors. Skipped 1 image-only page."), "扫描的页面可能有识别错误。有 1 页只有图片，已跳过。");
		assert.equal(saidInChinese("The `tikz` block failed to render."), "有一处 tikz 内容没能显示出来。");
		assert.equal(saidInChinese("FAILED: iteration limit (30) reached without a verified SVG."), "没能完成：试了 30 轮，还是没有画出能通过检查的插图。");
		assert.equal(saidInChinese("Research failed: the researcher produced no text"), "没能完成：模型没有写出结果。");
		assert.equal(saidInChinese("Upstream provider error: overloaded"), "Upstream provider error: overloaded");
		assert.equal(saidInChinese("Read 3 pages with the Vision model; check formulas and tables against the original. 1 page had nothing readable."), "图像模型识别了 3 页，公式和表格请对照原文核对。有 1 页没有认出内容。");
		assert.equal(saidInChinese("Could not prepare submission (Drawing pad): the image is empty. Your input has been kept."), "“Drawing pad”没能处理好要提交的内容：the image is empty。你输入的内容还在。");
		assert.equal(serverText("Failed to start the turn", "en"), "Failed to start the turn");
		assert.equal(serverText("Failed to start the turn", "zh"), "没能开始这一轮。");
	});
});

describe("what a change to the memory did", () => {
	const apply = (state: MemoryState, operations: MemoryOp[], actor: MemoryActor = "user", limits = memoryLimits()) => {
		let id = 0;
		return applyMemoryOps(state, operations, { actor, projectId: "default", limits, now: "2026-12-22T00:00:00.000Z", newId: () => `n${++id}` });
	};
	const said = (outcome: ReturnType<typeof apply>) => outcome.results.map((result) => saidInChinese(result.ok ? result.summary : result.error));

	it("is said in Chinese, applied or refused", () => {
		const start = apply(emptyMemory("2026-12-22T00:00:00.000Z"), [
			{ op: "create_topic", name: "微积分", description: "学到哪了" },
			{ op: "create_topic", name: "线性代数", description: "学到哪了" },
			{ op: "add_entry", topic: "profile", text: "大三，物理系" },
			{ op: "add_entry", topic: "微积分", text: "极限已经掌握" },
			{ op: "update_entry", entry: "e_n4", text: "极限和导数已经掌握" },
			{ op: "update_entry", entry: "e_n4", topic: "线性代数" },
			{ op: "update_topic", topic: "微积分", name: "高等数学" },
		]);
		assert.deepEqual(said(start), [
			"新建了主题“微积分”。", "新建了主题“线性代数”。", "在“基本信息”里添加了一条。", "在“微积分”里添加了一条。",
			"修改了“微积分”里的一条。", "把一条移到了“线性代数”。", "修改了主题“高等数学”。",
		]);
		const limits = memoryLimits();
		const refusals = [
			...said(apply(start.state, [
				{ op: "create_topic", name: "线性代数", description: "x" },
				{ op: "create_topic", name: "", description: "x" },
				{ op: "create_topic", name: "长".repeat(limits.topicNameChars + 1), description: "x" },
				{ op: "create_topic", name: "新", description: "" },
				{ op: "create_topic", name: "新", description: "长".repeat(limits.topicDescriptionChars + 1) },
				{ op: "update_topic", topic: "没有的" },
				{ op: "update_topic", topic: "线性代数" },
				{ op: "update_topic", topic: "profile", name: "我" },
				{ op: "delete_topic", topic: "profile" },
				{ op: "delete_topic" },
				{ op: "add_entry", topic: "没有的", text: "x" },
				{ op: "add_entry", topic: "线性代数", text: "" },
				{ op: "add_entry", topic: "线性代数", text: "长".repeat(limits.entryChars + 1) },
				{ op: "update_entry", entry: "e_none", text: "x" },
				{ op: "update_entry", entry: "e_n4" },
				{ op: "delete_entry" },
			])),
			// The background worker keeps off what the learner wrote.
			...said(apply(start.state, [
				{ op: "delete_topic", topic: "线性代数" },
				{ op: "update_entry", entry: "e_n4", text: "x" },
				{ op: "delete_entry", entry: "e_n4" },
			], "worker")),
			...said(apply(start.state, [{ op: "create_topic", name: "新", description: "x" }], "user", { ...limits, topics: 2 })),
			...said(apply(start.state, [{ op: "add_entry", topic: "profile", text: "x" }], "user", { ...limits, profileTokens: 1 })),
			...said(apply(start.state, [{ op: "add_entry", topic: "线性代数", text: "x" }], "user", { ...limits, topicTokens: 1 })),
			...said(apply(start.state, [{ op: "add_entry", topic: "线性代数", text: "x" }], "user", { ...limits, capacityTokens: 1 })),
		];
		assert.equal(refusals.length, 23);
		assert.deepEqual(refusals.filter((text) => !CHINESE.test(text) || /[A-Za-z]{4,}/.test(text.replace("tokens", ""))), []);
		assert.equal(refusals[0], "已经有名为“线性代数”的主题了。");
		assert.deepEqual(said(apply(start.state, [{ op: "delete_entry", entry: "e_n4" }, { op: "delete_topic", topic: "高等数学" }])), ["删除了“线性代数”里的一条。", "删除了主题“高等数学”和里面的 0 个条目。"]);
	});
});
