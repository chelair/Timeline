// 展开状态只影响视图，时间轴和事件随项目保存。
const MilestoneView = (() => {
  let open = new Set(['pack']), chart, groups, reveal;
  const key = encodeURIComponent;
  const reset = () => { open = new Set(['pack']); reveal = null; };
  function options(exclude) {
    const { ordered, nodes } = Milestones.tree(data);
    const skip = new Set();
    function block(node) {
      skip.add(node.id);
      node.children.forEach(block);
    }
    if (exclude) block(nodes.get(exclude));
    return Object.fromEntries(ordered.filter((n) => !skip.has(n.id))
      .map((n) => [n.id, n.depth ? n.path.slice(1).join(' / ') : n.name]));
  }
  function view() {
    chart = Milestones.build(data, model);
    const expanded = chart.ordered.every((n) => !n.children.length || open.has(n.id));
    return `<section class="panel timeline ms-panel">${networkToolbar()}
      <div class="ms-tools">
        ${button(expanded ? 'ms-collapse' : 'ms-expand', icon('list', 15) + (expanded ? '全部收起' : '全部展开'), 'link')}
        <div class="ms-legend"><span class="done">已完成</span><span>计划</span><span class="risk">有风险</span></div>
        <div class="right">${button('today', icon('target', 15) + '今天', 'btn small')}
        <div class="segments">${join([['fit', '全程'], ['month', '月'], ['week', '周']],
          ([id, title]) => button('zoom/' + id, title, id === ui.zoom ? 'chosen' : ''))}</div></div>
      </div>
      <div class="ms-scroll" tabindex="0" aria-label="里程碑时间线"></div>
      <div class="footnote">点击轴名展开下层，用「···」添加下层轴或事件。日期优先展示实际日期，未登记时按计划定位。横线只表示时间顺序。</div>
    </section>`;
  }

  function layout(node, pos, width) {
    // 日期保持在同一纵线上。同天的事件共用一个入口，密集的标签上下错开。
    const buckets = [];
    for (const event of node.events) {
      const x = pos(event.date), last = buckets.at(-1);
      if (last && (x === last.x || (x - last.x < 14 && !event.gate && !last.items[0].gate))) last.items.push(event);
      else buckets.push({ x, items: [event] });
    }
    const ends = [], unit = node.depth ? 25 : 42;
    const marks = buckets.map(({ x, items }, index) => {
      const first = items[0], more = items.length > 1;
      const done = items.every((e) => e.done);
      const state = done ? 'done' : items.some((e) => e.level && !e.done) ? 'risk' : 'planned';
      const action = more ? 'ms-group/' + (groups.push(items) - 1) : first.action;
      const name = more ? first.name + ' 等 ' + items.length + ' 项' : first.name;
      const dates = md(first.date) + (first.date === items.at(-1).date ? '' : '–' + md(items.at(-1).date));
      const textWidth = [...name].reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 8 : 13), 0);
      const size = Math.min(206, node.depth ? textWidth + dates.length * 7 + 26 : Math.max(textWidth + 14, 92));
      const left = Math.max(4, Math.min(x - size / 2, width - size - 4));
      let tier = index % 2;
      if (ends[tier] > left) {
        tier = 0;
        while (ends[tier] > left) tier++;
      }
      ends[tier] = left + size + 3;
      const lift = 10 + Math.floor(tier / 2) * unit;
      const title = items.map((e) => [e.name, e.subtitle, e.actual ? '实际 ' + e.actual : '', '计划 ' + (e.plan || e.date),
        e.done ? '已完成' : e.level ? '有风险' : '计划'].filter(Boolean).join(' · ')).join('\n');
      return `<button type="button" class="ms-mark ${state} ${tier % 2 ? 'below' : 'above'} ${items.some((e) => e.next) ? 'next' : ''}"
        data-action="${esc(action)}" title="${esc(title)}"
        style="left:${x}px;--offset:${left - x}px;--span:${size}px;--lift:${lift}px">
        <span class="ms-pin"></span>
        <span class="ms-caption"><b>${esc(name)}</b><small>${dates}</small></span>
      </button>`;
    });
    const above = Math.max(1, Math.ceil(ends.length / 2)), below = Math.max(1, Math.floor(ends.length / 2));
    return { top: 16 + above * unit, height: 32 + (above + below) * unit, marks: marks.join('') };
  }

  function grid(available) {
    groups = [];
    const label = available < 680 ? 146 : 202;
    const all = chart.ordered.flatMap((n) => n.events.map((e) => e.date)).concat(model.today).sort();
    const start = Calendar.shift(all[0], -5), end = Calendar.shift(all.at(-1), 5);
    const days = Calendar.days(start, end);
    const width = Math.max(650, available - label, days * ({ fit: 0, month: 9, week: 22 }[ui.zoom]) + 96);
    const pos = (day) => Math.round(48 + Calendar.days(start, day) * (width - 96) / days);
    const ticks = [];
    const week = ui.zoom === 'week';
    let date = week ? Calendar.shift(start, (8 - new Date(start).getUTCDay()) % 7) : start.slice(0, 7) + '-01';
    while (date <= end) {
      const x = Math.max(0, pos(date));
      if (x + 68 < width && (!ticks.length || x - ticks.at(-1).x >= 72))
        ticks.push({ x, title: week ? md(date) : date.slice(0, 7).replace('-', '.') });
      date = week ? Calendar.shift(date, 7) : Calendar.shift(date, 32).slice(0, 7) + '-01';
    }
    const todayX = pos(model.today);
    const rules = join(ticks, (t) => `<i class="ms-rule" style="left:${t.x}px"></i>`) +
      `<i class="ms-now" style="left:${todayX}px"></i>`;
    function row(node) {
      const { height, top, marks } = layout(node, pos, width);
      const branch = node.children.length > 0, expanded = open.has(node.id);
      const id = key(node.id), depth = node.depth;
      const mode = branch ? 'ms-toggle/' : 'ms-menu/';
      const glyph = depth === 0 ? 'box' : lanes[node.id]?.[1] || 'calendar';
      const details = [branch ? node.children.length + ' 支线' : '', node.total + ' 事件'].filter(Boolean).join(' · ');
      const more = `<button type="button" class="ms-more" data-action="ms-menu/${esc(id)}" title="管理时间轴和事件" aria-label="管理${esc(node.name)}">···</button>`;
      const emptyAction = branch && !expanded ? button('ms-toggle/' + id, '展开下层事件 ' + icon('down', 14), 'ms-empty')
        : button('ms-new-event/' + id, icon('plus', 14) + '添加事件', 'ms-empty');
      return `<div class="ms-row ${depth === 0 ? 'ms-main' : depth === 1 ? 'ms-branch' : 'ms-child'} ${lanes[node.id] ? node.id : ''}"
        data-axis="${esc(id)}" style="height:${height}px;--mid:${top}px;--indent:${Math.min(42, Math.max(0, depth - 1) * 15)}px">
        <div class="ms-label">
          <button type="button" class="ms-name" data-action="${mode + esc(id)}" title="${esc(node.path.join(' / '))}"
            ${branch ? 'aria-expanded="' + expanded + '"' : ''}>
            <span class="ms-chevron">${branch ? icon(expanded ? 'down' : 'right', 15) : ''}</span>
            ${depth < 2 ? '<span class="ms-symbol">' + icon(glyph, 16) + '</span>' : '<i class="ms-elbow"></i>'}
            <span><b>${esc(node.name)}</b><small>${details}</small></span>
          </button>${more}
        </div>
        <div class="ms-rail">${rules}<div class="ms-thread"></div>${marks || emptyAction}</div>
      </div>` + (expanded ? join(node.children, row) : '');
    }
    return `<div class="ms-grid" style="--axis-width:${width}px;--axis-label:${label}px">
      <div class="ms-row ms-header"><div class="ms-label">项目时间轴</div>
        <div class="ms-rail">${join(ticks, (t) => `<b style="left:${t.x}px">${t.title}</b>`)}
          <span class="ms-today" style="left:${todayX}px">今天 · ${md(model.today)}</span>
        </div>
      </div>${row(chart.nodes.get('pack'))}</div>`;
  }
  function today() {
    const box = document.querySelector('.ms-scroll');
    box.scrollLeft = box.querySelector('.ms-today').offsetLeft - (box.clientWidth - box.querySelector('.ms-label').offsetWidth) / 2;
  }
  const resize = new ResizeObserver(([entry]) => {
    if (entry.target.isConnected && entry.target.clientWidth !== +entry.target.dataset.available) draw(entry.target);
  });
  function draw(box) {
    box.dataset.available = box.clientWidth;
    box.innerHTML = grid(box.clientWidth);
    if (ui.scroll) box.scrollTo(ui.scroll.left, ui.scroll.top);
    else if (ui.zoom !== 'fit' || box.scrollWidth > box.clientWidth + 40) today();
    if (reveal) {
      const row = [...box.querySelectorAll('[data-axis]')].find((el) => el.dataset.axis === key(reveal));
      if (row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - 186;
      reveal = null;
    }
  }
  function bind() {
    const box = document.querySelector('.ms-scroll');
    resize.disconnect();
    draw(box);
    resize.observe(box);
    box.onscroll = () => { if (box.isConnected) ui.scroll = { left: box.scrollLeft, top: box.scrollTop }; };
    box.onpointerdown = (e) => {
      if (e.pointerType !== 'mouse' || e.button || e.target.closest('button')) return;
      const x = e.clientX + box.scrollLeft, y = e.clientY + box.scrollTop;
      box.setPointerCapture(e.pointerId);
      box.onpointermove = (ev) => box.scrollTo(x - ev.clientX, y - ev.clientY);
      box.onlostpointercapture = () => { box.onpointermove = null; };
    };
  }
  function trackEditor(parent, track) {
    const id = track?.id;
    showDrawer(id ? '编辑时间轴' : '新增时间轴',
      field('parent', '上层时间轴', parent, options(id)) +
      field('name', '时间轴名称', track?.name, 'text', 'placeholder="例如，环境可靠性、试制二线"') +
      '<p class="hint">可继续添加下层时间轴，也可在活动详情中将活动分配到此轴。</p>',
      'ms-track/' + (id || ''), '保存', id ? button('ms-remove-track/' + id, '删除时间轴', 'link delete') : '');
  }
  function eventEditor(track, event) {
    const id = event?.id;
    showDrawer(id ? '里程碑事件' : '新增事件',
      field('track', '所属时间轴', track, options()) +
      field('name', '事件名称', event?.name, 'text', 'placeholder="例如，首批样机交付"') +
      '<div class="form-grid">' + field('plan', '计划日期', event?.plan, 'date') +
      field('actual', '实际完成日期', event?.actual, 'date', 'max="' + model.today + '"', false) + '</div>' +
      field('role', '责任角色', event?.role, { '': '待分配', ...ownerOptions() }, '', false) +
      field('description', '事件说明', event?.description, 'textarea', '', false) +
      '<p class="hint">登记实际日期后标为完成。独立事件不改变 TR 准入或活动依赖。</p>',
      'ms-event/' + (id || ''), '保存', id ? button('ms-remove-event/' + id, '删除事件', 'link delete') : '');
  }
  function action(action, id) {
    const node = chart.nodes.get(id);
    switch (action) {
      case 'ms-toggle':
        if (open.has(id)) open.delete(id);
        else open.add(id);
        break;
      case 'ms-collapse': open.clear(); break;
      case 'ms-expand': open = new Set(chart.nodes.keys()); break;
      case 'ms-group':
        return showDrawer('里程碑事件', join(groups[+id], (e) => button(e.action,
          `<b>${md(e.date)}</b><div class="row-info">${esc(e.name)}</div>${badge(e.done ? '已完成' : e.level ? '有风险' : '计划', e.done ? 'green' : e.level ? 'red' : 'blue')}${icon('right', 15)}`, 'list-row')));
      case 'ms-menu':
        return showDrawer(node.name, `<div class="info-box">${esc(node.path.join(' / '))}</div>
          <div class="ms-actions">
            ${button('ms-new-event/' + key(id), icon('plus', 16) + '新增事件', 'btn primary')}
            ${button('ms-new-track/' + key(id), icon('plus', 16) + '新增下层时间轴')}
            ${node.custom ? button('ms-edit-track/' + key(id), icon('pen', 16) + '编辑时间轴') : ''}
          </div><h3>本轴事件 · ${node.events.length}</h3>
          ${join(node.events, (e) => button(e.action, '<b>' + md(e.date) + '</b><span class="row-info">' + esc(e.name) + '</span>' + icon('right', 14), 'list-row'))}`);
      case 'ms-new-event': return eventEditor(id);
      case 'ms-edit': {
        const event = data.milestones.find((x) => x.id === id);
        return eventEditor(event.track, event);
      }
      case 'ms-new-track': return trackEditor(id);
      case 'ms-edit-track': return trackEditor(node.parent, node);
      case 'ms-remove-track':
        if (node.children.length || node.events.length) return alert('请先移走本轴的事件、活动和下层时间轴。');
        if (!confirm('确认删除时间轴「' + node.name + '」？')) return;
        data.tracks = data.tracks.filter((x) => x.id !== id);
        open.delete(id);
        drawer.close();
        return save('时间轴已删除');
      case 'ms-remove-event':
        if (!confirm('确认删除此事件？')) return;
        data.milestones = data.milestones.filter((x) => x.id !== id);
        drawer.close();
        return save('事件已删除');
    }
    render();
  }
  function submit(form) {
    const [type, id] = form.dataset.editor.split('/');
    const item = values(form), track = type === 'ms-track';
    if (!item.name) return alert('请填写名称。');
    if (item.actual > model.today) return alert('实际完成日期不能晚于今天。');
    const table = track ? 'tracks' : 'milestones';
    const next = [...(data[table] || [])];
    const record = { ...item, id: id || crypto.randomUUID() };
    if (id) next[next.findIndex((n) => n.id === id)] = record;
    else next.push(record);
    try { Milestones.tree({ ...data, [table]: next }); }
    catch (err) { return alert(err.message); }
    data[table] = next;
    let parent = item.parent || item.track;
    while (parent) {
      open.add(parent);
      parent = chart.nodes.get(parent).parent;
    }
    reveal = track ? record.id : item.track;
    drawer.close();
    save(track ? '时间轴已保存' : '里程碑事件已保存');
  }
  return { view, bind, today, options, action, submit, reset };
})();
