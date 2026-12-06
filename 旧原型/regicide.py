#!/usr/bin/env python3
# 弑君者 Regicide —— 本地双人合作版（裁判用脚本）
# 用法: python regicide.py <命令>
#   new [--players 2]        开新局
#   show                     看桌面
#   play --seat 2 5D 3C      出牌（一张 / A+一张 / 同点数组合，和为 10 以内）
#   yield --seat 2           让过
#   defend --seat 2 7S 4H    承受攻击时弃牌抵挡
#   hand --seat 2            只看某人的手牌（裁判自用）
import json, random, sys, os
from pathlib import Path

HERE = Path(__file__).resolve().parent
STATE = HERE / "state.json"

SUITS = ["S", "H", "D", "C"]
SUIT_NAME = {"S": "♠", "H": "♥", "D": "♦", "C": "♣"}
RANKS = list(range(1, 11)) + [11, 12, 13]  # 1=A, 11=J, 12=Q, 13=K
RANK_NAME = {1: "A", 11: "J", 12: "Q", 13: "K"}


def card_str(c):
    r, s = c
    return f"{SUIT_NAME[s]}{RANK_NAME.get(r, str(r))}"


def parse_cards(tokens):
    out = []
    for t in tokens:
        t = t.strip().upper().replace("10", "T")
        if len(t) < 2:
            raise SystemExit(f"看不懂这张牌：{t}")
        rank_part, suit = t[:-1], t[-1]
        if suit not in SUITS:
            raise SystemExit(f"花色要 S/H/D/C：{t}")
        if rank_part in ("A", "ACE"):
            r = 1
        elif rank_part in ("J", "Q", "K"):
            r = {"J": 11, "Q": 12, "K": 13}[rank_part]
        elif rank_part == "T":
            r = 10
        else:
            r = int(rank_part)
            if not 1 <= r <= 13:
                raise SystemExit(f"点数不对：{t}")
        out.append((r, suit))
    return out


def load():
    if not STATE.exists():
        raise SystemExit("还没开局，先跑 new")
    st = json.loads(STATE.read_text(encoding="utf-8"))
    as_card = lambda c: (int(c[0]), str(c[1]))
    st["tavern"] = [as_card(c) for c in st["tavern"]]
    st["discard"] = [as_card(c) for c in st["discard"]]
    st["bosses"] = [as_card(c) for c in st["bosses"]]
    st["table"] = [as_card(c) for c in st.get("table", [])]
    st["hands"] = {k: [as_card(c) for c in v] for k, v in st["hands"].items()}
    st.setdefault("curHp", {"J": 20, "Q": 30, "K": 40}[RANK_NAME[st["bosses"][0][0]]])
    return st


def save(st):
    STATE.write_text(json.dumps(st, ensure_ascii=False, indent=1), encoding="utf-8")


def new(players):
    hand_size = {1: 8, 2: 7, 3: 6, 4: 5}[players]
    jesters = {1: 0, 2: 0, 3: 1, 4: 2}[players]
    deck = [(r, s) for s in SUITS for r in range(1, 11)]
    random.shuffle(deck)
    bosses = []
    for rank in (11, 12, 13):
        group = [(rank, s) for s in SUITS]
        random.shuffle(group)
        bosses.extend(group)
    hands = {i: [deck.pop() for _ in range(hand_size)] for i in range(1, players + 1)}
    st = {
        "players": players,
        "handSize": hand_size,
        "jesters": jesters,
        "tavern": deck,
        "discard": [],
        "bosses": bosses,
        "curHp": 20,
        "bossAtk": {"J": 10, "Q": 15, "K": 20},
        "hands": {str(k): v for k, v in hands.items()},
        "turn": 1,
        "round": 1,
        "spadeGuard": 0,
        "yields": {},
        "pendingDefense": None,
        "log": [],
    }
    save(st)
    print("开好了。")
    print(show_text(st))


def boss_of(st):
    return st["bosses"][0]


def boss_label(st):
    b = boss_of(st)
    r, s = b
    return f"{SUIT_NAME[s]}{RANK_NAME[r]}（攻{st['bossAtk'][RANK_NAME[r]]}）"


