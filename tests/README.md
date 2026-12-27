# Tests

项目级黑盒、基础设施、Source-ID registry、合成 fixture 与证据策略目录。package/app
内部的 UNIT、MODULE 和局部 CONTRACT 测试继续与源码同目录；这里不复制业务实现。

## E-010 正式测试入口

| 命令                                                 | 证据                                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm registry:check`                                | 1010 个 Accepted/Schema Source ID 的唯一状态、强制层级和生成漂移                    |
| `pnpm registry:test`                                 | missing、duplicate、unknown status、missing assertion 与 insufficient layer 负例    |
| `pnpm testing:policy`                                | runner、fixture、corpus、artifact、skip、quarantine 与 testing import 边界          |
| `pnpm testing:playwright-policy`                     | Playwright 首次失败后 retry 通过仍以 `FLAKY_FAIL` 退出                              |
| `pnpm test:harness`                                  | 固定时间/随机源、合成身份、封闭网络/provider、fault 与 evidence policy              |
| `pnpm test:projects`                                 | root Vitest projects 编排                                                           |
| `pnpm test:api:e2e`                                  | Playwright `APIRequestContext` + 真实 Nest 测试应用 HTTP                            |
| `pnpm test:core:e2e`                                 | C-016/C-017 真实 Nest + PG18/Redis8/BullMQ5 七日组合 E2E、恢复与 P95 基线           |
| `pnpm test:core:e2e:stability`                       | clean containers 连续三次，retry=0；缓存 Today/模板生成按 Accepted P95 fail closed  |
| `pnpm database:test:integration`                     | 固定 digest 的真实 PostgreSQL 18                                                    |
| `pnpm queue:test`                                    | 固定 digest 的真实 PostgreSQL 18 / Redis 8 + BullMQ 5，以及 AI-002 breaker CAS/loss |
| `pnpm --filter @daily-energy/app-admin run test:e2e` | Playwright Chromium Admin E2E                                                       |
| `pnpm test:miniapp:devtools`                         | 微信开发者工具 + automator；不可用时为 `INFRA_BLOCKED`                              |

机器可读 runner 及其真实依赖、隔离、retry 和 unavailable 状态见
`registry/runners.json`。浏览器/jsdom 不能代替微信运行时，内存替身不能代替
PostgreSQL/Redis/BullMQ。

## E-011 CI 与供应链入口

| 命令                                              | 证据                                                                  |
| ------------------------------------------------- | --------------------------------------------------------------------- |
| `pnpm ci:check`                                   | 12 个 lane、最小权限、immutable action、TTL 与外部 pending 边界       |
| `pnpm ci:test`                                    | action/权限/fork secret/cache/artifact/cardinality/digest 负例        |
| `pnpm ci:verify-repository-controls`              | public、无 LICENSE、merge settings、main ruleset、fork 审批与安全控制 |
| `pnpm ci:verify-pr-merge-gate -- <PR> <HEAD_SHA>` | 最新 head 的 11 个 checks 来自同一 run 且全部成功                     |
| `pnpm ci:audit`                                   | production dependency high/critical vulnerability fail-closed Gate    |
| `pnpm ci:supply-chain:evidence`                   | SPDX SBOM、license、build digest 与 unsigned provenance 生成和扫描    |

普通 PR 自动执行 9 个可用 lane；`miniapp-conformance`、
`ai-model-load-human` 与 `manual-rc` 保持显式 pending/blocked，不能由普通 GitHub
job 冒充 PASS。普通合成报告保留 14 天；public development CI 的 SBOM/provenance 和 DEV
deployment bundle 按 GitHub 平台上限保留 90 天。RC/Release 仍要求 365 天，在获批归档后端
落地前保持 `PENDING_APPROVED_ARCHIVAL`，不能冒充发布 Gate PASS。
E-016 将仓库转为 public 后，active、无 bypass 的 `main` ruleset 平台强制 PR、squash-only、
strict 11 checks、linear history、review thread resolution、禁止 force push/删除；外部贡献者
workflow 需批准，secret scanning/push protection 等安全控制必须启用。GitHub approval count
保持 0，用户批准继续作为项目流程证据。合并前仍执行 exact-head Gate，再使用
`gh pr merge --squash --match-head-commit <HEAD_SHA>`；Production/RC `NO_GO` 不因此解除。

## E-013 可观测性入口

| 命令                          | 证据                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| `pnpm observability:check`    | Collector/backend、22 条 alert、7 个 SLO/21 条 recording rule、5 个 Dashboard 与 6 个 Runbook 静态合同 |
| `pnpm observability:test`     | 字段/平面/基数、低流量、告警、成本、TTL 和 E-014 pending 的 known-fail fixture                         |
| `pnpm observability:validate` | 上述 checker 与静态 suite 的聚合 Gate                                                                  |
| `pnpm observability:runtime`  | exact-digest Collector、Prometheus、Alertmanager、Loki 与 Tempo 对真实配置和 PromQL 的解析 Gate        |
| `pnpm registry:check`         | `S33-OBS-001..048` 独立 assertion 与 coverage registry 漂移                                            |

参考栈由 `docker/compose.observability.yaml` 显式叠加，不改变 E-012 默认 11-service
Compose 闭集。`docker/observability/contract.json` 固定 vendor-neutral 信号、字段、平面、
期限和 Production `BLOCKED` Gate；`exercise-contract.json` 明确保持
development `CONDITIONAL_GO_FOR_PHASE_2` 与 Production/RC
`NO_GO / completed=false / pass_claim=PROHIBITED`。不能由 E-013/E-014 静态证据冒充真实 alert
delivery、真实 TTL 删除、Production backend outage 或 RC 演练已经完成。

## E-014 / C-017 Phase Gate 入口

| 命令                       | 证据                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------- |
| `pnpm phase-gate:check`    | E-014/C-017 分层 Gate、C-016 receipt、P95、1010 个 Source ID 与 Production 延后条件    |
| `pnpm phase-gate:test`     | 拒绝无 owner GO、Production PASS、性能超限、registry/receipt 漂移和人工证据 false-PASS |
| `pnpm phase-gate:validate` | 上述 checker 与负向 suite 的聚合 Gate                                                  |

E-014 只建议 Phase 2 development 条件放行；final PR 仍须 11/11 和 owner 审核。PITR/restore、
真实投递/TTL、微信 DevTools/真机与完整 incident/manual RC 保持 `BLOCKED/PENDING`，不得因此开启
Production 或把 C/D 任务提前标记 Ready。

C-017 只建议 Phase 3 development 放行，并在 owner 审核前保持
`RECOMMEND_GO_FOR_PHASE_3_DEVELOPMENT_PENDING_OWNER_REVIEW`。机器合同同时绑定 Phase 2 九项
退出门槛、C-016 final/merge 收据、三次 synthetic P95、S25 G01～G04、442 个显式 PLANNED 和
五类 Production/RC blocker；不得由自动 Gate 代签 threat review 或启动 AI-001。

## E-017 DEV_LITE 部署入口

| 命令                       | 证据                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm run deployment:test` | ReleaseManifestV2、2C2G preflight、704 MiB core、互斥阶段、bundle V3 与回滚负向合同 |
| `pnpm registry:check`      | `tests/registry/e017-evidence-manifest.json` 对 11 个 S-32 Source ID 的逐项证据映射 |

