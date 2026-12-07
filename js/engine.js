// js/engine.js — 核心状态机、发牌、君主/邪异机制、出牌与反击结算、升级与结局
'use strict';

/* ============================ 工具 ============================ */

function $(sel) { return document.querySelector(sel); }

function shuffle(arr) {
  for (var i = arr.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

function makeCard(suit, rank, value, type, idx) {
  return {
    id: type + '-' + (suit || 'X') + '-' + rank + '-' + (idx || 0),
    suit: suit, rank: rank, value: value, type: type,
    seen: false
  };
}

function cardLabel(c) {
  if (c.type === 'joker') return '小丑';
  if (c.type === 'void') return '邪异之源';
  return c.rank + SUITS[c.suit].sym;
}

/* ============================ 状态 ============================ */

var G = null;

function createGame(numPlayers, aiIndex, difficulty) {
  if (typeof aiIndex !== 'number') aiIndex = -1;
  var diff = difficulty || 'normal';
  var humanCount = numPlayers - (aiIndex >= 0 ? 1 : 0);
  var players = [];
  for (var i = 0; i < numPlayers; i++) {
    var isAI = (i === aiIndex);
    var pname;
    if (isAI) pname = '鱼宝';
    else if (humanCount <= 1) pname = '你';
    else pname = '玩家 ' + (i + 1);
    players.push({
      index: i,
      name: pname,
      ai: isAI,
      hand: [],
      limit: HAND_LIMITS[numPlayers],
      halfDmg: false,
      medicCd: 0,
      drunkCd: 0,
      limitBonus: 0,     // 扩建：额外手牌上限
      silentTokens: 0,   // 一鸣惊人：不鸣则已
      necroStacks: 0,    // 死灵术士：本场战斗累积
      necroDrewTurn: -1, // 死灵术士：本回合第一次红桃
      nextPlayMult: 1,   // 豪赌之王：下一手倍率
      giveupCd: 0,
      cheatCd: 0,
      starCd: 0,
      gamblerCd: 0,
      skillCd: {},       // SSR 冷却（按技能 id）
      starCharge: 0,     // 星爆蓄力：还剩几回合不能出牌
      chainBuff: false,  // 连斩：本回合任意张、全花色、×2
      diceSides: 6,      // 命运左轮 / 千术师会改
      tideTurns: 0,      // 潮涌潮枯剩余回合
      tidePlayed: 0,
      turnDmgMult: 1,    // 本回合伤害倍率（左轮 / 抽卡）
      extraPlays: 0,     // 本回合额外出牌次数
      handBoost: 0,      // 队友手牌点数加成
      upgrades: [],      // 自己的强化：只有自己生效、只有自己能按
      tamedCount: 0      // 王者风范：自己感化的君主数
    });
  }

  var tavern = [];
  ['S', 'H', 'D', 'C'].forEach(function (s) {
    for (var r = 2; r <= 10; r++) tavern.push(makeCard(s, String(r), r, 'warrior'));
    tavern.push(makeCard(s, 'A', 1, 'ace'));
  });
  var jk = JOKER_COUNT[numPlayers];
  for (var k = 0; k < jk; k++) tavern.push(makeCard(null, 'Joker', 0, 'joker', k));

  var castle = [];
  ['K', 'Q', 'J'].forEach(function (rank) {
    var group = ['S', 'H', 'D', 'C'].map(function (s) {
      return makeCard(s, rank, MONARCH_INFO[rank].value, 'monarch');
    });
    shuffle(group).forEach(function (c) { castle.push(c); });
  });

  shuffle(tavern);

  return {
    difficulty: diff,
    numPlayers: numPlayers,
    players: players,
    turn: 0,                // 固定由玩家 1（你）先手
    castle: castle,
    tavern: tavern,
    discard: [],
    playArea: [],
    monarch: null,
    phase: 'play',          // play | resolve | damage | over
    selected: {},
    upgradeTaken: {},
    upgradeChoice: null,
    upgradeStage: -1,
    upgradeOwner: -1,
    upgradeRarity: 'N',
    upgradeQueue: [],
    voidSpawned: false,
    doomPlayer: -1,
    doomPlays: 0,
    doomCover: 0,
    attacksThisTurn: 0,
    drunkActive: false,
    drunkCd: 0,
    drunkPlayer: -1,
    passedThisTurn: false,
    gambleIgnore: false,
    petUsed: {},
    chargePile: [],
    chargeOwner: -1,
    twActivator: -1,
    twOrder: [],
    twPicks: [],
    twPos: 0,
    twWho: -1,
    doomTurns: 0,
    doomSaved: false,
    lastPlayColor: null,
    skillUse: {},
    killCount: 0,
    tameCount: 0,
    voidTriggered: false,
    voidDefeated: false,
    ending: null,
    shield: 0,
    need: 0,
    defeated: 0,
    rounds: 1,
    endShown: false,
    overWin: false,
    log: [],
    logRendered: 0
  };
}

function startGame(numPlayers, aiIndex, difficulty) {
  if (G && G.aiTimer) { clearTimeout(G.aiTimer); }
  if (HAS_DOM && document.body) {
    document.body.classList.remove('void-mode');
    var vf = document.getElementById('voidFlash');
    if (vf) vf.classList.remove('on');
    var eb = document.getElementById('endBtn');
    if (eb) eb.style.display = 'none';
  }
  G = createGame(numPlayers, aiIndex, difficulty);
  G.aiTimer = null;
  G.aiThinking = false;
  G.players.forEach(function (p) {
    for (var i = 0; i < p.limit; i++) {
      if (!G.tavern.length) break;
      p.hand.push(G.tavern.pop());
    }
  });
  if (HAS_DOM) {
    var ll = $('#logList');
    if (ll) ll.innerHTML = '';
    if (typeof TitleUI !== 'undefined' && TitleUI && typeof TitleUI.enterBattle === 'function') {
      TitleUI.enterBattle();
    }
  }
  addLog('<b class="hl">' + G.players[G.turn].name + '</b> 先手。城堡里还有 12 位君主。', 'turn');
  spawnMonarch();
  G.phase = 'play';
  Sound.startBgm();
  render();
  if (HAS_DOM && typeof SaveManager !== 'undefined') SaveManager.autoSave();
  maybeScheduleAI(900);
}

function monsterHp(base, index) {
  // 从第 9 位起，每位君主比上一位基础血量多 10%
  var scale = index >= 9 ? 1 + 0.1 * (index - 8) : 1;
  return Math.round(base * scale);
}

function spawnMonarch() {
  var card = G.castle.pop();
  var info = MONARCH_INFO[card.rank];
  var s = SUITS[card.suit];
  var idx = G.defeated + 1;
  var hp = monsterHp(info.hp, idx);
  // 死灵术士：换君王时清空本场累积
  G.players.forEach(function (pl) { pl.necroStacks = 0; pl.necroDrewTurn = -1; });
  G.monarch = {
    card: card,
    hp: hp,
    maxHp: hp,
    atk: info.atk,
    immune: true,
    talked: false,
    index: idx
  };
  G.shield = 0;

  var lvl = card.rank === 'J' ? 0 : (card.rank === 'Q' ? 1 : 2);
  var isFinal = G.defeated >= TOTAL_MONARCHS - 1;
  if (isFinal) lvl = 3;

  // 最后一位 K：最后君主的加成
  if (isFinal) {
    G.monarch.hp = Math.round(G.monarch.hp * 1.2);
    G.monarch.maxHp = G.monarch.hp;
    G.monarch.atk = Math.round(G.monarch.atk * 1.5);
    G.monarch.finalKing = true;
  }
  Sound.setTier(lvl);

  addLog('<b class="hl">第 ' + idx + ' 位 · ' + card.rank + s.sym + ' ' + (MONARCH_TITLES[card.suit] || {})[card.rank] + '</b> 登上王座 —— ' +
    G.monarch.hp + ' 生命 / ' + G.monarch.atk + ' 反击，免疫 ' + s.sym + ' 技能。', 'warn');
  if (isFinal) addLog('最后君主：反击 ×1.5、生命 ×1.2 —— 王座在震。', 'big');
  if (idx >= 9) addLog('第 9 位起，君主的生命都在往上堆。', 'dim');
  addLog(MONARCH_FLAVOR[card.suit] || '', 'dim');
  if (isFinal) addLog('最后一位国王。乐声都变了调。', 'big');
  if (typeof Gallery !== 'undefined') Gallery.recordEnemySeen(card.suit + card.rank);
  Sound.play('boss');
}

// 邪异之源登场：整个王座厅的天都塌下来
function voidArrive() {
  if (!HAS_DOM) return;
  var body = document.body;
  body.classList.add('void-mode');
  var fl = document.getElementById('voidFlash');
  if (fl) { fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); }
  var el = document.querySelector('.main');
  if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
}

// 第 12 位倒下之后登场的终极 BOSS
function spawnVoidMonarch() {
  G.voidSpawned = true;
  G.monarch = {
    card: { id: 'void', suit: 'V', rank: '0', value: 0, type: 'void' },
    hp: 100,
    maxHp: 100,
    atk: 25,
    immune: true,
    talked: true,
    isVoid: true,
    bossPhase: 1,
    name: '邪异之源',
    suitImmuneOff: false,   // 效果 1：免疫所有花色（第一张小丑破）
    dmgHalfOff: false,      // 效果 2：受伤减半（第二张小丑破）
    voidJokers: 0,
    voidTick: 0,
    index: 13
  };
  G.shield = 0;
  Sound.setTier(4);
  addLog('<b class="hl">终焉 · 邪异之源</b> 从王座底下站了起来 —— 它的影子盖住了整座城堡。', 'big');
  addLog('100 生命 / 25 反击。<b>免疫所有花色效果，受到的伤害减半</b>；每 2 回合（所有人各行动 2 次）吞掉护盾、反击 +5。', 'warn');
  addLog('两张小丑牌能各撕掉它一层壳 —— 壳都撕掉，它会直接暴怒。', 'dim');
  voidArrive();
  if (typeof Gallery !== 'undefined') Gallery.recordEnemySeen('V0');
  Sound.play('void');
}

// 小丑：先破「花色免疫」，再破「伤害减半」；两层都破 → 直接进二阶段
function voidJoker() {
  var m = G.monarch;
  m.voidJokers = (m.voidJokers || 0) + 1;
  if (!m.suitImmuneOff) {
    m.suitImmuneOff = true;
    addLog('小丑牌撕开了第一层 —— 它不再免疫花色效果。', 'good');
  } else if (!m.dmgHalfOff) {
    m.dmgHalfOff = true;
    addLog('第二张小丑牌撕开了第二层 —— 它不再把伤害减半。', 'good');
  } else {
    addLog('小丑牌抖了个空响，它身上已经没有壳可撕了。', 'dim');
  }
  if (m.suitImmuneOff && m.dmgHalfOff && m.bossPhase === 1) {
    voidPhase2('joker');
  }
}

// 二阶段：立刻复活、回满血、改名、加速
function voidPhase2(from) {
  var m = G.monarch;
  if (!m || !m.isVoid || m.bossPhase === 2) return;
  m.bossPhase = 2;
  m.hp = m.maxHp;
  m.name = '暴怒 · 邪异之源';
  m.voidTick = 0;
  if (typeof Gallery !== 'undefined') Gallery.recordEnemySeen('V1');
  if (from === 'joker') {
    addLog('两层壳都被撕掉了 —— <b class="hl">暴怒 · 邪异之源</b> 从灰里站了起来，血回满了。', 'big');
  } else {
    addLog('<b class="hl">它倒下了 —— 可王座底下的东西还在动。</b>邪异之源重新站了起来：<b>暴怒 · 邪异之源</b>，血回满了。', 'big');
  }
  addLog('二阶段：<b>每回合</b>（所有人各行动 1 次）吞掉护盾、反击 +5。', 'warn');
  if (HAS_DOM) {
    var el = document.querySelector('.main');
    if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  }
  Sound.play('void');
}

// 每 2 回合（所有人各行动 2 次）/ 二阶段每回合（各行动 1 次）的吞盾 + 反击 +5
function voidTick() {
  var m = G.monarch;
  if (!m || !m.isVoid) return;
  var every = m.bossPhase === 2 ? G.numPlayers : G.numPlayers * 2;
  m.voidTick = (m.voidTick || 0) + 1;
  if (m.voidTick <= every) return;
  m.voidTick = 1;
  if (G.shield > 0) {
    addLog('<b>邪异之源</b>：' + G.shield + ' 点护盾被一口吞掉了。', 'bad');
    G.shield = 0;
  } else {
    addLog('<b>邪异之源</b>：护盾本来就空着，它没吃着。', 'dim');
  }
  m.atk += 5;
  addLog('<b>邪异之源</b>：反击 +5（现在 ' + m.atk + '）。', 'bad');
}

/* ============================ 选择与校验 ============================ */

function getSelectedCards() {
  if (!G) return [];
  var owner = G.phase === 'theworld' ? G.twWho : G.turn;
  var hand = G.players[owner].hand;
  var out = [];
  for (var i = 0; i < hand.length; i++) {
    if (G.selected[hand[i].id]) out.push(hand[i]);
  }
  return out;
}

function rankOrder(c) {
  if (!c) return 0;
  if (c.rank === 'J') return 11;
  if (c.rank === 'Q') return 12;
  if (c.rank === 'K') return 13;
  var n = parseInt(c.rank, 10);
  return isNaN(n) ? 0 : n;
}

// 武术家：3 张以上点数连续（J/Q/K 只与 J/Q/K 连续）
function martialInfo(cards) {
  if (!hasUpgrade('martial')) return null;
  if (!cards || cards.length < 3) return null;
  if (cards.some(function (c) { return c.type === 'ace' || c.type === 'joker'; })) return null;
  var faces = cards.every(function (c) { return c.rank === 'J' || c.rank === 'Q' || c.rank === 'K'; });
  var nums = cards.every(function (c) { return /^\d+$/.test(c.rank); });
  if (!faces && !nums) return null;
  var orders = cards.map(rankOrder);
  var sorted = orders.slice().sort(function (a, b) { return a - b; });
  for (var i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) return null;
  }
  var sameSuit = cards.every(function (c) { return c.suit === cards[0].suit; });
  return { len: cards.length, straightFlush: sameSuit };
}

