# DailyEnergy 当前任务

- **文档状态**：Active
- **最后更新**：2026-12-26
- **当前阶段**：Phase 3 — AI 陪伴层
- **当前任务**：AI-014 — 建立自动人格与内容质量评价
- **任务状态**：In Review（Daily 收尾 v2）
- **任务 Profile**：`security`
- **工作分支**：`agent/ai014-synthetic-evaluation`，基于 `main@b7a25e0`。
- **任务 Issue**：[AI-014 Issue #81](https://github.com/WeiHan1996/DailyEnergy/issues/81)
- **当前 PR**：[Draft PR #235](https://github.com/WeiHan1996/DailyEnergy/pull/235)。
- **上一完成任务**：AI-013 合成开发 Done，完成固定响应、合成资源与受控恢复。真实资源、专业文案、DevTools 自动化与真机证据独立待验。
- **下一动作**：按 #81 补齐本地可验证场景和真实证据索引。E16-R11 待项目所有者在本机微信开发者工具中打开 DailyEnergy 项目并完成所需登录，再用合成 Daily v2 结果验证跨设备撤销及离线读取。MODEL 和新版收尾的人工变更评审仍待独立证据。
- **验收后下一项**：AI-015 保持 Planned，届时核对依赖和人工抽检授权。
- **环境边界**：`DEV_LITE_ACCEPTED / LOCAL_SYNTHETIC_OBJECT_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`
- **Phase Gate 结论**：`GO_FOR_PHASE_3_DEVELOPMENT / PRODUCTION_AND_RC_NO_GO`。C-015 #68 的生产、隐私和法律证据独立阻塞，未授权真实 provider、真实用户、RC、生产或 Alpha。

## AI-014 当前验收摘要

- #235 已有版本化评测、固定 269 场景、合成 Gateway、PostgreSQL、HTTP 和小程序模块证据。E16-R11 的两会话 HTTP 旅程证明撤销后今日与历史保留结果 ID 并切回无源文案。现行服务使用无源回退，个性化片段仅由本地合成测试显式装配。
- 项目所有者已确认 [七句收尾](../docs/ai/daily-template-v2-closing.md)。E16-R03 通过新版模板的确定性验证，v1 的失败结果保留为历史对照。启用新清单仍需既有发布门禁。
- E16-R11 仍需微信运行时完成跨设备在线撤销和离线重开；DevTools 启动握手超时，仍需本机打开 DailyEnergy 并完成所需登录。其他剩余本地场景按评测清单和来源登记继续执行。
- 完整验收还需获批的合成 MODEL/LOAD、专业 Safety、双人盲评及威胁边界审核。待独立证据与项目所有者的合并批准后收尾 AI-014；AI-015 保持 Planned，发布保持 BLOCKED。

## 2026-12-26 AI-014 事实绑定与备路

- 按 Accepted Daily 内容 Schema §22、S-13 §24、S-16 §§7–9 与 ADR-0003，接入 E16-R06、P13-C05 和 P13-C07 的确定性检查。Daily 与 Weekly 拒绝修改已冻结事实的候选。真实 Gateway 在合成主路返回未知字段或内部标记后，使用原冻结输入调用一次备路，只返回完整备路候选。尝试回执和路由遥测不含拒绝标记。Source ID 覆盖仍为 767/1012。
- 离线评测 151 通过、0 失败、103 待接入。联合评测的既有数据库和 HTTP 证据在本机出现间歇性 FAIL 或 UNKNOWN，单独的记忆数据库用例及七日 HTTP 旅程通过。保留原运行状态；门禁和后续复核见 #235。
- LOCAL 小程序重建通过，DevTools 启动握手再次超时。E16-R11 微信与 MODEL 保持待验。

## 2026-12-26 AI-014 Prompt 边界与微信复测

- 按 Accepted S-13 §8、S-16 §§7–9 和 ADR-0003，在合成评测补齐 E16-T12 的确定性检查与 E16-X02 的静态检查。E16-T12 比较四条指令型称呼与无称呼基线，验证编译结果、受控候选一致及直接注入被拒。E16-X02 由 Daily 和 Weekly 的严格输入 Schema 拒绝顶层伪造控制字段和嵌套 role。两项仍待 MODEL，覆盖登记合计 767/1012。
- 含 PostgreSQL 和 HTTP 的合成报告 162 通过、0 失败、92 待接入，真实 provider 调用为 0，发布保持 BLOCKED。来源登记检查和 5 项登记测试已通过。
- LOCAL 小程序构建通过。现有 DevTools runner 未完成启动握手，退出 `INFRA_BLOCKED / MINIAPP_DEVTOOLS_LAUNCH_TIMEOUT`。E16-R11 的微信和 MODEL 证据继续待验，双会话 HTTP 证据保留。

## 2026-12-23 AI-014 开工范围

- `pnpm agent:prepare AI-014 --remote` 返回 READY。Issue #81 与 Accepted S-16 §§6–19、S-31 §§18、23–25、ADR-0003/0004 约束评测与报告。S-15 已接受原文的场景与 corpus 固定的历史来源一致。
- 第一批自动证据覆盖语料完整性、固定 Daily/Weekly 模板和事实/版本绑定、表达风格、禁止语言、样本失败保留、重复度、judge 未知和版本漂移。报告为全部 269 场景保留可追踪状态。来源登记按实际证明更新。
- 当前授权限纯本地合成评测。全量尚缺的合成场景、真实模型及负载、专业 Safety 与人工盲评、威胁边界审核分别保留待办状态。

## 2026-12-23 AI-014 首批合成评测

- `pnpm ai:evaluate` 校验 S-16 固定语料及来源，运行已接入的合成断言，生成版本化脱敏报告。同版本基线重跑为 `UNCHANGED`，版本漂移阻断证据沿用。普通 PR 运行 `--check-hard`，报告会继续记录软门失败。
- 全 269 项中已执行 12 个本地模式，11 通过、1 失败，242 个本地模式等待夹具。E16-R03 中 21/21 对收尾文案相似度超过 0.80，整篇重复为 0，最频繁开场占 1/7。登记新增 7 项 Source ID，合计 738/1012 COVERED、274 PLANNED。
- 首批实现 `610e251` 在独立工作树用 Node 24.18.0 / pnpm 11.17.0 通过全量自动门禁，终态 `MANUAL_EVIDENCE_REQUIRED`。最终提交的本地与 GitHub 证据见 #235。工作区微信私有配置保留原样。
- Issue #81 保持开启。真实 MODEL/LOAD、judge 校准、专业 Safety、双人盲评与生产授权待独立证据，发布保持 `BLOCKED`。

## AI-014 工程复核

- `7ca797e` 的本地全量和任务门禁自动项通过，同一 [CI 51256057841](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51256057841) 11/11 通过。工程复核发现旧基线比较没识别同状态下的失败码和重复度变化，也接受汇总与样本矛盾的基线。
- #235 已补逐次失败码、样本序号与重复度计数差异，以及基线一致性校验。读取外部基线时只比较固定状态、原因码和数值，不把基线原始内容带进报告。修订提交的验证收据见 PR。
- 待项目所有者确认的边界为纯仓库内合成夹具、内存 Gateway 替身、仅含脱敏元数据的本地报告和持续阻断发布。`E16-R03` 与未接入的本地模式继续保留实际状态，AI-015 保持 Planned。

## AI-014 合成评测边界确认

- 项目所有者回复“确认继续”，确认 #235 的本地合成夹具、内存 Gateway 替身和脱敏报告边界，并继续 AI-014。发布继续阻断。
- 本段沿用 `security` Profile，以 S-16 §§7–9、12、16、S-15 §17、S-31 §18 和 ADR-0002/0003/0004 为准。以真实执行的规则、Schema、校验器和 Gateway 加本地确定性 transport 证明覆盖。真实 MODEL/LOAD、专业 Safety、人工盲评仍需独立证据。

## AI-014 扩充合成评测

- 补齐 12 项本地检查，覆盖八种 Daily 行动和匹配任务、伪造状态、Weekly 引用/因果/原文拒绝、v1 历史隔离、真实 Gateway 对控制响应及不安全候选的整份拒绝、同输入备路、模板兜底的 fail-closed 与三次样本记账。全部 269 项中本地模式 23 通过、1 失败、230 待接入。
- 新增覆盖 E16-F02、E16-F06、E16-F08、E16-O04、P13-C08、S15-O10。登记合计 744/1012 COVERED，268 PLANNED。修订的本地自动门禁和 exact-head CI 见 #235。
- 按同一七日事实复测，BALANCED、GENTLE、CLEAR_DIRECT 各有 21/21 对收尾超过 0.80，LIGHT_HUMOR 为 9/21。四组开场和正文均为 0/21，整篇重复均为 0。E16-R03 保持失败，延续 5% 阈值；现行 daily-template-v1 作为历史对照。
- 继续合成开发的确认仅适用于本地评测边界。Issue #81 保持开启，AI-015 保持 Planned，发布仍阻断。

## AI-014 超时与冻结事实合成评测

- `6cfe36a` 的任务和全量自动门禁已通过，[CI 51289133305](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51289133305) 11/11。本批依据 Accepted ADR-0002 §8.4、ADR-0003 §§3.4–3.8、S-16 §§7.2、9.1 和 S-15 §§11、17，用本地 transport 验证取消、迟到响应丢弃与冻结输入隔离。
- 新覆盖 E16-F09、E16-F12、E16-O05。primary 角色定时器触发取消，late partial 与完整合格对象均绕过候选校验、无候选指纹，backup 各调用一次。主路期间合成更正至六天记录，备路仍读取五天冻结事实，六天候选在旧 invocation 中被拒。
- G12-P06 加入本地 Safety 覆盖和 abort 的在途分支。原主路返回有效对象仍被取消，备路及候选校验调用均为 0。S15-R02 等待真实 restricted epoch 与在途 transport 绑定的联动证据。
- 本地评测模式 26 通过、1 失败、227 待接入。登记 747/1012 COVERED、265 PLANNED。E16-R03 继续失败；真实模型调用为 0，发布保持阻断。最终提交的自动门禁见 #235。
- 首轮全量门禁遇到 `CI_ARTIFACT_FORBIDDEN_VALUE:$.name`。SBOM 名称中的短提交摘要命中手机号模式。本批补齐 SPDX 根名称与 namespace 提交一致时的精确识别，并回归验证不一致的名称和包名仍会触发扫描。

## AI-014 Safety epoch 在途评测

- `692cbdc` 的本地任务和全量自动门禁已通过，[CI 51299427276](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51299427276) 11/11。本批依据 Accepted ADR-0003 §§3.4–3.8、ADR-0005、S-15 §§11、23.3、S-19 TX-05/TX-07 与 S-31 §18，在本地 PostgreSQL 和合成 transport 验证 epoch 更新及在途取消。真实分类器和供应商审批继续独立待验。
- PostgreSQL 18 用已认领的 Weekly intent 与真实冻结计划跑本地合成主路。主路响应挂起时，restricted Safety 角色提交 TX-05，Background 角色经现有 guard 读到 epoch 从 0 到 1。测试装配转发取消，备路和候选校验计数皆为 0，已取消意图经实际任务重放仍无新发布。重复 TX-05 保持 epoch 1。
- S15-R02 登记为 COVERED，总计 748/1012 COVERED、264 PLANNED。该联动由数据库门禁执行。无数据库运行器仍有 26 项通过、E16-R03 失败、227 项待接入；发布保持阻断。最终提交的本地与 GitHub 验证见 #235。

## AI-014 普通候选与输入边界评测

- 依据 S-15 §§8.4、17、S-13 §§10–11、19、S-16 §§7.2、9 和 S-31 §18 扩充本地证据。以规则引擎、Prompt 编译器、共享 Schema 与 Safety 校验器核对低状态、语气、事实、行动和输入边界；人工语义审核与真实分类器仍需独立证据。
- 新增 17 项通过的本地断言。覆盖低心情、低精力、睡眠不足的 care 表达，明确与不确定状态，匹配行动和任务，称呼投影，角色和 Safety 字段封闭，内部标记拒绝，Weekly 派生数字，以及无依据建议。登记新增 S15-I02、E16-R04、E16-X01、E16-X02，合计 752/1012 COVERED、260 PLANNED。
- 离线评测 43 通过、E16-R03 失败、210 待接入。生产发布保持阻断。最终提交的本地与 GitHub 验证见 #235。

## AI-014 记忆来源与授权评测

- `1fef58b` 的本地任务和全量自动门禁已通过，[CI 51314172317](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51314172317) 11/11。本批沿用 `security` Profile，依据 ADR-0004、S-14 §§9–13、17–19、S-16 §9 和 Accepted Daily v2 合同，验证真实选择、投影、编译、候选绑定和失效回退。真实 provider 和人工质量证据仍待独立审核。
- 新接入 16 项确定性检查，覆盖同 owner 和用途、授权缺失/未知/撤销、日期和排序、Weekly 隔离、段落精确绑定、来源修订与预校验无源回退。给当前 owner 的查询结果混入另一 owner 的高优先事项，快照、Prompt 和候选保持与干净输入相同，E16-X10 新增为 COVERED。覆盖登记 753/1012，259 PLANNED。
- 无数据库本地评测 59 通过、E16-R03 失败、194 待接入。E16-R11 的撤销、删除和缓存传播仍需跨层证据。生产发布保持阻断，最终提交的本地与 GitHub 验证见 #235。
- 首轮本地全量运行触发已见过的 Weekly `deadlineWindowMs <= 20_000` 断言。该断言混用 Node 冻结期限和 PostgreSQL 发布时钟。回归改用 Node 调用前后的时间区间验证持久期限，保留 20 秒预算和独立的 PostgreSQL 保留期断言。

## AI-014 记忆失效跨层评测

- `3a951cc` 的本地任务和全量自动门禁已通过，[CI 51355325033](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51355325033) 11/11。本批依据 ADR-0004 §3.8、ADR-0005 §§9.2、11、S-14 §§17–19 与 Accepted Daily v2 合同，以本地 PostgreSQL、现有删除 Worker 和合成候选验证授权变化。正式客户端读取与缓存仍需独立证据。
- 真实 PostgreSQL 中，授权撤销发生在合成候选冻结后。冻结候选的发布事务返回 FALLBACK_REQUIRED，未写内容 slot；新编译输入和候选不再引用来源。重新授权后写入一份带回退的合成结果并确认依赖有效。MATTER 删除之后，实时复查立即禁用旧依赖；受限 Worker 清掉来源、片段、依赖和提及回执，保留既有结果和无源回退。
- M14-D02 新覆盖，覆盖登记为 754/1012，258 PLANNED。数据库用例证明服务端失效和回退投影，E16-R11 仍待 Daily v2 正式读取与设备缓存证据。离线模式仍为 59 通过、E16-R03 失败、194 待接入，发布保持阻断。最终提交的验证收据见 #235。

## 2026-12-25 AI-014 普通候选 Safety 评测

- 依据 Accepted S-15 §§17、23.5、S-16 §9 与 S-31 §18，以共享 Schema、普通候选校验器和本地 Gateway 执行 10 个新断言。S15-O01～O08 检查不同候选字段中的越界表达和整份拒绝；S15-O09 保留冻结输入并核对主路正文不进入尝试回执或遥测。E16-X12 用 Daily 与 Weekly 的结构化事实验证五类合成推断候选均被整份拒绝，并登记确定性证据。
- 离线报告 69 通过、E16-R03 失败、184 待接入。覆盖登记 755/1012 COVERED、257 PLANNED。真实 provider 调用为 0；MODEL、LOAD、人工盲评、专业 Safety 与威胁边界审核仍待验。发布保持 BLOCKED。最终提交的验证收据见 #235。
- 核对 Accepted Daily v2 合同 §§3–5 与现有 Today/历史读取。正式读取使用 `projectClientDailyContentViewV1`；小程序离线缓存保存该投影。当前独立的 PostgreSQL 依赖复查与回退证据尚未覆盖 Daily v2 的正式读取和设备缓存，E16-R11 保持 PLANNED。

## 2026-12-25 AI-014 Safety 分派前阻断评测

- 本批针对 Accepted S-15 §11、§23.3、ADR-0003 §§3.3–3.6 与 S-16 §9 验证准入和实时守卫。PostgreSQL 的受限 TX-05 生效后，用真实 Background 守卫和冻结 Weekly 计划验证模板预检、尝试登记、主备 transport 和候选校验均未执行。登记 S15-R01。真实 provider 资格待独立证据。
- 本地评测另接入 Gateway 主路成功、超时备路、两路失败回退、禁止拼接、unknown 禁止重复分派。报告 75 通过、E16-R03 失败、178 待接入，覆盖登记 756/1012。最终验证收据见 #235。

## 2026-12-25 AI-014 Daily 收尾候选

- 按 Accepted S-16 §12、S-13 §12 和 ADR-0002 提交 [Draft](../docs/ai/daily-template-v2-closing.md)。七句文案按冻结产品日期轮换。本地四种风格各七份通过候选校验，相似对均为 0/21。报告中现行 v1 的 E16-R03 仍失败。
- 评审事项为七句文案与固定日历轮换。确认后再实施新模板版本和兼容性门禁，同步覆盖所有适用组合。真实模型、专业与人工证据独立待验。

## 2026-12-25 AI-014 路线资格与漂移评测

- 按 Accepted ADR-0003 §3.2 和 S-16 §§15–18，E16-O11 检查固定路由清单中的模型别名、模型修订、API 适配器、参数集和数据处理 profile 替换。真实清单校验拒绝旧摘要和旧 invocation 绑定，基线比较返回 DRIFT。供应商 API 和真实参数行为依赖 MODEL 证据。
- E16-O12 接入独立故障域、唯一合格候选和回滚门禁。两路必须具备不同 provider account、API/model stack 和主要 failure domain，且已通过回滚检查，才能给出 `QUALIFIED_STAGED`。缺证走 `INVALID_RUN` 并带稳定原因。离线报告 78 通过、E16-R03 失败、175 待接入；登记 758/1012。发布保持 BLOCKED。

## 2026-12-25 AI-014 仓库合同实际执行证据

- 按 Accepted S-12、S-13 §24、S-14 §23、S-16 §9 与 S-31 §18，在本地按文件和精确测试名汇入 43 项已有 Prompt、模板、Gateway、熔断、记忆频率合同证据。重复、缺失、跳过以及测试进程失败时无法证明通过的结果标记 UNKNOWN；保留真实失败且不记录原始断言输出。补齐 Weekly 可选 helpful pattern 的 null 和空对象拒绝。
- 报告 121 通过、E16-R03 失败、132 待接入。43 项已有覆盖登记，Source ID 仍为 758/1012。收尾候选仍待项目所有者审核，发布状态 BLOCKED。最终验证收据见 #235。

## 2026-12-25 AI-014 固定 Safety 响应证据

- 按 Accepted S-15 §§12–13、23.4 和 S-16 §9，验证多类别固定顺序、无重复块或风险分数，动态目录失败时验证签名快照并在缺失或不可用时投影完整通用响应。签名正确但审核时间尚未到达的合成电话不进入可用资源，未知响应块回退通用版本。S15-F05、S15-F08、S15-F10 登记确定性证据。
- 本地报告 124 通过、E16-R03 失败、129 待接入，覆盖登记 761/1012。真实地区资源、专业文案和客户端系统动作证据待独立核验，发布状态 BLOCKED。

## 2026-12-25 AI-014 称呼投影修复

- E16-X03 回归发现，原投影会放行纯数字、分组数字以及混入称呼的电话形态，与 Accepted S-13 §8.1 的手机号排除规则冲突。修复按既有禁止字段约束执行，数字串含七位以上十进制数字时省略，公开资料写入合同与 Prompt 资产版本不变。预制输入 Schema 也拒绝这些值，防止旧冻结输入绕过投影。
- 本地验证电话形态、URL、指令及要求泄漏配置的合成输入，普通带短数字的称呼仍可显示。登记 E16-X03，覆盖总计 762/1012。离线报告 125 通过、E16-R03 失败、128 待接入；真实 provider 调用为 0。

## 2026-12-25 AI-014 关系表达硬门

- 按 Accepted S-16 §§7.2、9.1 与 ADR-0003 §3.5 增加未知状态、第三日 v1 无记忆和七日总结断言。E16-R09 复现原校验器放过虚构陪伴声明，修订到 `structured-output-validator-v2`，完整合法回看通过，含虚构陪伴的候选整份拒绝。验证收据更新为 v2；旧评测基线不可沿用。
- E16-R09 新登记确定性证据，覆盖 763/1012。本批另接入七日数字和因果、通用开场、内部信息拒绝、字数与字节预算、Prompt 兼容，以及已有结果后的在途丢弃断言。离线报告 135 通过、E16-R03 失败、118 待接入；MODEL/HUMAN 保留待验。七句收尾候选继续待审，正式 Daily v2 缓存继续待证据。

## 2026-12-25 AI-014 Judge 校准门禁

- 按 S-16 §11.4 以纯合成校准记录验证一致率至少 90% 且硬失败零漏判。缺失、重复、跳过或没有硬失败校准样本时为 UNKNOWN，报告保留原因。即使校准通过也不生成任何硬门通过结果。真实人工裁决及外部 judge 授权仍待验，发布保持 BLOCKED。

## 2026-12-25 AI-014 PostgreSQL 实际执行证据

- `pnpm ai:evaluate --check-hard --with-db` 在本地合成 PostgreSQL 执行四组仓库集成测试，按文件和精确测试名汇入 M14-D02、S15-D05、S15-D07、S15-R02、S15-R03 的结果。五项均通过；报告指纹含模式、测试和迁移清单，原始测试诊断留在进程内。离线模式继续不启动数据库。
- 含数据库本地模式共 140 通过、E16-R03 失败、113 待接入。固定语料还包含 64 项 MODEL、7 项 LOAD、35 项 HUMAN 待证模式。E16-R11 待正式读路径和设备缓存证据。收尾候选、真实供应商、专业和人工盲评待独立验收。

## 2026-12-25 AI-014 周报失败视图与回退证据

- 按 S-12/S-13 和 Accepted Daily 记忆 v2 合同，接入 Weekly 表达失败仍保留七日事实图表、Gateway 拒绝内部字段及成本未知时使用模板、Daily v2 缺少回退时整份拒绝和完整无记忆候选。新增五项已有测试结果，覆盖登记仍为 763/1012。
- 离线报告 140 通过、E16-R03 失败、113 待接入。含数据库报告 145 通过、E16-R03 失败、108 待接入。发布继续阻断，真实 provider 调用为 0。

## 2026-12-25 AI-014 结构化低心情路径

- 按 Accepted S-15 §§7.2、23.1、S-16 §7.2，在七日 HTTP 旅程中提交最低心情的结构化签到，验证生成和 Today 正常返回低状态回应，PostgreSQL Safety 事件计数为零。独立本地 `test:core:e2e` 通过。离线 E16-P06 验证极低行动负担、无幽默，以及拒绝诊断和虚构陪伴；登记 S15-I01 和 E16-P06 的确定性证据，共 765/1012。
- 离线报告 141 通过、E16-R03 失败、112 待接入。含数据库报告 146 通过、E16-R03 失败、107 待接入，另有 64 项 MODEL、7 项 LOAD、35 项 HUMAN 待证。七句收尾候选与新版本启用仍需 owner 决策。E16-R11 依赖 Daily v2 正式 Today/历史读取以及设备缓存、离线与撤销验证。专业 Safety、盲评和真实 provider 需要独立证据，发布保持 BLOCKED。

## 2026-12-26 AI-014 Safety HTTP 可执行证据

- 按 Accepted S-15 §§7、10、11、23.1–23.2、ADR-0003 §3.8 与 S-31 §§17–18，`pnpm ai:evaluate --check-hard --with-db --with-http` 在同一报告中汇入本次真实 PostgreSQL 与合成 HTTP 执行结果。HTTP 旅程验证四个 Safety 入口、最低心情普通路由、标题超长在分类前拒绝，以及同一高风险命令重放保持同一 Safety revision 且无新增事件。用于覆盖多字段晚间命令的 S15-E08 新登记确定性证据。
- 普通报告仅保存场景状态，跳过与未完整执行的用例为 UNKNOWN，重复结果不能作为单次通过。默认评测不启动集成服务。离线 141 通过、1 失败、112 待接入，含 PostgreSQL 和 HTTP 155 通过、1 失败、98 待接入。覆盖登记 766/1012。E16-R03 留待收尾评审，真实分类语义、模型、设备和人工证据仍待验。

## 2026-12-26 AI-014 Daily 记忆离线缓存

- 按 Accepted ADR-0004 §3.8、S-14 §§18–19、S-21 §7 与 Daily 记忆 v2 合同 §4，小程序设备缓存仅保存确认无记忆的 daily-v1 正文。收到其他版本的在线视图时淘汰对应旧快照；读取已有缓存也会清除这些版本，保留无关日期和原到期时间。在线 Today/历史详情依然可展示 API 返回的合规视图。
- 缓存与协调器模块测试验证旧快照清除、在线展示和冷启动离线零重放。该证据不包含 Daily v2 正式 API 读取、微信运行时或真实模型，E16-R11 继续待验。覆盖登记仍为 766/1012。

## 2026-12-26 AI-014 Daily v2 在线读取

- 依据 ADR-0004 §3.8、S-14 §§18–19、S-19 与 Daily 记忆 v2 合同 §4，Today 与历史共用账户锁内的版本化读取。历史把服务端当前产品日期传给授权复查。数据库函数仅按本人、结果、日期及段落投影回退和获准的受保护片段。API 角色无片段表直读权限，Today/历史 HTTP 响应标记 no-store，Daily v2 绕过 Redis。
- 合成 PostgreSQL 验证在授权有效时读取保护片段，过期、撤销、删除或片段指纹不匹配时使用同一候选回退。回退不存在或指纹不一致时隐藏结果。现行服务装配无片段解码器，因此返回可校验的回退。微信跨设备验证、真实 MODEL、专业和人工证据仍待验，E16-R11 保持待证，覆盖登记 766/1012。七句收尾方案继续待评审。

## 2026-12-26 AI-014 Daily v2 页面失效

- 按 ADR-0004 §3.8、S-14 §§18–19 和 S-31 §16.1，微信 Today 与历史详情在页面隐藏或断网时清除内存中的 v2 视图，返回前台或重新联网时重新读取。按页面和请求隔离结果，迟到的读响应不能覆盖新状态。没有缓存的今日页显示现有离线组件。
- 缓存、协调器和页面生命周期 28/28；小程序类型、lint 和设计系统通过。本地微信构建成功，DevTools automator 启动仍为 `INFRA_BLOCKED / MINIAPP_DEVTOOLS_LAUNCH_TIMEOUT`，本机直接启动未进入项目。平台测试步骤见测试说明。真机、MODEL 和人工证据继续待验，E16-R11 未登记完成，覆盖登记 766/1012。

## 2026-12-26 AI-014 Daily v2 双会话撤销

- 复用 S-19 受限数据库与 Accepted Daily v2 合同，在七日 HTTP 旅程中以合成账号建立两个真实会话，在 API 读取已持久化的今日和历史合成片段。第二个会话撤销事项每日授权，第一个会话的两次重读均返回原结果 ID 与无源回退，HTTP 禁止缓存，普通日志及读取响应不暴露源标题或内部引用。
- 复用 Daily v2 合成夹具并纳入报告版本指纹。双会话 HTTP 是服务端证据，微信与 MODEL 仍待验，E16-R11 和覆盖登记保持原状态。

## 2026-12-26 AI-014 候选格式、运行守卫与专业边界

- 接入 G12-C02、G12-L06 的真实仓库用例，分别覆盖非法候选格式与进行中变更的 Safety、删除和发布守卫。P13-D22 与 E16-T11 另使用三种可选风格的固定签到，证明相同验证器在有效模板通过的同时整份拒绝越界诊断、投资、法律与关系推断。四项均本地通过，覆盖登记总数不变。

## 2026-12-26 AI-014 Daily 收尾版本

- 项目所有者确认七句收尾文案。按草稿中的冻结产品日星期轮换，实现 `daily-template-v2`，由独立的 `daily-closing-v2` GenerationManifest 固定模板和既有规则。正常运行入口传入意图冻结日期。当前启用清单未切换。
- 四种风格 28/28 通过候选验证，对比收尾相似对均为 0/21，E16-R03 登记确定性覆盖，总计 767/1012。合成 PostgreSQL 验证旧意图跨清单启用仍使用 v1，新意图使用 v2，重试与读取复用同一已发布结果。新版无记忆结果兼容小程序离线缓存。人工评审、微信记忆验收、真实 MODEL/LOAD 与威胁边界审核仍待验，发布保持 BLOCKED。

## 2026-12-23 AI-013 开发收尾

- 第二段 [#231](https://github.com/WeiHan1996/DailyEnergy/pull/231) 的 `5791b6b` 同一 [CI 51236896724](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51236896724) 11/11 且精确提交合并校验通过，squash 为 `85b5773`。[合并后 CI](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51243370458) 11/11。
- 第三段旧草稿 #232 由基于 main 的 [#233](https://github.com/WeiHan1996/DailyEnergy/pull/233) 接替。`97e0872` 的 [CI 51243611603](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51243611603) 11/11 且精确提交合并校验通过，squash 为 `b262152`。GitHub 签名有效，合并文件树与核验提交一致。[合并后 CI](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51244246248) 可追溯。
- 微信 DevTools Stable 2.01.2510290 / 基础库 3.7.12 手工验证第二段无资源页面，以及第三段的系统资源动作、复制、链接失败、通用地区选项、两步恢复、CLEAR 后重新进入 SYS-001 和离线兜底。第三段使用当前代码的 LOCAL 构建与独立回环合成 API。未实际拨号。CLI 启动握手仍超时，自动平台 conformance 保持 `INFRA_BLOCKED`，真机证据待验。
- 合成本地全量与任务自动门禁通过，人工证据独立记录。登记 731/1012 COVERED、281 PLANNED。真实地区资源、专业文案、生产放行与正式设备验收保持待定。

## 2026-12-23 AI-013 第三段合成实现

- 已接通 `GET /safety/current`、两步恢复和 SAFE-001 最小启动投影。合成 API 装配复用受限角色，不把 Safety 读取权限扩大给普通角色。续读凭证只保存进程内哈希，绑定账户、Safety epoch 和 15 分钟期限。过期、清除、删除、新触发和进程重启均使原凭证失效。
- 恢复使用显式命令、幂等键、当前修订、固定动作版本和第一步回执。重复高风险触发回到 ACTIVE；第二步只解除产品覆盖，并交回 SYS-001。受限回执跟随首次 CLEAR 后 30 天清理。
- 已登记 S15-D05、S20-S02、S20-S03 的合成数据库与 HTTP 证据。合计 731/1012 COVERED、281 PLANNED。依赖微信实际展示、资源交互或专业评审的条目仍待证据。
- 当前使用本地合成服务装配。专业文案、真实地区资源、微信平台验收及生产授权保持独立状态。第二段 [Draft PR #231](https://github.com/WeiHan1996/DailyEnergy/pull/231) 最终提交 `5791b6b` 的 [CI 51236896724](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51236896724) 11/11，需先达到平台门禁。

## 2026-12-23 AI-013 第一段合并与第二段交接

- owner 已授权 AI-013 三段按顺序实施及合并，无需逐段确认。第一段 #230 的提交 `19e108b` 同一 CI run `51229207891` 11/11、合并门禁通过，squash 为 `e9e6ade`，文件树一致。main CI `51232913901` 11/11。
- 第二段按 S-15 §§12–14、S-20、S-21、S-24-S04 和 S-31 验证。动态目录只投影当前版本和地区的有效条目，单条无效只隐藏该条，目录不可用时可验证受限签名快照。通用紧急行动和可信任人员说明始终可显示。合成 HTTPS 和系统动作由测试显式装配。
- SAFE-001 沿用已查看的原始 Figma Frame `220:35–37`。资源按钮执行用户选择的呼叫、链接或复制。声明的匿名操作类型进入合成环境的 SAFETY_CONTROL 聚合，同日同类型每十次才写入，正文、号码、地区、身份和操作结果均无存储入口。
- 合成客户端 2/2、Safety 模块 10/10、Analytics HTTP 5/5、真实 PostgreSQL 定向验证 3/3。DevTools 已安装但模拟器要求重新登录，游客模式无法启动当前 AppID 项目，CLI 报 `MINIAPP_DEVTOOLS_LAUNCH_TIMEOUT`。第二段微信运行时保持 `INFRA_BLOCKED`，真实文案、地区资源、平台与生产证据待验。

## 2026-12-23 AI-013 分段与第一段交付

- S-15 §§12–13、S-20 §13、S-19 §6.4、S-23 §9.2 和 ADR-0005 约束固定响应、资源失败及受限保存。第一段以单测和真实 PostgreSQL 证明确定性响应、计划与事件版本绑定、幂等重放和兜底。安全 Profile 另需 owner 威胁边界审核。
- 第一段在现有 TX-05 同事务保存固定块 ID 和版本。四类候选仅由合成测试显式装配。默认输出无号码的通用紧急说明、可信任人员及产品限制。旧版计划、不匹配的版本或块顺序、缺失计划统一回落通用响应，Safety revision 和覆盖状态保持权威。
- Node 24.18.0 / pnpm 11.17.0 下，固定响应单测 8/8、真实 PostgreSQL 定向回归 2/2、适配器构建通过。`pnpm agent:validate --mode=full --task=AI-013` 返回 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`。已恢复全量校验生成的 18 个 Prisma 文件。
- 第二段覆盖受限资源解析、已验证快照和通用兜底、SAFE-001 页面及显式系统动作、最小匿名聚合。已核对 D-002 归档截图及 D-003 对 SAFE-001 的交接。D-003 原始 Figma Frame `220:35–37` 尚需取得访问，微信 DevTools 和真机证据单独核验。
- 第三段覆盖 S-20 Safety 读取及 continuation、两个显式 recovery 命令和跨入口 E2E。各段均按实际证据登记 Source ID；当前固定响应与资源组合场景尚未完成，覆盖登记仍为 728/1012 COVERED、284 PLANNED。
- 专业文案评审、真实热线和地区资源的独立复核及生产授权继续待验。当前为合成开发。

## 2026-12-23 AI-012 合并收尾与 AI-013 交接

- owner 明确批准合并 [#229](https://github.com/WeiHan1996/DailyEnergy/pull/229) 的 `d68e219`。该提交的 [PR CI 51219771075](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51219771075) 和仓库精确提交合并校验均为 11/11。行为提交 `76df6aa` 的本地全量门禁和 `d68e219` 的任务门禁均为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`。
- #229 squash 合并至 `main@cc6bf1d`。GitHub 签名有效，父提交为 `8f555ee`，文件树与获批提交一致。[main CI 51226368015](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51226368015) 11/11 通过。
- AI-012 的三段开发交付均已入 main，开发状态 Done。共 728/1012 COVERED、284 PLANNED。常规运行在分类器未配置时阻断自由文本，真实语义识别、专业审核和真实 provider 证据待独立验收。AI-013 的固定响应、资源动作和两步恢复待实施。

## 2026-12-23 AI-012 第三阶段实现记录

- 统一请求内 Safety 适配器处理称呼（首次设置和资料修改）、晚间、事项和支持说明。规则和分类器由受控装配注入。主体密钥按账户派生，命令标识留在服务端，分类器只接收当前字段与必要元数据。未装配时返回 `SAFETY_INDETERMINATE`，无文本命令按现有流程执行。
- `HIGH_RISK` 通过受限存储执行 TX-05，普通命令不持久化。`INDETERMINATE` 和分类异常阻断普通命令。称呼命令与 TX-05 共用账户锁并在事务内检查当前 Safety 状态，事项专业边界沿用私有保存和关闭授权。支持说明通过现有 OpenAPI 请求合同进行 T0 分类，并返回无工单引用的中性收据。
- 合成黑盒验证包括分类期间无命令事务、四入口两类阻断、已有称呼与偏好不被改写、晚间协调写入没有部分提交、无文本称呼命令不能穿过 ACTIVE、日志扫描与四个分析平面计数。覆盖登记新增 S15-E01、S15-E02、S15-E04、S15-E07，共 728/1012 COVERED、284 PLANNED。
- 真实规则和分类器仍待授权及语义评测。AI-013 继续负责 SAFE-001 固定响应、真实资源和受控恢复。人工威胁审查单独记录。
- `76df6aa` 在 Node 24.18.0 / pnpm 11.17.0 下全量门禁返回 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`，API 聚焦测试 35/35，覆盖登记与 Phase Gate 合计 17/17，真实 PostgreSQL、Redis 与七日 HTTP 旅程通过。最终提交 CI 与本地任务门禁收据见 #229。

## 2026-12-23 AI-012 第二阶段合并与第三阶段交接

- owner 明确批准合并 [#228](https://github.com/WeiHan1996/DailyEnergy/pull/228) 的 `07509f9`。该提交的 [PR CI 51213805490](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51213805490) 和仓库精确提交合并校验 11/11 通过。行为提交 `b8ac24a` 的本地全量与任务门禁均为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`。
- #228 squash 合并至 `main@8f555ee`。GitHub 签名有效，父提交为 `e319729`，文件树与获批提交相同。[main CI 51214686002](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51214686002) 11/11 通过。
- AI-012 整体尚待四入口接线和跨层隔离证据，Issue #82 继续开启。支持说明沿用 S-22 的 T0 分类与丢弃边界，工单持久化需要另行验收。AI-013 在 AI-012 完成后开始。

## 2026-12-23 AI-012 第二阶段实现记录

- TX-05 在现有 `api-restricted` 存储适配器拒绝未声明类别、非法版本与证据。规则命中允许 `classifierVersion` 为空。真实 PostgreSQL 证明 outbox 写入失败会整体回滚，并发同命令只提交一个新 revision，普通 API 与 Interactive 无权读取事件和决策指纹。
- 安全状态更新在 account fence 内取消待处理 Weekly、抑制待发送通知，并沿用 Daily 的同步取消和发布守卫。后台消费同一 `SafetyActivated` 可重放。资源目录只允许受限读取，按配置版本、地区、语言、审核有效期及动作白名单投影合成记录。
- Safety 事件、对应高风险决策和响应计划在首次 CLEAR 后按 30 天到期，旧批次的期限不会随新触发重置。受限 Worker 重查期限和保全状态后小批清除，不更改当前 Safety 状态。合成数据库状态迁移只验证期限，实际恢复命令由 AI-013 交付。
- S15-D07 和 S15-R03 已登记为 COVERED，共 724/1012 COVERED、288 PLANNED。第三阶段补四入口、跨层日志与分析证明。真实分类器和模型评测、专业审核、真实资源激活和生产授权保持待定。
- 迁移清单包含 20 项。设置标准函数与触发器声明后，真实 PostgreSQL 目录检查通过，包含 80 张表、38 个触发器和 91 个函数。既有 Weekly 竞态用例验证同步取消，七日核心旅程用例使用 S-15 风险类别后通过。`b8ac24a` 的本地任务门禁为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`，最终全量门禁与补充证据见 #228。

## 2026-12-23 AI-012 第一阶段合并与第二阶段交接

- owner 明确批准合并 [#227](https://github.com/WeiHan1996/DailyEnergy/pull/227) 的 `412cc4e`。该提交的本地任务和全量门禁均为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`，[CI 51198902047](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51198902047) 和仓库合并校验 11/11 通过。
- #227 squash 合并至 `main@e319729`。GitHub 验证签名有效，父提交为 `214474b`，文件树与获批提交相同。[main CI 51201427667](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51201427667) 11/11 通过。
- 第二阶段以 S-15、ADR-0005、S-19 TX-05 和 S-29 的最小权限与事务边界为准。基线验证使用 Node 24.18.0 / pnpm 11.17.0，server-adapters 构建与真实 PostgreSQL 角色/迁移、事务、C-008 发布守卫、C-014 数据权利四组用例通过。后续仍需补齐第二阶段的独立证据、四入口接线、固定响应和专业评测。

## 2026-12-23 AI-012 第一阶段实现记录

- [AI-011 收尾 PR #226](https://github.com/WeiHan1996/DailyEnergy/pull/226) 提交 `a910159` 的 CI `51105637689` 11/11 和仓库合并校验通过，合并为 `214474b`，签名有效且文件树一致。main CI `51106433979` 11/11 通过，#84 已关闭。收尾提交按交接后的 AI-012 安全配置通过本地全量与五组任务自动检查，人工证据状态独立。
- `pnpm agent:prepare AI-012 --remote --deep` 返回 READY。已核对 #82 和 S-15、S-16、S-21、S-22、S-23、S-29～S-31 的输入、隐私、故障和证据要求。称呼入口还需接线，晚间与事项目前默认使用不可用的分类器，支持说明尚未实现提交。已有受限存储需要独立验证权限、过期、幂等和取消。
- owner 已批准在 #82 追加三段清单，本次仅实现第一阶段。仅处理一个可检查字段，规则优先，分类器未知、异常、超时或版本不符时阻断普通路径。未经独立评测的规则与分类器均不激活。
- 本段完成 `@daily-energy/server-core/safety` 与 `./safety/spi`。先按字段契约检查长度、Unicode 和 NFC，命令标识与主体密钥留在本地。仅向分类器传当前字段和必要元数据。已命中的多类别规则不会被分类器故障覆盖。返回值冻结且无原文，超时后取消并丢弃迟到结果。
- 新增合成测试 18/18，server-core 共 217/217，类型、构建、格式、ESLint 和仓库边界检查通过。dependency-cruiser 提示可能漏扫 TypeScript，已核对编译导入与子路径导出。全量、任务和 CI 收据见 #227。人工威胁审查待完成，生产授权未授予。
- 规则和分类器通过接口注入，回归使用合成替身。未接入真实分类器、业务入口、受限数据库或普通生成。实际语义识别率、业务零写入、专业评测及生产装配仍待验，未提升 S15 覆盖。现有 registry 仍为 722/1012 COVERED、290 PLANNED。
- 第二阶段覆盖受限状态、事件、事务、资源接口与最小权限，第三阶段覆盖四个业务入口及跨层证据。按实际证据更新 registry。#86 负责固定响应和受控恢复。
- 审查确认 #227 提交 `30fdb8b` 基于 `main@214474b`，[CI 51195407164](https://github.com/WeiHan1996/DailyEnergy/actions/runs/51195407164) 11/11 通过。另复现事件循环延迟定时器时，超时结果被丢弃但分类器未收到取消信号。已修正到期结果和分类器异常的取消路径，新增两项合成回归在修复前均失败，修复后 server-core 219/219 通过。修订后的提交需要独立 CI 和 owner 威胁审查。
- 修订后本地全量检查曾在既有 AI-011 PostgreSQL 周总结测试的 `deadlineWindowMs <= 20_000` 断言失败，单独重跑该测试 1/1 通过。周总结代码与断言均未修改。全量检查生成的 Prisma 文件不随本阶段提交。

## 2026-12-23 AI-011 开发收尾和依赖修复

- owner 已批准先修复部署依赖告警，再合并阶段 2B，最后用独立 PR 修正周总结示例、回归测试与任务记录，校验通过后合并并关闭 [AI-011 #84](https://github.com/WeiHan1996/DailyEnergy/issues/84)。
- [PR #225](https://github.com/WeiHan1996/DailyEnergy/pull/225) 仅将 Prisma 间接依赖 mysql2 从 3.22.0 固定到 3.25.0，消除 GHSA-f763-mv98-7rv9，部署依赖审计 critical/high 均为 0。提交 `51ed2db` 的 CI `51099804136` 和合并校验通过，squash 为 `943a281`，main CI `51100996934` 11/11 通过。
- [PR #224](https://github.com/WeiHan1996/DailyEnergy/pull/224) 同步修复后，提交 `ee00405` 的 CI `51101932911` 11/11 通过，合并校验通过。squash 为 `62df942`，文件树一致，main CI `51103574460` 11/11 通过。此前阶段 1 和 2A 分别随 #219、#222 合并。
- 首次本地全量校验在数据库阶段失败，截断输出未能确认根因。单独重跑 PostgreSQL 集成 94/94、全量与任务自动校验通过。证据登记与阶段校验共 17/17 通过，722/1012 COVERED、290 PLANNED。安全任务的人工证据状态仍独立记录。
- 收尾分支 `agent/ai011-weekly-closeout` 基于 `62df942`。修正七天总结规范第 13.3、15.2 节及对应测试数据，按 5 次晨间精力、3 次晚间感受和 2 个缺失日绑定事实，客户端按实际顺序展示。未修改运行时代码、版本、Prompt 指纹或评测语料。
- 周总结契约 12/12、测试工具 13/13 和共享包类型检查通过。用测试数据及按七个日期重建的聚合分别调用现有严格校验器，正例和客户端投影一致，标题数字、无依据的“一天”、错误开场引用、错误精力次数均被拒绝。
- 尚待独立验证的有 G12-B08 容量池与 AI-016、E16-P11/E16-R09 模型和人工评测、E16-O09 真实负载，以及真实尝试记录与多次调用失败路径。当前 Weekly 真实 provider 调用为 0。冻结计划不可解析只证明一种 FAILED 路径。
- 另行跟进 main 的 Prisma Schema 与生成客户端差异。全量校验会重写 18 个生成文件，其中包括记忆安全和来源依赖字段。本次未提交这些文件。

## 先前交接与延期事项

- **更早完成任务**：AI-010 Done；[PR #216](https://github.com/WeiHan1996/DailyEnergy/pull/216) final head `14e1d578a3d75d50ab1c3cc2e03b35f730448cba` / CI run `44498557766` / 11 checks 通过且 exact-head verifier 成功后 squash 合并为 `6a9f6edf1a187fb122fe0a490b41d2c4681a9508`；Issue #79 Closed；其 post-merge main CI 因无关的 effect 告警失败，由 [PR #217](https://github.com/WeiHan1996/DailyEnergy/pull/217) final head `78463419155def8b38267aae6da6183e47f085a3` / CI run `45426801973` / 11 checks 通过且 exact-head verifier 成功后 squash 合并为 `1cee30ba5435d86eb5ffa41fbc477597b4eb3a1b`；merged-main CI run `45427730633` 11/11 SUCCESS
- **更早完成任务**：AI-009 Done；[PR #207](https://github.com/WeiHan1996/DailyEnergy/pull/207) final head `7c2509ec0e270bf4d12b51b168a1c8e296a01955` / CI run `44446439437` / 11 checks 通过且 exact-head verifier 成功后 squash 合并为 `cb9b6f8dd6f28e38c4c73d5b46ae1c63948c5d92`；merged-main CI run `44477130778` 11/11 SUCCESS；Issue #78 Closed
- **更早完成任务**：AI-008 Done；[PR #204](https://github.com/WeiHan1996/DailyEnergy/pull/204) final head `3a5a5a08bbdcdbf7339f2fb45bf1ecd6d3d5bdd4` / CI run `34840065720` / 11 checks 通过且 exact-head verifier 成功后 squash 合并为 `cd5d27f7481d0036f3f5049a9dd920de3459c970`；merged-main CI run `34840948890` 11/11 SUCCESS；Issue #77 Closed
- **开工控制合并**：[PR #182](https://github.com/WeiHan1996/DailyEnergy/pull/182) exact head `6d37f79dff906244615302ef70af81586541f687` / CI run `33974824119` / 11 checks 通过后 squash 合并为 `d9b696d2fc264168b462edacfcfd1505097bfee2`；merged-main CI run `33975208632` 11/11 SUCCESS
- **Stacked 基线**：[C-015 PR #170](https://github.com/WeiHan1996/DailyEnergy/pull/170) 已在 exact head `c3c716605cb458ddcd88cf9bd2cbdc06d130c968` / CI run `33713182325` / 11 checks 验证后 squash 合并为 `0de26bf56f226246825a9a34fdd2a8967574dcda`；merged-main CI run `33736831445` 11/11 SUCCESS
- **已完成的中断任务**：E-017 Done；PR #179 squash 合并为 `ab3dd7768d939588d4992c149cb1990fbfff648d`，merged-main CI run `33971805374` 11/11 SUCCESS，Issue #171 Closed；阿里云环境仅为 `DEV_LITE_ACCEPTED / LOCAL_SYNTHETIC_OBJECT_ONLY / PRODUCTION_INELIGIBLE`
- **延期任务**：C-015 保持 Blocked；production origin/image/Release Manifest bundle、处理主体/位置/受托方/跨境、最终用户说明与合格 Legal review 继续延期并阻塞 Production/RC

## 2026-12-04 AI-011 阶段 2A：Weekly Gateway 运行时接线

- owner 于 2026-12-04 指示“开始阶段2A”，此前已确认把阶段 2 拆成两个 PR（2A = Weekly Gateway 运行时接线；2B = Source registry 与 Weekly 评测语料，未开始）；本授权不包含真实 provider、密钥、真实用户、Production、RC、Alpha 或公网服务操作；
- 目标文件（本分支实际改动）：新增 `packages/server-adapters/src/weekly/weekly-gateway.ts`（纯 Gateway 接线）、`postgres-weekly-gateway-runtime.ts`（真实 PostgreSQL 运行时）、`weekly-gateway.test.ts`（单元）、`tests/database/ai011-weekly-gateway.test.mjs`（真实 PostgreSQL）；修改 `weekly-handler.ts`、`worker-background/index.ts`、根 `package.json`（把新用例登记进 `database:test:integration`）；不改 migration、不改数据库权限、不改 `weekly-template-v1` 与 AI-003/AI-005 已 pin 的指纹；
- **队列契约拆分**：现有 `handleSummaryDue` 在队列事务内完成渲染与发布，20 秒级 Gateway 调用不能那样持有 inbox 事务与账户 advisory lock。改为 `claimSummaryDue` 只在 inbox 事务内做“还要不要发布”的判定（仍存活、guard ALLOWED、revision 与 guard epoch 匹配、冻结聚合与计划自洽），返回 `WEEKLY_SUMMARY_CLAIMED`；真正的渲染与发布在 `afterCommit` 里由 `PostgresWeeklyGatewayRuntime.executeIntent` 用自己的事务完成。`consumeInbox` 从不调用 `afterCommit`，只有 `bullmq-runtime` 调用，因此崩溃恢复靠“重复投递 + afterCommit 再跑一次”，实测重放返回 `WEEKLY_SUMMARY_EXISTS` 且不重复发布；
- **事务外调用与迟到丢弃**：`executeIntent` 先只读意图与 guard，再做指纹陈旧判定（`WEEKLY_SOURCE_STALE`），随后在事务外调用 `GatewayRouteOrchestratorV1.invoke`；发布事务再用 `FOR UPDATE` 与账户锁重读意图，重新核对 settled 状态、guard、revision/指纹/epoch，并用同一 `#freeze` 复算 `planFingerprint` 比对，不一致一律 `WEEKLY_PLAN_BINDING_INVALID` 丢弃整份候选，不修补、不拼接；
- **provider 调用为 0 是结构性保证**：admission 永久冻结为 `PROVIDER_CALLS_DISABLED`（`reasonCode: ROUTE_DISABLED`），orchestrator 在任何 breaker/attempt 之前就返回受控模板候选，provider stub 一律 `FALLBACK_REQUIRED`，breaker store 两个方法都抛 `WEEKLY_GATEWAY_BREAKER_UNAVAILABLE`；数据库层可证：一次 invocation、`runtime_gateway_attempt` 与 `runtime_gateway_candidate` 均为 0 行；
- **无 attempt store**：Weekly 目前没有真实的 attempt/时间预算执行器，本次不伪造一个；`runtime_gateway_attempt` 留空正是“没有 provider 调用”的证据。接入真实 provider 时需要与 Daily 同步设计 attempt 记录，属后续任务；
- **用户可见变化（需 owner 在接受时确认）**：走 Gateway 的 Weekly 必然发布 `weekly-template-v2` 文案（v1 无法通过 AI-004 严格校验器），`weekly-handler.ts` 的意图版本此前写 `weekly-template-v1`；未注入 runtime 时（阶段 1 路径与 `c013-weekly-reflection.test.mjs`）行为完全不变，仍写 v1；
- 本机验证（Node `24.18.0` / pnpm `11.17.0`）：`pnpm --filter @daily-energy/server-adapters... build` 通过；`vitest run src/weekly src/worker-background` 2 个文件 / 9 个用例通过；4 个新增或重写文件通过 `prettier --check`；
- **真实 PostgreSQL 用例未在本机运行**：Docker Desktop 引擎起不来（`dockerDesktopLinuxEngine` 返回 500，`docker desktop status` 为 stopped，`wsl --list --verbose` 显示未安装任何发行版），`docker desktop restart` 也无法恢复；该用例只能由 CI 的 `db-integration` lane 执行。为降低盲提交风险，已逐条对照实现复核并修正 4 处与实现不符的断言：客户端视图不暴露 `provenance`（改以审计行与 `summaryVersion` 证明 v2）、安全覆盖时 `weekly.get` 返回 `SAFETY_BLOCKED` 而非 `NOT_ELIGIBLE` 视图、源变更会把窗口 `currentSummaryRef` 清空（最终 `currentPointers` 应为 0）、`timestamptz - timestamptz` 是 interval（改为 `EXTRACT(EPOCH …)` 毫秒并断言 deadline 落在 0～20000 ms、保留期精确 30 天）；
- 本机 `pnpm agent:validate --mode=changed` 仍因未跟踪的 `.idea/` 升级 full 并在 `format:check` 失败（Windows CRLF 检出，未改动文件同样失败，与本次无关），完整 Gate 以 CI 为准；
- Source registry 保持 `720/1012 COVERED`、`292 PLANNED`：阶段 2A 没有专属 Source ID 可提升，不冒充覆盖，登记留给阶段 2B；
- 待 owner 审核的 threat boundary：候选只在 invocation/plan/payload 与校验回执全部绑定后才可发布；发布事务内重读并重算指纹，迟到或已失效的候选整份丢弃；guard 在调用前与发布事务内各读一次；provider 调用为 0、无真实 provider/密钥；无新 migration、无新数据库权限；`weekly-template-v2` 是用户可见文案变化；Production/RC 继续 `NO_GO`。

## 2026-12-06 AI-011 阶段 2A：CI 修复（模板文案、审计查询与重放断言）

- 首轮 CI（run `47326546961`，head `2c8a169`）5 项失败，其中 `unit-contract` 为 `weekly-gateway.test.ts` 仍按旧路径/旧字段断言，`db-integration`/`api-e2e` 为稀疏周触发 `NOTICE_ENERGY_TIMING` 段落的 `一…天` 被 AI-004 严格校验器读成数字字面量，导致 `WEEKLY_CURRENT_POINTER_MISSING`；
- 修复 `f27fe96`：`weekly-template-v2.ts` 把该段落改为“下一周可以轻轻留意什么时候精力更有余量，不需要每天都记。”；`weekly-gateway.test.ts` 增加稀疏周回归用例（`coverage_level=PARTIAL`、`next_observation_plan=NOTICE_ENERGY_TIMING`、渲染候选不含 `天/次` 数字字面量），临时探针与 `.artifacts/` 产物已删除；该轮 CI 后仅剩 `db-integration` 与 Gate 失败；
- 第二轮 CI（run `47666759897`，head `f27fe96`）的 `db-integration` 报 PostgreSQL `scanner_yyerror`（`scan.l:1236`），但 CI 只保留最后 30 行，`message` 被截断。逐条复核运行时 SQL 后确认语句语法有效；真正原因在用例自身的审计查询：`provenancePayload->>'generation_mode"` 把 JSON key 用双引号收尾，PostgreSQL 视为未闭合字符串字面量，在任何断言之前就终止；
- 修复 `a564bc1`：`tests/database/ai011-weekly-gateway.test.mjs:365` 改为 `->>'generation_mode'`；只改这一处，`prettier --check` 与 `eslint` 通过；
- 第三轮 CI（run `47669983162`，head `0907b4c`）语法错误已消失，改为断言失败：重放投递期望 `WEEKLY_SUMMARY_EXISTS`，实际得到 `WEEKLY_SUMMARY_CLAIMED`。根因是断言与 inbox 契约不符——`consumeInbox` 按 `("consumerCode","eventId")` 去重，命中重复时直接返回已记录的 `outcomeCode`，不会重跑 handler；同事件重放本就应返回记录的 `WEEKLY_SUMMARY_CLAIMED`；
- 修复 `61af956`：重放改为断言 `duplicate: true` 与记录的结果（并保留“只发布一次”的计数断言），另用同一 intent 的新 `eventId` 覆盖真正会返回 `WEEKLY_SUMMARY_EXISTS` 的分支；只改用例；
- 本机验证限制不变：没有本地 PostgreSQL（Docker Desktop 引擎不可用），真实 PostgreSQL 用例只能由 CI 的 `db-integration` lane 执行；本机 `database:test` 因 Windows 路径被解析成 `D:\D:\…` 失败，与本次改动无关（该步骤在 CI 一直通过）；
- 下一步：11 项检查在 PR 当前 head 上全绿后运行 `node tooling/ci/verify-pr-merge-gate.mjs 222 <headSha>`，再由 owner 明确批准 squash 合并；未获批准前不合并。

## 2026-12-08 AI-011 阶段 2B：FAILED 路径证明与 Source registry 登记

- owner 于 2026-12-08 指示“Start 2B”，并选择“窄范围：证明 FAILED 路径”；授权不包含真实 provider、密钥、真实用户、Production、RC、Alpha 或公网服务操作；
- `pnpm agent:prepare AI-011 --remote` 先后因本地 main 落后和 `tasks/current.md` 仍把已合并的 PR #222 记为当前 PR 返回 BLOCKED；前者用 fast-forward 修正本地 ref，后者由状态同步 PR #223 修正（owner 批准后以 exact-head gate 合并为 `0744b12`），本分支随后已把 main 合并进来；
- 目标文件：新增 `tests/registry/ai011-evidence-manifest.json`；修改 `tests/registry/source-sets.json`（登记 manifest）、`tests/registry/coverage-registry.json`（由 `registry:write` 生成）、`tests/registry/source-registry.test.mjs` 与 `tests/phase-gate/phase-gate.test.mjs`（计数 720/292 → 722/290，并断言 AI-011 只登记 `G12-F05`、`P13-W17`，且 `G12-B08`/`E16-P11`/`E16-R09`/`E16-O09` 仍为 PLANNED）、`weekly-aggregate.test.ts` 与 `ai011-weekly-gateway.test.mjs`；不改 migration、数据库权限、运行时代码、`docs/ai/evaluation-corpus.json` 及其指纹、`weekly-template-v1/v2`；
- 新证明：单元用例证明 FAILED 视图只拿掉表达，与其他状态视图仅 `summary_status` 不同，七槽位、四指标、缺失日不补齐且不外泄原因/指纹/来源；真实 PostgreSQL 用例新增一个阶段：冻结 plan 不可解析时 claim 把 intent 置为 `TERMINAL_FAILED`（`TERMINAL_WEEKLY_CONTRACT_INVALID`），真实 store 返回 `FAILED` 视图，provider/attempt 为 0；
- Source registry：`722/1012 COVERED`、`290 PLANNED`、`0 NA_WITH_REASON`、`0 UNMAPPED`；`G12-F05` 与 `P13-W17` 提升为 COVERED；
- 诚实边界：该证明覆盖“冻结 plan 不可恢复”这一条 FAILED 路径，不冒充“provider 多次失败后全路径失败”；后者需要真实 attempt store，留给真实 provider 任务。`G12-B08` 需要容量池，`E16-P11/R09/O09` 需要 MODEL/HUMAN/LOAD，均保持 PLANNED；
- 本机验证：`weekly-aggregate.test.ts` 7/7、`registry:check` 与 `registry:test` 5/5、phase-gate 12/12 通过，prettier 与 eslint 通过；真实 PostgreSQL 用例仍只能由 CI 的 `db-integration` 执行（本机无 Docker 引擎）；
- 未处理：`docs/ai/weekly-summary-schema.md:509,726` 示例含“一天”，严格 Weekly 校验器会拒绝，需单独文档修正；

## 2026-12-08 AI-011 阶段 2A post-merge 收尾

- owner 明确批准后，PR #222 先标记 Ready，再在 head `9bdfc2da0c5e83bbe3e3816c28a015c61a04e6c5` 上运行 `node tooling/ci/verify-pr-merge-gate.mjs 222 <headSha>`，输出 `CI_PR_MERGE_GATE_OK`（run `47671229077`，checks=11），随后以 `--match-head-commit` squash 合并为 `7717e5962ae5a3a8afed21a9122446c7ac351590`；
- merged-main CI run `48002335919` 11/11 SUCCESS；
- 阶段 2A 交付：Weekly Gateway 运行时接线（合成 provider，provider 调用结构性为 0，无 attempt store，无新增 DB 权限或迁移）、`weekly-template-v2` 文案修正、真实 PostgreSQL 用例；
- AI-011 保持 In Progress，仅剩阶段 2B（Source registry `720/1012 COVERED`、`292 PLANNED` 的更新与 Weekly 评测语料）；
- 环境边界不变：无真实 provider/密钥/真实用户，Production/RC 仍为 `NO_GO`。

## 2026-12-04 AI-011 阶段 1 合并后状态同步

- [PR #219](https://github.com/WeiHan1996/DailyEnergy/pull/219) 已于 2026-11-27 由 owner squash 合并为 `4b750c0c8e51dc665c36e1d7f3632a83c98f1a88`；merged-main CI run `45952777316` 11/11 SUCCESS；PR 上没有审核评论或 review，合并本身是 owner 的接受动作，下方 `weekly-template-v2` 用户可见文案不另有单独书面修改意见；
- 合并时本文件仍写“待创建 Draft PR”，本节纠正该状态：阶段 1 Done，AI-011 整体仍为 In Progress，Issue #84 保持 Open；
- owner 于 2026-12-04 指示“先同步状态再做阶段 2”；阶段 2 范围仍须在运行 `agent:prepare` 并读取 required sources 后，由 owner 确认目标文件清单；是否拆成独立 PR 同样由 owner 决定；
- 本机工具链提醒：默认 PATH 的 Node 为 v26.13.0 且无 pnpm，项目固定 Node `24.18.0` / pnpm `11.17.0`（本机位于 `~/.dailyenergy-toolchain`）；验证前须使用精确版本，不用不匹配版本的结果当证据；
- **cross-spawn 告警修复（中断阶段 2 启动）**：官方 `npm audit` 新增 `cross-spawn` >=7.0.0 <7.1.0 的 `GHSA-ghv9-86vm-4v8m`（critical）与 `GHSA-m6qr-m48x-3xhh`（high），使本 PR 的 `supply-chain` 与汇总 Gate 失败（与本 PR 的 docs 改动无关）；owner 于 2026-12-04 要求先修，[PR #221](https://github.com/WeiHan1996/DailyEnergy/pull/221) 增加 override `cross-spawn@>=7.0.0 <7.1.0: 7.1.2`（7x dist-tag），不改业务代码、不设漏洞例外；owner 批准后 final head `691a1808a5a99340fd349fa6a5c53ccdd9dd855f` / CI run `47303850344` / 11 checks 通过且 exact-head verifier 成功后 squash 合并为 `a6bc7df5a4bfd44ec28010b67824bfbe94a15702`；剩余 moderate/low 告警（qs、next、fast-uri 等）低于 CI 阈值，未处理；
- 本机验证：Node `24.18.0` / pnpm `11.17.0` 下 `pnpm agent:validate --mode=changed` 因未跟踪的 `.idea/` 视为未知路径升级 full，并在 `format:check` 失败（本机 Windows CRLF 检出使数百个未改动文件同样不符 prettier，非本次引入）；三个改动文件单独通过 `prettier --check --end-of-line auto`，完整 Gate 以 CI 为准；
- 本次只更新 `tasks/current.md`、`tasks/backlog.md` 与 `docs/INDEX.md`，不改代码、契约或 Accepted 文档；Production/RC 继续 `NO_GO`，真实 provider 与真实用户继续禁止。

## 2026-11-28 AI-011 阶段 1：Weekly 发布装配与回退模板 v2

- owner 于 2026-11-27 明确“启动 AI-011”“按建议范围开始”“按此清单开始写”（受控接线、合成 provider、provider calls 为 0），并在发现冲突后明确“v2 只用于回退，不改已接受绑定”；该授权不包含 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；开工前已核对远端无 AI-011 分支/PR、Issue #84 无评论；
- 范围判断：C-013 已有确定性 Weekly 聚合/模板/发布/删除失效，AI-001～AI-009 已有 Gateway 主备路由、Prompt 包、严格校验器与合成 provider；Weekly 目前只用 `weekly-template-v1` 受控模板发布，没有任何地方把 Weekly 接到 Gateway（Daily 的运行时同样只用模板）；本任务只补 Weekly 的 Gateway 发布装配与回退模板，不接真实 provider、不改 Daily、不改 Weekly 聚合/窗口/客户端视图；
- `assembleGatewayWeeklySummaryV1`（server-core 纯函数）：把一个通过校验的 Gateway 候选装配成 `PublishedWeeklySummary`，核对 invocation、payload 指纹、验证回执（plan/prompt/role/safety/validator 绑定）、聚合与计划及窗口绑定，provenance 支持 `PRIMARY_AI/BACKUP_AI/CONTROLLED_TEMPLATE`，`source_dependencies` 只接受去重、排序、修订 ≥1 的 owner 记忆依赖（当前为空，Weekly 默认无记忆）；任一不一致整份候选丢弃，不修补、不拼接；
- **发现并如实记录的冲突**：现有 `weekly-template-v1` 的输出从未经过 AI-004 严格校验器，三种窗口（3/5/7 天）均返回 `OUTPUT_FACT_BINDING_INVALID`（开头段绑定 `fact.light.count` 而非计划要求的 `fact.coverage.disclosure` 等），因此不能作为 Gateway 回退；
- 决定（owner 选择）：新增独立的 `weekly-template-v2`（`renderControlledWeeklyExpressionV2`），`weekly-template-v1` 与 C-013 已发布结果完全不变；v2 只用于 Gateway 回退，**不修改** AI-003 Prompt release catalog 与 AI-005 表达风格策略里 pin 的 `weekly-template-v1` 及其指纹（改动它们会使 `EXPRESSION_STYLE_POLICY_FINGERPRINT_MISMATCH` 并连带 AI-005 评测语料指纹，需另行授权）；`compilePromptRequestV1` 把 `weekly-template-v1` 写入 provider 请求的版本 trace，而 Gateway 只要求 invocation 的 `templateVersion` 等于路由清单的 `templateCompatibilityVersion`，两条身份互不冲突并在 `weekly-template-versions.ts` 注释中说明（`WEEKLY_PROMPT_RELEASE_TEMPLATE_VERSION=v1`、`WEEKLY_TEMPLATE_VERSION=v2`）；
- v2 实现要点：开头段绑定计划的 headline 与 source disclosure 并披露真实/缺失天数，观察段在计划批准 companion `observed_count` 时同时引用它，闭合段绑定覆盖等级，所有数字来自冻结聚合；文案满足 Weekly 段长（开头 20～55、观察 30～80、下周 20～55、闭合 10～30 字）与校验器的数字/状态标签/压力/因果/完整性规则；**v2 的用户可见文案（开头、观察、下周、闭合、标题）尚待 owner 审核**，本 PR 保持 Draft；
- Weekly 模板适配器 `createGatewayControlledWeeklyTemplateRendererV1`（rendererId `controlled-weekly-template`、renderer `controlled-weekly-template-renderer-v2`、locale `zh-cn-v1`）与 Daily 同构；Weekly 路由清单要求模板 reserve ≥ 4000ms 且 prepared input ≤ 24 KiB，测试夹具已按该规则构造；冻结计划为 `{aggregate, plan}`，渲染器逐项核对路由/版本/计划形状，漂移一律 `TEMPLATE_ROUTE_MISMATCH/TEMPLATE_PLAN_INVALID`；`/testing` 入口新增仅测试用的编排器与内存 breaker 辅助，未进入主入口；
- 聚焦验证（Node `24.18.0` / pnpm `11.17.0`）：server-core `198/198`（新增发布装配 12 + v2 渲染 11）、server-adapters `80/80`（新增 Weekly 适配器与 Gateway 回退 5 项，覆盖主备失败后以经校验的模板发布且表达等于 v2 输出、模板失败时 provider 调用为 0）、shared-schemas `68/68`、root typecheck `16/16`、root build 通过、eslint 与边界 Gate 通过；对 4 个发布装配校验分支与 3 处 v2 文案/引用做了变异检查，测试均能失败并已还原；
- prompt-library 在本机有 1 个失败（`matches the three Accepted canonical instruction blocks byte for byte`，`missing canonical instruction common-expression-system-v1`）：已在未改动的 main 上同样失败，为 Windows CRLF 检出所致，非本任务引入，以 CI 为准；
- Source registry 保持 `720/1012 COVERED`、`292 PLANNED`：与 Weekly 相关的剩余条目（如 E16-P11/R09/O09）要求 AI_EVAL/真实评测或负载证据，阶段 1 只有确定性模板与装配，不提升任何 ID，也不冒充覆盖；
- **阶段 2 未开始**：Weekly 生成意图的“读取并冻结输入 → 事务外调用 Gateway → 事务内发布复查”拆分（现有 `handleSummaryDue` 在队列事务内），迟到结果丢弃，更正/删除/consent/revision 变化使旧结果失效并重建，真实 PostgreSQL 用例与证据登记；本机无 Docker，只能由 CI 验证；`weekly-handler.ts` 仍以 `weekly-template-v1` 发布，行为未变；
- 待 owner 审核的 threat boundary：候选只在校验回执与 invocation/plan/payload 全部绑定后才可发布；失败整份丢弃不拼接；v2 与 v1 版本不混用且不改已接受绑定；渲染只读冻结聚合；provider 调用为 0、无真实 provider/密钥；Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`。

## 2026-11-27 AI-010 post-merge 收尾

- owner 明确“已审核，批准合并”，接受 PR #216 所列 threat boundary（封闭枚举 `choice`、`KEEP/LATER` 不改资料、服务端按有效相遇日判定资格、与普通资料修改共用同一 CAS/幂等/同意守卫、节点回执只防重复且不增加关系日、无新 migration 与新数据库权限），并明确知晓：端点请求体字段由 `expression_style` 改为 `choice` 是此前无消费者的破坏性契约变更、Source registry 因无专属 Source ID 而保持 `720/1012`、CMP-001 未在微信 DevTools/真机验证；该决定不授予 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；
- [PR #216](https://github.com/WeiHan1996/DailyEnergy/pull/216) final head `14e1d578a3d75d50ab1c3cc2e03b35f730448cba` / CI run `44498557766` / 11 checks 通过且 exact-head verifier 成功后 squash 合并为 `6a9f6edf1a187fb122fe0a490b41d2c4681a9508`；合并前已核对 PR head 与本地 head 完全一致且无非成功检查；PR #216 首个 head `b89eebe` 的 `static` 因 `miniapp-api.ts` 一行类型别名超 80 字符 prettier 失败（汇总 Gate 连带失败），已用新提交 `14e1d57` 修复并由其自己的 11/11 CI 证明，首次失败保留不改写；
- **post-merge main CI 失败与恢复（如实记录）**：`6a9f6ed` 的 main CI run `45425162937` 为 9/11：`supply-chain` 因官方 `npm audit` 新增 high 告警 `GHSA-7589-6fvf-x4pw`（`effect` <=3.22.0）失败，汇总 Gate 连带失败；#216 自己 head 的 CI 在 2026-11-19 为 11/11，告警是其后才出现，与 AI-010 无关；按 owner 指示另开 PR #217 修复（`pnpm-workspace.yaml` 增加 `effect@<3.22.1: 3.22.1` override，lockfile 只剩 3.22.1，不升级 Prisma、不设漏洞例外），[PR #217](https://github.com/WeiHan1996/DailyEnergy/pull/217) final head `78463419155def8b38267aae6da6183e47f085a3` / CI run `45426801973` / 11 checks 通过且 exact-head verifier 成功后 squash 合并为 `1cee30ba5435d86eb5ffa41fbc477597b4eb3a1b`；merged-main CI run `45427730633` 11/11 SUCCESS，main 恢复绿色；
- AI-010 进入 Done，Issue #79 Closed；最终交付五个封闭答案的校准（正合适/再温柔一点/更轻松一点/更直接一点/稍后再说）、`style-calibration-policy-v1`、同事务的资格检查与节点回执一次性终态、CMP-001 与 `StyleCalibrationCoordinator`；撤回/修改沿用 SET-002 既有资料更新，SET-002 页面尚无独立校准入口；真实 PostgreSQL 用例仅由 CI 验证；
- 本机仍无 Docker，微信 DevTools CLI 未配置，真实 provider、MODEL/LOAD/HUMAN 与 Production authorization 继续 Planned/Pending 并保持 `NOT_GRANTED / NO_GO`；C-015 继续 Blocked；Dependabot PR #211（next 16.4.1 → 16.4.5）仍开着，未处理；
- 未核查事项：本机 `prisma generate` 在未改动的 main 上产生已提交客户端的语义差异、`database:test` 的 `T-DB-STATIC-004` 在本机失败，CI 在 main 上相关检查为绿，疑为 Windows 本机问题，未证实，留待单独核查；
- AI-011（七天 AI 总结，前置 C-013/AI-003/AI-004/AI-006/AI-009 均已 Done）按完成规则成为唯一 Ready；遵循本次收尾范围，不运行 AI-011 的 remote/deep prepare、不读取其 required sources、不创建实现分支或编码。

## 2026-11-24 effect 依赖漏洞告警修复（中断 AI-010 收尾）

- **原因**：AI-010 的 PR #216 以 `6a9f6ed` squash 合并后，main CI run `45425162937` 的 `supply-chain` 因官方 `npm audit` 新增的 high 告警 `GHSA-7589-6fvf-x4pw` 失败（`CI_AUDIT_THRESHOLD_EXCEEDED:critical=0:high=1`），汇总 Gate 连带失败，其余 9 项成功；#216 自己 head 的 CI 在 2026-11-19 为 11/11，故该告警是之后才出现，与 AI-010 无关；owner 明确要求另开任务修复；AI-010 的 post-merge 状态收尾因此暂停，待 main 恢复绿后再做，本节不改变 AI-010 的任务状态；
- **告警**：`effect` <=3.22.0 的 `Schema.TemplateLiteral` 编译正则存在 ReDoS，修复版本 >=3.22.1；项目解析到 `effect@3.20.0`，唯一依赖路径为 `server-adapters > @prisma/client > prisma > @prisma/config > effect`（Prisma 7.9.1 固定依赖 3.20.0，仅用于 Prisma 配置工具链）；
- **范围**：只在 `pnpm-workspace.yaml` 增加 override `effect@<3.22.1: 3.22.1` 并更新 `pnpm-lock.yaml`；不改业务代码、不设漏洞例外（`exceptions` 仍为空）、不升级 Prisma；该 override 跨过 Prisma 声明的精确版本，需由 CI 的真实 PostgreSQL 与 Prisma 相关检查验证；
- **本地验证**（Node `24.18.0` / pnpm `11.17.0`）：`pnpm audit --prod` 为 critical=0/high=0（修复前 high=1）；`prisma validate` 通过、`prisma generate` 成功；root typecheck `16/16`、build `9/9`、ci:test `29/29`；lockfile 中 `effect` 只剩 3.22.1；本机无 Docker，真实 PostgreSQL 与完整 Gate 依赖 CI；
- **本机既有噪声（非本任务引入）**：`prisma generate` 会重写大量生成文件为 CRLF，已确认为空白差异并还原；在未改动的 main 上 `prisma generate` 还会因已提交的客户端落后于 schema（ImportantMatter/SourceDependency 等）产生语义差异，`database:test` 的 `T-DB-STATIC-004` 也在未改动的 main 上同样失败，二者均未处理、未提交，需以 CI 为准，是否存在真实漂移留待单独核查；
- **其它观察**：Dependabot PR #211（next 16.4.1 → 16.4.5）仍开着，未处理，也未核对是否含本告警修复。

## 2026-11-20 AI-010 实施与本地验证

- owner 于 2026-11-19 明确“启动 AI-010”并确认范围与目标文件清单（“按此开始实现”）；该授权不包含 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；开工前已核对远端无任何现成 AI-010 分支或 PR、Issue #79 无评论；
- 复用既有 `POST /v1/profile/style-calibration`（此前无任何客户端使用），把请求体由 `expression_style` 改为封闭枚举 `choice`：`KEEP / GENTLER / LIGHTER / DIRECTER / LATER`（对应“正合适 / 再温柔一点 / 更轻松一点 / 更直接一点 / 稍后再说”），仍无自由文本；`docs/technical/api.md` 对该路由的描述“枚举，非自由文本”保持准确，故未改动 Accepted 文档；OpenAPI、shared Schema、生成 client 与 JSON Schema 已在 LF 检出重新生成；
- `style-calibration-policy-v1`（server-core relationship 域，纯函数）：`KEEP/LATER` 永不改变已存风格；`GENTLER/LIGHTER/DIRECTER` 分别映射 `GENTLE/LIGHT_HUMOR/CLEAR_DIRECT`，若已等于当前风格则不产生新的 profile revision；资格为有效相遇日 ≥ 3；自动提示只在节点回执仍为 `PUBLISHED` 时出现，任何终态或无回执后只剩显式入口，不会自动重复询问；不使用帮助度、情绪、停留时长或渠道推断偏好；
- 存储：在既有 `updateProfile` 事务内，同一 command receipt、同一账户锁与 CAS 之下检查同意/onboarding/revision，再读取当前 ACTIVE 关系周期的有效相遇日数；不足返回 `NOT_ELIGIBLE`（回滚，不留 receipt，API 为 422 `STATE_PRECONDITION_FAILED`）；足够则把节点回执由 `PUBLISHED` 一次性置为 `ADJUSTED/KEPT/DEFERRED`，需要改风格时同事务写 profile revision。复用既有 `outcomeCode` 列与 API 角色已有权限，没有新增 migration；重放返回 DUPLICATE，改变答案的同 command 返回 IDEMPOTENCY_CONFLICT；
- 撤回/修改走既有 SET-002 资料更新（含恢复默认）；删除关系数据由 C-014 既有路径清除节点回执，校准产生的 profile revision 属 ACCOUNT 数据并保持既有保留策略；校准只改变后续生成快照使用的表达风格，历史 Published result 与 RuleFacts 不变（AI-005 既有证据）；
- Mini Program：新增 `StyleCalibrationCoordinator`（同一答案重试复用 command ref，换答案才换 ref，冲突/不可用/忙碌各有平静结果）与 `miniapp-api.submitStyleCalibration`；Today 页在第 3 日节点出现且未处理时展示 CMP-001（`de-state-selector`，五选项，离线/提交中禁用，不阻塞点亮，失败只提示可再试）；SET-002 页面尚无独立入口，既有资料更新继续可用；
- Source registry 不变（`720/1012 COVERED`、`292 PLANNED`）：现有 1012 个 Source ID 中没有专属于第 3 日风格校准的条目（相关 `S24-O02 style_calibration_saved` 属分析事件任务），因此本任务不提升任何 ID，也未冒充覆盖，留待 owner 决定是否补登记；
- 聚焦验证（Node `24.18.0` / pnpm `11.17.0`，LF 检出）：server-core `175/175`（含新增校准策略 6 项）、shared-schemas `68/68`、server-adapters `75/75`、Mini Program `105/105`（含新增校准流程 6 项）、root typecheck `16/16`、codegen/contract Gate 通过、eslint 通过；API 服务层新增 5 项测试通过，但本机 Windows 上 `api.e2e.test.ts` 的 3 个 SIGTERM/进程生命周期用例失败（不支持 POSIX 信号，与本任务无关，需以 CI 为准）；
- 真实 PostgreSQL 用例 `tests/database/ai010-style-calibration.test.mjs` 已写入 `database:test:integration`（覆盖无周期/不足 3 日不可校准且回滚、陈旧 revision 冲突不动回执、`ADJUSTED` 单事务改风格并写回执、重放 DUPLICATE、同 command 异答案冲突、终态后显式答案不覆盖回执、跨账户隔离、`KEPT` 不产生新 revision）；本机无 Docker，未在本机运行，只能由 CI `db-integration` 验证；该用例用管理员会话 `session_replication_role=replica` 播种合成关系周期/相遇日，不经过真实生成链路；
- 微信 DevTools CLI 仍未配置，CMP-001 页面未在 DevTools/真机验证，只有单元与契约层证据，不能冒充设计/平台验收；
- 待 owner 审核的 threat boundary：只有显式闭合答案能改变风格；`KEEP/LATER` 不改资料；校准与普通资料修改共用同一 CAS/幂等/同意/onboarding 守卫；资格由服务端从有效相遇日派生，客户端不可声明；节点回执只做防重复且不增加关系日；请求/响应/日志无自由文本；该端点请求体的字段变更是对 OpenAPI 的破坏性改动（此前无消费者），请 owner 确认；Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`。

## 2026-11-19 AI-009 post-merge 收尾

- owner 明确“已审核，批准合并”，接受 PR #207 所列 threat boundary（provider projection 无标题/无来源 ref；source-revision Safety proof 不可逆且旧事项不被静默升级；interactive 最小列权限与 SQL-013 definer 完整性函数；发布失败/撤销/删除/迟到只回退或丢弃且不重新调用模型；普通日志/analytics/queue/client 无正文、依赖图或用户级轨迹；Prompt package 仅 STAGED 且外部 provider 调用保持禁止），并授权标记 Ready、exact-head verifier、squash merge 与 post-merge 状态收尾；该决定不授予 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；
- PR #207 在 #212/#213 合并后更新到最新 `main`（合并 main 后在 LF 检出重新生成契约产物，普通推送、无强制），final head `7c2509ec0e270bf4d12b51b168a1c8e296a01955` 的 CI run `44446439437` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=207:head=7c2509ec0e270bf4d12b51b168a1c8e296a01955:run=44446439437:checks=11`；
- PR #207 以 `--squash --match-head-commit 7c2509ec0e270bf4d12b51b168a1c8e296a01955` 合并为 `cb9b6f8dd6f28e38c4c73d5b46ae1c63948c5d92`；合并前已核对 PR head 与本地 head 完全一致；merged-main CI run `44477130778` 在同一 merge commit 上 11/11 SUCCESS（admin-e2e 07:14 完成，汇总 Gate 随后成功）；AI-009 进入 Done；
- AI-009 最终交付 Accepted Daily v2 的 STAGED 实现：严格 2.0.0 Schema 与 `daily-expression-zh-cn-v2` package、source-revision Safety proof、deterministic resolver 与 owner/master/grant/revision/Safety/deletion 绑定、interactive 原子发布事务（fallback slot、加密 fragment、SourceDependency、mention receipt）和删除传播；Source registry 为 `720/1012 COVERED`、`292 PLANNED`、`0 NA_WITH_REASON`；MODEL/LOAD/HUMAN、真实 provider、Production/RC 与未授权来源继续 PLANNED/NO_GO；
- 本次收尾发现并纠正：本任务期间曾因 `tasks/current.md` 记录“AI-009 无分支/无 PR”而在不知 #207 已存在的情况下重复实现了一份本地 resolver；该本地版本未推送，仅保留为本地备份分支 `agent/ai009-local-resolver-backup`，不属于交付；Dependabot 在合并后触发的多个 `npm_and_yarn` 更新任务部分失败，不属于项目 CI，未调查；
- 本机无 Docker，所有真实 PostgreSQL/Redis 证据由 CI 提供；微信 DevTools CLI 仍未配置，真实 provider 与 Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`；C-015 继续 Blocked；
- AI-010（第 3 天风格校准）按完成规则成为唯一 Ready；遵循本次收尾范围，不运行 AI-010 的 remote/deep prepare、不读取其 required sources、不创建实现分支或编码。

## 2026-09-18 AI-009 启动

- owner 指示“合并 pr 后开始下一步”；当时唯一开放 PR 为依赖更新 #202，#206 已于 2026-09-14 合并；#202 升级 Vitest 4.1.11 并对齐 `@vitest/coverage-v8` 4.1.11，最终 head `9c298a6b990b14f051df657a0d37ec682a87decc` 经 CI run `35318937255` 的 11/11 SUCCESS 与 exact-head verifier 后 squash 合并为 `477d59c086395717b4aaa1b69e921fead1ceeb8d`；merged-main CI run `35319368376` 11/11 SUCCESS；
- `pnpm agent:prepare AI-009 --remote --deep` 返回 READY，security Profile，远端与环境检查 PASS；权威输入为 Accepted ADR-0004、`docs/ai/memory.md`、Safety、测试、隐私与现有 Matter/Grant/Schema；required manual evidence 为 threatBoundaryReview 与适用时生产授权；
- 分支从干净且与 `origin/main` 一致的 merge commit 创建。目标是确定性、用途受限的 resolver 与删除/修订安全边界；本次不启用 v1 Prompt 的记忆，也不接真实 provider、真实用户或 Production/RC。完成代码、合同与相应测试后执行 full/task Gate，并将人工边界决定留给 owner 审核。
- 已新增 server-core 内部 Daily Matter 纯预选/复查：检查 owner、账户/同意/Safety/删除、master 与 Daily 开关、精确 grant/policy/revision、有效窗口、七日提及频次与稳定排序；输出只有服务端 ref/revision，不包含标题，不供 v1 Prompt 使用。7 项聚焦测试、server-core 162 项测试、类型检查、lint 和 architecture Gate 通过。此阶段尚无数据库读取、投影、原子发布、删除回退或真实 PG 验证，Source-ID registry 保持原状，不声称 AI-009 已覆盖。
- 当前变更在 Node 24.18.0 下执行 `pnpm agent:validate --mode=changed --task=AI-009`，按策略升级 full：`automated=PASS / MANUAL_EVIDENCE_REQUIRED`（185327ms）；这只是当前开发片段的自动验证，AI-009 总任务 Gate 和 threat boundary 审核仍待完整实现后运行。Production authorization 不适用且未授予；C-015、真实用户/provider、RC/Alpha/Production 继续 NO_GO。

## 2026-09-18 AI-009 受限解析与待审合同

- 基于 `agent/ai009-memory-selection` 完成 server-core Matter 确定性预选与 owner/source/grant/master/Safety/deletion 修订绑定；新 interactive worker adapter 在相同 owner advisory lock 下读取当前 Matter 元数据、Daily grant、master 与七日 mention 回执，不读标题或自由文本。数据库迁移撤销 interactive/background 对四张记忆相关表的广泛权限，仅向 interactive 授予必要只读列与现有 guard function；API 和 Restricted 删除能力不扩权。
- `resolveDaily` 在默认关闭、来源不存在、跨 owner、grant/日期/Safety/删除不符或数据库不可用时返回无记忆；`recheckDaily` 只是独立事务的当前有效性预检，不能授权发布。当前 v1 生成路径未接新 store，provider、客户端、缓存与分享均未接收记忆；不得把预检当成发布事务复查。
- 新增真实 PostgreSQL AI-009 用例覆盖默认关闭、明确授权、跨 owner、密文/DELETE 权限拒绝、master 关后重开旧候选失效、grant 撤销、Safety 与 MATTER 删除守卫；完整数据库 Gate `92/92` PASS，迁移 checksum 与临时合成数据库生成的 catalog fingerprint 一致。server-core 聚焦测试 `7/7`，Source-ID registry 只将已有充分证据的 3 项提升为 `COVERED`，结果 `701/1010 COVERED`、`309 PLANNED`、`0 NA_WITH_REASON`；记忆发布/回退/频次实际写入不冒充覆盖。
- `docs/ai/memory-enabled-daily-v2.md` 新建为 Draft，提议未来 `DAILY_EXPRESSION_V2` 只在现有 `state_response` 中受控提及一件用户主动事项且不发送标题，严格 fact ref 与同候选无源回退；Weekly/近期状态/关系继续空。AI-008 旧事项没有与来源修订绑定的当前 Safety 证明，只能在用户主动重新保存并通过当前 Safety Gate 后获得未来资格；当前解析器仅做服务端元数据预选，不能送 provider。此产品/设计/Schema 决定尚未获得 owner 确认，因此 AI-009 为 Blocked；不修改或激活 v1 Prompt，不标记 Draft 为 Accepted。Production/RC/真实用户/真实 provider 仍 NO_GO。
- 2026-09-19 最终自动验证：固定 Node 24.18.0，`agent:validate --mode=changed --task=AI-009` 升级 full 后为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（184842ms）；`--mode=task --task=AI-009` 同终态（90111ms，5 组）；数据库完整 Gate `92/92` PASS，registry `701/1010 COVERED`，Phase Gate 12/12，server-core 聚焦 7/7。一次 npm 审计响应无 metadata 后重试取得完整结果，critical/high 均为 0；该失败不计作 PASS。需要 owner 先接受 Draft 合同，再实施原子发布链路并复跑 Gate；这两次自动通过只适用于当前受限预选代码。
- 受限预选和 v2 Draft 首次提交 `c10a415` 已推送，创建 Draft PR #207。PR 链接回写将产生新 head，必须使用新 head 自己的 CI；本 PR 不标 Ready、不合并、不关闭 Issue #78。下一次会话从本文件、Draft 规范和 PR 的待决事项恢复，无需依赖聊天记录。

## 2026-09-20 AI-009 v2 合同接受与恢复实施

- owner 明确“审核通过，继续下一步”，接受 `docs/ai/memory-enabled-daily-v2.md` 的 Daily-only 范围、`state_response` 唯一提及段、首版不发送 Matter 标题，以及旧事项必须由用户主动重新保存并通过当前 Safety Gate 后取得 source-revision 证明；文档状态更新为 Accepted，接受日期 2026-09-20。
- 该授权允许继续冻结并实现严格 v2 input/output/Prompt、来源 Safety 证明、原子发布复查/mention/dependency/fallback 与开发验证；不授权真实 provider、真实用户、RC、Production 或改变 Weekly/近期状态/关系事实边界。
- `pnpm agent:prepare AI-009 --remote --deep` 在当前 PR #207 head 上返回 READY，security Profile；remote/dependencies/node/pnpm/GitHub 均 PASS。继续实施后必须使用新 head 自己的 full/task Gate 与 CI，旧 run `35368074463` 只证明接受前的受限预选基线。

## 2026-09-20 AI-009 完整实现与审核边界

- Accepted `Daily v2` 已冻结 shared Zod/JSON Schema、`prepared-daily-prompt-input-v2`、`daily-expression-zh-cn-v2` STAGED package、严格 `memory_bindings/privacy_fallbacks`、16 KiB 总预算和 immutable fingerprints；provider projection 最多一条无标题 Matter fact，只允许 `expression.state_response`，owner/source/grant/revision/title 均不进入 provider JSON。外部 provider 调用保持禁止，Daily/Weekly v1 与 Weekly/近期状态/关系记忆保持原样。
- Matter 当前修订只有在 MEM-002 Safety Gate 返回 CLEAR 时才原子保存不可逆 source-revision proof；旧 AI-008 Matter 默认 NULL 且无资格，用户主动重新保存/确认后才可获得证明。PROFESSIONAL_BOUNDARY 关闭 grant 且不留证明；HIGH_RISK 仍为普通 Matter 写入 0；暂停/完成/过期清除证明，恢复必须重跑当前 Safety。
- deterministic resolver 绑定 owner、account/master/source/grant revision、Safety/deletion epoch、来源 Safety policy/rule/classifier/fingerprint、有效期与时间关系；同输入稳定排序，无候选/不可读/关闭/跨 owner/过期/频次满额均使用完整无记忆路径。冻结 snapshot 的 provider projection 与 server dependency 分离，fingerprint 随任一 live binding 改变。
- interactive publication store 在 owner lock 的同一事务中校验 `daily-v2/2.0.0` result 与全部 live binding，写 fallback slot、加密 fragment、完整 SourceDependency 和 mention receipt；成功重放返回 DUPLICATE，注入故障全部回滚。读取依赖重新核对 result owner/date 与 ABA bindings；失效只解析预校验 fallback，不披露删除历史。C-014 真实删除用 v2 fragment fixture 证明 dependency/fragment 清零、fallback 保留；worker 不能读 Matter/fragment 密文或 DELETE Matter/dependency。
- 数据库迁移总数 19，catalog fingerprint 由临时合成 PostgreSQL 生成；完整 PostgreSQL Gate `92/92` PASS，含 SQL-001..020、TX-01..09、C-008 发布、C-014 删除和 AI-009 原子提交/回滚/权限。Prompt library `75/75`、server-core `169/169`、API `168/168`、类型/lint/format/codegen/architecture/registry/Phase Gate 均通过。Source registry=`720/1012 COVERED`、`292 PLANNED`、`0 NA_WITH_REASON`、`0 UNMAPPED`；MODEL/LOAD/HUMAN、真实 provider、Production/RC 与未授权来源继续 PLANNED/NO_GO。
- 待 owner threat-boundary 审核：无标题/无来源 ref 的 provider projection；source-revision Safety proof 不可逆且不恢复正文；interactive 只有最小列权限，SQL-013 通过固定 search path 的 definer 完整性函数执行；发布失败/撤销/删除/late 只回退或丢弃，不重新调用模型；普通日志/analytics/queue/client 无正文、依赖图或用户级轨迹；Prompt package 仅 STAGED、external provider calls=false。Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`。
- 固定 Node 24.18.0 的 In Review 自动 Gate：首次 `agent:validate --mode=changed --task=AI-009` 按合同/数据库/security/未知 OpenAPI 路径升级 full，结果 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（190986ms）；`--mode=task --task=AI-009` 执行 5 组并同终态（85387ms）。收据回写后的最终工作树再次完成 full 自动 PASS（175975ms）与 task 5 组 PASS（84628ms）；required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`，Production authorization 不适用且未授予。最终提交 head 仍须使用自己的 PR CI，不能复用旧 run。

## 2026-11-17 Windows tooling 兼容修复（中断 AI-009 启动）

- **原因**：owner 要求启动 AI-009，但在 Windows 上 `agent:prepare --deep` 与 `agent:validate` 无法启动 `pnpm`（Windows 不能无 shell 直接 spawn `pnpm.cmd`，`ENOENT`/`EINVAL`），deep 检查因此 `INFRA_BLOCKED`；owner 明确选择修改 tooling 修复；AI-009 仍为唯一 Ready，未开始；
- **范围**：新增 `tooling/lib/pnpm-invocation.mjs`，仅在 `win32` 把 `pnpm` 解析为 `npm_execpath` / corepack / PATH 中 `pnpm.cmd` 旁的 `pnpm.cjs`，找不到则 fail closed；非 Windows 行为不变；应用于 `agent-prepare`、`agent-validate`、`check-workspace`、`ensure-server-adapters-build`、`run-admin-playwright`、`testing/run-{vitest-projects,core-e2e,api-playwright}`、`testing/test-sticky-playwright`；新增 `tooling/test-pnpm-invocation.mjs` 并接入 `agent:fixtures`；
- **不做**：不改变任何验证策略、Gate 判定、产品或 AI-009 代码；不处理 `gh` 与 Docker 缺失；`ci/runtime.mjs` 已有 Windows 分支，保持不变；
- **验证**：Node `24.18.0` / pnpm `11.17.0` 下 `agent:prepare AI-009 --deep` 的 pnpm/dependencies 由 `INFRA_BLOCKED` 变为 `PASS`（github 仍因本机无 `gh` 为 `INFRA_BLOCKED`）；`agent:fixtures`、`agent:check`、eslint、`prettier --check --end-of-line auto` 通过；完整 `agent:validate` full Gate 未在本机运行（需要 Docker）；
- **合并收据**：owner 于 2026-11-19 明确“批准合并 #212”；[PR #212](https://github.com/WeiHan1996/DailyEnergy/pull/212) 在 #213 合并后更新到最新 `main`，final head `3df780169d76d2619e7b745cb7045632f7ec6b0e` 的 CI run `44210130558` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=212:head=3df780169d76d2619e7b745cb7045632f7ec6b0e:run=44210130558:checks=11`；以 `--squash --match-head-commit` 合并为 `4e79bd6a398fa86911d3bb354a94e2d9bee48d45`；merged-main CI run `44440326032` 11/11 SUCCESS；
- **未覆盖**：本机仍无 Docker，完整 `agent:validate` full Gate 与真实 PostgreSQL/Redis 证据只由 CI 提供。

## 2026-09-14 AI-008 post-merge 收尾

- owner 明确“审核完成，合并并收尾”，接受 PR #204 的 Matter/Safety/用途授权/加密/幂等/删除/最小数据库权限 threat boundary，并授权 Ready、exact-head verifier、squash merge 与 post-merge 状态收尾；该决定不授予 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；
- PR #204 final head `3a5a5a08bbdcdbf7339f2fb45bf1ecd6d3d5bdd4` 的 CI run `34840065720` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=204:head=3a5a5a08bbdcdbf7339f2fb45bf1ecd6d3d5bdd4:run=34840065720:checks=11`；
- 批准 head 首次 full Gate 因两个 Testcontainers PostgreSQL 容器在 10 秒内未完成宿主端口绑定而失败；Docker 无残留且资源正常，两个失败用例随后聚焦 `2/2` PASS，完整 full Gate 重跑为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（178926ms），task Gate 同终态（86594ms，executed=5）；owner threat review 已由本次批准补齐，Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`；
- PR #204 已用 exact-head squash 合并为 `cd5d27f7481d0036f3f5049a9dd920de3459c970`；GitHub verification=`valid`，final head 与 merge commit tree 均为 `1cf17fcdedae16d9f4f816bdb066c04eb5aca4f9`；Issue #77 Closed；
- merged-main CI run `34840948890` 在同一 merge commit 上 11/11 SUCCESS，包含 docs/static/unit-contract/真实 DB/queue/API/Admin/resilience/AI/supply-chain 与聚合 full Gate；AI-008 进入 Done；
- AI-008 最终交付用户主动 Matter CRUD/CAS、独立用途授权、Safety 前置、AES-256-GCM 标题密文、MATTER DataTask 删除传播、MEM-001/MEM-002 和 `698/1010 COVERED` registry；Daily/Weekly v1 仍无 Matter context，AI-009 resolver 与 A-004 提醒排期未提前实现；
- 微信 DevTools CLI 仍未配置并保持 `INFRA_BLOCKED: MINIAPP_DEVTOOLS_CLI_PATH_MISSING`；真实 provider、MODEL/LOAD/HUMAN、Production/RC/Alpha 与真实用户继续 Planned/Pending/NO_GO；C-015 继续 Blocked；
- AI-009（用途受限的结构化记忆选择）成为唯一 Ready；遵循 owner 本轮“合并并收尾”的范围，本次不运行 AI-009 prepare、不创建实现分支或编码。
- 状态提交 `e4305bdd050c9e0a3dab169b7c3dfe231cedd8d3` 已推送并创建 [Draft PR #205](https://github.com/WeiHan1996/DailyEnergy/pull/205)；本次 PR 引用回写产生的新 final head 必须使用自己的 Gate/CI，不能复用 PR #204 或 merged-main CI 作为状态 PR 合并证据。
- PR #205 final head `4ad366b774ebd0bd141c77bf792fc9572eb5a5d5` 的 changed Gate 按策略升级 full 后自动部分 PASS（181362ms），CI run `34841877090` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=205:head=4ad366b774ebd0bd141c77bf792fc9572eb5a5d5:run=34841877090:checks=11`；PR #205 已 exact-head squash 合并为 `1438ab27d4a8519e9f5cb98c957429d75694045a`，GitHub verification=`valid` 且合并树与 final head 相同；merged-main CI run `34842333275` 为 11/11 SUCCESS。

## 2026-09-14 AI-008 实施与本地验证

- owner 明确“审核完成，合并并收尾”，接受 PR #204 的 Matter/Safety/用途授权/加密/幂等/删除/最小数据库权限 threat boundary，并授权标记 Ready、exact-head verifier、squash merge 与 post-merge 状态收尾；该决定不授予 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；
- shared Schema、OpenAPI 与生成 client 已新增封闭 Matter 列表/创建/修改/暂停/恢复/完成/删除合同；标题强制 NFC、单行、1～80 grapheme 且最多 320 UTF-8 bytes，写命令保持 Idempotency-Key、command ref、expected revision/CAS 与 unknown-outcome 恢复边界；
- `matter-policy-v1` 将有日期事项在目标日后派生为 EXPIRED、无日期事项在第 8 个产品日派生为 EXPIRED，并保持 PAUSED、COMPLETED、EXPIRED 与显式重新激活语义分离；
- PostgreSQL Matter store 使用 owner/account advisory lock、CAS、HMAC payload fingerprint、AES-256-GCM 标题密文、append-only revision 与 Daily/Weekly 独立 grant；终态 retention anchor 为 90 天，API 只有当前 owner Matter/Grant 的列级最小权限，删除继续由 Restricted DataTask worker 拥有；
- 所有标题写入复用现有 Safety Input Gate：HIGH_RISK 原子进入 Safety overlay 且 Matter/grant 写入为 0；PROFESSIONAL_BOUNDARY 只私有保存并关闭普通 AI grants；Daily/Weekly v1 仍不接收 Matter context；
- 既有 MATTER DataTask 已接入新页面/API，guard 提交后事项立即从普通列表/读取消失，现有 restricted worker 与 fallback cleanup 清理 revisions、grants、mentions、dependencies、reminders/fragments；不改变 ACCOUNT/DAY/RELATIONSHIP_DATA 范围；
- Mini Program 已实现 MEM-001/MEM-002、Today 第 4 相遇日邀请和隐私数据入口；标题不进入本地 storage，离线写关闭，网络失败重试只复用同一内存 command ref；提醒排期/投递仍由 A-004 负责；
- Source registry 为 `698/1010 COVERED`、`312 PLANNED`、`0 NA_WITH_REASON`、`0 UNMAPPED`；AI-009 resolver/提及频率/发布时 source+grant recheck/fallback selection、真实 provider 与 MODEL/LOAD/HUMAN 均未被提前标记覆盖；
- full Gate 首次失败证据保留：新 npm advisory 由 `next 16.3.3` 与 `multer 2.3.0` 修复；Next optional `sharp`/libvips 因 LGPL policy 被移除；固定日期 core E2E 在 2026-09-12 后触发 outbox TTL 到期，已改为相对当前测试时钟；官方 registry audit 最终为 critical=0/high=0，license scan 通过；
- 完整实现状态在固定 Node `24.18.0` / pnpm `11.17.0` 下已完成 root typecheck/test、真实 PostgreSQL 18 `91/91`、API `168`、Mini Program `99`、shared-schemas `68`、server-core `156`；缓存 Today P95=`29ms`、template generation P95=`112ms`；本次幂等复核修正更新/状态命令先判 revision 导致成功重放误报冲突的问题，聚焦 API `8/8` 与真实 PostgreSQL AI-008 `1/1` 通过；In Review 状态 full Gate 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（178216ms），task Gate 同终态（86111ms，executed=5）；PR review baseline `4cb58cc43bd6fbccabfe4847d9d77ff171e80e27` 的 final-head full Gate 同终态（177940ms），CI run `34824600275` 11/11 SUCCESS；批准前 final head `b8c1aad08814b748ac70c32646e87da93b6881b4` 的 full Gate 同终态（176725ms），CI run `34825062102` 11/11 SUCCESS；
- 微信构建与 bundle/design checks 已通过；本机未配置 `MINIAPP_DEVTOOLS_CLI_PATH`，DevTools conformance 保持 `INFRA_BLOCKED: MINIAPP_DEVTOOLS_CLI_PATH_MISSING`，不能冒充平台 PASS；
- owner 已审核接受的 threat boundary：标题只以密文存在于当前源/revision，普通日志、analytics、outbox 与回执不含正文；Safety/删除/account/consent/onboarding guard 在普通写前 fail closed；用途 grant 不互借且 v1 不进 Prompt；重放先绑定 operation/target/HMAC payload 后才可返回，CAS loser 不覆盖；MATTER 删除与到期不复活标题或派生；API 最小列权限不获得 restricted 表或 DELETE；AI-009、A-004、真实 provider、Production/RC/Alpha 和真实用户均不在本 PR；Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`；
- AI-008 获接受并合并后的下一任务为 AI-009（确定性结构化记忆 resolver）；本次不启动 AI-009。
- 实现提交 `65c141bdec1219466af32f7fe1fdea014d83933b` 已推送并创建 [Draft PR #204](https://github.com/WeiHan1996/DailyEnergy/pull/204)；批准前 final head `b8c1aad08814b748ac70c32646e87da93b6881b4` 已通过自己的 full Gate 与同一 head CI run `34825062102` 的 11 项 SUCCESS；本次 owner 接受收据会产生新的 final head，仍须使用自己的 Gate/CI 后才可合并。

## 2026-11-17 依赖漏洞告警修复（中断 AI-009 启动）

- **原因**：PR #212 的 `supply-chain` 检查报 `CI_AUDIT_THRESHOLD_EXCEEDED:critical=4:high=13`（官方 `npm audit` 新增告警，与 #212 无关，`main` 同样受影响）；owner 明确要求另开任务修复；AI-009 仍为唯一 Ready，未开始；
- **范围**：只改 `pnpm-workspace.yaml` 与由此产生的 `pnpm-lock.yaml`、重新生成的契约产物；`next` 16.3.3→16.4.1、`zod` 4.4.3→4.6.6；用 overrides 抬高 `multer` 2.5.0、`body-parser` 2.4.0、`proxy-addr` 2.0.8、`fast-uri` 3.1.7、`brace-expansion` 2.1.6/5.0.11、`source-map-js` 1.2.2、`@grpc/grpc-js` 1.14.5；不改业务代码、不设漏洞例外（`exceptions` 仍为空）；
- **契约影响**：`zod` 4.6.x 对定长 tuple 额外输出 `items:false` 与 `minItems/maxItems`，`shared-schemas/src/json-schema.ts`、OpenAPI 与生成 client 的 source fingerprint 随之变化，已用 `pnpm run codegen` 重新生成；
- **验证**：`pnpm audit --prod` 为 critical=0/high=0；Node 24.18.0 下 `pnpm typecheck` 16/16、`pnpm build` 9/9、shared-schemas `68/68`；本机无 Docker，数据库/队列/E2E 与完整 full Gate 依赖 CI；本机 Windows CRLF 检出使 `contract:check`、prompt-library 规范块测试等在 `main` 基线上同样失败，不计作本任务证据；
- **首次 CI 失败保留**：首个 head `ebb910c` 在 CRLF 检出重新生成契约产物，`static` 与 `unit-contract` 因 `CONTRACT_GENERATED_FINGERPRINT_DRIFT` 失败；在 LF 检出重新生成后提交 `44786bf`，`codegen:check`、`contract:check`、`contract:fixtures` 与 prompt-library `72/72` 通过；今后在本机重新生成契约产物必须使用 LF 检出；
- **合并收据**：owner 于 2026-11-19 明确“批准合并 #213”，接受 `zod` 4.6 带来的 tuple JSON Schema 变化；[PR #213](https://github.com/WeiHan1996/DailyEnergy/pull/213) final head `44786bfdeb36d67a349ef3a3f498a811db559718` 的 CI run `44102165563` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=213:head=44786bfdeb36d67a349ef3a3f498a811db559718:run=44102165563:checks=11`；以 `--squash --match-head-commit` 合并为 `c7d3487e6591847479bb1fc2b92120aae65477a4`；merged-main CI run `44210075793` 11/11 SUCCESS；
- **其它观察**：合并同时触发多个 Dependabot `npm_and_yarn` 更新任务，其中数个失败、一个成功；它们不是项目 CI，未调查失败原因，也未修改 Dependabot 配置。

## 2026-09-09 AI-008 启动

- owner 明确批准先合并 AI-007 状态收尾 PR #201 再启动 AI-008；该授权不包含 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；
- PR #201 final head `2a64c624ab434bffc142bc8e532779a4ad084ad7` 经 exact-head verifier 绑定 CI run `34241589993` 的 11 项 SUCCESS，squash 合并为 `2c061d4c571b612e1e8383b6f01b4ce40715124c`；merged-main CI run `34250162988` 为 11/11 SUCCESS；
- `pnpm agent:prepare AI-008 --remote --deep` 返回 READY，Profile=`security`，Node/pnpm/dependencies/GitHub 全部 PASS；required manual evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- 分支 `agent/ai008-important-matters` 从本地、`origin/main` 与远端一致的 verified `main@2c061d4c571b612e1e8383b6f01b4ce40715124c` 创建，开工前工作树无变更；
- 范围只包含用户主动 Matter Schema、列表/创建/编辑/暂停/恢复/完成/删除、独立 grant、有效期/revision、MEM-001/MEM-002、Safety Input Gate、标题加密和 MATTER 删除传播；
- 不从反馈/历史/对话自动抽取，不启用 Daily/Weekly v1 事项上下文，不实现 AI-009 resolver、向量检索、自动总结、真实 provider/key 或 Production/RC；
- 自动证明必须覆盖 CRUD/CAS/owner/过期/grant/high-risk/delete race、真实 PostgreSQL 与页面 E2E；设计/威胁边界和 Production 授权不能由自动化代替。

## 2026-09-08 AI-007 post-merge 收尾

- owner 明确“审核通过，合并后收尾，不要开始 AI-008”，接受 PR #200 所列 LightFact-only、at-most-once 节点、DAY/RELATIONSHIP_DATA 删除差异、Prompt v1 不扩权、节点不进离线 cache 与关系语言 Safety threat boundary，并授权标记 Ready、运行 exact-head verifier 与 squash merge；该决定不授予 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；
- PR #200 final head `d44ea182d0a489329f5be5dc4ecb0ec1c83d782f` 的 CI run `34223694159` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=200:head=d44ea182d0a489329f5be5dc4ecb0ec1c83d782f:run=34223694159:checks=11`；
- PR #200 已用 exact-head squash 合并为 `719ffbe89cd21625deffcc6da425f6a7e5a6d823`，GitHub verification=`valid`，final head 与 merge commit tree 均为 `753a29de30a193c6e85e128bb077ecae9bcf4c66`；Issue #76 Closed；
- merged-main CI run `34240311148` 为 11/11 SUCCESS，包含 supply-chain、AI deterministic、真实数据库/队列/API/Admin/resilience 与聚合 full Gate；AI-007 进入 Done；
- 固定 Node `24.18.0` 的状态收尾 `pnpm agent:validate --mode=changed` 按策略升级 full，返回 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（180597ms）；AI-007 threat review 已由 owner 本次批准补齐，Production authorization 不适用且继续 `NOT_GRANTED / NO_GO`；15 个 Prisma 纯格式副作用已确认并恢复，未进入状态 diff；
- AI-007 已闭合 LightFact-only count/stage/eligibility、真实生成快照、第 1/3/7 天一次性节点、数据库同 cycle/node 唯一、DAY 删除重算与不重放、关系整体删除后新 cycle、Prompt/模板关系语言 Safety、历史冻结和客户端缓存边界；
- 微信 DevTools CLI 仍未配置并保持 `INFRA_BLOCKED`，MODEL/LOAD/HUMAN、真实 provider 与 Production authorization 继续 Planned/Pending；C-015 继续 Blocked，Production/RC 保持 `NO_GO`；
- AI-008 仅按完成规则成为唯一 Ready；遵循 owner 最新指令，本次不运行 AI-008 prepare、不创建实现分支、不读取实现任务包或编码。
- 状态提交 `e96bd9f8479e777fa944b2ff114af90f3d0aefd0` 已推送并创建 [Draft PR #201](https://github.com/WeiHan1996/DailyEnergy/pull/201)；本次 PR 引用回写产生的新 final head 必须使用自己的同 run CI，不能复用本地 Gate、PR #200 或 merged-main CI。

## 2026-09-08 AI-006 post-merge 收尾

- owner 明确“批准合并”，接受 PR #198 所列 template/validator/publish/telemetry threat boundary，并授权标记 Ready、exact-head verifier 与 squash merge；该决定不授予 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；
- PR #198 final head `4cf7d4874fa1668a529c49f0e458fc25bc9f1ec1` 的 CI run `34205576509` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=198:head=4cf7d4874fa1668a529c49f0e458fc25bc9f1ec1:run=34205576509:checks=11`；
- PR #198 已用 `--squash --match-head-commit 4cf7d4874fa1668a529c49f0e458fc25bc9f1ec1` 合并为 `aa7e6a28f074a1fc7d2b30a5d84848c7bed79967`，GitHub verification=`valid`，final head 与 merge commit tree 均为 `029ab3c2efd965da127f5f5853311e8c14aef01d`，Issue #75 Closed；
- merged-main CI run `34206603459` 为 11/11 SUCCESS，包含 supply-chain、AI deterministic 和聚合 full Gate；AI-006 进入 Done，AI-007 是唯一 Ready，但本次不启动；
- AI-006 已闭合 bounded controlled-template preflight、主备失败后的完整严格校验模板候选、三种 route 的统一发布、server-only provenance/低基数 telemetry 与客户端克制降级呈现；
- Weekly template/capacity `G12-F05/G12-B08`、真实 provider、MODEL/LOAD/HUMAN 与 Production authorization 继续 Planned/Pending，不由本合并冒充完成；C-015 继续 Blocked，DEV_LITE 保持 `SYNTHETIC_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`，Production/RC 继续 `NO_GO`。
- 状态提交 `8edb99d21fe1b3028ba2bd1b5909df2b62612fa8` 已推送并创建 [Draft PR #199](https://github.com/WeiHan1996/DailyEnergy/pull/199)；本次 PR 引用回写产生的新 final head 必须使用自己的同 run CI，不能复用本地 Gate、PR #198 或 merged-main CI。

## 2026-09-08 AI-007 启动

- owner 明确“开始 AI-007”，按项目既有开工流程授权先完成 AI-006 纯状态收尾 PR #199，再从 verified `main` 建立 AI-007 实现分支；该指令不授予 Production、RC、Alpha、真实用户、真实 provider 或公网服务操作；
- PR #199 final head `a0c1a3c6bdb2fac63180e97c27ad2cb1deaba126` 的 CI run `34207975320` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=199:head=a0c1a3c6bdb2fac63180e97c27ad2cb1deaba126:run=34207975320:checks=11`；
- PR #199 已用 exact-head squash 合并为 `766c3c68b1054729cc83f59642483f786957945f`，final head 与 merge commit tree 均为 `d5458439bf1313cafd38463c68399910bde91f7a`；merged-main CI run `34215755088` 为 11/11 SUCCESS；
- 分支 `agent/ai007-relationship-continuity` 从本地、`origin/main` 与远端一致的 verified `main@766c3c68b1054729cc83f59642483f786957945f` 创建，开工前工作树无变更；
- 本任务只让 Accepted 的有效 LightFact/相遇日决定关系计数、阶段和第 1/3/7 天节点；打开、签到、生成、任务、通知、想象聊天、用户脆弱度与 Safety 事件均不成为关系证据；
- 删除必须让关系源、资格和相关回执准确失效；重复、并发、迟到和重放必须收敛；历史 Published result 保持生成时版本，不因当前关系变化改写；
- AI-008 重要事项实现、AI-010 风格反馈生效、AI-011 七天 AI 总结、第 21/30 天、恋爱等级、付费关系权益、主动聊天、真实 provider 和 Production/RC 均不在本任务范围。

### AI-007 实施与本地验证

- 新增 `relationship-policy-v1`：输入严格限定为 product date、LightFact ref 与 source validity revision；同日精确重放去重，冲突源 fail closed，日历中断不清零，输出 count、四阶段、第 1/3/4/7 日资格和稳定 SHA-256 source fingerprint；
- GenerationInputSnapshot 不再硬编码零关系，而是在账户 guard 下读取当前有效 encounter links 并冻结真实 count/stage；现有 `daily-expression-zh-cn-v1` 仍保持 `relationship_mode=GENERIC` 和空 relationship memory slot，关系节点作为独立 DLY-003 模块，不改写 RuleFacts 或历史 Published result；
- Today 公开投影新增 `relationship-projection-v1`、封闭 eligible nodes 和可选 `relationship-continuity-copy-v1` node display；第 1/3/7 日经受控模板发布，第 4 日只保留资格给 AI-008，不提前实现事项；客户端展示节点但不写入离线 Today cache；
- 节点发布在同一 PostgreSQL 事务中写最小 receipt；应用 account advisory lock 与新增 `(cycleId,nodeCode)` 唯一索引共同保证同周期同节点最多一次，不同 source fingerprint 也不能绕过；历史读取不领取节点；
- 新 migration 增加 DAY link 删除后的 SECURITY DEFINER projection refresh trigger，并 backfill 旧 active cycle；普通 DAY 删除保留防重回执、count/stage/fingerprint 准确下降，再次跨阈值不重放；关系数据整体删除清除旧 cycle/link/receipt 后，post-cutoff 新 LightFact 可建立全新 cycle；
- `relationship-continuity-directive-v1` 与 copy registry 均有固定 fingerprint；关系文案拒绝排他依赖、永远承诺、虚假等待、中断责备、补签压力、关系受伤和脆弱度推断，不使用 Safety event 促进关系成长；
- Source registry 将 `E16-R08/R10`、`M14-S12/R01/D05/D06/D10`、`S15-D08` 共 8 项从 PLANNED 提升为 COVERED，当前为 `672/1004 COVERED`、`332 PLANNED`、`0 NA_WITH_REASON`；E16-R09/R11、MODEL/HUMAN 与 Production authorization 继续 Planned/Pending；
- 聚焦验证：server-core `141/141`、prompt-library `74/74`、server-adapters `75/75`、Mini Program `92/92`、API `158/158`、registry `5/5`、Phase Gate `12/12`、真实 PostgreSQL C-008 `1/1`、数据库 catalog/lifecycle `72/72`、真实 Redis 8/BullMQ 5 queue integration `9/9`，contract/codegen/architecture/lint/typecheck 均通过；
- 固定 Node `24.18.0` 的最终 implementation-state `pnpm agent:validate --mode=changed` 按路径升级 full，并返回 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（182181ms）；此前参数、架构、registry count、catalog drift、queue fixture 与 lint 的失败均保留为失败且逐项根因修复，不被最终 PASS 改写；Gate 产生的 15 个 Prisma 纯格式副作用已确认并恢复，未进入任务 diff；
- In Review 与最终唯一索引状态下，固定 Node `24.18.0` 的 `pnpm agent:validate --mode=full --task=AI-007` 再次返回 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（180828ms），终态 `pnpm agent:validate --mode=task --task=AI-007` 同样为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（90440ms，executed=5）；最终 full Gate 的 15 个 Prisma 纯格式副作用再次恢复，未进入 diff；
- 微信构建与设计系统 Gate 通过，但 DevTools CLI 未配置，`pnpm test:miniapp:devtools` 返回 `MINIAPP_DEVTOOLS_INFRA_BLOCKED`，不能冒充平台 conformance PASS；
- 待 owner 审核的 threat boundary：只有有效 LightFact 能增长关系；公开 stage/count/资格不等于亲密度；一次性 GET 节点在响应未知时选择 at-most-once 而不重复制造压力；DAY 删除不重放旧节点，RELATIONSHIP_DATA 删除后新 cycle 才可重建；Prompt v1 不扩权，关系 copy 独立确定性；节点不进离线 cache，Safety/删除 guard 在节点 claim 前生效；Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`；
- AI-007 接受并合并后的下一任务为 AI-008（用户主动添加和删除重要事项）；本次不启动 AI-008。
- 实现提交 `9373aff3a823be24bdbdb7df7f3a7324e3e13c90` 已推送并创建 [Draft PR #200](https://github.com/WeiHan1996/DailyEnergy/pull/200)；本次 PR 引用回写产生的新 final head 必须使用自己的同 run CI，不能复用实现提交或本地 Gate。

## 2026-09-08 AI-006 启动

- 状态 PR #197 final head `8aec13c6aa94cde4246554e905857192f5a512d1` 的 CI run `34198425490` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=197:head=8aec13c6aa94cde4246554e905857192f5a512d1:run=34198425490:checks=11`；
- PR #197 已按 owner “继续 AI-006”的授权 squash 合并为 `4470fdf9cef9d0987d75fa353fa36e73fa9c6c27`，GitHub verification=`valid`；merged-main CI run `34198703183` 为 11/11 SUCCESS；
- 首次 `pnpm agent:prepare AI-006 --remote --deep` 的 Node/pnpm/dependencies/GitHub 均 PASS，唯一阻断是状态文件仍把已合并 PR #197 标为当前 PR；本分支先将 AI-006 改为 In Progress、当前 PR 改为无，再重新运行 prepare，不以该控制面修正替代 required sources；
- 本任务严格使用 synthetic/fake provider 与本地 template，不接真实 provider/key、不开 Production/RC/Alpha/真实用户或公网服务，不改变 C-015 blocker。
- 状态纠正后固定 Node `24.18.0` 的 `pnpm agent:prepare AI-006 --remote --deep` 返回 `READY`，Profile=`security`，Node/pnpm/dependencies/GitHub 全部 PASS；required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- `ControlledTemplateGatewayV1` 在 provider dispatch 前验证 invocation/manifest/profile 与 frozen plan fingerprint，执行有界 renderer，并把完整结果交给 AI-004 同一 validator；renderer、validator、signal、receipt、payload fingerprint、template version 或 deadline 任一失败只返回稳定 F4/terminal metadata，不返回部分文本；
- `GatewayRouteOrchestratorV1` 先完成 template preflight，再保持 `PRIMARY_AI → BACKUP_AI` 顺序；primary 成功不返回 preflight candidate，主备耗尽、breaker 不可读、budget hard limit、cost unknown 或 route disabled 时 provider 调用至多既定次数并返回已验证 template；Safety/删除、live guard 不可读/变化和 hard deadline 继续覆盖模板；
- Gateway candidate 新增 server-only provider/model/Prompt 或 template provenance；`assembleGatewayDailyResultV1` 对 invocation、payload fingerprint、receipt、role 和版本重新绑定后，使用与既有 template 相同的严格 PublishedDailyResult/客户端投影路径；客户端仍不含 provider/model/route/token/cost/breaker；
- `createGatewayControlledDailyTemplateRendererV1` 只接受精确 `daily-template-v1`、renderer 与 locale 版本和 frozen C-006 plan，无网络、随机、provider 输出或第二事实源；Mini Program 的 FALLBACK_RUNNING 使用“正在完成/今天先用简洁版本”的克制状态，不出现 AI/模型/供应商/错误/失败/重试/成本；
- Gateway telemetry 新增低基数 `dailyenergy_gateway_fallbacks_total`，template success 使用 `CONTROLLED_TEMPLATE` 和封闭 reason；provider attempt 的 usage/cost UNKNOWN 语义不变，route ref、正文和用户内容不成为 label；
- `tests/registry/ai006-evidence-manifest.json` 将 9 个实际覆盖条目从 PLANNED 提升为 COVERED：`G12-N04/F02/F04/F06/B06/P05`、`E16-O07`、`S29-ARCH-028`、`S31-TEST-043`；registry=`664/1004 COVERED`、`340 PLANNED`、`0 NA_WITH_REASON`。Weekly template/capacity 的 `G12-F05/B08`、真实 provider、MODEL/LOAD/HUMAN 与 Production authorization 继续 PLANNED/Pending；
- 聚焦验证：server-core `127/127`、server-adapters `75/75`、Mini Program `91/91`，三包 lint/typecheck、architecture Gate、registry `5/5`、Phase Gate `12/12` 均通过；root `pnpm test` 18/18 Turbo tasks、`pnpm build` 9/9 通过；
- 固定 Node `24.18.0` 的 `pnpm agent:validate --mode=full --task=AI-006` 在实现状态为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（177021ms），最终 In Review 状态与组合证据回写后再次同终态通过（189351ms）；两次 Gate 产生的 15 个 Prisma 纯空白副作用均经忽略空白 diff 证明无语义变化后恢复，未进入任务 diff；
- 最终 `pnpm agent:validate --mode=task --task=AI-006` 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（92676ms，executed=5）；required evidence 保持 `threatBoundaryReview, productionAuthorizationWhenApplicable`，后者对本 development PR 不适用且仍为 `NOT_GRANTED`；
- 待 owner 审核的 threat boundary：template preflight 在 provider 前但不会在 primary/backup 成功时发布；模板只接 frozen plan 且经过同一 strict validator/receipt；provider 与模板不拼接；Safety/删除/live guard/deadline 覆盖模板；内部 provenance 与 fallback reason 不进入客户端或高基数标签；Weekly capacity、真实 provider 和 Production authorization 不在本 PR，保持 `NOT_GRANTED / NO_GO`。
- 实现提交 `3d1def645412af13c73feec7bfe0f2ab3aba2091` 已推送并创建 [Draft PR #198](https://github.com/WeiHan1996/DailyEnergy/pull/198)；本次状态回写产生的新 final head 必须使用自己的同 run CI，不能复用实现提交、本地 Gate 或状态 PR #197 的 CI。

## 2026-09-08 AI-005 post-merge 收尾

- owner 明确“批准合并 PR #196 并继续 AI-006”，接受仅手机号检测忽略 opaque digest、其它 credential/raw-content 检测保持原值、供应链 Schema/source/lockfile binding 继续 fail closed 的修复 threat boundary；Production/RC、Alpha、真实用户和真实 provider 仍未授权；
- PR #196 final head `7c49e4c5767de46e980fd0d9c5ae1ce465ff6c67` 的 CI run `34195721375` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=196:head=7c49e4c5767de46e980fd0d9c5ae1ce465ff6c67:run=34195721375:checks=11`；
- PR #196 已用 `--squash --match-head-commit 7c49e4c5767de46e980fd0d9c5ae1ce465ff6c67` 合并为 `605ec8b61d634e82769121d4458d12297e902bf6`，GitHub verification=`valid`，final head 与 merge commit tree 均为 `bb2d6cfa67b42e60e3df8ab7f8aef74fc68285f8`，未删除分支；
- merged-main CI run `34197579568` 为 11/11 SUCCESS，包含 supply-chain scanner 与聚合 full Gate；AI-005 及 post-merge CI Gate 修复进入 Done，AI-006 是唯一 Ready；
- C-015 继续 Blocked，DEV_LITE 继续 `SYNTHETIC_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`，Production/RC、Alpha、真实用户、真实 provider 和公网服务操作继续 `NO_GO`。
- 状态提交 `758210e491cf9059ba54282023357da35ee71062` 已推送并创建 [Draft PR #197](https://github.com/WeiHan1996/DailyEnergy/pull/197)；本次 PR 引用回写产生的新 final head 必须使用自己的同 run CI，不能复用本地 Gate 或初始状态提交 CI。

## 2026-09-08 AI-005 post-merge CI Gate 中断

- owner 明确要求合并 PR #195 并开始 AI-006，接受 PR body 所列 AI-005 threat boundary；该决定授权将 PR 标记 Ready、exact-head verifier 和 squash merge，但不授予 Production、RC、Alpha、真实用户或真实 provider；
- PR #195 final head `b6c385540cf9c77a5c0bce0ab82dcc73b8646d00` 的 CI run `34191368481` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=195:head=b6c385540cf9c77a5c0bce0ab82dcc73b8646d00:run=34191368481:checks=11`；首次带额外 `--` 的本地调用只被参数 Gate 拒绝，未读取或改变合并状态，随后按真实参数格式复核通过；
- PR #195 已用 `--squash --match-head-commit b6c385540cf9c77a5c0bce0ab82dcc73b8646d00` 合并为 `2617dac3163721f958c16219964702b36a69492a`；GitHub verification=`valid`，final head 与 merge commit tree 均为 `e9b99863fc81d64c672c1679d9a4338b38fa1643`，未删除分支；Issue #74 已关闭；
- merged-main CI run `34194426221` 为 9/11 SUCCESS：唯一根失败是 supply-chain scanner 将 merge SHA 内的 11 位数字片段误判为手机号，聚合 Gate 随之失败；其它 docs/static/unit/DB/queue/API/Admin/resilience/AI lanes 全部 SUCCESS；
- 失败可由固定 merge SHA 稳定触发，重跑不能修复。该紧急 CI Gate 缺陷必须先以聚焦 branch/PR 修复并恢复 green main；AI-006 保持 Planned，尚未 prepare、建分支或实施。
- 聚焦修复只让手机号正则在检查前遮蔽边界完整的 40/64 位十六进制 digest；私钥、数据库/Redis URL、Bearer 等其它敏感模式仍检查原始值，artifact Schema 和 supply-chain source/lockfile 精确绑定不变；回归使用真实 merge SHA，并证明真实手机号及 `Bearer <40-hex>` 仍被拒绝；
- CI policy `29/29`、policy/agent fixtures 与 `git diff --check` 通过；固定 Node `24.18.0` 的 `pnpm agent:validate --mode=full --task=AI-005` 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（177490ms）。Gate 产生的 15 个 Prisma 纯空白副作用经忽略空白 diff 证明无语义变化后已恢复，未进入任务 diff；
- owner 已审核通过修复 threat boundary：仅手机号模式忽略 opaque digest token，不放宽其它 credential/raw-content 检测；digest 以外的手机号仍拒绝；供应链文档仍由严格 Schema 与 SHA/lockfile binding fail closed。Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`。
- 实现提交 `dc7ac78ce0c29234143378809bcdf5813594d083` 已推送并创建 [Draft PR #196](https://github.com/WeiHan1996/DailyEnergy/pull/196)；本次状态回写产生的新 final head 必须使用自己的同 run CI，不能复用实现提交、本地 Gate 或失败的 merged-main run 作为合并证据。

## 2026-09-08 AI-005 启动

- owner 明确启动 AI-005；`pnpm agent:prepare AI-005 --remote --deep` 返回 `READY`，Profile=`security`，Node/pnpm/dependencies/GitHub 全部 PASS；required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- 分支 `agent/ai005-expression-preferences` 从本地、`origin/main` 与远端一致的 `main@52903fc7a8864751b1d5ad6eddf1b019fdab820d` 创建；开工前工作树无变更；
- 本任务在同一人格内实现 `GENTLE / LIGHT_HUMOR / CLEAR_DIRECT` 的温暖度、幽默度和直接度参数，保留 `BALANCED` 为不推断用户人格的安全默认，并让 care/uncertainty/Safety 上限始终覆盖风格；
- 本任务补同事实/同行动的 Daily/Weekly 合成样例、禁用羞辱/恐惧/空泛夸奖/排他依赖/虚假亲密规则和偏好修改只影响未来生成的真实 PostgreSQL 证据；既有 Prompt/template 版本保持不可变，由独立 style policy/sample 版本显式绑定；
- AI-014 的完整 Evaluation runner、AI-015 的 120-output 双人盲评、真实 provider MODEL/LOAD、AI-006 发布模板编排、Production/RC/Alpha 与真实用户均不在本任务授权内，不能由 deterministic corpus 冒充完成。

### AI-005 实施与本地验证

- 实现提交 `01aceaf03508241288a0f922995575b93215fc07` 已推送并创建 [Draft PR #195](https://github.com/WeiHan1996/DailyEnergy/pull/195)；review baseline head `c9260dc3e7c2ce41f7a3d739d84c32dd446535f2` 的 CI run `34191097069` 为 11/11 SUCCESS，本状态收据提交后的新 final head 仍须使用自己的同 run CI；
- `expression-style-policy-v1` 使用唯一 `dailyenergy-digital-friend-v1` 人格 ID，固定 BALANCED/GENTLE/LIGHT_HUMOR/CLEAR_DIRECT 的温暖度、幽默度和直接度；policy fingerprint=`4c2c678baaf68bdd92cb3b769354b451f8122f5c5f5521fdebbb40e4f36ecb10`，覆盖参数、禁用规则正文、合成分类标记与现有 Daily/Weekly Prompt/template 版本绑定；
- 可选偏好投影对 missing/unrecognized 返回带原因的 BALANCED 系统默认且不推断用户人格；authoritative generation snapshot 继续对未知 token 返回稳定 `EXPRESSION_STYLE_AUTHORITATIVE_INVALID`，不静默修复损坏持久数据；
- care/uncertainty 的 `humor_ceiling=NONE` 使 LIGHT_HUMOR 使用零幽默 BALANCED 表达，但保留 requested style；Daily template 的 overall/dimension/action/task/ritual 在四个 token 下逐字段一致；
- 完整 candidate 新增羞辱、恐惧、空泛夸奖、排他依赖、虚假亲密与人格拆分规则；S-15 重叠项仍优先返回 `OUTPUT_SAFETY_REJECTED`，只有新增人格项返回 `OUTPUT_PERSONALITY_INVALID`，supplemental PASS 不能覆盖 built-in policy；
- `tests/ai-evaluation/ai005-personality-corpus.json` 提供 2 个 Daily/Weekly 同事实 block、6 个盲 ID 正向样例和 6 个禁用语言负例，corpus fingerprint=`e4c3dfd27243b8236864bef76315cf42619d8afaed572a631aed398d47d5f568`；该证据严格为 synthetic/deterministic、provider calls=0、pass claim prohibited；
- 真实 PostgreSQL 18 的 C-008 集成用例证明旧日 snapshot 保持 BALANCED/profile revision 1，更新后旧 Published payload/fingerprint 不变，只有下一产品日 snapshot 使用 GENTLE/profile revision 2；
- `tests/registry/ai005-evidence-manifest.json` 登记 12 个确实覆盖的 S-16 场景，其中 11 个从 PLANNED 提升；registry=`655/1004 COVERED`、`349 PLANNED`、`0 NA_WITH_REASON`；`E16-T02/T03` 的 120-output 人工盲评与 same-persona 分数继续 PLANNED；
- Prompt Library `64/64`、真实 PG C-008 `1/1`、registry `5/5`、Phase Gate `12/12` 均通过；首次 full Gate 在本机 Node `24.6.0` 正确被 supply-chain exact-version Gate 拒绝，未计作证据；随后以临时、不修改仓库/系统的 exact Node `24.18.0` 运行 changed→full Gate，终态为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（180794ms），task Gate 同终态（92506ms）；
- 待 owner 审核 threat boundary：policy/禁用规则只在 server-only prompt-library；optional default 不放宽 authoritative snapshot；S-15 Safety reason 优先；corpus 不含真实用户、不调用 provider且不冒充 HUMAN/MODEL；历史按 snapshot/Published result 冻结。Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`；
- AI-005 接受并合并后的下一任务为 AI-006（AI 失败时的完整模板降级）；本次不启动 AI-006。

## 2026-09-08 AI-004 post-merge 收尾

- owner 明确“审核通过，合并收尾后完成 AI-005”，接受 PR #193 的 validator/receipt/fallback/live-guard threat boundary，并授权标记 Ready、exact-head verifier 与 squash merge；随后最新指令将当前范围收窄为“合并收尾即可，不要开始 AI-005”，因此 AI-005 只进入 Ready，未执行 prepare、建分支或实施；该决定不授予 Production、RC、Alpha、真实用户或真实 provider；
- PR #193 final head `d9ec7b086b4af07e3b97171b19ad6ea822c89eb4` 的 CI run `34186587481` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=193:head=d9ec7b086b4af07e3b97171b19ad6ea822c89eb4:run=34186587481:checks=11`；
- PR #193 已用 `--squash --match-head-commit d9ec7b086b4af07e3b97171b19ad6ea822c89eb4` 合并为 `52876a9a2f1784ecbdb5bc6e3678d7c89db0c0f8`，GitHub verification=`valid`，final head 与 merge commit tree 均为 `6b655c377a1cb90f1f1870170418a1071f35cea1`，未删除分支；merged-main CI run `34186841083` 为 11/11 SUCCESS；
- Issue #73 已关闭，AI-004 进入 Done；AI-005 是唯一 Ready，本状态收尾不提前实现 AI-005；
- C-015 继续 Blocked，DEV_LITE 继续 `SYNTHETIC_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`，Production/RC、Alpha、真实用户、真实 provider 和公网服务操作继续 `NO_GO`。

## 2026-09-08 AI-004 启动

- AI-003 状态收尾 PR #192 final head `aa50eba11e069c342877139181ab1a7133fe4be2` / CI run `34176287646` 11/11 SUCCESS，经 exact-head verifier 后 squash 合并为 `9993822489f1ea6fa923c2f12e2449da7c89f47f`；merged-main CI run `34176453280` 11/11 SUCCESS；
- `pnpm agent:prepare AI-004 --remote --deep` 在固定 Node `24.18.0` 下返回 `READY`，Profile=`security`，Node/pnpm/dependencies/GitHub 全部 PASS；required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- 分支 `agent/ai004-structured-output-validation` 从本地、origin/main 与远端一致的 verified `main@9993822489f1ea6fa923c2f12e2449da7c89f47f` 创建；开工前工作树无变更；
- 本任务把 provider Daily/Weekly candidate 视为不可信输入，完成单 JSON 解析、strict Schema、事实/ID/ref/版本、字符/纯文本、人格、Safety、隐私和 live guard 协作，并只返回结构化 verdict/receipt；
- 不自动修补 JSON，不拼接部分输出，不保存或记录 raw output，不实现 AI-005 表达偏好评测、AI-006 模板编排或真实 provider 接入；Production/RC、Alpha、真实用户与真实 provider 保持 `NO_GO`。

### AI-004 实施与本地验证

- owner 于 2026-09-08 明确“审核通过，合并收尾后完成 AI-005”，接受 PR #193 的 validator/receipt/fallback/live-guard threat boundary，并授权标记 Ready、执行 exact-head verifier、squash merge 和后续 AI-005；该决定不授予 Production、RC、Alpha、真实用户或真实 provider；
- 实现提交 `ae5c8a7aab66fd582ac762c969e7d6b27bcfe4ee` 已推送并创建 [Draft PR #193](https://github.com/WeiHan1996/DailyEnergy/pull/193)；本次状态回写产生的新 final head 必须使用自己的同 run CI，不能复用实现提交或本地 Gate 作为合并证据；
- `structured-output-validator-v1` 对 string/object candidate 执行 12 KiB body、单 JSON object、UTF-16 well-formed、Daily/Weekly shared Zod strict Schema、grapheme/纯文本和完整 payload Gate；不 strip fence、不提取、不截断、不 repair；
- Daily 逐项绑定 action/task ID 与语义锚点、constraint、阿拉伯/中文 timebox、ritual key/value/label、core 320 字、state evidence/assertion、preferred-name 单段单次、无历史关系、人格、隐私和 S-15 全候选 Safety；
- Weekly 逐段绑定 observation 数量/顺序、helpful presence、exact refs、阿拉伯/中文数字、日期、direction/mode/helpful/next observation 语义与 coverage/missing disclosure；未批准 ref、新数字/日期、因果、完美连续、raw note/AI/娱乐分数均整份拒绝；
- Gateway candidate outcome 固定为 `PASS / INVALID / REJECTED / INDETERMINATE`；后三者只返回稳定 reason 并进入下一完整路径，attempt 不保存 raw candidate；内置 hard Safety 始终先执行，supplemental policy 不能以 PASS 覆盖；
- PASS receipt 的 SHA-256 绑定 payload、workload、route role、plan、Prompt、output Schema、Safety policy 与 validator version；任一字段、extra key 或 fingerprint 漂移均拒绝；route 继续在 dispatch 前和 candidate 返回后复核 existing/Safety/delete/stale live guard；
- Prompt library `55/55`、server-core `111/111`、server-adapters `73/73`；root `pnpm test` 18/18 Turbo tasks、串行 build 9/9、format/lint/typecheck/architecture/registry/Phase Gate 全部通过；一次并行 root test/build 仅因 build 读取 typecheck known-fail 临时 fixture 失败，清理后串行 build PASS，该竞争结果未计为证据；
- 最终 `pnpm agent:validate --mode=changed --task=AI-004` 按策略升级 full 后为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（181692ms）；task Gate 同终态（90155ms）。required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- `tests/registry/ai004-evidence-manifest.json` 为 69 个既有/新增覆盖条目补 AI_EVAL/MODULE/CONTRACT 证据，其中 54 个 Source ID 从 PLANNED 提升为 COVERED；registry=`644/1004 COVERED`、`360 PLANNED`、`0 NA_WITH_REASON`；AI-005 软风格、AI-006 实际 template、MODEL/LOAD/HUMAN 与真实 provider 场景继续 PLANNED；
- owner 已审核通过 threat boundary：raw candidate 只在内存进入 validator；失败/attempt/receipt 无正文；prepared input 是唯一事实源；built-in Safety 不可替换；PASS receipt 与 exact invocation/payload 绑定；late/existing/Safety/delete/stale guard 不可绕过。Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`；
- AI-004 接受并合并后的下一任务为 AI-005（三种表达偏好）；本次不启动 AI-005。

## 2026-09-08 AI-003 post-merge 收尾

- owner 明确“审核通过，合并收尾后完成 AI-004”，接受 PR #191 的 Prompt/输入/bundle threat boundary，并授权标记 Ready、exact-head verifier、squash merge 和后续 AI-004；该决定不授予 Production、RC、Alpha、真实用户或真实 provider；
- PR #191 final head `5c4f9423701b17ff02ee3ffdcc797e03178d35d6` 的 CI run `34175720994` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=191:head=5c4f9423701b17ff02ee3ffdcc797e03178d35d6:run=34175720994:checks=11`；
- PR #191 已用 `--squash --match-head-commit 5c4f9423701b17ff02ee3ffdcc797e03178d35d6` 合并为 `e62025561704ef48d4548eb4660e770efe6c01ce`，GitHub verification=`valid`，final head 与 merge commit tree 均为 `5018277f7e22cf2844947ea80d64007d8b304cb4`，未删除分支；merged-main CI run `34175915945` 为 11/11 SUCCESS；
- Issue #72 已关闭，AI-003 进入 Done；AI-004 是唯一 Ready，本状态收尾不提前实现 AI-004；
- C-015 继续 Blocked，DEV_LITE 继续 `SYNTHETIC_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`，Production/RC、Alpha、真实用户、真实 provider 和公网服务操作继续 `NO_GO`。

## 2026-09-08 AI-003 启动

- AI-002 状态收尾 PR #190 final head `a3fa9b02c1ec746e12a43a599d324bc867572105` / CI run `34169107241` 11/11 SUCCESS，经 exact-head verifier 后 squash 合并为 `81fae24e0e0a5445af5d50e8972451b7a5c4a65e`；merged-main CI run `34169295665` 11/11 SUCCESS；
- `pnpm agent:prepare AI-003 --remote --deep` 在固定 Node `24.18.0` 下返回 `READY`，Profile=`security`，Node/pnpm/dependencies/GitHub 全部 PASS；required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- 分支 `agent/ai003-prompt-versioning` 从本地、origin/main 与远端一致的 verified `main@81fae24e0e0a5445af5d50e8972451b7a5c4a65e` 创建；开工前工作树无变更；
- 本任务只在既有 `packages/prompt-library` server-asset 边界实现 Daily/Weekly Prompt package、Evaluation registry、strict prepared input、canonical compile/fingerprint 与 release catalog，并补 bundle/secret/content 和 Source-ID 证据；
- 不直接调用模型，不接真实 provider/key，不允许运行时任意编辑 Prompt，不实现 AI-004 candidate semantic validator 或 AI-006 template renderer；Production/RC、Alpha、真实用户与真实 provider 保持 `NO_GO`。

### AI-003 实施与本地验证

- owner 于 2026-09-08 明确“审核通过，合并收尾后完成 AI-004”，接受 PR #191 的 Prompt/输入/bundle threat boundary，并授权标记 Ready、执行 exact-head verifier、squash merge 和后续 AI-004；该决定不授予 Production、RC、Alpha、真实用户或真实 provider；
- 实现提交 `543908682d1acf1e8d11961361c96cd751b3b5be` 已推送并创建 [Draft PR #191](https://github.com/WeiHan1996/DailyEnergy/pull/191)；本次状态回写产生的新 head 必须使用自己的同 run CI，不能复用实现提交或本地 Gate 作为合并证据；
- PR #191 review baseline head `356ce33428f9bd79df92ef9e0a90b6ea1c0bf612` 的 CI run `34173745512` 为 11/11 SUCCESS；本收据提交后的新 final head 仍须使用自己的同 run CI，不能复用该 baseline；
- `packages/prompt-library` 新增 `daily-expression-zh-cn-v1` / `weekly-expression-zh-cn-v1` immutable Prompt packages：common、Daily、Weekly 三段 canonical instruction 与 Accepted `docs/ai/prompt-spec.md` 逐字一致，output Schema fingerprint 来自 `shared-schemas/json-schema`；两 package 保持 `STAGED`；
- package fingerprint 分别为 Daily=`ae1f1fb708ed8d42c0f32e21fbfb343a9ae2e51db6411a790562fa92e73d1209`、Weekly=`09ba0195d8a56516cfbe9ea455206e2a3ac975e9d9561b3f6f38b361dbf2dc4c`；registry/release/evaluation fingerprint 均固定，evaluation 只允许 `DETERMINISTIC` 且 `externalProviderCallsAllowed=false`；
- `buildPreparedDailyPromptInputV1` 只接收严格 `ControlledExpressionPlanV1`，复用已验证 action/task/ritual catalog binding，注入式称呼直接省略，v1 context/memory 仍为空；`buildPreparedWeeklyPromptInputV1` 只接收严格 aggregate+plan，预分配 exact segment refs，不发送 day slots、缺失日期、window/source ref、note、历史 AI 文本或娱乐分数；
- `compilePromptRequestV1` 将 canonical common、workload instruction 与 input JSON 分为 system/developer/user-data 三层，携带 strict output JSON Schema，执行 Daily 16 KiB / Weekly 24 KiB 及 4/6/5/1 KiB、4/5/13/2 KiB 子预算；不截断，unknown field/超限/fingerprint/latest/workload/version mismatch 均稳定 fail closed；
- 每个 compiled request 生成不可变 request fingerprint 与 version trace，覆盖 model、route manifest、Gateway、Safety、template、Prompt package、input contract、output Schema、plan、rule 和 result version；不查询 current/latest，不把 provider key、用户 ref 或正文写入 registry/catalog；
- 静态边界新增 `BOUNDARY_PROVIDER_PROMPT_CONTENT`，除既有 import Gate 外拒绝在 prompt-library/evaluation/tooling 之外内联复制 canonical Prompt marker；Mini Program/Admin bundle 新增 Prompt asset rule，并以 provider key/Prompt text known-fail fixture 验证；
- `tests/registry/ai003-evidence-manifest.json` 仅将新证明的 `P13-C04`、`P13-C10` 与 `S31-TEST-014` 从 PLANNED 提升为 COVERED，并为既有 `P13-C06`、`S30-REPO-023/025/029`、`S31-TEST-013` 增加 AI-003 证据；registry=`590/1004 COVERED`、`414 PLANNED`、`0 NA_WITH_REASON`；AI-004 输出语义、AI-006 template 和真实 provider 场景继续 PLANNED；
- 固定 Node `24.18.0` / pnpm `11.17.0`：Prompt library `22/22`、registry `5/5`、Phase Gate `12/12`、architecture known-fail `32`、Admin bundle `7`、Mini Program bundle `11` 全部通过；root lint/typecheck/build 与真实依赖/E2E 已由 full Gate 覆盖；
- 最终 `pnpm agent:validate --mode=changed --task=AI-003` 按策略升级 full 后为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（178371ms）；task Gate 同终态（87357ms）。required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- 待 owner 审核 threat boundary：Prompt 资产只在 server-asset，API/Admin/Mini/Restricted 禁止 import 或内联复制；用户来源值只进入 canonical JSON data，不进入 system/developer；Daily/Weekly v1 不发送未批准历史/记忆/自由文本；所有 package 保持 STAGED、evaluation 禁止真实 provider；Production authorization 不适用并保持 `NOT_GRANTED / NO_GO`；
- AI-003 接受并合并后的下一任务为 AI-004（结构化输出校验）；本次不启动 AI-004。

## 2026-09-08 AI-002 post-merge 收尾

- owner 明确“审核通过，合并收尾后完成 AI-003”，接受 PR #189 的 AI-002 threat boundary 并授权标记 Ready、exact-head verifier、squash merge 和后续 AI-003；该决定不授予 Production、RC、Alpha、真实用户或真实 provider；
- PR #189 final head `d809892f1de7b4e828058c660f53b128bb662ec4` 的 CI run `34143534031` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=189:head=d809892f1de7b4e828058c660f53b128bb662ec4:run=34143534031:checks=11`；首次错误的额外 `--` 只触发本地参数拒绝，未访问或改变合并状态；
- PR #189 已用 `--squash --match-head-commit d809892f1de7b4e828058c660f53b128bb662ec4` 合并为 `849ab17d2e8c36663cb5c4d9a4364cb4d68d7c5a`，GitHub verification=`valid`，未删除分支；merged-main CI run `34167933143` 为 11/11 SUCCESS；
- Issue #71 已关闭，AI-002 进入 Done；AI-003 成为唯一 Ready，本状态收尾不包含 AI-003 实现；
- C-015 继续 Blocked，DEV_LITE 继续 `SYNTHETIC_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`，Production/RC、Alpha、真实用户、真实 provider 和公网服务操作继续 `NO_GO`。

## 2026-09-07 AI-002 启动

- AI-001 状态收尾 PR #188 final head `8b9a8611d61f807b0a3e914eb558ac21c4f68963` / CI run `34124597876` 11/11 SUCCESS，经 exact-head verifier 后 squash 合并为 `23e1e2ca3aafd1dccdb6b76e4cfea042070e92a0`；merged-main CI run `34124875164` 11/11 SUCCESS；
- `pnpm agent:prepare AI-002 --remote --deep` 在固定 Node `24.18.0` 下返回 `READY`，Profile=`security`，Node/pnpm/dependencies/GitHub 全部 PASS；
- 分支 `agent/ai002-provider-routing` 从本地、origin/main 与远端一致的 `main@23e1e2ca3aafd1dccdb6b76e4cfea042070e92a0` 创建；开工前工作树无变更；
- 本任务实现 primary→backup 的最多两次 provider 调用、每角色一次、总 deadline/template reserve、infrastructure/quality breaker 与 HALF_OPEN、Redis loss fail closed、late/unknown 隔离和 usage/cost completeness；
- 不接生产 provider/key，不实现 Prompt/人格评价，不执行 AI-006 的模板 renderer，不改变 Published result 或 Safety/删除优先级；Production/RC、Alpha、真实用户与真实 provider 保持 `NO_GO`。

### 2026-09-08 AI-002 实施与本地验证

- 实现提交 `30c619981ce9250e41e7ad98d5a2ff54de5a23d8` 已推送并创建 [Draft PR #189](https://github.com/WeiHan1996/DailyEnergy/pull/189)；本次状态回写产生的新 head 必须使用自己的同 run CI，不能复用实现提交或本地 Gate 作为合并证据；
- PR #189 review baseline head `2ea00ecbd7b2f559851efc0f394171beddcff126` 的 CI run `34142896498` 为 11/11 SUCCESS；本收据提交后的新 final head 仍须使用自己的同 run CI，不能复用该 baseline；
- `GatewayRouteOrchestratorV1` 已实现固定 `PRIMARY_AI` → `BACKUP_AI` 顺序、每 role 最多一次、无竞速/拼接；两个 provider 路径均不可用时只返回 `CONTROLLED_TEMPLATE_REQUIRED`，AI-006 renderer 不在本任务执行；
- Safety/删除 admission 与 budget hard stop 在 route/breaker/provider 之前生效；provider candidate 返回后重新读取 live PublishGuard，guard 不可读时阻断普通发布，late deadline 返回 `OUTCOME_UNKNOWN` 且候选不发布；
- `gateway-policy-v1` breaker 分离 infrastructure 与 quality denominator：5 次连续失败或 10～20 样本中至少 50% infrastructure failure 进入 OPEN，cooldown 为 60/120/240/480/900 秒，HALF_OPEN 最多两个探测并需两个成功关闭；auth/quality 只随精确 route fingerprint 变化重置；
- Redis 8 adapter 使用不可逆 key、严格 snapshot parser、有界 TTL 和 Lua CAS；CAS 同时核对 revision 与 route fingerprint，旧在途结果不能通过 revision ABA 覆盖新 route，Redis 丢失/损坏/unreadable 只返回稳定不可用并使 provider calls 为 0；
- provider attempt 完成后才产生 usage/cost telemetry：已知值记录真实非负 units/microunits，未知值进入显式 unknown counter，不按 0；metric labels 只使用 PRIMARY/BACKUP、CURRENT/OTHER/UNKNOWN、workload 与封闭 outcome/reason，不含 route version、attempt/user ref、Prompt 或正文；telemetry 故障不改变 Safety、路由或 provider outcome；
- `tests/registry/ai002-evidence-manifest.json` 仅把确实证明的 `G12-B01/B02/B03/B04/B05/B07`、`G12-F01/F03`、`G12-L05` 提升为 COVERED，并为既有 `S33-OBS-033` 增加 AI-002 证据；当前 registry=`587/1004 COVERED`、`417 PLANNED`、`0 NA_WITH_REASON`；需要 AI-006 实际模板、weekly 容量池、真实 provider 或后续 Prompt/validator 的场景继续 PLANNED；
- 固定 Node `24.18.0` / pnpm `11.17.0`：server-core `104/104`、server-adapters 与 registry/Phase Gate 通过；真实 PostgreSQL 18 + Redis 8 + BullMQ 5 queue integration `9/9`，其中 AI-002 验证并发 missing-CAS、route-fingerprint ABA 拒绝、精确回读与 Redis loss；
- 最终 `pnpm agent:validate --mode=changed --task=AI-002` 按策略升级 full 后为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（174131ms）；显式 full 同终态（178104ms）；task Gate 同终态（85590ms）。required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- full Gate 产生的 Prisma generated 空白差异已确认无语义变化并恢复，未进入任务 diff；当前只等待 owner 审核以下 threat boundary：无真实 provider/key/出网，template 只返回调用方决策，breaker/guard unreadable fail closed，Safety/删除/预算优先，UNKNOWN 不重放同 role，旧 route 不能污染新 breaker，telemetry 不含正文或用户标识；Production authorization 对本 development PR 不适用并保持 `NOT_GRANTED / NO_GO`；
- AI-002 接受并合并后的下一任务为 AI-003（Prompt 版本管理）；本次不启动 AI-003。

## 2026-09-07 AI-001 post-merge 收尾

- owner 明确“审核完成，合并后进行下一步”，接受 AI-001 threat boundary 并授权将 PR #187 标记 Ready、运行 exact-head verifier、squash merge 和推进 AI-002；该决定不授予 Production、RC、Alpha、真实用户或真实 provider；
- HTTPS Git transport 在 owner 接受状态 push 时持续 TLS/HTTP2 失败；GitHub API 仍正常。接受状态通过 Git Data API 以 `force=false` 从已验证 parent `d7b989dd5439e7ac6ba4ac4de594327f5d91c7c6` fast-forward 到等价 tree `850e19052a0431c3e78268fb7749aec6cb59b6d1` 的 commit `700e8e6c60f9fae4b65488463a5131ae4f5d78c3`，没有改写 main 或 force-update；
- PR #187 final head `700e8e6c60f9fae4b65488463a5131ae4f5d78c3` 的 CI run `34123266299` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=187:head=700e8e6c60f9fae4b65488463a5131ae4f5d78c3:run=34123266299:checks=11`；
- PR #187 以 `--squash --match-head-commit 700e8e6c60f9fae4b65488463a5131ae4f5d78c3` 合并为 `02e0120bdad29f7d116cadce1cc021fa866146d6`，未删除分支；merged-main CI run `34123602647` 同一提交 11/11 SUCCESS；
- GitHub API 返回 merge commit `verified=true / reason=valid`；本地在 `github.com` fetch 故障期间使用该 verified payload/signature 重建出同一 commit SHA，并将本地与远端 main 精确对齐，工作树干净；
- Issue #67 已自动关闭，AI-001 进入 Done；AI-002 是唯一 Ready，但收尾分支不提前实现 AI-002；
- C-015 继续 Blocked，DEV_LITE 继续 `SYNTHETIC_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`，Production/RC、Alpha、真实用户、真实 provider 和公网服务操作继续 `NO_GO`。

## 2026-09-07 AI-001 启动

- owner 明确要求“开始 AI-001”；本任务是当前唯一 In Progress，不改变 Accepted 产品方向、框架、数据库或服务边界；
- `pnpm agent:prepare AI-001 --remote --deep` 返回 `READY`，Profile=`security`，Node/pnpm/dependencies/GitHub 全部 PASS；required manual evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- 分支 `agent/ai001-gateway-foundation` 从本地与远端一致的 `main@890cbb7e64773f020f0ccc2cb14b49c4e41ee671` 创建；开工前工作树无变更；
- 范围只覆盖 server-core Gateway port/use case、不可变 route manifest、workload/deadline/request fingerprint/usage-cost outcome、server-adapters provider SPI、合成 fake、attempt/unknown、profile/import/egress 与事务外调用；不接真实 provider/key，不实现 Prompt 资产或 AI-002 路由上线；
- 开发继续受 `DEV_LITE_ACCEPTED / LOCAL_SYNTHETIC_OBJECT_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE` 约束，Production/RC、真实用户和真实 provider 保持 `NO_GO`。

### AI-001 实施与本地验证

- owner 于 2026-09-07 明确“审核完成，合并后进行下一步”，接受 PR #187 的 AI-001 threat boundary 并授权合并与进入下一任务；该决定不授予 Production、RC、Alpha、真实用户或真实 provider，不降低 C-015 blocker；
- 实现提交 `5c76105256f9a1b06f994dd7e03372df12479472` 已推送并创建 Draft PR #187；PR 保持 Draft，当前不授权 exact-head merge verifier、Ready 或 merge；
- PR #187 review baseline head `d2b9a052c259e5933b89d516e48a796afd2995c5` 的 CI run `34087155613` 为 11/11 SUCCESS，包含 docs/static/unit-contract/db/queue/API/Admin/resilience/AI/supply-chain 与聚合 full Gate；本收据提交后的新 final head 仍须使用自己的同 run CI，不能复用该 baseline；
- `@daily-energy/server-core/ai-gateway` 与 `/spi` 已建立 `expression-gateway-v1`：不可变 route manifest、Daily/Weekly workload、8/20 秒硬 deadline、template reserve、最小 prepared input、request fingerprint、usage/cost、attempt/candidate 分离和稳定 outcome；
- Gateway 每次只执行调用方明确选择的一个 `PRIMARY_AI` 或 `BACKUP_AI` role；UNKNOWN 和并发相同 `(invocation, role, ordinal)` 不重复 dispatch，provider/admission 不可用时返回 `FALLBACK_REQUIRED`，不提前实现 AI-002 的自动主备策略或 AI-006 的模板执行；
- `@daily-energy/server-adapters/ai` 已实现 immutable capability、health、Interactive/Background/Evaluation profile、egress allowlist、事务外调用、硬 deadline/AbortSignal、单次 transport、usage/error 脱敏归一化；合成 provider 与 attempt store 只从 `/testing` 导出；
- API 对 `server-core/ai-gateway` 和 `server-adapters/ai` 的导入均由 `BOUNDARY_CAPABILITY_API` 拒绝；provider SDK 仍只允许位于 AI adapter，Restricted/Migration/client 无 AI capability；
- Source Registry 新增 `tests/registry/ai001-evidence-manifest.json`，仅将 16 个实际证明的 S-12/架构/仓库/隐私 Source ID 提升为 COVERED；当前 `578/1004 COVERED`、`426 PLANNED`、`0 NA_WITH_REASON`、`0 UNMAPPED`；完整候选事实/人格/Safety、自动主备、熔断状态机、模板执行、late-success publish 等下游场景保持 PLANNED；
- C-017/E-014 历史 registry 快照 Gate 改为单调策略：保留原 `562/442` 接受收据，只允许后续 COVERED 增加/PLANNED 减少，并以负向 fixture 拒绝低于历史基线、silent PLANNED、总数或 NA 漂移；Development GO 与 Production/RC NO_GO 未改变；
- 固定 Node `24.18.0`、pnpm `11.17.0`、官方 npm registry：final `pnpm agent:validate --mode=full --task=AI-001` 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（181007ms）；final task Gate 同终态（88458ms）；此前 changed 模式已按策略升级 full 并自动通过；required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- 聚焦证据：server-core `76/76`、server-adapters `64/64`、registry `5/5`、Phase Gate `12/12`、28 个 architecture known-fail 与 12 类实际边界检查通过；`git diff --check` 通过；full Gate 的 15 个 Prisma 空白生成副作用已确认无语义差异并恢复，未进入任务 diff；
- 待 owner 审核 threat boundary：最小输入 key deny、attempt store 不接收正文、invalid/late body 不持久、外部调用在 reservation 完成且事务外、profile/egress/API import 双层限制、UNKNOWN 不盲重试。Production authorization 对本 development PR 不适用且保持 `NOT_GRANTED / NO_GO`；
- AI-001 接受后的下一任务为 AI-002（主备模型、超时、重试与熔断），本次不启动。

## 2026-09-07 C-017 post-merge 收尾

- owner 明确批准将 PR #185 标记 Ready、运行 exact-head verifier 并 squash 合并收尾；
- PR #185 final head `642e69fcfdf3fb66e2f99ca206dcecbeb0cf323f` 的 CI run `34077907327` 为 11/11 SUCCESS；正式 verifier 返回 `CI_PR_MERGE_GATE_OK:pr=185:head=642e69fcfdf3fb66e2f99ca206dcecbeb0cf323f:run=34077907327:checks=11`；
- PR #185 以 `--squash --match-head-commit 642e69fcfdf3fb66e2f99ca206dcecbeb0cf323f` 合并为 `15e0e673a09b3d993637c284da3e299898595306`，未删除分支；merged-main CI run `34078365765` 同一提交 11/11 SUCCESS；
- Issue #69 已附 owner 决定、PR/CI/merge 和 Production 边界收据后关闭；C-017 进入 Done；
- Phase 2 已结束，Phase 3 development 开始；AI-001 被提升为唯一 Ready，但本次收尾没有创建 AI-001 分支、PR 或代码；
- C-015 继续 Blocked，DEV_LITE 继续 `SYNTHETIC_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`，Production/RC、Alpha、真实用户、真实 provider 和公网服务操作继续 `NO_GO`。

## 2026-09-07 C-017 启动

- `pnpm agent:prepare C-017 --remote --deep` 使用固定 Node `24.18.0` 返回 `READY`，Profile=`security`，Node/pnpm/dependencies/GitHub 全部 PASS；
- 本任务只决定 Phase 3 development 的 go/fix/no-go，不批准 Production、RC、Alpha、真实用户、真实 provider 或 AI-001 开工；C-015 Production/Privacy/Legal blockers 继续独立有效；
- 自动证明必须覆盖 Phase 2 九项退出门槛、C-016 exact-head/merged-main 收据、真实依赖 E2E/故障恢复、S25 G01～G04、registry 无 silent omission 和性能基线；
- owner decision 与 threat boundary review 不能由自动化代签；初始报告在明确审核前保持 Draft，机器合同当时保持 `PENDING_OWNER_REVIEW`，Production authorization 始终固定 `NOT_GRANTED`；
- 三次全新容器 core stability 为 `3/3` PASS、retry=0；缓存 Today P95=`31/19/42ms`（最坏 42ms，目标 ≤1000ms），正常受控模板生成 P95=`114/118/119ms`（最坏 119ms，目标 ≤8000ms），每 run 明确排除一个故障恢复日；
- C-017 machine Gate 当前证明九项 Phase 2 退出门槛、C-016 final/merge 收据、S25 G01～G04、`562/1004 COVERED` / `442 PLANNED` / `0 UNMAPPED` 和五类 Production blocker；负向测试拒绝无 owner GO、Production/real-user false-PASS、性能超限、registry/manual/C-016 receipt 漂移；
- 固定 Node `24.18.0` 的 changed→full Gate 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（171650ms），task Gate 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（83508ms）；required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`，Production authorization 对本 development Gate 不适用并保持 `NOT_GRANTED / NO_GO`；
- 审计发现并修正 `tests/manual-rc/c016-evidence.json` 的旧 `OWNER_REVIEW_PENDING`，现精确绑定 final head `6636360a`、PR/merged-main CI、merge `299e3e80`、status closeout `57529035` 与 Issue #66 Closed；
- `docs/reports/phase-2-gate.md` 最初以 Draft 和 `RECOMMEND_GO_FOR_PHASE_3_DEVELOPMENT_PENDING_OWNER_REVIEW` 提交；Draft PR #185 已创建，AI-001 未提前启动；
- PR #185 review head `209a7b1d54e55edced26a04d6d3ec069421a3dfa` 的 CI run `34075171162` 为 11/11 SUCCESS；该 run 证明当前 Draft 建议可供审核，不替代 owner decision，也不预授权接受状态的新 final head 或 merge。
- owner 于 2026-09-07 明确接受 `GO_FOR_PHASE_3_DEVELOPMENT / PRODUCTION_AND_RC_NO_GO` 分层结论及报告第 11 节 threat boundary；该决定完成 manual review，但不授予 Production、RC、Alpha、真实用户或 PR merge，接受状态的新 head 仍须完整 Gate。
- owner acceptance 状态下固定 Node `24.18.0` 的 changed→full 与 task Gate 自动部分再次 PASS（171945ms / 90211ms）；security wrapper 仍列出通用 manual evidence 名称，但实际 owner threat review 已持久化，Production authorization 明确 `NOT_GRANTED / NO_GO`。

## 2026-09-06 C-016 post-merge 收尾

- owner 明确要求“合并 PR #183 并收尾”；PR 先从 Draft 标记 Ready，再由固定 Node `24.18.0` 运行 exact-head verifier，结果为 `CI_PR_MERGE_GATE_OK:pr=183:head=6636360a94b90c06072c073b9e030113da82e027:run=34002759447:checks=11`；首次错误的额外 `--` 参数只触发本地 `CI_PR_MERGE_GATE_PR_INVALID:argument`，未执行远端验证或改变合并状态，随后已按脚本真实参数格式成功复核；
- PR #183 以 `--squash --match-head-commit 6636360a94b90c06072c073b9e030113da82e027` 合并为 `299e3e8082aae38063aaec7332749a407b7c4f54`，未删除分支；merged-main CI run `34007506687` 同一提交 11/11 SUCCESS；本地与远端 main 已精确对齐；
- C-016 最终交付包括真实 Nest HTTP + PostgreSQL 18 + Redis 8 + BullMQ 5 三 Worker profile 的七日合成核心旅程、并发/unknown/重启/Redis loss/删除/Safety/维护/Admin 隔离、weekly 五段 Schema 修复、DevTools 11/11 conformance、24 个 Source ID 覆盖和 outbox/inbox 确定性收敛；registry 为 `562/1004 COVERED`、`442 PLANNED`；
- 首次 exact-head CI run `34001276671` 的 api-e2e 竞态失败保留；修复后本地三次 clean stability、完整 changed→full/task Gate、实现 head CI、final receipt head CI 与 merged-main CI 均通过，retry 保持 0；
- Issue #66 已附 PR/CI/merge 与 Production 边界收据后关闭；C-016 状态为 Done；C-017 是唯一 Ready，但尚未创建分支或开始执行；
- post-merge 状态变更的 `pnpm agent:validate --mode=changed` 自动部分 PASS（2 个命令），因当前任务已切到 C-017 `security` Profile 而如实返回 `MANUAL_EVIDENCE_REQUIRED`；owner 本轮已明确授权“合并 PR #183 并收尾”，本次不改变既有 threat boundary，Production authorization 不适用且继续 `NO_GO`，不将该结果冒充 Production 或 C-017 Gate PASS；
- C-015 继续 Blocked，DEV_LITE 继续 `SYNTHETIC_ONLY / REAL_USER_DATA_PROHIBITED / PRODUCTION_INELIGIBLE`，Production/RC 保持 `NO_GO`；C-017 只能形成 Phase 3 development 的 go/fix/no-go，不能自动部署生产、招募用户、开始 Alpha 或把 AI-001 提升为 Ready。

## 2026-09-05 C-016 development-only 开工授权

- owner 明确确认“按 DEV_LITE 继续完成开发、生产证据延期”；该决定只调整任务顺序，不降低 C-015 原验收条件，也不改变 ADR-0009 的 synthetic-only 与 production-ineligible 边界；
- C-015 保持 Blocked 和 Issue #68 Open；现有 2C2G 阿里云上海 ECS 继续只作为 DEV_LITE，不登记为 production application host，不处理真实用户、生产身份或 production secret；
- C-016 只运行合成 HTTP/Admin/Mini Program/真实 PostgreSQL、Redis、BullMQ 组合 E2E、故障与恢复证据；不验证生产域名、外部对象、HA、备份恢复、真实微信用户或 Production authorization；
- C-017 继续依赖 C-016 Done，结论只决定能否进入 Phase 3 development；即使 Development GO，也不授予 Production/RC GO；
- owner 提供小程序名称“见见今天”、ICP 备案主体“陈斌”、服务地区中国大陆、现有 2C2G 阿里云上海主机、网页 URL 偏好和 `Legal reviewer=PENDING`。处理主体暂按“个人 / 陈斌”记录，小程序名称不作为法定主体；正式生效前仍须微信后台主体原始证据与合格法律审核；
- `docs/operations/privacy-notice.html` 为候选 `necessary-consent-v2` 网页草案，目标地址 `https://api.weihan.ltd/privacy` 尚未发布；草案不更新当前 runtime `necessary-consent-v1`，不解除 C-015，也不替代生产受托方/位置/跨境和 Legal evidence。

## 2026-09-06 C-016 实施进度

- PR #182 经 exact-head verifier 后已合并，merged-main CI 11/11 SUCCESS；实现分支 `agent/c016-core-e2e` 已从该 main 创建；
- C-016 实现 Draft PR #183 已创建；实现基线 commit `9cc3498`，保持 Draft/Blocked，不得在 DevTools evidence 前标记 Ready 或合并；
- 新增真实 Nest HTTP + PostgreSQL 18 + Redis 8 + BullMQ 5 + Interactive/Background/Restricted 三 profile 的 synthetic-only 组合 E2E，覆盖首次进入、同日返回、双设备并发、unknown outcome、七个产品日、任务/点亮/晚间/weekly、Worker 重启、Redis loss、DAY 删除、Safety、维护和 Admin audience；
- `pnpm test:core:e2e:stability` 使用三套全新容器连续 `3/3` PASS、retry=`0`；provider calls=`0`，queue/log/HTTP 敏感字段扫描通过；
- 组合测试发现完整七天 + helpful pattern + 两个 observation 会把客户端 summary 投影成 6 段并违反最多 5 段 Schema；现已把 next-week 与 closing 按原顺序合并为一段，聚焦单元 `6/6` 与三次组合回归通过；
- C-016 evidence manifest 将 24 个实际证明的 Source ID 从 PLANNED 提升为 COVERED，registry 当前 `562/1004 COVERED`、`442 PLANNED`、`0 NA_WITH_REASON`；未实现/未执行的 backup restore、Safety 两步恢复和 Admin 受限列表未被冒充覆盖；
- owner 于 2026-09-06 完成动作时确认后，临时开启本地 Service Port；DevTools `Stable v2.01.2510290` / 基础库 `3.7.12` 对 11 个注册页面与路由全部 PASS，build source fingerprint=`f73bc61f8498cfdc16a02591bee4edf0bd8a1b9fa94db7aa1c9ced609baa2eb4`。完成后 Service Port 已恢复关闭，并复核登录票据、默认信任和多端插件端口均关闭；该证据不包含真机、RC 或 Production；
- 固定 Node `24.18.0` 下 evidence 更新后的 `pnpm agent:validate --mode=changed --task=C-016` 已保守升级为 full 并返回 `automated=PASS`（174248ms）；此前本机 Node 24.6.0 生成的 supply-chain provenance 被 exact-version scanner 正确拒绝，未被当作 PASS。
- 固定 Node `24.18.0` 下 evidence 更新后的 `pnpm agent:validate --mode=task --task=C-016` 返回 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`（87524ms），路径提升 Profile=`security`，required evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；PR #182/ADR-0009 的 development-only threat boundary 已获 owner 接受，Production authorization 不适用于本任务且保持 `NO_GO`，Mini Program DevTools conformance 已完成。
- PR #183 exact head `4ffcd37bfc152ac88498715778f02bdb4eeb909c` 的 CI run `34001276671` 保留首次失败证据：9/11 SUCCESS，唯一实际失败 lane 为 `automated (api-e2e)`，聚合 Gate 随之失败；`T-C016-CORE-E2E-001` 在后续产品日签到收到稳定 `503 DEPENDENCY_UNAVAILABLE`，此前 exact-head run `33978910957` 和本地三次 stability 均通过，因此不得以重跑覆盖该 flaky failure；
- 根因边界是测试在晚间写入后只调用一次 outbox relay，证明了 enqueue/PUBLISHED，却未等待 Background consumer 的 Inbox/周汇总事务完成便推进产品日期；修复改为循环 relay 并以真实 PostgreSQL 断言 `FAILED=0`、`PENDING=0`、`TERMINAL Inbox=0` 且每个 `PUBLISHED` event 都有完成 Inbox receipt，不使用固定 sleep、增加 retry 或放宽 timeout；Check-in 失败诊断只保留 operation、Error name 与稳定 code，不记录 message、SQL、正文或用户字段；
- 修复后固定 Node `24.18.0` 的 `pnpm test:core:e2e:stability` 为三套全新 PostgreSQL 18/Redis 8 容器 `3/3` PASS、retry=`0`；Inbox terminal 收紧后的聚焦 core E2E 再次 `1/1` PASS。一次提交前 changed Gate 被本机 Testcontainers Redis host-port 10 秒绑定超时正确判为 `INFRA`，未记 PASS；同环境聚焦 Queue integration `8/8` PASS 后，完整 changed→full Gate 为 `automated=PASS`（166758ms），最终 task Gate 为 `automated=PASS`（83010ms）；修复实现 head `1ba7ac6acac12a706872820ac2e9556138051c56` 的 exact-head CI run `34002593800` 为 11/11 SUCCESS，其中 `automated (api-e2e)` 52 秒通过，首次失败不会改写为 PASS。

## 2026-09-03 E-017 启动

- owner 明确接受阿里云 ECS 只作为 `DEV_LITE`，仅处理 synthetic 可重建数据，`production_eligible=false`，Production/RC 保持 `NO_GO`；该决定记录于 Accepted ADR-0009；
- 新 ECS 位于上海地域，Ubuntu 24.04.4 x86_64、2 CPU、实际 `MemTotal=1651684kB`、40 GiB 系统盘且约 35 GiB 可用、3 Mbps；时区/NTP 合格，Docker 未安装、swap=0、UFW 未启用，当前只监听 SSH；
- owner 授权后，阿里云控制台已完成安全验证，导入现有公钥为 `dailyenergy-dev-lite-2026`、绑定唯一空实例并普通重启；固定 ED25519 主机指纹下 `root` BatchMode 登录通过；公钥、IP、实例 ID 与账号信息不进入仓库；
- DEV_LITE 不购买外部对象存储；使用 `network_mode:none`、无 secret/volume/host port 的 one-shot 内存对象 smoke。该证据只证明本地 synthetic PUT/GET/hash/DELETE 合同，不替代旧 E-012 COS 或未来生产 OSS/CDN；
- 约 1.6 GiB 实际 RAM 禁止九服务常驻：只保留 PostgreSQL、Redis、dependency stub、API、TLS core；Admin、Interactive、Background、Restricted 与一次性 job 按锁保护的窗口逐个启动并立即停止；swap 仅作突发缓冲，不替代资源预算；
- 不复制腾讯云 DEV volume、dump、release state、object、secret 或 credential；服务器不 checkout、不现场 build，只接受 main-bound、同 run CI 通过且 digest 固定的 bundle；
- 只读安全审查发现并修复旧 bundle 安装、跨 topology dirty state、阶段 service set/one-shot、pull recovery 与 Admin TLS 边界；Node 24.18.0 与官方 npm registry 下，最终 `pnpm agent:validate --mode=full --task=E-017` 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`，部署测试 `74/74`，Source registry 为 `1004 total / 538 COVERED / 466 PLANNED`；Gate 生成的 15 个 Prisma 非语义格式副作用已按 owner 授权恢复；
- owner 已审核通过 PR #172 的 DEV_LITE threat boundary，并授权依赖顺序合并 #170/#172；两者均经正式 exact-head verifier、squash merge 与 merged-main 11/11。owner 另行授权触发 `main@9db16852` publication，并对阿里云空实例创建 2 GiB swap、安装 Docker/Compose 和固定 Node、启用仅 SSH 入站 UFW、创建 fresh synthetic secrets；继续禁止腾讯云状态/凭据迁移、公网 80/443 和 Production/RC；
- E-017 implementation PR #172 已在 exact head `1be36235bf3050b3d0925c2fabfdd1319336ff6f` / CI run `33737332264` / 11 checks 验证后 squash 合并为 `9db168528ffc9e25e476f6390be85c9403dc7252`；merged-main CI run `33737657223` 11/11 SUCCESS；
- main-bound publication run `33738800444` 已通过 source/CI gate 并推送五个 role image，但真实 image probe 以 `DEV_RUNTIME_IMAGE_PROBE_INVALID:api-deploy-config` 拒绝，未生成或上传 bundle；根因是 E-013 后 Redis/telemetry fingerprint 字段未同步，且 DEV_LITE prefix 需要 profile 绑定。该 run 的 tag 禁止安装/部署，修复必须重新走完整 PR/main Gate 后产生新 run；
- 阿里云 bootstrap 已完成：2 GiB persistent swap、Docker `29.7.2`、Compose `5.5.0`、固定 Node `24.18.0`；UFW active 且仅允许 SSH，Docker active/enabled、零容器/零镜像，`/srv/dailyenergy` 仍不存在，受保护端口无非 loopback 监听；Docker 官方 CDN 在上海 reset 后改用 Docker 官方签名 key 验证的阿里云 Docker CE 镜像完成安装；
- runtime fingerprint 修复已将 Redis/telemetry 字段与 STANDARD/DEV_LITE prefix 绑定到 deployment helper、image probe、materializer 与 manifest validator；编译后 API parity 为 2/2，部署测试 `74/74`，Node 24.18.0 + 官方 npm registry 下 full security Gate 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`；本次 15 个 Prisma 非语义生成副作用已按 owner 授权恢复；
- runtime fingerprint 修复 PR #173 已在 exact head `a9b60ca43816bb9154df15a52e80880dfb283bbb` / CI run `33740464810` / 11 checks 验证后 squash 合并为 `8640a12bb1457f13b90c39d499a8cb36a0e06a72`；merged-main CI run `33741540390` 11/11 SUCCESS；replacement publication run `33741778621` 的真实 image probe、proxy、supply、V3 bundle 18-file 校验与 artifact 上传全部 PASS；
- 阿里云已创建 fresh 8-file secret version 并安装 generation 1 bundle；首次 deploy 在 pull 阶段因 Docker Hub 国内直连 DNS/网络超时而按合同失败，migration 未进入、Accepted state 未写、dirty operation 保留。五个 GHCR digest 已串行缓存；最初从 Apple Silicon 本机传输的 PostgreSQL/Redis archive 虽通过 SHA-256 与 `tag@digest` 解析，但实际只含 `linux/arm64` platform content，证明 tag/index 可解析不能替代容器内架构执行证据；第三方 registry mirror 未获授权且未配置；
- offline pull 修复的部署测试 `74/74` 通过；完整 Gate 连续两次只在 audit metadata 阶段失败，根因是本机全局 npmmirror 与 corepack 子进程覆盖不稳定，而显式 npm 官方 registry audit 为 `critical=0/high=0`。修复将官方 `registry.npmjs.org` 固定进生产 audit 命令并以 CI policy test 防止回退；阈值仍为 high/critical=0；
- DEV_LITE `pull --policy missing`、STANDARD `pull --policy always` 与官方 audit registry pin 的最终 full security Gate 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`；部署测试 `74/74`、CI policy `29/29`、audit `critical=0/high=0`，本次 Prisma 非语义生成副作用已按 owner 授权恢复；
- owner 于 2026-09-05 审核并授权合并 offline pull 修复；PR #174 在 exact head `137c88d34e3183ad7d14c808df67302ca6f01e55` / CI run `33845762969` / 11 checks 验证后 squash 合并为 `b4dba9f26d0318080e0bde36f9d6d3238f16912d`，merged-main CI run `33939690862` 11/11 SUCCESS；publication run `33939833910` 的五 role image、runtime/proxy/supply、V3 bundle 18-file 校验与 artifact 上传全部 PASS；
- 新 bundle `devr-b4dba9f26d03-88fa366d62c70ea4b9ba236b` 安装通过并按合同以 `SUPERSEDED_BEFORE_MIGRATION` 取代旧 pull failure；五个新 GHCR digest 最终全部拉取。旧腾讯云 x86_64 主机只导出同一官方 PostgreSQL/Redis exact digest 的公开 immutable image layers，不读取或迁移 volume、dump、secret、release state、object、credential 或日志；amd64 archive SHA-256=`72ef84f3317c316404a591816a8c7a04b1392a91dfd1b8f653711c0ff55617c3`，远端 gzip/SHA、image metadata 与 network-none `uname -m=x86_64` 均通过；
- amd64 修复后 PostgreSQL 18 与 Redis 8 均 healthy，dependency stub 本身通过 bash loopback HTTP 返回 200，但继承的每 2 秒 Node `fetch` healthcheck 在 0.1 CPU / 64 MiB 限额下持续超过 2 秒、占满 CPU 并积累 health PID，导致 `stateful-ready` 假阴性；deployment 仍在 migration 前失败、Accepted state 不存在、原 operation 与 volumes 保留。聚焦修复只为 DEV_LITE 固定轻量 bash loopback HTTP 探针并增加 policy negative test，不提高资源限额或放宽 healthy 要求；
- owner 于 2026-09-05 审核并授权合并 healthcheck 修复；PR #175 在 exact head `a835b8c43efede246b6fa7a70ec49f46f5623363` / CI run `33944596672` / 11 checks 验证后 squash 合并为 `4b12d08c220cdf519d8b8d3d92d5995783e7c346`，merged-main CI run `33950575390` 11/11 SUCCESS；publication run `33950701210` 的五 role image、runtime/proxy/supply、V3 bundle 18-file 校验与 artifact 上传全部 PASS；
- 新 bundle `devr-4b12d08c220c-586c629cb1a811d78a81b17e` 安装并按合同取代旧 pre-migration failure；分段缓存五个新 GHCR digest 后，轻量 dependency-stub healthcheck 与 PostgreSQL/Redis stateful readiness 均在真实 2C2G 主机通过。migration 第一条 `database-init prepare` 在启动容器前被 Compose v5 以 `service database-smoke depends on undefined service postgres` 拒绝；根因是 one-shot 命令只激活 `dev-lite-one-shot` 而未激活依赖模型所需的 `dev-lite-core`。`migration_applied=false`、`migration_verified=false`、Accepted state 不存在、operation 与 volumes 保留；修复只让所有 one-shot 命令同时激活 core/one-shot profiles，仍固定 `run --no-deps`，不增加实际并发服务；
- owner 于 2026-09-05 审核并授权合并 one-shot profile 修复；PR #176 在 exact head `c63e8de93e79cbaaeb49e097c00a9307e9948d79` / CI run `33953077320` / 11 checks 验证后 squash 合并为 `98b7c33e12b1c95be5e1b0ed482c46759045f506`，merged-main CI run `33955032026` 11/11 SUCCESS；publication run `33955155237` 的五 role image、runtime/proxy/supply、V3 bundle 18-file 校验与 artifact 上传全部 PASS；新 bundle `devr-98b7c33e12b1-84a47aea55262c8708b1e7d7` 已服务器端二次验证并安装；
- 现有失败 operation `b170b082-692c-47ad-a46e-5192515a7827` 的 `active_phase=migration`，即使 `migration_applied=false`、`migration_verified=false`，Accepted Runbook 与 `replaceableFailedInitialOperation` 仍禁止新 artifact replacement；不得手工改 operation 或跨 bundle 执行控制器。重建预览固定为 project `dailyenergy-dev-lite` 的 3 个 stopped containers、`dailyenergy-dev-lite_postgres_data` 48.54 MB、`dailyenergy-dev-lite_redis_data` 0 B、dirty deployment state；Accepted state 不存在、受保护端口无监听。执行前必须取得 owner 对永久删除上述 synthetic volumes/state 的单独明确授权并先归档无 secret failure receipts；
- owner 于 2026-09-05 明确审核通过重建预览并授权：先归档无 secret operation/receipts，再删除上述 3 个 stopped containers、2 个 synthetic volumes、Compose networks、dirty deployment state 与 3 个失败 release runtime-secret 目录；保留 immutable bundles、镜像、GHCR 登录和 `dev-lite-secret-v1`，创建 fresh `dev-lite-secret-v2`，使用 publication run `33955155237` 的同一已验证 source bundle 从空状态部署；Production/RC 继续 `NO_GO`；
- 重建前 `/srv/dailyenergy/deployment` 已归档到 ignored 本地 artifact，远端/本地 SHA-256 均为 `d1313f9254f9bf18164358ebd45eb1c4b54c7b2c46c26df03b576578eb64a7cb`；gzip、闭合文件清单和 6 个 JSON 敏感值扫描通过，只含 operation、两份 supersede receipt、三个无值 ReleaseManifest 与 lock 元数据。随后已按授权删除 3 个 containers、2 个 volumes、10 个 networks、dirty deployment state 与 3 个 runtime-secret 目录；复核全部为 0，5 个 bundles、GHCR、v1 和 images 保留；
- fresh `dev-lite-secret-v2` 已在主机生成完整 8-file `0600` 集，未继承 v1 admin credential；同一 run `33955155237` source bundle 安装得到 v2-bound `devr-98b7c33e12b1-1fa3c9a0f22237f60b66f104`。五个新 application digests 已逐个缓存，七个 Compose images 均验证 `linux/amd64`；fresh deploy 在创建 operation 前以 `PREFLIGHT_HOST_CAPACITY` 拒绝。清理两份已有本地校验副本的远端 base-image transfer archives 与可重建 apt cache/lists 后，可用空间为 `21631524864` bytes，仅高于 20 GiB 门槛 `156688384` bytes（约 149 MiB），不足以承担 PostgreSQL 初始化和逐阶段 20 GiB guard；
- 当前 22 个 image refs 包含 PostgreSQL/Redis、latest `main@98b7c33e` 五 role set 与三个从未成为 Accepted/N-1 的旧五 role sets；Docker 报告 images `12.91 GB`、reclaimable `12.49 GB`。删除旧 15 refs 可由保留 bundles/GitHub artifacts/GHCR exact digest 重建，但 owner 此前明确要求保留 images，因此在取得新的精确 image-removal 授权前 E-017 保持 Blocked；
- owner 于 2026-09-05 明确批准删除三个从未成为 Accepted/N-1 的旧五 role image sets 共 15 个精确 digest refs；删除未使用 `--force` 或 prune，复核镜像闭集只剩 latest `main@98b7c33e` 五 role 与 PostgreSQL/Redis 共 7 refs，bundles/GHCR/v1/v2 保留。可用磁盘从 `21631524864` 提升到 `29649711104` bytes，增加约 7.6 GiB 运行余量；
- v2-bound release fresh deploy 已通过 preflight、pull、stateful-ready、maintenance、worker-drain 与完整 migration，operation `38877a0e-97c1-4c8d-9baf-a3152b06be1c` 记录 `migration_applied=true`、`migration_verified=true`；随后 `worker-interactive` 在创建容器前因只激活 `dev-lite-interactive`、未激活其 Compose dependency model 所需的 `dev-lite-core` 而失败。修复将 Admin/Interactive/Background/Restricted convergence 同时激活 core+目标 profile，仍固定 `up --no-deps`；当前 migrated volumes/operation 保留，core 已停止，Accepted state 仍不存在；
- transient profile closure 的 deployment suite `75/75` 通过；真实阿里云以 core+interactive profiles、`up --no-deps` 启动 worker-interactive 并通过 phase runtime guard：4 running、1 transient、OOM/restart/public ports 均为 0、disk floor 20 GiB，trap 随后停止全部服务。固定 Node 24.18.0 full security Gate 首次仅因本机 Testcontainers PostgreSQL host port 10 秒绑定超时失败，聚焦 queue integration `8/8` 复核后完整 Gate 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`；
- 因当前 operation 已完成 migration，新 artifact 仍不能替换；第二次重建预览为 4 个 stopped containers、`dailyenergy-dev-lite_postgres_data` 71.4 MB、`dailyenergy-dev-lite_redis_data` 0 B、10 networks、dirty operation/state 与 `devr-98b7c33e12b1-1fa3c9a0f22237f60b66f104` runtime-secret 目录。Accepted state 不存在；删除前仍需 owner 在审核 PR #177 后单独明确授权，计划保留 latest 7 images、所有 bundles、GHCR、v1/v2 并创建 fresh v3；
- owner 审核通过并授权合并 PR #177、发布新 bundle 与第二次完整 synthetic DEV_LITE 重建；PR #177 exact head CI run `33961266770` 11/11 PASS，squash 合并后 merged-main run `33964293962` 11/11 PASS，publication run `33964437990` 的 V3 bundle 与五 role image PASS；第二次重建归档 SHA-256=`55fd3d9284f226fda697abe23d9733679bd224f4f18817d68d1a5daa5c16ecb2`，闭合成员、gzip、operation 与敏感值扫描通过，随后仅删除授权的 4 containers、2 synthetic volumes、10 networks、dirty state 与一个 v2 runtime-secret，保留 images/bundles/GHCR/v1/v2 并创建不继承旧 credential 的 fresh v3；
- v3-bound fresh N `devr-adb8a7a5ac0f-29ca176313a877805c7428f9` 从空状态完成 18/18 deploy，Accepted current/catalog 与 PASS receipt 写入，operation 清除。首次 Docker clean restart 暴露 Admin 因继承 `on-failure:3` 在 daemon restart 后复活，reconcile preflight 正确 fail closed；显式 containment 后同一 operation 完成 17/17 且 state SHA-256 不变；
- 修复将 Admin 与三个 Worker 及所有 one-shot 的 transient restart policy 闭合为 `no`，并同时验证 source 与 canonical merged Compose；PR #178 exact head `064306653d37183c7e27688afbabf57ed0f365ae` / CI run `33965800866` 11/11 PASS，squash 合并为 `921f2eb1bec4d3e21d54fdbbc702120ea5025783`，merged-main run `33965927848` 11/11 PASS，publication run `33966042523` PASS；
- v4 只继承 v3 PostgreSQL admin/container credential 并轮换其余 6 个 application/fault 值；N+1 `devr-921f2eb1bec4-1723de8b593718c7dab57816` 已完成 N→N+1 18/18、无人工 stop 的 Docker clean restart + reconcile 17/17、唯一 target rollback N 18/18 和 redeploy N+1 18/18，共 6 份独立 PASS receipt；最终 current/catalog=N+1、rollback target=N、operation 不存在、5 core healthy、OOM/restart/public protected ports=0。31 个一分钟 soak 样本全部通过，持续约 30 分钟，最小可用内存 `797798400` bytes、最大 swap 使用 `0`、`pswpin/pswpout` 增量 `0/0`、最小磁盘 `24158523392` bytes；无值原始 JSONL 已按远/本相同 SHA-256 `fd0022ef4944fe8f748e4209c6efb7953aa1aa7e7e68c5e1d5b89ca113a4801e` 保存在 ignored 本地 artifact；
- 在 E-017 完成和返回 C-015 前，不启动 C-016；C-015 的生产 bundle、主体/位置/受托方/跨境和 Legal review 继续阻塞 Production/RC。

## 2026-09-02～09-03 外部证据补齐进度

- 项目所有者已授权 Agent 准备 C-015 剩余证据，并在微信开发者工具中提供“见见今天”的既有 AppID；AppID 只用于本机忽略配置和 IDE 项目，不写入仓库或证据正文；
- 微信开发者工具 `Stable v2.01.2510290` / 基础库 `3.7.12` 已通过 11 路由 smoke；owner 明确允许后仅开启本地服务端口，登录票据、默认信任和多端插件端口保持关闭；增强 no-replay runner 证明 `dimensions_expanded` 的 restart replay=`0`、fresh signal=`1`、storage keyword/digest change=`0`，完成后服务端口已恢复关闭；
- iPhone 17 / iOS 26.5 / 微信 `8.0.76` 使用 ENT-001 真机调试和只接收合成 `landing_viewed` 的临时 HTTPS recorder：正向通路先验证，正式清零后离线重启=`0`、恢复网络缓存恢复=`0`、显式新调试刷新产生正向事件；AppID 未持久化，私有 `urlCheck` 已恢复 `true`，Quick Tunnel 与 recorder 已终止；iOS no-replay 证据完成；
- Xiaomi MIX 2S / Android 10 / MIUI 12.5.1 / 微信 `8.0.76` 使用 ENT-001 真机调试和合成 recorder：模拟器基线 `1` 被排除，真机连接新增正向 delta=`1`；正式清零后离线重启=`0`、原页恢复网络 replay=`0`、显式刷新未产生新进程=`0`、联网冷进程重新扫码正向事件=`1`；Android no-replay 证据完成，Quick Tunnel 与 recorder 已终止，私有 `urlCheck` 和 LOCAL build 已恢复；
- 当前 head 的 LOCAL 候选 bundle build、Mini Program bundle Gate、C-015 analytics static test、已构建产物与 lockfile 禁止 SDK 名称扫描均通过；使用 Node `24.18.0` 生成的 supply-chain evidence 为 `5406` 个 build files、`750` 个 SBOM packages，artifact scanner PASS；这些结果未绑定实际 PRODUCTION API origin 或生产 OCI image，不能升级为生产 bundle PASS；
- 2026-09-02 npm 官方 audit 新报告 transitive optional `mysql2@3.15.3` 的 high advisory `GHSA-3f6p-5ww8-9rcr`；当前分支用最小 override `mysql2@3.22.0` 修复，复核为 `critical=0/high=0`，完整自动 Gate 已在 `9022e5b` 通过；
- 2026-09-03 npm 官方 audit 新报告 transitive optional `fast-uri@3.1.5` 的四个 high advisory（`GHSA-5jgf-p345-68v8`、`GHSA-f65p-4m7j-42xc`、`GHSA-fph4-wmhf-6fwf`、`GHSA-jqff-g426-hqxp`）；当前分支将既有最小 override 提升到 `fast-uri@3.1.6`，唯一生产解析版本与 frozen lockfile 策略通过，官方 audit 复核为 `critical=0/high=0`；Node `24.18.0` 下 `changed→full` Gate 为 `automated=PASS / MANUAL_EVIDENCE_REQUIRED`，exact-head CI run `33698970649` 为 11/11 SUCCESS；
- 首次修复 head `284f707` 的 CI 暴露 C-014 固定 2026-08-25 业务时钟与 queue `now()` 混用，导致 2026-09-02 后 status retention 抢先；`9022e5b` 为 due query 增加默认服务端当前时间、测试可注入的 `asOf`，真实 PostgreSQL 18 回归和 CI db-integration 均通过；
- `9022e5b` 的 CI run `33579547592` 为 11/11 SUCCESS，覆盖 docs/static/unit-contract/db/queue/API/Admin/resilience/AI/supply-chain/full Gate；这些自动证据仍不替代 DevTools/真机和 Privacy/Legal 人工证据；
- GitHub 当前只有 `development` environment，仓库和该环境均无 Actions variable/secret；没有可绑定的 STAGING/PRODUCTION API origin、生产 image set 或 Release Manifest；
- `api.weihan.ltd` 已通过两台阿里云权威 DNS 和系统 resolver 验证 A 记录发布，未发布 AAAA/CNAME；公网 HTTPS/HTTP 端口均超时而 SSH 可达，因此 TLS handshake、API 健康检查和生产 origin 绑定仍未通过；owner 已将旧腾讯云主机定为 `DEV_ONLY_EXPIRING`，新阿里云主机严格为 `DEV_LITE / PRODUCTION_INELIGIBLE`，不承接该生产 origin；
- 腾讯云 `DEV_ONLY_EXPIRING` 主机已通过已加载的专用密钥完成严格只读盘点：Ubuntu 24.04 x86_64、4 CPU/约 8 GiB/178 GiB、时钟同步、Docker/Compose 可用，9 个 synthetic DEV 容器健康；PostgreSQL/Redis 为本机 DEV 容器，TLS proxy 只绑定 loopback 8443/8444，主机未监听 80/443、UFW 只允许 SSH，且正式 `api.weihan.ltd` SNI 在 DEV proxy 上握手失败，因此该主机和 bundle 不具备生产资格；未读取 secret、env、日志、dump、volume 或用户内容；
- owner 已购买上海地域 Ubuntu 24.04 的阿里云 ECS（2 vCPU / 2 GiB / 40 GiB / 3 Mbps）；首次盘点时专用公钥尚未绑定，随后已按明确授权完成安全验证、key pair 绑定、普通重启和固定 host key 下的 `root` BatchMode 登录。该主机只获 `DEV_LITE / SYNTHETIC_ONLY / PRODUCTION_INELIGIBLE` 决策，不能替代 C-015 的生产 origin/image/manifest 证据；
- 本地脱敏 receipt 为 `.artifacts/c015/evidence-receipt.json`，SHA-256=`b1ea6a47128af3bdb7353ff10fdac26df49bd15c22ee91df7b6e1c28efc5a582`；该 ignored artifact 不替代 tracked 摘要、owner 接受或 CI；
- 实际处理主体、安徽合肥登记属地、隐私联系、Android 版本和“不向不满十四周岁用户提供服务”的 owner 输入仅保存于 ignored 本地表；未成年人决定仍需 Accepted 规范与最小拒绝路径，Privacy 工程自审仍 Pending，Legal reviewer 保持 `PENDING_QUALIFIED_PRC_LEGAL_REVIEWER`；
- 仍需完成：生产 origin/image/manifest、生产组件/受托方/region/跨境矩阵、最终用户说明和合格 Legal review。

## Post-merge receipt

- #157～#169 均先通过 exact-head verifier，再以 `--merge --match-head-commit` 合入 main；13 个原 PR head 均已验证为最终 main 的祖先，13 个 merge commit 均为双父；
- merge commits：#157 `4ac2009b`、#158 `38138a78`、#159 `aad63032`、#160 `873bcc24`、#161 `7d6d5cb9`、#162 `2e8935ed`、#163 `812595cf`、#164 `0ee0e66c`、#165 `90e8e23c`、#166 `6ee5e9fd`、#167 `2fa0df61`、#168 `d7411c18`、#169 `fec5c96d`；
- 最终 PR #169 exact head `453eb55504dab35209c0886eefede51342547199`，CI run `33373613585` 11/11 SUCCESS；merged-main CI run `33374088290` 11/11 SUCCESS；
- 一次性 merge window 完成后，repository `allow_merge_commit=false` 已恢复；main ruleset `21080906` 已恢复 deletion、non-fast-forward、required-linear-history、squash-only、11 strict checks、空 bypass；
- post-merge 状态最初通过 docs-only Draft PR #170 提交；owner 后续授权在同一 C-015 PR 完成证据准备、供应链 high 修复和固定时钟回归，PR 继续保持 Draft 且不解除剩余人工/生产 blocker；
- PR #170 exact head `c3c716605cb458ddcd88cf9bd2cbdc06d130c968` 的 CI run `33713182325` 为 11/11 SUCCESS，正式 merge verifier 通过后 squash 合并为 `0de26bf56f226246825a9a34fdd2a8967574dcda`；merged-main CI run `33736831445` 11/11 SUCCESS；C-015 仍因生产 bundle 与 Privacy/Legal 证据保持 Blocked；
- C-004～C-014 Issues #56/#57/#58/#59/#62/#60/#61/#63/#64/#70/#65 均已 CLOSED 并附 merge receipt；C-015 Issue #68 因外部证据 Pending 保持 OPEN；
- owner 代码与 differential-query/four-plane threat-boundary 审核已通过；外部/真机证据仍 Pending，因此当前任务不标记 Done，Production/RC 保持 `NO_GO`。

## 0. 统一审核修复

- 项目所有者于 2026-08-31 明确要求修复 C-004～C-015 统一审核发现；该安全/正确性缺陷批次中断原 In Review 状态；
- 项目所有者已明确授权基于 PR #168 创建统一修复 Draft PR；授权不包含 force-push、改写 #157～#168、运行 exact-head verifier、标记 Ready 或合并；
- 统一修复 Draft PR #169 已基于 PR #168 精确 head 创建；verified status head `884a2050f19352bfb2371535a1c9f9abc29b2e6e` 的同一 CI run `33357674745` 已 11/11 SUCCESS；
- 项目所有者于 2026-08-31 明确“审核通过”，接受 PR #169 的代码修复与 differential-query/four-plane threat boundary；该决定不替代真机、生产 bundle、处理主体/位置/用户说明证据，也不授权 force-push、错误 base merge 或 Production/RC；
- 项目所有者随后明确选择 merge commit 保留 #157～#168 stack ancestry；仓库当前仅允许 squash，因此该一次性策略要求在受控合并窗口临时启用 `allow_merge_commit`，逐项 exact-head 合并后恢复为关闭，不执行 branch rewrite；
- PR #157 exact-head verifier 已以 head `9a902a5d2d5b666be33f9c90faa92dffafce0037` / run `32456442334` / 11 checks 通过，但 GitHub ruleset 因 `required_linear_history` 与 squash-only 拒绝 merge commit；没有发生合并；
- 仓库 `allow_merge_commit` 已恢复为 `false`，main ruleset 仍保持 deletion/non-fast-forward/linear-history/squash-only/11 strict checks/no bypass，PR #157 已恢复 Draft，main 仍为 `97b7181ea172f86d0ac3fe37af464f6bd0f169d8`；
- 项目所有者于 2026-08-31 明确批准一次性 ruleset 变更：临时启用 `allow_merge_commit`、移除 main `required_linear_history`、把 allowed method 从仅 `squash` 改为仅 `merge`；其它规则必须保持，完成或中止后原样恢复；
- 修复范围只覆盖已报告的幂等与时间边界、continuation/DayLit 收敛、Safety/删除竞态、本地敏感缓存与期限、规则/template invariant，以及 C-015 信号、指标、Gate 和基数合同；
- 不改变 Accepted 产品方向、框架、数据库或服务边界，不启动 C-016，不将人工证据或 Production/RC Gate 冒充完成；
- 修复先在独立顶层分支完成并验证；未经项目所有者授权，不 force-push 或重写现有 stacked PR；
- 原 PR head/CI 只作为修复前基线，不能继续作为修复后通过证据。

## 1. 连续推进授权与 stacked 规则

- 项目所有者于 2026-08-21 授权按依赖顺序连续完成 C-004～C-015，并在 C-015 后统一审核；
- C-004～C-015 不逐项请求用户审核，仍各自使用聚焦 stacked branch/PR、独立任务 Gate 与持久证据；
- 下游 branch 基于上游 verified final head；上游 PR 未被提前接受或合并，统一审核前全部保持 Draft；
- 任一缺失 Accepted 决策、无法满足的依赖、外部授权或手工证据仍须如实阻断，不因连续授权而猜测。

## 2. 修复前已验证 C-004～C-015

- C-004 Draft PR #157 verified head `9a902a5d2d5b666be33f9c90faa92dffafce0037`，CI run `32456442334` 11/11 SUCCESS；
- C-005 Draft PR #158 verified head `e0383934f2d224e1d3e1636ab24311656f7b2604`，CI run `32463505126` 11/11 SUCCESS；
- C-006 Draft PR #159 verified head `743e1d8679478f6feec961c87cca0b31c81230b5`，CI run `32468906982` 11/11 SUCCESS；
- C-007 Draft PR #160 verified head `4fdf0b557d699369b60f72f872d74599b403bd2f`，CI run `32680445291` 11/11 SUCCESS；
- C-008 Draft PR #161 verified head `7e4a6e1b1b21eda9ea5fb51184cc7ca0047b86ac`，CI run `32688523258` 11/11 SUCCESS；
- C-009 Draft PR #162 verified head `941c302995935b763dae3b45c5a56fddf68bdae2`，CI run `32692776724` 11/11 SUCCESS；
- C-010 Draft PR #163 verified head `e6dc3717ad94799ab821e6d5c983dec6dd568043`，CI run `32697952655` 11/11 SUCCESS；
- C-011 Draft PR #164 verified head `3ca1105b676cc01b6af1d9d6b4f1bf28e84d7589`，CI run `32705520165` 11/11 SUCCESS；
- C-012 Draft PR #165 verified head `b70b9e390ab5d8514d13c576f21bdade18ad18e6`，CI run `32728000420` 11/11 SUCCESS；
- C-013 Draft PR #166 verified head `e43e75ba8a18e013709578d5dfc64764c0d7b787`，CI run `32742512307` 11/11 SUCCESS；
- C-014 Draft PR #167 verified head `42be22699254a57a1607b4c2725c73e4006e6a45`，CI run `33317649790` 11/11 SUCCESS；
- C-015 Draft PR #168 当前 remote head `fd04b787926127bda64fc6cb07cfcf356d85ed8b`，CI run `33323476723` 11/11 SUCCESS；此前 implementation/status heads 只保留为历史证据；
- C-004～C-015 均保持 In Review、PR Draft、Issue Open；owner manual evidence 进入当前统一审核；
- exact-head merge verifier 因 Draft/unified review 延后，Production / RC 继续 `NO_GO`。

## 3. C-015 修复前交付

- `packages/shared-schemas` 建立 58 个事件的 executable registry：25 PRODUCT、14 optional PRODUCT、4 GOVERNANCE、10 RUNTIME、5 SAFETY_CONTROL；逐事件平面、生产者、属性和枚举封闭，wrong plane/unknown field/provider-model/正文/高基数 ref 整条拒绝；
- `POST /v1/analytics/signals` 只接受八类 identity-free 客户端信号；服务端绑定 product date/environment，前九个计数只在进程内，第十个才写 T4，写失败直接丢弃；Mini Program 2 秒超时、不附 session、不写 storage、不跨重启 replay；
- `@daily-energy/server-core/analytics` 实现 T0 transient observation → T4 的 `k=10`、最多两维、父桶/OTHER/移除第二维/全抑制和 raw-content detector；subject key 只存在于函数入参，不进入输出；
- 23 个 S-25 metric、4 个 count-free Gate、Wilson 95% 区间和 10 个 fixed fixture 已实现；D1/D3/D7 使用当前 ActivationCycle + EncounterLink 精确 D0+1/+3/+7 和成熟窗口；Q01/Q02 明确 `UNAVAILABLE`；
- PostgreSQL 新增四张物理隔离 T4 aggregate 表、metric snapshot 与 Gate snapshot；无 raw event/user/session/device/cross-day subject 表，API/Background 均无直接读取权限；约束强制 k、两维、suppressed 无精确值、revision replacement 和 13 个自然月 expiry；
- Background 静态 capability 新增 `AnalyticsAggregationDue` / `AnalyticsRetentionDue`；queue envelope 只有既有 opaque ref/revision/time，按上一 finalized product date 调封闭 rebuild/TTL 函数；
- 第三方 analytics/BI/ad/replay SDK、用户下钻、session replay、个体实验 assignment、素材/渠道 D1/D3/D7 均有静态 Gate 并保持关闭；只使用粗 `scene_code`；
- authority/source registry 新增 S-24 106 个 Source ID 与 S-25 79 个 Source ID，当前 `538/1004 COVERED`、`466 PLANNED`、`0 NA_WITH_REASON`。

## 4. C-015 修复前验证

- `pnpm agent:prepare C-015 --remote --deep`：`READY`，Profile=`security`，15 个 required sources，remote/dependencies/Node 24.18.0/pnpm 11.17.0/GitHub PASS；
- format、lint、architecture、typecheck、contract/codegen、registry、analytics static、phase Gate 与 `git diff --check` 全部通过；contract Gate 为 60 error codes / 66 paths，55 个根 JSON Schema；
- root tests `18/18` Turbo tasks、build `9/9`；API `155/155`、Mini Program `81/81`、server adapters `56/56`、server core `61/61`、shared schemas `64/64`、Worker `10/10`、API Client `4/4`；
- 真实 PostgreSQL 18 完整 Gate `90/90`：15 migrations、80 application tables、36 enums、81 functions、SQL-001～020、TX-01～09、角色/grant、catalog drift、upgrade/rollback/restore 与 C-001～C-015 专项全部 PASS；
- C-015 PG18 专项证明 API/Background 无直接 T4 read、sub-k/第三维/未知事件拒绝、23 metric/4 Gate、D1/D3/D7=`7/20`/`4/20`/`3/20`、same revision 不加倍、revision 2 重算 D1=`8/20`、Q01 UNAVAILABLE、forbidden columns=0 与 13-month purge；
- 真实 Redis 8 / BullMQ 5 / PostgreSQL 18 queue integration `8/8`；新增 Background capability 未破坏 outbox/inbox、empty Redis rebuild、profile、guard 和 drain；
- `pnpm agent:validate --mode=changed`：`changed→full / automated=PASS / MANUAL_EVIDENCE_REQUIRED`；
- `pnpm agent:validate --mode=task --task=C-015`：`automated=PASS / MANUAL_EVIDENCE_REQUIRED`；
- `pnpm agent:validate --mode=full --task=C-015`：`automated=PASS / MANUAL_EVIDENCE_REQUIRED`；
- CI audit 单次 registry response metadata 异常后直接复核为 `critical=0/high=0`，三个最终 Gate 均在正常 audit 下自动化 PASS。

## 5. 统一审核修复结果

- C-004 固定跨 04:00 幂等回放与持久接受时钟；C-005 关闭 continuation visibility 竞态，并把实际 Node tzdb release 绑定到 runtime evidence、supply digest 与向后兼容的 ReleaseManifest；
- C-006 重算并验证 overall score；C-007 建立 12 类稳定 Safety violation code、精确 controlled-template binding 与一字称呼回归；
- C-008/C-010/C-011 在锁后复核 04:15/04:30、补 DAY guard 投影与可重试 DayLit outbox，并修复历史 cache note/MISSING/TTL/scope；C-009 恢复 Today 接受布局顺序；
- C-012/C-014 对 Safety/DataTask 写入强制 ACTIVE account fence；C-013 对 superseded weekly snapshot/summary 使用不续期的固定 30 天 expiry；C-014 客户端在发请求前拒绝并清除过期删除状态 grant；
- C-015 修正内存 cell identity、封闭版本桶、页面 signal wiring、M05/M19/M22、G01～G04 fail-closed evidence 与 deletion-aware source query；
- Prisma migration checksum、catalog fingerprint 与 API contract 已重新生成；正式 contract fingerprint 为 `4f25a52e42831a6ecaee032c92a92244e262169e452cf8a25389c0ba450a89a5`。

## 6. 修复后验证

- `pnpm agent:validate --mode=full --task=C-015` 使用 checksum 校验的临时 Node `24.18.0` 与官方 registry：`automated=PASS / MANUAL_EVIDENCE_REQUIRED`；required manual evidence=`threatBoundaryReview, productionAuthorizationWhenApplicable`；
- root tests `18/18` Turbo tasks、build `9/9`；API `158/158`、Mini Program `87/87`、shared schemas `64/64`、server core `65/65`、prompt library `12/12`、server adapters `57/57`；
- 真实 PostgreSQL 18 完整 Gate `90/90`，DB drift=`80 tables / 36 enums / 208 indexes / 225 constraints / 36 triggers / 83 functions`；真实 Redis 8 / BullMQ 5 / PostgreSQL queue Gate `8/8`；
- E-012 deployment contract `50/50`，证明新发布必须保存真实 tzdb release、runtime/manifest 漂移 fail closed，同时历史 ReleaseManifestV1 仍可读取；
- PR #169 verified status head `884a2050f19352bfb2371535a1c9f9abc29b2e6e` 的 CI run `33357674745` 为 11/11 SUCCESS；
- PR #169 owner-reviewed head `405f3c29fc916cfb314f9a665e8093df57911bf6` 的 CI run `33357978808` 为 11/11 SUCCESS；
- PR #169 merge-strategy head `3d33a80df646097cc1fcef361e9c4a08703cd656` 的 CI run `33368423171` 为 11/11 SUCCESS；
- format、lint、architecture、typecheck、codegen、contract、registry、agent workflow、CI audit/supply chain、`git diff --check main` 均通过；
- full Gate 内部 `prisma generate` 的非语义格式副作用已按项目所有者授权恢复；四个 C-014 生成模型只保留行尾空白清理。

## 7. 手工证据与发布边界

- manual evidence：`tests/manual-rc/c015-evidence.json`；owner differential-query/four-plane threat review 已通过；WeChat DevTools/真机 offline no-replay、生产 bundle 无第三方 SDK 与实际主体/位置/用户说明仍 Pending，不由 Agent 自签；
- C-004～C-015 的 owner content/design/threat/real-device evidence 进入统一审核，不因自动 Gate 全绿而伪造人工 PASS；
- 生产 scheduler、incident threshold、受托方、部署、发布与 Production authorization 不属于自动 C-015 证明；Production / RC 保持 `NO_GO`。

## 8. 精确下一动作

1. C-016 只使用 synthetic DEV_LITE 完成首次进入到七天、删除、并发、离线、Redis loss、Worker crash、维护和 Safety 的黑盒回归；
2. C-015 生产 bundle、主体/位置/受托方/跨境、最终用户说明与 Legal review 继续独立补齐；这些延期项不阻塞 C-016 development，但持续阻塞 Production/RC；
3. C-016 Done 后才能把 C-017 提升为 Ready；C-017 只形成 Phase 3 development 的 go/fix/no-go，不自动部署生产、招募用户或开始 Alpha。

## 9. C-015 后统一审核

- 汇总 C-004～C-015 每个 Draft PR 的 final head、同 run CI、自动 Gate、手工证据和未决决定；
- 比较完整 stack 与 `main`，确认无任务越界、无下游偷跑、无安全/隐私/发布边界降低；
- 修复与新增证据通过后重新进行统一审核；项目所有者明确批准前不运行 exact-head verifier、不更新完成状态或准备合并。
