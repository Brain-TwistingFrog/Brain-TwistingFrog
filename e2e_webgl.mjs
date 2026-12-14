// 真實 WebGL 流程測試(Node + puppeteer-core)。需先 `python app.py`,並在任一資料夾 npm i three@0.160.0 puppeteer-core @sparticuz/chromium,
// 並把下面 /tmp/three 路徑改成該資料夾。涵蓋:Enter 擲骰、提示、30 秒倒數特效、時間到、連線加入/同步/防偷操作。
// 注意:軟體模擬 GPU 同時開兩個 3D 分頁會當機,所以朋友那頁用平面棋盤模式(也順便測到 3D 載入失敗的退回路徑)。
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const THREE = fs.readFileSync('/tmp/three/node_modules/three/build/three.module.js', 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: await chromium.executablePath(), headless: 'shell' });
const errs = [];
async function page(w = 1280, h = 800, flat = false) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.setRequestInterception(true);
  p.on('request', r => r.url().includes('cdn.jsdelivr.net') ? (flat ? r.abort() : r.respond({ status: 200, contentType: 'text/javascript', body: THREE })) : r.continue());
  return p;
}
const txt = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => null);
const state = p => p.evaluate(() => ({ ph: document.getElementById('ph').innerText.slice(0, 60), qt: document.getElementById('qt').hidden ? null : document.getElementById('qt-n').textContent, st: document.getElementById('stage').className, err: document.getElementById('err').textContent, sc: [...document.querySelectorAll('.sc')].map(e => e.textContent) }));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

if (!process.env.SKIP_A) {
// ── A. 單機:Enter 擲骰、提示、空白答案、30 秒倒數特效、時間到
const p = await page();
await p.goto('http://127.0.0.1:5000/?dice=3,3,6,6&seed=1');
await p.waitForSelector('#go'); await p.select('#np', '2'); await p.select('#md', 'questions'); await p.click('#go');
await p.waitForSelector('#stage.three'); await p.waitForSelector('[data-a=roll]:not([disabled])'); await p.click('#sk'); await sleep(800);
await p.keyboard.press('Enter');                                   // 1) 直接按 Enter 擲骰
await p.waitForSelector('#an:not([disabled])', { timeout: 30000 });
ok(true, 'Enter 擲骰後出現題目與輸入框');
await sleep(600);
let s = await state(p); ok(s.qt !== null && +s.qt >= 28, `倒數從 30 開始(目前 ${s.qt})`);
await p.keyboard.press('Enter');                                   // 2) 空白 Enter 不應送出
await sleep(300); s = await state(p); ok(s.err.includes('請先輸入答案') && s.ph.includes('輸入答案') || (await p.$('#an')) !== null, '空白答案不會被送出');
await p.click('[data-a=hint]'); await sleep(1500);                 // 3) 使用提示
ok((await txt(p, '#ph')).includes('💡') && (await p.$eval('[data-a=hint]', e => e.disabled)), '使用提示後提示鈕反灰(每題一次)');
await p.screenshot({ path: '/tmp/flow_a1_answer.png' });
// 4) 等到剩 ≤8 秒 → 警告;≤4 秒 → 危險
await p.waitForFunction(() => +document.getElementById('qt-n').textContent <= 8, { timeout: 40000 }); await sleep(400);
s = await state(p); ok(s.st.includes('t10'), `剩 ${s.qt} 秒:警告特效(紅暈) 啟動`);
await p.waitForFunction(() => +document.getElementById('qt-n').textContent <= 4, { timeout: 10000 }); await sleep(300);
s = await state(p); ok(s.st.includes('t5'), `剩 ${s.qt} 秒:危險特效(強紅暈+震動) 啟動`);
await p.screenshot({ path: '/tmp/flow_a2_tense.png' });
// 5) 時間到 → 自動判定、輪到下一位、不扣分
await p.waitForFunction(() => /時間到/.test(document.getElementById('lg').innerText), { timeout: 20000 });
await sleep(300); await p.screenshot({ path: '/tmp/flow_a3_timeout.png' });
await p.waitForSelector('[data-a=roll]:not([disabled])', { timeout: 20000 }); s = await state(p);
ok(/輪到\s*玩家2/.test(s.ph) && s.sc.every(x => x.startsWith('0')), '時間到後輪到玩家2,雙方仍是 0 分(不扣分)');
ok(await p.evaluate(() => document.getElementById('qt').hidden), '倒數條與特效已收起');
await p.close();
}

// ── B. 連線:房主開房、朋友用代碼加入、輪流操作與同步
const host = await page(1100, 760), guest = await page(1100, 760, true);
await host.goto('http://127.0.0.1:5000/?dice=1,1,1,1&seed=2');
await host.waitForSelector('#go'); await host.select('#ol', '1'); await host.select('#np', '2'); await host.select('#md', 'questions'); await host.click('#go');
await host.waitForSelector('#rm .code'); const code = await txt(host, '#rm .code'); ok(/^[A-Z2-9]{5}$/.test(code), `房主取得房間代碼 ${code}`);
await guest.goto('http://127.0.0.1:5000/?room=' + code);
await guest.waitForSelector('#seats button:not([disabled])'); const seatBtns = await guest.$$eval('#seats button', bs => bs.map(x => [x.textContent, x.disabled]));
ok(seatBtns[0][1] && !seatBtns[1][1], `加入畫面:第1組已被房主占用,第2組可選 ${JSON.stringify(seatBtns)}`);
await guest.click('#seats button:not([disabled])'); await guest.waitForSelector('#veil[hidden]'); await sleep(1500);
let gs = await state(guest); ok(/等待\s*玩家1/.test(gs.ph) && !gs.ph.includes('擲骰子') || (await guest.$('[data-a=roll][disabled]')) !== null, '朋友(第2組)在輪到房主時,擲骰鈕被鎖住並顯示等待');
await host.waitForSelector('[data-a=roll]:not([disabled])'); await host.click('#sk'); await sleep(500);
await host.keyboard.press('Enter');
await host.waitForSelector('#an:not([disabled])', { timeout: 30000 });
await guest.waitForFunction(() => document.getElementById('ph').innerText.includes('📝'), { timeout: 15000 });
ok(true, '房主擲骰後,朋友的畫面自動同步看到同一題');
ok(!(await guest.$('#an')), '朋友(非作答者)看不到答案輸入框');
await sleep(800);
const q1 = await txt(host, '#qt-n'), q2 = await txt(guest, '#qt-n'); ok(q1 && q2 && Math.abs(q1 - q2) <= 2, `兩邊倒數同步(房主 ${q1}、朋友 ${q2})`);
await host.type('#an', '亂答'); await host.keyboard.press('Enter');
await guest.waitForSelector('[data-a=roll]:not([disabled])', { timeout: 30000 });
ok(true, '房主答錯後,輪到朋友,朋友的擲骰鈕解鎖');
await guest.screenshot({ path: '/tmp/flow_b_guest.png' });
// 非回合者不能偷操作(直接打 API)
const r = await host.evaluate(async () => { const j = JSON.parse(sessionStorage.getItem('bf_room')); const st = await (await fetch(`/api/poll?gid=${j.gid}&since=-1`)).json(); const x = await fetch('/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gid: j.gid, ver: st.state.ver, type: 'roll', token: j.tokens[0] }) }); return x.status; });
ok(r === 403, `房主在輪到朋友時打 API 擲骰 → ${r}(預期 403)`);
await sleep(300);
console.log('errors:', errs.length ? errs.slice(0, 6) : 'none');
await b.close();
