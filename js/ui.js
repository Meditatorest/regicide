// js/ui.js — 渲染、交互快捷键、双语开幕漫画与各类弹窗覆盖层
'use strict';

/* ============================ 渲染 ============================ */

function cardHTML(c, opt) {
  opt = opt || {};
  var cls = ['card'];
  var s = c.suit ? SUITS[c.suit] : null;

  if (s) cls.push(s.color === 'red' ? 'c-red' : 'c-black');
  if (c.type === 'joker') cls.push('c-joker');
  if (c.type === 'ace') cls.push('c-ace');
  if (c.type === 'champion') cls.push('c-champ');
  if (opt.selected) cls.push('selected');
  if (opt.locked) cls.push('locked');
  if (!c.seen) { cls.push('enter'); c.seen = true; }

  var rankTxt = c.type === 'joker' ? 'JK' : c.rank;
  var pipTxt = c.type === 'joker' ? '🃏' : (c.type === 'ace' ? '🐾' : s.sym);
  var corner = s
    ? '<span class="rank">' + rankTxt + '</span><span class="suit">' + s.sym + '</span>'
    : '<span class="rank">' + rankTxt + '</span>';

  var extra = '';
  if (c.type === 'champion') extra = '<div class="champ-tag">战利品 ' + c.value + '</div>';
  if (opt.boost) extra += '<div class="boost-tag">+' + opt.boost + '</div>';
  if (opt.doubleVal) extra += '<div class="dbl-tag">×2</div>';

  return '<div class="' + cls.join(' ') + '" data-id="' + c.id + '" data-player="' +
    (opt.player === undefined ? '' : opt.player) + '">' +
    '<div class="corner tl">' + corner + '</div>' +
    '<div class="pip">' + pipTxt + '</div>' +
    '<div class="corner br">' + corner + '</div>' +
    extra +
    '</div>';
}

function renderMonarch() {
  var slot = $('#monarchSlot');
  if (!slot) return;

  if (!G.monarch) {
    slot.innerHTML = '<div class="monarch-empty">王 座 空 着</div>';
    var emptyStrip = document.getElementById('voidStrip');
    if (emptyStrip) { emptyStrip.className = 'void-strip'; emptyStrip.innerHTML = ''; }
    return;
  }

  var m = G.monarch;
  var card = m.card;
  var s = SUITS[card.suit];
  var pct = Math.max(0, m.hp / m.maxHp) * 100;
  var rankTxt = m.isVoid ? '✶' : card.rank;
  var symTxt = m.isVoid ? '' : s.sym;
  var title = m.isVoid ? (m.name || '邪异之源') : (MONARCH_TITLES[card.suit] || {})[card.rank];
  var artHTML = monarchArt(card.suit, card.rank);
  if (m.isVoid && m.bossPhase === 2) {
    artHTML = '<img class="m-art" src="assets/boss-V1.jpg" alt="" ' +
      'onerror="this.onerror=null;this.src=\'assets/boss-V0.jpg\'">';
  }
  var strip = document.getElementById('voidStrip');
  if (strip) {
    if (m.isVoid) {
      strip.className = 'void-strip on';
      strip.innerHTML =
        (m.suitImmuneOff ? '<span class="off">花色免疫 · 已破</span>' : '<span>花色全免疫</span>') +
        (m.dmgHalfOff ? '<span class="off">减伤 · 已破</span>' : '<span>受伤减半</span>') +
        '<span class="tick">' + (m.bossPhase === 2 ? '每回合' : '每 2 回合') + '：吞盾 · 反击 +5</span>';
    } else {
      strip.className = 'void-strip';
      strip.innerHTML = '';
    }
  }
  var immuneHTML = m.isVoid
    ? (m.suitImmuneOff ? '两层壳破了一层' : '免疫所有花色')
    : (m.immune ? '免疫 ' + s.sym + ' 技能' : '花色免疫已破');

  slot.innerHTML =
    '<div class="monarch-card ' + (s.color === 'red' ? 'c-red' : '') + ' ' +
      (m.isVoid ? (m.suitImmuneOff ? 'broken' : '') : (m.immune ? '' : 'broken')) + ' ' +
      (m.isVoid ? 'is-void' : '') + ' ' +
      (m.isVoid && m.bossPhase === 2 ? 'enraged' : '') + ' ' +
      (G.defeated >= TOTAL_MONARCHS - 1 ? 'is-final' : '') + '">' +
      '<div class="mc-rank">' + rankTxt + '<span>' + symTxt + '</span></div>' +
      '<div class="mc-art">' + artHTML + '</div>' +
      '<div class="mc-name">' + title + '</div>' +
      '<div class="mc-immune">' + immuneHTML + '</div>' +
    '</div>' +
    '<div class="monarch-stats">' +
      '<div class="hp-row"><span>生命</span><span class="hp-num">' + Math.max(0, m.hp) + '<i>/' + m.maxHp + '</i></span></div>' +
      '<div class="hp-track"><div class="hp-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="atk-row"><span>反击</span><span class="atk-num">' + m.atk + '</span></div>' +
      '<div class="shield-row"><span>护盾</span><span class="shield-num' + (G.shield > 0 ? ' on' : '') + '">' + G.shield + '</span></div>' +
    '</div>';
}

