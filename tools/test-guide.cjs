// node --test tools/test-guide.cjs。全部资料为虚构值，在临时目录和内存库运行。
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { crc32, deflateRawSync } = require('node:zlib');
const { execFileSync } = require('node:child_process');
const { parse, questions, roles, write, read } = require('./parse-guide.cjs');
const { adapt } = require('./guide-import.cjs');
const core = require('./project-core.cjs');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pack-guide-'));
const local = (name) => path.join(dir, name);
after(() => fs.rmSync(dir, { recursive: true, force: true }));

// 最小 ZIP，页签顺序和 sheet 文件名均与业务顺序不同。
function zip(entries) {
  const files = [], index = [];
  let offset = 0;
  for (const [name, xml] of Object.entries(entries)) {
    const body = deflateRawSync(Buffer.from(xml));
    const h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc32(xml), 14);
    h.writeUInt32LE(body.length, 18);
    h.writeUInt32LE(Buffer.byteLength(xml), 22);
    h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50);
    h.copy(c, 6, 4);
    c.writeUInt32LE(offset, 42);
    files.push(h, Buffer.from(name), body);
    index.push(c, Buffer.from(name));
    offset += h.length + name.length + body.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length / 3, 8);
  end.writeUInt16LE(files.length / 3, 10);
  end.writeUInt32LE(Buffer.concat(index).length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, ...index, end]);
}
const teams = ['产品管理代表', '制造代表', '采购代表', '供应代表', '装备SE', '服务代表'];
const track = ['DFLC', 'DFM', 'DFP', 'DFSC', 'DFT', 'DFS'].map((k) => k + '需求跟踪表');
function fixture(shift = 0, gaps = false) {
  const layout = require('./guide-layout.json');
  const header = (kind) => Object.values(layout[kind].columns).map((titles) => titles[0]);
  const row = (n, values) => {
    const order = shift ? values.toReversed() : values;
    const cells = order.map((value, i) => {
      const addr = String.fromCharCode(65 + i) + (n + shift);
      if (value === undefined) return '';
      if (value === '项目经理') return '<c r="' + addr + '" t="s"><v>0</v></c>';
      if (typeof value === 'number') return '<c r="' + addr + '" s="1"><v>' + value + '</v></c>';
      return '<c r="' + addr + '" t="inlineStr"><is><t>' + value + '</t></is></c>';
    });
    return '<row r="' + (n + shift) + '">' + cells.join('') + '</row>';
  };
  const a = [row(1, header('activities').slice(0, 16))], d = [row(1, header('deliverables'))], merges = [];
  const groups = { 7: [6, 4], 17: [3, 3], 20: [2, 3], 61: [2, 2], 64: [2, 2], 68: [6, 5],
    89: [2, 2], 93: [6, 4], 112: [6, 4] };
  const names = { 2: 'PACK开工会', 7: 'DFX基线需求接纳情况确认', 68: 'DFX需求达成情况自检', 89: '小批量产线试制' };
  for (let r = 2, i = 0; r <= 133; i++) {
    const [size, span] = groups[r] || [1, 0];
    const stage = r <= 4 ? 'TR1' : r <= 38 ? 'TR3' : r <= 55 ? 'TR4' : r <= 85 ? 'TR4A' : r <= 111 ? 'TR5' : 'TR6';
    for (let k = 0; k < span; k++) {
      const col = String.fromCharCode(shift ? 80 - k : 65 + k);
      merges.push(col + (r + shift) + ':' + col + (r + shift + size - 1));
    }
    for (let j = 0; j < size; j++) {
      const role = r === 7 ? teams[j] : r === 89 ? ['PACK整机经理', 'NPI'][j] :
        r === 68 ? 'PACK MDE' : roles[(i + ([17, 20, 93, 112].includes(r) ? j : 0)) % roles.length].label;
      const output = gaps
        ? (i < 6 ? track[i] : i < 59 ? '演练资料' + i : i < 95 ? '会议附件' + i : '/')
        : r === 7 ? track[j] : r === 2 ? '开工会纪要' : '演练资料' + i;
      const values = [stage, names[r] || '演练活动' + i, '设计 &amp; 验证', i < 91 ? '必选' : i < 102 ? '条件必选' : '可选',
        role, 'SE、测试经理，安全测试经理', '材料一；材料二', output, '组织一\n组织二（如涉及，需核对）',
        '资料流程', '标准', '操作', '模板', 45292, '目标路径', '换版说明'];
      a.push(row(r + j, values.map((v, k) => j && k < span ? undefined : v)));
    }
    r += size;
  }
  for (let i = 0; i < 84; i++) {
    const num = i < 69 ? i : i - 69 + 14;
    const name = num < 6 ? track[num] : '演练资料' + num;
    d.push(row(i + 2, ['设计', name, '过程类', i < 10 ? '条件必选' : '必选', '新建',
      i < 14 ? 'TR3，TR4,TR5' : i < 69 ? 'TR4A' : 'TR6', '内部公开', i % 2 ? '测试经理' : '安全测试经理',
      '中文', '目标库', i < 12 ? '关键交付件（请核对）' : '/', i < 6 || (i >= 12 && i < 25) ? '储能安全' : '', '换版说明']));
  }
  d.push(row(87, ['说明文字']), row(102, [0]));
  const xml = (rows, ranges) => '<worksheet><sheetData>' + rows.join('') + '</sheetData><mergeCells>' +
    ranges.map((ref) => '<mergeCell ref="' + ref + '"/>').join('') + '</mergeCells></worksheet>';
  const file = local('模拟' + shift + (gaps ? '有缺口' : '') + '.xlsx');
  fs.writeFileSync(file, zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="文控表" r:id="z"/><sheet name="PACK交付件清单" r:id="d"/><sheet name="PACK开发活动指导" r:id="a"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships>' + [['d', 'worksheets/sheet6'], ['a', 'worksheets/sheet2'],
      ['s', 'sharedStrings'], ['f', 'styles']].map(([id, name]) =>
      '<Relationship Id="' + id + '" Type="test/' + name + '" Target="' + name + '.xml"/>').join('') + '</Relationships>',
    'xl/sharedStrings.xml': '<sst><si><r><t>项目</t></r><r><t>经理</t></r></si></sst>',
    'xl/styles.xml': '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet2.xml': xml(a, merges),
    'xl/worksheets/sheet6.xml': xml(d, ['A87:L87']),
  }));
  return file;
}
const file = fixture(), ids = {}, guide = parse(file, ids);
const project = core.demo(), catalog = core.catalog(project), { projectId } = catalog;
const { activities, deliverables } = guide;
const a = activities.find((x) => x.lines[0].row === 7), b = activities[0], doc = deliverables[0];
const ref = '演练表!B2', start = '2026-06-01', due = '2026-06-03';
const header = { projectId, documentId: '演练', revision: '1', date: start };
const schedule = { ...header, activities: {
  [a.id]: { start, due, role: 'npi', ref, outputs: [{ text: track[0], id: doc.id, confirmed: true, ref }] },
  [b.id]: { start, due, ref },
}, deliverables: { [doc.id]: { due, ref } } };
const deps = { projectId, activities: { [a.id]: { deps: [b.id], confirmed: true, ref },
  [b.id]: { deps: [], confirmed: true, ref } } };
