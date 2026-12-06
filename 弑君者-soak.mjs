// 弑君者 · 难度压测：两边都交给鱼宝 AI 自己打，统计打到第几位。
// 用法：node 弑君者-soak.mjs [每档局数，默认 120]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(process.env.REGICIDE_HTML || path.join(here, '弑君者.html'), 'utf8');
const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// ---- 假时钟：setTimeout 收进队列，手动推 ----
const pending = [];
globalThis.setTimeout = (fn, ms) => { const id = { fn, ms }; pending.push(id); return id; };
globalThis.clearTimeout = (id) => { const i = pending.indexOf(id); if (i >= 0) pending.splice(i, 1); };

new Function(src)();
const API = globalThis.__regicide;

const RUNS = Number(process.argv[2] || 120);

function playOne(nPlayers) {
  pending.length = 0;
  API.startGame(nPlayers, -1);
  const st = API.state;
  st.players.forEach(p => { p.ai = true; });   // 全员交给 AI
  st.phase = 'play';
  API.beginTurn();                              // 踢一脚，让 AI 排上第一个动作

  let steps = 0, stalled = false;
  while (st.phase !== 'over' && steps < 8000) {
    if (st.phase === 'upgrade' && st.upgradeChoice && st.upgradeChoice.length) {
      // 三选一弹窗：没人点，替它挑第一个（顺序本来就是随机的）
      const who = st.players[st.upgradeOwner >= 0 ? st.upgradeOwner : st.turn];
      who.upgrades.push(st.upgradeChoice[0].id);
      st.upgradeTaken[st.upgradeStage] = true;
      st.upgradeChoice = null;
      st.phase = 'play';
      API.beginTurn();
      continue;
    }
    if (!pending.length) { stalled = true; break; }
    const t = pending.shift();
    try { t.fn(); } catch (e) { stalled = true; console.log('  !! ' + e.message); break; }
    steps++;
  }
  return {
    defeated: st.defeated, rounds: st.rounds, stalled,
    won: st.log.some(l => /王座，归你们了/.test(l.text))
  };
}

for (const n of [1, 2, 3, 4]) {
  let win = 0, sumD = 0, sumR = 0, stuck = 0;
  const hist = {};
  for (let i = 0; i < RUNS; i++) {
    const r = playOne(n);
    if (r.stalled) stuck++;
    if (r.won) win++;
    sumD += r.defeated; sumR += r.rounds;
    hist[r.defeated] = (hist[r.defeated] || 0) + 1;
  }
  console.log(n + ' 人局 ×' + RUNS + '：通关 ' + win + ' 局（' + (win / RUNS * 100).toFixed(1) + '%），' +
    '平均打到第 ' + (sumD / RUNS).toFixed(1) + ' 位，平均 ' + (sumR / RUNS).toFixed(0) + ' 回合，卡住 ' + stuck + ' 局');
  console.log('   击败数分布：' + Object.keys(hist).sort((a, b) => a - b).map(k => k + '关:' + hist[k]).join('  '));
}
process.exit(0);
