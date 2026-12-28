# PACK 指导书离线适配与交接

本文件是当前工作区新建的交接记录。基准 `2b31874` 和本地工作区均未找到旧版同名文档，下面的章节与 Q9～Q13 按本次实现整理，无法核对原文。业务接口以 [项目配置](project-plan.md)、[活动增量](activity-api.md) 和 [本机服务](local-api.md) 为准。

## 1. 使用边界

在已获准的本机处理原始工作簿、项目目录、配置、备份和中间文件。使用 Node.js 24，无需联网、安装依赖或启动 Excel。原始资料和所有输出均按项目资料保护，放在代码仓库和同步目录之外。网页仍只接收 JSON。脚本不调用本机服务，不向数据库、浏览器或备份写项目数据。

## 2. 文件与操作顺序

| 文件 | 用途 |
| --- | --- |
| `tools/guide-xlsx.cjs` | 按工作簿关系读取 ZIP 内的 XML，处理共享字符串、内联与富文本、数值、日期及合并区域 |
| `tools/guide-layout.json` | 两个主表的页签和表头别名。工作簿换版时优先调整本地副本 |
| `tools/guide-roles.json` | 主责和参与角色的稳定 ID、名称、别名、能否担任主责 |
| `tools/guide-lane-map.json` | 按活动全名、类别、角色 ID 选择泳道 |
| `tools/parse-guide.cjs` | 展开合并单元格，分组并记录原文、来源、映射、统计和待核对项 |
| `tools/guide-import.cjs` | 生成确认模板，核对可提交范围，生成指导书增量及剩余问题 |
| `tools/check-activities.cjs`、`tools/project-core.cjs` | 复用网页和本机服务的同一套只读预检 |
| `tools/test-guide.cjs` | 用虚构工作簿、示例项目和内存数据库回归 |

从项目根目录运行下列 PowerShell 命令。把 `$work` 替换为本机获准存放该项目资料的目录。便携环境可将 `node` 换为 `.\runtime\node.exe`。每个项目和指导书系列使用独立工作目录。

### 第一步，读取原表

```powershell
$work = 'D:\本机演练\项目甲'
node tools/parse-guide.cjs "$work\指导书.xlsx" "$work"
```

检查 `guide.json` 的 `tables / stats / activities / deliverables` 和 `guide-pending.json`。后者列出角色歧义、条件项、同名跨阶段、未匹配的输出、同名候选和未在输出列出现的交付件。保管 `guide-ids.json`，后续在同一目录重跑会沿用该表。若使用自定义布局，将布局 JSON 路径作为第三个参数。

### 第二步，生成确认模板

从“时间线地图 → 活动导入”导出当前项目的 `pack-catalog/1`，在工作目录中保存为 `catalog.json`。也可用本项目最新的 `pack-plan/1` 替代目录。不要使用其他项目的导出文件。

```powershell
node tools/guide-import.cjs "$work\guide.json" "$work\catalog.json"
```

将生成的 `schedule-template.json` 和 `deps-template.json` 分别另存为 `schedule.json` 和 `deps.json`。重复执行会刷新模板，已另存的确认文件保留。没有可提交记录时 `guide-candidate.json` 内容为 `null`，此时只看 `import-pending.json`。

### 第三步，核对后生成候选包

以下为虚构片段。使用模板实际的 `projectId` 和活动、交付件 ID。名称仅供核对，ID 决定写入对象。资料的有效日期必须有依据。排期和前置各自填写 `ref`。

`schedule.json` 可以只填已核实的条目。多主责时 `role` 必须选自模板的 `owners`。同一交付件的主评审点默认为原行第一个评审点，需要调整时可在对应行填写 `gate`。

中途接手且已有明确过点依据时，可在 `schedule.json` 顶层填写 `"handover":{"passedThrough":"TR3","ref":"交接记录第 2 项"}`。生成指导书候选包时会带出这项记录。预览时核对含 TR3 在内的默认完成活动。不要从计划日期推断已过节点，也不要补造实际过点日期。已有记录的调整与里程碑分组见[项目配置说明](project-plan.md)。

