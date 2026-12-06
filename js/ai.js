// js/ai.js — 鱼宝 AI 队友策略、评分、小丑/技能决策与台词
'use strict';

/* ============================ 鱼宝 AI ============================ */

var AI_LINES = {
  kill: ['收下了。', '这颗头我拿了。', '下一个。'],
  draw: ['我续一下手牌。', '先补两张。', '摸点东西。'],
  shield: ['先架个盾。', '这刀我挡。', '盾先立着。'],
  heavy: ['来点狠的。', '看这个。', '这波不小。'],
  normal: ['这个我来。', '交给我。', '先这样打。'],
  pass: ['这轮我先不动。', '等等，我让过。'],
  hurt: ['我扛。', '有点疼。', '顶得住。'],
  joker: ['免疫是吧？撕了。', '这层壳我先拆了。', '不陪你玩了。'],
  talk: ['要不……别打了？', '给你个活命的机会。', '把剑放下吧。']
};

function aiSay(kind) {
  if (!G || Math.random() < 0.5) return;
  var arr = AI_LINES[kind];
  if (!arr || !arr.length) return;
  addLog('<b class="ai">鱼宝</b>：' + arr[Math.floor(Math.random() * arr.length)], 'ai');
}

function isAITurn() {
  return !!(G && G.players && G.players[G.turn] && G.players[G.turn].ai);
}

function scheduleAI(fn, delay) {
  if (!G) return;
  if (G.aiTimer) clearTimeout(G.aiTimer);
  G.aiTimer = setTimeout(function () {
    G.aiTimer = null;
    if (!G || G.phase === 'over') return;
    fn();
  }, delay || 800);
}

function maybeScheduleAI(delay) {
  if (!isAITurn()) return;
  G.aiThinking = true;
  scheduleAI(function () {
    G.aiThinking = false;
    aiAct();
  }, delay || 900);
}

function aiTotalOf(cards) {
  var s = 0;
  for (var i = 0; i < cards.length; i++) s += cards[i].value;
  return s;
}

function aiNCombos(arr, k) {
  var out = [];
  (function walk(start, cur) {
    if (cur.length === k) { out.push(cur.slice()); return; }
    for (var i = start; i < arr.length; i++) {
      cur.push(arr[i]); walk(i + 1, cur); cur.pop();
    }
  })(0, []);
  return out;
}

function aiCombosOf(hand) {
  var out = [];
  var i;
  for (i = 0; i < hand.length; i++) out.push([hand[i]]);

  var byRank = {};
  for (i = 0; i < hand.length; i++) {
    var c = hand[i];
    if (c.type === 'ace' || c.type === 'joker') continue;
    if (!byRank[c.rank]) byRank[c.rank] = [];
    byRank[c.rank].push(c);
  }
  for (var r in byRank) {
    var arr = byRank[r];
    for (var n = 2; n <= arr.length; n++) {
      var groups = aiNCombos(arr, n);
      for (var g = 0; g < groups.length; g++) {
        // 格斗家无视「连招总值 ≤10」的限制
        if (hasUpgrade('brawler') || aiTotalOf(groups[g]) <= 10) out.push(groups[g]);
      }
    }
  }

  var aces = hand.filter(function (c) { return c.type === 'ace'; });
  var others = hand.filter(function (c) { return c.type !== 'ace' && c.type !== 'joker'; });
  aces.forEach(function (a) {
    others.forEach(function (o) { out.push([a, o]); });
  });
  return out;
}

