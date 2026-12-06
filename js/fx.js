// js/fx.js — 纯视觉演出特效层（飞牌、震动、花色环、闪白）
'use strict';

/* ============================ 特效层（纯视觉，不改状态） ============================ */
var FX = (function () {
  var rate = 1;
  try {
    var saved = window.localStorage.getItem('regicide_fx_rate');
    if (saved) rate = Number(saved) || 1;
  } catch (e) {}
  if (rate !== 1 && rate !== 2 && rate !== 4) rate = 1;
  var reduced = false;
  try { reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
  // 系统开了「减少动画」时不禁用特效，只把演出调快、弱化
  if (reduced && rate < 2) rate = 2;

  function on() { return HAS_DOM; }
  // 用户反馈「太快看不清」：整体放慢到 2.2 倍时长，再按 ×1/×2/×4 缩放
  function t(ms) { return Math.max(70, (ms * 2.2) / rate); }
  function layer() {
    var l = document.getElementById('fxLayer');
    if (!l) { l = document.createElement('div'); l.id = 'fxLayer'; document.body.appendChild(l); }
    return l;
  }
  function rect(el) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    if (!r || !r.width) return null;
    return r;
  }
  function rectOf(sel) { return rect(document.querySelector(sel)); }
  function handRect(i) { return rectOf('#playersRow .player:nth-child(' + (i + 1) + ') .hand'); }
  function playRect() { return rectOf('#playArea'); }
  function discardRect() { return rectOf('#pileDiscard .pile-stack'); }
  function monarchRect() { return rectOf('#monarchSlot .monarch-card'); }
  function cardEl(id) { return document.querySelector('.card[data-id="' + id + '"]'); }

  function capture(cards) {
    var out = [];
    if (!on()) return out;
    (cards || []).forEach(function (c) {
      var el = cardEl(c.id);
      var r = rect(el);
      if (!r) return;
      out.push({ html: el.outerHTML, rect: r });
    });
    return out;
  }

  function flyHTML(html, from, to, opts) {
    if (!on() || !from || !to) return;
    var d = document.createElement('div');
    d.className = 'fx-card';
    d.innerHTML = html;
    d.style.left = from.left + 'px';
    d.style.top = from.top + 'px';
    d.style.width = from.width + 'px';
    d.style.height = from.height + 'px';
    layer().appendChild(d);
    var dur = t((opts && opts.dur) || 300);
    var sc = Math.max(0.28, Math.min(1, (to.width * 0.85) / from.width));
    var dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    var dy = (to.top + to.height / 2) - (from.top + from.height / 2);
    var rot = (opts && opts.rot) || -7;
    var anim = d.animate([
      { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ') rotate(' + rot + 'deg)', opacity: 0.06 }
    ], { duration: dur, easing: 'cubic-bezier(.2,.85,.3,1)', fill: 'forwards' });
    var done = false;
    var kill = function () { if (done) return; done = true; d.remove(); };
    anim.onfinish = kill;
    setTimeout(kill, dur + 180);
  }

  function drawBack(from, to, delay) {
    if (!on() || !from || !to) return;
    var d = document.createElement('div');
    d.className = 'fx-card fx-back';
    var w = Math.min(64, Math.max(30, from.width * 0.62));
    d.style.left = (from.left + from.width / 2 - w / 2) + 'px';
    d.style.top = (from.top + from.height / 2 - w * 0.7) + 'px';
    d.style.width = w + 'px';
    d.style.height = (w * 1.42) + 'px';
    layer().appendChild(d);
    var dur = t(320);
    var dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    var dy = (to.top + to.height / 2) - (from.top + from.height / 2);
    var anim = d.animate([
      { transform: 'translate(0,0) scale(.55) rotate(-14deg)', opacity: 0 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.24) rotate(10deg)', opacity: 0.95, offset: 0.45 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.24) rotate(10deg)', opacity: 0 }
    ], { duration: dur, delay: delay || 0, easing: 'ease-out', fill: 'forwards' });
    var done = false;
    var kill = function () { if (done) return; done = true; d.remove(); };
    anim.onfinish = kill;
    setTimeout(kill, dur + (delay || 0) + 180);
  }

  function floatText(r, str, cls) {
    if (!on() || !r) return;
    var d = document.createElement('div');
    d.className = 'fx-text ' + (cls || '');
    d.textContent = str;
    d.style.left = (r.left + r.width / 2) + 'px';
    d.style.top = (r.top + r.height * 0.42) + 'px';
    layer().appendChild(d);
    setTimeout(function () { d.remove(); }, 2100);
  }

  function ring(r, color) {
    if (!on() || !r) return;
    var d = document.createElement('div');
    d.className = 'fx-ring';
    d.style.left = (r.left + r.width / 2) + 'px';
    d.style.top = (r.top + r.height / 2) + 'px';
    if (color) d.style.borderColor = color;
    layer().appendChild(d);
    setTimeout(function () { d.remove(); }, 1500);
  }

  function flash(color) {
    if (!on()) return;
    var d = document.createElement('div');
    d.className = 'fx-flash';
    d.style.background = color || 'radial-gradient(circle at 50% 45%, rgba(255,90,60,.35), rgba(120,0,0,0) 62%)';
    layer().appendChild(d);
    setTimeout(function () { d.remove(); }, 720);
  }

  function shakeEl(el, power) {
    if (!on() || !el) return;
    var p = Math.max(1, power);
    el.animate([
      { transform: 'translate(0,0)' },
      { transform: 'translate(' + p + 'px,' + (-p) + 'px)' },
      { transform: 'translate(' + (-p) + 'px,' + (p * 0.6) + 'px)' },
      { transform: 'translate(' + (p * 0.5) + 'px,' + (-p * 0.3) + 'px)' },
      { transform: 'translate(0,0)' }
    ], { duration: t(180 + p * 26), easing: 'ease-in-out' });
  }

  function playTo(snaps) {
    if (!on()) return;
    (snaps || []).forEach(function (s, i) {
      setTimeout(function () { flyHTML(s.html, s.rect, playRect(), { rot: -6 + i * 3 }); }, i * t(45));
    });
  }

  function drawTo(playerIndex, n) {
    if (!on()) return;
    var from = rectOf('#pileTavern .pile-stack');
    var to = handRect(playerIndex);
    if (!from || !to) return;
    for (var i = 0; i < n; i++) drawBack(from, to, i * t(55));
  }

  function discardTo(snaps) {
    if (!on()) return;
    if ((snaps || []).length) Sound.play('discard');
    (snaps || []).forEach(function (s, i) {
      setTimeout(function () { flyHTML(s.html, s.rect, discardRect(), { rot: 5 }); }, i * t(40));
    });
  }

  function damage(dmg) {
    if (!on()) return;
    var card = monarchRect();
    var tier = dmg >= 21 ? 'heavy' : (dmg >= 10 ? 'medium' : 'light');
    if (card) {
      floatText(card, '-' + dmg, 'dmg' + (tier === 'heavy' ? ' hurt' : ''));
      shakeEl(document.querySelector('#monarchSlot .monarch-card'), tier === 'heavy' ? 13 : (tier === 'medium' ? 7 : 3));
      burstAt(card, tier === 'heavy' ? 560 : (tier === 'medium' ? 380 : 240), 'rgba(255,120,60,.95)');
    }
    // 血条：盖一层红色「损失段」，随渲染后的血条一起缩掉
    var track = document.querySelector('#monarchSlot .hp-track');
    var fill = document.querySelector('#monarchSlot .hp-fill');
    if (track && fill) {
      var tr = track.getBoundingClientRect();
      var oldPct = parseFloat(fill.style.width) || 100;
      var maxHp = (G && G.monarch && G.monarch.maxHp) || 1;
      var newPct = Math.max(0, oldPct - (dmg / maxHp) * 100);
      var ghost = document.createElement('div');
      ghost.className = 'fx-hp-ghost';
      ghost.style.left = tr.left + 'px';
      ghost.style.top = tr.top + 'px';
      ghost.style.height = tr.height + 'px';
      ghost.style.width = (tr.width * oldPct / 100) + 'px';
      layer().appendChild(ghost);
      var gd = t(650);
      ghost.animate([
        { width: (tr.width * oldPct / 100) + 'px', opacity: .95 },
        { width: (tr.width * newPct / 100) + 'px', opacity: 0 }
      ], { duration: gd, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
      setTimeout(function () { ghost.remove(); }, gd + 200);
    }
    if (tier === 'heavy') { flash('radial-gradient(circle at 50% 40%, rgba(255,120,80,.5), rgba(160,20,10,0) 65%)'); Sound.play('bigHit'); }
    else if (tier === 'medium') flash('radial-gradient(circle at 50% 42%, rgba(255,140,90,.3), rgba(120,20,10,0) 60%)');
  }

  var CRACK_SVG = '<svg viewBox="0 0 600 90" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M0,45 L70,52 L120,34 L180,50 L250,36 L320,54 L390,38 L460,50 L530,40 L600,46" stroke="rgba(0,0,0,.65)" stroke-width="30" fill="none" stroke-linecap="round"/>' +
    '<path d="M0,45 L70,52 L120,34 L180,50 L250,36 L320,54 L390,38 L460,50 L530,40 L600,46" stroke="rgba(255,110,50,.55)" stroke-width="18" fill="none" stroke-linecap="round"/>' +
    '<path d="M0,45 L70,52 L120,34 L180,50 L250,36 L320,54 L390,38 L460,50 L530,40 L600,46" stroke="rgba(255,236,200,.95)" stroke-width="5" fill="none" stroke-linecap="round"/>' +
    '</svg>';

  var CRACK_SVG_VOID = '<svg viewBox="0 0 600 90" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M0,45 L70,52 L120,34 L180,50 L250,36 L320,54 L390,38 L460,50 L530,40 L600,46" stroke="rgba(0,0,0,.7)" stroke-width="34" fill="none" stroke-linecap="round"/>' +
    '<path d="M0,45 L70,52 L120,34 L180,50 L250,36 L320,54 L390,38 L460,50 L530,40 L600,46" stroke="rgba(130,40,220,.6)" stroke-width="20" fill="none" stroke-linecap="round"/>' +
    '<path d="M0,45 L70,52 L120,34 L180,50 L250,36 L320,54 L390,38 L460,50 L530,40 L600,46" stroke="rgba(235,205,255,.95)" stroke-width="5" fill="none" stroke-linecap="round"/>' +
    '</svg>';

  // 月牙形剑气（纯矢量，没有图片背景框）
  var CRESCENT_SVG = '<svg viewBox="0 0 600 150" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><linearGradient id="fxCres" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#ffffff" stop-opacity="0"/>' +
    '<stop offset=".3" stop-color="#ffffff" stop-opacity=".95"/>' +
    '<stop offset=".62" stop-color="#ffd9a8"/>' +
    '<stop offset="1" stop-color="#ff8a4a" stop-opacity="0"/>' +
    '</linearGradient></defs>' +
    '<path d="M6,104 Q300,-34 594,104 Q300,38 6,104 Z" fill="url(#fxCres)"/>' +
    '<path d="M6,104 Q300,-34 594,104" stroke="rgba(255,255,255,.92)" stroke-width="3" fill="none"/>' +
    '</svg>';

  // 沿劈砍方向在地面拉出一道沟壑
  function crackAt(x, y, angle, dist, kind) {
    if (!on()) return;
    var d = document.createElement('div');
    d.className = 'fx-crack';
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    d.style.width = Math.max(140, dist) + 'px';
    d.innerHTML = kind === 'void' ? CRACK_SVG_VOID : CRACK_SVG;
    layer().appendChild(d);
    var dur = t(760);
    d.animate([
      { transform: 'rotate(' + angle + 'deg) scaleX(0)', opacity: 0 },
      { transform: 'rotate(' + angle + 'deg) scaleX(1)', opacity: 1, offset: 0.22 },
      { transform: 'rotate(' + angle + 'deg) scaleX(1)', opacity: 1, offset: 0.6 },
      { transform: 'rotate(' + angle + 'deg) scaleX(1)', opacity: 0 }
    ], { duration: dur, easing: 'ease-out', fill: 'forwards' });
    setTimeout(function () { d.remove(); }, dur + 200);
  }

  function sprite(src, r, w, opts) {
    if (!on() || !r) return;
    var img = new Image();
    img.className = 'fx-img';
    img.src = src;
    img.style.left = (r.left + r.width / 2) + 'px';
    img.style.top = (r.top + r.height / 2) + 'px';
    img.style.width = w + 'px';
    layer().appendChild(img);
    var dur = t((opts && opts.dur) || 460);
    var from = (opts && opts.from) || 0.7;
    var to = (opts && opts.to) || 1.3;
    var rot = (opts && opts.rot) || 0;
    img.animate([
      { transform: 'translate(-50%,-50%) scale(' + from + ') rotate(' + rot + 'deg)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1) rotate(' + rot + 'deg)', opacity: 1, offset: 0.22 },
      { transform: 'translate(-50%,-50%) scale(' + to + ') rotate(' + rot + 'deg)', opacity: 0 }
    ], { duration: dur, easing: 'ease-out', fill: 'forwards' });
    setTimeout(function () { img.remove(); }, dur + 200);
  }

  function burstAt(r, size, color) {
    sprite('assets/fx/hit.png', r, size, { dur: 520, from: 0.55, to: 1.25 });
  }

  function shieldAt(r) {
    sprite('assets/fx/shield.png', r, 320, { dur: 560, from: 0.6, to: 1.15 });
  }

  // 一道月牙剑气从 BOSS 沿劈砍方向飞向目标（凸面朝前，两尖连线与飞行方向垂直）
  function crescentAt(hx, hy, ang, dist, dur, src, scale) {
    if (!on()) return;
    var img = new Image();
    img.className = 'fx-img';
    img.src = src || 'assets/fx/crescent.png';
    // 剑气飞到目标牌区边缘就停：前沿停在 dist，剑身留在后方，不穿过去
    var w = Math.max(200, Math.min(700, dist * 0.6 * (scale || 1)));
    var stop = Math.max(0, dist - w);
    img.style.left = hx + 'px';
    img.style.top = hy + 'px';
    img.style.width = w + 'px';
    img.style.height = 'auto';
    img.style.transformOrigin = '0 50%';
    layer().appendChild(img);
    var move = 'translateY(-50%) rotate(' + ang + 'deg) ';
    img.animate([
      { transform: move + 'translateX(0) scale(.45)', opacity: 0 },
      { transform: move + 'translateX(' + (stop * 0.5) + 'px) scale(.92)', opacity: 1, offset: 0.36 },
      { transform: move + 'translateX(' + stop + 'px) scale(1.05)', opacity: 1, offset: 0.78 },
      { transform: move + 'translateX(' + stop + 'px) scale(1.08)', opacity: 0 }
    ], { duration: dur, easing: 'cubic-bezier(.3,.1,.25,1)', fill: 'forwards' });
    setTimeout(function () { img.remove(); }, dur + 220);
  }

  // 不同 BOSS 的反击演出：J 细剑气 → Q 紫爪 → K 巨重斩 → 邪异 触手
  var BOSS_FX = {
    J: { img: 'assets/fx/crescent.png', scale: 0.95, dur: 620, shake: 0, flash: null, sound: 'counter' },
    Q: { img: 'assets/fx/queen.png', scale: 1.1, dur: 680, shake: 1, flash: null, sound: 'counter' },
    K: { img: 'assets/fx/king.png', scale: 1.45, dur: 860, shake: 4, flash: 'radial-gradient(circle at 50% 45%, rgba(255,220,160,.3), rgba(120,50,0,0) 62%)', sound: 'bigHit' },
    V: { img: 'assets/fx/void.png', scale: 1.2, dur: 820, shake: 5, flash: 'radial-gradient(circle at 50% 60%, rgba(150,40,220,.32), rgba(20,0,40,0) 65%)', sound: 'counter' }
  };

  function tentacleAt(to, conf, blocked) {
    var img = new Image();
    img.className = 'fx-img void';
    img.src = conf.img;
    img.style.left = (to.left + to.width / 2) + 'px';
    img.style.top = (to.top + to.height * 0.55) + 'px';
    img.style.width = Math.min(760, Math.max(380, to.width * 1.45)) + 'px';
    img.style.zIndex = 5;
    layer().appendChild(img);
    var dur = t(conf.dur);
    img.animate([
      { transform: 'translate(-50%, 34%) scale(.72)', opacity: 0 },
      { transform: 'translate(-50%, 6%) scale(1)', opacity: 1, offset: 0.3 },
      { transform: 'translate(-50%, -14%) scale(1.08)', opacity: 1, offset: 0.74 },
      { transform: 'translate(-50%, -24%) scale(1.12)', opacity: 0 }
    ], { duration: dur, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    setTimeout(function () { img.remove(); }, dur + 220);
    setTimeout(function () {
      if (blocked) {
        shieldAt(to);
        floatText(to, '挡 下', 'shield');
        Sound.play('ding');
      } else {
        burstAt(to, 420, 'rgba(170,60,255,.95)');
        flash('radial-gradient(circle at 50% 62%, rgba(150,40,220,.35), rgba(20,0,40,0) 65%)');
      }
    }, Math.round(dur * 0.66));
  }

  function counter(atk, blocked) {
    if (!on()) return;
    var m = monarchRect();
    var to = rectOf('#playersRow .player.is-turn');
    if (!m || !to) return;
    var kind = G.monarch && G.monarch.isVoid ? 'V' : (G.monarch && G.monarch.card ? G.monarch.card.rank : 'J');
    var conf = BOSS_FX[kind] || BOSS_FX.J;
    var main = document.querySelector('.main');
    // 目标是玩家牌区，不是整个面板：让特效停在手牌前，不穿过去
    var handEl = to.querySelector ? to.querySelector('.hand') : null;
    var hr = handEl ? rect(handEl) : null;
    if (!hr) hr = to;
    var hitR = { left: hr.left, top: hr.top, width: hr.width, height: hr.height };
    var hx = m.left + m.width / 2;
    var hy = m.top + m.height * 0.55;
    var tx = hitR.left + hitR.width / 2;
    var ty = hitR.top + hitR.height * 0.42;
    var dx = tx - hx, dy = ty - hy;
    var ang = Math.atan2(dy, dx) * 180 / Math.PI;
    var dist = Math.max(200, Math.sqrt(dx * dx + dy * dy));
    var dur = t(conf.dur);
    if (kind === 'V') {
      tentacleAt(hitR, conf, blocked);
      setTimeout(function () { crackAt(hx, hy, ang, dist, 'void'); }, Math.round(dur * 0.5));
      if (conf.shake) shakeEl(main, conf.shake);
      if (conf.flash) flash(conf.flash);
      Sound.play(conf.sound);
      return;
    }
    crescentAt(hx, hy, ang, dist, dur, conf.img, conf.scale);
    if (conf.shake) shakeEl(main, conf.shake);
    if (conf.flash) flash(conf.flash);
    if (conf.sound) Sound.play(conf.sound);
    setTimeout(function () {
      if (blocked) {
        shieldAt(hitR);
        floatText(hitR, '挡 下', 'shield');
        Sound.play('ding');
      } else {
        burstAt(hitR, 380, 'rgba(255,120,60,.95)');
        flash('radial-gradient(circle at 50% 62%, rgba(255,60,40,.3), rgba(80,0,0,0) 62%)');
      }
    }, Math.round(dur * 0.82));
  }

  function block(sum) {
    if (!on()) return;
    var to = rectOf('#playersRow .player.is-turn');
    if (to) {
      shieldAt(to);
      floatText(to, '挡住 ' + sum, 'shield');
      Sound.play('ding');
    }
  }

  function suit(s) {
    if (!on()) return;
    var r = playRect();
    var colors = { H: 'rgba(120,230,150,.9)', D: 'rgba(120,190,255,.9)', S: 'rgba(180,200,255,.9)', C: 'rgba(255,150,120,.9)' };
    if (r) ring(r, colors[s] || 'rgba(200,180,255,.9)');
  }

  function kill() {
    if (!on()) return;
    var card = monarchRect();
    if (card) sprite('assets/fx/kill.png', card, 680, { dur: 700, from: 0.55, to: 1.3 });
    flash('radial-gradient(circle at 50% 45%, rgba(255,230,170,.5), rgba(80,40,0,0) 60%)');
    shakeEl(document.querySelector('#monarchSlot .monarch-card'), 9);
  }

  function setRate(v) {
    rate = (v === 2 || v === 4) ? v : 1;
    try { window.localStorage.setItem('regicide_fx_rate', String(rate)); } catch (e) {}
  }
  function getRate() { return rate; }

  return {
    capture: capture, playTo: playTo, drawTo: drawTo, discardTo: discardTo,
    damage: damage, counter: counter, block: block, suit: suit, kill: kill,
    floatText: floatText, ring: ring, flash: flash, shake: shakeEl,
    setRate: setRate, getRate: getRate, t: t, on: on
  };
})();
