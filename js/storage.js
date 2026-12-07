// js/storage.js — 难度定义、多槽存档（1 自动 + 5 手动）、CG/敌方图鉴解锁与成就预留
'use strict';

var DIFFICULTY_LIST = [
  {
    id: 'easy',
    name: '简单',
    en: 'MERCY',
    subtitle: '微光序曲',
    desc: '王城的暗影尚未彻底凝实。适合初入霍普大陆的旅人熟悉花色连招与感化节奏。',
    note: '当前先以标准平衡规则启程'
  },
  {
    id: 'normal',
    name: '普通',
    en: 'STANDARD',
    subtitle: '王城试炼',
    desc: '十二位君主各怀绝技，在残酷反击与手牌枯竭的夹缝中，用默契撬动王座。',
    note: '标准平衡体验'
  },
  {
    id: 'hard',
    name: '困难',
    en: 'CRUEL',
    subtitle: '绯月血战',
    desc: '铁血与暴虐笼罩王厅，每一次失误都将付出惨痛代价。',
    note: '独立强化曲线制作中 · 暂用标准规则'
  },
  {
    id: 'despair',
    name: '绝望',
    en: 'D E S P A I R',
    subtitle: '深渊凝视',
    desc: '王座之下的低语正在吞噬一切理智与秩序。若你执意踏入，切勿回头。',
    note: '独立深渊机制制作中 · 暂用标准规则',
    glitch: true
  }
];

function findDifficulty(id) {
  for (var i = 0; i < DIFFICULTY_LIST.length; i++) {
    if (DIFFICULTY_LIST[i].id === id) return DIFFICULTY_LIST[i];
  }
  return DIFFICULTY_LIST[1];
}

/* ============================ 多槽本地存档（1 自动 + 5 手动） ============================ */

