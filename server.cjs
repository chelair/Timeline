// 单机版入口。仅使用 Node.js 内置模块，运行时不下载任何资源。
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { openDatabase, failure } = require('./server/database.cjs');
const core = require('./tools/project-core.cjs');

const host = '127.0.0.1';
const localDir = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'),
  'PACK-Timeline'
);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown',
};
const allowed =
  /^\/(index\.html|js\/[\w-]+\.js|css\/[\w-]+\.css|assets\/[\w-]+\.svg|docs\/(project-review\.html|project-plan\.md|activity-api\.md|local-api\.md|agent-adaptation\.md))$/;

function servePage(url, res) {
  const file = url === '/' ? '/index.html' : url;
  if (!allowed.test(file)) throw failure(404, '未找到资源');
  const filename = path.join(__dirname, file);
  if (!fs.existsSync(filename)) throw failure(404, '未找到资源');
  let source = fs.readFileSync(filename, 'utf8');
  if (file === '/index.html')
    source = source.replace('<head>', '<head><meta name="pack-storage" content="sqlite">');
  const scripts = file === '/docs/project-review.html' ? "'unsafe-inline'" : "'self'";
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; script-src ${scripts}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`
  );
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] + '; charset=utf-8' });
  res.end(source);
}

async function readJSON(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw failure(415, '请发送 JSON');
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024 * 1024) throw failure(413, '单次导入不能超过 16 MB');
    parts.push(chunk);
  }
  return JSON.parse(
    Buffer.concat(parts)
      .toString('utf8')
      .replace(/^\uFEFF/, '')
  );
}

function apiRoutes(db) {
  // 每个项目只保留最近一次预览。确认时只接收预览号，不接受替换内容。
  const pending = new Map();
  return async function api(req, url) {
    const client = req.headers['x-pack-client'];
    const browser = client === 'browser' && req.headers['sec-fetch-site'] === 'same-origin';
    if (!browser && client !== 'agent') throw failure(403, '需要本机客户端标识');
    const method = req.method;
    if (url === '/api/projects' && method === 'GET') return db.list();
    const match =
      /^\/api\/projects\/([\w-]+)(?:\/(plan|catalog|preview|apply|history|revision|restore))?(?:\/(\d+))?$/.exec(
        url
      );
    if (!match || (match[3] && match[2] !== 'history')) throw failure(404, '接口不存在');
    const [, id, action, version] = match;
    if (!browser && !['plan', 'catalog', 'preview', 'apply'].includes(action))
      throw failure(403, '请使用项目配置或活动增量接口');
    if (method === 'GET') {
      if (!action) return db.read(id);
      if (action === 'revision') return { revision: db.revision(id) };
      if (action === 'history') return version ? db.read(id, Number(version)) : db.history(id);
      if (action === 'plan') return core.plan(db.read(id).project);
      if (action === 'catalog') return core.catalog(db.read(id).project);
    }
    if (method === 'PUT' && (!action || action === 'restore')) {
      const { project, revision, reason } = await readJSON(req);
      const saved = db.write(id, project, revision, action ? '导入项目备份' : reason || '保存项目', !!action);
      return { revision: saved.revision, planVersion: saved.project.network.planVersion };
    }
    if (method === 'POST' && action === 'preview') {
      const packet = await readJSON(req);
      const { revision, project } = db.read(id);
      const { changes, skipped } = core.preview(project, packet);
      const previewId = randomUUID();
      pending.set(id, { previewId, revision, packet });
      return { previewId, revision, changes, skipped };
    }
    if (method === 'POST' && action === 'apply') {
      const { previewId } = await readJSON(req);
      const prior = pending.get(id);
      if (!prior || prior.previewId !== previewId || db.revision(id) !== prior.revision)
        throw failure(409, '预览已失效，项目未修改。请重新预览。');
      const { packet, revision } = prior;
      const result = core.preview(db.read(id).project, packet);
      const count = result.changes.length;
      const saved = count
        ? db.write(id, result.project, revision, `本机接口 · ${packet.documentId} · ${count} 项`)
        : { revision };
      pending.delete(id);
      return { revision: saved.revision, applied: count, skipped: result.skipped };
    }
    throw failure(405, '接口不支持此操作');
  };
}

function createServer(file) {
  const db = openDatabase(file);
  const api = apiRoutes(db);
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      const authority = host + ':' + server.address().port;
      const { origin } = req.headers;
      if (req.headers.host !== authority || (origin && origin !== 'http://' + authority))
        throw failure(403, '仅允许本机同源访问');
      const url = req.url.split('?')[0];
      if (url.startsWith('/api/')) {
        if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
          throw failure(403, '不接受跨站访问');
        res.end(JSON.stringify(await api(req, url)));
      } else if (req.method === 'GET') servePage(url, res);
      else throw failure(405, '不支持此操作');
    } catch (error) {
      const internal = error.code?.startsWith('ERR_SQLITE');
      res.statusCode = internal ? 500 : error.status || 400;
      res.end(JSON.stringify({ error: internal ? '数据库读写失败，请检查磁盘和文件权限。' : error.message }));
    }
  });
  server.on('close', db.close);
  return server;
}

if (require.main === module) {
  fs.mkdirSync(localDir, { recursive: true });
  const file = path.join(localDir, 'projects.sqlite');
  const server = createServer(file);
  const port = 17863;
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? '端口已占用。若已启动开发台，请使用原来的窗口。' : e.message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    const url = `http://${host}:${port}/`;
    console.log('PACK 开发台已启动  ' + url + '\n本机数据库  ' + file + '\n请保留此窗口，按 Ctrl+C 结束服务。');
    if (process.argv.includes('--open') && process.platform === 'win32')
      execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true });
  });
}
module.exports = { createServer };