function validateSelection(cards) {
  if (!cards.length) return { ok: false, msg: '先选一张牌' };

  // 连斩：本回合可以一次打出任意张牌
  var cp = G.players[G.turn];
  if (cp && cp.chainBuff) return { ok: true };

  if (cards.some(function (c) { return c.type === 'joker'; })) {
    if (cards.length > 1) return { ok: false, msg: '小丑牌只能单独打出' };
    return { ok: true };
  }

  var aces = cards.filter(function (c) { return c.type === 'ace'; });

  if (aces.length) {
    if (cards.length === 1) return { ok: true };
    if (cards.length !== 2) return { ok: false, msg: '宠物牌只能单独打，或跟一张牌一起打' };
    var other = cards.filter(function (c) { return c.type !== 'ace'; })[0];
    if (!other) return { ok: false, msg: '两张宠物牌不能一起打' };
    return { ok: true };
  }

  if (cards.length === 1) return { ok: true };

  // 武术家：3 张以上的连顺
  if (martialInfo(cards)) return { ok: true };

  var rank = cards[0].rank;
  for (var i = 1; i < cards.length; i++) {
    if (cards[i].rank !== rank) return { ok: false, msg: '连招需要点数完全相同' };
  }
  var total = cards.reduce(function (s, c) { return s + c.value; }, 0);
  if (total > 10 && !hasUpgrade('brawler')) {
    return { ok: false, msg: '连招总值 ' + total + ' 超过 10 了（格斗家可以无视这个限制）' };
  }
  return { ok: true };
}

