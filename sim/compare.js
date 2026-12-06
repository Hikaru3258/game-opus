/* Compare HP loss per combat kind for forced card vs base. node sim/compare.js cardId [n] */
'use strict';
const LS = require('./load.js'); const bot = require('./bot.js');
function go(force, N) {
  const agg = {};
  for (let i = 0; i < N; i++) {
    const run = LS.Run.newRun({ seed: 'CP' + i, diff: 'normal' }); if (force) LS.Run.addCard(run, force);
    const r = LS.rngFor('bot', 'CP' + i, 'normal', force || '');
    let n = 0, start = 0, key = null;
    while (run.phase !== 'defeat' && run.phase !== 'victory' && n++ < 30000) {
      if (run.phase === 'combat' && !key) { key = run.act + ':' + run.combatKind; start = run.hp; }
      bot.step(run, r, { noPick: true });
      if (key && run.phase !== 'combat') { const a = agg[key] = agg[key] || { n: 0, loss: 0, d: 0 }; a.n++; a.loss += start - run.hp; if (run.phase === 'defeat') a.d++; key = null; }
    }
  }
  return agg;
}
const f = process.argv[2], N = +(process.argv[3] || 200);
const a = go(null, N), b = go(f, N);
for (const k of Object.keys(a).sort()) console.log(k.padEnd(10), 'base n=' + a[k].n + ' loss=' + (a[k].loss / a[k].n).toFixed(1) + ' d=' + a[k].d, '|', f, b[k] ? 'n=' + b[k].n + ' loss=' + (b[k].loss / b[k].n).toFixed(1) + ' d=' + b[k].d : '-');
