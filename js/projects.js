// 项目切换同时切换保存位置、视图筛选和撤销历史。
function openProject(entry) {
  loadCurrent(entry);
  ui.zoom = 'fit';
  go('overview');
  notify('已打开「' + data.project.name + '」');
}

async function switchProject(project, version = 0, restore = false) {
  Store.managerView(project);
  const revision = await Workspace.write(project, version, '新建项目', restore);
  openProject({ project, revision });
}

async function projectList() {
  const projects = await Workspace.list();
  showDrawer(
    '我的项目',
    `<div class="inline">
    ${button('project-new', icon('plus', 16) + '新建项目', 'btn primary')}
    ${button('import', icon('upload', 16) + '导入项目备份')}</div>
    <h3>本机项目 · ${projects.length}</h3>
    ${join(
      projects,
      (p) => `<button type="button" class="project-option" data-project="${esc(p.id)}">
      ${icon('folder', 20)}<span><b>${esc(p.name)}</b><small>${p.demo ? '示例项目' : '自建项目'} · ${p.count} 个活动 · ${esc(p.id.slice(0, 8))}</small></span>
      ${p.id === data.network.projectId ? badge('当前', 'blue') : icon('right', 16)}</button>`
    )}
    <p class="hint">${Workspace.hint} 换电脑前可在项目配置的 TR 过点计划中逐个导出备份。</p>`
  );
  for (const b of drawer.querySelectorAll('[data-project]'))
    b.onclick = async () => {
      try {
        openProject(await Workspace.read(b.dataset.project));
      } catch (error) {
        alert(error.message);
      }
    };
}

function handoverField(gates, selected = '') {
  const options = { '': '未指定', ...Object.fromEntries(gates.map((g) => [g.id, '已过 ' + g.id + ' · ' + g.name])) };
  return `<div class="handover-choice">${field('passedThrough', '接手时已过的最后节点', selected, options, '', false)}
    <small>含所选节点，未登记进度的开发活动默认完成。实际日期可后补，明细和验收记录保持原样。</small></div>`;
}

// 备份默认原样还原。手动选定接手节点时，只在副本中预览默认进度。
function handoverDialog(project, restore) {
  const original = project.network.handover?.passedThrough || '';
  showDrawer(restore ? '导入项目备份' : '设置接手阶段',
    `<div class="info-box"><b>${esc(project.project.name)}</b><p>${project.activities.length} 项开发活动</p>
    ${restore ? '<p>' + esc(restore.question) + ' 保持当前选择可原样还原。</p>' : ''}</div>
    ${handoverField(project.gates, original)}<div class="baseline-row" id="handover-preview"></div>`,
    'handover', restore ? '确认导入' : '确认调整');
  const form = drawer.querySelector('form');
  let candidate;
  const preview = () => {
    const passedThrough = form.elements.passedThrough.value;
    candidate = structuredClone(project);
    const changes = passedThrough === original ? [] : ProjectPlan.setHandover(candidate,
      passedThrough ? { passedThrough, ref: restore ? '导入备份时确认' : '项目配置中确认' } : null, project);
    const next = Engine.compute(candidate).next;
    form.querySelector('#handover-preview').innerHTML = '<b>' + (next ? '下一节点 · ' + esc(next.id) : '所有节点已过点') +
      '</b><p>' + esc(changes[0]?.detail || '保留已有进度') + '</p>';
    form.querySelector('button[type=submit]').disabled = !restore && !changes.length;
  };
  form.onchange = preview;
  preview();
  form.onsubmit = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (restore) {
      try { await switchProject(candidate, restore.revision, true); }
      catch (e) { alert(e.message); }
    } else {
      data = candidate;
      drawer.close();
      save('接手阶段已更新');
    }
  };
}

