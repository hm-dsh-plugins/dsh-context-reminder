# dsh-context-reminder 代码审查记录

## 1. 元信息

| 项 | 值 |
|---|---|
| 仓库 | `S:/local/repos/dsh-plugins/dsh-context-reminder` |
| 分支 | `main` |
| 被审查提交 | `8cdafe23953a93565abfda437b5bfac175f52ead`（审查开始时 = HEAD） |
| 审查时间 | 2026-12-04 22:29 +0800（Asia/Shanghai） |
| 上一轮审查 | 无，本次为首次审查 |
| 审查开始时工作区 | clean：`git status --porcelain` 无输出，无未提交改动 |
| 审查结束时工作区 | 仅新增未跟踪的 `code-reviews/`；生产代码、测试代码、`lib/` 均未改动 |
| 设计依据 | `README.md`（仓库无 `DESIGN.md`） |

审查范围：

1. 通读全部 8 个提交（`c5ba69a` → `8cdafe2`）的 `git log -p`，确认每个提交的意图。
2. 重点审查 `8cdafe2` "Make the ladder configurable and date the version"：档位改为宿主 `Config` 的 volatile 字段 + 浏览器经 `settings.describe()` 读回，版本改为 `yyyy.MM.dd-x` + `scripts/bump-version.mjs`。
3. 全项目审查，覆盖缺陷（逻辑、边界、时序、错误处理、配置语义静默变化）、实现（是否过重/绕弯/重复/测试专用生产代码）、资源管理（句柄、内存上界、计算开销、阻塞等待）。

## 2. 构建与测试记录

### 2.1 命令与结果

| # | 命令（工作目录为仓库根） | 退出码 | 关键输出 |
|---|---|---|---|
| 1 | `npm run build` | 0 | `built lib/client.js (8 KiB) and lib/index.js` |
| 2 | `git status --porcelain`（build 之后） | 0 | 仅 `?? code-reviews/` |
| 3 | `npm run smoke` | 0 | `smoke OK — dsh-context-reminder, ladder 25/35/45, 1 registration, teardown OK` |
| 4 | `npm pack --dry-run --ignore-scripts` | 0 | 打包内容：`LICENSE`、`README.md`、`cordis.patch.yml`、`lib/client.js`、`lib/index.js`、`package.json` |
| 5 | `node code-reviews/2026-12-04T22-29-32+0800_8cdafe/scripts/probe-ladder.mjs` | 0 | `invariantsChecked: 252450`、`ladder probe OK` |
| 6 | `node code-reviews/2026-12-04T22-29-32+0800_8cdafe/scripts/probe-settings-form.mjs` | 0 | `settings-form probe OK` |
| 7 | `node code-reviews/2026-12-04T22-29-32+0800_8cdafe/scripts/probe-version.mjs` | 0 | `versionAfterBump: "2026.12.04-1"`、`semverProblems: ["patch \"04\" has a leading zero"]` |
| 8 | `npm publish --dry-run --tag latest --ignore-scripts`（临时目录，见 §3 F1） | 0 | `npm warn publish "version" was cleaned and set to "2026.12.4-1"` |

关于工作区变脏：`npm run build` 会删除并重写 `lib/client.js`、`lib/client.js.map`、`lib/index.js`，因此工作区会短暂变脏；本次重建后 `git status` 与 `git diff` 均为空，说明提交进仓库的 `lib/` 与当前 `src/` 的构建产物逐字节一致，无需恢复任何文件。

### 2.2 未能验证的项

- 未在浏览器里做端到端验证：没有打开 Web GUI 的设置页与弹窗，因此表单控件外观、弹窗交互、`/compact` 的真实压缩往返均未实测。
- 未验证宿主半在"未安装 `@deepseek-ai/schemastery` 依赖"或旧版 DSH 上的加载行为。
- 未验证 `dsh plugin --profile web add github:...` 这条远程安装路径（需要网络与另一个 profile）。

### 2.3 关键契约核对（针对本次特别要求验证的点）

