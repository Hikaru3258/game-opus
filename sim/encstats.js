/* Per-encounter HP loss stats (diagnostic). node sim/encstats.js normal 300 */
'use strict';
const LS = require('./load.js'); const bot = require('./bot.js');
const diff = process.argv[2] || 'normal', N = +(process.argv[3] || 300);
const agg = {};
for (let i = 0; i < N; i++) {
  const run = LS.Run.newRun({ seed: 'E' + i, diff }); const r = LS.rngFor('bot', 'E' + i);
  let n = 0, startHp = 0, key = null, turns = 0;
  while (run.phase !== 'defeat' && run.phase !== 'victory' && n++ < 30000) {
    const ph = run.phase;
    if (ph === 'combat' && !key) { key = run.act + ':' + run.combat.en.map((e) => e.id).join(','); startHp = run.hp; }
    bot.step(run, r, {});
    if (key && run.phase !== 'combat') {
      const a = agg[key] = agg[key] || { n: 0, loss: 0, deaths: 0, turns: 0 };
      a.n++; a.loss += startHp - run.hp; a.turns += run.stats.turns - turns; turns = run.stats.turns;
      if (run.phase === 'defeat') a.deaths++;
      key = null;
    }
  }
}
for (const [k, a] of Object.entries(agg).sort()) console.log(k.padEnd(50), 'n=' + String(a.n).padStart(4), 'avgLoss=' + (a.loss / a.n).toFixed(1).padStart(5), 'turns=' + (a.turns / a.n).toFixed(1), 'deaths=' + a.deaths);
