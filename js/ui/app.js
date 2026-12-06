/* App shell: router, save/load, settings, header, deck viewer. */
(function (U) {
  'use strict';
  const { h, clear, $, toast, modal } = U;
  const SAVE_KEY = 'lanternspire.save.v1';
  const SETTINGS_KEY = 'lanternspire.settings.v1';
  const LAST_KEY = 'lanternspire.last.v1';

  const app = {
    run: null,
    settings: { volume: 0.6, muted: false, fast: false, reduced: false },
    screens: {},
    busy: false,
    potionHandler: null, // combat screen overrides potion clicks
  };
  U.app = app;

  // ---------- storage (always guarded) ----------
  function store(key, val) {
    try { if (val == null) localStorage.removeItem(key); else localStorage.setItem(key, val); return true; } catch (e) { return false; }
  }
  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  function save() {
    if (!app.run) return;
    if (app.run.phase === 'victory' || app.run.phase === 'defeat') {
      store(SAVE_KEY, null);
      store(LAST_KEY, LS.Run.serialize(app.run));
      return;
    }
    if (!store(SAVE_KEY, LS.Run.serialize(app.run))) {
      if (!app._warnedSave) { app._warnedSave = true; toast('セーブできませんでした（ストレージが使えません）', 'warn'); }
    }
  }
  function hasSave() { return !!load(SAVE_KEY); }
  function loadSave() {
    const s = load(SAVE_KEY);
    if (!s) return null;
    return LS.Run.deserialize(s); // throws on corrupt
  }
  function deleteSave() { store(SAVE_KEY, null); }

  function loadSettings() {
    try { Object.assign(app.settings, JSON.parse(load(SETTINGS_KEY) || '{}')); } catch (e) { /* defaults */ }
    applySettings();
  }
  function saveSettings() { store(SETTINGS_KEY, JSON.stringify(app.settings)); applySettings(); }
  function applySettings() {
    U.audio.setVolume(app.settings.volume);
    U.audio.setMuted(app.settings.muted);
    const reduced = app.settings.reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.toggle('reduced', reduced);
    document.documentElement.classList.toggle('fast', !!app.settings.fast);
  }
  /** animation duration scale */
  app.speed = () => (document.documentElement.classList.contains('reduced') ? 0.35 : app.settings.fast ? 0.45 : 1);

  // ---------- actions ----------
  /** Wrap any state-changing action: run it, save, re-render. Errors never kill the UI. */
  function act(fn, opts) {
    if (app.busy && !(opts && opts.force)) return false;
    try {
      const r = fn();
      save();
      if (!(opts && opts.noRender)) render();
      return r;
    } catch (e) {
      reportError(e);
      try { render(); } catch (e2) { /* ignore */ }
      return false;
    }
  }
  function reportError(e) {
    U.audio.play('error');
    toast('エラーが発生しました: ' + (e && e.message ? e.message : e), 'error');
    if (window.console) console.error(e); // surfaced for debugging
  }

  // ---------- routing ----------
  function render() {
    U.hideTip();
    const root = $('#app');
    clear(root);
    const run = app.run;
    const phase = run ? run.phase : 'title';
    document.body.dataset.phase = phase;
    const screen = app.screens[phase] || app.screens.title;
    if (run && phase !== 'victory' && phase !== 'defeat') root.appendChild(header(run));
    const main = h('main.screen.screen-' + phase);
    root.appendChild(main);
    screen(main, run);
  }
  app.render = render;
  app.act = act;
  app.save = save;
  app.hasSave = hasSave;
  app.loadSave = loadSave;
  app.deleteSave = deleteSave;
  app.saveSettings = saveSettings;
  app.lastRun = () => { try { const s = load(LAST_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } };

  app.startRun = (diff, seed) => {
    U.audio.play('open');
    app.run = LS.Run.newRun({ diff, seed });
    save();
    render();
  };
  app.toTitle = () => { app.run = null; render(); };

  // ---------- header ----------
  function header(run) {
    const hpPct = Math.max(0, run.hp / run.maxHp);
    const potions = run.potions.map((pid, slot) => {
      if (!pid) return h('span.potion.empty', { 'aria-label': '空きスロット' }, '·');
      const p = LS.POTIONS[pid];
      const b = h('button.potion', { type: 'button', 'aria-label': p.name + ': ' + p.desc, onclick: () => onPotion(slot) }, p.icon);
      U.tip(b, p.name, p.desc + '（タップで使用/破棄）');
      return b;
    });
    return h('header.topbar', null,
      h('div.tb-left', null,
        h('div.tb-hp', { title: 'HP' }, h('span.heart', null, '❤'), h('span', null, run.hp + '/' + run.maxHp),
          h('i.tb-hpbar', { style: { transform: 'scaleX(' + hpPct.toFixed(3) + ')' } })),
        h('div.tb-gold', { title: 'ゴールド' }, '💰', String(run.gold)),
        h('div.tb-floor', null, '第' + run.act + '層・' + run.floor + '階')),
      h('div.tb-mid', null, h('div.potions', null, potions), h('div.relics', null, run.relics.map((id) => U.art.relicBadge(id)))),
      h('div.tb-right', null,
        h('button.icon-btn', { type: 'button', 'aria-label': 'デッキを見る', title: 'デッキ', onclick: () => showDeck(run.deck, 'デッキ (' + run.deck.length + '枚)') }, '🂠', h('small', null, String(run.deck.length))),
        h('button.icon-btn', { type: 'button', 'aria-label': 'メニュー', title: 'メニュー', onclick: () => menu(run) }, '☰')));
  }

  function onPotion(slot) {
    const run = app.run;
    if (!run || app.busy) return;
    if (run.phase === 'combat' && app.potionHandler) return app.potionHandler(slot);
    const pid = run.potions[slot];
    const p = LS.POTIONS[pid];
    const canUse = pid === 'healPot';
    modal(p.icon + ' ' + p.name, h('p', null, p.desc + (canUse ? '' : '（戦闘中のみ使用可）')), {
      actions: [
        canUse ? { label: '使う', primary: true, onClick: () => act(() => { LS.Run.usePotion(run, slot); U.audio.play('heal'); }) } : null,
        { label: '捨てる', onClick: () => act(() => LS.Run.discardPotion(run, slot)) },
        { label: '閉じる' },
      ].filter(Boolean),
    });
  }
  app.onPotion = onPotion;

  function menu(run) {
    modal('メニュー', h('div.menu', null,
      settingsPanel(),
      h('p.seedline', null, 'シード: ', h('code', null, run.seed), '　難易度: ' + LS.Run.DIFFS[run.diff].name),
      h('p.small', null, '進行状況は自動でセーブされます。')), {
      actions: [
        { label: 'タイトルへ（セーブは残ります）', onClick: () => app.toTitle() },
        { label: 'このランを放棄', onClick: () => confirmAbandon() },
        { label: '閉じる', primary: true },
      ],
    });
  }
  function confirmAbandon() {
    modal('ランを放棄しますか？', h('p', null, 'セーブデータは削除され、元に戻せません。'), {
      actions: [{ label: '放棄する', onClick: () => { deleteSave(); app.toTitle(); } }, { label: 'やめる', primary: true }],
    });
  }

  function settingsPanel() {
    const s = app.settings;
    const vol = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.volume, 'aria-label': '音量',
      oninput: (e) => { s.volume = +e.target.value; saveSettings(); }, onchange: () => U.audio.play('click') });
    const chk = (key, label) => h('label.chk', null, h('input', { type: 'checkbox', checked: !!s[key], onchange: (e) => { s[key] = e.target.checked; saveSettings(); } }), label);
    return h('div.settings', null,
      h('label.row', null, h('span', null, '音量'), vol),
      chk('muted', 'ミュート'), chk('fast', 'アニメーション高速'), chk('reduced', '動きを減らす'));
  }
  app.settingsPanel = settingsPanel;

  // ---------- deck / pile viewer ----------
  function showDeck(cards, title, opts) {
    const sorted = opts && opts.keepOrder ? cards.slice() : cards.slice().sort((a, b) => {
      const A = LS.CARDS[a.id], B = LS.CARDS[b.id];
      return (A.type > B.type ? 1 : A.type < B.type ? -1 : 0) || (A.cost - B.cost) || (A.name > B.name ? 1 : -1);
    });
    const grid = h('div.card-grid', null, sorted.length ? sorted.map((c) => cardWithInfo(c)) : h('p.empty', null, 'カードはありません'));
    modal(title, grid, { wide: true });
  }
  app.showDeck = showDeck;

  /** a card element whose long-press (touch) shows the full text */
  function cardWithInfo(inst, o) {
    const el = U.art.card(inst, o);
    U.longPress(el, () => cardInfo(inst));
    return el;
  }
  function cardInfo(inst) {
    const cv = LS.cardView(inst);
    const kw = [];
    for (const f of JSON.stringify(cv.fx).match(/"s":"(\w+)"/g) || []) {
      const id = f.slice(5, -1);
      const st = LS.STATUS[id];
      if (st && kw.indexOf(id) < 0) kw.push(id);
    }
    modal(cv.name, h('div.card-info', null, U.art.card(inst),
      h('div.kw', null, kw.map((id) => h('p', null, h('b', null, LS.STATUS[id].icon + ' ' + LS.STATUS[id].name + ': '), LS.STATUS[id].desc.replace('{v}', 'X'))),
        h('p.small', null, LS.RARITY[cv.rar] || ''))));
  }
  app.cardWithInfo = cardWithInfo;
  app.cardInfo = cardInfo;

  // ---------- boot ----------
  function boot() {
    loadSettings();
    U.audio.unlockOnGesture();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && U.closeTopModal()) { e.preventDefault(); return; }
      if (app.keyHandler && !U.hasModal()) app.keyHandler(e);
    });
    window.addEventListener('error', (e) => toast('エラー: ' + e.message, 'error'));
    if (hasSave()) {
      try { app.run = loadSave(); } catch (e) {
        app.run = null;
        render();
        modal('セーブデータが壊れています', h('p', null, '読み込めなかったため、セーブデータを削除して新しく始めることができます。'), {
          sticky: true, actions: [{ label: '削除する', primary: true, onClick: () => { deleteSave(); render(); } }, { label: 'そのまま' }],
        });
        return;
      }
      app.run = null; // start at title; "続きから" resumes
    }
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(globalThis.UI = globalThis.UI || {});
