// compute 只读，reconcile 在保存时同步预警处置状态。
const Engine = (() => {
  const types = ['material', 'batch', 'test', 'doc', 'issue'];
  const ruleLabels = {
    time: '临期与逾期',
    dependency: '前置活动阻塞',
    material: '物料交期、定点与缺口',
    batch: '开工条件、停线与直通率',
    test: '送测、回归与出报告',
    doc: '交付件退回',
    issue: '严重问题与 DI',
    gate: '过点就绪与排期冲突',
  };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const key = (type, id) => type + ':' + id;
  const atGate = (x, id) => x.reviewPoints ? x.reviewPoints.includes(id) : x.gate === id;
  const required = (x) => x.required !== '可选' && (x.required !== '条件必选' || x.applicability === '适用');
  const undecided = (x) => x.required === '条件必选' && (!x.applicability || x.applicability === '待确认');
  const checks = {
    material: (x) => x.stock >= x.qty && x.sourcing === '已定点' && x.code === '已编码',
    batch: (x) => x.status === '已完成' && x.produced >= x.qty && !['待 MRR', 'MRR 评审中'].includes(x.cert),
    test: Workflow.accepted,
    doc: (x) => x.review === '已通过' && !!x.archive,
    issue: (x) => x.status === '关闭',
  };
  const progress = {
    material: (x) => pct(x.stock, x.qty),
    batch: (x) => pct(x.produced, x.qty),
    test: (x) => pct(x.passed, x.total),
    doc: (x) => ({ 待评审: 0, 评审中: 60, 已通过: 90, 已退回: 30 })[x.review],
    issue: (x) => (x.status === '处理中' ? 50 : 0),
  };
  function status(type, x, done) {
    switch (type) {
      case 'material':
        return done ? '已齐套' : x.stock >= x.qty ? '待定点或编码' : x.transit ? '在途' : '缺料';
      case 'batch':
        return !done && x.status === '已完成' ? (x.produced < x.qty ? '产出不足' : x.cert) : x.status;
      case 'doc':
        return done ? '已就绪' : x.review === '已通过' ? '待归档' : x.review;
      case 'issue':
        return x.status;
    }
  }

  function compute(data, today = Calendar.today()) {
    const nearDays = 3,
      reviewDays = 7;
    const enabled = (group) => !data.disabledRules.includes(group);
    const left = (day) => Calendar.days(today, day);
    const through = ProjectPlan.handoverIndex(data);
    const gates = data.gates.map((g, i) => ({ ...g, days: left(g.plan), passed: !!g.actual || i <= through }));
    const next = gates.find((g) => !g.passed);
    const current = next || gates.at(-1);
    const objects = new Map();
    const register = (row) => {
      const x = row.item;
      const entry = {
        ...row,
        id: x.id,
        key: key(row.type, x.id),
        name: x.name,
        gate: x.gate,
        role: x.role,
        due: x.due,
        days: left(x.due),
        level: 0,
      };
      objects.set(entry.key, entry);
      return entry;
    };
    const groups = {};
    for (const type of types) {
      groups[type] = data[type].map((item) => {
        const done = checks[type](item);
        const flow =
          type === 'batch'
            ? Workflow.order(item, data.activities)
            : type === 'test'
              ? Workflow.test(item, data, today)
              : null;
        return register({
          type,
          item,
          done,
          flow,
          status: type === 'test' ? flow.status : status(type, item, done),
          percent: done ? 100 : Math.min(99, progress[type](item)),
        });
      });
    }
    const acts = data.activities.map((item) => {
      const related = item.source
        ? groups[item.source].filter((r) => atGate(r.item, item.gate) && (!item.docId || item.docId === r.id))
        : [];
      const children = item.docId ? related : related.filter((r) => required(r.item));
      const inherited = item.inherited && !related.length;
      const done = item.source ? inherited || (related.length > 0 && children.every((x) => x.done)) : item.progress === 100;
      const sum = (key) => children.reduce((n, c) => n + c.item[key], 0);
      let percent = item.source
        ? done
          ? 100
          : pct(children.filter((x) => x.done).length, children.length)
        : item.progress;
      let measure = '';
      if (item.source === 'batch' && !inherited) {
        percent = pct(sum('produced'), sum('qty'));
        measure = '已产';
      }
      if (item.source === 'test' && !inherited) {
        percent = pct(sum('passed'), sum('total'));
        measure = '通过';
      }
      return register({
        type: 'activity',
        item,
        children,
        inherited,
        excludedOnly: !!related.length && !children.length,
        done,
        percent,
        measure,
        status: done ? '已完成' : percent || children.some((c) => c.percent) ? '进行中' : '待启动',
      });
    });
    const activity = (id) => objects.get(key('activity', id));
    function downstream(id) {
      const related = new Set([id]);
      for (const parent of related) {
        for (const row of acts) if (row.item.deps.includes(parent)) related.add(row.id);
      }
      return related;
    }
    const leaves = [...objects.values()].filter((o) => !o.item.source);
    // 各 TR 单独汇总。同一交付件只计一次，优先使用阶段汇总，其次是上图节点，最后是清单明细。
    const details = Object.values(groups).flat();
    for (const gate of gates) {
      const here = [...details, ...acts].filter((r) => atGate(r.item, gate.id));
      gate.conditions = here.filter((r) => !r.item.docId && undecided(r.item));
      const eligible = here.filter((r) => !r.excludedOnly && required(r.item.docId ? r.children[0].item : r.item));
      const rolledUp = new Set(eligible.filter((r) => !r.item.docId).flatMap((r) => r.children || []));
      for (const r of eligible.filter((r) => r.item.docId)) {
        const doc = r.children[0];
        rolledUp.add(rolledUp.has(doc) ? r : doc);
      }
      gate.entries = eligible.filter((r) => !rolledUp.has(r));
      gate.ready = gate.entries.filter((x) => x.done).length;
      gate.percent = pct(gate.ready, gate.entries.length);
      gate.review = Workflow.review(gate, groups);
      gate.row = register({
        type: 'gate',
        item: { ...gate, gate: gate.id, name: gate.id + ' ' + gate.name, role: 'pm', due: gate.plan },
        done: gate.passed,
        percent: gate.percent,
        status: gate.review.label,
      });
    }

    // 一条对象预警保留多项证据，最高风险优先。1 黄，2 橙，3 红。
    const alerts = [];
    function flag(row, level, reason, action) {
      if (!row.alert) {
        const handling = data.handling[row.key];
        row.alert = {
          row,
          level: 0,
          reasons: [],
          role: handling?.role || row.role,
          due: handling?.due || row.due,
          status: handling?.status || '打开',
          notes: handling?.notes || '',
        };
        alerts.push(row.alert);
      }
      const alert = row.alert;
      if (level > alert.level) Object.assign(alert, { level, reason, action });
      alert.reasons.push(reason);
      row.level = Math.max(row.level, alert.level);
    }

    for (const row of leaves) {
      const { type, item: x, done, days } = row;
      const warn = (...args) => flag(row, ...args);
      const target = x.minYield;
      if (
        enabled(type) &&
        type === 'batch' &&
        Workflow.certification(x) &&
        target != null &&
        x.yieldRate != null &&
        x.yieldRate < target
      )
        warn(
          2,
          '直通率 ' + x.yieldRate + '%，低于目标 ' + target + '%',
          '复盘不良工序，安排改善验证后更新直通率。'
        );
      if (done) continue;
      if (enabled(type) && type === 'material') {
        if (x.stock < x.qty && x.promise && x.promise > x.due)
          warn(
            3,
            '承诺交期晚于需求 ' + Calendar.days(x.due, x.promise) + ' 天',
            '协调供应商分批发货，确认缺口与试制排产。'
          );
        if (days <= nearDays && x.stock + x.transit < x.qty)
          warn(2, '库存及在途仍缺 ' + (x.qty - x.stock - x.transit) + ' 件', '核对备料与供应商产能，补齐缺口。');
        if (x.sourcing !== '已定点' || x.code !== '已编码')
          warn(2, '定点或编码尚未完成', '跟进招标、Sourcing 与编码进度。');
        if (x.stock < x.qty && (!x.promise || x.promise < today))
          warn(2, x.promise ? '已过承诺交期，尚未到齐' : '供应商未承诺交期', '更新到货记录并确认交期。');
      }
      if (enabled(type)) {
        if (type === 'batch' && x.status === '暂停') warn(3, '产线暂停', '确认停线原因与复线时间，重新排产。');
        if (type === 'batch' && !row.flow.started && !row.flow.ready && x.route && x.route !== '待确认') {
          const blocked = row.flow.reasons.some((r) =>
            ['仓库缺料', '已被其他任务令占用', '产线占用', '上游未就绪'].includes(r)
          );
          if (blocked || days <= nearDays)
            warn(2, '开工待处理 · ' + row.flow.reasons.join('、'), '核实本次任务令的物料、产线调试与资源情况。');
        }
        if (type === 'test') {
          const flow = row.flow;
          if (Workflow.retest(x)) warn(3, '高风险测试尚未回归通过', '补充回归结论，此项不可报备放行。');
          else if (x.failed) warn(3, x.failed + ' 项用例未通过', '关联问题单，落实整改并安排复测。');
          if (flow.sample && !flow.enough && !x.passed && days <= nearDays)
            warn(2, flow.sample, '核对来源任务令和合格样机数量。');
          if (flow.completed && !x.report && flow.reportDue && left(flow.reportDue) <= nearDays)
            warn(
              left(flow.reportDue) < 0 ? 3 : 2,
              '报告目标日 ' + flow.reportDue + '，尚未出具',
              '核对报告计划和评审时间。'
            );
          if (flow.candidate) warn(1, '长周期项目已报备，待过点决策', '跟进剩余测试和实际评审结论。');
        }
        if (type === 'doc' && x.review === '已退回') warn(2, '评审退回', '按评审意见修订并重新提审。');
        if (type === 'issue' && Workflow.severe(x))
          warn(3, x.severity + '问题未关闭，禁止报备过点', '跟进根因与措施，验证后关单。');
      }
      if (!enabled('time')) continue;
      if (days < 0) warn(3, '已逾期 ' + -days + ' 天', '确认阻塞原因并更新关闭计划。');
      else if (days <= nearDays) {
        const action =
          {
            material: '确认在途物料签收时间并登记到货。',
            doc: '完成评审并填写归档位置。',
            test: '核对样机和测试结果，完成报告评审。',
            batch: '确认产线资源与任务产出。',
          }[type] || '确认责任人与剩余工作，按期更新进展。';
        warn(
          days === 0 || (type === 'doc' && required(x)) ? 2 : 1,
          (days ? days + ' 天后到期' : '今日到期') + '，' + row.status,
          action
        );
      }
    }

    for (const row of acts) {
      if (row.item.source) {
        row.level = Math.max(0, ...row.children.map((c) => c.level));
        if (enabled('time') && !row.done && row.days <= nearDays && !row.level)
          flag(row, row.days < 0 ? 3 : 1, '计划期内仍有明细未就绪', '核对本阶段记录和计划日期。');
      }
      if (row.done || !enabled('dependency')) continue;
      for (const id of row.item.deps) {
        const dep = activity(id);
        if (!Workflow.waitsFor(row, dep)) continue;
        if (
          row.item.source === 'batch' &&
          dep.item.process === 'setup' &&
          row.children.some((c) => c.flow.started && c.flow.setup.includes(dep.item))
        ) {
          flag(row, 3, '试制已启动，前置调试「' + dep.name + '」未完成', '核对产线及调试完成记录。');
          continue;
        }
        // 分批启动后允许部分重叠，尚未启动的任务按最晚输入日倒排。
        if (row.status === '待启动' && (left(row.item.start) <= nearDays || dep.due > row.item.start))
          flag(
            row,
            left(row.item.start) <= 0 ? 3 : 2,
            '前置「' + dep.name + '」的输入条件待核实，影响 ' + row.item.start + ' 启动',
            '先协调前置活动，再确认启动日期。'
          );
      }
    }
    for (const gate of gates) {
      gate.di = Workflow.di(groups.issue.filter((r) => r.gate === gate.id && !r.done));
      gate.diTarget ??= 15;
      if (gate.passed) continue;
      const open = gate.entries.filter((e) => !e.done);
      if (enabled('issue') && gate.di >= gate.diTarget)
        flag(
          gate.row,
          2,
          '未关闭 DI ' + gate.di + '，达到预警目标 ' + gate.diTarget,
          '核对未关闭问题，DI 仅用于预警。'
        );
      if (!enabled('gate')) continue;
      const late = open.flatMap((e) => [e, ...(e.children || [])]).find((r) => !r.done && r.due > gate.plan);
      if (late) flag(gate.row, 3, '「' + late.name + '」计划晚于过点日期', '核对活动排期与评审计划。');
      if (gate.days < 0 || (gate.days <= reviewDays && open.length))
        flag(
          gate.row,
          gate.days <= 0 ? 3 : 2,
          (gate.days < 0 ? '过点已延期，' : '临近过点，') + open.length + ' 项准入未就绪',
          '逐项核对准入条件，更新过点实际日期。'
        );
    }
    // 低级别预警被手工关闭后，如风险升级，应再次提示。
    for (const a of alerts) {
      if (a.status === '关闭' && a.level > data.handling[a.row.key].level) a.status = '打开';
    }
    const byDue = (a, b) => a.due.localeCompare(b.due);
    alerts.sort((a, b) => b.level - a.level || byDue(a, b));
    const open = alerts.filter((a) => a.status !== '关闭');
    // 过点跟进与准入清单用同一组记录。优先显示不可报备项、风险等级和临期事项。
    const pending = next ? next.entries.filter((r) => !r.done) : [];
    const isStop = (r) =>
      next.review.stop.includes(r) || r.children?.some((c) => next.review.stop.includes(c)) || false;
    const tasks = pending.sort(
      (a, b) => Number(isStop(b)) - Number(isStop(a)) || b.level - a.level || byDue(a, b)
    );
    return {
      today,
      gates,
      next,
      current,
      objects,
      groups,
      acts,
      activity,
      downstream,
      leaves,
      alerts,
      open,
      tasks,
    };
  }
  // 无论页面保存还是本机接口导入，都按当前事实清理已解除的预警。
  function reconcile(project) {
    const model = compute(project);
    for (const key of Object.keys(project.handling)) {
      const active = model.objects.get(key)?.alert;
      if (active) project.handling[key].status = active.status;
      else delete project.handling[key];
    }
    return model;
  }
  return { compute, reconcile, pct, types, ruleLabels, atGate, required, undecided };
})();
