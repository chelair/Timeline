// 只生成本地核对材料，行列坐标仅作证据。项目字段及依赖由 guide-import 单独处理。
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { workbook } = require('./guide-xlsx.cjs');
const roles = require('./guide-roles.json');
const defaults = require('./guide-layout.json');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const unique = (xs) => [...new Set(xs.filter(Boolean))];
const clean = (s) => String(s ?? '').trim();
const norm = (s) => clean(s).normalize('NFKC').replace(/\s+/g, '').toLowerCase();
const empty = (s) => /^(?:[/／—-]|无|不涉及|N\/A)?$/i.test(clean(s));
const roleMap = new Map();
for (const entry of roles) {
  for (const label of [entry.label, ...entry.aliases]) {
    if (roleMap.has(label)) throw Error('角色字典别名重复 ' + label);
    roleMap.set(label, entry);
  }
}

// 保留括号内的条件和名称中的斜线，只有独立分隔符才拆分。
function split(s) {
  const tokens = [];
  let part = '', depth = 0;
  for (const ch of clean(s).replace(/[ \t]+[/／][ \t]+/g, '\n') + '\n') {
    if ('(（[【'.includes(ch)) depth++;
    if (')）]】'.includes(ch) && depth) depth--;
    if (!depth && /[、，,;；\r\n]/.test(ch)) {
      if (!empty(part)) tokens.push(part.trim());
      part = '';
    } else part += ch;
  }
  if (!empty(part)) tokens.push(part.trim());
  return unique(tokens);
}
const counts = (list, field) => Object.fromEntries(Object.entries(Object.groupBy(list, (x) => x[field] || '待确认'))
  .map(([key, rows]) => [key, rows.length]));

function table(sheet, layout, kind, pending) {
  const { name, rows, merges } = sheet;
  const isActivity = kind === 'activities';
  const lookup = new Map();
  for (const [key, titles] of Object.entries(layout.columns)) {
    for (const title of titles) lookup.set(norm(title), key);
  }
  const stage = isActivity ? 'gate' : 'reviewPoints';
  let header, columns;
  for (const [n, cells] of rows) {
    const map = {};
    for (const [col, value] of Object.entries(cells)) {
      const key = lookup.get(norm(value));
      if (!key) continue;
      if (map[key]) throw Error(name + ' 第 ' + n + ' 行有重复表头 ' + value);
      map[key] = col;
    }
    if (map.name && map[stage]) {
      header = n;
      columns = map;
      break;
    }
  }
  if (!header) throw Error(name + ' 缺少名称或阶段表头，请核对布局');
  const missing = Object.keys(layout.columns).filter((k) => !columns[k] && k !== 'category');
  if (missing.length) pending.push({ ref: name + '!' + header, reason: '未识别列，请核对布局', fields: missing });
  const extra = Object.keys(rows.get(header)).filter((col) => !Object.values(columns).includes(col));
  for (const col of extra) pending.push({ ref: name + '!' + col + header, reason: '新列只保留原文', title: rows.get(header)[col] });
  const anchors = new Map();
  for (const m of merges) {
    if (m.top <= header || !rows.has(m.top)) continue;
    for (let n = m.top; n <= m.bottom; n++) {
      anchors.set(m.col + n, m);
      if (!rows.has(n)) rows.set(n, {});
    }
  }
  const groups = new Map(), ignored = [];
  for (const n of [...rows.keys()].sort((a, b) => a - b)) {
    if (n <= header) continue;
    const raw = {}, refs = {}, other = {};
    for (const col of extra) {
      const m = anchors.get(col + n);
      const value = rows.get(m?.top ?? n)[col];
      if (value !== undefined) other[name + '!' + (m?.ref || col + n)] = value;
    }
    for (const [key, col] of Object.entries(columns)) {
      const m = anchors.get(col + n);
      raw[key] = rows.get(m?.top ?? n)[col] ?? '';
      refs[key] = name + '!' + (m?.ref || col + n);
    }
    const note = sheet.horizontal.has(n) && empty(raw[stage]) && empty(raw.owner);
    if (note || empty(raw.name) || clean(raw.name) === '0' || norm(raw.name) === norm(rows.get(header)[columns.name])) {
      ignored.push(n);
      if (!empty(raw[stage]) || !empty(raw.owner))
        pending.push({ ref: refs.name, reason: '缺名称或重复表头，未导入', raw });
      continue;
    }
    const group = isActivity ? anchors.get(columns.name + n)?.top ?? n : n;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ row: n, raw, refs, ...(extra.length ? { other } : {}) });
  }
  return { sheet: name, header, columns, ignored, verticalMerges: merges.length, groups: [...groups.values()] };
}