def show_text(st):
    b = boss_of(st)
    r, s = b
    rank = RANK_NAME[r]
    lines = []
    lines.append(f"第 {st['round']} 回合 · 当前玩家：{st['turn']} 号")
    lines.append(f"BOSS：{SUIT_NAME[s]}{rank}  血 {st['curHp']}  攻 {st['bossAtk'][rank]}  （{st['bosses'].__len__()} 个未打）")
    lines.append(f"牌库 {len(st['tavern'])} 张 · 弃牌 {len(st['discard'])} 张 · 盾 {st['spadeGuard']}")
    for p, hand in st["hands"].items():
        lines.append(f"{p} 号手牌 {len(hand)} 张")
    if st["pendingDefense"]:
        d = st["pendingDefense"]
        lines.append(f"⚠ {d['seat']} 号要挡 {d['need']} 点攻击（已减盾），用 defend")
    lines.append("最近：" + ("；".join(st["log"][-3:]) if st["log"] else "无"))
    return "\n".join(lines)


def draw(st, n, seat=None):
    """摸牌，按回合顺序跳过满手的。seat=None 表示从当前玩家起。"""
    start = seat or st["turn"]
    order = []
    p = start
    for _ in range(st["players"]):
        order.append(str(p))
        p = p % st["players"] + 1
    drawn = 0
    while drawn < n and st["tavern"]:
        moved = False
        for p in order:
            if drawn >= n or not st["tavern"]:
                break
            if len(st["hands"][p]) >= st["handSize"]:
                continue
            st["hands"][p].append(st["tavern"].pop())
            drawn += 1
            moved = True
        if not moved:
            break
    return drawn


def finish_boss_if_dead(st):
    b = boss_of(st)
    r, s = b
    rank = RANK_NAME[r]
    if st["curHp"] <= 0:
        st["bosses"].pop(0)
        return True
    return False


def next_round(st):
    st["round"] += 1
    st["roundPlays"] = []
    st["turn"] = st["turn"] % st["players"] + 1
    st["yields"] = {}


def do_play(st, seat, cards):
    if str(seat) != str(st["turn"]):
        raise SystemExit(f"现在是 {st['turn']} 号的回合")
    hand = st["hands"][str(seat)]
    for c in cards:
        if c not in hand:
            raise SystemExit(f"{seat} 号手里没有 {card_str(c)}")
    vals = [c[0] for c in cards]
    total = sum(vals)
    # 合法性
    if len(cards) == 1:
        pass
    elif any(v == 1 for v in vals):
        if len(cards) != 2:
            raise SystemExit("A 只能单独出，或和另一张一起出")
    else:
        if len(set(vals)) != 1:
            raise SystemExit("多张一起出，点数必须一样")
        if total > 10:
            raise SystemExit("同点数组合加起来不能超过 10")
    boss = boss_of(st)
    rank = RANK_NAME[boss[0]]
    blocked = boss[1]
    # 移除手牌（先放到场上，等这只 BOSS 死了才进弃牌堆）
    for c in cards:
        hand.remove(c)
        st.setdefault("table", []).append(c)
    # 花色技能
    effects = []
    suits = {c[1] for c in cards}
    for s in suits:
        if s == blocked:
            effects.append(f"{SUIT_NAME[s]} 被 BOSS 花色挡住")
            continue
        n = max(vals) if len(cards) > 1 else vals[0]
        if s == "H":
            got = 0
            for _ in range(n):
                if st["discard"]:
                    st["tavern"].append(st["discard"].pop())
                    got += 1
            effects.append(f"♥ 回 {got} 张到牌库")
        elif s == "D":
            got = draw(st, n, seat)
            effects.append(f"♦ 摸 {got} 张")
        elif s == "C":
            effects.append("♣ 伤害翻倍")
        elif s == "S":
            st["spadeGuard"] += n
            st.setdefault("roundPlays", []).append(f"{card_str(c)}♠挡{n}")
            effects.append(f"♠ 挡 {n} 点")
    dmg = total
    if "C" in suits and blocked != "C":
        dmg *= 2
    st["curHp"] -= dmg
    st["log"].append(f"{seat} 号出 {' '.join(card_str(c) for c in cards)} → {dmg} 伤害（{'，'.join(effects)}）")
    exact = st["curHp"] == 0
    if st["curHp"] <= 0:
        if exact:
            st["tavern"].insert(0, boss)
            st["log"].append(f"{card_str(boss)} 正好打死，收进牌库")
        st["bosses"].pop(0)
        st["discard"] += st.get("table", [])
        st["table"] = []
        st["spadeGuard"] = 0
        st["roundPlays"] = []
        if not st["bosses"]:
            print("🏆 十二个王全打完了，赢了！")
            save(st)
            return
        st["log"].append(f"击败，下一只：{boss_label(st)}")
        st["curHp"] = {"J": 20, "Q": 30, "K": 40}[RANK_NAME[st["bosses"][0][0]]]
        save(st)
        print(show_text(st))
        return
    # BOSS 反击
    atk = st["bossAtk"][rank]
    need = max(0, atk - st["spadeGuard"])
    st["pendingDefense"] = {"seat": seat, "need": need, "atk": atk}
    st["log"].append(f"{rank} 反击 {atk}（减盾后 {need}）")
    save(st)
    print(show_text(st))
    print(f"要挡 {need} 点：python regicide.py defend --seat {seat} <牌...>（总和 ≥ {need}）")


