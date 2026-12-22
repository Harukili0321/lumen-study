# Lumen Study 期末周学习体验升级计划（Finals-Week UX & Functionality Plan）

> **制定日期**：2026-12-11  
> **审批状态**：已逐条互动审定（14 项候选中：**13 项批准/定制，1 项跳过**）  
> **目标场景**：围绕真实高校期末周学习者（多门课程并行、时间紧、认知负荷高、高频分屏阅读与刷题复盘）的 UI、布局、色彩语义与核心功能闭环优化。

---

## 一、审批总览

| 编号 | 优先级 | 条目 | 审批结论 | 选定方案摘要 |
| :--- | :--- | :--- | :--- | :--- |
| **#1** | P0 | 首次启动体验优化 | ✅ 已批准（轻量） | 增加“单模型一键填三槽”+ 温和“学习画像”文案；**保留现有首次必做画像硬锁逻辑** |
| **#2** | P0 | 全站主界面中文化 | ✅ 已批准（全量） | 宿主主界面（侧栏/首页/图谱/会话/答题卡）+ 核心插件（含 Flashcards 等）同步支持 `en / zh` |
| **#3** | P0 | 统一思考框回车行为 | ✅ 已批准（定制） | `QuestionDock` 与 `PracticeDock` 的 `Your thinking` 统一为 **`Enter` 提交 + `Shift+Enter` 换行** |
| **#4** | P0 | 默认阅读宽度与中文正文强调 | ✅ 已批准（全套） | 默认阅读宽改为 `54rem` + 顶栏一键切宽屏 + 中文 `strong`（`700` / 全亮度前景色）与考点 Callout |
| **#5** | P1 | 知识图谱掌握度着色 + 节点快捷行动 | ✅ 已批准（全套） | 节点按掌握度语义着色 + 图谱状态筛选（只看薄弱点）+ 节点卡片直达 `Practice` / `Ask` / 闪卡 |
| **#6** | P1 | 课程级错题本与高置信盲区视图 | ✅ 已批准（原生全套） | 宿主原生侧栏入口，汇总错题并置顶高置信度答错，支持回跳原处、一键变式重练与一键转闪卡 |
| **#7** | P1 | 期末高频资料导入增强 | ✅ 已批准（全套） | 共享文档管线支持 `.pptx` / `.docx` 本地转 Markdown + 扫描版 PDF 走 `vision` 槽位 OCR 兜底（确认后执行） |
| **#8** | P1 | 首页模式入口精简 | ✅ 已批准（定制） | 移除首页 `Intake`（迁至账户/Memory 设置）；剩余 4 模式合并为一个向上展开的菜单按钮，置于 Model 选择器右侧 |
| **#9** | P2 | 首页期末作战仪表盘 | ✅ 已批准（全套） | Project 支持设考试日期 + `MinimalHome` 升级为期末仪表盘 + 图谱模式展示轻量可折叠状态条 |
| **#10** | P2 | 收敛运维/调试信息 | ✅ 已批准（全套） | 默认隐藏实时费用/Token 跳动（设置可开启）+ 图谱物理调参折叠进二级“高级”区 |
| **#11** | P2 | 长会话内索引 + 半屏复习适配 | ✅ 已批准（全套） | 会话内轻量索引抽屉（大纲/错题/SideThread 锚点）+ `720–960px` 半屏布局与 `SideThread` 自动悬浮适配 |
| **#12** | P2 | 配色一致性与键盘焦点修复 | ⏭️ 已跳过 | 保持现状（不改动置信度色带、KYC 引导卡配色及全局 no-ring 规则） |
| **#13** | P2 | 考前冲刺模式 + 限时模拟小测 | ✅ 已批准（全套） | 增加“深度 / 考前速通（Exam Cram）”教学节奏切换 + 基于 `QuestionSet` 的限时模拟小测与交卷总评 |
| **#14** | P2 | FSRS 考试日期考前查漏队列 | ✅ 已批准（精简） | **仅做** FSRS 联动考试日期的“考前查漏”队列（**不做** Cheat Sheet 导出） |

---

## 二、模块依赖与推荐实施波次

