function networkToolbar() {
  const count = Dependencies.differences(data).length;
  const milestones = ui.mode === 'milestones';
  return `<div class="network-toolbar">
    <div class="segments mode">
      ${button('net-mode/milestones', icon('target', 16) + '里程碑', milestones ? 'chosen' : '')}
      ${button('net-mode/dates', icon('gantt', 16) + '计划排期', ui.mode === 'dates' ? 'chosen' : '')}
      ${button('net-mode/board', icon('share', 16) + '节点编辑', ui.mode === 'board' ? 'chosen' : '')}
    </div>
    <div class="right">
      ${milestones ? button('ms-new-track/pack', icon('plus', 15) + '新增时间轴') : button('net-baseline', '初始依赖' + (count ? ' · ' + count + ' 项调整' : ''), 'btn')}
      ${button('net-interface', icon('upload', 15) + '活动导入')}
      ${milestones ? button('ms-new-event/pack', icon('plus', 16) + '新增事件', 'btn primary') : button('new/activity', icon('plus', 16) + '新增活动', 'btn primary')}
    </div>
  </div>`;
}
function originLabel(origin) {
  return typeof origin === 'string'
    ? origin
    : (origin.kind === 'plan' ? '项目配置' : ActivityIO.kinds[origin.kind]) +
        ' · ' +
        origin.documentId +
        ' / ' +
        origin.revision +
        ' · ' +
        origin.date +
        ' · ' +
        origin.ref;
}
function activityInfo(item) {
  const initial = data.network.initial.find((a) => a.id === item.id);
  const report = data.network.reports[item.id];
  const deps = initial.deps.map((id) => data.network.initial.find((a) => a.id === id).name);
  return `<div class="activity-origin"><small>活动 ID &nbsp; <code>${esc(item.id)}</code></small>
    <p>初始前置 &nbsp; ${esc(deps.join('、') || '无')}</p>
    <small>${esc(originLabel(initial.origin))}</small>
    ${report ? `<p>${esc(report.summary)}</p><small>${esc(originLabel(report))}</small>` : ''}
  </div>`;
}
function baselineView() {
  const changes = Dependencies.differences(data);
  const original = new Map(data.network.initial.map((a) => [a.id, a]));
  const current = new Map(data.activities.map((a) => [a.id, a]));
  const names = (deps, map) => deps.map((id) => map.get(id).name).join('、') || '无';
  const deleted = data.network.initial.filter((a) => !current.has(a.id));
  const cards = join([...changes, ...data.activities.filter((a) => !changes.includes(a))], (a) => {
    const initial = original.get(a.id);
    const diff = changes.includes(a);
    return `<div class="baseline-row">
      <b>${esc(a.name)}</b> ${badge(diff ? '项目已调整' : '一致', diff ? 'orange' : 'green')}
      <p>初始前置 &nbsp; ${esc(names(initial.deps, original))}</p>
      ${diff ? `<p class="blue">当前前置 &nbsp; ${esc(names(a.deps, current))}</p>` : ''}
      <small>${esc(a.id)} · ${esc(originLabel(initial.origin))}</small></div>`;
  });
  showDrawer(
    '初始依赖对照',
    `<div class="info-box">
    <p>${data.activities.length} 个活动，${changes.length} 项前置关系有调整。初始依赖按活动首次加入项目时记录。旧版项目按首次升级时的连线记录。</p>
    ${deleted.length ? `<p>已删除活动不参与恢复：${esc(deleted.map((a) => a.name).join('、'))}</p>` : ''}
    ${changes.length ? button('net-restore', '恢复全部初始连线', 'btn small') : ''}
  </div>${cards}`
  );
}
function interfaceView() {
  showDrawer(
    '活动导入与接口',
    `
    <div class="info-box"><b>${esc(data.project.name)}</b><p>当前共 ${data.activities.length} 个活动</p><small>项目 ID &nbsp; ${esc(data.network.projectId)}</small></div>
    <h3>按指导书配置整个项目</h3>
    <p>在${actionLink('go/plan', '项目配置')}中导出并更新角色、排期、当前连线、评审组织和测试或试制基线。下方的活动增量适合追加资料与导入周月报。</p>
    <h3>用虚构项目核对依赖</h3>
    <p>不需要提供内网文档。可用虚构的两批试制示例说明开工、送测和过点规则，回答与项目数据分开。</p>
    <div class="io-actions"><a class="link" href="docs/project-review.html" target="_blank" rel="noopener">打开离线核对表 ↗</a></div>
    <h3>1. 在本地导出活动目录</h3>
    <p>目录含活动 ID、排期、角色、交付件和依赖。涉及内部信息时请仅在获准的环境内使用。</p>
    <div class="io-actions">${button('net-catalog', icon('download', 16) + '导出目录')}<a class="link" href="docs/activity-api.md" download>下载接口说明</a></div>
    <h3>2. 选择整理后的增量 JSON</h3>
    <p>指导书可新增活动、初始连线和交付件，补充空缺责任人。周报、月报可更新活动摘要、手填进度和总览中的报告章节。已调整的连线会保留。</p>
    <div class="io-actions">${button('net-file', icon('upload', 16) + '选择 JSON 并预览', 'btn primary')}</div>
    <p class="hint">此入口接收 pack-activities/1 和 pack-plan/1 格式。原始 Word、Excel 和邮件需要先转换。完整备份的还原入口位于项目配置的 TR 过点计划。</p>
    <p>指导书 XLSX 可用本机脚本生成排期和前置核对模板。<a class="link" href="docs/agent-adaptation.md" download>下载指导书适配说明</a></p>`
  );
}
let pendingPacket;
document.getElementById('activity-file').addEventListener('change', async (event) => {
  const input = event.target,
    file = input.files[0];
  if (!file) return;
  input.value = '';
  try {
    previewPacket(JSON.parse((await file.text()).replace(/^\uFEFF/, '')));
  } catch (error) {
    showDrawer('本次未导入', '<p class="red">' + esc(error.message) + '</p>');
  }
});
function previewPacket(original, passedThrough = '') {
  try {
    const packet = passedThrough ? { ...original, handover: { passedThrough, ref: '导入预览时确认' } } : original;
    const plan = packet.format === ProjectPlan.format;
    const { changes, skipped } = ActivityIO.preview(data, packet);
    pendingPacket = packet;
    showDrawer(
      plan ? '预览项目配置' : '预览活动增量',
      `<div class="info-box"><b>${esc(plan ? data.project.name : ActivityIO.kinds[packet.kind])} · ${esc(packet.documentId)}</b>
      <p>版本 ${esc(packet.revision)} · ${esc(packet.date)}</p>
      <p>${changes.length} 项将写入，${skipped} 项已存在且无需更新。</p>
      <p>${plan ? '请核对前置与基线的变化。初始依赖、实绩和人工备注不会被改写。' : '既有依赖、节点位置与人工备注保持不变。'}</p>
      ${plan && changes.length ? button('export', '先导出当前项目备份', 'link') : ''}</div>
      ${(plan || packet.kind === 'guide') && !data.network.handover && !original.handover ? handoverField(data.gates, passedThrough) : ''}
      ${join(changes, (c) => `<div class="baseline-row"><b>${esc(c.name)}</b><p>${esc(c.detail)}</p><small>${esc(c.id)} · ${esc(c.ref)}</small></div>`)}
      <div class="io-actions">${button(plan ? 'close' : 'net-interface', '返回')}${changes.length ? button('net-apply', '确认写入 ' + changes.length + ' 项', 'btn primary') : ''}</div>`
    );
    const selection = drawer.querySelector('[name=passedThrough]');
    if (selection) selection.onchange = () => previewPacket(original, selection.value);
  } catch (error) {
    pendingPacket = null;
    showDrawer(
      '本次未导入',
      `<p class="red">${esc(error.message)}</p><p class="hint">当前项目未改动。请修正增量文件后重试。</p><div class="io-actions">${button('net-interface', '返回导入')}</div>`
    );
  }
}
function networkAction(action, id) {
  switch (action) {
    case 'net-mode':
      ui.mode = id;
      ui.scroll = null;
      localStorage.setItem('pack.timeline.mode', id);
      render();
      break;
    case 'net-baseline':
      baselineView();
      break;
    case 'net-restore': {
      const current = new Set(data.activities.map((a) => a.id));
      const base = new Map(data.network.initial.map((a) => [a.id, a.deps]));
      const restored = data.activities.map((a) => ({
        ...a,
        deps: base.get(a.id).filter((id) => current.has(id)),
      }));
      // 后加入的活动可能把已改接的旧活动用作前置，恢复时仍需整图校验。
      try {
        Dependencies.check(restored);
      } catch (error) {
        alert(error.message);
        return;
      }
      if (!confirm('恢复现有活动的全部初始连线？已删除的活动及相关连线会跳过。')) return;
      Board.remember();
      data.activities = restored;
      drawer.close();
      save('初始连线已恢复');
      break;
    }
    case 'net-interface':
      interfaceView();
      break;
    case 'net-file':
      document.getElementById('activity-file').click();
      break;
    case 'net-catalog':
      Store.export(ActivityIO.catalog(data), '活动目录');
      break;
    case 'net-apply': {
      const result = ActivityIO.preview(data, pendingPacket);
      data = result.project;
      if (pendingPacket.kind === 'guide' || pendingPacket.format === ProjectPlan.format) Board.clear();
      pendingPacket = null;
      ui.filters = {};
      drawer.close();
      save('已写入 ' + result.changes.length + ' 项，预警已重算');
      break;
    }
    default:
      Board.action(action.slice(4));
  }
}
