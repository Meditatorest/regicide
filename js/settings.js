// js/settings.js — 全局游戏设置（音频三通道、演出速度、可自定义游戏键位与持久化）
'use strict';

var Settings = (function () {
  var STORAGE_KEY = 'regicide_settings_v1';

  var DEFAULT_KEYS = {
    play: 'Enter',
    hit: 'Space',
    pass: 'KeyP',
    cancel: 'Escape',
    settings: 'KeyO',
    skills: [
      'Digit1', 'Digit2', 'Digit3',
      'Digit4', 'Digit5', 'Digit6',
      'Digit7', 'Digit8', 'Digit9'
    ]
  };

  var KEY_LABELS = {
    play: '打出选牌',
    hit: '弃牌承伤',
    pass: '让过回合',
    cancel: '取消选牌',
    settings: '打开 / 关闭设置'
  };

  function defaultData() {
    return {
      bgmVol: 80,
      bgmMuted: false,
      sfxVol: 85,
      sfxMuted: false,
      voiceVol: 90,
      voiceMuted: false,
      fxRate: 1,
      keys: {
        play: DEFAULT_KEYS.play,
        hit: DEFAULT_KEYS.hit,
        pass: DEFAULT_KEYS.pass,
        cancel: DEFAULT_KEYS.cancel,
        settings: DEFAULT_KEYS.settings,
        skills: DEFAULT_KEYS.skills.slice()
      }
    };
  }

  function clampVol(v, fallback) {
    var n = Number(v);
    if (isNaN(n)) return fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  }

  function load() {
    var d = defaultData();
    try {
      if (typeof window === 'undefined' || !window.localStorage) return d;
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          d.bgmVol = clampVol(parsed.bgmVol, d.bgmVol);
          d.bgmMuted = !!parsed.bgmMuted;
          d.sfxVol = clampVol(parsed.sfxVol, d.sfxVol);
          d.sfxMuted = !!parsed.sfxMuted;
          d.voiceVol = clampVol(parsed.voiceVol, d.voiceVol);
          d.voiceMuted = !!parsed.voiceMuted;
          if (parsed.fxRate === 1 || parsed.fxRate === 2 || parsed.fxRate === 4) {
            d.fxRate = parsed.fxRate;
          }
          if (parsed.keys && typeof parsed.keys === 'object') {
            ['play', 'hit', 'pass', 'cancel', 'settings'].forEach(function (k) {
              if (typeof parsed.keys[k] === 'string' && parsed.keys[k]) {
                d.keys[k] = parsed.keys[k];
              }
            });
            if (Array.isArray(parsed.keys.skills)) {
              for (var i = 0; i < 9; i++) {
                if (typeof parsed.keys.skills[i] === 'string' && parsed.keys.skills[i]) {
                  d.keys.skills[i] = parsed.keys.skills[i];
                }
              }
            }
          }
        }
      } else {
        // 兼容旧版演出速度键
        var oldRate = Number(window.localStorage.getItem('regicide_fx_rate'));
        if (oldRate === 1 || oldRate === 2 || oldRate === 4) d.fxRate = oldRate;
      }
    } catch (e) {}
    return d;
  }

  var state = load();

  function save() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        window.localStorage.setItem('regicide_fx_rate', String(state.fxRate));
      }
    } catch (e) {}
  }

  function applyToRuntime() {
    if (typeof Sound !== 'undefined' && Sound) {
      if (typeof Sound.setBgmVolume === 'function') Sound.setBgmVolume(state.bgmVol / 100);
      if (typeof Sound.setSfxVolume === 'function') Sound.setSfxVolume(state.sfxVol / 100);
      if (typeof Sound.setVoiceVolume === 'function') Sound.setVoiceVolume(state.voiceVol / 100);
      if (typeof Sound.setBgm === 'function') Sound.setBgm(!state.bgmMuted);
      if (typeof Sound.setSfx === 'function') Sound.setSfx(!state.sfxMuted);
      if (typeof Sound.setVoice === 'function') Sound.setVoice(!state.voiceMuted);
    }
    if (typeof FX !== 'undefined' && FX && typeof FX.setRate === 'function') {
      FX.setRate(state.fxRate);
    }
    syncTopbarButtons();
  }

  function syncTopbarButtons() {
    if (!HAS_DOM) return;
    var bb = document.getElementById('btnBgm');
    if (bb) bb.classList.toggle('off', state.bgmMuted || state.bgmVol === 0);
    var bsx = document.getElementById('btnSfx');
    if (bsx) bsx.classList.toggle('off', state.sfxMuted || state.sfxVol === 0);
    var bfx = document.getElementById('btnFx');
    if (bfx) bfx.textContent = '演 ×' + state.fxRate;
  }

  function formatKeyCode(code) {
    if (!code) return '未绑定';
    if (code === 'Space') return 'Space';
    if (code === 'Enter' || code === 'NumpadEnter') return 'Enter';
    if (code === 'Escape') return 'Esc';
    if (code === 'Tab') return 'Tab';
    if (code === 'Backspace') return 'Backspace';
    if (code === 'ArrowUp') return '↑';
    if (code === 'ArrowDown') return '↓';
    if (code === 'ArrowLeft') return '←';
    if (code === 'ArrowRight') return '→';
    if (code === 'Backquote') return '`';
    if (code === 'Minus') return '-';
    if (code === 'Equal') return '=';
    if (code === 'BracketLeft') return '[';
    if (code === 'BracketRight') return ']';
    if (code === 'Semicolon') return ';';
    if (code === 'Quote') return "'";
    if (code === 'Comma') return ',';
    if (code === 'Period') return '.';
    if (code === 'Slash') return '/';
    if (code.indexOf('Key') === 0) return code.slice(3);
    if (code.indexOf('Digit') === 0) return code.slice(5);
    if (code.indexOf('Numpad') === 0) return 'Num ' + code.slice(6);
    return code;
  }

  function eventCode(e) {
    if (!e) return '';
    if (e.code) return e.code;
    // 兼容极少数不提供 e.code 的合成事件
    var k = e.key || '';
    if (k === ' ') return 'Space';
    if (k === 'Enter') return 'Enter';
    if (k === 'Escape') return 'Escape';
    if (/^[a-zA-Z]$/.test(k)) return 'Key' + k.toUpperCase();
    if (/^[0-9]$/.test(k)) return 'Digit' + k;
    return k;
  }

  function matches(e, action) {
    var code = eventCode(e);
    if (!code) return false;
    var bound = state.keys[action];
    if (!bound) return false;
    if (bound === 'Enter' && code === 'NumpadEnter') return true;
    return code === bound;
  }

  function matchSkillIndex(e) {
    var code = eventCode(e);
    if (!code) return -1;
    var arr = state.keys.skills || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === code) return i;
    }
    return -1;
  }

  function findConflict(code, ignoreTarget) {
    var actions = ['play', 'hit', 'pass', 'cancel', 'settings'];
    for (var i = 0; i < actions.length; i++) {
      var a = actions[i];
      if (ignoreTarget === a) continue;
      if (state.keys[a] === code) return { target: a, label: KEY_LABELS[a] };
    }
    for (var s = 0; s < 9; s++) {
      var tk = 'skill_' + s;
      if (ignoreTarget === tk) continue;
      if (state.keys.skills[s] === code) return { target: tk, label: '主动技能 ' + (s + 1) };
    }
    return null;
  }

  function setKey(target, code) {
    if (!code) return { ok: false, reason: '无效按键' };
    // 允许 play 与 hit 共用同一键位（不同阶段互不冲突），其余键位自动互换避免冲突
    var conflict = findConflict(code, target);
    var swapped = null;
    if (conflict) {
      var allowSame = (target === 'play' && conflict.target === 'hit') ||
                      (target === 'hit' && conflict.target === 'play');
      if (!allowSame) {
        // 把旧键位换给冲突项
        var prev = getKey(target);
        if (conflict.target.indexOf('skill_') === 0) {
          var ci = Number(conflict.target.slice(6));
          state.keys.skills[ci] = prev;
        } else {
          state.keys[conflict.target] = prev;
        }
        swapped = conflict.label;
      }
    }
    if (target.indexOf('skill_') === 0) {
      var idx = Number(target.slice(6));
      if (idx >= 0 && idx < 9) state.keys.skills[idx] = code;
    } else if (KEY_LABELS[target]) {
      state.keys[target] = code;
    }
    save();
    return { ok: true, swapped: swapped };
  }

  function getKey(target) {
    if (target.indexOf('skill_') === 0) {
      var idx = Number(target.slice(6));
      return state.keys.skills[idx] || '';
    }
    return state.keys[target] || '';
  }

  function resetKeys() {
    state.keys = {
      play: DEFAULT_KEYS.play,
      hit: DEFAULT_KEYS.hit,
      pass: DEFAULT_KEYS.pass,
      cancel: DEFAULT_KEYS.cancel,
      settings: DEFAULT_KEYS.settings,
      skills: DEFAULT_KEYS.skills.slice()
    };
    save();
  }

  function resetAll() {
    state = defaultData();
    save();
    applyToRuntime();
  }

  function setBgmVol(v) {
    state.bgmVol = clampVol(v, state.bgmVol);
    if (state.bgmVol > 0 && state.bgmMuted) state.bgmMuted = false;
    save();
    applyToRuntime();
  }
  function setBgmMuted(v) {
    state.bgmMuted = !!v;
    save();
    applyToRuntime();
  }
  function setSfxVol(v) {
    state.sfxVol = clampVol(v, state.sfxVol);
    if (state.sfxVol > 0 && state.sfxMuted) state.sfxMuted = false;
    save();
    applyToRuntime();
  }
  function setSfxMuted(v) {
    state.sfxMuted = !!v;
    save();
    applyToRuntime();
  }
  function setVoiceVol(v) {
    state.voiceVol = clampVol(v, state.voiceVol);
    if (state.voiceVol > 0 && state.voiceMuted) state.voiceMuted = false;
    save();
    applyToRuntime();
  }
  function setVoiceMuted(v) {
    state.voiceMuted = !!v;
    save();
    applyToRuntime();
  }
  function setFxRate(v) {
    state.fxRate = (v === 2 || v === 4) ? v : 1;
    save();
    applyToRuntime();
  }

  return {
    get: function () { return state; },
    KEY_LABELS: KEY_LABELS,
    DEFAULT_KEYS: DEFAULT_KEYS,
    applyToRuntime: applyToRuntime,
    syncTopbarButtons: syncTopbarButtons,
    formatKeyCode: formatKeyCode,
    eventCode: eventCode,
    matches: matches,
    matchSkillIndex: matchSkillIndex,
    setKey: setKey,
    getKey: getKey,
    resetKeys: resetKeys,
    resetAll: resetAll,
    setBgmVol: setBgmVol,
    setBgmMuted: setBgmMuted,
    setSfxVol: setSfxVol,
    setSfxMuted: setSfxMuted,
    setVoiceVol: setVoiceVol,
    setVoiceMuted: setVoiceMuted,
    setFxRate: setFxRate
  };
})();