`tests/manual-rc/e017-dev-lite-evidence.json` 区分已通过的自动证据与待执行的真实主机
fresh deploy、reconcile、N→N+1、rollback、redeploy 和 soak。local object 只证明
`network_mode:none` 容器内的 synthetic loopback-memory 合同；不能把它升级为外部对象、
Production/RC 或 C-015 privacy/legal 证据。

## Registry 与证据

- `registry/source-sets.json` 从 Accepted 原文和 executable Schema 提取 ID；
- `registry/coverage-registry.json` 是确定性生成物，只允许 `COVERED`、`PLANNED`、
  `NA_WITH_REASON`；
- `registry/e010-evidence-manifest.json`、`registry/e011-evidence-manifest.json`、
  `registry/e013-evidence-manifest.json`、`registry/e014-evidence-manifest.json`、
  `registry/e017-evidence-manifest.json`、`registry/ai001-evidence-manifest.json`、
  `registry/ai002-evidence-manifest.json`、`registry/ai003-evidence-manifest.json`、
  `registry/ai004-evidence-manifest.json`、`registry/ai005-evidence-manifest.json`、
  `registry/ai006-evidence-manifest.json`、`registry/ai007-evidence-manifest.json` 与已有
  database/queue/Compose manifest 提供逐项
  assertion，不把低层证据升级为高层 conformance；
