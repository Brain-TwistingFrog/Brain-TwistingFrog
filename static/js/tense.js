// 作答倒數:30 秒計時條 + 越接近 0 越緊張的視覺(紅色暈邊脈動、畫面微震、數字放大)與音效(滴答、心跳)。
// 音效引擎在 audio.js;作答中背景音樂變小聲,最後 10 秒完全安靜,只剩滴答與心跳。
const $ = id => document.getElementById(id);
import { sfx, setMood, tension } from './audio.js';
export { sfx };
let lastSec = null;

export function hide() {
  const q = $('qt'), st = $('stage'); lastSec = null; setMood('calm'); tension(null); const cn = $('cnt'); if (cn) cn.className = '';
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
  setMood(warn ? 'off' : 'quiet'); tension(warn ? 1 - L / 10 : null);
  q.classList.toggle('warn', warn); q.classList.toggle('danger', danger);
  st.classList.toggle('t10', warn); st.classList.toggle('t5', danger);
  st.style.setProperty('--beat', danger ? '.5s' : '1s');
  if (sec !== lastSec) {                       // 每換一秒響一次
    if (lastSec === null && sec >= total - 1) sfx.start();
    else if (warn) { sfx.tick(sec); if (danger) { sfx.count(sec); const cn = $('cnt'); cn.textContent = sec; cn.className = ''; void cn.offsetWidth; cn.className = 'pop'; } }
    lastSec = sec;
  }
}