function aiEvalPlay(cs, who) {
  var pl = who || G.players[G.turn];
  var pi = G.players.indexOf(pl);
  if (cs.length === 1 && cs[0].type === 'joker') {
    return { joker: true, total: 0, dmg: 0, draw: 0, heal: 0, shield: 0, strike: false, suits: [] };
  }
  var total = aiTotalOf(cs);
  if (hasUpgrade('necromancer', pl)) total += Math.min(10, pl.necroStacks || 0);
  if (hasUpgrade('strong', pl) && cs.length) total += 3;
  if (hasUpgrade('pushup', pl) && cs.length) total += 1;
  var isRedPlay = cs.some(function (c) {
    return c.suit && SUITS[c.suit] && SUITS[c.suit].color === 'red';
  });
  if (hasUpgrade('assassin', pl) && !isRedPlay) total = Math.ceil(total * 1.2);
  var suits = [];
  var seen = {};
  cs.forEach(function (c) {
    if (c.suit && !seen[c.suit]) { seen[c.suit] = 1; suits.push(c.suit); }
  });
  // 花色免疫破掉之后（小丑撕壳 / 邪异被破壳），被免疫的花色重新算数
  var immuneAll = !!(G.monarch.isVoid && !G.monarch.suitImmuneOff);
  var immune = (!G.monarch.isVoid && G.monarch.immune && !G.monarch.suitImmuneOff) ? G.monarch.card.suit : null;
  var active = suits.filter(function (s) { return !immuneAll && s !== immune; });
  var strike = active.indexOf('C') >= 0;

  // 和 calcDamage 对齐：把出牌者自己的技能倍率也算进去，避免「以为刚好、实际打过头」
  var mult = 1;
  var hasC = active.indexOf('C') >= 0;
  var hasH = active.indexOf('H') >= 0;
  var hasD = active.indexOf('D') >= 0;
  var hasS = active.indexOf('S') >= 0;
  if (hasC) mult *= hasUpgrade('heavyblade', pl) ? 3 : 2;
  if (hasH && hasUpgrade('monk', pl)) mult *= 2;
  if (hasD && hasUpgrade('friends', pl)) mult *= 1.5;
  if (hasS && hasUpgrade('shielder', pl)) mult *= 1.5;
  if (hasUpgrade('brute', pl)) mult *= 1.5;
  if (hasUpgrade('squat', pl)) mult *= 1.1;
  if (hasUpgrade('aircon', pl) && cs.length === 1) {
    mult *= 1.2;
    if (cs[0].rank === 'K') mult *= 1.5;
  }
  if (hasUpgrade('onepunch', pl)) {
    mult *= 3;
    if (cs.length === 1 && cs[0].rank === 'K') mult *= 2;
  }
  // 四象共鸣：按这一手的实花色数
  if (hasUpgrade('fourelem', pl)) {
    var sn = suits.length;
    mult *= sn >= 4 ? 2 : (sn === 3 ? 1.5 : (sn === 2 ? 1.2 : 1));
  }
  if (G.drunkActive && pi === G.drunkPlayer) mult *= 3;
  // SSR 只会在邪异之源前拿到，前面的 J/Q/K 用不上这档倍率
  if (G.monarch.isVoid && G.doomTurns > 0 && pi === G.doomPlayer) {
    mult *= [1, 1.5, 2][Math.min(G.doomPlays || 0, 2)];
  }
  var est = Math.ceil(total * mult);
  // 一鸣惊人 / 豪赌：只给本人算
  if (pl === G.players[G.turn]) {
    if (hasUpgrade('silentstrike', pl) && (pl.silentTokens || 0) > 0) {
      est = Math.ceil(est * (1 + pl.silentTokens));
    }
    if (pl.nextPlayMult && pl.nextPlayMult !== 1) est = Math.ceil(est * pl.nextPlayMult);
  }
  // 左右互搏只对「当前这一手是本人第 2 刀」生效；估算下一位玩家的起手时按 0 算
  if (pl === G.players[G.turn] && hasUpgrade('bloodthirst', pl) && G.attacksThisTurn === 1 &&
      !(G.doomTurns > 0 && pi === G.doomPlayer)) est = Math.ceil(est * 1.2);
  if (pl && pl.halfDmg) est = Math.ceil(est * 0.5);
  var aiIgnoreVoid = !!(hasUpgrade('onepunch', pl) &&
    cs.some(function (c) { return c.value >= 5; }));
  if (G.monarch.isVoid && !aiIgnoreVoid) est = Math.ceil(est * voidDmgFactor(active));

  return {
    joker: false,
    total: total,
    dmg: est,
    draw: active.indexOf('D') >= 0 ? total : 0,
    heal: active.indexOf('H') >= 0 ? total : 0,
    shield: active.indexOf('S') >= 0 ? total : 0,
    strike: strike,
    suits: suits
  };
}

