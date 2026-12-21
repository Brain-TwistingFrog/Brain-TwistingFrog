// 流程控制:開局 / 加入房間、送出動作、同步權威狀態、連線輪詢、倒數緊張感;3D 模組載入失敗時自動退回平面棋盤
import * as api from './api.js';
import * as tense from './tense.js';
import { sfx, toggleSfx, toggleMusic, isSfxOn, isMusicOn, startMusic, setMood } from './audio.js';
import { renderBoard, renderSide, renderTimer, renderRoom, renderLog, showError, setupDialog, joinDialog, closeSetup, pops } from './ui.js';
let lastKey = null, S = null, busy = false, t0 = 0, logs = [], mid = {}, W = null, D = null, CAM = null, polling = false, ticking = false;
const stage = document.getElementById('stage'), $ = id => document.getElementById(id);
const qs = new URLSearchParams(location.search);   // 測試用:?dice=3,4&seed=1 (正式遊玩不帶參數);?room=ABCDE 自動開啟加入房間

const setS = s => { S = s; t0 = Date.now(); };
// 連線遊戲:只有持有「目前輪到的那組」token 的裝置能操作;沒人加入的組別由房主(第 1 組)代操作
const mine = () => !S ? false : !S.online ? true : api.hasToken(S.cur) || (api.hasToken(0) && !S.claimed.includes(S.cur));
const isHost = () => !S || !S.online || api.hasToken(0);
const myToken = () => S && S.online ? (api.tokenOf(S.cur) ?? api.tokenOf(0)) : undefined;
const flags = () => ({ busy, mine: mine(), host: isHost() });

