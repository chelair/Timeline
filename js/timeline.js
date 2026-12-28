function timeline() {
  if (ui.mode === 'milestones') return MilestoneView.view();
  const { today, gates, acts, next } = model;
  const rows = acts.filter(
    (row) => commonFilters(row) && match('lane', row.item.lane) && match('status', row.status)
  );
  const filters =
    pickGate() +
    filter('lane', '全部泳道', labels(lanes)) +
    pickRole() +
    filter('status', '全部状态', ['待启动', '进行中', '已完成']) +
    toggle('risk', '仅风险') +
    toggle('chain', '关键依赖');
  const scale = join(
    [
      ['fit', '全程'],
      ['month', '月'],
      ['week', '周'],
    ],
    ([id, text]) => button('zoom/' + id, text, id === ui.zoom ? 'chosen' : '')
  );
  const tools = `<div class="timeline-tools">
    <div class="legend"><span class="green">已完成</span><span class="blue">进行中</span><span class="gray">待启动</span><span class="red">有风险</span></div>
    ${WireRouting.legend()}
    <div class="right">${button('today', icon('target', 15) + '今天', 'btn small')}<div class="segments">${scale}</div></div>
  </div>`;
  return `<section class="panel timeline">
    ${networkToolbar()}
    ${toolbar(filters)}
    ${
      ui.mode === 'board'
        ? Board.view(rows)
        : `${tools}
    ${rows.length ? timelineGrid(rows, today, gates, next) : empty('没有符合条件的活动')}
    <div class="footnote">${ui.filters.chain ? '高亮下一节点有前置关系的活动及其全部上游。' : '悬停活动可追踪上下游依赖，点击查看详情。'} 横向拖动查看排期，卡片底线标示计划时段。</div>`
    }
  </section>`;
}

function timelineGrid(rows, today, gates, next) {
  const day = Calendar.shift;
  const start = day([today, ...data.activities.map((x) => x.start), ...gates.map((g) => g.plan)].sort()[0], -5);
  const end = day([today, ...data.activities.map((x) => x.due), ...gates.map((g) => g.plan)].sort().at(-1), 23);
  const duration = Calendar.days(start, end);
  const labelWidth = innerWidth < 650 ? 102 : 138;
  const style = getComputedStyle(document.body);
  const viewport = Math.min(
    1800,
    document.documentElement.clientWidth - parseFloat(style.getPropertyValue('--side'))
  );
  const usable = viewport - labelWidth - 2 * parseFloat(style.getPropertyValue('--pad')) - 3;
  const unit = { fit: Math.max(3.3, usable / duration), month: 8, week: 18 }[ui.zoom];
  const pos = (date) => Math.round(Calendar.days(start, date) * unit);
  const axisHeight = 96;
  const boxes = new Map();
  let y = axisHeight;
  const bands = [];
  // 每条泳道单独排布相互重叠的活动。卡片保留可读宽度，底线按真实计划时长绘制。
  for (const [lane, [name, glyph]] of Object.entries(lanes)) {
    const items = rows
      .filter((r) => r.item.lane === lane)
      .sort((a, b) => a.item.start.localeCompare(b.item.start));
    if (!items.length) continue;
    const ends = [];
    for (const row of items) {
      const left = pos(row.item.start);
      const span = Math.max(3, pos(day(row.due, 1)) - left);
      const textWidth = [...row.name].reduce((w, c) => w + (c.charCodeAt(0) < 128 ? 7 : 12), 0);
      const width = Math.max(span, Math.min(152, Math.max(row.measure ? 110 : 85, textWidth + 26)));
      let index = ends.findIndex((end) => end + 10 < left);
      if (index === -1) index = ends.length;
      ends[index] = left + width;
      boxes.set(row.id, { row, left, span, width, top: y + 14 + index * 61 });
    }
    const height = ends.length * 61 + 16;
    bands.push({ lane, name, glyph, height, top: y, count: items.length });
    y += height;
  }
  const width = Math.max(duration * unit, ...[...boxes.values()].map((b) => b.left + b.width + 12));
  const ticks = [];
  if (ui.zoom === 'week') {
    const weekday = new Date(start).getUTCDay();
    for (let t = day(start, (8 - weekday) % 7); t < end; t = day(t, 7)) ticks.push([t, md(t)]);
  } else {
    for (let t = start.slice(0, 7) + '-01'; t < end; t = day(t, 32).slice(0, 7) + '-01') {
      const left = t < start ? start : t;
      const visibleUntil = day(t, 32).slice(0, 7) + '-01';
      if (pos(visibleUntil < end ? visibleUntil : end) - pos(left) > 64)
        ticks.push([left, t.slice(0, 7).replace('-', '.')]);
    }
  }
  const critical = new Set();
  function trace(id) {
    if (critical.has(id)) return;
    critical.add(id);
    model.activity(id).item.deps.forEach(trace);
  }
  if (ui.filters.chain)
    model.acts.filter((r) => r.gate === next?.id && r.item.deps.length).forEach((r) => trace(r.id));
  let lastGateEnd = -100;
  const marks = join(gates, (g) => {
    const left = pos(g.plan);
    const stagger = left < lastGateEnd;
    lastGateEnd = left + 80;
    return `<button class="gate-mark ${g.passed ? 'passed' : next === g ? 'upcoming' : ''}" style="left:${left}px" data-action="gate/${esc(g.id)}" title="${esc(g.id + ' ' + g.name)} · 计划 ${g.plan} · ${gateState(g)}">
      <b>${g.passed ? icon('check', 13) : ''}${esc(g.id)}</b><small>${stagger ? '' : (g.actual ? '实际 ' : '计划 ') + md(g.actual || g.plan)}</small>
    </button>`;
  });
  const markToday = pos(today);
  const zoneStart = next ? pos(gates[gates.indexOf(next) - 1]?.plan || start) : 0;
  const inStage = next
    ? `<div class="tl-stage" style="left:${zoneStart}px;width:${pos(next.plan) - zoneStart}px"></div>`
    : '';
  const faded = (id) => (critical.size && !critical.has(id) ? 'faded' : '');
  const arrows = join([...boxes.values()], (to) =>
    join(to.row.item.deps, (depId) => {
      const from = boxes.get(depId);
      if (!from) return '';
      const kind = WireRouting.kind(from.row.item, to.row.item);
      const d = WireRouting.path(
        { x: from.left + from.width, y: from.top + 24 },
        { x: to.left - 2, y: to.top + 24 }
      );
      return `<path data-from="${esc(depId)}" data-to="${esc(to.row.id)}" class="${faded(to.row.id)}"
      data-kind="${kind}" style="--wire:${WireRouting.styles[kind][1]}" d="${d}" marker-end="url(#tip-${kind})"/>`;
    })
  );
  const cards = join([...boxes.values()], ({ row: r, left, span, width, top }) => {
    const color = r.level ? colors[r.level] : r.done ? 'green' : r.status === '进行中' ? 'blue' : 'gray';
    const progress = r.measure + r.percent + '%';
    const info = [r.name, r.gate, responsibility(r), r.status + ' ' + progress, r.item.start + ' 至 ' + r.due];
    if (r.item.baseline) info.push('基线 · ' + r.item.baseline);
    if (r.item.reviewOrg) info.push('评审组织 · ' + r.item.reviewOrg);
    if (r.level) info.push(levelText[r.level] + '风险 · ' + (r.alert?.reason || '关联明细存在风险'));
    return `<button class="tl-card ${color} ${faded(r.id)}" data-node="${esc(r.id)}" data-action="${openRow(r)}" title="${esc(info.join('\n'))}"
      style="top:${top}px;left:${left}px;width:${width}px;--span:${span}px">
      <b>${esc(r.name)}</b><span>${esc(data.roles[r.role][1] || roleLabel(r.role))} · ${progress}</span></button>`;
  });
  return `<div class="timeline-scroll" style="--label:${labelWidth}px;--height:${y}px;--axis:${axisHeight}px;--width:${width}px">
    <div class="timeline-grid">
      <div class="timeline-labels">
        <div class="tl-corner"><b>活动泳道</b><small>${bands.length} 条泳道 · ${rows.length} 项</small></div>
        ${join(bands, (b) => `<div class="lane-name ${b.lane}" style="height:${b.height}px">${icon(b.glyph, 17)}${b.name}</div>`)}
      </div>
      <div class="timeline-body">
        ${inStage}
        <div class="tl-axis">
          ${join(ticks, ([date, label]) => `<span class="tl-tick" style="left:${pos(date)}px">${label}</span>`)}
          ${marks}
        </div>
        ${join(ticks, ([date]) => `<i class="tl-rule" style="left:${pos(date)}px"></i>`)}
        ${join(gates, (g) => `<i class="tl-rule gate-rule" style="left:${pos(g.plan)}px"></i>`)}
        ${join(bands, (b) => `<i class="lane-line" style="top:${b.top}px"></i>`)}
        <div class="today-line" style="left:${markToday}px"><span>今天</span></div>
        <svg class="tl-arrows" width="${width}" height="${y}">
          ${WireRouting.markers()}
          ${arrows}
        </svg>
        ${cards}
      </div>
    </div>
  </div>`;
}

