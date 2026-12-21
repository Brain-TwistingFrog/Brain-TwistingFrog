// 畫面繪製:棋盤、玩家列表、操作面板、開局 / 加入房間視窗(只負責顯示,不含規則)
export const COL = ['#d94f4f', '#2f7fd9', '#e0a21a', '#8a4fd9'];
const KT = { start: '🏁起點', question: '🟦題目', chance: '🟩機會', fate: '🟥命運' };
const KICON = { question: '📝', chance: '🟩', fate: '🟥' };
const PS = (() => { const a = []; for (let c = 0; c < 10; c++) a.push([0, c]); for (let r = 1; r < 8; r++) a.push([r, 9]);
  for (let c = 9; c >= 0; c--) a.push([8, c]); for (let r = 7; r > 0; r--) a.push([r, 0]); return a; })();
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = id => document.getElementById(id);

export function renderBoard(S, mid) {
  const tiles = S.kinds.map((k, i) => {
    const here = S.players.map((p, n) => p.pos === i ? `<b style="background:${COL[n]}" title="${esc(p.name)}">${n + 1}</b>` : '').join('');
    const cur = S.players[S.cur].pos === i && !S.over ? ' cur' : '';
    return `<div class="t ${k}${cur}" style="grid-area:${PS[i][0] + 1}/${PS[i][1] + 1}" aria-label="第${i}格 ${KT[k]}"><span>${String(i).padStart(2, '0')}</span><span>${KT[k]}</span><span class="tk">${here}</span></div>`;
  }).join('');
  $('board').innerHTML = tiles + `<div id="mid">${renderMid(S, mid)}</div>`;
}

function renderMid(S, mid) {
  let h = `<div id="dice" aria-label="骰子">${mid.dice ?? '🎲'}</div>`;
  if (S.over) return h + `<div class="card">遊戲結束</div>`;
  if (S.phase === 'answer') h += `<div class="card question">📝 ${esc(S.question)}</div>`;
  else if (mid.card) h += `<div class="card ${mid.card.kind}">${KICON[mid.card.kind] || ''} ${esc(mid.card.text)}</div>`;
  if (mid.result) h += `<div class="card ${mid.result.ok ? 'ok' : 'bad'}">${esc(mid.result.msg)}</div>`;
  return h;
}

// flags: { busy, mine(輪到的是不是我能操作的組), host(房主,可隨時結算) }
export function renderSide(S, f) {
  const cp = S.players[S.cur], d = f.busy || !f.mine ? 'disabled' : '';
  renderTimer(S);
  $('pl').innerHTML = S.players.map((p, i) => {
    const net = S.online ? (S.claimed.includes(i) ? '・📶已加入' : '・⌛等待加入') : '';
    return `<div class="pr ${i === S.cur && !S.over ? 'on' : ''}" id="p${i}" style="--pc:${COL[i]}"><span class="dot" style="background:${COL[i]}">${i + 1}</span><b>${esc(p.name)}</b> <span class="sc">${p.score} 分</span><small>第${p.laps}圈・第${p.pos}格${p.skip ? '・暫停' : ''}${p.extra ? '・下回合擲兩次' : ''}${p.block ? '・被禁止抽題' : ''}${p.owe ? '・倒退過起點(再過起點不加分)' : ''}${net}</small><em>${esc(p.why)}</em></div>`;
  }).join('');
  const hud = $('hud');   // 3D 畫面右上:輪到誰、還可擲幾次
  if (hud) hud.innerHTML = S.over ? '🏁 遊戲結束' : `<span class="hd" style="background:${COL[S.cur]}">${S.cur + 1}</span>輪到 ${esc(cp.name)}・還可擲 ${S.rolls} 次`;
  const wait = !f.mine && !S.over ? `<div class="wait">⏳ 等待 <b>${esc(cp.name)}</b> 操作…</div>` : '';
  const old = $('an'), oldVal = old ? old.value : '';
  let h = '';
  if (S.over) h = `<div class="card">${S.winners.length > 1 ? '🤝 平手：' + S.winners.map(i => esc(S.players[i].name)).join('、') : '🏆 優勝：' + esc(S.players[S.winners[0]].name)}</div>` + S.ranking.map((i, k) => `<div class="rk"><span>${['🥇', '🥈', '🥉', '4️⃣'][k] || k + 1}</span><b>${esc(S.players[i].name)}</b><em>${S.players[i].score} 分（繞行 ${S.players[i].laps} 圈）</em></div>`).join('') + `<button data-a="restart">重新開局</button>`;
  else if (S.phase === 'roll') h = wait + `<div>輪到 <b>${esc(cp.name)}</b>（本回合還可擲 ${S.rolls} 次）</div><button data-a="roll" ${d}>🎲 擲骰子<small class="kb">按 Enter 也可以</small></button>` + (f.mine || f.host ? `<button class="g" data-a="end" ${f.busy ? 'disabled' : ''}>結束並結算</button>` : '');
  else if (S.phase === 'answer') {
    const hintBtn = f.mine ? `<button class="g" data-a="hint" ${f.busy || S.hint_used ? 'disabled' : ''}>💡 ${S.hint_used ? '本題提示已使用' : '使用提示（本題一次，答對只得 1 分）'}</button>` : '';
    const input = f.mine ? `<input id="an" placeholder="輸入答案後按 Enter" autocomplete="off" ${f.busy ? 'disabled' : ''}><button data-a="answer" ${f.busy ? 'disabled' : ''}>送出答案</button>` : '';
    h = wait + `<div class="card question">${S.qcat ? `<span class="cat">${esc(S.qcat)}</span>` : ''}📝 ${esc(S.question)}</div><div class="score-rule">未用提示 <b>+2</b>　用提示 <b>+1</b>　限時 ${S.qtotal} 秒</div>${S.hint ? `<div class="hint">💡 ${esc(S.hint)}</div>` : ''}${input}${hintBtn}`;
  } else if (S.phase === 'pick') h = wait + `<div>${esc(cp.name)} 請指定要停止抽題一次的對手</div>` + S.players.map((p, i) => i === S.cur ? '' : `<button data-a="pick" data-t="${i}" ${d}>${esc(p.name)}</button>`).join('');
  $('ph').innerHTML = h;
  const an = $('an');
  if (an) { if (oldVal && S.phase === 'answer') an.value = oldVal; if (!f.busy) an.focus(); }   // 重新繪製時保留已打的字
}

