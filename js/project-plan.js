// 可往返的项目计划。白名单同时用于导出和写入，实绩、初始图和位置均不在其中。
const ProjectPlan = (() => {
  const format = 'pack-plan/1';
  const common = 'name gate role due baseline acceptance reviewOrg domain';
  const guideFields = {
    activities: 'required applicability participants description inputs outputs outputTexts reviewOrgs guideMeta milestoneTrack',
    deliverables: 'applicability reviewPoints key safety keyNote safetyNote targetArchive docType classification language c9x',
  };
  const metaLabels = {
    process: '流程', standards: '规范 / 标准', operationGuide: '操作指导', template: '模板',
    checklist: '检查表', targetArchive: '目标归档位置', c9x: '适用说明', sourceRef: '原文位置',
  };
  const fields = {
    roles: 'label domain person second third',
    gates: 'name plan diTarget',
    tracks: 'name parent',
    milestones: 'name track plan role description',
    activities: common + ' lane start deps source process setupLine ' + guideFields.activities,
    batches: common + ' line purpose bom qty minYield',
    tests: common + ' phase category samples total riskClass orderId reportPlan reportDays',
    deliverables: common + ' required tag method start deps ' + guideFields.deliverables,
  };
  const tables = {
    activities: 'activities',
    batches: 'batch',
    tests: 'test',
    deliverables: 'doc',
    gates: 'gates',
    tracks: 'tracks',
    milestones: 'milestones',
  };
  const titles = {
    roles: '角色',
    gates: 'TR 过点',
    tracks: '时间轴',
    milestones: '里程碑事件',
    activities: '活动',
    batches: '生产任务',
    tests: '测试组',
    deliverables: '交付件',
  };
  const labelsByKey = {
    name: '名称',
    parent: '上层时间轴',
    track: '所属时间轴',
    milestoneTrack: '里程碑时间轴',
    label: '角色名',
    person: '责任人',
    gate: '节点',
    plan: '计划日期',
    role: '角色',
    start: '开始',
    due: '完成',
    deps: '前置',
    source: '汇总来源',
    process: '用途',
    setupLine: '调试产线',
    lane: '泳道',
    baseline: '基线',
    acceptance: '验收要求',
    reviewOrg: '评审组织',
    qty: '计划数量',
    minYield: '直通率目标 %',
    line: '产线',
    purpose: '生产用途',
    bom: 'BOM',
    phase: '阶段',
    category: '类别',
    samples: '样机数',
    total: '用例数',
    orderId: '样机来源',
    riskClass: '过点约束',
    reportPlan: '报告计划',
    domain: '领域',
    required: '必选性',
    applicability: '条件适用性',
    participants: '参与角色',
    description: '描述',
    inputs: '输入',
    outputs: '输出交付件 ID',
    outputTexts: '输出原文',
    reviewOrgs: '评审组织清单',
    guideMeta: '指导书',
    reviewPoints: '评审点',
    key: '关键',
    safety: '储能安全',
    keyNote: '关键标记原文',
    safetyNote: '安全标记原文',
    targetArchive: '目标归档位置',
    docType: '交付件类型',
    classification: '密级',
    language: '语言',
    c9x: '适用说明',
    tag: '属性',
    method: '方式',
    diTarget: 'DI 预警目标',
    second: '第二责任人',
    third: '第三责任人',
    reportDays: '报告周期',
  };
  const validId = (id) => typeof id === 'string' && /^[\w-]+$/.test(id) && !Object.hasOwn(Object.prototype, id);
  const text = (v) => typeof v === 'string' && !!v.trim();
  const day = (v) =>
    typeof v === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    Calendar.shift(v, 0) === v;
  function only(row, allowed) {
    for (const k of Object.keys(row)) if (!allowed.includes(k)) throw Error('配置不允许写入字段「' + k + '」');
  }
  function rows(p) {
    const result = {
      ...(p.network.handover && { handover: { ...p.network.handover } }),
      roles: Object.entries(p.roles).map(([id, [label, person, second = '', third = '', domain = '']]) => ({
        id,
        label,
        person,
        second,
        third,
        domain,
      })),
    };
    const linked = new Map(p.activities.filter((a) => a.docId).map((a) => [a.docId, a]));
    for (const [section, key] of Object.entries(tables)) {
      result[section] = (p[key] || [])
        .filter((x) => !x.docId)
        .map((x) => {
          const row = { id: x.id };
          for (const k of fields[section].split(' ')) if (x[k] !== undefined) row[k] = structuredClone(x[k]);
          const node = section === 'deliverables' && linked.get(x.id);
          if (node) Object.assign(row, { start: node.start, deps: [...node.deps] });
          return row;
        });
    }
    for (const g of result.gates) g.diTarget ??= 15;
    return result;
  }
  const version = (p) => p.network.planVersion || p.network.projectId;
  // 表单保存实绩时会补齐空的可选字段，等效默认值不应使已导出的配置失效。
  function signature(p) {
    return JSON.stringify(rows(p), (k, v) => {
      if (
        v === '' ||
        v === null ||
        (k === 'process' && v === 'regular') ||
        (['riskClass', 'purpose'].includes(k) && v === '待确认')
      )
        return undefined;
      return v;
    });
  }
  function exportPlan(p) {
    return {
      format,
      projectId: p.network.projectId,
      baseVersion: version(p),
      documentId: '',
      revision: '',
      date: Calendar.today(),
      ...rows(p),
    };
  }
  // 独立上图的交付件共用一组依赖。节点从交付件读取名称、责任人与验收进度。
  function syncDoc(p, doc, start, deps, origin) {
    let node = p.activities.find((a) => a.docId === doc.id);
    if (!node && !start && !deps) return;
    const { name, role, gate, due, baseline, reviewOrg, acceptance, domain } = doc;
    const meta = { name, role, gate, due, baseline, reviewOrg, acceptance, domain };
    if (!node) {
      const id = 'doc_' + doc.id;
      if (!day(start) || !Array.isArray(deps)) throw Error(doc.id + ' 上图需要 start 和已确认的 deps');
      if (p.network.initial.some((a) => a.id === id)) throw Error('交付件节点 ID 已占用 ' + id);
      node = { id, docId: doc.id, lane: 'doc', source: 'doc', notes: '', progress: 0, ...meta, start, deps };
      p.activities.push(node);
      Dependencies.record(p, node, origin);
    } else Object.assign(node, meta, { start: start ?? node.start, deps: deps ?? node.deps });
    if (node.start > node.due) throw Error(doc.id + ' 开始日期晚于交付日期');
  }
  const numeric = ['qty', 'samples', 'total', 'minYield', 'diTarget', 'reportDays'];
  const arrays = ['participants', 'inputs', 'outputs', 'outputTexts', 'reviewOrgs', 'reviewPoints'];
  const requiredValues = ['必选', '条件必选', '可选'];
  // 配置、指导书增量和备份使用同一份扩展字段约束。outputs 只保存已确认的交付件 ID。
  function validateGuide(section, row) {
    const bad = (k) => { throw Error(row.id + ' 请核对' + (labelsByKey[k] || k)); };
    if (row.required !== undefined && !requiredValues.includes(row.required)) bad('required');
    if (row.applicability !== undefined && !['待确认', '适用', '不适用'].includes(row.applicability)) bad('applicability');
    if (row.applicability !== undefined && row.required !== '条件必选') bad('applicability');
    for (const k of guideFields[section].split(' ')) {
      const v = row[k];
      if (v === undefined) continue;
      if (arrays.includes(k)) {
        if (!Array.isArray(v) || !v.every(text) || new Set(v).size !== v.length) bad(k);
        if (k === 'reviewPoints' && !v.includes(row.gate)) bad(k);
      } else if (k === 'guideMeta') {
        if (!v || typeof v !== 'object' || Array.isArray(v) || Object.values(v).some((x) => typeof x !== 'string'))
          bad(k);
        only(v, Object.keys(metaLabels));
      } else if (typeof v !== (['key', 'safety'].includes(k) ? 'boolean' : 'string')) bad(k);
    }
  }
  function guideDetail(section, row) {
    return guideFields[section].split(' ').filter((k) => row[k] !== undefined)
      .map((k) => labelsByKey[k] + ' ' + show(row[k])).join('\n');
  }
  function show(v) {
    if (Array.isArray(v)) return v.join('、') || '无';
    if (v && typeof v === 'object')
      return Object.entries(v).map(([k, s]) => metaLabels[k] + ' ' + s).join(' · ');
    if (typeof v === 'boolean') return v ? '是' : '否';
    return v == null || v === '' ? '未填' : String(v);
  }
  function validateRow(section, row) {
    const bad = (msg) => {
      throw Error(titles[section] + ' ' + row.id + ' · ' + msg);
    };
    for (const key of fields[section].split(' ')) {
      const value = row[key];
      if (value === undefined || guideFields[section]?.split(' ').includes(key)) continue;
      if (key === 'deps') {
        if (!Array.isArray(value) || value.some((id) => !validId(id))) bad('前置须使用活动 ID 数组');
      } else if (numeric.includes(key)) {
        if (value === null && ['minYield', 'reportDays'].includes(key)) continue;
        if (
          !Number.isFinite(value) ||
          value < 0 ||
          (!['minYield', 'diTarget'].includes(key) && !Number.isInteger(value)) ||
          (key === 'minYield' && value > 100)
        )
          bad('请核对数值 ' + key);
      } else if (typeof value !== 'string') bad('请填写文本 ' + key);
    }
    if (section === 'roles') {
      if (!text(row.label)) bad('缺少角色名');
      return;
    }
    if (!text(row.name)) bad('缺少名称');
    if (section === 'tracks' || section === 'milestones') return;
    if (section === 'gates') {
      if (!day(row.plan)) bad('计划日期无效');
      return;
    }
    if (!day(row.due) || !text(row.role) || !text(row.gate)) bad('请填写完成日、角色 ID 和节点');
    if (section === 'activities') {
      if (!day(row.start) || row.start > row.due || !Array.isArray(row.deps) || !Object.hasOwn(lanes, row.lane))
        bad('请核对起止日、泳道和直接前置');
      if (row.source !== undefined && !Engine.types.includes(row.source)) bad('汇总来源无效');
      if (row.process !== undefined && !['regular', 'setup'].includes(row.process)) bad('活动用途无效');
      if (row.process === 'setup' && row.source) bad('调试应使用独立活动');
    }
    if (section === 'deliverables') {
      if (
        !text(row.domain) ||
        !requiredValues.includes(row.required) ||
        !['常规', '关键', '安全'].includes(row.tag) ||
        !['新建', '复用'].includes(row.method)
      )
        bad('请核对领域、必选性、属性和方式');
      if (row.start !== undefined && (!day(row.start) || row.start > row.due)) bad('请核对交付件开始日期');
    }
    if (
      section === 'batches' &&
      (!text(row.line) ||
        !(row.qty > 0) ||
        (row.purpose !== undefined && !['待确认', '试制', '量产', '打样'].includes(row.purpose)))
    )
      bad('请核对产线、计划数量和生产用途');
    if (section === 'tests') {
      if (!text(row.phase) || !text(row.category) || !(row.total > 0) || !(row.samples >= 0))
        bad('请核对阶段、类别、用例数与样机数');
      if (row.reportPlan && !day(row.reportPlan)) bad('报告日期无效');
      if (row.riskClass !== undefined && !['待确认', '高风险', '长周期', '常规'].includes(row.riskClass))
        bad('过点约束无效');
    }
  }
  const points = (x) => x.reviewPoints || [x.gate];
  function handoverIndex(p, h = p.network?.handover) {
    if (!h) return -1;
    only(h, ['passedThrough', 'ref']);
    const index = p.gates.findIndex((g) => g.id === h.passedThrough);
    if (index < 0 || !text(h.ref)) throw Error('接手记录须提供有效的已过节点和确认依据 ref');
    return index;
  }
  // 接手是一次性的初始化。已录入的进度、实际日期和明细不由接手记录生成。
  function setHandover(p, h, previous, changes = []) {
    const through = handoverIndex(p, h);
    const before = previous ? handoverIndex(previous) : -1;
    const prior = new Set(previous?.activities.map((a) => a.id));
    const covered = new Set(p.gates.slice(0, through + 1).map((g) => g.id));
    const earlier = new Set(p.gates.slice(0, before + 1).map((g) => g.id));
    if (h) p.network.handover = { ...h };
    else delete p.network.handover;
    const completed = [], restored = [];
    for (const a of p.activities) {
      if (a.inherited && !covered.has(a.gate)) {
        delete a.inherited;
        a.progress = 0;
        restored.push(a.name);
      }
      if (!covered.has(a.gate) || (prior.has(a.id) && earlier.has(a.gate))) continue;
      if (a.progress || a.docId || p.network.reports[a.id]?.progress !== undefined) continue;
      if (a.source && p[a.source].some((x) => Engine.atGate(x, a.gate))) continue;
      a.progress = 100;
      a.inherited = true;
      completed.push(a.name);
    }
    if (through !== before || completed.length || restored.length) {
      const detail = [
        h ? '已过 ' + h.passedThrough + ' 及此前节点，保留实际过点日期' : '清除接手标记，保留实际过点日期',
        completed.length && '默认完成 ' + completed.length + ' 项 · ' + completed.join('、'),
        restored.length && '撤销默认完成 ' + restored.length + ' 项 · ' + restored.join('、'),
      ].filter(Boolean).join('\n');
      changes.unshift({ id: 'handover', name: '项目接手', ref: h?.ref || '人工调整', detail });
    }
    return changes;
  }
  function importHandover(p, previous, packet, changes) {
    const h = packet.handover ?? previous.network.handover;
    if (packet.handover !== undefined) {
      if (!packet.handover) throw Error('请核对接手记录');
      handoverIndex(p, h);
      if (previous.network.handover && previous.network.handover.passedThrough !== h.passedThrough)
        throw Error('与已有接手记录不符，请先在 TR 过点计划核对');
    }
    if (h) setHandover(p, previous.network.handover || h, previous, changes);
  }
  function validateGuideLinks(p) {
    Milestones.tree(p);
    const names = new Map();
    for (const d of p.doc) {
      validateGuide('deliverables', d);
      for (const point of points(d)) {
        if (!p.gates.some((g) => g.id === point)) throw Error(d.id + ' 未知评审点 ' + point);
        const key = point + ':' + d.name;
        if (names.has(key) && (d.reviewPoints || names.get(key).reviewPoints))
          throw Error(point + ' 同名交付件评审点重叠，请核对 ' + d.id + ' 和 ' + names.get(key).id);
        names.set(key, d);
      }
    }
    for (const a of p.activities) {
      validateGuide('activities', a);
      for (const id of a.participants || [])
        if (!Object.hasOwn(p.roles, id)) throw Error(a.id + ' 未知参与角色 ' + id);
      for (const id of a.outputs || [])
        if (!p.doc.some((d) => d.id === id)) throw Error(a.id + ' 未知输出交付件 ' + id);
    }
  }
  function validateLinks(p) {
    handoverIndex(p);
    validateGuideLinks(p);
    for (const [i, g] of p.gates.entries())
      if (i && p.gates[i - 1].plan >= g.plan) throw Error(g.id + ' 里程碑日期必须依次递增');
    for (const x of [...p.activities, ...p.doc, ...p.batch, ...p.test]) {
      if (!Object.hasOwn(p.roles, x.role) || !p.gates.some((g) => g.id === x.gate))
        throw Error(x.id + ' 引用了未知的角色或里程碑');
    }
    for (const t of p.test) {
      if (t.total < t.passed + t.failed) throw Error(t.id + ' 的用例总数小于已有结果数');
      if (t.orderId && !p.batch.some((b) => b.id === t.orderId && t.gate === b.gate))
        throw Error(t.id + ' 须关联同一节点的生产任务');
    }
    for (const a of p.activities.filter((a) => a.docId)) {
      if (!p.doc.some((d) => d.id === a.docId && d.gate === a.gate) || a.source !== 'doc')
        throw Error(a.id + ' 交付件关联无效');
    }
    Dependencies.check(p.activities);
    Dependencies.check(p.network.initial);
  }
  function apply(p, section, row, origin) {
    const id = row.id;
    if (section === 'roles') {
      p.roles[id] = [row.label, row.person || '', row.second || '', row.third || '', row.domain || ''];
      (p.network.roleSources ??= {})[id] = origin;
      return;
    }
    const list = p[tables[section]] ??= [];
    const current = list.find((x) => x.id === id);
    if (section === 'gates' && !current) throw Error('未知的里程碑 ' + id);
    if (section === 'activities') {
      if (current?.docId) throw Error(id + ' 须从 deliverables 修改');
      if (current && current.source !== row.source) throw Error(id + ' 不能更换汇总来源');
      if (!current && p.network.initial.some((a) => a.id === id)) throw Error(id + ' 已删除，不能复用');
      if (
        row.source &&
        list.some((a) => a.id !== id && !a.docId && a.gate === row.gate && a.source === row.source)
      )
        throw Error(id + ' 对应节点已有该类汇总活动');
    }
    if (section === 'tests' && current && Workflow.retest(current) && row.riskClass !== '高风险')
      throw Error(id + ' 高风险项须先回归通过');
    if (
      ['activities', 'deliverables'].includes(section) &&
      list.some((x) => x.id !== id && x.gate === row.gate && x.name === row.name)
    )
      throw Error(id + ' 与同节点记录重名，请核对 ID');
    const defaults = {
      activities: { progress: 0 },
      deliverables: { review: '待评审', archive: '' },
      batches: { produced: 0, yieldRate: null, cert: '无', status: '待启动' },
      tests: { passed: 0, failed: 0, review: '待评审', report: '' },
    };
    const record = current || { notes: '', ...defaults[section] };
    if (row.required !== '条件必选') delete record.applicability;
    if (section === 'deliverables') {
      const { start, deps, ...attrs } = row;
      Object.assign(record, attrs);
      if (!current) record.origin = origin;
      syncDoc(p, record, start, deps, origin);
    } else Object.assign(record, row);
    if (!current) {
      list.push(record);
      if (section === 'activities') Dependencies.record(p, record, origin);
    }
  }
  function preview(project, packet) {
    const { projectId, baseVersion, documentId, revision, date } = packet;
    if (packet.format !== format || projectId !== project.network.projectId)
      throw Error('项目或配置格式不匹配，请重新导出当前项目配置');
    only(packet, ['format', 'projectId', 'baseVersion', 'documentId', 'revision', 'date', 'handover', ...Object.keys(fields)]);
    const original = rows(project);
    const p = structuredClone(project);
    const changes = [];
    let skipped = 0;
    for (const section of Object.keys(fields)) {
      if (packet[section] === undefined) continue;
      if (!Array.isArray(packet[section])) throw Error(section + ' 须为数组');
      const keys = fields[section].split(' ');
      const seen = new Set();
      for (const input of packet[section]) {
        only(input, ['id', 'ref', ...keys]);
        const { id, ref, ...patch } = input;
        if (!validId(id) || seen.has(id)) throw Error('无效或重复 ID ' + id);
        seen.add(id);
        const old = original[section].find((x) => x.id === id);
        const row = { ...old, ...structuredClone(patch), id };
        if (section === 'activities' && patch.guideMeta && old?.guideMeta && !Array.isArray(patch.guideMeta) &&
            typeof patch.guideMeta === 'object') row.guideMeta = { ...old.guideMeta, ...patch.guideMeta };
        if (row.required !== '条件必选' && patch.applicability === undefined) delete row.applicability;
        const diff = keys.filter((k) => JSON.stringify(old?.[k]) !== JSON.stringify(row[k]));
        if (old && !diff.length) {
          skipped++;
          continue;
        }
        if (baseVersion !== version(project)) throw Error('项目配置已变化，请重新导出后合并。人工调整未被覆盖。');
        if (!text(documentId) || !text(revision) || !day(date))
          throw Error('请填写资料编号 documentId、版本 revision 和有效日期 date');
        if (!text(ref)) throw Error(id + ' 需要在 ref 中填写资料位置或调整依据');
        validateRow(section, row);
        const origin = { kind: 'plan', documentId, revision, date, ref };
        apply(p, section, row, origin);
        (p.network.planSources ??= {})[section + ':' + id] = origin;
        changes.push({
          id,
          ref,
          name: titles[section] + ' · ' + (row.name || row.label || id),
          detail:
            (old ? '' : '新增 · ') +
            diff.map((k) => labelsByKey[k] + ' ' + (old ? show(old[k]) + ' → ' : '') + show(row[k])).join('\n'),
        });
      }
    }
    if (packet.handover && !project.network.handover) {
      if (baseVersion !== version(project)) throw Error('项目配置已变化，请重新导出后合并。');
      if (!text(documentId) || !text(revision) || !day(date)) throw Error('接手需填写资料编号、版本及有效日期');
    }
    importHandover(p, project, packet, changes);
    if (!changes.length && !skipped && !packet.handover) throw Error('没有可导入的配置项');
    validateLinks(p);
    if (changes.length) {
      p.network.lastPlan = { documentId, revision, date };
      p.network.planVersion = crypto.randomUUID();
    }
    return { project: p, changes, skipped };
  }
  return { format, rows, signature, export: exportPlan, preview, syncDoc, validateLinks, validateGuideLinks,
    guideFields, guideDetail, metaLabels, requiredValues, points, handoverIndex, setHandover, importHandover };
})();
