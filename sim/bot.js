/* Heuristic auto-play bot. Uses only the public LS.Run / LS.Combat API (same code as the UI). */
'use strict';
const LS = require('./load.js');

// ---------------- card valuation (deck building) ----------------
const BONUS = {
  // strong / core cards get bonus, situational ones get malus
  pommel: 1.5, parry: 1, cleave: 1.5, bash: 1, twin: 0.5, guardStrike: 0.5, breath: 0.5, poke: -1,
  inflame: 2, ironWill: 1.5, firstAid: 0, secondWind: 1, battleCry: -0.5, bigSwing: 1,
  demonForm: 2, offering: 2, whirl: 2, lanternSoul: 3,
  ember: 1, fireBolt: 1, ignite: 1, flameWard: 1, scorch: 1.5, smolder: 0, inferno: 1, pyre: 1.5, combust: 0.5, fuel: 0.5, cinderStep: 1, fireball: 1.5, hellfire: 2, purgatory: 1, flashFire: 1,
  iceShard: 1, frostWall: 1, chillWind: 1, glacialStrike: 1.5, shatter: 0.5, snowfall: -0.5, calm: 1.5, bodySlam: 0.5, entrench: 0, iceWall: 1, frostbite: 1, blizzard: 2, frostArmor: 1, glacier: 1, absoluteZero: 1, avalanche: 0.5,
  spark: 0, staticField: 0.5, thunderclap: 1.5, arc: 1, quickstep: 0, chainLightning: 1, jolt: 0.5, stormHeart: 1, dynamo: 0, capacitor: 1, insight: 0.5, summonStorm: 0, thunderSpear: 1.5, superconduct: 0.5, judgment: 1, maelstrom: 0,
  shadowStrike: 1, conjure: 0.5, nightVeil: 1, backstab: 1, hex: 0.5, reap: 1, sacrifice: 0, shadowPact: 0.5, bladeDance: 1, voidRend: 0.5, purge: -0.5, blackMist: 1, execute: 1, nightParade: 1, corruption: 0, soulEater: 1,
};
const RAR = { basic: 1, common: 4, uncommon: 5.5, rare: 7, curse: -10, status: -5 };
const FIRE_SYN = ['ember', 'ignite', 'flameWard', 'scorch', 'smolder', 'inferno', 'pyre', 'combust', 'fuel', 'cinderStep', 'fireball', 'hellfire', 'purgatory', 'flashFire', 'kindle'];
const CHARGE_GEN = ['spark', 'staticField', 'thunderclap', 'quickstep', 'stormHeart', 'dynamo', 'capacitor', 'summonStorm', 'thunderSpear'];
const CHARGE_USE = ['arc', 'jolt', 'judgment', 'maelstrom', 'superconduct'];

function cardScore(id, deck, up) {
  const c = LS.CARDS[id];
  let s = (RAR[c.rar] || 3) + (BONUS[id] || 0) + (up ? 1 : 0);
  const ids = deck.map((d) => d.id);
  const count = (list) => ids.filter((x) => list.indexOf(x) >= 0).length;
  const same = ids.filter((x) => x === id).length;
  s -= same * (c.type === 'pow' ? 3 : 1.2);
  if (['combust', 'fuel', 'purgatory', 'inferno', 'pyre'].indexOf(id) >= 0) s += Math.min(3, count(FIRE_SYN) * 0.5) - 1.5;
  if (CHARGE_USE.indexOf(id) >= 0) s += Math.min(3, count(CHARGE_GEN) * 0.75) - 1.5;
  if (CHARGE_GEN.indexOf(id) >= 0 && count(CHARGE_USE)) s += 0.75;
  if (['bodySlam', 'entrench', 'avalanche', 'glacier'].indexOf(id) >= 0) s += Math.min(2, ids.filter((x) => { const k = LS.CARDS[x]; return k.fx.some((f) => f.t === 'blk'); }).length * 0.2) - 1;
  if (['voidRend', 'shadowPact', 'purge', 'corruption'].indexOf(id) >= 0) s += Math.min(2, ids.filter((x) => LS.CARDS[x].exhaust).length * 0.5) - 1;
  if (id === 'shatter') s += Math.min(1.5, count(['iceShard', 'chillWind', 'frostbite', 'blizzard', 'hex', 'blackMist']) * 0.5);
  return s;
}

// ---------------- combat evaluation ----------------
function stv(o, s) { return o.st[s] || 0; }

function turnsLeft(c) {
  let hp = 0;
  for (const e of c.en) if (!e.dead) hp += e.hp;
  return Math.max(1, Math.min(8, Math.ceil(hp / 16)));
}