var SaveManager = (function () {
  var STORAGE_KEY = 'regicide_saves_v1';
  var SLOTS = [
    { id: 'auto',  label: '自动存档', isAuto: true },
    { id: 'slot1', label: '存档槽 1', isAuto: false },
    { id: 'slot2', label: '存档槽 2', isAuto: false },
    { id: 'slot3', label: '存档槽 3', isAuto: false },
    { id: 'slot4', label: '存档槽 4', isAuto: false },
    { id: 'slot5', label: '存档槽 5', isAuto: false }
  ];

  function readMap() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return {};
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      var obj = JSON.parse(raw);
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) {
      return {};
    }
  }

  function writeMap(map) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
        return true;
      }
    } catch (e) {}
    return false;
  }

  function pad2(n) { return n < 10 ? ('0' + n) : String(n); }

  function formatTime(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function monarchLabelOf(g) {
    if (!g || !g.monarch) return '王座空悬';
    var m = g.monarch;
    if (m.isVoid) return '✶ 邪异之源' + (m.bossPhase === 2 ? ' · 二阶段' : '');
    var c = m.card;
    var s = SUITS[c.suit] || { sym: '' };
    var t = (MONARCH_TITLES[c.suit] || {})[c.rank] || '';
    return c.rank + s.sym + ' ' + t;
  }

  function serializeGame(g) {
    if (!g) return null;
    var copy = {};
    var keys = Object.keys(g);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === 'aiTimer' || k === 'aiThinking') continue;
      copy[k] = g[k];
    }
    copy.logRendered = 0;
    return JSON.parse(JSON.stringify(copy));
  }

  function buildMeta(slotId, g) {
    var hasAI = !!(g.players && g.players.some(function (p) { return p && p.ai; }));
    var ts = Date.now();
    return {
      slotId: slotId,
      savedAt: ts,
      timeText: formatTime(ts),
      difficulty: g.difficulty || 'normal',
      defeated: g.defeated || 0,
      monarchLabel: monarchLabelOf(g),
      monarchHp: g.monarch ? Math.max(0, g.monarch.hp) : 0,
      monarchMaxHp: g.monarch ? g.monarch.maxHp : 0,
      rounds: g.rounds || 1,
      numPlayers: g.numPlayers || (g.players ? g.players.length : 1),
      hasAI: hasAI,
      killCount: g.killCount || 0,
      tameCount: g.tameCount || 0,
      phase: g.phase || 'play'
    };
  }

  function saveSlot(slotId) {
    if (!HAS_DOM || !G) return { ok: false, msg: '当前没有进行中的对局' };
    if (G.phase === 'over') return { ok: false, msg: '已结束的对局无法存档' };
    var map = readMap();
    var data = serializeGame(G);
    if (!data) return { ok: false, msg: '存档序列化失败' };
    map[slotId] = {
      version: 1,
      meta: buildMeta(slotId, G),
      state: data
    };
    var saved = writeMap(map);
    return saved ? { ok: true, entry: map[slotId] } : { ok: false, msg: '浏览器本地存储不可用或空间已满' };
  }

  function autoSave() {
    if (!HAS_DOM || !G || G.phase === 'over') return false;
    return saveSlot('auto').ok;
  }

  function listSlots() {
    var map = readMap();
    return SLOTS.map(function (s) {
      var entry = map[s.id] || null;
      return {
        id: s.id,
        label: s.label,
        isAuto: s.isAuto,
        entry: entry
      };
    });
  }

  function latestSave() {
    var list = listSlots();
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var e = list[i].entry;
      if (!e || !e.meta) continue;
      if (!best || (e.meta.savedAt || 0) > (best.entry.meta.savedAt || 0)) {
        best = list[i];
      }
    }
    return best;
  }

  function hasAnySave() {
    return !!latestSave();
  }

  function deleteSlot(slotId) {
    var map = readMap();
    if (map[slotId]) {
      delete map[slotId];
      writeMap(map);
      return true;
    }
    return false;
  }

  function loadSlot(slotId) {
    var map = readMap();
    var entry = map[slotId];
    if (!entry || !entry.state) return { ok: false, msg: '该存档槽为空' };
    if (G && G.aiTimer) clearTimeout(G.aiTimer);

    var restored = JSON.parse(JSON.stringify(entry.state));
    restored.aiTimer = null;
    restored.aiThinking = false;
    restored.logRendered = 0;
    if (!restored.difficulty) restored.difficulty = 'normal';
    G = restored;

    if (HAS_DOM) {
      var logEl = document.getElementById('logList');
      if (logEl) logEl.innerHTML = '';
      var eb = document.getElementById('endBtn');
      if (eb) eb.style.display = 'none';
      if (document.body) {
        var isVoid = !!(G.monarch && G.monarch.isVoid);
        document.body.classList.toggle('void-mode', isVoid);
      }
    }

    // 恢复对应音乐档位
    var tier = 0;
    if (G.monarch) {
      if (G.monarch.isVoid) tier = 4;
      else if (G.monarch.finalKing || G.defeated >= TOTAL_MONARCHS - 1) tier = 3;
      else if (G.monarch.card && G.monarch.card.rank === 'K') tier = 2;
      else if (G.monarch.card && G.monarch.card.rank === 'Q') tier = 1;
    }
    if (typeof Sound !== 'undefined' && Sound) {
      Sound.setTier(tier);
      Sound.startBgm();
    }

    if (typeof TitleUI !== 'undefined' && TitleUI && typeof TitleUI.enterBattle === 'function') {
      TitleUI.enterBattle();
    }
    closePanel();
    render();

    if (G.upgradeChoice && G.upgradeOwner >= 0 && G.players[G.upgradeOwner] && !G.players[G.upgradeOwner].ai) {
      openUpgradePanel();
    } else {
      maybeScheduleAI(900);
    }
    return { ok: true };
  }

  return {
    SLOTS: SLOTS,
    listSlots: listSlots,
    saveSlot: saveSlot,
    autoSave: autoSave,
    loadSlot: loadSlot,
    deleteSlot: deleteSlot,
    hasAnySave: hasAnySave,
    latestSave: latestSave
  };
})();

