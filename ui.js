// 畫面繪製:棋盤、玩家列表、操作面板(只負責顯示,不含規則)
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

export function renderSide(S, busy) {
  const cp = S.players[S.cur], d = busy ? 'disabled' : '';
  renderTimer(S);
  $('pl').innerHTML = S.players.map((p, i) => `<div class="pr ${i === S.cur && !S.over ? 'on' : ''}" id="p${i}" style="--pc:${COL[i]}"><span class="dot" style="background:${COL[i]}">${i + 1}</span><b>${esc(p.name)}</b> <span class="sc">${p.score} 分</span><small>第${p.laps}圈・💡提示卡 ${p.hints}・第${p.pos}格${p.skip ? '・暫停' : ''}${p.extra ? '・下回合擲兩次' : ''}${p.block ? '・被禁止抽題' : ''}</small><em>${esc(p.why)}</em></div>`).join('');
  const hud = $('hud');   // 3D 畫面左上以外的固定提示:輪到誰、還可擲幾次
  if (hud) hud.innerHTML = S.over ? '🏁 遊戲結束' : `<span class="hd" style="background:${COL[S.cur]}">${S.cur + 1}</span>輪到 ${esc(cp.name)}・還可擲 ${S.rolls} 次`;
  let h = '';
  if (S.over) h = `<div class="card">${S.winners.length > 1 ? '🤝 平手：' + S.winners.map(i => esc(S.players[i].name)).join('、') : '🏆 優勝：' + esc(S.players[S.winners[0]].name)}</div>` + S.ranking.map((i, k) => `<div class="rk"><span>${['🥇', '🥈', '🥉', '4️⃣'][k] || k + 1}</span><b>${esc(S.players[i].name)}</b><em>${S.players[i].score} 分（繞行 ${S.players[i].laps} 圈）</em></div>`).join('') + `<button data-a="restart">重新開局</button>`;
  else if (S.phase === 'roll') h = `<div>輪到 <b>${esc(cp.name)}</b>（本回合還可擲 ${S.rolls} 次）</div><button data-a="roll" ${d}>🎲 擲骰子</button><button class="g" data-a="end" ${d}>結束並結算</button>`;
  else if (S.phase === 'answer') h = `<div class="card question">📝 ${esc(S.question)}</div><div>${esc(cp.name)} 作答中</div><div>${S.hint ? '💡 ' + esc(S.hint) : ''}</div><input id="an" placeholder="輸入答案後按 Enter" autocomplete="off" ${d}><button data-a="answer" ${d}>送出答案</button><button class="g" data-a="hint" ${d || (cp.hints < 1 || S.hint ? 'disabled' : '')}>💡 使用提示卡（剩 ${cp.hints}）</button>`;
  else if (S.phase === 'pick') h = `<div>${esc(cp.name)} 請指定要停止抽題一次的對手</div>` + S.players.map((p, i) => i === S.cur ? '' : `<button data-a="pick" data-t="${i}" ${d}>${esc(p.name)}</button>`).join('');
  $('ph').innerHTML = h;
  const an = $('an'); if (an && !busy) an.focus();
}

export function renderTimer(S) {
  $('tm').textContent = (S.mode === 'time' ? `⏱ ${Math.floor(S.left / 60)}:${String(S.left % 60).padStart(2, '0')}｜` : '題庫抽完制｜') + `剩 ${S.remaining} 題`;
}
export function renderLog(lines) { $('lg').innerHTML = lines.map(l => `<div>${esc(l)}</div>`).join(''); }
export const showError = t => { $('err').textContent = t || ''; };

export function setupDialog(onStart) {
  $('veil').hidden = false;
  $('vb').innerHTML = `<h2 style="margin:0">🐸 腦筋急轉蛙</h2><label>組數（最多 4 組）<select id="np">${[1, 2, 3, 4].map(n => `<option>${n}</option>`).join('')}</select></label><div id="nm"></div>
   <label>結算方式<select id="md"><option value="time">時間制（20～30 分鐘，得分最高者勝）</option><option value="questions">題庫抽完制（題目卡被拿完時結算）</option></select></label>
   <label id="mnl">時間（分鐘）<select id="mn">${Array.from({ length: 11 }, (_, i) => `<option>${20 + i}</option>`).join('')}</select></label><button id="go">開始遊戲</button>`;
  const fill = () => { $('nm').innerHTML = Array.from({ length: +$('np').value }, (_, i) => `<input maxlength="12" placeholder="第 ${i + 1} 組名稱（可留空）">`).join(''); };
  $('np').onchange = fill; fill();
  $('md').onchange = () => { $('mnl').style.display = $('md').value === 'time' ? '' : 'none'; };
  $('go').onclick = () => onStart({ names: [...$('nm').querySelectorAll('input')].map((x, i) => x.value.trim() || `玩家${i + 1}`), mode: $('md').value, minutes: +$('mn').value });
}
export const closeSetup = () => { $('veil').hidden = true; };

export function pops(list) {
  for (const { pid, n } of list) { const r = $('p' + pid); if (!r) continue; const b = document.createElement('b'); b.className = 'pop'; b.textContent = (n >= 0 ? '+' : '') + n; r.append(b); }
}
