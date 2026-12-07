"""腦筋急轉蛙:Flask 後端。只負責 HTTP / JSON,規則全部在 engine.py。

注意:遊戲狀態存在記憶體中,所以部署時請只用 1 個 worker(多執行緒可以),見 README。
"""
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


def _prune(now):
    for k in [k for k, g in GAMES.items() if now - g["_used"] > TTL]:
        del GAMES[k]
    while len(GAMES) > MAX_GAMES:
        del GAMES[min(GAMES, key=lambda k: GAMES[k]["_used"])]


def _err(msg, status=400, g=None):
    body = {"error": msg}
    if g is not None:
        body["state"] = engine.public_state(g)
    return jsonify(body), status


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
    now = time.time()
    gid = secrets.token_urlsafe(12)
    g["_used"] = now
    with LOCK:
        _prune(now)
        GAMES[gid] = g
        state = engine.public_state(g)
    return jsonify({"gid": gid, "state": state, "events": ev})


@app.post("/api/action")
def api_action():
    d = request.get_json(silent=True) or {}
    with LOCK:
        g = GAMES.get(d.get("gid"))
        if g is None:
            return _err("找不到這局遊戲(伺服器可能重新啟動過),請重新開局", 404)
        g["_used"] = time.time()
        try:
            ev = engine.apply_action(g, d)
        except RuleError as e:
            return _err(str(e), e.status, g)
        return jsonify({"state": engine.public_state(g), "events": ev})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)), debug=False, threaded=True)
