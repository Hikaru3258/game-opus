/* Seeded RNG (sfc32). State is a plain array → JSON-serializable. */
(function (G) {
  'use strict';

  function hashString(str) {
    // cyrb128 → four 32-bit seeds
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < str.length; i++) {
      const k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
  }

  /** RNG wraps a mutable 4-int state array (owned by the caller's JSON state). */
  function RNG(state) {
    this.s = state;
  }
  RNG.prototype.next = function () {
    const s = this.s;
    let a = s[0] >>> 0, b = s[1] >>> 0, c = s[2] >>> 0, d = s[3] >>> 0;
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) >>> 0;
    s[0] = a >>> 0; s[1] = b >>> 0; s[2] = c >>> 0; s[3] = d >>> 0;
    return t / 4294967296;
  };
  RNG.prototype.int = function (n) { return Math.floor(this.next() * n); };
  RNG.prototype.range = function (lo, hi) { return lo + this.int(hi - lo + 1); };
  RNG.prototype.chance = function (p) { return this.next() < p; };
  RNG.prototype.pick = function (arr) { return arr.length ? arr[this.int(arr.length)] : undefined; };
  RNG.prototype.shuffle = function (arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };
  RNG.prototype.weighted = function (entries) {
    // entries: [[value, weight], ...]
    let total = 0;
    for (const e of entries) total += Math.max(0, e[1]);
    if (total <= 0) return entries.length ? entries[0][0] : undefined;
    let r = this.next() * total;
    for (const e of entries) {
      r -= Math.max(0, e[1]);
      if (r < 0) return e[0];
    }
    return entries[entries.length - 1][0];
  };

  function makeState(seed, ...parts) {
    const st = hashString(String(seed) + '|' + parts.join('|'));
    // warm up
    const r = new RNG(st);
    for (let i = 0; i < 12; i++) r.next();
    return st;
  }

  function randomSeed() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    const src = (typeof crypto !== 'undefined' && crypto.getRandomValues)
      ? crypto.getRandomValues(new Uint32Array(8))
      : Array.from({ length: 8 }, () => Math.floor(Math.random() * 4294967296));
    for (let i = 0; i < 8; i++) s += chars[src[i] % chars.length];
    return s.slice(0, 4) + '-' + s.slice(4);
  }

  G.RNG = RNG;
  G.rngState = makeState;
  G.rngFor = function (seed, ...parts) { return new RNG(makeState(seed, ...parts)); };
  G.hashString = hashString;
  G.randomSeed = randomSeed;
})(globalThis.LS = globalThis.LS || {});