function renderPiles() {
  function set(id, n) {
    var el = document.querySelector('#' + id + ' [data-count]');
    if (el) el.textContent = n;
    var stack = document.querySelector('#' + id + ' .pile-stack');
    if (stack) stack.classList.toggle('empty', n === 0);
  }
  set('pileCastle', G.castle.length);
  set('pileTavern', G.tavern.length);
  set('pileDiscard', G.discard.length);
}

function renderPlayArea() {
  var box = $('#playArea');
  if (!box) return;
  if (!G.playArea.length) {
    box.innerHTML = '<div class="empty-hint">还没有出牌</div>';
    return;
  }
  box.innerHTML = G.playArea.map(function (c) {
    return cardHTML(c, { locked: true });
  }).join('');
}

function renderPlayers() {
  var row = $('#playersRow');
  if (!row) return;

  row.className = 'players-row n' + G.numPlayers;

  row.innerHTML = G.players.map(function (p, i) {
    var chooser = G.phase === 'theworld' ? G.twWho : G.turn;
    var isTurn = i === chooser;
    var isDamage = G.phase === 'damage' && i === G.turn;
    var handTotal = p.hand.reduce(function (s, c) { return s + c.value; }, 0);
    var pets = hasUpgrade('beastmaster', p) ? p.hand.filter(function (c) { return c.type === 'ace'; }).length : 0;
    var cards = p.hand.map(function (c) {
      return cardHTML(c, {
        selected: isTurn && !!G.selected[c.id],
        locked: !isTurn || G.phase === 'over',
        player: i,
        boost: p.handBoost || 0,
        doubleVal: G.phase === 'damage' && isTurn && hasUpgrade('masochist', p)
      });
    }).join('');

    var meta = handCount(p) + '/' + limitOf(p) + ' 张' + (pets ? '（+' + pets + ' 宠物）' : '') +
      ' · 总值 ' + handTotal;

    return '<div class="player' + (p.ai ? ' is-ai' : '') + (isTurn ? ' is-turn' : '') + (isDamage ? ' is-target' : '') + '">' +
      '<div class="player-head">' +
        '<span class="player-name' + (p.ai ? ' ai-name' : '') + '">' + (p.ai ? '🐟 ' : '') + p.name + '</span>' +
        '<span class="player-meta">' + meta + '</span>' +
      '</div>' +
      '<div class="hand">' + (cards || '<span class="empty-hint" style="font-size:11px;letter-spacing:.1em;">空手</span>') + '</div>' +
      '</div>';
  }).join('');
}

