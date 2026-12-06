/* Combat engine. Pure logic, JSON-serializable state, deterministic given rng state. */
(function (G) {
  'use strict';
  const HAND_MAX = 10;
  const BASE_DRAW = 5;

  // ---------- helpers ----------
  const rng = (c) => new G.RNG(c.rng);
  const alive = (c) => c.en.filter((e) => !e.dead);
  const stv = (o, s) => (o.st[s] || 0);
  const hasRelic = (c, id) => c.relics.indexOf(id) >= 0;
  function ev(c, e) { c.ev.push(e); }
  function newUid(c) { c.uidSeq += 1; return 'c' + c.uidSeq; }
  function relicHooks(c, hook, ...args) {
    for (const id of c.relics) {
      const r = G.RELICS[id];
      if (r && r[hook]) r[hook](c, API, ...args);
    }
  }
  function isPlayer(t) { return t && t.isPlayer; }
  function who(t) { return isPlayer(t) ? 'p' : t.uid; }

  // ---------- creation ----------
  function makeEnemy(c, id, r) {
    const def = G.ENEMIES[id];
    if (!def) throw new Error('unknown enemy ' + id);
    const base = r.range(def.hp[0], def.hp[1]);
    const hp = Math.max(1, Math.round(base * c.diff.hpMul));
    c.euid = (c.euid || 0) + 1;
    const e = { uid: 'e' + c.euid, id, name: def.name, hp, maxHp: hp, block: 0, st: {}, move: null, hist: [], mem: {}, dead: false };
    if (def.init) for (const k of Object.keys(def.init)) e.st[k] = typeof def.init[k] === 'function' ? def.init[k](r, c) : def.init[k];
    return e;
  }

  /**
   * @param {{deck:Array, hp:number, maxHp:number, relics:string[], enemies:string[], rngState:number[], diff:object, potions?:Array}} o
   */
  function create(o) {
    const c = {
      v: 1, turn: 0, phase: 'player', result: null,
      p: { isPlayer: true, hp: o.hp, maxHp: o.maxHp, block: 0, energy: 0, st: {} },
      en: [], draw: [], hand: [], disc: [], exh: [],
      rng: o.rngState.slice(), diff: o.diff, relics: o.relics.slice(),
      uidSeq: 0, euid: 0, ev: [], counters: { attacks: 0, exhausted: 0, cardsTurn: 0, played: 0, created: 0 },
      gainedMaxHp: 0, maxEnergy: 3 + (o.bonusEnergy || 0), drawBonus: o.bonusDraw || 0, revived: false, kills: 0,
    };
    const r = rng(c);
    for (const id of o.enemies) c.en.push(makeEnemy(c, id, r));
    const deck = o.deck.map((d) => ({ uid: newUid(c), id: d.id, up: d.up || 0 }));
    const shuffled = r.shuffle(deck);
    const innate = shuffled.filter((x) => G.cardView(x).innate);
    const rest = shuffled.filter((x) => !G.cardView(x).innate);
    c.draw = rest.concat(innate); // draw from end → innate drawn first
    c.deckSize = deck.length;
    relicHooks(c, 'combatStart');
    for (const e of alive(c)) chooseMove(c, e);
    startPlayerTurn(c);
    return c;
  }

  // ---------- core mechanics ----------
  function applyStatus(c, t, s, v, fromPlayer) {
    if (!t || (t.dead && !isPlayer(t)) || !v) return;
    const def = G.STATUS[s];
    const debuff = (def && def.kind === 'debuff') || (v < 0 && def && def.neg);
    if (debuff && stv(t, 'artifact') > 0) {
      t.st.artifact -= 1;
      if (!t.st.artifact) delete t.st.artifact;
      ev(c, { k: 'negate', w: who(t), s });
      return;
    }
    if (s === 'burn' && fromPlayer) {
      v += stv(c.p, 'pInferno');
      if (hasRelic(c, 'emberCore')) v += 1;
    }
    t.st[s] = (t.st[s] || 0) + v;
    if (t.st[s] === 0 || (t.st[s] < 0 && !(def && def.neg))) delete t.st[s];
    ev(c, { k: 'st', w: who(t), s, v });
  }

  function attackDamage(c, src, tgt, base, raw) {
    let d = base;
    if (!raw) {
      d += stv(src, 'str');
      if (stv(src, 'weak') > 0) d *= 0.75;
    }
    if (tgt && stv(tgt, 'vuln') > 0) d *= 1.5;
    return Math.max(0, Math.floor(d));
  }

  function gainBlock(c, t, v) {
    if (v <= 0) return;
    t.block += v;
    ev(c, { k: 'blk', w: who(t), v });
  }
  function cardBlock(c, v) {
    let b = v + stv(c.p, 'dex');
    if (stv(c.p, 'frail') > 0) b *= 0.75;
    return Math.max(0, Math.floor(b));
  }

  function loseHp(c, t, v, kind) {
    if (v <= 0 || (t.dead && !isPlayer(t))) return 0;
    const lost = Math.min(t.hp, v);
    t.hp -= v;
    ev(c, { k: kind || 'hp', w: who(t), v });
    afterHpLoss(c, t, lost);
    return lost;
  }

  function dealDamage(c, t, amount, src, isAttack) {
    if (t.dead && !isPlayer(t)) return 0;
    let d = amount;
    const blocked = Math.min(t.block, d);
    t.block -= blocked;
    d -= blocked;
    ev(c, { k: 'dmg', w: who(t), v: d, b: blocked, atk: !!isAttack });
    if (d > 0) {
      t.hp -= d;
      afterHpLoss(c, t, d);
    }
    if (isAttack && src && stv(t, 'thorns') > 0 && !(src.dead && !isPlayer(src))) {
      dealDamage(c, src, stv(t, 'thorns'), null, false);
    }
    return d;
  }

  function afterHpLoss(c, t, lost) {
    if (!isPlayer(t)) {
      if (lost > 0 && stv(t, 'curl') > 0) {
        gainBlock(c, t, t.st.curl);
        delete t.st.curl;
      }
      if (lost > 0 && stv(t, 'asleep') > 0) {
        delete t.st.asleep;
        delete t.st.metal;
        t.move = 'rouse';
        ev(c, { k: 'wake', w: t.uid });
      }
      if (t.hp <= 0) killEnemy(c, t);
    } else if (t.hp <= 0) {
      if (hasRelic(c, 'phoenixFeather') && !c.revived) {
        c.revived = true;
        t.hp = Math.floor(t.maxHp * 0.5);
        ev(c, { k: 'revive' });
      } else {
        t.hp = 0;
        endCombat(c, 'lose');
      }
    }
  }

  function killEnemy(c, e) {
    if (e.dead) return;
    e.hp = 0; e.dead = true; e.block = 0;
    c.kills += 1;
    ev(c, { k: 'die', w: e.uid });
    const def = G.ENEMIES[e.id];
    if (def.onDeath) def.onDeath(e, c, API);
    if (def.boss) for (const m of alive(c)) if (G.ENEMIES[m.id].minion) killEnemy(c, m);
    if (!alive(c).length) endCombat(c, 'win');
  }

  function endCombat(c, result) {
    if (c.result) return;
    c.result = result;
    c.phase = 'over';
    ev(c, { k: 'end', result });
  }

  function drawCards(c, n) {
    const r = rng(c);
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      if (!c.draw.length) {
        if (!c.disc.length) break;
        c.draw = r.shuffle(c.disc);
        c.disc = [];
        ev(c, { k: 'shuffle' });
      }
      const card = c.draw.pop();
      if (c.hand.length >= HAND_MAX) { c.disc.push(card); continue; }
      c.hand.push(card);
      drawn++;
    }
    if (drawn) ev(c, { k: 'draw', v: drawn });
  }

  function addCards(c, id, n, pile, up) {
    for (let i = 0; i < n; i++) {
      const inst = { uid: newUid(c), id, up: up || 0 };
      c.counters.created += 1;
      if (pile === 'hand' && c.hand.length < HAND_MAX) c.hand.push(inst);
      else if (pile === 'draw') {
        const r = rng(c);
        c.draw.splice(r.int(c.draw.length + 1), 0, inst);
      } else c.disc.push(inst);
    }
    ev(c, { k: 'add', id, n, pile });
  }

  function exhaustCard(c, inst) {
    c.exh.push(inst);
    c.counters.exhausted += 1;
    ev(c, { k: 'exhaust', uid: inst.uid });
    const sh = stv(c.p, 'pShadow');
    if (sh > 0) {
      const t = rng(c).pick(alive(c));
      if (t) dealDamage(c, t, attackDamage(c, c.p, t, sh, true), null, false);
    }
    relicHooks(c, 'onExhaust');
  }

  // ---------- turn flow ----------
  function startPlayerTurn(c) {
    if (c.result) return;
    c.turn += 1;
    c.phase = 'player';
    c.counters.cardsTurn = 0;
    const p = c.p;
    if (stv(p, 'pGlacier') > 0) { /* keep block */ } else if (stv(p, 'iceWall') > 0) {
      p.st.iceWall -= 1;
      if (!p.st.iceWall) delete p.st.iceWall;
    } else p.block = 0;
    if (stv(p, 'burn') > 0) {
      loseHp(c, p, p.st.burn, 'burn');
      p.st.burn -= 1;
      if (!p.st.burn) delete p.st.burn;
      if (c.result) return;
    }
    p.energy = c.maxEnergy + stv(p, 'pEnergy');
    if (stv(p, 'pDemon')) applyStatus(c, p, 'str', p.st.pDemon);
    if (stv(p, 'pStorm')) applyStatus(c, p, 'charge', p.st.pStorm);
    if (stv(p, 'pBlades')) addCards(c, 'shade', p.st.pBlades, 'hand');
    relicHooks(c, 'turnStart');
    drawCards(c, BASE_DRAW + c.drawBonus);
    ev(c, { k: 'turn', w: 'p', n: c.turn });
  }

  function effectiveCost(c, inst) {
    const card = G.cardView(inst);
    if (card.cost < 0) return -1;
    if (card.type === 'skl' && stv(c.p, 'pCorrupt') > 0) return 0;
    return inst.tmpCost != null ? inst.tmpCost : card.cost;
  }

  function canPlay(c, idx) {
    if (c.result || c.phase !== 'player') return false;
    const inst = c.hand[idx];
    if (!inst) return false;
    const card = G.cardView(inst);
    if (card.unplayable) return false;
    const cost = effectiveCost(c, inst);
    return cost < 0 || c.p.energy >= cost;
  }

  function needsTarget(inst) { return G.cardView(inst).tgt === 'enemy'; }

  /** Play hand[idx] at target enemy uid. Returns true if played. */
  function play(c, idx, targetUid) {
    if (!canPlay(c, idx)) return false;
    const inst = c.hand[idx];
    const card = G.cardView(inst);
    let tgt = null;
    if (card.tgt === 'enemy') {
      tgt = c.en.find((e) => e.uid === targetUid && !e.dead);
      if (!tgt) {
        const a = alive(c);
        if (a.length === 1) tgt = a[0]; else return false;
      }
    }
    const cost = effectiveCost(c, inst);
    let X = 0;
    if (cost < 0) { X = c.p.energy; c.p.energy = 0; } else c.p.energy -= cost;
    c.hand.splice(idx, 1);
    c.counters.cardsTurn += 1;
    c.counters.played += 1;
    const ctx = { tgt, X, card, mul: 1 };
    if (card.type === 'atk') { c.counters.attacks += 1; }
    relicHooks(c, 'beforePlay', card, ctx);
    ev(c, { k: 'play', id: inst.id, uid: inst.uid, tgt: tgt ? tgt.uid : null });
    resolve(c, card.fx, ctx);
    // destination
    if (card.type === 'pow') { c.counters.powers = (c.counters.powers || 0) + 1; } else if (card.exhaust || (card.type === 'skl' && stv(c.p, 'pCorrupt') > 0)) exhaustCard(c, inst);
    else c.disc.push(inst);
    if (c.result) return true;
    // on-play hooks
    if (stv(c.p, 'pFrostArmor')) gainBlock(c, c.p, c.p.st.pFrostArmor);
    if (card.type === 'atk' && stv(c.p, 'pDynamo')) applyStatus(c, c.p, 'charge', c.p.st.pDynamo);
    for (const e of alive(c)) {
      if (card.type === 'skl' && stv(e, 'enrage')) applyStatus(c, e, 'str', e.st.enrage);
      if (card.type === 'pow' && stv(e, 'mirror')) applyStatus(c, e, 'str', e.st.mirror);
    }
    relicHooks(c, 'afterPlay', card, ctx);
    return true;
  }

  function targetsFor(c, e, ctx) {
    if (e.all) return alive(c);
    if (ctx.tgt && !ctx.tgt.dead) return [ctx.tgt];
    return [];
  }

  function resolve(c, fx, ctx) {
    for (const e of fx) {
      if (c.result) return;
      resolveOne(c, e, ctx);
    }
  }

  function playerHit(c, t, base, ctx, onKill) {
    if (t.dead) return;
    const d = attackDamage(c, c.p, t, base, ctx.raw) * (ctx.mul || 1);
    dealDamage(c, t, d, c.p, true);
    if (t.dead && onKill) { ctx.killed = true; }
  }

  function resolveOne(c, e, ctx) {
    const p = c.p;
    switch (e.t) {
      case 'dmg': {
        let killed = false;
        for (let i = 0; i < e.n; i++) {
          if (c.result) break;
          const ts = e.rand ? [rng(c).pick(alive(c))].filter(Boolean) : targetsFor(c, e, ctx);
          if (!ts.length) break;
          for (const t of ts) {
            const was = !t.dead;
            playerHit(c, t, e.v, ctx);
            if (was && t.dead) killed = true;
          }
        }
        if (killed && e.onKill) resolve(c, e.onKill, ctx);
        break;
      }
      case 'blk': gainBlock(c, p, cardBlock(c, e.v)); break;
      case 'draw': drawCards(c, e.v); break;
      case 'en': p.energy += e.v; ev(c, { k: 'en', v: e.v }); break;
      case 'heal': heal(c, p, e.v); break;
      case 'lose': loseHp(c, p, e.v); break;
      case 'maxHp': p.maxHp += e.v; p.hp += e.v; c.gainedMaxHp += e.v; ev(c, { k: 'maxHp', v: e.v }); break;
      case 'st': {
        let ts;
        if (e.to === 'self') ts = [p];
        else if (e.to === 'all') ts = alive(c);
        else if (e.to === 'rand') ts = [rng(c).pick(alive(c))].filter(Boolean);
        else ts = ctx.tgt && !ctx.tgt.dead ? [ctx.tgt] : [];
        for (const t of ts) applyStatus(c, t, e.s, e.v, true);
        break;
      }
      case 'add': addCards(c, e.id, e.n, e.pile, e.up); break;
      case 'if': {
        let ok = false;
        if (e.c === 'tgtSt') ok = !!(ctx.tgt && !ctx.tgt.dead && stv(ctx.tgt, e.s) > 0);
        if (ok) resolve(c, e.then, ctx);
        break;
      }
      case 'dmgPer': {
        const ts = targetsFor(c, e, ctx);
        const chargeNow = stv(p, 'charge');
        for (const t of ts) {
          let amt = 0;
          if (e.per === 'charge') amt = chargeNow;
          else if (e.per === 'burn') amt = stv(t, 'burn');
          else if (e.per === 'block') amt = p.block;
          else if (e.per === 'exhausted') amt = c.counters.exhausted;
          playerHit(c, t, Math.floor(e.base + e.k * amt), ctx);
        }
        if (e.consume && !stv(p, 'pSupercon') && p.st.charge) { delete p.st.charge; ev(c, { k: 'st', w: 'p', s: 'charge', v: -chargeNow }); }
        break;
      }
      case 'burnMul': {
        const t = ctx.tgt;
        if (t && !t.dead && stv(t, 'burn') > 0) applyStatus(c, t, 'burn', t.st.burn * (e.k - 1));
        break;
      }
      case 'blkMul': if (p.block > 0) gainBlock(c, p, p.block * (e.k - 1)); break;
      case 'chargeMul': if (stv(p, 'charge') > 0) applyStatus(c, p, 'charge', p.st.charge * (e.k - 1)); break;
      case 'x': {
        const times = ctx.X + (e.bonus || 0);
        for (let i = 0; i < times; i++) resolve(c, e.fx, ctx);
        break;
      }
      case 'exhaustRand': {
        for (let i = 0; i < e.n && c.hand.length; i++) {
          const j = rng(c).int(c.hand.length);
          exhaustCard(c, c.hand.splice(j, 1)[0]);
        }
        break;
      }
      case 'exhaustNonAtk': {
        const keep = [], gone = [];
        for (const h of c.hand) (G.cardView(h).type === 'atk' ? keep : gone).push(h);
        c.hand = keep;
        for (const g of gone) { exhaustCard(c, g); gainBlock(c, p, cardBlock(c, e.blk)); }
        break;
      }
      default: throw new Error('unknown fx ' + e.t);
    }
  }

  function heal(c, t, v) {
    const before = t.hp;
    t.hp = Math.min(t.maxHp, t.hp + v);
    if (t.hp > before) ev(c, { k: 'heal', w: who(t), v: t.hp - before });
  }

  function decay(c, t) {
    for (const s of ['weak', 'vuln', 'frail', 'regen']) {
      if (t.st[s] > 0) { t.st[s] -= 1; if (!t.st[s]) delete t.st[s]; }
    }
  }

  function endTurn(c) {
    if (c.result || c.phase !== 'player') return false;
    const p = c.p;
    c.phase = 'enemy';
    // hand end-of-turn effects
    for (const h of c.hand.slice()) {
      const cv = G.cardView(h);
      if (cv.endTurn) {
        if (cv.endTurn.lose) loseHp(c, p, cv.endTurn.lose);
        if (cv.endTurn.weak) applyStatus(c, p, 'weak', cv.endTurn.weak);
        if (c.result) return true;
      }
    }
    if (stv(p, 'pPyre')) for (const e of alive(c)) applyStatus(c, e, 'burn', p.st.pPyre, true);
    if (stv(p, 'metal')) gainBlock(c, p, p.st.metal);
    if (stv(p, 'regen')) heal(c, p, p.st.regen);
    if (stv(p, 'strDown')) { applyStatus(c, p, 'str', -p.st.strDown); delete p.st.strDown; }
    if (stv(p, 'charge') > 0) {
      const t = rng(c).pick(alive(c));
      if (t) { ev(c, { k: 'zap', w: t.uid, v: p.st.charge }); dealDamage(c, t, attackDamage(c, p, t, p.st.charge, true), null, false); }
      if (!stv(p, 'pSupercon') && p.st.charge) {
        const half = Math.floor(p.st.charge / 2);
        if (half) p.st.charge = half; else delete p.st.charge;
      }
      if (c.result) return true;
    }
    relicHooks(c, 'turnEnd');
    // discard hand
    const keep = [];
    for (const h of c.hand) {
      const cv = G.cardView(h);
      if (cv.ethereal) exhaustCard(c, h);
      else if (cv.retain) keep.push(h);
      else c.disc.push(h);
    }
    c.hand = keep;
    for (const h of c.hand) delete h.tmpCost;
    decay(c, p);
    if (c.result) return true;
    enemyTurn(c);
    if (!c.result) startPlayerTurn(c);
    return true;
  }

  const FATIGUE_TURN = 20;
  function enemyTurn(c) {
    if (c.turn >= FATIGUE_TURN) { ev(c, { k: 'fatigue' }); for (const e of alive(c)) applyStatus(c, e, 'str', 3); }
    for (const e of c.en.slice()) {
      if (c.result) return;
      if (e.dead) continue;
      e.block = 0;
      if (stv(e, 'burn') > 0) {
        loseHp(c, e, e.st.burn, 'burn');
        if (!stv(c.p, 'pNoDecay')) { e.st.burn -= 1; if (!e.st.burn) delete e.st.burn; }
        if (e.dead || c.result) continue;
      }
      if (stv(e, 'stun') > 0) {
        e.st.stun -= 1; if (!e.st.stun) delete e.st.stun;
        e.hist.push('stunned');
        ev(c, { k: 'stunned', w: e.uid });
      } else executeMove(c, e);
      if (e.dead || c.result) continue;
      if (stv(e, 'ritual') && e.hist.length > 1) applyStatus(c, e, 'str', e.st.ritual);
      if (stv(e, 'metal')) gainBlock(c, e, e.st.metal);
      if (stv(e, 'regen')) heal(c, e, e.st.regen);
      decay(c, e);
    }
    if (c.result) return;
    for (const e of alive(c)) chooseMove(c, e);
  }

  function chooseMove(c, e) {
    const def = G.ENEMIES[e.id];
    if (stv(e, 'asleep') > 0) {
      if (def.sleepTurns && e.hist.length >= def.sleepTurns) {
        delete e.st.asleep; delete e.st.metal;
        ev(c, { k: 'wake', w: e.uid });
      } else { e.move = 'sleep'; return; }
    }
    const ctx = { turn: c.turn, rng: rng(c), c, allies: alive(c), self: e };
    const m = def.ai(e, ctx);
    if (!def.moves[m]) throw new Error('enemy ' + e.id + ' chose unknown move ' + m);
    e.move = m;
  }

  function scaled(c, v) { return Math.max(0, Math.round(v * c.diff.dmgMul)); }

  function executeMove(c, e) {
    const def = G.ENEMIES[e.id];
    const id = e.move;
    e.hist.push(id);
    if (id === 'sleep' || id === 'rouse') { ev(c, { k: 'move', w: e.uid, name: id === 'sleep' ? '睡眠' : '目覚め' }); return; }
    const mv = def.moves[id];
    ev(c, { k: 'move', w: e.uid, name: mv.name });
    for (const f of mv.fx) {
      if (c.result || e.dead) return;
      enemyFx(c, e, f);
    }
  }

  function enemyFx(c, e, f) {
    const p = c.p;
    switch (f.t) {
      case 'dmg':
        for (let i = 0; i < (f.n || 1); i++) {
          if (c.result || e.dead) return;
          dealDamage(c, p, attackDamage(c, e, p, scaled(c, f.v)), e, true);
        }
        break;
      case 'blk': gainBlock(c, e, f.v); break;
      case 'st': {
        const ts = f.to === 'player' ? [p] : f.to === 'allies' ? alive(c) : f.to === 'others' ? alive(c).filter((x) => x !== e) : [e];
        for (const t of ts) applyStatus(c, t, f.s, f.v);
        break;
      }
      case 'add': addCards(c, f.id, f.n || 1, f.pile || 'disc'); break;
      case 'heal': {
        const ts = f.to === 'allies' ? alive(c) : [e];
        for (const t of ts) heal(c, t, f.v);
        break;
      }
      case 'summon': {
        const r = rng(c);
        for (let i = 0; i < (f.n || 1); i++) {
          if (alive(c).length >= 5) break;
          const m = makeEnemy(c, f.id, r);
          c.en.push(m);
          chooseMove(c, m);
          ev(c, { k: 'summon', w: m.uid });
        }
        break;
      }
      case 'explode': killEnemy(c, e); break;
      case 'cleanse':
        for (const k of Object.keys(e.st)) if (G.isDebuff(k) || (e.st[k] < 0)) delete e.st[k];
        ev(c, { k: 'cleanse', w: e.uid });
        break;
      case 'mem': e.mem[f.key] = f.v; break;
      default: throw new Error('unknown enemy fx ' + f.t);
    }
  }

  /** Intent summary for UI / bot. */
  function intent(c, e) {
    if (e.dead) return null;
    if (e.move === 'sleep') return { kind: 'sleep', name: '睡眠', dmg: 0, n: 0, total: 0, tags: ['sleep'] };
    if (e.move === 'rouse') return { kind: 'stun', name: '目覚め', dmg: 0, n: 0, total: 0, tags: ['stun'] };
    if (stv(e, 'stun') > 0) return { kind: 'stun', name: '凍結', dmg: 0, n: 0, total: 0, tags: ['stun'] };
    const mv = G.ENEMIES[e.id].moves[e.move];
    const out = { kind: 'unknown', name: mv.name, dmg: 0, n: 0, total: 0, tags: [] };
    for (const f of mv.fx) {
      if (f.t === 'dmg') {
        out.dmg = attackDamage(c, e, c.p, scaled(c, f.v));
        out.n += f.n || 1;
        out.tags.push('atk');
      } else if (f.t === 'blk') out.tags.push('blk');
      else if (f.t === 'st') out.tags.push(f.to === 'player' ? 'debuff' : 'buff');
      else if (f.t === 'add') out.tags.push('debuff');
      else if (f.t === 'heal') out.tags.push('buff');
      else if (f.t === 'summon') out.tags.push('summon');
      else if (f.t === 'explode') out.tags.push('special');
      else if (f.t === 'cleanse') out.tags.push('buff');
    }
    out.total = out.dmg * out.n;
    out.kind = out.tags[0] || 'special';
    return out;
  }

  /** Potion use. potion def fx resolved with raw damage. */
  function usePotion(c, potionId, targetUid) {
    if (c.result || c.phase !== 'player') return false;
    const pd = G.POTIONS[potionId];
    if (!pd) return false;
    let tgt = null;
    if (pd.tgt === 'enemy') {
      tgt = c.en.find((e) => e.uid === targetUid && !e.dead) || (alive(c).length === 1 ? alive(c)[0] : null);
      if (!tgt) return false;
    }
    ev(c, { k: 'potion', id: potionId });
    resolve(c, pd.fx, { tgt, X: 0, raw: true, mul: 1 });
    return true;
  }

  function flush(c) { const e = c.ev; c.ev = []; return e; }

  const API = { applyStatus, gainBlock, dealDamage, loseHp, drawCards, addCards, heal, alive, stv, rng, attackDamage, ev };

  G.Combat = {
    create, play, endTurn, canPlay, needsTarget, effectiveCost, intent, usePotion, flush, alive,
    attackDamage, cardBlock, stv, HAND_MAX,
  };
  G.CombatAPI = API;
})(globalThis.LS = globalThis.LS || {});