| 核对项 | 结论 | 依据 |
|---|---|---|
| 客户端 `remote.settings` 是否存在 | 存在 | `@deepseek-ai/dsh-api-gateway` 的客户端 `$mount` 把每个远程命名空间安装成 `remote.<namespace>` 服务（`packages/api/gateway/src/client/index.ts:766-768` 的 `remoteServiceKey`），DSH 自己的 `settings-mirror.ts:175` 就调用 `ctx.remote.settings.describe()`；`packages/client/ui-agent-preset/src/client/index.ts:66` 等正式客户端插件同样 `inject` 了 `'remote.settings'` |
| `describe()` 返回结构 | 与 `config.js:51-54` 一致 | `SettingsDescribeValue = { writable, hasDocument, namespaces }`，`SettingsNamespaceView = { ns, schema, value, ... }`（`packages/settings/settings/src/types.ts:22-64`）；客户端代理把结果包成 `{ ok: true, value }` / `{ ok: false, error }` |
| `ns` 的取值 | 等于 profile 条目 id `dsh-context-reminder` | `SettingsForms.describe` 用 `entry.options.id`（`packages/settings/settings/src/index.ts:315`）作为 `ns`；本包 `cordis.patch.yml` 的 `id` 同为 `dsh-context-reminder`。本机运行中宿主的启动日志 `~/.dsh/logs/startup-2026-12-03T18-31-56.224Z-*.log` 显示该条目 `id: 'include:dsh-context-reminder'`、`state: active`、`version: 2026.11.24-1`（宿主半能被加载） |
| volatile 引用协议跨副本 | 兼容 | 探针 6：插件副本（schemastery 3.19.0）产生的 volatile 引用能被 DSH 副本的 `isVolatile` 识别（协议用 `Symbol.for('cosmokit.volatile.write')`） |
| `.toJSON()` 是否足以生成表单 | 是 | 探针 6：`volatileForm(Config)` 得到 `{ startPercent, stepPercent }` 两个 number 字段，`min/max/step/default` 齐全且 `meta.volatile` 已被剥离；`projectForm` 得到 `{ startPercent: 25, stepPercent: 10 }`；`{uid, refs}` 信封 JSON 往返后由 DSH 副本重建结果一致 |
| 两份 schemastery 的结构差异 | 无 | 插件用 3.19.0，DSH vendored 为 3.20.0-alpha.2；两份 `src/index.ts` 的 SHA-256 相同（`A6647B51…0AD`）。注意这是"当前恰好一致"，见 §4 |
| 占用百分比与输入框圆环同源 | 是 | `occupancyPercent`（`src/client/reminder.js:92-96`）与 DSH 的 `contextOccupancy`（`packages/client/ui-conversation/src/client/context-occupancy.ts:15-25`）公式相同；本包多了一个 `contextWindow <= 0` 守卫 |
| `/compact` 与 `commands.execute` 契约 | 一致 | `/compact` 存在（`packages/compaction/command-compact/src/index.ts:104`）；DSH 自己的客户端也是 `remote.commands.execute(sessionId, line, [])`（`packages/api/session-controller/src/client/sessions/session.ts:415`）；返回 `CommandExecution \| undefined`，其 `result.kind === 'error'` 带 `text`（`packages/interaction/commands/src/types.ts:34-54`） |
| 座位在换会话时是否重挂载 | 是，会重挂载 | `conversation.composer.dock` 是 `{kind:'list', scope:'session'}`（`packages/client/ui-conversation/src/client/contract/slots.ts:315`），session 作用域条目以 `sessionGenerationKeyOf(binding)` 为 key（`packages/client/ui-renderer/src/client/scoped-slots.tsx:1121`），换会话必然重挂载，故弹窗状态不会跨会话泄漏；`entry.inject` 以（条目 × session 绑定）为缓存轴（同文件 287-299），因此 `limits` 引用稳定、加载设置的效果只跑一次 |
| 弹窗与按钮用到的 props | 均受支持 | `Modal` 支持 `open/tone/description/closeLabel/onClose/footer`（`packages/client/ui-primitives/src/client/Modal.tsx:9-27`）且 portal 到 `document.body`，可逃出 composer 的层叠上下文；`Button` 透传 `data-*`（`Button.tsx:27-35`） |
| 语言包注册 | 正确 | `locale.register(ns, { zh, en })` 要求两种基线语言，且 locale 形如 `zh`/`en` 合法（`packages/client/locale/src/client/index.ts:390-441`） |

## 3. 发现的问题

### [P1][F1] `yyyy.MM.dd-x` 在每月 1–9 日产生非法 semver，发布时的版本号与仓库里的版本号不一致

