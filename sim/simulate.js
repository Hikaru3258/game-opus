#!/usr/bin/env node
/* Mass simulation. Usage:
 *   node sim/simulate.js --runs 1000 --diff all [--out sim/results.json]
 *   node sim/simulate.js --cardpower --runs 200      (forced-inclusion card test, normal)
 */
'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

if (!isMainThread) {
  const { playRun } = require('./runner.js');
  const LSw = require('./load.js');
  for (const [k, v] of Object.entries(workerData.set || {})) { const [d, f] = k.split('.'); LSw.Run.DIFFS[d][f] = v; }
  const out = [];
  for (const job of workerData.jobs) {
    const res = playRun(job.seed, job.diff, job.opts);
    if (!workerData.full) { delete res.deck; delete res.relics; }
    res.force = job.opts && job.opts.force;
    out.push(res);
  }
  parentPort.postMessage(out);
  return;
}

function args() {
  const a = process.argv.slice(2), o = { runs: 1000, diff: 'all', out: null, cardpower: false, prefix: 'S' };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--runs') o.runs = +a[++i];
    else if (a[i] === '--diff') o.diff = a[++i];
    else if (a[i] === '--out') o.out = a[++i];
    else if (a[i] === '--cardpower') o.cardpower = true;
    else if (a[i] === '--prefix') o.prefix = a[++i];
    else if (a[i] === '--random') o.random = true;
    else if (a[i] === '--nopick') o.noPick = true;
    else if (a[i] === '--chaos') o.chaos = +a[++i];
    else if (a[i] === '--set') { o.set = o.set || {}; const [k, v] = a[++i].split('='); o.set[k] = +v; }
  }
  return o;
}

let SET = {};
function runJobs(jobs, full) {
  const n = Math.max(1, Math.min(os.cpus().length - 1, 9));
  const chunks = Array.from({ length: n }, () => []);
  jobs.forEach((j, i) => chunks[i % n].push(j));
  return Promise.all(chunks.filter((c) => c.length).map((c) => new Promise((res, rej) => {
    const w = new Worker(__filename, { workerData: { jobs: c, full, set: SET } });
    w.on('message', res);
    w.on('error', rej);
  }))).then((parts) => parts.flat());
}

function pct(x) { return (100 * x).toFixed(1) + '%'; }

function summarize(results, diff) {
  const rs = results.filter((r) => r.diff === diff);
  const wins = rs.filter((r) => r.win).length;
  const crashes = rs.filter((r) => r.issues.some((i) => i.type === 'crash'));
  const stuck = rs.filter((r) => r.issues.some((i) => i.type === 'stuck'));
  const inv = rs.filter((r) => r.issues.some((i) => i.type === 'invariant' || i.type === 'save'));
  const actDeaths = { 1: 0, 2: 0, 3: 0 };
  const killers = {};
  for (const r of rs) if (!r.win && !r.issues.length) { actDeaths[r.act]++; killers[r.deathBy] = (killers[r.deathBy] || 0) + 1; }
  const topKillers = Object.entries(killers).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const avg = (f) => rs.reduce((s, r) => s + f(r), 0) / Math.max(1, rs.length);
  return {
    diff, runs: rs.length, wins, winRate: wins / Math.max(1, rs.length),
    crashes: crashes.length, stuck: stuck.length, invariant: inv.length,
    deathsByAct: actDeaths, topKillers, avgFloor: avg((r) => r.floor), avgTurns: avg((r) => r.stats ? r.stats.turns : 0),
    sampleIssues: rs.flatMap((r) => r.issues.map((i) => Object.assign({ seed: r.seed }, i))).slice(0, 10),
  };
}

async function main() {
  const o = args();
  SET = o.set || {};
  const t0 = Date.now();
  if (o.cardpower) return cardPower(o, t0);
  const diffs = o.diff === 'all' ? ['easy', 'normal', 'hard'] : o.diff.split(',');
  const jobs = [];
  for (const diff of diffs) for (let i = 0; i < o.runs; i++) jobs.push({ seed: o.prefix + i, diff, opts: { random: !!o.random, chaos: o.chaos || 0 } });
  const results = await runJobs(jobs, true);
  const summary = diffs.map((d) => summarize(results, d));
  for (const s of summary) {
    console.log(`[${s.diff}] runs=${s.runs} win=${pct(s.winRate)} crash=${s.crashes} stuck=${s.stuck} invariant=${s.invariant} avgFloor=${s.avgFloor.toFixed(1)} deathsByAct=${JSON.stringify(s.deathsByAct)}`);
    console.log('   killers: ' + s.topKillers.map(([k, v]) => k + ':' + v).join(', '));
    for (const i of s.sampleIssues) console.log('   ISSUE ' + JSON.stringify(i));
  }
  // card pick stats (winning vs losing decks)
  const cardStats = {};
  for (const r of results) {
    const seen = new Set(r.deck.map((x) => x.replace('+', '')));
    for (const id of seen) { cardStats[id] = cardStats[id] || { n: 0, w: 0 }; cardStats[id].n++; if (r.win) cardStats[id].w++; }
  }
  const relicStats = {};
  for (const r of results) for (const id of r.relics) { relicStats[id] = relicStats[id] || { n: 0, w: 0 }; relicStats[id].n++; if (r.win) relicStats[id].w++; }
  console.log('time ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  if (o.out) fs.writeFileSync(path.resolve(o.out), JSON.stringify({ date: new Date().toISOString(), summary, cardStats, relicStats }, null, 1));
}

async function cardPower(o, t0) {
  const LS = require('./load.js');
  const ids = LS.CARD_LIST.filter((c) => ['common', 'uncommon', 'rare'].indexOf(c.rar) >= 0).map((c) => c.id);
  const jobs = [];
  const forces = [''].concat(ids);
  for (const f of forces) for (let i = 0; i < o.runs; i++) jobs.push({ seed: 'CP' + i, diff: 'normal', opts: { force: f || undefined, noPick: !!o.noPick } });
  const results = await runJobs(jobs, false);
  const by = {};
  for (const r of results) { const k = r.force || 'BASE'; by[k] = by[k] || { n: 0, w: 0, floor: 0 }; by[k].n++; if (r.win) by[k].w++; by[k].floor += r.floor; }
  const base = by.BASE;
  const rows = ids.map((id) => {
    const b = by[id];
    // score: win rate + floor progress (more signal than win rate alone)
    return { id, name: LS.CARDS[id].name, rar: LS.CARDS[id].rar, el: LS.CARDS[id].el, win: b.w / b.n, floor: b.floor / b.n, dWin: b.w / b.n - base.w / base.n, dFloor: b.floor / b.n - base.floor / base.n };
  }).sort((a, b) => b.dFloor - a.dFloor);
  console.log(`BASE win=${pct(base.w / base.n)} floor=${(base.floor / base.n).toFixed(2)} (n=${base.n})`);
  for (const r of rows) console.log(`${r.id.padEnd(15)} ${r.name.padEnd(8)} ${r.rar.padEnd(9)} ${r.el.padEnd(8)} dWin=${(r.dWin * 100).toFixed(1).padStart(6)}  dFloor=${r.dFloor.toFixed(2).padStart(6)}`);
  console.log('time ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  if (o.out) fs.writeFileSync(path.resolve(o.out), JSON.stringify({ base: { win: base.w / base.n, floor: base.floor / base.n }, rows }, null, 1));
}

main().catch((e) => { console.error(e); process.exit(1); });
