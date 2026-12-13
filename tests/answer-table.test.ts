/**
 * The answer table's rules (src/core/answer-table.ts; owner, 2026-12-13):
 * which questions get one, what goes back to the teacher at call time, and
 * the table as the text that is sent and read back.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, describe, it } from "node:test";
import { answerColumnsOf, answerColumnsProblems, answerTableText, readAnswerTable, withSpareRow } from "../src/core/answer-table.ts";
import { explainDisplayInputSchema, explainInputBase, explainInputObject, explainMixedInputObject, quizInputBase, askInputSchema } from "../src/core/question-core.ts";
import { parseExplainInput } from "../src/core/tool-parts.ts";
import { probeExplainTool, teachExplainToolFor, type TeacherToolContext } from "../src/agent/tools.ts";
import { jobStore } from "../src/store/jobs.ts";
import { chatStore } from "../src/store/chats.ts";
import { PATHS } from "../config.ts";

const COLUMNS = ["节点", "进入时 $(\\alpha,\\beta)$", "过程", "返回值"];
// The question that started this (the owner's screenshot): the row format written into the stem.
const SPELLED_OUT = "对下面的三层博弈树做 α-β 剪枝。请按「节点 | 进入时 (α,β) | 过程 | 返回值」逐行写。";

describe("which questions get an answer table", () => {
	it("the teacher's explain with 2–6 headings; nothing else", () => {
		assert.deepEqual(answerColumnsOf("explain", { answerColumns: COLUMNS }), COLUMNS);
		assert.deepEqual(answerColumnsOf("explain", { answerColumns: [" a ", "b"] }), ["a", "b"], "headings are trimmed");
		for (const tool of ["recall", "quiz", "probe", "ask_user_question", undefined]) {
			assert.deepEqual(answerColumnsOf(tool, { answerColumns: COLUMNS }), [], `${tool} has no answer table`);
		}
		assert.deepEqual(answerColumnsOf("explain", { answerColumns: COLUMNS, format: "numeric" }), [], "a numeric answer is one value");
		assert.deepEqual(answerColumnsOf("explain", { answerColumns: COLUMNS, thinkingTemplate: "x = ___" }), [], "a fill-in form is the answer field");
		assert.deepEqual(answerColumnsOf("explain", {}), []);
		assert.deepEqual(answerColumnsOf("explain", undefined), []);
	});

	it("headings that make no table give none", () => {
		for (const answerColumns of [["only"], ["a", "b", "c", "d", "e", "f", "g"], ["a", ""], ["a", "a"], ["a", "b|c"], ["a", "b\nc"], ["a", 3], "a,b"]) {
			assert.deepEqual(answerColumnsOf("explain", { answerColumns }), [], JSON.stringify(answerColumns));
		}
	});
});

describe("the question schemas", () => {
	it("only the teach explain objects carry answerColumns, right after thinkingTemplate", () => {
		for (const schema of [explainInputObject, explainMixedInputObject]) {
			const keys = Object.keys(schema.properties);
			assert.equal(keys[keys.indexOf("thinkingTemplate") + 1], "answerColumns");
		}
		for (const schema of [explainInputBase, quizInputBase, askInputSchema]) {
			assert.ok(!("answerColumns" in schema.properties));
		}
		assert.ok("answerColumns" in explainDisplayInputSchema.properties, "the display parse keeps it");
	});

	it("the display parse keeps the headings", () => {
		assert.deepEqual(parseExplainInput({ type: "challenge", nodeId: "n", question: "Q", correctAnswer: "c", answerColumns: COLUMNS })?.answerColumns, COLUMNS);
	});
});

describe("what goes back to the teacher at call time", () => {
	it("a row format spelled out in the question or its details, with no answerColumns", () => {
		const problems = answerColumnsProblems({ question: SPELLED_OUT });
		assert.equal(problems.length, 1);
		assert.match(problems[0]!, /^question spells out a row format/);
		assert.match(problems[0]!, /answerColumns/);
		assert.match(answerColumnsProblems({ question: "Q", details: "格式：步骤｜依据｜结果" })[0]!, /^details spells out/, "the full-width bar counts");
		assert.deepEqual(answerColumnsProblems({ question: SPELLED_OUT, answerColumns: COLUMNS }), [], "with the headings given the question passes");
	});

	it("bars that are not a row format pass", () => {
		for (const question of [
			"Why does it settle?",
			"求 $|x| + |y| + |z|$ 的最小值，其中 $P(A|B)$ 已知。", // bars inside math
			"What does `a | b | c` print?", // inside code
			"```\nnode | alpha | beta\n```\nTrace it.", // a code block
			"Given the data:\n\n| t | v | a |\n| --- | --- | --- |\n| 0 | 1 | 2 |\n\nWhat is $v(1)$?", // a Markdown table of givens
			"Is it A | B?", // two items only
		]) {
			assert.deepEqual(answerColumnsProblems({ question }), [], question);
		}
	});

	it("a numeric question is left alone: its answer is one value", () => {
		assert.deepEqual(answerColumnsProblems({ question: SPELLED_OUT, format: "numeric" }), []);
	});

	it("headings that make no table, or given with a numeric answer or a fill-in form", () => {
		assert.match(answerColumnsProblems({ answerColumns: ["only"] })[0]!, /2–6 column headings/);
		assert.match(answerColumnsProblems({ answerColumns: ["a", "b|c"] })[0]!, /no \| or line break/);
		assert.match(answerColumnsProblems({ answerColumns: COLUMNS, format: "numeric" })[0]!, /numeric/);
		assert.match(answerColumnsProblems({ answerColumns: COLUMNS, thinkingTemplate: "x = ___" })[0]!, /thinkingTemplate/);
		assert.deepEqual(answerColumnsProblems({ answerColumns: COLUMNS }), []);
		assert.deepEqual(answerColumnsProblems({}), []);
	});

	describe("the tools", () => {
		const created: string[] = [];
		after(() => {
			for (const id of created) {
				try { fs.unlinkSync(path.join(PATHS.chats, `${id}.json`)); } catch { /* best effort */ }
			}
		});
		const context = (): TeacherToolContext => {
			const chat = chatStore.createChat("Answer table");
			created.push(chat.id);
			chatStore.saveTree(chat.id, { nodes: [{ id: "pruning", title: "Pruning" }], edges: [], version: 1 });
			return { chatId: chat.id, chatStore, jobStore, spawn: () => {} };
		};
		const call = { type: "challenge", nodeId: "pruning", correctAnswer: "The full trace, row by row." };

		it("the teacher's explain rejects the spelled-out format and accepts the headings", async () => {
			const tool = teachExplainToolFor(context());
			const rejected = await tool.execute("c1", { ...call, question: SPELLED_OUT } as never, undefined, undefined);
			assert.equal(rejected.isError, true);
			assert.match(JSON.stringify(rejected.content), /answerColumns/);
			const posed = await tool.execute("c2", { ...call, question: "对下面的三层博弈树做 α-β 剪枝，逐行写出过程。", answerColumns: COLUMNS } as never, undefined, undefined);
			assert.notEqual(posed.isError, true);
			const both = await teachExplainToolFor(context(), { numeric: true })
				.execute("c3", { ...call, question: "Q", format: "numeric", finalAnswer: "5", answerColumns: COLUMNS } as never, undefined, undefined);
			assert.equal(both.isError, true);
		});

		it("the prober's recall is not checked: it has no answer table", async () => {
			const posed = (await probeExplainTool.execute("c4", { question: SPELLED_OUT, correctAnswer: "c" } as never, undefined, undefined)) as { isError?: boolean };
			assert.notEqual(posed.isError, true);
		});
	});
});