```mermaid
flowchart LR
    W1["Wave 1 · P0 基础体验 (#1 #2 #3 #4 #8 #10)"]
    W2["Wave 2 · 资料与错题基座 (#7 #6)"]
    W3["Wave 3 · 图谱与考试状态联动 (#5 #9 #14)"]
    W4["Wave 4 · 深度复习与考前冲刺 (#11 #13)"]

    W1 --> W2
    W2 --> W3
    W3 --> W4
```

**关键数据联动关系**：
- `#6 错题本` 产出标准化的答题记录聚合读模型（正误、置信度、Hint 次数、归属节点/课程），直接供 `#5 知识图谱掌握度` 与 `#9 首页期末仪表盘` 复用。
- `#9 Project 考试日期` 作为课程级元数据，直接被 `#14 FSRS 考前查漏队列` 消费。
- `#13 限时模拟小测` 交卷后的错题自动汇入 `#6 错题本`，形成“刷题 → 盲区聚合 → 图谱标红 → 考前查漏”闭环。

---

## 三、逐项详细方案

### P0 · 基础体验与低摩擦上手

#### #1 首次启动体验优化（轻量方案）
- **目标**：降低首次模型配置门槛，弱化“实名认证”式文案误解，同时保持原有先建档后学习的强约束。
- **批准范围**：
  1. **单模型一键填三槽**：在首次配置引导（`SetupDialog`）中，当用户选定一个支持多模态/通用的模型时，提供“将此模型应用到全部槽位（strong / cheap / vision）”的一键快捷操作；仍保留展开微调三槽的入口。
  2. **文案温和化**：将 `components/verify/i18n.tsx` 中的“快速身份确认 / 需要完成身份确认 / Identity verification required”等银行 KYC 口吻，调整为更贴合学习的“学习画像 / 完善学习画像 / Complete your learner profile”等表述。
- **明确不做**：不解除 `SetupLock` / `ComposerLock` / 服务端 `403 intake_required` 拦截，不放行 `Ask` 免锁，不修改引导卡片的现有视觉配色。
- **涉及模块**：
  - `components/setup-dialog.tsx`
  - `components/verify/i18n.tsx`
  - `components/intake-lock.tsx`（仅文案引用核对）
- **验收标准**：
  - 首次配置时可一步填满三槽并完成保存；
  - 首次拦截卡片与锁定卡片文案不再出现“身份确认 / Identity verification”字样；
  - 未完成画像前仍按原有规则拦截会话发送。

---

#### #2 全站主界面与核心插件完整中文化（`en / zh`）
- **目标**：消除“设置中文后主界面仍全英文”的割裂体验。
- **批准范围**：
  1. 扩展 `components/app-locale.tsx` 架构，新增全站 UI 字典层（如 `components/i18n/`），覆盖：
     - 侧边栏（新建会话、筛选标签、搜索框、右键菜单、删除/移动确认框、账户菜单、活动区）；
     - 首页与草稿页（空状态、模式菜单、节点选择器、`Chains`、`Extract files…`、错误与状态提示）；
     - 会话页（顶栏标签、阶段分隔线、答题 Dock：`Check your understanding` / `Your thinking` / `Confidence` / `I don't know` / `Submit`、练习 Dock、`SideThread`、`TodoPanel`、`PlanApprovalCard`、`AnsweredCard`）。
  2. **Core Plugins 同步中文化**：通过宿主插件上下文暴露当前 locale（或语言变化订阅），同步完成 `plugins/flashcards`、`plugins/coding-questions`、`plugins/drawing-pad`、`plugins/rich-code-blocks` 的中/英双语文案。
- **涉及模块**：
  - `components/app-locale.tsx` 及新增宿主字符串表
  - `components/sidebar.tsx`、`components/home.tsx`、`components/minimal-home.tsx`、`components/new-session.tsx`、`components/chat.tsx`、`components/question-dock.tsx`、`components/practice-dock.tsx`、`components/answered-card.tsx`、`components/graph-view.tsx`、`components/chain-table.tsx`、`components/side-thread.tsx`、`components/notes-import.tsx` 等
  - `src/core/plugin-*.ts`（向插件透传当前语言）与 `plugins/*/src/`
- **验收标准**：
  - 切换 `Settings → General → Language` 在 `中文` 与 `English` 之间即时生效，无残留硬编码英文主干控件；
  - Flashcards 复习界面、牌组树、统计仪表盘和设置页均支持中/英切换。

