/* Card definitions. Descriptions are generated from fx (see core/describe.js). */
(function (G) {
  'use strict';
  // --- tiny DSL helpers ---
  const dmg = (v, n, o) => Object.assign({ t: 'dmg', v, n: n || 1 }, o || {});
  const all = (v, n) => ({ t: 'dmg', v, n: n || 1, all: true });
  const rnd = (v, n) => ({ t: 'dmg', v, n: n || 1, rand: true });
  const blk = (v) => ({ t: 'blk', v });
  const draw = (v) => ({ t: 'draw', v });
  const en = (v) => ({ t: 'en', v });
  const st = (s, v, to) => ({ t: 'st', s, v, to: to || 'enemy' });
  const add = (id, n, pile, up) => ({ t: 'add', id, n: n || 1, pile: pile || 'hand', up: up ? 1 : 0 });
  const iff = (c, s, then) => ({ t: 'if', c, s, then });

  const C = [
    // ================= NEUTRAL =================
    { id: 'strike', name: '斬撃', el: 'neutral', type: 'atk', rar: 'basic', cost: 1, tgt: 'enemy', fx: [dmg(6)], up: { fx: [dmg(9)] } },
    { id: 'defend', name: '防御', el: 'neutral', type: 'skl', rar: 'basic', cost: 1, tgt: 'none', fx: [blk(5)], up: { fx: [blk(8)] } },
    { id: 'bash', name: '強打', el: 'neutral', type: 'atk', rar: 'common', cost: 2, tgt: 'enemy', fx: [dmg(10), st('vuln', 2)], up: { fx: [dmg(13), st('vuln', 3)] } },
    { id: 'twin', name: '二連斬', el: 'neutral', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(5, 2)], up: { fx: [dmg(7, 2)] } },
    { id: 'guardStrike', name: '盾打ち', el: 'neutral', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(5), blk(5)], up: { fx: [dmg(7), blk(7)] } },
    { id: 'parry', name: '受け流し', el: 'neutral', type: 'skl', rar: 'common', cost: 1, tgt: 'none', fx: [blk(6), draw(1)], up: { fx: [blk(9), draw(1)] } },
    { id: 'pommel', name: '踏み込み', el: 'neutral', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(7), draw(1)], up: { fx: [dmg(10), draw(1)] } },
    { id: 'cleave', name: '旋風斬', el: 'neutral', type: 'atk', rar: 'common', cost: 1, tgt: 'none', fx: [all(8)], up: { fx: [all(11)] } },
    { id: 'poke', name: '抜き打ち', el: 'neutral', type: 'atk', rar: 'common', cost: 0, tgt: 'enemy', fx: [dmg(4)], up: { fx: [dmg(6)] } },
    { id: 'breath', name: '息継ぎ', el: 'neutral', type: 'skl', rar: 'common', cost: 1, tgt: 'none', fx: [draw(2), blk(3)], up: { fx: [draw(3), blk(3)] } },
    { id: 'inflame', name: '鍛錬', el: 'neutral', type: 'pow', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('str', 2, 'self')], up: { fx: [st('str', 3, 'self')] } },
    { id: 'ironWill', name: '鉄の意志', el: 'neutral', type: 'pow', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('metal', 3, 'self')], up: { fx: [st('metal', 4, 'self')] } },
    { id: 'firstAid', name: '応急手当', el: 'neutral', type: 'skl', rar: 'uncommon', cost: 1, tgt: 'none', exhaust: true, fx: [{ t: 'heal', v: 5 }], up: { fx: [{ t: 'heal', v: 7 }] } },
    { id: 'secondWind', name: '奮起', el: 'neutral', type: 'skl', rar: 'uncommon', cost: 1, tgt: 'none', exhaust: true, fx: [en(2)], up: { cost: 0 } },
    { id: 'battleCry', name: '鬨の声', el: 'neutral', type: 'skl', rar: 'uncommon', cost: 0, tgt: 'none', fx: [st('str', 3, 'self'), st('strDown', 3, 'self')], up: { fx: [st('str', 5, 'self'), st('strDown', 5, 'self')] } },
    { id: 'bigSwing', name: '渾身の一撃', el: 'neutral', type: 'atk', rar: 'uncommon', cost: 3, tgt: 'enemy', fx: [dmg(30)], up: { fx: [dmg(40)] } },
    { id: 'demonForm', name: '鬼神化', el: 'neutral', type: 'pow', rar: 'rare', cost: 2, tgt: 'none', fx: [st('pDemon', 2, 'self')], up: { fx: [st('pDemon', 3, 'self')] } },
    { id: 'offering', name: '灯の献身', el: 'neutral', type: 'skl', rar: 'rare', cost: 0, tgt: 'none', exhaust: true, fx: [{ t: 'lose', v: 4 }, en(2), draw(3)], up: { fx: [{ t: 'lose', v: 4 }, en(2), draw(5)] } },
    { id: 'whirl', name: '旋刃乱舞', el: 'neutral', type: 'atk', rar: 'rare', cost: -1, tgt: 'none', fx: [{ t: 'x', fx: [all(6)] }], up: { fx: [{ t: 'x', fx: [all(8)] }] } },
    { id: 'lanternSoul', name: '燃え盛る魂', el: 'neutral', type: 'pow', rar: 'rare', cost: 2, tgt: 'none', fx: [st('pEnergy', 1, 'self')], up: { cost: 1 } },

    // ================= FIRE =================
    { id: 'kindle', name: '火の粉', el: 'fire', type: 'atk', rar: 'basic', cost: 1, tgt: 'enemy', fx: [dmg(5), st('burn', 2)], up: { fx: [dmg(6), st('burn', 4)] } },
    { id: 'ember', name: '燻り矢', el: 'fire', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(4), st('burn', 4)], up: { fx: [dmg(5), st('burn', 6)] } },
    { id: 'fireBolt', name: '火炎弾', el: 'fire', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(7), iff('tgtSt', 'burn', [dmg(5)])], up: { fx: [dmg(9), iff('tgtSt', 'burn', [dmg(7)])] } },
    { id: 'ignite', name: '着火', el: 'fire', type: 'skl', rar: 'common', cost: 1, tgt: 'enemy', fx: [st('burn', 6)], up: { fx: [st('burn', 9)] } },
    { id: 'flameWard', name: '炎の盾', el: 'fire', type: 'skl', rar: 'common', cost: 1, tgt: 'none', fx: [blk(6), st('burn', 2, 'all')], up: { fx: [blk(8), st('burn', 3, 'all')] } },
    { id: 'scorch', name: '焦熱波', el: 'fire', type: 'atk', rar: 'common', cost: 2, tgt: 'none', fx: [all(6), st('burn', 3, 'all')], up: { fx: [all(8), st('burn', 5, 'all')] } },
    { id: 'smolder', name: '火種', el: 'fire', type: 'skl', rar: 'common', cost: 0, tgt: 'enemy', fx: [st('burn', 3)], up: { fx: [st('burn', 5)] } },
    { id: 'inferno', name: '業火の心', el: 'fire', type: 'pow', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('pInferno', 2, 'self')], up: { cost: 0 } },
    { id: 'pyre', name: '火葬の儀', el: 'fire', type: 'pow', rar: 'uncommon', cost: 2, tgt: 'none', fx: [st('pPyre', 2, 'self')], up: { fx: [st('pPyre', 3, 'self')] } },
    { id: 'combust', name: '爆ぜる炎', el: 'fire', type: 'atk', rar: 'uncommon', cost: 1, tgt: 'enemy', fx: [{ t: 'dmgPer', base: 4, per: 'burn', k: 1 }], up: { fx: [{ t: 'dmgPer', base: 6, per: 'burn', k: 1.5 }] } },
    { id: 'fuel', name: '薪くべ', el: 'fire', type: 'skl', rar: 'uncommon', cost: 1, tgt: 'enemy', exhaust: true, fx: [{ t: 'burnMul', k: 2 }], up: { fx: [{ t: 'burnMul', k: 3 }] } },
    { id: 'cinderStep', name: '灰の歩み', el: 'fire', type: 'skl', rar: 'uncommon', cost: 1, tgt: 'none', fx: [blk(5), draw(1), st('burn', 2, 'rand')], up: { fx: [blk(7), draw(1), st('burn', 4, 'rand')] } },
    { id: 'fireball', name: '火球', el: 'fire', type: 'atk', rar: 'uncommon', cost: 2, tgt: 'enemy', fx: [dmg(13), st('burn', 5)], up: { fx: [dmg(17), st('burn', 7)] } },
    { id: 'hellfire', name: '劫火', el: 'fire', type: 'atk', rar: 'rare', cost: 3, tgt: 'none', exhaust: true, fx: [all(12), st('burn', 7, 'all')], up: { cost: 2 } },
    { id: 'purgatory', name: '煉獄', el: 'fire', type: 'pow', rar: 'rare', cost: 1, tgt: 'none', fx: [st('pNoDecay', 1, 'self'), st('burn', 3, 'all')], up: { fx: [st('pNoDecay', 1, 'self'), st('burn', 6, 'all')] } },
    { id: 'flashFire', name: '閃火', el: 'fire', type: 'skl', rar: 'rare', cost: 0, tgt: 'none', exhaust: true, fx: [st('burn', 4, 'all'), draw(1)], up: { exhaust: false } },

    // ================= FROST =================
    { id: 'iceShard', name: '氷片', el: 'frost', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(7), st('weak', 1)], up: { fx: [dmg(9), st('weak', 2)] } },
    { id: 'frostWall', name: '霜壁', el: 'frost', type: 'skl', rar: 'common', cost: 1, tgt: 'none', retain: true, fx: [blk(6)], up: { fx: [blk(9)] } },
    { id: 'chillWind', name: '凍て風', el: 'frost', type: 'skl', rar: 'common', cost: 1, tgt: 'none', fx: [st('weak', 1, 'all'), blk(4)], up: { fx: [st('weak', 2, 'all'), blk(6)] } },
    { id: 'glacialStrike', name: '氷槌', el: 'frost', type: 'atk', rar: 'common', cost: 2, tgt: 'enemy', fx: [dmg(10), blk(7)], up: { fx: [dmg(13), blk(9)] } },
    { id: 'shatter', name: '粉砕', el: 'frost', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(7), iff('tgtSt', 'weak', [dmg(7)])], up: { fx: [dmg(9), iff('tgtSt', 'weak', [dmg(9)])] } },
    { id: 'snowfall', name: '雪化粧', el: 'frost', type: 'skl', rar: 'common', cost: 0, tgt: 'none', fx: [blk(4)], up: { fx: [blk(6)] } },
    { id: 'calm', name: '冷静', el: 'frost', type: 'skl', rar: 'common', cost: 1, tgt: 'none', fx: [blk(5), draw(2)], up: { fx: [blk(8), draw(2)] } },
    { id: 'bodySlam', name: '氷塊落とし', el: 'frost', type: 'atk', rar: 'uncommon', cost: 1, tgt: 'enemy', fx: [{ t: 'dmgPer', base: 0, per: 'block', k: 1 }], up: { cost: 0 } },
    { id: 'entrench', name: '氷結強化', el: 'frost', type: 'skl', rar: 'uncommon', cost: 1, tgt: 'none', fx: [{ t: 'blkMul', k: 2 }], up: { fx: [blk(4), { t: 'blkMul', k: 2 }] } },
    { id: 'iceWall', name: '氷壁', el: 'frost', type: 'skl', rar: 'uncommon', cost: 1, tgt: 'none', fx: [blk(6), st('iceWall', 1, 'self')], up: { fx: [blk(9), st('iceWall', 1, 'self')] } },
    { id: 'frostbite', name: '凍傷', el: 'frost', type: 'atk', rar: 'uncommon', cost: 1, tgt: 'enemy', fx: [dmg(5, 2), st('weak', 1)], up: { fx: [dmg(6, 2), st('weak', 2)] } },
    { id: 'blizzard', name: '吹雪', el: 'frost', type: 'atk', rar: 'uncommon', cost: 2, tgt: 'none', fx: [all(8), st('weak', 2, 'all')], up: { fx: [all(11), st('weak', 3, 'all')] } },
    { id: 'frostArmor', name: '霜纏い', el: 'frost', type: 'pow', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('pFrostArmor', 1, 'self')], up: { cost: 0 } },
    { id: 'glacier', name: '氷河の心', el: 'frost', type: 'pow', rar: 'rare', cost: 2, tgt: 'none', fx: [st('pGlacier', 1, 'self')], up: { cost: 1 } },
    { id: 'absoluteZero', name: '絶対零度', el: 'frost', type: 'skl', rar: 'rare', cost: 3, tgt: 'enemy', exhaust: true, fx: [st('stun', 1), st('weak', 2)], up: { cost: 2 } },
    { id: 'avalanche', name: '雪崩', el: 'frost', type: 'atk', rar: 'rare', cost: 2, tgt: 'none', fx: [blk(6), { t: 'dmgPer', base: 0, per: 'block', k: 1, all: true }], up: { fx: [blk(10), { t: 'dmgPer', base: 0, per: 'block', k: 1, all: true }] } },

    // ================= STORM =================
    { id: 'spark', name: '電撃', el: 'storm', type: 'atk', rar: 'common', cost: 0, tgt: 'enemy', fx: [dmg(3), st('charge', 1, 'self')], up: { fx: [dmg(5), st('charge', 1, 'self')] } },
    { id: 'staticField', name: '静電気', el: 'storm', type: 'skl', rar: 'common', cost: 1, tgt: 'none', fx: [st('charge', 3, 'self'), blk(4)], up: { fx: [st('charge', 4, 'self'), blk(6)] } },
    { id: 'thunderclap', name: '雷鳴', el: 'storm', type: 'atk', rar: 'common', cost: 1, tgt: 'none', fx: [all(5), st('charge', 1, 'self')], up: { fx: [all(7), st('charge', 2, 'self')] } },
    { id: 'arc', name: '放電', el: 'storm', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [{ t: 'dmgPer', base: 6, per: 'charge', k: 3, consume: true }], up: { fx: [{ t: 'dmgPer', base: 9, per: 'charge', k: 4, consume: true }] } },
    { id: 'quickstep', name: '疾風', el: 'storm', type: 'skl', rar: 'common', cost: 0, tgt: 'none', fx: [draw(1), st('charge', 1, 'self')], up: { fx: [draw(2), st('charge', 1, 'self')] } },
    { id: 'chainLightning', name: '連鎖雷', el: 'storm', type: 'atk', rar: 'common', cost: 1, tgt: 'none', fx: [rnd(3, 3)], up: { fx: [rnd(4, 3)] } },
    { id: 'jolt', name: '感電', el: 'storm', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [{ t: 'dmgPer', base: 8, per: 'charge', k: 2 }], up: { fx: [{ t: 'dmgPer', base: 11, per: 'charge', k: 3 }] } },
    { id: 'stormHeart', name: '嵐の心', el: 'storm', type: 'pow', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('pStorm', 3, 'self')], up: { fx: [st('pStorm', 4, 'self')] } },
    { id: 'dynamo', name: '発電機', el: 'storm', type: 'pow', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('pDynamo', 2, 'self')], up: { cost: 0 } },
    { id: 'capacitor', name: '蓄電', el: 'storm', type: 'skl', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('charge', 3, 'self'), blk(6)], up: { fx: [st('charge', 4, 'self'), blk(9)] } },
    { id: 'insight', name: '閃き', el: 'storm', type: 'skl', rar: 'uncommon', cost: 0, tgt: 'none', exhaust: true, fx: [draw(2)], up: { fx: [draw(3)] } },
    { id: 'summonStorm', name: '嵐呼び', el: 'storm', type: 'skl', rar: 'uncommon', cost: -1, tgt: 'none', fx: [{ t: 'x', fx: [st('charge', 3, 'self'), blk(3)] }], up: { fx: [{ t: 'x', bonus: 1, fx: [st('charge', 3, 'self'), blk(3)] }] } },
    { id: 'thunderSpear', name: '雷槍', el: 'storm', type: 'atk', rar: 'uncommon', cost: 2, tgt: 'enemy', fx: [dmg(9, 2), st('charge', 1, 'self')], up: { fx: [dmg(12, 2), st('charge', 1, 'self')] } },
    { id: 'superconduct', name: '超伝導', el: 'storm', type: 'pow', rar: 'rare', cost: 1, tgt: 'none', fx: [st('pSupercon', 1, 'self'), st('charge', 4, 'self')], up: { cost: 0 } },
    { id: 'judgment', name: '天雷', el: 'storm', type: 'atk', rar: 'rare', cost: 2, tgt: 'none', fx: [{ t: 'dmgPer', base: 8, per: 'charge', k: 5, consume: true, all: true }], up: { fx: [{ t: 'dmgPer', base: 11, per: 'charge', k: 6, consume: true, all: true }] } },
    { id: 'maelstrom', name: '渦雷', el: 'storm', type: 'skl', rar: 'rare', cost: 1, tgt: 'none', exhaust: true, fx: [{ t: 'chargeMul', k: 2 }, draw(1)], up: { cost: 0 } },

    // ================= SHADOW =================
    { id: 'shadowStrike', name: '影討ち', el: 'shadow', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(6), st('vuln', 1)], up: { fx: [dmg(8), st('vuln', 2)] } },
    { id: 'conjure', name: '影法師', el: 'shadow', type: 'skl', rar: 'common', cost: 1, tgt: 'none', fx: [add('shade', 2)], up: { fx: [add('shade', 3)] } },
    { id: 'nightVeil', name: '夜の帳', el: 'shadow', type: 'skl', rar: 'common', cost: 1, tgt: 'none', fx: [blk(6), add('shade', 1)], up: { fx: [blk(9), add('shade', 1)] } },
    { id: 'backstab', name: '背後討ち', el: 'shadow', type: 'atk', rar: 'common', cost: 0, tgt: 'enemy', innate: true, exhaust: true, fx: [dmg(8)], up: { fx: [dmg(11)] } },
    { id: 'hex', name: '呪詛', el: 'shadow', type: 'skl', rar: 'common', cost: 1, tgt: 'enemy', fx: [st('vuln', 2), st('weak', 1)], up: { fx: [st('vuln', 3), st('weak', 2)] } },
    { id: 'reap', name: '刈り取り', el: 'shadow', type: 'atk', rar: 'common', cost: 1, tgt: 'enemy', fx: [dmg(8), iff('tgtSt', 'vuln', [draw(1)])], up: { fx: [dmg(11), iff('tgtSt', 'vuln', [draw(1)])] } },
    { id: 'sacrifice', name: '生贄', el: 'shadow', type: 'skl', rar: 'common', cost: 0, tgt: 'none', fx: [{ t: 'exhaustRand', n: 1 }, en(1)], up: { fx: [{ t: 'exhaustRand', n: 1 }, en(1), draw(1)] } },
    { id: 'shadowPact', name: '影の契約', el: 'shadow', type: 'pow', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('pShadow', 4, 'self'), add('shade', 1)], up: { fx: [st('pShadow', 6, 'self'), add('shade', 1)] } },
    { id: 'bladeDance', name: '影刃の舞', el: 'shadow', type: 'pow', rar: 'uncommon', cost: 1, tgt: 'none', fx: [st('pBlades', 1, 'self')], up: { innate: true } },
    { id: 'voidRend', name: '虚無裂き', el: 'shadow', type: 'atk', rar: 'uncommon', cost: 2, tgt: 'enemy', fx: [{ t: 'dmgPer', base: 11, per: 'exhausted', k: 3 }], up: { fx: [{ t: 'dmgPer', base: 15, per: 'exhausted', k: 3 }] } },
    { id: 'purge', name: '粛清', el: 'shadow', type: 'skl', rar: 'uncommon', cost: 1, tgt: 'none', fx: [{ t: 'exhaustNonAtk', blk: 5 }], up: { fx: [{ t: 'exhaustNonAtk', blk: 7 }] } },
    { id: 'blackMist', name: '黒き霧', el: 'shadow', type: 'skl', rar: 'uncommon', cost: 2, tgt: 'none', exhaust: true, fx: [st('vuln', 2, 'all'), st('weak', 2, 'all')], up: { cost: 1 } },
    { id: 'execute', name: '断罪', el: 'shadow', type: 'atk', rar: 'uncommon', cost: 1, tgt: 'enemy', fx: [dmg(9, 1, { onKill: [en(1), draw(1)] })], up: { fx: [dmg(12, 1, { onKill: [en(1), draw(1)] })] } },
    { id: 'nightParade', name: '百鬼夜行', el: 'shadow', type: 'skl', rar: 'rare', cost: 1, tgt: 'none', exhaust: true, fx: [add('shade', 4)], up: { fx: [add('shade', 4, 'hand', true)] } },
    { id: 'corruption', name: '闇堕ち', el: 'shadow', type: 'pow', rar: 'rare', cost: 3, tgt: 'none', fx: [st('pCorrupt', 1, 'self')], up: { cost: 2 } },
    { id: 'soulEater', name: '魂喰らい', el: 'shadow', type: 'atk', rar: 'rare', cost: 2, tgt: 'enemy', exhaust: true, fx: [dmg(13, 1, { onKill: [{ t: 'maxHp', v: 3 }] })], up: { fx: [dmg(18, 1, { onKill: [{ t: 'maxHp', v: 4 }] })] } },

    // ================= TOKENS / STATUS / CURSE =================
    { id: 'shade', name: '影刃', el: 'shadow', type: 'atk', rar: 'token', cost: 0, tgt: 'enemy', exhaust: true, fx: [dmg(4)], up: { fx: [dmg(6)] } },
    { id: 'wound', name: '傷', el: 'neutral', type: 'status', rar: 'status', cost: 0, tgt: 'none', unplayable: true, fx: [] },
    { id: 'dazed', name: '眩暈', el: 'neutral', type: 'status', rar: 'status', cost: 0, tgt: 'none', unplayable: true, ethereal: true, fx: [] },
    { id: 'slime', name: '粘液', el: 'neutral', type: 'status', rar: 'status', cost: 1, tgt: 'none', exhaust: true, fx: [] },
    { id: 'burnCard', name: '火傷', el: 'fire', type: 'status', rar: 'status', cost: 0, tgt: 'none', unplayable: true, endTurn: { lose: 2 }, fx: [] },
    { id: 'regret', name: '後悔', el: 'neutral', type: 'curse', rar: 'curse', cost: 0, tgt: 'none', unplayable: true, endTurn: { lose: 2 }, fx: [] },
    { id: 'doubt', name: '疑念', el: 'neutral', type: 'curse', rar: 'curse', cost: 0, tgt: 'none', unplayable: true, endTurn: { weak: 1 }, fx: [] },
    { id: 'clumsy', name: '不器用', el: 'neutral', type: 'curse', rar: 'curse', cost: 0, tgt: 'none', unplayable: true, ethereal: true, fx: [] },
  ];

  const byId = {};
  for (const c of C) {
    if (byId[c.id]) throw new Error('duplicate card id ' + c.id);
    byId[c.id] = c;
  }
  G.CARDS = byId;
  G.CARD_LIST = C;
  G.ELEMENTS = {
    neutral: { name: '無', color: '#9aa0a6' }, fire: { name: '炎', color: '#ff7a3d' },
    frost: { name: '氷', color: '#6cc6ff' }, storm: { name: '雷', color: '#f5d442' }, shadow: { name: '影', color: '#a77bff' },
  };
  G.TYPES = { atk: 'アタック', skl: 'スキル', pow: 'パワー', status: '状態異常', curse: '呪い' };
  G.RARITY = { basic: '基本', common: 'コモン', uncommon: 'アンコモン', rare: 'レア', token: 'トークン', status: '状態', curse: '呪い' };

  /** Resolved (upgrade-applied) view of a card instance. */
  G.cardView = function (inst) {
    const base = byId[inst.id];
    if (!base) throw new Error('unknown card ' + inst.id);
    if (!inst.up || !base.up) return base;
    return Object.assign({}, base, base.up, { name: base.name + '+', upgraded: true });
  };
  G.canUpgrade = (inst) => !inst.up && !!byId[inst.id].up && ['status', 'curse'].indexOf(byId[inst.id].type) < 0;
  G.rewardPool = (rar) => C.filter((c) => c.rar === rar);
})(globalThis.LS = globalThis.LS || {});