function evalState(c, Tfixed) {
  if (c.result === 'win') return 1e6 + c.p.hp * 10;
  if (c.result === 'lose') return -1e6;
  const p = c.p;
  const living = c.en.filter((e) => !e.dead);
  let enemyHp = 0, incoming = 0, s = 0;
  for (const e of living) enemyHp += e.hp;
  const T = Tfixed || turnsLeft(c);
  for (const e of living) {
    const it = LS.Combat.intent(c, e);
    incoming += it ? it.total : 0;
    s -= e.hp + e.block * 0.15;
    s -= 5;
    const burn = stv(e, 'burn');
    if (burn) s += Math.min(stv(p, 'pNoDecay') ? burn * T : burn * (burn + 1) / 2, e.hp) * 0.75;
    s += Math.min(stv(e, 'weak'), 4) * 2 + Math.min(stv(e, 'vuln'), 4) * 2.5;
    s -= stv(e, 'str') * 2.5 + stv(e, 'thorns') * 1.5;
  }
  const hpW = p.hp < p.maxHp * 0.35 ? 2.2 : 1.5;
  const unblocked = Math.max(0, incoming - p.block);
  s -= Math.min(unblocked, p.hp) * hpW;
  if (unblocked >= p.hp) s -= 400;
  if (stv(p, 'pGlacier') || stv(p, 'iceWall')) s += Math.min(30, Math.max(0, p.block - incoming)) * 0.5;
  s += p.hp * hpW;
  s += stv(p, 'str') * T * 1.6 + stv(p, 'dex') * T * 1.3 + stv(p, 'charge') * 2.2 + stv(p, 'metal') * T * 1.4 + stv(p, 'thorns') * T * 0.6;
  s += stv(p, 'pInferno') * T * 2 + stv(p, 'pPyre') * T * 2.2 + stv(p, 'pNoDecay') * T * 3 + stv(p, 'pGlacier') * T * 3;
  s += stv(p, 'pFrostArmor') * T * 2.5 + stv(p, 'pStorm') * T * 2.5 + stv(p, 'pDynamo') * T * 1.5 + stv(p, 'pSupercon') * T * 3;
  s += stv(p, 'pShadow') * T * 0.6 + stv(p, 'pBlades') * T * 3 + stv(p, 'pCorrupt') * T * 2 + stv(p, 'pDemon') * T * T * 0.8 + stv(p, 'pEnergy') * T * 4;
  s -= stv(p, 'weak') * 3 + stv(p, 'vuln') * 4 + stv(p, 'frail') * 2 + stv(p, 'burn') * 2;
  s += p.energy * 0.2;
  for (const h of c.hand) {
    const cv = LS.cardView(h);
    s += cv.unplayable ? -0.3 : p.energy > 0 ? 0.6 : 0.2;
  }
  return s;
}

function cloneForSim(c, r) {
  const k = Object.assign({}, c);
  k.p = Object.assign({}, c.p, { st: Object.assign({}, c.p.st) });
  k.en = c.en.map((e) => Object.assign({}, e, { st: Object.assign({}, e.st), hist: e.hist.slice(), mem: Object.assign({}, e.mem) }));
  k.draw = c.draw.slice(); k.hand = c.hand.map((h) => Object.assign({}, h)); k.disc = c.disc.slice(); k.exh = c.exh.slice();
  k.counters = Object.assign({}, c.counters);
  k.rng = [r.int(4294967296), r.int(4294967296), r.int(4294967296), r.int(4294967296)];
  k.ev = [];
  return k;
}

/** all one-step card plays from state c: [{i,t,k(state after),v}] */
function oneStep(c, r, T, base) {
  const out = [];
  const targets = c.en.filter((e) => !e.dead).map((e) => e.uid);
  for (let i = 0; i < c.hand.length; i++) {
    if (!LS.Combat.canPlay(c, i)) continue;
    const tg = LS.Combat.needsTarget(c.hand[i]) ? targets : [null];
    for (const t of tg) {
      const k = cloneForSim(c, r);
      if (!LS.Combat.play(k, i, t)) continue;
      out.push({ kind: 'card', i, t, k, v: evalState(k, T) - base });
    }
  }
  return out;
}

const TOP_K = 3, DEPTH = 3;

