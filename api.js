// JSON API 封裝:回傳 [ok, json]。網路中斷時 fetch 會丟例外,由呼叫端(main.js)處理。
// 連線玩:房間代碼就是 gid,每個座位一把 token(存在 sessionStorage,重新整理網頁可以回到原本的座位)。
let gid = null;
const tokens = {};     // seat -> token
const KEY = 'bf_room';
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ gid, tokens })); } catch { /* 無痕模式等情況:不存也能玩 */ } };

async function send(url, opt) {
  const r = await fetch(url, opt);
  let j; try { j = await r.json(); } catch { j = { error: '伺服器回應格式錯誤' }; }
  return [r.ok, j];
}
const post = (url, body) => send(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export async function newGame(body) {
  const [ok, j] = await post('/api/new', body);
  if (ok) { gid = j.gid; Object.keys(tokens).forEach(k => delete tokens[k]); if (j.token) tokens[j.seat] = j.token; save(); }
  return [ok, j];
}
export const roomInfo = code => send('/api/room?code=' + encodeURIComponent(code));
export async function join(code, seat) {
  const [ok, j] = await post('/api/join', { gid: code, seat });
  if (ok) { gid = j.gid; tokens[j.seat] = j.token; save(); }
  return [ok, j];
}
export const action = body => post('/api/action', { ...body, gid });
export const poll = since => send(`/api/poll?gid=${encodeURIComponent(gid)}&since=${since}`);
export const code = () => gid;
export const hasToken = seat => seat in tokens;
export const tokenOf = seat => tokens[seat] ?? null;
export function restore() {      // 重新整理後回到連線房間
  try { const o = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (o && o.gid && Object.keys(o.tokens || {}).length) { gid = o.gid; Object.assign(tokens, o.tokens); return true; } } catch { /* 忽略 */ }
  return false;
}
export function leave() { gid = null; Object.keys(tokens).forEach(k => delete tokens[k]); try { sessionStorage.removeItem(KEY); } catch { /* 忽略 */ } }
