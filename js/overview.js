function hero() {
  const { gates, next, current } = model;
  const time = next
    ? next.days < 0
      ? '已延期 <strong>' + -next.days + '</strong> 天'
      : next.days === 0
        ? '今天评审'
        : '距 ' + esc(next.id) + ' 评审 <strong>' + next.days + '</strong> 天'
    : '全部节点已完成';
  return `<section class="hero">
    <div class="hero-art"></div>
    <div class="project"><h2>${esc(data.project.name)}</h2>${data.project.demo ? '<span>示例项目</span>' : ''}</div>
    <div class="stage">
      <span><i></i>${next ? '当前阶段' : '项目状态'}<b>${next ? esc(next.name) : '已过点'}</b></span>
      <span>${time}</span>
      ${button('gate/' + current.id, '过点就绪 <b>' + current.ready + ' / ' + current.entries.length + '</b>' + icon('right', 14), '')}
    </div>
    ${button('go/timeline', '时间线地图' + icon('arrow', 16), 'hero-link')}
    <div class="milestones">
      ${join(gates, (g, i) => {
        const prev = gates[i - 1];
        const fill = g.actual
          ? 100
          : g === next && prev
            ? Math.min(
                100,
                Math.max(
                  0,
                  Engine.pct(Calendar.days(prev.actual, model.today), Calendar.days(prev.actual, g.plan))
                )
              )
            : 0;
        return `<button data-action="gate/${esc(g.id)}" class="milestone ${g.actual ? 'done' : g === next ? 'next' : ''}" title="计划 ${g.plan} · ${g.actual ? '实际 ' + g.actual : '待过点'}">
          ${i ? `<span class="track"><i style="width:${fill}%"></i></span>` : ''}
          <span class="node">${g.actual ? icon('check', 14) : ''}</span>
          <span class="m-title">${esc(g.id)} <em>${esc(g.name)}</em></span>
          <small>${(g.actual || g.plan).replaceAll('-', '.')} ${g.actual ? '' : '计划'}</small>
        </button>`;
      })}
    </div>
  </section>`;
}
function metrics() {
  const stage = model.current.id;
  const at = (type) => model.groups[type].filter((r) => r.gate === stage);
  const kit = at('material');
  const batches = at('batch').filter((r) => r.item.yieldRate != null && r.item.produced);
  const tests = at('test');
  const docs = at('doc').filter((r) => r.item.required === '必选');
  const count = (rows) => rows.filter((r) => r.done).length;
  const sum = (rows, fn) => rows.reduce((s, r) => s + fn(r.item), 0);
  const made = sum(batches, (x) => x.produced);
  const passed = sum(tests, (x) => x.passed);
  const total = sum(tests, (x) => x.total);
  return [
    [
      'material',
      '物料齐套率',
      kit.length && Engine.pct(count(kit), kit.length),
      kit.length,
      '已齐套 ' + count(kit) + ' / ' + kit.length + ' 项',
    ],
    [
      'batch',
      '试制直通率',
      made && Math.round(sum(batches, (x) => x.yieldRate * x.produced) / made),
      made,
      batches.some((b) => b.item.minYield != null)
        ? '低于各自目标 ' +
          batches.filter((b) => b.item.yieldRate < (b.item.minYield ?? data.rules.minYield)).length +
          ' 项'
        : '目标 ≥ ' + data.rules.minYield + '%',
    ],
    ['test', '测试通过率', total && Engine.pct(passed, total), total, '已通过 ' + passed + ' / ' + total + ' 项'],
    [
      'doc',
      '交付件就绪率',
      docs.length && Engine.pct(count(docs), docs.length),
      docs.length,
      '必选件 ' + count(docs) + ' / ' + docs.length + ' 份',
    ],
  ];
}
function metricCards() {
  return (
    '<div class="metrics">' +
    join(
      metrics(),
      ([type, name, value, available, detail]) =>
        `<button class="panel metric ${type}" data-action="metric/${type}">
      <div><h3>${name}</h3><strong>${available ? value + '<em>%</em>' : '—'}</strong>
      <small>${available ? esc(detail) : esc(model.current.id) + ' 暂无数据'}</small></div>
      <div class="gauge"><svg viewBox="0 0 70 70"><circle cx="35" cy="35" r="30" pathLength="100"/><circle cx="35" cy="35" r="30" pathLength="100" stroke-dasharray="${value} 100"/></svg>${icon(pages[type][1], 25)}</div>
    </button>`
    ) +
    '</div>'
  );
}
function taskList(tasks) {
  return (
    join(tasks, (r) =>
      button(
        openRow(r),
        `<div class="task-icon ${r.type}">${icon(r.type === 'activity' ? lanes[r.item.lane][1] : pages[r.type][1], 18)}</div>
     <div class="row-info"><b>${esc(r.name)}</b><small>${esc(responsibility(r))}</small></div>
     <span class="deadline">${dueText(r.due)}</span>${icon('right', 15)}`,
        'list-row'
      )
    ) || empty('当前节点暂无待办')
  );
}
function alertList(alerts) {
  return (
    join(alerts, (a) =>
      button(
        'alert/' + a.row.key,
        `${riskBadge(a.level)}<div class="row-info"><b>${esc(a.row.name)}<i class="sep">·</i>${esc(a.reason)}</b>
     <small>${esc(a.row.gate)}<i>·</i>${esc(responsibility(a.row))}</small></div>
     <span class="deadline">${dueText(a.due)}</span>${icon('right', 15)}`,
        'list-row'
      )
    ) || empty('暂无待处理预警')
  );
}
function briefingPanels() {
  const reports = data.network.briefings;
  if (!reports) return '';
  return join(
    ['weekly', 'monthly'].filter((kind) => reports[kind]),
    (kind) => {
      const { documentId, revision, date, sections } = reports[kind];
      return `<section class="panel briefing">
      ${panelTitle(ActivityIO.kinds[kind] + ' · ' + esc(date), '<small>' + esc(documentId + ' / ' + revision) + '</small>', 'file')}
      ${join(
        Object.entries(ActivityIO.chapters).filter(([key]) => sections[key]),
        ([key, label]) =>
          `<div><b class="${key === 'topRisks' ? 'orange' : ''}">${label}</b><p>${esc(sections[key])}</p></div>`
      )}
      </section>`;
    }
  );
}
function overview() {
  const { open, tasks, current } = model;
  const issues = model.groups.issue.filter((r) => r.gate === current.id && !r.done);
  const di = issues.reduce((n, r) => n + r.item.di, 0);
  return (
    hero() +
    (!data.project.demo
      ? `<section class="panel plan-intro"><div><b>全项目 · ${data.activities.length} 个活动节点 · ${data.doc.length} 项交付件 · ${data.batch.length} 项生产任务 · ${data.test.length} 组测试</b>
      <small>${data.network.lastPlan ? '最近导入 ' + esc(data.network.lastPlan.documentId + ' / ' + data.network.lastPlan.revision) + '。下方指标按 ' + esc(current.id) + ' 统计。' : '可录入角色与基线，或导出配置交给内网 AI 按指导书填写。请核对预置日期与阈值。'}</small></div>${button('go/plan', '打开项目配置' + icon('right', 15), 'btn primary')}</section>`
      : '') +
    metricCards() +
    `<div class="overview-lists">
    <section class="panel">
      ${panelTitle('重点预警 <span class="small-count">' + open.length + '</span>', actionLink('go/alerts', '查看全部'), 'alert')}
      ${alertList(open.slice(0, 4))}
    </section>
    <section class="panel">
      ${panelTitle(esc(current.id) + ' 过点跟进 <span class="small-count">' + tasks.length + '</span>', actionLink('gate/' + current.id, '查看准入项'), 'clipboard')}
      ${taskList(tasks.slice(0, 4))}
    </section>
  </div>
  <section class="panel summary">
    ${panelTitle(esc(current.id) + ' 过点检查 ' + reviewBadge(current), actionLink('gate/' + current.id, '查看准入项'), 'target')}
    <div class="summary-body">
      ${button('gate/' + current.id, `准入就绪 <b>${current.percent}%</b><progress value="${current.percent}" max="100"></progress>`, '')}
      ${button('metric/issue', `遗留问题 <b>${issues.length} 项</b>DI <b class="${di > data.rules.maxDI ? 'red' : ''}">${di}</b> / ${data.rules.maxDI}`, '')}
      ${button(
        'go/alerts',
        join(
          [3, 2, 1, 0],
          (l) =>
            `<span>${dot(l)}${levelText[l]} <b>${l ? open.filter((a) => a.level === l).length : model.leaves.filter((r) => !r.level).length}</b></span>`
        ),
        ''
      )}
    </div>
  </section>` +
    briefingPanels()
  );
}
