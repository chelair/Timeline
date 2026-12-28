const pages = {
  overview: ['项目总览', 'grid'],
  timeline: ['时间线地图', 'gantt'],
  alerts: ['预警中心', 'alert'],
  plan: ['项目配置', 'folder'],
  material: ['物料齐套', 'box'],
  batch: ['制造与试制', 'factory'],
  test: ['测试验证', 'flask'],
  doc: ['交付件', 'file'],
  issue: ['问题单', 'ticket'],
};
const lanes = {
  material: pages.material,
  batch: pages.batch,
  test: pages.test,
  doc: pages.doc,
  design: ['设计开发', 'pen'],
  manage: ['项目管理', 'folder'],
  partner: ['上下游协同', 'share'],
};
const icons = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  gantt: 'M3 3v18h18M7 4h8v3H7zM11 10h9v3h-9zM7 16h6v2H7z',
  alert: 'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3z M12 9v4m0 3v.4',
  box: 'm12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5v4',
  factory: 'M3 21V4h4l1 10 6-4v4l7-4v11zM7 17v1m5-1v1m5-1v1',
  flask: 'M8 3h8m-6 0v6l-6 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-9V3M7 14h10M11 17h.1',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6 M8 12h8m-8 4h6',
  ticket:
    'M4 5h16a1 1 0 0 1 1 1v4a2 2 0 1 0 0 4v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4a2 2 0 1 0 0-4V6a1 1 0 0 1 1-1z M14 5v2m0 4v2m0 4v2',
  settings:
    'M10 2h4l.8 2.7 2 .9 2.6-1.1 2 3.5-2 2 .2 2-.2 2 2 2-2 3.5-2.6-1.1-2 .9L14 22h-4l-.8-2.7-2-.9-2.6 1.1-2-3.5 2-2-.2-2 .2-2-2-2 2-3.5 2.6 1.1 2-.9z M15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0',
  bell: 'M18 9a6 6 0 1 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 20q2 2 4 0',
  calendar:
    'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  panel: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M9 4v16',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  check: 'm5 12 4 4L19 6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  drive: 'M3 13l3-9h12l3 9v7H3z M3 13h18m-14 3h.1m3 0h.1',
  clipboard: 'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 14l3 3 5-6',
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  share:
    'M9 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0 M21 5a3 3 0 1 0-6 0 3 3 0 1 0 6 0 M21 19a3 3 0 1 0-6 0 3 3 0 1 0 6 0 M9 11l6-5M9 13l6 5',
  pen: 'm3 21 1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20zM14 6l4 4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  reset: 'M3 4v6h6M4 9a9 9 0 1 1 0 7',
  list: 'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
  target: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0 M12 3V1m0 22v-2m9-9h2M1 12h2 M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
};
function icon(id, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[id]}"/></svg>`;
}
const esc = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const join = (items, fn) => items.map(fn).join('');
const md = (day) => (day ? day.slice(5).replace('-', '/') : '—');
const roleLabel = (role) => data.roles[role][0];
const secondOwners = (...names) =>
  [...new Set(names.join('、').split(/[、,，;；\n]/).map((s) => s.trim()).filter(Boolean))].join('、');
function person(role) {
  const [, primary, second, third] = data.roles[role];
  const others = secondOwners(second, third);
  return '责任人：' + (primary || '待分配') + (others ? '-【第二责任人：' + others + '】' : '');
}
function ownerTree(role) {
  const [, primary, second, third] = data.roles[role];
  const others = secondOwners(second, third);
  const title = '责任人：' + esc(primary || '待分配');
  if (!others) return title;
  return `<details class="owner-tree"><summary>${title}<small>第二责任人 · ${others.split('、').length}</small></summary>
    <span>第二责任人：${esc(others)}</span></details>`;
}
const ownerName = (role) => roleLabel(role) + ' · ' + person(role);
const requirement = (x) => x.required === '条件必选' ? '条件必选 · ' + (x.applicability || '待确认') : x.required || '必选';
function docTags(x) {
  const tags = [];
  if (x.key ?? x.tag === '关键') tags.push('关键');
  if (x.safety ?? x.tag === '安全') tags.push('安全');
  return tags.length ? tags : ['常规'];
}
const sourceActivities = (id) => data.activities.filter((a) => a.outputs?.includes(id));
const pointNames = (x) => ProjectPlan.points(x).join('、');
const domainName = (type, x) =>
  x.domain || data.roles[x.role]?.[4] || (type === 'activity' ? lanes[x.lane][0] : pages[type]?.[0] || '项目管理');
