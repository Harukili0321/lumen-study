/**
 * THE APP'S OWN ERROR SENTENCES, in Chinese: the server's refusals and
 * background failures, the subscription errors (the server's and the desktop
 * shell's), and what the client's helpers outside React say when a request or
 * a paste fails.
 *
 * They are written in English and code compares them (components/turn-error.ts,
 * src/core/settings.ts), so they stay English on their way here and are
 * translated only where one is shown (`useServerText`, or `serverText` outside
 * React). A sentence that is not listed shows as it came: a model provider's
 * own words, or an error that using the app does not cause.
 */

import type { AppLanguage } from "@/src/core";
import { useAppLocale } from "@/components/app-locale";
import { documentLocale } from "@/components/i18n/document-locale";

const KEPT = "你输入的内容还在。";

const SENTENCES: Record<string, string> = {
	// ── A turn (session-core, src/server/chat-handler.ts, src/core/input-events.ts) ──
	"An error occurred.": "出错了。",
	"The connection dropped before the turn completed.": "这一轮还没结束，连接就断开了。",
	"The turn stream body is empty.": "服务器没有返回内容。",
	"Failed to attach to the running turn.": "连不上正在进行的这一轮。",
	"Failed to start the turn": "没能开始这一轮。",
	"The reply could not be saved.": "没能保存这次回复。",
	"Your input could not be saved. Please try again.": "没能保存你的输入，请重试。",
	"Could not sync the saved session.": "没能同步已保存的会话。",
	"Could not refresh session stats.": "没能刷新会话的统计信息。",
	"The dismissal failed.": "没能跳过。",
	"The tool call failed.": "工具调用失败。",
	"A turn is already running for this session": "这个会话的上一轮还在进行。",
	"A turn is already running — try again in a moment.": "上一轮还在进行，请稍后再试。",
	"The submission target or selected model changed. Your input has been kept.": `发送的位置或所选模型变了，请再试一次。${KEPT}`,
	"The live submission target changed. Your input has been kept.": `正在进行的这一轮已经变了，请再试一次。${KEPT}`,
	"Submission target is no longer active. Refresh the session.": "要回答的内容已经不在了，请刷新会话。",
	"This question is no longer pending. Sync the saved session before trying again.": "这道题已经不在等待回答，请刷新会话后再试。",
	"Answer, ask about, or dismiss the open question first.": "请先回答当前的题目，或者就它提问、跳过它。",
	"Answer or dismiss the pending plugin question first": "请先回答或跳过当前的题目。",
	"Answer or discard the remaining question before retrying this one.": "请先回答或放弃另一道题，再重试这一道。",
	"Retry or discard the broken question first.": "请先重试或放弃那道出错的题目。",
	"This malformed question is no longer available to retry. Refresh the session.": "这道出错的题目已经不能重试，请刷新会话。",
	"Questions cannot be paused to ask the teacher in this kind of session.": "这类会话里不能暂停题目来问导师。",
	"Question unavailable": "题目暂时无法显示。",
	"Problem unavailable": "题目暂时无法显示。",
	"Background use is off for this connection. Automatic follow-up remains deferred in its queue.": "这个连接没有开启后台使用，自动继续的内容会留在队列里。",
	"Automatic follow-up remains deferred in its queue.": "自动继续的内容会留在队列里。",
	"Finish your intake first. Teaching and practice unlock once it has saved to Memory.": "请先完成学习画像。它存进记忆后，讲解和练习就会开放。",
	"The selected model does not support images. Your input has been kept.": `所选模型不支持图片。${KEPT}`,
	"Could not prepare the submitted image. Your input has been kept.": `没能处理你附上的图片。${KEPT}`,
	"Submitted image bytes do not match their declared format": "图片的内容和它的格式不符。",
	"Unknown chat": "找不到这个会话。",
	"unknown chat": "找不到这个会话。",
	"Not found": "找不到这个会话。",
	"No such session": "找不到这个会话。",
	"The session is gone.": "这个会话已经不在了。",
	"The selected model is unavailable.": "所选模型现在不能用。",
	"Background use is not allowed for this connection.": "这个连接不允许在后台使用。",
	"This finding is already being redone.": "这一处已经在重做了。",
	"Aborted by learner": "已被你停止",
	"Finish or set aside the current problem first.": "请先做完或放下当前这道题。",
	"Thinking text or images are required. Your input has been kept.": `需要写点思考或附上图片。${KEPT}`,
	"Message text or images are required. Your input has been kept.": `需要写点内容或附上图片。${KEPT}`,
	"This session view is no longer active.": "这个会话页面已经不在使用中。",
	"the researcher produced no text": "模型没有写出结果。",
	"the model stream ended without a result": "模型没有给出结果。",

	// ── Side questions, hints and checks ──
	"Unknown side conversation": "找不到这个分叉。",
	"This side conversation is still being answered": "这个分叉还在回答中。",
	"Nothing to retry": "没有可以重试的内容。",
	"The model call failed.": "模型调用失败。",
	"The side answer could not be saved.": "没能保存这次回答。",
	"The side answer failed.": "没能完成回答。",
	"The side answer had no response stream.": "服务器没有返回内容。",
	"The side answer disconnected. Reload to reconnect.": "回答的连接断开了，请刷新页面重新连接。",
	"The side conversation could not be reached.": "连不上这个分叉。",
	"The picture of that spot could not be read. Try again.": "没能读取那个位置的图片，请重试。",
	"The quoted source is not in this teaching segment": "引用的内容不在这一段讲解里。",
	"The source is not a teaching segment in this session": "这里不是讲解内容，不能就它提问。",
	"This side conversation and lesson exceed the selected model's context window. Select a model with a larger context window.": "这个分叉加上讲解内容，超出了所选模型的上下文长度。请换一个上下文更长的模型。",
	"No hint could be produced.": "没能给出提示。",
	"A hint is already being prepared for this question.": "这道题的提示正在准备。",
	"The helper is already working on this question.": "助手正在处理这道题。",
	"The answer could not be checked.": "没能核对这个答案。",
	"The answer does not fit this question.": "这个答案和题目的形式不符。",
	"The answer to check is empty.": "还没有填写答案。",

	// ── Sessions, projects, folders and sources ──
	"A turn is running in this session — try again when it finishes": "这个会话还在进行，请等它结束再试。",
	"Background jobs are still running in this session — try again when they finish": "这个会话还有后台任务在运行，请等它们结束再试。",
	"The session's extraction is running — try again when it finishes": "正在提取这个会话的内容，请等它结束再试。",
	"The session's extraction is still winding down — try again in a moment": "这个会话的提取正在收尾，请稍后再试。",
	"The session's memory update is still winding down — try again in a moment": "这个会话的记忆更新正在收尾，请稍后再试。",
	"No such project": "找不到这个项目。",
	"The project no longer exists.": "这个项目已经不在了。",
	"The default project cannot be deleted": "默认项目不能删除。",
	"An import or extraction is running in this project — try again when it finishes": "这个项目正在导入或提取内容，请等它结束再试。",
	"The memory manager is running — try again when it finishes": "正在按指令修改记忆，请等它结束再试。",
	"An extraction is running — try again when it finishes": "正在提取内容，请等它结束再试。",
	"An extraction is running — try again when the activity dock drains.": "正在提取内容，请等后台助手结束后再试。",
	"An extraction run is already in flight for this session": "这个会话的内容正在提取。",
	"No such node": "找不到这个节点。",
	"This folder no longer exists.": "这个文件夹已经不在了。",
	"Folder no longer exists.": "这个文件夹已经不在了。",
	"Parent folder no longer exists.": "上一级文件夹已经不在了。",
	"Source no longer exists.": "这个来源已经不在了。",
	"The folder changed. Nothing was deleted. Open Delete again to review its current contents.": "文件夹里的内容变了，什么都没有删除。请重新打开删除窗口，看看现在有什么。",
	"Select at least one source or folder.": "请至少选择一个来源或文件夹。",
	"A folder cannot be moved into itself or its descendants.": "文件夹不能移到它自己或它的子文件夹里。",
	"Only empty folders can be removed. Move their entries out first.": "只能删除空文件夹，请先把里面的内容移出去。",
	"Could not read source organization.": "读不到来源的整理信息。",
	"Could not read source organization. Its data is invalid or newer than this app.": "读不到来源的整理信息：数据有误，或者来自更新版本的应用。",
	"Could not finish source deletion. Some entries may already have been removed; refresh or retry.": "删除没有全部完成，有些内容可能已经删除。请刷新或重试。",
	"Could not finish deleting the folder. Some sessions may already have been removed; refresh or retry.": "文件夹没有全部删除，有些会话可能已经删除。请刷新或重试。",
	"Could not save folders.": "没能保存文件夹。",
	"Could not move the session — network error.": "没能移动会话，请检查网络。",
	"This session has no conversation to name yet.": "这个会话还没有内容，暂时没法起标题。",
	"The title changed while a new one was being generated.": "生成标题时，标题已经被改过了。",
	"The model did not return a usable title.": "模型没有给出可用的标题。",
	"Could not generate a title.": "没能生成标题。",
	"Could not reach the app to regenerate the title.": "连不上应用，没能重新生成标题。",
	"Could not read knowledge graph.": "读不到知识图谱。",
	"The deck could not be created.": "没能新建牌组。",

	// ── The PDF reader (src/server/session-pdfs.ts) ──
	"That PDF is not part of this session": "这个 PDF 不在这个会话里。",
	"The file is gone: it was moved or deleted.": "文件已经不在了，可能被移动或删除。",
	"The file is not a PDF.": "这个文件不是 PDF。",

	// ── Pasting images (components/pasted-images.ts) ──
	"This image format can't be pasted. Use PNG, JPEG, WebP or GIF.": "不支持粘贴这种图片格式，请用 PNG、JPEG、WebP 或 GIF。",
	"Images can't be pasted into this field.": "这个输入框不能粘贴图片。",
	"This file has no local path to attach.": "这个文件没有本地路径，无法添加。",
	"Could not read the pasted image.": "读不出粘贴的图片。",

	// ── Importing files ──
	"This file isn't plain text.": "这不是纯文本文件。",
	"Could not open this PDF.": "打不开这个 PDF。",
	"Too long. Max 1,000 pages.": "太长了，最多 1,000 页。",
	"This PDF has no text to extract.": "这个 PDF 里没有可以提取的文字。",
	"Could not open this document.": "打不开这个文档。",
	"This document has no text to import.": "这个文档里没有可以导入的文字。",
	"This document is password-protected.": "这个文档有密码保护。",
	"This document is too large to convert.": "这个文档太大，无法转换。",
	"This file is damaged or is not a Word or PowerPoint document.": "文件已损坏，或者不是 Word、PowerPoint 文档。",
	"This file is damaged or is not a Word document.": "文件已损坏，或者不是 Word 文档。",
	"This file is damaged or is not a PowerPoint presentation.": "文件已损坏，或者不是 PowerPoint 演示文稿。",
	"Too big. Max 25 MB.": "文件太大，最多 25 MB。",
	"This file type isn't supported. Use text, Markdown, PDF, Word (.docx) or PowerPoint (.pptx).": "不支持这种文件。请用文本、Markdown、PDF、Word（.docx）或 PowerPoint（.pptx）。",
	"Import request is too large. Select fewer files.": "一次选的文件太多，请少选一些。",
	"Could not read the upload. It may be incomplete; please select the files again.": "上传的内容不完整，请重新选择文件。",
	"This file is already being imported. Try again when it finishes.": "这个文件正在导入，请等它结束再试。",
	"Scanned pages may have errors.": "扫描的页面可能有识别错误。",
	"Set up a Vision model to read scanned pages.": "请先设置图像模型，才能识别扫描页。",
	"The Vision model is unavailable.": "图像模型现在不能用。",
	"The Vision model failed.": "图像模型出错了。",
	"The Vision model found no readable text on the scanned pages.": "图像模型没有在扫描页上认出文字。",
	"Reading the scanned pages was cancelled.": "已取消识别扫描页。",
	"This OCR job is already running.": "这个文件已经在识别中。",

	// ── Memory, profile, keys and models ──
	"No such topic.": "找不到这个主题。",
	"The instruction was cancelled.": "这条指令已取消。",
	"The memory instruction failed. Nothing further was changed.": "这条记忆指令失败了，没有再改动其他内容。",
	"Another memory instruction is still running.": "上一条记忆指令还在运行。",
	"topic is required.": "没有指明主题。",
	"entry is required.": "没有指明条目。",
	"The Profile topic cannot be renamed or redescribed.": "“基本信息”不能改名，也不能改说明。",
	"The Profile topic cannot be deleted.": "“基本信息”不能删除。",
	"Give a new name, a new description, or both.": "没有给出新的名称或说明。",
	"Give new text, a topic to move the entry to, or both.": "没有给出新的内容，也没有指明移到哪个主题。",
	"A question is still open. Wait for the learner's answer before writing to memory.": "还有一道题在等你回答，回答后才会写入记忆。",
	"The picture is too large.": "图片太大。",
	"The picture could not be saved.": "没能保存图片。",
	"The picture could not be removed.": "没能移除图片。",
	"Model catalog refresh failed": "没能刷新模型列表。",
	"Base URL must be a valid http(s) URL": "接口地址必须是有效的 http(s) 网址。",
	"Discovery redirects are not allowed": "这个接口地址会跳转到别处，不能使用。",
	"Endpoint response was not a model list": "这个地址返回的不是模型列表。",
	"Endpoint timed out": "接口没有及时响应。",
	"Discovery request failed": "连不上这个接口。",
	"no search engine configured — set a Tavily, Brave, Exa, Firecrawl, or Ollama search API key": "还没有可用的搜索引擎。请先填入 Tavily、Brave、Exa、Firecrawl 或 Ollama 的搜索密钥。",
	"No key to test.": "没有可以测试的密钥。",
	"No answer within 20 seconds.": "20 秒内没有回应。",
	"The provider returned no answer.": "服务商没有返回内容。",
	"The custom endpoint has no saved model to test.": "自定义接口还没有保存模型，无法测试。",
	"Deepgram unreachable": "连不上 Deepgram。",
	"Deepgram grant returned no token": "Deepgram 没有返回可用的凭据。",

	// ── Plugins (src/server/plugin-host.ts) ──
	"Restart required: plugin package changed": "插件有更新，请重启应用。",
	"Restart required: plugin package removed": "插件已被移除，请重启应用。",
	"Plugin is disabled or unavailable": "插件已停用或现在不能用。",
	"Plugin assets are disabled or unavailable": "插件已停用或现在不能用。",

	// ── Claude Code and Antigravity ──
	"Claude Code is disabled.": "Claude Code 已停用。",
	"Antigravity is disabled.": "Antigravity 已停用。",
	"Finish or cancel the sign-in first.": "请先完成或取消登录。",
	"Claude Code was not found. Install it, then click Check again.": "没有找到 Claude Code。请先安装，再点“重新检查”。",
	"Claude Code's version could not be checked. Check your installation, then try again.": "查不到 Claude Code 的版本。请检查安装，再重试。",
	"Claude Code's version could not be checked. Check your installation outside Lumen Study and try again.": "查不到 Claude Code 的版本。请检查安装，再重试。",
	"Claude Code could not sign out. Run `claude auth logout` in a terminal.": "Claude Code 没能退出登录。请在终端运行 `claude auth logout`。",
	"Claude Code's sign-in could not be changed.": "没能更改 Claude Code 的登录状态。",
	"Sign in from the Lumen Study desktop app, or run `claude auth login` in a terminal on this machine.": "请在 Lumen Study 桌面版里登录，或者在这台电脑的终端运行 `claude auth login`。",

	// ── Connecting a subscription (electron/chatgpt.cjs, electron/subscriptions.cjs) ──
	"Account disconnected locally. Remote revocation could not be confirmed.": "账号已在本地断开，但无法确认远端授权是否已撤销。",
	"ChatGPT sign-in cancelled.": "已取消 ChatGPT 登录。",
	"ChatGPT sign-in timed out. Try again.": "ChatGPT 登录超时，请重试。",
	"ChatGPT credentials could not be read or saved. Check local file access, then reconnect before making requests.": "ChatGPT 凭据没能读取或保存。请检查本机的文件权限，再重新连接。",
	"ChatGPT sign-in could not be verified. Select the intended saved account and try again.": "没能验证这次 ChatGPT 登录。请选对已保存的账号，再试一次。",
	"ChatGPT plan permission is missing. Reconnect and authorize ChatGPT plan use.": "ChatGPT 还没有授权使用你的套餐。请重新连接并授权。",
	"This ChatGPT connection is disconnected. Reconnect in Providers.": "ChatGPT 已断开连接。请在“AI 服务”里重新连接。",
	"ChatGPT background use is off in this app. Enable Allow background use for all ChatGPT accounts in Providers, or explicitly select an API-key model for that workload.": "ChatGPT 没有开启后台使用。请在“AI 服务”里允许后台使用，或为这类任务选一个使用 API 密钥的模型。",
	"The ChatGPT account model catalog is unavailable. Retry the connection; no API-key fallback was used.": "读不到这个 ChatGPT 账号的模型列表。请重新连接。没有改用 API 密钥。",
	"The ChatGPT session expired. Reconnect in Providers.": "ChatGPT 登录已过期。请在“AI 服务”里重新连接。",
	"ChatGPT could not be reached. Check your connection and try again.": "连不上 ChatGPT。请检查网络后重试。",
	"A ChatGPT sign-in is already pending.": "已经有一个 ChatGPT 登录在进行。",
	"ChatGPT sign-in is unavailable in browser-only mode.": "在浏览器里使用时不能登录 ChatGPT。",
	"ChatGPT sign-in failed. Try again; no API-key fallback was used.": "ChatGPT 登录失败，请重试。没有改用 API 密钥。",
	"The saved connection could not be read or written safely. Reopen the app or reconnect after resolving the credential-file problem.": "已保存的连接没能安全地读取或写入。请重新打开应用；仍然不行的话，处理好凭据文件后重新连接。",
	"Sign-in did not complete. Try connecting again.": "登录没有完成，请重新连接。",
	"The connection could not be refreshed. Retry or reconnect in Providers.": "没能刷新这个连接。请重试，或在“AI 服务”里重新连接。",
	"Sign-in cancelled.": "已取消登录。",
	"This subscription connection is unavailable. Reconnect or explicitly choose another connection.": "这个订阅连接现在不能用。请重新连接，或换一个连接。",
	"The connection or model catalog changed. Select an available model and retry.": "连接或模型列表变了。请选一个可用的模型再重试。",
	"This sign-in action is no longer available.": "这一步登录操作已经失效。",
	"Complete sign-in in your browser.": "请在浏览器中完成登录。",
	"Waiting for the provider…": "正在等待服务商响应…",

	// ── ChatGPT subscription (src/agent/chatgpt-stream.ts) ──
	"ChatGPT request exceeded the size limit (HTTP 413). Start a new session or use smaller images. No API-key fallback was used.": "发给 ChatGPT 的内容太大（HTTP 413）。请新建会话，或使用更小的图片。没有改用 API 密钥。",
	"ChatGPT plan permission is missing. Reconnect in Providers and authorize plan use. No API-key fallback was used.": "ChatGPT 还没有授权使用你的套餐。请在“AI 服务”里重新连接并授权。没有改用 API 密钥。",
	"Your ChatGPT session expired. Reconnect in Providers. No API-key fallback was used.": "ChatGPT 登录已过期。请在“AI 服务”里重新连接。没有改用 API 密钥。",
	"ChatGPT background use is off in this app. Enable Allow background use for all ChatGPT accounts in Providers to run this work. No API-key fallback was used.": "ChatGPT 没有开启后台使用。请在“AI 服务”里允许后台使用后再运行。没有改用 API 密钥。",
	"This ChatGPT account or workspace does not permit this request. Check ChatGPT settings; reconnecting may not change eligibility.": "这个 ChatGPT 账号或工作区不允许这样使用。请检查 ChatGPT 的设置，重新连接不一定有用。",
	"ChatGPT request cancelled or connection closed. No API-key fallback was used.": "ChatGPT 请求已取消，或连接已断开。没有改用 API 密钥。",
	"The selected model is unavailable for this ChatGPT account. Refresh Providers and explicitly choose an available model. No API-key fallback was used.": "这个 ChatGPT 账号不能用所选模型。请在“AI 服务”里刷新，再选一个可用的模型。没有改用 API 密钥。",
	"ChatGPT returned an incomplete response. Retry when ready; no API-key fallback was used.": "ChatGPT 的回复不完整，请重试。没有改用 API 密钥。",
};

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** A memory topic's name; the Profile has its own in Chinese (Settings → Memory). */
const topic = (name: string) => name === "Profile" ? "基本信息" : name;