function renderActions() {
  var btnPlay = $('#btnPlay');
  var btnPass = $('#btnPass');
  var btnHit = $('#btnHit');
  var hint = $('#actionHint');
  if (!btnPlay || !G) return;

  var sel = getSelectedCards();
  var isPlay = G.phase === 'play';
  var isDamage = G.phase === 'damage';
  var isTw = G.phase === 'theworld';
  var over = G.phase === 'over';

  btnPlay.classList.toggle('hidden', !(isPlay || isTw));
  btnPass.classList.toggle('hidden', !isPlay);
  btnHit.classList.toggle('hidden', !isDamage);

  btnPlay.disabled = over;
  btnPass.disabled = over;

  var chooser = isTw ? G.twWho : G.turn;
  var chooserAI = !!(G.players[chooser] && G.players[chooser].ai);
  if (chooserAI) {
    btnPlay.disabled = true;
    btnPass.disabled = true;
    btnHit.disabled = true;
    hint.innerHTML = '<span class="ai">🐟 鱼宝正在想…</span>';
    return;
  }

  if (isTw) {
    var cp = G.players[G.twWho];
    if (sel.length === 1 && sel[0].type !== 'joker') {
      btnPlay.disabled = false;
      hint.innerHTML = '<span class="good">⏳ The World</span>：' + cp.name + ' 选好 ' + cardLabel(sel[0]) +
        ' —— 点「打出」同步。';
    } else {
      btnPlay.disabled = true;
      hint.innerHTML = '<span class="good">⏳ The World</span>：轮到 <b>' + cp.name +
        '</b> 出一张牌，之后全员一起结算（此时不挨反击）。';
    }
    return;
  }

  if (isPlay) {
    if (!sel.length) {
      btnPlay.disabled = true;
      var shTxt = G.shield > 0 ? ' · 护盾 <span class="num">' + G.shield + '</span>' : '';
      hint.innerHTML = '<span class="good">' + G.players[G.turn].name + '</span> 的回合' + shTxt +
        ' —— 选牌打出，或点「让过」硬吃这一击。';
    } else {
      var v = validateSelection(sel);
      if (!v.ok) {
        btnPlay.disabled = true;
        hint.innerHTML = '<span class="bad">' + v.msg + '</span>';
      } else {
        var info = previewInfo(sel);
        if (info.joker) {
          btnPlay.disabled = false;
          hint.innerHTML = '小丑牌：撕掉君主的花色免疫，本回合还能继续出牌。';
        } else {
          btnPlay.disabled = false;
          var eff = [];
          var seenSuit = {};
          var immSuit = G.monarch.immune ? G.monarch.card.suit : null;
          sel.forEach(function (c) {
            if (!c.suit || seenSuit[c.suit]) return;
            seenSuit[c.suit] = true;
            if (c.suit === immSuit) {
              eff.push('<span class="bad">' + SUITS[c.suit].sym + ' 被免疫</span>');
            } else {
              eff.push('<span class="good">' + SUITS[c.suit].sym + ' ' + SUITS[c.suit].desc + '</span>');
            }
          });
          hint.innerHTML = '总值 <span class="num">' + info.total + '</span> · 伤害 <span class="num">' +
            info.damage + '</span>' + (info.doubled ? '<span class="good">（' +
              (G.monarch && G.monarch.isVoid ? '梅花 ×1.5' : '梅花翻倍') + '）</span>' : '') +
            (function () {
              var marks = [];
              if (G.drunkActive && G.turn === G.drunkPlayer) marks.push('醉酒 ×3');
              if (G.doomTurns > 0 && G.turn === G.doomPlayer) marks.push('大灭 ×' + [1, 1.25, 1.5][Math.min(G.doomPlays || 0, 2)]);
              if (info.brawler) marks.push('格斗家掷骰另算');
              return marks.length ? '<span class="good">（' + marks.join('，') + '）</span>' : '';
            })() +
            (eff.length ? ' ｜ ' + eff.join(' · ') : '');
        }
      }
    }
  } else if (isDamage) {
    var dmgPlayer = G.players[G.turn];
    var masoNow = hasUpgrade('masochist', dmgPlayer);
    var sum = sel.reduce(function (s, c) { return s + c.value; }, 0) * (masoNow ? 2 : 1);
    var maxAll = dmgPlayer.hand.reduce(function (s, c) { return s + c.value; }, 0) * (masoNow ? 2 : 1);

    if (maxAll < G.need) {
      hint.innerHTML = '<span class="bad">手牌总值只有 ' + maxAll + '，挡不住 ' + G.need + ' 点 —— 点右边结束吧。</span>';
      btnHit.textContent = '无力抵御';
      btnHit.classList.add('danger');
      btnHit.disabled = false;
    } else {
      hint.innerHTML = '君主反击：需要弃掉总值 ≥ <span class="num">' + G.need +
        '</span> 的牌（已选 <span class="num">' + sum + '</span>' +
        (masoNow ? '，受虐狂点数 ×2' : '') + '）' +
        (hasUpgrade('chargefist') && !G.skillUse.chargefist && G.chargePile.length
          ? '<span class="good"> · 也可以点技能栏的蓄意轰拳</span>' : '');
      btnHit.textContent = '弃牌承伤';
      btnHit.classList.remove('danger');
      btnHit.disabled = sum < G.need;
    }
  } else if (G.phase === 'resolve') {
    hint.innerHTML = '<span class="good">结算中…</span>';
  } else {
    hint.innerHTML = '';
  }
}

