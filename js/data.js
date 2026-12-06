// js/data.js — 常量、君主资料、四档强化技能表与基础工具
'use strict';

var HAS_DOM = typeof document !== 'undefined';

/* ============================ 常量 ============================ */

var SUITS = {
  S: { sym: '♠', name: '黑桃', color: 'black', skill: 'shield', desc: '减伤' },
  H: { sym: '♥', name: '红桃', color: 'red',   skill: 'heal',   desc: '治疗' },
  D: { sym: '♦', name: '方块', color: 'red',   skill: 'draw',   desc: '摸牌' },
  C: { sym: '♣', name: '梅花', color: 'black', skill: 'strike', desc: '翻倍' },
  V: { sym: '✶', name: '邪异', color: 'black', skill: 'none', desc: '四色同体' }
};

var MONARCH_INFO = {
  J: { hp: 20, atk: 10, value: 10, name: '骑士' },
  Q: { hp: 30, atk: 15, value: 15, name: '皇后' },
  K: { hp: 40, atk: 20, value: 20, name: '国王' }
};

var HAND_LIMITS = { 1: 8, 2: 7, 3: 6, 4: 5 };
var JOKER_COUNT = { 1: 2, 2: 2, 3: 1, 4: 0 };
var TOTAL_MONARCHS = 12;

/* ============================ 君主形象 ============================ */

var SUIT_ART = {
  S: { glow: '#8f6fe0', ink: '#0a0712', line: '#c0a8ff' },
  H: { glow: '#e0566a', ink: '#120609', line: '#ff8f9a' },
  D: { glow: '#e0a43a', ink: '#120d03', line: '#ffd27a' },
  C: { glow: '#4fb47c', ink: '#04110a', line: '#84e2b0' }
};

var MONARCH_TITLES = {
  S: { J: '断盾骑士', Q: '影舞王后', K: '无冠刽子手' },
  H: { J: '渴血骑士', Q: '血蔷薇王后', K: '宴席之王' },
  D: { J: '封牌骑士', Q: '赌局王后', K: '金库暴君' },
  C: { J: '荆棘骑士', Q: '荆棘王后', K: '铁冠之王' },
  V: { '0': '邪异之源' }
};

var MONARCH_FLAVOR = {
  S: '他的刃能撕开一切护盾。',
  H: '他伤口不流血，也不让你回血。',
  D: '他把酒馆的门锁死了，谁也摸不到牌。',
  C: '他的甲胄厚得离谱，暴击对他没用。',
  V: '它不属于任何一色，也不属于这个世界。'
};

// 每位君主一张专属立绘（assets/boss-<花色><等级>.jpg）
function monarchArt(suit, rank) {
  return '<img class="m-art" src="assets/boss-' + suit + rank + '.jpg" alt="">';
}

/* ============================ 强化技能 ============================ */

var RARITY = {
  N:   { label: 'N',   color: '#d3d6de', glow: 'rgba(211,214,222,.42)' },
  R:   { label: 'R',   color: '#5aa8f0', glow: 'rgba(90,168,240,.45)' },
  SR:  { label: 'SR',  color: '#b879f0', glow: 'rgba(184,121,240,.5)' },
  SSR: { label: 'SSR', color: '#f2c14e', glow: 'rgba(242,193,78,.55)' }
};