async function projectAction(action, id) {
  switch (action) {
    case 'project-handover':
      if (document.querySelector('#settings[data-editing]')) return alert('请先保存正在编辑的项目配置。');
      return handoverDialog(data);
    case 'project-list':
      return projectList();
    case 'project-history': {
      const versions = await Workspace.history(data.network.projectId);
      return showDrawer(
        '版本历史',
        `<div class="info-box"><b>${esc(data.project.name)}</b>
        <p>本机保留最近 30 次保存。下载所需版本后，可在项目配置的 TR 过点计划中导入该备份。还原会新增一个版本。</p></div>
        ${join(
          versions,
          (v) => `<div class="baseline-row">
        <b>v${v.revision} · ${esc(v.reason)}</b> ${v.revision === revision ? badge('当前页面', 'blue') : ''}
        <p>${new Date(v.savedAt).toLocaleString('zh-CN')} &nbsp; ${button('project-snapshot/' + v.revision, '下载备份', 'link')}</p></div>`
        )}`
      );
    }
    case 'project-snapshot': {
      const { project } = await Workspace.snapshot(data.network.projectId, id);
      return Store.export(project, project.project.name + '-v' + id);
    }
    case 'project-new':
      return showDrawer(
        '新建项目',
        `
        ${field('name', '项目名称', '', 'text', 'placeholder="输入项目名称" maxlength="80"')}
        ${field('background', '项目背景（可选）', '', 'textarea', 'placeholder="项目目标、客户需求或开发范围"', false)}
        ${field('start', '项目启动日', model.today, 'date')}
        ${handoverField(exampleProject().gates)}
        <h3>选择起点</h3>
        <label class="project-template"><input name="template" type="radio" value="scaffold" checked>
          <span><b>示例框架</b><small>按启动日平移示例排期，保留活动和依赖。人员、实绩、测试、试制和交付件明细留空。</small></span></label>
        <label class="project-template"><input name="template" type="radio" value="empty">
          <span><b>空白项目</b><small>只预置角色、TR 里程碑和DI 目标。可以从指导书建立活动和初始连线。</small></span></label>
        <p class="hint">新项目单独保存。预置排期与 DI 目标均可修改。</p>`,
        'project-new',
        '创建并打开'
      );
    case 'project-activities':
    case 'project-deliverables':
    case 'project-batches':
    case 'project-tests':
      ui.filters = { section: action.slice(8), role: id };
      render();
      return;
    case 'project-tab':
      if (document.querySelector('#settings[data-editing]') && !confirm('尚有未保存的项目配置，确认放弃并切换？'))
        return;
      go('plan', { section: id });
      return;
    case 'project-role': {
      const [label, personName, second, third, domain] = data.roles[id] || ['', ''];
      return showDrawer(
        id ? '编辑角色' : '新增角色',
        `
        ${field('domain', '责任领域', domain, 'text', '', false)}${field('label', '责任角色', label)}
        ${field('person', '责任人', personName, 'text', 'placeholder="待分配"', false)}
        <details class="second-edit" ${second || third ? 'open' : ''}><summary>第二责任人（可多人）</summary>
        ${field('second', '', secondOwners(second, third), 'text', 'aria-label="第二责任人" placeholder="多人用顿号分隔"', false)}</details>
        ${id ? `<p class="hint">角色 ID · ${esc(id)}。修改后关联的活动和交付件会同步显示。</p>` : ''}`,
        'project-role/' + (id || '')
      );
    }
    case 'project-export':
      return Store.export(ProjectPlan.export(data), '项目配置-' + data.project.name);
    case 'project-guide':
      return showDrawer(
        '让 AI 按指导书填写',
        `<div class="info-box"><b>${esc(data.project.name)}</b><p>项目 ID · ${esc(data.network.projectId)}</p></div>
        <h3>1. 导出当前项目的计划</h3>
        <p>配置含角色、人名、活动、依赖与基线。请仅在有权处理资料的环境内使用。</p>
        <div class="io-actions">${button('project-export', icon('download', 16) + '导出配置')}<a class="link" href="docs/project-plan.md" download>下载填写说明</a></div>
        ${Workspace.sqlite ? '<p>本机 Agent 也可通过接口读取计划、预览和提交变更。<a class="link" href="docs/local-api.md" download>下载 API 说明</a></p>' : ''}
        <h3>2. 交给内网 AI</h3>
        <p>把配置、填写说明和指导书交给 AI。未知项列入待确认清单，不推测前置关系。无需提供代码、完整备份或实绩。</p>
        <h3>3. 核对后应用</h3>
        <p>选择 AI 返回的配置 JSON，逐项检查新旧值。确认后，时间线、业务清单、过点跟进和预警会同步更新。</p>
        <div class="io-actions">${button('net-file', icon('upload', 16) + '选择配置并预览', 'btn primary')}</div>`
      );
  }
}
async function submitProject(form) {
  const [action, id] = form.dataset.editor.split('/');
  const v = values(form);
  if (action === 'project-new') {
    if (!v.name) return alert('请填写项目名称。');
    if ((await Workspace.list()).some((p) => p.name === v.name)) return alert('本机已有同名项目，请换一个名称。');
    return switchProject(createProject({ ...v, template: form.elements.template.value }));
  }
  if (action === 'project-role') {
    if (!v.label) return alert('请填写角色名称。');
    const old = data.roles[id]?.slice(2, 4) || [];
    const secondary = old.length === 2 && v.second === secondOwners(...old) ? old : [secondOwners(v.second), ''];
    data.roles[id || crypto.randomUUID()] = [v.label, v.person, ...secondary, v.domain];
    drawer.close();
    save('角色已更新');
  }
}

