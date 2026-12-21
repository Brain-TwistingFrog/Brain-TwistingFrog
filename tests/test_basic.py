"""引擎與 API 測試(只用標準庫 unittest):在專案根目錄執行  python -m unittest discover -s tests -v"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import engine  # noqa: E402
from app import app  # noqa: E402

QS = [{"text": f"題{i}", "answers": ["答案"], "hint": "提示"} for i in range(40)]


def game(names=("甲", "乙"), dice=(), mode="questions"):
    g, _ = engine.new_game(list(names), mode, 20, 1, list(dice), QS)
    return g


def act(g, **d):
    d.setdefault("ver", g["ver"])
    return engine.apply_action(g, d)


class EngineTests(unittest.TestCase):
    def test_judge(self):
        q = {"answers": ["水", "時間"]}
        self.assertTrue(engine.judge(" 水 ", q))
        self.assertTrue(engine.judge("是時間啦", q))      # 答案 >=2 字可被包含
        self.assertFalse(engine.judge("是水啦", q))        # 單字答案必須完全相同
        self.assertFalse(engine.judge("", q))

    def test_tiles(self):
        ks = [engine.kind(i) for i in range(engine.N)]
        self.assertEqual((ks.count("start"), ks.count("chance"), ks.count("fate"), ks.count("question")), (1, 4, 4, 25))

    def test_lap_bonus_and_wrong_answer_returns_card(self):
        g = game(dice=[3, 3])
        g["P"][0]["pos"] = 32
        ev = act(g, type="roll")                            # 32 -> 1,經過起點
        self.assertEqual(g["P"][0]["laps"], 1)
        self.assertEqual(g["P"][0]["score"], 5)
        self.assertEqual(g["phase"], "answer")
        pos, q = g["q"]
        n = len(g["decks"][pos])
        act(g, type="answer", answer="亂答")
        self.assertEqual(len(g["decks"][pos]), n + 1)       # 答錯題目卡放回
        self.assertEqual(g["P"][0]["score"], 5)             # 不扣分
        self.assertEqual(g["cur"], 1)
        self.assertTrue(any(e["t"] == "lap" for e in ev))

    def test_correct_answer_scores_and_removes_card(self):
        g = game(dice=[1])
        act(g, type="roll")
        pos, _ = g["q"]
        n = len(g["decks"][pos])
        act(g, type="answer", answer="答案")
        self.assertEqual(g["P"][0]["score"], 2)             # 未使用提示答對 +2
        self.assertEqual(len(g["decks"][pos]), n)           # 取出時已 -1,答對不放回,所以數量不變

    def test_stale_version_and_wrong_phase(self):
        g = game()
        with self.assertRaises(engine.RuleError) as c:
            engine.apply_action(g, {"type": "roll", "ver": 99})
        self.assertEqual(c.exception.status, 409)
        with self.assertRaises(engine.RuleError):
            act(g, type="answer", answer="x")

    def test_hint_without_field(self):
        g = game(dice=[1])
        g["decks"][1] = [{"text": "無提示題", "answers": ["xyz"]}]   # 沒有 hint 欄位也不能崩潰,改給「幾個字」
        act(g, type="roll")
        act(g, type="hint")
        self.assertIn("3 個字", g["hint"])

    def test_hint_scores_one_and_only_once_per_question(self):
        g = game(dice=[1])
        act(g, type="roll")
        act(g, type="hint")
        self.assertEqual(g["hint"], "提示")
        with self.assertRaises(engine.RuleError):
            act(g, type="hint")                              # 每題只能用一次
        act(g, type="answer", answer="答案")
        self.assertEqual(g["P"][0]["score"], 1)              # 用了提示答對只得 1 分
        self.assertFalse(g["hint_used"])                     # 下一題會重置

    def test_every_question_has_its_own_hint(self):
        g = game(dice=[1, 1, 1, 1])
        act(g, type="roll"); act(g, type="hint"); act(g, type="answer", answer="錯")     # 甲:用提示後答錯
        act(g, type="roll"); act(g, type="answer", answer="答案")                        # 乙:這題沒用提示 → +2
        self.assertEqual(g["P"][1]["score"], 2)
        self.assertNotIn("hints", g["P"][0])                 # 不再有「提示卡數量」

    def test_empty_tile_refills_instead_of_doing_nothing(self):
        g = game(dice=[1])
        g["decks"][1] = []                                   # 這格題目被拿光
        ev = act(g, type="roll")
        self.assertEqual(g["phase"], "answer")               # 仍然會出題(從別格補),不會沒反應
        self.assertTrue(any(e["t"] == "question" for e in ev))
        self.assertTrue(any("補上" in e["msg"] for e in ev))

    def test_timeout_after_30_seconds_counts_as_wrong(self):
        g = game(dice=[1])
        act(g, type="roll")
        self.assertEqual(act(g, type="tick"), [])            # 還沒開始計時、也沒超時:不動作
        act(g, type="ready")
        self.assertAlmostEqual(engine.public_state(g)["qleft"], 30, delta=1)
        g["qdl"] = engine.time.time() - 0.1                  # 模擬 30 秒已過
        ver = g["ver"]
        ev = act(g, type="tick")
        self.assertEqual(g["ver"], ver + 1)
        self.assertTrue(ev[0]["timeout"] and not ev[0]["ok"])
        self.assertEqual(g["P"][0]["score"], 0)              # 不扣分
        self.assertEqual(g["cur"], 1)                        # 換下一位

    def test_answer_is_revealed_on_correct_wrong_and_timeout(self):
        for kind in ("ok", "wrong", "timeout"):
            g = game(dice=[1])
            act(g, type="roll"); act(g, type="ready")
            if kind == "timeout":
                g["qdl"] = engine.time.time() - 5
            ev = act(g, type="answer", answer="答案" if kind == "ok" else "亂答")
            a = [e for e in ev if e["t"] == "answer"][0]
            self.assertEqual(a["answer"], "答案", kind)
            self.assertIn("答案", a["msg"], kind)

    def test_late_answer_is_rejected(self):
        g = game(dice=[1])
        act(g, type="roll"); act(g, type="ready")
        g["qdl"] = engine.time.time() - 5
        ev = act(g, type="answer", answer="答案")            # 就算答對,超過時間也算時間到
        self.assertTrue(ev[0]["timeout"])
        self.assertEqual(g["P"][0]["score"], 0)

    def test_back_across_start_does_not_give_lap_bonus_twice(self):
        g = game(dice=[3])
        p = g["P"][0]
        p["pos"], p["laps"], p["score"] = 2, 1, 5            # 已經領過這圈的 +5
        g["fa"] = [("後退 3 格", "back", 3)]
        g["dice"] = [6]                                      # 2 -> 8 命運格:後退 3 格 → 5,不越過起點
        act(g, type="roll")
        self.assertEqual((p["pos"], p["owe"]), (5, 0))
        g = game()
        p = g["P"][0]
        p["pos"], p["laps"], p["score"] = 2, 1, 5
        g["fa"] = [("後退 3 格", "back", 3)]
        g["dice"] = [6]
        p["pos"] = 2
        # 直接模擬後退越過起點:2 -> 後退 3 格 -> 33
        ev = []
        engine._card(g, ev, "fate")
        self.assertEqual((p["pos"], p["owe"]), (33, 1))
        self.assertEqual(p["score"], 5)                      # 後退本身不加分
        g["phase"], g["rolls"], g["cur"] = "roll", 1, 0
        g["dice"] = [2]                                      # 33 -> 1:重新通過起點
        act(g, type="roll")
        self.assertEqual(p["score"], 5)                      # 不再 +5
        self.assertEqual((p["owe"], p["laps"]), (0, 1))
        g["phase"], g["rolls"], g["cur"] = "roll", 1, 0
        p["pos"], g["dice"] = 33, [2]                        # 之後真正再繞一圈,照常 +5
        act(g, type="roll")
        self.assertEqual(p["score"], 10)

    def test_back_landing_on_start_gives_no_bonus(self):
        g = game()
        p = g["P"][0]
        p["pos"], p["score"] = 3, 0
        g["fa"] = [("後退 3 格", "back", 3)]
        ev = []
        engine._card(g, ev, "fate")
        self.assertEqual((p["pos"], p["score"], p["owe"]), (0, 0, 0))   # 倒退回到起點:不加 5 分

    def test_back_card_and_pick(self):
        g = game()
        g["P"][0]["pos"] = 2
        g["fa"] = [("後退 3 格", "back", 3)]
        g["dice"] = [6]                                     # 2 -> 8 命運格
        act(g, type="roll")
        self.assertEqual(g["P"][0]["pos"], 5)
        g = game()
        g["P"][0]["pos"] = 2
        g["ch"] = [("妨礙", "block", 1)]
        g["dice"] = [2]                                     # 2 -> 4 機會格
        act(g, type="roll")
        self.assertEqual(g["phase"], "pick")
        with self.assertRaises(engine.RuleError):
            act(g, type="pick", target=0)                   # 不能指定自己
        act(g, type="pick", target=1)
        self.assertEqual(g["P"][1]["block"], 1)

    def test_end_and_public_state_hides_answers(self):
        g = game(dice=[1])
        act(g, type="roll")
        s = str(engine.public_state(g))
        self.assertNotIn("答案", s)
        act(g, type="end")
        s = engine.public_state(g)
        self.assertTrue(s["over"] and s["winners"])


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.c = app.test_client()

    def new(self, **k):
        body = {"names": ["甲", "乙"], "mode": "questions", "test": True, "dice": [1, 1], "seed": 1}
        body.update(k)
        return self.c.post("/api/new", json=body)

    def test_page_and_static(self):
        self.assertEqual(self.c.get("/").status_code, 200)
        for f in ("js/main.js", "js/api.js", "js/cam.js", "js/ui.js", "js/fx.js", "js/tense.js", "js/audio.js", "js/scene3d.js", "css/style.css"):
            self.assertEqual(self.c.get("/static/" + f).status_code, 200, f)

    def test_flow(self):
        r = self.new()
        self.assertEqual(r.status_code, 200)
        j = r.get_json()
        r = self.c.post("/api/action", json={"gid": j["gid"], "ver": j["state"]["ver"], "type": "roll"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.get_json()["state"]["phase"], "answer")
        self.assertIsNotNone(r.get_json()["state"]["question"])

    def test_errors(self):
        self.assertEqual(self.new(names=[]).status_code, 400)
        self.assertEqual(self.new(names=list("abcde")).status_code, 400)
        self.assertEqual(self.new(dice=[9]).status_code, 400)
        self.assertEqual(self.new(mode="time", test=False, minutes=5, dice=None).status_code, 400)
        self.assertEqual(self.c.post("/api/action", json={"gid": "nope", "type": "roll"}).status_code, 404)
        j = self.new().get_json()
        r = self.c.post("/api/action", json={"gid": j["gid"], "ver": 99, "type": "roll"})
        self.assertEqual(r.status_code, 409)
        self.assertIn("state", r.get_json())                 # 過時時要回傳最新狀態讓前端同步

    def test_online_room_join_and_turn_lock(self):
        j = self.new(online=True, mode="questions").get_json()
        gid, tok0, ver = j["gid"], j["token"], j["state"]["ver"]
        self.assertEqual(len(gid), 5)
        self.assertEqual(self.c.get(f"/api/room?code={gid}").get_json()["claimed"], [0])
        r = self.c.post("/api/join", json={"gid": gid, "seat": 0})
        self.assertEqual(r.status_code, 409)                              # 已被房主占用
        tok1 = self.c.post("/api/join", json={"gid": gid, "seat": 1}).get_json()["token"]
        go = lambda tok, **k: self.c.post("/api/action", json={"gid": gid, "token": tok, **k})   # noqa: E731
        self.assertEqual(go(tok1, ver=ver, type="roll").status_code, 403)  # 還沒輪到第 2 組
        self.assertEqual(go(None, ver=ver, type="roll").status_code, 403)  # 沒有 token
        self.assertEqual(go(tok0, ver=ver, type="roll").status_code, 200)
        p = self.c.get(f"/api/poll?gid={gid}&since={ver}").get_json()      # 另一台裝置輪詢:拿到事件可補播動畫
        self.assertTrue(any(e["t"] == "roll" for e in p["events"]))
        self.assertEqual(p["state"]["claimed"], [0, 1])
        self.assertEqual(self.c.get(f"/api/poll?gid={gid}&since={p['state']['ver']}").get_json()["events"], [])

    def test_poll_enforces_timeout(self):
        from app import GAMES
        j = self.new(online=True, mode="questions").get_json()
        gid, tok = j["gid"], j["token"]
        self.c.post("/api/action", json={"gid": gid, "token": tok, "ver": j["state"]["ver"], "type": "roll"})
        g = GAMES[gid]
        self.c.post("/api/action", json={"gid": gid, "token": tok, "ver": g["ver"], "type": "ready"})
        g["qdl"] = engine.time.time() - 1                                  # 30 秒過了,沒人操作
        p = self.c.get(f"/api/poll?gid={gid}&since={g['ver']}").get_json()
        self.assertTrue(any(e["t"] == "answer" and e.get("timeout") for e in p["events"]))
        self.assertEqual(p["state"]["cur"], 1)

    def test_dice_ignored_without_test_flag(self):
        j = self.c.post("/api/new", json={"names": ["甲"], "mode": "questions", "dice": [1]}).get_json()
        self.assertEqual(j["state"]["phase"], "roll")


if __name__ == "__main__":
    unittest.main()