var UPGRADES = {
  N: [
    { id: 'tank',    icon: '🛡', name: '抗揍', desc: '被反击时，无视对方 3 点攻击力。' },
    { id: 'strong',  icon: '💪', name: '有力', desc: '攻击基础数值 +3（梅花翻倍会把它一起放大）。' },
    { id: 'medic',   icon: '✚',  name: '行医', desc: '主动（冷却 2 回合）：弃掉手里一张红桃，让弃牌堆里「这张红桃点数」张牌回到酒馆，再摸 1 张。', active: true },
    { id: 'popular', icon: '🎲', name: '人缘', desc: '回合开始掷骰：>2 摸 1 张，掷出 6 再额外摸 1 张。' },
    { id: 'lucky',   icon: '🍀', name: '灵巧', desc: '被反击时掷骰，>3 直接免疫本次伤害。' },
    { id: 'talk',    icon: '🗣', name: '口才', desc: '主动：BOSS 血量 ≤6 时劝降（每位君主限一次）。掷骰 ≥ 剩余血量就归顺。', active: true },
    { id: 'expand',  icon: '📐', name: '扩建', desc: '获得时手牌上限 +1；之后每回合开始掷骰，6 点再 +1，最多 +6（含初始 +1）。' },
    { id: 'giveup',  icon: '🫳', name: '舍得', desc: '主动（冷却 2 回合）：弃掉手里一张牌，从酒馆摸 2 张（受手牌上限限制，不占行动）。', active: true },
    { id: 'mercy',   icon: '🕊', name: '仁慈', desc: '你击杀 BOSS 的那一手里若含点数 ≤4 的牌，视为感化（只看牌面，不看伤害）。' },
    { id: 'scavenge',icon: '🧺', name: '拾荒', desc: '被反击时弃掉 ≥2 张牌抵挡，摸 1 张。' },
    { id: 'pushup',  icon: '🤸', name: '俯卧撑/仰卧起坐', desc: '攻击基础数值 +1（梅花翻倍会一起放大）。' }
  ],
  R: [
    { id: 'brawler',     icon: '🥊', name: '拳击手', desc: '连招时掷骰：1→1.2 倍，2-3→1.5 倍，4-5→2.5 倍，6→4 倍伤害。连招不再受「总值 ≤10」限制。' },
    { id: 'beastmaster', icon: '🐾', name: '驯兽师', desc: '每张宠物牌第一次使用时回到手上；回合开始时若手上没有宠物牌，从牌堆随机抽 1 张宠物牌进手。宠物牌不占手牌上限。' },
    { id: 'brute',       icon: '🔨', name: '大力士', desc: '造成的伤害 ×1.5。' },
    { id: 'ironbody',    icon: '🧱', name: '铁布衫', desc: '被反击时伤害减半（在黑桃盾之后计算）。' },
    { id: 'drunk',       icon: '🍺', name: '醉酒者', desc: '主动：本回合伤害 ×3，下回合减半，冷却 4 回合。', active: true },
    { id: 'assassin',    icon: '🗡', name: '暗杀者', desc: '黑牌攻击不触发反击，且黑牌攻击数值 ×1.2（花色效果的点数也一起放大）；红牌攻击时敌方以 1.5 倍反击。' },
    { id: 'martial',     icon: '🧧', name: '武术家', desc: '可打出 3 张以上点数连续的牌（J/Q/K 只与 J/Q/K 连续）；4 张 ×1.2，5 张 ×1.5；同花顺 ×4 并触发四种花色。' },
    { id: 'masochist',   icon: '⛓', name: '受虐狂', desc: '被反击时无视场上护盾；弃牌挡反击时牌值 ×2，溢出部分转成伤害并摸 1 张。' },
    { id: 'cheater',     icon: '🎰', name: '千术师', desc: '被动：自己的骰子升为 8 面。主动：掷骰，最多把该点数的牌洗回酒馆并重抽。', active: true },
    { id: 'stargazer',   icon: '🔭', name: '观星者', desc: '回合开始看酒馆顶 3 张，取 1 张进手（无视上限）。主动（冷却 5）：看顶 6 张，取其中的对子或顺子。', active: true },
    { id: 'squat',       icon: '🏃', name: '深蹲/长跑', desc: '造成的伤害 ×1.1，受到的反击 ×0.9。' }
  ],
  SR: [
    { id: 'bloodthirst', icon: '🩸', name: '左右互搏', desc: '每回合可以连续攻击两次，第二次伤害 ×1.2，之后只结算一次反击。' },
    { id: 'kingstyle',   icon: '👑', name: '王者风范', desc: '每感化 1 位君主，所有战利品牌数值 +2（获得时把已收下的战利品补算一次）。' },
    { id: 'monk',        icon: '♥',  name: '高阶僧侣', desc: '红桃治疗量 ×2；红桃牌的伤害 ×2。' },
    { id: 'friends',     icon: '♦',  name: '呼朋唤友', desc: '方块摸牌数 ×2；方块牌的伤害 ×1.5。' },
    { id: 'shielder',    icon: '♠',  name: '盾击达人', desc: '黑桃护盾量 ×2；黑桃牌的伤害 ×1.5。' },
    { id: 'heavyblade',  icon: '♣',  name: '重剑无锋', desc: '梅花伤害 ×3；点数 ≤5 的梅花牌按 5 点算。' },
    { id: 'fourelem',    icon: '🌈', name: '四象共鸣', desc: '一次出牌含两种花色伤害 ×1.2，三种 ×1.5，四种 ×2。' },
    { id: 'necromancer', icon: '💀', name: '死灵术士', desc: '每打出 1 张红桃，本场战斗出牌点数 +1（最多 +10）；每回合第一次红桃摸 1 张。' },
    { id: 'gambler',     icon: '🎲', name: '豪赌之王', desc: '主动（冷却 6）：掷骰 ≤4 下一手 ×0.5；=5 ×1；≥6 ×6、无视本回合反击（受虐狂覆盖），摸 6 张并让弃牌堆 6 张回酒馆。', active: true },
    { id: 'silentstrike',icon: '🤫', name: '一鸣惊人', desc: '让过回合时反击伤害减半并获得 1 个「不鸣则已」；出牌时消耗自己的全部指示物，本手伤害 ×(1+个数)。' },
    { id: 'aircon',      icon: '❄', name: '不开空调', desc: '出牌阶段只出 1 张牌时，伤害 ×1.2；若这张是 K 再 ×1.5。' }
  ],
  SSR: [
    { id: 'theworld',   icon: '⏳', name: 'The World', desc: '主动（冷却 9）：全员各出 1 张，之后同时结算（点数相加、花色全触发），伤害 ×1.2，期间不进反击。', active: true },
    { id: 'starburst',  icon: '✨', name: '星爆气流斩', desc: '主动（冷却 9）：本回合与下回合只能让过（仍吃反击）；第 3 回合开始获得「连斩」：本回合可一次打出任意张牌，全花色触发，伤害 ×2。', active: true },
    { id: 'chargefist', icon: '👊', name: '蓄意轰拳', desc: '被动：挡反击的牌留在场上。主动（冷却 9，出牌阶段或被反击时可用）：全部打出，总点数 ×2、触发全部花色，并抵消本回合反击。', active: true },
    { id: 'doom',       icon: '💀', name: '大灭', desc: '主动（冷却 9）：3 回合不能弃牌抵御；每回合 3 刀，倍率 ×1 / ×1.5 / ×2；攻击牌同时算抵御；挡不住时提前结束并免死。', active: true },
    { id: 'soulblade',  icon: '⚔', name: '死灵召唤', desc: '主动（冷却 9）：把弃牌堆顶最多 6 张当手牌打出，结算花色，伤害 ×2。', active: true },
    { id: 'treasure',   icon: '💰', name: '王之财宝', desc: '主动（冷却 9）：投影酒馆/弃牌堆里所有君主牌齐射；未感化 ×0.5、已感化 ×1.5，并触发它们的花色。', active: true },
    { id: 'dust',       icon: '⌛', name: '败者食尘', desc: '被动（触发后冷却 9）：全队有人挡不住反击时免死，保留 BOSS 血量，弃牌堆洗回酒馆，全员手牌补满。' },
    { id: 'tide',       icon: '🌊', name: '潮涌潮枯', desc: '主动（冷却 9）：3 回合内受到的反击 ×1.5，出牌视作红桃+方片并触发两者，但不造成伤害、全部转为抵御；队友手牌点数 +你出牌点数 ×0.7。单人模式：回合结束再对 BOSS 造成本回合出牌点数 ×1.4 的伤害（无视减伤）。', active: true },
    { id: 'fate',       icon: '🃏', name: '命运抽卡', desc: '主动（冷却 9）：弃光手牌，从酒馆/弃牌堆任选 7 张（无视上限），本回合伤害 ×1.2。', active: true },
    { id: 'revolver',   icon: '🔫', name: '命运左轮', desc: '获得时骰子升级（6→8，8→12）。主动（冷却 9）：掷 3 枚骰子，按点数和获得本回合倍率 / 额外出牌 / 无视反击。', active: true },
    { id: 'onepunch',   icon: '👊', name: '一拳超人', desc: '彩蛋（需同时持有俯卧撑/仰卧起坐、深蹲/长跑、不开空调才会出现）：伤害 ×3，单张 K 再 ×2；受到的反击固定为 1 点（不计护盾）；点数 ≥5 的牌无视花色免疫与伤害减免。' }
  ]
};

