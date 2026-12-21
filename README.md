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
├─ static/js/        main.js ui.js api.js scene3d.js fx.js cam.js tense.js(30 秒倒數特效與音效)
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

## 遊戲規則(V6 更新)

- 答對:**未使用提示 +2 分,使用提示 +1 分**。每題都有一次提示(不再有「提示卡」數量限制)。
- 每題 **30 秒**;卡牌演出結束才開始計時。最後 10 秒紅色暈邊脈動、最後 5 秒加上畫面震動、數字放大、滴答與心跳音效;時間到視同答錯(不扣分、題目放回該格)。
- 倒退(命運卡)越過起點後,重新通過起點**不重複加 5 分**;倒退剛好停在起點也不加分。
- 擲骰階段按 **Enter** 直接擲骰;作答時 Enter 送出答案(空白不送出)。
- 每局從題庫隨機抽題(時間制 75 題、題庫抽完制 40 題),某格題目用完時自動從別格補一張,不會再「走到題目卻沒反應」。

## 音效與特效(V7)

- 全部音效用 Web Audio 即時合成,沒有任何音檔。第一次點擊或按鍵後才會出聲(瀏覽器規定)。工具列有「音效」「音樂」兩個獨立開關,設定會記住。
- 音效:擲骰滾動與落地、逐格跳躍(音階一格一格升高)、水花、卡牌飛行與翻面、機會(明亮)/命運(低沉)、得分金幣、扣分、繞圈號角、提示、被禁止抽題、輪到你的提示音、答對/答錯/時間到、勝利號角與煙火爆炸聲、按鈕點擊。
- 音樂:荷塘流水聲、偶爾遠處蛙鳴、五聲音階隨機旋律。作答時變小聲,倒數最後 10 秒完全安靜,只剩滴答與心跳,結算時安靜讓勝利音效更突出。
- 特效:得分在青蛙頭上飄出 +2 / +5、答對綠色閃光、答錯紅色閃光加震動、骰子落地震動、繞圈橫幅加彩帶、結算煙火、優勝青蛙跳舞。
- 效能:解析度上限 1.75 倍;連續 15 秒平均 FPS 低於 26 會自動切換省電模式(網址加 `?autoq=0` 可關閉)。

## 震撼模式(V8)

- 右上角「⛶ 全螢幕」或按 **F** 鍵進入全螢幕(iPhone 不支援全螢幕 API,不會顯示按鈕)。
- 全螢幕影片式大字:答對(綠)、答錯(紅+震動+故障特效)、時間到(紅閃+碎玻璃聲)、繞圈(金)、機會/命運、優勝(金,3.6 秒),都有放射光芒、衝擊波、整個畫面震動。彩帶與煙火畫在整個視窗。
- 倒數最後 10 秒:紅色暈邊鋪滿全螢幕、低頻嗡鳴越拉越高;最後 5 秒:螢幕中央出現巨大倒數數字,每秒一次越來越重的悶響。
- 聲音:加入殘響(空間感)、重擊、上升音、定音鼓滾奏、銅鈸、銅管和弦、閃爍高音;音樂多了鼓組與琶音。

## 連線玩(每人一台裝置)

開局視窗選「連線玩」→ 取得 5 碼房間代碼與邀請連結 → 朋友開連結或按「加入朋友的房間」輸入代碼、選組別。
只有輪到的那組能操作,其他人即時看到同一局的動畫與倒數。沒人加入的組別由房主代操作;房主可隨時「結束並結算」。
同一個 Wi-Fi 自己架:`set HOST=0.0.0.0` 後 `python app.py`,朋友連 `http://你的電腦IP:5000`。部署在 Render 時直接用網址即可。

## 自訂題庫

內建約 94 題、7 種類型。要換成自己的題庫,放進 `data/questions.json`(至少 10 題,否則退回內建題庫;`cat` 類型與 `hint` 可省略):

```json
[{"cat": "文字遊戲", "text": "什麼東西越洗越髒？", "answers": ["水"], "hint": "每天都在用"}]
```

判定規則:去空白、轉小寫後完全相同,或答案 ≥ 2 個字且被玩家答案包含,即答對。

## 測試

```bash
python -m unittest discover -s tests -v          # 引擎 + API
python app.py &                                  # 先啟動伺服器
python tests/e2e_3d_mock.py                      # 瀏覽器流程(假 Three.js,需 playwright + chromium)
# 真實 WebGL 版:見 tests/e2e_webgl.mjs 開頭說明
```

網址加 `?dice=3,3,6,6&seed=1` 可固定骰子與亂數(測試用,正式遊玩不要帶)。

## 已知限制

見 PROGRESS.md 的「未完成項目」。
