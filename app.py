"""腦筋急轉蛙:Flask 後端。只負責 HTTP / JSON,規則全部在 engine.py。

注意:遊戲狀態存在記憶體中,所以部署時請只用 1 個 worker(多執行緒可以),見 README。

連線玩(每人一台裝置):
  房主建立遊戲時選「連線」→ 取得 5 碼房間代碼與 seat 0 的 token;
  朋友輸入代碼加入、選一個還沒人的組別 → 取得該組的 token;
  之後每個人每 1.5 秒輪詢 /api/poll 取得最新狀態與事件(用來播動畫),只有輪到自己那組(持有該組 token)才能操作。
"""
import hmac
import os
import secrets
import threading
import time

from flask import Flask, jsonify, render_template, request

import engine
from engine import RuleError

app = Flask(__name__)

GAMES = {}            # gid -> 遊戲狀態 g(內含 g["_used"] 最後使用時間)
LOCK = threading.Lock()
MAX_GAMES, TTL = 200, 6 * 3600
CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # 沒有容易看錯的 0/O、1/I
EVLOG_KEEP = 60


def _prune(now):
    for k in [k for k, g in GAMES.items() if now - g["_used"] > TTL]:
        del GAMES[k]
    while len(GAMES) > MAX_GAMES:
        del GAMES[min(GAMES, key=lambda k: GAMES[k]["_used"])]


def _new_code():
    while True:
        c = "".join(secrets.choice(CODE_CHARS) for _ in range(5))
        if c not in GAMES:
            return c


def _state(g):
    s = engine.public_state(g)
    s["online"] = g["online"]
    s["claimed"] = sorted(g["tokens"])
    return s


def _log(g, ev):
    """記錄每次狀態變動的事件(以變動後的 ver 標記),讓其他裝置輪詢時能補播動畫。"""
    if ev:
        g["evlog"].append((g["ver"], ev))
        del g["evlog"][:-EVLOG_KEEP]


def _err(msg, status=400, g=None):
    body = {"error": msg}
    if g is not None:
        body["state"] = _state(g)
    return jsonify(body), status


def _get(gid):
    g = GAMES.get(gid)
    if g is not None:
        g["_used"] = time.time()
    return g


def _allowed(g, d):
    """連線遊戲:只有輪到的那組(持有 token)能操作;沒人加入的組別由房主(seat 0)代操作;房主隨時可「結束並結算」。"""
    if not g["online"] or d.get("type") == "tick":
        return True
    tok = d.get("token")
    if not isinstance(tok, str) or not tok:
        return False
    toks = g["tokens"]
    owner, host = toks.get(g["cur"]), toks.get(0)
    same = lambda a, b: a is not None and hmac.compare_digest(a.encode(), b.encode())   # noqa: E731
    return same(owner, tok) or (owner is None and same(host, tok)) or (d.get("type") == "end" and same(host, tok))


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/healthz")
def healthz():
    return "ok"


@app.post("/api/new")
def api_new():
    d = request.get_json(silent=True) or {}
    test = d.get("test") is True
    names = d.get("names")
    if not isinstance(names, list) or not 1 <= len(names) <= 4:
        return _err("組數必須是 1～4 組")
    names = [(str(n).strip()[:12] or f"玩家{i + 1}") for i, n in enumerate(names)]
    mode = d.get("mode", "time")
    try:
        minutes = float(d.get("minutes", 20))
    except (TypeError, ValueError):
        return _err("時間格式錯誤")
    if not (test and 0.05 <= minutes <= 120) and not 20 <= minutes <= 30:
        if mode == "time":
            return _err("時間制必須設定 20～30 分鐘")
    dice = None
    if test and d.get("dice") is not None:
        dice = d["dice"]
        if not isinstance(dice, list) or not all(isinstance(x, int) and not isinstance(x, bool) and 1 <= x <= 6 for x in dice):
            return _err("測試骰子必須是 1～6 的整數")
    seed = d.get("seed")
    if seed is not None and (not isinstance(seed, int) or isinstance(seed, bool)):
        return _err("seed 必須是整數")
    try:
        g, ev = engine.new_game(names, mode, minutes, seed, dice)
    except RuleError as e:
        return _err(str(e), e.status)
    online = d.get("online") is True
    now = time.time()
    g.update(_used=now, online=online, tokens={}, evlog=[])
    token = None
    if online:
        token = secrets.token_urlsafe(9)
        g["tokens"][0] = token            # 房主預設就是第 1 組
    with LOCK:
        _prune(now)
        gid = _new_code() if online else secrets.token_urlsafe(12)
        GAMES[gid] = g
        state = _state(g)
    out = {"gid": gid, "state": state, "events": ev}
    if online:
        out.update(token=token, seat=0)
    return jsonify(out)


@app.get("/api/room")
def api_room():
    """加入前先查房間:回傳各組名稱與是否已有人加入。"""
    with LOCK:
        g = _get((request.args.get("code") or "").strip().upper())
        if g is None or not g["online"]:
            return _err("找不到這個房間代碼，請確認是否輸入正確", 404)
        return jsonify({"names": [p["name"] for p in g["P"]], "claimed": sorted(g["tokens"]), "over": g["over"]})


@app.post("/api/join")
def api_join():
    d = request.get_json(silent=True) or {}
    seat = d.get("seat")
    with LOCK:
        g = _get(str(d.get("gid") or "").strip().upper())
        if g is None or not g["online"]:
            return _err("找不到這個房間代碼，請確認是否輸入正確", 404)
        if g["over"]:
            return _err("這一局已經結束了", 409)
        if not isinstance(seat, int) or isinstance(seat, bool) or not 0 <= seat < len(g["P"]):
            return _err("請選擇一個組別")
        if seat in g["tokens"]:
            return _err("這一組已經有人加入了，請選另一組", 409)
        tok = secrets.token_urlsafe(9)
        g["tokens"][seat] = tok
        return jsonify({"gid": str(d["gid"]).strip().upper(), "seat": seat, "token": tok, "state": _state(g)})


@app.get("/api/poll")
def api_poll():
    """每個裝置定期呼叫:回傳最新狀態,以及自己的 ver 之後發生的事件(讓畫面補播動畫)。同時負責 30 秒時間到的判定。"""
    since = request.args.get("since", type=int, default=-1)
    with LOCK:
        g = _get(request.args.get("gid", ""))
        if g is None:
            return _err("找不到這局遊戲(伺服器可能重新啟動過),請重新開局", 404)
        _log(g, engine.tick(g))
        events = []
        log = g["evlog"]
        if since >= 0 and since < g["ver"] and any(v == since + 1 for v, _ in log):   # 中間沒有缺漏才補播
            events = [e for v, es in log if v > since for e in es]
        return jsonify({"state": _state(g), "events": events})


@app.post("/api/action")
def api_action():
    d = request.get_json(silent=True) or {}
    with LOCK:
        g = _get(d.get("gid"))
        if g is None:
            return _err("找不到這局遊戲(伺服器可能重新啟動過),請重新開局", 404)
        if not _allowed(g, d):
            return _err("現在還沒輪到你，或你不是這一組的玩家", 403, g)
        try:
            ev = engine.apply_action(g, d)
        except RuleError as e:
            return _err(str(e), e.status, g)
        _log(g, ev)
        return jsonify({"state": _state(g), "events": ev})


if __name__ == "__main__":
    # 要讓同一個 Wi-Fi 的朋友連進來,可設環境變數 HOST=0.0.0.0(Render 部署用 gunicorn,不受影響)
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", 5000)), debug=False, threaded=True)
