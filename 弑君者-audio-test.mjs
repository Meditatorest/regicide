// 弑君者 · 音频调度自测（假 AudioContext，无声音）
// 用假上下文把 BGM 的每一拍都跑一遍，专门盯「邪异之源」那层有没有漏参数 / 爆错。
// 用法：node 弑君者-audio-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(here, '弑君者.html'), 'utf8');
const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];

/* ---------------- 假 WebAudio ---------------- */
class Param {
  constructor(v) { this.value = v || 0; }
  setValueAtTime(v) { this.value = v; return this; }
  linearRampToValueAtTime(v) { this.value = v; return this; }
  exponentialRampToValueAtTime(v) {
    if (!(v > 0)) throw new Error('exponentialRamp 的目标值必须 > 0，收到 ' + v);
    this.value = v; return this;
  }
  cancelScheduledValues() { return this; }
}

let ac = null;
class FakeAC {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 48000;
    this.state = 'running';
    this.destination = { connect() {} };
    this.oscCount = 0;
    this.shaperCount = 0;
    this.srcCount = 0;
    ac = this;
  }
  createGain() { return { gain: new Param(1), connect() {}, disconnect() {} }; }
  createOscillator() {
    this.oscCount++;
    return {
      type: 'sine', frequency: new Param(440), detune: new Param(0),
      connect() {}, start() {}, stop() {}, onended: null
    };
  }
  createBiquadFilter() {
    return { type: 'lowpass', frequency: new Param(350), Q: new Param(1), gain: new Param(0), connect() {} };
  }
  createBuffer(ch, len, rate) {
    return { length: len, sampleRate: rate, numberOfChannels: ch, getChannelData: () => new Float32Array(len) };
  }
  createBufferSource() {
    this.srcCount++;
    return { buffer: null, loop: false, connect() {}, start() {}, stop() {} };
  }
  createDelay() { return { delayTime: new Param(0), connect() {} }; }
  createWaveShaper() {
    this.shaperCount++;
    return { curve: null, oversample: 'none', connect() {} };
  }
  resume() { this.state = 'running'; }
  close() { this.state = 'closed'; }
}

globalThis.window = { AudioContext: FakeAC };

let intervalFn = null;
globalThis.setInterval = (fn) => { intervalFn = fn; return 1; };
globalThis.clearInterval = () => { intervalFn = null; };
globalThis.setTimeout = () => 0;
globalThis.clearTimeout = () => {};

new Function(src)();
const API = globalThis.__regicide;

let pass = 0, fail = 0;
function ok(name, cond, info) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (info === undefined ? '' : '  → ' + JSON.stringify(info))); }
}
function section(t) { console.log('\n' + t); }

function runTicks(n) {
  for (let i = 0; i < n; i++) {
    ac.currentTime += 0.07;
    if (intervalFn) intervalFn();
  }
}

/* ============================================================ */
section('一、BGM 起得来');
API.startGame(1, -1);
const S = API.sound;
ok('假上下文被创建', !!ac);
ok('调度器跑起来了', typeof intervalFn === 'function');

/* ============================================================ */
section('二、四档君主都不炸');
for (const tier of [0, 1, 2, 3]) {
  S.setTier(tier);
  ok('第 ' + tier + ' 档 setTier', S.getTier() === tier);
  let err = null;
  try { runTicks(40); } catch (e) { err = e.message; }
  ok('第 ' + tier + ' 档跑 40 拍没抛错', err === null, err);
}

/* ============================================================ */
section('三、邪异之源那一层');
const oscBefore = ac.oscCount;
S.setTier(4);
ok('setTier(4) 生效', S.getTier() === 4);
let err4 = null;
try { runTicks(80); } catch (e) { err4 = e.message; }
ok('跑 80 拍没抛错（心跳 / 耳语 / 金属钟 / 滑音）', err4 === null, err4);
ok('邪异层确实在出声音', ac.oscCount > oscBefore + 30, ac.oscCount - oscBefore);
ok('挂了失真（WaveShaper）', ac.shaperCount >= 1, ac.shaperCount);
ok('噪声源用上了（耳语）', ac.srcCount >= 1, ac.srcCount);
ok('setTier 乱传也不会越界', (S.setTier(99), S.getTier() === 4));

/* ============================================================ */
section('四、邪异 BOSS 出场音效');
let errSfx = null;
try { S.play('void'); } catch (e) { errSfx = e.message; }
ok('void 音效不抛错', errSfx === null, errSfx);
ok('音效没把 BGM 停掉', S.getTier() === 4);

console.log('\n通过 ' + pass + ' / 失败 ' + fail);
process.exit(fail ? 1 : 0);