function bestAction(run, r) {
  const c = run.combat;
  const T = turnsLeft(c);
  const base = evalState(c, T);
  const cands = oneStep(c, r, T, base);
  // potions
  let inc = 0;
  for (const e of c.en) { const it = LS.Combat.intent(c, e); if (it) inc += it.total; }
  const danger = inc - c.p.block >= c.p.hp * 0.5;
  const potionCost = run.combatKind === 'boss' ? 3 : danger ? 6 : run.combatKind === 'elite' ? 12 : 25;
  const targets = c.en.filter((e) => !e.dead).map((e) => e.uid);
  run.potions.forEach((pid, slot) => {
    if (!pid) return;
    const pd = LS.POTIONS[pid];
    for (const t of pd.tgt === 'enemy' ? targets : [null]) {
      const k = cloneForSim(c, r);
      if (!LS.Combat.usePotion(k, pid, t)) continue;
      cands.push({ kind: 'potion', slot, t, k, v: evalState(k, T) - base - potionCost });
    }
  });
  if (!cands.length) return null;
  cands.sort((a, b) => b.v - a.v);
  // short greedy rollout for the top candidates: value = best prefix within this turn
  for (const cand of cands.slice(0, TOP_K)) {
    if (cand.k.result) continue;
    let st = cand.k, best = cand.v;
    for (let d = 0; d < DEPTH; d++) {
      const nx = oneStep(st, r, T, base);
      if (!nx.length) break;
      let m = nx[0];
      for (const x of nx) if (x.v > m.v) m = x;
      best = Math.max(best, m.v - (cand.kind === 'potion' ? potionCost : 0));
      st = m.k;
      if (st.result) break;
    }
    cand.rv = best;
  }
  let pick = null;
  for (const cand of cands) {
    const v = cand.rv != null ? cand.rv : cand.v;
    if (!pick || v > pick.score) pick = { kind: cand.kind, i: cand.i, slot: cand.slot, t: cand.t, v, score: v };
  }
  return pick && pick.score > 0.05 ? pick : null;
}

// ---------------- non-combat decisions ----------------
function nodeScore(run, node) {
  const type = node === 'boss' ? 'boss' : run.map.nodes[node].type;
  const h = run.hp / run.maxHp;
  switch (type) {
    case 'combat': return run.act === 1 ? 9 : 7;
    case 'elite': return h > 0.75 ? 13 : h > 0.55 ? 3 : -25;
    case 'rest': return h < 0.5 ? 20 : h < 0.7 ? 9 : 5;
    case 'shop': return run.gold >= 160 ? 13 : run.gold >= 90 ? 6 : 1;
    case 'event': return 8;
    case 'chest': return 10;
    default: return 0;
  }
}
function pathValue(run, id, depth) {
  const s = nodeScore(run, id);
  if (depth <= 0 || id === 'boss') return s;
  const n = run.map.nodes[id];
  const next = n.row === run.map.rows - 1 ? [] : n.next;
  let best = 0;
  for (const x of next) best = Math.max(best, pathValue(run, x, depth - 1));
  return s + 0.6 * best;
}

function deckWorst(run, list) {
  return list.slice().sort((a, b) => removePriority(run, b) - removePriority(run, a))[0];
}
function removePriority(run, c) {
  const card = LS.CARDS[c.id];
  if (card.type === 'curse') return 100;
  if (card.type === 'status') return 90;
  if (c.id === 'strike') return 50 - c.up * 10;
  if (c.id === 'defend') return 40 - c.up * 10;
  return 10 - cardScore(c.id, run.deck, c.up);
}
function upgradeBest(run, list) {
  const pref = (c) => (LS.CARDS[c.id].type === 'pow' ? 3 : 0) + cardScore(c.id, run.deck, 0) + (c.id === 'kindle' ? 1 : 0);
  return list.slice().sort((a, b) => pref(b) - pref(a))[0];
}

const EVENT_PREF = {
  altar: (run) => (run.hp > run.maxHp * 0.5 ? 0 : run.deck.some((c) => LS.CARDS[c.id].type === 'curse') ? 1 : 2),
  merchantGhost: () => 0, mirrorSpring: () => 0, voiceInFog: () => 0,
  trappedChest: (run) => (run.hp > 25 ? 0 : 1),
  oldHermit: (run) => (run.hp < run.maxHp * 0.6 ? 0 : 1),
  rustyArmor: () => 0, cursedTome: (run) => (run.hp > 20 ? 1 : 0), gambler: () => 1,
  starDew: (run) => (run.hp < run.maxHp * 0.5 ? 0 : 1),
  warriorGhost: (run) => (run.hp > run.maxHp * 0.75 ? 0 : 1),
  trialOfFlame: (run) => (run.hp > run.maxHp * 0.5 ? 0 : 1),
  prayerHall: (run) => (run.hp < run.maxHp * 0.4 ? 1 : 0),
  wanderingSmith: (run) => (run.gold > 120 ? 1 : 0),
};
const BOSS_RELIC_ORDER = ['starShard', 'abyssEye', 'cursedKey', 'giantHeart', 'sunstone', 'blackStar'];

