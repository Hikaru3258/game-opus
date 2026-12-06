/* Fixed-deck combat harness: node sim/duel.js <enemyIds,comma> <extraCard|-> [n] */
'use strict';
const LS = require('./load.js'); const bot = require('./bot.js');
const enemies = process.argv[2].split(','), extra = process.argv[3], N = +(process.argv[4] || 300);
function fight(extraCard, i) {
  const run = LS.Run.newRun({ seed: 'D' + i, diff: 'normal' });
  if (extraCard && extraCard !== '-') for (const c of extraCard.split('+')) LS.Run.addCard(run, c);
  run.hp = 60;
  run.phase = 'map';
  run.combatKind = 'boss';
  run.combat = LS.Combat.create({ deck: run.deck, hp: run.hp, maxHp: run.maxHp, relics: [], enemies, rngState: LS.rngState('D' + i), diff: { hpMul: 0.78, dmgMul: 0.78 } });
  run.phase = 'combat';
  const r = LS.rngFor('b' + i);
  let n = 0;
  while (!run.combat.result && n++ < 2000) bot.step(run, r, {});
  return { win: run.combat.result === 'win', hp: run.combat.p.hp, turns: run.combat.turn };
}
for (const x of ['-', extra]) {
  let w = 0, hp = 0, t = 0;
  for (let i = 0; i < N; i++) { const f = fight(x, i); w += f.win; hp += f.hp; t += f.turns; }
  console.log(x.padEnd(14), 'win', (w / N * 100).toFixed(1) + '%', 'hpLeft', (hp / N).toFixed(1), 'turns', (t / N).toFixed(1));
}
