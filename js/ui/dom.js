/* DOM helpers: h() builder (textContent only — never innerHTML for data), toast, modal, tooltip. */
(function (U) {
  'use strict';
  const SVGNS = 'http://www.w3.org/2000/svg';

  /**
   * h('div.cls#id', {attrs/on*}, ...children)
   * @returns {HTMLElement}
   */
  function h(sel, attrs, ...kids) {
    const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(sel) || [];
    const el = document.createElement(m[1] || 'div');
    if (m[2]) for (const part of m[2].match(/[.#][\w-]+/g)) {
      if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1);
    }
    applyAttrs(el, attrs);
    append(el, kids);
    return el;
  }
  function applyAttrs(el, attrs) {
    if (!attrs) return;
    for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  function append(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
    }
  }
  function svg(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k of Object.keys(attrs)) if (attrs[k] != null) el.setAttribute(k, String(attrs[k]));
    for (const k of kids.flat(Infinity)) if (k) el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  const $ = (s, root) => (root || document).querySelector(s);
  const $$ = (s, root) => Array.from((root || document).querySelectorAll(s));

  // ---------- toast ----------
  function toast(msg, kind) {
    const host = $('#toasts');
    if (!host) return;
    const t = h('div.toast' + (kind ? '.' + kind : ''), { role: 'status' }, msg);
    host.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2400);
    setTimeout(() => t.remove(), 2900);
  }

  // ---------- modal ----------
  let modalStack = [];
  function modal(title, body, opts) {
    opts = opts || {};
    const close = () => { back.remove(); modalStack = modalStack.filter((x) => x !== back); if (opts.onClose) opts.onClose(); };
    const panel = h('div.modal' + (opts.wide ? '.wide' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('header.modal-head', null, h('h2', null, title), h('button.icon-btn', { 'aria-label': '閉じる', onclick: close }, '✕')),
      h('div.modal-body', null, body),
      opts.actions ? h('footer.modal-foot', null, opts.actions.map((a) => h('button.btn' + (a.primary ? '.primary' : ''), { onclick: () => { if (a.onClick) a.onClick(); if (!a.keep) close(); } }, a.label))) : null);
    const back = h('div.modal-back', { onclick: (e) => { if (e.target === back && !opts.sticky) close(); } }, panel);
    back._close = close;
    $('#overlay').appendChild(back);
    modalStack.push(back);
    const f = panel.querySelector('button.primary') || panel.querySelector('button');
    if (f) f.focus({ preventScroll: true });
    return close;
  }
  function closeTopModal() { const m = modalStack[modalStack.length - 1]; if (m) { m._close(); return true; } return false; }
  function hasModal() { return modalStack.length > 0; }

  // ---------- tooltip (hover on desktop, tap on touch via info modal) ----------
  let tipEl = null;
  function tip(el, titleOrFn, text) {
    el.addEventListener('mouseenter', (e) => {
      if (window.matchMedia('(hover: none)').matches) return;
      const t = typeof titleOrFn === 'function' ? titleOrFn() : { title: titleOrFn, text };
      showTip(e.currentTarget, t.title, t.text);
    });
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('focus', (e) => { const t = typeof titleOrFn === 'function' ? titleOrFn() : { title: titleOrFn, text }; showTip(e.currentTarget, t.title, t.text); });
    el.addEventListener('blur', hideTip);
  }
  function showTip(anchor, title, text) {
    hideTip();
    tipEl = h('div.tooltip', { role: 'tooltip' }, title ? h('strong', null, title) : null, text ? h('div', null, text) : null);
    document.body.appendChild(tipEl);
    const r = anchor.getBoundingClientRect();
    const tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 8;
    if (y < 4) y = r.bottom + 8;
    x = Math.max(4, Math.min(window.innerWidth - tw - 4, x));
    tipEl.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }

  /** long-press (touch) handler; returns true from the click guard if a long press fired */
  function longPress(el, fn) {
    let timer = null, fired = false;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      fired = false;
      timer = setTimeout(() => { fired = true; fn(); }, 450);
    });
    const cancel = () => { clearTimeout(timer); };
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointermove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) cancel(); });
    el.addEventListener('click', (e) => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
    el.addEventListener('contextmenu', (e) => { if (e.pointerType === 'touch' || fired) e.preventDefault(); });
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  Object.assign(U, { h, svg, clear, $, $$, toast, modal, closeTopModal, hasModal, tip, hideTip, longPress, sleep });
})(globalThis.UI = globalThis.UI || {});
