# 桌面构建与发布

本文面向项目维护者。如需安装与日常使用，请先阅读[上手指南](getting-started.md)。

[English version](desktop-release.en.md)

## 平台与前置条件

| 平台 | 是否随 Release 发布 | 安装包格式 | 应用内更新 |
| --- | --- | --- | --- |
| Windows, x64 | 是，在 `windows-2025` 上构建 | 未签名的向导式 NSIS 安装程序（可选「仅为当前用户安装」（默认）或「为所有用户安装」，并可选择安装目录） | NSIS |
| macOS, Apple Silicon | 否：可在 `macos-26` 上手动演练构建，或在本地构建 | 未签名的 DMG + ZIP | 未签名构建不支持 |
| Linux, x64 | 否：可在 `ubuntu-24.04` 上手动演练构建，或在本地构建 | AppImage + `.deb` | 尚未发布 Linux 更新源，暂不支持 |

Lumen Study 目前**仅公开发布 Windows 安装包**。由于本项目没有自己的 Apple 代码签名凭据，macOS 和 Linux 安装包仅作为演练产物或本地构建存在，不作为正式 Release 下载提供。

Windows 可能会弹出 SmartScreen 或「未知发布者」警告。Linux 端以 AppImage 为主要分发格式；`.deb` 更新可能需要管理员密码。两者共用同一套下载/重启提示横幅。构建目标与签名配置定义在 [`electron-builder.yml`](../electron-builder.yml)；CI 与发布流程均使用 **Node 26**。

macOS 图标编译需要 **macOS 26+ 与 Xcode 26+** 以处理 `build/icon.icon`。`actool` 会生成 `Assets.car`；`after-pack.cjs` 会还原完整分辨率的兜底 `.icns` 文件。Windows 与 Linux 使用由 `scripts/make-icons.mjs` 生成的扁平风格图标。Linux 桌面入口标识为 `lumen-study.desktop`。

自定义应用栏在所有平台上均保持启用。macOS 使用左侧红黄绿窗口按钮与系统菜单栏；Windows 和 Linux 在右侧使用原生 Window Controls Overlay（窗口控制覆盖层），并可通过按 Alt 键呼出原生菜单。

## 构建流程

必须**在各自的目标操作系统上**执行构建。Next.js 会按当前构建机架构追踪原生二进制文件，因此 macOS 上产出的 standalone 目录不能作为 Windows 或 Linux 的运行产物。

1. `npm ci`
2. `npm run plugins:setup` — 安装 `plugins/` 下各插件自己的依赖并生成插件 API 类型；`npm run build` 构建核心插件时要用到，全新检出后必须先运行。
3. 在 Electron 内置的 Node 环境中运行原生渲染器与浏览器服务测试：
   ```sh
   ELECTRON_RUN_AS_NODE=1 NODE_ENV=test npx electron --import tsx --test tests/pdf-native-render.test.ts tests/pdf-ops.test.ts tests/svg-native-render.test.ts tests/browser-service.test.ts
   ```
   上述环境变量前缀语法适用于 POSIX Shell；CI 在所有操作系统上均使用 Bash 执行。在 PowerShell 中请改用下面的写法，最后一行会清除这两个变量，以免影响后续步骤：
   ```powershell
   $env:ELECTRON_RUN_AS_NODE = '1'; $env:NODE_ENV = 'test'
   npx electron --import tsx --test tests/pdf-native-render.test.ts tests/pdf-ops.test.ts tests/svg-native-render.test.ts tests/browser-service.test.ts
   Remove-Item Env:ELECTRON_RUN_AS_NODE, Env:NODE_ENV
   ```
4. `npm run build`
5. `node scripts/smoke-provider-runtime.mjs` — 检查**裁剪（curation）前的原始追踪产物**，覆盖原生提供方初始化与 fixture 载荷（不涉及真实登录或模型生成）。
6. `node scripts/build-server.mjs` — 复制静态资源、校验提示词资源、拦截已知的数据/凭据泄漏以及指向目标已丢失的外部模块链接、将指向嵌套 `node_modules` 的外部模块链接转为包含其相邻依赖包的真实副本，并仅移除 standalone 根目录下的旧安装包与开发用 Electron。
7. `node scripts/smoke-server.mjs --electron` — 在 Electron 内置的 Node 下检查渲染器/演示助手依赖、模型提供方、gzip 背压以及独立 standalone HTTP 启动。
8. 根据下文对应的本地或发布策略，使用 Electron Builder 打包。

桌面外壳与更新器打包在 `app.asar` 中；服务端与原生渲染器以解包形式放在 `extraResources` 里。Pi、PDF、canvas、resvg 与 Photon 的动态资源在 [`next.config.ts`](../next.config.ts) 中显式声明追踪。追踪排除规则务必保持精确、范围收窄：宽泛的 `dist/**` 或 `data/**` 规则可能误删依赖资源。裁剪阶段的校验守卫不能替代对改动后打包产物的人工检查。

