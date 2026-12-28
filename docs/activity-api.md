# PACK 开发台 · 活动、依赖与增量导入接口

**选择入口。** 如果要依据指导书编辑现有项目的角色、依赖、排期、评审组织或测试与试制基线，请使用“项目配置”的 [pack-plan/1 接口](project-plan.md)。本文的 `pack-activities/1` 用于保守追加指导书和更新周月报，两种格式不可混填。

适用于项目备份 v1、依赖数据 `network.version = 1`、目录 `pack-catalog/1` 和增量 `pack-activities/1`。可通过页面预览文件，也可以使用[本机服务 API](local-api.md)读取目录、预览和提交。两种方式共用校验规则。

## 交给下一位 Agent

对外讨论时只用虚构示例和可分享的通用规则，可填写 [虚构项目核对表](project-review.html)。核对表用于确认需求，不能直接导入或据此自动更改依赖。真实资料、活动目录和完整备份留在获准的环境内。以下转换说明仅适用于有权在该环境处理资料的接手者。

> 先读本说明和活动目录。按目录中的项目 ID、活动 ID 和角色、泳道、TR 枚举整理资料。输出一个 UTF-8 的 pack-activities/1 JSON，以及一份待确认清单。每一行标出能让人回查的原文位置。不得把名称相似、上下行排列、日期先后或同属某 TR 当作依赖证据。无法确定的映射、前置关系、日期或百分比放进待确认清单。不要重建整份项目、覆盖备份、改 localStorage 或自行生成新的项目 ID。报告只更新摘要及有据可查的手填进度。

1. 在“时间线地图 → 活动导入”导出当前目录。目录用于映射，“项目配置 → TR 过点计划 → 导出当前项目备份”得到完整备份。目录仍含活动名称、来源和排期。
2. 指导书、周报、月报各生成单独的增量。先处理指导书新增的活动，确认导入后重新导出目录，再处理引用这些 ID 的报告。
3. 导入前可用下文的只读预检命令。在“活动导入”选择文件，核对新增节点、计划日期、责任角色、前置列表或进度变化，再点“确认写入”。取消预览不会写入。任一行冲突时整批不写入。
4. 在“初始依赖”对照初始与当前前置。点击活动可看到 ID、来源和最近一次报告摘要。导入后的项目如需回退到导入前，使用事先保存的完整备份。

## 数据的归属

| 信息 | 存储与修改方式 |
| --- | --- |
| 项目标识 | `network.projectId` 在新建时生成，完整备份还原时保留。每个项目独立存储，改名不改变 ID。 |
| 活动标识 | `activities[].id` 在项目内唯一且不随名称、泳道、顺序、TR 或日期改变。新增请使用稳定编码，例如 `MFG_017`。仅用英文字母、数字、下划线、短横线。 |
| 初始前置 | `network.initial[]` 每项保留首次加入时的 `id / name / deps / origin`。示例、人工新建、指导书追加分别记录。旧备份没有历史时按升级当时的有效图建立快照，无法推断更早的指导书。 |
| 当前前置 | `activities[].deps` 只存直接前置的 ID。箭头 A → B 存为 B 的 `deps: ["A"]`，仅在 B 上保存一次。预警、影响追踪、排期图、节点编辑使用同一份数据。 |
| 排期与位置 | `start / due` 是项目日历日期。`network.positions[id] = {x,y}` 只用于节点编辑，单位为缩放前的像素，x 是卡片左边，y 是卡片中心相对泳道中心的偏移。空布局按活动时间和依赖从左向右排布。 |
| 最新报告 | `network.reports[id]` 保存日期、来源、原文定位和摘要。手填活动允许同步更新 `progress`，汇总活动由业务明细计算。人工 `notes` 单独保存。 |
| 项目简报 | `network.briefings.weekly / monthly` 分别保存最近一份带章节的周报、月报。项目总览展示原文，风险描述不会自动生成问题、变更日期或改线。 |
| 角色与交付件 | `roles[id] = [角色名, 人名]`，人名可为空。导入来源保存在 `network.roleSources[id]` 和 `doc[].origin`。目录给出 `unassignedRoles` 和交付件映射。 |

项目修改前置时保留初始值。指导书中的关系与已有初始值冲突时，接口会拒绝整批。请列出受影响 ID、旧前置、新前置和证据，确认后在项目的节点编辑中手工调整。当前版本没有指导书换版合并功能。已删除活动的初始记录仍保留，以防旧资料将已删除 ID 静默重建。恢复初始连线会跳过已删除活动及其相关边。