- 位置：`scripts/bump-version.mjs:35-36`（`pad(now.getDate())`）、`scripts/bump-version.mjs:27`（`DATED` 要求日期固定两位）、`scripts/bump-version.mjs:70`；文档在 `README.md:73-79`。
- 触发条件：任意一天执行 `npm run bump`（本次审查当天 2026-12-04 即满足），日期个位数为 1–9 时版本号形如 `2026.12.04-1`。
- 实际结果：`2026.12.04-1` 不是合法 semver（patch 位 `04` 有前导零）。探针 7 在临时目录用真实脚本跑真实时钟，输出：

  ```json
  { "clockToday": "2026.12.04", "versionBeforeBump": "2026.11.24-1",
    "versionAfterBump": "2026.12.04-1",
    "semverProblems": ["patch \"04\" has a leading zero"],
    "nextBumpSameDay": "2026.12.04-2",
    "bumpFromUnpaddedSameDay": "2026.12.04-1" }
  ```

  随后 `npm publish --dry-run --tag latest` 会自动"修正"它（命令 8）：

  ```
  npm warn publish "version" was cleaned and set to "2026.12.4-1"
  npm notice package: dsh-context-reminder@2026.12.4-1
  ```

  即仓库、`package-lock.json`、将来打的 tag 都是 `2026.12.04-1`，而 registry 上的产物是 `2026.12.4-1`：同一版本两个字符串，`npm view`、按版本号安装、按 tag 对照都会对不上。附带后果：若按 npm 的提示执行 `npm pkg fix`，manifest 变成 `2026.12.4-1`，而 `DATED` 只接受两位日期，当天再 bump 会得到 `2026.12.04-1`（流水号从 1 重来、且又被 npm 清洗回 `2026.12.4-1`），即再次发布会撞上已存在的版本。旁证：同目录的 `dsh-sidebar-notes` 的版本已经是 `2026.12.4-1`（未补零），说明这种写法在实际使用中已经出现。
- 修复建议：不补零，让版本核心保持合法——`today()` 返回 `${year}.${month}.${day}`，`DATED` 放宽为 `^(\d{4})\.(\d{1,2})\.(\d{1,2})-(\d+)$`（`yyyy.M.d-x` 在年内仍然单调递增）。若要保留补零写法，则把日期挪出核心段，例如 `0.0.0-yyyyMMdd.x`。同时补两条回归断言：`today(new Date(2026, 11, 5))` 产生的版本通过严格 semver 校验；`nextVersion('2026.12.4-1', '2026.12.4') === '2026.12.4-2'`。

### [P3][F2] README 说"越界值回落默认值"，实现对越界值是夹取（clamp）

- 位置：`README.md:42`（原文："……字段缺失或越界）就用默认值，不会自己猜一个区间"）对 `src/client/config.js:37-42`（`limitsFrom` → `bounded` 夹取到 `1..99` / `1..50`），`scripts/smoke.mjs:43-44`。
- 触发条件：`settings.describe()` 返回的 `startPercent` / `stepPercent` 越界（例如 0 或 200）。
- 实际结果：`limitsFrom({ startPercent: 0, stepPercent: 0 })` 得到 `{ startPercent: 1, stepPercent: 1 }`，`limitsFrom({ startPercent: 200, stepPercent: 999 })` 得到 `{ startPercent: 99, stepPercent: 50 }`（探针 5 的 `fallbacks` 段），即"自己猜了一个区间"，与 README 的表述相反；`smoke.mjs:43-44` 断言的是夹取行为，说明代码是有意为之，只有 README 写错。正常写入路径上越界值到不了浏览器（宿主 schema 会拒绝，探针 6 的 `outOfRangeRejectedByHostSchema` 四项全为 `true`），所以这只影响文档语义与将来的手工配置。
- 修复建议：把 `README.md:42` 的"或越界"改成"越界值会被夹到字段范围内"；若希望越界等于不可信输入，则改 `limitsFrom` 直接回落默认值并同步改 `smoke.mjs:43-44`。二者择一，不要继续让文档与断言互相矛盾。

### [P3][F3] 闩锁是页面级内存态：刷新后同一档会再次弹出，且条目永不回收

