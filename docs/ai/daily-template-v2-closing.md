# Daily 模板 v2 收尾候选

- **文档状态**：Draft
- **最后更新**：2026-12-25
- **所属任务**：[AI-014](https://github.com/WeiHan1996/DailyEnergy/issues/81)
- **上游规范**：[ADR-0002](../decisions/ADR-0002-deterministic-daily-result.md)、[生成引擎](./generation-engine.md)、[Prompt 规范](./prompt-spec.md)、[内容安全](./safety.md)、[AI 评价](./evaluation.md)

## 提案

当前 `daily-template-v1` 的 `closing` 按风格固定，在 S-16 §12 的七日夹具中超过 5% 相似对阈值。
候选 `daily-template-v2-closing-candidate-v1` 只调整 `closing`。按服务端已经冻结的 `ProductDate`
选择 [七句候选文案](../../tests/ai-evaluation/daily-closing-proposal.json)，星期日索引为 0，星期六索引为 6。
星期只由产品日历日期计算，渲染不读取当前时钟、历史记录或用户身份，文案不显示星期。
其余字段使用同一冻结计划的现有渲染结果，包括事实、行动、任务、仪式和低状态约束。

本提案采用七句中性收尾，语气由既有的开场和正文体现。收尾维持 8～30 字，保留可停下的余地，
避免新增任务、暗示用户已执行、要求次日返回或承诺结果。当天表达在同一版本下可重复生成。

## 本地对照

用 Node 24.18.0、pnpm 11.17.0 执行 `pnpm --filter @daily-energy/server-adapters... build`，随后运行
`node tests/ai-evaluation/daily-closing-review.mjs`。候选通过与 Daily v1 相同的共享 Schema、绑定、人格、
Safety 和隐私候选校验。样本为同一虚构用户的七个固定产品日，每种内部风格各七次。

| 风格         | 校验通过 | v1 收尾相似对 | 候选收尾相似对 | 候选全段相似对 |
| ------------ | -------- | ------------- | -------------- | -------------- |
| BALANCED     | 7/7      | 21/21         | 0/21           | 0/21           |
| GENTLE       | 7/7      | 21/21         | 0/21           | 0/21           |
| LIGHT_HUMOR  | 7/7      | 9/21          | 0/21           | 0/21           |
| CLEAR_DIRECT | 7/7      | 21/21         | 0/21           | 0/21           |

四种风格的候选全文重复均为 0，最常见开场均为 1/7。评测报告记录候选版本、文案指纹、计数和零供应商调用。
现行版本的 E16-R03 仍保留实际失败结果。本地对照不提供发布资格。

## 待决策与实施

项目所有者审核七句文案与固定日历轮换。接受后为新版本冻结模板注册、计划输入和兼容合同，
接入完整的受控模板校验并覆盖行动、任务、仪式、风格和低状态组合。
历史结果按已发布版本读取，现行 v1 保留为可追溯基线。人工抽检、受控发布和真实供应商授权仍按各自门禁执行。