function renderLog() {
  var box = $('#logList');
  if (!box || !G) return;
  while (G.logRendered < G.log.length) {
    var e = G.log[G.logRendered++];
    var d = document.createElement('div');
    d.className = 'log-line ' + e.kind;
    d.innerHTML = e.text;
    box.appendChild(d);
  }
  box.scrollTop = box.scrollHeight;
}

function renderProgress() {
  var c = $('#defeatedCount');
  if (c) c.textContent = G.defeated;
  var f = $('#progressFill');
  if (f) f.style.width = (G.defeated / TOTAL_MONARCHS * 100) + '%';
}

/* ---------------- 技能一览 ---------------- */

function skillIsAttack(id) {
  for (var i = 0; i < ACTIVE_SKILLS.length; i++) {
    if (ACTIVE_SKILLS[i].id === id) return !!ACTIVE_SKILLS[i].attack;
  }
  return false;
}

function showSkillsPanel() {
  if (!HAS_DOM) return;
  if (!G) { toast('先开一局'); return; }
  var html = '<div class="upg-title" style="font-size:24px;">技 能</div>' +
    '<div class="upg-sub">每位玩家的成长线 —— 点一张看详情</div>' +
    '<div class="skill-panel">';

  G.players.forEach(function (p, i) {
    html += '<div class="skill-player">' +
      '<div class="skill-player-head"><span class="who' + (p.ai ? ' ai' : '') + '">' +
      (p.ai ? '🐟 ' : '') + p.name + '</span>' +
      '<span class="cnt">' + p.upgrades.length + ' 个</span></div>';
    if (!p.upgrades.length) {
      html += '<div class="skill-empty">还没有强化</div>';
    } else {
      html += '<div class="skill-grid">';
      p.upgrades.forEach(function (id) {
        var u = findUpgrade(id);
        if (!u) return;
        var r = upgradeRarity(id);
        var used = !!G.skillUse[id];
        html += '<button class="skill-card ' + r + (used ? ' used' : '') +
          '" data-owner="' + i + '" data-skill="' + id + '">' +
          '<span class="ic">' + u.icon + '</span>' +
          '<span class="nm">' + u.name + '</span>' +
          '<span class="rt">' + r + (u.active ? ' · 主动' : '') + (used ? ' · 已用' : '') + '</span>' +
          '</button>';
      });
      html += '</div>';
    }
    html += '</div>';
  });

  html += '</div>' +
    '<div class="ov-btns" style="margin-top:22px">' +
      '<button class="btn primary" id="skillClose">合上</button>' +
    '</div>';
  openPanel(html);

  var nodes = document.querySelectorAll('#panel [data-skill]');
  for (var k = 0; k < nodes.length; k++) {
    nodes[k].addEventListener('click', function () {
      Sound.play('select');
      showSkillDetail(Number(this.getAttribute('data-owner')), this.getAttribute('data-skill'));
    });
  }
  var c = document.querySelector('#skillClose');
  if (c) c.addEventListener('click', closePanel);
}

