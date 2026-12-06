/* Non-combat node screens: reward, shop, rest, event, chest, pick, cardChoice, bossRelic. */
(function (U) {
  'use strict';
  const { h, modal } = U;
  const app = U.app;
  const R = () => LS.Run;
  const act = (fn, sfx) => { if (sfx) U.audio.play(sfx); return app.act(fn); };

  function panel(title, sub, ...kids) {
    return h('section.node-panel', null, h('h2', null, title), sub ? h('p.sub', null, sub) : null, kids);
  }
  function cardPick(cards, onPick, o) {
    return h('div.card-row', null, cards.map((c, i) => {
      const el = app.cardWithInfo(c, o && o.opts ? o.opts(c, i) : undefined);
      const wrap = h('button.card-btn' + (o && o.disabled && o.disabled(c, i) ? '.disabled' : ''), {
        type: 'button', disabled: !!(o && o.disabled && o.disabled(c, i)), onclick: () => onPick(i), 'aria-label': LS.cardView(c).name + 'を選ぶ',
      }, el);
      return wrap;
    }));
  }

  // ---------- reward ----------
  function reward(root, run) {
    app.keyHandler = null;
    const rw = run.reward;
    const title = rw.kind === 'boss' ? 'ボス撃破！' : rw.kind === 'elite' ? 'エリート撃破！' : '勝利！';
    const items = [];
    if (rw.gold) items.push(h('button.reward-item', { type: 'button', onclick: () => act(() => R().takeGold(run), 'coin') }, h('span.ri-icon', null, '💰'), rw.gold + ' ゴールド'));
    rw.relics.forEach((id, i) => {
      const r = LS.RELICS[id];
      items.push(h('button.reward-item', { type: 'button', onclick: () => act(() => R().takeRewardRelic(run, i), 'open') }, h('span.ri-icon', null, r.icon), h('span', null, h('b', null, r.name), h('small', null, r.desc))));
    });
    if (rw.potion) {
      const p = LS.POTIONS[rw.potion];
      const full = run.potions.indexOf(null) < 0;
      items.push(h('button.reward-item', { type: 'button', disabled: full, onclick: () => act(() => R().takeRewardPotion(run), 'click') },
        h('span.ri-icon', null, p.icon), h('span', null, h('b', null, p.name), h('small', null, full ? 'ポーション枠がいっぱいです（上部から捨てられます）' : p.desc))));
    }
    const cards = !rw.cardTaken && rw.cards && rw.cards.length ? h('div.reward-cards', null,
      h('h3', null, 'カードを1枚選んでデッキに加える'),
      cardPick(rw.cards, (i) => act(() => R().takeRewardCard(run, i), 'card')),
      h('button.btn', { type: 'button', onclick: () => act(() => R().skipRewardCards(run), 'click') }, 'スキップ')) : null;
    root.appendChild(panel(title, null,
      h('div.reward-list', null, items),
      cards,
      h('button.btn.primary.big', { type: 'button', onclick: () => {
        const left = !rw.cardTaken && rw.cards && rw.cards.length;
        const go = () => act(() => R().leaveReward(run), 'click');
        if (left) modal('カードを選んでいません', h('p', null, 'カード報酬を受け取らずに進みますか？'), { actions: [{ label: '進む', onClick: go }, { label: '戻る', primary: true }] });
        else go();
      } }, '進む')));
  }

  // ---------- shop ----------
  function shop(root, run) {
    app.keyHandler = null;
    const s = run.shop;
    const cards = h('div.card-row.shop-cards', null, s.cards.map((it, i) => {
      const afford = run.gold >= it.price;
      const el = app.cardWithInfo({ id: it.id, up: 0 }, { price: it.price });
      return h('button.card-btn' + (it.sold ? '.sold' : '') + (!afford ? '.poor' : ''), {
        type: 'button', disabled: it.sold || !afford, 'aria-label': LS.CARDS[it.id].name + ' ' + it.price + 'ゴールド',
        onclick: () => act(() => R().buy(run, 'cards', i), 'coin'),
      }, el, it.sold ? h('span.sold-tag', null, '売約済') : null);
    }));
    const goods = (list, kind, defs) => h('div.shop-goods', null, list.map((it, i) => {
      const d = defs[it.id];
      const afford = run.gold >= it.price;
      const full = kind === 'potions' && run.potions.indexOf(null) < 0;
      const b = h('button.good' + (it.sold ? '.sold' : ''), {
        type: 'button', disabled: it.sold || !afford || full, onclick: () => act(() => R().buy(run, kind, i), 'coin'),
      }, h('span.ri-icon', null, d.icon), h('span', null, h('b', null, d.name), h('small', null, d.desc)), h('em.price' + (afford ? '' : '.poor'), null, it.sold ? '売約済' : '💰' + it.price));
      return b;
    }));
    const removeBtn = h('button.good', { type: 'button', disabled: s.removed || run.gold < run.removeCost, onclick: () => act(() => R().shopRemove(run), 'coin') },
      h('span.ri-icon', null, '✂'), h('span', null, h('b', null, 'カード削除'), h('small', null, 'デッキからカードを1枚取り除く')),
      h('em.price' + (run.gold >= run.removeCost ? '' : '.poor'), null, s.removed ? '利用済' : '💰' + run.removeCost));
    root.appendChild(panel('💰 灯火商店', '「いらっしゃい。灯の油から呪いの解き方まで、何でも揃ってるよ」',
      h('h3', null, 'カード'), cards,
      h('div.shop-split', null,
        h('div', null, h('h3', null, 'レリック'), goods(s.relics, 'relics', LS.RELICS)),
        h('div', null, h('h3', null, 'ポーション'), goods(s.potions, 'potions', LS.POTIONS)),
        h('div', null, h('h3', null, 'サービス'), h('div.shop-goods', null, removeBtn))),
      h('button.btn.primary.big', { type: 'button', onclick: () => act(() => R().leaveShop(run), 'click') }, '店を出る')));
  }

  // ---------- rest ----------
  function rest(root, run) {
    app.keyHandler = null;
    const noHeal = R().hasRelic(run, 'sunstone');
    const amt = R().restHealAmount(run);
    const canUp = run.deck.some(LS.canUpgrade);
    root.appendChild(panel('🔥 休憩所', '焚き火の灯が揺れている。', h('div.rest-fire', { 'aria-hidden': 'true' }, h('div.flame')),
      h('div.choice-row', null,
        h('button.choice', { type: 'button', disabled: noHeal, onclick: () => act(() => R().restHeal(run), 'heal') },
          h('span.ri-icon', null, '💤'), h('b', null, '休む'), h('small', null, noHeal ? '太陽石のため回復できない' : 'HPを' + Math.min(amt, run.maxHp - run.hp) + '回復')),
        h('button.choice', { type: 'button', disabled: !canUp, onclick: () => act(() => R().restUpgrade(run), 'click') },
          h('span.ri-icon', null, '⚒'), h('b', null, '鍛える'), h('small', null, canUp ? 'カード1枚を強化' : '強化できるカードがない'))),
      h('button.btn', { type: 'button', onclick: () => act(() => R().restLeave(run), 'click') }, '何もせず進む')));
  }

  // ---------- event ----------
  function event(root, run) {
    app.keyHandler = null;
    const ev = run.event;
    const def = LS.EVENTS[ev.id];
    const body = ev.done
      ? [h('p.event-result', null, ev.msg || ''), h('button.btn.primary.big', { type: 'button', onclick: () => act(() => R().eventContinue(run), 'click') }, '続ける')]
      : [h('div.choice-list', null, R().eventChoices(run).map((ch) => h('button.event-choice', {
        type: 'button', disabled: !ch.ok, onclick: () => act(() => R().eventChoose(run, ch.i), 'click'),
      }, h('b', null, ch.label), ch.desc ? h('small', null, ch.desc + (ch.ok ? '' : '（条件を満たしていない）')) : null)))];
    root.appendChild(panel(def.icon + ' ' + def.title, null, h('div.event-art', { 'aria-hidden': 'true' }, def.icon), h('p.event-text', null, def.text), body));
  }

  // ---------- chest ----------
  function chest(root, run) {
    app.keyHandler = null;
    const ch = run.chest;
    const r = ch.relic ? LS.RELICS[ch.relic] : null;
    root.appendChild(panel('🎁 宝箱', '古びた宝箱が灯に照らされている。',
      h('div.chest-art', { 'aria-hidden': 'true' }, '🎁'),
      h('button.btn.primary.big', { type: 'button', onclick: () => {
        U.audio.play('open');
        modal('宝箱の中身', h('div', null, r ? h('p', null, h('b', null, r.icon + ' ' + r.name), h('br'), r.desc) : null, h('p', null, '💰 ' + ch.gold + ' ゴールド')), {
          sticky: true, actions: [{ label: '受け取る', primary: true, onClick: () => act(() => R().takeChest(run), 'coin') }],
        });
      } }, '開ける')));
  }

  // ---------- pick (deck selection) ----------
  const PICK_TXT = { upgrade: ['強化するカードを選ぶ', '⚒'], remove: ['削除するカードを選ぶ', '✂'], dup: ['複製するカードを選ぶ', '🪞'], transform: ['変化させるカードを選ぶ', '🌀'] };
  function pick(root, run) {
    app.keyHandler = null;
    const pk = run.pick;
    const cands = R().pickCandidates(run, pk.mode);
    const [title, icon] = PICK_TXT[pk.mode] || ['カードを選ぶ', '◇'];
    const grid = h('div.card-grid.pick-grid', null, cands.map((c) => {
      const preview = pk.mode === 'upgrade' ? { id: c.id, up: 1 } : c;
      const b = h('button.card-btn', { type: 'button', 'aria-label': LS.cardView(c).name, onclick: () => confirmPick(run, c, preview, pk.mode) }, app.cardWithInfo(c));
      return b;
    }));
    root.appendChild(panel(icon + ' ' + title, (pk.n > 1 ? '残り ' + (pk.n - pk.done) + ' 枚' : null), grid,
      pk.cancelTo && !pk.done ? h('button.btn', { type: 'button', onclick: () => act(() => R().cancelPick(run), 'click') }, 'やめる') : null));
  }
  function confirmPick(run, c, preview, mode) {
    const body = mode === 'upgrade'
      ? h('div.upgrade-preview', null, U.art.card(c), h('span.arrow', null, '➜'), U.art.card(preview))
      : h('div.upgrade-preview', null, U.art.card(c));
    const verb = { upgrade: '強化する', remove: '削除する', dup: '複製する', transform: '変化させる' }[mode];
    modal(LS.cardView(c).name + 'を' + verb + '？', body, {
      actions: [{ label: verb, primary: true, onClick: () => act(() => R().pickCard(run, c.uid), mode === 'upgrade' ? 'buff' : 'click') }, { label: 'やめる' }],
    });
  }

  // ---------- card choice (events) ----------
  function cardChoice(root, run) {
    app.keyHandler = null;
    root.appendChild(panel('カードを選ぶ', '1枚選んでデッキに加える',
      cardPick(run.cardChoice, (i) => act(() => R().takeChoiceCard(run, i), 'card')),
      h('button.btn', { type: 'button', onclick: () => act(() => R().takeChoiceCard(run, -1), 'click') }, 'スキップ')));
  }

  // ---------- boss relic ----------
  function bossRelic(root, run) {
    app.keyHandler = null;
    root.appendChild(panel('👑 ボスの遺物', '強大な力を1つ選べ。次の層へ進む前にHPが回復する。',
      h('div.choice-row', null, run.bossRelics.map((id, i) => {
        const r = LS.RELICS[id];
        return h('button.choice', { type: 'button', onclick: () => act(() => R().chooseBossRelic(run, i), 'open') }, h('span.ri-icon', null, r.icon), h('b', null, r.name), h('small', null, r.desc));
      })),
      h('button.btn', { type: 'button', onclick: () => act(() => R().chooseBossRelic(run, -1), 'click') }, '何も取らずに進む')));
  }

  Object.assign(app.screens, { reward, shop, rest, event, chest, pick, cardChoice, bossRelic });
})(globalThis.UI = globalThis.UI || {});
