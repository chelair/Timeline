# PACK 开发台 · 项目配置填写说明

## 交给内网 AI 的任务

> 使用我提供的最新项目配置 JSON、开发活动指导书和已经确认的排期，返回一个 UTF-8 编码的 `pack-plan/1` JSON 文件，另附一份待确认清单。只处理数据。保留项目 ID、配置版本和已有对象 ID。每个新增或修改的对象写明原文位置 `ref`。没有依据的姓名、基线、日期、前置关系或评审结论不要猜测。判断不明的条目先留在清单中。不要修改源代码、直接改浏览器存储或生成完整项目备份。

资料仅在获准的环境内处理。配置包含角色、人名和项目排期。页面离线工作，选择文件并确认变更后立即重算。网页不解析 Word、Excel、PDF，也不会向 AI 发送数据。

如已用 `start.bat` 启动本机数据库版，获准在本机处理资料的 Agent 也可通过[本机服务 API](local-api.md)读取计划、预览并提交。两种方式使用相同的 JSON。仅供本机运行的模型和工具使用，不得把接口返回内容传到外网。

## 操作与合并规则

1. 在新建项目时选择“空白项目”，可由指导书建立首版依赖。选择“示例框架”则保留示例活动及初始依赖，后续修改进入当前连线。两者都有可调整的六个 TR、角色及默认阈值。真实项目需核对预置值。
2. 在“项目配置”导出当前配置。原样复制 `format / projectId / baseVersion`。填写资料编号 `documentId`、字符串版本 `revision` 和资料有效日期 `date`，日期统一用 YYYY-MM-DD。示例给出的编号、日期和数值仅供演练。
3. 可交回完整配置，也可只返回有变动的数组和字段。每行按 `id` 定位，新增用稳定的英文字母、数字、下划线或短横线编码。禁止复用已删除的活动 ID，禁止按顺序对原对象重新编号。`ref` 写明章节、表号和行号或已确认的项目决议。省略的对象和字段保留原值，绝不靠漏行删除记录。
4. “导入配置”先预览，核对原值、新值、影响范围和资料位置后确认。相同内容跳过。项目不匹配、旧配置试图覆盖新计划、未知字段、缺失关联、循环依赖或无效数值会拒绝整批。此时重新导出，基于最新数据合并。预览前后均可在“项目设置”导出当前项目完整备份。
5. 再次调整时重新导出。允许更新当前前置，`network.initial` 始终留存活动首次加入时的关系。已有实绩、报告、评审结果、归档、人工备注和卡片位置不属于本接口。周报月报仍使用 `pack-activities/1`，不能借报告更改配置。

## 字段

除文件头外，下表各节都是可省略的数组。已有对象只需要 `id / ref` 和拟改字段。新记录所需字段见下表。新活动、交付件、试制和测试均需 `name / gate / role / due`，分别表示名称、TR 编码、角色 ID、完成日。

| 数组 | 填写方式 |
| --- | --- |
| `roles` | 新增填 `label`，人名 `person` 可省略。人员未知保持待分配，已有人名仅经确认后修改。`pack` 是 PACK 整机经理，`pm` 是项目经理。共用同一角色的工作会同步更新人名，需要不同责任人时分别创建角色 ID。 |
| `gates` | 沿用导出的 TR 编码，可改 `name / plan / reviewOrg`。计划依次递增，修改 TR 日期不会平移其他活动，需同步调整相关排期。 |
| `activities` | 新增填 `lane / start / deps`。泳道可选 `material / batch / test / doc / design / manage / partner`。`deps` 仅放直接前置活动 ID，可跨 TR。`[]` 表示已确认无前置。手填进度的活动省略 `source`。新增汇总活动可用 `source` 关联同 TR 的 `material / batch / test / doc / issue` 明细，每类每 TR 仅一项汇总，已有汇总来源保持不变。 |
| `batches` | 新增填 `line / qty`，产线及计划台数。`purpose` 可选打样、试制、量产、待确认。可填 `bom` 和直通率目标 `minYield`（0～100，传 null 恢复项目默认）。实际产出、合格数、两轮模拟结果和 FAI 在业务页登记。 |
| `tests` | 新增填 `phase / category / samples / total`，对应阶段、类别、所需样机数和用例总数。`total` 为正整数且不小于已有通过数与失败数之和。`samples` 为非负整数。可填 `reportPlan` 和 `riskClass`（待确认、常规、长周期、高风险）。SIT 的 `orderId` 用同 TR 生产任务 ID。不能用配置绕过高风险回归。 |
| `deliverables` | 新增填 `domain` 及 `required`（必选或可选）、`tag`（常规、关键或安全）、`method`（新建或复用）。只写清单可省略 `start / deps`。要上图时同时给出这两项，系统生成 `doc_交付件ID` 节点。后续活动可引用该节点。调整节点仍在本行修改，切勿另建同名活动。 |
| `rules` | 仅一行，`id` 固定为 `project`。可改临期提前量 `lead`、过点预警提前量 `gateLead`、默认直通率目标 `minYield`、问题 DI 上限 `maxDI`、报告周期 `reportDays`。日数用非负整数，百分比填 97 表示 97%。 |

