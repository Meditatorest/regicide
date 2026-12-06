// js/skills.js — 16 个主动技能注册表、技能实现与底部技能栏
'use strict';

/* ============================ 主动技能 ============================ */

// 只有「强化里标了 active: true」的技能会出现在下面的技能栏里。
// once = true 表示整局只能用一次（用掉记在 G.skillUse 里）。
var ACTIVE_SKILLS = [
  {
    id: 'drunk', icon: '🍺', name: '醉酒者', once: false,
    tip: '本回合伤害 ×3，下一手伤害减半，冷却 4 回合',
    ready: function () {
      var p = G.players[G.turn];
      return !(G.drunkActive && G.drunkPlayer === G.turn) && (!p || (p.drunkCd || 0) <= 0);
    },
    why: function () {
      if (G.drunkActive && G.drunkPlayer === G.turn) return '已经醉着';
      var p = G.players[G.turn];
      return '冷却还剩 ' + ((p && p.drunkCd) || 0) + ' 回合';
    },
    act: skillDrunk
  },
  {
    id: 'medic', icon: '✚', name: '行医', once: false,
    tip: '弃掉一张红桃，让弃牌堆里「红桃点数」张牌回酒馆，再摸 1 张（冷却 2 回合）',
    ready: function () {
      var p = G.players[G.turn];
      return p.medicCd <= 0 && p.hand.some(function (c) { return c.suit === 'H'; });
    },
    why: function () {
      var p = G.players[G.turn];
      if (p.medicCd > 0) return '冷却还剩 ' + p.medicCd + ' 回合';
      return '手里没有红桃牌';
    },
    act: skillMedic
  },
  {
    id: 'talk', icon: '🗣', name: '口才', once: false, attack: true,
    tip: 'BOSS 血量 ≤6 时劝降：掷骰 ≥ 剩余血量就归顺（每位君主限一次）',
    ready: function () {
      var m = G.monarch;
      return !!m && !m.isVoid && !m.talked && m.hp > 0 && m.hp <= 6;
    },
    why: function () { return 'BOSS 血量还没到 6 以下，或已经劝过一次'; },
    act: skillTalk
  },
  {
    id: 'giveup', icon: '🫳', name: '舍得', once: false,
    tip: '弃掉手里一张牌，从酒馆摸 2 张（受手牌上限限制，不占行动，冷却 2）',
    ready: function () {
      var p = G.players[G.turn];
      var sel = p.hand.filter(function (c) { return G.selected[c.id]; });
      return p.giveupCd <= 0 && sel.length === 1;
    },
    why: function () {
      var p = G.players[G.turn];
      if (p.giveupCd > 0) return '冷却还剩 ' + p.giveupCd + ' 回合';
      return '先选中 1 张要弃掉的牌';
    },
    act: skillGiveup
  },
  {
    id: 'cheater', icon: '🎰', name: '千术师', once: false,
    tip: '掷骰，把最多该点数的牌洗回酒馆并重抽同样张数（冷却 1）',
    ready: function () {
      var p = G.players[G.turn];
      return p.cheatCd <= 0 && p.hand.some(function (c) { return G.selected[c.id]; });
    },
    why: function () { return '先选中要洗回酒馆的牌'; },
    act: skillCheat
  },
  {
    id: 'stargazer', icon: '🔭', name: '观星者', once: false,
    tip: '看酒馆顶 6 张，取其中的对子或顺子（冷却 5）',
    ready: function () {
      var p = G.players[G.turn];
      return p.starCd <= 0 && G.tavern.length > 0;
    },
    why: function () { return '冷却中或酒馆空了'; },
    act: skillStargaze
  },
  {
    id: 'gambler', icon: '🎲', name: '豪赌之王', once: false,
    tip: '掷骰：≤4 下一手 ×0.5；=5 ×1；≥6 ×6、无视本回合反击、摸 6 张并洗回 6 张弃牌（冷却 6）',
    ready: function () {
      var p = G.players[G.turn];
      return p.gamblerCd <= 0;
    },
    why: function () { return '冷却中'; },
    act: skillGambler
  },
  {
    id: 'theworld', icon: '⏳', name: 'The World', cd: 9,
    tip: '全员各出一张牌，同时结算（点数相加、花色全触发），伤害 ×1.2，期间不进反击（冷却 9）',
    ready: function () { return cdReady('theworld'); },
    why: function () { return cdWhy('theworld'); },
    act: skillTheworld
  },
  {
    id: 'starburst', icon: '✨', name: '星爆气流斩', cd: 9, attack: true,
    tip: '蓄力：本回合与下回合只能让过；第 3 回合开始获得连斩（任意张、全花色、×2）',
    ready: function () { return cdReady('starburst') && !G.players[G.turn].starCharge; },
    why: function () { return G.players[G.turn].starCharge ? '正在蓄力' : cdWhy('starburst'); },
    act: skillStarburst
  },
  {
    id: 'chargefist', icon: '👊', name: '蓄意轰拳', cd: 9, attack: true, phases: ['play', 'damage'],
    tip: '出牌阶段或被反击时用：把攒下的挡牌全打出去，总点数 ×2、触发全部花色，并抵消这一次反击（冷却 9）',
    ready: function () {
      return cdReady('chargefist') && G.chargePile.length > 0 && G.turn === G.chargeOwner &&
        (G.phase === 'play' || G.phase === 'damage');
    },
    why: function () {
      if (!cdReady('chargefist')) return cdWhy('chargefist');
      return '需要先攒下挡反击的牌，而且要轮到你';
    },
    label: function () { return G.chargePile.length ? ' ·' + G.chargePile.length : ''; },
    act: skillChargefist
  },
  {
    id: 'doom', icon: '💀', name: '大灭', cd: 9,
    tip: '3 回合不能弃牌抵御；每回合 3 刀，倍率 ×1 / ×1.5 / ×2，攻击牌同时算抵御；挡不住时提前结束并免死（冷却 9）',
    ready: function () { return cdReady('doom'); },
    why: function () { return cdWhy('doom'); },
    act: skillDoom
  },
  {
    id: 'soulblade', icon: '⚔', name: '死灵召唤', cd: 9, attack: true,
    tip: '弃牌堆顶最多 6 张当手牌打出，结算花色、伤害 ×2（冷却 9）',
    ready: function () { return cdReady('soulblade') && G.discard.length > 0; },
    why: function () { return G.discard.length ? cdWhy('soulblade') : '弃牌堆是空的'; },
    act: skillSoulblade
  },
  {
    id: 'treasure', icon: '💰', name: '王之财宝', cd: 9,
    tip: '投影酒馆/弃牌堆里所有君主牌齐射：未感化 ×0.5、已感化 ×1.5，并触发它们的花色（冷却 9）',
    ready: function () { return cdReady('treasure') && treasurePool().length > 0; },
    why: function () { return treasurePool().length ? cdWhy('treasure') : '场上没有可投影的君主牌'; },
    act: skillTreasure
  },
  {
    id: 'tide', icon: '🌊', name: '潮涌潮枯', cd: 9,
    tip: '3 回合：你的牌视作红桃+方片且不造成伤害、全部转为抵御；反击 ×1.5；队友手牌点数提升（冷却 9）',
    ready: function () { return cdReady('tide') && G.players[G.turn].tideTurns === 0; },
    why: function () { return G.players[G.turn].tideTurns ? '潮涌还在持续' : cdWhy('tide'); },
    act: skillTide
  },
  {
    id: 'fate', icon: '🃏', name: '命运抽卡', cd: 9,
    tip: '弃光手牌，从酒馆/弃牌堆任选 7 张（无视上限），本回合伤害 ×1.2（冷却 9）',
    ready: function () { return cdReady('fate') && (G.tavern.length + G.discard.length) >= 1; },
    why: function () { return cdWhy('fate'); },
    act: skillFate
  },
  {
    id: 'revolver', icon: '🔫', name: '命运左轮', cd: 9,
    tip: '掷 3 枚骰子：按点数和获得倍率 / 额外出牌 / 无视反击（冷却 9）',
    ready: function () { return cdReady('revolver'); },
    why: function () { return cdWhy('revolver'); },
    act: skillRevolver
  }
];