function showSkillDetail(pi, id) {
  if (!HAS_DOM || !G) return;
  var p = G.players[pi];
  var u = findUpgrade(id);
  if (!p || !u) return;
  var r = upgradeRarity(id);
  var used = !!G.skillUse[id];
  var kind = u.active ? (skillIsAttack(id) ? '主动 · 算一次出牌' : '主动') : '被动';

  openPanel(
    '<div class="skill-detail">' +
      '<div class="skill-detail-icon">' + u.icon + '</div>' +
      '<div class="skill-detail-title">' + u.name + '</div>' +
      '<div class="skill-detail-meta">' + r + ' · ' + kind +
        '　·　拥有者：' + p.name + (used ? '　·　本局已用' : '') + '</div>' +
      '<div class="skill-detail-desc">' + u.desc + '</div>' +
    '</div>' +
    '<div class="ov-btns" style="margin-top:24px">' +
      '<button class="btn" id="skillBack">返回列表</button>' +
      '<button class="btn primary" id="skillClose2">合上</button>' +
    '</div>'
  );
  var b = document.querySelector('#skillBack');
  if (b) b.addEventListener('click', showSkillsPanel);
  var c = document.querySelector('#skillClose2');
  if (c) c.addEventListener('click', closePanel);
}

function render() {
  if (!HAS_DOM || !G) return;
  renderMonarch();
  renderPiles();
  renderPlayArea();
  renderPlayers();
  renderActions();
  renderSkillBar();
  renderLog();
  renderProgress();
}

/* ============================ 交互 ============================ */

var toastTimer = null;
function toast(msg) {
  if (!HAS_DOM) return;
  var t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1900);
}

function onCardClick(e) {
  if (!G || G.phase === 'over') return;
  var el = e.target.closest ? e.target.closest('.card') : null;
  if (!el) return;

  var owner = G.phase === 'theworld' ? G.twWho : G.turn;
  var ownerAI = !!(G.players[owner] && G.players[owner].ai);
  if (ownerAI) { toast('等鱼宝打完这一手'); return; }

  var pid = Number(el.dataset.player);
  if (pid !== owner) {
    toast('现在轮到 ' + G.players[owner].name + ' 出牌');
    return;
  }
  if (G.phase !== 'play' && G.phase !== 'damage' && G.phase !== 'theworld') return;
  if (G.phase === 'theworld' && el.dataset.id) {
    var cc = G.players[owner].hand.filter(function (x) { return x.id === el.dataset.id; })[0];
    if (!cc || cc.type === 'joker') { toast('小丑牌不能参与同步'); return; }
  }

  var id = el.dataset.id;
  if (G.selected[id]) delete G.selected[id];
  else G.selected[id] = true;
  Sound.play('select');
  render();
}

function doPlay(byAI) {
  if (!G) return;
  if (G.phase === 'theworld') { twHumanPick(); return; }
  if (G.phase !== 'play') return;
  if (!byAI && isAITurn()) return;
  var curP = G.players[G.turn];
  if (curP && curP.starCharge > 0) { toast('星爆蓄力中，这一回合只能让过'); return; }
  var cards = getSelectedCards();
  if (!cards.length) { toast('先选一张牌'); return; }
  var v = validateSelection(cards);
  if (!v.ok) { toast(v.msg); return; }
  executePlay(cards);
}

function twHumanPick() {
  if (!G || G.phase !== 'theworld') return;
  var cards = getSelectedCards();
  if (cards.length !== 1) { toast('同步阶段只能打出一张牌'); return; }
  var card = cards[0];
  if (card.type === 'joker') { toast('小丑牌不能参与同步'); return; }
  var p = G.players[G.twWho];
  if (p.hand.indexOf(card) < 0) return;
  G.selected = {};
  twTake(G.twWho, card);
}