```json
{
  "projectId": "替换为导出 ID",
  "documentId": "DEMO",
  "revision": "A",
  "date": "2026-12-01",
  "activities": {
    "TR3_DEMO": {
      "start": "2027-02-02", "due": "2027-02-08", "ref": "演练排期!C3:D3",
      "role": "pack", "lane": "design",
      "outputs": [
        {"text": "演练说明书", "id": "DOC_DEMO", "confirmed": true, "ref": "映射核对表!B6:C6"}
      ]
    }
  },
  "deliverables": {
    "DOC_DEMO": {"due": "2027-02-09", "ref": "演练排期!D4"}
  }
}
```

`deps.json` 的每行表达一组完整的直接前置。`null` 表示未知。下例的空数组仅用于已确认无前置的活动。依赖其他活动时填入 ID，例如 `["TR1_DEMO"]`。

```json
{
  "projectId": "替换为导出 ID",
  "activities": {
    "TR3_DEMO": {"deps": [], "confirmed": true, "ref": "关系核对表!B2"}
  }
}
```

```powershell
node tools/guide-import.cjs "$work\guide.json" "$work\catalog.json" "$work\schedule.json" "$work\deps.json"
node tools/check-activities.cjs "$work\完整备份.json" "$work\guide-candidate.json"
```

第五个参数可传本地泳道规则 JSON。仅追加交付件时可省略前置文件。预检用同一项目的最新完整备份。检查本次命令成功后生成的 `import-pending.json` 和候选包，命令报错时不要使用上次的文件。待确认项不一定阻断整条记录，例如未知参与角色、未确认输出保留在清单，其他有依据的字段仍可预览。

### 第四步，预览与确认

在“活动导入”选择 `guide-candidate.json`，核对角色、日期、必选性、来源、前置和输出后再确认写入。也可按已授权范围用本机 API 的 `preview → apply`。遇到 409 重新读取并核对。历史计划和实际记录修改分开处理。

## 3. 表格变动与回查

- 默认仅解析“PACK开发活动指导”和“PACK交付件清单”。全景图、文控、说明、附录不参与建图。按页签名和同一行内的名称、阶段或评审点表头定位。顺序、列位置、表头行号和记录数量可变。新增列在 `lines[].other` 留存，未识别的列名进入清单。复杂的跨行表头需先整理为单行表头或调整读取逻辑。
- 活动以活动名称列的垂直合并区域为组。TR、描述、必选性和角色等字段只继承实际合并范围内的首格。各子行保留 `lines[].row / raw / refs`，其中合并值可追溯至原范围。没有合并的空白不会自动向下填充。空名称、杂项 0 和表头重复行列入 `tables.*.ignored`。检查遗漏项再提交。
- 普通未加密 XLSX 支持存储和 Deflate 压缩，日期读取工作簿日期系统和常用日期格式，公式读取已保存的计算结果。不执行宏、不访问外部链接、不解析图片或流程图。加密工作簿、ZIP64、缺少缓存结果的公式需先在获准环境处理。
- 初次按“阶段或排序后的评审点集合 + 名称”生成稳定 ID。换行号、换列和重排不改变 ID。原文改名、改变 TR 或需关联既有项目 ID 时，先由人核实并修改 `guide-ids.json` 中对应键值，再重跑解析与核对。相同 ID 多行冲突先留待核对。不得重新给旧活动按顺序编号。

## 4. 需项目人员核对的规则

**Q9 角色别名怎样处理？** 字典的 `owner` 表示能否担任主责。暂按两组测试经理别名复用 `test / sec_test_mgr`。NPI 使用 `npi_owner`，制造代表使用 `npi`。采购代表与供应代表使用 `supply / supply_rep`。多主责须选定一人所对应的主责角色，其余已知角色保留为参与者。未知泛称不建角色。没有人名时省略人员字段。项目角色 ID 与字典冲突须先核实。

