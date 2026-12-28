# PACK 开发台 · 项目配置填写说明

## 交给内网 AI 的任务

> 使用我提供的最新项目配置 JSON、开发活动指导书和已经确认的排期，返回一个 UTF-8 编码的 `pack-plan/1` JSON 文件，另附一份待确认清单。只处理数据。保留项目 ID、配置版本和已有对象 ID。每个新增或修改的对象写明原文位置 `ref`。没有依据的姓名、基线、日期、前置关系或评审结论不要猜测。判断不明的条目先留在清单中。不要修改源代码、直接改浏览器存储或生成完整项目备份。

资料仅在获准的环境内处理。配置包含角色、人名和项目排期。页面离线工作，选择文件并确认变更后立即重算。网页不解析 Word、Excel、PDF，也不会向 AI 发送数据。

如已用 `start.bat` 启动本机数据库版，获准在本机处理资料的 Agent 也可通过[本机服务 API](local-api.md)读取计划、预览并提交。两种方式使用相同的 JSON。仅供本机运行的模型和工具使用，不得把接口返回内容传到外网。

## 操作与合并规则

1. 在新建项目时选择“空白项目”，可由指导书建立首版依赖。选择“示例框架”则保留示例活动及初始依赖，后续修改进入当前连线。两者都有可调整的六个 TR、角色及各 TR 的 DI 目标。真实项目需核对预置值。
2. 在“项目配置”导出当前配置。原样复制 `format / projectId / baseVersion`。填写资料编号 `documentId`、字符串版本 `revision` 和资料有效日期 `date`，日期统一用 YYYY-MM-DD。示例给出的编号、日期和数值仅供演练。
3. 可交回完整配置，也可只返回有变动的数组和字段。每行按 `id` 定位，新增用稳定的英文字母、数字、下划线或短横线编码。禁止复用已删除的活动 ID，禁止按顺序对原对象重新编号。`ref` 写明章节、表号和行号或已确认的项目决议。省略的对象和字段保留原值，绝不靠漏行删除记录。
4. “导入配置”先预览，核对原值、新值、影响范围和资料位置后确认。相同内容跳过。项目不匹配、旧配置试图覆盖新计划、未知字段、缺失关联、循环依赖或无效数值会拒绝整批。此时重新导出，基于最新数据合并。预览前后均可在“项目配置 → TR 过点计划”导出当前项目完整备份。
5. 再次调整时重新导出。允许更新当前前置，`network.initial` 始终留存活动首次加入时的关系。已有实绩、报告、评审结果、归档、人工备注和卡片位置不属于本接口。周报月报仍使用 `pack-activities/1`，不能借报告更改配置。

若拿到的是指导书 XLSX，参见[指导书离线适配](agent-adaptation.md)。先用本机脚本读取表头和合并单元格，再核对排期、活动 ID 及已确认的关系。脚本输出的追加包与本页配置走同一预览入口。

## 中途接手

项目已有明确过点结论时，可以在文件顶层增加 `"handover":{"passedThrough":"TR3","ref":"项目交接单第 2 项"}`。按项目节点顺序包含 TR3 及此前各阶段。首次设置需有当前 `baseVersion` 和完整的资料编号、版本、有效日期。未填时沿用项目现有记录。若与已有节点冲突，先在“TR 过点计划 → 设置接手阶段”中预览并调整。

核对预览列出的默认完成项。新增的历史活动也适用该规则。已有进度、登记过进度的报告、交付件节点、有业务明细的汇总活动保持原状。实际过点日期可后补。重新导入不会覆盖人工修正。

## 字段

除文件头外，下表各节都是可省略的数组。已有对象只需要 `id / ref` 和拟改字段。新记录所需字段见下表。新活动、交付件、试制和测试均需 `name / gate / role / due`，分别表示名称、TR 编码、角色 ID、完成日。

