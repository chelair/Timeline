// 业务信号与项目进度分开计算。只读事实，不分配库存、不执行放行。
const Workflow = (() => {
  const routes = {
    待确认: ['待确认'],
    研发自送: ['研发收集中', '已收齐', '已送至打样厂'],
    任务令调料: [
      '待库存模拟',
      '仓库缺料',
      '待占用模拟',
      '已被其他任务令占用',
      '两轮模拟通过',
      '已释放',
      '调度配送中',
      'EMS 已收料',
    ],
  };
  const severe = (x) => ['致命', '严重'].includes(x.severity) && x.status !== '关闭';
  const retest = (x) => x.riskClass === '高风险' && (x.failed > 0 || x.regression === '待回归');
  const accepted = (x) => x.passed === x.total && !x.failed && !retest(x) && !!x.report && x.review === '已通过';

  function order(x, activities) {
    const route = x.route || '待确认';
    const steps = routes[route];
    const step = steps.includes(x.step) ? x.step : steps[0];
    const reasons = [];
    const production = activities.find((a) => a.source === 'batch' && a.gate === x.gate);
    const setup = activities.filter(
      (a) => a.process === 'setup' && production?.deps.includes(a.id) && (!a.setupLine || a.setupLine === x.line)
    );
    if (!x.purpose || x.purpose === '待确认') reasons.push('生产用途待确认');
    if (x.purpose === '试制' && !setup.length) reasons.push('待关联产线调试');
    if (setup.some((a) => a.progress !== 100)) reasons.push('产线调试未完成');
    if (route === '待确认') reasons.push('到料方式待确认');
    else if (step !== steps.at(-1)) reasons.push(step);
    if (x.resource !== '无冲突') reasons.push(x.resource || '资源待确认');
    const started = x.produced > 0 || x.status === '生产中' || x.status === '已完成';
    return {
      route,
      step,
      setup,
      reasons,
      started,
      ready: !reasons.length && x.status !== '暂停',
      label: x.status === '暂停' ? '已暂停' : started ? '已启动' : reasons.length ? reasons[0] : '可开工',
    };
  }

  function sampleStatus(x, source, enough) {
    if (x.phase !== 'SIT') return '';
    if (!source) return '待关联来源';
    if (source.qualified == null) return '合格数待确认';
    if (!x.samples) return '需求待确认';
    return enough ? '可送测' : '合格样机不足';
  }
  function testStatus(x, completed, candidate) {
    if (retest(x)) return '待回归';
    if (x.failed) return '未通过';
    if (accepted(x)) return '已验收';
    if (completed) {
      if (!x.report) return '待出报告';
      return x.review === '已退回' ? '报告已退回' : '报告待确认';
    }
    if (candidate) return '已报备待决策';
    return x.passed ? '进行中' : '待启动';
  }
  function test(x, project, today) {
    const gate = project.gates.find((g) => g.id === x.gate);
    const source = project.batch.find((b) => b.id === x.orderId && b.gate === x.gate);
    const enough = x.phase === 'SIT' && x.samples > 0 && source?.qualified >= x.samples;
    const sample = sampleStatus(x, source, enough);
    const completed = x.passed === x.total && !x.failed;
    const reportDue =
      x.reportPlan ||
      (completed && x.completedOn && x.reportDays != null ? Calendar.shift(x.completedOn, x.reportDays) : '');
    const filed = x.filedOn && x.filedOn <= today && x.filedOn < (gate.actual || gate.plan);
    const candidate =
      x.riskClass === '长周期' &&
      !completed &&
      !x.failed &&
      !!filed &&
      x.riskDecision === '风险可控' &&
      !!x.riskNote?.trim();
    const status = testStatus(x, completed, candidate);
    return { sample, enough, source, reportDue, completed, candidate, status };
  }

  // 只把已确认的长周期例外排除在普通待办之外，仍不计入完成率。
  function review(gate, groups) {
    const tests = groups.test.filter((r) => r.gate === gate.id);
    const stop = [
      ...groups.issue.filter((r) => r.gate === gate.id && severe(r.item)),
      ...tests.filter((r) => retest(r.item)),
    ];
    const exceptions = tests.filter((r) => r.flow.candidate);
    const unfiled = tests.filter((r) => r.item.riskClass === '长周期' && !r.flow.completed && !r.flow.candidate);
    const work = gate.entries.flatMap((r) => (r.children?.length ? r.children : [r]));
    const pending = work.filter((r) => !r.done && !exceptions.includes(r) && !stop.includes(r));
    const riskOnly = !!exceptions.length && !stop.length && !pending.length && !gate.conditions.length;
    let label = '就绪待评审';
    if (gate.actual || gate.passed) label = '已过点';
    else if (stop.length) label = '禁止报备过点';
    else if (gate.conditions.length) label = '条件项待确认';
    else if (!work.length) label = '待配置';
    else if (pending.length) label = '待就绪';
    else if (riskOnly) label = 'GO WITH RISK 待决策';
    return { stop, exceptions, unfiled, pending, riskOnly, label };
  }

  // 显式调试前置是串行约束。齐套、送测只检查对应任务令的事实。
  function waitsFor(row, dep) {
    if (
      row.gate === dep.gate &&
      row.item.source === 'batch' &&
      dep.item.source === 'material' &&
      row.children.length
    )
      return !row.children.some((c) => c.flow.ready || c.flow.started);
    if (row.gate === dep.gate && row.item.source === 'test' && dep.item.source === 'batch') {
      const sit = row.children.filter((c) => c.item.phase === 'SIT');
      if (sit.length) return !sit.some((c) => c.flow.enough);
    }
    if (
      row.item.source === 'batch' &&
      dep.item.process === 'setup' &&
      dep.item.setupLine &&
      !row.children.some((c) => c.item.line === dep.item.setupLine)
    )
      return false;
    return !dep.done;
  }
  const certification = (x) => /FAI|MRR/.test(x.cert);
  const weight = (x) => ({ 致命: 10, 严重: 3, 一般: 1, 提示: 0.1 })[x.severity];
  const di = (rows) => rows.reduce((n, r) => n + Math.round(weight(r.item) * 10), 0) / 10;
  return { certification, weight, di, routes, severe, retest, accepted, order, test, review, waitsFor };
})();
