Lumen Study 1.1.0 Beta — Windows (x64)

这是 Lumen Study 第一个面向公众的测试版。

Lumen Study 是一个帮你真正学懂复杂知识的桌面 AI 应用：先摸清你已经懂什么，再一步一步教到你想懂的地方。使用你自己的模型密钥、订阅或本机命令行工具，应用本身免费，学习数据都留在你的电脑上。

### 下载与安装
- 下载 `Lumen-Study-1.1.0-x64-setup.exe` 运行，选择安装目录即可。安装包没有代码签名，Windows SmartScreen 提示时点「更多信息 → 仍要运行」。
- 装好后选择模型，用一句话说出想弄懂的主题就能开课。
- 之后的新版本会在应用内自动更新，也可以在「设置 → 通用」里手动检查。
- 目前只提供 Windows 安装包；macOS 和 Linux 可以[从源码构建](https://github.com/Harukili0321/lumen-study/blob/main/docs/desktop-release.md)。

### 主要功能
- **先摸底，再教学**：开讲前先探明你的理解边界，生成从起点到目标的学习路径，讲解中发现理解有偏差就实时调整。每一步先让你预测，再讲解、再检验。
- **Auto 模式**：老师按需要在摸底、讲解、练习和答疑之间切换；只想问个问题时，也可以直接用提问模式发文字、图片或 PDF。
- **变式练习**：无提示的变式题，训练你在没有明示知识点时主动调用思路。
- **知识图谱**：学过的内容沉淀为命题和推理链，按实际作答标出掌握程度；后续教学和练习都从图谱接着来。
- **导入资料**：支持 PDF、照片、个人笔记、Word 和 PowerPoint，扫描版 PDF 可以用图像模型识别。
- **备考**：
  - 为项目设置考试日期和目标后，首页显示备考概览：剩余天数、未攻克的错题和盲区、图谱薄弱点，每项都能一键处理。
  - 错题本自动收录答错和靠提示才做对的题，「高把握却答错」的高置信盲区置顶。
  - 限时模拟小测：5–10 题，可以限时，交卷后统一批改，成绩卡列出薄弱知识点。
  - 「深度理解 / 考前速通」节奏一键切换。
  - 闪卡「考前查漏」（Beta）：按考试日期挑出还不稳、最近答错和考前会忘的卡片。
- **多种模型接入**：各家 API 密钥，ChatGPT、GitHub Copilot、Grok 订阅登录，本机 Claude Code 和 Antigravity 命令行，从 OpenCode 一键导入密钥，以及任意 OpenAI 兼容端点（含本地模型）。
- **内置插件**：闪卡、编程题、画板、富代码块，可在设置里按需开启。
- **中英双语界面**，默认跟随系统语言。

完整介绍见 [README](https://github.com/Harukili0321/lumen-study#readme)。

### 测试版说明
- 功能和界面还会继续调整。遇到问题或有建议，欢迎到 [GitHub Issues](https://github.com/Harukili0321/lumen-study/issues) 反馈。
- 学习数据保存在 `%APPDATA%\Lumen Study`，都是可以直接打开查看的普通文件。

### 与 LearnHarness 的关系
Lumen Study 是 [LearnHarness](https://github.com/amosblomqvist/learnharness)（Amos Blomqvist）的修改版，按 GNU AGPL-3.0 发布。
- 与 LearnHarness 分开安装，可以并存。
- 如果这台电脑上已经有 LearnHarness 的数据，第一次启动时会复制一份过来；LearnHarness 自己的数据不会被改动。