function focusToday() {
  if (ui.mode === 'milestones') return MilestoneView.today();
  const box = document.querySelector('.timeline-scroll');
  if (box) box.scrollLeft = document.querySelector('.today-line').offsetLeft - box.clientWidth * 0.52;
}

function bindTimeline() {
  const box = document.querySelector('.timeline-scroll');
  if (!box) return;
  if (ui.scroll) box.scrollTo(ui.scroll.left, ui.scroll.top);
  else if (ui.zoom !== 'fit' || box.scrollWidth > box.clientWidth + 40) focusToday();
  box.onscroll = () => (ui.scroll = { left: box.scrollLeft, top: box.scrollTop });
  box.onpointerdown = (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('button')) return;
    const left = box.scrollLeft,
      top = box.scrollTop;
    box.setPointerCapture(event.pointerId);
    box.classList.add('dragging');
    box.onpointermove = (e) => box.scrollTo(left + event.clientX - e.clientX, top + event.clientY - e.clientY);
  };
  box.onlostpointercapture = () => {
    box.onpointermove = null;
    box.classList.remove('dragging');
  };
  const cards = [...box.querySelectorAll('[data-node]')];
  const links = [...box.querySelectorAll('[data-from]')];
  for (const card of cards) {
    card.onmouseenter = () => {
      const id = card.dataset.node;
      const related = model.downstream(id);
      const parents = (key) =>
        model.activity(key).item.deps.forEach((k) => {
          if (!related.has(k)) {
            related.add(k);
            parents(k);
          }
        });
      parents(id);
      cards.forEach((c) => c.classList.toggle('dim', !related.has(c.dataset.node)));
      for (const path of links)
        path.classList.toggle('trace', related.has(path.dataset.from) && related.has(path.dataset.to));
    };
    card.onmouseleave = () => {
      cards.forEach((c) => c.classList.remove('dim'));
      links.forEach((p) => p.classList.remove('trace'));
    };
  }
}