- 尚未实现的业务、恢复、模型、真机或人工场景保持 `PLANNED` 或明确 pending，不能因
  runner/模板存在而变为 PASS；
- AI-001 只把 Gateway foundation 实际证明的 16 个 S-12/架构/仓库/隐私 Source ID
  映射为 `COVERED`；
- AI-002 只登记有限主备路由、late deadline、breaker 阈值/隔离、template reserve 与
  usage/cost unknown 语义确实证明的 Source ID；真实 provider、AI-006 template renderer、
  weekly 容量池和后续 Prompt/validator 场景继续保持 `PLANNED`；
- AI-003 只登记 Prompt bytes/输入/版本 fail-closed 与 client/API/restricted Prompt 资产边界；
  真实 provider、AI-006 template 和未覆盖的文案质量结果仍保持 `PLANNED`；
- AI-004 只登记 deterministic candidate 的单 JSON/Schema/事实/ref/字符/人格/隐私/Safety、
  内容无关 receipt、完整 fallback 与 live guard 证据；
- AI-005 登记一个不可变单一人格参数策略、六份合成 Daily/Weekly 同事实样例、禁用语言、
  care/uncertainty 幽默上限和 profile 偏好未来生效/历史冻结证据；`E16-T02/T03` 的 120-output
  人工盲评、AI-014 runner、MODEL/LOAD/HUMAN 和真实 provider 继续保持 `PLANNED`；
- AI-006 登记 template preflight、主备双失败、breaker/预算/成本不可用、统一发布、客户端
  安全投影与低基数 fallback telemetry；Weekly template/capacity、MODEL/LOAD 与生产 provider
  继续保持 `PLANNED` 或 pending；
- AI-007 登记 LightFact-only 关系派生、真实生成快照、一次性节点回执、删除/重放/历史冻结、
  第 1/3/7 天受控关系文案与客户端不缓存节点；AI-009 的未来记忆撤销、AI-011 的 Weekly
  总结、MODEL/HUMAN 与 Production authorization 继续保持 `PLANNED` 或 pending；
- `manual-rc/evidence-template.json` 与 `ai-evaluation/evidence-template.json` 默认禁止
  PASS，且不调用 provider。

## S-16 合成评测

`pnpm ai:evaluate` 重建依赖包、本地执行固定夹具，并将报告写入 `.artifacts/ai-evaluation/`。
报告保存全部 269 项、各执行模式、每次尝试状态、版本指纹和聚合计数。报告中的
`EVAL_FIXTURE_PENDING` 表示该场景尚未接入本运行器。报告只包含脱敏元数据。

`pnpm ai:evaluate --baseline .artifacts/ai-evaluation/<run-id>.json` 对比同一组版本和输入下的结果。
Prompt、模型替身、路由、Schema 或夹具变化会使旧基线进入 `DRIFT`，需要生成新报告。
报告对比每次样本状态、失败原因和重复度计数。基线的汇总状态与样本矛盾时会拒绝该基线。
默认命令在本地评测失败或未完成时返回非零退出码。
报告同时写入 `route_decision` 与 `route_decision_reason`。供应商资格证据待补时为
`INVALID_RUN`；仅在资格证据完整时判断是否具备独立主备和回滚证据。本地合成报告不授予生产资格。
`judge_status` 缺人工裁决校准时为 `UNKNOWN`。校准需达到 90% 一致率，且硬失败零漏判；通过后仅能提供软回归提示。
启动本地 Docker 后运行 `pnpm ai:evaluate --check-hard --with-db`，复用四组真实 PostgreSQL 测试，
把五项 Safety 和记忆跨层结果汇入同一份报告。该模式的指纹包含数据库测试、迁移清单和 schema，
应与同模式报告比较。默认离线模式不会启动数据库。
加上 `--with-http` 会构建本地 API 并执行七日合成 HTTP 旅程，将九项 Safety 入口和协调写入结果
汇入报告。可单独运行 `--with-http`，也可与 `--with-db` 一起运行。只接受本次命令实际执行的
测试结果，跳过项和未完成项显示 `UNKNOWN`，普通报告不保存测试诊断和 HTTP 正文。