async function load3d() {
  try { const m = await import('./scene3d.js'); W = m.init(stage); stage.classList.add('three'); }
  catch (e) { console.warn('3D 無法啟用,改用平面棋盤:', e); W = null; return; }
  try { D = (await import('./fx.js')).createDirector(W); } catch (e) { console.warn('動畫模組無法載入:', e); }
  try { CAM = (await import('./cam.js')).attachCamera(W, D); } catch (e) { console.warn('運鏡模組無法載入:', e); }
  $('bar').hidden = false;
  if (CAM && qs.get('autoq') !== '0') {   // 自動畫質:連續 3 次(每次 5 秒)平均 FPS 過低,就自動切到省電模式
    let acc = 0, n = 0, checks = 0, off = false;
    W.onFrame.push((t, dt) => {
      if (off || W.low || t < 4) return; acc += dt; n++;
      if (acc < 5) return; const fps = n / acc; acc = 0; n = 0; checks++;
      if (fps < 26) { off = true; CAM.toggleLow(); $('lp').textContent = '省電模式：開'; logs.unshift('⚙️ 偵測到畫面較卡，已自動切換成省電模式'); renderLog(logs); } else if (checks >= 3) off = true;
    });
  }
}
function turnCue() {   // 輪到「我」擲骰時叮一聲;遊戲結束時音樂安靜下來讓勝利音效更突出
  if (!S) return;
  if (S.over) { setMood('off'); return; }
  const k = S.cur + ':' + S.phase;
  if (lastKey !== null && k !== lastKey && S.phase === 'roll' && lastKey.split(':')[0] !== String(S.cur) && mine()) sfx.turn();
  lastKey = k;
}
function draw() {
  if (!S) return;
  turnCue();
  if (W) W.sync(S); else renderBoard(S, mid);
  renderSide(S, flags()); renderRoom(S, api.code()); renderLog(logs);
  if (W) W.busy = busy;
}
function summarize(events) {
  for (const e of events) {
    logs.unshift(e.msg); logs = logs.slice(0, 12);
    if (e.t === 'roll') mid = { dice: e.d };
    else if (e.t === 'card') mid = { ...mid, card: { kind: e.kind, text: e.text }, result: null };
    else if (e.t === 'question') mid = { ...mid, card: { kind: 'question', text: e.text }, result: null };
    else if (e.t === 'answer') mid = { ...mid, result: { ok: e.ok, msg: (e.ok ? '✅ 回答正確' : e.timeout ? '⏰ 時間到' : '❌ 回答錯誤') + (e.answer ? `｜正確答案：${e.answer}` : '') } };
  }
}
// 題目卡演出結束、可以作答了,才通知伺服器開始 30 秒倒數(動畫時間不算在思考時間裡)
async function beginAnswer() {
  if (!S || S.phase !== 'answer' || S.qstarted || !mine()) return;
  try { const [ok, j] = await api.action({ type: 'ready', ver: S.ver, token: myToken() }); if (ok) setS(j.state); } catch { /* 失敗時伺服器有備援計時 */ }
}
async function act(body, quiet = false) {
  if (busy || !S) return; busy = true; if (W) W.busy = true; tense.hide(); renderSide(S, flags());
  let ok, j, pend = [];
  try { [ok, j] = await api.action({ ...body, ver: S.ver, token: myToken() }); }
  catch (e) { ok = false; j = { error: '連線失敗，請稍後再試' }; }   // 網路錯誤時一定要解除鎖定
  if (ok) { showError(''); summarize(j.events); renderLog(logs); if (D && j.events.length) { try { pend = await D.play(j.events, j.state); } catch (e) { console.error('演出錯誤,直接套用最新狀態', e); } } }
  else if (!quiet) showError(j.error || '操作失敗');
  if (j && j.state) setS(j.state);
  await beginAnswer();
  busy = false; draw(); pops(pend);
}
function enter(state, events) {   // 開局或加入房間成功後
  lastKey = null; startMusic(); setMood('calm'); setS(state); logs = []; mid = {}; summarize(events || []); closeSetup(); showError(''); draw(); CAM?.opening();
}
async function start(cfg) {
  const body = { ...cfg }; if (qs.get('dice')) { body.dice = qs.get('dice').split(',').map(Number); body.test = true; } if (qs.get('seed')) body.seed = +qs.get('seed');
  if (qs.get('minutes')) { body.minutes = +qs.get('minutes'); body.test = true; }
  const [ok, j] = await api.newGame(body);
  if (!ok) { showError(j.error); return; }
  enter(j.state, j.events);
}
async function doJoin(code, seat) {
  const r = await api.join(code, seat);
  if (r[0]) enter(r[1].state, []);
  return r;
}
const HANDLERS = { start, info: api.roomInfo, join: doJoin };
const submit = () => {
  const el = $('an'); if (!el) return;
  if (!el.value.trim()) { showError('請先輸入答案再送出'); el.focus(); return; }   // 空白答案不送出,避免誤按 Enter 浪費題目
  act({ type: 'answer', answer: el.value });
};

