// 节点编辑器的坐标以泳道中心为原点（x 向右，y 向下），与排期无关。
const Board = (() => {
  const W = 164,
    H = 64,
    LANE = 112,
    GAP = 36,
    PITCH = 256,
    GRID = 8;
  const undo = [],
    redo = [];
  let zoom = 1,
    scroll = null,
    selected = null,
    cancelDrag = null;
  const byId = (id) => data.activities.find((a) => a.id === id);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const snap = (n) => Math.round(n / GRID) * GRID;
  function snapshot() {
    return {
      positions: structuredClone(data.network.positions),
      deps: data.activities.map((a) => [a.id, [...a.deps]]),
    };
  }
  function remember() {
    undo.push(snapshot());
    if (undo.length > 40) undo.shift();
    redo.length = 0;
  }
  function clear() {
    undo.length = redo.length = 0;
    selected = scroll = null;
  }
  function restore(source, target) {
    if (!source.length) return;
    target.push(snapshot());
    const { positions, deps } = source.pop();
    data.network.positions = positions;
    for (const [id, parents] of deps) byId(id).deps = parents;
    selected = null;
    save(source === undo ? '已撤销' : '已重做');
  }
  function changeEdge(previous, next) {
    try {
      const activities = Dependencies.connect(data.activities, previous, next);
      remember();
      // 改接时保持当前画布，用户可另行选择自动整理。
      if (!Object.keys(data.network.positions).length)
        data.network.positions = Object.fromEntries([...layout()].map(([id, { x, y }]) => [id, { x, y }]));
      data.activities = activities;
      selected = null;
      save(next ? (previous ? '已改接依赖' : '已添加依赖') : '已断开依赖');
    } catch (error) {
      notify(error.message);
    }
  }
  function action(name) {
    switch (name) {
      case 'undo':
        restore(undo, redo);
        break;
      case 'redo':
        restore(redo, undo);
        break;
      case 'unlink':
        if (selected) changeEdge(selected, null);
        break;
      case 'layout':
        remember();
        data.network.positions = {};
        scroll = null;
        selected = null;
        save('已按前后依赖整理，日期保持不变');
        break;
      case 'in':
      case 'out':
      case 'scale': {
        const next = name === 'scale' ? 1 : clamp(zoom + (name === 'in' ? 0.1 : -0.1), 0.6, 1.5);
        const box = document.querySelector('.board-scroll');
        if (box)
          scroll = {
            left: ((box.scrollLeft + box.clientWidth / 2) * next) / zoom - box.clientWidth / 2,
            top: ((box.scrollTop + box.clientHeight / 2) * next) / zoom - box.clientHeight / 2,
          };
        zoom = next;
        render();
        break;
      }
    }
  }

  // 筛选只隐藏节点。所有活动共同参与排布，避免取消筛选时节点重叠。
  function layout() {
    const positions = data.network.positions;
    const sorted = [...data.activities].sort((a, b) => a.start.localeCompare(b.start));
    const start = sorted[0].start;
    const days = Math.max(1, Calendar.days(start, sorted.at(-1).start));
    const result = new Map();
    if (!Object.keys(positions).length) {
      const last = new Map();
      const bands = Object.keys(lanes);
      let cursor = 40;
      function place(a) {
        if (result.has(a.id)) return result.get(a.id).x;
        const earliest =
          40 + Math.round((Calendar.days(start, a.start) / days) * Math.min(12, sorted.length / 2)) * PITCH;
        const parents = a.deps.map((id) => {
          const from = byId(id);
          const span = Math.abs(bands.indexOf(a.lane) - bands.indexOf(from.lane));
          return place(from) + PITCH + Math.max(0, span - 1) * 16;
        });
        const x = Math.max(cursor, earliest, (last.get(a.lane) ?? -PITCH) + PITCH, ...parents);
        result.set(a.id, { id: a.id, lane: a.lane, x, y: 0 });
        last.set(a.lane, x);
        return x;
      }
      for (const a of sorted) cursor = Math.max(cursor, place(a));
      return result;
    }
    for (const lane of Object.keys(lanes)) {
      const used = [];
      const items = sorted.filter((a) => a.lane === lane);
      items.sort((a, b) => Number(Object.hasOwn(positions, b.id)) - Number(Object.hasOwn(positions, a.id)));
      for (const a of items) {
        const saved = Object.hasOwn(positions, a.id) ? positions[a.id] : null;
        let x = saved?.x ?? snap(32 + (Calendar.days(start, a.start) / days) * 1224);
        x = Math.max(24, x);
        for (const occupied of used) if (Math.abs(x - occupied) < W + GAP) x = occupied + W + GAP;
        used.push(x);
        used.sort((a, b) => a - b);
        result.set(a.id, { id: a.id, lane, x, y: clamp(saved?.y || 0, -24, 24) });
      }
    }
    return result;
  }
  const out = (b) => ({ x: b.x + W + 7, y: b.cy + b.y });
  const input = (b) => ({ x: b.x - 8, y: b.cy + b.y });
  const edgeOf = (el) => ({ from: el.dataset.from, to: el.dataset.to });
  const { path: route, styles } = WireRouting;
  function visibleLayout(rows) {
    const boxes = layout();
    const bands = Object.keys(lanes).filter((k) => rows.some((r) => r.item.lane === k));
    for (const b of boxes.values()) b.cy = LANE * (bands.indexOf(b.lane) + 0.5);
    return { boxes, bands };
  }
  function markup(rows) {
    const { boxes, bands } = visibleLayout(rows);
    const visible = new Set(rows.map((r) => r.id));
    const width = Math.max(1696, ...[...boxes.values()].map((b) => b.x + W + 188));
    const height = bands.length * LANE;
    const highlighted = new Set();
    function trace(id) {
      if (highlighted.has(id)) return;
      highlighted.add(id);
      byId(id).deps.forEach(trace);
    }
    if (ui.filters.chain)
      model.acts.filter((r) => r.gate === model.next?.id && r.item.deps.length).forEach((r) => trace(r.id));
    const fade = (id) => (highlighted.size && !highlighted.has(id) ? ' muted' : '');
    const wires = join(rows, (r) =>
      join(
        r.item.deps.filter((id) => visible.has(id)),
        (from) => {
          const to = r.id;
          const kind = WireRouting.kind(byId(from), r.item);
          const d = route(out(boxes.get(from)), input(boxes.get(to)));
          return `<g class="wire${fade(to)}" data-kind="${kind}" data-from="${from}" data-to="${to}" style="--wire:${styles[kind][1]}">
      <path d="${d}" class="wire-hit"/><path d="${d}" class="wire-line" marker-end="url(#tip-${kind})"/>
      <title>${styles[kind][0]} · ${esc(byId(from).name + ' → ' + r.name)} · 点击选择，拖动两端改接</title></g>`;
        }
      )
    );
    const nodes = join(rows, (r) => {
      const b = boxes.get(r.id);
      const color = r.level ? colors[r.level] : r.done ? 'green' : r.status === '进行中' ? 'blue' : 'gray';
      return `<button class="graph-node ${color}${fade(r.id)}" data-node="${r.id}" style="left:${b.x}px;top:${b.cy + b.y - H / 2}px"
        title="${esc([r.name + ' · ' + r.status, responsibility(r), r.item.start + ' 至 ' + r.due, r.item.baseline, r.item.reviewOrg, r.item.acceptance].filter(Boolean).join('\n'))}&#10;拖动排布，点击编辑">
        <i data-port="in" title="输入 · 接收前置活动"></i>
        <b>${esc(r.name)}</b>
        <span><small>${esc(r.gate)}</small><span class="node-owner">${esc(data.roles[r.role][1] || roleLabel(r.role))}</span><em>${r.percent}%</em></span>
        <i data-port="out" title="输出 · 拖至后续活动"></i></button>`;
    });
    return `<div class="board-scroll" style="--lane:${LANE * zoom}px">
      <div class="board-surface" style="height:${height * zoom}px;width:calc(var(--gutter) + ${width * zoom}px)">
        <div class="board-labels">${join(bands, (k) => `<div class="lane-name ${k}">${icon(lanes[k][1], 17)}${lanes[k][0]}</div>`)}</div>
        <div class="board-canvas" style="width:${width}px;height:${height}px;--band:${LANE}px;transform:scale(${zoom})">
        <svg class="wires" width="${width}" height="${height}">
          ${WireRouting.markers()}
          ${wires}
          <path class="wire-preview" marker-end="url(#tip-normal)"/>
        </svg>
        <i class="snap-x" hidden></i><i class="snap-y" hidden></i>
        ${nodes}
        <i class="wire-handle" data-handle="from" title="拖动更换前置活动" hidden></i>
        <i class="wire-handle" data-handle="to" title="拖动更换后续活动" hidden></i>
        </div>
      </div></div>`;
  }
  function view(rows) {
    const cmd = (action, label, disabled = false) =>
      `<button type="button" data-action="net-${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
    return `<div class="board-tools">
      <div class="segments">${cmd('undo', '↶ 撤销', !undo.length)}${cmd('redo', '↷ 重做', !redo.length)}</div>
      ${cmd('layout', '自动整理')}
      <div class="segments">${cmd('out', '−', zoom <= 0.6)}${cmd('scale', Math.round(zoom * 100) + '%')}${cmd('in', '＋', zoom >= 1.5)}</div>
      ${WireRouting.legend()}
      <div class="edge-info"></div></div>
      ${rows.length ? markup(rows) : empty('没有符合条件的活动')}
      <div class="footnote">拖动卡片在泳道内对齐，计划日期保持不变。由右侧圆点拖出连线，点击连线后可拖动两端改接或按 Delete 断开。</div>`;
  }

  function bind() {
    selected = null;
    const box = document.querySelector('.board-scroll');
    if (!box) return;
    const canvas = box.querySelector('.board-canvas');
    const labels = box.querySelector('.board-labels');
    const nodes = new Map([...canvas.querySelectorAll('[data-node]')].map((n) => [n.dataset.node, n]));
    const { boxes } = visibleLayout([...nodes.keys()].map(model.activity));
    const wires = [...canvas.querySelectorAll('.wire')];
    const ghost = canvas.querySelector('.wire-preview');
    const gx = canvas.querySelector('.snap-x'),
      gy = canvas.querySelector('.snap-y');
    const info = document.querySelector('.edge-info');
    // 聚焦与当前卡片直接相连的输入输出，复杂图上能分清交叉的箭头。
    function focusNode(id) {
      for (const wire of wires) {
        wire.classList.toggle('incident', !!id && (wire.dataset.from === id || wire.dataset.to === id));
      }
    }
    for (const [id, node] of nodes) {
      node.onpointerenter = () => {
        if (!drag && !selected) focusNode(id);
      };
      node.onpointerleave = () => focusNode(null);
    }
    const handle = (key) => canvas.querySelector('[data-handle="' + key + '"]');
    if (scroll && !Object.values(ui.filters).some(Boolean)) box.scrollTo(scroll.left, scroll.top);
    else {
      const visible = [...nodes.keys()].map(byId);
      const focus =
        visible.find((a) => a.gate === model.current.id && a.source === 'material') ||
        visible.find((a) => a.gate === model.current.id) ||
        visible[0];
      const viewport = box.clientWidth - labels.offsetWidth;
      const space = viewport / zoom - W;
      const inset = Math.max(16, Math.min(space / 2, space - 2 * PITCH - 32));
      box.scrollLeft = (boxes.get(focus.id).x - inset) * zoom;
    }
    box.onscroll = () => (scroll = { left: box.scrollLeft, top: box.scrollTop });
    function point(e) {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom };
    }
    const edgeOptions = join(wires, (wire, index) => {
      const { from, to } = edgeOf(wire);
      const label = (id) => {
        const { gate, name } = byId(id);
        return name.startsWith(gate + ' ') ? name : gate + ' ' + name;
      };
      return `<option value="${index}">${esc(label(from) + ' → ' + label(to))}</option>`;
    });
    info.onchange = (event) => {
      const wire = wires[event.target.value];
      if (!wire) return showSelection(null);
      const edge = edgeOf(wire);
      showSelection(edge);
      const a = out(boxes.get(edge.from)),
        b = input(boxes.get(edge.to));
      box.scrollTo(
        ((a.x + b.x) * zoom) / 2 - (box.clientWidth - labels.offsetWidth) / 2,
        ((a.y + b.y) * zoom) / 2 - box.clientHeight / 2
      );
    };
    function showSelection(edge) {
      selected = edge;
      for (const w of wires)
        w.classList.toggle('selected', edge?.from === w.dataset.from && edge.to === w.dataset.to);
      for (const [id, n] of nodes) n.classList.toggle('linked', id === edge?.from || id === edge?.to);
      handle('from').hidden = handle('to').hidden = !edge;
      info.innerHTML = `<select aria-label="按活动选择连线">
        <option value="">选择连线 · ${wires.length} 条依赖</option>${edgeOptions}</select>
        ${edge ? button('net-unlink', '断开', 'link delete') : `<span>${nodes.size} 个活动</span>`}`;
      if (!edge) return;
      info.querySelector('select').value = String(wires.findIndex((w) => w.classList.contains('selected')));
      const line = canvas.querySelector('.wire.selected .wire-line');
      const length = line.getTotalLength(),
        offset = Math.min(11, length / 6);
      for (const end of ['from', 'to']) {
        const point = line.getPointAtLength(end === 'from' ? offset : length - offset);
        handle(end).style.cssText = `left:${point.x}px;top:${point.y}px`;
      }
    }
    showSelection(null);

    function drawNode(b) {
      const n = nodes.get(b.id);
      n.style.left = b.x + 'px';
      n.style.top = b.cy + b.y - H / 2 + 'px';
      for (const wire of wires) {
        const { from, to } = edgeOf(wire);
        if (from !== b.id && to !== b.id) continue;
        const d = route(out(boxes.get(from)), input(boxes.get(to)));
        if (wire.firstElementChild.getAttribute('d') !== d) {
          for (const p of wire.querySelectorAll('path')) p.setAttribute('d', d);
        }
      }
    }
    function moveNode(d, p) {
      const b = boxes.get(d.id),
        initial = d.initial;
      const max = canvas.offsetWidth - W - 24;
      let x = clamp(snap(initial.x + p.x - d.start.x), 24, max);
      let y = clamp(snap(initial.y + p.y - d.start.y), -24, 24);
      const others = [...boxes.values()].filter((v) => v !== b);
      const neighbors = others.filter((v) => v.lane === b.lane);
      const align = others.find((v) => nodes.has(v.id) && Math.abs(v.x - x) <= 8);
      const alignY = neighbors.find((v) => nodes.has(v.id) && Math.abs(v.y - y) <= 8);
      if (align) x = align.x;
      if (alignY) y = alignY.y;
      else if (Math.abs(y) <= 8) y = 0;
      // 同泳道留下端口空间，隐藏的节点同样占位。
      const free = (v) => v >= 24 && v <= max && neighbors.every((t) => Math.abs(v - t.x) >= W + GAP);
      if (!free(x)) {
        const slots = neighbors.flatMap((t) => [t.x - W - GAP, t.x + W + GAP]).filter(free);
        x = slots.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0] ?? initial.x;
      }
      gx.hidden = !align || x !== align.x;
      gx.style.left = x + 'px';
      gy.hidden = y !== 0 && !alignY;
      gy.style.top = b.cy + y + 'px';
      if (b.x === x && b.y === y) return;
      b.x = x;
      b.y = y;
      drawNode(b);
    }
    function moveWire(d, p, event) {
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-node]');
      d.target = target?.dataset.node;
      for (const n of nodes.values()) n.classList.toggle('drop', target === n);
      const from = d.end === 'from' ? d.target : d.from;
      const to = d.end === 'to' ? d.target : d.to;
      const kind = d.target ? WireRouting.kind(byId(from), byId(to)) : 'normal';
      ghost.style.setProperty('--wire', styles[kind][1]);
      ghost.setAttribute('marker-end', 'url(#tip-' + kind + ')');
      ghost.setAttribute('d', route(from ? out(boxes.get(from)) : p, to ? input(boxes.get(to)) : p));
      if (d.target) info.textContent = byId(from).name + ' → ' + byId(to).name;
      else info.textContent = d.end === 'from' ? '拖到新的前置活动' : '拖到后续活动，松开完成连接';
    }

    let drag = null,
      animation;
    function update(e) {
      const d = drag;
      if (d.kind === 'pan') {
        box.scrollTo(d.left + d.clientX - e.clientX, d.top + d.clientY - e.clientY);
        return;
      }
      if (d.kind === 'node') moveNode(d, point(e));
      else moveWire(d, point(e), e);
    }
    function autoScroll() {
      if (!drag?.moving || drag.kind === 'pan') return;
      const e = drag.last,
        r = box.getBoundingClientRect();
      const dx = e.clientX < r.left + labels.offsetWidth + 16 ? -12 : e.clientX > r.right - 20 ? 12 : 0;
      const dy = e.clientY < r.top + 24 ? -10 : e.clientY > r.bottom - 24 ? 10 : 0;
      if (dx || dy) {
        box.scrollBy(dx, dy);
        update(e);
      }
      animation = requestAnimationFrame(autoScroll);
    }
    function begin(e) {
      if (e.button !== 0 || drag || e.clientX - box.getBoundingClientRect().left >= box.clientWidth) return;
      const node = e.target.closest('[data-node]'),
        port = e.target.closest('[data-port]');
      const wire = e.target.closest('.wire'),
        grip = e.target.closest('[data-handle]');
      const id = node?.dataset.node,
        start = point(e);
      let d;
      if (port) {
        d = { kind: 'wire', from: id, to: id, end: port.dataset.port === 'out' ? 'to' : 'from' };
      } else if (grip || wire) {
        const previous = wire ? edgeOf(wire) : selected;
        const a = out(boxes.get(previous.from)),
          b = input(boxes.get(previous.to));
        const distance = (q) => Math.hypot(q.x - start.x, q.y - start.y);
        const end = grip?.dataset.handle || (distance(a) < distance(b) ? 'from' : 'to');
        d = { kind: 'wire', ...previous, end, previous };
      } else if (node) {
        d = { kind: 'node', id, initial: { ...boxes.get(id) } };
      } else {
        d = { kind: 'pan', left: box.scrollLeft, top: box.scrollTop };
      }
      e.preventDefault();
      focusNode(null);
      drag = { ...d, start, clientX: e.clientX, clientY: e.clientY, pointer: e.pointerId };
      cancelDrag = () => finish(true);
      box.setPointerCapture(e.pointerId);
    }
    box.onpointerdown = begin;
    box.onpointermove = (e) => {
      if (!drag || e.pointerId !== drag.pointer) return;
      drag.last = e;
      if (!drag.moving) {
        if (Math.hypot(e.clientX - drag.clientX, e.clientY - drag.clientY) < 4) return;
        drag.moving = true;
        showSelection(null);
        box.classList.add('moving');
        if (drag.kind === 'node') nodes.get(drag.id).classList.add('moving-node');
        if (drag.kind === 'wire') {
          box.classList.add('connecting');
          for (const w of wires)
            w.classList.toggle(
              'replacing',
              w.dataset.from === drag.previous?.from && w.dataset.to === drag.previous?.to
            );
        }
        autoScroll();
      }
      update(e);
    };
    function finish(cancel = false) {
      if (!drag) return;
      const d = drag;
      drag = null;
      cancelDrag = null;
      cancelAnimationFrame(animation);
      if (box.hasPointerCapture(d.pointer)) box.releasePointerCapture(d.pointer);
      gx.hidden = gy.hidden = true;
      box.classList.remove('moving', 'connecting');
      for (const n of nodes.values()) n.classList.remove('moving-node', 'drop');
      for (const w of wires) w.classList.remove('replacing');
      ghost.removeAttribute('d');
      showSelection(cancel ? null : d.previous || null);
      if (d.kind === 'node') {
        const b = boxes.get(d.id);
        if (cancel) {
          Object.assign(b, d.initial);
          drawNode(b);
          return;
        }
        if (!d.moving) {
          recordEditor('activity', model.activity(d.id));
          return;
        }
        if (d.initial.x !== b.x || d.initial.y !== b.y) {
          remember();
          data.network.positions = Object.fromEntries([...boxes].map(([id, v]) => [id, { x: v.x, y: v.y }]));
          scroll = { left: box.scrollLeft, top: box.scrollTop };
          save('节点位置已保存');
        }
      }
      if (!cancel && d.kind === 'wire' && d.moving && d.target) {
        const next = { from: d.from, to: d.to, [d.end]: d.target };
        if (d.previous?.from === next.from && d.previous?.to === next.to) return;
        changeEdge(d.previous, next);
      }
    }
    box.onpointerup = (e) => {
      if (e.pointerId === drag?.pointer) {
        if (drag.moving) update(e);
        finish();
      }
    };
    box.onpointercancel = box.onlostpointercapture = (e) => {
      if (e.pointerId === drag?.pointer) finish(true);
    };
    box.onclick = (e) => {
      const id = e.target.closest('[data-node]')?.dataset.node;
      if (id && e.detail === 0) recordEditor('activity', model.activity(id));
    };
    box.clearSelection = () => showSelection(null);
  }
  document.addEventListener('keydown', (e) => {
    if (
      ui.mode !== 'board' ||
      ui.page !== 'timeline' ||
      drawer.open ||
      saving ||
      storageError.open ||
      e.target.closest('input,select,textarea')
    )
      return;
    if (e.key === 'Escape') {
      if (cancelDrag) cancelDrag();
      else document.querySelector('.board-scroll')?.clearSelection();
      return;
    }
    if (cancelDrag) return;
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      action(e.shiftKey || e.key.toLowerCase() === 'y' ? 'redo' : 'undo');
    }
    if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      action('unlink');
    }
  });
  return { view, bind, remember, clear, action };
})();