// 口才：君主血量 ≤6 时自动劝降（哪一位玩家拿到都会在任意人的回合触发）
function autoTalkCheck() {
  if (!G || !G.monarch) return false;
  var m = G.monarch;
  if (m.isVoid || m.talked || m.hp <= 0 || m.hp > 6) return false;
  var owner = null;
  for (var i = 0; i < G.players.length; i++) {
    if (hasUpgrade('talk', G.players[i])) { owner = G.players[i]; break; }
  }
  if (!owner) return false;
  m.talked = true;
  var roll = rollDice();
  addLog('<b>' + owner.name + '</b> 的口才 —— 🎲' + roll +
    '，要压过 ' + cardLabel(m.card) + ' 剩下的 ' + m.hp + ' 点。', 'warn');
  Sound.play('select');
  if (roll >= m.hp) {
    addLog('<b class="hl">' + ((MONARCH_TITLES[m.card.suit] || {})[m.card.rank] || '') +
      '</b> 把剑放下了 —— 它归顺了。', 'big');
    m.hp = 0;
    defeatMonarch(true);
    Sound.play('kill');
    return true;
  }
  addLog('它笑了一声。劝降失败，这一位不会再有第二次机会。', 'bad');
  return false;
}

function skillDrunk() {
  G.drunkActive = true;
  G.drunkPlayer = G.turn;
  var user = G.players[G.turn];
  if (user) user.drunkCd = 4;   // 冷却按人算，别把队友的醉酒一起锁了
  addLog('<b>🍺 醉酒者</b>：一口闷 —— 本回合伤害 ×3，下个回合的手会软。', 'good');
  Sound.play('strike');
  render();
}

