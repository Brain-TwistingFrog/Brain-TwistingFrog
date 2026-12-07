# 🐸 腦筋急轉蛙

奶蛙大富翁 + 腦筋急轉彎的 3D 網頁遊戲。後端 Flask(JSON API),前端 HTML / CSS / JavaScript + Three.js(程序化建模,不使用任何付費 AI API)。

## 專案結構

```
brain-frog/
├─ app.py            Flask 主程式(物件名 app)
├─ engine.py         規則引擎(純 Python,不依賴 Flask)
├─ questions.py      題庫載入(data/questions.json 優先,否則用內建範例題)
├─ requirements.txt  Flask、gunicorn
├─ render.yaml       Render 部署設定
├─ templates/index.html
├─ static/css/style.css
├─ static/js/        main.js ui.js api.js scene3d.js fx.js cam.js
├─ data/             questions.json(自行放入,可選)
└─ tests/            test_basic.py(單元)、e2e_3d_mock.py(瀏覽器流程)
```

## 在 Windows 本機執行(Chrome)

```bat
cd brain-frog
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

然後用 Chrome 開 http://127.0.0.1:5000 。
Three.js 由 cdn.jsdelivr.net 載入,**第一次需要連網**。若 3D 無法載入,畫面會自動退回平面棋盤。
(gunicorn 只在 Linux / Render 使用,Windows 本機用 `python app.py` 即可。)

## 部署到 Render

1. 把整個資料夾推到 GitHub。
2. Render → New → Web Service,選該 repo,Render 會讀取 `render.yaml`。
   手動設定時:Build Command `pip install -r requirements.txt`,
   Start Command `gunicorn app:app --workers 1 --threads 8 --bind 0.0.0.0:$PORT`。
3. **一定要 `--workers 1`**:遊戲狀態存在程式記憶體中,多個 worker 會互相看不到對方的遊戲。
   服務重啟或休眠後進行中的遊戲會消失,畫面會提示重新開局。

## 自訂題庫

把原本的題目放進 `data/questions.json`(至少 10 題,否則會退回內建題庫):

```json
[{"text": "什麼東西越洗越髒？", "answers": ["水"], "hint": "每天都在用"}]
```

判定規則:去空白、轉小寫後完全相同,或答案 ≥ 2 個字且被玩家答案包含,即答對。

## 測試

```bash
python -m unittest discover -s tests -v          # 引擎 + API
python app.py &                                  # 先啟動伺服器
python tests/e2e_3d_mock.py                      # 瀏覽器流程(需 playwright + chromium)
```

網址加 `?dice=3,3,6,6&seed=1` 可固定骰子與亂數(測試用,正式遊玩不要帶)。

## 已知限制

見 PROGRESS.md 的「未完成項目」。
