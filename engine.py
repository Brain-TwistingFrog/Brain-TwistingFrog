"""規則引擎:純 Python、不依賴 Flask,規則取自原程式 brain_frog.py。"""
import random
import time

from questions import load_questions

N, LAP_BONUS, QUESTION_SCORE = 34, 5, 1
CHANCE_TILES, FATE_TILES = {4, 12, 21, 29}, {8, 16, 25, 31}
CHANCE_CARDS = ([("天降好運：直接 +2 分", "score", 2)] * 2 + [("雙倍擲骰：下一回合可擲兩次骰子", "extra", 1)] * 2
                + [("妨礙對手：指定一位對手停止抽題一次", "block", 1)] * 2 + [("貴人相助：獲得 1 張提示卡", "hint", 1)])
FATE_CARDS = ([("倒楣！扣 2 分", "score", -2)] * 2 + [("後退 3 格", "back", 3)] * 2 + [("暫停一回合", "skip", 1)] * 2
              + [("逆轉命運：+3 分", "score", 3), ("幸運之門：直接前進到起點，領 +5 繞行獎勵", "start", 0)])


class RuleError(Exception):
    def __init__(self, msg, status=400):
        super().__init__(msg)
        self.status = status


def kind(i):
    return "start" if i == 0 else "chance" if i in CHANCE_TILES else "fate" if i in FATE_TILES else "question"


def E(t, msg, **k):
    return dict(t=t, msg=msg, **k)


def norm(s):
    return "".join(str(s).split()).lower()


def judge(user, q):
    """與原程式相同:去空白轉小寫後完全相同,或(答案≥2字且被包含)即答對。"""
    u = norm(user)
    return bool(u) and any(u == norm(a) or (len(norm(a)) >= 2 and norm(a) in u) for a in q["answers"])


def new_game(names, mode="time", minutes=20, seed=None, dice=None, questions=None):
    if mode not in ("time", "questions"):
        raise RuleError("結算方式只能是 time 或 questions")
    r = random.Random(seed)
    qt = [i for i in range(N) if kind(i) == "question"]
    decks = {i: [] for i in qt}
    qs = [dict(q) for q in (questions if questions is not None else load_questions())]
    r.shuffle(qs)
    for k, q in enumerate(qs):
        decks[qt[k % len(qt)]].append(q)
    g = dict(r=r, dice=list(dice or []), decks=decks, ch=[], fa=[], cur=0, rolls=0, phase="roll", q=None, hint=None,
             ver=1, over=False, mode=mode, deadline=time.time() + minutes * 60 if mode == "time" else None,
             P=[dict(name=n, score=0, pos=0, laps=0, skip=0, extra=0, block=0, hints=1, why="") for n in names])
    ev = []
    _begin(g, ev)
    return g, ev


def public_state(g):
    """對外狀態:不含任何答案;題目文字只在作答階段提供。"""
    s = dict(ver=g["ver"], phase=g["phase"], cur=g["cur"], rolls=g["rolls"], over=g["over"], mode=g["mode"],
             left=None if g["deadline"] is None else max(0, int(g["deadline"] - time.time())),
             players=g["P"], kinds=[kind(i) for i in range(N)], remaining=sum(len(d) for d in g["decks"].values()),
             counts=[len(g["decks"].get(i, [])) for i in range(N)],
             question=g["q"][1]["text"] if g["phase"] == "answer" and g["q"] else None, hint=g["hint"])
    if g["over"]:
        top = max(p["score"] for p in g["P"])
        s["ranking"] = sorted(range(len(g["P"])), key=lambda i: -g["P"][i]["score"])
        s["winners"] = [i for i, p in enumerate(g["P"]) if p["score"] == top]
    return s


def _add(g, ev, i, n, why):
    p = g["P"][i]
    p["score"] += n
    p["why"] = why
    ev.append(E("score", f"{p['name']} {'+' if n >= 0 else ''}{n} 分（共 {p['score']} 分）", pid=i, n=n, why=why))


def _over_now(g):
    if all(not d for d in g["decks"].values()):
        return True
    return g["mode"] == "time" and time.time() >= g["deadline"]


def _finish(g, ev):
    g["over"], g["phase"] = True, "over"
    ev.append(E("over", "🔔 遊戲結束"))


def _begin(g, ev):
    while True:
        p = g["P"][g["cur"]]
        if p["skip"] > 0:
            p["skip"] -= 1
            ev.append(E("note", f"⏸ {p['name']} 本回合暫停"))
            g["cur"] = (g["cur"] + 1) % len(g["P"])
            continue
        g["rolls"], p["extra"], g["phase"] = 1 + p["extra"], 0, "roll"
        return


def _after_tile(g, ev):
    g["rolls"] -= 1
    if _over_now(g):
        _finish(g, ev)
    elif g["rolls"] > 0:
        g["phase"] = "roll"
    else:
        g["cur"] = (g["cur"] + 1) % len(g["P"])
        _begin(g, ev)