一条箭头表达已确认的直接前后关系。普通活动按前置完成与计划日检查。物料、产线调试和送测的分项条件见下文。相同 BOM、同一产线或任务令编号相邻均不自动产生前置。其他“满足其一”、返工循环等关系请保留证据，留待确认。

## 输入文件

根对象严格使用下表字段，不接受额外键。单个文件对应一个项目、一份资料的一个版本。

| 字段 | 要求 |
| --- | --- |
| `format` | 固定字符串 `pack-activities/1` |
| `projectId` | 从最新目录复制，必须与当前项目一致 |
| `kind` | `guide` 指导书、`weekly` 周报、`monthly` 月报 |
| `documentId`、`revision` | 非空字符串，分别标记资料编号和版本 |
| `date` | 资料的有效日期，格式为 YYYY-MM-DD。提取转发邮件时按报告期确定，不使用转发日 |
| `rows` | 活动数组，单批内每个活动 ID 只能出现一次。只补角色、交付件或报告章节时写 `[]` |
| `roles / deliverables` | 只限指导书，可选数组。新增角色、补空缺人名、追加交付件 |
| `sections` | 只限周报或月报，可选对象。每次提供该期完整的章节快照 |

### 从工作簿整理指导书

参见[离线转换命令与排期、依赖样例](agent-adaptation.md)。本机运行 `tools/parse-guide.cjs` 生成规范化原文、来源、ID 映射和核对清单。使用 `tools/guide-import.cjs` 配合最新目录生成排期与前置模板，核对后再运行生成 `guide-candidate.json` 和 `import-pending.json`。仅前者且内容为有效增量对象时可提交预览。原表、规范化 JSON、模板、清单和映射表均不能直接提交。

活动目录格式仍为 `pack-catalog/1`。活动可返回 `participants / outputs`，交付件返回 `due` 和可选的 `reviewPoints`。目录的 `initialDeps` 用于核对首次关系，`deps` 表示当前连线。

### 指导书示例

以下 ID、排期和来源仅供说明。使用时替换项目 ID，并按目录确认所有引用。`deps` 可以引用同一批次稍后声明的活动。`[]` 表示已核实没有前置，不能用来代表未知。

```json
{
  "format": "pack-activities/1",
  "projectId": "替换成目录中的项目ID",
  "kind": "guide",
  "documentId": "PACK-GUIDE",
  "revision": "A",
  "date": "2026-12-01",
  "roles": [
    {"id":"tooling","label":"工装接口人","ref":"职责表第 3 行"}
  ],
  "deliverables": [
    {"id":"DOC_017","name":"工装点检记录","gate":"TR5","role":"tooling","domain":"制造","due":"2026-12-29","required":"必选","tag":"常规","method":"新建","ref":"表 3 第 17 行输出列"}
  ],
  "rows": [
    {
      "id": "MFG_017",
      "name": "工装点检",
      "gate": "TR5",
      "lane": "batch",
      "role": "tooling",
      "start": "2026-12-27",
      "due": "2026-12-29",
      "deps": ["line"],
      "ref": "第 4 章表 3，第 17 行，输入条件列"
    }
  ]
}
```