**Q10 同名或多 TR 如何处理？** 同名分行保留独立 ID，同一行多评审点共享一次排期、适用性、评审和归档。名称相同且评审点重叠时须核对。若评审结果应按阶段独立，先按项目决议拆成不重叠的记录，避免一次评审覆盖多个阶段。

**Q11 日期依据是什么？** 现有记录保留项目排期。新增活动须提供开始和完成日，交付件也须提供完成日。无暂定工期模式，不按今天或 TR 日期生成排期。

**Q12 泳道怎样选？** 项目明确指定优先，其次按活动全名、类别、角色 ID 精确匹配。默认字典为可修改的建议。无规则时暂放 `manage` 并提醒核对。泳道既不产生依赖，也不设置汇总来源或产线调试用途。

**Q13 输出如何关联交付件？** 名称完全一致仅作为核对候选。每条关系须给出原输出词、交付件 ID、`confirmed: true` 和 `ref`。原文无法对应清单时保留文本。所有直接前置均独立确认，输入输出、行序和同属 TR 都不会产生前置。

## 5. 可选字段及页面

- 活动增加 `required / applicability / participants / description / inputs / outputTexts / outputs / reviewOrgs / guideMeta`。只有 `outputs` 引用已确认的交付件 ID，交付件的来源活动由此反查。指导书流程写在 `guideMeta.process`，业务字段 `process` 仍表示普通或产线调试。
- 交付件增加 `reviewPoints / applicability / key / safety / keyNote / safetyNote / targetArchive / docType / classification / language / c9x`。已有 `required` 增加条件必选。目标路径仅供参考，实际就绪仍须评审通过且 `archive` 有值。
- 备份和网络保持 v1，配置、增量与目录格式保持原版本。校验由 `js/store.js / js/project-plan.js / js/activity-io.js` 共用。周月报的字段范围不变。配置签名包含新计划字段，实绩仍独立保存。
- `js/engine.js / js/workflow.js` 按 TR 去重并展示待确认条件。`js/editor.js / js/components.js / js/projects.js / js/views.js / js/overview.js` 和 `css/projects.css` 提供关系、状态、筛选和条件确认。活动和交付件详情可双向跳转。

## 6. 验证记录

运行 `node --test tools/test-guide.cjs`。虚构工作簿覆盖 132 行合并为 106 个活动，TR 分布 3 / 26 / 17 / 23 / 20 / 17，必选性 91 / 11 / 4，25 个主责角色。交付件 84 行、69 个名称、14 行多 TR、10 行条件必选、6 行双标记。另有独立模拟数据验证 36 个未匹配输出、10 个未出现名称逐条留待确认。这些是测试输入的期望结果，代码没有用它们过滤原表。

另从基准提交的 `store.js / dependencies.js` 生成旧示例验证，计划原样预览 0 项变更、60 项跳过。内存库检查预览不写入、提交后可读、失效预览号拒绝。独立 Chrome 会话检查详情互跳、条件确认、双属性与跨 TR 筛选。原始工作簿未在本机提供，真实统计和映射仍需在内网复核。

## 7. 后续交接和限制

参考摘要称有 28 个合并区域，逐项列出的 9 组合计 29 个。交付件第 2 至 86 行共 85 个行位，摘要标为 84 条有效记录。需对照实际工作簿的 `tables.activities.verticalMerges` 和 `tables.deliverables.ignored` 复核差异。

1. 新版本先核对页签、表头、忽略行、合并组、同名条目和 ID 变化，再核对角色、条件、评审点策略、计划日期、泳道和关系。不要为了对齐历史数字增删记录。
2. 适配器仅保守追加。既有活动的条件、输出、描述和排期若需补录，请在最新 `pack-plan/1` 中按 ID 和 `ref` 更新对应字段。省略 `deps` 即保留人工连线。初始前置冲突应按清单逐条核实。使用目录可对照 `initialDeps`，单用计划无法核对历史前置。
3. 具体工作簿的适用条件、同名交付件是否共享结果、别名与输出关系由项目组决定。系统未实现按评审点分别存储同一清单行的多套实绩。报告评审中能否过点、不同测试组能否共用同一批样机仍沿用现有待确认口径。