$('ph').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'restart') { S = null; api.leave(); tense.hide(); renderRoom(null); setupDialog(HANDLERS); }
  else if (a === 'answer') submit();
  else if (a === 'pick') act({ type: 'pick', target: +b.dataset.t });
  else act({ type: a });
});
$('rm').addEventListener('click', async e => {
  const b = e.target.closest('[data-a=copy]'); if (!b) return; const url = `${location.origin}/?room=${api.code()}`;
  try { await navigator.clipboard.writeText(url); b.textContent = '已複製 ✓'; } catch { prompt('複製這個連結傳給朋友：', url); }
});
$('ph').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'an' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); submit(); } });
// 全域 Enter:擲骰階段按 Enter 直接擲骰;作答階段按 Enter 把游標放回輸入框(輸入框內的 Enter 由上面處理)
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.repeat || e.isComposing || e.keyCode === 229) return;
  if (!S || busy || S.over || !$('veil').hidden || !mine()) return;
  if (e.target.closest && e.target.closest('#bar')) e.target.blur();   // 剛點過頂視 / 跳過動畫等工具列按鈕:Enter 仍然是擲骰,不要重複觸發那顆按鈕
  else if (['BUTTON', 'SELECT', 'TEXTAREA', 'INPUT'].includes(e.target.tagName)) return;
  if (S.phase === 'roll') { e.preventDefault(); act({ type: 'roll' }); }
  else if (S.phase === 'answer') { e.preventDefault(); $('an')?.focus(); }
});
$('vw').onclick = () => { if (!W) return; W.setView(!W.top); $('vw').textContent = W.top ? '斜視' : '頂視'; };
$('au').onclick = () => { if (!W) return; W.auto = !W.auto; $('au').textContent = '自動運鏡：' + (W.auto ? '開' : '關'); if (!W.auto) W.home(); };
$('sk').onclick = () => { D?.skip(); CAM?.skipOpening(); };
$('lp').onclick = () => { if (CAM) $('lp').textContent = '省電模式：' + (CAM.toggleLow() ? '開' : '關'); };
const toggleFs = () => { const d = document, el = d.documentElement; if (d.fullscreenElement) d.exitFullscreen(); else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); };
if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) $('fsb').hidden = true;   // iPhone 等不支援的裝置不顯示按鈕
$('fsb').onclick = toggleFs;
document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; document.body.classList.toggle('fs', on); $('fsb').textContent = on ? '✕ 結束全螢幕' : '⛶ 全螢幕'; setTimeout(() => dispatchEvent(new Event('resize')), 80); });
document.addEventListener('keydown', e => { if ((e.key === 'f' || e.key === 'F') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && !e.ctrlKey && !e.metaKey) toggleFs(); });
$('sn').onclick = () => { $('sn').textContent = toggleSfx() ? '音效：開' : '音效：關'; };
$('mu').onclick = () => { $('mu').textContent = toggleMusic() ? '音樂：開' : '音樂：關'; };
$('sn').textContent = isSfxOn() ? '音效：開' : '音效：關'; $('mu').textContent = isMusicOn() ? '音樂：開' : '音樂：關';
document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('button:not(:disabled)')) sfx.click(); });

// 連線:每 1.5 秒向伺服器要最新狀態;別人的操作會以事件補播動畫,30 秒時間到也由伺服器判定
async function pollOnce() {
  if (!S || !S.online || busy || polling) return;
  polling = true;
  try {
    const [ok, j] = await api.poll(S.ver);
    if (!ok) { showError(j.error || '同步失敗'); return; }
    if (busy) return;
    const st = j.state;
    if (st.ver === S.ver) {
      const changed = JSON.stringify(st.claimed) !== JSON.stringify(S.claimed);
      setS({ ...S, left: st.left, qleft: st.qleft, qstarted: st.qstarted, claimed: st.claimed, remaining: st.remaining });
      if (changed && document.activeElement?.id !== 'an') draw();
      return;
    }
    busy = true; if (W) W.busy = true; tense.hide(); renderSide(S, flags());
    let pend = []; summarize(j.events); renderLog(logs);
    if (D && j.events.length) { try { pend = await D.play(j.events, st); } catch (e) { console.error('演出錯誤', e); } }
    setS(st); await beginAnswer(); busy = false; draw(); pops(pend);
  } catch { /* 暫時斷線:下一輪再試 */ } finally { polling = false; }
}
setInterval(pollOnce, 1500);

setInterval(() => {   // 全場倒數 + 單題 30 秒倒數(緊張特效)
  if (!S) return;
  if (S.mode === 'time' && !S.over) renderTimer({ ...S, left: Math.max(0, S.left - Math.floor((Date.now() - t0) / 1000)) });
  if (S.phase === 'answer' && !busy && !S.over && S.qstarted && S.qleft != null) {
    const left = S.qleft - (Date.now() - t0) / 1000;
    tense.update(left, S.qtotal, S.players[S.cur].name, mine());
    if (left <= 0 && mine() && !ticking) { ticking = true; act({ type: 'tick' }, true).finally(() => { ticking = false; }); }
  } else tense.hide();
}, 250);

await Promise.race([load3d(), new Promise(r => setTimeout(r, 8000))]);
if (api.restore()) {   // 連線中重新整理網頁:回到原本的房間與座位
  try { const [ok, j] = await api.poll(-1); if (ok) { enter(j.state, []); await beginAnswer(); draw(); } else api.leave(); } catch { api.leave(); }
}
if (!S) { setupDialog(HANDLERS); if (qs.get('room')) joinDialog(HANDLERS, qs.get('room').toUpperCase().slice(0, 5)); }
