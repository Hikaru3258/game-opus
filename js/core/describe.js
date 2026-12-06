/* Generates Japanese card text from the effect DSL so text and numbers can never drift apart. */
(function (G) {
  'use strict';
  const S = () => G.STATUS;
  const toName = { enemy: '', all: '敵全体に', self: '', rand: 'ランダムな敵に' };

  function stName(s) { return (S()[s] && S()[s].name) || s; }

  /**
   * @param {object} card resolved card view
   * @param {{dmg?:(v:number)=>number, blk?:(v:number)=>number}} [mod] live modifiers
   * @returns {string}
   */
  function describe(card, mod) {
    const parts = [];
    if (card.unplayable) parts.push('使用不可。');
    if (card.innate) parts.push('天性。');
    if (card.retain) parts.push('保留。');
    if (card.ethereal) parts.push('エーテル。');
    parts.push(fxText(card.fx || [], mod));
    if (card.endTurn) {
      if (card.endTurn.lose) parts.push('ターン終了時に手札にあると' + card.endTurn.lose + 'ダメージを受ける。');
      if (card.endTurn.weak) parts.push('ターン終了時に手札にあると衰弱' + card.endTurn.weak + '。');
    }
    if (card.exhaust) parts.push('廃棄。');
    return parts.join('').replace(/。。/g, '。');
  }

  function num(v, f) {
    if (!f) return String(v);
    const m = f(v);
    return m === v ? String(v) : (m > v ? '⟨+' : '⟨-') + m + '⟩';
  }

  function fxText(fx, mod) {
    const out = [];
    for (const e of fx) out.push(one(e, mod));
    return out.filter(Boolean).join('');
  }

  function one(e, mod) {
    const d = mod && mod.dmg, b = mod && mod.blk;
    switch (e.t) {
      case 'dmg': {
        const v = num(e.v, d);
        let s = e.all ? '敵全体に' + v + 'ダメージ' : e.rand ? 'ランダムな敵に' + v + 'ダメージ' : v + 'ダメージ';
        if (e.n > 1) s += 'を' + e.n + '回';
        s += '。';
        if (e.onKill) s += 'これで倒したら' + fxText(e.onKill).replace(/。$/, '') + '。';
        return s;
      }
      case 'blk': return 'ブロック' + num(e.v, b) + '。';
      case 'draw': return e.v + '枚引く。';
      case 'en': return 'エナジー+' + e.v + '。';
      case 'heal': return 'HPを' + e.v + '回復。';
      case 'lose': return 'HPを' + e.v + '失う。';
      case 'maxHp': return '最大HP+' + e.v;
      case 'st': {
        if (e.s === 'strDown') return 'ターン終了時に筋力' + e.v + 'を失う。';
        const def = S()[e.s];
        if (def && def.kind === 'power') return 'パワー「' + def.name + '」: ' + def.desc.replace('{v}', e.v) + '。';
        if (e.s === 'stun') return '敵を凍結させ、次の行動を封じる。';
        if (e.s === 'iceWall') return '次のターン開始時、ブロックを失わない。';
        if (e.s === 'charge') return '帯電+' + e.v + '。';
        if (e.to === 'self') return stName(e.s) + (e.v >= 0 ? '+' : '') + e.v + '。';
        const who = toName[e.to] || '';
        return who + stName(e.s) + e.v + 'を付与。';
      }
      case 'add': {
        const c = G.CARDS[e.id];
        return (c ? c.name : e.id) + (e.up ? '+' : '') + 'を' + e.n + '枚' + (e.pile === 'hand' ? '手札' : e.pile === 'draw' ? '山札' : '捨て札') + 'に加える。';
      }
      case 'if': {
        const cond = e.c === 'tgtSt' ? '対象が' + stName(e.s) + '状態なら、' : '';
        return cond + fxText(e.then, mod).replace(/。$/, '') + '。';
      }
      case 'dmgPer': {
        const per = { charge: '帯電', burn: '対象の燃焼', block: 'ブロック', exhausted: 'この戦闘で廃棄したカード' }[e.per];
        let s = (e.all ? '敵全体に' : '') + (e.base ? e.base + '+' : '') + per + (e.per === 'exhausted' ? '1枚' : '') + 'につき' + e.k + 'ダメージ';
        if (e.k === 1 && !e.base) s = (e.all ? '敵全体に' : '') + per + 'と同じ値のダメージ';
        s += '（筋力等適用）。';
        if (e.consume) s += '帯電をすべて消費する。';
        return s;
      }
      case 'burnMul': return '対象の燃焼を' + e.k + '倍にする。';
      case 'blkMul': return 'ブロックを' + e.k + '倍にする。';
      case 'chargeMul': return '帯電を' + e.k + '倍にする。';
      case 'x': {
        let s = 'X回: ' + fxText(e.fx, mod).replace(/。$/, '');
        if (e.bonus) s += '（+' + e.bonus + '回）';
        return s + '。';
      }
      case 'exhaustRand': return '手札のランダムなカード' + e.n + '枚を廃棄。';
      case 'exhaustNonAtk': return '手札のアタック以外のカードをすべて廃棄し、1枚につきブロック' + num(e.blk, b) + '。';
      default: return '';
    }
  }

  G.describe = describe;
  G.stName = stName;
})(globalThis.LS = globalThis.LS || {});