// 某个玩家手里有没有「刚好打死 = 感化」的一手
function aiCanTameExactly(pl, hp) {
  if (!pl || hp <= 0) return false;
  var combos = aiCombosOf(pl.hand);
  for (var i = 0; i < combos.length; i++) {
    var cs = combos[i];
    if (cs.length === 1 && cs[0].type === 'joker') continue;
    if (aiEvalPlay(cs, pl).dmg === hp) return true;
  }
  return false;
}

// 让过这一手，把「刚好感化」的机会留给下一位人类玩家
function aiShouldPassForHuman() {
  var m = G.monarch;
  if (!m || m.isVoid || m.hp <= 0) return false;
  var me = G.players[G.turn];
  if (aiCanTameExactly(me, m.hp)) return false;      // 自己能感化，自己来
  var next = G.players[(G.turn + 1) % G.players.length];
  if (!next || next === me || next.ai) return false; // 下一位得是人类
  if (!aiCanTameExactly(next, m.hp)) return false;

  // 让过要弃牌挡反击；弃完如果全队都没方片，就会断摸牌，别让
  var gap = Math.max(0, m.atk - G.shield);
  if (gap <= 0) return true;
  var d = aiPickDiscard(me.hand, gap);
  if (!d) return false; // 挡不住，让过会直接输
  var discardIds = d.map(function (c) { return c.id; });
  for (var k = 0; k < G.players.length; k++) {
    var pl = G.players[k];
    for (var h = 0; h < pl.hand.length; h++) {
      var c = pl.hand[h];
      if (c.suit !== 'D') continue;
      if (k === G.turn && discardIds.indexOf(c.id) >= 0) continue;
      return true;
    }
  }
  return false;
}

// 张数最少、总值最小的弃牌方案
function aiPickDiscard(hand, need) {
  if (need <= 0) return [];
  var n = hand.length;
  if (n === 0) return null;
  var best = null;
  for (var mask = 1; mask < (1 << n); mask++) {
    var sum = 0, cnt = 0;
    for (var i = 0; i < n; i++) if (mask & (1 << i)) { sum += hand[i].value; cnt++; }
    if (sum < need) continue;
    if (!best || cnt < best.cnt || (cnt === best.cnt && sum < best.sum)) {
      best = { mask: mask, sum: sum, cnt: cnt };
    }
  }
  if (!best) return null;
  var out = [];
  for (var j = 0; j < n; j++) if (best.mask & (1 << j)) out.push(hand[j]);
  return out;
}