---

#### #3 统一思考框（`Your thinking`）回车提交行为
- **目标**：消除 `QuestionDock` 与 `PracticeDock` 回车行为相反导致的误提交或操作卡顿。
- **批准范围**：
  - 将 `QuestionDock` 的 `Your thinking` 输入框行为对齐为与 `PracticeDock` 及普通聊天输入框一致：**`Enter` 提交，`Shift+Enter` 换行**（同时保留 `Ctrl/⌘+Enter` 提交与 IME `isComposing` 保护）。
  - 统一两个 Dock 左下角的快捷键提示文案（如 `↵ 提交 · ⇧↵ 换行` / `↵ submits · ⇧↵ newline`）。
  - 在 `QuestionDock` 中若尚未满足必填项（如单选题尚未选中选项且未选“我不知道”），按 `Enter` 不触发无效提交并给出清晰轻提示。
- **涉及模块**：
  - `components/question-dock.tsx`
  - `components/practice-dock.tsx`（保持一致并同步多语言提示）
  - 相关键盘/答题单元测试（`tests/`）
- **验收标准**：
  - 在 `QuestionDock` 与 `PracticeDock` 思考框内，`Shift+Enter` 均插入换行，`Enter` 均触发提交，中文输入法选词按回车不误发。

---

#### #4 默认阅读宽度调整与中文正文强调层次
- **目标**：解决宽屏长文阅读易串行、正文与底部 Dock 视线错位，以及中文加粗扫读辨识度不足的问题。
- **批准范围**：
  1. **默认阅读宽度**：将 `FACTORY_SETTINGS.appearance.transcriptMaxWidth` 由 `null`（Full）调整为 `54`（`54rem`，即 `864px`；已显式保存过设置的用户记录不受影响）。
  2. **顶栏快捷切宽屏**：在会话页 `TopBar` 增加一个轻量的宽窄切换按钮（图标 + Tooltip，支持快捷键），可在“当前阅读宽 / 全宽”之间一键临时或持久切换，方便查看宽表格或复杂推导。
  3. **中文正文强调与考点 Callout**：
     - 调整 `app/claude-style.css` 中 `.lh-prose :where(strong, b)` 为 `font-weight: 700` 与 `100%` 主前景色（`var(--lh-ink-strong)`，不再混入 7% 背景压暗），显著提升中文扫读锚点；
     - 为教学 Markdown 中的重点/易错提示（如 blockquote / callout 语法）提供克制的左竖线 + 微底色样式，与普通段落拉开视觉层级。
- **涉及模块**：
  - `src/core/settings.ts`（`FACTORY_SETTINGS.appearance.transcriptMaxWidth`）
  - `app/claude-style.css`、`app/globals.css`
  - `components/chat.tsx`（顶栏宽屏切换按钮）
  - `tests/` 中涉及默认设置快照的用例
- **验收标准**：
  - 新用户默认打开会话时正文居中限宽 `54rem`，视觉上与底部 Dock 对齐自然；
  - 顶栏按钮可一键在阅读宽与全宽之间切换；
  - 中文加粗与普通正文在 15px 微软雅黑 / Noto Sans SC 下对比度清晰可辨。

---

### P1 · 期末核心复习闭环

#### #5 知识图谱掌握度着色 + 节点卡片快捷行动
- **目标**：把知识图谱从静态“知识档案”升级为期末“考前作战热力图”与行动入口。
- **批准范围**：
  1. **节点掌握度状态模型**：基于会话测验结果（`AnsweredCard` 正误、置信度、Hint 使用）与 Flashcards 复习状态（如可用），在读侧推导每个命题节点的掌握度枚举：
     - `needs_attention`（高危/答错或高置信误判 → 低饱和警示红 `--lh-error`）
     - `unpracticed` / `shaky`（已学未测或待巩固 → 低饱和琥珀 `--lh-warning`）
     - `mastered`（近期正确且稳态 → 低饱和绿 `--lh-success`）
     - `neutral`（仅导入笔记未互动 → 默认 `--primary` / 中性色）
  2. **画布着色与状态筛选**：
     - 扩展 `CanvasNode` 与 `GraphCanvasRenderer` 支持按节点独立着色（并保留关闭热力着色回到统一单色的切换）；
     - 图谱顶部控制区新增状态筛选（全部 / 只看薄弱与错题 / 未练过 / 已掌握）。
  3. **节点卡片快捷行动**：在 `components/graph-view.tsx` 的节点详情卡片底部新增快捷操作栏：
     - **练这个（Practice）**：携带该节点上下文直接启动练习会话；
     - **讲透它（Ask / Teach）**：携带该节点上下文进入快速答疑或教学；
     - **闪卡**：若已有关联闪卡则跳转复习，否则打开该节点的闪卡生成流。