- 新活动需要示例中全部行字段。`gate / lane / role` 使用目录中的键，角色也可在本包中声明。资料没有排期时先列入待确认清单。明确为产线调试时可增加 `"process":"setup"` 和 `"setupLine":"产线标识"`，省略产线表示通用。只有直接连接到试制汇总活动的调试才参与该任务的开工判断。
- 新活动通常从 0 开始。中途接手时，指导书包顶层可填 `"handover":{"passedThrough":"TR3","ref":"交接单第 2 项"}`。目录会带出已登记的接手记录。省略则沿用项目记录，冲突时拒绝。所选 TR 及此前未登记进度的开发活动默认完成，新增历史活动也适用。实际过点日期与业务明细仍须单独登记。
- 指导书活动可选填 `milestoneTrack` 指向已有时间轴，空字符串跟随泳道，`hidden` 隐藏里程碑展示。维护时间轴及独立事件请用[项目配置](project-plan.md)。周月报不能设置接手记录或时间轴。
- `roles` 行按示例填写。未知人名省略 `person`，界面显示“待分配”。后续携带相同 `id / label`、新 `ref` 和已确认的 `person` 补入。重导不会清空人名，已有不同人名或角色名会报冲突。不得用示例人名代填。
- `deliverables` 行按示例填写。`required` 取必选、条件必选或可选，`tag` 取常规、关键或安全，`method` 取新建或复用。导入从待评审、未归档开始。相同定义跳过，ID 或同节点同名冲突拒绝，保留当前评审和归档结果。未知字段值先留在待确认清单。
- 仅 `kind = guide` 可附带[指导书与关系字段](project-plan.md#指导书与关系字段)。活动行支持 `domain / reviewOrg / required / applicability / description / participants / inputs / outputTexts / outputs / reviewOrgs / guideMeta`。角色和交付件可以在同一批次声明。`outputs` 仅保存确认的交付件 ID，未匹配的文本放在 `outputTexts`。参与角色和输出关系不产生依赖。
- 交付件可带 `reviewOrg / applicability / reviewPoints / key / safety / keyNote / safetyNote / targetArchive / docType / classification / language / c9x`。跨 TR 共享一条交付件时 `reviewPoints` 含主评审点且不重复。同名分行的评审点不可重叠。目标归档位置只填 `targetArchive`，禁止带 `archive / review`。
- 条件必选缺省待确认，不计入必选就绪率。适用性由获授权人员在项目中确认。既有活动补录指导书信息或补连产出关系，请从最新项目配置按 ID 更新。
- 已有活动可只提供 `id / name / deps / ref`。请使用目录中的 `initialName` 和 `initialDeps` 核对。初始名称、前置集合相同就跳过，额外的计划字段不会覆盖现状。当初始 A → B 已被项目改成 C → B，重复导入 A → B 后项目仍为 C → B。
- 同 TR 同名但不同 ID、未知端点、重复前置、自环和循环会拒绝。不得按行号重新给已有活动分配 ID。`ref` 是可回查的原文位置，活动编码与原文位置应分开维护。

### 周报和月报示例

```json
{
  "format": "pack-activities/1",
  "projectId": "替换成目录中的项目ID",
  "kind": "weekly",
  "documentId": "PACK-W52",
  "revision": "1",
  "date": "2026-12-28",
  "sections": {
    "overview":"首张任务令完成，第二张待料。",
    "topRisks":"连接器欠料可能影响后续排产。",
    "domains":"制造已交样，测试组安排性能复测。",
    "milestones":"TR5 评审日期待项目组确认。"
  },
  "rows": [
    {"id":"MFG_017","progress":60,"summary":"已完成 3 套工装点检，剩余 2 套。","ref":"制造进展第 2 行"},
    {"id":"sit","summary":"性能用例安排复测。","ref":"测试进展第 1 行"}
  ]
}
```

月报使用 `kind = "monthly"`，其余字段相同。示例中的 `MFG_017` 须先通过指导书示例加入项目。

- `sections` 四项依次为项目整体、TOP 风险、子领域详细进展、里程碑时间线。用非空文本，缺失章节省略。新快照按报告类型整份替换，避免把上周风险当成本周结论。省略 `sections` 保留原快照。相同快照重导会跳过，同类型旧日期、同日不同版本或内容会报冲突。
- 报告活动行只接收 `id / summary / ref` 和可选 `progress`。摘要和原文定位必填。未提供明确进度时省略该字段。进度为 0～100 的整数，覆盖对应手填活动的当前进度。预览会显示原值和新值，请关注回退。
- 目录中 `source` 非空的活动是业务汇总，只能写摘要。实际到货、试制、测试验收和交付件等在相应业务页维护。报告不允许出现 `deps`、日期排期、角色、布局、过点实际日期或其他业务字段。
- 同一活动的周报和月报共用最新报告日期。重复同一份相同记录会跳过，旧日期或同日不同内容会报冲突。不会保存完整报告历史。未知 ID 请先映射或单独申请新增活动。

## 明细与准入

这些字段由相应业务页面维护，指导书、周报和月报均不能直接写入结果。旧项目缺失的事实保留待确认。

| 读取方式 | 依据与作用 |
| --- | --- |
| `Workflow.order(batch, activities)` | `purpose / line / bom` 描述用途、产线和 BOM。`route / step` 表示当前到料环节，选项见 `Workflow.routes`。`parts[]` 为下层物料 `{code, qty}`。`resource` 表明上游或产线占用情况。返回 `ready / reasons / setup`。试制须关联适用且进度为 100 的调试，`scrapped` 单独记录。调料状态按实际登记，系统不访问仓库。 |
| `Workflow.test(test, project, today)` | SIT 的 `orderId` 关联同 TR 的 `batch.id`。比较 `qualified` 与 `samples`，不从直通率推算合格数。返回 `enough / sample / reportDue / candidate`。多个测试组共用样机时不自动扣减。优先使用 `reportPlan`，其次使用 `completedOn` 加该测试的 `reportDays`，未配置则不推算。 |
| `Engine.compute(project).current.review` | `stop` 为高风险未回归通过、未关闭致命或严重问题。`unfiled` 为未满足报备条件的长周期测试。提前填写 `filedOn`、`riskDecision = 风险可控`、`riskNote` 且无失败项的未完成长周期测试进入 `exceptions`。其他项目全部就绪后 `riskOnly` 才为真。实际过点仍需人工确认，未完成项不算验收。 |

不要按测试类别名称自动确定 `riskClass`。标记“高风险”且失败后，需用例全部通过并明确记录 `regression = 已通过`。测试通过但报告仍在评审时显示待确认，当前验收口径要求报告及评审通过。FAI 记录产线能力，独立于样机是否可送测。

## 开发接口

脚本按 `index.html` 的顺序加载。下列调用均为本地同步函数，校验失败会抛出带原因的 Error。

| 调用 | 用途和返回 |
| --- | --- |
| `Dependencies.prepare(project, origin)` | 检查图，给缺少 network 的旧项目就地补一次初始快照，返回该项目。已有初始记录不会重建。 |
| `Dependencies.check(activities)` | 校验全图，包括被筛选隐藏的活动。成功时无返回值。 |
| `Dependencies.connect(activities, previous, next)` | 返回新的活动数组。边为 `{from, to}`。传 `null, edge` 新增，`edge, null` 断开，`旧边, 新边` 原子改接。失败时原数组不变。 |
| `Dependencies.record(project, activity, origin)` | 活动首次加入时同步追加初始记录。只在新增路径调用，禁止在进度保存时调用。 |
| `Dependencies.differences(project)` | 返回仍存在且前置集合与初始值不同的活动数组。 |
| `WireRouting.path(a, b)` | 传入未缩放的起点和终点 `{x,y}`，返回 SVG 三次贝塞尔曲线。只依赖端口，线在卡片下层。拖动时仅更新与当前节点相连的曲线。 |
| `WireRouting.kind(from, to)` | 输入两条活动，依次判断调试输出、制造到测试、物料相关、一般依赖。`styles`、`legend()`、`markers()` 供排期与节点视图共用。旧版“产线调试”按名称着色。视觉分类不改业务条件或初始依赖。 |
| `ActivityIO.catalog(project)` | 返回带项目 ID、枚举和活动映射的目录对象。 |
| `ProjectPlan.export(project)` | 返回 `pack-plan/1` 计划数据。`ProjectPlan.preview(project, packet)` 校验并返回候选副本，页面与预检共用 `ActivityIO.preview` 作为两种格式的入口。 |
| `ActivityIO.preview(project, packet)` | 返回 `{project, changes, skipped}`。project 为候选副本，changes 为变更清单，skipped 为跳过数量。无写入副作用。 |
| `Engine.compute(project, today)` | 计算就绪、待办和预警。today 可省略，默认取本地当天。返回对象的 `activity(id)` 读取活动，`downstream(id)` 返回包含自身的下游 ID 集合。 |
| `save(message)` | 页面确认操作后调用，重算模型、保存 localStorage 并刷新当前视图。不要在解析器或预览阶段调用。 |

例如在页面控制台只读检查一条候选边。

```js
const proposal = Dependencies.connect(data.activities, null, {from: 'line', to: 'kit'});
const simulation = Engine.compute({...data, activities: proposal});
console.log(simulation.activity('kit').item.deps);
```

界面改线走 `js/board.js` 中的 `changeEdge`。先校验候选图，成功后再记录撤销快照并提交。活动表单和完整备份入口也经过全图校验。导入入口在 `js/network-ui.js` 中，格式及合并策略在 `js/activity-io.js` 中。增加新文件类型应先做独立适配器，转换成明确增量再调用预览。改变字段含义时升级格式版本，不要让旧文件沿用新语义。

### 可选的本地只读预检

只读预检需要 Node.js 20 或更新版本，便携包可将下文 `node` 替换为 `.\runtime\node.exe`。启动数据库版需要 Node.js 24。

```powershell
node tools/check-activities.cjs "完整备份.json" "活动增量.json"
```

使用当前网页导出的完整备份。命令复用页面校验，成功输出 changes 和 skipped，失败输出原因并返回非零退出码。命令不改动文件或浏览器数据。完整备份留在项目持有人本地即可。

最小回归检查包括改接后重导同一指导书、报告越权写入 deps、循环依赖、旧报告回写和导出后恢复。应分别验证手工改线保留、无效整批被拒、原图未改变，以及初始与当前图都能还原。
