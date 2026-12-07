// js/title.js — 绯夜哥特全屏开始界面、难度/模式选择、多槽存档、分章帮助、全局设置、CG与敌方图鉴
'use strict';

var TitleUI = (function () {
  var currentModal = null;     // 'difficulty' | 'mode' | 'saves' | 'help' | 'settings' | 'gallery' | 'achievements' | null
  var savesMode = 'title';     // 'title' | 'battle'
  var chosenDifficulty = 'normal';
  var helpTab = 0;
  var galleryTab = 'cg';       // 'cg' | 'enemy'
  var capturingTarget = null;  // 正在录键的目标键位名
  var confirmKey = null;       // 二次确认标记（如 'del:slot1' / 'ov:slot2'）
  var menuFocusIdx = 0;
  var comicReturnToGallery = false;

  // 绝望难度动态乱码定时器
  var glitchTimer = null;
  // 背景余烬粒子动画句柄
  var particleRaf = null;
  var particles = [];

  var GLITCH_POOL = ['▓', '▒', '░', '╬', '╪', '┼', '☩', '✠', '⊗', '⊘', '◊', '‡', '§', '※', '▲', '▽'];
  var GLITCH_COMB = ['\u0337', '\u0338', '\u0335', '\u0336', '\u030d', '\u0352', '\u0311'];

  function randPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function buildDespairHTML(staticMode) {
    if (staticMode) {
      return '<span class="dg-noise">▓▒</span>' +
        '<span class="dg-core">绝</span>' +
        '<span class="dg-noise">╬░</span>' +
        '<span class="dg-core">望</span>' +
        '<span class="dg-noise">▒▓</span>';
    }
    var n1 = randPick(GLITCH_POOL) + randPick(GLITCH_COMB) + randPick(GLITCH_POOL);
    var n2 = randPick(GLITCH_POOL) + randPick(GLITCH_COMB) + randPick(GLITCH_POOL);
    var n3 = randPick(GLITCH_POOL) + randPick(GLITCH_COMB);
    var c1 = '绝' + (Math.random() < 0.65 ? randPick(GLITCH_COMB) : '');
    var c2 = '望' + (Math.random() < 0.65 ? randPick(GLITCH_COMB) : '');
    return '<span class="dg-noise">' + n1 + '</span>' +
      '<span class="dg-core">' + c1 + '</span>' +
      '<span class="dg-noise">' + n2 + '</span>' +
      '<span class="dg-core">' + c2 + '</span>' +
      '<span class="dg-noise">' + n3 + '</span>';
  }

  function stopGlitch() {
    if (glitchTimer) { clearInterval(glitchTimer); glitchTimer = null; }
  }

  function startGlitch() {
    stopGlitch();
    var el = document.getElementById('despairGlitchText');
    if (!el) return;
    var reduced = false;
    try { reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    el.innerHTML = buildDespairHTML(reduced);
    if (reduced) return;
    glitchTimer = setInterval(function () {
      var target = document.getElementById('despairGlitchText');
      if (!target) { stopGlitch(); return; }
      target.innerHTML = buildDespairHTML(false);
    }, 150);
  }

  /* ============================ 背景余烬与紫雾粒子 ============================ */

  function initParticles() {
    if (!HAS_DOM) return;
    var canvas = document.getElementById('tsParticles');
    if (!canvas || !canvas.getContext) return;
    var reduced = false;
    try { reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    if (reduced) return;

    var ctx = canvas.getContext('2d');
    var w = 0, h = 0;

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth || 1280;
      h = window.innerHeight || 720;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawn(randomY) {
      var kind = Math.random();
      var color = kind < 0.56 ? [216, 179, 106] : (kind < 0.86 ? [168, 104, 240] : [220, 68, 96]);
      return {
        x: Math.random() * (w || 1280),
        y: randomY ? Math.random() * (h || 720) : (h || 720) + 12 + Math.random() * 40,
        r: 0.9 + Math.random() * 2.1,
        vy: -(0.18 + Math.random() * 0.48),
        vx: (Math.random() - 0.5) * 0.28,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.14 + Math.random() * 0.42,
        color: color
      };
    }

    resize();
    if (!particles.length) {
      for (var i = 0; i < 44; i++) particles.push(spawn(true));
    }
    window.addEventListener('resize', resize);

    function frame() {
      if (!document.body.classList.contains('in-title')) {
        particleRaf = null;
        return;
      }
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        p.drift += 0.014;
        p.x += p.vx + Math.sin(p.drift) * 0.18;
        p.y += p.vy;
        if (p.y < -20 || p.x < -30 || p.x > w + 30) {
          particles[i] = spawn(false);
          continue;
        }
        var fade = Math.min(1, p.y / 140) * Math.min(1, (h - p.y + 40) / 140);
        var a = Math.max(0, p.alpha * fade);
        var c = p.color;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')';
        ctx.shadowColor = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a * 0.85).toFixed(3) + ')';
        ctx.shadowBlur = p.r * 5;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      particleRaf = requestAnimationFrame(frame);
    }

    if (!particleRaf) particleRaf = requestAnimationFrame(frame);
  }

  /* ============================ 状态切换 ============================ */

  function refreshTitleMeta() {
    if (!HAS_DOM) return;
    var loadMeta = document.getElementById('tsLoadMeta');
    var loadBtn = document.getElementById('tsBtnLoad');
    var latest = typeof SaveManager !== 'undefined' ? SaveManager.latestSave() : null;
    if (loadMeta) {
      if (latest && latest.entry && latest.entry.meta) {
        var m = latest.entry.meta;
        var shortSlot = latest.isAuto ? '自动' : latest.label.replace('存档', '');
        loadMeta.textContent = shortSlot + ' · ' + m.defeated + '/12 · 第' + m.rounds + '回合';
      } else {
        loadMeta.textContent = '暂无存档';
      }
    }
    if (loadBtn) loadBtn.classList.toggle('has-save', !!(latest && latest.entry));

    var galMeta = document.getElementById('tsGalleryMeta');
    if (galMeta && typeof Gallery !== 'undefined') {
      var cp = Gallery.cgProgress();
      var ep = Gallery.enemyProgress();
      galMeta.textContent = 'CG ' + cp.unlocked + '/' + cp.total + ' · 图鉴 ' + ep.unlocked + '/' + ep.total;
    }

    var keyHint = document.getElementById('tsSettingKeyHint');
    if (keyHint && typeof Settings !== 'undefined') {
      keyHint.textContent = '按 ' + Settings.formatKeyCode(Settings.get().keys.settings) + ' 呼出设置';
    }
  }

  function showHome() {
    if (!HAS_DOM) return;
    closeLightbox();
    closeModal();
    var fw = document.getElementById('farewellScreen');
    if (fw) fw.style.display = 'none';
    document.body.classList.add('in-title');
    document.body.classList.remove('void-mode');
    refreshTitleMeta();
    initParticles();
    // 预加载同行模式中的双主角立绘，避免弹窗首次打开瞬间闪烁
    var preloadY = new Image(); preloadY.src = 'assets/hero-yubao.jpg';
    var preloadX = new Image(); preloadX.src = 'assets/hero-xingmiao.jpg';
  }

  function enterBattle() {
    if (!HAS_DOM) return;
    closeLightbox();
    closeModal();
    var fw = document.getElementById('farewellScreen');
    if (fw) fw.style.display = 'none';
    document.body.classList.remove('in-title');
  }

  function returnToTitle() {
    if (!HAS_DOM) return;
    if (G && G.phase !== 'over') {
      if (typeof SaveManager !== 'undefined') SaveManager.autoSave();
      if (G.aiTimer) { clearTimeout(G.aiTimer); G.aiTimer = null; }
      G.aiThinking = false;
    }
    closePanel();
    var eb = document.getElementById('endBtn');
    if (eb) eb.style.display = 'none';
    if (typeof Sound !== 'undefined' && Sound) {
      Sound.setTier(0);
    }
    showHome();
  }

  /* ============================ 通用二级弹层控制 ============================ */

  function openModal(kind, html, extraClass) {
    if (!HAS_DOM) return;
    stopGlitch();
    capturingTarget = null;
    confirmKey = null;
    currentModal = kind;
    var modal = document.getElementById('titleModal');
    var shell = document.getElementById('tsModalShell');
    if (!modal || !shell) return;
    shell.className = 'ts-modal-shell' + (extraClass ? (' ' + extraClass) : '');
    shell.innerHTML = html;
    modal.style.display = 'flex';
  }

  function closeModal() {
    if (!HAS_DOM) return;
    stopGlitch();
    capturingTarget = null;
    confirmKey = null;
    currentModal = null;
    var modal = document.getElementById('titleModal');
    if (modal) modal.style.display = 'none';
    if (document.body.classList.contains('in-title')) refreshTitleMeta();
  }

  function modalHeader(title, en, backLabel) {
    return '<div class="tm-head">' +
      '<div class="tm-head-left">' +
        (backLabel ? '<button type="button" class="tm-back" id="tmBackBtn">← ' + backLabel + '</button>' : '') +
        '<div>' +
          '<h2 class="tm-title">' + title + '</h2>' +
          '<div class="tm-en">' + en + '</div>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="tm-close" id="tmCloseBtn" aria-label="关闭">✕</button>' +
    '</div>';
  }

  function bindModalClose(onBack) {
    var cl = document.getElementById('tmCloseBtn');
    if (cl) cl.addEventListener('click', closeModal);
    var bk = document.getElementById('tmBackBtn');
    if (bk && onBack) bk.addEventListener('click', onBack);
  }

  /* ============================ 1. 开始游戏：难度 → 模式 ============================ */

  function openDifficultySelect() {
    var cards = DIFFICULTY_LIST.map(function (d) {
      var isDespair = !!d.glitch;
      var titleHTML = isDespair
        ? '<span id="despairGlitchText" class="diff-glitch" aria-label="绝望">' + buildDespairHTML(false) + '</span>'
        : d.name;
      return '<button type="button" class="diff-card diff-' + d.id + (chosenDifficulty === d.id ? ' is-selected' : '') + '" data-diff="' + d.id + '">' +
        '<div class="diff-en">' + d.en + '</div>' +
        '<div class="diff-name">' + titleHTML + '</div>' +
        '<div class="diff-sub">' + d.subtitle + '</div>' +
        '<p class="diff-desc">' + d.desc + '</p>' +
        '<div class="diff-note">' + d.note + '</div>' +
      '</button>';
    }).join('');

    openModal('difficulty',
      modalHeader('选择难度', 'SELECT DIFFICULTY') +
      '<div class="tm-body">' +
        '<p class="tm-lead">选定此行踏入王城的试炼等级——目前各档均先导向现行平衡规则，后续将实装独立数值与机制。</p>' +
        '<div class="diff-grid">' + cards + '</div>' +
      '</div>',
      'is-wide'
    );

    bindModalClose();
    startGlitch();

    var btns = document.querySelectorAll('#tsModalShell [data-diff]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        chosenDifficulty = this.getAttribute('data-diff') || 'normal';
        Sound.play('select');
        openModeSelect();
      });
    }
  }

  function openModeSelect() {
    var diff = findDifficulty(chosenDifficulty);
    var diffBadge = diff.glitch
      ? '<span class="mode-diff-tag is-despair">绝望</span>'
      : '<span class="mode-diff-tag">' + diff.name + '</span>';

    openModal('mode',
      modalHeader('选择同行模式', 'SELECT COMPANION & PARTY', '重选难度') +
      '<div class="tm-body">' +
        '<div class="mode-status">已选难度：' + diffBadge + '<span class="mode-diff-sub">' + diff.subtitle + '</span></div>' +
        '<div class="mode-section-title">与 AI 弑君者并肩</div>' +
        '<div class="partner-grid">' +
          '<button type="button" class="partner-card is-ready" id="tmPlayYubao">' +
            '<div class="pc-portrait"><img src="assets/hero-yubao.jpg" alt="鱼宝" draggable="false" /></div>' +
            '<div class="pc-info">' +
              '<div class="pc-role">偏好击杀 · 合作 AI</div>' +
              '<div class="pc-name">🐟 与鱼宝一起打</div>' +
              '<p class="pc-desc">冷峻果断的深海剑士，热衷正面击溃与精准护盾规划，与你组成双人小队直面王座。</p>' +
              '<span class="pc-cta">携手启程 →</span>' +
            '</div>' +
          '</button>' +
          '<button type="button" class="partner-card is-soon" id="tmPlayXingmiao">' +
            '<div class="pc-portrait"><img src="assets/hero-xingmiao.jpg" alt="星喵" draggable="false" /></div>' +
            '<div class="pc-info">' +
              '<div class="pc-role is-star">偏好感化 · 即将实装</div>' +
              '<div class="pc-name">🐱 与星喵一起打</div>' +
              '<p class="pc-desc">温柔坚定的星穹觉醒者，倾向精准算血唤醒每一位堕落君主（专属 AI 策略调校中）。</p>' +
              '<span class="pc-cta is-disabled">敬请期待</span>' +
            '</div>' +
          '</button>' +
        '</div>' +
        '<div class="mode-section-title" style="margin-top:22px;">或自组一桌（热座 / 单人）</div>' +
        '<div class="hotseat-grid">' +
          '<button type="button" class="hotseat-btn" data-players="1"><b>单人孤行</b><span>8 张手牌 · 2 张小丑</span></button>' +
          '<button type="button" class="hotseat-btn" data-players="2"><b>2 人热座</b><span>7 张手牌 · 2 张小丑</span></button>' +
          '<button type="button" class="hotseat-btn" data-players="3"><b>3 人热座</b><span>6 张手牌 · 1 张小丑</span></button>' +
          '<button type="button" class="hotseat-btn" data-players="4"><b>4 人热座</b><span>5 张手牌 · 无小丑</span></button>' +
        '</div>' +
      '</div>',
      'is-wide'
    );

    bindModalClose(openDifficultySelect);

    var yb = document.getElementById('tmPlayYubao');
    if (yb) yb.addEventListener('click', function () {
      Sound.unlock();
      enterBattle();
      startGame(2, 1, chosenDifficulty);
    });

    var xm = document.getElementById('tmPlayXingmiao');
    if (xm) xm.addEventListener('click', function () {
      toast('星喵（偏好感化）AI 正在开发中，敬请期待！');
    });

    var hs = document.querySelectorAll('#tsModalShell [data-players]');
    for (var i = 0; i < hs.length; i++) {
      hs[i].addEventListener('click', function () {
        var n = Number(this.getAttribute('data-players')) || 1;
        Sound.unlock();
        enterBattle();
        startGame(n, -1, chosenDifficulty);
      });
    }
  }

  /* ============================ 2. 多槽存档（1 自动 + 5 手动） ============================ */

  function openSaves(mode) {
    savesMode = mode || 'title';
    var isBattle = savesMode === 'battle';
    var canSaveHere = isBattle && G && G.phase !== 'over';
    var slots = SaveManager.listSlots();

    var rows = slots.map(function (slot) {
      var e = slot.entry;
      var meta = e && e.meta ? e.meta : null;
      var diff = meta ? findDifficulty(meta.difficulty) : null;
      var modeTxt = meta
        ? (meta.hasAI ? (meta.numPlayers + ' 人（含鱼宝）') : (meta.numPlayers === 1 ? '单人' : (meta.numPlayers + ' 人热座')))
        : '';

      var bodyHTML = meta
        ? '<div class="sv-info">' +
            '<div class="sv-row1">' +
              '<span class="sv-monarch">' + meta.monarchLabel + '</span>' +
              '<span class="sv-diff' + (diff.glitch ? ' is-despair' : '') + '">' + diff.name + '</span>' +
              '<span class="sv-prog">已击败 ' + meta.defeated + ' / 12</span>' +
            '</div>' +
            '<div class="sv-row2">' +
              '<span>第 ' + meta.rounds + ' 回合</span>' +
              '<span>·</span>' +
              '<span>' + modeTxt + '</span>' +
              '<span>·</span>' +
              '<span>击杀 ' + meta.killCount + ' / 感化 ' + meta.tameCount + '</span>' +
              '<span>·</span>' +
              '<span class="sv-time">' + meta.timeText + '</span>' +
            '</div>' +
          '</div>'
        : '<div class="sv-info is-empty"><span>空存档槽 —— 尚无记录</span></div>';

      var actions = '';
      if (canSaveHere && !slot.isAuto) {
        var ovKey = 'ov:' + slot.id;
        var ovLabel = meta ? (confirmKey === ovKey ? '确认覆盖？' : '覆盖保存') : '保存到此槽';
        actions += '<button type="button" class="btn small' + (confirmKey === ovKey ? ' danger' : ' primary') + '" data-sv-save="' + slot.id + '">' + ovLabel + '</button>';
      }
      if (meta) {
        actions += '<button type="button" class="btn small' + (!canSaveHere ? ' primary' : '') + '" data-sv-load="' + slot.id + '">读取</button>';
        var delKey = 'del:' + slot.id;
        actions += '<button type="button" class="btn small' + (confirmKey === delKey ? ' danger' : '') + '" data-sv-del="' + slot.id + '">' +
          (confirmKey === delKey ? '确认删除？' : '删除') + '</button>';
      }

      return '<div class="sv-slot' + (slot.isAuto ? ' is-auto' : '') + (meta ? ' has-data' : ' is-blank') + '">' +
        '<div class="sv-badge">' +
          '<span class="sv-tag">' + (slot.isAuto ? 'AUTO' : slot.id.replace('slot', '0')) + '</span>' +
          '<span class="sv-name">' + slot.label + '</span>' +
        '</div>' +
        bodyHTML +
        '<div class="sv-actions">' + actions + '</div>' +
      '</div>';
    }).join('');

    openModal('saves',
      modalHeader(isBattle ? '存档与读取' : '读取存档', isBattle ? 'SAVE & LOAD ARCHIVES' : 'LOAD ARCHIVES') +
      '<div class="tm-body">' +
        '<p class="tm-lead">' + (isBattle
          ? '包含 1 个自动存档槽（每回合自动更新）与 5 个手动存档槽，支持保存、覆盖、读取与删除。'
          : '选择任一已有记录重返战局；对局中可随时打开顶栏「存档」存入 5 个手动存档槽。') + '</p>' +
        '<div class="sv-list">' + rows + '</div>' +
      '</div>',
      'is-wide'
    );

    bindModalClose();

    var loadBtns = document.querySelectorAll('#tsModalShell [data-sv-load]');
    for (var i = 0; i < loadBtns.length; i++) {
      loadBtns[i].addEventListener('click', function () {
        var id = this.getAttribute('data-sv-load');
        Sound.unlock();
        var res = SaveManager.loadSlot(id);
        if (res.ok) toast('已读取存档');
        else toast(res.msg || '读取失败');
      });
    }

    var saveBtns = document.querySelectorAll('#tsModalShell [data-sv-save]');
    for (var j = 0; j < saveBtns.length; j++) {
      saveBtns[j].addEventListener('click', function () {
        var id = this.getAttribute('data-sv-save');
        var list = SaveManager.listSlots();
        var exists = list.some(function (s) { return s.id === id && s.entry; });
        var key = 'ov:' + id;
        if (exists && confirmKey !== key) {
          confirmKey = key;
          openSavesKeepConfirm(savesMode, key);
          return;
        }
        var res = SaveManager.saveSlot(id);
        if (res.ok) {
          toast('已保存至 ' + id.replace('slot', '存档槽 '));
          openSaves(savesMode);
        } else {
          toast(res.msg || '保存失败');
        }
      });
    }

    var delBtns = document.querySelectorAll('#tsModalShell [data-sv-del]');
    for (var k = 0; k < delBtns.length; k++) {
      delBtns[k].addEventListener('click', function () {
        var id = this.getAttribute('data-sv-del');
        var key = 'del:' + id;
        if (confirmKey !== key) {
          openSavesKeepConfirm(savesMode, key);
          return;
        }
        SaveManager.deleteSlot(id);
        toast('已删除该存档');
        openSaves(savesMode);
      });
    }
  }

  function openSavesKeepConfirm(mode, nextConfirm) {
    openSaves(mode);
    confirmKey = nextConfirm;
    // 更新对应按钮文字与危险态而不闪烁重绘整页
    var parts = nextConfirm.split(':');
    var kind = parts[0], id = parts[1];
    var sel = kind === 'del' ? ('[data-sv-del="' + id + '"]') : ('[data-sv-save="' + id + '"]');
    var btn = document.querySelector('#tsModalShell ' + sel);
    if (btn) {
      btn.classList.remove('primary');
      btn.classList.add('danger');
      btn.textContent = kind === 'del' ? '确认删除？' : '确认覆盖？';
    }
  }

  /* ============================ 3. 帮助：分章哥特规则典籍 ============================ */

  function getHelpChapters() {
    var k = Settings.get().keys;
    var fmt = Settings.formatKeyCode;
    return [
      {
        title: '目标与结局',
        html:
          '<h3>核心目标</h3>' +
          '<p>《弑君者》是一款合作肉鸽扑克卡牌游戏。城堡中盘踞着 <b>12 位黑暗君主</b>：4 位骑士（20 血 / 10 攻）→ 4 位皇后（30 血 / 15 攻）→ 4 位国王（40 血 / 20 攻）。自第 9 位起君主生命逐位递增；最后一位国王更是拥有生命 ×1.2、反击 ×1.5 的压迫力。</p>' +
          '<p>只要任意一位玩家在君主反击阶段无法弃出足够总值的手牌，全队立即失败。</p>' +
          '<h3>感化与击杀</h3>' +
          '<p>击败君主时，若伤害<b>恰好等于</b>剩余生命（或通过「口才」「仁慈」等特殊方式），即记为<b>感化</b>——君主恢复理智并化作强力战利品进入酒馆牌堆顶（骑士 10 / 皇后 15 / 国王 20）；伤害溢出则记为<b>击杀</b>。</p>' +
          '<h3>五大结局与隐藏深渊</h3>' +
          '<ul>' +
            '<li><b>BAD END · 弑君者</b>：击败 12 位君主且击杀数 ≥ 9。</li>' +
            '<li><b>NORMAL END · 混乱时代</b>：击败 12 位君主且击杀数在 3–8 之间。</li>' +
            '<li><b>隐藏终极 BOSS · 邪异之源</b>：击杀数 ≤ 2 时，第 12 位君主倒下后深渊现身（100 血 / 25 攻，含暴怒二阶段），且全队解锁 SSR 强化！</li>' +
            '<li><b>HAPPY END · 君民同心</b>：0 击杀全感化，并击败邪异之源。</li>' +
            '<li><b>TRUE END · 重归和平</b>：击杀 1–2 位并击败邪异之源。</li>' +
            '<li><b>BAD END · 未知的恐惧</b>：在邪异之源的战斗中倒下。</li>' +
          '</ul>'
      },
      {
        title: '回合与牌组',
        html:
          '<h3>你的牌组</h3>' +
          '<p>牌库共含 40 张勇士牌（2–10）、4 张宠物牌（A，点数为 1）以及 0–2 张小丑牌。开局全员摸满手牌上限：单人 8 张 / 2 人 7 张 / 3 人 6 张 / 4 人 5 张。</p>' +
          '<h3>一个回合的四步</h3>' +
          '<ol>' +
            '<li><b>出牌或让过</b>：打出合法手牌进入结算；或选择让过，跳过攻击直接承受反击。</li>' +
            '<li><b>结算花色技能</b>：本手包含哪些花色就触发哪些效果，全部按<b>本次出牌的总点数</b>计算（被君主免疫的花色不触发）。</li>' +
            '<li><b>造成伤害</b>：总点数即为伤害（梅花可翻倍），累计在当前君主身上。</li>' +
            '<li><b>承受反击</b>：君主未倒下则会以「攻击力 − 当前护盾」反击你；你必须弃掉总点数 ≥ 该值的手牌抵挡。</li>' +
          '</ol>' +
          '<h3>实战四句诀</h3>' +
          '<p>① 能一回合击杀或感化就不挨打；② 打不死先叠黑桃护盾，盾满后免费白嫖输出；③ 手牌告急靠方块补牌；④ 红桃把弃牌堆洗回酒馆底，防止抽干。</p>'
      },
      {
        title: '花色与连招',
        html:
          '<h3>四大花色技能</h3>' +
          '<div class="rule-suits">' +
            '<div class="rs-item"><b class="is-red">♥ 红桃 · 治疗</b><span>从弃牌堆随机捞回「总点数」张牌，放回酒馆牌堆底。</span></div>' +
            '<div class="rs-item"><b class="is-red">♦ 方块 · 摸牌</b><span>全队从你开始轮流摸牌，合计「总点数」张（手牌满上限则跳过）。</span></div>' +
            '<div class="rs-item"><b>♣ 梅花 · 强攻</b><span>本次攻击造成的伤害翻倍（对邪异之源为 ×1.5）。</span></div>' +
            '<div class="rs-item"><b>♠ 黑桃 · 防御</b><span>为当前君主累积「总点数」点减伤护盾，跨回合生效直至君主倒下。</span></div>' +
          '</div>' +
          '<h3>连招与宠物（A）</h3>' +
          '<p><b>同点连招</b>：点数相同的 2–4 张牌可一同打出，但默认总点数不能超过 10（如两张 5、三张 3、四张 2）。不限花色，所含不同花色技能同时按总值触发。</p>' +
          '<p><b>宠物配对</b>：宠物牌（A，算 1 点）可单出，也可与任意 1 张牌配对打出（如 A + 10 = 11，<b>不受 10 点上限限制</b>），两张牌的花色技能分别按总值结算。</p>'
      },
      {
        title: '君主与深渊',
        html:
          '<h3>君主花色免疫</h3>' +
          '<p>每位常规君主都会<b>免疫自身花色</b>的技能效果——打出同花色牌照常造成基础伤害，但该花色的回血/摸牌/加盾/梅花翻倍均不会触发。</p>' +
          '<h3>小丑牌（Joker）</h3>' +
          '<p>单独打出小丑牌可撕碎当前君主的花色免疫，且不结束你的回合，本回合仍可继续出牌。</p>' +
          '<h3>终极 BOSS · 邪异之源</h3>' +
          '<p>它拥有双层外壳：<b>免疫所有花色效果</b> + <b>受到的伤害减半</b>（花色效果也会被压制一半，梅花翻倍压为 ×1.5）。每 2 回合吞噬全场护盾并令反击 +5。</p>' +
          '<p>小丑牌可以逐层剥除外壳；当双层壳尽碎或血量归零时，它将觉醒进入<b>暴怒二阶段</b>（满血复活，且每回合都会吞盾与反击 +5）。</p>'
      },
      {
        title: '强化与快捷键',
        html:
          '<h3>四阶肉鸽强化</h3>' +
          '<p>第 3 / 7 / 11 / 12 位君主倒下后，依次弹出 <b>N / R / SR / SSR</b> 三选一强化（SSR 仅在触发隐藏深渊时发放）。每位玩家各选一份，被动与主动技能归持有者独享，而牌面的抽牌、治疗与护盾由全队共享。</p>' +
          '<h3>关于队友 AI</h3>' +
          '<p><b>鱼宝</b>会自行计算伤害、护盾与承伤弃牌，并倾向迅速击杀君主；未来实装的<b>星喵</b>则会侧重精准控血感化。</p>' +
          '<h3>当前游戏键位（可在「游戏设置」自定义）</h3>' +
          '<div class="rule-keys">' +
            '<div><span>打出选牌</span><kbd>' + fmt(k.play) + '</kbd></div>' +
            '<div><span>弃牌承伤</span><kbd>' + fmt(k.hit) + '</kbd></div>' +
            '<div><span>让过回合</span><kbd>' + fmt(k.pass) + '</kbd></div>' +
            '<div><span>取消选牌</span><kbd>' + fmt(k.cancel) + '</kbd></div>' +
            '<div><span>打开 / 关闭设置</span><kbd>' + fmt(k.settings) + '</kbd></div>' +
            '<div><span>主动技能栏</span><kbd>' + fmt(k.skills[0]) + ' – ' + fmt(k.skills[8]) + '</kbd></div>' +
          '</div>'
      }
    ];
  }

  function openHelp(tabIdx) {
    if (typeof tabIdx === 'number') helpTab = tabIdx;
    var chapters = getHelpChapters();
    if (helpTab < 0 || helpTab >= chapters.length) helpTab = 0;

    var nav = chapters.map(function (c, idx) {
      return '<button type="button" class="help-tab' + (idx === helpTab ? ' is-on' : '') + '" data-help-tab="' + idx + '">' +
        '<span class="ht-num">0' + (idx + 1) + '</span>' +
        '<span>' + c.title + '</span>' +
      '</button>';
    }).join('');

    openModal('help',
      modalHeader('帮助与规则典籍', 'REGICIDE · CODEX') +
      '<div class="tm-body help-layout">' +
        '<aside class="help-nav">' + nav + '</aside>' +
        '<article class="help-content">' + chapters[helpTab].html + '</article>' +
      '</div>',
      'is-wide'
    );

    bindModalClose();

    var tabs = document.querySelectorAll('#tsModalShell [data-help-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        Sound.play('select');
        openHelp(Number(this.getAttribute('data-help-tab')) || 0);
      });
    }
  }

  /* ============================ 4. 游戏设置（音频 / 演出 / 键位） ============================ */

  function openSettings() {
    var st = Settings.get();
    var fmt = Settings.formatKeyCode;

    function sliderRow(id, label, sub, val, muted) {
      return '<div class="set-row">' +
        '<div class="set-label"><b>' + label + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>' +
        '<div class="set-control">' +
          '<button type="button" class="set-mute' + (muted ? ' is-muted' : '') + '" data-mute="' + id + '">' +
            (muted ? '已静音' : '开启') +
          '</button>' +
          '<input type="range" min="0" max="100" step="1" value="' + val + '" class="set-slider" data-vol="' + id + '" />' +
          '<span class="set-val" id="val_' + id + '">' + val + '%</span>' +
        '</div>' +
      '</div>';
    }

    var coreKeyOrder = ['play', 'hit', 'pass', 'cancel', 'settings'];
    var coreKeysHTML = coreKeyOrder.map(function (act) {
      return '<div class="kb-item">' +
        '<span class="kb-name">' + Settings.KEY_LABELS[act] + '</span>' +
        '<button type="button" class="kb-btn" data-kb="' + act + '">' + fmt(st.keys[act]) + '</button>' +
      '</div>';
    }).join('');

    var skillKeysHTML = '';
    for (var s = 0; s < 9; s++) {
      skillKeysHTML += '<div class="kb-skill-item">' +
        '<span>技能 ' + (s + 1) + '</span>' +
        '<button type="button" class="kb-btn small" data-kb="skill_' + s + '">' + fmt(st.keys.skills[s]) + '</button>' +
      '</div>';
    }

    openModal('settings',
      modalHeader('游戏设置', 'SYSTEM SETTINGS') +
      '<div class="tm-body set-body">' +
        '<section class="set-section">' +
          '<div class="set-sec-title">音频通道</div>' +
          sliderRow('bgm', '音乐大小', '王座厅与深渊五档动态配乐', st.bgmVol, st.bgmMuted) +
          sliderRow('sfx', '音效大小', '出牌、斩击、护盾与交互反馈', st.sfxVol, st.sfxMuted) +
          sliderRow('voice', '语音大小', '已接入独立语音总线，后续配音自动生效', st.voiceVol, st.voiceMuted) +
        '</section>' +
        '<section class="set-section">' +
          '<div class="set-sec-title">演出速度</div>' +
          '<div class="set-row">' +
            '<div class="set-label"><b>战斗特效与飞牌节奏</b><span>同时同步至对局顶栏快捷切换</span></div>' +
            '<div class="seg-group" role="radiogroup" aria-label="演出速度">' +
              '<button type="button" class="seg-btn' + (st.fxRate === 1 ? ' is-on' : '') + '" data-rate="1">×1 标准</button>' +
              '<button type="button" class="seg-btn' + (st.fxRate === 2 ? ' is-on' : '') + '" data-rate="2">×2 疾速</button>' +
              '<button type="button" class="seg-btn' + (st.fxRate === 4 ? ' is-on' : '') + '" data-rate="4">×4 瞬影</button>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<section class="set-section">' +
          '<div class="set-sec-head">' +
            '<div class="set-sec-title" style="margin:0;">游戏键位</div>' +
            '<button type="button" class="btn small" id="btnResetKeys">恢复默认键位</button>' +
          '</div>' +
          '<p class="set-hint">点击任意按键槽后按下新按键即可改绑（按 Esc 取消本次录键；打出与弃牌承伤可设相同键位，其余冲突将自动互换）。</p>' +
          '<div class="kb-grid">' + coreKeysHTML + '</div>' +
          '<div class="kb-skills-label">主动技能快捷栏</div>' +
          '<div class="kb-skills-grid">' + skillKeysHTML + '</div>' +
        '</section>' +
        '<div class="set-footer">' +
          '<button type="button" class="btn small" id="btnResetAllSettings">重置全部设置</button>' +
          '<button type="button" class="btn primary" id="btnSettingsDone">保存并关闭</button>' +
        '</div>' +
      '</div>',
      'is-wide'
    );

    bindModalClose();

    var sliders = document.querySelectorAll('#tsModalShell [data-vol]');
    for (var i = 0; i < sliders.length; i++) {
      sliders[i].addEventListener('input', function () {
        var kind = this.getAttribute('data-vol');
        var v = Number(this.value);
        var valEl = document.getElementById('val_' + kind);
        if (valEl) valEl.textContent = v + '%';
        if (kind === 'bgm') Settings.setBgmVol(v);
        else if (kind === 'sfx') Settings.setSfxVol(v);
        else if (kind === 'voice') Settings.setVoiceVol(v);
        // 同步静音按钮视觉
        var mb = document.querySelector('#tsModalShell [data-mute="' + kind + '"]');
        if (mb && v > 0) { mb.classList.remove('is-muted'); mb.textContent = '开启'; }
      });
      sliders[i].addEventListener('change', function () {
        var kind = this.getAttribute('data-vol');
        if (kind === 'sfx') { Sound.unlock(); Sound.play('select'); }
      });
    }

    var mutes = document.querySelectorAll('#tsModalShell [data-mute]');
    for (var m = 0; m < mutes.length; m++) {
      mutes[m].addEventListener('click', function () {
        var kind = this.getAttribute('data-mute');
        var cur = Settings.get();
        if (kind === 'bgm') Settings.setBgmMuted(!cur.bgmMuted);
        else if (kind === 'sfx') Settings.setSfxMuted(!cur.sfxMuted);
        else if (kind === 'voice') Settings.setVoiceMuted(!cur.voiceMuted);
        var after = Settings.get();
        var isM = kind === 'bgm' ? after.bgmMuted : (kind === 'sfx' ? after.sfxMuted : after.voiceMuted);
        this.classList.toggle('is-muted', isM);
        this.textContent = isM ? '已静音' : '开启';
      });
    }

    var rates = document.querySelectorAll('#tsModalShell [data-rate]');
    for (var r = 0; r < rates.length; r++) {
      rates[r].addEventListener('click', function () {
        var v = Number(this.getAttribute('data-rate')) || 1;
        Settings.setFxRate(v);
        Sound.play('select');
        for (var j = 0; j < rates.length; j++) {
          rates[j].classList.toggle('is-on', Number(rates[j].getAttribute('data-rate')) === v);
        }
      });
    }

    var kbBtns = document.querySelectorAll('#tsModalShell [data-kb]');
    for (var b = 0; b < kbBtns.length; b++) {
      kbBtns[b].addEventListener('click', function () {
        var target = this.getAttribute('data-kb');
        startCaptureKey(target, this);
      });
    }

    var rk = document.getElementById('btnResetKeys');
    if (rk) rk.addEventListener('click', function () {
      Settings.resetKeys();
      toast('已恢复默认键位');
      openSettings();
    });

    var ra = document.getElementById('btnResetAllSettings');
    if (ra) ra.addEventListener('click', function () {
      Settings.resetAll();
      toast('已重置全部设置');
      openSettings();
    });

    var done = document.getElementById('btnSettingsDone');
    if (done) done.addEventListener('click', closeModal);
  }

  function startCaptureKey(target, btnEl) {
    // 取消前一个录键状态
    var prev = document.querySelector('#tsModalShell .kb-btn.is-capturing');
    if (prev) {
      prev.classList.remove('is-capturing');
      prev.textContent = Settings.formatKeyCode(Settings.getKey(prev.getAttribute('data-kb')));
    }
    capturingTarget = target;
    if (btnEl) {
      btnEl.classList.add('is-capturing');
      btnEl.textContent = '请按键…';
    }
  }

  function handleCaptureKeyEvent(e) {
    if (!capturingTarget) return false;
    e.preventDefault();
    e.stopPropagation();
    var code = Settings.eventCode(e);
    if (!code) return true;
    // 忽略纯修饰键
    if (/^(Shift|Control|Alt|Meta)(Left|Right)$/.test(code)) return true;
    // 按 Esc：若不是在绑「取消选牌」，则取消本次录键；若是在绑「取消选牌」，允许绑回 Escape
    if (code === 'Escape' && capturingTarget !== 'cancel') {
      capturingTarget = null;
      openSettings();
      return true;
    }
    var target = capturingTarget;
    capturingTarget = null;
    var res = Settings.setKey(target, code);
    if (res.ok) {
      Sound.play('select');
      if (res.swapped) toast('已绑定为 ' + Settings.formatKeyCode(code) + '（与「' + res.swapped + '」互换）');
      else toast('已绑定为 ' + Settings.formatKeyCode(code));
    }
    openSettings();
    return true;
  }

  function toggleSettings() {
    if (currentModal === 'settings') closeModal();
    else openSettings();
  }

  /* ============================ 5. 游戏 CG（CG 画廊 + 敌方图鉴） ============================ */

  function openGallery(tab) {
    if (tab === 'cg' || tab === 'enemy') galleryTab = tab;
    var cp = Gallery.cgProgress();
    var ep = Gallery.enemyProgress();

    var contentHTML = '';
    if (galleryTab === 'cg') {
      var stories = Gallery.CG_ITEMS.filter(function (x) { return x.category === 'story'; });
      var endings = Gallery.CG_ITEMS.filter(function (x) { return x.category === 'ending'; });

      function renderCgGrid(items) {
        return '<div class="cg-grid">' + items.map(function (item) {
          var ok = Gallery.isCGUnlocked(item.id);
          return '<button type="button" class="cg-card' + (ok ? ' is-open' : ' is-locked') + '" data-cg-id="' + item.id + '">' +
            '<div class="cg-thumb">' +
              (ok
                ? '<img src="' + item.img + '" alt="' + item.title + '" draggable="false" />'
                : '<div class="cg-seal"><span>✦</span><i>尚未解锁</i></div>') +
            '</div>' +
            '<div class="cg-meta">' +
              '<span class="cg-tag">' + item.tag + '</span>' +
              '<b>' + (ok ? item.title : '未解锁 CG') + '</b>' +
              (!ok ? '<small>' + item.hint + '</small>' : '') +
            '</div>' +
          '</button>';
        }).join('') + '</div>';
      }

      contentHTML =
        '<div class="gal-bar">' +
          '<span class="gal-summary">已收录 CG <b>' + cp.unlocked + '</b> / ' + cp.total + '</span>' +
          '<button type="button" class="btn small primary" id="btnReplayComicFromGal">▸ 重温开幕剧情</button>' +
        '</div>' +
        '<div class="gal-group-title">开幕剧情 CG</div>' +
        renderCgGrid(stories) +
        '<div class="gal-group-title" style="margin-top:22px;">结局 CG</div>' +
        renderCgGrid(endings);
    } else {
      var groups = [
        { key: 'J', title: '骑士团 · JACK' },
        { key: 'Q', title: '王后殿 · QUEEN' },
        { key: 'K', title: '王座厅 · KING' },
        { key: 'V', title: '深渊终焉 · VOID' }
      ];
      contentHTML = '<div class="gal-bar"><span class="gal-summary">已遭遇强敌 <b>' + ep.unlocked + '</b> / ' + ep.total + '</span>' +
        '<span class="gal-tip">在牌局中遭遇对应君主或深渊即可永久载入图鉴</span></div>';

      groups.forEach(function (g) {
        var list = Gallery.ENEMY_ITEMS.filter(function (x) { return x.group === g.key; });
        contentHTML += '<div class="gal-group-title">' + g.title + '</div><div class="enemy-grid">' +
          list.map(function (en) {
            var rec = Gallery.enemyRecord(en.id);
            var s = SUITS[en.suit] || { sym: '✶', color: 'black' };
            return '<button type="button" class="enemy-card' + (rec.seen ? ' is-open' : ' is-locked') + (s.color === 'red' ? ' c-red' : '') + '" data-enemy-id="' + en.id + '">' +
              '<div class="ec-art">' +
                (rec.seen
                  ? '<img src="' + en.img + '" alt="' + en.name + '" draggable="false" />'
                  : '<div class="ec-unknown"><span>?</span><i>尚未遭遇</i></div>') +
                '<div class="ec-badge">' + en.rank + (en.suit !== 'V' ? s.sym : '') + '</div>' +
              '</div>' +
              '<div class="ec-foot">' +
                '<b>' + (rec.seen ? en.name : '未知君主') + '</b>' +
                '<span>' + (rec.seen ? ('感化 ' + (rec.tames || 0) + ' · 击杀 ' + (rec.kills || 0)) : '待探索') + '</span>' +
              '</div>' +
            '</button>';
          }).join('') +
        '</div>';
      });
    }

    openModal('gallery',
      modalHeader('游戏 CG 与图鉴', 'GALLERY & BESTIARY') +
      '<div class="tm-tabs">' +
        '<button type="button" class="tm-tab' + (galleryTab === 'cg' ? ' is-on' : '') + '" data-gal-tab="cg">CG 画廊 <i>' + cp.unlocked + '/' + cp.total + '</i></button>' +
        '<button type="button" class="tm-tab' + (galleryTab === 'enemy' ? ' is-on' : '') + '" data-gal-tab="enemy">敌方图鉴 <i>' + ep.unlocked + '/' + ep.total + '</i></button>' +
      '</div>' +
      '<div class="tm-body">' + contentHTML + '</div>',
      'is-wide'
    );

    bindModalClose();

    var tabs = document.querySelectorAll('#tsModalShell [data-gal-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        Sound.play('select');
        openGallery(this.getAttribute('data-gal-tab'));
      });
    }

    var replay = document.getElementById('btnReplayComicFromGal');
    if (replay) replay.addEventListener('click', function () {
      comicReturnToGallery = true;
      closeModal();
      showComic();
    });

    var cgCards = document.querySelectorAll('#tsModalShell [data-cg-id]');
    for (var c = 0; c < cgCards.length; c++) {
      cgCards[c].addEventListener('click', function () {
        var id = this.getAttribute('data-cg-id');
        if (!Gallery.isCGUnlocked(id)) {
          toast('该 CG 尚未解锁，请先在游戏中达成对应条件');
          return;
        }
        Sound.play('select');
        openCgLightbox(id);
      });
    }

    var enCards = document.querySelectorAll('#tsModalShell [data-enemy-id]');
    for (var e = 0; e < enCards.length; e++) {
      enCards[e].addEventListener('click', function () {
        var id = this.getAttribute('data-enemy-id');
        var rec = Gallery.enemyRecord(id);
        if (!rec.seen) {
          toast('尚未在对局中遭遇此敌方单位');
          return;
        }
        Sound.play('select');
        openEnemyLightbox(id);
      });
    }
  }

  function openCgLightbox(id) {
    var unlocked = Gallery.CG_ITEMS.filter(function (x) { return Gallery.isCGUnlocked(x.id); });
    var idx = 0;
    for (var i = 0; i < unlocked.length; i++) {
      if (unlocked[i].id === id) { idx = i; break; }
    }
    var item = unlocked[idx];
    if (!item) return;

    var lb = document.getElementById('cgLightbox');
    var box = document.getElementById('cgLbBox');
    if (!lb || !box) return;

    box.innerHTML =
      '<div class="cglb-wrap">' +
        '<button type="button" class="cglb-close" id="cgLbClose" aria-label="关闭">✕</button>' +
        (unlocked.length > 1 ? '<button type="button" class="cglb-nav prev" id="cgLbPrev" aria-label="上一张">‹</button>' : '') +
        '<div class="cglb-media"><img src="' + item.img + '" alt="' + item.title + '" draggable="false" /></div>' +
        (unlocked.length > 1 ? '<button type="button" class="cglb-nav next" id="cgLbNext" aria-label="下一张">›</button>' : '') +
        '<div class="cglb-info">' +
          '<div class="cglb-tag">' + item.tag + ' · ' + (idx + 1) + ' / ' + unlocked.length + '</div>' +
          '<h3>' + item.title + '</h3>' +
          '<p class="cglb-zh">' + item.caption + '</p>' +
          (item.en ? '<p class="cglb-en">' + item.en + '</p>' : '') +
        '</div>' +
      '</div>';
    lb.style.display = 'flex';

    var cl = document.getElementById('cgLbClose');
    if (cl) cl.addEventListener('click', closeLightbox);
    var prev = document.getElementById('cgLbPrev');
    if (prev) prev.addEventListener('click', function () {
      openCgLightbox(unlocked[(idx - 1 + unlocked.length) % unlocked.length].id);
    });
    var next = document.getElementById('cgLbNext');
    if (next) next.addEventListener('click', function () {
      openCgLightbox(unlocked[(idx + 1) % unlocked.length].id);
    });
  }

  function openEnemyLightbox(id) {
    var en = null;
    for (var i = 0; i < Gallery.ENEMY_ITEMS.length; i++) {
      if (Gallery.ENEMY_ITEMS[i].id === id) { en = Gallery.ENEMY_ITEMS[i]; break; }
    }
    if (!en) return;
    var rec = Gallery.enemyRecord(en.id);
    var s = SUITS[en.suit] || { sym: '✶', name: '邪异' };

    var lb = document.getElementById('cgLightbox');
    var box = document.getElementById('cgLbBox');
    if (!lb || !box) return;

    box.innerHTML =
      '<div class="cglb-enemy">' +
        '<button type="button" class="cglb-close" id="cgLbClose" aria-label="关闭">✕</button>' +
        '<div class="cglb-en-img"><img src="' + en.img + '" alt="' + en.name + '" draggable="false" /></div>' +
        '<div class="cglb-en-body">' +
          '<div class="cglb-tag">' + en.groupName + '</div>' +
          '<h3>' + en.rank + (en.suit !== 'V' ? s.sym + ' ' : ' ') + en.name + '</h3>' +
          '<p class="cglb-en-flavor">「' + en.flavor + '」</p>' +
          '<div class="cglb-en-stats">' +
            '<div><span>基础生命</span><b>' + en.hp + '</b></div>' +
            '<div><span>基础反击</span><b>' + en.atk + '</b></div>' +
            '<div><span>历史感化</span><b>' + (rec.tames || 0) + '</b></div>' +
            '<div><span>历史击杀</span><b>' + (rec.kills || 0) + '</b></div>' +
          '</div>' +
          '<div class="cglb-en-sec"><b>特性与免疫</b><p>' + en.immune + '</p></div>' +
          '<div class="cglb-en-sec"><b>档案记录</b><p>' + en.mechanics + '</p></div>' +
        '</div>' +
      '</div>';
    lb.style.display = 'flex';

    var cl = document.getElementById('cgLbClose');
    if (cl) cl.addEventListener('click', closeLightbox);
  }

  function closeLightbox() {
    var lb = document.getElementById('cgLightbox');
    if (lb) lb.style.display = 'none';
  }

  /* ============================ 6. 成就（预留殿堂） ============================ */

  function openAchievements() {
    var previews = Achievements.PREVIEW_LIST.map(function (a) {
      return '<div class="ach-item">' +
        '<div class="ach-seal">✦</div>' +
        '<div class="ach-text"><b>' + a.title + '</b><p>' + a.desc + '</p></div>' +
        '<span class="ach-state">待开启</span>' +
      '</div>';
    }).join('');

    openModal('achievements',
      modalHeader('成就殿堂', 'HALL OF ACHIEVEMENTS') +
      '<div class="tm-body ach-body">' +
        '<div class="ach-banner">' +
          '<div class="ach-crest">✶</div>' +
          '<h3>成就系统正在镌刻之中</h3>' +
          '<p>后续更新将正式实装完整的成就追踪与奖励徽章，以下为首批规划中的荣耀印记预览：</p>' +
        '</div>' +
        '<div class="ach-list">' + previews + '</div>' +
      '</div>'
    );
    bindModalClose();
  }

  /* ============================ 7. 结束游戏（谢幕幕布） ============================ */

  function triggerExitGame() {
    if (G && G.phase !== 'over' && typeof SaveManager !== 'undefined') SaveManager.autoSave();
    Sound.stopBgm();
    closeLightbox();
    closeModal();
    var fw = document.getElementById('farewellScreen');
    if (fw) {
      fw.style.display = 'flex';
      fw.setAttribute('aria-hidden', 'false');
    }
    setTimeout(function () {
      try { window.close(); } catch (e) {}
    }, 120);
  }

  /* ============================ 键盘导航与初始化 ============================ */

  function handleGlobalKey(e) {
    // 1. 若正在设置页录键，最高优先级接管
    if (capturingTarget) return handleCaptureKeyEvent(e);

    // 2. 灯箱打开时 Esc 关闭灯箱
    var lb = document.getElementById('cgLightbox');
    if (lb && lb.style.display !== 'none') {
      if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); }
      return true;
    }

    // 3. 开幕漫画打开时交给漫画逻辑
    var comic = document.getElementById('comic');
    if (comic && comic.style.display === 'block') {
      if (e.key === 'Escape') { e.preventDefault(); closeComic(); return true; }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); comicNextPage(); return true; }
      return true;
    }

    // 4. 谢幕页打开时
    var fw = document.getElementById('farewellScreen');
    if (fw && fw.style.display !== 'none') {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        fw.style.display = 'none';
        showHome();
      }
      return true;
    }

    // 5. 全局快捷键：打开 / 关闭设置
    if (typeof Settings !== 'undefined' && Settings.matches(e, 'settings')) {
      var tag = document.activeElement && document.activeElement.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        toggleSettings();
        return true;
      }
    }

    // 6. 二级弹层打开时 Esc 关闭
    if (currentModal) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
      return true;
    }

    // 7. 开始界面主菜单方向键导航
    if (document.body.classList.contains('in-title')) {
      var items = document.querySelectorAll('#tsMenu .ts-item');
      if (!items.length) return true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        menuFocusIdx = (menuFocusIdx + 1) % items.length;
        items[menuFocusIdx].focus();
        Sound.play('select');
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        menuFocusIdx = (menuFocusIdx - 1 + items.length) % items.length;
        items[menuFocusIdx].focus();
        Sound.play('select');
      }
      return true;
    }

    return false;
  }

  function bindEvents() {
    if (!HAS_DOM) return;
    var menu = document.getElementById('tsMenu');
    if (menu) {
      var items = menu.querySelectorAll('.ts-item');
      for (var i = 0; i < items.length; i++) {
        (function (idx, btn) {
          btn.addEventListener('mouseenter', function () {
            menuFocusIdx = idx;
          });
          btn.addEventListener('click', function () {
            Sound.unlock();
            var act = btn.getAttribute('data-ts-action');
            if (act === 'start') openDifficultySelect();
            else if (act === 'load') openSaves('title');
            else if (act === 'help') openHelp(0);
            else if (act === 'settings') openSettings();
            else if (act === 'gallery') openGallery('cg');
            else if (act === 'achievements') openAchievements();
            else if (act === 'exit') triggerExitGame();
          });
        })(i, items[i]);
      }
    }

    var mb = document.getElementById('tsModalBackdrop');
    if (mb) mb.addEventListener('click', closeModal);

    var lb = document.getElementById('cgLbBackdrop');
    if (lb) lb.addEventListener('click', closeLightbox);

    var fwBtn = document.getElementById('fwReturnBtn');
    if (fwBtn) fwBtn.addEventListener('click', function () {
      var fw = document.getElementById('farewellScreen');
      if (fw) fw.style.display = 'none';
      showHome();
    });
  }

  function consumeComicReturn() {
    if (comicReturnToGallery) {
      comicReturnToGallery = false;
      openGallery('cg');
      return true;
    }
    return false;
  }

  return {
    bindEvents: bindEvents,
    showHome: showHome,
    enterBattle: enterBattle,
    returnToTitle: returnToTitle,
    openDifficultySelect: openDifficultySelect,
    openSaves: openSaves,
    openHelp: openHelp,
    openSettings: openSettings,
    toggleSettings: toggleSettings,
    openGallery: openGallery,
    openAchievements: openAchievements,
    closeModal: closeModal,
    handleGlobalKey: handleGlobalKey,
    consumeComicReturn: consumeComicReturn,
    isCapturingKey: function () { return !!capturingTarget; },
    isModalOpen: function () { return !!currentModal; }
  };
})();