- **涉及模块**：
  - `src/core/graph.ts` / 新增掌握度聚合纯模块（`src/core/mastery.ts`）
  - `src/server/graph.ts`、`app/api/graph/route.ts`
  - `components/graph-canvas.ts`、`components/graph-view.tsx`
- **验收标准**：
  - 图谱节点能准确反映近期测验与错题状态，支持一键筛选“只看薄弱点”；
  - 点击任意节点后可一键携带节点发起 `Practice` 或 `Ask`，无需退回首页重新勾选 `ChainTable`。

---

#### #6 课程级错题本与高置信度盲区视图（宿主原生）
- **目标**：将分散在各历史会话中的答题记录沉淀为可复盘、可重练的期末核心资产。
- **批准范围**：
  1. **原生侧栏入口与专属视图**：在侧边栏（按当前 Project 隔离）增加“错题与盲区”入口，打开独立主区域视图。
  2. **智能归类与置顶**：
     - 扫描当前 Project 下所有会话的已答记录，收录：答错题、选择“我不知道”的题、使用多次 Hint 才通过的题；
     - 优先置顶**“高置信度答错（如置信度 ≥ 70% 却答错）”**标签，并展示原题干、我的作答、我的思考（`Your thinking`）、正确答案与解析、来源会话与关联图谱节点。
  3. **筛选与复盘闭环**：
     - 支持按文件夹、时间范围、类型（高置信盲区 / 普通错题 / 不会 / 已攻克）筛选；
     - 每条支持：**回跳原会话锚点**、**标记已掌握**；
     - 支持多选或单条：**一键开启变式重练（Practice，携带错题上下文与错误思路）**、**一键生成 FSRS 闪卡**（调用 Flashcards 插件接口或入口）。
- **涉及模块**：
  - 新增 `src/core/mistakes.ts`（纯聚合与盲区判定逻辑）
  - 新增 `src/server/mistakes.ts` 与 `app/api/mistakes/route.ts`
  - 新增 `app/mistakes/page.tsx` 及 `components/mistakes-view.tsx`
  - `components/sidebar.tsx`（入口导航）
- **验收标准**：
  - 同一 Project 下答错或高置信误判的题目自动出现在错题本中，且“高置信盲区”显著置顶；
  - 支持筛选、回跳原处、一键发起针对性变式 Practice 以及一键送入闪卡生成。

---

#### #7 期末高频资料导入增强（`.pptx` / `.docx` + 扫描版 PDF OCR 兜底）
- **目标**：打通高校期末最主流的三类资料：PPT 课件、Word 复习提纲、扫描版真题/手写 PDF。
- **批准范围**：
  1. **本地 `.pptx` / `.docx` 转 Markdown**：
     - 扩展 `lib/notes-import-limits.ts` 的支持扩展名列表（新增 `pptx`, `docx`）；
     - 在服务端共享文档转换层实现 `.pptx`（按页保留幻灯片序号、标题、正文与演讲者备注）与 `.docx`（保留标题层级、列表、表格）的纯本地无模型费用转换，统一复用于图谱导入、会话附件与 Flashcards 文件生成。
  2. **扫描版 PDF 走 `vision` 槽位 OCR 兜底**：
     - 当现有 PDF 文本提取检测到无文本层或极少文本的图片页时，不再直接丢弃或整体拒收；
     - 向用户返回待 OCR 页数统计与预估成本/确认提示，用户确认后按页渲染图片并调用已配置的 `vision` 槽位执行 OCR（指令要求准确还原公式为 LaTeX 与表格为 Markdown），支持进度显示与取消。
