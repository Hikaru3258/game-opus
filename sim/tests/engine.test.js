/* Unit / integration tests: node --test sim/tests */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const LS = require('../load.js');
const { playRun } = require('../runner.js');

const DIFF = { hpMul: 1, dmgMul: 1 };
function combatWith(hand, enemies, extra) {
  const c = LS.Combat.create(Object.assign({
    deck: hand.map((id) => ({ id, up: 0 })), hp: 70, maxHp: 70, relics: [], enemies: enemies || ['caveLizard'],
    rngState: LS.rngState('test'), diff: DIFF,
  }, extra || {}));
  // force the exact hand
  const pool = c.hand.concat(c.draw, c.disc);
  const all = hand.map((id) => pool.splice(pool.findIndex((x) => x.id === id), 1)[0]);
  c.hand = all.slice(0, Math.min(10, all.length));
  c.draw = all.slice(c.hand.length);
  c.disc = [];
  c.p.energy = 10;
  LS.Combat.flush(c);
  return c;
}

test('rng is deterministic per seed and differs across seeds', () => {
  const a = LS.rngFor('X'), b = LS.rngFor('X'), c = LS.rngFor('Y');
  const sa = [a.next(), a.next(), a.next()], sb = [b.next(), b.next(), b.next()], sc = [c.next(), c.next(), c.next()];
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  for (const v of sa) assert.ok(v >= 0 && v < 1);
});

test('damage applies strength, weak and vulnerable; block absorbs', () => {
  const c = combatWith(['strike']);
  const e = c.en[0];
  assert.equal(LS.Combat.attackDamage(c, c.p, e, 6), 6);
  c.p.st.str = 2;
  assert.equal(LS.Combat.attackDamage(c, c.p, e, 6), 8);
  c.p.st.weak = 1;
  assert.equal(LS.Combat.attackDamage(c, c.p, e, 6), 6); // floor(8*0.75)
  e.st.vuln = 1;
  assert.equal(LS.Combat.attackDamage(c, c.p, e, 6), 9); // floor(8*0.75*1.5)
  delete c.p.st.str; delete c.p.st.weak; delete e.st.vuln;
  e.block = 4;
  const hp = e.hp;
  assert.ok(LS.Combat.play(c, 0, e.uid));
  assert.equal(e.block, 0);
  assert.equal(e.hp, hp - 2);
});

test('burn ticks at start of enemy turn and decays', () => {
  const c = combatWith(['ignite', 'defend'], ['cultist']);
  const e = c.en[0];
  LS.Combat.play(c, 0, e.uid);
  assert.equal(e.st.burn, 6);
  const hp = e.hp;
  LS.Combat.endTurn(c);
  assert.equal(e.hp, hp - 6);
  assert.equal(e.st.burn, 5);
});

test('every collectible card can be played (and upgraded version) without errors', () => {
  for (const card of LS.CARD_LIST) {
    for (const up of [0, 1]) {
      const c = combatWith([card.id, 'strike', 'defend', 'kindle', 'shade'], ['mossSlime', 'wisp']);
      c.hand[0].up = up;
      c.p.st.charge = 3;
      c.en[0].st.burn = 3;
      const before = c.hand.length;
      const ok = LS.Combat.play(c, 0, c.en[0].uid);
      const cv = LS.cardView({ id: card.id, up });
      assert.equal(ok, !cv.unplayable, card.id + (up ? '+' : '') + ' playability');
      if (ok) assert.ok(c.hand.length <= LS.Combat.HAND_MAX && before >= 1);
      assert.ok(Number.isFinite(c.p.hp) && Number.isFinite(c.en[0].hp));
      LS.Combat.endTurn(c);
    }
  }
});

test('every card has non-empty generated text', () => {
  for (const card of LS.CARD_LIST) {
    for (const up of [0, 1]) {
      const t = LS.describe(LS.cardView({ id: card.id, up }));
      assert.ok(typeof t === 'string' && t.length > 0, card.id);
      assert.ok(!/undefined|NaN/.test(t), card.id + ': ' + t);
    }
  }
});

test('there are at least 80 collectible cards, 10+ normal enemies and 3 bosses', () => {
  const collectible = LS.CARD_LIST.filter((c) => ['basic', 'common', 'uncommon', 'rare'].indexOf(c.rar) >= 0);
  assert.ok(collectible.length >= 80, 'cards: ' + collectible.length);
  const enemies = Object.values(LS.ENEMIES);
  assert.ok(enemies.filter((e) => !e.elite && !e.boss && !e.minion).length >= 10);
  assert.equal(enemies.filter((e) => e.boss).length, 3);
});

test('every enemy move executes and every enemy AI picks valid moves for 30 turns', () => {
  for (const id of Object.keys(LS.ENEMIES)) {
    const c = combatWith(Array(10).fill('defend'), [id]);
    c.p.hp = c.p.maxHp = 9999;
    for (let t = 0; t < 30 && !c.result; t++) {
      for (const e of c.en) if (!e.dead) assert.ok(e.move === 'sleep' || e.move === 'rouse' || LS.ENEMIES[e.id].moves[e.move], id + ' move ' + e.move);
      LS.Combat.endTurn(c);
      c.p.hp = 9999;
    }
    // execute every move directly
    for (const m of Object.keys(LS.ENEMIES[id].moves)) {
      const k = combatWith(['defend'], [id]);
      k.en[0].move = m;
      delete k.en[0].st.asleep;
      LS.Combat.endTurn(k);
    }
  }
});

