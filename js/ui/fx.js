/* Combat event animation player (plays engine events on the current DOM before re-render). */
(function (U) {
  'use strict';
  const { h, sleep, $ } = U;
  const app = U.app;
  let skip = false;
  U.skipAnim = () => { skip = true; };

  function target(w) {
    if (w === 'p') return $('#player');
    return document.querySelector('.enemy[data-uid="' + w + '"]');
  }
  function wait(ms) { return skip ? Promise.resolve() : sleep(ms * app.speed()); }

  function floatText(el, text, cls) {
    if (!el) return;
    const f = h('div.float.' + cls, { 'aria-hidden': 'true' }, text);
    const anchor = el.querySelector('.float-anchor') || el;
    anchor.appendChild(f);
    setTimeout(() => f.remove(), 1100);
  }
  function flash(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth; // restart animation
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms || 400);
  }

  /** live-update HP/block numbers in the old DOM as events arrive */
  function setHp(el, delta) {
    if (!el) return;
    const hp = Math.max(0, (+el.dataset.hp || 0) + delta), max = +el.dataset.max || 1;
    el.dataset.hp = hp;
    const bar = el.querySelector('.hpbar i'), txt = el.querySelector('.hpbar span');
    if (bar) bar.style.transform = 'scaleX(' + Math.min(1, hp / max).toFixed(3) + ')';
    if (txt) txt.textContent = hp + '/' + max;
  }
  function setBlock(el, delta) {
    if (!el) return;
    const b = Math.max(0, (+el.dataset.block || 0) + delta);
    el.dataset.block = b;
    const bl = el.querySelector('.blockbadge');
    if (bl) { bl.textContent = '🛡' + b; bl.classList.toggle('hidden', b <= 0); }
  }

  const ELEMENT_SFX = { fire: 'burn', frost: 'frost', storm: 'zap', shadow: 'shadow' };

  async function playEvents(events) {
    skip = false;
    let enemyPhase = false;
    for (const e of events) {
      const el = e.w ? target(e.w) : null;
      switch (e.k) {
        case 'play': {
          const card = document.querySelector('.hand .card-slot[data-uid="' + e.uid + '"]');
          const cv = LS.CARDS[e.id];
          U.audio.play(cv && cv.type === 'atk' ? 'card' : 'card');
          if (cv && ELEMENT_SFX[cv.el] && cv.type !== 'atk') U.audio.play(ELEMENT_SFX[cv.el]);
          if (card) {
            const tgt = e.tgt ? target(e.tgt) : null;
            const r = card.getBoundingClientRect();
            let dx = 0, dy = -140;
            if (tgt) { const t = tgt.getBoundingClientRect(); dx = t.left + t.width / 2 - (r.left + r.width / 2); dy = t.top + t.height / 2 - (r.top + r.height / 2); }
            card.style.setProperty('--fx', dx + 'px');
            card.style.setProperty('--fy', dy + 'px');
            card.classList.add('flying');
          }
          await wait(200);
          break;
        }
        case 'dmg': {
          if (e.b > 0) { setBlock(el, -e.b); floatText(el, '🛡-' + e.b, 'blocked'); U.audio.play('blocked'); }
          if (e.v > 0) {
            setHp(el, -e.v);
            floatText(el, '-' + e.v, e.v >= 15 ? 'dmg big' : 'dmg');
            flash(el, 'shake', 380);
            U.audio.play(e.w === 'p' ? 'hurt' : e.v >= 15 ? 'bighit' : 'hit');
          } else if (!e.b) floatText(el, '0', 'blocked');
          await wait(e.w === 'p' ? 230 : 170);
          break;
        }
        case 'hp': setHp(el, -e.v); floatText(el, '-' + e.v, 'dmg'); flash(el, 'shake', 300); U.audio.play('hurt'); await wait(170); break;
        case 'burn': setHp(el, -e.v); floatText(el, '🔥-' + e.v, 'burn'); flash(el, 'burning', 500); U.audio.play('burn'); await wait(220); break;
        case 'zap': floatText(el, '⚡', 'zap'); flash(el, 'zapped', 400); U.audio.play('zap'); await wait(120); break;
        case 'blk': setBlock(el, e.v); floatText(el, '+' + e.v + '🛡', 'block'); flash(el, 'shielded', 400); U.audio.play('block'); await wait(110); break;
        case 'heal': setHp(el, e.v); floatText(el, '+' + e.v, 'heal'); U.audio.play('heal'); await wait(140); break;
        case 'st': {
          const st = LS.STATUS[e.s];
          if (!st || e.s === 'strDown') break;
          const neg = st.kind === 'debuff' || (e.v < 0);
          floatText(el, st.icon + (e.v > 0 ? '+' : '') + e.v, neg ? 'debuff' : 'buff');
          U.audio.play(neg ? 'debuff' : 'buff');
          await wait(90);
          break;
        }
        case 'negate': floatText(el, '🔷無効', 'buff'); await wait(120); break;
        case 'die': if (el) el.classList.add('dying'); U.audio.play('die'); await wait(320); break;
        case 'move': {
          if (!enemyPhase) { enemyPhase = true; U.audio.play('enemyTurn'); showBanner('敵のターン'); await wait(350); }
          if (el) { const b = h('div.move-banner', null, e.name); el.appendChild(b); setTimeout(() => b.remove(), 900 * app.speed() + 200); flash(el, 'acting', 450); }
          await wait(380);
          break;
        }
        case 'stunned': floatText(el, '🧊行動不能', 'debuff'); await wait(300); break;
        case 'wake': floatText(el, '目覚めた！', 'debuff'); await wait(300); break;
        case 'cleanse': floatText(el, '浄化', 'buff'); await wait(200); break;
        case 'exhaust': await wait(40); break;
        case 'fatigue': showBanner('長期戦: 敵が猛り狂う（筋力+3）'); await wait(500); break;
        case 'revive': floatText(target('p'), '不死鳥の羽！', 'heal'); U.audio.play('heal'); await wait(500); break;
        case 'potion': U.audio.play('open'); await wait(120); break;
        case 'en': floatText($('.energy'), '+' + e.v, 'buff'); break;
        case 'turn': if (e.w === 'p' && enemyPhase) { showBanner('あなたのターン'); U.audio.play('turn'); await wait(300); } break;
        case 'end': await wait(e.result === 'win' ? 380 : 500); break;
        default: break;
      }
    }
    skip = false;
  }

  function showBanner(text) {
    const b = h('div.turn-banner', { role: 'status' }, text);
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 900 * app.speed() + 150);
  }

  U.fx = { playEvents, floatText, flash, showBanner };
})(globalThis.UI = globalThis.UI || {});
