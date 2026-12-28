# PACK 开发台 · 本机服务 API

供办公电脑上获准读取指导书和报告的本地 Agent 使用。先双击 `start.bat`。服务只监听 `http://127.0.0.1:17863`，没有云端中转。不要把请求、输出、日志或原文交给远端模型。若 Agent 的推理或日志会离开本机，请勿接入真实项目。

## 范围

基地址为 `http://127.0.0.1:17863/api/projects`。以下路径相对于基地址。请求须带 `X-Pack-Client: agent`，POST 须带 `Content-Type: application/json`，使用 UTF-8，单次不超过 16 MB。客户端标识用于区分调用方式，本机进程之间没有身份认证。浏览器页面只使用同源请求，不向其他网站开放 CORS。

| 方法 | 路径 | 输入与输出 |
| --- | --- | --- |
| GET | 基地址 | 项目清单。每项有 `id / name / demo / count / revision`，count 是活动数。按指定项目核对 ID。 |
| GET | `/{id}/plan` | 返回 [pack-plan/1](project-plan.md) 当前配置，含责任角色、人员、计划日期、依赖和基线。保留原 `projectId / baseVersion`。 |
| GET | `/{id}/catalog` | 返回 [pack-catalog/1](activity-api.md) 活动目录，含 `initialDeps` 和当前 `deps`。用于追加指导书和周月报。 |
| POST | `/{id}/preview` | 直接提交一个 `pack-plan/1` 或 `pack-activities/1` 对象。返回 `previewId / revision / changes / skipped`。只预览，数据库保持原样。 |
| POST | `/{id}/apply` | 提交 `{"previewId":"本次预览号"}`，按上一步保存的内容重新校验并写入。返回 `revision / applied / skipped`。无变更时不增加版本。 |

`changes` 中的每项含 `id / name / detail / ref`，分别表示对象、名称、调整内容与原文依据。检查项目 ID、变更范围、前置关系、人员和基线。未经授权的变更只做预览，保留 JSON 交项目人员核对。

每个项目仅在内存保留最近一次成功的接口预览。后续预览、项目保存、成功提交和服务重启都会使旧预览号失效。HTTP 409 时先重新读取、比对、预览，避免覆盖人工调整。HTTP 400 查看返回的 `error` 并修正数据。403 检查客户端和本机地址，404 检查路径或项目。任何写入失败均不产生部分更新。

## 最小操作示例

在 Windows PowerShell 中使用本机 `curl.exe`，以下命令禁用代理。先列出项目，在页面项目名下核对目标 ID，再读取需要的资料。

```powershell
$base = 'http://127.0.0.1:17863/api/projects'
$headers = @('--noproxy', '*', '-sS', '-H', 'X-Pack-Client: agent')
curl.exe @headers $base
$id = '填写上一步返回的项目ID'
curl.exe @headers "$base/$id/plan" -o plan.json
curl.exe @headers "$base/$id/catalog" -o catalog.json
```

请在获准存放临时文件的本地目录操作。依据[填写说明](project-plan.md)生成 `change.json`。以下虚构示例仅更新角色人员。换成导出的真实 ID 和配置版本后再预览。

```json
{
  "format": "pack-plan/1",
  "projectId": "复制 plan.json 中的 projectId",
  "baseVersion": "复制 plan.json 中的 baseVersion",
  "documentId": "DEMO-01",
  "revision": "A",
  "date": "2026-12-01",
  "roles": [{"id": "pack", "person": "示例甲", "ref": "虚构分工表第 1 行"}]
}
```

```powershell
$json = @('-H', 'Content-Type: application/json')
curl.exe @headers @json --data-binary '@change.json' "$base/$id/preview" -o preview.json
Get-Content -Encoding UTF8 -Raw preview.json
```

核对这次预览并决定应用后再运行以下命令。提交不需要重新发送项目或原始文件。

```powershell
$preview = Get-Content -Encoding UTF8 -Raw preview.json | ConvertFrom-Json
if ($preview.previewId -and $preview.changes.Count) {
  @{ previewId = $preview.previewId } | ConvertTo-Json -Compress |
    curl.exe @headers @json --data-binary '@-' "$base/$id/apply"
}
```

## 版本和保存

- `revision` 在资料包中是来源文件的版本字符串。接口响应中的 `revision` 是数据库的整数版本，随每次保存增加。`baseVersion` 是配置快照标识，用于拒绝重写较新的计划。
- 新建项目、日常实绩登记、验收、整份备份还原与历史下载在本机页面完成。Agent 接口只提供清单、计划、目录和受约束的增量写入。
- 页面空闲且可见时每 8 秒核对版本，回到窗口时也会核对。正在填写表单时保留输入；保存遇到版本冲突可先导出副本，再加载最新版本并核对差异。
- 本机 SQLite 位于 `%LOCALAPPDATA%\PACK-Timeline\projects.sqlite`。每个项目保留最近 30 个版本。在“项目配置 → TR 过点计划 → 版本历史”中下载所需版本，通过“导入项目备份”恢复。原文件入口 `index.html` 使用独立的浏览器存储。