发布工作流还会在宿主机 Node 与打包后的 Electron 环境中，对**已打包**产物中的提供方进行校验，并使用应用自带的 Electron 运行演示助手冒烟检查（Linux 下通过 Xvfb 运行）。仅验证 HTTP 启动或模型目录输出无法覆盖这些延迟加载路径。

`smoke-image-runtime.mjs` 用于单独检查 standalone 产物中 Photon 进程内及 Worker 路径的合成图像缩放能力，支持 `--standalone <dir>` 和 `--runtime <binary>` 参数；该脚本**目前尚未接入 CI 或发布工作流**。

### 本地打包

`npm run desktop:dist` 是从上游 LearnHarness 沿用的本地**已签名 macOS** 构建路径，依赖登录钥匙串中的 Developer ID 证书、`LH_NOTARY` 钥匙串配置文件与 Xcode `DEVELOPER_DIR`，并且 `package.json` 中写的是上游的 Apple 团队 ID。本项目没有这些凭据，目前请使用下面的 `desktop:dist:local`；日后有了自己的凭据，需要先换成自己的团队 ID。该命令会清空 `dist` 与 `.next/standalone`，随后依次执行构建、原始提供方追踪检查、产物裁剪、在**宿主机 Node** 下运行服务端冒烟测试以及打包。该命令本身不会运行 Electron-Node/打包后门禁检查，也不会执行 tag 上传流程。

`npm run desktop:dist:local` 是面向没有维护者 Apple 凭据或完整版 Xcode（仅需 Command Line Tools）机器的**未签名 macOS** 构建路径。它会执行相同的构建、追踪检查、裁剪和服务端冒烟测试，随后使用 [`electron-builder.local.cjs`](../electron-builder.local.cjs) 打包：采用临时签名（ad-hoc signature）、关闭 Hardened Runtime 与公证（notarization）、使用扁平化的 `build/icon.icns` 替代 `build/icon.icon`、仅产出 DMG，且不包含更新源。请使用 Node 26 执行：

```sh
PATH=/opt/homebrew/bin:$PATH npm run desktop:dist:local   # → dist/Lumen Study-<v>-arm64.dmg, dist/mac-arm64/Lumen Study.app
```

由于应用未经过公证，macOS 会在首次启动下载下来的副本时加以拦截；本地直接构建的副本通常可以正常打开。如果 Gatekeeper 仍阻止启动，请运行 `xattr -dr com.apple.quarantine /Applications/Lumen Study.app`。本地构建不会自动更新。

在 Windows 或 Linux 上，先在对应操作系统中完成上述第 1–7 步，然后执行：

```sh
npx electron-builder --win --x64 --publish never    # Windows
npx electron-builder --linux --x64 --publish never # Linux
```

在 Windows 上，`npm run desktop:release:win`（需要 PowerShell 7，脚本见 [`scripts/release-win.ps1`](../scripts/release-win.ps1)）会一次性完成构建、裁剪并开启更新源进行打包，最终在 `dist/` 中生成安装程序、其 blockmap 文件以及 `latest.yml`。该命令不会执行上传，是下文 tag 发布流程的本地替代方案：将这三个文件手动上传至标记为 `v<version>` 的 Release 即可完成发布。

## CI 与发布模式

[CI](../.github/workflows/ci.yml) 会在 Ubuntu 上运行类型检查、测试与 Lint，并在 macOS、Windows 和 Linux 上执行 standalone 与原生能力检查。其中 `macos-15` 任务不会编译发布用图标。

[Desktop release](../.github/workflows/release.yml) 工作流包含三种运行模式：

- **手动触发，不勾选 `publish`（演练）：** 为 Windows、macOS 和 Linux 构建未签名的演练安装包，作为工作流产物（artifacts）保留 7 天。不依赖任何密钥，也不会创建或发布 Release。macOS 签名与公证均处于关闭状态；这些产物并非正式发布用的安装程序。
- **从 `main` 手动触发，勾选 `publish`（直接发布）：** 以本次运行所在的提交发布 `v<package.json version>`，仅限 Windows。先执行门禁检查，再由草稿任务在该提交上创建（或复用）该版本的草稿，Windows 任务向其上传产物，校验任务核对草稿，最后由 **publish** 任务将其发布为最新 Release；发布时会在该提交上创建 tag。如果不是从 `main` 触发，或者该版本的 tag 或已发布的 Release 已经存在，运行会在构建之前停止，因此请先提升 `package.json` 中的版本号。可选参数：`title`（默认 `LumenStudy <version>`）和 `notes`（默认使用 GitHub 根据上次发布以来合并的 PR 生成的说明）。Actions 表单里的 notes 只有一行；说明较长时，请使用 `gh workflow run release.yml --ref main -f publish=true -f notes="$(cat notes.md)"`。
- **推送匹配的 `v<package.json version>` tag：** 依次执行门禁检查、单一草稿准备任务、Windows 打包与上传任务，以及只读的草稿校验。此模式不会为 macOS 或 Linux 执行构建。如果已存在已发布或匹配不唯一的 Release，准备阶段会直接失败；同一 ref 的并发运行会串行排队，而非取消正在进行的上传。**由 tag 触发的运行永远不会发布草稿。**

