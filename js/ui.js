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
  if (!G) return;
  if (e.key === 'Escape') {
    if (G.phase === 'play' || G.phase === 'damage') { G.selected = {}; render(); }
    return;
  }
  if (e.key === 'Enter' || e.key === ' ') {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
    e.preventDefault();
    if (G.phase === 'play') doPlay();
    else if (G.phase === 'damage') doTakeHit();
    return;
  }
  if (e.key.toLowerCase() === 'p') {
    if (G.phase === 'play') doPass();
    return;
  }
  if (/^[1-9]$/.test(e.key)) {
    var owned = ACTIVE_SKILLS.filter(function (s) { return hasUpgrade(s.id); });
    var sk = owned[Number(e.key) - 1];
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
  if (next) next.textContent = comicIndex >= INTRO_PANELS.length - 1 ? '开始游戏' : '继续';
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
  Sound.startBgm();
  var box = document.getElementById('comic');
  if (box) box.style.display = 'none';
  markIntroSeen();
  var ov = document.getElementById('overlay');
  if (!ov || ov.style.display === 'none') showStartOverlay();
}

function showStartOverlay() {
  if (!HAS_DOM) return;
  openPanel(
    '<div class="ov-title">弑 君 者</div>' +
    '<div class="ov-sub">REGICIDE</div>' +
    '<p class="ov-text">十二位君主盘踞城堡，你们只有一副扑克，和彼此的默契。<br>打穿骑士、皇后、国王三关，把他们从黑暗里唤醒。</p>' +
    '<div class="ov-btns">' +
      '<button class="btn primary ai-invite" id="btnWithAI">🐟 和鱼宝一起打</button>' +
    '</div>' +
    '<div class="ov-label" style="margin-top:26px;">或 者 自 己 开 一 桌</div>' +
    '<div class="ov-btns">' +
      '<button class="btn" data-n="1">单人</button>' +
      '<button class="btn" data-n="2">2 人</button>' +
      '<button class="btn" data-n="3">3 人</button>' +
      '<button class="btn" data-n="4">4 人</button>' +
    '</div>' +
    '<div class="ov-foot"><span class="ov-link" id="btnReplayIntro">回顾剧情</span> · 鱼宝会自动出牌 · 热座模式同一台设备轮流操作 · Enter 出牌 / P 让过 / Esc 取消</div>'
  );

  var replayIntro = document.querySelector('#btnReplayIntro');
  if (replayIntro) replayIntro.addEventListener('click', showComic);

  var withAI = document.querySelector('#btnWithAI');
  if (withAI) withAI.addEventListener('click', function () {
    closePanel();
    startGame(2, 1);
  });

  var btns = document.querySelectorAll('#panel [data-n]');
  for (var i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', function () {
      var n = Number(this.dataset.n);
      closePanel();
      startGame(n);
    });
  }
}

