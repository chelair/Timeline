// 依赖始终存放在后继活动的 deps 中。基线只在活动首次纳入项目时记录。
const Dependencies = (() => {
  function check(activities) {
    const byId = new Map(activities.map((a) => [a.id, a]));
    if (byId.size !== activities.length) throw Error('活动 ID 重复');
    const done = new Set(),
      stack = new Set();
    function visit(id) {
      if (done.has(id)) return;
      const a = byId.get(id);
      if (!a) throw Error('找不到前置活动 ' + id);
      if (stack.has(id)) {
        const path = [...stack].slice([...stack].indexOf(id)).reverse();
        throw Error('循环依赖：' + [id, ...path].map((k) => byId.get(k).name).join(' → '));
      }
      if (!Array.isArray(a.deps) || new Set(a.deps).size !== a.deps.length)
        throw Error(a.name + ' 的前置列表格式错误或存在重复连线');
      if (a.deps.includes(id)) throw Error('活动不能依赖自身');
      stack.add(id);
      a.deps.forEach(visit);
      stack.delete(id);
      done.add(id);
    }
    byId.forEach((a) => {
      if (!/^[\w-]+$/.test(a.id) || typeof a.id !== 'string' || a.id === '__proto__') throw Error('无效活动 ID');
      visit(a.id);
    });
  }

  function record(project, activity, origin) {
    const { id, name, deps } = activity;
    project.network.initial.push({ id, name, deps: [...deps], origin });
  }

  function prepare(project, origin = '旧版项目快照') {
    check(project.activities);
    if (!project.network) {
      project.network = { version: 1, projectId: crypto.randomUUID(), initial: [], positions: {}, reports: {} };
      project.activities.forEach((a) => record(project, a, origin));
    }
    const { version, projectId, initial, positions, reports } = project.network;
    if (version !== 1 || typeof projectId !== 'string' || !projectId || !positions || !reports)
      throw Error('项目依赖数据版本或字段错误');
    check(initial);
    const ids = new Set(initial.map((a) => a.id));
    if (project.activities.some((a) => !ids.has(a.id))) throw Error('找不到活动的初始依赖');
    for (const p of Object.values(positions)) {
      if (![p.x, p.y].every(Number.isFinite)) throw Error('节点坐标必须是数字');
    }
    return project;
  }

  // 返回完整候选图，改接失败时原连线保持不变。
  function connect(activities, previous, next) {
    const changed = activities.map((a) => ({ ...a, deps: [...a.deps] }));
    if (previous) {
      const target = changed.find((a) => a.id === previous.to);
      if (!target?.deps.includes(previous.from)) throw Error('原连线已不存在');
      target.deps = target.deps.filter((k) => k !== previous.from);
    }
    if (next) {
      const target = changed.find((a) => a.id === next.to);
      if (!target) throw Error('找不到目标活动');
      if (target.deps.includes(next.from)) throw Error('这两个活动已连接');
      target.deps.push(next.from);
    }
    check(changed);
    return changed;
  }
  const same = (a, b) => a.length === b.length && a.every((id) => b.includes(id));
  function differences(project) {
    const initial = new Map(project.network.initial.map((a) => [a.id, a]));
    return project.activities.filter((a) => !same(a.deps, initial.get(a.id).deps));
  }
  return { check, prepare, record, connect, same, differences };
})();