const { packet } = adapt(guide, catalog, schedule, deps);
function change(p, rows) {
  return core.preview(p, { ...header, format: 'pack-plan/1', baseVersion: core.plan(p).baseVersion, ...rows }).project;
}
test('动态表头、合并子行、角色、同名跨 TR、双标记及稳定 ID', () => {
  const s = guide.stats;
  assert.deepEqual(s.gates, { TR1: 3, TR3: 26, TR4: 17, TR4A: 23, TR5: 20, TR6: 17 });
  assert.deepEqual(s.required, { 必选: 91, 条件必选: 11, 可选: 4 });
  assert.deepEqual([s.activities, s.merged, s.multiOwner, s.ownerRoles], [106, 9, 6, 25]);
  assert.deepEqual([s.deliverables, s.uniqueNames, s.multiTR, s.docRequired.条件必选, s.key, s.safety, s.both],
    [84, 69, 14, 10, 12, 19, 6]);
  assert.deepEqual(guide.tables.deliverables.ignored, [87, 102]);
  assert.equal(guide.tables.activities.verticalMerges, 29);
  assert.deepEqual(a.outputTexts, track);
  assert.deepEqual(a.owners, ['product_rep', 'npi', 'supply', 'supply_rep', 'equip_se', 'service_rep']);
  assert.deepEqual(a.participants, ['test', 'sec_test_mgr']);
  assert.equal(a.lines[5].refs.name, 'PACK开发活动指导!B7:B12');
  assert.equal(a.lines[5].refs.outputs, 'PACK开发活动指导!H12');
  assert.equal(a.guideMeta.checklist, '2024-01-01');
  assert.equal(a.reviewOrgs.length, 2);
  assert.equal(b.description, '设计 & 验证');
  assert.deepEqual(activities.find((x) => x.name === '小批量产线试制').owners, ['pack', 'npi_owner']);
  assert(questions(guide).some((q) => q.label === 'SE'));
  assert.deepEqual(parse(fixture(3), ids).activities.map((x) => x.id), activities.map((x) => x.id));
  console.log('虚构工作簿', s);
});
test('独立虚构缺口样本的 36 个未匹配输出和 10 个缺席名称逐项可查', () => {
  const other = parse(fixture(2, true));
  const todo = questions(other);
  assert.equal(other.stats.unmatchedOutputs, 36);
  assert.equal(other.stats.absentNames, 10);
  assert.equal(todo.filter((q) => q.reason === '输出未匹配清单' && q.ref && q.confirmed === false).length, 36);
  assert.equal(todo.filter((q) => q.reason === '清单名称未出现在活动输出中' && q.ref).length, 10);
});
test('全量虚构排期和明确的空前置可通过共用预览，不添加同名输出关系', () => {
  const all = { ...header, activities: {}, deliverables: {} };
  const confirmed = { projectId, activities: {} };
  for (const x of activities) {
    all.activities[x.id] = { start, due, role: x.owners[0], ref };
    confirmed.activities[x.id] = { deps: [], confirmed: true, ref };
  }
  for (const d of deliverables) all.deliverables[d.id] = { due, ref };
  const result = adapt(guide, catalog, all, confirmed);
  assert.equal(result.packet.rows.length, 106);
  assert.equal(result.packet.deliverables.length, 84);
  assert(result.packet.rows.every((x) => !x.outputs.length));
  const p = core.preview(project, result.packet).project;
  assert.equal(core.preview(p, result.packet).changes.length, 0);
  assert.equal(core.preview(p, core.plan(p)).changes.length, 0);
});
test('缺排期、未确认、被阻塞的前置和未确认输出留在清单中', () => {
  assert.equal(adapt(guide, catalog).packet, null);
  assert.equal(adapt(guide, catalog, schedule).packet.rows.length, 0);
  const copy = structuredClone(deps);
  copy.activities[b.id].confirmed = false;
  assert.equal(adapt(guide, catalog, schedule, copy).packet.rows.length, 0);
  assert.equal(packet.rows.length, 2);
  assert(!('archive' in packet.deliverables[0]));
  assert.equal(packet.deliverables[0].required, '条件必选');
  assert.equal(packet.deliverables[0].targetArchive, '目标库');
  assert.deepEqual(packet.rows[1].outputs, [doc.id]);
  assert.equal(packet.rows[1].outputTexts.length, 6);
  assert(packet.roles.every((r) => !('person' in r)));
  const noLinks = structuredClone(schedule);
  delete noLinks.activities[a.id].outputs;
  assert.deepEqual(adapt(guide, catalog, noLinks, deps).packet.rows[1].outputs, []);
});
test('计划、增量和备份往返，保留人工改线，拒绝越权、旧版和循环', () => {
  const p = core.preview(project, packet).project;
  const plan = core.plan(p);
  assert.equal(core.preview(p, plan).changes.length, 0);
  assert.equal(plan.activities.find((r) => r.id === a.id).outputs[0], doc.id);
  const changed = change(p, { activities: [{ id: a.id, deps: ['kick'], ref }] });
  const replay = core.preview(changed, packet);
  assert.equal(replay.changes.length, 0);
  const restored = JSON.parse(JSON.stringify(replay.project));
  core.validate(restored);
  assert.deepEqual(restored.activities.find((r) => r.id === a.id).deps, ['kick']);
  assert.deepEqual(restored.network.initial.find((r) => r.id === a.id).deps, [b.id]);
  assert.throws(() => core.preview(changed, plan), /配置已变化/);
  assert.throws(() => change(p, { activities: [{ id: b.id, deps: [a.id], ref }] }), /循环/);
  assert.throws(() => change(p, { activities: [{ id: a.id, outputs: ['wrong'], ref }] }), /未知输出/);
  assert.throws(() => change(p, { activities: [{ id: a.id, participants: ['wrong'], ref }] }), /未知参与/);
  assert.throws(() => change(p, { deliverables: [{ id: doc.id, reviewPoints: ['TR3', 'TR3'], ref }] }), /评审点/);
  const patch = change(p, { activities: [{ id: a.id, guideMeta: { standards: '演练标准 B' }, ref }] });
  const meta = core.plan(patch).activities.find((r) => r.id === a.id).guideMeta;
  assert.equal(meta.standards, '演练标准 B');
  assert.equal(meta.sourceRef, a.ref);
  assert.notEqual(core.signature(patch), core.signature(p));
  const report = { ...header, format: packet.format, kind: 'weekly', rows: [{ id: a.id, summary: '摘要', ref }] };
  for (const field of ['deps', 'participants', 'guideMeta', 'review']) {
    assert.throws(() => core.preview(p, { ...report, rows: [...report.rows, { id: b.id, ref, [field]: [] }] }), /不允许/);
    assert(!p.network.reports[a.id]);
  }
  const week = core.preview(p, report).project;
  assert.throws(() => core.preview(week, { ...report, kind: 'monthly', date: '2026-05-28' }), /更新的报告/);
});
test('多评审点、上图与汇总去重，适用性和实际归档分开', () => {
  const p = core.preview(project, packet).project;
  const q = change(p, { activities: [{ id: a.id, required: '可选', ref }, { id: b.id, required: '条件必选', ref }],
    deliverables: [{ id: doc.id, start, deps: [], ref }] });
  const model = core.reconcile(q);
  assert(model.gates[0].conditions.some((r) => r.id === b.id));
  assert(!model.gates[1].entries.some((r) => r.id === a.id));
  const applicable = change(q, { deliverables: [{ id: doc.id, applicability: '适用', ref }] });
  const after = core.reconcile(applicable);
  for (const id of doc.reviewPoints) {
    assert.equal(model.gates.find((g) => g.id === id).conditions.filter((r) => r.id === doc.id).length, 1);
    const gate = after.gates.find((g) => g.id === id);
    const matches = gate.entries.flatMap((r) => r.children?.length ? r.children : [r]).filter((r) => r.id === doc.id);
    assert.equal(matches.length, 1);
  }
  const d = applicable.doc.find((r) => r.id === doc.id);
  assert.equal(d.archive, '');
  const check = (archive) => core.reconcile({ ...applicable, doc: [{ ...d, review: '已通过', archive },
    ...applicable.doc.filter((r) => r !== d)] }).objects.get('doc:' + doc.id).done;
  assert(!check(''));
  assert(check('实际库'));
});
test('命令行解析、候选和 check-activities 只读预检', () => {
  const run = (name, ...args) => execFileSync(process.execPath, [path.join(__dirname, name + '.cjs'), ...args], { encoding: 'utf8' });
  run('parse-guide', file, dir);
  for (const [name, obj] of Object.entries({ catalog, schedule, deps, project })) write(local(name + '.json'), obj);
  run('guide-import', local('guide.json'), local('catalog.json'));
  assert.equal(read(local('guide-candidate.json')), null);
  assert.equal(read(local('deps-template.json')).activities[a.id].deps, null);
  assert.equal(read(local('schedule-template.json')).activities[a.id].start, '');
  run('guide-import', ...['guide', 'catalog', 'schedule', 'deps'].map((s) => local(s + '.json')));
  const result = JSON.parse(run('check-activities', local('project.json'), local('guide-candidate.json')));
  assert.equal(result.changes.length, packet.roles.length + 3);
  assert.equal(read(local('project.json')).activities.length, project.activities.length);
});
test('01 可送测，02 待料，严重问题和长周期例外遵循原准入规则', () => {
  const m = core.reconcile(project);
  assert.equal(m.objects.get('test:t3').flow.sample, '可送测');
  assert.equal(m.objects.get('batch:pilot2').flow.ready, false);
  assert.equal(m.current.review.label, '禁止报备过点');
  const delayed = { ...project.test[5], riskClass: '长周期', riskDecision: '风险可控', filedOn: m.today, riskNote: '演练记录' };
  const preview = (extra) => core.reconcile({ ...project, activities: extra, issue: [], doc: [], material: [],
    batch: [], test: [delayed], handling: {} }).current.review;
  assert.equal(preview([]).label, 'GO WITH RISK 待决策');
  assert.equal(preview([{ ...packet.rows[1], gate: 'TR5', deps: [], required: '条件必选', progress: 0 }]).riskOnly, false);
});
test('内存库仅在确认提交后写入，重复提交返回 409', async () => {
  const server = require('../server.cjs').createServer(':memory:');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port + '/api/projects';
    const origin = new URL(base).origin;
    assert.equal((await fetch(origin + '/docs/agent-adaptation.md')).status, 200);
    assert.equal((await fetch(origin + '/tools/guide-roles.json')).status, 404);
    assert.equal((await fetch(base, { headers: { Origin: 'http://example.invalid', 'X-Pack-Client': 'agent' } })).status, 403);
    const call = (url, body) => fetch(base + url, { method: body ? 'POST' : 'GET',
      headers: { 'X-Pack-Client': 'agent', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const [initial] = await (await call('')).json();
    const url = '/' + initial.id;
    const preview = await (await call(url + '/preview', { ...packet, projectId: initial.id })).json();
    assert(preview.previewId, preview.error);
    assert.deepEqual((await (await call('')).json())[0], initial);
    const token = { previewId: preview.previewId };
    assert.equal((await call(url + '/apply', token)).status, 200);
    assert.equal((await call(url + '/apply', token)).status, 409);
    assert.equal((await (await call(url + '/plan')).json()).activities.find((r) => r.id === a.id).outputs[0], doc.id);
  } finally { server.close(); }
});

test('项目接手按 TR 顺序默认完成，保留明细和后续手动进度，报告不能设置接手状态', () => {
  const old = { ...project, gates: project.gates.map((g) => ({ ...g, actual: '' })) };
  const handover = { passedThrough: 'TR3', ref };
  const incoming = { ...packet, handover };
  const result = core.preview(old, incoming);
  const p = result.project;
  assert(!old.network.handover && !old.activities.some((x) => x.id === a.id));
  assert.match(result.changes[0].detail, /默认完成 2 项/);
  assert.equal(core.reconcile(p).next.id, 'TR4');
  assert(p.gates.every((g) => !g.actual));
  assert.equal(p.doc.at(-1).review, '待评审');
  assert.equal(p.doc.at(-1).archive, '');
  const report = { ...header, format: packet.format, kind: 'weekly', rows: [{ id: a.id, progress: 0, summary: '重开', ref }] };
  assert.throws(() => core.preview(p, { ...report, handover }), /不允许/);
  const revised = core.preview(p, report).project;
  const replay = core.preview(revised, incoming);
  assert.equal(replay.changes.length, 0);
  assert.equal(core.reconcile(replay.project).activity(a.id).percent, 0);
  const add = (gate) => ({ id: 'new_' + gate, name: '补充活动', gate, role: 'pm', lane: 'manage', start, due, deps: [], ref });
  const more = change(revised, { activities: ['TR1', 'TR3', 'TR4'].map(add) });
  const model = core.reconcile(more);
  assert(model.activity('new_TR1').done && model.activity('new_TR3').done && !model.activity('new_TR4').done);
  assert.equal(core.preview(more, core.plan(more)).changes.length, 0);
  assert.throws(() => change(more, { handover: { passedThrough: 'TR6', ref } }), /不符/);
  assert.throws(() => change(old, { handover: { passedThrough: 'unknown', ref } }), /接手记录/);
  const late = change(old, { handover: { passedThrough: 'TR5', ref } });
  assert.equal(core.reconcile(late).activity('handoff').percent, 60);
  assert(!core.reconcile(late).activity('sit').done);
  assert.equal(JSON.stringify(late.test), JSON.stringify(old.test));
});

test('多层时间轴和独立事件可导入及往返，拒绝成环、未知时间轴和伪造实际日期', () => {
  const tracks = [{ id: 'stress', parent: 'test:安全', name: '应力', ref },
    { id: 'heat', parent: 'stress', name: '高温', ref }];
  const event = { id: 'turn', name: '转阶段', track: 'heat', plan: due, ref };
  const p = change(project, { tracks, milestones: [event], activities: [{ id: 'sdv', milestoneTrack: 'heat', ref }] });
  assert.equal(core.plan(p).tracks.length, 2);
  assert.equal(core.plan(p).milestones.at(-1).track, 'heat');
  assert.equal(core.preview(p, core.plan(p)).changes.length, 0);
  assert.equal(JSON.stringify(p.network.initial), JSON.stringify(project.network.initial));
  assert.equal(JSON.stringify(p.activities.map((x) => x.deps)), JSON.stringify(project.activities.map((x) => x.deps)));
  assert.throws(() => change(p, { tracks: [{ id: 'stress', parent: 'heat', ref }] }), /下层时间轴/);
  assert.throws(() => change(p, { milestones: [{ ...event, track: 'missing' }] }), /未知时间轴/);
  assert.throws(() => change(p, { milestones: [{ ...event, actual: due }] }), /不允许/);
  assert.throws(() => change(p, { activities: [{ id: 'sdv', milestoneTrack: 'none', ref }] }), /未知时间轴/);
  core.validate(JSON.parse(JSON.stringify(p)));
});
