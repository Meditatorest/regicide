// js/main.js — 初始化入口、对外测试接口 __regicide 与启动钩子
'use strict';

/* ============================ 初始化 ============================ */

function init() {
  var row = $('#playersRow');
  if (row) row.addEventListener('click', onCardClick);

  var bp = $('#btnPlay'); if (bp) bp.addEventListener('click', function () { doPlay(); });
  var bq = $('#btnPass'); if (bq) bq.addEventListener('click', function () { doPass(); });
  var bh = $('#btnHit'); if (bh) bh.addEventListener('click', function () { doTakeHit(); });

  var sb = $('#skillBar');
  if (sb) sb.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-skill]') : null;
    if (!b || b.disabled) return;
    useSkill(b.getAttribute('data-skill'));
  });

  var bb = $('#btnBgm');
  if (bb) {
    bb.classList.toggle('off', !Sound.bgmOn());
    bb.addEventListener('click', function () {
      Sound.setBgm(!Sound.bgmOn());
      bb.classList.toggle('off', !Sound.bgmOn());
    });
  }
  var bsx = $('#btnSfx');
  if (bsx) {
    bsx.classList.toggle('off', !Sound.sfxOn());
    bsx.addEventListener('click', function () {
      Sound.setSfx(!Sound.sfxOn());
      bsx.classList.toggle('off', !Sound.sfxOn());
    });
  }
  var bfx = $('#btnFx');
  if (bfx) {
    var fxLabel = function () { bfx.textContent = '演 ×' + FX.getRate(); };
    fxLabel();
    bfx.addEventListener('click', function () {
      var r = FX.getRate();
      FX.setRate(r === 1 ? 2 : (r === 2 ? 4 : 1));
      fxLabel();
    });
  }

  document.addEventListener('pointerdown', function () { Sound.unlock(); }, { once: true });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('.btn')) Sound.play('click');
  });

  var br = $('#btnRestart');
  if (br) br.addEventListener('click', function () {
    if (!G) { showStartOverlay(); return; }
    openPanel(
      '<div class="result-big" style="font-size:20px;color:#e0c887;">重新开始？</div>' +
      '<p class="ov-text" style="margin-top:18px;">当前这局的进度会丢掉。</p>' +
      '<div class="ov-btns">' +
        '<button class="btn primary" id="rsYes">重开</button>' +
        '<button class="btn" id="rsNo">继续这局</button>' +
      '</div>'
    );
    document.querySelector('#rsYes').addEventListener('click', function () {
      closePanel();
      showStartOverlay();
    });
    document.querySelector('#rsNo').addEventListener('click', closePanel);
  });

  var bs = $('#btnRules'); if (bs) bs.addEventListener('click', showRules);
  var bsk = $('#btnSkills'); if (bsk) bsk.addEventListener('click', showSkillsPanel);

  var eb = $('#endBtn');
  if (eb) eb.addEventListener('click', function () {
    eb.style.display = 'none';
    showEndOverlay(!!(G && G.overWin));
  });

  var ms = $('#monarchSlot');
  if (ms) ms.addEventListener('click', showMonarchDetail);

  document.addEventListener('keydown', onKey);

  var cn = $('#comicNext'); if (cn) cn.addEventListener('click', comicNextPage);
  var ck = $('#comicSkip'); if (ck) ck.addEventListener('click', closeComic);
  var cimg = $('#comicImg'); if (cimg) cimg.addEventListener('click', comicNextPage);
  var cbox = $('#comic');
  if (cbox) cbox.addEventListener('pointerdown', function () { Sound.unlock(); });

  var auto = null;
  var withAI = false;
  try {
    if (typeof location !== 'undefined' && location.search) {
      var qp = new URLSearchParams(location.search);
      auto = qp.get('players');
      withAI = qp.get('ai') === '1';
    }
  } catch (e) { auto = null; }
  if (auto && /^[1-4]$/.test(auto)) {
    var n = Number(auto);
    if (withAI && n >= 2) { startGame(n, n - 1); return; }
    startGame(n);
    return;
  }

  if (!introSeen()) showComic();
  else showStartOverlay();
}

/* 对外暴露，方便测试和二次开发 */
var API = {
  startGame: startGame,
  createGame: createGame,
  get state() { return G; },
  getSelectedCards: getSelectedCards,
  validateSelection: validateSelection,
  doPlay: doPlay,
  doPass: doPass,
  doTakeHit: doTakeHit,
  beginTurn: beginTurn,
  sound: Sound,
  monarchArt: monarchArt,
  aiWantsJoker: aiWantsJoker,
  aiWantsWorld: aiWantsWorld,
  refillTavern: refillTavern,
  aiShouldPassForHuman: aiShouldPassForHuman,
  aiChoosePlay: aiChoosePlay,
  aiEvalPlay: aiEvalPlay,
  aiCanTameExactly: aiCanTameExactly,
  limitOf: limitOf,
  handCount: handCount,
  rollDice: rollDice,
  pickUpgradeCards: pickUpgradeCards,
  startDamage: startDamage,
  hasUpgrade: hasUpgrade,
  useSkill: useSkill,
  takeUpgrade: takeUpgrade,
  endGame: endGame,
  fx: FX,
  endingType: endingType,
  activeSkills: function () { return ACTIVE_SKILLS; },
  render: render
};
if (typeof globalThis !== 'undefined') globalThis.__regicide = API;

if (HAS_DOM) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