- 位置：`src/client/reminder.js:44`（模块级 `latches`）、`src/client/reminder.js:76`（唯一的释放路径）、`src/client/reminder.js:59-61`；组件侧 `src/client/ContextReminder.jsx:35`（`sawTurn` 也是内存态，重挂载即清零）；文档在 `README.md:29`。
- 触发条件：用户在某档选择"暂不"，之后刷新页面，再让该会话跑完一个回合。
- 实际结果：`latches` 随页面重载清空，`sawTurn.current` 也回到 `false`；下一个回合结束后 `dueReminder` 在同一档重新命中并弹窗。`README.md:29` 只说"同一档只弹一次……都不会在同一档反复打扰"，没有限定"同一次页面生命周期内"。另外，`forgetSession` 只在 `dueReminder` 观察到占用低于起点时调用（`reminder.js:76`），因此一个曾越过起点、之后再也不打开、且占用始终不低于起点的会话会把自己的闩锁永久留在 `Map` 里；条目本身很小，但数量随页面存活期间打开过的会话数无界增长。
- 修复建议：短期把 `README.md:29` 限定为"同一次页面会话内"；若要真正做到"一次发布只问一次"，把闩锁持久化（如 `sessionStorage`，键为 sessionId + 档位）。回收方面可在座位卸载时清理"当前占用低于起点"的条目，或给 `latches` 设一个小的上限（如最近 64 个会话）。

### [P3][F4] 压缩进行中仍可用 Esc / 遮罩 / 右上角关闭，失败信息会丢失

- 位置：`src/client/ContextReminder.jsx:58-61`（`close` 不判断 `compacting`）、`src/client/ContextReminder.jsx:63-71`（结果回来直接 `setFailure`）、`src/client/ContextReminder.jsx:85-88`（只有两个页脚按钮被 `disabled`）、`src/client/ContextReminder.jsx:82`（`onClose={close}`）。
- 触发条件：点"压缩上下文"后，在 `/compact` 返回前按 Esc、点遮罩或点右上角关闭按钮。
- 实际结果：弹窗关闭（`reminder` 置空，组件返回 `null`），随后 `await compact(...)` 结束时 `setFailure(error)` 写在一个已不再渲染的弹窗上，用户永远看不到失败原因；`failure` 会残留到下一次弹窗被抬起时才被 `setFailure(null)` 清掉。`Modal` 的关闭按钮与 Esc 走的是同一个 `onClose`，所以三条关闭路径都成立。
- 修复建议：压缩期间屏蔽关闭（`onClose={compacting ? () => {} : close}`），或允许关闭但把结果交给弹窗之外的持久提示；至少不要在没有出口的情况下写入 `failure`。

### [P3][F5] `shownLevel` 是只为测试存在的生产导出

- 位置：`src/client/reminder.js:51-53`；唯一调用方是 `scripts/smoke.mjs:87` 与 `scripts/smoke.mjs:93`。
- 触发条件：静态阅读；`grep shownLevel src/ scripts/` 只命中定义与这两处断言。
- 实际结果：生产代码暴露了一个没有生产调用方的访问器。它不是错误，但属于"为测试便利而增加的接口"，与项目规范（测试不应该污染生产设计）冲突；测试本来可以只通过 `dueReminder` / `forgetSession` 的可见行为断言闩锁状态。
- 修复建议：删除该导出，改为在 `smoke.mjs` 里用 `dueReminder('s1', 33) === null`（同档不重弹）与 `dueReminder('s1', 12) === null` 后再 `dueReminder('s1', 26)`（回落重臂）来表达同一事实；若确需可观测性，则把它作为调试用途明确写进注释。

### [P3][F6] 发布的 bundle 引用了被 `files` 排除的 source map

- 位置：`scripts/build.mjs:89`（`--sourcemap`）、`package.json:19-25`（`files` 里 `!lib/**/*.map`）、`lib/client.js`（末行 `//# sourceMappingURL=client.js.map`）。
- 触发条件：`npm pack` / `npm publish` 之后安装该包并在浏览器里打开 DevTools。
- 实际结果：命令 4 的打包清单里没有 `lib/client.js.map`，但 `lib/client.js` 末尾仍带 `sourceMappingURL`，浏览器会请求一个不存在的文件（404），Source 面板退化。仓库内 `link:` 安装不受影响（map 在仓库里），只有正式发布的包受影响。
- 修复建议：发布构建去掉 `--sourcemap`（或加 `--sourcemap=external` 并在 `files` 中保留 `lib/**/*.map`）；两者取其一即可。

### [P3][F7] 弹窗把初始焦点放在"压缩上下文"上，误按回车即触发有损压缩