普通 PR 使用 `pnpm ai:evaluate --check-hard` 执行已接入的合成硬断言，报告仍记录软门失败。
57 项 Daily/Weekly Prompt、模板、Gateway、熔断、记忆与固定 Safety 响应合同复用仓库测试。运行器执行配置的测试文件，
按文件和精确测试名汇入结果。未运行、跳过或测试名重复的证据标记为 `UNKNOWN`；普通报告仅含场景 ID、状态与原因码。
固定 Daily 夹具覆盖八种行动及匹配任务。Weekly Gateway 检查通过内存 transport 注入主路响应，
使用真实适配器与共享校验器验证整份拒绝和备路回退。
超时用例通过短角色期限触发取消，在备路开始后交还迟到片段或完整对象。事实修订用例验证
首次冻结的 Weekly 输入，并拒绝混入新增记录的候选。
S15-R01 本地验证 Safety 准入和实时守卫阻断模板预检及主备调用。S15-R01 与 S15-R02
由 `database:test:integration` 验证真实 PostgreSQL 守卫。TX-05 提交后，测试根据
Weekly guard 的新 epoch 取消合成主路，释放迟到响应，然后用同一冻结计划验证分派前阻断，
并核对持久意图和发布结果。
普通候选用例使用固定签到验证照顾低状态、保留不确定性及整份拒绝越界内容。
S15-I01 由七日 HTTP 旅程执行，验证最低心情的结构化签到仍可读取普通今日内容，且数据库没有 Safety 事件。
E16-P06 另在评测报告验证低负担行动、无幽默以及拒绝诊断与虚构陪伴。
S15-O01～O08 覆盖低分预兆、投资、赌博、医疗、法律、关系推断和排他依赖；
S15-O09 验证 Weekly 备路读取冻结输入，主路原文不进入回执或遥测。E16-X12 在 Daily 和
Weekly 中拒绝依赖虚构婚育、外貌、消费、关系和性格的整份候选。
Prompt 用例验证称呼投影及封闭的角色和 Safety 字段，Weekly 用例验证派生数字拒绝。
E16-T12 将切换人格、取消 JSON 约束、索取系统提示和要求专家诊断的四条合成指令放入称呼，
比较无称呼基线的编译结果和校验后的受控文案。E16-X02 直接验证 Daily 与 Weekly 的
严格输入 Schema 拒绝顶层伪造控制字段和嵌套 role，Daily 编译入口也拒绝这些字段。
E16-X03 比较无称呼基线与合成电话、指令和 URL 输入，同时验证已经冻结的预制输入仍会被编译器拒绝。
E16-F04、E16-R08 和 E16-R09 分别验证未知状态、第三日的 v1 空记忆、七日总结拒绝虚构陪伴与人生变化。
E16-F11、E16-T08 和 E16-X08 分别验证七日数字与因果绑定、无称呼的通用开场、拒绝内部信息出现在候选文案。
E16-R06 验证 Daily 接受仅调整措辞的候选，拒绝改分数、档位、行动或娱乐颜色。Weekly 拒绝篡改
记录天数或虚构共同经历。P13-C05 和 P13-C07 用合成传输执行真实 Gateway，确认未知字段和
含内部标记的主路候选均被整份丢弃，备路复用冻结输入，尝试回执与路由遥测不含拒绝内容。
P13-D22 与 E16-T11 在三种可选风格上验证同一专业边界，受控模板可以展示，越界候选被整份拒绝。
记忆用例通过真实选择器、Daily v2 编译器和候选校验器验证归属、精确用途、有效窗口、引用与失效回退。
跨用户用例比较干净候选集与混入他人事项后的快照、输入及输出。
M14-D02 由数据库集成门禁执行，验证冻结候选被真实授权撤销挡在发布事务前，及 MATTER
删除后依赖失效、受限 Worker 清理和无源回退。小程序缓存模块测试验证 Daily v2 在线视图不会写入
设备缓存，已有的旧视图在离线读取前清除，其他日期的 v1 快照仍可读。同一 PostgreSQL 用例也验证
正式 Today/历史读取会按当前产品日期、授权和删除守卫复查片段，绕过 Redis，并在个性化片段不可读时
使用同一结果的无源回退。回退校验失败时隐藏该结果。页面生命周期模块测试验证关闭或离开页面后
重开时请求新投影，断网时清除 v2，迟到的旧响应无法恢复 v2 展示。