/* ============================ CG 与敌方图鉴 ============================ */

var Gallery = (function () {
  var STORAGE_KEY = 'regicide_gallery_v1';

  var CG_ITEMS = [
    {
      id: 'story-1', category: 'story', title: '序章 · 四国并立',
      tag: 'PROLOGUE I', img: 'assets/story-1.jpg',
      caption: '霍普大陆上，曾并立着四个王国。四顶王冠，四座王座，四支守望边境的骑士团。',
      en: 'On the continent of Hope, four kingdoms once stood side by side.',
      hint: '观看或跳过开幕剧情后解锁'
    },
    {
      id: 'story-2', category: 'story', title: '序章 · 诡异之力',
      tag: 'PROLOGUE II', img: 'assets/story-2.jpg',
      caption: '不知从何时起，王座上的君主们相继获得了某种诡异的力量。他们变得残暴而强大，不再守护国民。',
      en: 'One by one, the rulers on those thrones gained a strange and terrible power.',
      hint: '观看或跳过开幕剧情后解锁'
    },
    {
      id: 'story-3', category: 'story', title: '序章 · 黑暗蔓延',
      tag: 'PROLOGUE III', img: 'assets/story-3.jpg',
      caption: '黑暗的力量在王城内蔓延。国王、王后、骑士，一个接一个，被同一种力量侵蚀。',
      en: 'King, queen, and knight — one after another, they were consumed by the same power.',
      hint: '观看或跳过开幕剧情后解锁'
    },
    {
      id: 'story-4', category: 'story', title: '序章 · 狼烟初燃',
      tag: 'PROLOGUE IV', img: 'assets/story-4.jpg',
      caption: '几个王国幸存的民众纷纷远离王城。他们放下隔阂、彼此联手，想要燃起反抗的狼烟。',
      en: 'Setting aside old divides, the survivors joined hands and lit the beacon of rebellion.',
      hint: '观看或跳过开幕剧情后解锁'
    },
    {
      id: 'story-5', category: 'story', title: '序章 · 黑暗同盟',
      tag: 'PROLOGUE V', img: 'assets/story-5.jpg',
      caption: '而君主们也已结成同盟——一切胆敢反抗的人，都将被无情斩杀。',
      en: 'And the rulers formed an alliance of their own. Anyone who dared resist would be cut down.',
      hint: '观看或跳过开幕剧情后解锁'
    },
    {
      id: 'story-6', category: 'story', title: '序章 · 迈入王城',
      tag: 'PROLOGUE VI', img: 'assets/story-6.jpg',
      caption: '能力各异的勇士们再次迈入王城，誓将黑暗君主们斩落王座——又或许是，唤醒？',
      en: 'Warriors entered the royal city once more, sworn to strike the dark rulers — or to wake them?',
      hint: '观看或跳过开幕剧情后解锁'
    },
    {
      id: 'end-happy', category: 'ending', title: '君民同心',
      tag: 'HAPPY END', img: 'assets/end-happy.jpg',
      caption: '勇士们竭力帮助黑暗君主们找回了理智，清醒的君主们也毅然加入了反抗的队伍。邪异之源倒下了。',
      en: 'Every fallen monarch awakened, and together they shattered the source of darkness.',
      hint: '以零击杀感化全部十二位君主，并击败王座之下的邪异之源'
    },
    {
      id: 'end-true', category: 'ending', title: '重归和平',
      tag: 'TRUE END', img: 'assets/end-true.jpg',
      caption: '你们杀死了不知悔改的家伙，也带回了能够劝回来的人。王城中的邪异之物散为飞灰，秩序终会回归。',
      en: 'The entity beneath the throne turned to ash. Order will return to Hope.',
      hint: '击杀数不超过 2 位时引出并击败终极 BOSS「邪异之源」'
    },
    {
      id: 'end-normal', category: 'ending', title: '混乱时代',
      tag: 'NORMAL END', img: 'assets/end-normal.jpg',
      caption: '你们终于推翻了黑暗统治，但众多人争抢王位，“黑暗君主”仍在不断出现，没有人知道原因。',
      en: 'The dark rulers fell, yet chaos claimed the thrones once more.',
      hint: '击败十二位君主，且击杀数介于 3 至 8 位之间'
    },
    {
      id: 'end-bad', category: 'ending', title: '弑君者',
      tag: 'BAD END', img: 'assets/end-bad.jpg',
      caption: '王冠掉在台阶上，血浸透了地毯。你们是“弑君者”，却成为了新的黑暗君主，等待下一批“弑君者”。',
      en: 'You slew the dark rulers, only to inherit the whispers of the throne.',
      hint: '以冷酷的杀戮推翻十二位君主（击杀数 ≥ 9）'
    },
    {
      id: 'end-fear', category: 'ending', title: '未知的恐惧',
      tag: 'BAD END', img: 'assets/end-fear.jpg',
      caption: '诡异的生物遮天蔽日，勇士们一个接一个倒下。霍普大陆的地图上，王城区域逐渐被涂黑。',
      en: 'No one knows how many fell inside the throne hall that night.',
      hint: '直面「邪异之源」并倒在其无尽的反击之下'
    }
  ];

  var ENEMY_ITEMS = (function () {
    var list = [];
    var ranks = [
      { rank: 'J', group: 'J', groupName: '骑士团 · JACK', hp: 20, atk: 10 },
      { rank: 'Q', group: 'Q', groupName: '王后殿 · QUEEN', hp: 30, atk: 15 },
      { rank: 'K', group: 'K', groupName: '王座厅 · KING', hp: 40, atk: 20 }
    ];
    var suits = ['S', 'H', 'D', 'C'];
    ranks.forEach(function (rk) {
      suits.forEach(function (st) {
        var sObj = SUITS[st];
        list.push({
          id: st + rk.rank,
          group: rk.group,
          groupName: rk.groupName,
          suit: st,
          rank: rk.rank,
          name: (MONARCH_TITLES[st] || {})[rk.rank] || (rk.rank + sObj.sym),
          img: 'assets/boss-' + st + rk.rank + '.jpg',
          hp: rk.hp,
          atk: rk.atk,
          immune: '免疫 ' + sObj.sym + ' ' + sObj.name + '技能（' + sObj.desc + '）',
          flavor: MONARCH_FLAVOR[st] || '',
          mechanics: '第 9 位起血量递增；最终国王获得生命 ×1.2、反击 ×1.5 加成。伤害恰好归零可将其感化收为战利品。'
        });
      });
    });
    list.push({
      id: 'V0',
      group: 'V',
      groupName: '深渊终焉 · VOID',
      suit: 'V',
      rank: '✶',
      name: '邪异之源 · 初现',
      img: 'assets/boss-V0.jpg',
      hp: 100,
      atk: 25,
      immune: '免疫所有花色效果 · 受伤减半',
      flavor: MONARCH_FLAVOR.V,
      mechanics: '击杀 ≤ 2 位君主时于第 12 位倒下后苏醒。每 2 回合吞噬全部护盾并令反击 +5；两张小丑牌可逐层剥除其外壳。'
    });
    list.push({
      id: 'V1',
      group: 'V',
      groupName: '深渊终焉 · VOID',
      suit: 'V',
      rank: '✶',
      name: '邪异之源 · 暴怒觉醒',
      img: 'assets/boss-V1.jpg',
      hp: 100,
      atk: 35,
      immune: '花色全免疫重塑 · 减伤破裂',
      flavor: '双层外壳尽碎之时，王座之下的深渊彻底睁开了眼睛。',
      mechanics: '两层护壳被撕碎或生命跌入阈值后进入暴怒二阶段：每回合都会吞盾并令反击 +5，花色效果被压制一半（梅花 ×1.5）。'
    });
    return list;
  })();

  function load() {
    var base = { cg: {}, enemies: {} };
    try {
      if (typeof window === 'undefined' || !window.localStorage) return base;
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          base.cg = (p.cg && typeof p.cg === 'object') ? p.cg : {};
          base.enemies = (p.enemies && typeof p.enemies === 'object') ? p.enemies : {};
        }
      }
      // 兼容此前已看过开幕剧情的玩家
      if (window.localStorage.getItem('regicide_intro_seen') === '1') {
        for (var i = 1; i <= 6; i++) base.cg['story-' + i] = true;
      }
    } catch (e) {}
    return base;
  }

  var state = load();

  function save() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (e) {}
  }

  function unlockCG(id) {
    if (!HAS_DOM || !id) return;
    if (!state.cg[id]) {
      state.cg[id] = true;
      save();
    }
  }

  function unlockStoryAll() {
    if (!HAS_DOM) return;
    var changed = false;
    for (var i = 1; i <= 6; i++) {
      var k = 'story-' + i;
      if (!state.cg[k]) { state.cg[k] = true; changed = true; }
    }
    if (changed) save();
  }

  function unlockEnding(type) {
    if (!HAS_DOM || !type) return;
    unlockCG('end-' + type);
  }

  function recordEnemySeen(id) {
    if (!HAS_DOM || !id) return;
    var rec = state.enemies[id];
    if (!rec) {
      state.enemies[id] = { seen: true, kills: 0, tames: 0 };
      save();
    } else if (!rec.seen) {
      rec.seen = true;
      save();
    }
  }

  function recordEnemyDefeat(id, tamed) {
    if (!HAS_DOM || !id) return;
    var rec = state.enemies[id] || { seen: true, kills: 0, tames: 0 };
    rec.seen = true;
    if (tamed) rec.tames = (rec.tames || 0) + 1;
    else rec.kills = (rec.kills || 0) + 1;
    state.enemies[id] = rec;
    save();
  }

  function isCGUnlocked(id) { return !!state.cg[id]; }
  function enemyRecord(id) { return state.enemies[id] || { seen: false, kills: 0, tames: 0 }; }

  function cgProgress() {
    var n = 0;
    for (var i = 0; i < CG_ITEMS.length; i++) if (state.cg[CG_ITEMS[i].id]) n++;
    return { unlocked: n, total: CG_ITEMS.length };
  }

  function enemyProgress() {
    var n = 0;
    for (var i = 0; i < ENEMY_ITEMS.length; i++) {
      if (state.enemies[ENEMY_ITEMS[i].id] && state.enemies[ENEMY_ITEMS[i].id].seen) n++;
    }
    return { unlocked: n, total: ENEMY_ITEMS.length };
  }

  return {
    CG_ITEMS: CG_ITEMS,
    ENEMY_ITEMS: ENEMY_ITEMS,
    unlockCG: unlockCG,
    unlockStoryAll: unlockStoryAll,
    unlockEnding: unlockEnding,
    recordEnemySeen: recordEnemySeen,
    recordEnemyDefeat: recordEnemyDefeat,
    isCGUnlocked: isCGUnlocked,
    enemyRecord: enemyRecord,
    cgProgress: cgProgress,
    enemyProgress: enemyProgress
  };
})();

/* ============================ 成就系统预留接口 ============================ */

var Achievements = (function () {
  var PREVIEW_LIST = [
    { id: 'pure_mercy', title: '慈悲唤醒者', desc: '全感化通关，令十二位君主悉数重拾理智。' },
    { id: 'crimson_crown', title: '绯红弑君者', desc: '踏碎旧王的王冠，步入「弑君者」结局。' },
    { id: 'abyss_slayer', title: '凝视深渊之人', desc: '击败王座之下的终极 BOSS「邪异之源」。' },
    { id: 'despair_clear', title: '绝望中的微光', desc: '在「绝望」难度下通关整座王城。' }
  ];
  return {
    ready: false,
    PREVIEW_LIST: PREVIEW_LIST
  };
})();
