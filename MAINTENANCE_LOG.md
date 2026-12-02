# Antigravity Hans — Maintenance Log

All notable maintenance updates, overlay adjustments, and version bumps for `antigravity-hans` are documented in this file in reverse chronological order per `AGENTS.md`.

---

## [v0.7.16] - 2026-12-02 00:26

### Summary
- **修复聊天回复正文内的英文词汇（如 `Release`）被误译为界面按钮文案（如 `松开`）的问题**：
  1. 实机检查运行中的 Antigravity 对话 DOM 后确认，智能体回复外层容器已从旧版 `[aria-label="Agent response"]` 调整为 `[data-testid="agent-response"]` 与 `[data-testid="planner-response-text"]`，导致旧版 `shouldSkip()` 未命中智能体回复区域；回复在流式输出逐词 `<span>` 或独立文内元素中出现 `Release`、`Default`、`Context` 等短词时，会被汉化词表直接替换。
  2. 在 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js) 的 `shouldSkipSubtree()` 与 `shouldSkip()` 中补全 `[data-testid="agent-response"]`、`[data-testid="planner-response-text"]` 及回复正文 `.select-text` 区域（同时兼容文内文件引用按钮与用户消息 `[data-testid="user-message-content"]` / `[data-testid="user-message-bubble"]`），并继续保留思考/工作耗时折叠按钮（`thinking-collapsible-trigger` / `worked-for-collapsible`）与操作卡片的汉化，注入指纹升至 `app-2.36.0-20261202-r1`。
- **版本升级 (`0.7.15 -> 0.7.16`) 与打包**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.16.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 更新 `shouldSkipSubtree()` 与 `shouldSkip()` 识别 `[data-testid="agent-response"]`、`[data-testid="planner-response-text"]`、`.select-text` 及用户消息气泡容器，指纹升至 `app-2.36.0-20261202-r1`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.15` 升至 `0.7.16`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言至 `0.7.16`，新增智能体回复正文/流式分词/文内文件按钮/用户消息防误译与折叠按钮保留汉化单元测试（共 20 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.16.zip` — 生成并校验 `v0.7.16` 分发包（10 个文件，181,507 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.16` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `20 pass; 0 fail`（涵盖 `agent-response` / `planner-response-text` / `.select-text` / `user-input-step` 跳过及 `thinking-collapsible-trigger` / `worked-for-collapsible` 汉化保留验证）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.16.zip | v0.7.16 | files=10 | size=181507 | sha256=1abaa7f5135e208554db2bb1dc941a184a7f7b3874045fd0e64f0af0dddd4d97`。
- 未在本机实测项：未直接覆盖外部本地已安装插件目录去做真机流式输出热重启复测。

---

## [v0.7.15] - 2026-12-01 08:46

### Summary
- **补全模型选择菜单底部的套餐升级按钮与受限模型提示汉化**：
  1. 在 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js) 的 `phrases` 与 `dynamicPatterns` 中新增 `Upgrade to AI Ultra`（`升级到 AI Ultra`）、`Upgrade to Google AI Ultra`、`Upgrade to AI Pro`、`Upgrade to Google AI Pro`、`Upgrade to AI Plus`、`Upgrade to Google AI Plus` 及通用 `Upgrade to <AI/Gemini 套餐>` 规则，并补齐关联控件文案 `Upgrade for access`（`升级以获取权限`）、`Not available on your plan`（`当前套餐暂不支持`）、`(opens in your browser)` / `, not available, opens in your browser`、`Free Tier`（`免费版`）、`Free Plan`（`免费套餐`）。
  2. 在 `antigravityContainerSelector` 中显式纳入 `[data-testid="model-selector-panel"]`，注入指纹升至 `app-2.36.0-20261201-r1`。
- **版本升级 (`0.7.14 -> 0.7.15`) 与打包**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.15.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 新增 `Upgrade to AI Ultra` 等 12 条套餐/浏览器提示静态词条、1 条动态 `Upgrade to <plan>` 规则及 `[data-testid="model-selector-panel"]` 容器选择器，指纹升至 `app-2.36.0-20261201-r1`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.14` 升至 `0.7.15`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言至 `0.7.15`，新增模型选择菜单套餐升级底部栏与受限模型提示单元测试（共 19 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.15.zip` — 生成并校验 `v0.7.15` 分发包（10 个文件，181,376 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.15` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `19 pass; 0 fail`（含新增的模型菜单套餐升级按钮及受限模型提示汉化验证）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.15.zip | v0.7.15 | files=10 | size=181376 | sha256=69202fd429cbab94cc7ae1f794fc67e28d4b3307a09451ec7467b1c5129039fa`。
- 未在本机实测项：未直接覆盖外部本地已安装插件目录去做真机下拉菜单截图复测。

---

## [v0.7.14] - 2026-11-30 22:50

### Summary
- **修复「开始前还有最后一件事…」弹窗中两段说明未汉化的问题**：
  1. 实机定位 `post-onboarding-terms-body` 渲染组件后确认，“为你量身优化”与“一切由你掌控”下方的两段英文说明被 React 按 `productName`（`Antigravity`）拆分为多个文本节点（分别为 `[前缀, "Antigravity", " says."]` 与 `["Antigravity", "’s agents are powerful ..."]`），导致此前仅配置在 `phrases` 整句词条中的规则无法命中。
  2. 在 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js) 的 `composedSentences` 中新增这两段拆分子节点的组合句汉化规则（同时兼容弯引号 `’` 与直引号 `'`，并保持英文/中文往返幂等与切换英文还原），并将注入指纹升至 `app-2.36.0-20261130-r1`。
- **版本升级 (`0.7.13 -> 0.7.14`) 与打包**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.14.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 新增 `Optimized for you` 与 `You are in control` 拆分文本节点组合句规则，注入指纹升至 `app-2.36.0-20261130-r1`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.13` 升至 `0.7.14`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言至 `0.7.14`，新增 `post-onboarding-terms-body` 拆分 `productName` 段落汉化与英文切换还原单元测试（共 18 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.14.zip` — 生成并校验 `v0.7.14` 分发包（10 个文件，181,129 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.14` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `18 pass; 0 fail`（含新增的 `post-onboarding-terms-body` 拆分节点汉化及切换英文还原验证）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.14.zip | v0.7.14 | files=10 | size=181129 | sha256=8adb22dcf681aedc75d4b78c2892cedd253b12fae163d5344fc85e3e5c2cf9c4`。
- 未在本机实测项：未将本弹窗在当前运行中的 Antigravity 主界面重新触发一次做现场截图核验，亦未直接覆盖外部本地插件安装目录。

---

## [v0.7.13] - 2026-11-28 12:31

