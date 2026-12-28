// 仅由随附的本机服务启用 SQLite。直接打开 index.html 仍使用原浏览器存储。
const Workspace = (() => {
  const sqlite =
    location.hostname === '127.0.0.1' && !!document.querySelector('meta[name="pack-storage"][content="sqlite"]');
  const hint = sqlite
    ? '数据保存在本机 SQLite。旧版项目请在原 index.html 中导出完整备份，再在这里导入。'
    : '当前使用浏览器存储。移动文件或清理缓存前请逐个导出。双击 start.bat 可启用本机数据库。';
  async function request(path = '', body) {
    const headers = { 'X-Pack-Client': 'browser' };
    const options = { headers, redirect: 'error' };
    if (body) {
      headers['Content-Type'] = 'application/json';
      options.method = 'PUT';
      options.body = JSON.stringify(body);
    }
    const response = await fetch('/api/projects' + path, options).catch(() => {
      throw Error('未连接到本机服务。请确认 start.bat 启动的窗口仍在运行。');
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(Error(result.error), { status: response.status });
    return result;
  }
  const list = () => (sqlite ? request() : Store.list());
  const read = (id) => (sqlite ? request('/' + id) : { project: Store.read(id), revision: 0 });
  async function start() {
    if (!sqlite) {
      const project = Store.read();
      Store.activate(project);
      return { project, revision: 0 };
    }
    const all = await list();
    const active = localStorage.getItem(Store.active);
    return read(all.some((p) => p.id === active) ? active : all[0].id);
  }
  async function write(project, revision, reason, restore = false) {
    if (!sqlite) {
      Store.write(project);
      return 0;
    }
    const path = '/' + project.network.projectId + (restore ? '/restore' : '');
    const result = await request(path, { project, revision, reason });
    if (result.planVersion) project.network.planVersion = result.planVersion;
    return result.revision;
  }
  return {
    sqlite,
    hint,
    list,
    read,
    start,
    write,
    version: (id) => request('/' + id + '/revision'),
    history: (id) => request('/' + id + '/history'),
    snapshot: (id, rev) => request('/' + id + '/history/' + rev),
  };
})();
