// 抽屉共用表单控件，写回时仅覆盖已展示的字段。
function field(name, label, value, type = 'text', attrs = '', required = true) {
  const props = `name="${name}" ${required ? 'required' : ''} ${attrs}`;
  let input;
  if (typeof type === 'object') input = `<select ${props}>${choices(type, value)}</select>`;
  else if (type === 'textarea') input = `<textarea ${props}>${esc(value)}</textarea>`;
  else
    input = `<input type="${type}" value="${esc(value)}" ${type === 'number' && !attrs.includes('min=') ? 'min="0"' : ''} ${props}>`;
  return label
    ? `<label class="field ${type === 'textarea' ? 'wide' : ''}"><span>${label}</span>${input}</label>`
    : input;
}
function values(form) {
  const result = {};
  for (const el of form.elements) {
    if (!el.name || el.type === 'checkbox') continue;
    result[el.name] = el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value.trim();
  }
  return result;
}
function showDrawer(title, content, form = '', submit = '保存', extra = '') {
  drawer.innerHTML = `<div class="drawer-title"><h2>${esc(title)}</h2>${button('close', icon('close', 21) + '<span class="sr">关闭</span>', 'icon-btn')}</div>
    ${form ? `<form data-editor="${esc(form)}">` : ''}<div class="drawer-body">${content}</div>
    ${form ? `<div class="drawer-actions">${extra}${button('close', '取消')}<button type="submit" class="btn primary">${submit}</button></div></form>` : ''}`;
  if (!drawer.open) drawer.showModal();
  drawer.querySelector('.drawer-body').scrollTop = 0;
}
function previewRows(rows) {
  return (
    join(rows, (row) =>
      button(
        openRow(row),
        `
    ${dot(row.level)}<div class="row-info"><b>${esc(row.name)}</b><small>${esc(responsibility(row))} · ${row.due}</small></div>
    ${badge(row.status, row.done ? 'green' : 'gray')}${icon('right', 15)}`,
        'list-row'
      )
    ) || empty('暂无记录')
  );
}
function gateDetails(id) {
  const g = model.gates.find((g) => g.id === id);
  const rows =
    g === model.next
      ? [...model.tasks, ...g.entries.filter((r) => r.done)]
      : [...g.entries].sort((a, b) => a.done - b.done);
  showDrawer(
    g.id + ' · ' + g.name,
    `<div class="info-box">
    <p>计划日期 &nbsp; ${g.plan} &nbsp; &nbsp; ${gateState(g)}</p>
    <p>TR 评审委员会 · 未关闭 DI ${g.di} · 预警目标 ${g.diTarget}</p>
    <p>准入就绪 &nbsp; <b>${g.ready} / ${rows.length}</b> &nbsp; ${actionLink('go/gates', '调整节点日期')}</p></div>
    <h3>准入判断 &nbsp; ${reviewBadge(g)}</h3>
    ${g.review.stop.length ? '<p class="red">高风险测试须回归通过，致命或严重问题必须关闭。</p>' + previewRows(g.review.stop) : ''}
    ${g.review.unfiled.length ? '<p class="hint">以下长周期测试尚未满足提前报备和风险可控条件，或仍有失败项。</p>' + previewRows(g.review.unfiled) : ''}
    ${g.review.exceptions.length ? '<p class="hint">以下长周期测试已提前报备且风险可控，仍保留为未完成项。需单独确认评审结论。</p>' + previewRows(g.review.exceptions) : ''}
    ${g.conditions.length ? '<h3>条件项待确认 · ' + g.conditions.length + '</h3><p class="hint">请点开确认适用性。确认适用后计入准入。</p>' + previewRows(g.conditions) : ''}
    <h3>准入条件与遗留项</h3>${previewRows(rows)}
    <p class="hint">汇总活动按一项计算，点开可查看明细。可选和不适用的项目不计入准入。</p>`
  );
}
function alertDetails(row) {
  const a = row.alert;
  const parent = row.type === 'activity' ? row : model.acts.find((act) => act.children.includes(row));
  const impact = parent
    ? [...model.downstream(parent.id)]
        .map(model.activity)
        .filter((r) => r.gate === row.gate && r !== row && !r.done)
    : [];
  showDrawer(
    '预警处置',
    `<div class="info-box">
    <h3>${riskBadge(a.level)} &nbsp;${esc(row.name)}</h3>
    <p>${esc(pointNames(row.item))} · ${esc(responsibility(row))}</p>
    ${actionLink(openRow(row), '查看并更新对象')}</div>
    <h3>预警原因</h3><ul>${join(a.reasons, (r) => '<li>' + esc(r) + '</li>')}</ul>
    <h3>建议动作</h3><p>${esc(a.action)}</p>
    ${impact.length ? `<h3>本节点可能受影响的活动</h3><div class="impact">${join(impact, (r) => button(openRow(r), esc(r.name), 'btn small'))}</div>` : ''}
    <div class="form-grid">
      ${field('status', '处置状态', a.status, ['打开', '处理中', '关闭'])}
      ${field('role', '跟进人', a.role, ownerOptions())}
      ${field('due', '计划关闭日期', a.due, 'date')}
      ${field('notes', '处置记录', a.notes, 'textarea', '', false)}
    </div><p class="hint">关闭后从待处理列表移出，源数据的风险标识仍保留。修正数据消除触发条件后，此预警和处置记录将自动清除。</p>`,
    'alert/' + row.key,
    '保存处置'
  );
}
function ownerOptions() {
  return Object.fromEntries(Object.keys(data.roles).map((k) => [k, person(k) + ' · ' + roleLabel(k)]));
}
function dependencyFields(node) {
  const blocked = node.id ? model.downstream(node.id) : new Set();
  const options = data.activities.filter((a) => !blocked.has(a.id));
  return `<details ${node.deps.length ? 'open' : ''}><summary>前置活动（${node.deps.length}）</summary>
    <div class="deps">${join(options, (a) => `<label class="toggle"><input type="checkbox" name="deps" value="${esc(a.id)}" ${node.deps.includes(a.id) ? 'checked' : ''}>${esc(a.gate + ' · ' + a.name)}</label>`)}</div></details>`;
}
function guideInfo(type, x) {
  const items = [];
  function line(label, value, markup = false) {
    if (Array.isArray(value)) value = value.join('、');
    if (value) items.push('<dt>' + esc(label) + '</dt><dd>' + (markup ? value : esc(value)) + '</dd>');
  }
  function links(title, rows) {
    if (rows.length) line(title, join(rows, (r) => actionLink(openRow(r), pointNames(r.item) + ' · ' + r.name)), true);
  }
  if (type === 'activity') {
    line('活动描述', x.description);
    links('当前前置', x.deps.map(model.activity));
    line('参与角色', x.participants?.map(ownerName));
    line('输入', x.inputs);
    line('输出原文', x.outputTexts);
    links('输出交付件', (x.outputs || []).map((id) => model.objects.get('doc:' + id)));
    line('评审组织', x.reviewOrgs);
    for (const [key, title] of Object.entries(ProjectPlan.metaLabels)) line(title, x.guideMeta?.[key]);
  } else {
    line('评审点', pointNames(x) + (x.reviewPoints?.length > 1 ? '（共用评审、归档和适用性）' : ''));
    links('来源活动', sourceActivities(x.id).map((a) => model.activity(a.id)));
    line('目标归档位置', x.targetArchive);
    line('交付件类型', x.docType);
    line('密级 / 语言', [x.classification, x.language].filter(Boolean).join(' / '));
    line('关键标记', x.keyNote);
    line('安全标记', x.safetyNote);
    line('适用说明', x.c9x);
  }
  return items.length ? '<h3>关联与要求</h3><dl class="guide-info">' + items.join('') + '</dl>' : '';
}
function recordEditor(type, row) {
  if (row?.item.docId) return recordEditor('doc', model.objects.get('doc:' + row.item.docId));
  const adding = !row;
  const x = row?.item || {
    name: '',
    gate: ui.filters.gate || model.current.id,
    role: ui.filters.role || 'pack',
    due: model.current.plan,
    start: model.today,
    progress: 0,
    deps: [],
    qty: 1,
    stock: 0,
    transit: 0,
    produced: 0,
    passed: 0,
    failed: 0,
  };
  const f = (key, label, kind, attrs, required) => field(key, label, x[key], kind, attrs, required);
  const qty = (key, label) => f(key, label, 'number', 'min="1"');
  const optional = (key, label) => f(key, label, 'text', '', false);
  let html = '',
    below = '';
  if (type === 'doc' || type === 'activity') {
    html += f('required', '必选性', ProjectPlan.requiredValues) +
      '<div data-extra="condition">' + f('applicability', '条件适用性', ['待确认', '适用', '不适用']) + '</div>';
  }
  if (type === 'activity') {
    if (x.source) {
      below = `<h3>关联明细 · ${esc(x.gate)} ${pages[x.source][0]}</h3>
        <p class="hint">${row.measure || '就绪'} ${row.percent}% · 准入就绪 ${row.children.filter((r) => r.done).length} / ${row.children.length}</p>
        ${previewRows(row.children)}
        ${actionLink('domain/' + row.key, '打开业务清单')}`;
    } else {
      if (adding)
        html += field(
          'source',
          '进度来源',
          '',
          { '': '手工更新', ...Object.fromEntries(Engine.types.map((t) => [t, '汇总本节点 · ' + pages[t][0]])) },
          '',
          false
        );
      html += f('lane', '泳道', labels(lanes)) + f('progress', '完成进度（%）', 'number', 'max="100"');
      html += f('process', '活动用途', { regular: '普通活动', setup: '产线调试' });
      html += `<div class="wide" data-extra="setup"><div class="form-grid">
        ${optional('setupLine', '适用产线（空为通用）')}${f('scrapped', '调试报废数量', 'number', '', false)}
        <p class="hint wide">将此活动连到对应试制活动。调试消耗和报废不计入试制产出。</p></div></div>`;
    }
    html += f('start', '计划开始', 'date');
    html += f('milestoneTrack', '里程碑时间轴', { '': '跟随泳道', hidden: '不在里程碑展示', ...MilestoneView.options() }, '', false);
    if (row?.inherited) below += '<p class="hint">接手项目时默认完成 · ' + esc(data.network.handover?.ref) + '</p>';
    if (row) below += guideInfo(type, x) + activityInfo(x);
    below += dependencyFields(x);
  }
  if (type === 'material')
    html +=
      f('domain', '领域') +
      f('vendor', '供应商') +
      f('mode', '采购模式', ['采购', '自制', '客供']) +
      qty('qty', '需求数量') +
      f('stock', '库存数量', 'number') +
      f('transit', '在途数量', 'number') +
      f('sourcing', '招标 / Sourcing', ['已定点', '招标中', '待定点']) +
      f('code', '编码', ['已编码', '待编码']) +
      f('promise', '承诺交期', 'date', '', false);
  if (type === 'batch')
    html +=
      f('purpose', '生产用途', ['待确认', '打样', '试制', '量产']) +
      f('line', '产线') +
      optional('bom', 'BOM 编码') +
      f('resource', '资源与上游', ['资源待确认', '无冲突', '产线占用', '上游未就绪']) +
      f('route', '到料方式', Object.keys(Workflow.routes)) +
      f('step', '当前到料环节', Workflow.routes[x.route || '待确认']) +
      `<div class="wide" data-extra="parts">${field(
        'parts',
        '任务令下层物料（每行填写编码和数量，用空格隔开）',
        (x.parts || []).map((p) => p.code + ' ' + p.qty).join('\n'),
        'textarea',
        '',
        false
      )}</div>` +
      qty('qty', '计划数量') +
      f('produced', '已生产', 'number') +
      f('qualified', '质量确认合格数', 'number', '', false) +
      f('status', '生产状态', ['待启动', '生产中', '暂停', '已完成']) +
      f('cert', '产线认证记录', ['无', '待 FAI', 'FAI 评审中', 'FAI 通过', '待 MRR', 'MRR 评审中', 'MRR 通过']) +
      `<div class="wide" data-extra="yield"><div class="form-grid">${f('yieldRate', '认证直通率（%）', 'number', 'max="100" step="0.1"', false)}${f('minYield', '认证目标（%）', 'number', 'max="100" step="any"', false)}</div></div>`;
  if (type === 'test')
    html +=
      f('phase', '验证阶段', 'text', 'placeholder="SDV / SIT / SVT"') +
      f('category', '测试类别') +
      '<div data-extra="samples">' +
      f(
        'orderId',
        '样机来源',
        {
          '': '待关联',
          ...Object.fromEntries(data.batch.filter((b) => b.gate === x.gate).map((b) => [b.id, b.name])),
        },
        '',
        false
      ) +
      '</div>' +
      f('samples', '所需样机', 'number') +
      qty('total', '用例总数') +
      f('passed', '已通过', 'number') +
      f('failed', '未通过', 'number') +
      f('riskClass', '过点约束', ['待确认', '常规', '长周期', '高风险']) +
      `<div class="wide" data-extra="retest">${f('regression', '回归状态', ['未触发', '待回归', '已通过'])}</div>
       <div class="wide" data-extra="exception"><div class="form-grid">
        ${f('filedOn', '提前报备日期', 'date', '', false)}${f('riskDecision', '风险评估', ['未确认', '风险可控', '风险不可控'])}
        ${f('riskNote', '未完成原因与评估依据', 'textarea', '', false)}
       </div></div>` +
      f('completedOn', '测试完成日期', 'date', '', false) +
      f('reportDays', '完成后出报告天数（可留空）', 'number', '', false) +
      f('reportPlan', '报告计划日（优先）', 'date', '', false) +
      optional('report', '报告链接或位置');
  if (type === 'doc')
    html +=
      f('domain', '领域') +
      f('method', '处理方式', ['新建', '复用']) +
      field('tag', '属性', docTags(x).join(' + '), ['常规', '关键', '安全', '关键 + 安全']) +
      optional('archive', '实际归档链接或位置');
  if (type === 'test' || type === 'doc') html += f('review', '评审状态', ['待评审', '评审中', '已通过', '已退回']);
  if (type === 'doc') {
    if (row) below += guideInfo(type, x);
    const node = x.id && data.activities.find((a) => a.docId === x.id);
    html += field('start', '上图开始日（可选）', node?.start, 'date', '', !!node);
    below +=
      `<p class="hint">填开始日并核对前置后，交付件将在时间线单独显示，进度跟随评审与归档。</p>` +
      dependencyFields(node || { deps: [] });
    if (node) below += activityInfo(node);
    if (x.origin) below += `<p class="hint">${esc(originLabel(x.origin))}</p>`;
  }
  if (['activity', 'batch', 'test', 'doc'].includes(type)) {
    const section = { activity: 'activities', doc: 'deliverables', batch: 'batches', test: 'tests' }[type];
    const source = data.network.planSources?.[section + ':' + x.id];
    if (type !== 'doc') html += optional('domain', '责任领域（默认沿用泳道或业务类型）');
    html +=
      optional('baseline', '基线值与单位') +
      optional('reviewOrg', type === 'doc' ? '最低评审组织' : '评审组织') +
      optional('acceptance', '验收要求');
    if (source) below += `<p class="hint">最近配置 · ${esc(originLabel(source))}</p>`;
  }
  if (type === 'issue')
    html +=
      f('number', '问题单号') +
      f('domain', '领域') +
      f('severity', '严重程度', ['一般', '严重', '致命', '提示']) +
      f('status', '状态', ['打开', '处理中', '关闭']);
  const dueLabel = { material: '需求日期', batch: '计划验收日期', issue: '计划关单日期' }[type] || '计划完成日期';
  const form = `
    ${
      row
        ? `<div class="inline status-line">${badge(row.status, row.done ? 'green' : 'blue')}${esc(row.gate)} · ${rowLabel(row)}
      ${row.alert ? actionLink('alert/' + row.key, '查看预警') : ''}</div>`
        : ''
    }
    ${row?.flow ? flowInfo(row) : ''}
    <div class="form-grid">
      ${f('name', '名称')}
      ${!x.source ? f('gate', x.reviewPoints ? '主评审点' : '所属节点', x.reviewPoints || gateLabels()) : ''}
      ${f('role', '责任角色与人员', ownerOptions())}${html}
      ${f('due', dueLabel, 'date')}
      ${f('notes', type === 'issue' ? '根因、措施与进展' : '备注', 'textarea', '', false)}
    </div>
    ${below}`;
  const remove = !adding && !x.source && type !== 'test' ? button('delete/' + row.key, '删除', 'link delete') : '';
  showDrawer(
    (adding ? '新增' : '编辑') + entityNames[type],
    form,
    'record/' + type + '/' + (x.id || ''),
    '保存',
    remove
  );
  const formEl = drawer.querySelector('form');
  let changedProgress = false;
  function syncFields(event) {
    const v = values(formEl);
    const show = {
      condition: v.required === '条件必选',
      yield: Workflow.certification(v),
      samples: v.phase === 'SIT',
      setup: v.process === 'setup',
      parts: v.route === '任务令调料',
      retest: v.riskClass === '高风险',
      exception: v.riskClass === '长周期',
    };
    for (const area of formEl.querySelectorAll('[data-extra]')) area.hidden = !show[area.dataset.extra];
    if (event?.target.name === 'route') formEl.elements.step.innerHTML = choices(Workflow.routes[v.route]);
    if (type === 'test' && event?.target.name === 'gate') {
      formEl.elements.orderId.innerHTML = choices({
        '': '待关联',
        ...Object.fromEntries(data.batch.filter((b) => b.gate === v.gate).map((b) => [b.id, b.name])),
      });
    }
    if (row?.inherited && event) {
      if (event.target.name === 'progress') changedProgress = true;
      if (event.target.name === 'gate' && !changedProgress)
        formEl.elements.progress.value = gateLabels().indexOf(v.gate) <= ProjectPlan.handoverIndex(data) ? 100 : 0;
    }
    if (type === 'activity' && adding) {
      formEl.elements.progress.disabled = !!v.source;
      formEl.elements.process.disabled = !!v.source;
      if (v.source) formEl.querySelector('[data-extra="setup"]').hidden = true;
      if (event?.target.name === 'source' && lanes[v.source]) formEl.elements.lane.value = v.source;
    }
  }
  formEl.onchange = syncFields;
  syncFields();
}

