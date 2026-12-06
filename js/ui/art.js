/* Procedural SVG art for enemies + card face rendering. */
(function (U) {
  'use strict';
  const { h, svg } = U;
  const hsl = (hue, s, l, a) => 'hsla(' + hue + ',' + s + '%,' + l + '%,' + (a == null ? 1 : a) + ')';

  // body path per shape (viewBox 0 0 120 120, ground at y≈112)
  const SHAPES = {
    blob: () => 'M20 108 C14 80 28 44 60 42 C92 44 106 80 100 108 Z',
    flame: () => 'M60 10 C72 34 92 44 90 74 C88 98 74 110 60 110 C46 110 32 98 30 74 C28 52 46 44 50 28 C54 40 58 40 60 10 Z',
    robe: () => 'M60 14 C76 14 82 28 80 40 L98 110 L22 110 L40 40 C38 28 44 14 60 14 Z',
    beast: () => 'M14 96 C10 72 26 52 46 50 L58 34 L68 48 C92 46 110 64 108 92 L100 110 L86 110 L84 98 L40 98 L36 110 L22 110 Z',
    mushroom: () => 'M14 58 C14 30 40 18 60 18 C80 18 106 30 106 58 C96 64 80 62 72 62 L76 108 L44 108 L48 62 C40 62 24 64 14 58 Z',
    shell: () => 'M12 104 C10 64 34 34 60 34 C86 34 110 64 108 104 Z M24 104 C30 74 44 56 60 56 C76 56 90 74 96 104',
    tree: () => 'M60 6 C86 8 110 28 104 54 C100 68 88 72 80 70 L84 110 L36 110 L40 70 C32 72 20 68 16 54 C10 28 34 8 60 6 Z',
    wing: () => 'M60 40 C70 40 74 52 72 62 C88 40 112 30 116 44 C114 66 92 80 72 76 L66 104 L54 104 L48 76 C28 80 6 66 4 44 C8 30 32 40 48 62 C46 52 50 40 60 40 Z',
    golem: () => 'M30 26 L90 26 L96 60 L108 64 L104 96 L90 96 L88 110 L32 110 L30 96 L16 96 L12 64 L24 60 Z',
    ghost: () => 'M60 12 C84 12 98 32 98 58 L98 108 L86 98 L74 108 L60 98 L46 108 L34 98 L22 108 L22 58 C22 32 36 12 60 12 Z',
    bug: () => 'M60 30 C82 30 96 48 96 70 C96 92 80 106 60 106 C40 106 24 92 24 70 C24 48 38 30 60 30 Z M40 40 L22 22 M80 40 L98 22 M26 70 L6 64 M94 70 L114 64 M28 88 L10 100 M92 88 L110 100',
    knight: () => 'M60 8 C76 8 84 20 84 34 L84 46 L100 52 L96 110 L24 110 L20 52 L36 46 L36 34 C36 20 44 8 60 8 Z',
    eye: () => 'M60 14 C92 14 112 40 112 62 C112 88 90 110 60 110 C30 110 8 88 8 62 C8 40 28 14 60 14 Z',
    star: () => 'M60 4 L72 42 L112 42 L80 66 L92 106 L60 82 L28 106 L40 66 L8 42 L48 42 Z',
  };
  // eye anchor points per shape
  const EYE_Y = { blob: 72, flame: 70, robe: 34, beast: 66, mushroom: 76, shell: 74, tree: 40, wing: 54, golem: 50, ghost: 50, bug: 62, knight: 32, eye: 62, star: 58 };

  function enemyArt(def, uid) {
    const look = def.look || { shape: 'blob', hue: 200, eyes: 2 };
    const hue = look.hue || 0;
    const gid = 'g' + uid + def.id;
    const shape = SHAPES[look.shape] || SHAPES.blob;
    const parts = [];
    parts.push(svg('defs', null,
      svg('radialGradient', { id: gid, cx: '40%', cy: '30%', r: '75%' },
        svg('stop', { offset: '0%', 'stop-color': hsl(hue, 55, 62) }),
        svg('stop', { offset: '60%', 'stop-color': hsl(hue, 45, 36) }),
        svg('stop', { offset: '100%', 'stop-color': hsl(hue, 50, 16) })),
      svg('radialGradient', { id: gid + 'e', cx: '50%', cy: '50%', r: '50%' },
        svg('stop', { offset: '0%', 'stop-color': '#fff6c8' }),
        svg('stop', { offset: '55%', 'stop-color': '#ffb43d' }),
        svg('stop', { offset: '100%', 'stop-color': 'rgba(255,140,40,0)' }))));
    parts.push(svg('ellipse', { cx: 60, cy: 112, rx: 44, ry: 6, fill: 'rgba(0,0,0,.45)' }));
    const d = shape();
    const [body, ...rest] = d.split(/ (?=M)/);
    parts.push(svg('path', { d: body, fill: 'url(#' + gid + ')', stroke: hsl(hue, 60, 12), 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    if (rest.length) parts.push(svg('path', { d: rest.join(' '), fill: 'none', stroke: hsl(hue, 55, 14), 'stroke-width': 3, 'stroke-linecap': 'round' }));
    // texture spots
    for (let i = 0; i < 3; i++) parts.push(svg('circle', { cx: 42 + i * 17, cy: (EYE_Y[look.shape] || 60) + 22 + (i % 2) * 6, r: 3 + (i % 2), fill: hsl(hue, 40, 70, 0.18) }));
    if (look.horns) {
      parts.push(svg('path', { d: 'M40 44 C30 30 30 18 36 10 C40 24 46 34 50 40 Z M80 44 C90 30 90 18 84 10 C80 24 74 34 70 40 Z', fill: '#e8dcc0', stroke: '#3a2e1c', 'stroke-width': 1.5 }));
    }
    if (look.crown) {
      parts.push(svg('path', { d: 'M40 14 L46 2 L53 12 L60 0 L67 12 L74 2 L80 14 Z', fill: '#f2c14e', stroke: '#6b4a10', 'stroke-width': 1.5 }));
    }
    const n = look.eyes || 0, ey = EYE_Y[look.shape] || 60;
    const big = look.shape === 'eye' && n === 1;
    for (let i = 0; i < n; i++) {
      const spread = n === 1 ? 0 : 26 / Math.max(1, n - 1) * 1.6;
      const cx = 60 + (i - (n - 1) / 2) * Math.min(spread, 22);
      const cy = ey + (n > 3 ? (i % 2) * 10 - 5 : 0);
      const r = big ? 18 : n > 3 ? 5 : 7;
      parts.push(svg('circle', { cx, cy, r: r * 1.9, fill: 'url(#' + gid + 'e)', opacity: 0.55, class: 'eye-glow' }));
      parts.push(svg('circle', { cx, cy, r, fill: '#ffe9a8' }));
      parts.push(svg('ellipse', { cx, cy, rx: r * 0.35, ry: r * 0.8, fill: '#2a1206' }));
    }
    return svg('svg', { viewBox: '0 0 120 120', class: 'enemy-art', 'aria-hidden': 'true' }, parts);
  }

  // ---------- cards ----------
  const EL_GLYPH = { neutral: '◇', fire: '🔥', frost: '❄', storm: '⚡', shadow: '☾' };
  const TYPE_GLYPH = { atk: '⚔', skl: '🛡', pow: '✦', status: '✕', curse: '☠' };

  /**
   * @param {{id:string, up?:number}} inst
   * @param {{cost?:number, mod?:object, playable?:boolean, small?:boolean, price?:number}} [o]
   */
  /** Unique procedural sigil per card: element-tinted rings/rays seeded by the card id. */
  const sigilCache = {};
  function sigil(cv) {
    const key = cv.id + (cv.upgraded ? '+' : '');
    if (sigilCache[key]) return sigilCache[key].cloneNode(true);
    const r = LS.rngFor('sigil', cv.id);
    const col = (LS.ELEMENTS[cv.el] || LS.ELEMENTS.neutral).color;
    const parts = [];
    const n = 3 + r.int(6), rot = r.int(360), inner = 6 + r.int(8), outer = 16 + r.int(10);
    // rays / petals
    for (let i = 0; i < n; i++) {
      const a = (rot + (360 / n) * i) * Math.PI / 180;
      const x1 = 50 + Math.cos(a) * inner, y1 = 30 + Math.sin(a) * inner * 0.8;
      const x2 = 50 + Math.cos(a) * outer, y2 = 30 + Math.sin(a) * outer * 0.8;
      parts.push(svg('line', { x1, y1, x2, y2, stroke: col, 'stroke-width': 1.4 + r.int(3) * 0.6, 'stroke-linecap': 'round', opacity: 0.85 }));
    }
    const rings = 1 + r.int(3);
    for (let i = 0; i < rings; i++) parts.push(svg('ellipse', { cx: 50, cy: 30, rx: inner + i * 5, ry: (inner + i * 5) * 0.8, fill: 'none', stroke: col, 'stroke-width': 0.8, opacity: 0.5 - i * 0.12, 'stroke-dasharray': r.chance(0.5) ? '2 2' : null }));
    const shape = cv.type === 'atk' ? 'M50 18 L56 30 L50 42 L44 30 Z' : cv.type === 'skl' ? 'M50 20 L58 24 L57 35 L50 41 L43 35 L42 24 Z' : cv.type === 'pow' ? 'M50 17 L53 27 L63 30 L53 33 L50 43 L47 33 L37 30 L47 27 Z' : 'M44 24 L56 36 M56 24 L44 36';
    parts.push(svg('path', { d: shape, fill: cv.type === 'status' || cv.type === 'curse' ? 'none' : col, stroke: '#fff', 'stroke-width': 0.8, opacity: 0.95 }));
    if (cv.upgraded) parts.push(svg('circle', { cx: 50, cy: 30, r: outer + 3, fill: 'none', stroke: '#ffe08a', 'stroke-width': 0.7, opacity: 0.7 }));
    const el = svg('svg', { viewBox: '0 0 100 60', class: 'card-sigil', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid meet' }, parts);
    sigilCache[key] = el;
    return el.cloneNode(true);
  }

  function card(inst, o) {
    o = o || {};
    const cv = LS.cardView(inst);
    const el = LS.ELEMENTS[cv.el] || LS.ELEMENTS.neutral;
    const cost = o.cost != null ? o.cost : cv.cost;
    const costTxt = cv.unplayable ? '' : cost < 0 ? 'X' : String(cost);
    const desc = LS.describe(cv, o.mod);
    const node = h('div.card.t-' + cv.type + '.r-' + cv.rar + (cv.upgraded ? '.upg' : '') + (o.playable === false ? '.unplayable' : ''),
      { style: { '--el': el.color }, dataset: { id: cv.id } },
      h('div.card-cost' + (o.cost != null && o.cost !== cv.cost && cv.cost >= 0 ? '.changed' : ''), null, costTxt),
      h('div.card-name', null, cv.name),
      h('div.card-art', { 'aria-hidden': 'true' },
        sigil(cv),
        h('span.card-el', null, EL_GLYPH[cv.el] || '◇'),
        h('span.card-type-glyph', null, TYPE_GLYPH[cv.type] || '')),
      h('div.card-type', null, (LS.ELEMENTS[cv.el] ? LS.ELEMENTS[cv.el].name : '') + '・' + (LS.TYPES[cv.type] || '')),
      h('div.card-desc', null, h('span.card-desc-in', null, renderDesc(desc))),
      o.price != null ? h('div.card-price', null, '💰' + o.price) : null);
    node.setAttribute('aria-label', cv.name + ' コスト' + (costTxt || 'なし') + ' ' + desc);
    return node;
  }
  /** highlight ⟨+n⟩ / ⟨-n⟩ live numbers */
  function renderDesc(desc) {
    const out = [];
    const re = /⟨([+-])(\d+)⟩/g;
    let last = 0, m;
    while ((m = re.exec(desc))) {
      if (m.index > last) out.push(desc.slice(last, m.index));
      out.push(h('b.' + (m[1] === '+' ? 'buffed' : 'nerfed'), null, m[2]));
      last = re.lastIndex;
    }
    if (last < desc.length) out.push(desc.slice(last));
    return out;
  }

  function relicBadge(id, extra) {
    const r = LS.RELICS[id];
    const b = h('button.relic', { type: 'button', 'aria-label': r.name + ': ' + r.desc }, r.icon || '◆');
    U.tip(b, r.name, r.desc);
    b.addEventListener('click', (e) => { if (window.matchMedia('(hover: none)').matches || extra) { e.stopPropagation(); U.modal(r.icon + ' ' + r.name, h('p', null, r.desc)); } });
    return b;
  }

  U.art = { enemyArt, card, relicBadge, renderDesc, EL_GLYPH };
})(globalThis.UI = globalThis.UI || {});
