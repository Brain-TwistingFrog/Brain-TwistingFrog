// 作答倒數:30 秒計時條 + 越接近 0 越緊張的視覺(紅色暈邊脈動、畫面微震、數字放大)與音效(滴答、心跳、時間到蜂鳴)
// 音效全部用 Web Audio 即時合成,不需要任何音檔;瀏覽器規定要先有點擊或按鍵才會發聲,所以第一次操作後才會有聲音。
const $ = id => document.getElementById(id);
let ctx = null, muted = false, lastSec = null;
try { muted = localStorage.getItem('bf_mute') === '1'; } catch { /* 忽略 */ }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, ac, { passive: true });

function tone(f, dur = .1, type = 'square', vol = .06, delay = 0, to = 0) {
  const c = muted ? null : ac(); if (!c) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
}
export const sfx = {
  tick: (s) => tone(700 + (10 - s) * 70, .07, 'square', .05),                         // 滴答:越接近 0 音越高
  beat: (s) => { const v = s <= 3 ? .35 : .22; tone(70, .16, 'sine', v); tone(55, .2, 'sine', v, .17); },   // 咚咚心跳
  buzz: () => { tone(160, .6, 'sawtooth', .12, 0, 90); tone(120, .6, 'square', .08, 0, 70); },              // 時間到
  start: () => { tone(660, .08, 'triangle', .06); tone(990, .12, 'triangle', .06, .09); },                  // 開始倒數
  ok: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'triangle', .07, i * .08)),
  bad: () => { tone(220, .18, 'sawtooth', .08); tone(165, .3, 'sawtooth', .08, .16); },
  roll: () => tone(300, .12, 'square', .04, 0, 600),
};
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; try { localStorage.setItem('bf_mute', muted ? '1' : '0'); } catch { /* 忽略 */ } return muted; }

export function hide() {
  const q = $('qt'), st = $('stage'); lastSec = null;
  if (q) q.hidden = true;
  if (st) st.classList.remove('t10', 't5');
}
// left: 剩餘秒數(可為小數);who: 作答者名稱;mine: 是不是我在作答(別人作答時顯示「某某作答中」)
export function update(left, total, who, mine) {
  const q = $('qt'), st = $('stage'); if (!q) return;
  const L = Math.max(0, left), sec = Math.ceil(L);
  q.hidden = false;
  $('qt-n').textContent = sec;
  $('qt-w').textContent = mine ? '你的思考時間' : `${who} 作答中`;
  $('qt-b').style.transform = `scaleX(${Math.min(1, L / total)})`;
  const warn = sec <= 10 && L > 0, danger = sec <= 5 && L > 0;
  q.classList.toggle('warn', warn); q.classList.toggle('danger', danger);
  st.classList.toggle('t10', warn); st.classList.toggle('t5', danger);
  st.style.setProperty('--beat', danger ? '.5s' : '1s');
  if (sec !== lastSec) {                       // 每換一秒響一次
    if (lastSec === null && sec >= total - 1) sfx.start();
    else if (warn) { sfx.tick(sec); if (danger) sfx.beat(sec); }
    lastSec = sec;
  }
}
