// js/main.js — 初始化入口、对外测试接口 __regicide 与启动钩子
'use strict';

/* ============================ 初始化 ============================ */

function init() {
  if (typeof Settings !== 'undefined' && Settings) Settings.applyToRuntime();
  if (typeof TitleUI !== 'undefined' && TitleUI) TitleUI.bindEvents();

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
    bb.addEventListener('click', function () {
      var cur = Settings.get();
      Settings.setBgmMuted(!cur.bgmMuted);
    });
  }
  var bsx = $('#btnSfx');
  if (bsx) {
    bsx.addEventListener('click', function () {
      var cur = Settings.get();
      Settings.setSfxMuted(!cur.sfxMuted);
    });
  }
  var bfx = $('#btnFx');
  if (bfx) {
    bfx.addEventListener('click', function () {
      var r = FX.getRate();
      Settings.setFxRate(r === 1 ? 2 : (r === 2 ? 4 : 1));
    });
  }
  Settings.syncTopbarButtons();

  document.addEventListener('pointerdown', function () { Sound.unlock(); }, { once: true });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('.btn, .ts-item, .diff-card, .partner-card, .hotseat-btn')) {
      Sound.play('click');
    }
  });

  var br = $('#btnRestart');
  if (br) br.addEventListener('click', function () {
    if (!G) { TitleUI.openDifficultySelect(); return; }
    openPanel(
      '<div class="result-big" style="font-size:20px;color:#e0c887;">重新开始？</div>' +
      '<p class="ov-text" style="margin-top:18px;">将返回难度选择重新开局（自动存档仍会保留本次进度前的一刻）。</p>' +
      '<div class="ov-btns">' +
        '<button class="btn primary" id="rsYes">重新开局</button>' +
        '<button class="btn" id="rsNo">继续这局</button>' +
      '</div>'
    );
    document.querySelector('#rsYes').addEventListener('click', function () {
      closePanel();
      TitleUI.returnToTitle();
      TitleUI.openDifficultySelect();
    });
    document.querySelector('#rsNo').addEventListener('click', closePanel);
  });

  var bs = $('#btnRules'); if (bs) bs.addEventListener('click', showRules);
  var bsk = $('#btnSkills'); if (bsk) bsk.addEventListener('click', showSkillsPanel);
  var bsv = $('#btnSave'); if (bsv) bsv.addEventListener('click', function () { TitleUI.openSaves('battle'); });
  var bst = $('#btnSettings'); if (bst) bst.addEventListener('click', function () { TitleUI.openSettings(); });
  var btm = $('#btnTitleMenu'); if (btm) btm.addEventListener('click', function () {
    if (!G || G.phase === 'over') { TitleUI.returnToTitle(); return; }
    openPanel(
      '<div class="result-big" style="font-size:20px;color:#e0c887;">返回开始界面？</div>' +
      '<p class="ov-text" style="margin-top:18px;">当前进度会自动写入「自动存档」，随时可以从「读取存档」继续。</p>' +
      '<div class="ov-btns">' +
        '<button class="btn primary" id="tmYes">保存并返回</button>' +
        '<button class="btn" id="tmNo">留在牌桌</button>' +
      '</div>'
    );
    document.querySelector('#tmYes').addEventListener('click', function () {
      closePanel();
      TitleUI.returnToTitle();
    });
    document.querySelector('#tmNo').addEventListener('click', closePanel);
  });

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
  var ckt = $('#comicSkipTop'); if (ckt) ckt.addEventListener('click', closeComic);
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

  if (!introSeen()) {
    TitleUI.showHome();
    showComic();
  } else {
    TitleUI.showHome();
  }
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
  settings: Settings,
  saves: SaveManager,
  gallery: Gallery,
  title: TitleUI,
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
