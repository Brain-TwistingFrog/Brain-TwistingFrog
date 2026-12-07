// JSON API 封裝:回傳 [ok, json]。網路中斷時 fetch 會丟例外,由呼叫端(main.js)處理。
let gid = null;
async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j; try { j = await r.json(); } catch { j = { error: '伺服器回應格式錯誤' }; }
  return [r.ok, j];
}
export async function newGame(body) {
  const [ok, j] = await post('/api/new', body);
  if (ok) gid = j.gid;
  return [ok, j];
}
export const action = body => post('/api/action', { ...body, gid });