| 数组 | 填写方式 |
| --- | --- |
| `roles` | 新增填 `label`，责任领域 `domain`、责任人 `person` 和第二责任人 `second` 均可省略。多人写在 `second` 同一字符串内，用顿号分隔。旧字段 `third` 保持兼容，界面并入第二责任人显示。人员未知保持待分配，已有人名仅经确认后修改。`pack` 是 PACK 整机经理，`pm` 是项目经理。 |
| `tracks` | 新增下层时间轴填 `name / parent`，上层用时间轴 ID。可继续分层，禁止循环。 |
| `milestones` | 新增独立事件填 `name / track / plan`，对应事件名、时间轴 ID 和计划日期。`role / description` 可选。实际完成日期只在页面登记，随完整备份保存。 |
| `gates` | 沿用导出的 TR 编码，可改 `name / plan / diTarget`。TR 评审委员会统一评审。每个 TR 未关单 DI 按致命 10、严重 3、一般 1、提示 0.1 汇总，达到目标（默认 15）仅预警。计划依次递增，修改 TR 日期不会平移其他活动，需同步调整相关排期。 |
| `activities` | 新增填 `lane / start / deps`。泳道可选 `material / batch / test / doc / design / manage / partner`。`deps` 仅放直接前置活动 ID，可跨 TR。`[]` 表示已确认无前置。手填进度的活动省略 `source`。新增汇总活动可用 `source` 关联同 TR 的 `material / batch / test / doc / issue` 明细，每类每 TR 仅一项汇总，已有汇总来源保持不变。 |
| `batches` | 新增填 `line / qty`，产线及计划台数。`purpose` 可选打样、试制、量产、待确认。可填 `bom` 和直通率目标 `minYield`（0～100，仅 FAI 或 MRR 认证生效，null 清空目标）。实际产出、合格数、两轮模拟结果和 FAI 在业务页登记。 |
| `tests` | 新增填 `phase / category / samples / total`，对应阶段、类别、所需样机数和用例总数。`total` 为正整数且不小于已有通过数与失败数之和。`samples` 为非负整数。可填 `reportPlan`（报告日期优先）、`reportDays`（完成后的自然日数，可空，无默认） 和 `riskClass`（待确认、常规、长周期、高风险）。SIT 的 `orderId` 用同 TR 生产任务 ID。不能用配置绕过高风险回归。 |
| `deliverables` | 新增填 `domain` 及 `required`（必选、条件必选或可选）、`tag`（常规、关键或安全）、`method`（新建或复用）。只写清单可省略 `start / deps`。要上图时同时给出这两项，系统生成 `doc_交付件ID` 节点。后续活动可引用该节点。调整节点仍在本行修改，切勿另建同名活动。 |

### 里程碑分组

主线为 `pack`。内置支线为 `test / batch / material / doc / design / manage / partner`。下层可引用自动分组，如 `test:安全`、`batch:一线`、`material:连接器`、`doc:系统设计`，冒号后取测试类别、产线、物料名称或交付件领域原文。自建时间轴用稳定 ID。活动的 `milestoneTrack` 取时间轴 ID，空字符串表示跟随泳道，`hidden` 表示从里程碑视图隐藏。改变分组不会改变前置、TR 或排期。

以下为添加到配置的演练片段。业务明细与 TR 已自动显示，只用 `milestones` 补充独立事件。

```json
{
  "tracks": [{"id":"heat","name":"热扩散","parent":"test:安全","ref":"演练计划第 3 项"}],
  "milestones": [{"id":"heat_ready","name":"样件交接","track":"heat","plan":"2027-04-15","ref":"演练计划第 4 项"}]
}
```

### 指导书与关系字段

以下扩展均可省略。旧活动未填 `required` 时仍按必选处理。更新数组请给出核实后的完整数组，清空关联用 `[]`。数组元素须为非空且不重复的字符串。配置导出保留这些字段。

