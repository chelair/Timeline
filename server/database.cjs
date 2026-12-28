const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');
const core = require('../tools/project-core.cjs');

function failure(status, message) {
  return Object.assign(Error(message), { status });
}

// 保留完整项目快照，沿用 v1 备份结构。revision 覆盖所有修改，独立于计划的 baseVersion。
function openDatabase(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT NOT NULL, revision INTEGER NOT NULL, savedAt TEXT NOT NULL,
      reason TEXT NOT NULL, payload TEXT NOT NULL,
      PRIMARY KEY (id,revision)
    );
  `);
  const latest = db.prepare('SELECT revision,payload FROM versions WHERE id=? ORDER BY revision DESC LIMIT 1');
  const one = db.prepare('SELECT revision,payload FROM versions WHERE id=? AND revision=?');
  const list = db.prepare(`
    SELECT id,revision,json_extract(payload,'$.project.name') AS name,
      json_extract(payload,'$.project.demo') AS demo,json_array_length(payload,'$.activities') AS count
    FROM versions WHERE (id,revision) IN (SELECT id,max(revision) FROM versions GROUP BY id)
    ORDER BY savedAt DESC
  `);
  const history = db.prepare('SELECT revision,savedAt,reason FROM versions WHERE id=? ORDER BY revision DESC');
  const insert = db.prepare('INSERT INTO versions VALUES (?,?,?,?,?)');
  const trim = db.prepare('DELETE FROM versions WHERE id=? AND revision<=?');
  const current = db.prepare('SELECT max(revision) AS revision FROM versions WHERE id=?');

  function read(id, revision) {
    const row = revision === undefined ? latest.get(id) : one.get(id, revision);
    if (!row) throw failure(404, '未找到项目或所选版本');
    return { revision: row.revision, project: JSON.parse(row.payload) };
  }

  function write(id, project, expected, reason, restore = false) {
    if (project?.network?.projectId !== id) throw failure(400, '项目 ID 不匹配');
    core.validate(project);
    core.reconcile(project);
    db.exec('BEGIN IMMEDIATE');
    try {
      const previous = latest.get(id);
      if ((previous?.revision ?? 0) !== expected)
        throw failure(409, '项目已在其他页面或本机接口更新，未覆盖新版本。');
      if (previous) {
        const old = JSON.parse(previous.payload);
        if (!restore) {
          const initial = project.network.initial.slice(0, old.network.initial.length);
          if (JSON.stringify(initial) !== JSON.stringify(old.network.initial))
            throw failure(400, '初始关系不可改写');
        }
        if (
          restore ||
          (old.network.planVersion === project.network.planVersion &&
            core.signature(old) !== core.signature(project))
        )
          project.network.planVersion = randomUUID();
      }
      const revision = expected + 1;
      insert.run(id, revision, new Date().toISOString(), reason, JSON.stringify(project));
      trim.run(id, revision - 30);
      db.exec('COMMIT');
      return { revision, project };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  if (!db.prepare('SELECT 1 FROM versions LIMIT 1').get()) {
    const demo = core.demo();
    write(demo.network.projectId, demo, 0, '示例项目');
  }
  return {
    read,
    write,
    list: () => list.all(),
    history: (id) => history.all(id),
    revision: (id) => current.get(id).revision,
    close: () => db.close(),
  };
}
module.exports = { openDatabase, failure };