function previewInfo(cards) {
  if (cards.length === 1 && cards[0].type === 'joker') {
    return { joker: true, total: 0, damage: 0, active: [], brawler: false };
  }
  var total = 0;
  var active = [];
  var seen = {};
  cards.forEach(function (c) {
    var v = c.value;
    if (hasUpgrade('heavyblade') && c.suit === 'C' && c.type !== 'ace' && v <= 5) v = 5;
    total += v;
    if (c.suit && !seen[c.suit]) { seen[c.suit] = true; active.push(c.suit); }
  });
  if (hasUpgrade('necromancer') && G.players[G.turn]) total += Math.min(10, G.players[G.turn].necroStacks || 0);
  if (hasUpgrade('strong') && cards.length) total += 3;
  if (hasUpgrade('pushup') && cards.length) total += 1;
  var isRedPreview = cards.some(function (c) {
    return c.suit && SUITS[c.suit] && SUITS[c.suit].color === 'red';
  });
  if (hasUpgrade('assassin') && !isRedPreview) total = Math.ceil(total * 1.2);

  var prevRun = martialInfo(cards);
  if (prevRun && prevRun.straightFlush) active = ['S', 'H', 'D', 'C'];
  var voidImmuneAll = !!(G.monarch && G.monarch.isVoid && !G.monarch.suitImmuneOff);
  var immuneSuit = (G.monarch && !G.monarch.isVoid && G.monarch.immune) ? G.monarch.card.suit : null;
  if (hasUpgrade('onepunch') && cards.some(function (c) { return c.value >= 5; })) immuneSuit = null;
  active = voidImmuneAll ? [] : active.filter(function (s) { return s !== immuneSuit; });

  var dmg = Math.ceil(total * damageMult(active));
  // 四象共鸣
  if (hasUpgrade('fourelem')) {
    var psc = {};
    cards.forEach(function (c) { if (c.suit && SUITS[c.suit]) psc[c.suit] = 1; });
    var psn = Object.keys(psc).length;
    var psm = psn >= 4 ? 2 : (psn === 3 ? 1.5 : (psn === 2 ? 1.2 : 1));
    dmg = Math.ceil(dmg * psm);
  }
  if (prevRun) {
    var prm = prevRun.straightFlush ? 4 : (cards.length >= 5 ? 1.5 : (cards.length === 4 ? 1.2 : 1));
    dmg = Math.ceil(dmg * prm);
  }
  var cur = G.players[G.turn];
  if (cur && hasUpgrade('squat', cur)) dmg = Math.ceil(dmg * 1.1);
  if (cur && hasUpgrade('aircon', cur) && cards.length === 1) {
    dmg = Math.ceil(dmg * 1.2);
    if (cards[0].rank === 'K') dmg = Math.ceil(dmg * 1.5);
  }
  if (cur && hasUpgrade('onepunch', cur)) {
    dmg = Math.ceil(dmg * 3);
    if (cards.length === 1 && cards[0].rank === 'K') dmg = Math.ceil(dmg * 2);
  }
  if (cur && cur.halfDmg) dmg = Math.ceil(dmg * 0.5);
  var pIgnoreVoid = !!(cur && hasUpgrade('onepunch', cur) &&
    cards.some(function (c) { return c.value >= 5; }));
  if (G.monarch && G.monarch.isVoid && !pIgnoreVoid) dmg = Math.ceil(dmg * voidDmgFactor(active));

  return {
    joker: false,
    total: total,
    damage: dmg,
    doubled: active.indexOf('C') >= 0,
    active: active,
    brawler: hasUpgrade('brawler') && cards.length >= 2
  };
}

/* ============================ 结算 ============================ */

function addLog(text, kind) {
  if (!G) return;
  G.log.push({ text: text, kind: kind || '' });
}

function refillTavern() {
  // 基础规则：弃牌堆不会自己回到酒馆
  // 只有红桃 / 行医能把弃牌堆里的牌捞回去
  return false;
}

function healFromDiscard(count) {
  var n = Math.min(count, G.discard.length);
  if (n <= 0) {
    addLog('红桃：弃牌堆是空的，治疗了个寂寞。', 'dim');
    return;
  }
  var picked = [];
  for (var i = 0; i < n; i++) {
    var idx = Math.floor(Math.random() * G.discard.length);
    picked.push(G.discard.splice(idx, 1)[0]);
  }
  G.tavern = picked.concat(G.tavern);
  addLog('红桃：从弃牌堆捞回 <b>' + n + '</b> 张牌，塞到酒馆牌堆底。', 'good');
}

// 花色结算顺序：红桃（把牌送回酒馆）先于方片（从酒馆抽牌）
function sortSuitsForEffects(arr) {
  return (arr || []).slice().sort(function (a, b) {
    var pa = a === 'H' ? 0 : (a === 'D' ? 2 : 1);
    var pb = b === 'H' ? 0 : (b === 'D' ? 2 : 1);
    return pa - pb;
  });
}

function drawToAll(count) {
  var n = G.players.length;
  var left = count;
  var drew = 0;
  var perPlayer = {};
  if (n === 0) return;

  while (left > 0) {
    var progress = false;
    for (var k = 0; k < n && left > 0; k++) {
      var idx = (G.turn + k) % n;
      var p = G.players[idx];
      if (handCount(p) >= limitOf(p)) continue;
      if (!G.tavern.length) {
        if (!refillTavern()) { left = 0; break; }
      }
      p.hand.push(G.tavern.pop());
      left--; drew++; progress = true;
      perPlayer[idx] = (perPlayer[idx] || 0) + 1;
    }
    if (!progress) break;
  }
  if (drew === 0) addLog('方块：所有人都满手牌了，一张没摸。', 'dim');
  else addLog('方块：大家一共摸了 <b>' + drew + '</b> 张牌。', 'good');
  Object.keys(perPlayer).forEach(function (i) { FX.drawTo(Number(i), perPlayer[i]); });
}

function handCount(p) {
  // 驯兽师：宠物牌不占手牌上限；其他玩家照常算
  var n = 0;
  for (var i = 0; i < p.hand.length; i++) {
    if (p.hand[i].type === 'ace' && hasUpgrade('beastmaster', p)) continue;
    n++;
  }
  return n;
}

// 手牌上限 = 基础 + 扩建
function limitOf(p) {
  return (p.limit || 0) + (p.limitBonus || 0);
}

function removeFromHand(player, cards) {
  cards.forEach(function (c) {
    var i = player.hand.indexOf(c);
    if (i >= 0) player.hand.splice(i, 1);
  });
}

function voidScale(n) {
  // 邪异之源现在是「免疫所有花色」，破壳后花色效果按原值生效
  return n;
}

// 邪异之源：效果 2「受到的伤害减半」
function voidDmgFactor(activeSuits) {
  if (!G || !G.monarch || !G.monarch.isVoid) return 1;
  return G.monarch.dmgHalfOff ? 1 : 0.5;
}

function damageMult(activeSuits) {
  var mult = 1;
  var has = function (id) { return hasUpgrade(id); };

  var hasC = activeSuits.indexOf('C') >= 0;
  var hasH = activeSuits.indexOf('H') >= 0;
  var hasD = activeSuits.indexOf('D') >= 0;
  var hasS = activeSuits.indexOf('S') >= 0;

  if (hasC) mult *= has('heavyblade') ? 3 : 2;
  if (hasH && has('monk')) mult *= 2;
  if (hasD && has('friends')) mult *= 1.5;
  if (hasS && has('shielder')) mult *= 1.5;
  if (has('brute')) mult *= 1.5;
  if (G.drunkActive && G.turn === G.drunkPlayer) mult *= 3;
  if (G.doomTurns > 0 && G.turn === G.doomPlayer) {
    // 大灭：一回合三刀，倍率依次是 1 / 1.5 / 2
    mult *= [1, 1.5, 2][Math.min(G.doomPlays || 0, 2)];
  }

  return mult;
}

function calcDamage(cards, total, activeSuits) {
  var cur = G.players[G.turn];
  var dmg = total * damageMult(activeSuits);

  // 四象共鸣：按这一手的实花色数加成
  if (cur && hasUpgrade('fourelem', cur)) {
    var sc = {};
    cards.forEach(function (c) { if (c.suit && SUITS[c.suit]) sc[c.suit] = 1; });
    var sn = Object.keys(sc).length;
    var sm = sn >= 4 ? 2 : (sn === 3 ? 1.5 : (sn === 2 ? 1.2 : 1));
    if (sm > 1) {
      dmg *= sm;
      addLog('四象共鸣：' + sn + ' 种花色，伤害 ×' + sm + '。', 'good');
    }
  }

  if (hasUpgrade('brawler') && cards.length >= 2) {
    var roll = rollDice();
    var bm = roll === 1 ? 1.2 : (roll <= 3 ? 1.5 : (roll <= 5 ? 2.5 : 4));
    dmg *= bm;
    addLog('拳击手：🎲' + roll + '，伤害 ×' + bm + '。', 'good');
  }

  // 深蹲/长跑：伤害 ×1.1
  if (cur && hasUpgrade('squat', cur)) dmg *= 1.1;
  // 不开空调：只出 1 张时 ×1.2；若是 K 再 ×1.5
  if (cur && hasUpgrade('aircon', cur) && cards.length === 1) {
    dmg *= 1.2;
    if (cards[0].rank === 'K') dmg *= 1.5;
  }
  // 一拳超人：伤害 ×3；单张 K 再 ×2
  if (cur && hasUpgrade('onepunch', cur)) {
    dmg *= 3;
    if (cards.length === 1 && cards[0].rank === 'K') dmg *= 2;
    addLog('一拳超人：认真的一拳。', 'big');
  }

  dmg = Math.ceil(dmg);

  // 命运左轮 / 命运抽卡：本回合倍率
  if (cur && cur.turnDmgMult && cur.turnDmgMult !== 1) {
    dmg = Math.ceil(dmg * cur.turnDmgMult);
  }

  // 一鸣惊人：消耗自己的指示物
  if (cur && hasUpgrade('silentstrike', cur) && (cur.silentTokens || 0) > 0) {
    var st = cur.silentTokens;
    cur.silentTokens = 0;
    dmg = Math.ceil(dmg * (1 + st));
    addLog('一鸣惊人：消耗 ' + st + ' 个「不鸣则已」，伤害 ×' + (1 + st) + '。', 'good');
  }

  // 豪赌之王：下一手倍率
  if (cur && cur.nextPlayMult && cur.nextPlayMult !== 1) {
    var gm = cur.nextPlayMult;
    cur.nextPlayMult = 1;
    dmg = Math.ceil(dmg * gm);
    addLog('豪赌之王：赌注兑现，伤害 ×' + gm + '。', gm >= 6 ? 'good' : 'bad');
  }

  if (cur && cur.halfDmg) {
    dmg = Math.ceil(dmg * 0.5);
    cur.halfDmg = false;
    // 现在只有醉酒会留下「下一手减半」
    addLog('醉酒的后劲：这一手伤害减半。', 'dim');
  }
  var opIgnoreVoid = !!(cur && hasUpgrade('onepunch', cur) &&
    cards.some(function (c) { return c.value >= 5; }));
  if (G.monarch.isVoid && !opIgnoreVoid) dmg = Math.ceil(dmg * voidDmgFactor(activeSuits));

  return dmg;
}