### Summary
- **补全 Antigravity 首次打开登录页与完整入门引导流汉化**：
  1. 在 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js) 中补全首次打开主登录页（`Welcome to Antigravity!`、`Use Business Account`、`Continue with SSO`、`Sign In with SSO`、`Sign in with Google`、`Sign in to Antigravity`、`Sign in to continue`、`Signing in...` / `Signing in…`）、授权码手动登录流程（`Trouble signing in? Enter authorization code`、`Submit code`、`Copied sign-in link to clipboard`、`Switched to authorization code sign-in`，并修复 `Authorization code was rejected...` / `Authorization code sign-in is unavailable...` 此前被子串误伤为中英混杂的问题）、SSH 远程登录副标题（`You're signing in on <host>. Your sign-in stays on that machine.`）、账号异常与校验页（`We apologize for the inconvenience...`、`Submit Appeal`、`Verify`、`Further action is required to use <Product>`、`Sorry, this account is ineligible to use <Product>`、`Checking access...` 及含 `FAQ` 链接的组合句）、商务账号计费/许可证选择页（`Use Antigravity through your Gemini subscription.`、`Pay only for the tokens you use...`、`No license available for this project and location`、`Confirm Selection`、`Available for <project> project`、`Location: <region>`）以及登录后紧接的主题选择、能力介绍、角色问候、Google 插件引导、GCP 隐私条款、完成引导提示条与新版首次启动向导全部静态/动态/拆分节点文案。
  2. 修复原有残缺词条 `Plugins are packaged collections of skills and MCPs to help the Agent in` 导致 `Build with Google` 页面副标题半汉化的问题。
  3. 在 `antigravityContainerSelector` 中显式纳入 `.onboarding-shell`、`.entrance-auth-panel`、`[data-testid="onboarding-brand-shell"]`、`[data-testid="unauthenticated-standalone-overlay"]`、`[data-testid="jetbox-access-blocked-screen"]`、`[data-testid="post-onboarding-terms-body"]`、`[data-testid="post-onboarding-welcome-modal"]`，确保即使在 `workbench.html` 环境下渲染也能稳定命中。
- **支持内嵌 `/onboarding` iframe 注入与偏好同步**：
  1. 在 [lib/cdp.js](lib/cdp.js) 的 `classifyHansTarget()` 与 `buildScriptForClassification()` 中新增对 `http://127.0.0.1:<port>/onboarding` 与 `https://127.0.0.1:<port>/onboarding` 内嵌 iframe 的识别与协议校验。
  2. 同步更新 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js) 中 `startPreferenceSync()` 的 `isAgentFrame` 与消息来源白名单。
- **版本升级 (`0.7.12 -> 0.7.13`) 与打包**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.13.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 新增 36 条首次登录/引导静态词条、9 条动态模板、9 条 React 拆分节点/内联链接组合句规则与 7 个引导容器选择器，修复 `Build with Google` 残缺词条并扩展 `/onboarding` iframe 偏好同步，默认指纹升至 `app-2.36.0-20261128-r1`。
- `antigravity-hans/lib/cdp.js` — 扩展 `classifyHansTarget()` 与 `buildScriptForClassification()` 支持 `http:`/`https:` 本地 `/onboarding` 内嵌 iframe。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.12` 升至 `0.7.13`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言至 `0.7.13`，新增 `/onboarding` 目标分类与全套首次登录/引导界面汉化单元测试（共 17 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.13.zip` — 生成并校验 `v0.7.13` 分发包（10 个文件，180,687 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.13` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `17 pass; 0 fail`（涵盖生命周期启停/健康检查/`--once`、`DevToolsActivePort` 快速连接、新增 `/onboarding` iframe 识别及首次登录/引导页全场景静态、动态、拆分节点与内联链接汉化验证）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.13.zip | v0.7.13 | files=10 | size=180687 | sha256=5aa4aa2a9c514ea9831367587b264d83c86c47dc55612fc22efccfe27e480292`。
- 未在本机实测项：未退出当前已登录的 Antigravity 账号去做现场未登录界面的实机肉眼复测，也未直接覆盖外部插件安装目录。

---

## [v0.7.12] - 2026-11-26 15:56

### Summary
- **修复汉化插件启动后经常连不上 Antigravity 导致汉化失效的问题**：
  1. 在 [lib/cdp.js](lib/cdp.js) 中补全并启用 `DevToolsActivePort` 快速发现路径（`readDevToolsActiveEntry()` 读取端口与 `/devtools/browser/<id>` 路径并在 `tryAttachPort()` 中校验 `/json/version`），避免每次启动无条件先拉起耗时可能超过 6 秒的 `powershell.exe` / WMI 进程检查而超时返回 `null`。
  2. 将 `runPowerShellJson()` 兜底进程检查超时时间由 `6000ms` 放宽至 `15000ms`，防止主机负载较高时兜底检测误超时卡死在 `cdpPort: null`。
  3. 在 [agy-plugin.json](agy-plugin.json) 的 `launchArgs` / `attachArgs` 中补入 `"--cdp-port", "{CDP_PORT}"`，并在 [index.js](index.js) 新增 `parseRequestedPort()` 解析命令行 `--cdp-port`（同时兼容未替换的 `{CDP_PORT}` 占位符与 `ANTIGRAVITY_HANS_CDP_PORT` 环境变量）。
- **版本升级 (`0.7.11 -> 0.7.12`) 与打包**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.12.zip`。

### Files Changed
- `antigravity-hans/agy-plugin.json` — 新增 `--cdp-port {CDP_PORT}` 启动/附加参数，版本升至 `0.7.12`。
- `antigravity-hans/package.json` — 版本由 `0.7.11` 升至 `0.7.12`。
- `antigravity-hans/index.js` — 新增并导出 `parseRequestedPort()` 支持命令行 `--cdp-port` 参数解析。
- `antigravity-hans/lib/cdp.js` — 新增 `readDevToolsActiveEntry()` 与 `tryAttachPort()`，优先使用传参及 `DevToolsActivePort` 毫秒级连接并校验 `wsPath`，并将 `runPowerShellJson` 超时从 `6000ms` 调整为 `15000ms`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言至 `0.7.12`，新增 `--cdp-port` 参数解析及 `DevToolsActivePort` 快速接入/防误连单元测试（共 15 项测试）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.12` 维护记录。