function showRules() {
  if (!HAS_DOM) return;
  var wasRunning = G && G.phase !== 'over' && G.phase !== 'start';
  openPanel(
    '<div class="ov-title" style="font-size:26px;">玩 法</div>' +
    '<div class="ov-sub">REGICIDE · RULES</div>' +
    '<div class="rule-body">' +
      '<h3>目标</h3>' +
      '<p>合作游戏。城堡里有 12 位君主：4 张骑士（20 血 / 10 攻）→ 4 张皇后（30 血 / 15 攻）→ 4 张国王（40 血 / 20 攻）。全部击败就赢；任何一人挡不住反击，全队立刻输。</p>' +
      '<p>第 12 位君主倒下后，王座底下还会爬出终极 BOSS「邪异之源」（100 血 / 25 反击）。它一起算在胜利条件里 —— 打掉它，王座才真的归你们。</p>' +
      '<h3>结局</h3>' +
      '<p>每击败一位君主都会记为一次 <b>击杀</b> 或 <b>感化</b>（恰好击杀、口才归顺、王者风范都算感化）。12 位打完后按击杀数进不同结局：击杀 ≥9 → 弑君者；3–8 → 混乱时代；击杀 ≤2 时才会遇到隐藏 BOSS，击败它后，全感化 → 君民同心，否则 → 重归和平。没遇到隐藏 BOSS 的局不会发 SSR。</p>' +
      '<h3>你的牌</h3>' +
      '<p>40 张勇士牌（2–10）、4 张宠物牌（A，算 1 点）、0–2 张小丑牌。开局每人摸到手牌上限：1人 8 张 / 2人 7 张 / 3人 6 张 / 4人 5 张。</p>' +
      '<h3>一个回合的四步</h3>' +
      '<p><em>1. 出牌或让过</em> —— 出牌就结算；让过就直接跳到第 4 步挨打。</p>' +
      '<p><em>2. 激活花色技能</em> —— 打出的牌有几张不同花色，就结算几个技能，<b>都按这次出牌的总点数算</b>。</p>' +
      '<p><em>3. 造成伤害</em> —— 总点数就是伤害，打在同一位君主身上会累积。</p>' +
      '<p><em>4. 承受反击</em> —— 君主没死就反击你，你必须弃掉<b>总点数 ≥ 攻击力</b> 的手牌抵挡，否则全队失败。</p>' +
      '<h3>四种花色</h3>' +
      '<div class="suit-row"><span class="k" style="color:#c9554a;">♥ 红桃</span><span class="r">治疗：从弃牌堆随机捞回「总点数」张牌，放到酒馆牌堆底。</span></div>' +
      '<div class="suit-row"><span class="k" style="color:#c9554a;">♦ 方块</span><span class="r">摸牌：所有人从牌堆顶摸牌，一共「总点数」张，从你开始轮流摸，满手牌就跳过。</span></div>' +
      '<div class="suit-row"><span class="k">♣ 梅花</span><span class="r">强攻：这次伤害翻倍。</span></div>' +
      '<div class="suit-row"><span class="k">♠ 黑桃</span><span class="r">防御：为当前君主积攒「总点数」点减伤，<b>跨回合累积</b>，君主倒下才清零。</span></div>' +
      '<h3>连招与宠物</h3>' +
      '<p>点数相同的牌可以一起打出（2 张 3、3 张 2、4 张 2……），但<b>连招总和不能超过 10</b>。点数不要求花色相同，各花色技能都会触发。</p>' +
      '<p>宠物牌（A）算 1 点，可以单出，也可以和任意一张牌配对打出，总值相加（A + 10 = 11，<b>不受 10 点限制</b>），两张牌的花色技能按总值分别结算。</p>' +
      '<h3>君主的免疫</h3>' +
      '<p>每位君主都免疫自己花色的技能 —— 打出同花色的牌照样造成伤害，但那个花色的技能不触发，连梅花翻倍也会被免疫掉。</p>' +
      '<p>小丑牌可以单独打出，撕掉当前君主的花色免疫，本回合还能继续正常出牌。</p>' +
      '<h3>击杀奖励</h3>' +
      '<p>如果伤害<b>刚刚好</b>等于君主剩余血量，这张君主牌会被塞进酒馆牌堆顶，之后可以摸到并打出（保留它的反击值：骑士 10 / 皇后 15 / 国王 20）。伤害溢出的则直接进弃牌堆。</p>' +
      '<h3>升级与主动技能</h3>' +
      '<p>第 3 / 7 / 11 / 12 位君主倒下后，会弹出三选一强化 —— <b>每位玩家各挑一份</b>（从打出最后一击的人开始依次选，鱼宝自己抽）。带「主动」标记的技能会出现在下方的技能栏里：轮到你出牌时点一下就能用，标着「一次性」的整局只能放一次。</p>' +
      '<p>强化是「谁拿到归谁」的 —— 每个人只吃自己的被动、只按自己的主动；但牌打出来的抽牌、加盾、治疗这些花色效果，还是全队一起享受。</p>' +
      '<p>技能栏可以按数字键 1–9 直接放（超出 9 个的部分点按钮）。星爆气流斩 / 呼魂 算一次出牌；蓄意轰拳在出牌阶段或被反击时都能用，砸完这一回合就结束；行医 / 醉酒 / 舍得 / 千术师 / 观星者 不占行动；The World、大灭、豪赌之王 会改变这一回合的出牌节奏。</p>' +
      '<p>邪异之源会把所有花色效果压掉一半 —— 只有梅花例外，×2 只压到 ×1.5，不然翻倍就等于白打了。</p>' +
      '<h3>一句话攻略</h3>' +
      '<p>① 能一回合打死就别挨打；② 打不死就先甩黑桃攒护盾，护盾够了之后每次攻击都免费；③ 手牌快见底时打方块补牌；④ 红桃把用掉的牌捞回牌堆，让方块有牌可摸。</p>' +
      '<h3>关于鱼宝</h3>' +
      '<p>鱼宝是自动行动的队友：轮到她时自己选牌、自己承伤、自己弃牌。她会算伤害和护盾，但不会读心——这局怎么规划，还是你说了算。</p>' +
      '<h3>提示</h3>' +
      '<p>红桃和方块只在「不同花色」时各算一次；一个回合里打出的牌会一直留在桌上，直到这位君主倒下。</p>' +
    '</div>' +
    '<div style="display:flex;justify-content:center;margin-top:24px;gap:10px;">' +
      '<button class="btn primary" id="ruleClose">知道了</button>' +
    '</div>'
  );
  var btn = document.querySelector('#ruleClose');
  if (btn) btn.addEventListener('click', function () {
    closePanel();
    if (!wasRunning) showStartOverlay();
  });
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