- 位置：`src/client/ContextReminder.jsx:88`（`data-modal-autofocus` 在 primary 按钮上）。
- 触发条件：弹窗出现后用户按 Enter / Space，或只是想把焦点从弹窗挪开而先按了确认键。
- 实际结果：`useModalLayer` 会优先聚焦带 `data-modal-autofocus` 的元素（`packages/client/ui-primitives/src/client/useModalLayer.ts:70`），于是初始焦点落在"压缩上下文"；压缩是有损操作（弹窗正文自己写明了"原文不再留在上下文里"），一次误触直接执行。
- 修复建议：把 `data-modal-autofocus` 移到"暂不"，或不设置初始焦点，让用户显式选择有损动作。

### [P3][F8] 失败文案里混入未本地化的英文常量

- 位置：`src/client/index.js:37`（`return 'unknown command: /compact'`）经 `src/client/locales.js:16`、`locales.js:27` 的 `reminder.failed` 插值输出。
- 触发条件：宿主没有注册 `/compact`（profile 未组合 compaction 命令包）时用户点"压缩上下文"。
- 实际结果：中文界面显示"压缩失败：unknown command: /compact"。
- 修复建议：加一个语言键（如 `reminder.unknownCommand`）并走 `t(...)`；`compactContext` 只返回错误类型或原始错误，文案交给组件。

### [P3][F9] 设置命名空间字符串有两份拷贝，改一处会静默失配

- 位置：`src/client/config.js:17`（`const NS = 'dsh-context-reminder'`）与 `cordis.patch.yml:7`（`id: dsh-context-reminder`）。
- 触发条件：profile 用自己的 patch 给该条目换一个 id（例如为了并行装两份不同档位的实例），或有人改了 `cordis.patch.yml` 的 id。
- 实际结果：`describe()` 里 `namespaces.find(entry => entry.ns === NS)`（`config.js:53`）找不到行，`limitsFrom(row?.value)` 拿到 `undefined` 并静默回落 25/10，而设置页仍然在另一个 id 下显示这两个字段——用户改了配置却看不到任何效果。
- 修复建议：把 `NS` 导出并在 `smoke.mjs` 里读取 `cordis.patch.yml` 的 `id` 做一致性断言（构建或测试期就失败）；或让浏览器半按 schema 形状匹配而不是按固定字符串匹配。

## 4. 待确认项

1. **浏览器端到端未验证。** 设置页里这两项的控件外观、弹窗的实际观感、`/compact` 的真实压缩往返（压缩后占用是否立刻回落到起点以下、闩锁是否随之解除）都只做了代码推导，未在 GUI 里实测。
2. **schemastery 版本漂移风险。** `package.json:61` 用 `^3.19.0`。本次实测 3.19.0 与 DSH vendored 3.20.0-alpha.2 的 `src/index.ts` 完全相同，`{uid, refs}` 信封互通；但宿主半只把自己的 schema 交给 `@deepseek-ai/dsh-settings` 的 `plainSchema`（`packages/settings/settings/src/schema.ts:19-31`）用**另一份** schemastery 重建，一旦 3.x 将来改动信封格式，设置页会静默坏掉而不是报错。是否改成 `~3.19.0` 或精确 pin，需要作者决定。
3. **设置读取没有超时/重试。** `loadLimits`（`src/client/config.js:49-57`）只在 `describe()` 返回或抛出时结束；若远程调用既不 resolve 也不 reject，`ladder` 会一直是 `null`，座位从此不再判断任何回合（`ContextReminder.jsx:46`）。需要确认客户端 remote 调用是否有传输层超时兜底。
4. **换会话会重新读一次设置。** 座位在换会话时重挂载（见 §2.3），`useEffect([limits])` 会再调一次 `describe()`，因此改完设置后"换一次会话再回来"也会生效，而 `README.md:44` 只说了要刷新页面。这是更宽松的行为，不算缺陷，但文档可以写准。
5. **`yyyy.MM.dd-x` 的安装语义。** 该版本号是 prerelease，`npm publish` 不带 `--tag latest` 会直接报错（本次已实测）；这意味着所有发布都必须显式打 `latest` 标签，作者需要确认这是期望的发布流程，而不是想要一个非 prerelease 的版本段（与 F1 的修复方案相关）。
6. **`README.md:12` 的"成功即关窗"依赖 `/compact` 同步结算。** 宿主 `/compact` 的处理函数返回 `Promise<CommandResult>` 且执行器会等待它（`packages/compaction/command-compact/src/index.ts:88-96`），所以语义成立；若将来的 compaction 实现改成"受理后异步压缩"，这段客户端代码会提前关窗。