var UPGRADE_ORDER = ['N', 'R', 'SR', 'SSR'];
var UPGRADE_AT = [3, 7, 11, 12];

// 强化是「谁的谁用」：默认看当前回合的玩家，要查别人就传第二个参数
function hasUpgrade(id, who) {
  if (!G || !G.players) return false;
  var p = who || G.players[G.turn];
  return !!(p && p.upgrades && p.upgrades.indexOf(id) >= 0);
}

function allUpgrades() {
  var out = [];
  for (var r = 0; r < UPGRADE_ORDER.length; r++) {
    var arr = UPGRADES[UPGRADE_ORDER[r]];
    for (var k = 0; k < arr.length; k++) out.push(arr[k]);
  }
  return out;
}

function findUpgrade(id) {
  var all = allUpgrades();
  for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
  return null;
}

function upgradeRarity(id) {
  for (var r = 0; r < UPGRADE_ORDER.length; r++) {
    var arr = UPGRADES[UPGRADE_ORDER[r]];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return UPGRADE_ORDER[r];
  }
  return 'N';
}

function rollDice(who) {
  var p = who;
  if (!p && G && G.players) p = G.players[G.turn];
  var sides = (p && p.diceSides) ? p.diceSides : 6;
  // 千术师：自己的骰子至少 8 面
  if (p && hasUpgrade('cheater', p) && sides < 8) sides = 8;
  return 1 + Math.floor(Math.random() * sides);
}