export function renderTimer(S) {
  $('tm').textContent = (S.mode === 'time' ? `⏱ ${Math.floor(S.left / 60)}:${String(S.left % 60).padStart(2, '0')}｜` : '題庫抽完制｜') + `剩 ${S.remaining} 題`;
}
export function renderRoom(S, code) {
  const r = $('rm'); if (!r) return;
  if (!S || !S.online || !code) { r.innerHTML = ''; return; }
  r.innerHTML = `🔗 房間代碼 <b class="code">${esc(code)}</b><button class="g" data-a="copy">複製邀請連結</button>`;
}
export function renderLog(lines) { $('lg').innerHTML = lines.map(l => `<div${l.includes('正確答案') || l.includes('答案：') ? ' class="al"' : ''}>${esc(l)}</div>`).join(''); }
export const showError = t => { $('err').textContent = t || ''; };

// ── 開局視窗(本機輪流 / 連線)與加入房間視窗
export function setupDialog(h) {   // h: { start(cfg), info(code), join(code, seat) }
  $('veil').hidden = false;
  $('vb').innerHTML = `<h2 style="margin:0">🐸 腦筋急轉蛙</h2>
   <label>遊玩方式<select id="ol"><option value="0">同一台裝置輪流玩</option><option value="1">連線玩（每組用自己的手機 / 電腦）</option></select></label>
   <label>組數（最多 4 組）<select id="np">${[1, 2, 3, 4].map(n => `<option>${n}</option>`).join('')}</select></label><div id="nm"></div>
   <label>結算方式<select id="md"><option value="time">時間制（20～30 分鐘，得分最高者勝）</option><option value="questions">題庫抽完制（題目卡被拿完時結算）</option></select></label>
   <label id="mnl">時間（分鐘）<select id="mn">${Array.from({ length: 11 }, (_, i) => `<option>${20 + i}</option>`).join('')}</select></label>
   <button id="go">開始遊戲</button><button id="jn" class="g">加入朋友的房間</button>
   <small class="mut">計分：未用提示答對 +2、用提示答對 +1；每題限時 30 秒；擲骰可直接按 Enter。</small>`;
  const fill = () => { $('nm').innerHTML = Array.from({ length: +$('np').value }, (_, i) => `<input maxlength="12" placeholder="第 ${i + 1} 組名稱（可留空）">`).join(''); };
  $('np').onchange = fill; fill();
  $('md').onchange = () => { $('mnl').style.display = $('md').value === 'time' ? '' : 'none'; };
  $('go').onclick = () => h.start({ names: [...$('nm').querySelectorAll('input')].map((x, i) => x.value.trim() || `玩家${i + 1}`), mode: $('md').value, minutes: +$('mn').value, online: $('ol').value === '1' });
  $('jn').onclick = () => joinDialog(h, '');
}
export function joinDialog(h, preset) {
  $('veil').hidden = false;
  $('vb').innerHTML = `<h2 style="margin:0">加入房間</h2><label>房間代碼（5 碼）<input id="rc" maxlength="5" value="${esc(preset)}" autocapitalize="characters" autocomplete="off" placeholder="例如 K7M2P"></label>
   <button id="rf">查詢房間</button><div id="seats"></div><button id="bk" class="g">回上一頁</button><div id="je" class="err"></div>`;
  const find = async () => {
    const code = $('rc').value.trim().toUpperCase(); $('je').textContent = '';
    if (code.length !== 5) { $('je').textContent = '請輸入 5 碼房間代碼'; return; }
    const [ok, j] = await h.info(code);
    if (!ok) { $('seats').innerHTML = ''; $('je').textContent = j.error || '查詢失敗'; return; }
    if (j.over) { $('je').textContent = '這一局已經結束了'; return; }
    $('seats').innerHTML = '<div>選擇你的組別：</div>' + j.names.map((n, i) => `<button data-s="${i}" style="background:${COL[i]}" ${j.claimed.includes(i) ? 'disabled' : ''}>${i + 1}. ${esc(n)}${j.claimed.includes(i) ? '（已加入）' : ''}</button>`).join('');
    $('seats').onclick = async e => { const b = e.target.closest('[data-s]'); if (!b) return; const [ok2, j2] = await h.join(code, +b.dataset.s); if (!ok2) { $('je').textContent = j2.error || '加入失敗'; find(); } };
  };
  $('rf').onclick = find; $('rc').onkeydown = e => { if (e.key === 'Enter') find(); };
  $('bk').onclick = () => setupDialog(h);
  if (preset) find();
}
export const closeSetup = () => { $('veil').hidden = true; };

export function pops(list) {
  for (const { pid, n } of list) { const r = $('p' + pid); if (!r) continue; const b = document.createElement('b'); b.className = 'pop'; b.textContent = (n >= 0 ? '+' : '') + n; r.append(b); }
}
