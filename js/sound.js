// js/sound.js — WebAudio 合成音频引擎（5 档 BGM + 全套音效）
'use strict';

/* ============================ 声音（全部合成，无外部文件） ============================ */

var Sound = (function () {
  var AC = (typeof window !== 'undefined') ? (window.AudioContext || window.webkitAudioContext) : null;
  var ctx = null;
  var master = null, bgmBus = null, sfxBus = null, voiceBus = null, pluckBus = null;
  var bassBus = null, padBus = null, arpBus = null, percBus = null, leadBus = null, bellBus = null;
  var droneBus = null, voidBus = null;

  var bgmEnabled = true, sfxEnabled = true, voiceEnabled = true;
  var bgmVol = 0.8, sfxVol = 0.85, voiceVol = 0.9;
  var BGM_BASE = 0.48, SFX_BASE = 0.78, VOICE_BASE = 0.95;
  var bgmPlaying = false;
  var schedId = null;
  var nextT = 0, stepIdx = 0;

  // 0=骑士 1=皇后 2=国王 3=最终国王 4=邪异之源
  var tier = 0;
  var TIER_STEP = [0.40, 0.34, 0.29, 0.235, 0.34];

  // D 多利亚调式（西幻/中古味）：Dm - Bb - F - C
  var CHORDS = [
    [73.42, 146.83, 174.61, 220.00],   // Dm
    [58.27, 116.54, 146.83, 174.61],   // Bb
    [87.31, 174.61, 220.00, 261.63],   // F
    [65.41, 130.81, 164.81, 196.00]    // C
  ];

  var MELODY = [2, 3, 2, 3];

  // 各层强度：cello, strings, harp, perc, flute, bell, drone, voidfx
  var TIER_MIX = [
    [0.90, 0.00, 0.55, 0.00, 0.00, 0.00, 0.00, 0.00],
    [0.95, 0.45, 0.72, 0.50, 0.22, 0.00, 0.00, 0.00],
    [1.00, 0.80, 0.90, 0.85, 0.55, 0.00, 0.00, 0.00],
    [1.05, 1.00, 1.00, 1.00, 0.85, 0.55, 0.00, 0.00],
    [0.55, 0.26, 0.04, 0.34, 0.00, 0.12, 0.86, 0.95]
  ];

  function ensure() {
    if (ctx) return ctx;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { return null; }

    master = ctx.createGain(); master.gain.value = 0.8;
    master.connect(ctx.destination);

    bgmBus = ctx.createGain(); bgmBus.gain.value = BGM_BASE * bgmVol;
    bgmBus.connect(master);

    sfxBus = ctx.createGain(); sfxBus.gain.value = SFX_BASE * sfxVol;
    sfxBus.connect(master);

    voiceBus = ctx.createGain(); voiceBus.gain.value = voiceEnabled ? (VOICE_BASE * voiceVol) : 0;
    voiceBus.connect(master);

    bassBus = ctx.createGain(); bassBus.gain.value = TIER_MIX[tier][0]; bassBus.connect(bgmBus);
    padBus = ctx.createGain(); padBus.gain.value = TIER_MIX[tier][1]; padBus.connect(bgmBus);
    arpBus = ctx.createGain(); arpBus.gain.value = TIER_MIX[tier][2]; arpBus.connect(bgmBus);
    percBus = ctx.createGain(); percBus.gain.value = TIER_MIX[tier][3]; percBus.connect(bgmBus);
    leadBus = ctx.createGain(); leadBus.gain.value = TIER_MIX[tier][4]; leadBus.connect(bgmBus);
    bellBus = ctx.createGain(); bellBus.gain.value = TIER_MIX[tier][5]; bellBus.connect(bgmBus);
    droneBus = ctx.createGain(); droneBus.gain.value = TIER_MIX[tier][6]; droneBus.connect(bgmBus);

    // 邪异层：先过一层软削波，再挂个低通，听起来像被压坏的管风琴
    voidBus = ctx.createGain(); voidBus.gain.value = TIER_MIX[tier][7];
    var shaper = ctx.createWaveShaper();
    var curve = new Float32Array(1024);
    for (var si = 0; si < 1024; si++) {
      var xv = si * 2 / 1024 - 1;
      curve[si] = Math.tanh(xv * 2.6);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    var voidLP = ctx.createBiquadFilter();
    voidLP.type = 'lowpass'; voidLP.frequency.value = 2600; voidLP.Q.value = 0.6;
    voidBus.connect(voidLP); voidLP.connect(shaper); shaper.connect(bgmBus);

    pluckBus = ctx.createGain(); pluckBus.gain.value = 1;
    pluckBus.connect(arpBus);

    var dly = ctx.createDelay(1.0);
    dly.delayTime.value = 0.3;
    var fb = ctx.createGain(); fb.gain.value = 0.26;
    var wet = ctx.createGain(); wet.gain.value = 0.34;
    pluckBus.connect(dly);
    dly.connect(fb); fb.connect(dly);
    dly.connect(wet); wet.connect(arpBus);

    return ctx;
  }

  function setTier(n) {
    n = Math.max(0, Math.min(4, n | 0));
    if (n === tier && ctx) return;
    tier = n;
    if (!ctx) return;
    var mix = TIER_MIX[n];
    var t = ctx.currentTime;
    var buses = [bassBus, padBus, arpBus, percBus, leadBus, bellBus, droneBus, voidBus];
    for (var i = 0; i < buses.length; i++) {
      if (!buses[i]) continue;
      buses[i].gain.cancelScheduledValues(t);
      buses[i].gain.linearRampToValueAtTime(mix[i], t + (n === 4 ? 3.2 : 1.6));
    }
  }

  function tone(freq, dur, type, vol, when, glide, bus) {
    if (!ctx) return;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, when);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, glide), when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(bus || sfxBus);
    o.start(when); o.stop(when + dur + 0.03);
  }

  function noise(dur, vol, freq, when, ftype, bus) {
    if (!ctx) return;
    var len = Math.max(1, Math.ceil(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = ftype || 'highpass';
    f.frequency.value = freq || 1400;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f); f.connect(g); g.connect(bus || sfxBus);
    src.start(when);
  }

  var SFX = {
    click: function (t) { tone(640, 0.055, 'sine', 0.16, t, 880); },
    select: function (t) { tone(920, 0.05, 'triangle', 0.12, t, 1180); },
    card: function (t) {
      noise(0.075, 0.3, 2100, t);
      tone(190, 0.07, 'triangle', 0.14, t, 95);
    },
    hit: function (t) {
      tone(150, 0.3, 'sine', 0.42, t, 42);
      noise(0.14, 0.26, 520, t, 'lowpass');
    },
    kill: function (t) {
      tone(392, 0.16, 'triangle', 0.24, t);
      tone(523.25, 0.16, 'triangle', 0.24, t + 0.09);
      tone(783.99, 0.55, 'triangle', 0.28, t + 0.18);
      noise(0.35, 0.22, 3200, t);
    },
    hurt: function (t) {
      tone(96, 0.4, 'sawtooth', 0.2, t, 38);
      noise(0.26, 0.28, 360, t, 'lowpass');
      tone(52, 0.5, 'sine', 0.22, t, 30);
    },
    block: function (t) {
      tone(540, 0.1, 'square', 0.11, t, 360);
      tone(1180, 0.16, 'sine', 0.12, t + 0.015);
    },
    draw: function (t) { noise(0.055, 0.16, 2600, t); },
    heal: function (t) {
      tone(523.25, 0.14, 'sine', 0.16, t);
      tone(659.25, 0.14, 'sine', 0.16, t + 0.075);
      tone(783.99, 0.3, 'sine', 0.18, t + 0.15);
    },
    shield: function (t) {
      tone(1240, 0.16, 'sine', 0.13, t);
      tone(1860, 0.2, 'sine', 0.09, t + 0.02);
    },
    strike: function (t) { tone(260, 0.12, 'sawtooth', 0.14, t, 920); },
    boss: function (t) {
      tone(110, 0.7, 'sawtooth', 0.18, t, 78);
      tone(164.81, 0.7, 'triangle', 0.08, t);
      noise(0.5, 0.12, 260, t, 'lowpass');
    },
    void: function (t) {
      tone(58, 2.8, 'sawtooth', 0.3, t, 26);
      tone(41.2, 3.2, 'sine', 0.28, t + 0.08, 20);
      tone(311.1, 2.0, 'triangle', 0.07, t + 0.25, 233);
      noise(2.6, 0.25, 150, t, 'lowpass');
      noise(1.0, 0.12, 2400, t + 1.2, 'bandpass');
      [0, 0.45, 1.05].forEach(function (d, i) {
        tone(932 / (i + 1), 1.0, 'sine', 0.055, t + d, 120);
      });
    },
    win: function (t) {
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        tone(f, 0.5, 'triangle', 0.18, t + i * 0.13);
      });
      [523.25, 659.25, 783.99].forEach(function (f) {
        tone(f, 1.2, 'sine', 0.12, t + 0.55);
      });
    },
    lose: function (t) {
      [392, 329.63, 261.63, 196].forEach(function (f, i) {
        tone(f, 0.55, 'sawtooth', 0.13, t + i * 0.17, f * 0.98);
      });
      noise(1.1, 0.1, 220, t, 'lowpass');
    },
    discard: function (t) {
      noise(0.09, 0.2, 1700, t);
      tone(200, 0.08, 'triangle', 0.09, t, 130);
    },
    counter: function (t) {
      noise(0.14, 0.26, 900, t, 'bandpass');
      tone(88, 0.3, 'sawtooth', 0.2, t, 40);
    },
    bigHit: function (t) {
      tone(70, 0.55, 'sine', 0.5, t, 28);
      tone(140, 0.22, 'triangle', 0.24, t, 52);
      noise(0.3, 0.3, 420, t, 'lowpass');
    },
    ding: function (t) {
      tone(1568, 0.4, 'sine', 0.24, t);
      tone(2093, 0.3, 'sine', 0.13, t + 0.006);
      tone(1046.5, 0.55, 'sine', 0.07, t);
    }
  };

  function play(name) {
    if (!sfxEnabled) return;
    if (!ensure()) return;
    var fn = SFX[name];
    if (fn) fn(ctx.currentTime + 0.001);
  }

  // 大提琴 / 低音弦：慢起音，温厚
  function bass(f, t, dur) {
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g = ctx.createGain();
    var fl = ctx.createBiquadFilter();
    o1.type = 'sawtooth'; o1.frequency.value = f;
    o2.type = 'sawtooth'; o2.frequency.value = f * 0.997;
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(280, t);
    fl.frequency.linearRampToValueAtTime(420, t + dur * 0.4);
    fl.frequency.linearRampToValueAtTime(240, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.19, t + 0.14);
    g.gain.linearRampToValueAtTime(0.12, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o1.connect(fl); o2.connect(fl); fl.connect(g); g.connect(bassBus);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  // 竖琴 / 鲁特琴：短促拨弦
  function pluck(f, t, dur) {
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g = ctx.createGain();
    var fl = ctx.createBiquadFilter();
    o1.type = 'triangle'; o1.frequency.value = f;
    o2.type = 'sine'; o2.frequency.value = f * 2.005;
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(Math.min(7000, f * 11), t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(500, f * 3), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(fl); o2.connect(fl); fl.connect(g); g.connect(pluckBus);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.03); o2.stop(t + dur + 0.03);
  }

  // 太鼓 / 定音鼓
  function kick(t) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(132, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.24);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(percBus);
    o.start(t); o.stop(t + 0.34);
    noise(0.09, 0.08, 240, t, 'lowpass', percBus);
  }

  // 弦乐群：柔和的垫底
  function pad(f, t, dur) {
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var o3 = ctx.createOscillator();
    var g = ctx.createGain();
    var fl = ctx.createBiquadFilter();
    o1.type = 'sawtooth'; o1.frequency.value = f;
    o2.type = 'sawtooth'; o2.frequency.value = f * 1.004;
    o3.type = 'triangle'; o3.frequency.value = f * 2.002;
    fl.type = 'lowpass'; fl.frequency.value = 1200;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o1.connect(fl); o2.connect(fl); o3.connect(fl);
    fl.connect(g); g.connect(padBus);
    o1.start(t); o2.start(t); o3.start(t);
    o1.stop(t + dur + 0.1); o2.stop(t + dur + 0.1); o3.stop(t + dur + 0.1);
  }

  // 手鼓
  function hat(t, vol) {
    noise(0.05, 0.045 * (vol || 1), 1900, t, 'bandpass', percBus);
  }

  // 长笛
  function flute(f, t, dur) {
    var o = ctx.createOscillator();
    var lfo = ctx.createOscillator();
    var lfoG = ctx.createGain();
    var g = ctx.createGain();
    var fl = ctx.createBiquadFilter();
    o.type = 'sine';
    o.frequency.value = f;
    lfo.type = 'sine';
    lfo.frequency.value = 5.1;
    lfoG.gain.value = f * 0.009;
    lfo.connect(lfoG); lfoG.connect(o.frequency);
    fl.type = 'lowpass'; fl.frequency.value = 2400;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.075, t + 0.1);
    g.gain.linearRampToValueAtTime(0.06, t + dur - 0.16);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(leadBus);
    lfo.start(t); o.start(t);
    lfo.stop(t + dur + 0.05); o.stop(t + dur + 0.05);
  }

  // 钟琴
  function bell(f, t) {
    [1, 2.01, 3.02].forEach(function (m, i) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 / (i + 1), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9 / (i * 0.5 + 1));
      o.connect(g); g.connect(bellBus);
      o.start(t); o.stop(t + 1.0);
    });
  }

  /* ---------------- 邪异之源：走调的一层 ---------------- */
  // 低鸣 / 心跳 / 失谐金属 / 耳语 / 下滑的高音 —— 全是「不对劲」的声音

  var VOID_ROOTS = [36.71, 34.65, 32.70, 30.87]; // D1 一路往下沉

  function drone(f, t, dur, vol) {
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var o3 = ctx.createOscillator();
    var fl = ctx.createBiquadFilter();
    var g = ctx.createGain();
    o1.type = 'sine'; o1.frequency.value = f;
    o2.type = 'sine'; o2.frequency.value = f * 0.5;
    o3.type = 'sawtooth'; o3.frequency.value = f * 2.002;
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(110, t);
    fl.frequency.linearRampToValueAtTime(300, t + dur * 0.6);
    fl.frequency.linearRampToValueAtTime(130, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o1.connect(fl); o2.connect(fl); o3.connect(fl);
    fl.connect(g); g.connect(droneBus);
    o1.start(t); o2.start(t); o3.start(t);
    o1.stop(t + dur + 0.08); o2.stop(t + dur + 0.08); o3.stop(t + dur + 0.08);
  }

  function heart(t, vol) {
    var o = ctx.createOscillator();
    var fl = ctx.createBiquadFilter();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(76, t);
    o.frequency.exponentialRampToValueAtTime(37, t + 0.32);
    fl.type = 'lowpass'; fl.frequency.value = 190;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(fl); fl.connect(g); g.connect(percBus);
    o.start(t); o.stop(t + 0.6);
  }

  function voidBell(f, t, vol) {
    [1, 1.4142, 2.19, 3.31].forEach(function (m, i) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = i === 0 ? 'sine' : 'triangle';
      o.frequency.value = Math.max(20, f * m * (1 + (Math.random() - 0.5) * 0.006));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.002, (vol || 0.05) / (i + 1.4)), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7 / (i * 0.6 + 1));
      o.connect(g); g.connect(voidBus);
      o.start(t); o.stop(t + 1.9);
    });
  }

  function whisper(t) {
    var dur = 1.6;
    var len = Math.max(1, Math.ceil(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 6;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(1900, t + dur * 0.55);
    bp.frequency.exponentialRampToValueAtTime(420, t + dur);
    var g = ctx.createGain(); g.gain.value = 0.06;
    src.connect(bp); bp.connect(g); g.connect(voidBus);
    src.start(t);
  }

  function creep(f, t, dur) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f * 0.37), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.032, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(voidBus);
    o.start(t); o.stop(t + dur + 0.06);
  }

  function cluster(f, t, dur) {
    [0, 1.0595, 1.4142].forEach(function (m) {
      var o = ctx.createOscillator();
      var fl = ctx.createBiquadFilter();
      var g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = f * m;
      fl.type = 'lowpass'; fl.frequency.value = 700;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.03, t + dur * 0.5);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(fl); fl.connect(g); g.connect(voidBus);
      o.start(t); o.stop(t + dur + 0.06);
    });
  }

  function voidStep(step, t) {
    var bar = Math.floor(step / 8) % VOID_ROOTS.length;
    var s = step % 8;
    var root = VOID_ROOTS[bar];
    var phase = Math.floor(step / 32) % 2;

    if (s === 0) drone(root, t, 2.9, 0.115);
    if (s === 4 && phase === 1) drone(root * 1.4142, t, 2.1, 0.05); // 三全音

    // 心脏：两下，第二下轻
    if (s === 0) { heart(t, 0.23); heart(t + 0.54, 0.13); }

    // 金属钟：敲得很疏，像远处有人在拧什么东西
    if ((s === 2 || s === 7) && (step >> 3) % 2 === 0) {
      voidBell(root * (s === 2 ? 9.03 : 13.4), t, 0.05);
    }
    if (s === 5 && phase === 1) voidBell(root * 17.1, t, 0.035);

    // 耳语 / 下滑的高音
    if (s === 3) whisper(t);
    if (s === 6) creep(root * 6.2, t, 1.1);

    // 被压扁的弦乐簇
    if (s === 0 && bar % 2 === 0) cluster(root * 2, t, 2.6);

    // 底下还留着一点点原来的低音，把调性钉在原地
    if (s === 0) bass(root, t, 2.5);
    if (s === 6 && phase === 0) bass(root * 1.0595, t, 1.0);
  }

  function bgmStep(step, t) {
    if (tier === 4) { voidStep(step, t); return; }
    var bar = Math.floor(step / 8) % 4;
    var s = step % 8;
    var ch = CHORDS[bar];

    // 低音弦：根音长音
    if (s === 0) bass(ch[0], t, 2.2);
    if (tier >= 2 && s === 5) bass(ch[0] * 1.5, t, 0.9);
    if (tier >= 3 && s === 3) bass(ch[0] * 2, t, 0.5);

    // 弦乐垫
    if (tier >= 1 && s === 0) pad(ch[2], t, 2.1);
    if (tier >= 2 && s === 0) pad(ch[1], t, 2.1);
    if (tier >= 3 && s === 4) pad(ch[3], t, 1.0);

    // 竖琴琶音
    if (tier === 0 && s % 4 === 0) {
      pluck(ch[1 + ((step >> 2) % 3)] * 2, t, 0.55);
    }
    if (tier >= 1 && s % 2 === 0) {
      var n = ch[1 + ((step >> 1) % 3)];
      pluck(n * 2, t, 0.45);
    }
    if (tier >= 2 && s % 2 === 1) {
      pluck(ch[2 + (step % 2)] * 4, t, 0.3);
    }

    // 太鼓 / 手鼓
    if (tier >= 1 && (s === 0 || s === 4)) kick(t);
    if (tier >= 2 && s === 6) kick(t);
    if (tier >= 3 && s === 2) kick(t);
    if (tier >= 2 && s % 2 === 1) hat(t, 0.65);

    // 长笛旋律
    if (tier >= 1 && s === 0) flute(ch[MELODY[bar]] * 2, t, 1.5);
    if (tier >= 3 && s === 4) flute(ch[1 + ((MELODY[bar] + 1) % 3)] * 2, t, 0.62);

    // 钟琴
    if (tier >= 3 && s === 6) bell(ch[3] * 4, t);
  }

  function tick() {
    if (!ctx || !bgmPlaying) return;
    var step = TIER_STEP[tier];
    while (nextT < ctx.currentTime + 0.35) {
      bgmStep(stepIdx, nextT);
      nextT += step;
      stepIdx++;
    }
  }

  function startBgm() {
    if (!bgmEnabled) return;
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (bgmPlaying) return;
    bgmPlaying = true;
    nextT = ctx.currentTime + 0.12;
    stepIdx = 0;
    if (schedId) clearInterval(schedId);
    schedId = setInterval(tick, 70);
    tick();
  }

  function stopBgm() {
    bgmPlaying = false;
    if (schedId) { clearInterval(schedId); schedId = null; }
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
  }

  function applyBusGain(bus, val) {
    if (!bus || !ctx) return;
    var t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(Math.max(0, val), t);
  }

  function setBgmVolume(v) {
    bgmVol = Math.max(0, Math.min(1, Number(v)));
    if (isNaN(bgmVol)) bgmVol = 0.8;
    applyBusGain(bgmBus, BGM_BASE * bgmVol);
  }

  function setSfxVolume(v) {
    sfxVol = Math.max(0, Math.min(1, Number(v)));
    if (isNaN(sfxVol)) sfxVol = 0.85;
    applyBusGain(sfxBus, SFX_BASE * sfxVol);
  }

  function setVoiceVolume(v) {
    voiceVol = Math.max(0, Math.min(1, Number(v)));
    if (isNaN(voiceVol)) voiceVol = 0.9;
    applyBusGain(voiceBus, voiceEnabled ? (VOICE_BASE * voiceVol) : 0);
  }

  function setVoice(v) {
    voiceEnabled = !!v;
    applyBusGain(voiceBus, voiceEnabled ? (VOICE_BASE * voiceVol) : 0);
  }

  return {
    play: play,
    startBgm: startBgm,
    stopBgm: stopBgm,
    unlock: unlock,
    setTier: setTier,
    getTier: function () { return tier; },
    setBgm: function (v) { bgmEnabled = !!v; if (bgmEnabled) startBgm(); else stopBgm(); },
    setSfx: function (v) { sfxEnabled = !!v; },
    setVoice: setVoice,
    setBgmVolume: setBgmVolume,
    setSfxVolume: setSfxVolume,
    setVoiceVolume: setVoiceVolume,
    getBgmVolume: function () { return bgmVol; },
    getSfxVolume: function () { return sfxVol; },
    getVoiceVolume: function () { return voiceVol; },
    getVoiceBus: function () { ensure(); return voiceBus; },
    bgmOn: function () { return bgmEnabled; },
    sfxOn: function () { return sfxEnabled; },
    voiceOn: function () { return voiceEnabled; }
  };
})();
