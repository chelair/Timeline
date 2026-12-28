// 只依据端口绘制。卡片覆盖连线，拖动旁边的节点不会让其他路径跳动。
const WireRouting = (() => {
  const styles = {
    input: ['物料输入', '#079d98'],
    setup: ['产线调试', '#db831f'],
    samples: ['送测', '#835bde'],
    normal: ['一般依赖', '#6586c4'],
  };
  function kind(from, to) {
    // 老版演示项目没有用途字段，名称仅用于显示颜色，不新增业务约束。
    if (from.process === 'setup' || (!from.process && from.name === '产线调试')) return 'setup';
    if (from.lane === 'batch' && to.lane === 'test') return 'samples';
    if (from.lane === 'material' || to.lane === 'material') return 'input';
    return 'normal';
  }
  function path(a, b) {
    const dx = b.x - a.x,
      dy = Math.abs(b.y - a.y);
    if (dx < 0 && dy <= 48) {
      // 同行回连时共用中点切线，避免沿同一条直线折返。
      const x = (a.x + b.x) / 2,
        offset = Math.min(54, 30 + Math.sqrt(-dx));
      const y = Math.min(a.y, b.y) > offset + 4 ? Math.min(a.y, b.y) - offset : Math.max(a.y, b.y) + offset;
      const turn = Math.min(80, Math.max(26, -dx * 0.22));
      return `M${a.x} ${a.y} C${a.x + turn} ${a.y} ${x - dx * 0.44} ${y} ${x} ${y} S${b.x - turn} ${b.y} ${b.x} ${b.y}`;
    }
    // 端口交换左右顺序时，将竖向曲线从中点拆开，保留两端切线。
    const vertical = Math.max(16, Math.min(0.2 * dy, 80));
    if (dx < 0) {
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2;
      const turn = Math.min(96, dy * 0.48, vertical / 2 - dx * 0.5);
      const tangent = (turn - dx) / 2;
      const slope = dy / (dy - dx);
      return `M${a.x} ${a.y} C${a.x + turn} ${a.y} ${x + tangent} ${y + (a.y - y) * slope * 0.5} ${x} ${y} S${b.x - turn} ${b.y} ${b.x} ${b.y}`;
    }
    const reach = Math.max(vertical, Math.min(0.6 * dx, 0.43 * dx + 0.12 * dy, 260));
    return `M${a.x} ${a.y} C${a.x + reach} ${a.y} ${b.x - reach} ${b.y} ${b.x} ${b.y}`;
  }
  function legend() {
    return `<div class="wire-key">${join(Object.entries(styles), ([kind, [label, color]]) => `<span data-kind="${kind}" style="--wire:${color}">${label}</span>`)}</div>`;
  }
  function markers() {
    return `<defs>${join(Object.entries(styles), ([kind, [, color]]) => `<marker id="tip-${kind}" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0 0L9 4.5 0 9 2 4.5Z" fill="${color}"/></marker>`)}</defs>`;
  }
  return { styles, kind, path, legend, markers };
})();