| 位置 | 字段和核对方式 |
| --- | --- |
| 活动与交付件 | `required` 可填必选、条件必选、可选。仅条件必选可带 `applicability`，取待确认、适用、不适用。默认待确认，单列在 TR 详情中，确认适用后才计入就绪率。可选及不适用不计入准入。也可在编辑抽屉确认。 |
| 活动 | `description` 为描述，`participants` 为参与角色 ID 数组，`inputs / outputTexts / reviewOrgs` 为输入、输出原文词条、评审组织数组。原有 `reviewOrg` 仍可单独填写。 |
| 产出关系 | `activities[].outputs` 仅含已确认的交付件 ID。页面据此反查来源活动，无需写 `sourceActivities`。未确认的名称保留在 `outputTexts`。先解除引用才能删除交付件。输出关系独立于前置和进度。 |
| 活动指导信息 | `guideMeta` 只接收文本子字段 `process / standards / operationGuide / template / checklist / targetArchive / c9x / sourceRef`。可逐项更新。这里的流程说明与外层产线调试字段分开。 |
| 交付件 | `reviewPoints` 为含主评审点 `gate` 的 TR 数组。缺省只在主评审点显示。同名分行需用不同 ID 且评审点互不重叠。多点评审共用计划、适用性、评审和实际归档，每个 TR 最多计一次。独立上图节点仍在主 TR。 |
| 交付件属性 | `key / safety` 为独立布尔值，均可为 true。双标记时兼容字段 `tag` 填关键，单项时与对应标记一致。未给布尔值时沿用 `tag`。`keyNote / safetyNote` 保留标记及限定条件原文。 |
| 文档资料 | `targetArchive / docType / classification / language / c9x` 分别为目标归档位置、类型、密级、语言、适用说明。实际归档在业务页填写 `archive`，导入配置不能写入实际归档或评审状态。 |

已有活动补充产出关系时，只在最新配置的 `activities` 提交对应行，例如 `{"id":"ACT_A","outputs":["DOC_A"],"ref":"演练核对表!C8:D8"}`。省略 `deps` 保持已有连线。首次新增活动仍须核实前置。

**责任和基线**　活动、交付件、试制和测试都可填 `domain`（责任领域）、`reviewOrg`（评审组织）、`baseline`（含单位的基线描述）、`acceptance`（验收要求）。后三项为展示文本，不会自动解析成通过条件。产量、直通率、样机数、测试用例数及报告计划应同时填入对应的数值或日期字段，才会参与计算。领域缺省时先用角色领域，再按泳道或业务类型显示。交付件可填最低评审组织，例如工艺规程由 SEG 委员会评审。旧配置请重新导出，停止使用项目级 `rules` 和 TR 的 `reviewOrg`。评审组织、责任角色、预警跟进人相互独立。所有角色共同服务于项目过点。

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
    {"id":"TR5","diTarget":16,"ref":"里程碑表 5"}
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
    {"id":"T01","name":"装配验证","phase":"SIT","category":"工艺","gate":"TR5","role":"test","orderId":"P01","reportDays":5,"samples":3,"total":12,"reportPlan":"2027-05-21","due":"2027-05-19","ref":"测试表 1","domain":"测试验证"}
  ],
  "deliverables": [
    {"id":"summary","name":"试制总结","gate":"TR5","role":"mfg","domain":"制造","required":"必选","tag":"关键","method":"新建","reviewOrg":"工艺评审组","acceptance":"附验证结论和问题清单","start":"2027-05-20","due":"2027-05-22","deps":["verify"],"ref":"交付表 3"}
  ]
}
```

## 可选的离线预检

有 Node.js 20 或更高版本时，在项目根目录运行。第一项是“项目配置 → TR 过点计划”导出的完整备份，第二项是 AI 返回的配置。命令只读，不会替代页面确认。

```powershell
node tools/check-activities.cjs "当前项目备份.json" "待导入配置.json"
```
