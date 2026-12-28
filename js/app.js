const root = document.getElementById('app');
const drawer = document.getElementById('drawer');
let data = Store.read();
let model = Engine.compute(data);
const ui = {
  page: location.hash.slice(1) || 'overview',
  filters: {},
  zoom: 'fit',
  scroll: null,
  board: localStorage.getItem('pack.timeline.mode') === 'board',
};

function render() {
  if (!Object.hasOwn(pages, ui.page)) ui.page = 'overview';
  const views = { overview, timeline, alerts: alertsView, settings: settingsView };
  root.innerHTML = shell((views[ui.page] || domainView)());
  if (ui.page === 'timeline') ui.board ? Board.bind() : bindTimeline();
}

function save(message = '已保存') {
  model = Engine.compute(data);
  for (const key of Object.keys(data.handling)) {
    const active = model.objects.get(key)?.alert;
    if (active) data.handling[key].status = active.status;
    else delete data.handling[key];
  }
  Store.write(data);
  render();
  if (message) notify(message);
}

let toastTimer;
function notify(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

function navigate(page, filters = {}) {
  drawer.close();
  document.body.classList.remove('menu-open');
  ui.page = page;
  ui.filters = filters;
  ui.scroll = null;
  window.scrollTo(0, 0);
  render();
}

window.addEventListener('hashchange', () => navigate(location.hash.slice(1)));
function go(page, filters = {}) {
  if (location.hash !== '#' + page) history.pushState(null, '', '#' + page);
  navigate(page, filters);
}

root.addEventListener('change', (event) => {
  const el = event.target;
  if (el.id === 'role') {
    data.role = el.value;
    ui.filters = {};
    save('已切换至' + roleLabel(data.role));
  } else if (el.dataset.filter) {
    ui.filters[el.dataset.filter] = el.type === 'checkbox' ? el.checked : el.value;
    render();
  }
});

document.addEventListener('click', (event) => {
  const link = event.target.closest('aside a');
  if (link && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    return go(link.hash.slice(1));
  }
  const el = event.target.closest('[data-action]');
  if (!el) return;
  const [action, id] = el.dataset.action.split('/');
  if (action.startsWith('net-')) return networkAction(action, id);
  switch (action) {
    case 'menu':
      document.body.classList.toggle(innerWidth > 900 ? 'compact' : 'menu-open');
      if (innerWidth > 900 && ui.page === 'timeline') render();
      break;
    case 'go':
      go(id);
      break;
    case 'metric':
      go(id, { gate: model.current.id });
      break;
    case 'reset-filters':
      ui.filters = {};
      render();
      break;
    case 'zoom':
      ui.zoom = id;
      ui.scroll = null;
      render();
      break;
    case 'today':
      focusToday();
      break;
    case 'export':
      Store.export(data);
      break;
    case 'import':
      document.getElementById('import-file').click();
      break;
    case 'reset':
      if (confirm('用新的示例项目覆盖本地数据？未导出的修改将丢失。')) {
        data = Dependencies.prepare(exampleProject(), '示例项目');
        Board.clear();
        ui.filters = {};
        save('已恢复示例项目');
      }
      break;
    default:
      editAction(action, id);
  }
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (form === drawer.querySelector('form')) submitDrawer(form);
  if (form.id === 'settings') saveSettings(form);
});
drawer.addEventListener('click', (event) => {
  if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) drawer.close();
});

document.getElementById('import-file').addEventListener('change', async (event) => {
  const input = event.target;
  const file = input.files[0];
  if (!file) return;
  input.value = '';
  let incoming;
  try {
    incoming = JSON.parse(await file.text());
    validateProject(incoming);
    Engine.compute(incoming);
  } catch (error) {
    alert('无法读取项目，请选择开发台导出的 v1 完整备份。\n' + error.message);
    return;
  }
  if (!confirm('导入「' + incoming.project.name + '」并覆盖本地项目？')) return;
  data = incoming;
  Board.clear();
  ui.filters = {};
  save('项目已导入');
});

function refreshCalendar() {
  if (model.today !== Calendar.today() && !drawer.open && ui.page !== 'settings') save('');
}
window.addEventListener('focus', refreshCalendar);
setInterval(refreshCalendar, 60000);

Store.write(data);
render();