function onKey(e) {
  if (typeof TitleUI !== 'undefined' && TitleUI && TitleUI.handleGlobalKey(e)) return;
  if (!G) return;
  var ov = document.getElementById('overlay');
  if (ov && ov.style.display !== 'none') return;

  var tag = document.activeElement && document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (Settings.matches(e, 'cancel')) {
    if (G.phase === 'play' || G.phase === 'damage' || G.phase === 'theworld') {
      e.preventDefault();
      G.selected = {};
      render();
    }
    return;
  }

  var isBtnFocused = (tag === 'BUTTON');
  if (Settings.matches(e, 'play') && (G.phase === 'play' || G.phase === 'theworld')) {
    if (isBtnFocused && (e.key === 'Enter' || e.key === ' ')) return;
    e.preventDefault();
    doPlay();
    return;
  }
  if (Settings.matches(e, 'hit') && G.phase === 'damage') {
    if (isBtnFocused && (e.key === 'Enter' || e.key === ' ')) return;
    e.preventDefault();
    doTakeHit();
    return;
  }
  if (Settings.matches(e, 'pass') && G.phase === 'play') {
    e.preventDefault();
    doPass();
    return;
  }
  var skIdx = Settings.matchSkillIndex(e);
  if (skIdx >= 0) {
    var owned = ACTIVE_SKILLS.filter(function (s) { return hasUpgrade(s.id); });
    var sk = owned[skIdx];
    if (sk) { e.preventDefault(); useSkill(sk.id); }
  }
}

/* ============================ 覆盖层 ============================ */

function openPanel(html) {
  if (!HAS_DOM) return;
  var ov = $('#overlay');
  var panel = $('#panel');
  if (!ov || !panel) return;
  panel.innerHTML = html;
  ov.style.display = 'flex';
  ov.scrollTop = 0;
}

function closePanel() {
  if (!HAS_DOM) return;
  var ov = $('#overlay');
  if (ov) ov.style.display = 'none';
}

function showMonarchDetail() {
  if (!HAS_DOM || !G || !G.monarch) return;
  var m = G.monarch;
  var card = m.card;
  var s = SUITS[card.suit];
  var title = (MONARCH_TITLES[card.suit] || {})[card.rank];
  openPanel(
    '<div class="monarch-modal">' +
      '<img class="mm-img" src="assets/boss-' + card.suit + card.rank + '.jpg" alt="">' +
      '<div class="mm-info">' +
        '<div class="mm-letter">' + card.rank + ' <span>' + s.sym + '</span></div>' +
        '<div class="mm-title">' + title + '</div>' +
        '<div class="mm-story">' + (MONARCH_FLAVOR[card.suit] || '') + '</div>' +
        '<div class="mm-stats">生命 ' + Math.max(0, m.hp) + ' / ' + m.maxHp +
          '　·　反击 ' + m.atk + (G.shield > 0 ? '　·　护盾 ' + G.shield : '') + '</div>' +
      '</div>' +
    '</div>' +
    '<div style="display:flex;justify-content:center;margin-top:22px">' +
      '<button class="btn primary" id="mmClose">合上</button>' +
    '</div>'
  );
  var b = document.querySelector('#mmClose');
  if (b) b.addEventListener('click', closePanel);
}

/* ---------------- 开幕漫画 ---------------- */