function planView() {
  const tabs = {
    roles: '领域与责任人',
    gates: 'TR 过点计划',
    activities: '开发活动',
    deliverables: '交付件',
    batches: '试制基线',
    tests: '测试基线',
  };
  const section = ui.filters.section || 'roles';
  const plan = ProjectPlan.rows(data);
  const items = plan[section];
  const type = { activities: 'activity', batches: 'batch', tests: 'test', deliverables: 'doc' }[section];
  const add =
    section === 'roles'
      ? button('project-role', '新增分工')
      : section === 'gates'
        ? ''
        : button('new/' + type, icon('plus', 16) + '新增' + entityNames[type]);
  let list;
  if (section === 'roles') {
    const linked = (id, key) => {
      const count = plan[key].filter((a) => a.role === id).length;
      return count ? button('project-' + key + '/' + id, count + ' 项', 'link') : '—';
    };
    list = table(
      ['领域 / 角色', '责任人及分工', '开发活动', '交付件', '试制', '测试', '操作'],
      items.map(
        (x) =>
          `<tr>${cells([
            pair(x.domain || x.label, x.domain ? x.label : x.id),
            ownerTree(x.id),
            ...['activities', 'deliverables', 'batches', 'tests'].map((k) => linked(x.id, k)),
            button('project-role/' + x.id, '编辑', 'link'),
          ])}</tr>`
      )
    );
  } else if (section === 'gates') {
    list = settingsView();
  } else {
    const selected = items.filter(
      (x) => matchPoint(x) && match('role', x.role) && match('domain', domainName(type, x))
    );
    list = table(
      ['名称 / ID', '节点与计划', '领域 / 责任人', type === 'activity' ? '前置 / 输出交付件' : '前置或来源', '基线与要求', '评审组织', '操作'],
      selected.map((x) => {
        const deps = x.deps?.map((id) => model.activity(id).name).join('、');
        const source = type === 'doc' ? sourceActivities(x.id).map((a) => a.name).join('、') :
          x.orderId ? data.batch.find((b) => b.id === x.orderId)?.name : '';
        const outputs = x.outputs?.map((id) => model.objects.get('doc:' + id).name).join('、');
        const participants = x.participants?.map(roleLabel).join('、');
        const baseline =
          type === 'batch'
            ? x.qty + ' 台' + (x.minYield != null && Workflow.certification(data.batch.find(b=>b.id===x.id)) ? ' · FAI/MRR 目标 ≥ ' + x.minYield + '%' : '')
            : type === 'test'
              ? x.samples +
                ' 台 · ' +
                x.total +
                ' 用例' +
                (x.reportPlan
                  ? ' · 报告 ' + x.reportPlan
                  : x.reportDays != null
                    ? ' · 完成后 ' + x.reportDays + ' 天出报告'
                    : '')
              : type === 'doc'
                ? requirement(x) + ' · ' + docTags(x).join(' · ')
                : requirement(x);
        return `<tr>${cells([
          pair(x.name, x.id),
          pair(pointNames(x), (x.start ? x.start + ' 至 ' : '') + x.due),
          pair(domainName(type, x), roleLabel(x.role)) + ownerTree(x.role) + (participants ? '<small>参与 · ' + esc(participants) + '</small>' : ''),
          esc(deps || (x.deps ? '无前置' : source ? '' : '—')) +
            (source ? '<small>来源 · ' + esc(source) + '</small>' : '') +
            (outputs ? '<small>输出 · ' + esc(outputs) + '</small>' : ''),
          pair([baseline, x.baseline].filter(Boolean).join(' · ') || '—', x.acceptance || '') +
            (x.targetArchive ? '<small>目标归档 · ' + esc(x.targetArchive) + '</small>' : ''),
          esc(unique([x.reviewOrg, ...(x.reviewOrgs || [])]).join('、') || '—'),
          button('edit/' + type + ':' + x.id, '编辑', 'link'),
        ])}</tr>`;
      })
    );
  }
  const last = data.network.lastPlan;
  return `<section class="panel plan-top">
    <div><h2>${esc(data.project.name)}</h2>
    <p>${last ? '最近导入 · ' + esc(last.documentId + ' / ' + last.revision + ' · ' + last.date) : '导出计划交给内网 AI 填写，预览变更后再应用。实际进度与验收记录单独保存。'}</p></div>
    <div class="inline">${button('project-guide', '填写说明', 'link')}${button('project-export', icon('download', 16) + '导出配置')}${button('net-file', icon('upload', 16) + '导入配置', 'btn primary')}</div>
  </section>
  <section class="panel plan-panel">
    <div class="plan-tabs">${join(Object.entries(tabs), ([key, title]) => button('project-tab/' + key, title + `<small>${plan[key].length}</small>`, section === key ? 'chosen' : ''))}</div>
    ${section === 'gates' ? '' : toolbar(type ? pickGate() + pickRole() + filter('domain', '全部领域', unique(items.map((x) => domainName(type, x)))) : `<small>点击数量查看分工。修改人员后，关联事项同步更新。</small>`, add)}
    ${list}
    <div class="footnote">计划字段可通过配置更新。点编辑维护实际进展。${actionLink('net-interface', '周报、月报与活动增量')}</div>
  </section>`;
}