// 口才（主动）：BOSS ≤6 血时掷骰劝降，每位君主限一次
function skillTalk() {
  var m = G.monarch;
  if (!m || m.isVoid || m.talked || m.hp <= 0 || m.hp > 6) { toast('现在没法劝降'); return false; }
  var owner = G.players[G.turn];
  if (!hasUpgrade('talk', owner)) return false;
  m.talked = true;
  var roll = rollDice(owner);
  addLog('<b>🗣 口才</b>：' + owner.name + ' —— 🎲' + roll + '，要压过 ' + cardLabel(m.card) +
    ' 剩下的 ' + m.hp + ' 点。', 'warn');
  Sound.play('select');
  if (roll >= m.hp) {
    addLog('<b class="hl">' + ((MONARCH_TITLES[m.card.suit] || {})[m.card.rank] || '') +
      '</b> 把剑放下了 —— 它归顺了。', 'big');
    m.hp = 0;
    defeatMonarch(true);
    Sound.play('kill');
    render();
    if (maybeOfferUpgrade()) return true;
    continueTurn();
    return true;
  }
  addLog('它笑了一声。劝降失败，这一位不会再有第二次机会。', 'bad');
  render();
  return false;
}

// 行医（主动）：弃一张红桃 → 弃牌堆里「红桃点数」张回酒馆 → 摸 1 张
function skillMedic() {
  var p = G.players[G.turn];
  if (p.medicCd > 0) { toast('行医还在冷却'); return; }
  var hearts = p.hand.filter(function (c) { return c.suit === 'H'; });
  if (!hearts.length) { toast('手里没有红桃牌'); return; }
  var chosen = hearts.filter(function (c) { return G.selected[c.id]; })[0];
  if (!chosen) {
    chosen = hearts.slice().sort(function (a, b) { return b.value - a.value; })[0];
  }
  removeFromHand(p, [chosen]);
  G.discard.push(chosen);
  var n = chosen.value;
  var moved = [];
  for (var i = 0; i < n; i++) {
    var idx = -1;
    for (var k = G.discard.length - 1; k >= 0; k--) {
      if (G.discard[k] !== chosen) { idx = k; break; }
    }
    if (idx < 0) break;
    moved.push(G.discard.splice(idx, 1)[0]);
  }
  G.tavern = G.tavern.concat(moved);
  var drew = 0;
  if (handCount(p) < limitOf(p)) {
    if (!G.tavern.length) refillTavern();
    if (G.tavern.length) { p.hand.push(G.tavern.pop()); drew = 1; }
  }
  p.medicCd = 2;
  G.selected = {};
  if (drew) FX.drawTo(G.turn, 1);
  addLog('<b>✚ 行医</b>：' + p.name + ' 弃掉 ' + cardLabel(chosen) + '（' + n + ' 点）—— ' +
    '弃牌堆里 <b>' + moved.length + '</b> 张牌回到酒馆' + (drew ? '，再摸 1 张。' : '，手牌满了没摸到。'), 'good');
  Sound.play('heal');
  render();
}

// 舍得（主动）：弃 1 张，摸 2 张
function skillGiveup() {
  var p = G.players[G.turn];
  if (p.giveupCd > 0) { toast('舍得还在冷却'); return; }
  var chosen = p.hand.filter(function (c) { return G.selected[c.id]; });
  if (chosen.length !== 1) { toast('先选中 1 张要弃掉的牌'); return; }
  chosen = chosen[0];
  removeFromHand(p, [chosen]);
  G.discard.push(chosen);
  var drew = 0;
  for (var i = 0; i < 2; i++) {
    if (handCount(p) >= limitOf(p)) break;
    if (!G.tavern.length) break;
    p.hand.push(G.tavern.pop());
    drew++;
  }
  p.giveupCd = 2;
  G.selected = {};
  if (drew) FX.drawTo(G.turn, drew);
  addLog('<b>🫳 舍得</b>：弃掉 ' + cardLabel(chosen) + '，摸了 <b>' + drew + '</b> 张。', 'good');
  render();
}

// 千术师（主动）：掷骰，把最多该点数的牌洗回酒馆并重抽
function skillCheat() {
  var p = G.players[G.turn];
  if (p.cheatCd > 0) { toast('千术师还在冷却'); return; }
  var chosen = p.hand.filter(function (c) { return G.selected[c.id]; });
  if (!chosen.length) { toast('先选中要洗回酒馆的牌'); return; }
  var roll = rollDice(p);
  var n = roll;
  chosen = chosen.slice(0, n);
  removeFromHand(p, chosen);
  chosen.forEach(function (c) { G.tavern.push(c); });
  shuffle(G.tavern);
  var drew = 0;
  for (var i = 0; i < n; i++) {
    if (handCount(p) >= limitOf(p)) break;
    if (!G.tavern.length) break;
    p.hand.push(G.tavern.pop());
    drew++;
  }
  p.cheatCd = 1;
  G.selected = {};
  if (drew) FX.drawTo(G.turn, drew);
  addLog('<b>🎰 千术师</b>：🎲' + roll + ' —— 把 ' + chosen.length +
    ' 张洗回酒馆，重抽 <b>' + drew + '</b> 张。', 'good');
  render();
}

