/* Plays one full run with the bot and checks invariants. Shared by simulate.js and tests. */
'use strict';
const LS = require('./load.js');
const bot = require('./bot.js');

const LIMITS = { actions: 30000, combatTurns: 150, turnActions: 300, nodeActions: 2000 };

function checkInvariants(run, issues, ctx) {
  const c = run.combat;
  const bad = (m) => issues.push({ type: 'invariant', msg: m, ctx });
  if (!Number.isFinite(run.hp) || !Number.isFinite(run.maxHp) || run.hp > run.maxHp || run.hp < 0) bad('run hp invalid ' + run.hp + '/' + run.maxHp);
  if (!Number.isFinite(run.gold) || run.gold < 0) bad('gold invalid ' + run.gold);
  if (run.potions.some((p) => p !== null && !LS.POTIONS[p])) bad('unknown potion');
  if (!c) return;
  const p = c.p;
  for (const k of ['hp', 'block', 'energy', 'maxHp']) if (!Number.isFinite(p[k])) bad('player ' + k + ' not finite');
  if (p.block < 0) bad('negative block');
  if (p.energy < 0) bad('negative energy');
  if (c.hand.length > LS.Combat.HAND_MAX) bad('hand overflow');
  for (const k of Object.keys(p.st)) if (!Number.isFinite(p.st[k]) || !LS.STATUS[k]) bad('bad player status ' + k);
  for (const e of c.en) {
    if (!Number.isFinite(e.hp) || !Number.isFinite(e.block) || e.block < 0) bad('enemy ' + e.id + ' bad numbers');
    if (e.dead && e.hp !== 0) bad('dead enemy has hp');
    if (!e.dead && e.hp <= 0 && !c.result) bad('living enemy with hp<=0');
    if (!e.dead && !c.result && !LS.ENEMIES[e.id].moves[e.move] && e.move !== 'sleep' && e.move !== 'rouse') bad('enemy without valid move ' + e.id + ':' + e.move);
  }
  const total = c.hand.length + c.draw.length + c.disc.length + c.exh.length + (c.counters.powers || 0);
  if (total !== c.deckSize + c.counters.created) bad('card conservation ' + total + ' vs ' + (c.deckSize + c.counters.created));
  const uids = new Set();
  for (const pile of [c.hand, c.draw, c.disc, c.exh]) for (const x of pile) { if (uids.has(x.uid)) bad('duplicate card uid ' + x.uid); uids.add(x.uid); }
}

/**
 * @param {string} seed
 * @param {'easy'|'normal'|'hard'} diff
 * @param {{force?:string, random?:boolean, noPick?:boolean, saveEvery?:boolean}} [opts]
 */
function playRun(seed, diff, opts) {
  opts = opts || {};
  const issues = [];
  const r = LS.rngFor('bot', seed, diff, opts.force || '');
  let run = LS.Run.newRun({ seed, diff });
  if (opts.force) LS.Run.addCard(run, opts.force);
  let actions = 0, lastPhaseKey = '', samePhase = 0, turnActions = 0, lastTurn = -1;
  const combatLog = [];
  try {
    while (run.phase !== 'victory' && run.phase !== 'defeat') {
      if (++actions > LIMITS.actions) { issues.push({ type: 'stuck', msg: 'action limit', ctx: run.phase }); break; }
      const key = run.phase + ':' + run.floor + ':' + run.act;
      samePhase = key === lastPhaseKey ? samePhase + 1 : 0;
      lastPhaseKey = key;
      if (run.phase !== 'combat' && samePhase > LIMITS.nodeActions) { issues.push({ type: 'stuck', msg: 'no progress in ' + run.phase }); break; }
      if (run.phase === 'combat') {
        const c = run.combat;
        if (c.turn !== lastTurn) { lastTurn = c.turn; turnActions = 0; }
        if (++turnActions > LIMITS.turnActions) { issues.push({ type: 'stuck', msg: 'too many actions in a turn' }); break; }
        if (c.turn > LIMITS.combatTurns) { issues.push({ type: 'stuck', msg: 'combat exceeded ' + LIMITS.combatTurns + ' turns', ctx: c.en.map((e) => e.id).join(',') }); break; }
      }
      const prevPhase = run.phase;
      const ok = bot.step(run, r, opts);
      if (!ok) { issues.push({ type: 'stuck', msg: 'bot had no legal action in ' + run.phase }); break; }
      if (run.combat) LS.Combat.flush(run.combat);
      checkInvariants(run, issues, run.phase + '@' + run.act + '-' + run.floor);
      if (issues.length > 20) break;
      if (prevPhase === 'combat' && run.phase !== 'combat') combatLog.push({ act: run.act, kind: run.combatKind });
      // save/load round-trip on every phase change and occasionally mid-combat
      if (prevPhase !== run.phase || (run.phase === 'combat' && actions % 17 === 0)) {
        const s = LS.Run.serialize(run);
        const back = LS.Run.deserialize(s);
        if (LS.Run.serialize(back) !== s) issues.push({ type: 'save', msg: 'save round-trip mismatch' });
        run = back;
      }
    }
  } catch (err) {
    issues.push({ type: 'crash', msg: String(err && err.stack || err).split('\n').slice(0, 4).join(' | '), ctx: run.phase });
  }
  return {
    seed, diff, win: run.phase === 'victory', act: run.act, floor: run.floor, hp: run.hp, maxHp: run.maxHp,
    deathBy: run.deathBy, deck: run.deck.map((c) => c.id + (c.up ? '+' : '')), relics: run.relics.slice(), stats: run.stats,
    issues, actions,
  };
}

module.exports = { playRun, checkInvariants, LIMITS };
