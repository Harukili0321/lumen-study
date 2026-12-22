Lumen Study 1.2.4 Beta — Windows (x64)

### 下载与安装
- 已经装了 1.2.3 的，应用会自动更新到 1.2.4，也可以在「设置 → 通用」里手动检查。
- 新安装：下载 `Lumen-Study-1.2.4-x64-setup.exe` 运行，选择安装目录即可。安装包没有代码签名，Windows SmartScreen 提示时点「更多信息 → 仍要运行」。

### 新增
- **看得出是在思考还是断网了**：使用 Claude Code 时，如果 30 秒没有收到新内容，或者 Claude Code 正在重试，进行中的状态行会直接说明，例如「连接中断，正在重试（3/10）」，不再一直显示「思考中」。恢复后提示自动消失。

### 修复
- **连接卡住后，Claude Code 自己重试成功了，应用却仍然报错**：以前会提示 `claude CLI called a tool from a response it did not stream` 或 `claude CLI finished without streaming its response`，只能手动点「重试」。现在会直接接上重试得到的回复。等待 Claude Code 判定超时仍需要大约 3 分钟。

遇到问题或有建议，欢迎到 [GitHub Issues](https://github.com/Harukili0321/lumen-study/issues) 反馈。
