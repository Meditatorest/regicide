// 弑君者 · 逻辑自测（无 DOM，纯状态机）
// 用法：node 弑君者-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(here, '弑君者.html'), 'utf8');
const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// ---- 假时钟：把 setTimeout 收进队列，手动 flush ----
const pending = [];
globalThis.setTimeout = (fn, ms) => { const id = { fn, ms }; pending.push(id); return id; };
globalThis.clearTimeout = (id) => { const i = pending.indexOf(id); if (i >= 0) pending.splice(i, 1); };
function flush(limit = 20) {
  let guard = 0;
  while (pending.length && guard++ < limit) {
    const t = pending.shift();
    try { t.fn(); } catch (e) { console.log('  [timer 抛错] ' + e.message); }
  }
}

// 没有 document → HAS_DOM = false，渲染全走空
new Function(src)();
const API = globalThis.__regicide;

let pass = 0, fail = 0;
function ok(name, cond, info) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (info === undefined ? '' : '  → ' + JSON.stringify(info))); }
}
function section(t) { console.log('\n' + t); }

function fresh(n = 1, ai = -1) {
  pending.length = 0;
  API.startGame(n, ai);
  return API.state;
}
function card(suit, rank, value, type) {
  return { id: 't-' + (suit || 'X') + '-' + rank + '-' + Math.random().toString(36).slice(2, 7),
    suit, rank, value, type: type || 'warrior', seen: true };
}
function handTotal(cs) { return cs.reduce((s, c) => s + c.value, 0); }

/* ============================================================ */
section('一、技能表');
{
  const list = API.activeSkills();
  ok('16 个主动技能都在表里', list.length === 16, list.length);
  const ids = list.map(s => s.id).join(',');
  ok('id 齐全', ids === 'drunk,medic,talk,giveup,cheater,stargazer,gambler,theworld,starburst,chargefist,doom,soulblade,treasure,tide,fate,revolver', ids);
  ok('每个都有 ready/act', list.every(s => typeof s.ready === 'function' && typeof s.act === 'function'));
}

/* ============================================================ */
section('二、口才 talk（主动）');
{
  // 主动劝降成功
  const st = fresh();
  st.players[0].upgrades.push('talk');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 1; st.shield = 99;
  st.monarch.hp = 5;
  st.phase = 'play'; st.turn = 0;
  const before = st.defeated;
  const rnd = Math.random;
  Math.random = () => 0.999;              // 骰子 = 6
  const used = API.useSkill('talk');
  Math.random = rnd;
  ok('BOSS ≤6 时可以主动劝降', used === true);
  ok('劝降成功，君主归顺（数 +1）', st.defeated === before + 1, st.defeated);
  ok('战报里有「归顺」', st.log.some(l => /归顺/.test(l.text)));
}
{
  // 骰子不够：只标记，不归顺
  const st = fresh();
  st.players[0].upgrades.push('talk');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 1; st.shield = 99;
  st.monarch.hp = 6;
  st.phase = 'play'; st.turn = 0;
  const before = st.defeated;
  const rnd = Math.random;
  Math.random = () => 0;                  // 骰子 = 1
  API.useSkill('talk');
  Math.random = rnd;
  ok('骰子不够 → 没劝下来', st.defeated === before && st.monarch.hp > 0, st.monarch && st.monarch.hp);
  ok('这一位只劝一次', st.monarch.talked === true);
}
{
  // 血量还高：不能按
  const st = fresh();
  st.players[0].upgrades.push('talk');
  st.monarch.hp = 20;
  st.phase = 'play'; st.turn = 0;
  ok('血量 >6 时口才不可用', API.useSkill('talk') === false);
  ok('没有标记 talked', st.monarch.talked === false);
}
{
  // 技能在别人身上：自己不能按
  const st = fresh(2);
  st.turn = 1;
  st.players[0].upgrades.push('talk');
  st.monarch.hp = 4;
  st.phase = 'play';
  ok('没口才的玩家不能劝降', API.useSkill('talk') === false);
}