function executePlay(cards) {
  var player = G.players[G.turn];
  var snaps = FX.capture(cards);
  removeFromHand(player, cards);
  G.selected = {};
  resolvePlay(cards);
  FX.playTo(snaps);
}

// 出牌结算本体：cards 已经不在手里了（呼魂直接从弃牌堆拿牌来打）
function resolvePlay(cards, opt) {
  opt = opt || {};
  var player = G.players[G.turn];

  // 驯兽师：每张宠物牌第一次打出后自己跑回手上
  var returned = [];
  if (hasUpgrade('beastmaster') && !opt.noPet) {
    cards.forEach(function (c) {
      if (c.type === 'ace' && !G.petUsed[c.id]) {
        G.petUsed[c.id] = true;
        player.hand.push(c);
        returned.push(c);
      }
    });
    if (returned.length) {
      addLog('驯兽师：' + returned.map(cardLabel).join(' + ') + ' 打完自己跑回了手上。', 'good');
    }
  }

  var isJoker = cards.length === 1 && cards[0].type === 'joker';

  if (isJoker) {
    G.playArea.push(cards[0]);
    if (G.monarch.isVoid) {
      voidJoker();
    } else if (G.monarch.immune) {
      G.monarch.immune = false;
      addLog('<b>' + player.name + '</b> 打出小丑牌 —— ' + G.monarch.card.rank +
        ' 的花色免疫失效了。', 'good');
    } else {
      addLog('小丑牌抖了个空响，君主早就没免疫了。', 'dim');
    }
    render();
    if (isAITurn()) {
      scheduleAI(function () { aiAct(); }, 780);
    }
    return;
  }

  cards.forEach(function (c) { if (returned.indexOf(c) < 0) G.playArea.push(c); });

  var total = 0;
  var suitSet = [];
  var seenSuit = {};
  cards.forEach(function (c) {
    var v = c.value;
    if (hasUpgrade('heavyblade') && c.suit === 'C' && c.type !== 'ace' && v <= 5) v = 5;
    total += v;
    if (c.suit && !seenSuit[c.suit]) { seenSuit[c.suit] = true; suitSet.push(c.suit); }
  });

  // 死灵术士：本场战斗每张红桃 +1 点，且每回合第一张红桃摸 1 张
  if (hasUpgrade('necromancer', player)) {
    var ns = Math.min(10, player.necroStacks || 0);
    if (ns > 0) {
      total += ns;
      addLog('死灵术士：本场已积 ' + ns + ' 层，点数 +' + ns + '。', 'good');
    }
    var heartsPlayed = cards.filter(function (c) { return c.suit === 'H'; });
    if (heartsPlayed.length) {
      if (player.necroDrewTurn !== G.rounds) {
        player.necroDrewTurn = G.rounds;
        if (handCount(player) < limitOf(player) && G.tavern.length) {
          player.hand.push(G.tavern.pop());
          FX.drawTo(G.turn, 1);
          addLog('死灵术士：本回合第一张红桃，摸了 1 张。', 'good');
        }
      }
      player.necroStacks = Math.min(10, (player.necroStacks || 0) + heartsPlayed.length);
    }
  }

  // 武术家：连顺 / 同花顺
  var runInfo = null;
  if (hasUpgrade('martial', player)) runInfo = martialInfo(cards);
  if (runInfo && runInfo.straightFlush) {
    suitSet = ['S', 'H', 'D', 'C'];
    addLog('武术家：同花顺！四种花色一起触发。', 'big');
  }
  // 连斩：全花色触发
  if (player.chainBuff) {
    suitSet = ['S', 'H', 'D', 'C'];
  }
  // 潮涌潮枯：所有牌都视作红桃/方片
  if (player.tideTurns > 0) {
    suitSet = ['H', 'D'];
  }
  // 队友的手牌加成（来自潮涌潮枯）
  if (player.handBoost) {
    total += player.handBoost;
    addLog('潮涌余波：手牌加成 +' + player.handBoost + ' 点。', 'dim');
  }

  // 花色结算顺序：红桃先把牌送回酒馆，方片再抽
  suitSet = sortSuitsForEffects(suitSet);

  // 有力：基础数值 +1
  if (hasUpgrade('strong') && cards.length) total += 3;
  if (hasUpgrade('pushup', player) && cards.length) total += 1;

  var isRedPlay = cards.some(function (c) {
    return c.suit && SUITS[c.suit] && SUITS[c.suit].color === 'red';
  });
  G.lastPlayColor = isRedPlay ? 'red' : 'black';

  // 暗杀者：黑牌攻击数值 ×1.2（花色效果按放大后的点数算）
  if (hasUpgrade('assassin') && !isRedPlay) {
    total = Math.ceil(total * 1.2);
    addLog('暗杀者：黑牌出手，数值 ×1.2。', 'good');
  }

  var voidImmuneAll = !!(G.monarch.isVoid && !G.monarch.suitImmuneOff);
  // 一拳超人：点数 ≥5 的牌无视花色免疫
  var immuneSuit = (!G.monarch.isVoid && G.monarch.immune) ? G.monarch.card.suit : null;
  if (hasUpgrade('onepunch', player) && cards.some(function (c) { return c.value >= 5; })) {
    immuneSuit = null;
  }

  addLog('<b>' + player.name + '</b> 打出 ' + cards.map(cardLabel).join(' + ') +
    '，总值 <b>' + total + '</b>。');
  Sound.play('card');

  G.lastPlayTotal = total;

  var activeSuits = [];
  var shieldGain = 0;

  if (voidImmuneAll) addLog('邪异之源：所有花色效果都被吞掉了。', 'bad');

  suitSet = sortSuitsForEffects(suitSet);
  suitSet.forEach(function (s) {
    if (voidImmuneAll) return;
    if (s === immuneSuit) {
      addLog(SUITS[s].sym + ' ' + SUITS[s].name + '技能被君主免疫。', 'bad');
      return;
    }
    activeSuits.push(s);
    FX.suit(s);
    var skill = SUITS[s].skill;

    if (skill === 'strike') {
      if (hasUpgrade('heavyblade')) addLog('重剑无锋：梅花伤害 ×3。', 'good');
      else addLog('梅花：本次伤害翻倍。', 'good');
      Sound.play('strike');
    } else if (skill === 'shield') {
      var sg = total;
      if (hasUpgrade('shielder')) sg *= 2;
      sg = voidScale(sg);
      shieldGain += sg;
      addLog('黑桃：护盾 +<b>' + sg + '</b>。', 'good');
      Sound.play('shield');
    } else if (skill === 'heal') {
      var hn = total;
      if (hasUpgrade('monk')) hn *= 2;
      hn = voidScale(hn);
      healFromDiscard(hn);
      Sound.play('heal');
    } else if (skill === 'draw') {
      var dn = total;
      if (hasUpgrade('friends')) dn *= 2;
      dn = voidScale(dn);
      drawToAll(dn);
      Sound.play('draw');
    }
  });

  G.shield += shieldGain;

  var dmg = calcDamage(cards, total, activeSuits);
  if (runInfo) {
    var rm = runInfo.straightFlush ? 4 : (cards.length >= 5 ? 1.5 : (cards.length === 4 ? 1.2 : 1));
    if (rm > 1) {
      dmg = Math.ceil(dmg * rm);
      addLog('武术家：' + (runInfo.straightFlush ? '同花顺' : cards.length + ' 张连顺') +
        '，伤害 ×' + rm + '。', 'good');
    }
  }
  if (opt.dmgBoost) {
    dmg = Math.ceil(dmg * opt.dmgBoost);
    addLog('死灵召唤：伤害 ×' + opt.dmgBoost + '。', 'good');
  }
  // 连斩：本回合任意张、全花色、×2
  if (player.chainBuff) {
    dmg = Math.ceil(dmg * 2);
    addLog('连斩：伤害 ×2。', 'good');
  }
  // 潮涌潮枯：出牌不造成伤害，全部转为抵御
  if (player.tideTurns > 0) {
    G.tideCover = (G.tideCover || 0) + total;
    player.tidePlayed = (player.tidePlayed || 0) + total;
    G.players.forEach(function (pl) {
      if (pl !== player) pl.handBoost = Math.floor(total * 0.7);
    });
    addLog('潮涌潮枯：这一手不造成伤害，' + total + ' 点全部转为抵御；队友手牌 +' + Math.floor(total * 0.7) + '。', 'good');
    dmg = 0;
  }
  // 左右互搏：第二刀 ×1.2（大灭期间由大灭自己的三连倍率接管）
  if (hasUpgrade('bloodthirst', player) && G.attacksThisTurn === 1 &&
      !(G.doomTurns > 0 && G.turn === G.doomPlayer)) {
    dmg = Math.ceil(dmg * 1.2);
    addLog('左右互搏：第二刀 ×1.2。', 'good');
  }

  if (dmg > 0) {
    G.monarch.hp -= dmg;
    FX.damage(dmg);
    addLog('对 ' + cardLabel(G.monarch.card) + ' 造成 <b class="dmg">' + dmg + '</b> 点伤害。', 'good');
    Sound.play('hit');
  } else {
    addLog('这一手化成了潮水，没有对王座造成伤害。', 'dim');
  }

  if (dmg > 0 && G.monarch.hp <= 0) {
    if (G.monarch.isVoid && G.monarch.bossPhase === 1) {
      voidPhase2('hp');
    } else {
      var exact = G.monarch.hp === 0;
      defeatMonarch(exact);
      render();
      if (maybeOfferUpgrade()) return;
      continueTurn();
      return;
    }
  }

  // 命运左轮：额外出牌
  if (player.extraPlays > 0) {
    player.extraPlays--;
    addLog('额外出牌：本回合还能再打 ' + (player.extraPlays + 1) + ' 次。', 'good');
    G.phase = 'play';
    G.selected = {};
    render();
    maybeScheduleAI(700);
    return;
  }

  G.phase = 'resolve';

  G.attacksThisTurn = (G.attacksThisTurn || 0) + 1;

  // 大灭：每回合三刀，前两刀不结算反击，打出去的牌攒成抵御
  if (G.doomTurns > 0 && G.turn === G.doomPlayer) {
    G.doomPlays = (G.doomPlays || 0) + 1;
    G.doomCover = (G.doomCover || 0) + total;
    if (G.doomPlays < 3) {
      addLog('大灭：第 ' + G.doomPlays + ' 刀 —— 还能再打 ' + (3 - G.doomPlays) + ' 次。', 'good');
      G.phase = 'play';
      G.selected = {};
      render();
      maybeScheduleAI(700);
      return;
    }
  } else if (hasUpgrade('bloodthirst') && G.attacksThisTurn < 2) {
    addLog('左右互搏：还能再补一刀。', 'good');
    G.phase = 'play';
    G.selected = {};
    render();
    maybeScheduleAI(760);
    return;
  }

  render();
  setTimeout(afterResolve, 320);
}