// 观星者（被动）：回合开始从顶 3 张里选 1 张
function stargazerPassive(cur) {
  if (!G.tavern.length) return;
  var peek = G.tavern.slice(-3);
  function take(c) {
    var idx = G.tavern.indexOf(c);
    if (idx >= 0) G.tavern.splice(idx, 1);
    cur.hand.push(c);
    FX.drawTo(G.turn, 1);
    addLog('观星者：看到 ' + peek.map(cardLabel).join(' / ') + '，取走 ' +
      cardLabel(c) + ' 进手牌。', 'good');
    closePanel();
    render();
  }
  if (cur.ai) {
    var best = peek.slice().sort(function (a, b) { return b.value - a.value; })[0];
    take(best);
    return;
  }
  if (!HAS_DOM) return;
  openPanel(
    '<div style="max-width:560px;text-align:center">' +
      '<div style="font-size:18px;font-weight:800;color:#e8d8a8;margin-bottom:8px">🔭 观星者</div>' +
      '<div style="color:#b9ae95;font-size:13px;margin-bottom:16px">酒馆顶的 3 张牌，选 1 张进手（无视手牌上限）。</div>' +
      '<div style="display:flex;gap:14px;justify-content:center;flex-wrap:wrap">' +
        peek.map(function (c) {
          return '<div data-pick="' + c.id + '" style="--cw:96px">' + cardHTML(c) + '</div>';
        }).join('') +
      '</div>' +
      '<div style="margin-top:16px"><button class="btn" id="starSkip">跳过</button></div>' +
    '</div>'
  );
  var box = $('#panel');
  if (!box) return;
  box.querySelectorAll('[data-pick]').forEach(function (el) {
    el.addEventListener('click', function () {
      var id = el.getAttribute('data-pick');
      var c = peek.filter(function (x) { return x.id === id; })[0];
      if (c) take(c);
    });
  });
  var skip = $('#starSkip');
  if (skip) skip.addEventListener('click', closePanel);
}

// 观星者（主动）：看顶 6 张，选对子 / 顺子，并指定给谁
function skillStargaze() {
  var p = G.players[G.turn];
  if (p.starCd > 0) { toast('观星者还在冷却'); return; }
  if (!G.tavern.length) { toast('酒馆空了'); return; }
  var peek = G.tavern.slice(-6);
  var groups = starGroups(peek);
  if (!HAS_DOM) return;

  function apply(group, target) {
    group.cards.forEach(function (c) {
      var idx = G.tavern.indexOf(c);
      if (idx >= 0) G.tavern.splice(idx, 1);
      target.hand.push(c);
    });
    p.starCd = 5;
    G.selected = {};
    FX.drawTo(G.players.indexOf(target), group.cards.length);
    addLog('<b>🔭 观星者</b>：取走 ' + group.cards.map(cardLabel).join(' + ') +
      '，交给 ' + target.name + '。', 'good');
    closePanel();
    render();
  }

  var cardsHtml = '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-bottom:16px">' +
    peek.map(function (c) {
      return '<div style="--cw:72px">' + cardHTML(c) + '</div>';
    }).join('') + '</div>';
  var optsHtml = '';
  if (groups.length) {
    groups.forEach(function (g, gi) {
      if (G.numPlayers <= 1) {
        optsHtml += '<div style="margin:8px 0"><button class="btn" data-group="' + gi + '" data-target="' + G.turn + '">' + g.label + '</button></div>';
      } else {
        optsHtml += '<div style="margin:8px 0;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
          '<span style="color:#d8cba8;font-size:13px;align-self:center">' + g.label + ' →</span>' +
          G.players.map(function (pl, pi) {
            return '<button class="btn" data-group="' + gi + '" data-target="' + pi + '">给 ' + pl.name + '</button>';
          }).join('') + '</div>';
      }
    });
  } else {
    optsHtml = '<div style="color:#b9ae95;font-size:13px;text-align:center">这 6 张里没有对子，也没有顺子。</div>';
  }

  openPanel(
    '<div style="max-width:640px;text-align:center">' +
      '<div style="font-size:18px;font-weight:800;color:#e8d8a8;margin-bottom:8px">🔭 观星者</div>' +
      '<div style="color:#b9ae95;font-size:13px;margin-bottom:12px">酒馆顶的 6 张牌 —— 选一组带走（对子和顺子只能选一种）。</div>' +
      cardsHtml + optsHtml +
      '<div style="margin-top:18px"><button class="btn" id="starClose">放回酒馆</button></div>' +
    '</div>'
  );
  var box = $('#panel');
  if (!box) return;
  box.querySelectorAll('[data-group]').forEach(function (el) {
    el.addEventListener('click', function () {
      var gi = Number(el.getAttribute('data-group'));
      var ti = Number(el.getAttribute('data-target'));
      var g = groups[gi];
      if (g) apply(g, G.players[ti]);
    });
  });
  var close = $('#starClose');
  if (close) close.addEventListener('click', function () {
    p.starCd = 5;
    closePanel();
    render();
  });
}

// 从顶 6 张里找出可选的顺子 / 对子
function starGroups(peek) {
  var byOrder = {};
  peek.forEach(function (c) {
    var o = rankOrder(c);
    if (o > 0) (byOrder[o] = byOrder[o] || []).push(c);
  });
  var groups = [];
  var nums = Object.keys(byOrder).map(Number).filter(function (o) {
    return byOrder[o].some(function (c) { return /^\d+$/.test(c.rank); });
  }).sort(function (a, b) { return a - b; });
  var bestRun = [], run = [];
  for (var i = 0; i < nums.length; i++) {
    if (i > 0 && nums[i] === nums[i - 1] + 1) run.push(nums[i]);
    else run = [nums[i]];
    if (run.length > bestRun.length) bestRun = run.slice();
  }
  if (bestRun.length >= 3) {
    var runCards = bestRun.map(function (o) {
      var list = byOrder[o];
      return list.filter(function (c) { return /^\d+$/.test(c.rank); })[0] || list[0];
    });
    groups.push({ cards: runCards, label: '顺子 ' + runCards.map(cardLabel).join(' ') });
  }
  Object.keys(byOrder).forEach(function (o) {
    var list = byOrder[o];
    if (list.length >= 2) {
      groups.push({ cards: list.slice(0, 2), label: '对子 ' + list.slice(0, 2).map(cardLabel).join(' ') });
    }
  });
  return groups;
}

