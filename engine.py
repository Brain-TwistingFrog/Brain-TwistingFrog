"""規則引擎:純 Python、不依賴 Flask,規則取自原程式 brain_frog.py。"""
import random
import time

from questions import load_questions

N, LAP_BONUS = 34, 5
SCORE_NO_HINT, SCORE_HINT = 2, 1      # 未使用提示答對 +2,使用提示答對 +1
ANSWER_SECONDS, READY_FALLBACK = 30, 20   # 每題 30 秒;若前端一直沒回報「開始計時」,多給 20 秒後由伺服器自動判定
DEAL_TIME, DEAL_ALL = 75, 40          # 每局從題庫隨機發出的題數(時間制 / 題庫抽完制)
CHANCE_TILES, FATE_TILES = {4, 12, 21, 29}, {8, 16, 25, 31}
CHANCE_CARDS = ([("天降好運：直接 +2 分", "score", 2)] * 2 + [("雙倍擲骰：下一回合可擲兩次骰子", "extra", 1)] * 2
                + [("妨礙對手：指定一位對手停止抽題一次", "block", 1)] * 2 + [("貴人相助：直接 +1 分", "score", 1)])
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
    qs = qs[:DEAL_TIME if mode == "time" else DEAL_ALL]      # 每局隨機抽一批題,每次玩到的題目都不同
    for k, q in enumerate(qs):
        decks[qt[k % len(qt)]].append(q)
    g = dict(r=r, dice=list(dice or []), decks=decks, ch=[], fa=[], cur=0, rolls=0, phase="roll", q=None, hint=None,
             hint_used=False, qdl=None, qsafe=None, ver=1, over=False, mode=mode,
             deadline=time.time() + minutes * 60 if mode == "time" else None,
             P=[dict(name=n, score=0, pos=0, laps=0, skip=0, extra=0, block=0, owe=0, why="") for n in names])
    ev = []
    _begin(g, ev)
    return g, ev


def public_state(g):
    """對外狀態:不含任何答案;題目文字只在作答階段提供。"""
    now = time.time()
    ans = g["phase"] == "answer" and g["q"]
    dl = (g["qdl"] or g["qsafe"]) if ans else None
    s = dict(ver=g["ver"], phase=g["phase"], cur=g["cur"], rolls=g["rolls"], over=g["over"], mode=g["mode"],
             left=None if g["deadline"] is None else max(0, int(g["deadline"] - now)),
             players=g["P"], kinds=[kind(i) for i in range(N)], remaining=sum(len(d) for d in g["decks"].values()),
             counts=[len(g["decks"].get(i, [])) for i in range(N)],
             question=g["q"][1]["text"] if ans else None, qcat=g["q"][1].get("cat", "") if ans else "",
             hint=g["hint"], hint_used=g["hint_used"] if ans else False,
             qtotal=ANSWER_SECONDS, qstarted=bool(ans and g["qdl"]),
             qleft=round(max(0.0, dl - now), 1) if ans and g["qdl"] else None)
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


def _lap_bonus(g, ev, i, why):
    """經過/停在起點的 +5。若玩家先前「倒退越過起點」還沒再前進回來,重新通過起點不重複加分。"""
    p = g["P"][i]
    if p["owe"] > 0:
        p["owe"] -= 1
        ev.append(E("note", f"↩️ {p['name']} 之前倒退越過起點，這次重新通過起點不再加 5 分"))
        return False
    p["laps"] += 1
    ev.append(E("lap", f"🎉 {p['name']} 繞行完一圈"))
    _add(g, ev, i, LAP_BONUS, why)
    return True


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
    elif fx == "skip":
        p["skip"] += v
    elif fx == "back":  # 後退:不扣圈、不給獎勵、不觸發落點;若倒退越過起點,記下「欠」一次,之後重新通過起點不再加 5 分
        if p["pos"] - v < 0:
            p["owe"] += 1
        path = [(p["pos"] - s) % N for s in range(1, v + 1)]
        p["pos"] = path[-1]
        ev.append(E("move", f"{p['name']} 後退 {v} 格，來到第 {p['pos']} 格", pid=i, path=path))
    elif fx == "start":
        p["pos"] = 0
        ev.append(E("move", f"{p['name']} 直接前進到起點", pid=i, path=[0]))
        _lap_bonus(g, ev, i, "直接前進到起點 +5")
    elif fx == "block":
        if len(g["P"]) > 1:
            g["phase"] = "pick"
            return
        _add(g, ev, i, 1, "沒有對手，改為 +1")
    _after_tile(g, ev)


