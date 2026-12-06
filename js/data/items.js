/* Relics & potions. Combat hooks receive (combat, API, ...). Run hooks receive (run, rng). */
(function (G) {
  'use strict';
  const R = {
    // ---- starter ----
    oldLantern: { name: '古びた灯籠', rar: 'starter', icon: '🏮', desc: '戦闘終了時、HPを6回復する。', combatEndHeal: 6 },
    // ---- common ----
    ironRing: { name: '鉄の指輪', rar: 'common', icon: '💍', desc: '戦闘開始時、ブロック10を得る。', combatStart: (c, A) => A.gainBlock(c, c.p, 10) },
    flint: { name: '火打石', rar: 'common', icon: '🪨', desc: '戦闘開始時、敵全体に燃焼3を付与。', combatStart: (c, A) => A.alive(c).forEach((e) => A.applyStatus(c, e, 'burn', 3, true)) },
    frostCharm: { name: '霜の護符', rar: 'common', icon: '❄', desc: '戦闘開始時、敵全体に衰弱1を付与。', combatStart: (c, A) => A.alive(c).forEach((e) => A.applyStatus(c, e, 'weak', 1, true)) },
    stormJar: { name: '雷の瓶', rar: 'common', icon: '🫙', desc: '戦闘開始時、帯電3を得る。', combatStart: (c, A) => A.applyStatus(c, c.p, 'charge', 3) },
    shadowFeather: { name: '影の羽根', rar: 'common', icon: '🪶', desc: '戦闘開始時、敵全体に脆弱1を付与。', combatStart: (c, A) => A.alive(c).forEach((e) => A.applyStatus(c, e, 'vuln', 1, true)) },
    ripeFruit: { name: '熟れた果実', rar: 'common', icon: '🍑', desc: '取得時、最大HP+8。', onPickup: (run) => { run.maxHp += 8; run.hp += 8; } },
    goldBell: { name: '金の鈴', rar: 'common', icon: '🔔', desc: '獲得するゴールド+25%。', goldMul: 1.25 },
    whetstone: { name: '砥石', rar: 'common', icon: '🔪', desc: '取得時、ランダムなアタック2枚を強化。', onPickup: (run, r) => G.Run.upgradeRandom(run, r, 'atk', 2) },
    polishCloth: { name: '磨き布', rar: 'common', icon: '🧽', desc: '取得時、ランダムなスキル2枚を強化。', onPickup: (run, r) => G.Run.upgradeRandom(run, r, 'skl', 2) },
    hardBread: { name: '硬いパン', rar: 'common', icon: '🥖', desc: '休憩での回復量+15。', restBonus: 15 },
    vigorBand: { name: '活力の腕輪', rar: 'common', icon: '📿', desc: '戦闘開始時、筋力1を得る。', combatStart: (c, A) => A.applyStatus(c, c.p, 'str', 1) },
    swiftBoots: { name: '俊足の靴', rar: 'common', icon: '👢', desc: '戦闘開始時、敏捷1を得る。', combatStart: (c, A) => A.applyStatus(c, c.p, 'dex', 1) },
    // ---- uncommon ----
    lampOil: { name: '灯油の小瓶', rar: 'uncommon', icon: '🧴', desc: '各戦闘の1ターン目、エナジー+1。', turnStart: (c) => { if (c.turn === 1) c.p.energy += 1; } },
    penNib: { name: '羽根ペン', rar: 'uncommon', icon: '🖋', desc: 'アタック10枚ごとに、その攻撃のダメージが2倍。', beforePlay: (c, A, card, ctx) => { if (card.type === 'atk' && c.counters.attacks % 10 === 0) ctx.mul = 2; } },
    obsidianHeart: { name: '黒曜の心臓', rar: 'uncommon', icon: '🖤', desc: 'カードが廃棄されるたび、ブロック3を得る。', onExhaust: (c, A) => A.gainBlock(c, c.p, 3) },
    herbPouch: { name: '薬草袋', rar: 'uncommon', icon: '👝', desc: 'ポーション枠+1。取得時ランダムなポーションを得る。', onPickup: (run, r) => { run.potions.push(null); G.Run.givePotion(run, r); } },
    hourglass: { name: '砂時計', rar: 'uncommon', icon: '⏳', desc: '3ターンごとにエナジー+1。', turnStart: (c) => { if (c.turn % 3 === 0) c.p.energy += 1; } },
    thornMail: { name: '棘の外套', rar: 'uncommon', icon: '🧥', desc: '戦闘開始時、棘3を得る。', combatStart: (c, A) => A.applyStatus(c, c.p, 'thorns', 3) },
    // ---- rare ----
    phoenixFeather: { name: '不死鳥の羽', rar: 'rare', icon: '🪽', desc: '戦闘中に一度だけ、死亡時にHP50%で復活する（ランで1回）。', oneShot: true },
    emberCore: { name: '燠火の核', rar: 'rare', icon: '🔴', desc: '燃焼を付与するたび、さらに+1。' },
    kingsSeal: { name: '王の印章', rar: 'rare', icon: '🔏', desc: 'カード報酬の選択肢+1。', rewardChoices: 1 },
    // ---- boss ----
    sunstone: { name: '太陽石', rar: 'boss', icon: '☀', desc: 'エナジー+1。休憩でHPを回復できない。', energy: 1, noRestHeal: true },
    starShard: { name: '星の欠片', rar: 'boss', icon: '✴', desc: 'エナジー+1。カード報酬の選択肢-1。', energy: 1, rewardChoices: -1 },
    cursedKey: { name: '呪われた鍵', rar: 'boss', icon: '🗝', desc: 'エナジー+1。取得時、呪い「後悔」を得る。', energy: 1, onPickup: (run) => G.Run.addCard(run, 'regret') },
    abyssEye: { name: '深淵の瞳', rar: 'boss', icon: '👁', desc: '毎ターン追加で1枚引く。', draw: 1 },
    giantHeart: { name: '巨人の心臓', rar: 'boss', icon: '❤', desc: '取得時、最大HP+20しHPを全回復。', onPickup: (run) => { run.maxHp += 20; run.hp = run.maxHp; } },
    blackStar: { name: '黒い星', rar: 'boss', icon: '★', desc: 'エリートがレリックを2つ落とす。', eliteRelics: 1 },
  };
  for (const k of Object.keys(R)) R[k].id = k;

  const P = {
    firePot: { name: '爆炎瓶', icon: '🧨', tgt: 'none', desc: '敵全体に10ダメージ。', fx: [{ t: 'dmg', v: 10, n: 1, all: true }] },
    healPot: { name: '回復薬', icon: '🧪', tgt: 'none', desc: 'HPを20回復。', fx: [{ t: 'heal', v: 20 }] },
    strPot: { name: '剛力薬', icon: '💪', tgt: 'none', desc: '筋力2を得る。', fx: [{ t: 'st', s: 'str', v: 2, to: 'self' }] },
    blockPot: { name: '鉄壁薬', icon: '🛡', tgt: 'none', desc: 'ブロック12を得る。', fx: [{ t: 'blk', v: 12 }] },
    drawPot: { name: '迅速薬', icon: '📜', tgt: 'none', desc: 'カードを3枚引く。', fx: [{ t: 'draw', v: 3 }] },
    energyPot: { name: '活力薬', icon: '⚡', tgt: 'none', desc: 'エナジー+2。', fx: [{ t: 'en', v: 2 }] },
    weakPot: { name: '呪詛の香', icon: '🌫', tgt: 'enemy', desc: '衰弱3と脆弱3を付与。', fx: [{ t: 'st', s: 'weak', v: 3, to: 'enemy' }, { t: 'st', s: 'vuln', v: 3, to: 'enemy' }] },
    burnPot: { name: '火炎瓶', icon: '🔥', tgt: 'enemy', desc: '燃焼8を付与。', fx: [{ t: 'st', s: 'burn', v: 8, to: 'enemy' }] },
  };
  for (const k of Object.keys(P)) P[k].id = k;

  G.RELICS = R;
  G.POTIONS = P;
})(globalThis.LS = globalThis.LS || {});