/** Performs one decision. Returns false if no action possible (stuck). */
function step(run, r, opts) {
  const R = LS.Run;
  switch (run.phase) {
    case 'map': {
      const av = R.availableNodes(run);
      if (!av.length) return false;
      if (opts.chaos && r.chance(opts.chaos)) return R.chooseNode(run, r.pick(av));
      let best = av[0], bv = -Infinity;
      for (const id of av) { const v = pathValue(run, id, 3) + r.next() * 0.5; if (v > bv) { bv = v; best = id; } }
      return R.chooseNode(run, best);
    }
    case 'combat': {
      const a = opts.random || (opts.chaos && r.chance(opts.chaos)) ? randomAction(run, r) : bestAction(run, r);
      if (!a) return R.endTurn(run);
      if (a.kind === 'potion') return R.usePotion(run, a.slot, a.t);
      return R.playCard(run, a.i, a.t);
    }
    case 'reward': {
      const rw = run.reward;
      R.takeGold(run);
      while (rw.relics.length) R.takeRewardRelic(run, 0);
      if (rw.potion) R.takeRewardPotion(run);
      if (!rw.cardTaken) {
        let bi = -1, bs = run.deck.length > 22 ? 6.5 : run.deck.length > 16 ? 5 : 3.8;
        if (opts.noPick) bi = -1;
        else rw.cards.forEach((c, i) => { const s = cardScore(c.id, run.deck, c.up); if (s > bs) { bs = s; bi = i; } });
        if (bi >= 0) R.takeRewardCard(run, bi); else R.skipRewardCards(run);
      }
      return R.leaveReward(run);
    }
    case 'bossRelic': {
      const list = run.bossRelics;
      let bi = -1;
      for (const id of BOSS_RELIC_ORDER) { const i = list.indexOf(id); if (i >= 0) { bi = i; break; } }
      return R.chooseBossRelic(run, bi);
    }
    case 'rest': {
      const h = run.hp / run.maxHp;
      if (h < 0.55 && !R.hasRelic(run, 'sunstone')) return R.restHeal(run);
      if (R.restUpgrade(run)) return true;
      return R.hasRelic(run, 'sunstone') ? R.restLeave(run) : R.restHeal(run);
    }
    case 'pick': {
      const cands = R.pickCandidates(run, run.pick.mode);
      const mode = run.pick.mode;
      const c = mode === 'upgrade' || mode === 'dup' ? upgradeBest(run, cands) : deckWorst(run, cands);
      return R.pickCard(run, c.uid);
    }
    case 'shop': {
      const s = run.shop;
      if (!s.removed && run.gold >= run.removeCost && run.deck.some((c) => removePriority(run, c) >= 40)) return R.shopRemove(run);
      for (let i = 0; i < s.relics.length; i++) if (!s.relics[i].sold && run.gold >= s.relics[i].price) return R.buy(run, 'relics', i);
      let bi = -1, bs = 5.5;
      s.cards.forEach((c, i) => { if (!c.sold && run.gold >= c.price) { const v = cardScore(c.id, run.deck, 0); if (v > bs) { bs = v; bi = i; } } });
      if (bi >= 0 && !opts.noPick) return R.buy(run, 'cards', bi);
      for (let i = 0; i < s.potions.length; i++) if (!s.potions[i].sold && run.gold >= s.potions[i].price && run.potions.indexOf(null) >= 0 && run.gold > 120) return R.buy(run, 'potions', i);
      return R.leaveShop(run);
    }
    case 'chest': return R.takeChest(run);
    case 'event': {
      if (run.event.done) return R.eventContinue(run);
      const ch = R.eventChoices(run);
      let pref = EVENT_PREF[run.event.id] ? EVENT_PREF[run.event.id](run) : 0;
      if (!ch[pref] || !ch[pref].ok) pref = ch.findIndex((x) => x.ok);
      return R.eventChoose(run, pref);
    }
    case 'cardChoice': {
      let bi = -1, bs = 3;
      run.cardChoice.forEach((c, i) => { const s = cardScore(c.id, run.deck, c.up); if (s > bs) { bs = s; bi = i; } });
      return R.takeChoiceCard(run, bi);
    }
    default: return false;
  }
}

function randomAction(run, r) {
  const c = run.combat;
  const playable = [];
  for (let i = 0; i < c.hand.length; i++) if (LS.Combat.canPlay(c, i)) playable.push(i);
  if (!playable.length || r.chance(0.15)) return null;
  const i = r.pick(playable);
  const t = r.pick(c.en.filter((e) => !e.dead));
  return { kind: 'card', i, t: t && t.uid };
}

module.exports = { step, evalState, cardScore, bestAction };