var INTRO_PANELS = [
  { img: 'assets/story-1.jpg',
    en: 'On the continent of Hope, four kingdoms once stood side by side. Four crowns, four thrones, four orders of knights who guarded the borders.',
    zh: '霍普大陆上，曾并立着四个王国。四顶王冠，四座王座，四支守望边境的骑士团。' },
  { img: 'assets/story-2.jpg',
    en: 'No one knows when it began. One by one, the rulers on those thrones gained a strange and terrible power. They grew cruel and mighty, and no longer protected their people.',
    zh: '不知从何时起，王座上的君主们相继获得了某种诡异的力量。他们变得残暴而强大，不再守护国民。' },
  { img: 'assets/story-3.jpg',
    en: 'The darkness spread through the royal city. King, queen, and knight — one after another, they were consumed by the same power.',
    zh: '黑暗的力量在王城内蔓延。国王、王后、骑士，一个接一个，被同一种力量侵蚀。' },
  { img: 'assets/story-4.jpg',
    en: 'The survivors fled the royal cities. Setting aside old divides, they joined hands and lit the beacon of rebellion.',
    zh: '几个王国幸存的民众纷纷远离王城。他们放下隔阂、彼此联手，想要燃起反抗的狼烟。' },
  { img: 'assets/story-5.jpg',
    en: 'And the rulers formed an alliance of their own. Anyone who dared to resist would be cut down without mercy.',
    zh: '而君主们也已结成同盟——一切胆敢反抗的人，都将被无情斩杀。' },
  { img: 'assets/story-6.jpg',
    en: 'Warriors of many talents entered the royal city once more, sworn to strike the dark rulers from their thrones — or perhaps, to wake them?',
    zh: '能力各异的勇士们再次迈入王城，誓将黑暗君主们斩落王座——又或许是，唤醒？' }
];

var comicIndex = 0;
var INTRO_SEEN_KEY = 'regicide_intro_seen';