// 豪赌之王（主动）：掷骰，赌下一手
function skillGambler() {
  var p = G.players[G.turn];
  if (p.gamblerCd > 0) { toast('豪赌之王还在冷却'); return; }
  var roll = rollDice(p);
  p.gamblerCd = 6;
  if (roll <= 4) {
    p.nextPlayMult = 0.5;
    addLog('<b>🎲 豪赌之王</b>：🎲' + roll + ' —— 下一手伤害 ×0.5。', 'bad');
  } else if (roll === 5) {
    p.nextPlayMult = 1;
    addLog('<b>🎲 豪赌之王</b>：🎲5 —— 不赚不赔，下一手 ×1。', 'dim');
  } else {
    p.nextPlayMult = 6;
    if (!hasUpgrade('masochist', p)) G.gambleIgnore = true;
    var drew = 0;
    for (var i = 0; i < 6; i++) {
      if (handCount(p) >= limitOf(p)) break;
      if (!G.tavern.length) break;
      p.hand.push(G.tavern.pop());
      drew++;
    }
    var back = 0;
    for (var k = 0; k < 6 && G.discard.length; k++) {
      var idx = Math.floor(Math.random() * G.discard.length);
      G.tavern.push(G.discard.splice(idx, 1)[0]);
      back++;
    }
    shuffle(G.tavern);
    addLog('<b>🎲 豪赌之王</b>：🎲' + roll + ' —— 下一手 ×6' +
      (G.gambleIgnore ? '，本回合无视反击' : '（受虐狂：反击照吃）') +
      '，摸 ' + drew + ' 张，' + back + ' 张弃牌回酒馆。', 'big');
    if (drew) FX.drawTo(G.turn, drew);
  }
  G.selected = {};
  render();
}

// The World：全员各出一张，然后一起结算
function skillTheworld() {
  G.twActivator = G.turn;
  G.twOrder = [];
  for (var i = 0; i < G.numPlayers; i++) G.twOrder.push((G.turn + i) % G.numPlayers);
  G.twPos = 0;
  G.twPicks = [];
  addLog('<b>⏳ The World</b>：时间被按住了 —— 全员各出一张牌，然后一起炸开。', 'big');
  Sound.play('boss');
  if (HAS_DOM) {
    var el = document.querySelector('.main');
    if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  }
  twNext();
}

function twTake(pi, card) {
  var p = G.players[pi];
  removeFromHand(p, [card]);
  G.twPicks.push({ pi: pi, card: card });
  G.twPos++;
  addLog('<b>' + p.name + '</b> 同步打出 ' + cardLabel(card) + '。', 'dim');
  twNext();
}

function twNext() {
  if (!G || G.phase === 'over') return;
  while (G.twPos < G.twOrder.length) {
    var pi = G.twOrder[G.twPos];
    var p = G.players[pi];
    var opts = p.hand.filter(function (c) { return c.type !== 'joker'; });
    if (!opts.length) {
      addLog(p.name + ' 手里没有能同步的牌，空过。', 'dim');
      G.twPos++;
      continue;
    }
    if (p.ai) {
      var pick = opts.slice().sort(function (a, b) { return b.value - a.value; })[0];
      twTake(pi, pick);
      return;
    }
    G.phase = 'theworld';
    G.twWho = pi;
    G.selected = {};
    render();
    return;
  }
  resolveTheworld();
}