- **涉及模块**：
  - `lib/notes-import-limits.ts`
  - `src/server/plugin-documents.ts` 与 PDF/文档转换服务模块
  - `app/api/graph/import/route.ts`、`components/notes-import.tsx`
  - `plugins/flashcards`（复用宿主共享转换结果与 OCR 确认流）
- **验收标准**：
  - 可直接上传或拖拽 `.pptx` / `.docx` 到图谱导入、会话和闪卡生成，正确保留结构；
  - 上传扫描版 PDF 时触发明确的页数确认交互，确认后可通过 `vision` 槽位产出可用 Markdown 与公式。

---

#### #8 首页模式入口精简与位置统一（定制方案）
- **目标**：消除首页底部 5 按钮过长的问题，统一首页与 `/chat/new` 草稿页的底部控件布局。
- **批准范围**：
  1. **移除首页 `Intake`**：从首页底部模式选择中移除 `Intake`；将“更新学习画像 / 启动 Intake”入口收纳至左下角 `AccountMenu` 或 `Settings → Memory`。
  2. **合并为单个向上展开的选择器**：将首页剩余的 4 个模式（`Auto` / `Teach` / `Practice` / `Ask`）合并为一个紧凑的下拉按钮（复用 `components/new-session.tsx` 中 `ModeMenu` 的交互模式，改为点击后**向上展开**菜单，含每项简短说明与当前勾选态）。
  3. **位置统一**：将该模式选择器放置到 `StatsBar` 右侧、**Model 选择器的右边**（与草稿页主界面结构对齐），释放左侧空间。
- **明确不做**：不额外修改侧边栏的新建按钮数量或筛选栏结构。
- **涉及模块**：
  - `components/home.tsx`
  - `components/new-session.tsx`（抽离共享 `ModeMenu` 组件，支持 `preferredSide="up"`）
  - `components/stats-bar.tsx`（在 Model 选择器右侧提供模式槽位）
  - `components/account-menu.tsx` / `components/settings/memory-section.tsx`（承接 Intake 入口）
- **验收标准**：
  - 首页底部不再出现 5 个平铺模式按钮与 `Intake`；
  - Model 选择器右侧显示单个模式按钮，点击向上展开 `Auto / Teach / Practice / Ask` 菜单，切换后占位符与创建会话行为正确联动。

---

### P2 · 考前冲刺与空间打磨

#### #9 首页期末作战仪表盘（含 Project 考试日期）
- **目标**：让每次打开软件都能在 1 秒内看到“还剩几天、今天该刷什么、上次停在哪”。
- **批准范围**：
  1. **Project 考试日期元数据**：在 Project 设置弹窗（`components/project-dialogs.tsx`）增加可选“考试日期（`examDate`）”字段（及可选目标说明），持久化到项目存储。
  2. **聚合摘要 API**：汇总当前 Project 的：距离考试天数、今日到期 FSRS 闪卡数、错题本待攻克/高置信盲区数、最近一条活跃/待回复会话。
  3. **双首页形态呈现**：
     - **`MinimalHome`（关闭图谱渲染时）**：用结构清晰的居中期末仪表盘卡片替换原有的 5 行纯数字统计，各项均支持一键直达（去刷闪卡 / 去攻错题 / 继续上次复习）；
     - **`GraphView`（开启图谱渲染时）**：在画布上方或边角以**轻量可折叠状态条**展示关键数字与快捷跳转，默认不遮挡画布主体，可随时收起。
- **涉及模块**：
  - `src/core/contracts/projects.ts`、`src/store/projects.ts`、`components/project-dialogs.tsx`
  - 新增项目总览聚合读取（`src/server/projects.ts` / `app/api/projects/[id]/overview/route.ts`）
  - `components/minimal-home.tsx`、`components/graph-view.tsx`、`components/home.tsx`
- **验收标准**：
  - 为某门课设置考试日期后，首页准确显示倒计时、到期闪卡数、盲区数与一键续学按钮；
  - 图谱模式下状态条可自由展开/折叠，不影响拖拽缩放和 Electron 窗口拖动区（`lh-no-drag`）。

---

