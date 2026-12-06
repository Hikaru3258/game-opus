/* Run (one full climb) state machine. All state is plain JSON (= save data). */
(function (G) {
  'use strict';
  const SAVE_VERSION = 1;

  const DIFFS = {
    easy:   { name: '易しい', hpMul: 0.855, dmgMul: 0.855, startHp: 80, gold: 120, restHeal: 0.35, bossHeal: 0.75, eliteHpMul: 0.95 },
    normal: { name: '普通',   hpMul: 0.895, dmgMul: 0.895, startHp: 72, gold: 99,  restHeal: 0.30, bossHeal: 0.6, eliteHpMul: 1.0 },
    hard:   { name: '難しい', hpMul: 0.92, dmgMul: 0.92, startHp: 66, gold: 80, restHeal: 0.25, bossHeal: 0.4, eliteHpMul: 1.05, curse: 'clumsy' },
  };
  const STARTER = ['strike', 'strike', 'strike', 'strike', 'strike', 'defend', 'defend', 'defend', 'defend', 'kindle'];

  // ---------- helpers ----------
  const relicDefs = (run) => run.relics.map((id) => G.RELICS[id]).filter(Boolean);
  const sumRelic = (run, key) => relicDefs(run).reduce((s, r) => s + (r[key] || 0), 0);
  const hasRelic = (run, id) => run.relics.indexOf(id) >= 0;
  function nextUid(run) { run.uidSeq += 1; return 'd' + run.uidSeq; }
  function stream(run, name, ...parts) {
    const key = name + ':' + parts.join(':');
    if (!run.rngs[key]) run.rngs[key] = G.rngState(run.seed, name, ...parts);
    return new G.RNG(run.rngs[key]);
  }
  function log(run, msg) { run.log.push(msg); if (run.log.length > 60) run.log.shift(); }

  function newRun(opts) {
    const diff = DIFFS[opts.diff] ? opts.diff : 'normal';
    const d = DIFFS[diff];
    const seed = String(opts.seed || G.randomSeed()).trim().toUpperCase().slice(0, 24) || G.randomSeed();
    const run = {
      v: SAVE_VERSION, seed, diff, act: 1, hp: d.startHp, maxHp: d.startHp, gold: d.gold,
      deck: [], relics: ['oldLantern'], potions: [null, null, null], uidSeq: 0,
      map: null, pos: null, path: [], phase: 'map', combat: null, reward: null, shop: null, event: null, pick: null,
      cardChoice: null, bossRelics: null, chest: null, removeCost: 75, rngs: {}, seenEvents: [], lastEnc: [],
      combatsThisAct: 0, floor: 0, log: [], result: null, deathBy: null,
      stats: { kills: 0, combats: 0, elites: 0, bosses: 0, cardsPlayed: 0, turns: 0, goldEarned: 0, dmgTaken: 0, maxDeck: 0 },
    };
    for (const id of STARTER) addCard(run, id);
    if (d.curse) addCard(run, d.curse);
    run.map = G.MapGen.generate(seed, 1);
    return run;
  }

  // ---------- deck helpers ----------
  function addCard(run, id, up) {
    const inst = { uid: nextUid(run), id, up: up ? 1 : 0 };
    run.deck.push(inst);
    run.stats.maxDeck = Math.max(run.stats.maxDeck, run.deck.length);
    return inst;
  }
  function removeCard(run, uid) {
    const i = run.deck.findIndex((c) => c.uid === uid);
    if (i >= 0) run.deck.splice(i, 1);
    return i >= 0;
  }
  function upgradeCard(run, uid) {
    const c = run.deck.find((x) => x.uid === uid);
    if (!c || !G.canUpgrade(c)) return false;
    c.up = 1;
    return true;
  }
  function upgradeRandom(run, r, type, n) {
    const cand = r.shuffle(run.deck.filter((c) => G.canUpgrade(c) && (!type || G.CARDS[c.id].type === type)));
    let k = 0;
    for (const c of cand.slice(0, n)) { c.up = 1; k++; }
    return k;
  }
  function gainGold(run, v) {
    if (v > 0) {
      const mul = relicDefs(run).reduce((m, r) => m * (r.goldMul || 1), 1);
      v = Math.floor(v * mul);
      run.stats.goldEarned += v;
    }
    run.gold = Math.max(0, run.gold + v);
    return v;
  }
  function heal(run, v) { run.hp = Math.min(run.maxHp, run.hp + Math.max(0, v)); }
  function gainRelic(run, id, r) {
    if (!id || hasRelic(run, id)) return;
    run.relics.push(id);
    const def = G.RELICS[id];
    if (def.onPickup) def.onPickup(run, r || stream(run, 'relicPickup', run.relics.length));
    log(run, 'レリック「' + def.name + '」を得た');
  }
  function givePotion(run, r) {
    const slot = run.potions.indexOf(null);
    if (slot < 0) return null;
    const id = r.pick(Object.keys(G.POTIONS));
    run.potions[slot] = id;
    return id;
  }
  function relicPool(run, rar) {
    return Object.values(G.RELICS).filter((x) => x.rar === rar && !hasRelic(run, x.id) && !(run.relicSeen || []).includes(x.id)).map((x) => x.id);
  }
  function randomRelic(run, r, forcedRar) {
    const rar = forcedRar || r.weighted([['common', 50], ['uncommon', 35], ['rare', 15]]);
    let pool = relicPool(run, rar);
    if (!pool.length) pool = relicPool(run, 'common').concat(relicPool(run, 'uncommon'), relicPool(run, 'rare'));
    return pool.length ? r.pick(pool) : null;
  }

  // ---------- map ----------
  function availableNodes(run) {
    if (run.phase !== 'map') return [];
    if (!run.pos) return Object.values(run.map.nodes).filter((n) => n.row === 0).map((n) => n.id);
    if (run.pos === 'boss') return [];
    const n = run.map.nodes[run.pos];
    if (n.row === run.map.rows - 1) return ['boss'];
    return n.next.slice();
  }

  function chooseNode(run, id) {
    if (availableNodes(run).indexOf(id) < 0) return false;
    run.pos = id;
    run.path.push(id);
    run.floor += 1;
    const type = id === 'boss' ? 'boss' : run.map.nodes[id].type;
    log(run, G.NODE_TYPES[type].name + 'に入った');
    if (type === 'combat') startCombat(run, pickEncounter(run, run.combatsThisAct < 3 ? 'weak' : 'strong'), 'combat');
    else if (type === 'elite') startCombat(run, pickEncounter(run, 'elite'), 'elite');
    else if (type === 'boss') startCombat(run, G.ENCOUNTERS[run.act].boss[0], 'boss');
    else if (type === 'rest') run.phase = 'rest';
    else if (type === 'shop') openShop(run);
    else if (type === 'chest') openChest(run);
    else if (type === 'event') openEvent(run);
    return true;
  }

  function pickEncounter(run, pool) {
    const r = stream(run, 'enc', run.act, pool);
    const list = G.ENCOUNTERS[run.act][pool];
    const ok = list.filter((e) => run.lastEnc.indexOf(e.join(',')) < 0);
    const enc = r.pick(ok.length ? ok : list);
    run.lastEnc.push(enc.join(','));
    if (run.lastEnc.length > 2) run.lastEnc.shift();
    return enc;
  }

  // ---------- combat ----------
  function startCombat(run, enemies, kind) {
    const d = DIFFS[run.diff];
    const hpMul = d.hpMul * (kind === 'elite' ? d.eliteHpMul : 1);
    run.combat = G.Combat.create({
      deck: run.deck, hp: run.hp, maxHp: run.maxHp, relics: run.relics, enemies,
      rngState: G.rngState(run.seed, 'combat', run.act, run.floor, kind),
      diff: { hpMul, dmgMul: d.dmgMul }, bonusEnergy: sumRelic(run, 'energy'), bonusDraw: sumRelic(run, 'draw'),
    });
    run.combatKind = kind;
    run.phase = 'combat';
    run.stats.combats += 1;
    if (kind === 'combat') run.combatsThisAct += 1;
    afterCombatAction(run);
  }

  /** Must be called after every combat action (play / endTurn / potion). */
  function afterCombatAction(run) {
    const c = run.combat;
    if (!c) return;
    run.hp = c.p.hp;
    run.maxHp = c.p.maxHp;
    if (!c.result) return;
    run.stats.kills += c.kills;
    run.stats.turns += c.turn;
    run.stats.cardsPlayed += c.counters.played;
    if (c.revived && hasRelic(run, 'phoenixFeather')) run.relics.splice(run.relics.indexOf('phoenixFeather'), 1);
    if (c.result === 'lose') {
      run.phase = 'defeat';
      run.result = 'defeat';
      run.deathBy = c.en.map((e) => e.name).filter((v, i, a) => a.indexOf(v) === i).join('・');
      return;
    }
    heal(run, sumRelic(run, 'combatEndHeal'));
    const kind = run.combatKind;
    if (kind === 'elite') run.stats.elites += 1;
    if (kind === 'boss') run.stats.bosses += 1;
    makeReward(run, kind);
  }

  function playCard(run, idx, targetUid) {
    if (run.phase !== 'combat') return false;
    const ok = G.Combat.play(run.combat, idx, targetUid);
    afterCombatAction(run);
    return ok;
  }
  function endTurn(run) {
    if (run.phase !== 'combat') return false;
    const ok = G.Combat.endTurn(run.combat);
    afterCombatAction(run);
    return ok;
  }
  function usePotion(run, slot, targetUid) {
    const id = run.potions[slot];
    if (!id) return false;
    if (run.phase === 'combat') {
      if (!G.Combat.usePotion(run.combat, id, targetUid)) return false;
      run.potions[slot] = null;
      afterCombatAction(run);
      return true;
    }
    if (id === 'healPot') { heal(run, 20); run.potions[slot] = null; return true; }
    return false;
  }
  function discardPotion(run, slot) { if (run.potions[slot]) { run.potions[slot] = null; return true; } return false; }

  // ---------- rewards ----------
  function rollCards(run, r, kind, n) {
    const out = [];
    let guard = 0;
    while (out.length < n && guard++ < 100) {
      let rar;
      if (kind === 'boss') rar = 'rare';
      else if (kind === 'elite') rar = r.weighted([['common', 48], ['uncommon', 40], ['rare', 12]]);
      else if (typeof kind === 'string' && ['common', 'uncommon', 'rare'].indexOf(kind) >= 0) rar = kind;
      else rar = r.weighted([['common', 60], ['uncommon', 35], ['rare', 5]]);
      const pool = G.rewardPool(rar).filter((c) => out.indexOf(c.id) < 0);
      if (!pool.length) continue;
      out.push(r.pick(pool).id);
    }
    return out.map((id) => ({ id, up: (run.act >= 2 && r.chance(run.act === 2 ? 0.1 : 0.2)) ? 1 : 0 }));
  }

  function cardChoiceCount(run) { return Math.max(1, 3 + sumRelic(run, 'rewardChoices')); }

  function makeReward(run, kind) {
    const r = stream(run, 'reward', run.act, run.floor);
    const rw = { kind, gold: 0, cards: null, potion: null, relics: [], cardTaken: false };
    rw.gold = kind === 'boss' ? r.range(70, 90) : kind === 'elite' ? r.range(25, 35) : r.range(11, 19);
    rw.cards = rollCards(run, r, kind, cardChoiceCount(run));
    if (kind !== 'boss' && r.chance(kind === 'elite' ? 0.5 : 0.35)) rw.potion = r.pick(Object.keys(G.POTIONS));
    if (kind === 'elite') {
      const n = 1 + sumRelic(run, 'eliteRelics');
      for (let i = 0; i < n; i++) { const id = randomRelic(run, r); if (id && rw.relics.indexOf(id) < 0) rw.relics.push(id); }
    }
    run.reward = rw;
    run.phase = 'reward';
  }

  function takeGold(run) { if (run.reward && run.reward.gold) { gainGold(run, run.reward.gold); run.reward.gold = 0; } }
  function takeRewardCard(run, i) {
    const rw = run.reward;
    if (!rw || rw.cardTaken || !rw.cards || !rw.cards[i]) return false;
    addCard(run, rw.cards[i].id, rw.cards[i].up);
    rw.cardTaken = true;
    return true;
  }
  function skipRewardCards(run) { if (run.reward) run.reward.cardTaken = true; }
  function takeRewardPotion(run) {
    const rw = run.reward;
    if (!rw || !rw.potion) return false;
    const slot = run.potions.indexOf(null);
    if (slot < 0) return false;
    run.potions[slot] = rw.potion;
    rw.potion = null;
    return true;
  }
  function takeRewardRelic(run, i) {
    const rw = run.reward;
    if (!rw || !rw.relics[i]) return false;
    gainRelic(run, rw.relics[i]);
    rw.relics.splice(i, 1);
    return true;
  }

  function leaveReward(run) {
    if (run.phase !== 'reward') return false;
    takeGold(run);
    const kind = run.reward.kind;
    run.reward = null;
    run.combat = null;
    if (kind === 'boss') {
      if (run.act >= 3) { run.phase = 'victory'; run.result = 'victory'; return true; }
      const r = stream(run, 'bossRelic', run.act);
      run.bossRelics = r.shuffle(relicPool(run, 'boss')).slice(0, 3);
      run.phase = 'bossRelic';
      return true;
    }
    run.phase = run.pendingAfter || 'map';
    run.pendingAfter = null;
    return true;
  }

  function chooseBossRelic(run, i) {
    if (run.phase !== 'bossRelic') return false;
    const id = i >= 0 ? run.bossRelics[i] : null;
    if (id) gainRelic(run, id);
    run.bossRelics = null;
    nextAct(run);
    return true;
  }

  function nextAct(run) {
    const d = DIFFS[run.diff];
    heal(run, Math.ceil((run.maxHp - run.hp) * d.bossHeal));
    run.act += 1;
    run.map = G.MapGen.generate(run.seed, run.act);
    run.pos = null;
    run.combatsThisAct = 0;
    run.lastEnc = [];
    run.phase = 'map';
    log(run, '第' + run.act + '層へ');
  }

  // ---------- rest ----------
  function restHealAmount(run) {
    if (hasRelic(run, 'sunstone')) return 0;
    return Math.floor(run.maxHp * DIFFS[run.diff].restHeal) + sumRelic(run, 'restBonus');
  }
  function restHeal(run) {
    if (run.phase !== 'rest' || hasRelic(run, 'sunstone')) return false;
    heal(run, restHealAmount(run));
    run.phase = 'map';
    return true;
  }
  function restLeave(run) { if (run.phase !== 'rest') return false; run.phase = 'map'; return true; }
  function restUpgrade(run) {
    if (run.phase !== 'rest' || !run.deck.some(G.canUpgrade)) return false;
    startPick(run, 'upgrade', 1, 'map', 'rest');
    return true;
  }

  // ---------- deck pick (upgrade / remove / dup / transform) ----------
  function startPick(run, mode, n, then, cancelTo) {
    const cands = pickCandidates(run, mode);
    if (!cands.length) { run.phase = then || 'map'; return false; }
    run.pick = { mode, n: Math.min(n, cands.length), done: 0, then: then || 'map', cancelTo: cancelTo || null };
    run.phase = 'pick';
    return true;
  }
  function pickCandidates(run, mode) {
    if (mode === 'upgrade') return run.deck.filter(G.canUpgrade);
    if (mode === 'remove' || mode === 'transform') return run.deck.slice();
    if (mode === 'dup') return run.deck.filter((c) => G.CARDS[c.id].type !== 'curse');
    return [];
  }
  function pickCard(run, uid) {
    const pk = run.pick;
    if (run.phase !== 'pick' || !pk) return false;
    if (!pickCandidates(run, pk.mode).some((c) => c.uid === uid)) return false;
    const c = run.deck.find((x) => x.uid === uid);
    if (pk.mode === 'upgrade') upgradeCard(run, uid);
    else if (pk.mode === 'remove') removeCard(run, uid);
    else if (pk.mode === 'dup') addCard(run, c.id, c.up);
    else if (pk.mode === 'transform') {
      const r = stream(run, 'transform', run.floor, pk.done);
      removeCard(run, uid);
      const pool = G.CARD_LIST.filter((x) => ['common', 'uncommon', 'rare'].indexOf(x.rar) >= 0 && x.id !== c.id);
      addCard(run, r.pick(pool).id);
    }
    pk.done += 1;
    if (pk.done >= pk.n || !pickCandidates(run, pk.mode).length) {
      run.phase = pk.then;
      run.pick = null;
    }
    return true;
  }
  function cancelPick(run) {
    if (run.phase !== 'pick' || !run.pick || !run.pick.cancelTo || run.pick.done > 0) return false;
    run.phase = run.pick.cancelTo;
    run.pick = null;
    return true;
  }

  // ---------- shop ----------
  function price(r, base) { return Math.round(base * (0.9 + r.next() * 0.2)); }
  function openShop(run) {
    const r = stream(run, 'shop', run.act, run.floor);
    const cards = [];
    for (const rar of ['common', 'common', 'uncommon', 'uncommon', 'rare']) {
      const pool = G.rewardPool(rar).filter((c) => !cards.some((x) => x.id === c.id));
      const base = { common: 50, uncommon: 75, rare: 145 }[rar];
      cards.push({ id: r.pick(pool).id, price: price(r, base), sold: false });
    }
    const sale = r.int(cards.length);
    cards[sale].price = Math.floor(cards[sale].price / 2);
    const relics = [];
    for (const rar of ['common', r.chance(0.5) ? 'uncommon' : 'rare']) {
      const id = randomRelic(run, r, rar);
      if (id && relics.every((x) => x.id !== id)) relics.push({ id, price: price(r, { common: 150, uncommon: 220, rare: 280 }[rar]), sold: false });
    }
    const potions = [0, 1].map(() => ({ id: r.pick(Object.keys(G.POTIONS)), price: price(r, 55), sold: false }));
    run.shop = { cards, relics, potions, removed: false };
    run.phase = 'shop';
  }
  function buy(run, kind, i) {
    const s = run.shop;
    if (run.phase !== 'shop' || !s) return false;
    const item = s[kind] && s[kind][i];
    if (!item || item.sold || run.gold < item.price) return false;
    if (kind === 'potions' && run.potions.indexOf(null) < 0) return false;
    run.gold -= item.price;
    item.sold = true;
    if (kind === 'cards') addCard(run, item.id);
    else if (kind === 'relics') gainRelic(run, item.id);
    else run.potions[run.potions.indexOf(null)] = item.id;
    return true;
  }
  function shopRemove(run) {
    const s = run.shop;
    if (run.phase !== 'shop' || !s || s.removed || run.gold < run.removeCost) return false;
    run.gold -= run.removeCost;
    run.removeCost += 25;
    s.removed = true;
    startPick(run, 'remove', 1, 'shop');
    return true;
  }
  function leaveShop(run) { if (run.phase !== 'shop') return false; run.shop = null; run.phase = 'map'; return true; }

  // ---------- chest ----------
  function openChest(run) {
    const r = stream(run, 'chest', run.act);
    run.chest = { relic: randomRelic(run, r), gold: r.range(25, 45) };
    run.phase = 'chest';
  }
  function takeChest(run) {
    if (run.phase !== 'chest') return false;
    if (run.chest.relic) gainRelic(run, run.chest.relic);
    gainGold(run, run.chest.gold);
    run.chest = null;
    run.phase = 'map';
    return true;
  }

  // ---------- events ----------
  function openEvent(run) {
    const r = stream(run, 'event', run.act, run.floor);
    let pool = G.EVENT_LIST.filter((e) => e.acts.indexOf(run.act) >= 0 && run.seenEvents.indexOf(e.id) < 0);
    if (!pool.length) pool = G.EVENT_LIST.filter((e) => e.acts.indexOf(run.act) >= 0);
    const e = r.pick(pool);
    run.seenEvents.push(e.id);
    run.event = { id: e.id, msg: null, done: false };
    run.phase = 'event';
  }
  function eventChoices(run) {
    if (!run.event) return [];
    const def = G.EVENTS[run.event.id];
    return def.choices.map((ch, i) => ({ i, label: ch.label, desc: ch.desc || '', ok: !ch.cond || ch.cond(run) }));
  }
  function eventChoose(run, i) {
    if (run.phase !== 'event' || !run.event || run.event.done) return false;
    const def = G.EVENTS[run.event.id];
    const ch = def.choices[i];
    if (!ch || (ch.cond && !ch.cond(run))) return false;
    const r = stream(run, 'eventDo', run.act, run.floor);
    run.event.after = null;
    const A = eventApi(run);
    const msg = ch.go(run, r, A);
    run.event.msg = msg;
    run.event.done = true;
    if (run.hp <= 0) { run.hp = 0; run.phase = 'defeat'; run.result = 'defeat'; run.deathBy = def.title; }
    return true;
  }
  /** After reading the event result text. */
  function eventContinue(run) {
    if (run.phase !== 'event' || !run.event || !run.event.done) return false;
    const after = run.event.after;
    run.event = null;
    run.phase = 'map';
    if (!after) return true;
    if (after.kind === 'pick') startPick(run, after.mode, after.n, 'map');
    else if (after.kind === 'cards') { run.cardChoice = after.cards; run.phase = 'cardChoice'; }
    else if (after.kind === 'elite') startCombat(run, pickEncounter(run, 'elite'), 'elite');
    return true;
  }
  function eventApi(run) {
    const setAfter = (a) => { run.event.after = a; };
    return {
      gold: (v) => gainGold(run, v), heal: (v) => heal(run, v),
      loseHp: (v) => { run.hp = Math.max(0, run.hp - v); run.stats.dmgTaken += v; },
      maxHp: (v) => { run.maxHp += v; run.hp += v; },
      addCard: (id) => addCard(run, id),
      upgradeRandom: (r, type, n) => upgradeRandom(run, r, type, n),
      gainRandomRelic: (r) => { const id = randomRelic(run, r); if (!id) { gainGold(run, 50); return '50ゴールド'; } gainRelic(run, id, r); return 'レリック「' + G.RELICS[id].name + '」'; },
      removeCurse: (r) => { const cs = run.deck.filter((c) => G.CARDS[c.id].type === 'curse'); const c = r.pick(cs); removeCard(run, c.uid); return '呪い「' + G.CARDS[c.id].name + '」が消え去った。'; },
      offerCards: (r, rar, n) => setAfter({ kind: 'cards', cards: rollCards(run, r, rar, n) }),
      pick: (mode, n) => setAfter({ kind: 'pick', mode, n }),
      fightElite: () => setAfter({ kind: 'elite' }),
    };
  }
  function takeChoiceCard(run, i) {
    if (run.phase !== 'cardChoice') return false;
    if (i >= 0 && run.cardChoice[i]) addCard(run, run.cardChoice[i].id, run.cardChoice[i].up);
    run.cardChoice = null;
    run.phase = 'map';
    return true;
  }

  // ---------- save / load ----------
  function serialize(run) { return JSON.stringify(run); }
  function deserialize(str) {
    const run = JSON.parse(str);
    if (!run || run.v !== SAVE_VERSION || !Array.isArray(run.deck)) throw new Error('セーブデータの形式が不正です');
    return run;
  }

  G.Run = {
    DIFFS, newRun, availableNodes, chooseNode, playCard, endTurn, usePotion, discardPotion,
    takeGold, takeRewardCard, skipRewardCards, takeRewardPotion, takeRewardRelic, leaveReward, chooseBossRelic,
    restHeal, restHealAmount, restUpgrade, restLeave, pickCard, cancelPick, pickCandidates, buy, shopRemove, leaveShop, takeChest,
    eventChoices, eventChoose, eventContinue, takeChoiceCard, serialize, deserialize,
    addCard, upgradeRandom, givePotion, gainRelic, hasRelic, cardChoiceCount,
  };
})(globalThis.LS = globalThis.LS || {});
