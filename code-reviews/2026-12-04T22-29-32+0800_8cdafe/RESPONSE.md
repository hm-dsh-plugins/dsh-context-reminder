# 审查响应记录

## 1. 元信息

| 项 | 值 |
|---|---|
| 审查记录 | `code-reviews/2026-12-04T22-29-32+0800_8cdafe/REVIEW.md` |
| 被审查提交 | `8cdafe23953a93565abfda437b5bfac175f52ead` |
| 响应时间 | 2026-12-04 23:15 +0800（Asia/Shanghai） |
| 响应后版本 | `2026.12.4-1` |
| 响应提交 | 本次提交，message 引用本目录名 |

## 2. 逐条响应

| 编号 | 等级 | 结论 | 修复位置 |
|---|---|---|---|
| F1 | P1 | 已修复 | `scripts/bump-version.mjs`、`scripts/version.test.mjs`（新增）、`README.md` |
| F2 | P3 | 已修复（改文档） | `README.md:42` |
| F3 | P3 | 部分修复：文档限定 + 条目有界，不做持久化 | `README.md:29`、`src/client/reminder.js` |
| F4 | P3 | 已修复 | `src/client/ContextReminder.jsx:58-64` |
| F5 | P3 | 已修复 | `src/client/reminder.js`、`scripts/smoke.mjs` |
| F6 | P3 | 已修复 | `package.json` |
| F7 | P3 | 已修复 | `src/client/ContextReminder.jsx:88` |
| F8 | P3 | 已修复 | `src/client/index.js`、`src/client/ContextReminder.jsx`、`src/client/locales.js` |
| F9 | P3 | 已修复 | `src/plugin.js`（新增）、`src/index.js`、`src/client/config.js`、`src/client/index.js`、`scripts/smoke.mjs` |

### [P1][F1] 日期版本的前导零

修复：`today()` 不再补零，版本形如 `yyyy.M.d-x`；`DATED` 放宽为 `^(\d{4})\.(\d{1,2})\.(\d{1,2})-(\d+)$`，比较日期时把匹配到的月、日转成数字，因此补零的旧版本仍能被识别并续号。新增 `scripts/version.test.mjs`，覆盖：

- 固定时钟下 `today()` 的输出（`2026.12.5`、`2026.1.1`、`2026.11.24`）；
- 同日续号、跨日重置、从 semver 旧版本迁移；
- 四个日期 × 三个起始版本的组合全部通过严格 semver 模式。

验证：`npm run bump` 得到 `2026.12.4-1`；`npm publish --dry-run --tag latest` 不再出现 `was cleaned` 警告，包名保持 `dsh-context-reminder@2026.12.4-1`。`README.md` 的版本号章节同步说明不补零的原因。

### [P3][F2] 越界值的文档措辞

代码维持夹取（宿主 schema 已拒绝越界写入，夹取只服务于手工改配置），`README.md:42` 改为分别说明"缺失或非数字回落默认值"与"越界夹到范围内"，与 `smoke.mjs` 的断言一致。

### [P3][F3] 闩锁的生命周期

- `README.md:29` 限定为"同一次页面会话内"，并写明刷新会重新计数。
- `latches` 增加 `MAX_LATCHED_SESSIONS = 64`：写入时先删后插，超过上限删除最早的一条，条目不再无界增长。

未做持久化：压缩成功后占用会回落到起点以下，闩锁本就应当解除；若把"已提醒到某档"写进 `sessionStorage`，同一会话在压缩后仍高于起点时会被旧记录永久压住，反而违背"占用回落即重新计数"的语义。代价是刷新后同一档会再问一次，已在文档写明。

### [P3][F4] 压缩期间仍可关闭

`close` 在 `compacting` 为真时直接返回，Esc、遮罩、右上角关闭三条路径都被拦住，`/compact` 的结果必然落在一个仍然可见的弹窗上。

### [P3][F5] 只为测试存在的导出

删除 `shownLevel` 与 `forgetSession` 两个导出（后者同样只有 `smoke.mjs` 使用），改为模块内部函数。`smoke.mjs` 改用可见行为表达同一事实：同档再次判断返回 `null`，回落到起点以下后再涨回去能重新抬档，不同会话各自独立。

### [P3][F6] 发布包引用被排除的 source map

选择保留 source map 并随包发布：`package.json` 的 `files` 去掉 `!lib/**/*.map`。`npm pack --dry-run` 现在同时列出 `lib/client.js` 与 `lib/client.js.map`，bundle 末尾的 `sourceMappingURL` 有对应文件。代价是包体增加约 20 kB。

### [P3][F7] 初始焦点落在有损操作上

`data-modal-autofocus` 从「压缩上下文」移到「暂不」，误按 Enter 只会关掉弹窗。