#### #10 收敛运维/调试信息
- **目标**：降低学习过程中的“费用/上下文焦虑”和无关参数干扰，同时为进阶用户保留完整可观测性。
- **批准范围**：
  1. **全局设置开关**：在 `Settings → Appearance`（或 Advanced）新增 `showTelemetry`（“显示用量与调试指标”，默认 `false`）。
  2. **底部栏与费用收敛**：
     - 默认关闭时，`StatsBar` 左侧隐藏实时跳动的 `contextTokens / limit · $cost`，图谱右上角默认隐藏 `$0.xx` 图谱费用；
     - 保留极克制的兜底方式：开启设置即可恢复原有常驻展示，且上下文接近压缩阈值（如 ≥85%）时仍会弹出轻量提醒，避免静默触发压缩造成意外。
  3. **图谱物理调参折叠**：`GraphSettingsControl` 默认只展示学习相关的基础显示控制（节点大小、标签字号、标签缩放阈值、聚类标签、掌握度着色开关），将力导向物理参数（`Central pull / Cluster pull / Friction / Depth anchor / Base ring radius` 等）收进默认折叠的“高级物理调参”二级区域。
- **涉及模块**：
  - `src/core/settings.ts`、`components/settings/appearance-section.tsx`
  - `components/stats-bar.tsx`、`components/graph-view.tsx`、`components/minimal-home.tsx`
- **验收标准**：
  - 默认状态下底部栏与图谱界面清爽无实时费用跳动，图谱设置面板高度大幅缩减；
  - 开启高级开关后，所有原有 Token/费用弹窗与物理滑条功能完好无损。

---

#### #11 长会话内索引 + 半屏复习布局适配
- **目标**：解决 40+ 轮复习长对话回查困难，以及 Windows 50/50 左右分屏（左课件 PDF、右 Lumen Study）时的布局挤压问题。
- **批准范围**：
  1. **会话内轻量索引抽屉**：
     - 在会话页 `TopBar` 增加“本节索引”按钮（支持快捷键），展开轻量抽屉；
     - 分为三组锚点：**大纲节点（Plan）**、**测验与错题（标注对/错与置信度）**、**侧边追问（SideThread）**；
     - 点击任意条目平滑滚动并高亮定位到对应消息（复用 `SessionMessageNavigation` 锚点高亮机制）。
  2. **半屏宽度（`720px–960px`）专项适配**：
     - 顶栏按钮与芯片紧凑排布，避免截断会话标题；
     - 答题卡内联附图增加合理最大高度与一键展开，防止把选项与输入框顶出视口；
     - 当主列宽度不足（如 `< 960px`）时，`SideThread` 自动优先采用悬浮浮层/底部抽屉呈现，避免停靠分栏把正文压缩到不可读。
- **涉及模块**：
  - 新增 `components/session-outline.tsx`
  - `components/chat.tsx`、`components/side-thread.tsx`、`components/question-attachments.tsx`
- **验收标准**：
  - 在 50 轮以上的长会话中可通过索引抽屉 1 秒跳到指定错题、大纲节点或侧边追问；
  - 在 `800px` 宽度的半屏窗口下，正文、答题卡、附图与侧边追问均无横向溢出或严重垂直挤压。

---

#### #13 考前冲刺模式（Exam Cram）+ 限时模拟小测
- **目标**：在考前最后 24–72 小时提供高密度应试复习与贴近考场的模拟自测体验。
- **批准范围**：
  1. **教学/练习节奏档位（深度理解 / 考前速通 Exam Cram）**：
     - 在新建会话或会话设置中提供轻量节奏切换（默认“深度理解”，可切换“考前速通”）；
     - 切换为“考前速通”后注入对应的教学策略指令：大幅压缩 Probe 摸底回合、优先给出高频考点框架 + 核心结论公式 + 标准题型套路与易错陷阱，随后直接切入高频卡点题检验。
  2. **限时模拟小测（Timed Mock）**：
     - 基于现有 `QuestionSet` 题组机制扩展“模拟小测”模式：支持发起 5–10 题连续测验并附带可选倒计时器；
     - 作答期间隐藏逐题剧透解析，允许题间自由跳转与标记存疑题；
     - 交卷（或倒计时结束）后统一批改，渲染**模拟考总评卡**（总分、耗时、高置信错题提醒、薄弱知识点汇总），错题自动纳入 `#6 错题本`，支持一键针对错题开练。
