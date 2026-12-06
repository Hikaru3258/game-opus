/* Status effects & powers. decay: 'turn' = -1 at end of owner's turn, 'none' = permanent, 'special' = handled in engine. */
(function (G) {
  'use strict';
  const S = {
    str:      { name: '筋力', icon: '💪', kind: 'buff', decay: 'none', neg: true, desc: '攻撃ダメージ +{v}' },
    dex:      { name: '敏捷', icon: '🌀', kind: 'buff', decay: 'none', neg: true, desc: 'カードのブロック +{v}' },
    weak:     { name: '衰弱', icon: '❄', kind: 'debuff', decay: 'turn', desc: '与える攻撃ダメージ -25%（残り{v}ターン）' },
    vuln:     { name: '脆弱', icon: '🎯', kind: 'debuff', decay: 'turn', desc: '受ける攻撃ダメージ +50%（残り{v}ターン）' },
    frail:    { name: '崩れ', icon: '🧱', kind: 'debuff', decay: 'turn', desc: 'カードで得るブロック -25%（残り{v}ターン）' },
    burn:     { name: '燃焼', icon: '🔥', kind: 'debuff', decay: 'special', desc: 'ターン開始時に{v}ダメージ（ブロック無視）。その後1減る' },
    stun:     { name: '凍結', icon: '🧊', kind: 'debuff', decay: 'special', desc: '次の行動ができない' },
    strDown:  { name: '一時筋力', icon: '⏳', kind: 'debuff', decay: 'special', desc: 'ターン終了時に筋力を{v}失う' },
    charge:   { name: '帯電', icon: '⚡', kind: 'buff', decay: 'special', desc: 'ターン終了時、ランダムな敵に{v}ダメージを与え、帯電が半分になる。放電カードで消費できる' },
    thorns:   { name: '棘', icon: '🌵', kind: 'buff', decay: 'none', desc: '攻撃を受けるたび、攻撃者に{v}ダメージ' },
    regen:    { name: '再生', icon: '💚', kind: 'buff', decay: 'turn', desc: 'ターン終了時にHPを{v}回復' },
    ritual:   { name: '儀式', icon: '🕯', kind: 'buff', decay: 'none', desc: 'ターン終了時に筋力+{v}' },
    artifact: { name: '結界', icon: '🔷', kind: 'buff', decay: 'none', desc: '次の弱体効果を{v}回無効化' },
    metal:    { name: '鉄壁', icon: '🛡', kind: 'buff', decay: 'none', desc: 'ターン終了時にブロック+{v}' },
    iceWall:  { name: '氷壁', icon: '🧊', kind: 'buff', decay: 'special', desc: '次のターン開始時、ブロックが消えない（{v}回）' },
    enrage:   { name: '激昂', icon: '💢', kind: 'buff', decay: 'none', desc: 'あなたがスキルを使うたび筋力+{v}' },
    curl:     { name: '丸まり', icon: '🐚', kind: 'buff', decay: 'special', desc: '初めてダメージを受けた時ブロック+{v}' },
    asleep:   { name: '睡眠', icon: '💤', kind: 'buff', decay: 'special', desc: '眠っている。ダメージで目覚める' },
    mirror:   { name: '鏡面', icon: '🪞', kind: 'buff', decay: 'none', desc: 'あなたがパワーを使うたび筋力+{v}' },
    // ---- player powers ----
    pInferno: { name: '業火の心', icon: '🔥', kind: 'power', decay: 'none', desc: '燃焼を付与するたび、さらに+{v}' },
    pPyre:    { name: '火葬の儀', icon: '⚱', kind: 'power', decay: 'none', desc: 'ターン終了時、敵全体に燃焼{v}' },
    pNoDecay: { name: '煉獄', icon: '♨', kind: 'power', decay: 'none', desc: '敵の燃焼が減らない' },
    pGlacier: { name: '氷河の心', icon: '🏔', kind: 'power', decay: 'none', desc: 'ブロックがターン開始時に消えない' },
    pFrostArmor: { name: '霜纏い', icon: '❄', kind: 'power', decay: 'none', desc: 'カードを使うたびブロック+{v}' },
    pStorm:   { name: '嵐の心', icon: '🌩', kind: 'power', decay: 'none', desc: 'ターン開始時に帯電+{v}' },
    pDynamo:  { name: '発電機', icon: '⚙', kind: 'power', decay: 'none', desc: 'アタックを使うたび帯電+{v}' },
    pSupercon:{ name: '超伝導', icon: '💠', kind: 'power', decay: 'none', desc: '帯電が半減せず、放電しても減らない' },
    pShadow:  { name: '影の契約', icon: '🌑', kind: 'power', decay: 'none', desc: 'カードが廃棄されるたび、ランダムな敵に{v}ダメージ' },
    pBlades:  { name: '影刃の舞', icon: '🗡', kind: 'power', decay: 'none', desc: 'ターン開始時、影刃を{v}枚手札に加える' },
    pCorrupt: { name: '闇堕ち', icon: '🖤', kind: 'power', decay: 'none', desc: 'スキルのコストが0になり、使うと廃棄される' },
    pDemon:   { name: '鬼神化', icon: '👹', kind: 'power', decay: 'none', desc: 'ターン開始時に筋力+{v}' },
    pEnergy:  { name: '燃え盛る魂', icon: '🌞', kind: 'power', decay: 'none', desc: 'ターン開始時にエナジー+{v}' },
  };
  for (const k of Object.keys(S)) S[k].id = k;
  G.STATUS = S;
  G.isDebuff = (id) => S[id] && S[id].kind === 'debuff';
})(globalThis.LS = globalThis.LS || {});