### 草稿校验

[`scripts/verify-release.ts`](../scripts/verify-release.ts) 会在 Windows 打包任务完成后运行，tag 发布和直接发布都会执行。它要求能唯一匹配到一个 tag 为 `v<version>` 或纯 `<version>` 的草稿 Release；若匹配数为 0、超过 1 个，或匹配到已发布的 Release，均会校验失败。匹配到纯版本号时会发出警告，因为后续运行可能会把产物分散到不同的 tag 下。

草稿中必须包含**恰好 3 个已上传且非空的资产文件**（以下为 GitHub 资产文件名；打包器会将产品名中的空格替换为 `-`）：

| 资产文件 | 用途 |
| --- | --- |
| `Lumen-Study-<v>-x64-setup.exe` | Windows 安装/更新程序 |
| `Lumen-Study-<v>-x64-setup.exe.blockmap` | 差分更新映射表 |
| `latest.yml` | 更新源清单 |

更新源清单中的版本号、引用资产、纯文件名、文件大小以及旧版 path/hash 字段必须与已上传的安装程序一致。缺失文件、残留多余资产（例如混入 macOS 或 Linux 文件）、路径穿越/URL 异常或打包器命名漂移都会导致校验失败。校验脚本不会下载安装包并重算哈希，而是核对草稿元数据与下载下来的更新源清单。

校验任务需要 `contents: write` 权限才能列出私有草稿，但实际仅执行只读的 GET 请求。其令牌仅暴露给列出 Release 与下载更新源清单的步骤，不会暴露给依赖安装或离线校验步骤。

### 密钥与凭据

发布工作流不需要配置任何仓库级 Secrets。草稿上传所需的受限 `GH_TOKEN` 由内置的 `GITHUB_TOKEN` 提供，且只有发布用的打包步骤会拿到它；草稿任务与 publish 任务通过 `actions/github-script` 使用同一个内置令牌。切勿将密钥、证书、密码或包含环境机密的文件提交到仓库。

## 发布操作手册

如需从 `main` 一次完成发布：提升版本号（即第 2 步，但不推送 tag）并合并，然后从 `main` 启动 **Desktop release** 并勾选 `publish`（Actions → Desktop release → Run workflow，或执行 `gh workflow run release.yml --repo Harukili0321/lumen-study --ref main -f publish=true -f title="…"`）。运行结束后，按第 5 步确认公开的安装程序与更新源清单。如果在草稿创建之后失败，修复原因后重新运行即可，下一次运行会复用该草稿。以下步骤适用于 tag 发布，由仓库负责人手动发布草稿。

1. 确定本次发布的范围与版本号，完成相关门禁检查和人工功能验收。如有需要，可先通过手动触发构建演练安装包。
2. 更新 `package.json` 与锁文件中的版本号，确认 `main` 分支上的目标源码无误，然后推送经授权的对应 tag。
3. 等待 **Package (windows-x64)** 与 **Verify draft release** 任务完成。检查唯一草稿的 tag、发布说明、3 个资产文件及更新源清单。若出现失败，先定位原因再重试。重新上传会覆盖同名资产，但残留的多余资产仍会导致校验失败。删除资产或 Release 属于变更操作，而非校验操作。
4. 若需要编辑草稿元数据，**每次元数据 PATCH 请求都必须带上规范的 `tag_name: "v<version>"`**，即便只是修改标题或正文也不例外；此前遗漏该字段曾导致 tag 被重置。修改后需重新核对 tag、草稿状态和资产列表。修正 tag 不构成删除并重建 Release 的授权。
5. 仓库负责人按需检查打包产物，并显式手动发布完整的草稿。发布后确认公开的安装程序与更新源清单可用；使用旧版已安装应用验证真实的更新路径。

涉及桌面外壳、原生模块、打包/更新器或 Electron 本身的改动，应做有针对性的平台回归检查：安装与启动、窗口控制/拖拽/缩放、首次配置与恢复会话、PDF/SVG 渲染以及演示助手。基于 fixture 的自动门禁无法证明真实账号功能或课程质量；在没有具体风险的情况下，也无需重复已经验收通过的功能测试。

## 应用更新

打包后的应用默认在启动时以及每 24 小时检查一次更新，自动下载，并在退出应用或点击「重启」时安装。在 **设置 → 通用** 中可查看更新说明、手动检查更新、查看当前状态以及开关「自动更新」。关闭自动检查不会取消正在进行的下载或已就绪待安装的更新；手动检查同样会自动下载可用更新。开发构建会禁用更新器。更新相关错误写入 `userData/logs/main.log`；`LH_UPDATE_FEED` 是仅供测试使用的通用更新源覆盖环境变量。

相关源码：[`electron/main.cjs`](../electron/main.cjs)、[`preload.cjs`](../electron/preload.cjs)、[`update-settings.tsx`](../components/settings/update-settings.tsx)。