function parse(file, ids = {}, layout = defaults) {
  const sheet = workbook(file);
  const pending = [], tables = {};
  function records(kind) {
    const activity = kind === 'activities';
    const { groups, ...info } = table(sheet(layout[kind].sheets), layout[kind], kind, pending);
    tables[kind] = info;
    const registry = ids[kind] ??= {};
    const list = groups.map((lines) => {
      const { raw, refs } = lines[0];
      const many = (k) => unique(lines.flatMap((line) => split(line.raw[k])));
      const text = (k) => unique(lines.map((line) => clean(line.raw[k]))).join('\n');
      const name = clean(raw.name), required = clean(raw.required);
      const reviewPoints = many(activity ? 'gate' : 'reviewPoints');
      const gate = reviewPoints[0];
      const key = [...reviewPoints].sort().join(',') + '|' + name;
      const prefix = activity ? (/^TR\w+$/.test(gate) ? gate : 'ACT') : 'DOC';
      const id = registry[key] ??= prefix + '_' + createHash('sha256').update(key).digest('hex').slice(0, 12);
      const cols = Object.values(info.columns).sort((a, b) => a.length - b.length || a.localeCompare(b));
      const ref = info.sheet + '!' + cols[0] + lines[0].row + ':' + cols.at(-1) + lines.at(-1).row;
      const x = { id, name, gate, required, ref, lines, problems: [] };
      const problem = (reason, at = ref) => {
        x.problems.push(reason);
        pending.push({ id, ref: at, reason });
      };
      if (!reviewPoints.length || reviewPoints.some((p) => !/^TR[\dA-Z]+$/.test(p)) ||
          (activity && (reviewPoints.length !== 1 || lines.some((l) => !clean(l.raw.gate)))))
        problem('阶段或评审点不明确', refs[activity ? 'gate' : 'reviewPoints']);
      if (!['必选', '条件必选', '可选'].includes(required) || lines.some((l) => clean(l.raw.required) !== required))
        problem('必选性缺失或子项不一致', refs.required || ref);
      function mapped(k) {
        const result = [];
        for (const line of lines) {
          for (const label of split(line.raw[k])) {
            const role = roleMap.get(label);
            if (!role || (k === 'owner' && !role.owner)) {
              pending.push({ id, ref: line.refs[k], reason: k === 'owner' ? '未知主责角色' : '未知参与角色', label });
              if (k === 'owner') x.problems.push('未知主责角色');
            } else result.push(role.id);
          }
        }
        return unique(result);
      }
      x.owners = mapped('owner');
      if (!x.owners.length || lines.some((l) => empty(l.raw.owner))) problem('主责角色缺失', refs.owner || ref);
      if (activity) {
        x.participants = mapped('participants');
        x.description = text('description');
        x.inputs = many('inputs');
        x.outputTexts = many('outputs');
        x.reviewOrgs = many('reviewOrgs');
        x.category = text('category');
        x.guideMeta = { sourceRef: ref };
        for (const k of ['process', 'standards', 'operationGuide', 'template', 'checklist', 'targetArchive', 'c9x'])
          if (text(k)) x.guideMeta[k] = text(k);
      } else {
        x.reviewPoints = reviewPoints;
        for (const k of ['domain', 'method', 'docType', 'classification', 'language', 'targetArchive', 'c9x', 'keyNote', 'safetyNote'])
          if (text(k)) x[k] = text(k);
        if (!x.domain || !['新建', '复用'].includes(x.method)) problem('请核对领域或处理方式');
        for (const [k, label] of [['key', '关键交付件'], ['safety', '储能安全']]) {
          const v = x[k + 'Note'];
          if (!refs[k + 'Note']) problem('缺少标记列 ' + label);
          else if (empty(v) || v === '否') x[k] = false;
          else if (v === '是' || v === label || v.startsWith(label + '（') || v.startsWith(label + '(')) x[k] = true;
          else problem('标记含义待确认 ' + v, refs[k + 'Note']);
        }
      }
      return x;
    });
    for (const group of Object.values(Object.groupBy(list, (x) => x.id))) {
      if (group.length < 2) continue;
      for (const x of group) {
        x.problems.push('重复 ID');
        pending.push({ id: x.id, ref: x.ref, reason: '同一身份对应多条记录，请核对映射' });
      }
    }
    return list;
  }
  const activities = records('activities'), deliverables = records('deliverables');
  const outputs = unique(activities.flatMap((x) => x.outputTexts));
  const names = unique(deliverables.map((d) => d.name));
  const stats = {
    activities: activities.length, gates: counts(activities, 'gate'), required: counts(activities, 'required'),
    ownerRoles: unique(activities.flatMap((x) => x.owners)).length,
    merged: activities.filter((x) => x.lines.length > 1).length,
    multiOwner: activities.filter((x) => x.owners.length > 1).length,
    deliverables: deliverables.length, uniqueNames: names.length, docRequired: counts(deliverables, 'required'),
    multiTR: deliverables.filter((d) => d.reviewPoints.length > 1).length,
    key: deliverables.filter((d) => d.key).length, safety: deliverables.filter((d) => d.safety).length,
    both: deliverables.filter((d) => d.key && d.safety).length,
    unmatchedOutputs: outputs.filter((v) => !names.includes(v)).length,
    absentNames: names.filter((v) => !outputs.includes(v)).length,
  };
  return { format: 'pack-guide/1', tables, stats, activities, deliverables, pending };
}