**责任和基线**　活动、交付件、试制和测试都可填 `domain`（责任领域）、`reviewOrg`（评审组织）、`baseline`（含单位的基线描述）、`acceptance`（验收要求）。后三项为展示文本，不会自动解析成通过条件。产量、直通率、样机数、测试用例数及报告计划应同时填入对应的数值或日期字段，才会参与计算。领域缺省时页面按泳道或业务类型显示。评审组织、责任角色、预警跟进人相互独立。所有角色共同服务于项目过点。

**依赖**　A → B 只写入 B 的 `deps`。行序、日期、同一 BOM、同一产线都不能作为依赖证据。产线调试活动填 `process: "setup"`，需要限定产线时填 `setupLine`，试制汇总的 `deps` 应包含对应调试活动。调试与试制串行。SIT 只核对选择的任务是否有足够合格样机。前置与样机来源分别维护。汇总任务与明细可分别指定负责人。独立上图的交付件与清单共用评审及归档结果，不重复计入准入。

## 空白项目演练

用启动日 2026-12-28 的空白项目，替换下面两处 ID 后导入。应出现调试 → 试制 → SIT → 试制总结 → 结项评审，试制目标 8 台，直通率目标 97%，测试需 3 台样机、12 个用例。试制总结同时出现在交付件和时间线上。示例框架已有同名汇总，使用该框架时应沿用其 ID。

```json
{
  "format": "pack-plan/1",
  "projectId": "复制最新配置的 projectId",
  "baseVersion": "复制最新配置的 baseVersion",
  "documentId": "DEMO-GUIDE",
  "revision": "A",
  "date": "2026-12-01",
  "roles": [
    {"id":"mfg","label":"生产接口人","ref":"职责表 2"}
  ],
  "gates": [
    {"id":"TR5","reviewOrg":"项目评审组","ref":"里程碑表 5"}
  ],
  "activities": [
    {"id":"runin","name":"一线调试","gate":"TR5","role":"mfg","lane":"batch","process":"setup","setupLine":"演示一线","start":"2027-05-03","due":"2027-05-06","deps":[],"baseline":"空载运行 2 小时","ref":"第 3 章第 1 行"},
    {"id":"trial","name":"小批试制","gate":"TR5","role":"mfg","lane":"batch","source":"batch","start":"2027-05-07","due":"2027-05-11","deps":["runin"],"ref":"第 3 章第 2 行","domain":"制造工艺"},
    {"id":"verify","name":"SIT 验证","gate":"TR5","role":"test","lane":"test","source":"test","start":"2027-05-12","due":"2027-05-19","deps":["trial"],"ref":"第 4 章"},
    {"id":"check","name":"试制结项评审","gate":"TR5","role":"pack","lane":"manage","start":"2027-05-23","due":"2027-05-24","deps":["doc_summary"],"reviewOrg":"项目评审组","ref":"第 5 章"}
  ],
  "batches": [
    {"id":"P01","name":"首张任务令","gate":"TR5","role":"mfg","line":"演示一线","purpose":"试制","qty":8,"minYield":97,"due":"2027-05-11","ref":"试制表 1"}
  ],
  "tests": [
    {"id":"T01","name":"装配验证","phase":"SIT","category":"工艺","gate":"TR5","role":"test","orderId":"P01","samples":3,"total":12,"reportPlan":"2027-05-21","due":"2027-05-19","ref":"测试表 1","domain":"测试验证"}
  ],
  "deliverables": [
    {"id":"summary","name":"试制总结","gate":"TR5","role":"mfg","domain":"制造","required":"必选","tag":"关键","method":"新建","reviewOrg":"工艺评审组","acceptance":"附验证结论和问题清单","start":"2027-05-20","due":"2027-05-22","deps":["verify"],"ref":"交付表 3"}
  ],
  "rules": [
    {"id":"project","reportDays":5,"ref":"报告要求 2"}
  ]
}
```

## 可选的离线预检

有 Node.js 20 或更高版本时，在项目根目录运行。第一项是“项目设置”导出的完整备份，第二项是 AI 返回的配置。命令只读，不会替代页面确认。

```powershell
node tools/check-activities.cjs "当前项目备份.json" "待导入配置.json"
```
