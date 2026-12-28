// 将已核实的部分转换为保守追加包。只读目录和本地核对文件，无服务调用。
const path = require('node:path');
const { roles, questions, read, write } = require('./parse-guide.cjs');
const lanes = require('./guide-lane-map.json');
const validDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const text = (s) => typeof s === 'string' && !!s.trim();
const validId = (s) => text(s) && /^[\w-]+$/.test(s) && !Object.hasOwn(Object.prototype, s);
const confirmed = (v) => v?.confirmed === true && text(v.ref);
const index = (rows) => new Map(rows.map((r) => [r.id, r]));

function adapt(guide, project, schedule = {}, dependencies = {}, laneMap = lanes) {
  if (guide.format !== 'pack-guide/1') throw Error('请提供 parse-guide 生成的 guide.json');
  if (project && !['pack-catalog/1', 'pack-plan/1'].includes(project.format)) throw Error('请提供当前项目目录或配置');
  const projectId = project?.projectId;
  for (const input of [schedule, dependencies]) {
    if (Object.keys(input).length && (!projectId || input.projectId !== projectId))
      throw Error('排期或前置清单与项目 ID 不匹配');
  }
  const { documentId, revision, date } = schedule;
  const pending = questions(guide);
  const ready = projectId && text(documentId) && text(revision) && validDay(date);
  if (!ready) pending.push({ reason: '请提供项目目录和排期文件中的资料编号、版本、有效日期' });
  const current = index(project?.activities || []), docs = index(project?.deliverables || []);
  const gates = new Set(project?.gates.map((g) => g.id));
  const labels = project?.format === 'pack-plan/1'
    ? Object.fromEntries(project.roles.map((r) => [r.id, r.label])) : project?.roles || {};
  const dictionary = index(roles);
  const candidates = new Map(), rows = new Map(), additions = new Map();
  const allDocs = [...docs.values()];
  const notify = (x, reason, extra) => pending.push({ id: x.id, ref: x.ref, reason, ...extra });
  function assignment(x, plan) {
    if (x.problems.length) return;
    if (!validId(x.id) || (project && !gates.has(x.gate))) {
      notify(x, '请核对 ID 与项目 TR');
      return;
    }
    const role = x.owners.length === 1 ? x.owners[0] : plan.role;
    if (!role || !x.owners.includes(role)) return;
    const participants = [...new Set([...x.owners, ...(x.participants || [])])].filter((id) => id !== role);
    for (const id of [role, ...participants]) {
      const entry = dictionary.get(id);
      const names = entry && [entry.label, ...entry.aliases];
      if (!entry || (labels[id] && !names.includes(labels[id])) ||
          (!labels[id] && Object.values(labels).some((title) => names.includes(title)))) {
        notify(x, '字典与项目角色不一致，请核实 ID', { roleId: id, label: labels[id] });
        return;
      }
    }
    return { role, participants };
  }
  for (const x of guide.deliverables) {
    const old = docs.get(x.id);
    if (old) {
      const points = old.reviewPoints || [old.gate];
      if (x.name !== old.name || points.length !== x.reviewPoints.length || !points.every((g) => x.reviewPoints.includes(g))) {
        notify(x, '已有交付件 ID 与指导书不一致');
        docs.delete(x.id);
      } else notify(x, '沿用已有交付件及实绩，定义变化请通过配置核对', { due: old.due });
      continue;
    }
    const plan = schedule.deliverables?.[x.id] || {};
    const owner = assignment(x, plan);
    if (!validDay(plan.due) || !text(plan.ref)) {
      notify(x, '缺少交付日期或排期依据');
      continue;
    }
    if (!owner || !ready) continue;
    if (x.reviewPoints.some((g) => !gates.has(g)) ||
        allDocs.some((d) => d.name === x.name && (d.reviewPoints || [d.gate]).some((g) => x.reviewPoints.includes(g)))) {
      notify(x, '评审点未知或同名评审点重叠');
      continue;
    }
    const { id, name, domain, required, method, reviewPoints, key, safety } = x;
    const gate = plan.gate || x.gate;
    if (!reviewPoints.includes(gate)) {
      notify(x, '主评审点须在原评审点内');
      continue;
    }
    const row = { id, name, gate, domain, role: owner.role, due: plan.due, required, method, reviewPoints,
      key, safety, tag: key ? '关键' : safety ? '安全' : '常规', ref: x.ref + ' · ' + plan.ref };
    for (const k of ['keyNote', 'safetyNote', 'targetArchive', 'docType', 'classification', 'language', 'c9x'])
      if (x[k]) row[k] = x[k];
    docs.set(id, row);
    additions.set(id, row);
    allDocs.push(row);
  }
  for (const x of guide.activities) {
    const old = current.get(x.id);
    const plan = schedule.activities?.[x.id] || {};
    const dep = dependencies.activities?.[x.id];
    const owner = assignment(x, plan);
    const lane = plan.lane || old?.lane || laneMap.names?.[x.name] || laneMap.categories?.[x.category] || laneMap.roles?.[owner?.role];
    if (!lane) notify(x, '泳道待核对，暂列项目管理', { lane: 'manage' });
    const dates = old || plan;
    const dated = validDay(dates.start) && validDay(dates.due) && dates.start <= dates.due && (!!old || text(plan.ref));
    const linked = confirmed(dep) && Array.isArray(dep.deps) && dep.deps.every(validId) &&
      !dep.deps.includes(x.id) && new Set(dep.deps).size === dep.deps.length;
    if (!dated) notify(x, '缺少有效排期或依据');
    if (!old && !linked) notify(x, '请明确直接前置，无前置也须确认并给出依据');
    if (old) {
      if (linked && old.initialDeps && (dep.deps.length !== old.initialDeps.length || dep.deps.some((v) => !old.initialDeps.includes(v)))) {
        notify(x, '指导书与初始前置冲突', { initial: old.initialDeps, proposed: dep.deps, evidence: dep.ref });
      } else notify(x, '已有活动仅沿用现状，补充字段请通过项目配置核对', { name: old.name, start: old.start, due: old.due });
      continue;
    }
    if (!ready || !owner || !dated || !linked) continue;
    if (!['material', 'batch', 'test', 'doc', 'design', 'manage', 'partner'].includes(lane || 'manage') ||
        project.activities.some((a) => a.name === x.name && a.gate === x.gate)) {
      notify(x, '泳道无效或已有同节点同名活动，请核对映射');
      continue;
    }
    const { id, name, gate, required, description, inputs, outputTexts, reviewOrgs, guideMeta } = x;
    const ref = [x.ref, plan.ref, dep.ref];
    const outputs = new Set(), mapped = [];
    for (const link of plan.outputs || []) {
      if (!link.confirmed && !link.id) continue;
      if (!confirmed(link) || !outputTexts.includes(link.text) || !docs.has(link.id)) {
        notify(x, '输出映射缺少原文、依据、确认或可引用的交付件', { link });
        continue;
      }
      outputs.add(link.id);
      mapped.push(link.text);
      ref.push(link.ref);
    }
    candidates.set(id, {
      row: { id, name, gate, ...owner, lane: lane || 'manage', start: plan.start, due: plan.due,
        deps: dep.deps, required, description, inputs, outputs: [...outputs], outputTexts, reviewOrgs, guideMeta,
        ref: ref.join(' · ') },
      mapped,
    });
  }
  // 任一前置尚未入包时，连同后继保留待确认，绝不截掉一条边以便提交。
  const visiting = new Set();
  function include(id) {
    if (current.has(id) || rows.has(id)) return true;
    const candidate = candidates.get(id);
    if (!candidate) return false;
    if (visiting.has(id)) throw Error('确认清单存在循环依赖 ' + id);
    visiting.add(id);
    const { row } = candidate;
    const missing = row.deps.filter((d) => !include(d));
    visiting.delete(id);
    if (missing.length) {
      notify(row, '前置尚未就绪或不在项目中', { missing });
      candidates.delete(id);
      return false;
    }
    rows.set(id, row);
    return true;
  }
  for (const id of candidates.keys()) include(id);
  const roleRows = new Map();
  for (const x of [...additions.values(), ...rows.values()]) {
    for (const id of [x.role, ...(x.participants || [])]) {
      if (!labels[id] && !roleRows.has(id)) roleRows.set(id, { id, label: dictionary.get(id).label, ref: x.ref });
    }
  }
  const packet = additions.size || rows.size ? {
    format: 'pack-activities/1', kind: 'guide', projectId, documentId, revision, date,
    ...(schedule.handover && { handover: schedule.handover }),
    roles: [...roleRows.values()], deliverables: [...additions.values()], rows: [...rows.values()],
  } : null;
  return { packet, pending: pending.filter((q) => {
    if (q.text && rows.has(q.id) && candidates.get(q.id).mapped.includes(q.text)) return false;
    if (q.choices && (rows.has(q.id) || additions.has(q.id))) return false;
    return true;
  }) };
}