function editAction(action, id) {
  const row = model.objects.get(id);
  switch (action) {
    case 'close':
      drawer.close();
      break;
    case 'gate':
      gateDetails(id);
      break;
    case 'new':
      recordEditor(id);
      break;
    case 'edit':
      row.type === 'gate' ? gateDetails(row.id) : recordEditor(row.type, row);
      break;
    case 'domain':
      go(row.item.source, { gate: row.gate });
      break;
    case 'alert':
      alertDetails(row);
      break;
    case 'level':
      ui.filters.level = ui.filters.level === id ? '' : id;
      ui.filters.state = '';
      render();
      break;
    case 'receive': {
      const x = model.objects.get('material:' + id).item;
      showDrawer(
        '登记到货',
        `<p>${esc(x.name)} · 当前库存 ${x.stock}，还缺 ${x.qty - x.stock} 件</p>
        ${field('qty', '本次到货数量', Math.min(x.transit || x.qty, x.qty - x.stock), 'number', 'min="1"')}
        <p class="hint">登记后自动增加库存，并同步扣减在途数量。</p>`,
        'receive/' + id,
        '确认到货'
      );
      break;
    }
    case 'delete': {
      if (row.type === 'doc' && sourceActivities(row.id).length)
        return alert('已有活动将此交付件列为输出，请先在项目配置中调整产出关系。');
      const linked = row.type === 'doc' && data.activities.find((a) => a.docId === row.id);
      if (linked && data.activities.some((a) => a.deps.includes(linked.id)))
        return alert('此交付件还有后续依赖，请先调整连线。');
      if (row.type === 'batch' && data.test.some((t) => t.orderId === row.id))
        return alert('该任务仍作为送测来源，请先在测试验证中更换来源。');
      if (row.type === 'activity' && data.activities.some((a) => a.deps.includes(row.id)))
        return alert('此活动还有后续依赖，请先修改后续活动的前置关系。');
      if (!confirm('删除「' + row.name + '」？')) return;
      if (row.type === 'activity' || linked) {
        const nodeId = linked ? linked.id : row.id;
        Board.clear();
        delete data.network.positions[nodeId];
        delete data.network.reports[nodeId];
        if (linked) data.activities = data.activities.filter((a) => a !== linked);
      }
      const name = row.type === 'activity' ? 'activities' : row.type;
      data[name] = data[name].filter((x) => x.id !== row.id);
      drawer.close();
      save('已删除');
      break;
    }
  }
}
function submitDrawer(form) {
  const [action, type, id] = form.dataset.editor.split('/');
  const updated = values(form);
  if (action === 'alert') data.handling[type] = { ...updated, level: model.objects.get(type).alert.level };
  if (action === 'receive') {
    const x = model.objects.get('material:' + type).item;
    x.stock += updated.qty;
    x.transit = Math.max(0, x.transit - updated.qty);
  }
  if (action === 'record') {
    if (type === 'activity' || type === 'doc') {
      const old = model.objects.get(type + ':' + id)?.item;
      if (updated.required !== '条件必选' || (updated.applicability === '待确认' && !old?.applicability))
        delete updated.applicability;
      if (type === 'activity' && !old?.required && updated.required === '必选') delete updated.required;
      if (type === 'doc') {
        const both = updated.tag === '关键 + 安全';
        if (both || old?.key !== undefined || old?.safety !== undefined) {
          updated.key = both || updated.tag === '关键';
          updated.safety = both || updated.tag === '安全';
          if (both) updated.tag = '关键';
        }
        if (data.doc.some((d) => d.id !== id && d.name === updated.name &&
            (old?.reviewPoints || [updated.gate]).some((p) => Engine.atGate(d, p))))
          return alert('同名交付件的评审点重叠，请核对已有记录。');
      }
    }
    if (type === 'issue' && id) delete model.objects.get(type + ':' + id).item.di;
    if (type === 'batch') {
      if (updated.qualified > updated.produced) return alert('合格数不能超过已生产数量。');
      if (id && data.test.some((t) => t.orderId === id && t.gate !== updated.gate))
        return alert('请先更新关联测试的样机来源。');
      const parts = [];
      if (updated.route === '任务令调料' && updated.parts) {
        for (const line of updated.parts.split(/\n+/)) {
          const [code, qty, extra] = line.trim().split(/\s+/);
          if (!code || extra || !(Number(qty) > 0) || !Number.isFinite(Number(qty)))
            return alert('每行填写一个物料编码和正数数量。');
          parts.push({ code, qty: Number(qty) });
        }
      }
      updated.parts = parts;
    }
    if (type === 'test') {
      const previous = model.objects.get('test:' + id)?.item || {};
      if (updated.phase !== 'SIT') updated.orderId = '';
      if (Workflow.retest(previous) && updated.riskClass !== '高风险')
        return alert('高风险失败项须先回归通过，不能改为其他类别放行。');
      if (updated.riskClass === '高风险') {
        if (updated.failed || (Workflow.retest(previous) && updated.regression !== '已通过'))
          updated.regression = '待回归';
        if (updated.regression === '已通过' && updated.passed !== updated.total)
          return alert('请先核实全部用例结果，再确认回归通过。');
      } else updated.regression = '未触发';
      if (updated.riskClass !== '长周期')
        Object.assign(updated, { filedOn: '', riskDecision: '未确认', riskNote: '' });
      if (updated.filedOn > model.today || updated.completedOn > model.today)
        return alert('实际报备和完成日期不能晚于今天。');
    }
    if (type === 'doc') {
      const deps = new FormData(form).getAll('deps');
      const { start } = updated;
      delete updated.start;
      if (deps.length && !start) return alert('请填写上图开始日。');
      if (start) {
        const docId = id || crypto.randomUUID();
        const node = data.activities.find((a) => a.docId === docId);
        const copy = structuredClone(data);
        try {
          ProjectPlan.syncDoc(copy, { ...updated, id: docId }, start, deps, '项目新增');
          Dependencies.check(copy.activities);
        } catch (e) {
          return alert(e.message);
        }
        if (!node) Board.clear();
        else if (!Dependencies.same(node.deps, deps)) Board.remember();
        data.network.initial = copy.network.initial;
        data.activities = copy.activities;
        updated.id = docId;
      }
    }
    if (type === 'activity') {
      if (!id) {
        if (!updated.source) delete updated.source;
        else {
          if (data.activities.some((a) => a.gate === updated.gate && a.source === updated.source && !a.docId))
            return alert('本节点已有该类汇总活动，请直接维护对应业务明细。');
          Object.assign(updated, { progress: 0, process: 'regular', setupLine: '', scrapped: null });
        }
      }
      if (updated.start > updated.due) return alert('计划开始应早于或等于完成日期。');
      updated.deps = new FormData(form).getAll('deps');
      const candidate = { ...updated, id: id || crypto.randomUUID() };
      try {
        Dependencies.check([...data.activities.filter((a) => a.id !== id), candidate]);
      } catch (error) {
        return alert(error.message);
      }
      if (id) {
        const previous = model.activity(id).item;
        if (previous.lane !== updated.lane && !previous.source) {
          Board.clear();
          delete data.network.positions[id];
        } else if (!Dependencies.same(previous.deps, updated.deps)) Board.remember();
      } else {
        Board.clear();
        Dependencies.record(data, candidate, '项目新增');
        updated.id = candidate.id;
      }
    }
    if (type === 'test' && updated.passed + updated.failed > updated.total)
      return alert('通过与未通过数量之和不能超过用例总数。');
    if (id) {
      const item = model.objects.get(type + ':' + id).item;
      if (item.inherited && updated.progress !== undefined &&
          (updated.progress !== item.progress || gateLabels().indexOf(updated.gate) > ProjectPlan.handoverIndex(data)))
        delete item.inherited;
      Object.assign(item, updated);
      if (item.required !== '条件必选') delete item.applicability;
    }
    else {
      const list = type === 'activity' ? data.activities : data[type];
      list.push({ ...updated, id: updated.id || crypto.randomUUID() });
      ui.filters = ui.filters.section ? { section: ui.filters.section } : {};
    }
  }
  drawer.close();
  save();
}
function saveSettings(form) {
  const v = values(form);
  const gates = data.gates.map((g, i) => ({
    ...g,
    name: v['stage' + i],
    diTarget: v['target' + i],
    plan: v['plan' + i],
    actual: v['actual' + i],
  }));
  const through = ProjectPlan.handoverIndex(data);
  let lastActual = '';
  for (const [i, g] of gates.entries()) {
    if (i && g.plan <= gates[i - 1].plan) return alert('节点计划日期需要依次递增。');
    if (g.actual && (g.actual > model.today || g.actual < lastActual || (i > through + 1 && !gates[i - 1].actual)))
      return alert('请依次填写截至今天的实际过点日期。');
    if (g.actual) lastActual = g.actual;
    if (g.actual && g.actual !== data.gates[i].actual) {
      const review = Engine.compute({ ...data, gates }).gates[i].review;
      if (review.stop.length) return alert(g.id + ' 存在不可报备项，请先回归验证或关闭致命、严重问题。');
      if (review.unfiled.length) return alert(g.id + ' 长周期项目须在实际过点前报备、确认风险可控且无失败项。');
      if (review.exceptions.length && !review.riskOnly)
        return alert(g.id + ' 还有其他未就绪项，请先核实准入条件。');
      if (review.riskOnly && !confirm(g.id + ' 仍有长周期项目未完成。确认评审已同意 GO WITH RISK？')) return;
      if ((review.pending.length || model.gates[i].conditions.length) &&
          !confirm(g.id + ' 仍有未就绪项或条件项待确认。确认仅登记已发生的过点事实？')) return;
    }
  }
  data.gates = gates;
  const enabled = new FormData(form).getAll('rules');
  data.disabledRules = Object.keys(Engine.ruleLabels).filter((key) => !enabled.includes(key));
  Object.assign(data.project, { name: v.name, background: v.background });
  save('项目配置已保存，预警已重算');
}
