// 每个项目保留自定义时间轴和事件。业务分组、活动日期与过点状态始终从当前资料读取。
const Milestones = (() => {
  const sections = {
    test: '测试验证', batch: '制造与试制', material: '下层物料', doc: '交付件',
    design: '设计开发', manage: '项目管理', partner: '上下游协同',
  };
  const groupFields = { test: 'category', batch: 'line', material: 'name', doc: 'domain' };
  const group = (type, x) => type + ':' + (x[groupFields[type]] || '未分组');
  const text = (v) => typeof v === 'string' && !!v.trim();
  const date = (v) => text(v) && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && Calendar.shift(v, 0) === v;

  function tree(p) {
    const nodes = new Map();
    function add(id, name, parent, custom = false) {
      if (nodes.has(id)) throw Error('时间轴 ID 重复或已保留 ' + id);
      nodes.set(id, { id, name, parent, custom, children: [], events: [] });
    }
    function auto(id) {
      if (nodes.has(id)) return;
      const split = id.indexOf(':');
      const parent = id.slice(0, split), name = id.slice(split + 1);
      if (split < 0 || !Object.hasOwn(groupFields, parent) || !text(name)) throw Error('未知时间轴 ' + id);
      add(id, name, parent);
    }
    add('pack', 'PACK 主线', '');
    for (const [id, name] of Object.entries(sections)) add(id, name, 'pack');
    for (const type of Object.keys(groupFields)) for (const x of p[type]) auto(group(type, x));
    for (const x of p.tracks || []) {
      if (!text(x.id) || !/^[\w-]+$/.test(x.id) || x.id === 'hidden' || !text(x.name) || !text(x.parent))
        throw Error('请核对时间轴 ID、名称和上层时间轴');
      add(x.id, x.name, x.parent, true);
    }
    // 分组下已建事件或子轴时，即使相应业务明细被移除也保留该分组。
    for (const x of p.tracks || []) auto(x.parent);
    for (const a of p.activities) if (a.milestoneTrack && a.milestoneTrack !== 'hidden') auto(a.milestoneTrack);
    const ids = new Set();
    for (const m of p.milestones || []) {
      if (!text(m.id) || !/^[\w-]+$/.test(m.id) || ids.has(m.id) || !text(m.name) || !text(m.track) ||
          !date(m.plan) || (m.actual && !date(m.actual)) || (m.role && !Object.hasOwn(p.roles, m.role)))
        throw Error('请核对里程碑事件的 ID、名称、时间轴、角色与日期 ' + m.id);
      ids.add(m.id);
      auto(m.track);
    }
    for (const node of nodes.values()) {
      if (node.parent) nodes.get(node.parent).children.push(node);
    }
    const ordered = [];
    function walk(node, depth, path) {
      ordered.push(node);
      node.depth = depth;
      node.path = [...path, node.name];
      for (const child of node.children) walk(child, depth + 1, node.path);
    }
    walk(nodes.get('pack'), 0, []);
    if (ordered.length !== nodes.size) throw Error('时间轴不能挂在自身或下层时间轴之下');
    return { nodes, ordered };
  }

  function build(p, model) {
    const { nodes, ordered } = tree(p);
    const put = (id, event) => nodes.get(id).events.push(event);
    for (const g of model.gates) {
      put('pack', { name: g.id, subtitle: g.name, date: g.actual || g.plan, plan: g.plan, actual: g.actual,
        done: g.passed, next: g === model.next, gate: true, action: 'gate/' + g.id, level: g.row.level });
    }
    for (const row of model.acts) {
      const a = row.item;
      if (a.docId || a.milestoneTrack === 'hidden') continue;
      const track = a.milestoneTrack || a.lane;
      const range = ['test', 'batch'].includes(a.source);
      const action = 'edit/' + row.key;
      if (range) put(track, { name: row.name + ' · 启动', date: a.start, done: row.done || row.percent > 0, action });
      put(track, { name: row.name + (range ? ' · 完成' : ''), date: row.due, done: row.done, level: row.level, action });
    }
    for (const type of Object.keys(groupFields)) {
      for (const row of model.groups[type]) {
        const key = group(type, row.item);
        const item = { done: row.done, level: row.level, action: 'edit/' + row.key };
        if (type === 'material' && row.item.promise)
          put(key, { ...item, name: '承诺到货', date: row.item.promise });
        put(key, { ...item, name: type === 'material' ? '需求到料' : row.name, date: row.due });
      }
    }
    for (const x of p.milestones || []) {
      put(x.track, { name: x.name, date: x.actual || x.plan, plan: x.plan, actual: x.actual,
        done: !!x.actual, level: !x.actual && x.plan < model.today ? 3 : 0, action: 'ms-edit/' + x.id });
    }
    for (const node of ordered.slice().reverse()) {
      node.events.sort((a, b) => a.date.localeCompare(b.date));
      node.total = node.events.length + node.children.reduce((n, c) => n + c.total, 0);
    }
    const root = nodes.get('pack');
    root.children = root.children.filter((n) => n.custom || n.total || n.children.length || Object.hasOwn(groupFields, n.id));
    return { nodes, ordered };
  }
  return { tree, build, date };
})();
