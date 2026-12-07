// 流程控制:開局、送出動作、同步權威狀態;3D 模組載入失敗時自動退回平面棋盤
import * as api from './api.js';
import { renderBoard, renderSide, renderTimer, renderLog, showError, setupDialog, closeSetup, pops } from './ui.js';
let S = null, busy = false, t0 = 0, logs = [], mid = {}, W = null, D = null, CAM = null;
const stage = document.getElementById('stage'), $ = id => document.getElementById(id);
const qs = new URLSearchParams(location.search);   // 測試用:?dice=3,4&seed=1 (正式遊玩不帶參數)

async function load3d() {
  try { const m = await import('./scene3d.js'); W = m.init(stage); stage.classList.add('three'); }
  catch (e) { console.warn('3D 無法啟用,改用平面棋盤:', e); W = null; return; }
  try { D = (await import('./fx.js')).createDirector(W); } catch (e) { console.warn('動畫模組無法載入:', e); }
  try { CAM = (await import('./cam.js')).attachCamera(W, D); } catch (e) { console.warn('運鏡模組無法載入:', e); }
  $('bar').hidden = false;
}
function draw() {
  if (!S) return;
  if (W) W.sync(S); else renderBoard(S, mid);
  renderSide(S, busy); renderLog(logs);
  if (W) W.busy = busy;
}
function summarize(events) {
  for (const e of events) {
    logs.unshift(e.msg); logs = logs.slice(0, 12);
    if (e.t === 'roll') mid = { dice: e.d };
    else if (e.t === 'card') mid = { ...mid, card: { kind: e.kind, text: e.text }, result: null };
    else if (e.t === 'question') mid = { ...mid, card: { kind: 'question', text: e.text }, result: null };
    else if (e.t === 'answer') mid = { ...mid, result: { ok: e.ok, msg: e.ok ? '✅ 回答正確' : '❌ 回答錯誤' } };
  }
}
async function act(body) {
  if (busy || !S) return; busy = true; if (W) W.busy = true; renderSide(S, true);
  let ok, j, pend = [];
  try { [ok, j] = await api.action({ ...body, ver: S.ver }); }
  catch (e) { ok = false; j = { error: '連線失敗，請稍後再試' }; }   // 網路錯誤時一定要解除鎖定
  if (ok) { showError(''); summarize(j.events); renderLog(logs); if (D) { try { pend = await D.play(j.events, j.state); } catch (e) { console.error('演出錯誤,直接套用最新狀態', e); } } }
  else showError(j.error || '操作失敗');
  if (j && j.state) { S = j.state; t0 = Date.now(); }
  busy = false; draw(); pops(pend);
}
async function start(cfg) {
  const body = { ...cfg }; if (qs.get('dice')) { body.dice = qs.get('dice').split(',').map(Number); body.test = true; } if (qs.get('seed')) body.seed = +qs.get('seed');
  if (qs.get('minutes')) { body.minutes = +qs.get('minutes'); body.test = true; }
  const [ok, j] = await api.newGame(body);
  if (!ok) { showError(j.error); return; }
  S = j.state; t0 = Date.now(); logs = []; mid = {}; summarize(j.events); closeSetup(); showError(''); draw(); CAM?.opening();
}
$('ph').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'restart') { S = null; setupDialog(start); }
  else if (a === 'answer') act({ type: 'answer', answer: $('an').value });
  else if (a === 'pick') act({ type: 'pick', target: +b.dataset.t });
  else act({ type: a });
});
$('ph').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'an' && !e.isComposing) act({ type: 'answer', answer: e.target.value }); });
$('vw').onclick = () => { if (!W) return; W.setView(!W.top); $('vw').textContent = W.top ? '斜視' : '頂視'; };
$('au').onclick = () => { if (!W) return; W.auto = !W.auto; $('au').textContent = '自動運鏡：' + (W.auto ? '開' : '關'); if (!W.auto) W.home(); };
$('sk').onclick = () => { D?.skip(); CAM?.skipOpening(); };
$('lp').onclick = () => { if (CAM) $('lp').textContent = '省電模式：' + (CAM.toggleLow() ? '開' : '關'); };
setInterval(() => { if (S && S.mode === 'time' && !S.over) renderTimer({ ...S, left: Math.max(0, S.left - Math.floor((Date.now() - t0) / 1000)) }); }, 1000);
await Promise.race([load3d(), new Promise(r => setTimeout(r, 8000))]);
setupDialog(start);