def _card(g, ev, k):
    i = g["cur"]
    p = g["P"][i]
    key, src = ("ch", CHANCE_CARDS) if k == "chance" else ("fa", FATE_CARDS)
    if not g[key]:
        g[key] = list(src)
        g["r"].shuffle(g[key])
    txt, fx, v = g[key].pop()
    ev.append(E("card", f"🃏 {txt}", kind=k, text=txt, pid=i))
    if fx == "score":
        _add(g, ev, i, v, txt)
    elif fx == "extra":
        p["extra"] += 1
    elif fx == "hint":
        p["hints"] += v
    elif fx == "skip":
        p["skip"] += v
    elif fx == "back":  # 後退不扣圈、不給獎勵、不觸發落點
        path = [(p["pos"] - s) % N for s in range(1, v + 1)]
        p["pos"] = path[-1]
        ev.append(E("move", f"{p['name']} 後退 {v} 格，來到第 {p['pos']} 格", pid=i, path=path))
    elif fx == "start":
        p["pos"], p["laps"] = 0, p["laps"] + 1
        ev.append(E("move", f"{p['name']} 直接前進到起點", pid=i, path=[0]))
        _add(g, ev, i, LAP_BONUS, "直接前進到起點 +5")
    elif fx == "block":
        if len(g["P"]) > 1:
            g["phase"] = "pick"
            return
        _add(g, ev, i, 1, "沒有對手，改為 +1")
    _after_tile(g, ev)


def _land(g, ev):
    i = g["cur"]
    p = g["P"][i]
    k = kind(p["pos"])
    if k == "question":
        dk = g["decks"][p["pos"]]
        if not dk:
            ev.append(E("note", "這格的題目卡已被拿完，直接跳過"))
            return _after_tile(g, ev)
        if p["block"] > 0:
            p["block"] -= 1
            ev.append(E("note", f"🚫 {p['name']} 被禁止抽題一次，跳過本格"))
            return _after_tile(g, ev)
        q = dk.pop(g["r"].randrange(len(dk)))
        g["q"], g["hint"], g["phase"] = (p["pos"], q), None, "answer"
        ev.append(E("question", f"📝 {q['text']}", tile=p["pos"], text=q["text"]))
    elif k == "start":
        ev.append(E("note", "🏁 停在起點"))
        _after_tile(g, ev)
    else:
        _card(g, ev, k)


def _roll(g, ev):
    i = g["cur"]
    p = g["P"][i]
    d = g["dice"].pop(0) if g["dice"] else g["r"].randint(1, 6)
    path = [(p["pos"] + s) % N for s in range(1, d + 1)]
    ev.append(E("roll", f"🎲 {p['name']} 擲出 {d} 點", pid=i, d=d))
    ev.append(E("move", f"{p['name']} 前進 {d} 格，來到第 {path[-1]} 格", pid=i, path=path))
    p["pos"] = path[-1]
    if 0 in path:  # 經過或停在起點即 +5,每跨越一次算一圈
        p["laps"] += 1
        ev.append(E("lap", f"🎉 {p['name']} 繞行完一圈"))
        _add(g, ev, i, LAP_BONUS, "繞行一圈 +5")
    _land(g, ev)


def apply_action(g, d):
    """驗證並執行一個動作,回傳事件清單;不合法時丟 RuleError(狀態不變)。"""
    if d.get("ver") != g["ver"]:
        raise RuleError("畫面狀態已過時，已為你同步", 409)
    t, ph, ev = d.get("type"), g["phase"], []
    p = g["P"][g["cur"]]
    if t == "roll" and ph == "roll":
        _roll(g, ev)
    elif t == "answer" and ph == "answer":
        pos, q = g["q"]
        if judge(d.get("answer", ""), q):
            ev.append(E("answer", f"✅ 回答正確！答案：{q['answers'][0]}", ok=True, tile=pos))
            _add(g, ev, g["cur"], QUESTION_SCORE, "答對 +1")
        else:
            g["decks"][pos].append(q)
            p["why"] = "答錯 不扣分"
            ev.append(E("answer", "❌ 回答錯誤，不扣分，題目卡放回該格底部", ok=False, tile=pos))
        g["q"] = None
        _after_tile(g, ev)
    elif t == "hint" and ph == "answer":
        if p["hints"] < 1 or g["hint"]:
            raise RuleError("沒有提示卡，或這題已用過提示")
        p["hints"] -= 1
        g["hint"] = g["q"][1].get("hint") or "（這題沒有提示）"
        ev.append(E("note", f"💡 {p['name']} 使用提示卡"))
    elif t == "pick" and ph == "pick":
        j = d.get("target")
        if not isinstance(j, int) or isinstance(j, bool) or not 0 <= j < len(g["P"]) or j == g["cur"]:
            raise RuleError("請指定另一位玩家")
        g["P"][j]["block"] += 1
        ev.append(E("note", f"🚫 {g['P'][j]['name']} 下一次踩到題目格不能抽題", pid=j))
        _after_tile(g, ev)
    elif t == "end" and ph != "over":
        _finish(g, ev)
    else:
        raise RuleError(f"目前階段（{ph}）不能執行「{t}」")
    g["ver"] += 1
    return ev