function questions(guide) {
  const pending = [...guide.pending];
  const { activities, deliverables } = guide;
  for (const x of [...activities, ...deliverables]) {
    if (x.owners.length > 1) pending.push({ id: x.id, ref: x.ref, reason: '请指定主责', choices: x.owners });
    if (x.required === '条件必选') pending.push({ id: x.id, ref: x.ref, reason: '请确认项目适用性' });
    if (x.reviewPoints && (x.reviewPoints.length > 1 || deliverables.some((d) => d !== x && d.name === x.name)))
      pending.push({ id: x.id, ref: x.ref, reason: '核对同名分行和跨 TR 共享记录', points: x.reviewPoints });
  }
  for (const x of activities) {
    for (const text of x.outputTexts) {
      const matches = deliverables.filter((d) => d.name === text);
      pending.push({ id: x.id, ref: unique(x.lines.filter((l) => split(l.raw.outputs).includes(text)).map((l) => l.refs.outputs)).join('、'),
        reason: matches.length ? '同名输出待确认' : '输出未匹配清单', text, confirmed: false,
        candidates: matches.map(({ id, ref }) => ({ id, ref })) });
    }
  }
  for (const d of deliverables) {
    if (!activities.some((x) => x.outputTexts.includes(d.name)))
      pending.push({ id: d.id, ref: d.ref, reason: '清单名称未出现在活动输出中', name: d.name });
  }
  return pending;
}
if (require.main === module) {
  try {
    const [file, dir, config] = process.argv.slice(2);
    if (!file || !dir) throw Error('用法：node tools/parse-guide.cjs 指导书.xlsx 输出目录 [布局.json]');
    const map = path.join(dir, 'guide-ids.json');
    const ids = fs.existsSync(map) ? read(map) : {};
    const guide = parse(file, ids, config ? read(config) : defaults);
    fs.mkdirSync(dir, { recursive: true });
    write(map, ids);
    write(path.join(dir, 'guide.json'), guide);
    write(path.join(dir, 'guide-pending.json'), questions(guide));
    console.log(JSON.stringify(guide.stats, null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
module.exports = { parse, questions, roles, read, write };