def _draw_question(g, pos):
    """從該格抽一題;該格沒題了就從題數最多的另一格補一張(修正「走到題目格卻沒有反應」)。"""
    dk = g["decks"][pos]
    if not dk:
        donors = [k for k, d in g["decks"].items() if k != pos and d]
        if not donors:
            return None, False
        src = g["decks"][max(donors, key=lambda k: len(g["decks"][k]))]
        dk.append(src.pop(g["r"].randrange(len(src))))
        return dk.pop(g["r"].randrange(len(dk))), True
    return dk.pop(g["r"].randrange(len(dk))), False


def _land(g, ev):
    i = g["cur"]
    p = g["P"][i]
    k = kind(p["pos"])
    if k == "question":
        if p["block"] > 0:
            p["block"] -= 1
            ev.append(E("note", f"🚫 {p['name']} 被禁止抽題一次，跳過本格"))
            return _after_tile(g, ev)
        q, refilled = _draw_question(g, p["pos"])
        if q is None:
            ev.append(E("note", "題庫已經沒有題目了"))
            return _after_tile(g, ev)
        if refilled:
            ev.append(E("note", "📚 這格的題目卡用完了，從其他格補上一張新題"))
        g["q"], g["hint"], g["hint_used"], g["phase"] = (p["pos"], q), None, False, "answer"
        g["qdl"], g["qsafe"] = None, time.time() + ANSWER_SECONDS + READY_FALLBACK   # 計時從前端「卡牌演出結束」才開始
        ev.append(E("question", f"📝 {q['text']}", tile=p["pos"], text=q["text"], cat=q.get("cat", "")))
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
    if 0 in path:  # 經過或停在起點即 +5(倒退越過起點後第一次重新通過不加)
        _lap_bonus(g, ev, i, "繞行一圈 +5")
    _land(g, ev)


def _close_question(g):
    g["q"], g["hint"], g["hint_used"], g["qdl"], g["qsafe"] = None, None, False, None, None


def _wrong(g, ev, timeout=False):
    pos, q = g["q"]
    p = g["P"][g["cur"]]
    g["decks"][pos].append(q)
    p["why"] = "時間到 不扣分" if timeout else "答錯 不扣分"
    ans = q["answers"][0]
    msg = f"⏰ 時間到！正確答案：{ans}（不扣分，題目卡放回該格底部）" if timeout else f"❌ 回答錯誤！正確答案：{ans}（不扣分，題目卡放回該格底部）"
    ev.append(E("answer", msg, ok=False, tile=pos, timeout=timeout, answer=ans))
    _close_question(g)
    _after_tile(g, ev)


def _expired(g, slack=0.0):
    return g["phase"] == "answer" and g["q"] is not None and time.time() >= (g["qdl"] or g["qsafe"]) + slack


def tick(g):
    """作答超過 30 秒就判定時間到(視同答錯、不扣分)。由 app 在每次輪詢 / 前端倒數歸零時呼叫;有變動才會 ver+1。"""
    if g["over"] or not _expired(g):
        return []
    ev = []
    _wrong(g, ev, timeout=True)
    g["ver"] += 1
    return ev


def apply_action(g, d):
    """驗證並執行一個動作,回傳事件清單;不合法時丟 RuleError(狀態不變)。"""
    if d.get("ver") != g["ver"]:
        raise RuleError("畫面狀態已過時，已為你同步", 409)
    t, ph, ev = d.get("type"), g["phase"], []
    p = g["P"][g["cur"]]
    if t == "tick":
        return tick(g)                       # 沒到時間就什麼都不做(狀態不變、不增加 ver)
    if t == "ready" and ph == "answer":      # 前端卡牌演出結束,開始 30 秒倒數;不增加 ver
        if g["qdl"] is None:
            g["qdl"] = time.time() + ANSWER_SECONDS
        return []
    if t == "roll" and ph == "roll":
        _roll(g, ev)
    elif t == "answer" and ph == "answer":
        pos, q = g["q"]
        if _expired(g, 1.0):                 # 超過 30 秒(容許 1 秒網路延遲)
            _wrong(g, ev, timeout=True)
        elif judge(d.get("answer", ""), q):
            n = SCORE_HINT if g["hint_used"] else SCORE_NO_HINT
            ev.append(E("answer", f"✅ 回答正確！答案：{q['answers'][0]}", ok=True, tile=pos, answer=q["answers"][0]))
            _add(g, ev, g["cur"], n, f"答對 +{n}（{'有用提示' if g['hint_used'] else '未用提示'}）")
            _close_question(g)
            _after_tile(g, ev)
        else:
            _wrong(g, ev)
    elif t == "hint" and ph == "answer":
        if g["hint_used"]:
            raise RuleError("這題已經用過提示了（每題限用一次）")
        q = g["q"][1]
        g["hint_used"] = True
        g["hint"] = q.get("hint") or f"答案有 {len(norm(q['answers'][0]))} 個字"
        ev.append(E("note", f"💡 {p['name']} 使用提示，這題答對改得 {SCORE_HINT} 分"))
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