function introSeen() {
  // 存储被禁时就当没看过（宁可多播一次，也别让人错过开幕）
  try { return window.localStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch (e) { return false; }
}
function markIntroSeen() {
  try { window.localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch (e) {}
}

function renderComic() {
  if (!HAS_DOM) return;
  var p = INTRO_PANELS[comicIndex];
  var img = document.getElementById('comicImg');
  var txt = document.getElementById('comicText');
  var page = document.getElementById('comicPage');
  var next = document.getElementById('comicNext');
  var dots = document.getElementById('comicDots');
  if (!img || !txt || !p) return;

  img.classList.remove('show');
  img.src = p.img;
  void img.offsetWidth;
  img.classList.add('show');

  txt.innerHTML = '<div class="sub-en">' + p.en + '</div>' +
    '<div class="sub-zh">' + p.zh + '</div>';
  txt.classList.remove('in');
  void txt.offsetWidth;
  txt.classList.add('in');

  if (page) page.textContent = (comicIndex + 1) + ' / ' + INTRO_PANELS.length;
  if (next) next.textContent = comicIndex >= INTRO_PANELS.length - 1 ? '踏入王城' : '继续';
  if (typeof Gallery !== 'undefined') Gallery.unlockCG('story-' + (comicIndex + 1));
  if (dots) {
    var html = '';
    for (var i = 0; i < INTRO_PANELS.length; i++) {
      html += '<i class="' + (i === comicIndex ? 'on' : '') + '"></i>';
    }
    dots.innerHTML = html;
  }
}

function showComic() {
  if (!HAS_DOM) return;
  var box = document.getElementById('comic');
  if (!box) return;
  comicIndex = 0;
  INTRO_PANELS.forEach(function (p) { var im = new Image(); im.src = p.img; });
  box.style.display = 'block';
  renderComic();
}

function comicNextPage() {
  Sound.unlock();
  if (comicIndex >= INTRO_PANELS.length - 1) { closeComic(); return; }
  comicIndex++;
  renderComic();
}

function closeComic() {
  Sound.setTier(0);
  Sound.startBgm();
  var box = document.getElementById('comic');
  if (box) box.style.display = 'none';
  markIntroSeen();
  if (typeof Gallery !== 'undefined') Gallery.unlockStoryAll();
  if (typeof TitleUI !== 'undefined' && TitleUI) {
    if (TitleUI.consumeComicReturn()) return;
    TitleUI.showHome();
    return;
  }
  var ov = document.getElementById('overlay');
  if (!ov || ov.style.display === 'none') showStartOverlay();
}

function showStartOverlay() {
  if (!HAS_DOM) return;
  closePanel();
  if (typeof TitleUI !== 'undefined' && TitleUI && typeof TitleUI.showHome === 'function') {
    TitleUI.showHome();
    return;
  }
}

function showRules() {
  if (!HAS_DOM) return;
  if (typeof TitleUI !== 'undefined' && TitleUI && typeof TitleUI.openHelp === 'function') {
    TitleUI.openHelp(0);
    return;
  }
}

function showEndOverlayOnce(isWin) {
  if (!G || G.endShown) return;
  G.endShown = true;
  showEndOverlay(isWin);
}

function showEndOverlay(isWin) {
  if (!HAS_DOM) return;
  G.overWin = isWin;
  var eb0 = document.querySelector('#endBtn');
  if (eb0) eb0.style.display = 'none';
  var rounds = G.rounds;
  var defeated = G.defeated;
  var tail = G.log.slice(-8).map(function (l) {
    return '<div class="log-line ' + (l.kind || '') + '">' + l.text + '</div>';
  }).join('');

  var info = G.ending ? ENDING_INFO[G.ending] : null;
  var head;
  if (info) {
    head =
      '<div class="ending is-' + G.ending + '">' +
        '<div class="ending-cg">' +
          '<img src="' + info.img + '" alt="" onerror="this.style.display=\'none\'">' +
          '<div class="ending-cg-ph"><span>' + info.tag + '</span><i>CG 待补</i></div>' +
        '</div>' +
        '<div class="ending-tag">' + info.tag + '</div>' +
        '<div class="ending-title">' + info.title + '</div>' +
        '<p class="ending-sub">' + info.sub + '</p>' +
        '<p class="ending-text">' + info.text + '</p>' +
        '<div class="result-stats">' +
          '<div><div class="v">' + G.killCount + '</div><div class="k">击 杀</div></div>' +
          '<div><div class="v">' + G.tameCount + '</div><div class="k">感 化</div></div>' +
          '<div><div class="v">' + rounds + '</div><div class="k">回 合 数</div></div>' +
        '</div>' +
      '</div>';
  } else {
    head =
      '<div class="result-big ' + (isWin ? 'win' : 'lose') + '">' + (isWin ? '王 座 易 主' : '全 军 覆 没') + '</div>' +
      '<div class="ov-sub">' + (isWin ? 'VICTORY' : 'DEFEAT') + '</div>' +
      '<p class="ov-text">' +
        (isWin
          ? '十二位君主从黑暗里醒了过来。王座底下爬出来的那个东西散成一场灰，最后一张牌落在桌上时，城堡安静得能听见酒馆的杯子碰撞声。'
          : '王座前只剩一地散牌。下一局，记得给自己留条后路。') + '</p>' +
      '<div class="result-stats">' +
        '<div><div class="v">' + defeated + '<span style="font-size:14px;color:#7d715c;">/12</span></div><div class="k">击 败 君 主</div></div>' +
        '<div><div class="v">' + rounds + '</div><div class="k">回 合 数</div></div>' +
        '<div><div class="v">' + G.players.length + '</div><div class="k">玩 家</div></div>' +
      '</div>';
  }

  var logHTML = '<div class="ov-log"><div class="ov-log-title">最 后 几 条 战 报</div>' + tail + '</div>';
  var btnsHTML =
    '<div class="ov-btns">' +
      '<button class="btn primary" id="btnAgain">再来一局</button>' +
      '<button class="btn" id="btnPeekLog">先看看战报</button>' +
      '<button class="btn" id="btnEndRules">看看规则</button>' +
    '</div>';

  // 结局页把按钮放在战报前面，免得要滚到底
  openPanel(info ? (head + btnsHTML + logHTML) : (head + logHTML + btnsHTML));
  var again = document.querySelector('#btnAgain');
  if (again) again.addEventListener('click', function () {
    closePanel();
    showStartOverlay();
  });
  var peek = document.querySelector('#btnPeekLog');
  if (peek) peek.addEventListener('click', function () {
    closePanel();
    var eb = document.querySelector('#endBtn');
    if (eb) eb.style.display = 'block';
  });
  var r = document.querySelector('#btnEndRules');
  if (r) r.addEventListener('click', function () { if (G) G.phase = 'over'; showRules(); });
}
