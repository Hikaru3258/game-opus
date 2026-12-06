/* Enemy definitions. Values are base (difficulty multipliers applied in combat). */
(function (G) {
  'use strict';
  const D = (v, n) => ({ t: 'dmg', v, n: n || 1 });
  const B = (v) => ({ t: 'blk', v });
  const S = (s, v, to) => ({ t: 'st', s, v, to: to || 'self' });
  const ADD = (id, n, pile) => ({ t: 'add', id, n, pile });

  // ---- AI helpers ----
  const last = (e, k) => e.hist.slice(-(k || 1));
  const repeated = (e, m, k) => { const l = last(e, k); return l.length === k && l.every((x) => x === m); };
  /** weighted choice; moves used `maxRep` times in a row are excluded */
  function pickW(e, ctx, table, maxRep) {
    const mr = maxRep || 2;
    const ok = table.filter(([m]) => !repeated(e, m, mr));
    return ctx.rng.weighted(ok.length ? ok : table);
  }
  const cycle = (list) => (e) => list[(e.mem.ci = (e.mem.ci == null ? 0 : e.mem.ci + 1)) % list.length];
  const moveCount = (e) => e.hist.filter((m) => m !== 'stunned').length;

  const E = {
    // ======================= ACT 1 =======================
    mossSlime: {
      name: '苔スライム', act: 1, hp: [20, 24], look: { shape: 'blob', hue: 110, eyes: 2 },
      moves: { tackle: { name: '体当たり', fx: [D(7)] }, spit: { name: '粘液吐き', fx: [D(4), ADD('slime', 1, 'disc')] } },
      ai: (e, x) => pickW(e, x, [['tackle', 55], ['spit', 45]]),
    },
    wisp: {
      name: '鬼火', act: 1, hp: [13, 17], look: { shape: 'flame', hue: 190, eyes: 2 },
      init: { curl: (r) => r.range(3, 6) },
      moves: { bite: { name: '噛みつき', fx: [D(6)] }, grow: { name: '膨張', fx: [S('str', 3)] } },
      ai: (e, x) => pickW(e, x, [['bite', 75], ['grow', 25]], e.hist.slice(-1)[0] === 'grow' ? 1 : 2),
    },
    cultist: {
      name: '灰の祈祷師', act: 1, hp: [46, 50], look: { shape: 'robe', hue: 20, eyes: 1 },
      moves: { incant: { name: '詠唱', fx: [S('ritual', 3)] }, strike: { name: '灰の一撃', fx: [D(6)] } },
      ai: (e) => (moveCount(e) === 0 ? 'incant' : 'strike'),
    },
    caveLizard: {
      name: '洞窟トカゲ', act: 1, hp: [40, 44], look: { shape: 'beast', hue: 40, eyes: 2 },
      moves: { chomp: { name: '噛み砕き', fx: [D(11)] }, thrash: { name: '暴れ回る', fx: [D(7), B(5)] }, bellow: { name: '咆哮', fx: [S('str', 3), B(6)] } },
      ai: (e, x) => {
        if (moveCount(e) === 0) return 'chomp';
        const l = e.hist.slice(-1)[0];
        const t = [['chomp', 25], ['thrash', 30], ['bellow', 45]].filter(([m]) => m !== l || m === 'thrash');
        return pickW(e, x, t, 2);
      },
    },
    sporeling: {
      name: '胞子茸', act: 1, hp: [22, 26], look: { shape: 'mushroom', hue: 300, eyes: 2 },
      moves: { spores: { name: '胞子', fx: [S('vuln', 2, 'player')] }, slam: { name: 'ぶつかる', fx: [D(9)] } },
      ai: (e, x) => {
        if (moveCount(e) === 0) return x.rng.chance(0.5) ? 'spores' : 'slam';
        return e.hist.slice(-1)[0] === 'spores' ? 'slam' : (repeated(e, 'slam', 2) ? 'spores' : x.rng.weighted([['spores', 40], ['slam', 60]]));
      },
    },
    // ---- act 1 elites ----
    ragingBoar: {
      name: '暴れ猪', act: 1, elite: true, hp: [82, 86], look: { shape: 'beast', hue: 0, eyes: 2, horns: true },
      moves: { snort: { name: '鼻息', fx: [S('enrage', 2)] }, rush: { name: '突進', fx: [D(14)] }, gore: { name: '牙突き', fx: [D(6), S('vuln', 2, 'player')] } },
      ai: (e, x) => (moveCount(e) === 0 ? 'snort' : pickW(e, x, [['rush', 67], ['gore', 33]], 2)),
    },
    shellbeast: {
      name: '眠る甲殻獣', act: 1, elite: true, hp: [92, 98], sleepTurns: 3, look: { shape: 'shell', hue: 170, eyes: 2 },
      init: { asleep: 1, metal: 8 },
      moves: { crush: { name: '圧砕', fx: [D(16)] }, siphon: { name: '吸魂', fx: [S('str', -1, 'player'), S('dex', -1, 'player')] } },
      ai: cycle(['crush', 'crush', 'siphon']),
    },
    // ---- act 1 boss ----
    thornmaw: {
      name: '樹冠の番人', act: 1, boss: true, hp: [180, 180], look: { shape: 'tree', hue: 95, eyes: 3 },
      init: { thorns: 2 },
      moves: {
        lash: { name: '蔦打ち', fx: [D(7, 2)] }, thornShell: { name: '棘の殻', fx: [B(16), D(6)] },
        rootSlam: { name: '根の叩きつけ', fx: [D(15), ADD('wound', 2, 'disc')] }, bloom: { name: '開花', fx: [S('str', 2), B(10)] },
      },
      ai: cycle(['lash', 'thornShell', 'rootSlam', 'bloom']),
    },

    // ======================= ACT 2 =======================
    glassMoth: {
      name: '硝子の蝶', act: 2, hp: [32, 36], look: { shape: 'wing', hue: 200, eyes: 2 },
      moves: { flutter: { name: '羽ばたき', fx: [D(5, 2)] }, dust: { name: '鱗粉', fx: [D(6), S('weak', 1, 'player')] } },
      ai: (e, x) => pickW(e, x, [['flutter', 55], ['dust', 45]]),
    },
    shelfGolem: {
      name: '書架ゴーレム', act: 2, hp: [64, 70], look: { shape: 'golem', hue: 30, eyes: 2 },
      moves: { brace: { name: '身構え', fx: [B(12), S('str', 2)] }, slam: { name: '叩き潰し', fx: [D(22)] }, jab: { name: '小突き', fx: [D(9)] } },
      ai: cycle(['brace', 'slam', 'jab']),
    },
    inkBlob: {
      name: 'インク溜まり', act: 2, hp: [44, 48], look: { shape: 'blob', hue: 250, eyes: 3 },
      moves: { splash: { name: '墨はね', fx: [D(10), ADD('dazed', 1, 'draw')] }, engulf: { name: '呑み込み', fx: [D(6), S('frail', 2, 'player')] } },
      ai: (e, x) => pickW(e, x, [['splash', 60], ['engulf', 40]]),
    },
    pageWraith: {
      name: '頁の亡霊', act: 2, hp: [40, 44], look: { shape: 'ghost', hue: 60, eyes: 2 },
      moves: { drain: { name: '吸精', fx: [D(9), { t: 'heal', v: 6 }] }, whisper: { name: '囁き', fx: [S('weak', 2, 'player'), S('vuln', 1, 'player')] } },
      ai: (e, x) => (moveCount(e) === 0 ? (x.rng.chance(0.5) ? 'drain' : 'whisper') : e.hist.slice(-1)[0] === 'drain' ? 'whisper' : 'drain'),
    },
    hound: {
      name: '書庫の番犬', act: 2, hp: [50, 54], look: { shape: 'beast', hue: 270, eyes: 2 },
      moves: { bite: { name: '噛みつき', fx: [D(11)] }, howl: { name: '遠吠え', fx: [S('str', 2, 'allies')] } },
      ai: (e, x) => pickW(e, x, [['bite', 70], ['howl', 30]], e.hist.slice(-1)[0] === 'howl' ? 1 : 2),
    },
    mite: {
      name: '紙魚', act: 2, minion: true, hp: [10, 14], look: { shape: 'bug', hue: 45, eyes: 2 },
      moves: { nibble: { name: 'かじる', fx: [D(5)] } },
      ai: () => 'nibble',
    },
    // ---- act 2 elites ----
    mirrorKnight: {
      name: '鏡騎士', act: 2, elite: true, hp: [145, 150], look: { shape: 'knight', hue: 210, eyes: 1 },
      init: { artifact: 1, thorns: 3 },
      moves: { parry: { name: '受け流し', fx: [B(18), S('str', 2)] }, riposte: { name: '反撃', fx: [D(10, 2)] }, shatter: { name: '鏡砕き', fx: [D(26)] } },
      ai: cycle(['riposte', 'parry', 'shatter']),
    },
    bookwormQueen: {
      name: '紙魚の女王', act: 2, elite: true, hp: [118, 124], look: { shape: 'bug', hue: 330, eyes: 4, crown: true },
      moves: { brood: { name: '産卵', fx: [{ t: 'summon', id: 'mite', n: 2 }, B(8)] }, bite: { name: '女王の顎', fx: [D(13)] }, swarm: { name: '群れ', fx: [D(4, 3)] } },
      ai: (e, x) => {
        const mites = x.allies.filter((a) => a.id === 'mite').length;
        if (moveCount(e) === 0 || (mites < 2 && e.hist.slice(-1)[0] !== 'brood' && x.rng.chance(0.5))) return 'brood';
        return pickW(e, x, [['bite', 55], ['swarm', 45]]);
      },
    },
    // ---- act 2 boss ----
    archivist: {
      name: '鏡写しの司書', act: 2, boss: true, hp: [270, 270], look: { shape: 'robe', hue: 180, eyes: 3, crown: true },
      init: { mirror: 1 },
      moves: {
        index: { name: '索引', fx: [S('weak', 2, 'player'), S('frail', 2, 'player'), B(10)] }, quill: { name: '羽ペンの雨', fx: [D(6, 3)] },
        burnPages: { name: '焚書', fx: [D(8), ADD('burnCard', 2, 'disc')] }, tome: { name: '大典', fx: [D(24)] },
        rewrite: { name: '書き換え', fx: [{ t: 'cleanse' }, S('str', 3), B(20)] },
      },
      ai: (e) => {
        if (!e.mem.rewrote && e.hp < e.maxHp / 2) { e.mem.rewrote = 1; return 'rewrite'; }
        const l = ['index', 'quill', 'burnPages', 'tome'];
        e.mem.ci = e.mem.ci == null ? 0 : e.mem.ci + 1;
        return l[e.mem.ci % l.length];
      },
    },

    // ======================= ACT 3 =======================
    stardustBeast: {
      name: '星屑の獣', act: 3, hp: [64, 70], look: { shape: 'beast', hue: 230, eyes: 2, horns: true },
      moves: { pounce: { name: '飛びかかり', fx: [D(15)] }, stardust: { name: '星屑纏い', fx: [B(12), S('str', 3)] } },
      ai: (e, x) => pickW(e, x, [['pounce', 65], ['stardust', 35]], e.hist.slice(-1)[0] === 'stardust' ? 1 : 2),
    },
    hollowPilgrim: {
      name: '虚ろの巡礼者', act: 3, hp: [56, 60], look: { shape: 'robe', hue: 280, eyes: 0 },
      moves: { smite: { name: '鉄槌', fx: [D(13)] }, pray: { name: '祈り', fx: [{ t: 'heal', v: 10, to: 'allies' }, S('str', 2, 'allies')] } },
      ai: (e) => (moveCount(e) % 2 === 0 ? 'smite' : 'pray'),
    },
    voidSpawn: {
      name: '星喰いの眷属', act: 3, hp: [30, 34], look: { shape: 'eye', hue: 300, eyes: 1 },
      moves: { nibble: { name: '貪る', fx: [D(8)] }, hex: { name: '呪視', fx: [D(4), S('vuln', 1, 'player')] } },
      ai: (e, x) => pickW(e, x, [['nibble', 60], ['hex', 40]]),
    },
    obsidianLancer: {
      name: '黒曜騎兵', act: 3, hp: [76, 82], look: { shape: 'knight', hue: 0, eyes: 1 },
      moves: { windup: { name: '構え', fx: [B(16)] }, lance: { name: '突撃槍', fx: [D(30)] }, sweep: { name: '薙ぎ払い', fx: [D(10), S('frail', 2, 'player')] } },
      ai: cycle(['windup', 'lance', 'sweep']),
    },
    warpedStar: {
      name: '歪む星', act: 3, hp: [44, 48], look: { shape: 'star', hue: 50, eyes: 1 },
      moves: { flare: { name: '閃光', fx: [D(6), S('burn', 3, 'player')] }, implode: { name: '崩壊', fx: [D(26), { t: 'explode' }] } },
      ai: (e) => (moveCount(e) >= 3 ? 'implode' : 'flare'),
    },
    // ---- act 3 elites ----
    starA: {
      name: '明星', act: 3, elite: true, hp: [72, 76], look: { shape: 'star', hue: 40, eyes: 2 },
      moves: { blaze: { name: '灼光', fx: [D(9, 2)] }, empower: { name: '共鳴', fx: [S('str', 3, 'allies')] } },
      ai: cycle(['blaze', 'blaze', 'empower']),
    },
    starB: {
      name: '宵星', act: 3, elite: true, hp: [72, 76], look: { shape: 'star', hue: 260, eyes: 2 },
      moves: { shield: { name: '星の帳', fx: [{ t: 'blk', v: 12 }, S('regen', 3, 'allies')] }, beam: { name: '星光', fx: [D(18)] } },
      ai: cycle(['shield', 'beam']),
    },
    starDrake: {
      name: '星鱗の飛竜', act: 3, elite: true, hp: [195, 200], look: { shape: 'wing', hue: 340, eyes: 2, horns: true },
      moves: {
        breath: { name: '星の息吹', fx: [D(6, 4)] }, tailguard: { name: '尾の守り', fx: [B(20), S('str', 2)] },
        roar: { name: '咆哮', fx: [S('weak', 2, 'player'), S('vuln', 2, 'player')] }, maul: { name: '引き裂き', fx: [D(24)] },
      },
      ai: cycle(['roar', 'breath', 'tailguard', 'maul']),
    },
    // ---- act 3 boss ----
    devourer: {
      name: '星喰い', act: 3, boss: true, hp: [450, 450], look: { shape: 'eye', hue: 0, eyes: 5, crown: true },
      init: { artifact: 2 },
      moves: {
        gaze: { name: '凝視', fx: [S('vuln', 2, 'player'), S('weak', 2, 'player')] }, swallow: { name: '丸呑み', fx: [D(9, 3)] },
        gather: { name: '星を集める', fx: [B(30), S('str', 2)] }, eclipse: { name: '蝕', fx: [D(40)] },
        call: { name: '眷属招来', fx: [{ t: 'summon', id: 'voidSpawn', n: 2 }, S('str', 2)] },
      },
      ai: (e) => {
        if (!e.mem.called && e.hp < e.maxHp / 2) { e.mem.called = 1; return 'call'; }
        const l = ['gaze', 'swallow', 'gather', 'eclipse'];
        e.mem.ci = e.mem.ci == null ? 0 : e.mem.ci + 1;
        return l[e.mem.ci % l.length];
      },
    },
  };
  for (const k of Object.keys(E)) E[k].id = k;

  G.ENEMIES = E;
  G.ENCOUNTERS = {
    1: {
      weak: [['mossSlime', 'mossSlime'], ['wisp', 'wisp'], ['cultist'], ['caveLizard']],
      strong: [['sporeling', 'mossSlime'], ['wisp', 'wisp', 'wisp'], ['mossSlime', 'mossSlime', 'mossSlime'], ['cultist', 'sporeling'], ['caveLizard', 'wisp'], ['sporeling', 'sporeling', 'wisp']],
      elite: [['ragingBoar'], ['shellbeast']],
      boss: [['thornmaw']],
    },
    2: {
      weak: [['glassMoth', 'glassMoth'], ['shelfGolem'], ['inkBlob'], ['pageWraith', 'glassMoth']],
      strong: [['hound', 'hound'], ['glassMoth', 'glassMoth', 'glassMoth'], ['shelfGolem', 'glassMoth'], ['inkBlob', 'pageWraith'], ['pageWraith', 'pageWraith'], ['hound', 'inkBlob']],
      elite: [['mirrorKnight'], ['bookwormQueen']],
      boss: [['archivist']],
    },
    3: {
      weak: [['stardustBeast'], ['voidSpawn', 'voidSpawn'], ['obsidianLancer'], ['warpedStar', 'warpedStar']],
      strong: [['stardustBeast', 'hollowPilgrim'], ['obsidianLancer', 'voidSpawn'], ['warpedStar', 'warpedStar', 'voidSpawn'], ['hollowPilgrim', 'voidSpawn', 'voidSpawn'], ['stardustBeast', 'stardustBeast'], ['voidSpawn', 'voidSpawn', 'voidSpawn']],
      elite: [['starA', 'starB'], ['starDrake']],
      boss: [['devourer']],
    },
  };
})(globalThis.LS = globalThis.LS || {});
