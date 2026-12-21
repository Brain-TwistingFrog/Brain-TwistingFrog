"""3D 流程測試(以「假的 Three.js」取代 CDN):驗證 scene3d/fx/cam 的程式流程(無未定義變數、事件順序、
動畫結束後解除鎖定、可完成一局),但**不會**驗證真正的 WebGL 畫面或 Three.js API 用法。需先啟動伺服器。"""
import re, sys, pathlib
from playwright.sync_api import sync_playwright
JS = pathlib.Path(__file__).resolve().parent.parent / "static" / "js"
names = sorted({n for f in JS.glob("*.js") for n in re.findall(r"THREE\.([A-Za-z0-9_]+)", f.read_text(encoding="utf-8"))})
MOCK = """const H={get(t,k){if(k===Symbol.toPrimitive)return()=>0;if(k==='then')return undefined;if(!(k in t))t[k]=mk();return t[k]},set(t,k,v){t[k]=v;return true},apply(){return mk()},construct(){return mk()}};
function mk(){return new Proxy(function(){},H)}
""" + "\n".join(f"export const {n}=mk();" for n in names)
URL = "http://127.0.0.1:5000/?dice=3,3,6,6&seed=1"
with sync_playwright() as p:
    b = p.chromium.launch(); fails = []
    for name, (w, h) in {"桌面1280x720": (1280, 720), "手機390x844": (390, 844)}.items():
        pg = b.new_page(viewport={"width": w, "height": h}); errs = []
        pg.route("**://cdn.jsdelivr.net/**", lambda r: r.fulfill(body=MOCK, content_type="text/javascript"))
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
        pg.goto(URL); pg.select_option("#np", "2"); pg.select_option("#md", "questions"); pg.click("#go")
        pg.wait_for_selector("#stage.three", timeout=10000)
        pg.wait_for_selector("[data-a=roll]:not([disabled])", timeout=10000)
        pg.click("#sk")                                   # 跳過開場
        pg.click("[data-a=roll]")
        pg.wait_for_selector("#an:not([disabled])", timeout=30000)      # 動畫播完後才開放作答
        assert "輸入答案" in pg.inner_html("#ph")
        pg.fill("#an", "亂答"); pg.press("#an", "Enter")
        pg.wait_for_selector("[data-a=roll]:not([disabled])", timeout=30000)
        assert pg.locator(".pr.on").inner_text().startswith("2"), "答錯後應輪到第 2 組"
        pg.click("[data-a=roll]"); pg.click("#sk")                       # 跳過動畫也要正常收尾
        pg.wait_for_selector("#an:not([disabled]), [data-a=roll]:not([disabled])", timeout=30000)
        if pg.locator("#an").count():                                     # 第二位玩家若踩到題目格,先答錯收尾
            pg.fill("#an", "亂答"); pg.press("#an", "Enter"); pg.wait_for_selector("[data-a=roll]:not([disabled])", timeout=30000)
        for sel in ("#vw", "#au", "#au", "#lp", "#lp"): pg.click(sel)
        pg.click("[data-a=end]")
        pg.wait_for_selector("[data-a=restart]", timeout=30000); pg.click("[data-a=restart]"); assert pg.is_visible("#go")
        if errs: fails.append((name, errs[:3]))
        print(name, "完成" if not errs else f"有錯誤:{errs[:3]}")
    b.close(); sys.exit(1 if fails else 0)