function afterResolve() {
  if (!G || G.phase !== 'resolve') return;
  startDamage();
}

function startDamage() {
  if (!G) return;
  if (G.phase !== 'resolve' && G.phase !== 'play') return;

  var m = G.monarch;
  if (!m) { endTurn(); return; }

  var mname = m.isVoid ? '邪异之源' : (m.card.rank + SUITS[m.card.suit].sym);

  // 暗杀者：黑牌出手不触发反击
  if (hasUpgrade('assassin') && G.lastPlayColor === 'black') {
    addLog('暗杀者：黑牌出手，它连反击的机会都没有。', 'good');
    endTurn();
    return;
  }

  var atk = m.atk;

  // 潮涌潮枯：持续期间受到的反击 ×1.5
  var sp = G.players[G.turn];
  if (sp && sp.tideTurns > 0) {
    atk = Math.ceil(atk * 1.5);
    addLog('潮涌潮枯：反击被潮水放大，×1.5。', 'bad');
  }

  // 一鸣惊人：让过的那一回合，反击减半并攒 1 个「不鸣则已」
  if (G.passedThisTurn && hasUpgrade('silentstrike', sp)) {
    atk = Math.ceil(atk / 2);
    sp.silentTokens = (sp.silentTokens || 0) + 1;
    addLog('一鸣惊人：这一击只吃一半，攒下 1 个「不鸣则已」。', 'good');
  }
  G.passedThisTurn = false;

  // 豪赌之王：≥6 的那次赌注，本回合直接无视反击（受虐狂覆盖）
  if (G.gambleIgnore && !hasUpgrade('masochist', sp)) {
    G.gambleIgnore = false;
    addLog('豪赌之王：赌赢了 —— 它这一回合根本碰不到你。', 'good');
    endTurn();
    return;
  }
  G.gambleIgnore = false;

  if (hasUpgrade('assassin') && G.lastPlayColor === 'red') {
    atk = Math.ceil(atk * 1.5);
    addLog('暗杀者：红牌暴露了行踪，它的反击 ×1.5。', 'bad');
  }

  if (hasUpgrade('tank')) {
    atk = Math.max(0, atk - 3);
  }

  // 深蹲/长跑：受到的反击 ×0.9
  if (hasUpgrade('squat', sp)) atk = Math.ceil(atk * 0.9);

  // 受虐狂：无视场上护盾
  var ignoreShield = hasUpgrade('masochist', sp);
  var shieldUsed = ignoreShield ? 0 : G.shield;
  if (ignoreShield && G.shield > 0) {
    addLog('受虐狂：护盾被它无视了。', 'dim');
  }
  var left = Math.max(0, atk - shieldUsed);

  // 潮涌潮枯：这一回合打出的牌全部转为抵御
  if (sp && G.tideCover) {
    var tc = Math.min(left, G.tideCover);
    left = Math.max(0, left - G.tideCover);
    G.tideCover = 0;
    addLog('潮涌潮枯：打出的牌化作 <b>' + tc + '</b> 点抵御。', 'good');
  }

  if (hasUpgrade('ironbody')) {
    left = Math.ceil(left * 0.5);
  }

  if (hasUpgrade('lucky')) {
    var lr = rollDice();
    if (lr > 3) {
      addLog('灵巧：🎲' + lr + ' —— 躲开了！这一下完全没吃到。', 'good');
      endTurn();
      return;
    }
    addLog('灵巧：🎲' + lr + '，没躲开。', 'dim');
  }

  // 大灭：这一回合打出去的牌合计起来顶反击
  if (G.doomTurns > 0 && G.turn === G.doomPlayer) {
    var cover = G.doomCover || 0;
    var remain = Math.max(0, left - cover);
    if (remain > 0) {
      if (!G.doomSaved) {
        G.doomSaved = true;
        G.doomTurns = 0;
        if (tryDust('大灭之后还是没挡住')) { endTurn(); return; }
        addLog('大灭：挡不住了 —— 效果提前结束，这一击它替你咽了，你活了下来。', 'big');
        endTurn();
        return;
      }
      if (tryDust('大灭之后还是没挡住')) { endTurn(); return; }
      lose('大灭之后挡不住这一击');
      return;
    }
    addLog('大灭：三刀合计 <b>' + cover + '</b> 点，把反击整个吞了。', 'good');
    endTurn();
    return;
  }

  var need = left;
  // 一拳超人：受到的反击固定 1 点，不计算护盾
  if (hasUpgrade('onepunch', sp)) {
    left = 1;
    addLog('一拳超人：这一下只擦破点皮。', 'good');
  }
  need = left;
  if (need <= 0) {
    addLog('护盾把 ' + mname + ' 的反击完全挡住了。', 'good');
    FX.counter(atk, true);
    endTurn();
    return;
  }

  G.phase = 'damage';
  G.need = need;
  G.selected = {};
  FX.counter(atk);
  Sound.play('counter');

  addLog(mname + ' 反击：攻击 <b>' + atk + '</b>' +
    (shieldUsed ? '，护盾吃掉 ' + shieldUsed : '') +
    ' —— 需要弃掉总值 ≥ <b>' + need + '</b> 的牌。', 'warn');
  Sound.play('hurt');

  if (HAS_DOM) {
    var el = document.querySelector('.main');
    if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    document.body.classList.add('hurt');
    setTimeout(function () { document.body.classList.remove('hurt'); }, 520);
  }

  render();
  if (isAITurn()) {
    G.aiThinking = true;
    scheduleAI(function () { G.aiThinking = false; aiTakeDamage(); }, 780);
  }
}

function doPass(byAI) {
  if (!G || G.phase !== 'play') return;
  if (!byAI && isAITurn()) return;
  addLog('<b>' + G.players[G.turn].name + '</b> 选择让过。', 'dim');
  G.passedThisTurn = true;
  G.lastPlayTotal = 0;
  G.phase = 'resolve';
  render();
  startDamage();
}