// 人员只需填写有依据的行。模板不覆盖另存的确认文件，前置初值特意用 null。
function templates(guide, project) {
  const { projectId } = project;
  const current = index(project.activities), docs = index(project.deliverables);
  const schedule = { projectId, documentId: '', revision: '', date: '', activities: {}, deliverables: {} };
  const deps = { projectId, activities: {} };
  for (const { id, name, gate, owners, outputTexts } of guide.activities) {
    if (current.has(id) || !validId(id)) continue;
    schedule.activities[id] = { name, gate, start: '', due: '', ref: '', lane: '',
      ...(owners.length > 1 ? { owners, role: '' } : {}),
      outputs: outputTexts.map((text) => ({ text, id: '', confirmed: false, ref: '' })) };
    deps.activities[id] = { name, deps: null, confirmed: false, ref: '' };
  }
  for (const { id, name, reviewPoints, owners } of guide.deliverables) {
    if (docs.has(id) || !validId(id)) continue;
    schedule.deliverables[id] = { name, reviewPoints, due: '', ref: '', ...(owners.length > 1 ? { owners, role: '' } : {}) };
  }
  return { schedule, deps };
}

if (require.main === module) {
  try {
    const [file, catalog, schedule, deps, lanesFile] = process.argv.slice(2);
    if (!file) throw Error('用法：node tools/guide-import.cjs guide.json [catalog.json] [schedule.json] [deps.json] [泳道.json]');
    const dir = path.dirname(file);
    const guide = read(file), project = catalog && read(catalog);
    const { packet, pending } = adapt(guide, project,
      schedule && read(schedule), deps && read(deps), lanesFile && read(lanesFile));
    if (project && !schedule) {
      const forms = templates(guide, project);
      write(path.join(dir, 'schedule-template.json'), forms.schedule);
      write(path.join(dir, 'deps-template.json'), forms.deps);
    }
    write(path.join(dir, 'guide-candidate.json'), packet);
    write(path.join(dir, 'import-pending.json'), pending);
    console.log(packet ? '活动 ' + packet.rows.length + '，交付件 ' + packet.deliverables.length : '无可提交记录，候选文件为 null');
    console.log('待核对 ' + pending.length + ' 条');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
module.exports = { adapt };