describe("the table as text", () => {
	it("the headings, a rule, and every row that has something in it", () => {
		const text = answerTableText(COLUMNS, [["A", "$(-\\infty,+\\infty)$", "先看 B", "3"], ["", "", "", ""], ["B", "", "", "3"], ["", " ", "", ""]]);
		assert.equal(text, [
			"| 节点 | 进入时 $(\\alpha,\\beta)$ | 过程 | 返回值 |",
			"| --- | --- | --- | --- |",
			"| A | $(-\\infty,+\\infty)$ | 先看 B | 3 |",
			"| B |  |  | 3 |",
		].join("\n"));
	});

	it("nothing filled is no text", () => {
		assert.equal(answerTableText(COLUMNS, []), "");
		assert.equal(answerTableText(COLUMNS, [["", " ", "", ""]]), "");
	});

	it("a bar in a cell never splits the row: escaped in words, a command in a formula", () => {
		const text = answerTableText(["a", "b"], [["x | y", "$|x| \\le \\|v\\|$ and $P(A|B)$"]]);
		assert.equal(text.split("\n")[2], "| x \\| y | $\\vert x\\vert \\le \\Vert v\\Vert$ and $P(A\\vert B)$ |");
		assert.deepEqual(readAnswerTable(["a", "b"], text), [["x | y", "$\\vert x\\vert \\le \\Vert v\\Vert$ and $P(A\\vert B)$"]]);
	});

	it("backslashes right before a bar are escaped with it; others are left alone", () => {
		const rows = [["a\\|b", "c\\\\|d"], ["\\alpha and C:\\dir\\", "e\\"]];
		const text = answerTableText(["a", "b"], rows);
		assert.deepEqual(text.split("\n").slice(2), ["| a\\\\\\|b | c\\\\\\\\\\|d |", "| \\alpha and C:\\dir\\ | e\\ |"]);
		assert.deepEqual(readAnswerTable(["a", "b"], text), rows);
		assert.deepEqual(readAnswerTable(["a", "b"], "| a | b |\n| --- | --- |\n| x\\\\| y |"), [["x\\", "y"]], "an even run leaves the bar a separator");
	});

	it("reads its own text back", () => {
		const rows = [["A", "$(-\\infty,+\\infty)$", "a\\|b | c", "3"], ["B", "", "", "3"]];
		assert.deepEqual(readAnswerTable(COLUMNS, answerTableText(COLUMNS, rows)), rows);
		assert.deepEqual(readAnswerTable(COLUMNS, ""), []);
	});

	it("text that is not this table reads as null", () => {
		const text = answerTableText(COLUMNS, [["A", "", "", "3"]]);
		assert.equal(readAnswerTable(["节点", "返回值"], text), null, "other headings");
		assert.equal(readAnswerTable(COLUMNS, "A 的返回值是 3"), null, "plain words");
		assert.equal(readAnswerTable(COLUMNS, text + "\n| B | 3 |"), null, "a row of another width");
		assert.equal(readAnswerTable(COLUMNS, text.split("\n").slice(0, 2).join("\n")), null, "no rows");
	});

	it("the rows the card edits always end in an empty one", () => {
		assert.deepEqual(withSpareRow([], 2), [["", ""]]);
		assert.deepEqual(withSpareRow([["a", ""]], 2), [["a", ""], ["", ""]]);
		assert.deepEqual(withSpareRow([["a", ""], ["", ""]], 2), [["a", ""], ["", ""]]);
		assert.deepEqual(withSpareRow([["a"]], 2), [["a", ""], ["", ""]], "rows are as wide as the table");
	});
});
