Lumen Study 1.1.1 Beta — Windows (x64)

### 下载与安装
- 已经装了 1.1.0 的，应用会自动更新到 1.1.1，也可以在「设置 → 通用」里手动检查。
- 新安装：下载 `Lumen-Study-1.1.1-x64-setup.exe` 运行，选择安装目录即可。安装包没有代码签名，Windows SmartScreen 提示时点「更多信息 → 仍要运行」。

### 新功能
- **测试 API 密钥**：API 密钥页的每个密钥旁都有「测试」按钮，会向该服务商发一次很小的真实请求（最多 16 个 token），马上知道密钥能不能用；出错时直接显示服务商给的原因。自定义端点也能测。
- **选择计费方式**：Claude 或 OpenAI 同时有 API 密钥和订阅时，可以在设置里分别选择用哪一个运行它们的模型，默认用 API 密钥。之前选用 ChatGPT 的，OpenAI 会自动设为订阅。
- **OpenAI 速度档**：支持的 OpenAI 模型可以选 Standard / Fast / Ultrafast 三档速度，Ultrafast 只在部分模型上提供。订阅默认不使用 fast mode，需要时在设置里打开「订阅也允许 fast mode」。
- **fast mode 按实际价格显示费用**：开了 fast mode 的请求按官网的加价倍数计算费用，不再按标准价显示；模型菜单里写明了倍数。

### 改进
- **Auto 模式切换更顺**：在摸底、讲解、练习和答疑之间切换时，工具列表保持不变。用 Claude Code 或 Antigravity 命令行时，切换模式后可以接着用同一个进程，不用重新启动，提示缓存也不会因此失效。
- **Antigravity 不再无故重启**：应用的提醒随工具结果一起送达，不再为了发提醒重开命令行进程。
- **进行中的状态更清楚**：工具已经返回、模型还没开始输出时，标题显示「思考中」和计时，不再停在上一个工具上，看起来像卡住了。

### 其他
- 项目链接改到新的 GitHub 账号 Harukili0321。

遇到问题或有建议，欢迎到 [GitHub Issues](https://github.com/Harukili0321/lumen-study/issues) 反馈。