function doTakeHit(byAI) {
  if (!G || G.phase !== 'damage') return;
  if (!byAI && isAITurn()) return;
  var cards = getSelectedCards();
  var sum = cards.reduce(function (s, c) { return s + c.value; }, 0);
  var player = G.players[G.turn];
  if (player.handBoost) sum += player.handBoost;
  var maso = hasUpgrade('masochist', player);

  var maxAll = player.hand.reduce(function (s, c) { return s + c.value; }, 0);
  if (player.handBoost) maxAll += player.handBoost;
  if (maso) maxAll *= 2;
  if (maxAll < G.need) {
    if (tryDust('手牌挡不住这一击')) { endTurn(); return; }
    lose(G.players[G.turn].name + ' 手牌全打光也不够挡 ' + G.need + ' 点');
    return;
  }
  var eff = maso ? sum * 2 : sum;
  if (eff < G.need) { toast('还差 ' + (G.need - eff) + ' 点'); return; }

  var blockSnaps = FX.capture(cards);
  removeFromHand(player, cards);
  FX.discardTo(blockSnaps);
  FX.block(eff);
  if (hasUpgrade('chargefist')) {
    cards.forEach(function (c) { G.chargePile.push(c); });
    G.chargeOwner = G.turn;
    addLog('蓄意轰拳：挡下来的 ' + cards.length + ' 张牌没进弃牌堆，攒着（现在 ' +
      G.chargePile.length + ' 张）。', 'good');
  } else {
    cards.forEach(function (c) { G.discard.push(c); });
  }
  G.selected = {};
  addLog('<b>' + player.name + '</b> 弃掉 ' + cards.map(cardLabel).join(' + ') +
    '（共 ' + eff + ' 点' + (maso ? '，受虐狂 ×2' : '') + '），挡住了反击。', 'good');
  Sound.play('block');

  // 受虐狂：溢出部分砸回去，并摸 1 张
  if (maso && eff > G.need) {
    var over = eff - G.need;
    G.monarch.hp -= over;
    FX.damage(over);
    addLog('受虐狂：溢出的 <b class="dmg">' + over + '</b> 点砸了回去。', 'good');
    if (handCount(player) < limitOf(player) && G.tavern.length) {
      player.hand.push(G.tavern.pop());
      FX.drawTo(G.turn, 1);
      addLog('受虐狂：顺手摸了 1 张。', 'good');
    }
    if (G.monarch.hp <= 0) {
      if (G.monarch.isVoid && G.monarch.bossPhase === 1) {
        voidPhase2('hp');
      } else {
        var exactHit = G.monarch.hp === 0;
        defeatMonarch(exactHit);
        render();
        if (maybeOfferUpgrade()) return;
        continueTurn();
        return;
      }
    }
  }

  // 拾荒：弃 2 张以上挡反击，摸 1 张
  if (hasUpgrade('scavenge', player) && cards.length >= 2) {
    if (handCount(player) < limitOf(player) && G.tavern.length) {
      player.hand.push(G.tavern.pop());
      FX.drawTo(G.turn, 1);
      addLog('拾荒：摸了 1 张。', 'good');
    }
  }

  G.need = 0;
  G.phase = 'play';
  endTurn();
}

function defeatMonarch(exact) {
  var m = G.monarch;
  var s = SUITS[m.card.suit];
  var card = m.card;
  var isVoid = !!m.isVoid;
  FX.kill();

  if (isVoid) {
    addLog('<b class="hl">邪异之源</b> 被斩落 —— 它散成一场灰，王座厅终于安静了。', 'big');
    Sound.play('kill');
    if (typeof Gallery !== 'undefined') {
      Gallery.recordEnemyDefeat('V0', false);
      if (m.bossPhase === 2) Gallery.recordEnemyDefeat('V1', false);
    }
    if (HAS_DOM && document.body) document.body.classList.remove('void-mode');
    G.defeated = TOTAL_MONARCHS;
    G.voidDefeated = true;
    G.monarch = null;
    G.playArea.forEach(function (c) { G.discard.push(c); });
    G.playArea = [];
    return;
  }

  addLog('<b class="hl">' + card.rank + s.sym + ' ' + (MONARCH_TITLES[card.suit] || {})[card.rank] +
    '</b> 被斩落王座！', 'big');
  Sound.play('kill');

  var playedCards = G.playArea.slice();
  G.playArea.forEach(function (c) { G.discard.push(c); });
  G.playArea = [];
  G.defeated++;
  G.monarch = null;
  G.shield = 0;

  // 击杀奖励：所有玩家各摸 1 张（手牌满了就跳过）
  var drewAll = 0;
  G.players.forEach(function (p, pi) {
    if (handCount(p) >= limitOf(p)) return;
    if (!G.tavern.length) refillTavern();
    if (!G.tavern.length) return;
    p.hand.push(G.tavern.pop());
    drewAll++;
    FX.drawTo(pi, 1);
  });
  if (drewAll) addLog('击杀奖励：' + drewAll + ' 位玩家各摸了 1 张牌。', 'good');

  var killer = G.players[G.turn];
  // 仁慈：击杀那一手里含点数 ≤4 的牌，也算感化（只看牌面）
  var mercy = !!(hasUpgrade('mercy', killer) && playedCards.some(function (c) {
    return c.type !== 'ace' && c.type !== 'joker' && c.value <= 4;
  }));
  var greedy = hasUpgrade('kingstyle', killer);
  var tamed = !!(exact || mercy);
  if (tamed) G.tameCount++;
  else G.killCount++;
  if (typeof Gallery !== 'undefined') Gallery.recordEnemyDefeat(card.suit + card.rank, tamed);
  if (tamed && greedy) {
    killer.tamedCount = (killer.tamedCount || 0) + 1;
    // 每感化一位，已有的战利品也一起涨（拿到技能时补算过一次，之后逐只叠加）
    championCards().forEach(function (c) { c.value += 2; });
  }

  if (tamed) {
    card.type = 'champion';
    card.value = MONARCH_INFO[card.rank].value + (greedy ? 2 * (killer.tamedCount || 0) : 0);
    G.tavern.push(card);
    addLog(((exact ? '伤害刚刚好' : '仁慈：它放下了剑')) + ' —— ' + card.rank + s.sym +
      ' 被收进酒馆牌堆顶，之后摸到就能当 <b>' + card.value + '</b> 打出去。', 'good');
  } else {
    G.discard.push(card);
  }

  addLog('已击败 <b>' + G.defeated + '</b> / ' + TOTAL_MONARCHS + ' 位君主（击杀 ' +
    G.killCount + ' · 感化 ' + G.tameCount + '）。', 'dim');

  // 第 12 位倒下：决定隐不隐藏 BOSS
  if (G.defeated >= TOTAL_MONARCHS) {
    G.voidTriggered = G.killCount <= 2;
    if (G.voidTriggered) {
      addLog('十二位都倒下了 —— 王座底下还有东西在动。', 'warn');
    } else {
      addLog('王座厅安静下来 —— 你们没有再找到别的东西。', 'dim');
    }
  }
}

// 第 3 / 7 / 11 / 12 位君主倒下后：**每位玩家**各挑一份力量
function maybeOfferUpgrade() {
  var stage = UPGRADE_AT.indexOf(G.defeated);
  if (stage < 0) return false;
  // 不触发隐藏 BOSS 的局，SSR 这一档直接跳过
  if (stage === 3 && !G.voidTriggered) return false;
  if (G.upgradeTaken && G.upgradeTaken[stage]) return false;

  if (!G.upgradeTaken) G.upgradeTaken = {};
  G.upgradeTaken[stage] = true;
  G.upgradeRarity = UPGRADE_ORDER[stage];

  // 从打出最后一击的人开始，顺时针轮一圈
  G.upgradeQueue = [];
  for (var i = 0; i < G.numPlayers; i++) {
    G.upgradeQueue.push((G.turn + i) % G.numPlayers);
  }
  return nextUpgrade();
}

// 推进强化队列：AI 直接抽，人类弹窗；返回 true 表示正在等人点
function nextUpgrade() {
  while (G.upgradeQueue && G.upgradeQueue.length) {
    var idx = G.upgradeQueue.shift();
    var p = G.players[idx];
    if (!p) continue;
    var picks = pickUpgradeCards(G.upgradeRarity, p);
    if (!picks.length) continue;
    if (p.ai) {
      applyUpgrade(p, picks[Math.floor(Math.random() * picks.length)].id);
      continue;
    }
    G.upgradeOwner = idx;
    G.upgradeChoice = picks;
    G.phase = 'upgrade';
    openUpgradePanel();
    return true;
  }
  G.upgradeQueue = [];
  G.phase = 'play';
  return false;
}