function aiChoosePlay() {
  var p = G.players[G.turn];
  var hand = p.hand;
  if (p.starCharge > 0) return null; // 星爆蓄力中只能让过
  if (!hand.length) return null;
  var m = G.monarch;
  var all = aiCombosOf(hand);
  if (!all.length) return null;

  var evaluated = all.map(function (cs) {
    return { cs: cs, e: aiEvalPlay(cs) };
  });

  var jokers = evaluated.filter(function (x) { return x.e.joker; });
  var normal = evaluated.filter(function (x) { return !x.e.joker; });

  if (!normal.length) return null;

  var exact = normal.filter(function (x) { return x.e.dmg === m.hp; });
  // 邪异之源不用感化，也别「精确控血」—— 下死手往死里打
  if (exact.length && !m.isVoid) {
    exact.sort(function (a, b) { return a.cs.length - b.cs.length; });
    return exact[0].cs;
  }

  var next = G.players[(G.turn + 1) % G.players.length];
  var nextHuman = (next && next !== G.players[G.turn] && !next.ai) ? next : null;
  var talkAny = !m.isVoid && G.players.some(function (p) { return hasUpgrade('talk', p); });
  var talkAvail = talkAny && m.hp > 0 && m.hp <= 6;

  // 铺路：打一张不致命的牌，把血量留成「下一位人类刚好能感化」或「≤6 交给口才」
  // 前提是这一手之后自己还挡得住反击
  function setupValue(x) {
    var hpAfter = m.hp - x.e.dmg;
    if (hpAfter <= 0) return -1;
    var need = Math.max(0, m.atk - (G.shield + x.e.shield));
    if (need > 0) {
      var afterHand = hand.filter(function (h) { return x.cs.indexOf(h) < 0; });
      if (!aiPickDiscard(afterHand, need)) return -1;
    }
    if (nextHuman && aiCanTameExactly(nextHuman, hpAfter)) return 100;
    if (talkAny && hpAfter <= 6) return 55;
    return 0;
  }
  var setupPick = null, setupBest = 0;
  normal.forEach(function (x) {
    var v = setupValue(x);
    if (v > setupBest) { setupBest = v; setupPick = x; }
  });

  var kill = normal.filter(function (x) { return x.e.dmg > m.hp; });
  // 有口才、BOSS 又到了可劝降的血线：别急着补刀，优先「刚好打死」或「留一口气劝降」
  if (kill.length && !m.isVoid) {
    // 能铺路让下一位人类刚好感化 / 触发口才，就先别把 BOSS 打死
    if (setupPick) return setupPick.cs;
    if (!talkAvail) {
      kill.sort(function (a, b) { return a.e.dmg - b.e.dmg; });
      return kill[0].cs;
    }
  }

  var handTotal = aiTotalOf(hand);
  var atk = m.atk;
  // 一拳超人：反击固定 1 点，AI 不用怕
  if (hasUpgrade('onepunch', p)) atk = 1;
  var gap = Math.max(0, atk - G.shield);
  var nP = G.numPlayers || 1;
  // 小丑撕掉花色免疫后，优先把这个刚解锁的花色用起来
  var freedSuit = (m && !m.isVoid && !m.immune && m.card) ? m.card.suit : null;

  var best = null, bestScore = -Infinity, bestSafe = false;
  var coverPick = null, coverBest = -Infinity;
  normal.forEach(function (x) {
    var after = hand.filter(function (h) { return x.cs.indexOf(h) < 0; });
    var afterTotal = aiTotalOf(after);
    var need = Math.max(0, atk - (G.shield + x.e.shield));

    // 这一手会摸到几张牌、大概值多少 —— 摸完的牌同样能拿来挡
    var ownDraw = x.e.draw ? Math.ceil(x.e.draw / nP) : 0;
    var drawVal = ownDraw * 5;
    var shortHand = afterTotal < need + 4;
    var safe = afterTotal + drawVal >= need;

    // 离「挡得住」还差多少：牌不够时，摸牌/加盾比多砍几点更值钱
    var cover = afterTotal + drawVal + x.e.shield;
    var coverScore = Math.min(cover, need) * 4 + Math.min(x.e.draw, 10) * 2.5 + x.e.shield * 0.5;
    if (coverScore > coverBest) { coverBest = coverScore; coverPick = x; }

    var d = aiPickDiscard(after, need);
    var loss = d ? aiTotalOf(d) : afterTotal;
    var holding = afterTotal + drawVal - loss;

    var score = x.e.dmg * (m.isVoid ? 2.2 : 1.0);
    // 手牌见底的时候，摸牌比多打几点伤害值钱（打邪异时优先输出）
    if (x.e.draw) score += Math.min(x.e.draw, 10) * (m.isVoid ? (shortHand ? 4.2 : 1.2) : (shortHand ? 5.5 : 2.6));
    if (x.e.heal) score += x.e.heal * 1.0;
    if (x.e.strike) score += x.e.dmg * 0.12;
    if (x.e.shield && gap > 0) score += Math.min(x.e.shield, gap) * (gap >= 10 ? 1.45 : 1.15);
    if (freedSuit && x.e.suits.indexOf(freedSuit) >= 0) score += 5;
    var sv = setupValue(x);
    if (sv > 0) score += sv;
    if (talkAvail) {
      if (x.e.dmg === m.hp) score += 70;
      else if (x.e.dmg > m.hp) score -= 90;
      else score += 20;
    }
    if (after.length <= 1) score -= 35;

    // 挡不挡得住：挡住了给点奖励，挡不住重罚
    if (safe) score += 10;
    else score -= 140;
    score -= loss * 0.45;
    score += Math.max(0, holding) * 0.12;

    if (score > bestScore) { bestScore = score; best = x; bestSafe = safe; }
  });

  // 邪异：挡不住的时候优先摸牌/加盾，别为了多砍几点把手牌打空
  if (m.isVoid && !bestSafe && coverPick) return coverPick.cs;
  // 保命阀：打出去挡不住、但让过能挡住 —— 那就让过（别为了输出把手牌打空）
  if (best && !bestSafe && handTotal >= gap) return null;
  return best ? best.cs : null;
}

