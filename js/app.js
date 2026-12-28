const root = document.getElementById('app');
const drawer = document.getElementById('drawer');
let data, model, savedPlan, revision;
const storageError = document.getElementById('storage-error');
let saving = false;
const ui = {
  page: location.hash.slice(1) || 'overview',
  filters: {},
  zoom: 'fit',
  scroll: null,
  mode: localStorage.getItem('pack.timeline.mode') || 'milestones',
};

function render() {
  if (['settings', 'gates'].includes(ui.page)) {
    ui.page = 'plan';
    ui.filters = { section: 'gates' };
  }
  if (!Object.hasOwn(pages, ui.page)) ui.page = 'overview';
  const views = { overview, timeline, alerts: alertsView, plan: planView };
  root.innerHTML = shell((views[ui.page] || domainView)());
  if (ui.page === 'timeline') {
    if (ui.mode === 'milestones') MilestoneView.bind();
    else if (ui.mode === 'board') Board.bind();
    else bindTimeline();
  }
}

function loadCurrent(entry) {
  if (data?.network.projectId !== entry.project.network.projectId) MilestoneView.reset();
  data = Store.managerView(entry.project);
  revision = entry.revision;
  localStorage.setItem(Store.active, data.network.projectId);
  savedPlan = ProjectPlan.signature(data);
  model = Engine.compute(data);
  Board.clear();
  pendingPacket = null;
}

async function save(message = '已保存') {
  model = Engine.reconcile(data);
  const plan = ProjectPlan.signature(data);
  if (plan !== savedPlan) data.network.planVersion = crypto.randomUUID();
  saving = root.inert = true;
  try {
    revision = await Workspace.write(data, revision, message);
  } catch (error) {
    storageError.innerHTML = `<h2 id="storage-title">本次修改未保存</h2>
      <p>${esc(error.message)}</p><p>可以先导出这次编辑的副本。重新加载会放弃本页尚未保存的修改。</p>
      <div class="inline">${button('export', '导出副本')}<button class="btn" id="reload">重新加载</button>
      ${error.status === 409 ? '' : '<button class="btn primary" id="retry">重试保存</button>'}</div>`;
    storageError.querySelector('#reload').onclick = () => {
      storageError.close();
      location.reload();
    };
    const retry = storageError.querySelector('#retry');
    if (retry)
      retry.onclick = () => {
        storageError.close();
        save(message);
      };
    storageError.showModal();
    return;
  } finally {
    saving = root.inert = false;
  }
  savedPlan = plan;
  render();
  if (message) notify(message);
}
storageError.oncancel = (event) => event.preventDefault();
window.addEventListener('beforeunload', (event) => {
  if (saving || storageError.open) event.preventDefault();
});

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

window.addEventListener('hashchange', () => {
  if (data) navigate(location.hash.slice(1));
});
function go(page, filters = {}) {
  if (page === 'plan' && filters.section === 'gates') page = 'gates';
  if (location.hash !== '#' + page) history.pushState(null, '', '#' + page);
  navigate(page, filters);
}

root.addEventListener('change', (event) => {
  const el = event.target;
  if (el.dataset.filter) {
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
  if (action.startsWith('ms-')) return MilestoneView.action(action, decodeURIComponent(id || ''));
  if (action.startsWith('net-')) return networkAction(action, id);
  if (action.startsWith('project-')) return projectAction(action, id).catch((error) => alert(error.message));
  switch (action) {
    case 'menu':
      document.body.classList.toggle(innerWidth > 900 ? 'compact' : 'menu-open');
      if (innerWidth > 900 && ui.page === 'timeline') render();
      break;
    case 'go':
      go(id);
      break;
    case 'assignments':
      go('plan', { section: 'roles' });
      break;
    case 'metric':
      go(id, { gate: model.current.id });
      break;
    case 'reset-filters':
      ui.filters = ui.filters.section ? { section: ui.filters.section } : {};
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
      if (confirm('另建一份全新的示例项目？已保存的项目会保留。'))
        switchProject(Dependencies.prepare(exampleProject(), '示例项目')).catch((error) => alert(error.message));
      break;
    default:
      editAction(action, id);
  }
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (form === drawer.querySelector('form')) {
    if (form.dataset.editor.startsWith('ms-')) return MilestoneView.submit(form);
    if (form.dataset.editor.startsWith('project-'))
      return submitProject(form).catch((error) => alert(error.message));
    submitDrawer(form);
  }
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
  try {
    const prev = (await Workspace.list()).find((p) => p.id === incoming.network.projectId);
    const question = prev
      ? '用备份替换相同 ID 的项目「' + prev.name + '」？请先备份需要保留的改动。'
      : '新增并打开备份项目「' + incoming.project.name + '」？';
    handoverDialog(incoming, { question, revision: prev?.revision || 0 });
  } catch (error) {
    alert(error.message);
  }
});

// 本机 Agent 或另一个标签页提交后自动更新。正在填写表单或拖动时留在原版本。
function idle() {
  return (
    data &&
    !document.hidden &&
    !drawer.open &&
    !storageError.open &&
    !saving &&
    !document.querySelector('#settings[data-editing],.board-scroll.moving,.board-scroll.connecting')
  );
}
root.addEventListener('input', (event) => {
  if (event.target.form?.id === 'settings') event.target.form.dataset.editing = '1';
});
async function refresh() {
  if (!idle()) return;
  if (Workspace.sqlite) {
    const previous = data,
      version = revision;
    try {
      const id = data.network.projectId;
      const latest = await Workspace.version(id);
      if (latest.revision !== version) {
        const entry = await Workspace.read(id);
        if (!idle() || data !== previous || revision !== version) return;
        loadCurrent(entry);
        render();
        notify('已同步本机数据库中的新版本');
        return;
      }
      root.querySelector('.save-state')?.classList.remove('disconnected');
    } catch {
      root.querySelector('.save-state')?.classList.add('disconnected');
    }
  }
  if (idle() && model.today !== Calendar.today()) {
    model = Engine.compute(data);
    render();
  }
}

Workspace.start()
  .then((entry) => {
    loadCurrent(entry);
    render();
    window.addEventListener('focus', refresh);
    setInterval(refresh, Workspace.sqlite ? 8000 : 60000);
  })
  .catch((error) => {
    root.innerHTML = `<main><h2>未能打开项目</h2><p>${esc(error.message)}</p><p>请检查存储位置后刷新页面。</p></main>`;
  });