### Verification
- `node --check index.js` / `node --check lib/cdp.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `15 pass; 0 fail`（含新增的 `--cdp-port` 解析与 `DevToolsActivePort` 快速发现/防误连测试，以及生命周期启停/健康检查/`--once` 实测）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.12.zip | v0.7.12 | files=10 | size=178150 | sha256=2140158932efa8af40560eb89a2a1ea9d3b259f6887ab11ae0ddb2ffdebc52a0`。
- 本机实机端口发现对比：修复前 `inspectAntigravity()` 耗时 `6195.9ms` 超时返回 `null`；修复后 `CdpHansController.discoverPort()` 通过 `DevToolsActivePort` 直连在 `149.2ms` 内成功连接当前运行中的 Antigravity 端口 `13140`（全程未触发 `powershell.exe` 兜底检查）。
- 未在本机实测项：未直接改动外部 `C:\Users\HaoAn\AppData\Local\AGY-Plugin-Manager\plugins\antigravity-hans` 安装目录。

---

## [v0.7.11] - 2026-11-25 11:05

### Summary
- **补全右上角更新按钮、提示与确认弹窗汉化**：
  1. 在 `phrases` 中新增右上角更新按钮与菜单全状态词条：`Download Update`（`下载更新`）、`Downloading Update`（`正在下载更新`）、`Install Update`（`安装更新`）、`Installing Update`（`正在安装更新`）、`Restart to Update`（`重启以更新`）、`Restart and Update` / `Restart & Update`（`重启并更新`）、`Restart Now`（`立即重启`）、`Update Ready`（`更新已就绪`）、`Update Now`（`立即更新`）、`Update Anyway`（`仍然更新`）、`Update Later`（`稍后更新`）、`Update`（`更新`）、`Updating`（`正在更新`）、`Checking for Updates` / `Checking for Update`（`正在检查更新`）、`Check for Update`（`检查更新`）、`Download and Install` / `Download & Install`（`下载并安装`）、`Apply Update`（`应用更新`）、`Applying Update`（`正在应用更新`）、`Update Failed`（`更新失败`）、`Retry Update`（`重试更新`）、`Release Notes`（`更新日志`）、`View Release Notes`（`查看更新日志`）、`What's New`（`更新内容`）、`Up to date`（`已是最新版本`），以及更新确认弹窗与超时提示正文。
  2. 在 `dynamicPatterns` 中新增多对话进行中中断/恢复提示、带版本号的更新按钮（如 `Download Update (v2.32.0)` / `Restart to Update (v2.32.0)` / `Update Available (v2.32.0)`）、下载百分比进度（`Downloading Update (45%)`）及 `Update to <version>` 动态规则。
  3. 在 `antigravityContainerSelector` 中显式纳入 `[data-testid="app-update-button"]`、`[data-testid="manual-update-button"]` 与 `.update-nudge`，确保主窗口标题栏右上角更新按钮在各种模式下均稳定命中。