- **涉及模块**：
  - 会话配置与提示词拼装（`src/core/contracts/chat.ts`、`src/server/role-engine.ts`、prompt segments）
  - `components/question-set.ts`、`components/question-set-nav.tsx`、`components/question-dock.tsx`、`components/answered-set.tsx`、`components/chat.tsx`
- **验收标准**：
  - 开启“考前速通”后，教师明显缩短摸底并直奔考点框架与高频例题；
  - 模拟小测支持倒计时、连刷跳题、交卷统一评分复盘，且错题准确同步至错题本。

---

#### #14 FSRS 考试日期“考前查漏”队列（精简方案）
- **目标**：解决 FSRS-6 长期排期与短期期末考日期冲突的问题。
- **批准范围**：
  - Flashcards 核心插件读取当前 Project 的 `examDate`（来自 `#9`）；
  - 在牌组库顶部新增“考前查漏（Cram before exam）”快捷复习入口（当设置了考试日期或用户手动开启时展示）；
  - 查漏队列排序策略：优先抽取**低稳定性（Stability 最低）**、**近期评过 Again/Hard**、以及**下次到期日落在考试日期之后但尚未稳固的卡片**；
  - 启动前允许选择“不改 FSRS 排期（仅练习）”或“正常计入复习记录”。
- **明确不做**：不做按课程/文件夹导出考前 Cheat Sheet（Markdown/打印复习单）。
- **涉及模块**：
  - `src/core/plugin-view-context.ts` / 插件宿主读取接口（向插件暴露当前 Project 的 `examDate`）
  - `plugins/flashcards/src/scheduler.cjs`、`plugins/flashcards/src/practice-queue.js`、`plugins/flashcards/src/main.js`
- **验收标准**：
  - 设置课程考试日期后，Flashcards 出现“考前查漏”队列，能按风险/低稳定性筛选卡片，且支持选择是否影响原有 FSRS 排期。

---

## 四、明确不纳入 / 暂缓项（Out of Scope）

以下内容在逐条审定中已明确跳过或裁剪，后续开发请勿擅自引入：

1. **#1 首次启动硬锁放行**：不取消首次必做画像的硬锁机制，不单独放行 `Ask` 免锁。
2. **#12 配色一致性与焦点环改动**：保留现有置信度条色阶（`components/confidence-rail.tsx`）、引导卡黑白 KYC 风格（`components/intake-lock.tsx`）以及全局 no-ring 规则（`app/globals.css`）。
3. **#14 考前 Cheat Sheet 导出**：不做跨会话/跨文件夹的考前速览单生成与导出。

---

## 五、执行追踪清单

- [ ] **Wave 1 · P0 基础与界面收口**
  - [ ] #1 单模型一键填三槽 + “学习画像”温和文案
  - [ ] #2 全站主界面 + Core Plugins 中/英双语化
  - [ ] #3 `QuestionDock` & `PracticeDock` 思考框统一 `Enter` 提交 / `Shift+Enter` 换行
  - [ ] #4 默认阅读宽 `54rem` + 顶栏宽屏切换 + 中文 `strong`（700）与考点 Callout
  - [ ] #8 首页移除 `Intake` + 4 模式合并为 Model 右侧向上展开选择器
  - [ ] #10 默认隐藏实时费用/Token 跳动（设置可开）+ 折叠图谱物理引擎调参
- [ ] **Wave 2 · 资料导入与错题数据基座**
  - [ ] #7 `.pptx` / `.docx` 本地转 Markdown + 扫描 PDF `vision` OCR 兜底
  - [ ] #6 宿主原生课程级错题本与高置信盲区视图（含一键变式重练 & 转闪卡）
- [ ] **Wave 3 · 图谱热力与考试倒计时联动**
  - [ ] #5 知识图谱节点掌握度着色 + 状态筛选 + 节点卡片直达 `Practice / Ask / 闪卡`
  - [ ] #9 Project 考试日期 + `MinimalHome` 期末仪表盘 + 图谱轻量可折叠状态条
  - [ ] #14 Flashcards 联动考试日期的“考前查漏”队列
- [ ] **Wave 4 · 深度复习与考前冲刺**
  - [ ] #11 会话内索引抽屉 + `720–960px` 半屏复习与 `SideThread` 自动悬浮适配
  - [ ] #13 “深度 / 考前速通”教学节奏档位 + 基于 `QuestionSet` 的限时模拟小测与总评