// 手里的小丑牌值不值得现在撕掉君主的花色免疫
function aiFindJoker() {
  var p = G.players[G.turn];
  for (var i = 0; i < p.hand.length; i++) {
    if (p.hand[i].type === 'joker') return p.hand[i];
  }
  return null;
}

function aiWantsJoker() {
  if (!G || !G.monarch) return false;
  if (!aiFindJoker()) return false;
  var m = G.monarch;

  // 邪异之源：有壳就撕，两层都撕掉会逼它进二阶段
  if (m.isVoid) {
    return !m.suitImmuneOff || !m.dmgHalfOff;
  }

  // 这一手就能收掉 / 刚好感化：先打牌，别拿小丑去撕壳
  var p0 = G.players[G.turn];
  var plain = p0.hand.filter(function (c) { return c.type !== 'joker'; });
  var combos = aiCombosOf(plain);
  for (var ci = 0; ci < combos.length; ci++) {
    if (aiEvalPlay(combos[ci]).dmg >= m.hp) return false;
  }

  // 最后一个 K：全队只剩一张小丑、又可能撞上邪异时，留着给邪异破壳
  // 只有最后一位是方片 K（不撕壳几乎打不过）才例外
  var jokers = 0;
  G.players.forEach(function (pl) {
    pl.hand.forEach(function (c) { if (c.type === 'joker') jokers++; });
  });
  var finalK = G.defeated === TOTAL_MONARCHS - 1;
  var voidPossible = G.killCount <= 2;
  if (finalK && voidPossible && jokers <= 1 && m.card.suit !== 'D') return false;

  if (!m.immune) return false;
  // 壳已经被小丑撕掉了，别再浪费小丑
  if (m.suitImmuneOff) return false;
  // 小丑只花在「黑桃 / 方片」这两种最要命的免疫上：一个让人挡不住，一个让人摸不到牌
  if (m.card.suit !== 'S' && m.card.suit !== 'D') return false;
  var p = G.players[G.turn];

  var immune = G.monarch.card.suit;
  var atk = G.monarch.atk;
  var hand = p.hand;
  var best = 0;
  var sameSuit = false;

  for (var i = 0; i < hand.length; i++) {
    var c = hand[i];
    if (c.type === 'joker') continue;
    if (c.suit === immune) {
      sameSuit = true;
      if (c.value > best) best = c.value;
    }
  }
  if (!sameSuit) return false;

  var gap = Math.max(0, atk - G.shield);
  var handTotal = aiTotalOf(hand);

  if (immune === 'C') return best >= 6;                    // 翻倍：手里有像样的梅花
  if (immune === 'D') return hand.length <= 4 && best >= 5; // 手牌见底，要摸牌
  if (immune === 'H') return G.discard.length >= 8 && best >= 5; // 弃牌堆够厚，值得回收
  if (immune === 'S') {
    if (gap <= 0) return false;                            // 已经免伤，不用撕
    if (handTotal < atk) return best >= gap * 0.8;         // 危急：能补上就补
    return best >= Math.max(6, gap);                       // 平时：一张黑桃能补满缺口才打
  }
  return false;
}