### [P3][F8] 失败文案混入英文常量

`compactContext` 改为返回 `{ message: string | null } | null`：`null` 表示成功，`message` 为 `null` 表示宿主没有注册 `/compact`。新增语言键 `reminder.unknownCommand`（中英各一条），组件用 `failure.message ?? t('reminder.unknownCommand')` 渲染。

### [P3][F9] 命名空间字符串两份拷贝

新增 `src/plugin.js` 导出 `PLUGIN_NAME`，宿主半的 `name`、客户端 bundle 的 `name` 与设置命名空间 `NS` 都从它派生。`npm` 清单与 `cordis.patch.yml` 无法 import，因此 `smoke.mjs` 读取 patch 文件，断言其中 `id` 与 `name` 都等于 `PLUGIN_NAME`，不一致时测试直接失败。

## 3. 验证

| 命令 | 退出码 | 结果 |
|---|---|---|
| `npm run bump` | 0 | `2026.12.4-1` |
| `npm run build` | 0 | `built lib/client.js (9 KiB) and lib/index.js` |
| `npm test` | 0 | `smoke OK — ladder 25/35/45, 1 registration, teardown OK`；`version OK — dates are unpadded, every produced version is legal semver` |
| `npm pack --dry-run --ignore-scripts` | 0 | 含 `lib/client.js.map` |
| `npm publish --dry-run --tag latest --ignore-scripts` | 0 | 版本未被清洗 |

测试规模：原先只有 `smoke.mjs`；现在 `npm test` 串联 `smoke.mjs` 与新增的 `version.test.mjs`（10 条断言）。`smoke.mjs` 删除 2 处测试专用导出断言，新增 patch 文件一致性与重臂行为断言。

未能自动验证：浏览器端的交互路径（压缩中按 Esc、初始焦点、失败文案渲染）。这些改动只涉及组件的条件分支与属性位置，由 `npm run build` 的类型/语法检查与 bundle 加载覆盖，实际观感仍需在 GUI 中确认。

## 4. 待确认项的处理

| 项 | 处理 |
|---|---|
| 浏览器端到端 | 未做，留待人工验证 |
| schemastery 版本漂移 | 暂保留 `^3.19.0`；本次修复未触碰依赖 |
| `loadLimits` 无超时 | 未处理，保持现状 |
| 换会话会重读设置 | `README.md:44` 已写明"或换一个会话再回来" |
| `-x` 的预发布语义 | 刻意保留每日序号；`README.md` 已说明发布需 `--tag latest` |
| `/compact` 同步结算 | 未处理，当前实现成立 |

无未修复的 finding。

## 5. 补记：作者裁定（2026-12-05 03:58 +0800）

作者不接受 F1 的"不补零"方案，要求保持补零并改用连字符：`yyyy-MM-dd-x`。

实测（npm 12，临时目录，互不干扰）：

| 版本字符串 | `npm pack` | `npm publish --dry-run` |
|---|---|---|
| `2026-12-05-1` | 通过 | `npm error Invalid version` |
| `2026.12.05-1` | 通过 | 被清洗为 `2026.12.5-1` |
| `2026.12.5-1` | 通过 | 通过 |

处理：按作者要求改为 `2026-12-05-1`。该字符串不是 semver，`npm publish` 通道不可用；插件的分发路径是 git——索引钉 commit，profile 用 `link:` 或从仓库安装——`npm pack` 与这两条安装路径不受影响。`README.md` 与 `scripts/version.test.mjs` 都写明这一点，后者显式断言该字符串不是 semver，避免下一轮误判为"仍未修复"。

F1 的结论由"已修复（改不补零）"改为"按作者裁定关闭"：reviewer 指出的 registry 与仓库版本号不一致不会发生，因为不发布到 registry；代价是 npm 发布通道不可用。

## 6. 补记二：作者改回（2026-12-05 04:05 +0800）

作者确认 DSH 索引按 semver 解析 `version`，补零会让索引报错，要求改回不补零的写法。§5 的裁定作废。

依据：`packages/boot/plugin-manager/src/index.ts:197` 用 `semver.valid(installed)` 判断，`packages/boot/plugin-market/src/index.ts:517` 用 `semver.gt(version.version, installedVersion)` 比较。`semver.gt` 遇到无法解析的版本会抛 `Invalid Version`，一条非法版本足以让整份索引解析失败。`2026.12.05-1`（前导零）与 `2026-12-05-1`（连字符）都会命中这条路径。

处理：恢复 `yyyy.M.d-x`，版本 `2026.12.5-1`。`scripts/version.test.mjs` 同时断言这两种被否决的写法确实不是 semver，避免再次改回去。
