// 指导书与报告适配器的边界。只接受显式 ID，校验整批成功后返回副本，由界面确认提交。
const ActivityIO = (() => {
  const format = 'pack-activities/1';
  const kinds = { guide: '开发活动指导书', weekly: '周报', monthly: '月报' };
  const chapters = {
    overview: '项目整体',
    topRisks: 'TOP 风险',
    domains: '子领域详细进展',
    milestones: '里程碑时间线',
  };
  const text = (x) => typeof x === 'string' && !!x.trim();
  const date = (x) => /^\d{4}-\d\d-\d\d$/.test(x) && Number.isFinite(Date.parse(x)) && Calendar.shift(x, 0) === x;
  function only(obj, keys) {
    const unknown = Object.keys(obj).filter((k) => !keys.includes(k));
    if (unknown.length) throw Error('不允许的字段：' + unknown.join('、'));
  }
  function catalog(project) {
    const base = new Map(project.network.initial.map((a) => [a.id, a]));
    return {
      format: 'pack-catalog/1',
      projectId: project.network.projectId,
      ...(project.network.handover && { handover: { ...project.network.handover } }),
      name: project.project.name,
      gates: project.gates.map((g) => ({ id: g.id, name: g.name, plan: g.plan })),
      lanes: labels(lanes),
      roles: labels(project.roles),
      unassignedRoles: Object.keys(project.roles).filter((k) => !project.roles[k][1]),
      deliverables: project.doc.map(({ id, name, gate, role, due, reviewPoints }) => ({
        id, name, gate, role, due, reviewPoints: reviewPoints?.slice(),
      })),
      activities: project.activities.map((a) => ({
        id: a.id,
        name: a.name,
        gate: a.gate,
        role: a.role,
        participants: a.participants?.slice(),
        outputs: a.outputs?.slice(),
        lane: a.lane,
        milestoneTrack: a.milestoneTrack,
        start: a.start,
        due: a.due,
        source: a.source || null,
        process: a.process || 'regular',
        setupLine: a.process === 'setup' ? a.setupLine || '' : undefined,
        initialDeps: [...base.get(a.id).deps],
        deps: [...a.deps],
        initialName: base.get(a.id).name,
        origin: structuredClone(base.get(a.id).origin),
        reportDate: project.network.reports[a.id]?.date || null,
      })),
    };
  }
  // 同一份指导书可以先声明空缺角色，再补人名。已有分工与评审记录保持不变。
  function fillGuide(copy, packet, changes) {
    const { roles = [], deliverables = [], kind, documentId, revision, date: asOf } = packet;
    const origin = { kind, documentId, revision, date: asOf };
    for (const list of [roles, deliverables]) {
      if (!Array.isArray(list) || new Set(list.map((r) => r.id)).size !== list.length)
        throw Error('角色或交付件列表格式错误或 ID 重复');
      for (const r of list)
        if (!text(r.id) || !/^[\w-]+$/.test(r.id) || r.id === '__proto__' || !text(r.ref))
          throw Error('角色和交付件需要有效的 ID 和来源定位');
    }
    for (const r of roles) {
      only(r, ['id', 'label', 'person', 'ref']);
      const { id, label, person, ref } = r;
      if (!text(label) || (person !== undefined && !text(person))) throw Error(id + ' 角色名称或人员格式错误');
      if (Object.hasOwn(copy.roles, id)) {
        const [title, assigned] = copy.roles[id];
        if (title !== label || (person && assigned && person !== assigned))
          throw Error(id + ' 与现有角色或责任人冲突');
        if (!person || assigned === person) continue;
      }
      copy.roles[id] = [label, person || '', ...(copy.roles[id]?.slice(2) || [])];
      (copy.network.roleSources ??= {})[id] = { ...origin, ref };
      changes.push({ id, name: label, ref, detail: '责任人 · ' + (person || '待分配') });
    }
    for (const r of deliverables) {
      only(r, ['id', 'name', 'gate', 'role', 'domain', 'due', 'required', 'tag', 'method', 'ref',
        'reviewOrg', ...ProjectPlan.guideFields.deliverables.split(' ')]);
      const { ref, ...fields } = r;
      const { id, name, gate, role, domain, due, required, tag, method } = fields;
      if (
        !text(name) ||
        !text(domain) ||
        !date(due) ||
        !copy.gates.some((g) => g.id === gate) ||
        !Object.hasOwn(copy.roles, role) ||
        !ProjectPlan.requiredValues.includes(required) ||
        (fields.reviewOrg !== undefined && typeof fields.reviewOrg !== 'string') ||
        !['常规', '关键', '安全'].includes(tag) ||
        !['新建', '复用'].includes(method)
      )
        throw Error(id + ' 请核对交付件字段、日期与角色');
      const prev = copy.doc.find((x) => x.id === id || (x.name === name && x.gate === gate));
      if (prev) {
        if (Object.keys(fields).some((k) => JSON.stringify(prev[k]) !== JSON.stringify(fields[k])))
          throw Error(id + ' 与已有交付件冲突，请核对映射');
        continue;
      }
      copy.doc.push({ ...structuredClone(fields), origin: { ...origin, ref }, review: '待评审', archive: '', notes: '' });
      changes.push({
        id,
        name,
        ref,
        detail: [gate, domain, required, tag, method, copy.roles[role][0], due, fields.reviewOrg].filter(Boolean).join(' · ') +
          '\n' + ProjectPlan.guideDetail('deliverables', fields),
      });
    }
    return roles.length + deliverables.length;
  }
  function briefing(copy, packet, changes) {
    const { kind, sections, documentId, revision, date: asOf } = packet;
    if (sections === undefined) return 0;
    only(sections, Object.keys(chapters));
    const keys = Object.keys(chapters).filter((k) => Object.hasOwn(sections, k));
    if (!keys.length || keys.some((k) => !text(sections[k]))) throw Error('报告章节需要非空文本，缺失章节请省略');
    const reports = (copy.network.briefings ??= {});
    const prev = reports[kind];
    if (prev && prev.date >= asOf) {
      if (
        prev.date === asOf &&
        prev.documentId === documentId &&
        prev.revision === revision &&
        Object.keys(chapters).every((k) => prev.sections[k] === sections[k])
      )
        return 1;
      throw Error('已有同日或更新的' + kinds[kind] + '章节，请核对版本');
    }
    reports[kind] = { documentId, revision, date: asOf, sections: structuredClone(sections) };
    changes.push({
      id: kind,
      name: kinds[kind] + '章节',
      ref: documentId,
      detail: keys.map((k) => chapters[k] + ' · ' + sections[k]).join('\n'),
    });
    return 1;
  }
  function preview(project, packet) {
    if (packet.format === ProjectPlan.format) return ProjectPlan.preview(project, packet);
    const { kind, documentId, revision, date: asOf, rows } = packet;
    if (packet.format !== format || !Object.hasOwn(kinds, kind))
      throw Error('请选择指导书、周报或月报的活动增量 JSON');
    only(packet, [
      'format',
      'projectId',
      'kind',
      'documentId',
      'revision',
      'date',
      'rows',
      ...(kind === 'guide' ? ['roles', 'deliverables', 'handover'] : ['sections']),
    ]);
    if (packet.projectId !== project.network.projectId)
      throw Error('项目 ID 不匹配，请按当前项目的活动目录重新映射');
    if (!text(documentId) || !text(revision) || !date(asOf)) throw Error('请提供来源编号、版本和有效日期');
    if (!Array.isArray(rows)) throw Error('缺少活动列表 rows');
    const copy = structuredClone(project);
    const changes = [],
      seen = new Set();
    const extras = kind === 'guide' ? fillGuide(copy, packet, changes) : briefing(copy, packet, changes);
    if (!rows.length && !extras && !packet.handover) throw Error('缺少增量记录');
    for (const row of rows) {
      const { id, ref } = row;
      if (!text(id) || seen.has(id)) throw Error('缺少或重复的活动 ID：' + id);
      seen.add(id);
      if (!text(ref)) throw Error(id + ' 缺少来源定位 ref');
      const origin = { kind, documentId, revision, date: asOf, ref };
      const current = copy.activities.find((a) => a.id === id);
      if (kind === 'guide') {
        const { name, gate, lane, role, start, due, deps } = row;
        const base = copy.network.initial.find((a) => a.id === id);
        if (!text(name) || !Array.isArray(deps)) throw Error(id + ' 请明确名称和前置列表，未知前置不可猜测');
        const extra = ['reviewOrg', 'domain', ...ProjectPlan.guideFields.activities.split(' ')];
        only(row, ['id', 'name', 'deps', 'ref', 'gate', 'lane', 'role', 'start', 'due', 'process', 'setupLine', ...extra]);
        if (
          ['domain', 'reviewOrg'].some((k) => row[k] !== undefined && typeof row[k] !== 'string') ||
          (row.process !== undefined && !['regular', 'setup'].includes(row.process)) ||
          (row.setupLine !== undefined && (row.process !== 'setup' || !text(row.setupLine)))
        )
          throw Error(id + ' 请核对活动用途与适用产线');
        if (base) {
          if (
            !current ||
            name !== base.name ||
            new Set(deps).size !== deps.length ||
            !Dependencies.same(deps, base.deps)
          )
            throw Error(id + ' 与已保存的初始活动不一致，请在节点编辑中人工核对');
          continue;
        }
        if (copy.activities.some((a) => a.name === name && a.gate === gate))
          throw Error(name + ' 在同节点已有其他 ID，请核对映射');
        if (
          !copy.gates.some((g) => g.id === gate) ||
          !Object.hasOwn(lanes, lane) ||
          !Object.hasOwn(copy.roles, role)
        )
          throw Error(id + ' 需要映射到有效的节点、泳道和角色');
        if (!date(start) || !date(due) || start > due) throw Error(id + ' 需要确认开始和完成日期');
        const activity = { id, name, gate, lane, role, start, due, deps: [...deps], progress: 0, notes: '' };
        for (const k of extra) if (row[k] !== undefined) activity[k] = structuredClone(row[k]);
        if (row.process === 'setup') Object.assign(activity, { process: 'setup', setupLine: row.setupLine || '' });
        copy.activities.push(activity);
        Dependencies.record(copy, activity, origin);
        changes.push({
          id,
          name,
          ref,
          detail:
            '新增至 ' +
            gate +
            ' · ' +
            lanes[lane][0] +
            ' · ' +
            copy.roles[role][0] +
            ' · ' +
            start +
            ' 至 ' +
            due +
            ' · 前置 ' +
            (deps.join('、') || '无') +
            (activity.process === 'setup' ? ' · 产线调试 ' + (activity.setupLine || '通用') : '') +
            [row.domain, row.reviewOrg, ProjectPlan.guideDetail('activities', row)].filter(Boolean).map((s) => '\n' + s).join(''),
        });
      } else {
        only(row, ['id', 'ref', 'summary', 'progress']);
        if (!current) throw Error('报告中的活动 ID 不存在：' + id);
        if (!text(row.summary)) throw Error(id + ' 缺少进展摘要');
        if (row.progress !== undefined) {
          if (current.source) throw Error(id + ' 是汇总活动，仅可提交进展摘要');
          if (!Number.isInteger(row.progress) || row.progress < 0 || row.progress > 100)
            throw Error(id + ' 进度应为 0 至 100 的整数');
        }
        const previous = copy.network.reports[id];
        const report = { ...origin, summary: row.summary };
        if (row.progress !== undefined) report.progress = row.progress;
        if (previous) {
          if (Object.keys(report).every((k) => previous[k] === report[k]) && previous.progress === report.progress)
            continue;
          if (previous.date >= asOf) throw Error(id + ' 已有同日或更新的报告，请核对来源');
        }
        const delta = row.progress === undefined ? '' : current.progress + '% → ' + row.progress + '% · ';
        if (row.progress !== undefined) {
          current.progress = row.progress;
          delete current.inherited;
        }
        copy.network.reports[id] = report;
        changes.push({ id, name: current.name, ref, detail: delta + row.summary });
      }
    }
    Dependencies.check(copy.activities);
    const skipped = rows.length + extras - changes.length;
    if (kind === 'guide') {
      ProjectPlan.importHandover(copy, project, packet, changes);
      ProjectPlan.validateGuideLinks(copy);
      Dependencies.check(copy.network.initial);
      if (changes.length) copy.network.planVersion = crypto.randomUUID();
    }
    return { project: copy, changes, skipped };
  }
  return { format, kinds, chapters, catalog, preview };
})();
