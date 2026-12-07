"""引擎與 API 測試(只用標準庫 unittest):在專案根目錄執行  python -m unittest discover -s tests -v"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import engine  # noqa: E402
from app import app  # noqa: E402

QS = [{"text": f"題{i}", "answers": ["答案"], "hint": ""} for i in range(40)]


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
        self.assertEqual(g["P"][0]["score"], 1)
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
        g["decks"][1] = [{"text": "無提示題", "answers": ["x"]}]   # 沒有 hint 欄位也不能崩潰
        act(g, type="roll")
        act(g, type="hint")
        self.assertIn("沒有提示", g["hint"])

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
        for f in ("js/main.js", "js/api.js", "js/cam.js", "js/ui.js", "js/fx.js", "js/scene3d.js", "css/style.css"):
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

    def test_dice_ignored_without_test_flag(self):
        j = self.c.post("/api/new", json={"names": ["甲"], "mode": "questions", "dice": [1]}).get_json()
        self.assertEqual(j["state"]["phase"], "roll")


if __name__ == "__main__":
    unittest.main()