// 鱼宝会不会想放主动技能（保守版：只放能救命的和能一锤定音的）
// 该不该开 The World：自己挡不住、这一手打完挡不住、或下一位队友挡不住
function aiWantsWorld() {
  if (!G || !G.monarch || !G.players) return false;
  if (G.skillUse.theworld) return false;
  var p = G.players[G.turn];
  if (!hasUpgrade('theworld', p)) return false;
  var m = G.monarch;
  var gap = Math.max(0, m.atk - G.shield);
  if (gap <= 0) return false;
  if (aiTotalOf(p.hand) < gap) return true;
  // SSR 只在邪异前拿到，这一场不用省：挡一次要弃掉大半手牌就直接停
  if (m.isVoid && aiTotalOf(p.hand) < gap * 1.6) return true;

  var pick = aiChoosePlay();
  if (pick && pick.length) {
    var after = p.hand.filter(function (c) { return pick.indexOf(c) < 0; });
    var need = Math.max(0, m.atk - (G.shield + aiEvalPlay(pick, p).shield));
    if (need > 0 && aiTotalOf(after) < need) return true;
  }

  var nxt = G.players[(G.turn + 1) % G.players.length];
  if (nxt && nxt !== p && !nxt.ai && aiTotalOf(nxt.hand) < gap) return true;
  return false;
}

function aiTrySkill() {
  if (!G || !isAITurn() || G.phase !== 'play') return false;
  var p = G.players[G.turn];
  var m = G.monarch;
  if (!m) return false;

  // 口才：BOSS 残血，直接劝
  if (hasUpgrade('talk') && !m.isVoid && !m.talked && m.hp > 0 && m.hp <= 4) {
    addLog('<b class="ai">鱼宝</b>：把剑放下吧。', 'ai');
    return useSkill('talk', true);
  }
  var talkTame = !m.isVoid && m.hp > 0 && m.hp <= 6 &&
    G.players.some(function (q) { return hasUpgrade('talk', q); });

  // 舍得：手里有很低的牌，换两张
  if (hasUpgrade('giveup') && p.giveupCd <= 0 && p.hand.length && handCount(p) < limitOf(p)) {
    var lowest = p.hand.slice().sort(function (a, b) { return a.value - b.value; })[0];
    if (lowest && lowest.value <= 3) return useSkill('giveup', true);
  }
  // 豪赌之王：手牌吃紧时赌一把
  if (hasUpgrade('gambler') && p.gamblerCd <= 0 && aiTotalOf(p.hand) < Math.max(12, m.atk)) {
    return useSkill('gambler', true);
  }
  // 星爆：AI 适配暂时关闭（现在使用只会进入蓄力）

  // The World：挡不住就停一下（自己也行、队友危险也行）
  if (aiWantsWorld()) {
    addLog('<b class="ai">鱼宝</b>：时间……停一下。', 'ai');
    return useSkill('theworld', true);
  }

  // 醉酒者：这一手已经够疼了，翻个倍
  if (hasUpgrade('drunk') && !G.drunkActive && (p.drunkCd || 0) <= 0) {
    var bp = aiChoosePlay();
    if (bp && bp.length) {
      var be = aiEvalPlay(bp);
      if (be.dmg >= 6) {
        addLog('<b class="ai">鱼宝</b>：先来一口。', 'ai');
        return useSkill('drunk', true);
      }
    }
  }

  // 呼魂：弃牌堆够厚，能一刀收掉
  if (hasUpgrade('soulblade') && !G.skillUse.soulblade && G.discard.length >= 3) {
    var pile = G.discard.filter(function (c) { return c.type !== 'joker'; }).slice(-5);
    if (pile.length >= 2) {
      var est = aiEvalPlay(pile).dmg;
      if (est >= m.hp && !(talkTame && est > m.hp)) { aiSay('heavy'); return useSkill('soulblade', true); }
    }
  }

  // 蓄意轰拳：出牌阶段也能放，能收掉或挡不住反击就用
  if (hasUpgrade('chargefist') && !G.skillUse.chargefist && G.chargePile.length && G.turn === G.chargeOwner) {
    var pileTotal0 = G.chargePile.reduce(function (s, c) { return s + c.value; }, 0);
    var cfDmg = Math.ceil(pileTotal0 * 1.5 * damageMult([]));
    if (m.isVoid) cfDmg = Math.ceil(cfDmg * voidDmgFactor([]));
    var gapC = Math.max(0, m.atk - G.shield);
    if (cfDmg >= m.hp || aiTotalOf(p.hand) < gapC) {
      addLog('<b class="ai">鱼宝</b>：攒着的都还给你。', 'ai');
      return useSkill('chargefist', true);
    }
  }

  // 大灭：这一刀挡不住，但打出去的牌自己就是盾
  if (hasUpgrade('doom') && !G.skillUse.doom && G.doomTurns === 0) {
    var gap2 = Math.max(0, m.atk - G.shield);
    var cp = aiChoosePlay();
    if (cp && cp.length && gap2 >= 8 && aiTotalOf(cp) >= gap2) {
      addLog('<b class="ai">鱼宝</b>：那就都别挡了。', 'ai');
      return useSkill('doom', true);
    }
  }

  return false;
}