function resolveTheworld() {
  if (!G) return;
  var picks = G.twPicks || [];
  G.twPicks = [];
  G.twWho = -1;
  G.phase = 'play';
  if (!picks.length) { endTurn(); return; }

  var cards = picks.map(function (x) { return x.card; });
  cards.forEach(function (c) { G.playArea.push(c); });

  var total = 0;
  var suitSet = [];
  var seen = {};
  cards.forEach(function (c) {
    var v = c.value;
    if (hasUpgrade('heavyblade') && c.suit === 'C' && c.type !== 'ace' && v <= 5) v = 5;
    total += v;
    if (c.suit && !seen[c.suit]) { seen[c.suit] = true; suitSet.push(c.suit); }
  });
  picks.forEach(function (x) {
    if (hasUpgrade('strong', G.players[x.pi])) total += 3;
  });

  var voidImmuneAll = !!(G.monarch && G.monarch.isVoid && !G.monarch.suitImmuneOff);
  var immuneSuit = (G.monarch && !G.monarch.isVoid && G.monarch.immune) ? G.monarch.card.suit : null;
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
      addLog(hasUpgrade('heavyblade') ? '重剑无锋：梅花伤害 ×3。' : '梅花：伤害翻倍。', 'good');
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
  dmg = Math.ceil(dmg * 1.2);
  G.monarch.hp -= dmg;
  FX.damage(dmg);
  addLog('<b>⏳ The World</b>：同步结算 —— 总值 <b>' + total + '</b>，伤害 ×1.2，对 ' +
    cardLabel(G.monarch.card) + ' 造成 <b class="dmg">' + dmg + '</b> 点。', 'big');
  Sound.play('hit');

  if (G.monarch.hp <= 0) {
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
  render();
  endTurn();
}

function skillStarburst() {
  var p = G.players[G.turn];
  p.starCharge = 2;
  addLog('<b>✨ 星爆气流斩</b>：' + p.name + ' 开始蓄力 —— 本回合和下回合只能让过，第 3 回合手起刀落。', 'big');
  Sound.play('strike');
  render();
}

function skillChargefist() {
  var player = G.players[G.turn];
  var pile = G.chargePile.slice();
  if (!pile.length) { toast('还没有攒下挡反击的牌'); return; }
  G.chargePile = [];
  pile.forEach(function (c) { G.playArea.push(c); });
  var total = pile.reduce(function (s, c) { return s + c.value; }, 0);
  var suits = [];
  pile.forEach(function (c) { if (c.suit && suits.indexOf(c.suit) < 0) suits.push(c.suit); });
  var dmg = Math.ceil(total * 2 * damageMult(suits));
  if (G.monarch.isVoid) dmg = Math.ceil(dmg * voidDmgFactor(suits));
  // 触发全部打出的花色
  var shieldGain = 0;
  suits.forEach(function (s) {
    var skill = SUITS[s].skill;
    if (skill === 'shield') {
      var sg = total * (hasUpgrade('shielder') ? 2 : 1);
      shieldGain += sg;
      addLog('蓄意轰拳 · 黑桃：护盾 +<b>' + sg + '</b>。', 'good');
    } else if (skill === 'heal') {
      healFromDiscard(total * (hasUpgrade('monk') ? 2 : 1));
    } else if (skill === 'draw') {
      drawToAll(total * (hasUpgrade('friends') ? 2 : 1));
    } else if (skill === 'strike') {
      addLog('蓄意轰拳 · 梅花：伤害翻倍。', 'good');
    }
  });
  G.shield += shieldGain;
  G.need = 0;
  G.monarch.hp -= dmg;
  FX.damage(dmg);
  addLog('<b>👊 蓄意轰拳</b>：' + player.name + ' 把攒下的 ' + pile.length + ' 张挡牌（' + total +
    ' 点）全砸回去 —— 伤害 <b class="dmg">' + dmg + '</b>（×2、触发全部花色），这一击也一并挡下了。', 'big');
  Sound.play('hit');
  if (G.monarch.hp <= 0) {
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
  G.phase = 'play';
  endTurn();
}

function skillDoom() {
  G.doomTurns = 3;
  G.doomSaved = false;
  G.doomPlayer = G.turn;
  G.doomPlays = 0;
  G.doomCover = 0;
  addLog('<b>💀 大灭</b>：三回合不再弃牌抵御 —— 每回合三刀，倍率 1 / 1.5 / 2，打出去的牌自己就是盾；挡不住时它替你咽下这一击。', 'big');
  Sound.play('hurt');
  render();
}

function skillSoulblade() {
  var picked = [];
  for (var i = G.discard.length - 1; i >= 0 && picked.length < 6; i--) {
    if (G.discard[i].type === 'joker') continue;
    picked.push(G.discard[i]);
  }
  if (!picked.length) { toast('弃牌堆里没有能用的牌'); return; }
  G.discard = G.discard.filter(function (c) { return picked.indexOf(c) < 0; });
  picked.reverse();
  addLog('<b>⚔ 死灵召唤</b>：弃牌堆顶的 ' + picked.length + ' 张牌从灰里站了起来 —— ' +
    picked.map(cardLabel).join(' + ') + '，伤害 ×2。', 'big');
  Sound.play('strike');
  resolvePlay(picked, { noPet: true, dmgBoost: 2 });
}

function cdReady(id) {
  var p = G.players[G.turn];
  return !(p && p.skillCd && p.skillCd[id] > 0);
}
function cdWhy(id) {
  var p = G.players[G.turn];
  var n = p && p.skillCd ? (p.skillCd[id] || 0) : 0;
  return n > 0 ? '冷却还剩 ' + n + ' 回合' : '现在用不了';
}
function treasurePool() {
  return G.tavern.concat(G.discard).filter(function (c) {
    return c.rank === 'J' || c.rank === 'Q' || c.rank === 'K';
  });
}

// 败者食尘：全队挡不住时免死一次
function tryDust(reason) {
  for (var i = 0; i < G.players.length; i++) {
    var p = G.players[i];
    if (!hasUpgrade('dust', p)) continue;
    p.skillCd = p.skillCd || {};
    if (p.skillCd.dust > 0) continue;
    p.skillCd.dust = 9;
    G.tavern = G.tavern.concat(G.discard);
    G.discard = [];
    shuffle(G.tavern);
    G.players.forEach(function (pl) {
      while (handCount(pl) < limitOf(pl) && G.tavern.length) pl.hand.push(G.tavern.pop());
    });
    addLog('<b>⌛ 败者食尘</b>：时间倒回去了 —— ' + reason + '，弃牌堆洗回酒馆，全员手牌补满。', 'big');
    Sound.play('void');
    render();
    return true;
  }
  return false;
}

// 王之财宝：投影所有君主牌
function skillTreasure() {
  var pool = treasurePool();
  if (!pool.length) { toast('场上没有可投影的君主牌'); return; }
  var bySuit = {};
  var total = 0;
  pool.forEach(function (c) {
    var v = c.type === 'champion' ? c.value * 1.5 : c.value * 0.5;
    total += v;
    if (c.suit) bySuit[c.suit] = (bySuit[c.suit] || 0) + v;
  });
  total = Math.ceil(total);
  // 只按实际出现过的花色触发（例：全是红桃就只触发红桃）
  var suitKeys = Object.keys(bySuit);
  var dmg = Math.ceil(total * damageMult(suitKeys));
  if (G.monarch.isVoid) dmg = Math.ceil(dmg * voidDmgFactor(suitKeys));
  Object.keys(bySuit).forEach(function (s) {
    var sv = Math.ceil(bySuit[s]);
    if (s === 'S') G.shield += sv * (hasUpgrade('shielder') ? 2 : 1);
    else if (s === 'H') healFromDiscard(sv * (hasUpgrade('monk') ? 2 : 1));
    else if (s === 'D') drawToAll(sv * (hasUpgrade('friends') ? 2 : 1));
  });
  G.monarch.hp -= dmg;
  FX.damage(dmg);
  addLog('<b>💰 王之财宝</b>：' + pool.length + ' 位君主的投影齐射 —— 伤害 <b class="dmg">' + dmg +
    '</b>，并触发它们的花色。', 'big');
  Sound.play('strike');
  if (G.monarch.hp <= 0) {
    if (G.monarch.isVoid && G.monarch.bossPhase === 1) {
      voidPhase2('hp');
    } else {
      var exactT = G.monarch.hp === 0;
      defeatMonarch(exactT);
      render();
      if (maybeOfferUpgrade()) return;
      continueTurn();
      return;
    }
  }
  if (autoTalkCheck()) { render(); if (maybeOfferUpgrade()) return; continueTurn(); return; }
  endTurn();
}

// 潮涌潮枯：3 回合的防御姿态
function skillTide() {
  var p = G.players[G.turn];
  p.tideTurns = 3;
  p.tidePlayed = 0;
  G.tideCover = 0;
  addLog('<b>🌊 潮涌潮枯</b>：' + p.name + ' 把潮水压了上来 —— 3 回合里出牌只作抵御、反击 ×1.5，队友手牌点数会上涨。', 'big');
  Sound.play('void');
  render();
}

// 命运左轮：掷 3 枚骰子
function skillRevolver() {
  var p = G.players[G.turn];
  var sides = p.diceSides || 6;
  var r1 = 1 + Math.floor(Math.random() * sides);
  var r2 = 1 + Math.floor(Math.random() * sides);
  var r3 = 1 + Math.floor(Math.random() * sides);
  var sum = r1 + r2 + r3;
  if (sum <= 6) { p.turnDmgMult = 0.1; addLog('<b>🔫 命运左轮</b>：🎲' + r1 + '+' + r2 + '+' + r3 + ' = ' + sum + ' —— 本回合伤害 ×0.1。', 'bad'); }
  else if (sum <= 12) { p.turnDmgMult = 0.5; addLog('<b>🔫 命运左轮</b>：🎲' + sum + ' —— 本回合伤害 ×0.5。', 'bad'); }
  else if (sum <= 18) { p.turnDmgMult = 1.2; addLog('<b>🔫 命运左轮</b>：🎲' + sum + ' —— 本回合伤害 ×1.2。', 'good'); }
  else if (sum <= 24) {
    p.turnDmgMult = 1.5;
    p.extraPlays = 1;
    addLog('<b>🔫 命运左轮</b>：🎲' + sum + ' —— 本回合伤害 ×1.5，可以出牌两次。', 'good');
  } else {
    p.turnDmgMult = 4;
    p.extraPlays = 2;
    if (!hasUpgrade('masochist', p)) G.gambleIgnore = true;
    addLog('<b>🔫 命运左轮</b>：🎲' + sum + ' —— 本回合伤害 ×4，可以出牌三次' +
      (G.gambleIgnore ? '，无视反击！' : '（受虐狂：反击照吃）。'), 'big');
  }
  render();
}

// 命运抽卡：弃光手牌，从酒馆/弃牌堆选 7 张
function skillFate() {
  var p = G.players[G.turn];
  var pool = G.tavern.concat(G.discard);
  if (!pool.length) { toast('没有牌可抽'); return; }
  if (!HAS_DOM) return;
  var chosen = [];
  function panelHtml() {
    var cards = pool.map(function (c) {
      return '<div data-fate="' + c.id + '" class="fate-pick' + (chosen.indexOf(c.id) >= 0 ? ' on' : '') +
        '" style="--cw:64px">' + cardHTML(c) + '</div>';
    }).join('');
    return '<div style="max-width:760px;text-align:center">' +
      '<div style="font-size:18px;font-weight:800;color:#e8d8a8;margin-bottom:8px">🃏 命运抽卡</div>' +
      '<div style="color:#b9ae95;font-size:13px;margin-bottom:12px">弃光手牌，从酒馆/弃牌堆里任选 7 张（已选 <b id="fateCount">' + chosen.length + '</b>/7）。</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-height:56vh;overflow:auto">' + cards + '</div>' +
      '<div style="margin-top:16px"><button class="btn primary" id="fateOk"' + (chosen.length === 7 ? '' : ' disabled') + '>确认抽卡</button> ' +
      '<button class="btn" id="fateCancel">取消</button></div>' +
      '</div>';
  }
  function refresh() {
    openPanel(panelHtml());
    var box = $('#panel');
    if (!box) return;
    box.querySelectorAll('[data-fate]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-fate');
        var i = chosen.indexOf(id);
        if (i >= 0) chosen.splice(i, 1);
        else if (chosen.length < 7) chosen.push(id);
        refresh();
      });
    });
    var ok = $('#fateOk');
    if (ok) ok.addEventListener('click', function () {
      if (chosen.length !== 7) return;
      p.hand.forEach(function (c) { G.discard.push(c); });
      p.hand = [];
      chosen.forEach(function (id) {
        var c = pool.filter(function (x) { return x.id === id; })[0];
        if (!c) return;
        var ti = G.tavern.indexOf(c);
        if (ti >= 0) { G.tavern.splice(ti, 1); return p.hand.push(c); }
        var di = G.discard.indexOf(c);
        if (di >= 0) { G.discard.splice(di, 1); p.hand.push(c); }
      });
      p.turnDmgMult = 1.2;
      p.fateDone = true;
      addLog('<b>🃏 命运抽卡</b>：' + p.name + ' 换了 7 张牌，本回合伤害 ×1.2。', 'big');
      closePanel();
      render();
    });
    var cancel = $('#fateCancel');
    if (cancel) cancel.addEventListener('click', closePanel);
  }
  refresh();
}

