/* Combat screen: enemies, player, hand, targeting (tap / drag / keyboard). */
(function (U) {
  'use strict';
  const { h, svg, modal, toast } = U;
  const app = U.app;
  const ui = { sel: null, target: null, potion: null, prevHand: new Set(), combatRef: null };

  const INTENT_ICON = { atk: '⚔', blk: '🛡', buff: '⬆', debuff: '☠', summon: '✚', sleep: '💤', stun: '🧊', special: '✴', unknown: '？' };

  function alive(c) { return c.en.filter((e) => !e.dead); }

  function combat(root, run) {
    const c = run.combat;
    if (ui.combatRef !== c) { ui.combatRef = c; ui.sel = null; ui.target = null; ui.potion = null; ui.prevHand = new Set(); }
    if (ui.target && !c.en.some((e) => e.uid === ui.target && !e.dead)) ui.target = null;
    if (ui.sel && !c.hand.some((x) => x.uid === ui.sel)) ui.sel = null;
    app.potionHandler = (slot) => onPotion(run, slot);
    app.keyHandler = (e) => onKey(e, run);

    const selInst = ui.sel ? c.hand.find((x) => x.uid === ui.sel) : null;
    const targeting = (selInst && LS.Combat.needsTarget(selInst)) || (ui.potion != null && LS.POTIONS[run.potions[ui.potion]] && LS.POTIONS[run.potions[ui.potion]].tgt === 'enemy');

    // ---- enemies ----
    const enemies = h('section.enemies' + (targeting ? '.targeting' : ''), { 'aria-label': '敵' },
      c.en.filter((e) => !e.dead).map((e) => enemyEl(c, e, targeting)));

    // ---- player ----
    const p = c.p;
    const player = h('section#player.player', { dataset: { hp: p.hp, max: p.maxHp, block: p.block }, 'aria-label': 'あなた' },
      h('div.float-anchor'),
      h('div.player-fig', { 'aria-hidden': 'true' }, keeperArt()),
      h('div.player-info', null,
        h('div.hpbar.player-hp', null, h('i', { style: { transform: 'scaleX(' + Math.max(0, p.hp / p.maxHp).toFixed(3) + ')' } }), h('span', null, p.hp + '/' + p.maxHp)),
        h('div.blockbadge' + (p.block > 0 ? '' : '.hidden'), null, '🛡' + p.block),
        statusRow(p.st, 'あなた')));

    const energy = h('div.energy', { 'aria-label': 'エナジー ' + p.energy + '/' + c.maxEnergy, title: 'エナジー' },
      h('b', null, String(p.energy)), h('small', null, '/' + c.maxEnergy));
    const piles = h('div.piles', null,
      pileBtn('山札', c.draw, '🂠', true), pileBtn('捨て札', c.disc, '♻'), pileBtn('廃棄', c.exh, '✖'));
    const playable = c.hand.some((x, i) => LS.Combat.canPlay(c, i));
    const endBtn = h('button.btn.end-turn' + (!playable ? '.pulse' : ''), { type: 'button', onclick: () => endTurn(run), 'aria-keyshortcuts': 'E' }, 'ターン終了');

    // ---- hand ----
    const tgtEnemy = currentTarget(c);
    const mod = {
      dmg: (v) => LS.Combat.attackDamage(c, c.p, tgtEnemy, v),
      blk: (v) => LS.Combat.cardBlock(c, v),
    };
    const n = c.hand.length;
    const hand = h('section.hand', { 'aria-label': '手札', style: { '--n': n } }, c.hand.map((inst, i) => {
      const canPlay = LS.Combat.canPlay(c, i);
      const cardEl = U.art.card(inst, { cost: LS.Combat.effectiveCost(c, inst), mod, playable: canPlay });
      const isNew = !ui.prevHand.has(inst.uid);
      const slot = h('div.card-slot' + (ui.sel === inst.uid ? '.selected' : '') + (isNew ? '.dealt' : ''), {
        dataset: { uid: inst.uid }, style: { '--i': i, '--off': (i - (n - 1) / 2).toFixed(2), '--d': (isNew ? i * 45 : 0) + 'ms' },
        tabindex: 0, role: 'button', 'aria-pressed': String(ui.sel === inst.uid),
        onclick: () => onCard(run, inst.uid),
      }, h('span.key-hint', { 'aria-hidden': 'true' }, String((i + 1) % 10)), cardEl);
      U.longPress(slot, () => app.cardInfo(inst));
      enableDrag(slot, run, inst.uid);
      return slot;
    }));
    ui.prevHand = new Set(c.hand.map((x) => x.uid));

    // ---- action hint bar ----
    let hint = '';
    if (ui.potion != null) hint = 'ポーションの対象の敵をタップ（Escでキャンセル）';
    else if (selInst) hint = LS.Combat.needsTarget(selInst) ? (alive(c).length === 1 ? 'もう一度タップ or 敵をタップで使用' : '対象の敵をタップ') : 'もう一度タップ or 「使う」で使用';
    const useBtn = selInst && (!LS.Combat.needsTarget(selInst) || tgtEnemy) && ui.potion == null
      ? h('button.btn.primary.use-btn', { type: 'button', onclick: () => playSel(run) }, '使う') : null;
    const bar = h('div.action-bar', null,
      h('div.hint', { role: 'status' }, hint),
      useBtn,
      (selInst || ui.potion != null) ? h('button.btn', { type: 'button', onclick: () => { ui.sel = null; ui.potion = null; app.render(); } }, 'キャンセル') : null);

    root.appendChild(h('div.battlefield' + (c.en.length && LS.ENEMIES[c.en[0].id].boss ? '.boss' : ''), null, enemies, player));
    root.appendChild(h('div.controls', null, h('div.ctl-left', null, energy, piles), bar, h('div.ctl-right', null, endBtn)));
    root.appendChild(hand);
    root.addEventListener('click', (e) => { if (app.busy) { U.skipAnim(); e.stopPropagation(); } }, true);
  }

  function currentTarget(c) {
    const a = alive(c);
    if (ui.target) return a.find((e) => e.uid === ui.target) || null;
    return a.length === 1 ? a[0] : null;
  }

  function enemyEl(c, e, targeting) {
    const def = LS.ENEMIES[e.id];
    const it = LS.Combat.intent(c, e);
    let intentTxt = '';
    if (it && it.n > 0) intentTxt = it.dmg + (it.n > 1 ? '×' + it.n : '');
    const icons = it ? Array.from(new Set(it.tags.length ? it.tags : [it.kind])).map((t) => INTENT_ICON[t] || '？').join('') : '';
    const intent = h('div.intent.k-' + (it ? it.kind : 'none'), { 'aria-label': '予告: ' + (it ? it.name + ' ' + intentTxt : '') },
      h('span.ic', null, icons), intentTxt ? h('b', null, intentTxt) : null);
    U.tip(intent, () => ({ title: it ? it.name : '', text: intentDesc(it) }));
    const el = h('div.enemy' + (ui.target === e.uid ? '.targeted' : '') + (def.boss ? '.is-boss' : def.elite ? '.is-elite' : ''), {
      dataset: { uid: e.uid, hp: e.hp, max: e.maxHp, block: e.block }, tabindex: targeting ? 0 : -1,
      role: 'button', 'aria-label': e.name + ' HP' + e.hp + '/' + e.maxHp,
      onclick: (ev) => { ev.stopPropagation(); onEnemy(app.run, e.uid); },
    },
    h('div.float-anchor'), intent,
    h('div.enemy-fig', null, U.art.enemyArt(def, e.uid)),
    h('div.enemy-name', null, e.name),
    h('div.hpbar', null, h('i', { style: { transform: 'scaleX(' + Math.max(0, e.hp / e.maxHp).toFixed(3) + ')' } }), h('span', null, e.hp + '/' + e.maxHp)),
    h('div.blockbadge' + (e.block > 0 ? '' : '.hidden'), null, '🛡' + e.block),
    statusRow(e.st, e.name));
    return el;
  }

  function intentDesc(it) {
    if (!it) return '';
    const parts = [];
    if (it.n > 0) parts.push(it.dmg + 'ダメージ' + (it.n > 1 ? '×' + it.n + '回（計' + it.total + '）' : ''));
    const map = { blk: 'ブロックを得る', buff: '自身を強化', debuff: 'あなたを弱体化', summon: '仲間を呼ぶ', sleep: '眠っている', stun: '行動できない', special: '特殊な行動' };
    for (const t of new Set(it.tags)) if (map[t]) parts.push(map[t]);
    return parts.join('・');
  }

  function statusRow(st, who) {
    const ids = Object.keys(st).filter((k) => LS.STATUS[k] && k !== 'strDown');
    if (!ids.length) return h('div.statuses.empty');
    const row = h('div.statuses', null, ids.map((k) => {
      const s = LS.STATUS[k];
      const chip = h('span.st.' + s.kind + (st[k] < 0 ? '.neg' : ''), { tabindex: 0, 'aria-label': s.name + ' ' + st[k] }, s.icon, h('small', null, String(st[k])));
      U.tip(chip, s.name + ' ' + st[k], s.desc.replace('{v}', st[k]));
      return chip;
    }));
    row.addEventListener('click', (e) => {
      if (!window.matchMedia('(hover: none)').matches) return;
      e.stopPropagation();
      modal(who + 'の状態', h('div.st-list', null, ids.map((k) => h('p', null, h('b', null, LS.STATUS[k].icon + ' ' + LS.STATUS[k].name + ' ' + st[k] + ': '), LS.STATUS[k].desc.replace('{v}', st[k])))));
    });
    return row;
  }

  function pileBtn(name, cards, icon, shuffle) {
    return h('button.pile', { type: 'button', 'aria-label': name + ' ' + cards.length + '枚', onclick: () => app.showDeck(cards, name + '（' + cards.length + '枚）' + (shuffle ? '・順不同' : ''), { keepOrder: !shuffle }) },
      h('span', null, icon), h('b', null, String(cards.length)), h('small', null, name));
  }

  function keeperArt() {
    return svg('svg', { viewBox: '0 0 100 120' },
      svg('defs', null, svg('radialGradient', { id: 'lanternGlow' }, svg('stop', { offset: '0%', 'stop-color': '#ffe7a0' }), svg('stop', { offset: '100%', 'stop-color': 'rgba(255,170,60,0)' }))),
      svg('ellipse', { cx: 50, cy: 114, rx: 30, ry: 5, fill: 'rgba(0,0,0,.45)' }),
      svg('path', { d: 'M50 10 C66 10 72 26 70 38 L82 110 L18 110 L30 38 C28 26 34 10 50 10 Z', fill: '#2b2f52', stroke: '#11132a', 'stroke-width': 2 }),
      svg('path', { d: 'M38 30 C40 20 60 20 62 30 L60 42 L40 42 Z', fill: '#0b0c1c' }),
      svg('circle', { cx: 45, cy: 35, r: 1.8, fill: '#ffd27a' }), svg('circle', { cx: 55, cy: 35, r: 1.8, fill: '#ffd27a' }),
      svg('path', { d: 'M70 60 L84 72', stroke: '#11132a', 'stroke-width': 3 }),
      svg('circle', { class: 'lantern-glow', cx: 86, cy: 82, r: 22, fill: 'url(#lanternGlow)' }),
      svg('rect', { x: 80, y: 72, width: 12, height: 16, rx: 3, fill: '#ffcf6b', stroke: '#6b4a10', 'stroke-width': 1.5 }));
  }

  // ---------- interactions ----------
  function onCard(run, uid) {
    if (app.busy) return;
    const c = run.combat;
    const idx = c.hand.findIndex((x) => x.uid === uid);
    if (idx < 0) return;
    ui.potion = null;
    if (!LS.Combat.canPlay(c, idx)) {
      const cv = LS.cardView(c.hand[idx]);
      U.audio.play('error');
      toast(cv.unplayable ? 'このカードは使えません' : 'エナジーが足りません', 'warn');
      return;
    }
    if (ui.sel === uid) { playSel(run); return; }
    ui.sel = uid;
    U.audio.play('click');
    app.render();
  }

  function onEnemy(run, uid) {
    if (app.busy || !run.combat) return;
    const c = run.combat;
    if (ui.potion != null) { usePotion(run, ui.potion, uid); return; }
    const inst = ui.sel ? c.hand.find((x) => x.uid === ui.sel) : null;
    if (inst && LS.Combat.needsTarget(inst)) { ui.target = uid; playSel(run); return; }
    ui.target = uid;
    if (!inst && window.matchMedia('(hover: none)').matches) {
      const e = c.en.find((x) => x.uid === uid);
      const it = LS.Combat.intent(c, e);
      modal(e.name, h('div.st-list', null, h('p', null, h('b', null, '予告: ' + (it ? it.name : '') + ' '), intentDesc(it)),
        Object.keys(e.st).filter((k) => LS.STATUS[k]).map((k) => h('p', null, h('b', null, LS.STATUS[k].icon + LS.STATUS[k].name + ' ' + e.st[k] + ': '), LS.STATUS[k].desc.replace('{v}', e.st[k])))));
    }
    app.render();
  }

  function playSel(run, forcedTarget) {
    const c = run.combat;
    const idx = c.hand.findIndex((x) => x.uid === ui.sel);
    if (idx < 0) return;
    const inst = c.hand[idx];
    let tgt = null;
    if (LS.Combat.needsTarget(inst)) {
      const t = forcedTarget ? c.en.find((e) => e.uid === forcedTarget && !e.dead) : currentTarget(c);
      if (!t) { toast('対象の敵を選んでください', 'warn'); return; }
      tgt = t.uid;
    }
    ui.sel = null;
    perform(run, () => LS.Run.playCard(run, idx, tgt));
  }

  function endTurn(run) {
    if (app.busy) return;
    ui.sel = null; ui.potion = null;
    U.audio.play('click');
    perform(run, () => LS.Run.endTurn(run));
  }

  function onPotion(run, slot) {
    if (app.busy) return;
    const pid = run.potions[slot];
    const p = LS.POTIONS[pid];
    modal(p.icon + ' ' + p.name, h('p', null, p.desc), {
      actions: [
        { label: '使う', primary: true, onClick: () => {
          if (p.tgt === 'enemy' && alive(run.combat).length > 1) { ui.potion = slot; ui.sel = null; app.render(); return; }
          usePotion(run, slot, p.tgt === 'enemy' ? alive(run.combat)[0].uid : null);
        } },
        { label: '捨てる', onClick: () => app.act(() => LS.Run.discardPotion(run, slot)) },
        { label: 'やめる' },
      ],
    });
  }
  function usePotion(run, slot, tgt) {
    ui.potion = null;
    perform(run, () => LS.Run.usePotion(run, slot, tgt));
  }

  /** run an engine action, animate its events on the old DOM, then save + re-render */
  async function perform(run, fn) {
    if (app.busy) return;
    let ok = false, events = [];
    try {
      ok = fn();
      if (run.combat) events = LS.Combat.flush(run.combat);
    } catch (e) {
      U.toast('エラー: ' + (e && e.message), 'error');
      if (window.console) console.error(e);
    }
    if (!ok && !events.length) { app.save(); app.render(); return; }
    app.busy = true;
    document.body.classList.add('animating');
    try { await U.fx.playEvents(events); } catch (e) { /* animation errors are non-fatal */ }
    app.busy = false;
    document.body.classList.remove('animating');
    if (run.phase === 'reward') U.audio.play('victory');
    app.save();
    app.render();
  }

  function onKey(e, run) {
    if (app.busy) { if (e.key === ' ' || e.key === 'Enter') U.skipAnim(); return; }
    const c = run.combat;
    if (!c || e.target.tagName === 'INPUT') return;
    const a = alive(c);
    if (/^[0-9]$/.test(e.key)) {
      const i = e.key === '0' ? 9 : +e.key - 1;
      if (c.hand[i]) onCard(run, c.hand[i].uid);
      e.preventDefault();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Tab') {
      if (!a.length) return;
      e.preventDefault();
      const cur = a.findIndex((x) => x.uid === ui.target);
      const dir = e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1;
      ui.target = a[(cur + dir + a.length) % a.length].uid;
      app.render();
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (ui.potion != null && ui.target) { usePotion(run, ui.potion, ui.target); e.preventDefault(); return; }
      if (ui.sel) { playSel(run); e.preventDefault(); }
    } else if (e.key === 'e' || e.key === 'E') { endTurn(run); e.preventDefault(); }
    else if (e.key === 'Escape') { ui.sel = null; ui.potion = null; app.render(); }
  }

  // ---------- drag to play (mouse / pen / touch) ----------
  function enableDrag(slot, run, uid) {
    let start = null, ghost = null, moved = false;
    slot.addEventListener('pointerdown', (e) => {
      if (app.busy || e.button > 0) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      moved = false;
    });
    slot.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!moved && dy < -28 && Math.abs(dy) > Math.abs(dx)) {
        const c = run.combat, idx = c.hand.findIndex((x) => x.uid === uid);
        if (idx < 0 || !LS.Combat.canPlay(c, idx)) { start = null; return; }
        moved = true;
        try { slot.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        ghost = slot.querySelector('.card').cloneNode(true);
        ghost.classList.add('drag-ghost');
        document.body.appendChild(ghost);
        slot.classList.add('dragging');
      }
      if (moved && ghost) {
        ghost.style.transform = 'translate(' + (e.clientX - 60) + 'px,' + (e.clientY - 80) + 'px) rotate(-3deg)';
        const over = enemyAt(e.clientX, e.clientY);
        document.querySelectorAll('.enemy.drop').forEach((x) => x.classList.remove('drop'));
        if (over) over.classList.add('drop');
      }
    });
    const finish = (e) => {
      if (!start) return;
      const wasMoved = moved;
      start = null; moved = false;
      if (ghost) { ghost.remove(); ghost = null; }
      slot.classList.remove('dragging');
      document.querySelectorAll('.enemy.drop').forEach((x) => x.classList.remove('drop'));
      if (!wasMoved || e.type === 'pointercancel') return;
      slot.addEventListener('click', swallow, { capture: true, once: true });
      const c = run.combat, inst = c.hand.find((x) => x.uid === uid);
      if (!inst) return;
      const handTop = document.querySelector('.hand').getBoundingClientRect().top;
      ui.sel = uid;
      if (LS.Combat.needsTarget(inst)) {
        const over = enemyAt(e.clientX, e.clientY);
        if (over) playSel(run, over.dataset.uid);
        else if (alive(c).length === 1 && e.clientY < handTop - 20) playSel(run, alive(c)[0].uid);
        else app.render();
      } else if (e.clientY < handTop - 20) playSel(run);
      else app.render();
    };
    slot.addEventListener('pointerup', finish);
    slot.addEventListener('pointercancel', finish);
  }
  function swallow(e) { e.stopPropagation(); e.preventDefault(); }
  function enemyAt(x, y) {
    for (const el of document.querySelectorAll('.enemy')) {
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el;
    }
    return null;
  }

  app.screens.combat = combat;
})(globalThis.UI = globalThis.UI || {});
