# PROGRESS

## 本次(整理與修錯)已執行的測試

| 測試 | 指令 | 結果 |
|---|---|---|
| 引擎 + API 單元測試 | `python -m unittest discover -s tests -v` | 12 項全部通過 |
| 瀏覽器流程(假的 Three.js,桌面 1280x720 與手機 390x844) | `python tests/e2e_3d_mock.py` | 兩種尺寸都完成,無 console / page 錯誤 |

## 已修正的錯誤

- scene3d.js:骰子停下時朝向相機的面與點數不符(DICE_UP 已改成各點數轉到 +z 面)
- scene3d.js:陰影相機沒設 near/far 造成裁切;高 DPI 螢幕畫面模糊(加 setPixelRatio)
- scene3d.js:每次同步都新建格子貼圖、換卡面不釋放舊貼圖(記憶體洩漏)→ 改用快取與 dispose
- main.js:網路錯誤時 fetch 丟例外,`busy` 永遠不解除、整個遊戲鎖死;`j` 可能為 undefined
- fx.js:題目表情比對順序錯,「台球」「乒乓」永遠被「球」先命中
- style.css:`#bar[hidden]` 被 `display:flex` 蓋掉,3D 載入前按鈕列就顯示
- engine.py:題目沒有 hint 欄位時使用提示卡會 KeyError
- 專案結構:檔案放進對應資料夾;補上 requirements.txt(含 gunicorn)、README、Render 設定

## 對話中沒有附上、因此重新撰寫的檔案

`app.py`、`questions.py`、`api.js`、`cam.js`、`index.html`、`requirements.txt`。
原始 `brain_frog.py` 與原題庫也沒有附上,所以:
- 內建題庫是 36 題**暫代範例**,請把原題庫放到 `data/questions.json`。
- 規則是依 engine.py 註解與題目說明保留,無法與原程式逐行比對。

## 未驗證 / 未完成項目

- **沒有在真實 WebGL 下測試。** e2e 用假的 Three.js,只驗證程式流程;實際畫面(骰面是否朝正確方向、卡牌飛行位置、彩帶、輪廓線、運鏡)請用 Chrome 親自看過。
- 沒有確認 `three@0.160.0` 的 CDN 網址在你的環境可連線(本環境無法連外)。
- 沒有執行 gunicorn(本環境未安裝、無法安裝),Render 的啟動指令未實測。
- 沒有實際部署到 Render。
- 「答題 30 秒限時」是選配建議,未實作。
- 省電模式只降低解析度、關浮塵與減少彩帶,沒有限制幀率。
- 結束畫面的「彩帶 → 排行榜」目前是彩帶與排行榜同時出現,沒有刻意延後。