test('enemy intent reflects strength, weak and vulnerable', () => {
  const c = combatWith(['defend'], ['caveLizard']);
  const e = c.en[0];
  e.move = 'chomp';
  assert.equal(LS.Combat.intent(c, e).total, 11);
  e.st.str = 3;
  assert.equal(LS.Combat.intent(c, e).total, 14);
  e.st.weak = 1;
  assert.equal(LS.Combat.intent(c, e).total, 10);
  c.p.st.vuln = 1;
  assert.equal(LS.Combat.intent(c, e).total, 15);
});

test('map: every node reachable from row 0, all paths lead to the last row', () => {
  for (let act = 1; act <= 3; act++) {
    for (let s = 0; s < 50; s++) {
      const m = LS.MapGen.generate('M' + s, act);
      const nodes = Object.values(m.nodes);
      const reach = new Set(nodes.filter((n) => n.row === 0).map((n) => n.id));
      for (let r = 0; r < m.rows; r++) for (const n of nodes.filter((x) => x.row === r && reach.has(x.id))) n.next.forEach((x) => reach.add(x));
      assert.equal(reach.size, nodes.length);
      for (const n of nodes) {
        if (n.row < m.rows - 1) assert.ok(n.next.length > 0, 'dead end');
        assert.ok(LS.NODE_TYPES[n.type], 'type ' + n.type);
      }
      assert.ok(nodes.filter((n) => n.row === m.rows - 1).every((n) => n.type === 'rest'));
    }
  }
});

test('same seed produces the same map and encounters', () => {
  const a = LS.Run.newRun({ seed: 'SAME', diff: 'normal' }), b = LS.Run.newRun({ seed: 'SAME', diff: 'normal' });
  assert.equal(JSON.stringify(a.map), JSON.stringify(b.map));
  const id = LS.Run.availableNodes(a)[0];
  LS.Run.chooseNode(a, id); LS.Run.chooseNode(b, id);
  assert.deepEqual(a.combat.en.map((e) => [e.id, e.hp]), b.combat.en.map((e) => [e.id, e.hp]));
  assert.deepEqual(a.combat.hand, b.combat.hand);
});

test('save / load round trip mid-combat keeps playing identically', () => {
  const run = LS.Run.newRun({ seed: 'SAVE', diff: 'normal' });
  LS.Run.chooseNode(run, LS.Run.availableNodes(run)[0]);
  const copy = LS.Run.deserialize(LS.Run.serialize(run));
  LS.Run.playCard(run, 0, run.combat.en[0].uid); LS.Run.endTurn(run);
  LS.Run.playCard(copy, 0, copy.combat.en[0].uid); LS.Run.endTurn(copy);
  assert.equal(LS.Run.serialize(run), LS.Run.serialize(copy));
  assert.throws(() => LS.Run.deserialize('{"v":999}'));
  assert.throws(() => LS.Run.deserialize('not json'));
});

test('bot full runs: deterministic and free of crashes / invariant violations', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let i = 0; i < 6; i++) {
      const a = playRun('UT' + i, diff), b = playRun('UT' + i, diff);
      assert.deepEqual(a.issues, [], diff + ' UT' + i + ' ' + JSON.stringify(a.issues[0]));
      assert.equal(JSON.stringify(a), JSON.stringify(b), 'determinism ' + diff + i);
    }
  }
});

test('shop, rest and every event choice operate on valid state', () => {
  const run = LS.Run.newRun({ seed: 'SHOP', diff: 'normal' });
  run.gold = 999;
  run.phase = 'map';
  // force a shop node
  const first = LS.Run.availableNodes(run)[0];
  run.map.nodes[first].type = 'shop';
  LS.Run.chooseNode(run, first);
  assert.equal(run.phase, 'shop');
  assert.ok(LS.Run.buy(run, 'cards', 0));
  assert.ok(!LS.Run.buy(run, 'cards', 0), 'cannot buy sold item');
  assert.ok(LS.Run.shopRemove(run));
  assert.equal(run.phase, 'pick');
  const n = run.deck.length;
  assert.ok(LS.Run.pickCard(run, run.deck[0].uid));
  assert.equal(run.deck.length, n - 1);
  assert.equal(run.phase, 'shop');
  assert.ok(LS.Run.leaveShop(run));
  run.phase = 'rest';
  run.hp = 10;
  assert.ok(LS.Run.restHeal(run));
  assert.equal(run.hp, 10 + LS.Run.restHealAmount(run));
  // run every event choice on a fresh run
  for (const ev of LS.EVENT_LIST) {
    ev.choices.forEach((ch, i) => {
      const r = LS.Run.newRun({ seed: 'EV' + ev.id + i, diff: 'normal' });
      r.gold = 500;
      r.phase = 'event';
      r.event = { id: ev.id, msg: null, done: false };
      if (ch.cond && !ch.cond(r)) return;
      assert.ok(LS.Run.eventChoose(r, i), ev.id + ' choice ' + i);
      assert.ok(typeof r.event.msg === 'string');
      assert.ok(LS.Run.eventContinue(r));
      assert.ok(['map', 'pick', 'cardChoice', 'combat'].indexOf(r.phase) >= 0, ev.id + ' -> ' + r.phase);
    });
  }
});