- **版本升级 (`0.7.10 -> 0.7.11`) 与打包**：同步更新 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js)、[package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.11.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 新增 32 条更新按钮/弹窗静态词条、7 条动态更新模板及标题栏更新按钮容器选择器，注入指纹升至 `app-2.31.0-20261125-r1`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.10` 升至 `0.7.11`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言至 `0.7.11`，新增右上角更新按钮多状态、`aria-label`、确认弹窗与无重复词条冲突单元测试（共 13 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.11.zip` — 生成并校验 `v0.7.11` 分发包（10 个文件，177,715 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.11` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `13 pass; 0 fail`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.11.zip | v0.7.11 | files=10 | size=177715 | sha256=c84f1a965dd9c30366404f1e7e1451ab1e75c8577a35d42bafb251ec0e387e63`。
- 未在本机实测项：未将 `v0.7.11` 覆盖安装到外部运行中的 `AGY Dock` / Antigravity 右上角实时更新触发状态中做现场截图核验。

---

## [v0.7.10] - 2026-11-24 08:52

### Summary
- **补全模型选择菜单与下线提示弹窗汉化**：
  1. 新增 `isInModelSelectorMenu()` 上下文判断：仅在模型选择菜单内将徽标 `New` 译为 `新模型`，其他位置的 `New` 按钮继续保持 `新建`。
  2. 补全模型列表中 `Leaving Soon` 徽标（`即将下线`）以及悬停提示说明（`The original Gemini 4 model for advanced workflows. Leaving on Nov 30.` -> `适用于高级工作流的初代 Gemini 4 模型。将于 11 月 30 日下线。`，`Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.` -> `建议改用 Hydrogen，效果更好且额度消耗更低。将于 11 月 30 日下线。`，以及通用 `Leaving on <月 日>` 日期本地化规则）。
- **版本升级 (`0.7.9 -> 0.7.10`) 与打包**：同步更新 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js)、[package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.10.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 新增 `Leaving Soon`、`The original Gemini 4 model for advanced workflows.`、`Use Hydrogen for better quality with lower quota usage.`、`Leaving on <date>` 规则及模型菜单内 `New` -> `新模型` 上下文判断，注入指纹升至 `app-2.31.0-20261124-r2`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.9` 升至 `0.7.10`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言至 `0.7.10`，新增 `Leaving Soon`、模型下线提示与模型菜单 `New` -> `新模型` / 外部 `New` -> `新建` 隔离单元测试（共 12 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.10.zip` — 生成并校验 `v0.7.10` 分发包（10 个文件，176,930 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.10` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `12 pass; 0 fail`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.10.zip | v0.7.10 | files=10 | size=176930 | sha256=baa6b04b6e914e89a3401e8912914f598141eee2ca5f5a4988e12a94ac7ff73d`。
- 未在本机实测项：未将 `v0.7.10` 覆盖安装到外部运行中的 `AGY Dock` / Antigravity 模型选择菜单中做现场截图核验。

---

## [v0.7.9] - 2026-11-24 08:31

### Summary
- **补全首次使用引导页（“开始前还有最后一件事…”）未汉化与半汉化内容**：
  1. 补全「为你量身优化」与「一切由你掌控」下方说明段落（同时兼容弯引号 `’` 与直引号 `'` 版本）。
  2. 在 `composedSentences` 中补充「帮助我们改进 Antigravity。」下方含行内链接（`Google Antigravity Terms of Service` / `Google Privacy Policy`）的整句组合翻译规则，在保留链接可点击状态的同时完成中文语序重组与《》标点包裹。
  3. 修复「随时了解最新动态。」下方说明仅前缀被替换、末尾留下 `Antigravity.` 的半汉化问题，同时支持单文本节点、双纯文本节点拼接（在 `translateComposedElement` 中新增零子树开销的双文本节点直连判断）及三节点拆分结构。
- **版本升级 (`0.7.8 -> 0.7.9`) 与打包**：同步更新 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js)、[package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.9.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 新增引导页 4 处说明文案词条、动态模板与 `composedSentences` 组合句规则，新增双文本节点直连支持及 `<input>` 直接子元素保护，注入指纹升至 `app-2.31.0-20261124-r1`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.8` 升至 `0.7.9`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言至 `0.7.9`，新增引导页 2 段独立正文及 2 组行内链接/拆分文本节点组合句单元测试（共 11 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.9.zip` — 生成并校验 `v0.7.9` 分发包（10 个文件，176,196 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.9` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `11 pass; 0 fail`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.9.zip | v0.7.9 | files=10 | size=176196 | sha256=2f4d91d99c1b839093d272279924b3e97d699923550d8272bd914362de947bef`。
- 未在本机实测项：未将 `v0.7.9` 覆盖安装到外部运行中的 `AGY Dock` / Antigravity 引导界面做现场截图核验。

---

## [v0.7.8] - 2026-11-23 10:39

### Summary
- **修复已有会话页内输入框提示词等控件未汉化的问题**：Antigravity `44.9.1` 的主对话容器 `[data-testid="conversation-view"]` 本身也带有 `data-cascade-id` 属性，导致 `shouldSkip()` 中原有的 `[data-cascade-id]` 选择器把整个已有对话页面误判为侧边栏历史列表项而整块跳过。现调整为 `[data-cascade-id]:not([data-testid="conversation-view"])`，在继续严格保护侧边栏历史对话标题、面包屑、用户输入和回复正文不翻译的同时，让已有会话页内的输入框提示词（如 `Ask anything, @ to mention, / for actions` / `Message subagent, @ to mention, / for actions`）及交互控件正常生效。
- **补全全部新建对话页问候语**：新增 `Good to see you, <name>. What's next?`、`Welcome back, <name>. Where should we pick up?`、`Hey <name>, what should we build today?` 及其无用户名版本与子智能体输入提示词的完整翻译与幂等保护。
- **版本升级 (`0.7.7 -> 0.7.8`) 与打包**：同步更新 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js)、[package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.8.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 修复 `[data-cascade-id]:not([data-testid="conversation-view"])` 跳过误伤，补全 3 组新对话问候语（含命名/无名版本）及输入提示词词条，注入指纹升至 `app-2.31.0-20261123-r2`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.7` 升至 `0.7.8`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言，新增 `Good to see you, Qua. What's next?` 等问候语、输入提示词及 `[data-cascade-id]` 历史行隔离单元测试（共 10 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.8.zip` — 生成并校验 `v0.7.8` 分发包（10 个文件，175,113 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.8` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `10 passed; 0 failed`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.8.zip | v0.7.8 | files=10 | size=175113 | sha256=b2ccd3d7bd9424b69a6642f2ea3f612dd276996592982e5d60623c479f30b50b`。
- 未在本机实测项：未将 `v0.7.8` 覆盖安装到外部运行中的 `AGY Dock` / Antigravity 实例中做现场界面截图核验。

---

## [v0.7.7] - 2026-11-23 10:18

### Summary
- **修复 AI 回复普通正文被误判为半粗体 (`--font-weight-semibold`) 的字重 Bug**：在 [lib/font-config.js](lib/font-config.js) 中，原 `[class*="font-semibold"]` / `[class*="font-medium"]` 等子串选择器会误匹配 Antigravity AI 回复外层容器上的 Tailwind 后代规则类名（如 `[&_strong]:font-semibold`、`[&_h3]:font-medium`），导致整个回复容器及其中所有普通 `<p>` 段落都被强制锁定为半粗体；现改为精确类选择器（`.font-light`、`.font-normal`、`.font-medium`、`.font-semibold`、`.font-bold`、`.font-extrabold`、`.font-black`），确保普通正文严格按用户设定的 `--font-weight-normal` 渲染，仅对真正的粗体/标题元素应用更重字重。
- **默认正文字重调整为 `400`**：将 [lib/font-config.js](lib/font-config.js) 与 [settings.html](settings.html) 中的默认正文字重 `DEFAULT_FONT_WEIGHT` 由 `450` 下调为 `400`（设置页快捷档位补充 `350 轻细` 并将 `400 标准 (推荐)` 设为默认推荐）。
- **版本升级 (`0.7.6 -> 0.7.7`) 与打包**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.7.zip`。

### Files Changed
- `antigravity-hans/lib/font-config.js` — `DEFAULT_FONT_WEIGHT` 改为 `400`，`utilityWeightTargets` 与字重样式规则改为精确类选择器（`.font-*`），并新增 `.font-normal` 显式映射。
- `antigravity-hans/settings.html` — 同步默认字重为 `400`，更新滑块初始值、档位按钮（`350 轻细` / `400 标准 (推荐)` / `450 微稳` / `500 适中`）与默认阶梯提示文案。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.6` 升至 `0.7.7`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言，新增 `DEFAULT_FONT_WEIGHT === 400` 及禁用 `[class*="font-*"]` 子串字重选择器回归测试（共 10 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.7.zip` — 生成并校验 `v0.7.7` 分发包（10 个文件，174,570 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.7` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `10 passed; 0 failed`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.7.zip | v0.7.7 | files=10 | size=174570 | sha256=3b916aaedee6828c280300046242bde60eb958fe7b2271f7637fbec2be4548e7`。
- 未在本机实测项：未将 `v0.7.7` 覆盖安装到外部运行中的 `AGY Dock` / Antigravity 实例中做现场界面截图核验。

---

## [v0.7.6] - 2026-11-23 09:42

### Summary
- **补全 Antigravity 44.9.1 新增与遗漏界面文案**：针对 Antigravity `44.9.1` 前端包排查出未汉化界面词条与动态模板并补全至 `3,067` 条（含 `Orchestrator Settings`、`Orchestrator Model`、`Executor Model`、思考深度、快捷键方案、`Enable Browser Agent`、`Browsing Data` 与站点 Cookie 管理、`Best-of-N` / `Best-of-2`、智能体暂停/继续/打断、侧边栏筛选与排序、`Side Question`、批注草稿、`UI Plugins`、远程连接、新版双换行终端命令审批说明、`... need(s) the terminal sandbox, which isn't available on this host.` 权限预设提示及 `Delete cookies for ...` / `Available AI Credits: ...` 等动态规则）。
- **结合实际功能重译并全量润色词库**：
  1. 按功能语义与用户要求统一核心命名并保留英文括号：`Customizations` 改为 `扩展与定制 (Customizations)`（及其配套列表/搜索/提示文案），`Orchestrator` 统一译为 `指挥模型 (Orchestrator)`，`Executor Model` 译为 `执行模型 (Executor)`，`Best of N` 译为 `多方案优选 (Best of N)`，`Side Question` 译为 `侧边追问 (Side Question)`，`Worktree` 译为 `工作副本 (Worktree)`，`Chief of Staff` 译为 `统筹助手 (Chief of Staff)`，`Remote Control` 译为 `远程控制 (Remote Control)`，`Sidecar` 译为 `扩展面板 (Sidecar)`，`Agent` 统一为 `智能体`（修正混用的 `代理`）。
  2. 修复历史误译、重复键及半中半英残缺词条：`Antigravity Tab Settings` 修正为 `Antigravity Tab 自动补全设置`（非浏览器标签页），`Before` / `After` 修正为 `修改前` / `修改后`（图片对比视图），移除 `扫描二维码以此设备上打开 Remote Control, or` 等残缺键，并将长句全量润色、统一称呼为“你”，继续保持侧边栏及顶部会话标题与聊天正文不翻译。
- **同步版本 (`0.7.5 -> 0.7.6`) 与打包**：更新 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js)、[overlays/swarm-overlay.js](overlays/swarm-overlay.js)、[package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.6.zip`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 补全 Antigravity `44.9.1` 界面词条与动态规则，去重并全量润色词库，更新注入指纹为 `app-2.31.0-20261123-r1`。
- `antigravity-hans/overlays/swarm-overlay.js` — 润色群组看板启屏引导文案并更新注入指纹为 `swarm-20261123-r1`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.5` 升至 `0.7.6`。
- `antigravity-hans/test/antigravity-hans.test.js` — 同步版本号断言，新增 `44.9.1` 词条准确性、残缺键清理、沙盒权限提示及会话标题保持不翻译单元测试（共 10 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.6.zip` — 生成并校验 `v0.7.6` 分发包（10 个文件，174,557 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.6` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` / `overlays/antigravity-hans-overlay.js` / `overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `10 passed; 0 failed`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.6.zip | v0.7.6 | files=10 | size=174557 | sha256=b0fac79bc81390645f581bc7cccd796011b48d6676950fb84380565e379de71d`。
- 未在本机实测项：未将 `v0.7.6` 覆盖安装到外部运行中的 `AGY Dock` / Antigravity 实例中做现场界面截图核验。

---

## [v0.7.5] - 2026-11-21 23:11

### Summary
- **收窄默认字重梯度并新增「粗细反差」档位**：针对 `MiSans` 等多字重中文字体此前正文字重与加粗字重之间跨度过大（`light` 偏细而 `bold/black` 偏死黑）的问题，在 [lib/font-config.js](lib/font-config.js) 新增 `chineseFontContrast` 配置（支持 `compact` 柔和推荐 / `balanced` 标准 / `wide` 强烈，默认 `compact`），并将默认基准字重微调为 `450`（柔和模式下 `light` 下限保底 `350`、`normal` `450`、`medium` `500`、`semibold` `550`、`bold` `600`、`black` `650`）。
- **设置页交互优化与通俗化说明**：在 [settings.html](settings.html) 新增「粗细反差（柔和 / 标准 / 强烈）」切换按钮，用直观的「最细 / 正文 / 小标题 / 加粗 / 醒目」数值实时展示当前搭配并同步到混排预览。
- **版本升级 (`0.7.4 -> 0.7.5`) 与测试补充**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[index.js](index.js) 启动日志、`dist/antigravity-hans-v0.7.5.zip` 与三档反差单调性单元测试。

### Files Changed
- `antigravity-hans/lib/font-config.js` — 新增 `normalizeFontContrast()` 与 `compact` / `balanced` / `wide` 三档 `buildWeightLadder()`，默认改为 `450` + `compact`。
- `antigravity-hans/settings.html` — 新增粗细反差三档切换与直观搭配预览说明。
- `antigravity-hans/index.js` — 启动日志补充当前 `contrast` 配置输出。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.4` 升至 `0.7.5`。
- `antigravity-hans/test/antigravity-hans.test.js` — 更新版本与默认配置断言，新增三档反差全范围（`300..700`）单调性校验（共 9 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.5.zip` — 生成并校验 `v0.7.5` 分发包（10 个文件，163,069 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.5` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `9 passed; 0 failed`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.5.zip | v0.7.5 | files=10 | size=163069 | sha256=abd01fdef16a88b9b2ea25249ec91f7116add2538a35794d68cc8e6172dedef9`。
- 未在本机实测项：未在运行中的 `AGY Dock` 与 Antigravity 窗口内实际导入 `v0.7.5` 做渲染截图核验。

## [v0.7.4] - 2026-11-21 20:50

### Summary
- **完整对接 Antigravity 原生 `Google Sans Flex` 与 `--font-weight-*` 变量阶梯**：
  1. **补回 `"Google Sans Flex"` 首位西文字体**：在 [lib/font-config.js](lib/font-config.js) 与 [settings.html](settings.html) 将西文前缀升级为 `"Google Sans Flex", "Google Sans", "Google Sans Text"`，保留 Antigravity 原生可变字体特性。
  2. **构建严格单调的 CSS 变量阶梯 (`buildWeightLadder`)**：以用户选定的基准字重同步重映射 `--font-weight-light` / `normal` / `medium` / `semibold` / `bold` / `black` 与 `--agy-gsf-bold-wght`（并在 `h1–h6` 抬高 `--agy-gsf-bold-wght`），同时强化 Tailwind `font-light/medium/semibold/bold/extrabold/black` 工具类与 `b/strong/h1–h6/th` 语义元素继承，彻底保留 Antigravity 全层级粗细对比。
  3. **扩展排除选择器与作用域变量还原**：在排除列表中补充 `.google-symbols`、`.katex`、`.code-block`，并在代码/公式/图标域内显式还原标准 `--font-weight-*` 变量（`300/400/500/600/700/900`、`--agy-gsf-bold-wght: 600`）。
  4. **设置页展示实时变量阶梯与三层级预览**：在 [settings.html](settings.html) 实时展示计算后的 6 档变量阶梯数值，预览区新增 `Medium` 次标题层级与 `Semibold`/`Normal` 对比。
- **版本升级 (`0.7.3 -> 0.7.4`)**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.4.zip`。

### Files Changed
- `antigravity-hans/lib/font-config.js` — 补入 `"Google Sans Flex"`，新增严格单调 `buildWeightLadder()` 与完整 `--font-weight-*` / `--agy-gsf-bold-wght` 变量阶梯注入及 `.google-symbols`/`.katex`/`.code-block` 排除。
- `antigravity-hans/settings.html` — 同步 `"Google Sans Flex"` 栈、实时变量阶梯提示与三层级混排预览。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.3` 升至 `0.7.4`。
- `antigravity-hans/test/antigravity-hans.test.js` — 更新版本与字体栈断言，新增 `300..700` 全档位 `buildWeightLadder()` 严格单调性及变量/排除类断言（共 9 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.4.zip` — 生成并校验 `v0.7.4` 分发包（10 个文件，162,413 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.4` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `9 passed; 0 failed`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.4.zip | v0.7.4 | files=10 | size=162413 | sha256=261dca799c7dce917035c7e4fd698f42292144d1569211364e3484022889d12f`。
- 未在本机实测项：未在运行中的 `AGY Dock` 与 Antigravity 窗口内实际导入 `v0.7.4` 截图核验。

## [v0.7.3] - 2026-11-21 19:25

### Summary
- **排查并根治「本机已安装 HarmonyOS Sans SC 仍提示未检测到」的问题**：
  1. **定位双层根因**：华为官方 `HarmonyOS_Sans_SC.ttf` 在简体中文 Windows 下的本地化字体名注册为 `鸿蒙黑体`（`en-US` 为 `HarmonyOS Sans SC`）；且当用户在 `AGY Dock` 已打开期间新安装字体时，WebView2 进程内 DirectWrite 字体缓存不会立即刷新，同时 `sandbox="allow-scripts"` iframe 也会限制 `queryLocalFonts()`。
  2. **新增纯 Node.js 系统字体实时扫描 ([lib/system-fonts.js](lib/system-fonts.js)) 与 `/api/fonts` 接口 ([index.js](index.js))**：通过解析系统字体目录（含 `%LOCALAPPDATA%\Microsoft\Windows\Fonts` 与 `%WINDIR%\Fonts`）下 `.ttf` / `.otf` / `.ttc` 的 OpenType `name` 表，无外部子进程、实时提取中英文双语族名与字重数，并附带 CORS 响应头供设置页调用，新装字体无需重启即可被「重新检测」和「扫描本机全部字体」实时识别。
  3. **字体栈自动补全双语别名 ([lib/font-config.js](lib/font-config.js))**：选用 `HarmonyOS Sans SC`（或 `鸿蒙黑体`）时，在 CSS `font-family` 中紧随 `Google Sans` 自动同时写入 `"HarmonyOS Sans SC", "鸿蒙黑体"` 等双语别名，确保 Antigravity 渲染端稳定命中。
  4. **设置页双引擎检测 ([settings.html](settings.html))**：结合 `/api/fonts` 与前端 Canvas 探测（补充 `鸿蒙黑体` 别名），支持实时识别新安装的用户字体，并在 WebView2 仍持有旧缓存时提示保存后重启一次 AGY Dock / Antigravity 刷新显示缓存。
- **版本升级 (`0.7.2 -> 0.7.3`)**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[test/antigravity-hans.test.js](test/antigravity-hans.test.js) 与 `dist/antigravity-hans-v0.7.3.zip`。

### Files Changed
- `antigravity-hans/lib/system-fonts.js` — 新增纯 Node.js OpenType `name` 表扫描器（支持 `.ttf`/`.otf`/`.ttc`、中英文别名与 `harmonyInstalled` 检测）。
- `antigravity-hans/index.js` — 新增 `GET / OPTIONS /api/fonts` 实时系统字体列表端点（含 `Access-Control-Allow-Origin: *` 与 `Access-Control-Allow-Private-Network: true`）。
- `antigravity-hans/lib/font-config.js` — `buildFontStack()` 自动补充常见中文字体的中英文双语别名。
- `antigravity-hans/settings.html` — 接入 `/api/fonts` 实时检测与「扫描本机全部字体」合并展示，补充 `鸿蒙黑体` 别名及渲染缓存提示。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.2` 升至 `0.7.3`。
- `antigravity-hans/test/antigravity-hans.test.js` — 更新版本断言，新增 `scanInstalledFonts()`、双语别名栈及 `/api/fonts` CORS 端点测试（共 9 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.3.zip` — 生成并校验 `v0.7.3` 分发包（10 个文件，161,287 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.3` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` / `lib/system-fonts.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `9 passed; 0 failed`（含真实 `/api/fonts` 端点与 CORS 校验）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.3.zip | v0.7.3 | files=10 | size=161287 | sha256=f420a365f168518c57aaadfe460b1c73bd7452566c0f441f90436f1091675c68`。
- 本机实测 `scanInstalledFonts()` -> `total: 260, harmonyInstalled: true, harmonyFamily: 'HarmonyOS Sans SC'`（准确识别 `HarmonyOS_Sans_SC.ttf` 的 `['HarmonyOS Sans SC', '鸿蒙黑体']`）。
- 未在本机实测项：未在运行中的 `AGY Dock` 窗口内再次点击升级至 `v0.7.3` 做界面截图核验。

## [v0.7.2] - 2026-11-21 19:16

### Summary
- **新增正文字重（粗细）选择与层级保护**：针对多字重现代黑体在 Windows/Chromium 下默认 `400` 字重偏细的问题，在 [lib/font-config.js](lib/font-config.js) 新增 `chineseFontWeight` 配置（默认 `500`，支持 `'auto'` 跟随应用默认及 `300–800` 步进 `50` 数值）；注入时将标题与加粗标记（`h1–h6`、`strong`、`b`、`th`、`font-semibold`、`font-bold` 等及其内部子元素）自动保持在更高一档字重（`600/700/800`），同时继续排除 `.monaco-editor`、`code`、`pre`、`.codicon` 等代码与图标字体。
- **设置页字重交互与字体扫描增强**：在 [settings.html](settings.html) 新增「正文字重（粗细）」快捷档位（跟随默认 / `400` 标准 / `500` 适中推荐 / `600` 饱满 / `700` 加粗）与 `300–700` 微调滑块，预览区与字体卡片样例实时同步字重变化；调用 `queryLocalFonts()` 扫描时附带统计并展示各字体族的字重数量。
- **版本升级 (`0.7.1 -> 0.7.2`) 与测试补充**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[index.js](index.js) 启动日志、`dist/antigravity-hans-v0.7.2.zip` 与单元测试。

### Files Changed
- `antigravity-hans/lib/font-config.js` — 新增 `normalizeFontWeight()`、`resolveHeadingWeight()` 及带标题层级保护的 `font-weight` CSS 注入规则。
- `antigravity-hans/settings.html` — 新增字重快捷档位、滑块微调、实时预览字重联动与 `queryLocalFonts()` 字重计数展示。
- `antigravity-hans/index.js` — 启动日志补充当前字重配置输出。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.1` 升至 `0.7.2`。
- `antigravity-hans/test/antigravity-hans.test.js` — 补充 `normalizeFontWeight`、`resolveHeadingWeight`、`'auto'` 不注入 `font-weight`、加粗层级字重及指纹变化测试（共 9 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.2.zip` — 生成并校验 `v0.7.2` 分发包（9 个文件，157,169 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.2` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `9 passed; 0 failed`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.2.zip | v0.7.2 | files=9 | size=157169 | sha256=5fda8462805ae1a4fc33d68d68a407bbb46081a182262cb21a2da2f58c107882`。
- 未在本机实测项：未在运行中的 `AGY Dock` 与 Antigravity 桌面端窗口内实测 `500/600` 字重渲染效果。

## [v0.7.1] - 2026-11-21 19:12

### Summary
- **修复未安装字体的误导展示与默认选中逻辑**：修改 [settings.html](settings.html) 中 `detectCuratedFonts()`，严格只列出检测为**本机已安装**的字体，移除未安装 `HarmonyOS Sans SC` 的强制插入逻辑；新增 `resolveSmartDefaultFont()`，在未保存过自定义字体或重置设置时，若本机未安装鸿蒙黑体则自动以实际已安装的 `Microsoft YaHei UI`（或首款可用系统字体）作为设置页当前选中项。
- **修复未安装状态下的鸿蒙推荐卡片交互**：当本机未检测到 `HarmonyOS Sans SC` / `HarmonyOS Sans` 时，推荐卡片禁用选用按钮并明确提示「安装后即可选用」，引导用户前往官网下载安装后再「重新检测」，不再与「未检测到本机安装」状态自相矛盾。
- **版本升级 (`0.7.0 -> 0.7.1`)**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、预览标题版本号、测试用例与 `dist/antigravity-hans-v0.7.1.zip`。

### Files Changed
- `antigravity-hans/settings.html` — 严格过滤「选择本机已有字体」列表为已安装字体，新增智能默认选字 `resolveSmartDefaultFont()` 及未安装状态下禁用「选用鸿蒙黑体」按钮。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.7.0` 升至 `0.7.1`（`PATCH` 逻辑修复）。
- `antigravity-hans/test/antigravity-hans.test.js` — 更新版本断言并补充禁止 `forceInclude` 未安装字体入表的校验断言。
- `antigravity-hans/dist/antigravity-hans-v0.7.1.zip` — 生成并校验 `v0.7.1` 分发包（9 个文件，155,136 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.1` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `9 passed; 0 failed`。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.1.zip | v0.7.1 | files=9 | size=155136 | sha256=7f11e1a9b4d34a3cbb6623bf739675c8bdfa48740c3d32400287e5f79473e9d3`。
- 未在本机实测项：未在运行中的 `AGY Dock` 设置页窗口中再次手动截图验证 UI 表现。

## [v0.7.0] - 2026-11-21 18:58

### Summary
- **新增插件自包含字体设置页 ([settings.html](settings.html)) 与配置桥接入**：在 [agy-plugin.json](agy-plugin.json) 开启 `hasSettings: true`（`settingsEntry: "settings.html"`），接入 `window.AGYPluginSettings` 实现亮/暗主题自适应、设置读写与保存后自动热重启生效；提供中文字体优化总开关（默认开启，优先选用 `HarmonyOS Sans SC` 并保留原生 `Google Sans` 西文与数字）。
- **接入 HarmonyOS Sans SC 官方下载引导与系统字体选择**：支持实时检测本机是否已安装 `HarmonyOS Sans SC`，未安装时提供「前往华为官网下载」（`https://developer.huawei.com/consumer/cn/design/resource/`）及「重新检测」按钮；内置常见系统与开源中文字体探测列表、搜索筛选、`window.queryLocalFonts()` 扫描本机全部字体按钮、自定义字体名称输入检测，以及深/浅色中西文混排实时预览（含代码等宽区保护对照）。
- **CDP 动态字体注入引擎与指纹联动**：新增 [lib/font-config.js](lib/font-config.js) 并接入 [index.js](index.js) 与 [lib/cdp.js](lib/cdp.js)，启动时从 `settings.json` 读取字体配置（支持 `ANTIGRAVITY_HANS_SETTINGS_FILE` 覆盖），在保留 `"Google Sans", "Google Sans Text"` 优先的前提下动态挂载 `<style id="antigravity-hans-font-style" data-agy-hans-font="1">` 并排除 `.monaco-editor`、`code`、`pre`、`.codicon` 等代码与图标字体；字体配置变更会联动更新脚本指纹并在清理时自动移除样式节点。
- **版本升级 (`0.6.0 -> 0.7.0`) 与打包校验扩展**：同步更新 [package.json](package.json)、[agy-plugin.json](agy-plugin.json)、[scripts/package.py](scripts/package.py)（新增 `settings.html` 打包与 `settingsEntry` 校验），补充字体配置、指纹联动及样式清理单元测试。

### Files Changed
- `antigravity-hans/settings.html` — 新增插件自包含设置页（HarmonyOS Sans 检测与官网下载引导、本机已安装字体探测与 `queryLocalFonts` 扫描、自定义输入、实时混排预览与保存）。
- `antigravity-hans/lib/font-config.js` — 新增 `settings.json` 读取/校验、`font-family` 安全拼接与动态样式注入片段生成逻辑。
- `antigravity-hans/index.js` — 读取字体配置注入 `CdpHansController`，并在 `/api/status` 返回当前 `fontSettings`。
- `antigravity-hans/lib/cdp.js` — 支持 `fontOverlaySource` 合并注入，并将字体片段纳入 `overlayFingerprint` / `swarmFingerprint`。
- `antigravity-hans/agy-plugin.json`, `antigravity-hans/package.json` — 版本由 `0.6.0` 升至 `0.7.0`（`MINOR`），声明 `hasSettings` 与 `settingsEntry`。
- `antigravity-hans/scripts/package.py` — 打包纳入 `settings.html` 并增加 `settingsEntry` 归档校验。
- `antigravity-hans/test/antigravity-hans.test.js` — 更新版本与清单断言，新增 `font-config` 与样式注入/清理测试（共 9 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.7.0.zip` — 生成并校验 `v0.7.0` 分发包（9 个文件，155,055 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.7.0` 维护记录。

### Verification
- `node --check index.js` / `lib/cdp.js` / `lib/service.js` / `lib/font-config.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `9 passed; 0 failed`（含清单/设置页校验、守护进程 `--daemon`/`/health`/`/api/status`/`--stop` 生命周期、`--once` 注入、`font-config` 安全拼接/指纹变化及 `<style>` 挂载清理测试）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.7.0.zip | v0.7.0 | files=9 | size=155055 | sha256=56bb6b3acd7a51b4507c41dc0b7b4c75198d1d93e51438df6422c563d9539d5f`。
- 未在本机实测项：未在真实运行中的 `AGY-Launcher` 与 Antigravity 桌面端窗口内实测 `settings.html` iframe 渲染、`openExternalUrl` 跳转及浏览器 `queryLocalFonts` 权限弹窗表现。

## [v0.6.0] - 2026-11-15 00:55

### Summary
- **消除常驻期高频 `powershell.exe` 轮询与误判自退出**：重构 [lib/cdp.js](lib/cdp.js)，已验证 CDP 端口后稳定期不再周期性拉起 `powershell.exe`；优先维持浏览器级 CDP WebSocket (`Target.setDiscoverTargets`) 实时监听 `targetCreated`/`targetInfoChanged`/`targetDestroyed`，并将 HTTP 兜底检查拉长至 15s、已注入目标复检拉长至 60s。
- **修复 `inspectAntigravity()` 超时静默自杀 Bug**：`inspect()` 返回 `null` 或抛错时跳过宿主离线否决（绝不等同于宿主退出），补充与 `agy-telemetry`/`office-viewer` 一致的 30 秒连续失联宽限期（`hostGoneGraceMs = 30000`），且仅在确认 `mainCount === 0` 并持续超过宽限期时触发 `onHostGone()`；将 `verifyIdeAgentOwner` 可信缓存有效期延长至 5 分钟并随端口断开清理。
- **新增 `--once` 单次注入退出模式**：在 [index.js](index.js) 与 `CdpHansController.injectOnce()` 中支持 `--once`，启动后直接连接就绪 CDP 目标注入并写入 `Page.addScriptToEvaluateOnNewDocument`，随后清理连接并以退出码 `0` 退出（不占后台常驻内存或控制端口）。
- **版本升级 (`0.5.2 -> 0.6.0`)**：同步更新 `package.json`、`agy-plugin.json`、`/health` 返回版本与分发包。

### Files Changed
- `antigravity-hans/lib/cdp.js` — 实现零常驻 PowerShell 探活、`Target.setDiscoverTargets` 事件驱动同步、60s 目标复检节流、30s 连续失联宽限期、超时保护与 `injectOnce()`。
- `antigravity-hans/index.js` — 新增 `--once` CLI 模式，守护进程轮询周期调整为 5s，退出时补充 `server.closeAllConnections?.()`。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本由 `0.5.2` 升至 `0.6.0`（`MINOR` 新增 `--once` 特性）。
- `antigravity-hans/test/antigravity-hans.test.js` — 补充稳态零 `inspect()` 调用、60s 复检节流、超时不误判 + 30s 宽限期、以及 `--once` 端到端 CLI 测试（共 7 项测试）。
- `antigravity-hans/dist/antigravity-hans-v0.6.0.zip` — 重新生成并校验分发包。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新增 `v0.6.0` 维护记录。

### Verification
- `node --check index.js && lib/cdp.js && lib/service.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `7 passed; 0 failed`（含稳态 0 次 `inspect()` 校验、超时不触发 `onHostGone`、30s 宽限期及 `--once` 真实本地 WebSocket CLI 测试）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.6.0.zip | v0.6.0 | files=7 | size=142609 | sha256=c74bd932cb5eb84faa4c533f34f09e36d2651766b748e7fd25965bd0888bf860`。

## [v0.5.2] - 2026-11-15 00:16

### Summary
- **移除软件内中英切换悬浮按钮**：移除 [overlays/antigravity-hans-overlay.js](overlays/antigravity-hans-overlay.js) 中的右下角悬浮中英切换按钮（`EN` / `中`）及其双击/右键选项菜单（`mountToggleUI`、`updateToggleUI`、`openOptionsMenu`、`closeOptionsMenu`、`positionOptionsMenu`、`toggleButton`、`optionsMenu`、`POS_KEY`），并清理 `MutationObserver` 中对悬浮按钮的重新挂载逻辑。
- **旧版残留清理与默认汉化保障**：启动与清理流程新增 `removeToggleArtifacts()` 清除遗留 `[data-agy-hans-ui]` 元素，启动时清理旧版 `antigravityHansLang` 与 `antigravityHansTogglePos` 本地存储键，并默认以 `'zh'` 初始化语言状态，避免升级前曾点击 `EN` 的用户因按钮移除而无法切回中文。
- **测试隔离与版本同步**：在 [lib/service.js](lib/service.js) 增加 `ANTIGRAVITY_HANS_STATE_FILE` 环境变量覆盖支持以实现无冲突隔离测试；将版本号由 `0.5.1` 升级为 `0.5.2` 并同步至 `package.json`、`agy-plugin.json`、`/health` 接口输出与 `dist/antigravity-hans-v0.5.2.zip`；补充 `test/antigravity-hans.test.js` 与 `scripts/package.py`。

### Files Changed
- `antigravity-hans/overlays/antigravity-hans-overlay.js` — 移除悬浮中英切换按钮及菜单 UI，增加旧版 `[data-agy-hans-ui]` 与旧 `localStorage` 键清理逻辑，默认启用中文汉化。
- `antigravity-hans/lib/service.js` — 支持 `ANTIGRAVITY_HANS_STATE_FILE` 环境变量以便本地隔离测试。
- `antigravity-hans/package.json`, `antigravity-hans/agy-plugin.json` — 版本号由 `0.5.1` 升至 `0.5.2`，补充 `package.json` 的 `homepage` 字段。
- `antigravity-hans/test/antigravity-hans.test.js` — 新增清单校验、无按钮注入与旧元素清理模拟 DOM 测试、以及守护进程生命周期与 `/health` 集成测试。
- `antigravity-hans/scripts/package.py`, `antigravity-hans/dist/antigravity-hans-v0.5.2.zip` — 新增单插件打包与 Zip-Slip 校验脚本并生成 `v0.5.2` 安装包（7 个文件，140,260 字节）。
- `antigravity-hans/MAINTENANCE_LOG.md` — 新建并记录 `v0.5.2` 维护条目。

### Verification
- `node --check index.js && lib/cdp.js && lib/service.js && overlays/antigravity-hans-overlay.js && overlays/swarm-overlay.js` -> 全部通过（exit 0）。
- `node --test test/antigravity-hans.test.js` -> `4 passed; 0 failed`（覆盖清单与 `processMatch` 校验、无悬浮按钮及旧元素清理 mock DOM 注入测试、隔离端口 `12497` 守护进程 `--daemon` / `<1.2s` `/health` / 单实例幂等重复拉起 / `--status` / `--stop` 优雅退出全流程）。
- `python scripts/package.py` -> `[OK] antigravity-hans-v0.5.2.zip | v0.5.2 | files=7 | size=140260 | sha256=7cf26e5332f198fcb25e9f27ae9d1704031beaa80d5ff35135e2bc54059ba813`。
- 未在本机实测项：未覆盖当前正在运行且占用 `12397` 端口的 `%LOCALAPPDATA%\AGY-Plugin-Manager\plugins\antigravity-hans\` 热安装目录，等待用户确认后导入安装或热更新验证。