const responsibility = (row) => domainName(row.type, row.item) + ' · ' + ownerName(row.role);
const labels = (entries) => Object.fromEntries(Object.entries(entries).map(([key, x]) => [key, x[0]]));
const gateLabels = () => data.gates.map((g) => g.id);
const gateState = (g) => g.actual ? '实际 ' + g.actual : g.passed ? '已过点，日期待补' : '待过点';
const levelText = ['正常', '关注', '较高', '严重'];
const colors = ['green', 'yellow', 'orange', 'red'];
const badge = (text, color = 'gray') => `<span class="badge ${color}">${esc(text)}</span>`;
const riskBadge = (level) => badge(levelText[level], colors[level]);
const dot = (level) => `<i class="dot ${colors[level]}"></i>`;
const empty = (text) => `<div class="empty">${icon('clipboard', 26)}${esc(text)}</div>`;
const button = (action, content, style = 'btn') =>
  `<button type="button" class="${style}" data-action="${esc(action)}">${content}</button>`;
const actionLink = (action, text) => button(action, esc(text) + icon('right', 14), 'link');
const openRow = (row) => 'edit/' + row.key;
const rowLabel = (row) => (row.type === 'activity' ? lanes[row.item.lane][0] : pages[row.type]?.[0] || '过点');
function choices(list, selected) {
  const items = Array.isArray(list) ? list.map((x) => [x, x]) : Object.entries(list);
  return join(
    items,
    ([k, v]) => `<option value="${esc(k)}" ${k === String(selected) ? 'selected' : ''}>${esc(v)}</option>`
  );
}
function filter(key, label, list) {
  return `<select aria-label="${esc(label)}" data-filter="${key}">${choices({ '': label, ...(Array.isArray(list) ? Object.fromEntries(list.map((x) => [x, x])) : list) }, ui.filters[key] || '')}</select>`;
}
function toggle(key, label) {
  return `<label class="toggle"><input type="checkbox" data-filter="${key}" ${ui.filters[key] ? 'checked' : ''}>${label}</label>`;
}
function dueText(day) {
  const days = Calendar.days(model.today, day);
  return days < 0
    ? `<span class="red">逾期 ${-days} 天</span>`
    : days === 0
      ? '<span class="orange">今天</span>'
      : days === 1
        ? '明天'
        : md(day);
}
function panelTitle(title, action = '', glyph = '') {
  return `<div class="panel-title"><h2>${glyph ? icon(glyph, 19) : ''}${title}</h2>${action}</div>`;
}
function navItem(id) {
  const count = id === 'alerts' && model.open.length;
  return `<a href="#${id}" class="nav-item ${ui.page === id ? 'active' : ''}" title="${pages[id][0]}">${icon(pages[id][1], 19)}<span>${pages[id][0]}</span>${count ? `<b>${count}</b>` : ''}</a>`;
}
function shell(content) {
  const d = new Date(model.today + 'T12:00');
  return `<aside>
    <a class="brand" href="#overview"><img src="assets/mark.svg" alt=""><span>PACK 开发台</span></a>
    <nav><small>工作空间</small>${join(['overview', 'timeline', 'alerts', 'plan'], navItem)}
      <small>开发管理</small>${join(Engine.types, navItem)}</nav>
    <div class="sidebar-bottom">
      <div class="save-state" title="${Workspace.hint}">${icon('drive', 17)}<span>${Workspace.sqlite ? '本机数据库 · v' + revision : '本机浏览器存储'}</span>${dot(0)}</div>
    </div>
  </aside>
  <div class="shade" data-action="menu"></div>
  <div class="workspace">
    <header>
      ${button('menu', icon('panel', 20) + '<span class="sr">切换导航</span>', 'icon-btn')}
      <h1>${pages[ui.page][0]}</h1>
      <button type="button" class="switch-project" data-action="project-list" title="切换或新建项目">
        ${icon('folder', 16)}<span>${esc(data.project.name)}</span>${icon('down', 14)}</button>
      ${button('project-new', icon('plus', 16) + '<span>新建项目</span>', 'create-project')}
      <div class="today">${icon('calendar', 17)}${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 &nbsp;周${'日一二三四五六'[d.getDay()]}</div>
      ${button('go/alerts', icon('bell', 21) + (model.open.length ? '<i></i>' : '') + '<span class="sr">查看预警</span>', 'icon-btn bell')}
      <button class="role-box" data-action="assignments" title="当前为 PACK 整机经理视角，查看角色分工">
        <span class="avatar">${esc((data.roles.pack[1] || 'P').slice(0, 1))}</span>
        <span class="role-info"><b>${esc(data.roles.pack[1] || '待分配')}</b><small>PACK 整机经理</small></span>
        ${icon('right', 15)}
      </button>
    </header>
    <main>${content}</main>
  </div>`;
}