function aiAct() {
  if (!G || G.phase !== 'play' || !isAITurn()) return;
  // 这一刀留给人来刚好感化？
  if (aiShouldPassForHuman()) {
    aiSay('pass');
    addLog('<b class="ai">鱼宝</b>：这一刀留给你 —— 刚好能感化它。', 'ai');
    doPass(true);
    return;
  }
  // 先看看手里攒的主动技能值不值得放
  if (aiTrySkill()) { maybeScheduleAI(1000); return; }

  if (aiWantsJoker()) {
    var jk = aiFindJoker();
    if (jk) {
      aiSay('joker');
      G.selected = {};
      G.selected[jk.id] = true;
      render();
      scheduleAI(function () {
        if (!G || G.phase !== 'play') return;
        doPlay(true);
      }, 620);
      return;
    }
  }

  var p = G.players[G.turn];
  var cards = aiChoosePlay();

  if (!cards || !cards.length) {
    aiSay('pass');
    addLog('<b class="ai">鱼宝</b> 让过。', 'dim');
    doPass(true);
    return;
  }

  var e = aiEvalPlay(cards);
  if (e.dmg >= G.monarch.hp) aiSay('kill');
  else if (e.draw) aiSay('draw');
  else if (e.shield && G.shield < G.monarch.atk) aiSay('shield');
  else if (e.dmg >= 10) aiSay('heavy');
  else aiSay('normal');

  G.selected = {};
  cards.forEach(function (c) { G.selected[c.id] = true; });
  render();

  scheduleAI(function () {
    if (!G || G.phase !== 'play') return;
    doPlay(true);
  }, 620);
}

function aiTakeDamage() {
  if (!G || G.phase !== 'damage' || !isAITurn()) return;
  var p = G.players[G.turn];
  var hand = p.hand;

  // 蓄意轰拳：被反击时把攒的挡牌砸回去，能收掉就直接用
  if (hasUpgrade('chargefist') && !G.skillUse.chargefist && G.chargePile.length &&
      G.turn === G.chargeOwner) {
    var pileTotal = G.chargePile.reduce(function (s, c) { return s + c.value; }, 0);
    if (pileTotal * 1.5 >= G.monarch.hp) {
      addLog('<b class="ai">鱼宝</b>：都还给你。', 'ai');
      if (useSkill('chargefist', true)) return;
    }
  }

  var masoAI = hasUpgrade('masochist', p);
  var maxAll = aiTotalOf(hand) + (p.handBoost || 0);
  if (masoAI) maxAll *= 2;
  if (maxAll < G.need) {
    if (tryDust('鱼宝的手牌挡不住这一击')) { endTurn(); return; }
    addLog('<b class="ai">鱼宝</b>：挡不住了……', 'ai');
    lose('鱼宝 的手牌挡不住这一击');
    return;
  }

  var cards = aiPickDiscard(hand, masoAI ? Math.ceil(G.need / 2) : G.need);
  if (!cards) return;

  aiSay('hurt');
  G.selected = {};
  cards.forEach(function (c) { G.selected[c.id] = true; });
  render();

  scheduleAI(function () {
    if (!G || G.phase !== 'damage') return;
    doTakeHit(true);
  }, 560);
}