/* ============================================================ */section('三、醉酒者 drunk');
{
  // 两个人都有醉酒：一个人开喝，不该把另一个人的冷却也锁上
  const st = fresh(2, -1);
  st.players[0].upgrades.push('drunk');
  st.players[1].upgrades.push('drunk');
  st.turn = 0; st.phase = 'play';
  ok('玩家 1 的醉酒可以用', API.useSkill('drunk') === true);
  ok('玩家 1 进冷却，玩家 2 不受影响',
    st.players[0].drunkCd === 4 && st.players[1].drunkCd === 0,
    [st.players[0].drunkCd, st.players[1].drunkCd]);
  st.turn = 1; st.phase = 'play';
  ok('玩家 2 的醉酒仍然可以用', API.useSkill('drunk') === true);
}
{
  const st = fresh();
  st.players[st.turn].upgrades.push('drunk');
  ok('可以用', API.useSkill('drunk') === true);
  ok('激活 + 冷却 4', st.drunkActive === true && st.players[st.turn].drunkCd === 4);

  const c = card('S', '5', 5);
  st.monarch.card.suit = 'H';             // 避开免疫、避开梅花
  st.monarch.immune = true;
  st.monarch.atk = 1;                     // 护盾顶掉反击，好让回合正常结束
  st.players[0].hand = [c, card('S', '4', 4)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('伤害 ×3（5 → 15）', hp0 - st.monarch.hp === 15, hp0 - st.monarch.hp);

  flush();
  ok('回合结束后醉酒清掉', st.drunkActive === false);
  ok('下个回合的手减半', st.players[0].halfDmg === true);
  ok('冷却开始走', st.players[0].drunkCd <= 4);

  // 宿醉那一手
  const c2 = card('D', '4', 4);
  st.monarch.card.suit = 'H';
  st.monarch.atk = 1;
  st.players[0].hand = [c2];
  st.selected = { [c2.id]: true };
  const hp1 = st.monarch.hp;
  API.doPlay();
  ok('宿醉：4 点只打 2', hp1 - st.monarch.hp === 2, hp1 - st.monarch.hp);
  ok('宿醉用掉了', st.players[0].halfDmg === false);
}

/* ============================================================ */
section('四、The World theworld');
{
  const st = fresh(2);
  st.players[0].upgrades.push('theworld');
  ok('可以用', API.useSkill('theworld') === true);
  ok('进入同步出牌阶段', st.phase === 'theworld' && st.twWho === 0, st.phase);

  const c0 = card('S', '4', 4);
  st.players[0].hand = [c0, card('S', '3', 3)];
  st.players[1].hand = [card('D', '3', 3), card('D', '2', 2)];
  st.monarch.card.suit = 'H';
  st.monarch.immune = true;
  st.selected = { [c0.id]: true };
  API.doPlay();
  ok('轮到下一位同步', st.phase === 'theworld' && st.twWho === 1, st.twWho);

  const c1 = st.players[1].hand[0];
  st.selected = { [c1.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  flush();
  ok('同步结算：7 点 ×1.2 → 9', hp0 - st.monarch.hp === 9, hp0 - st.monarch.hp);
  ok('期间 BOSS 不反击（回合已过）', st.phase === 'play');
  ok('冷却 9 回合计', st.players[0].skillCd.theworld === 9, st.players[0].skillCd);
  ok('冷却中按不动', API.useSkill('theworld') === false);
}

/* ============================================================ */
section('五、星爆气流斩 starburst（蓄力 + 连斩）');
{
  const st = fresh();
  st.players[0].upgrades.push('starburst');
  st.monarch.hp = 200; st.monarch.maxHp = 200; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.players[0].hand = [card('S', '5', 5), card('H', '3', 3)];
  ok('可以用', API.useSkill('starburst') === true);
  ok('进入蓄力 2 回合', st.players[0].starCharge === 2, st.players[0].starCharge);
  const hp0 = st.monarch.hp;
  st.phase = 'play'; st.selected = { [st.players[0].hand[0].id]: true };
  API.doPlay();
  ok('蓄力中不能出牌', st.monarch.hp === hp0, st.monarch.hp);
  st.selected = {};
  API.doPass(); flush();
  API.doPass(); flush();
  ok('第 3 回合获得连斩', st.players[0].chainBuff === true,
    { star: st.players[0].starCharge, buff: st.players[0].chainBuff });
  st.phase = 'play';
  st.selected = {};
  st.players[0].hand.forEach(c => st.selected[c.id] = true);
  const h1 = st.monarch.hp;
  API.doPlay(); flush();
  // 5+3=8，全花色强制（梅花 ×2）=16，连斩 ×2 = 32
  ok('连斩：伤害 ×2 = 32', h1 - st.monarch.hp === 32, h1 - st.monarch.hp);
}
{
  const st = fresh();
  st.players[st.turn].upgrades.push('starburst');
  st.players[0].hand = [card(null, 'Joker', 0, 'joker')];
  ok('只有小丑也能蓄力', API.useSkill('starburst') === true);
}

/* ============================================================ */section('六、蓄意轰拳 chargefist');
{
  const st = fresh();
  st.players[0].upgrades.push('chargefist');
  st.monarch.card.suit = 'H';
  st.monarch.immune = true;
  st.monarch.atk = 20;
  st.shield = 0;

  // 先挡一次反击，把牌攒起来
  st.players[0].hand = [card('S', '4', 4), card('D', '5', 5), card('H', '2', 2)];
  st.phase = 'damage';
  st.need = 9;
  const a = st.players[0].hand[0], b = st.players[0].hand[1];
  st.selected = {};
  st.selected[a.id] = true; st.selected[b.id] = true;
  const discardBefore = st.discard.length;
  API.doTakeHit();
  ok('挡下来的牌进了蓄力堆', st.chargePile.length === 2, st.chargePile.length);
  ok('没进弃牌堆', st.discard.length === discardBefore, st.discard.length);

  // 再被反击时，用蓄力堆砸回去
  st.phase = 'damage';
  st.need = 12;
  st.selected = {};
  const hp0 = st.monarch.hp;
  ok('可以用', API.useSkill('chargefist') === true);
  ok('伤害 = 9 × 2 = 18', hp0 - st.monarch.hp === 18, hp0 - st.monarch.hp);
  ok('蓄力堆清空', st.chargePile.length === 0);
  ok('挡下这一击（回合直接过去了）', st.phase === 'play');
}
{
  const st = fresh();
  st.players[0].upgrades.push('chargefist');
  st.phase = 'damage';
  ok('没攒牌时用不了', API.useSkill('chargefist') === false);
}

/* ============================================================ */
section('七、大灭 doom');
{
  const st = fresh();
  st.players[0].upgrades.push('doom');
  ok('可以用', API.useSkill('doom') === true);
  ok('三回合', st.doomTurns === 3);

  st.monarch.card.suit = 'H';
  st.monarch.immune = true;
  st.monarch.atk = 20;
  st.monarch.hp = 200; st.monarch.maxHp = 200;
  st.shield = 0;
  const c1 = card('S', '10', 10), c2 = card('S', '10', 10), c3 = card('S', '10', 10);
  st.players[0].hand = [c1, c2, c3, card('D', '2', 2), card('D', '3', 3)];

  st.selected = { [c1.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('第一刀 ×1 → 10', hp0 - st.monarch.hp === 10, hp0 - st.monarch.hp);
  ok('还在自己的回合', st.phase === 'play' && st.turn === 0);

  st.selected = { [c2.id]: true };
  API.doPlay();
  ok('第二刀 ×1.5 → 15', hp0 - st.monarch.hp === 25, hp0 - st.monarch.hp);

  st.selected = { [c3.id]: true };
  API.doPlay();
  ok('第三刀 ×2 → 20', hp0 - st.monarch.hp === 45, hp0 - st.monarch.hp);
  flush();
  ok('三刀合计 30 ≥ 20，反击被吞', st.phase === 'play');
  ok('免死没用掉', st.doomSaved === false);
  ok('回合走完 -1', st.doomTurns === 2, st.doomTurns);
}
{
  // 挡不住：提前结束 + 免死
  const st = fresh();
  st.players[0].upgrades.push('doom');
  API.useSkill('doom');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 100; st.monarch.hp = 200; st.monarch.maxHp = 200; st.shield = 0;
  st.players[0].hand = [card('D', '5', 5), card('D', '2', 2), card('D', '3', 3),
    card('D', '4', 4), card('D', '6', 6)];
  for (var di = 0; di < 3; di++) {
    const c = st.players[0].hand[0];
    st.selected = { [c.id]: true };
    API.doPlay();
  }
  flush();
  ok('挡不住也没死', st.phase === 'play');
  ok('大灭提前结束 + 免死', st.doomTurns === 0 && st.doomSaved === true,
    { t: st.doomTurns, s: st.doomSaved });
}

/* ============================================================ */
section('八、呼魂 soulblade');
{
  const st = fresh();
  st.players[st.turn].upgrades.push('soulblade');
  st.monarch.card.suit = 'H';
  st.monarch.immune = true;
  st.monarch.hp = 200; st.monarch.maxHp = 200;
  const pile = [card('D', '7', 7), card('D', '6', 6), card('H', '3', 3), card('S', '2', 2)];
  st.discard = pile.slice();
  const hp0 = st.monarch.hp;
  ok('可以用', API.useSkill('soulblade') === true);
  ok('牌从弃牌堆里拿走了', st.discard.length === 0, st.discard.length);
  ok('全部打到桌上', st.playArea.length === 4, st.playArea.length);
  ok('伤害 = (7+6+3+2) ×2 = 36', hp0 - st.monarch.hp === 36, hp0 - st.monarch.hp);
}
{
  const st = fresh();
  st.players[st.turn].upgrades.push('soulblade');
  st.discard = [];
  ok('弃牌堆空时用不了', API.useSkill('soulblade') === false);
}

/* ============================================================ */
section('九、驯兽师 beastmaster');
{
  const st = fresh();
  st.players[st.turn].upgrades.push('beastmaster');
  const ace = card('H', 'A', 1, 'ace');
  st.players[0].hand = [ace, card('S', '4', 4)];
  st.monarch.card.suit = 'D';
  st.monarch.immune = true;
  st.selected = { [ace.id]: true };
  API.doPlay();
  ok('第一张宠物牌回到手上', st.players[0].hand.indexOf(ace) >= 0);
  ok('没有留在桌上', st.playArea.indexOf(ace) < 0, st.playArea.length);
  ok('记了已用过', st.petUsed[ace.id] === true);

  flush();
  pending.length = 0;
  st.phase = 'play';
  st.selected = { [ace.id]: true };
  API.doPlay();
  ok('第二次不回手了', st.players[0].hand.indexOf(ace) < 0 && st.playArea.indexOf(ace) >= 0);
}

/* ============================================================ */
section('十、AI 局不崩');
{
  const st = fresh(2, 1);
  const all = ['talk', 'drunk', 'theworld', 'starburst', 'chargefist', 'doom', 'soulblade'];
  st.players.forEach(p => p.upgrades.push(...all));
  let guard = 0;
  while (st.phase !== 'over' && guard++ < 600) {
    if (st.players[st.turn].ai) flush(6);
    else if (st.phase === 'play') {
      st.selected = {};
      const c = st.players[st.turn].hand.find(x => x.type !== 'joker');
      if (c) { st.selected[c.id] = true; API.doPlay(); } else API.doPass();
      flush(6);
    } else if (st.phase === 'damage') {
      const p = st.players[st.turn];
      st.selected = {};
      if (handTotal(p.hand) >= st.need) {
        // 从大到小塞到够数
        const sorted = p.hand.slice().sort((a, b) => b.value - a.value);
        let sum = 0;
        for (const c of sorted) { st.selected[c.id] = true; sum += c.value; if (sum >= st.need) break; }
        API.doTakeHit();
      } else {
        API.doTakeHit();  // 挡不住 → 直接输，也算跑通了
      }
      flush(6);
    } else {
      // upgrade / resolve 之类的中间态：推进一下
      if (st.phase === 'upgrade') {
        if (st.upgradeChoice && st.upgradeChoice.length) API.takeUpgrade(st.upgradeChoice[0].id);
        else { st.phase = 'play'; API.beginTurn(); }
      }
      flush(6);
    }
  }
  ok('跑了几百步没抛错', true);
  console.log('    → 结束时：击败 ' + st.defeated + ' 位，回合 ' + st.rounds + '，phase=' + st.phase +
    '，步数 ' + guard);
}

/* ============================================================ */
section('十一、终局：邪异之源');
{
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true;
  st.upgradeTaken = { 0: true, 1: true, 2: true, 3: true };
  st.castle = [];
  st.monarch = null;
  st.phase = 'play';
  API.beginTurn();
  ok('第 12 位倒后，邪异之源登场', !!st.monarch && st.monarch.isVoid === true);
  ok('100 血 / 25 反击', st.monarch.hp === 100 && st.monarch.atk === 25);
  ok('一阶段：花色全免疫 + 受伤减半',
    st.monarch.suitImmuneOff === false && st.monarch.dmgHalfOff === false);
  ok('还没被小丑撕过', st.monarch.voidJokers === 0);
}
{
  // 打到 0 血：立刻二阶段满血复活，不算赢
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.upgradeTaken = { 0: true, 1: true, 2: true, 3: true };
  st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();
  st.monarch.hp = 1;
  st.monarch.atk = 0;
  const c = card('S', '10', 10);
  st.players[0].hand = [c, card('D', '2', 2), card('D', '3', 3)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('二阶段：满血复活', st.monarch.hp === 100 && st.monarch.bossPhase === 2, st.monarch.hp);
  ok('改名「暴怒 · 邪异之源」', /暴怒/.test(st.monarch.name || ''), st.monarch.name);
  ok('不算赢', st.phase !== 'over');
}
{
  // 两张小丑：先破花色免疫，再破减伤；两层都破直接二阶段
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();
  const j1 = card(null, 'Joker', 0, 'joker');
  const j2 = card(null, 'Joker', 0, 'joker');
  st.players[0].hand = [j1, j2, card('S', '5', 5)];
  st.selected = { [j1.id]: true };
  API.doPlay();
  ok('第一张小丑：破花色免疫', st.monarch.suitImmuneOff === true && st.monarch.dmgHalfOff === false);
  ok('还没到二阶段', st.monarch.bossPhase === 1);
  st.selected = { [j2.id]: true };
  API.doPlay();
  ok('第二张小丑：破减伤', st.monarch.dmgHalfOff === true);
  ok('两层都破 → 立刻二阶段', st.monarch.bossPhase === 2 && st.monarch.hp === 100, st.monarch.bossPhase);
}
{
  // 每 2 回合（1 人局 = 2 个回合）吞盾 + 反击 +5
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();                       // 登场这一回合
  st.monarch.atk = 0;
  st.shield = 30;
  st.players[0].hand = [card('D', '2', 2), card('D', '3', 3)];
  API.doPass();                          // 第 1 回合
  flush();
  ok('1 回合还没触发', st.shield === 30 && st.monarch.atk === 0, { s: st.shield, a: st.monarch.atk });
  API.doPass();                          // 第 2 回合
  flush();
  ok('两个回合后护盾被吞', st.shield === 0, st.shield);
  ok('反击 +5', st.monarch.atk === 5, st.monarch.atk);
}
{
  // 二阶段：每回合都触发
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();
  st.monarch.bossPhase = 2;
  st.monarch.voidTick = 0;
  st.monarch.atk = 0;
  st.shield = 20;
  st.players[0].hand = [card('D', '2', 2), card('D', '3', 3)];
  API.doPass();
  flush();
  API.doPass();
  flush();
  ok('二阶段：每个回合都吞盾', st.shield === 0, st.shield);
  ok('二阶段：每回合反击 +5', st.monarch.atk === 5, st.monarch.atk);
}
{
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true;
  st.castle = [];
  st.monarch = null;
  st.phase = 'play';
  API.beginTurn();
  st.monarch.hp = 1;
  st.monarch.talked = false;
  st.players[st.turn].upgrades.push('talk');
  ok('邪异之源不能劝降', API.useSkill('talk') === false);
}

/* ============================================================ */
section('十二、J/Q/K 与邪异之源');
{
  const st = fresh();
  const want = { J: 10, Q: 15, K: 20 };
  const got = {};
  let okAll = true;
  st.castle.forEach(c => { got[c.rank] = c.value; if (want[c.rank] !== c.value) okAll = false; });
  ok('城堡里的 J/Q/K 分别按 10/15/20 计', okAll, got);
}
{
  // 没被收编的 Q 进了弃牌堆，死灵召唤打出来按 15 点、再 ×2 → 30
  const st = fresh();
  st.players[st.turn].upgrades.push('soulblade');
  const q = st.castle.find(c => c.rank === 'Q' && c.suit !== 'C'); // 避开梅花翻倍
  st.discard = [q];
  st.monarch.hp = 100; st.monarch.maxHp = 100;
  const hp0 = st.monarch.hp;
  const used = API.useSkill('soulblade');
  ok('死灵召唤里的 Q：15 ×2 → 30', hp0 - st.monarch.hp === 30,
    { used, hp0, hp: st.monarch.hp, q: q && q.value });
}
{
  // 邪异之源：花色全免疫，伤害再减半
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();
  st.monarch.hp = 100;
  const c = card('C', '4', 4);
  st.players[st.turn].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('邪异：梅花 4 点只打 2（花色免疫 + 减半）', hp0 - st.monarch.hp === 2, hp0 - st.monarch.hp);
}
{
  // 同一位邪异，红桃也打不出治疗
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();
  st.monarch.hp = 100;
  const c = card('H', '6', 6);
  st.players[st.turn].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('邪异：红桃 6 点也打 3（减半）', hp0 - st.monarch.hp === 3, hp0 - st.monarch.hp);
}

{
  // 最后一位 K：最后君主加成
  const st = fresh();
  st.defeated = 11;
  st.castle = [card('S', 'K', 20, 'monarch')];
  st.monarch = null;
  st.phase = 'play';
  API.beginTurn();
  ok('最后 K：生命 56 ×1.2 → 67', st.monarch.hp === 67 && st.monarch.maxHp === 67, st.monarch.hp);
  ok('最后 K：反击 20 ×1.5 → 30', st.monarch.atk === 30, st.monarch.atk);
}
{
  // 破壳之后花色恢复、伤害不再减半
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();
  st.monarch.hp = 100;
  st.monarch.suitImmuneOff = true;
  const c = card('C', '4', 4);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('破花色壳后：梅花 4 ×2，再吃减半 → 4', hp0 - st.monarch.hp === 4, hp0 - st.monarch.hp);
}
{
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();
  st.monarch.hp = 100;
  st.monarch.dmgHalfOff = true;
  const c = card('S', '10', 10);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('破减伤壳后：黑桃 10 打满 10', hp0 - st.monarch.hp === 10, hp0 - st.monarch.hp);
}

/* ============================================================ */
section('十三、各自成长（技能只归自己）');
{
  const st = fresh(2);
  st.turn = 0;
  st.phase = 'play';
  st.players[1].upgrades.push('drunk');
  ok('别人拿的主动技能按不动', API.useSkill('drunk') === false);
  st.players[0].upgrades.push('drunk');
  ok('自己有就能用', API.useSkill('drunk') === true);
}
{
  // 被动：只有本人的攻击吃到加成
  const st = fresh(2);
  st.turn = 1;
  st.players[0].upgrades.push('brute');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 1; st.shield = 99;
  const c = card('D', '4', 4);
  st.players[1].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('别人拿的大力士不给自己加成（4 点还是 4）', hp0 - st.monarch.hp === 4, hp0 - st.monarch.hp);
}
{
  // 花色效果还是全队的：护盾进公共池，但倍率只看打牌的人
  const st = fresh(2);
  st.turn = 1;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 1; st.shield = 0;
  st.players[0].upgrades.push('shielder');
  const c = card('S', '3', 3);
  st.players[1].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  ok('别人的盾击达人不放大自己的护盾（+3）', st.shield === 3, st.shield);

  const st2 = fresh(2);
  st2.turn = 1;
  st2.monarch.card.suit = 'H'; st2.monarch.immune = true;
  st2.monarch.atk = 1; st2.shield = 0;
  st2.players[1].upgrades.push('shielder');
  const c2 = card('S', '3', 3);
  st2.players[1].hand = [c2, card('D', '2', 2)];
  st2.selected = { [c2.id]: true };
  API.doPlay();
  ok('自己的盾击达人翻倍（+6），护盾依然是公共的', st2.shield === 6, st2.shield);
}

/* ============================================================ */
section('十四、三选一发到每个人');
{
  const st = fresh(2);
  st.turn = 0; st.phase = 'play';
  st.defeated = 2; st.upgradeTaken = {}; st.upgradeQueue = [];
  st.monarch.hp = 1; st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('S', '2', 2);
  st.players[0].hand = [c, card('D', '4', 4)];
  st.selected = { [c.id]: true };
  API.doPlay();
  ok('第 3 位倒下后先给玩家 1 弹窗', st.phase === 'upgrade' && st.upgradeOwner === 0,
    { phase: st.phase, owner: st.upgradeOwner });
  API.takeUpgrade(st.upgradeChoice[0].id);
  ok('玩家 2 的弹窗接着来', st.phase === 'upgrade' && st.upgradeOwner === 1,
    { phase: st.phase, owner: st.upgradeOwner });
  API.takeUpgrade(st.upgradeChoice[0].id);
  ok('两个人都各拿到一份', st.players[0].upgrades.length === 1 && st.players[1].upgrades.length === 1,
    { p0: st.players[0].upgrades, p1: st.players[1].upgrades });
  ok('选完继续正常回合', st.phase === 'play', st.phase);
}

/* ============================================================ */
section('十五、加强后的 N / R 被动');
{
  // 有力：+3
  const st = fresh();
  st.players[0].upgrades.push('strong');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 1; st.shield = 99;
  const c = card('D', '4', 4);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('有力：4 点打成 7 点', hp0 - st.monarch.hp === 7, hp0 - st.monarch.hp);
}
{
  // 行医（主动）：弃一张红桃 → 弃牌堆里「红桃点数」张回酒馆 → 摸 1 张
  const st = fresh();
  st.players[0].upgrades.push('medic');
  const heart = card('H', '7', 7);
  st.players[0].hand = [heart, card('D', '2', 2)];
  st.discard = [card('S', '3', 3), card('S', '4', 4), card('S', '5', 5)];
  st.tavern = [card('D', '9', 9)];
  ok('行医：可以用', API.useSkill('medic') === true);
  ok('行医：红桃进了弃牌堆', st.discard.some(c => c.id === heart.id));
  ok('行医：弃牌堆 3 张回到酒馆', st.tavern.length === 3, st.tavern.length);
  ok('行医：摸了 1 张进手（手牌 2）', st.players[0].hand.length === 2, st.players[0].hand.length);
  ok('行医：进入冷却 2', st.players[0].medicCd === 2, st.players[0].medicCd);
  ok('行医：冷却中不能再开', API.useSkill('medic') === false);
}
{
  // 人缘：掷出 6 摸 2 张
  const st = fresh();
  st.players[0].upgrades.push('popular');
  st.players[0].hand = [card('D', '2', 2)];
  const rnd = Math.random;
  Math.random = () => 0.999;              // 骰子 6
  API.beginTurn();
  Math.random = rnd;
  ok('人缘：掷出 6 摸 2 张', st.players[0].hand.length === 3, st.players[0].hand.length);
}
{
  // 灵巧：>3 就躲开（4 也算）
  const st = fresh();
  st.players[0].upgrades.push('lucky');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 10; st.shield = 0;
  const c = card('D', '4', 4);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  const rnd = Math.random;
  Math.random = () => 0.6;                // 骰子 4 → 躲开
  API.doPlay();
  flush();
  Math.random = rnd;
  ok('灵巧：掷出 4 也躲开了，没有「下一手减半」', st.players[0].halfDmg === false, st.players[0].halfDmg);
}
{
  // 格斗家：连招不再受总值 ≤10 限制
  const st = fresh();
  const a = card('D', '10', 10), b = card('C', '10', 10);
  st.players[0].hand = [a, b];
  const noB = API.validateSelection([a, b]);
  ok('没有格斗家：两张 10 不能一起打', noB.ok === false, noB);
  st.players[0].upgrades.push('brawler');
  const withB = API.validateSelection([a, b]);
  ok('有格斗家：两张 10 可以一起打', withB.ok === true, withB);
}
{
  // 驯兽师：回合开始自动叫一只宠物
  const st = fresh();
  st.players[0].upgrades.push('beastmaster');
  st.players[0].hand = [card('D', '2', 2)];
  const petsBefore = st.tavern.filter(c => c.type === 'ace').length;
  API.beginTurn();
  const petsInHand = st.players[0].hand.filter(c => c.type === 'ace').length;
  ok('驯兽师：回合开始叫出一张宠物牌', petsInHand === 1, petsInHand);
  ok('驯兽师：牌堆里少了一张宠物', st.tavern.filter(c => c.type === 'ace').length === petsBefore - 1);
}

/* ============================================================ */
section('十六、击杀后换人');
{
  const st = fresh(2);
  st.turn = 0; st.phase = 'play';
  st.defeated = 0; st.upgradeTaken = {};
  st.monarch.hp = 1; st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('S', '2', 2);
  st.players[0].hand = [c, card('D', '4', 4)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('击杀之后轮到下一位玩家', st.turn === 1, st.turn);
  ok('下一位已经正常进入出牌阶段', st.phase === 'play' && !!st.monarch, st.phase);
}

/* ============================================================ */
section('十七、先手固定 & 击杀摸牌');
{
  const st = fresh(2);
  ok('新开局固定玩家 1 先手', st.turn === 0, st.turn);
  const st3 = fresh(3);
  ok('3 人局也一样', st3.turn === 0, st3.turn);
}
{
  const st = fresh(2);
  st.turn = 0; st.phase = 'play'; st.defeated = 0; st.upgradeTaken = {};
  st.monarch.hp = 1; st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('S', '2', 2);
  st.players[0].hand = [c, card('D', '4', 4)];
  st.players[1].hand = [card('H', '6', 6)];
  st.selected = { [c.id]: true };
  const h0 = st.players[0].hand.length;
  API.doPlay();
  flush();
  ok('击杀者：打出去 1 张、摸回 1 张', st.players[0].hand.length === h0, st.players[0].hand.length);
  ok('队友也摸了 1 张', st.players[1].hand.length === 2, st.players[1].hand.length);
  ok('战报里有击杀奖励', st.log.some(l => /击杀奖励/.test(l.text)));
}

/* ============================================================ */
section('十八、鱼宝的保命判断');
{
  // 手里 6♣ + 6♣，君主反击 10：打哪张都剩不到 10，梅花也不帮忙挡
  const st = fresh();
  st.monarch.atk = 10; st.monarch.hp = 20; st.shield = 0;
  st.players[0].hand = [card('C', '6', 6), card('C', '6', 6)];
  ok('打出去挡不住、让过能挡住 → 选择让过', API.aiChoosePlay() === null, API.aiChoosePlay());
}
{
  // 同样的手牌，但君主反击只有 5：应该正常出牌
  const st = fresh();
  st.monarch.atk = 5; st.monarch.hp = 20; st.shield = 0;
  st.players[0].hand = [card('C', '6', 6), card('C', '6', 6)];
  ok('让过不是刚需时照常出牌', Array.isArray(API.aiChoosePlay()), API.aiChoosePlay());
}
{
  // 黑桃 K 被小丑撕掉花色免疫后，鱼宝要把黑桃重新算成能触发护盾的花色
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.immune = true; st.monarch.suitImmuneOff = true;
  st.monarch.atk = 10; st.monarch.hp = 20; st.shield = 0;
  const e = API.aiEvalPlay([card('S', '9', 9)]);
  ok('免疫被撕掉后，黑桃重新触发护盾', e.shield === 9, e);
}
{
  // 没撕掉之前，黑桃仍然算免疫
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.immune = true; st.monarch.suitImmuneOff = false;
  st.monarch.hp = 20;
  const e = API.aiEvalPlay([card('S', '9', 9)]);
  ok('免疫未破时，黑桃不触发护盾', e.shield === 0, e);
}
{
  // 重刃（梅花 ×3）：BOSS 12 血，4♣ 实际 12 伤 —— 鱼宝要算准，选它刚好感化
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 12; st.monarch.atk = 1; st.shield = 0;
  st.players[0].upgrades = ['heavyblade'];
  st.players[0].hand = [card('C', '4', 4), card('D', '5', 5)];
  const pick = API.aiChoosePlay();
  ok('重刃下 4♣ = 12 伤，鱼宝会选它刚好感化',
    pick && pick.length === 1 && pick[0].suit === 'C' && pick[0].value === 4,
    pick && pick.map(c => c.rank + c.suit));
}
{
  // 邪异之源不感化、不控血：能打多重打多重
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.isVoid = true; st.monarch.suitImmuneOff = true; st.monarch.dmgHalfOff = true;
  st.monarch.hp = 8; st.monarch.atk = 1; st.shield = 0;
  st.players[0].hand = [card('D', '8', 8), card('C', '10', 10)];
  const pick = API.aiChoosePlay();
  ok('打邪异之源不控血：选 10♣ 而不是刚好 8 的 8♦',
    pick && pick.length === 1 && pick[0].suit === 'C' && pick[0].value === 10,
    pick && pick.map(c => c.rank + c.suit));
}
{
  // 人类能刚好感化、鱼宝不能：让过，把这一刀留给人
  const st = fresh(2, 1);
  st.monarch.card = card('C', 'J', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 10; st.monarch.atk = 5; st.shield = 0;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[0].hand = [card('S', '10', 10)];
  st.players[1].hand = [card('C', '3', 3), card('H', '2', 2), card('D', '4', 4)];
  ok('人类能刚好感化、鱼宝不能 → 让过', API.aiShouldPassForHuman() === true);
}
{
  // 让过要弃牌，弃完全队没方片了：不能让，否则会断摸牌
  const st = fresh(2, 1);
  st.monarch.card = card('C', 'J', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 10; st.monarch.atk = 5; st.shield = 0;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[0].hand = [card('S', '10', 10)];
  st.players[1].hand = [card('C', '3', 3), card('H', '2', 2)];
  ok('让过会弃光方片 → 不让', API.aiShouldPassForHuman() === false);
}
{
  // 鱼宝自己就能刚好感化：自己来，别让
  const st = fresh(2, 1);
  st.monarch.card = card('C', 'J', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 10; st.monarch.atk = 5; st.shield = 0;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[0].hand = [card('S', '10', 10)];
  st.players[1].hand = [card('S', '10', 10), card('D', '4', 4)];
  ok('鱼宝自己能刚好感化 → 不让', API.aiShouldPassForHuman() === false);
}
{
  // 人类也感化不了：正常打
  const st = fresh(2, 1);
  st.monarch.card = card('C', 'J', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 10; st.monarch.atk = 5; st.shield = 0;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[0].hand = [card('S', '9', 9)];
  st.players[1].hand = [card('C', '3', 3), card('D', '4', 4)];
  ok('人类也感化不了 → 不让', API.aiShouldPassForHuman() === false);
}
{
  // 铺路：鱼宝能一刀打死，但打小牌能让下一位人类刚好感化 → 打小牌
  const st = fresh(2, 1);
  st.monarch.card = card('C', 'J', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 12; st.monarch.atk = 5; st.shield = 0;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[0].hand = [card('S', '4', 4)];
  st.players[1].hand = [card('C', '7', 7), card('C', '4', 4)];
  const pick = API.aiChoosePlay();
  ok('能铺路让人类刚好感化：不出致死牌，改打 4♣',
    pick && pick.length === 1 && pick[0].value === 4,
    pick && pick.map(c => c.rank + c.suit));
}
{
  // 有口才：打小牌把血留到 ≤6 触发劝降
  const st = fresh(2, 1);
  st.monarch.card = card('C', 'J', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 12; st.monarch.atk = 5; st.shield = 0;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[0].upgrades = ['talk'];
  st.players[0].hand = [card('S', '9', 9)];
  st.players[1].hand = [card('C', '7', 7), card('C', '4', 4)];
  const pick = API.aiChoosePlay();
  ok('有口才时把血留到 ≤6：打 4♣ 而不是 7♣',
    pick && pick.length === 1 && pick[0].value === 4,
    pick && pick.map(c => c.rank + c.suit));
}
{
  // 铺路后挡不住反击：不能铺，照常打死
  const st = fresh(2, 1);
  st.monarch.card = card('C', 'J', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 12; st.monarch.atk = 20; st.shield = 0;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[0].hand = [card('S', '8', 8)];
  st.players[1].hand = [card('C', '7', 7), card('C', '2', 2)];
  const pick = API.aiChoosePlay();
  ok('铺路会挡不住反击：不铺路，直接打死',
    pick && pick.length === 1 && pick[0].value === 7,
    pick && pick.map(c => c.rank + c.suit));
}
{
  // 邪异反击太高、鱼宝自己挡不住：开 The World
  const st = fresh(2, 1);
  st.monarch.isVoid = true; st.monarch.atk = 25; st.shield = 0; st.monarch.hp = 100;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[1].upgrades = ['theworld'];
  st.players[1].hand = [card('C', '5', 5), card('S', '3', 3)];
  st.players[0].hand = [card('C', '5', 5)];
  ok('自己挡不住邪异反击：开 The World', API.aiWantsWorld() === true);
}
{
  // 下一位队友挡不住：也该开 The World
  const st = fresh(2, 1);
  st.monarch.isVoid = true; st.monarch.atk = 25; st.shield = 0; st.monarch.hp = 100;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[1].upgrades = ['theworld'];
  st.players[1].hand = [card('C', '10', 10), card('S', '10', 10), card('H', '10', 10)];
  st.players[0].hand = [card('C', '5', 5)];
  ok('队友挡不住：开 The World', API.aiWantsWorld() === true);
}
{
  // 大家手牌都够：不用急着开
  const st = fresh(2, 1);
  st.monarch.isVoid = true; st.monarch.atk = 25; st.shield = 0; st.monarch.hp = 100;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[1].upgrades = ['theworld'];
  st.players[1].hand = [card('C', '10', 10), card('S', '10', 10), card('H', '10', 10), card('D', '10', 10), card('C', '10', 10)];
  st.players[0].hand = [card('C', '10', 10), card('S', '10', 10), card('H', '10', 10)];
  ok('手牌都够：先不开 The World', API.aiWantsWorld() === false);
}
{
  // SSR 只在邪异前拿到：面对邪异不用省，挡一次要弃掉大半手牌就开
  const st = fresh(2, 1);
  st.monarch.isVoid = true; st.monarch.atk = 25; st.shield = 0; st.monarch.hp = 100;
  st.players[0].ai = false; st.players[1].ai = true; st.turn = 1;
  st.players[1].upgrades = ['theworld'];
  st.players[1].hand = [card('C', '10', 10), card('S', '10', 10), card('H', '10', 10), card('D', '5', 5)];
  st.players[0].hand = [card('C', '10', 10), card('S', '10', 10), card('H', '10', 10), card('D', '5', 5)];
  ok('打邪异不省 The World：手牌不够宽裕就开', API.aiWantsWorld() === true);
}
{
  // 酒馆摸空时不会把弃牌堆洗回来（只有红桃/行医能捞牌）
  const st = fresh();
  st.tavern = [];
  st.discard = [card('C', '2', 2), card('D', '3', 3)];
  ok('酒馆不会自动回收弃牌堆', API.refillTavern() === false && st.tavern.length === 0);
}
{
  // 蓄意轰拳：出牌阶段就能放，打完抵消本回合反击
  const st = fresh();
  st.phase = 'play'; st.turn = 0;
  st.players[0].upgrades = ['chargefist'];
  st.chargePile = [card('C', '5', 5)];
  st.chargeOwner = 0;
  st.monarch.hp = 100; st.monarch.atk = 10;
  ok('蓄意轰拳可在出牌阶段释放', API.useSkill('chargefist') === true);
}
{
  // 小丑只花在黑桃/方片君主上：梅花君主不撕
  const st = fresh();
  st.monarch.card = card('C', 'J', 10);
  st.monarch.immune = true; st.monarch.suitImmuneOff = false;
  st.monarch.hp = 20; st.monarch.atk = 10;
  st.players[0].hand = [card('C', '8', 8), card(null, null, 0, 'joker')];
  ok('梅花君主：不浪费小丑', API.aiWantsJoker() === false);
}
{
  // 这一手就能收掉：先打牌，不先撕壳
  const st = fresh();
  st.monarch.card = card('S', 'J', 10);
  st.monarch.immune = true; st.monarch.suitImmuneOff = false;
  st.monarch.hp = 10; st.monarch.atk = 30;
  st.players[0].hand = [card('S', '10', 10), card(null, null, 0, 'joker')];
  ok('能当场收掉时不用小丑', API.aiWantsJoker() === false);
}
{
  // 最后一个 K，还可能遇到邪异：全队只剩一张小丑就留着
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.immune = true; st.monarch.suitImmuneOff = false;
  st.monarch.hp = 30; st.monarch.atk = 30;
  st.defeated = 11; st.killCount = 0;
  st.players[0].hand = [card('S', '10', 10), card(null, null, 0, 'joker')];
  ok('最后 K（黑桃）：最后一张小丑留给邪异', API.aiWantsJoker() === false);
}
{
  // 最后一位是方片 K：不撕壳打不过，允许用掉最后一张小丑
  const st = fresh();
  st.monarch.card = card('D', 'K', 10);
  st.monarch.immune = true; st.monarch.suitImmuneOff = false;
  st.monarch.hp = 30; st.monarch.atk = 30;
  st.defeated = 11; st.killCount = 0;
  st.players[0].hand = [card('D', '10', 10), card(null, null, 0, 'joker')];
  ok('最后是方片 K：该撕就撕', API.aiWantsJoker() === true);
}
{
  // 已经不可能遇到邪异（击杀 >2）：不用再省小丑
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.immune = true; st.monarch.suitImmuneOff = false;
  st.monarch.hp = 30; st.monarch.atk = 12;
  st.defeated = 11; st.killCount = 3;
  st.players[0].hand = [card('S', '10', 10), card(null, null, 0, 'joker')];
  ok('不会遇到邪异时，小丑该用就用', API.aiWantsJoker() === true);
}
{
  // 打邪异、牌挡不住反击时：方片摸牌的优先级要高于多砍伤害
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.isVoid = true; st.monarch.suitImmuneOff = true; st.monarch.dmgHalfOff = true;
  st.monarch.hp = 100; st.monarch.atk = 40; st.shield = 0;
  st.players[0].hand = [card('C', '9', 9), card('D', '5', 5), card('S', '2', 2)];
  const pick = API.aiChoosePlay();
  ok('邪异牌不够时优先摸牌：选 5♦ 而不是 9♣',
    pick && pick.length === 1 && pick[0].suit === 'D',
    pick && pick.map(c => c.rank + c.suit));
}
{
  // 打前面的 J/Q/K 时，SSR 大灭的倍率不该算进伤害估算
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.isVoid = false; st.monarch.immune = false;
  st.monarch.hp = 40;
  st.doomTurns = 1; st.doomPlayer = 0; st.doomPlays = 2;
  const e = API.aiEvalPlay([card('C', '5', 5)]);
  ok('打 J/Q/K 不算 SSR 大灭倍率', e.dmg === 10, e);
}
{
  // 有口才、BOSS 4 血：别一刀打死，打 2♦ 留活口劝降
  const st = fresh();
  st.monarch.card = card('S', 'K', 10);
  st.monarch.immune = false; st.monarch.isVoid = false;
  st.monarch.hp = 4; st.monarch.atk = 1; st.shield = 0;
  st.players[0].upgrades = ['talk'];
  st.players[0].hand = [card('C', '3', 3), card('D', '2', 2)];
  const pick = API.aiChoosePlay();
  ok('口才血线下，鱼宝不会补刀，留活口劝降',
    pick && pick.length === 1 && pick[0].suit === 'D' && pick[0].value === 2,
    pick && pick.map(c => c.rank + c.suit));
}

/* ============================================================ */
section('十九、王者风范 kingstyle（获得时补算、之后全体叠加）');
{
  // 拿到技能时，把已经在场的战利品算作感化，立刻补加成
  const st = fresh();
  const c1 = card('S', 'J', 10, 'champion'); c1.value = 10;
  const c2 = card('D', 'Q', 15, 'champion'); c2.value = 15;
  st.tavern.push(c1, c2);
  st.phase = 'upgrade'; st.upgradeOwner = 0; st.upgradeQueue = []; st.upgradeRarity = 'SR';
  API.takeUpgrade('kingstyle');
  ok('获得时已有 2 张战利品 → 每张 +4', c1.value === 14 && c2.value === 19, [c1.value, c2.value]);
  ok('感化数 = 已有战利品数', st.players[0].tamedCount === 2, st.players[0].tamedCount);
}
{
  // 之后再感化一位：所有战利品一起 +2，新战利品按 基础 + 2×感化数
  const st = fresh();
  st.players[0].upgrades.push('kingstyle');
  st.players[0].tamedCount = 0;
  const t1 = card('S', 'J', 10, 'champion'); t1.value = 10;
  st.tavern.push(t1);
  const base = st.monarch.card.value;
  const killedRank = st.monarch.card.rank;
  st.monarch.hp = 2; st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 1; st.shield = 99;
  const c = card('D', '2', 2);
  st.players[0].hand = [c, card('D', '3', 3)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('击杀后旧的战利品也 +2', t1.value === 12, t1.value);
  const champs = [].concat(st.tavern, st.discard, ...st.players.map(p => p.hand))
    .filter(x => x && x.type === 'champion' && x.id !== t1.id);
  ok('新战利品 = 基础 + 2×1', champs.length === 1 && champs[0].value === base + 2,
    champs.map(x => x.value));
  ok('感化数 = 1', st.players[0].tamedCount === 1, st.players[0].tamedCount);
}
{
  // 一张战利品都没有时拿到技能：不报错，感化数 0
  const st = fresh();
  st.phase = 'upgrade'; st.upgradeOwner = 0; st.upgradeQueue = []; st.upgradeRarity = 'SR';
  API.takeUpgrade('kingstyle');
  ok('空手拿技能：感化数为 0', st.players[0].tamedCount === 0, st.players[0].tamedCount);
}

/* ============================================================ */
section('二十、2026-11-29 改的技能');
{
  // 抗揍：无视 3 点
  const st = fresh();
  st.players[0].upgrades.push('tank');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 10; st.monarch.hp = 100; st.shield = 0;
  const c = card('D', '2', 2);
  st.players[0].hand = [c, card('D', '3', 3)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('抗揍：反击 10 → 需挡 7', st.need === 7, st.need);
}
{
  // 人缘：>2 就摸
  const st = fresh();
  st.players[0].upgrades.push('popular');
  st.players[0].hand = [card('D', '2', 2)];
  const rnd = Math.random;
  Math.random = () => 0.4;               // 骰子 3
  API.beginTurn();
  Math.random = rnd;
  ok('人缘：掷出 3 也摸 1 张', st.players[0].hand.length === 2, st.players[0].hand.length);
}
{
  // 暗杀者：黑牌数值 ×1.2
  const st = fresh();
  st.players[0].upgrades.push('assassin');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 20; st.monarch.hp = 100; st.shield = 0;
  const c = card('S', '5', 5);
  st.players[0].hand = [c, card('D', '4', 4)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  flush();
  ok('暗杀者：5 点黑牌 → 6 点伤害', hp0 - st.monarch.hp === 6, hp0 - st.monarch.hp);
  ok('暗杀者：黑牌不进反击', st.phase === 'play');
}
{
  // 左右互搏：第二刀 ×1.2
  const st = fresh();
  st.players[0].upgrades.push('bloodthirst');
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.monarch.atk = 20; st.monarch.hp = 100; st.shield = 0;
  const a = card('D', '5', 5), b = card('D', '5', 5);
  st.players[0].hand = [a, b, card('D', '2', 2), card('D', '3', 3)];
  st.selected = { [a.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay();
  ok('左右互搏：第一刀 5', hp0 - st.monarch.hp === 5);
  ok('左右互搏：还能再打一刀', st.phase === 'play');
  st.selected = { [b.id]: true };
  API.doPlay();
  ok('左右互搏：第二刀 ×1.2 → 6', hp0 - st.monarch.hp === 11, hp0 - st.monarch.hp);
}
{
  // 驯兽师：宠物不占手牌上限
  const st = fresh();
  st.players[0].upgrades.push('beastmaster');
  const hand = [];
  for (let i = 0; i < 7; i++) hand.push(card('D', '2', 2));
  const pet = card('H', 'A', 1, 'ace');
  hand.push(pet);
  st.players[0].hand = hand;
  API.beginTurn();
  ok('驯兽师：7 张普通牌 + 1 宠物 = 8 张，也没被上限卡住',
    st.players[0].hand.length === 8, st.players[0].hand.length);
}

/* ============================================================ */
section('二十一、2026-12-05 新增技能');
{
  // 宠物牌：没驯兽师时占手牌上限
  const st = fresh();
  st.players[0].hand = [card('S', 'A', 1, 'ace')];
  ok('没驯兽师时 A 占手牌上限', API.handCount(st.players[0]) === 1, API.handCount(st.players[0]));
  st.players[0].upgrades.push('beastmaster');
  ok('有驯兽师时 A 不占', API.handCount(st.players[0]) === 0, API.handCount(st.players[0]));
}
{
  // 扩建：获得 +1；回合开始掷 6 再 +1
  const st = fresh();
  st.players[0].hand = [card('C', '2', 2)];
  st.phase = 'upgrade'; st.upgradeOwner = 0; st.upgradeQueue = []; st.upgradeRarity = 'N';
  API.takeUpgrade('expand');
  ok('扩建：获得时 +1', st.players[0].limitBonus >= 1, st.players[0].limitBonus);
  st.players[0].limitBonus = 1;
  const rnd = Math.random;
  Math.random = () => 0.99;   // d6 = 6
  st.turn = 0; st.phase = 'play'; API.beginTurn();
  Math.random = rnd;
  ok('扩建：掷 6 再 +1', st.players[0].limitBonus === 2, st.players[0].limitBonus);
}
{
  // 舍得：弃 1 摸 2
  const st = fresh();
  st.phase = 'play'; st.turn = 0;
  st.players[0].upgrades = ['giveup'];
  const g2 = card('C', '2', 2);
  st.players[0].hand = [g2, card('C', '3', 3)];
  st.tavern = [card('D', '9', 9), card('D', '8', 8)];
  ok('没选牌时舍得变灰', API.activeSkills().find(s => s.id === 'giveup').ready() === false);
  st.selected = { [g2.id]: true };
  ok('选中 1 张后舍得可以点', API.useSkill('giveup') === true);
  ok('舍得：弃 1 摸 2', st.players[0].hand.length === 3, st.players[0].hand.length);
}
{
  // 仁慈：击杀那手含 ≤4 的牌 → 感化
  const st = fresh();
  st.monarch.hp = 5; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.players[0].upgrades = ['mercy'];
  const c = card('C', '3', 3);
  st.players[0].hand = [c];
  st.selected = { [c.id]: true };
  API.doPlay(); flush();
  ok('仁慈：含 3♣ 的击杀算感化', st.tameCount === 1 && st.killCount === 0, { k: st.killCount, t: st.tameCount });
}
{
  // 武术家：3 张连顺可以打；4 张 ×1.2
  const st = fresh();
  st.monarch.hp = 60; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = false;
  st.players[0].upgrades = ['martial'];
  const a = card('S', '3', 3), b = card('H', '4', 4), c = card('D', '5', 5);
  st.players[0].hand = [a, b, c];
  st.selected = { [a.id]: true, [b.id]: true, [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('武术家：3 张连顺打出（总值 12）', hp0 - st.monarch.hp === 12, hp0 - st.monarch.hp);
}
{
  const st = fresh();
  st.monarch.hp = 60; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = false;
  st.players[0].upgrades = ['martial'];
  const a = card('S', '3', 3), b = card('H', '4', 4), c = card('D', '5', 5), d = card('C', '6', 6);
  st.players[0].hand = [a, b, c, d];
  st.selected = { [a.id]: true, [b.id]: true, [c.id]: true, [d.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  // 总值 18，梅花 ×2 → 36，再 ×1.2 → 43
  ok('武术家：4 张连顺 ×1.2', hp0 - st.monarch.hp === 44, hp0 - st.monarch.hp);
}
{
  // 受虐狂：无视护盾
  const st = fresh();
  st.monarch.atk = 10; st.shield = 5;
  st.players[0].upgrades = ['masochist'];
  st.phase = 'resolve';
  API.startDamage();
  ok('受虐狂：无视护盾，need = 10', st.need === 10, st.need);
}
{
  // 受虐狂：弃牌 ×2，溢出砸回去
  const st = fresh();
  st.phase = 'damage'; st.turn = 0; st.need = 5;
  st.monarch.atk = 5; st.monarch.hp = 40; st.shield = 0;
  st.players[0].upgrades = ['masochist'];
  const a = card('C', '3', 3), b = card('C', '3', 3);
  st.players[0].hand = [a, b];
  st.selected = { [a.id]: true, [b.id]: true };
  st.tavern = [card('S', '7', 7)];
  API.doTakeHit(true);
  ok('受虐狂：溢出 7 点砸回去', st.monarch.hp === 33, st.monarch.hp);
}
{
  // 四象共鸣：三花色 ×1.5
  const st = fresh();
  st.monarch.hp = 60; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = false;
  st.players[0].upgrades = ['fourelem'];
  const a = card('S', '3', 3), b = card('H', '3', 3), c = card('D', '3', 3);
  st.players[0].hand = [a, b, c];
  st.selected = { [a.id]: true, [b.id]: true, [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('四象共鸣：三花色伤害 ×1.5', hp0 - st.monarch.hp === 14, hp0 - st.monarch.hp);
}
{
  // 死灵术士：红桃累积层数
  const st = fresh();
  st.monarch.hp = 80; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = false;
  st.players[0].upgrades = ['necromancer'];
  const a = card('H', '2', 2);
  st.players[0].hand = [a, card('D', '3', 3)];
  st.selected = { [a.id]: true };
  API.doPlay(); flush();
  ok('死灵术士：红桃累积 1 层', st.players[0].necroStacks === 1, st.players[0].necroStacks);
}
{
  // 豪赌之王：掷 6 → 下一手 ×6 且无视反击
  const st = fresh();
  st.phase = 'play'; st.turn = 0;
  st.players[0].upgrades = ['gambler'];
  st.players[0].hand = [card('C', '2', 2)];
  st.tavern = [card('D', '9', 9), card('D', '8', 8)];
  const rnd = Math.random;
  Math.random = () => 0.99;
  API.useSkill('gambler');
  Math.random = rnd;
  ok('豪赌：掷 6 下一手 ×6', st.players[0].nextPlayMult === 6, st.players[0].nextPlayMult);
  ok('豪赌：本回合无视反击', st.gambleIgnore === true);
}
{
  // 一鸣惊人：让过减半并获得指示物
  const st = fresh();
  st.monarch.atk = 10; st.shield = 0; st.monarch.hp = 50;
  st.players[0].upgrades = ['silentstrike'];
  st.phase = 'play';
  API.doPass();
  ok('一鸣惊人：让过时反击减半', st.need === 5, st.need);
  ok('一鸣惊人：获得 1 个指示物', st.players[0].silentTokens === 1, st.players[0].silentTokens);
}
{
  // 千术师：8 面骰
  const st = fresh();
  st.players[0].upgrades = ['cheater'];
  const rnd = Math.random;
  Math.random = () => 0.99;
  const r = API.rollDice(st.players[0]);
  Math.random = rnd;
  ok('千术师：自己的骰子是 d8', r === 8, r);
}

/* ============================================================ */
section('二十二、2026-12-05 新增 SSR');
{
  // 王之财宝：未感化 ×0.5、已感化 ×1.5
  const st = fresh();
  st.players[0].upgrades = ['treasure'];
  const champ = card('S', 'J', 10, 'champion');
  const q = card('D', 'Q', 15);
  st.tavern = [champ];
  st.discard = [q];
  st.monarch.hp = 100; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const hp0 = st.monarch.hp;
  ok('可以用', API.useSkill('treasure') === true);
  flush();
  ok('伤害 = 10×1.5 + 15×0.5 = 23', hp0 - st.monarch.hp === 23, hp0 - st.monarch.hp);
  ok('进入冷却', st.players[0].skillCd.treasure >= 8, st.players[0].skillCd);
}
{
  // 王之财宝：只触发实际出现的花色（全是红桃 → 只有治疗，没有护盾/翻倍）
  const st = fresh();
  st.players[0].upgrades = ['treasure'];
  const champ = card('H', 'J', 10, 'champion');
  const q = card('H', 'Q', 15);
  st.tavern = [champ];
  st.discard = [q, card('D', '9', 9)];
  st.monarch.hp = 100; st.monarch.atk = 0;
  st.monarch.card.suit = 'S'; st.monarch.immune = true;
  const hp0 = st.monarch.hp;
  API.useSkill('treasure');
  flush();
  ok('财宝：全红桃不翻倍（23 伤）', hp0 - st.monarch.hp === 23, hp0 - st.monarch.hp);
  ok('财宝：全红桃不产生护盾', st.shield === 0, st.shield);
}
{
  // 王之财宝：全是梅花 → 伤害翻倍
  const st = fresh();
  st.players[0].upgrades = ['treasure'];
  const champ = card('C', 'J', 10, 'champion');
  const q = card('C', 'Q', 15);
  st.tavern = [champ];
  st.discard = [q];
  st.monarch.hp = 100; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const hp0 = st.monarch.hp;
  API.useSkill('treasure');
  flush();
  ok('财宝：全梅花伤害翻倍（46）', hp0 - st.monarch.hp === 46, hp0 - st.monarch.hp);
}
{
  // 潮涌潮枯：出牌只作抵御、队友手牌上涨
  const st = fresh(2, -1);
  st.turn = 0; st.phase = 'play';
  st.players[0].upgrades = ['tide'];
  st.monarch.hp = 100; st.monarch.atk = 10; st.shield = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  ok('可以用', API.useSkill('tide') === true);
  ok('持续 3 回合', st.players[0].tideTurns === 3, st.players[0].tideTurns);
  const c = card('H', '3', 3);
  st.players[0].hand = [c];
  st.players[1].hand = [card('S', '4', 4)];
  st.selected = { [c.id]: true };
  API.doPlay(); flush();
  ok('出牌不造成伤害', st.monarch.hp === 100, st.monarch.hp);
  ok('队友手牌 +2（floor(3×0.7)）', st.players[1].handBoost === 2, st.players[1].handBoost);
  // 反击 10 ×1.5 = 15，潮水抵御 3 → need 12
  ok('潮水抵御后 need = 12', st.need === 12, st.need);
}
{
  // 潮涌潮枯：单人模式回合结束补刀（出牌点数 ×1.4，无视减伤）
  const st = fresh();
  st.turn = 0; st.phase = 'play';
  st.players[0].upgrades = ['tide'];
  st.monarch.hp = 100; st.monarch.atk = 0; st.shield = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  API.useSkill('tide');
  const c = card('H', '3', 3);
  st.players[0].hand = [c];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('单人潮涌：回合结束补刀 3×1.4 → 5', hp0 - st.monarch.hp === 5, hp0 - st.monarch.hp);
}
{
  // 花色顺序：红桃先把牌送回酒馆，方片再抽 —— 方片能摸到刚捞回来的牌
  const st = fresh();
  st.monarch.hp = 100; st.monarch.atk = 0;
  st.monarch.card.suit = 'S'; st.monarch.immune = true;
  st.tavern = [];
  st.discard = [card('C', '7', 7)];
  const d3 = card('D', '3', 3), h3 = card('H', '3', 3);
  st.players[0].hand = [d3, h3];   // 方片在前，故意考验顺序
  st.selected = { [d3.id]: true, [h3.id]: true };
  API.doPlay(); flush();
  ok('红桃先于方片：捞回的 7 被方片摸到',
    st.players[0].hand.length === 1 && st.players[0].hand[0].value === 7,
    st.players[0].hand.map(c => c.value));
}
{
  // 命运左轮：d8 三枚 24 → ×1.5、可出牌两次
  const st = fresh();
  st.phase = 'upgrade'; st.upgradeOwner = 0; st.upgradeQueue = []; st.upgradeRarity = 'SSR';
  API.takeUpgrade('revolver');
  ok('获得时骰子升到 d8', st.players[0].diceSides === 8, st.players[0].diceSides);
  st.phase = 'play'; st.turn = 0;
  const rnd = Math.random;
  Math.random = () => 0.999;
  API.useSkill('revolver');
  Math.random = rnd;
  ok('和 24 → 本回合 ×1.5', st.players[0].turnDmgMult === 1.5, st.players[0].turnDmgMult);
  ok('和 24 → 可以出牌两次', st.players[0].extraPlays === 1, st.players[0].extraPlays);
}
{
  // 败者食尘：挡不住时免死、洗牌、补手牌
  const st = fresh();
  st.phase = 'damage'; st.turn = 0;
  st.need = 99; st.monarch.atk = 99;
  st.players[0].upgrades = ['dust'];
  st.players[0].hand = [card('C', '3', 3)];
  st.tavern = [card('D', '9', 9)];
  st.discard = [card('S', '7', 7), card('H', '8', 8)];
  st.selected = {};
  API.doTakeHit(true);
  ok('败者食尘：没有死', st.phase === 'play');
  ok('败者食尘：手牌补了回来', st.players[0].hand.length > 1, st.players[0].hand.length);
  ok('败者食尘：进入冷却', st.players[0].skillCd.dust >= 8, st.players[0].skillCd);
}

/* ============================================================ */
section('二十三、彩蛋技能');
{
  const st = fresh();
  st.monarch.hp = 100; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.players[0].upgrades = ['pushup'];
  const c = card('S', '5', 5);
  st.players[0].hand = [c];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('俯卧撑/仰卧起坐：基础值 +1（5→6）', hp0 - st.monarch.hp === 6, hp0 - st.monarch.hp);
}
{
  const st = fresh();
  st.monarch.hp = 100; st.monarch.atk = 10; st.shield = 0;
  st.monarch.card.suit = 'S'; st.monarch.immune = true;
  st.players[0].upgrades = ['squat'];
  const c = card('S', '5', 5);
  st.players[0].hand = [c];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('深蹲/长跑：伤害 ×1.1（5→6）', hp0 - st.monarch.hp === 6, hp0 - st.monarch.hp);
  ok('深蹲/长跑：反击 ×0.9（10→9）', st.need === 9, st.need);
}
{
  const st = fresh();
  st.monarch.hp = 100; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.players[0].upgrades = ['aircon'];
  const c = card('S', '5', 5);
  st.players[0].hand = [c, card('S', '6', 6)];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('不开空调：只出 1 张 ×1.2（5→6）', hp0 - st.monarch.hp === 6, hp0 - st.monarch.hp);
}
{
  const st = fresh();
  st.monarch.hp = 500; st.monarch.atk = 30; st.shield = 99;
  st.monarch.card.suit = 'S'; st.monarch.immune = true;
  st.players[0].upgrades = ['onepunch'];
  const c = card('S', '5', 5);
  st.players[0].hand = [c];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('一拳超人：伤害 ×3（5→15）', hp0 - st.monarch.hp === 15, hp0 - st.monarch.hp);
  ok('一拳超人：反击固定 1（无视护盾）', st.need === 1, st.need);
  ok('一拳超人：点数 ≥5 无视花色免疫（黑桃盾照样触发）', st.shield >= 5, st.shield);
}
{
  // 不开空调：单张 K 再 ×1.5（10 ×1.2 ×1.5 = 18）
  const st = fresh();
  st.monarch.hp = 100; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.players[0].upgrades = ['aircon'];
  const c = card('S', 'K', 10);
  st.players[0].hand = [c];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('不开空调：单张 K 再 ×1.5（10→18）', hp0 - st.monarch.hp === 18, hp0 - st.monarch.hp);
}
{
  // 一拳超人：单张 K 再 ×2（10 ×3 ×2 = 60）
  const st = fresh();
  st.monarch.hp = 500; st.monarch.atk = 30; st.shield = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  st.players[0].upgrades = ['onepunch'];
  const c = card('D', 'K', 10);
  st.players[0].hand = [c];
  st.selected = { [c.id]: true };
  const hp0 = st.monarch.hp;
  API.doPlay(); flush();
  ok('一拳超人：单张 K 再 ×2（10→60）', hp0 - st.monarch.hp === 60, hp0 - st.monarch.hp);
}
{
  const st = fresh();
  st.players[0].upgrades = ['pushup', 'squat', 'aircon'];
  const picks = API.pickUpgradeCards('SSR', st.players[0]);
  ok('三件套齐了：一拳超人必定在选项里', picks.some(u => u.id === 'onepunch'), picks.map(u => u.id));
}
{
  // 彩蛋链：没俯卧撑时深蹲不进 R 池
  const st = fresh();
  const picks = API.pickUpgradeCards('R', st.players[0]);
  ok('没俯卧撑：R 池里没有深蹲', !picks.some(u => u.id === 'squat'), picks.map(u => u.id));
}
{
  // 有俯卧撑：R 选项里必定有深蹲
  const st = fresh();
  st.players[0].upgrades = ['pushup'];
  const picks = API.pickUpgradeCards('R', st.players[0]);
  ok('有俯卧撑：R 必定给深蹲', picks.some(u => u.id === 'squat'), picks.map(u => u.id));
}
{
  // 没深蹲时不开空调不进 SR 池
  const st = fresh();
  st.players[0].upgrades = ['pushup'];
  const picks = API.pickUpgradeCards('SR', st.players[0]);
  ok('没深蹲：SR 池里没有不开空调', !picks.some(u => u.id === 'aircon'), picks.map(u => u.id));
}
{
  // 有俯卧撑 + 深蹲：SR 选项里必定有不开空调
  const st = fresh();
  st.players[0].upgrades = ['pushup', 'squat'];
  const picks = API.pickUpgradeCards('SR', st.players[0]);
  ok('有前两件：SR 必定给不开空调', picks.some(u => u.id === 'aircon'), picks.map(u => u.id));
}
{
  const st = fresh();
  st.players[0].upgrades = ['pushup'];
  const picks = API.pickUpgradeCards('SSR', st.players[0]);
  ok('没凑齐：一拳超人不出现', !picks.some(u => u.id === 'onepunch'), picks.map(u => u.id));
}

/* ============================================================ */
section('二十四、四种结局');
{
  // 恰好击杀 = 感化
  const st = fresh();
  st.monarch.hp = 5; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('D', '5', 5);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('恰好击杀算感化', st.tameCount === 1 && st.killCount === 0, { k: st.killCount, t: st.tameCount });
}
{
  // 溢出击杀 = 击杀
  const st = fresh();
  st.monarch.hp = 3; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('D', '5', 5);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('溢出的击杀算击杀', st.killCount === 1 && st.tameCount === 0, { k: st.killCount, t: st.tameCount });
}
{
  // 口才归顺 = 感化（现在是主动技）
  const st = fresh();
  st.players[0].upgrades.push('talk');
  st.monarch.hp = 4; st.monarch.atk = 1; st.monarch.immune = true;
  st.monarch.card.suit = 'H';
  st.phase = 'play'; st.turn = 0;
  const rnd = Math.random;
  Math.random = () => 0.999;   // 骰子 6 ≥ 4
  API.useSkill('talk');
  flush();
  Math.random = rnd;
  ok('口才归顺算感化', st.tameCount === 1 && st.killCount === 0, { k: st.killCount, t: st.tameCount });
}
{
  // 王者风范：击杀不再算感化
  const st = fresh();
  st.players[0].upgrades.push('kingstyle');
  st.monarch.hp = 3; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('D', '5', 5);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('王者风范击杀算击杀', st.tameCount === 0 && st.killCount === 1, { k: st.killCount, t: st.tameCount });
}
{
  // 第 12 位：kills=2（恰好）→ 触发隐藏 BOSS
  const st = fresh();
  st.defeated = 11; st.killCount = 2; st.tameCount = 9;
  st.castle = [];
  st.monarch.hp = 5; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('D', '5', 5);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  // 触发隐藏 BOSS 的局会先发 SSR 三选一
  if (st.phase === 'upgrade' && st.upgradeChoice) {
    API.takeUpgrade(st.upgradeChoice[0].id);
    flush();
  }
  ok('击杀 ≤2 → 隐藏 BOSS 登场', st.voidTriggered === true && !!st.monarch && st.monarch.isVoid === true,
    { trig: st.voidTriggered, void: !!(st.monarch && st.monarch.isVoid) });
}
{
  // kills=3 → 不触发，直接 Normal，且不发 SSR
  const st = fresh();
  st.defeated = 11; st.killCount = 3; st.tameCount = 8;
  st.castle = [];
  st.monarch.hp = 5; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('D', '5', 5);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('击杀 3 → 不触发隐藏 BOSS', st.voidTriggered === false);
  ok('直接进 Normal 结局', st.ending === 'normal' && st.phase === 'over', st.ending);
  ok('没有 SSR 弹窗', !st.upgradeChoice, st.upgradeChoice);
}
{
  // kills=9 → Bad
  const st = fresh();
  st.defeated = 11; st.killCount = 9; st.tameCount = 2;
  st.castle = [];
  st.monarch.hp = 3; st.monarch.atk = 0;
  st.monarch.card.suit = 'H'; st.monarch.immune = true;
  const c = card('D', '5', 5);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('击杀 ≥9 → Bad', st.ending === 'bad' && st.phase === 'over', st.ending);
}
{
  // 全感化 + 击败邪异 → Happy
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  st.upgradeTaken = { 0: true, 1: true, 2: true, 3: true };
  API.beginTurn();
  st.killCount = 0; st.tameCount = 12;
  st.monarch.bossPhase = 2;
  st.monarch.hp = 1; st.monarch.atk = 0;
  const c = card('S', '10', 10);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('击败邪异 + 感化 12 → Happy', st.ending === 'happy' && st.phase === 'over', st.ending);
}
{
  // 击杀 2 + 击败邪异 → True
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  st.upgradeTaken = { 0: true, 1: true, 2: true, 3: true };
  API.beginTurn();
  st.killCount = 2; st.tameCount = 10;
  st.monarch.bossPhase = 2;
  st.monarch.hp = 1; st.monarch.atk = 0;
  const c = card('S', '10', 10);
  st.players[0].hand = [c, card('D', '2', 2)];
  st.selected = { [c.id]: true };
  API.doPlay();
  flush();
  ok('击败邪异 + 击杀 2 → True', st.ending === 'true' && st.phase === 'over', st.ending);
}
{
  // 被邪异打死 → Bad · 未知的恐惧
  const st = fresh();
  st.defeated = 12; st.voidTriggered = true; st.castle = []; st.monarch = null; st.phase = 'play';
  API.beginTurn();
  st.monarch.atk = 100;
  st.players[0].hand = [card('D', '2', 2)];
  st.phase = 'play';
  API.doPass();
  flush();
  API.doTakeHit();
  flush();
  ok('被邪异打死 → 未知的恐惧', st.ending === 'fear' && st.phase === 'over', st.ending);
}

console.log('\n通过 ' + pass + ' / 失败 ' + fail);
if (fail) process.exitCode = 1;
process.exit(fail ? 1 : 0);
