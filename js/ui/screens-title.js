/* Title & result screens. */
(function (U) {
  'use strict';
  const { h, modal } = U;
  const app = U.app;

  function title(root) {
    app.keyHandler = null;
    let diff = 'normal';
    const seedInput = h('input#seed', { type: 'text', maxlength: 24, placeholder: '空欄でランダム', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'シード' });
    const diffBtns = Object.keys(LS.Run.DIFFS).map((k) => {
      const b = h('button.diff-btn' + (k === diff ? '.on' : ''), { type: 'button', 'aria-pressed': String(k === diff), dataset: { d: k },
        onclick: () => { diff = k; U.audio.play('click'); for (const x of diffBtns) { x.classList.toggle('on', x.dataset.d === k); x.setAttribute('aria-pressed', String(x.dataset.d === k)); } } },
      h('b', null, LS.Run.DIFFS[k].name), h('small', null, diffNote(k)));
      return b;
    });
    const hasSave = app.hasSave();
    let saveInfo = null;
    if (hasSave) {
      try { const r = app.loadSave(); saveInfo = '第' + r.act + '層・' + r.floor + '階 / HP ' + r.hp + '/' + r.maxHp + ' / ' + LS.Run.DIFFS[r.diff].name; } catch (e) { saveInfo = null; }
    }
    root.appendChild(h('div.title-wrap', null,
      h('div.title-lantern', { 'aria-hidden': 'true' }, h('div.flame')),
      h('h1.logo', null, '灯守りの塔', h('small', null, 'LANTERNSPIRE')),
      h('p.tagline', null, '灯を掲げ、三つの階層を越えて塔の頂へ。'),
      hasSave && saveInfo ? h('section.panel.continue', null,
        h('button.btn.primary.big', { type: 'button', onclick: () => { try { app.run = app.loadSave(); U.audio.play('open'); app.render(); } catch (e) { U.toast('セーブを読み込めませんでした', 'error'); } } }, '続きから'),
        h('p.small', null, saveInfo)) : null,
      h('section.panel.newrun', null,
        h('h2', null, '新しい登塔'),
        h('div.diff-row', { role: 'group', 'aria-label': '難易度' }, diffBtns),
        h('label.seed-row', null, h('span', null, 'シード'), seedInput),
        h('button.btn.primary.big', { type: 'button', onclick: () => {
          const start = () => app.startRun(diff, seedInput.value);
          if (hasSave) modal('新しく始めますか？', h('p', null, '現在のセーブデータは上書きされます。'), { actions: [{ label: '始める', primary: true, onClick: start }, { label: 'やめる' }] });
          else start();
        } }, '塔に挑む')),
      h('nav.title-links', null,
        h('button.btn', { type: 'button', onclick: help }, '遊び方'),
        h('button.btn', { type: 'button', onclick: () => modal('設定', app.settingsPanel()) }, '設定'),
        app.lastRun() ? h('button.btn', { type: 'button', onclick: lastResult }, '前回の結果') : null),
      h('p.foot', null, 'オフラインで動作します・進行は自動保存')));
    setTimeout(() => { const b = root.querySelector('.btn.primary.big'); if (b) b.focus({ preventScroll: true }); }, 0);
  }

  function diffNote(k) {
    const d = LS.Run.DIFFS[k];
    return 'HP' + d.startHp + (d.curse ? '・呪い付き' : '');
  }

  function help() {
    const rows = [
      ['目的', '3つの階層を登り、各階層の最奥にいるボスを倒せばクリア。HPが0になると終わりです。'],
      ['マップ', '光っているマスから進む先を選びます。⚔戦闘 💀エリート ❓イベント 💰店 🔥休憩 🎁宝箱 👑ボス'],
      ['戦闘', '毎ターン3エナジーと5枚の手札。カードをタップで選び、敵をタップして使用。対象のないカードはもう一度タップ（または「使う」）。'],
      ['予告', '敵の頭上に次の行動が表示されます。⚔の数字が来るダメージ。ブロックで防ぎましょう。ブロックは次の自分のターン開始時に消えます。'],
      ['属性', '🔥炎=燃焼（毎ターンダメージ）／❄氷=衰弱とブロック／⚡雷=帯電（ターン終了時に放電）／☾影=脆弱・廃棄・影刃'],
      ['操作（PC）', '1〜9,0: カード選択　←→/Tab: 対象切替　Enter/Space: 使用　E: ターン終了　Esc: キャンセル'],
      ['スマホ', 'カードを長押しで詳細表示。状態アイコンやレリックはタップで説明。'],
      ['シード', '同じシードなら同じ塔（マップ・敵・報酬）になります。結果画面からリプレイできます。'],
    ];
    modal('遊び方', h('dl.help', null, rows.map(([t, d]) => [h('dt', null, t), h('dd', null, d)])), { wide: true });
  }

  function lastResult() {
    const r = app.lastRun();
    if (!r) return;
    modal('前回の結果', statsBlock(r));
  }

  function statsBlock(run) {
    const s = run.stats || {};
    const row = (k, v) => h('div.stat', null, h('span', null, k), h('b', null, String(v)));
    return h('div.stats', null,
      row('結果', run.result === 'victory' ? '踏破' : '敗北' + (run.deathBy ? '（' + run.deathBy + '）' : '')),
      row('難易度', LS.Run.DIFFS[run.diff] ? LS.Run.DIFFS[run.diff].name : run.diff),
      row('到達', '第' + run.act + '層・' + run.floor + '階'),
      row('撃破数', s.kills || 0), row('戦闘', s.combats || 0), row('エリート', s.elites || 0), row('ボス', s.bosses || 0),
      row('使ったカード', s.cardsPlayed || 0), row('総ターン', s.turns || 0), row('獲得ゴールド', s.goldEarned || 0),
      row('デッキ枚数', run.deck.length), row('シード', run.seed));
  }

  function result(root, run) {
    app.keyHandler = null;
    const win = run.phase === 'victory';
    if (!app._resultPlayed || app._resultPlayed !== run.seed + run.floor) {
      app._resultPlayed = run.seed + run.floor;
      U.audio.play(win ? 'victory' : 'defeat');
    }
    root.appendChild(h('div.result-wrap.' + (win ? 'win' : 'lose'), null,
      h('h1', null, win ? '塔の頂に灯がともった' : '灯は消えた…'),
      h('p.tagline', null, win ? '星喰いを退け、あなたは塔を踏破した。' : (run.deathBy ? run.deathBy + 'に倒れた。' : '力尽きた。')),
      h('section.panel', null, statsBlock(run),
        h('div.relics.big', null, run.relics.map((id) => U.art.relicBadge(id, true))),
        h('button.btn', { type: 'button', onclick: () => app.showDeck(run.deck, '最終デッキ') }, '最終デッキを見る')),
      h('div.result-actions', null,
        h('button.btn.primary.big', { type: 'button', onclick: () => app.startRun(run.diff, run.seed) }, '同じシードで再挑戦'),
        h('button.btn.big', { type: 'button', onclick: () => app.startRun(run.diff, '') }, '新しいシードで挑戦'),
        h('button.btn', { type: 'button', onclick: () => app.toTitle() }, 'タイトルへ'))));
  }

  app.screens.title = title;
  app.screens.victory = result;
  app.screens.defeat = result;
  app.statsBlock = statsBlock;
})(globalThis.UI = globalThis.UI || {});