function eggReady(p) {
  return !!(p && hasUpgrade('pushup', p) && hasUpgrade('squat', p) && hasUpgrade('aircon', p));
}

// 彩蛋链：深蹲要有俯卧撑、不开空调要有前两件
function eggAllowed(u, owner) {
  if (u.id === 'squat') {
    return hasUpgrade('pushup', owner) && !hasUpgrade('squat', owner);
  }
  if (u.id === 'aircon') {
    return hasUpgrade('pushup', owner) && hasUpgrade('squat', owner) && !hasUpgrade('aircon', owner);
  }
  if (u.id === 'onepunch') {
    return eggReady(owner) && !hasUpgrade('onepunch', owner);
  }
  return !hasUpgrade(u.id, owner);
}

// 达成前置时，这一档必定给对应的彩蛋
function mustOffer(rarity, owner) {
  if (rarity === 'R' && hasUpgrade('pushup', owner) && !hasUpgrade('squat', owner)) return 'squat';
  if (rarity === 'SR' && hasUpgrade('pushup', owner) && hasUpgrade('squat', owner) && !hasUpgrade('aircon', owner)) return 'aircon';
  if (rarity === 'SSR' && eggReady(owner) && !hasUpgrade('onepunch', owner)) return 'onepunch';
  return null;
}

