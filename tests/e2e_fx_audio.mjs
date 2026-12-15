// 真實瀏覽器測試:把輸出接到分析器量測「真的有聲音」,並檢查飄字得分。用法同 e2e_webgl.mjs(需先 python app.py)。
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core'; import fs from 'fs';
const THREE = fs.readFileSync('/tmp/three/node_modules/three/build/three.module.js', 'utf8'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const b = await puppeteer.launch({ args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'], executablePath: await chromium.executablePath(), headless: 'shell' });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
// 在輸出端插一個分析器,量測實際有沒有聲音
await p.evaluateOnNewDocument(() => {
  const orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (t, ...a) {
    if (typeof AudioDestinationNode !== 'undefined' && t instanceof AudioDestinationNode) { if (!window.__an) { const an = t.context.createAnalyser(); an.fftSize = 2048; window.__an = an; orig.call(an, t); } return orig.call(this, window.__an, ...a); }
    return orig.call(this, t, ...a);
  };
  window.__peak = () => { const an = window.__an; if (!an) return -1; const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); return d.reduce((m, v) => Math.max(m, Math.abs(v)), 0); };
  window.__maxPeak = (ms) => new Promise(r => { let m = 0; const t0 = performance.now(); const iv = setInterval(() => { m = Math.max(m, window.__peak()); if (performance.now() - t0 > ms) { clearInterval(iv); r(m); } }, 20); });
});
await p.setRequestInterception(true); p.on('request', r => r.url().includes('cdn.jsdelivr.net') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE }) : r.continue());
await p.goto('http://127.0.0.1:5000/?dice=3,3&seed=1&autoq=0'); await p.waitForSelector('#go'); await p.select('#np', '2'); await p.select('#md', 'questions'); await p.click('#go');
await p.waitForSelector('[data-a=roll]:not([disabled])'); await p.click('#sk');
await sleep(3500);
const music = await p.evaluate(() => window.__maxPeak(2500)); ok(music > 0.002, `背景音樂/流水聲有輸出聲音(峰值 ${music.toFixed(4)})`);
await p.keyboard.press('Enter');
const roll = await p.evaluate(() => window.__maxPeak(1800)); ok(roll > music * 1.5 && roll > 0.02, `擲骰/跳格音效明顯大於背景(峰值 ${roll.toFixed(4)})`);
await p.waitForSelector('#an:not([disabled])', { timeout: 30000 }); await sleep(1500);
const quiet = await p.evaluate(() => window.__maxPeak(1200)); ok(quiet < roll, `作答中音樂變小聲(峰值 ${quiet.toFixed(4)})`);
await p.type('#an', '冤家路窄'); await p.keyboard.press('Enter');
await p.waitForSelector('.ft', { timeout: 15000 }); const ft = await p.$eval('.ft', e => e.textContent); await p.screenshot({ path: '/tmp/fx_score.png' });
ok(ft === '+2', `得分飄字「${ft}」出現在青蛙頭上`);
await p.waitForSelector('[data-a=roll]:not([disabled])', { timeout: 20000 });
await p.click('[data-a=end]'); await sleep(2300); await p.screenshot({ path: '/tmp/fx_over.png' });
const win = await p.evaluate(() => window.__maxPeak(800)); ok(win > 0.01, `結算勝利音效(峰值 ${win.toFixed(4)})`);
console.log('errors:', errs.length ? errs.slice(0, 5) : 'none'); await b.close();