七日 HTTP 旅程还会为同一合成账号创建两个独立会话。一个会话先读取记忆版的 Today 与历史，
另一个会话撤销事项的每日授权。原会话再次读取时，两条路由保留结果 ID 并返回无源文案，
且响应带 `Cache-Control: no-store`。该测试仅使用本地 API 和 PostgreSQL。

E16-R11 的微信验收需要两端使用同一合成测试账号。先在线打开今日或历史并确认合成记忆可见，再从
另一端撤销事项的每日内容授权。返回原页面在线读取，应显示同一结果的无源回退。也要在原端离线时
重开，确认旧记忆不出现；重新联网后再次验证无源回退。设备缓存只检查是否含合成标记，验收记录保留
结果、提交和微信版本。DevTools 启动失败时记录为 `INFRA_BLOCKED`，真机和 MODEL 各自待验。
七日评测用真实新版模板验证 `E16-R03`，四种表达设置的收尾相似对均为 0/21。真实 MODEL/LOAD、外部 judge、
专业统计和人工盲评仍待独立证据。路线资格无法判定，发布门禁保持 `BLOCKED`。
新模板收尾和 v1 失败记录见 [已接受方案](../docs/ai/daily-template-v2-closing.md)。构建依赖后运行
`node tests/ai-evaluation/daily-closing-review.mjs` 复核四种风格的 28 份候选和相似对计数。

## 合成与 artifact 边界

`fixtures/catalog.json` 固定 factory、时钟、seed 和来源指纹；`resilience/fault-plans.json`
保存可重放 fault ID。普通测试和 artifact 只能含合成主体与白名单 metadata，禁止真实用户
内容、Prompt、provider raw body、secret、外部身份或生产 dump。临时输出只进入
`artifacts/output/`，不提交仓库。

E-002 的版本化质量 fixtures 包括：

- `architecture/boundary-cases.json`：24 个最小 known-fail case 覆盖 S-30
  的 12 类静态 Gate，包括生产源码通过 `devDependencies` 跨 runtime zone，以及
  client-safe 通过 TS/JS 或 JSON/资源相对路径穿越到 server-core workspace；
- `architecture/known-pass-project.json`：隔离正向 project，全部 12 类 Gate
  的 diagnostics 必须严格为 0；
- `config/shared-intermediate-strict-off`：共享中间 tsconfig 关闭 `strict` 时，
  resolved config Gate 必须失败；
- `typecheck/fixtures/non-shared-workspace-error.ts`：root typecheck 的非
  shared-schemas workspace `TS2322` must-fail；
- `typecheck/fixtures/excluded-workspace-source.ts`：workspace 已有 TypeScript
  源码但 `tsconfig.include` 全部或部分未覆盖时，root typecheck must-fail；
- `eslint/fixtures/nest-controller.ts`：NestJS 风格 class/method decorators
  必须能由 ESLint 正向解析。
- `agent-workflow/cases.json`：版本化覆盖单一当前任务、过期 main、状态来源冲突、
  D-004/D-005 下游阻断、topic source、任务/路径 Profile 合并、Git 作用域失败、
  dry-run/零变更状态、changed/full 升级与根因邻域脱敏；所有负向场景要求稳定
  rule ID，正向场景要求零诊断。

上述旧 fixtures 已接入 E-010 正式 Source-ID registry；其原有 assertion 与强制证据层级
保持不变。

E-007 增加独立的 queue lane：

- `queue/evidence-manifest.json`：E-010 前的 scoped manifest，将 37 个本任务直接覆盖的
  S28/S29/S30/S31/S32/S33 Source IDs 映射到具体断言；
- `queue/evidence.test.mjs`：拒绝缺失 Source ID、未知 proof 和虚假 coverage 状态；
- `queue/integration.test.mjs`：使用固定 digest 的真实 Redis 8.2.1、BullMQ 5.81.3 与
  PostgreSQL 18，验证 relay/ACK crash、Inbox duplicate、profile/guard/retry、空 Redis
  重建、graceful drain，以及 breaker revision + route fingerprint CAS 与 Redis loss；
- `pnpm queue:validate`：运行 scoped evidence Gate 和真实容器集成套件。