def do_defend(st, seat, cards):
    d = st["pendingDefense"]
    if not d:
        raise SystemExit("现在没有要挡的攻击")
    if str(seat) != str(d["seat"]):
        raise SystemExit(f"该 {d['seat']} 号挡")
    hand = st["hands"][str(seat)]
    for c in cards:
        if c not in hand:
            raise SystemExit(f"{seat} 号手里没有 {card_str(c)}")
    total = sum(c[0] for c in cards)
    if total < d["need"]:
        raise SystemExit(f"不够：需要 ≥ {d['need']}，你给了 {total}")
    for c in cards:
        hand.remove(c)
        st["discard"].append(c)
    st["log"].append(f"{seat} 号弃 {len(cards)} 张挡下")
    st["pendingDefense"] = None
    next_round(st)
    save(st)
    print(show_text(st))


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return
    cmd = sys.argv[1]
    args = sys.argv[2:]
    if cmd == "new":
        players = 2
        if "--players" in args:
            players = int(args[args.index("--players") + 1])
        new(players)
    elif cmd == "show":
        print(show_text(load()))
    elif cmd == "hand":
        st = load()
        seat = args[args.index("--seat") + 1]
        print(" ".join(card_str(c) for c in sorted(st["hands"][seat], key=lambda x: (x[1], x[0]))))
    elif cmd == "play":
        st = load()
        seat = args[args.index("--seat") + 1]
        cards = parse_cards([a for a in args if not a.startswith("--") and a != seat])
        do_play(st, seat, cards)
    elif cmd == "defend":
        st = load()
        seat = args[args.index("--seat") + 1]
        cards = parse_cards([a for a in args if not a.startswith("--") and a != seat])
        do_defend(st, seat, cards)
    elif cmd == "yield":
        st = load()
        seat = args[args.index("--seat") + 1]
        if str(seat) != str(st["turn"]):
            raise SystemExit("没轮到你")
        st["yields"][str(seat)] = True
        if len(st["yields"]) >= st["players"]:
            raise SystemExit("全都让过了，不能都让")
        st["log"].append(f"{seat} 号让过")
        next_round(st)
        save(st)
        print(show_text(st))
    elif cmd == "statejson":
        st = load()
        seat = args[args.index("--seat") + 1] if "--seat" in args else "1"
        b = boss_of(st)
        rank = RANK_NAME[b[0]]
        out = {
            "round": st["round"],
            "turn": st["turn"],
            "boss": {"suit": b[1], "rank": rank, "hp": st["curHp"], "atk": st["bossAtk"][rank], "left": len(st["bosses"])},
            "tavern": len(st["tavern"]),
            "discard": len(st["discard"]),
            "shield": st["spadeGuard"],
            "handSize": st["handSize"],
            "hands": {k: len(v) for k, v in st["hands"].items()},
            "hand": [[r, s] for r, s in sorted(st["hands"][seat], key=lambda x: (x[1], x[0]))],
            "pendingDefense": st["pendingDefense"],
            "roundPlays": st.get("roundPlays", []),
            "table": [[r, s] for r, s in st.get("table", [])],
            "log": st["log"][-8:],
            "over": not st["bosses"],
        }
        print(json.dumps(out, ensure_ascii=False))
    else:
        print(__doc__)


main()