const MEMORY_FIELD: Record<string, string> = { name: "名称", description: "说明", text: "内容" };

/** Sentences with something of their own in them. */
const FORMS: readonly (readonly [RegExp, (...parts: string[]) => string])[] = [
	[/^The send failed \((\d+)\)\.$/, (status) => `没能发送（${status}）。`],
	[/^The steer failed \((\d+)\)\.$/, (status) => `没能发送（${status}）。`],
	[/^The message could not be taken back \((\d+)\)\.$/, (status) => `没能收回这条消息（${status}）。`],
	[/^The dismissal failed \((\d+)\)\.$/, (status) => `没能跳过（${status}）。`],
	[/^The hint failed \((\d+)\)\.$/, (status) => `没能给出提示（${status}）。`],
	[/^The check failed \((\d+)\)\.$/, (status) => `没能核对（${status}）。`],
	[/^Could not move the session \((\d+)\)\.$/, (status) => `没能移动会话（${status}）。`],
	[/^Could not regenerate the title \((\d+)\)\.$/, (status) => `没能重新生成标题（${status}）。`],
	[/^Could not prepare submission \((.+?)\): ([\s\S]+?)\.? Your input has been kept\.$/, (plugin, reason) => `“${plugin}”没能处理好要提交的内容：${reason}。${KEPT}`],
	[/^text exceeds (\d+) characters$/, (max) => `问题太长，最多 ${max} 个字符。`],
	[/^instruction must be at most (\d+) characters$/, (max) => `指令太长，最多 ${max} 个字符。`],
	// What a change to the memory did, or why it was refused (src/core/memory.ts).
	[/^Created topic "(.+)" \(id \S+\)\.$/, (name) => `新建了主题“${name}”。`],
	[/^Updated topic "(.+)"\.$/, (name) => `修改了主题“${name}”。`],
	[/^Deleted topic "(.+)" and its (\d+) entr(?:y|ies)\.$/, (name, entries) => `删除了主题“${name}”和里面的 ${entries} 个条目。`],
	[/^Added to "(.+)" \(id \S+\)\.$/, (name) => `在“${topic(name)}”里添加了一条。`],
	[/^Updated \S+ in "(.+)"\.$/, (name) => `修改了“${topic(name)}”里的一条。`],
	[/^Moved \S+ to "(.+)"\.$/, (name) => `把一条移到了“${topic(name)}”。`],
	[/^Deleted \S+ from "(.+)"\.$/, (name) => `删除了“${topic(name)}”里的一条。`],
	[/^(name|description|text) is required and cannot be empty\.$/, (field) => `${MEMORY_FIELD[field]}不能为空。`],
	[/^(name|description|text) is (\d+) characters; the limit is (\d+)\.(?: Split it into separate facts\.)?$/, (field, length, max) => `${MEMORY_FIELD[field]}有 ${length} 个字符，最多 ${max} 个。${field === "text" ? "请拆成几条。" : ""}`],
	[/^A topic named "(.+)" already exists \(id \S+\)\.$/, (name) => `已经有名为“${topic(name)}”的主题了。`],
	[/^No topic "(.+)"\.(?: Create it first with create_topic\.)?$/, (name) => `找不到主题“${name}”。`],
	[/^No entry "(.+)"\.$/, () => "找不到这个条目。"],
	[/^The Profile is full \(limit about (\d+) tokens\)\. Shorten or merge Profile entries, or put this in a topic\.$/, (max) => `基本信息已满（上限约 ${max} tokens）。请精简或合并里面的条目，或者写到某个主题里。`],
	[/^Topic "(.+)" is full \(limit about (\d+) tokens\)\. Split it into narrower topics or merge entries, then retry\.$/, (name, max) => `主题“${name}”已满（上限约 ${max} tokens）。请拆成更细的主题，或合并一些条目，再重试。`],
	[/^Memory is full \(limit about (\d+) tokens\)\. Delete or merge entries before adding more\.$/, (max) => `记忆已满（上限约 ${max} tokens）。请先删除或合并一些条目。`],
	[/^Memory already has (\d+) topics, the limit\. Merge or delete a topic first\.$/, (max) => `已经有 ${max} 个主题，到上限了。请先合并或删除一个主题。`],
	[/^Topic "(.+)" holds entries the learner wrote or edited, or a tutor wrote; it cannot be deleted\.$/, (name) => `主题“${name}”里有你写过、改过或导师记下的条目，不能删除。`],
	[/^Entry \S+ was (written or edited by the learner|written by a tutor during a session) and cannot be (changed\. Add a separate entry instead|deleted)\.$/, (who, what) => `这个条目${who.endsWith("learner") ? "由你写过或改过" : "是导师记下的"}，不能${what === "deleted" ? "删除" : "修改"}。`],
	// Why a demo, a figure, a research or a PDF reading has no result (src/agent/subagents).
	[/^(?:FAILED|Research failed|PDF failed): ([\s\S]+)$/, (reason) => `没能完成：${saidInChinese(reason)}`],
	[/^No render engine available: [\s\S]+$/, () => "找不到能用来检查画面的浏览器。请安装 Google Chrome，或用 CHROME_PATH 指明它的位置。"],
	[/^the (?:maker|builder) crashed — ([\s\S]+)$/, (reason) => `制作时出错了（${reason}）。`],
	[/^iteration limit \((\d+)\) reached without a verified SVG\.$/, (rounds) => `试了 ${rounds} 轮，还是没有画出能通过检查的插图。`],
	[/^the maker never wrote an SVG\.(?: \(([\s\S]+)\))?$/, (words) => `模型没有画出插图。${words ? `它的回复：${words}` : ""}`],
	[/^the builder never wrote a demo\.(?: \(([\s\S]+)\))?$/, (words) => `模型没有写出演示。${words ? `它的回复：${words}` : ""}`],
	[/^the demo never passed headless verification \(([\s\S]+)\)\.$/, (problems) => `演示没能通过试运行（${problems}）。`],
	[/^final verification crashed — ([\s\S]+)$/, (reason) => `最后试运行时出错了（${reason}）。`],
	[/^the layout of the final demo could not be checked \(([\s\S]+)\)\.$/, (reason) => `没能检查演示的排版（${reason}）。`],
	[/^showing the learner's image to the maker failed — ([\s\S]+)$/, (reason) => `没能把你的图片交给模型（${reason}）。`],
	[/^(?:rendering|inspecting) the final SVG failed — ([\s\S]+)$/, (reason) => `没能检查画好的插图（${reason}）。`],
	// A display failure the teaching assistant did not explain (src/core/assistant-check.ts).
	[/^A formula failed to render\.$/, () => "有一个公式没能显示出来。"],
	[/^The `(.+)` (?:diagram|block) failed to render\.$/, (language) => `有一处 ${language} 内容没能显示出来。`],
	[/^A code block failed to render\.$/, () => "有一个代码块没能显示出来。"],
	[/^search engine: (\S+) \((chosen|auto)\)$/, (engine, how) => `正在使用 ${capital(engine)}${how === "auto" ? "（自动选择）" : ""}`],
	[/^search engine is set to "(.+)" but its API key is missing — set the (\S+) key$/, (engine, key) => `已选 ${capital(engine)}，但还没有填它的密钥（${key}）。`],
	[/^Plugin startup failed: ([\s\S]+)$/, (reason) => `插件启动失败：${reason}`],
	[/^Restart required: plugin package changed\s*([\s\S]+)$/, (reason) => `插件有更新，请重启应用。${reason}`],
	[/^Endpoint returned HTTP (\d+)$/, (status) => `接口返回 HTTP ${status}。`],
	[/^Scanned pages may have errors\. Skipped (\d+) image-only pages?\.$/, (pages) => `扫描的页面可能有识别错误。有 ${pages} 页只有图片，已跳过。`],
	[/^This PDF has no text layer \((\d+) pages? scanned\)\.$/, (pages) => `这个 PDF 没有文字层（${pages} 页是扫描件）。`],
	[/^Skipped (\d+) pictures?; text, tables and equations were imported\.$/, (pictures) => `跳过了 ${pictures} 张图片，文字、表格和公式已导入。`],
	[/^Read (\d+) pages? with the Vision model; check formulas and tables against the original\.(?: (\d+) pages? had nothing readable\.)?$/, (pages, blank) => `图像模型识别了 ${pages} 页，公式和表格请对照原文核对。${blank ? `有 ${blank} 页没有认出内容。` : ""}`],
	[/^Could not read the scanned pages: ([\s\S]+)$/, (reason) => `没能识别扫描页：${reason}`],
	[/^Add a key for (\S+) to read scanned pages\.$/, (provider) => `请先添加 ${provider} 的密钥，才能识别扫描页。`],
	[/^The Vision model failed: ([\s\S]+)$/, (reason) => `图像模型出错了：${reason}`],
	[/^(.+) has no text model to test with\.$/, (name) => `${name} 没有可以用来测试的文本模型。`],
	[/^Update Claude Code to (.+) or later, then try again\.$/, (version) => `请把 Claude Code 更新到 ${version} 或更高版本，再重试。`],
	[/^Claude Code (.+) requires an update\. Lumen Study requires at least (.+); update Claude Code outside Lumen Study\.$/, (now, needed) => `Claude Code ${now} 需要更新：至少要 ${needed}。请在 Lumen Study 之外更新它。`],
	[/^Antigravity CLI (.+) requires an update\. Lumen Study requires at least (.+); run `agy update`\.$/, (now, needed) => `Antigravity CLI ${now} 需要更新：至少要 ${needed}。请运行 \`agy update\`。`],
	[/^The Antigravity CLI's version could not be checked\. Lumen Study requires at least (.+)\.$/, (needed) => `查不到 Antigravity CLI 的版本，至少要 ${needed}。`],
	[/^ChatGPT plan usage limit reached\. Manage usage at (\S+)\. No API-key fallback was used\.$/, (url) => `ChatGPT 套餐的用量已用完，可以在 ${url} 查看。没有改用 API 密钥。`],
	[/^ChatGPT request failed(?: \((.+)\))?\. Check your connection and ChatGPT usage, then retry\. No API-key fallback was used\.$/, (detail) => `ChatGPT 请求失败${detail ? `（${detail}）` : ""}。请检查网络和 ChatGPT 用量，再重试。没有改用 API 密钥。`],
	// The other subscriptions (src/agent/subscription-stream.ts): the provider's name leads.
	[/^(.+) background use is off in this app\. Enable it in Providers to run this work\. No API-key fallback was used\.$/, (name) => `${name} 没有开启后台使用。请在“AI 服务”里开启后再运行。没有改用 API 密钥。`],
	[/^(.+) usage limit reached\. Check your provider account and try again later\. No API-key fallback was used\.$/, (name) => `${name} 的用量已用完。请查看账号，稍后再试。没有改用 API 密钥。`],
	[/^(.+) authorization could not be refreshed\. Retry or reconnect in Providers\. No API-key fallback was used\.$/, (name) => `没能刷新 ${name} 的授权。请重试，或在“AI 服务”里重新连接。没有改用 API 密钥。`],
	[/^(.+) request cancelled or connection closed\. No API-key fallback was used\.$/, (name) => `${name} 请求已取消，或连接已断开。没有改用 API 密钥。`],
	[/^The selected (.+) model or connection is unavailable\. Refresh Providers and explicitly choose an available model\. No API-key fallback was used\.$/, (name) => `所选的 ${name} 模型或连接现在不能用。请在“AI 服务”里刷新，再选一个可用的模型。没有改用 API 密钥。`],
	[/^(.+) request failed\. Check the connection, account access and provider limits, then retry\. No API-key fallback was used\.$/, (name) => `${name} 请求失败。请检查网络、账号权限和用量限制，再重试。没有改用 API 密钥。`],
];

export function saidInChinese(text: string): string {
	const sentence = text.trim();
	if (Object.hasOwn(SENTENCES, sentence)) return SENTENCES[sentence]!;
	for (const [form, say] of FORMS) {
		const match = form.exec(sentence);
		if (match) return say(...match.slice(1));
	}
	return text;
}

/** One of the app's own error sentences in the language in use. */
export function serverText(text: string, locale: AppLanguage = documentLocale()): string {
	return locale === "zh" ? saidInChinese(text) : text;
}

/** `serverText` for a component: in the language it renders in. */
export function useServerText(): (text: string) => string {
	const locale = useAppLocale();
	return (text) => serverText(text, locale);
}
