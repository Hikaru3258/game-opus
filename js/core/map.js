/* Branching map generation (layered DAG, non-crossing paths). */
(function (G) {
  'use strict';
  const ROWS = 12, COLS = 7, PATHS = 5;
  const CHEST_ROW = 6;

  function generate(seed, act) {
    const r = G.rngFor(seed, 'map', act);
    const nodes = {};
    const edges = new Set();
    const id = (row, col) => row + '-' + col;
    const ensure = (row, col) => (nodes[id(row, col)] = nodes[id(row, col)] || { id: id(row, col), row, col, type: null, next: [] });
    const starts = [];
    for (let p = 0; p < PATHS; p++) {
      let col = r.int(COLS);
      if (p === 1) { let tries = 0; while (starts.indexOf(col) >= 0 && tries++ < 20) col = r.int(COLS); }
      starts.push(col);
      ensure(0, col);
      for (let row = 0; row < ROWS - 1; row++) {
        const opts = r.shuffle([-1, 0, 1]).map((d) => col + d).filter((c) => c >= 0 && c < COLS);
        let nc = null;
        for (const c of opts) {
          const crossing = (c > col && edges.has(id(row, col + 1) + '>' + id(row + 1, col))) ||
            (c < col && edges.has(id(row, col - 1) + '>' + id(row + 1, col)));
          if (!crossing) { nc = c; break; }
        }
        if (nc == null) nc = col;
        const a = ensure(row, col), b = ensure(row + 1, nc);
        const key = a.id + '>' + b.id;
        if (!edges.has(key)) { edges.add(key); a.next.push(b.id); }
        col = nc;
      }
    }
    for (const k of Object.keys(nodes)) nodes[k].next.sort();
    assignTypes(nodes, r, act);
    return { act, rows: ROWS, cols: COLS, nodes };
  }

  function parentsOf(nodes, n) {
    return Object.values(nodes).filter((p) => p.next.indexOf(n.id) >= 0);
  }

  function assignTypes(nodes, r, act) {
    const list = Object.values(nodes).sort((a, b) => a.row - b.row || a.col - b.col);
    const NO_REPEAT = ['elite', 'rest', 'shop'];
    for (const n of list) {
      if (n.row === 0) { n.type = 'combat'; continue; }
      if (n.row === ROWS - 1) { n.type = 'rest'; continue; }
      if (n.row === CHEST_ROW) { n.type = 'chest'; continue; }
      const parents = parentsOf(nodes, n);
      const siblingTypes = [];
      for (const p of parents) for (const s of p.next) if (s !== n.id && nodes[s].type) siblingTypes.push(nodes[s].type);
      let t = null;
      for (let tries = 0; tries < 15; tries++) {
        const w = [['combat', 46], ['event', 22], ['shop', n.row >= 2 ? 7 : 0], ['elite', n.row >= 4 ? (act === 1 ? 9 : 12) : 0], ['rest', n.row >= 4 && n.row <= ROWS - 3 ? 12 : 0]];
        t = r.weighted(w);
        const badParent = NO_REPEAT.indexOf(t) >= 0 && parents.some((p) => p.type === t);
        const badSibling = NO_REPEAT.indexOf(t) >= 0 && siblingTypes.indexOf(t) >= 0;
        const preRest = t === 'rest' && n.row === ROWS - 2;
        if (!badParent && !badSibling && !preRest) break;
        t = 'combat';
      }
      n.type = t;
    }
  }

  G.MapGen = { generate, ROWS, COLS };
  G.NODE_TYPES = {
    combat: { name: '戦闘', icon: '⚔' }, elite: { name: 'エリート', icon: '💀' }, event: { name: 'イベント', icon: '❓' },
    shop: { name: '店', icon: '💰' }, rest: { name: '休憩', icon: '🔥' }, chest: { name: '宝箱', icon: '🎁' }, boss: { name: 'ボス', icon: '👑' },
  };
})(globalThis.LS = globalThis.LS || {});
