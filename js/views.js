function toolbar(content, extra = '') {
  const active = Object.entries(ui.filters).some(([k, v]) => !['section', 'scope'].includes(k) && v);
  return `<div class="toolbar">${content}${active ? button('reset-filters', '清除筛选', 'link') : ''}<div class="right">${extra}</div></div>`;
}
function table(headers, rows) {
  return rows.length
    ? `<div class="table-wrap"><table><thead><tr>${join(headers, (h) => '<th>' + h + '</th>')}</tr></thead>
    <tbody>${rows.join('')}</tbody></table></div>`
    : empty('没有符合条件的记录');
}
const cells = (values) => join(values, (v) => '<td>' + v + '</td>');
const pair = (a, b) => `<b>${esc(a)}</b><small>${esc(b)}</small>`;
const stats = (items) =>
  '<div class="stats panel">' +
  join(
    items,
    ([label, value, color]) =>
      `<div><span>${esc(label)}</span><strong class="${color || ''}">${esc(value)}</strong></div>`
  ) +
  '</div>';
const percentOf = (rows) => (rows.length ? Engine.pct(rows.filter((r) => r.done).length, rows.length) + '%' : '—');
const totalOf = (rows, k) => rows.reduce((sum, r) => sum + r.item[k], 0);
const unique = (values) => [...new Set(values.filter(Boolean))];
const pickRole = () => filter('role', '全部角色', labels(data.roles));
const pickGate = () => filter('gate', '全部节点', gateLabels());
function ownerCell(r) {
  return pair(domainName(r.type, r.item), roleLabel(r.role)) + ownerTree(r.role);
}
const match = (key, value) => !ui.filters[key] || ui.filters[key] === String(value);
const matchPoint = (x) => !ui.filters.gate || Engine.atGate(x, ui.filters.gate);
function commonFilters(row) {
  return match('role', row.role) && matchPoint(row.item) && (!ui.filters.risk || row.level > 0);
}
const entityNames = {
  material: '物料',
  batch: '生产任务',
  doc: '交付件',
  issue: '问题单',
  test: '测试',
  activity: '活动',
  gate: '过点',
};
function reviewBadge(g) {
  const v = g.review;
  return badge(v.label, g.passed ? 'green' : v.stop.length ? 'red' : v.riskOnly ? 'orange' : 'blue');
}
function flowInfo(row) {
  const f = row.flow;
  if (row.type === 'batch')
    return `<div class="info-box">
    <b>开工检查 · ${esc(f.label)}</b>
    <p>${esc(f.route)} · ${esc(f.step)}${f.setup.length ? ' · 调试 ' + esc(f.setup.map((a) => a.name).join('、')) : ''}</p>
    <p>${esc(f.reasons.join(' · ') || '已满足已配置的开工条件')}</p>
    <small>调料依次核对库存、其他任务令占用、释放和调度配送。当前环节按实际结果登记。</small></div>`;
  return `<div class="info-box">
    ${f.sample ? `<b>送测判断 · ${esc(f.sample)}</b><p>${f.source ? esc(f.source.name) + ' · 合格 ' + (f.source.qualified ?? '待确认') + ' 台' : '关联同一节点的生产任务后核对样机数量'}。FAI 单独跟踪。</p>` : ''}
    <p>${esc(f.status)}${f.reportDue ? ' · 报告目标日 ' + esc(f.reportDue) : ''}</p>
    <small>长周期未完成项须提前报备并确认风险可控。高风险失败项须回归通过。</small></div>`;
}
const domainTables = {
  material: {
    headers: ['物料 / 领域', '供应商 / 模式', '需求量', '库存 / 在途', '需求日期', '承诺交期', '定点 / 编码'],
    values: (x) => [
      pair(x.name, x.domain),
      pair(x.vendor, x.mode),
      x.qty,
      x.stock + ' / ' + x.transit,
      x.due,
      `<span class="${x.stock < x.qty && x.promise > x.due ? 'red' : ''}">${x.promise || '待确认'}</span>`,
      pair(x.sourcing, x.code),
    ],
  },
  batch: {
    headers: [
      '任务 / 产线',
      '到料环节',
      '开工检查',
      '产出 / 计划',
      '合格数',
      '认证直通率',
      '产线认证',
      '计划完成',
    ],
    values: (x, row) => [
      pair(x.name, x.line + (x.bom ? ' · ' + x.bom : '')),
      pair(row.flow.step, row.flow.route),
      badge(row.flow.label, row.flow.started ? 'blue' : row.flow.ready ? 'green' : 'orange'),
      x.produced + ' / ' + x.qty,
      x.qualified ?? '—',
      Workflow.certification(x)
        ? `<span class="${x.minYield != null && x.yieldRate != null && x.yieldRate < x.minYield ? 'orange' : ''}">${x.yieldRate == null ? '—' : x.yieldRate + '%'}</span><small>${x.minYield == null ? '未设目标' : '目标 ≥ ' + x.minYield + '%'}</small>`
        : '—',
      esc(x.cert),
      x.due,
    ],
  },
  doc: {
    headers: ['交付件 / 领域', '属性', '方式', '评审组织 / 状态', '实际归档 / 目标位置', '计划日期'],
    values: (x) => [
      pair(x.name, x.domain),
      pair(requirement(x), docTags(x).join(' · ')),
      esc(x.method),
      pair(x.reviewOrg || '—', x.review),
      archiveLink(x.archive) + (x.targetArchive ? '<small class="ellipsis" title="' + esc(x.targetArchive) + '">目标 · ' + esc(x.targetArchive) + '</small>' : ''),
      x.due,
    ],
  },
  issue: {
    headers: ['问题描述 / 单号', '领域', '严重程度', 'DI', '措施与进展', '计划关单'],
    values: (x) => [
      pair(x.name, x.number),
      esc(x.domain),
      badge(x.severity, { 致命: 'red', 严重: 'red', 一般: 'orange', 提示: 'gray' }[x.severity]),
      x.status === '关闭' ? '—' : Workflow.weight(x),
      `<span class="ellipsis" title="${esc(x.notes)}">${esc(x.notes || '—')}</span>`,
      x.due,
    ],
  },
};
function archiveLink(value) {
  if (/^https?:\/\//i.test(value))
    return `<a class="link" href="${esc(value)}" target="_blank" rel="noopener noreferrer">打开归档 ↗</a>`;
  return `<span class="ellipsis" title="${esc(value)}">${esc(value || '未归档')}</span>`;
}
function summaryStats(type, rows) {
  const unfinished = rows.filter((r) => !r.done);
  const open = rows.filter((r) => r.alert && r.alert.status !== '关闭');
  switch (type) {
    case 'material':
      return stats([
        ['物料种类', rows.length],
        ['齐套率', percentOf(rows), 'blue'],
        ['未齐套', unfinished.length],
        ['风险物料', open.length, 'red'],
      ]);
    case 'batch':
      return stats([
        ['生产任务', rows.length],
        ['已生产 / 计划', totalOf(rows, 'produced') + ' / ' + totalOf(rows, 'qty')],
        ['认证任务', rows.filter((r) => Workflow.certification(r.item)).length],
        ['开工条件待核对', rows.filter((r) => !r.flow.started && !r.flow.ready).length, 'orange'],
      ]);
    case 'test':
      return stats([
        ['测试用例', totalOf(rows, 'total')],
        ['已通过', totalOf(rows, 'passed'), 'green'],
        ['未通过', totalOf(rows, 'failed'), 'red'],
        ['已验收测试组', rows.length - unfinished.length + ' / ' + rows.length],
      ]);
    case 'doc':
      return stats([
        ['交付件总数', rows.length],
        ['必选件就绪率', percentOf(rows.filter((r) => Engine.required(r.item))), 'blue'],
        ['待归档', rows.filter((r) => r.status === '待归档').length],
        ['待评审 / 评审中', rows.filter((r) => ['待评审', '评审中'].includes(r.status)).length],
      ]);
    case 'issue':
      const warningCount = model.gates.filter((g) => g.di >= g.diTarget && match('gate', g.id)).length;
      return stats([
        ['未关单', unfinished.length],
        ['致命 / 严重', unfinished.filter((r) => Workflow.severe(r.item)).length, 'red'],
        ['未关闭 DI', Workflow.di(unfinished)],
        ['达到 DI 预警目标', warningCount + ' 个 TR', warningCount ? 'orange' : ''],
      ]);
  }
}
function domainView() {
  const type = ui.page;
  const all = model.groups[type];
  const rows = all.filter(
    (r) =>
      commonFilters(r) &&
      match('status', r.status) &&
      (!ui.filters.tag || docTags(r.item).includes(ui.filters.tag)) &&
      ['domain', 'vendor', 'required', 'severity'].every((k) => match(k, r.item[k]))
  );
  const extra =
    {
      material: { domain: '全部领域', vendor: '全部供应商' },
      doc: { required: '全部必选性', tag: '全部属性' },
      issue: { severity: '全部程度' },
    }[type] || {};
  const tools = toolbar(
    pickGate() +
      pickRole() +
      filter('status', '全部状态', unique(all.map((r) => r.status))) +
      join(Object.entries(extra), ([k, name]) => filter(k, name, unique(all.flatMap((r) => k === 'tag' ? docTags(r.item) : r.item[k])))) +
      toggle('risk', '仅风险'),
    button('new/' + type, icon('plus', 16) + '新增' + entityNames[type], 'btn primary')
  );
  let content;
  if (type === 'test') content = testMatrix(all, rows);
  else {
    const config = domainTables[type];
    content = table(
      [...config.headers, '节点', '负责人', '状态', '风险', '操作'],
      rows.map((row) => {
        const x = row.item;
        const receive = type === 'material' && x.stock < x.qty ? button('receive/' + row.id, '到货', 'link') : '';
        return `<tr>${cells([
          ...config.values(x, row),
          esc(pointNames(x)),
          ownerCell(row),
          badge(row.status, row.done ? 'green' : row.status === '暂停' ? 'red' : 'blue'),
          row.alert ? button('alert/' + row.key, riskBadge(row.level), '') : riskBadge(0),
          '<div class="inline">' + receive + button(openRow(row), '编辑', 'link') + '</div>',
        ])}</tr>`;
      })
    );
  }
  const subtitle = {
    batch: '同一 BOM 和产线可有先后多张任务令。开工按本次到料、调试与资源情况核对，FAI 单独记录产线能力。',
    doc: '必选及已确认适用的条件件通过评审并实际归档后计入就绪。同一条记录在多个评审点共享结果。',
    issue: '未关闭问题按致命 × 10、严重 × 3、一般 × 1、提示 × 0.1 自动计算 DI。每个 TR 独立预警。',
    test: '点击单元格维护样机来源、回归结果、报告及长周期报备。送测看来源任务的合格数，多个测试组的样机分配由人确认。',
    material: '库存满足需求且已完成定点、编码的物料计入齐套。',
  }[type];
  return (
    summaryStats(type, rows) +
    `<section class="panel domain">${tools}${content}<div class="footnote">${subtitle}</div></section>`
  );
}
function testMatrix(all, rows) {
  const phases = [
    ...new Map(rows.map((r) => [JSON.stringify([r.gate, r.item.phase]), [r.gate, r.item.phase]])).values(),
  ];
  const cats = unique(all.map((r) => r.item.category));
  return table(
    ['验证阶段', ...cats],
    phases.map(
      ([gate, ph]) =>
        '<tr><td><h2>' +
        esc(ph) +
        '</h2><small>' +
        esc(gate) +
        '</small></td>' +
        cells(
          cats.map((cat) => {
            const matches = rows.filter((r) => r.gate === gate && r.item.phase === ph && r.item.category === cat);
            if (!matches.length) return '—';
            return join(matches, (row) => {
              const x = row.item;
              return button(
                openRow(row),
                `<div>${badge(row.status, row.done ? 'green' : x.failed ? 'red' : row.percent ? 'blue' : 'gray')}${dot(row.level)}</div>
        ${x.name !== ph + ' ' + cat + '测试' || matches.length > 1 ? `<strong>${esc(x.name)}</strong>` : ''}
        <small>${esc(responsibility(row))}</small>
        <b>${x.passed} / ${x.total} 通过 &nbsp;·&nbsp; ${Engine.pct(x.passed, x.total)}%</b>
        ${row.flow.sample ? `<small class="${row.flow.enough ? 'green' : 'orange'}">${row.flow.sample} · ${esc(row.flow.source?.name || '未选来源')}</small>` : ''}
        ${!x.report && row.flow.reportDue ? `<small>报告目标 ${esc(row.flow.reportDue)}</small>` : ''}
        <small>样机 ${x.samples} 台 &nbsp;·&nbsp; ${x.report ? '已有报告' : '待出报告'} &nbsp;·&nbsp; ${esc(x.review)}</small>
        ${x.reviewOrg || x.baseline ? `<small>${esc([x.reviewOrg, x.baseline].filter(Boolean).join(' · '))}</small>` : ''}`,
                'test-cell'
              );
            });
          })
        ) +
        '</tr>'
    )
  );
}
function alertsView() {
  const { filters: f } = ui;
  const healthy = model.leaves.filter((r) => !r.level);
  const cards = join([3, 2, 1, 0], (level) => {
    const count = level === 0 ? healthy.length : model.open.filter((a) => a.level === level).length;
    return button(
      'level/' + level,
      `<span>${dot(level)}${levelText[level]}${level ? '预警' : '对象'}</span><strong>${count}</strong>`,
      'panel level-card ' + colors[level] + (String(level) === f.level ? ' selected' : '')
    );
  });
  const normal = f.level === '0';
  const all = normal ? healthy : model.alerts;
  const list = all.filter((a) => {
    const row = normal ? a : a.row;
    return (
      matchPoint(row.item) &&
      match('role', row.role) &&
      match('type', row.type) &&
      (normal || (match('level', a.level) && (f.state ? a.status === f.state : a.status !== '关闭')))
    );
  });
  const filters =
    pickGate() +
    pickRole() +
    filter('type', '全部类型', entityNames) +
    (normal ? '' : filter('state', '未关闭', ['打开', '处理中', '关闭']));
  const content = normal
    ? table(
        ['对象', '类型', '节点', '计划日期', '负责人', '状态', '操作'],
        list.map(
          (r) =>
            '<tr>' +
            cells([
              esc(r.name),
              rowLabel(r),
              esc(pointNames(r.item)),
              r.due,
              ownerCell(r),
              esc(r.status),
              actionLink(openRow(r), '查看'),
            ]) +
            '</tr>'
        )
      )
    : table(
        ['等级', '风险对象 / 节点', '预警原因', '负责人', '计划关闭', '处置状态', '操作'],
        list.map(
          (a) =>
            '<tr>' +
            cells([
              riskBadge(a.level),
              pair(a.row.name, pointNames(a.row.item) + ' · ' + rowLabel(a.row)),
              `<div class="reason">${esc(a.reason)}${a.reasons.length > 1 ? '<small>另有 ' + (a.reasons.length - 1) + ' 条原因</small>' : ''}</div>`,
              ownerCell(a.row) + (a.role !== a.row.role ? `<small>跟进 · ${esc(ownerName(a.role))}</small>` : ''),
              a.due,
              badge(a.status, a.status === '关闭' ? 'green' : a.status === '处理中' ? 'blue' : 'orange'),
              '<div class="inline">' +
                button('alert/' + a.row.key, '处置', 'link') +
                button(openRow(a.row), '查看对象', 'link') +
                '</div>',
            ]) +
            '</tr>'
        )
      );
  return `<div class="level-cards">${cards}</div>
    <section class="panel">${toolbar(filters)}${content}
    <div class="footnote">分级数量统计未关闭的预警，同等级优先展示当前角色负责的记录。正常对象为未触发规则的明细和独立活动。</div></section>`;
}

function settingsView() {
  const { project, gates } = data;
  return `<form id="settings" class="settings merged-settings">
    <section class="panel wide">${panelTitle('TR 过点计划 · TR 评审委员会', button('go/timeline', '查看排期', 'link'))}
      <div class="handover-bar"><span>${data.network.handover ? '接手时已过 ' + esc(data.network.handover.passedThrough) + ' · ' + esc(data.network.handover.ref) : '中途接手项目可登记已过节点，实际日期可后补。'}</span>
        ${button('project-handover', '设置接手阶段', 'link')}</div>
      ${table(
        ['评审点', '阶段名称', '计划日期', '实际过点日期', '当前 DI', 'DI 预警目标', '准入检查'],
        gates.map(
          (g, i) =>
            `<tr>${cells(['<b>' + esc(g.id) + '</b>', field('stage' + i, '', g.name), field('plan' + i, '', g.plan, 'date'), field('actual' + i, '', g.actual, 'date', '', false), badge(model.gates[i].di, model.gates[i].di >= model.gates[i].diTarget ? 'orange' : 'gray'), field('target' + i, '', g.diTarget ?? 15, 'number', 'step="0.1"'), button('gate/' + g.id, reviewBadge(model.gates[i]), 'link')])}</tr>`
        )
      )}
      <div class="footnote">DI 仅统计未关闭问题。致命 × 10、严重 × 3、一般 × 1、提示 × 0.1。达到目标仅预警。接手时已过的节点允许暂缺实际日期。</div>
    </section>
    <section class="panel wide">${panelTitle('项目参数')}
      <div class="form-grid">
      ${field('name', '项目名称', project.name)}
      ${field('background', '项目背景', project.background, 'textarea', 'placeholder="项目目标、客户需求或开发范围"', false)}
      </div>
    </section>
    <section class="panel wide">${panelTitle('预警规则')}
      <div class="rule-options">${join(
        Object.entries(Engine.ruleLabels),
        ([key, label]) =>
          `<label class="toggle"><input type="checkbox" name="rules" value="${key}" ${data.disabledRules.includes(key) ? '' : 'checked'}>${label}</label>`
      )}</div>
      <div class="footnote">临期与依赖提前 3 天提醒，过点提前 7 天检查。关闭规则只影响风险提示，过点就绪条件保持不变。</div>
    </section>
    <div class="wide form-actions"><button class="btn primary">保存项目配置</button></div>
    <section class="panel wide">${panelTitle(Workspace.sqlite ? '本机数据库 · SQLite' : '本地数据', Workspace.sqlite ? button('project-history', '版本历史', 'link') : '')}
      <div class="inline backups">${button('project-list', icon('folder', 16) + '我的项目')}${button('export', icon('download', 16) + '导出当前项目备份')}${button('import', icon('upload', 16) + '导入项目备份')}${button('reset', icon('reset', 16) + '另建示例项目')}</div>
      <div class="footnote">${Workspace.hint} 还原只替换相同 ID 的项目。指导书配置请从“项目配置”导入。</div>
      ${Workspace.sqlite ? '<div class="footnote">数据库位置 &nbsp; <code>%LOCALAPPDATA%\\PACK-Timeline\\projects.sqlite</code> &nbsp; <a class="link" href="docs/local-api.md" download>下载本机 API 说明</a></div>' : ''}
    </section>
  </form>`;
}