function pickUpgradeCards(rarity, owner) {
  // 自己已经拿到的技能不再出现；彩蛋按前置条件进池
  var pool = UPGRADES[rarity].filter(function (u) { return eggAllowed(u, owner); });
  if (!pool.length) {
    pool = UPGRADES[rarity].filter(function (u) {
      if (u.id === 'squat' || u.id === 'aircon' || u.id === 'onepunch') return eggAllowed(u, owner);
      return true;
    });
  }
  for (var i = pool.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  var picks = pool.slice(0, Math.min(3, pool.length));
  // 达成前置：必定出现
  var need = mustOffer(rarity, owner);
  if (need && !picks.some(function (u) { return u.id === need; })) {
    var forced = UPGRADES[rarity].filter(function (u) { return u.id === need; })[0];
    if (forced) {
      if (picks.length < 3) picks.push(forced);
      else picks[picks.length - 1] = forced;
    }
  }
  return picks;
}

function applyUpgrade(player, id) {
  if (!player) return;
  player.upgrades.push(id);
  var u = findUpgrade(id);
  addLog('<b class="hl">' + player.name + ' 获得强化：' + (u ? u.name : id) + '</b>', 'big');

  if (id === 'expand') {
    player.limitBonus = Math.min(6, (player.limitBonus || 0) + 1);
    addLog('扩建：手牌上限 +1（现在 +' + player.limitBonus + '）。', 'good');
  }
  if (id === 'revolver') {
    player.diceSides = (player.diceSides === 8) ? 12 : 8;
    addLog('命运左轮：骰子升级为 d' + player.diceSides + '。', 'good');
  }
  if (id === 'kingstyle') {
    // 拿到技能时，把「已经收下的战利品」一并算作感化，立刻补上加成
    var champs = championCards();
    player.tamedCount = champs.length;
    if (champs.length) {
      champs.forEach(function (c) { c.value += 2 * player.tamedCount; });
      addLog('王者风范：已收下的 <b>' + champs.length + '</b> 位君主一并算作感化 —— 所有战利品数值 +' +
        (2 * player.tamedCount) + '。', 'good');
    } else {
      addLog('王者风范：现在还没收下战利品；之后每感化一位，所有战利品都会 +2。', 'dim');
    }
  }
}

// 全场所有「战利品」牌：牌堆 / 弃牌 / 打出区 / 每个人手里
function championCards() {
  var out = [];
  var seen = {};
  function scan(arr) {
    (arr || []).forEach(function (c) {
      if (c && c.type === 'champion' && !seen[c.id]) { seen[c.id] = 1; out.push(c); }
    });
  }
  scan(G.tavern);
  scan(G.discard);
  scan(G.playArea);
  G.players.forEach(function (p) { scan(p.hand); });
  return out;
}

function openUpgradePanel() {
  var owner = G.players[G.upgradeOwner];
  var picks = G.upgradeChoice || [];
  var rarity = G.upgradeRarity;

  var rest = 0;
  (G.upgradeQueue || []).forEach(function (i) { if (G.players[i] && !G.players[i].ai) rest++; });
  var html = '<div class="upg-title">强 化 · ' + rarity + '</div>' +
    '<div class="upg-sub">第 ' + G.defeated + ' 位君主倒下 —— 给 <b>' + owner.name +
    '</b> 挑一份力量（只对 ' + owner.name + ' 生效' +
    (rest ? '，后面还有 ' + rest + ' 位' : '') + '）</div>' +
    '<div class="upg-grid">';
  picks.forEach(function (u) {
    html += '<div class="upg-card upg-' + rarity + '" data-upg="' + u.id + '">' +
      '<div class="upg-rarity">' + rarity + (u.active ? ' · 主动' : '') + '</div>' +
      '<div class="upg-icon">' + u.icon + '</div>' +
      '<div class="upg-name">' + u.name + '</div>' +
      '<div class="upg-desc">' + u.desc + '</div>' +
      '</div>';
  });
  html += '</div>';

  openPanel(html);
  if (!HAS_DOM) return;
  var nodes = document.querySelectorAll('#panel [data-upg]');
  for (var k = 0; k < nodes.length; k++) {
    nodes[k].addEventListener('click', function () {
      takeUpgrade(this.getAttribute('data-upg'));
    });
  }
}

function takeUpgrade(id) {
  if (!G || G.phase !== 'upgrade') return;
  var owner = G.players[G.upgradeOwner >= 0 ? G.upgradeOwner : G.turn];
  applyUpgrade(owner, id);
  G.upgradeChoice = null;
  G.upgradeOwner = -1;
  closePanel();
  Sound.play('kill');

  // 还有下一位（人类）要点，就接着弹
  if (nextUpgrade()) { render(); return; }
  G.phase = 'play';
  continueTurn();
  render();
}

function endTurn() {
  if (!G) return;
  // 潮涌潮枯：单人模式下，回合结束时把本回合出牌点数 ×1.4 拍在 BOSS 脸上（无视减伤）
  var curP = G.players[G.turn];
  if (G.numPlayers === 1 && curP && curP.tideTurns > 0 && (curP.tidePlayed || 0) > 0 && G.monarch) {
    var tideDmg = Math.ceil(curP.tidePlayed * 1.4);
    curP.tidePlayed = 0;
    G.monarch.hp -= tideDmg;
    FX.damage(tideDmg);
    addLog('潮涌潮枯：退潮卷回去 <b class="dmg">' + tideDmg + '</b> 点（无视伤害减免）。', 'big');
    if (G.monarch.hp <= 0) {
      if (G.monarch.isVoid && G.monarch.bossPhase === 1) {
        voidPhase2('hp');
      } else {
        var exactTide = G.monarch.hp === 0;
        defeatMonarch(exactTide);
        render();
        if (maybeOfferUpgrade()) return;
        G.turn = (G.turn + 1) % G.numPlayers;
        G.selected = {};
        beginTurn();
        return;
      }
    }
  }
  G.turn = (G.turn + 1) % G.numPlayers;
  G.selected = {};
  beginTurn();
}

// 击杀之后换下一位行动（原来那套「击杀者继续」已经按用户要求改回来了）
function continueTurn() {
  if (!G) return;
  endTurn();
}

function beginTurn() {
  if (!G) return;

  var anyCards = false;
  for (var pi = 0; pi < G.players.length; pi++) {
    var h = G.players[pi].hand;
    for (var hi = 0; hi < h.length; hi++) {
      if (h[hi].type !== 'joker') { anyCards = true; break; }
    }
    if (anyCards) break;
  }
  if (!anyCards) { lose('手里只剩小丑牌，再也打不出伤害'); return; }

  if (!G.monarch) {
    if (G.castle.length) {
      spawnMonarch();
    } else if (G.voidTriggered && !G.voidSpawned) {
      spawnVoidMonarch();
    } else if (G.voidDefeated) {
      win();
      return;
    } else {
      // 没有隐藏 BOSS：第 12 位打完就直接进结局
      endGame(endingType());
      return;
    }
  }

  // 邪异之源：每 2 回合（二阶段每回合）吞盾 + 反击 +5
  if (G.monarch && G.monarch.isVoid) voidTick();

  // 回合开始的小效果
  var cur = G.players[G.turn];

  // 行医现在是主动技：这里只走冷却
  if (cur.medicCd > 0) cur.medicCd--;
  if (cur.giveupCd > 0) cur.giveupCd--;
  if (cur.cheatCd > 0) cur.cheatCd--;
  if (cur.starCd > 0) cur.starCd--;
  if (cur.gamblerCd > 0) cur.gamblerCd--;
  // SSR 冷却按自己的回合走
  if (cur.skillCd) {
    Object.keys(cur.skillCd).forEach(function (k) {
      if (cur.skillCd[k] > 0) cur.skillCd[k]--;
    });
  }
  // 星爆蓄力：本回合仍不能出牌；蓄满 3 回合后进入「连斩」
  G.players.forEach(function (pl) { pl.chainBuff = false; });
  G.tideCover = 0;
  if (cur.starCharge > 0) {
    cur.starCharge--;
    if (cur.starCharge === 0) {
      cur.chainBuff = true;
      addLog('<b>✨ 连斩</b>：' + cur.name + ' 的手感回来了 —— 本回合可以一次打出任意张牌，全花色触发，伤害 ×2。', 'big');
    } else {
      addLog('星爆气流斩：还要再蓄 ' + cur.starCharge + ' 回合，本回合只能让过。', 'dim');
    }
  }
  // 潮涌潮枯：回合开始结算
  if (cur.tideTurns > 0) {
    cur.tidePlayed = 0;
    cur.tideTurns--;
    if (cur.tideTurns === 0) {
      G.players.forEach(function (pl) { pl.handBoost = 0; });
      addLog('潮涌潮枯：潮水退了，队友的手牌加成消失。', 'dim');
    }
  }
  cur.turnDmgMult = 1;
  cur.extraPlays = 0;

  // 一鸣惊人 / 豪赌的状态只在本回合有效
  G.passedThisTurn = false;
  G.gambleIgnore = false;

  // 扩建：每回合开始掷骰，6 点手牌上限再 +1（最多 +6）
  if (hasUpgrade('expand', cur) && (cur.limitBonus || 0) < 6) {
    var xr = rollDice(cur);
    if (xr === 6) {
      cur.limitBonus = (cur.limitBonus || 0) + 1;
      addLog('扩建：🎲6 —— 手牌上限 +1（现在 +' + cur.limitBonus + '）。', 'good');
    }
  }

  // 观星者：回合开始看酒馆顶 3 张，选 1 张（无视手牌上限）
  if (hasUpgrade('stargazer', cur) && G.tavern.length) stargazerPassive(cur);

  // 人缘：>2 摸 1，掷出 6 再摸 1
  if (hasUpgrade('popular')) {
    var rr = rollDice();
    var drew = 0;
    var want = rr === 6 ? 2 : (rr > 2 ? 1 : 0);
    for (var pd = 0; pd < want; pd++) {
      if (handCount(cur) >= limitOf(cur)) break;
      if (!G.tavern.length) refillTavern();
      if (!G.tavern.length) break;
      cur.hand.push(G.tavern.pop());
      drew++;
    }
    addLog('人缘：🎲' + rr + (drew ? '，摸了 ' + drew + ' 张牌。' : '，没摸着。'),
      drew ? 'good' : 'dim');
    if (drew) FX.drawTo(G.turn, drew);
  }

  // 驯兽师：手上没宠物牌，就从酒馆牌堆里叫一只出来
  if (hasUpgrade('beastmaster') && handCount(cur) < limitOf(cur)) {
    var hasPet = cur.hand.some(function (c) { return c.type === 'ace'; });
    if (!hasPet) {
      var pets = G.tavern.filter(function (c) { return c.type === 'ace'; });
      if (pets.length) {
        var pet = pets[Math.floor(Math.random() * pets.length)];
        G.tavern.splice(G.tavern.indexOf(pet), 1);
        cur.hand.push(pet);
        addLog('驯兽师：一只宠物自己跑了出来 —— ' + cardLabel(pet) + ' 进了手牌。', 'good');
        FX.drawTo(G.turn, 1);
      }
    }
  }
  // 主动技能的状态每回合走一格
  if (G.drunkActive) {
    G.drunkActive = false;
    var dp = G.players[G.drunkPlayer];
    if (dp) dp.halfDmg = true;
    G.drunkPlayer = -1;
    addLog('宿醉：下一手伤害减半。', 'dim');
  }
  G.players.forEach(function (pl) {
    if (pl && pl.drunkCd > 0) pl.drunkCd--;
  });
  // 大灭只在自己的回合走一格
  if (G.doomTurns > 0 && G.turn === G.doomPlayer) {
    G.doomTurns--;
    G.doomPlays = 0;
    G.doomCover = 0;
    if (G.doomTurns === 0) addLog('大灭烧尽了 —— 又要靠弃牌挡反击了。', 'dim');
  }

  G.attacksThisTurn = 0;

  G.phase = 'play';
  G.need = 0;
  G.selected = {};
  G.rounds++;
  addLog('—— 轮到 <b>' + G.players[G.turn].name + '</b> ——', 'turn');
  render();
  if (HAS_DOM && typeof SaveManager !== 'undefined') SaveManager.autoSave();
  maybeScheduleAI(950);
}

// 四种结局 + 被隐藏 BOSS 打死的失败结局
var ENDING_INFO = {
  bad: {
    tag: 'BAD END', title: '弑 君 者',
    sub: '你们成了新的黑暗君主，等待下一批“弑君者”。',
    text: '王冠掉在台阶上，血浸透了王座厅的地毯。你们感到非常疲惫，便靠在墙边小憩。恍惚中，你们感到意识越来越混沌，还听到了意义不明的低语——你们是“弑君者”，却成为了新的黑暗君主，等待下一批“弑君者”。',
    img: 'assets/end-bad.jpg'
  },
  normal: {
    tag: 'NORMAL END', title: '混 乱 时 代',
    sub: '黑暗君主仍在不断出现，没有人知道原因。',
    text: '留下能“感化”的，杀死冥顽不灵的——你们尽力而为，终于推翻了黑暗统治。然而不久后，霍普大陆便陷入了混乱——众多人争抢王位，却没有一个能长久停留。“黑暗君主”仍在不断出现，没有人知道原因。',
    img: 'assets/end-normal.jpg'
  },
  true: {
    tag: 'TRUE END', title: '重 归 和 平',
    sub: '混乱尚未结束，但秩序终会回归。',
    text: '你们杀死了不知悔改的家伙，也带回了能够劝回来的人。王城中的邪异之物散为飞灰，霍普大陆不再出现黑暗君主。混乱尚未结束，但可以肯定的是，秩序终会回归。',
    img: 'assets/end-true.jpg'
  },
  happy: {
    tag: 'HAPPY END', title: '君 民 同 心',
    sub: '它无法理解，被侵蚀的君主为何都能找回理智。',
    text: '勇士们竭力帮助黑暗君主们找回了理智，清醒的君主们也毅然加入了反抗的队伍。邪异之源倒下了，它无论如何也无法理解，这些被黑暗力量侵蚀的君主为何都能找回理智，甚至带着强大的力量来反抗自己。',
    img: 'assets/end-happy.jpg'
  },
  fear: {
    tag: 'BAD END', title: '未 知 的 恐 惧',
    sub: '没有人知道那天晚上，王座厅里到底死了多少人。',
    text: '诡异的生物遮天蔽日，勇士们一个接一个倒下。霍普大陆的地图上，王城区域逐渐被涂黑。没有人知道那天晚上，王座厅里到底死了多少人。',
    img: 'assets/end-fear.jpg'
  }
};

function endingType() {
  if (!G) return 'normal';
  if (G.voidDefeated) return G.killCount === 0 ? 'happy' : 'true';
  if (G.killCount >= 9) return 'bad';
  return 'normal';
}

function endGame(type) {
  if (!G || G.phase === 'over') return;
  var info = ENDING_INFO[type] || ENDING_INFO.normal;
  G.phase = 'over';
  G.ending = type;
  G.overWin = (type === 'true' || type === 'happy');
  G.need = 0;
  if (typeof Gallery !== 'undefined') Gallery.unlockEnding(type);
  addLog('<b class="hl">' + info.tag + ' · ' + info.title + '</b>', 'big');
  Sound.stopBgm();
  Sound.play(G.overWin ? 'win' : 'lose');
  render();
  // 先让玩家看两眼最后的战报，再弹结局
  setTimeout(function () { showEndOverlayOnce(G.overWin); }, 1600);
}

function win() {
  if (!G || G.phase === 'over') return;
  endGame(endingType());
}

function lose(reason) {
  if (!G || G.phase === 'over') return;
  // 被隐藏 BOSS 打死：Bad end · 未知的恐惧
  if (G.monarch && G.monarch.isVoid) {
    addLog('游戏结束：' + reason + '。', 'bad');
    endGame('fear');
    return;
  }
  G.phase = 'over';
  G.need = 0;
  G.overWin = false;
  addLog('游戏结束：' + reason + '。', 'bad');
  Sound.stopBgm();
  Sound.play('lose');
  render();
  setTimeout(function () { showEndOverlayOnce(false); }, 1400);
}
