/* Map screen: vertical branching map, boss at top. */
(function (U) {
  'use strict';
  const { h, svg } = U;
  const app = U.app;
  const ROW_H = 74, TOP = 110, BOTTOM = 50;

  function jitter(id, k) {
    let x = 0;
    for (let i = 0; i < id.length; i++) x = (x * 31 + id.charCodeAt(i) * (k + 3)) % 997;
    return (x / 997 - 0.5);
  }

  function mapScreen(root, run) {
    app.keyHandler = null;
    const m = run.map;
    const H = TOP + (m.rows - 1) * ROW_H + BOTTOM;
    const W = 700;
    const pos = (n) => ({ x: ((n.col + 0.5) / m.cols) * W + jitter(n.id, 1) * 30, y: TOP + (m.rows - 1 - n.row) * ROW_H + jitter(n.id, 2) * 16 });
    const bossPos = { x: W / 2, y: 48 };
    const avail = LS.Run.availableNodes(run);
    const visited = new Set(run.path);
    const nodes = Object.values(m.nodes);

    const edges = [];
    for (const n of nodes) {
      const a = pos(n);
      const targets = n.row === m.rows - 1 ? [['boss', bossPos]] : n.next.map((id) => [id, pos(m.nodes[id])]);
      for (const [tid, b] of targets) {
        const walked = visited.has(n.id) && (visited.has(tid)) && run.path.indexOf(tid) === run.path.indexOf(n.id) + 1;
        const live = run.pos === n.id && avail.indexOf(tid) >= 0;
        edges.push(svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'edge' + (walked ? ' walked' : '') + (live ? ' live' : '') }));
      }
    }
    const board = h('div.map-board', { style: { height: H + 'px' } },
      svg('svg', { class: 'map-edges', viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, edges));

    const place = (el, p) => { el.style.left = (p.x / W * 100) + '%'; el.style.top = p.y + 'px'; };
    for (const n of nodes) {
      const t = LS.NODE_TYPES[n.type];
      const can = avail.indexOf(n.id) >= 0;
      const cls = 'map-node.n-' + n.type + (can ? '.avail' : '') + (visited.has(n.id) ? '.visited' : '') + (run.pos === n.id ? '.here' : '');
      const b = h('button.' + cls, { type: 'button', disabled: !can, 'aria-label': t.name + (can ? '（選択可能）' : ''), onclick: () => go(n.id) }, h('span', null, t.icon));
      U.tip(b, t.name, can ? 'ここへ進む' : '');
      place(b, pos(n));
      board.appendChild(b);
    }
    const bossCan = avail.indexOf('boss') >= 0;
    const bossDef = LS.ENEMIES[LS.ENCOUNTERS[run.act].boss[0][0]];
    const bossBtn = h('button.map-node.n-boss' + (bossCan ? '.avail' : ''), { type: 'button', disabled: !bossCan, 'aria-label': 'ボス: ' + bossDef.name, onclick: () => go('boss') },
      U.art.enemyArt(bossDef, 'mapboss'), h('em', null, bossDef.name));
    place(bossBtn, bossPos);
    board.appendChild(bossBtn);

    const scroller = h('div.map-scroll', null, board);
    root.appendChild(h('div.map-head', null,
      h('h2', null, '第' + run.act + '層 ' + ['', '苔むす回廊', '硝子の書庫', '星喰いの頂'][run.act]),
      h('p.small', null, avail.length ? '光っているマスを選んで進もう' : '')));
    root.appendChild(scroller);
    root.appendChild(h('div.map-legend', null, Object.keys(LS.NODE_TYPES).filter((k) => k !== 'boss').map((k) => h('span', null, LS.NODE_TYPES[k].icon + LS.NODE_TYPES[k].name))));

    // scroll so the selectable nodes are visible
    requestAnimationFrame(() => {
      const target = board.querySelector('.map-node.avail') || board.querySelector('.map-node.here');
      if (target) scroller.scrollTop = Math.max(0, target.offsetTop - scroller.clientHeight * 0.6);
      else scroller.scrollTop = scroller.scrollHeight;
    });

    function go(id) {
      U.audio.play('click');
      app.act(() => LS.Run.chooseNode(run, id));
      if (run.phase === 'combat') U.audio.play('turn');
    }
  }

  app.screens.map = mapScreen;
})(globalThis.UI = globalThis.UI || {});