function renderSkillBar() {
  var bar = $('#skillBar');
  if (!bar) return;
  if (!G) { bar.innerHTML = ''; return; }

  var owned = ACTIVE_SKILLS.filter(function (s) { return hasUpgrade(s.id); });
  if (!owned.length) { bar.innerHTML = ''; return; }

  var canPlayPhase = G.phase === 'play';
  var canDamagePhase = G.phase === 'damage';
  var html = '';
  owned.forEach(function (s, si) {
    var used = !!G.skillUse[s.id];
    var phaseOk = canPlayPhase || (s.damageOnly && canDamagePhase && G.turn === G.chargeOwner);
    if (s.damageOnly) phaseOk = canDamagePhase;
    if (s.phases) {
      phaseOk = s.phases.indexOf(G.phase) >= 0 &&
        (G.phase !== 'damage' || G.turn === G.chargeOwner);
    }
    var ok = !used && phaseOk && !isAITurn() && s.ready();
    var title = used ? '这一局已经用过了'
      : (!phaseOk ? (s.phases ? '只能在出牌 / 被反击时用' : (s.damageOnly ? '只能在被反击时用' : '只能在你的出牌阶段用'))
        : (ok ? s.tip : (s.why ? s.why() : s.tip)));
    var label = '<i class="skill-key">' + (si < 9 ? (si + 1) : '·') + '</i>' + s.icon + ' ' + s.name + (s.label ? s.label() : '');
    html += '<button class="skill-btn' + (used ? ' used' : '') + '" data-skill="' + s.id + '"' +
      (ok ? '' : ' disabled') + ' title="' + title.replace(/"/g, '') + '">' +
      label + (used ? '<i>已用</i>' : '') + '</button>';
  });
  bar.innerHTML = html;
}

function useSkill(id, byAI) {
  if (!G) return false;
  if (!byAI && isAITurn()) { toast('等鱼宝打完这一手'); return false; }
  var s = null;
  for (var i = 0; i < ACTIVE_SKILLS.length; i++) {
    if (ACTIVE_SKILLS[i].id === id) { s = ACTIVE_SKILLS[i]; break; }
  }
  if (!s || !hasUpgrade(id)) return false;
  // 蓄意轰拳：出牌阶段 / 被反击时都能用；其余主动只在出牌阶段
  if (s.damageOnly) {
    if (G.phase !== 'damage') { toast('只能在被反击时用'); return false; }
  } else if (s.phases) {
    if (s.phases.indexOf(G.phase) < 0) { toast('只能在出牌 / 被反击时用'); return false; }
    if (G.phase === 'damage' && G.turn !== G.chargeOwner) { toast('这不是你攒下的牌'); return false; }
  } else if (G.phase !== 'play') {
    return false;
  }
  if (G.skillUse[id]) { toast('这一局已经用过了'); return false; }
  var u = G.players[G.turn];
  if (s.cd && u && (u.skillCd[id] || 0) > 0) {
    toast((s.name || id) + ' 冷却还剩 ' + u.skillCd[id] + ' 回合'); return false;
  }
  if (!s.ready()) { toast(s.why ? s.why() : '现在用不了'); return false; }
  if (s.once) G.skillUse[id] = true;
  if (s.cd && u) u.skillCd[id] = s.cd;
  s.act();
  if (!s.attack && G.phase === 'play') {
    addLog('—— 主动技能不算行动，继续出牌。', 'dim');
  }
  render();
  return true;
}
