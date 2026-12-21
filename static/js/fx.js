// V3.0:動畫與互動演出。依伺服器回傳的事件順序逐一播放;結果一律以伺服器狀態為準(播完後由 main 套用)。
import * as THREE from 'three';
import { sfx } from './audio.js';
const $ = id => document.getElementById(id);
const EMO = [['猜一個字', '🔤'], ['猜一個成語', '🀄'], ['蠟燭', '🕯️'], ['時鐘', '🕐'], ['鐘錶', '🕐'], ['紅綠燈', '🚦'], ['圖書館', '📚'], ['貓頭鷹', '🦉'], ['理髮', '💇'], ['打哈欠', '🥱'], ['蝌蚪', '🐸'], ['荷葉', '🪷'], ['蚊子', '🦟'], ['蒼蠅', '🪰'], ['蝸牛', '🐌'], ['企鵝', '🐧'], ['鳥', '🐦'], ['蟲', '🐛'], ['蛇', '🐍'], ['馬', '🐴'], ['獅', '🦁'], ['雲', '☁️'], ['夢', '💭'], ['影子', '👤'], ['椅', '🪑'], ['冷氣', '❄️'], ['暖', '🔥'], ['汗', '💦'], ['月份', '📅'], ['時間', '⏰'], ['汽車', '🚗'], ['飛', '🛫'], ['熱狗', '🌭'], ['披薩', '🍕'], ['咖啡', '☕'], ['手機', '📱'], ['電話', '☎️'], ['郵筒', '📮'], ['書', '📖'], ['台球', '🎱'], ['乒乓', '🏓'], ['球', '⚾'],
  ['狗', '🐕'], ['羊', '🐑'], ['熊', '🐻'], ['魚', '🐟'], ['雞', '🐔'], ['鴨', '🦆'], ['貓', '🐱'], ['蛙', '🐸'], ['老鼠', '🐭'], ['鱷', '🐊'],
  ['狼', '🐺'], ['狐', '🦊'], ['猴', '🐒'], ['象', '🐘'], ['麻雀', '🐦'], ['龍', '🐉'], ['蒜', '🧄'], ['蛋', '🥚'], ['蘋果', '🍎'], ['蕃茄', '🍅'], ['橘', '🍊'], ['西瓜', '🍉'],
  ['楊桃', '⭐'], ['星', '⭐'], ['海', '🌊'], ['水', '💧'], ['火', '🔥'], ['颱風', '🌀'], ['樹', '🌳'], ['花', '🌸'], ['鯊', '🦈'], ['蛤蜊', '🦪'], ['麵', '🍜'], ['歌', '🎵'], ['錢', '💰']];
const emojiFor = t => (EMO.find(([k]) => t.includes(k)) || [0, '❓'])[1];
const RAINBOW = ['#ff5d73', '#ffb347', '#ffe66d', '#6bd66b', '#4fc3f7', '#9b6bff'];

export function createDirector(W) {
  const T = THREE; let skipping = false; const pend = [];
  const tween = (ms, f) => new Promise(res => {
    if (skipping) { f(1); return res(); }
    const s = performance.now();
    (function st(t) { const k = Math.min(1, (t - s) / ms), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; f(e); (k < 1 && !skipping) ? requestAnimationFrame(st) : (f(1), res()); })(s);
  });
  const wait = ms => tween(ms, () => { });

  // ── 彩帶(2D 覆蓋層)
  const fx = $('fx'), ctx = fx.getContext('2d'); let P = [], running = false;
  const size = () => { if (!running) { fx.width = innerWidth; fx.height = innerHeight; } };      // 彩帶與煙火畫在整個視窗,不只舞台
  const kick = () => { if (!running) { running = true; requestAnimationFrame(step); } };
  function confetti(colors, n = 150, ox = .5, oy = .55) {
    size(); n = W.low ? Math.ceil(n / 3) : n;
    for (let i = 0; i < n; i++) P.push({ x: fx.width * ox, y: fx.height * oy, vx: (Math.random() - .5) * 16, vy: -Math.random() * 15 - 4, r: Math.random() * 5 + 4, c: colors[i % colors.length], a: Math.random() * 6, va: (Math.random() - .5) * .4, life: 110 + Math.random() * 60 });
    kick();
  }
  function firework(ox, oy, color) {    // 煙火:向四面八方射出帶拖尾的亮點,受重力慢慢落下
    size(); const n = W.low ? 16 : 46;
    for (let i = 0; i < n; i++) { const an = i / n * 6.283 + Math.random() * .1, sp = 2.5 + Math.random() * 4.5;
      P.push({ spark: true, x: fx.width * ox, y: fx.height * oy, px: fx.width * ox, py: fx.height * oy, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, c: color, life: 55 + Math.random() * 30 }); }
    kick();
  }
  function step() {
    ctx.clearRect(0, 0, fx.width, fx.height); P = P.filter(p => p.life > 0);
    for (const p of P) {
      if (p.spark) { p.px = p.x; p.py = p.y; p.vy += .09; p.vx *= .975; p.vy *= .975; p.x += p.vx; p.y += p.vy; p.life--;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, p.life / 25); ctx.strokeStyle = p.c; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.restore(); continue; }
      p.vy += .35; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.a += p.va; p.life--; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.fillStyle = p.c; ctx.globalAlpha = Math.min(1, p.life / 30); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); }
    if (P.length) requestAnimationFrame(step); else { running = false; ctx.clearRect(0, 0, fx.width, fx.height); }
  }

  // ── 小工具:音效(跳過動畫時不出聲)、3D 位置投影成畫面座標的飄字、全螢幕閃光、畫面震動
  const snd = (n, ...a) => { if (!skipping) sfx[n](...a); };
  function floatText(world, text, cls) {
    if (skipping) return; const st = $('stage'); W.cam.updateMatrixWorld(); const v = world.clone().setY(world.y + 1.3).project(W.cam);
    const d = document.createElement('div'); d.className = 'ft ' + cls; d.textContent = text;
    d.style.left = (v.x * .5 + .5) * st.clientWidth + 'px'; d.style.top = (-v.y * .5 + .5) * st.clientHeight + 'px'; st.append(d); setTimeout(() => d.remove(), 1800);
  }
  // 全螢幕影片式大字:放大衝擊進場、放射光芒、擴散衝擊波;失敗與時間到另外加整個畫面的震動
  const CINE = { ok: '#2fbf6a', bad: '#e5483f', time: '#ff2d2d', lap: '#ffb81c', chance: '#1f9e57', fate: '#c62828', win: '#ffb81c' };
  let cineTok = 0;
  function cine(kind, text, sub = '', ms = 1300, ans = '') {
    if (skipping) return; const c = $('cine'), my = ++cineTok;
    c.className = ''; c.style.setProperty('--cc', CINE[kind] || '#ffb81c'); c.style.setProperty('--ms', ms + 'ms'); $('cine-t').textContent = text; const cs = $('cine-s'); cs.textContent = sub;
    if (ans) { const box = document.createElement('div'), lb = document.createElement('span'), an = document.createElement('b'); box.className = 'ans'; lb.textContent = '✔ 正確答案'; an.textContent = ans; box.append(lb, an); cs.append(box); }   // 正確答案用醒目的黑底黃字卡片
    void c.offsetWidth; c.className = 'show ' + kind;
    if (kind === 'bad' || kind === 'time' || kind === 'win') { document.body.classList.add('quake'); setTimeout(() => document.body.classList.remove('quake'), 650); }
    setTimeout(() => { if (my === cineTok) c.className = ''; }, ms + 50);
  }
  const flash = cls => { if (skipping) return; const f = $('fl'); f.className = ''; void f.offsetWidth; f.className = cls; };
  const shake = () => { if (skipping) return; const st = $('stage'); st.classList.remove('hit'); void st.offsetWidth; st.classList.add('hit'); setTimeout(() => st.classList.remove('hit'), 450); };

  // ── 中央大字、答對圈圈、答錯叉叉
  async function banner(text, color, ms = 1500) { const b = $('banner'); b.textContent = text; b.style.setProperty('--bc', color); b.className = ''; void b.offsetWidth; b.className = 'show'; await wait(ms); b.className = ''; }
  async function sign(ok, timeout) {
    const s = $('sig'), c = ok ? '#2fb36b' : '#e0443e';
    s.style.setProperty('--sc', c);
    s.innerHTML = ok ? `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="none" stroke="${c}" stroke-width="10"/></svg><b>回答正確</b>`
      : `<svg viewBox="0 0 100 100"><path d="M20 20L80 80M80 20L20 80" stroke="${c}" stroke-width="12" stroke-linecap="round"/></svg><b>${timeout ? '時間到' : '回答錯誤'}</b>`;
    s.className = ''; void s.offsetWidth; s.className = (ok ? '' : 'bad ') + 'show'; await wait(1400); s.className = '';
  }

  // ── 棋子:逐格跳躍、停下格子變色
  const pads = W.pads, frogs = () => W.frogs;
  function repaint() { pads.forEach((p, i) => { const who = frogs().findIndex(f => f.userData.at === i), m = p.body.material;
    m.emissive.set(who >= 0 ? W.COL[who] : 0x000000); m.emissiveIntensity = who >= 0 ? .55 : 0; }); }
  async function hopTo(pid, i, k = 0, last = false) {
    snd('hop', Math.min(k, 9)); const f = frogs()[pid]; f.userData.moving = true; const a = f.position.clone(), b = W.frogPos(pid, i);
    const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 1e-4) f.rotation.y = Math.atan2(dx, dz);   // 青蛙面向前進方向
    await tween(190, k => { f.position.lerpVectors(a, b, k); f.position.y += Math.sin(Math.PI * k) * .4; f.scale.set(1, 1 + Math.sin(Math.PI * k) * .15, 1); });
    f.userData.at = i; f.userData.moving = false; f.scale.set(1, 1, 1); repaint();
    if (!skipping) { W.pulse(b, W.COL[pid]); W.burst(b, W.COL[pid], 8); if (last) snd('splash'); }   // 落地:水波與火花
  }

  // ── 骰子:從畫面右下丟出、滾動彈跳、停下發光,骰面朝上
  async function throwDice(d) {
    snd('roll'); const dr = W.diceRig, dice = W.dice, tg = W.DICE_UP[d]; dr.visible = true; dr.scale.setScalar(1);
    await tween(1300, k => { const u = 1 - k; dice.rotation.set(tg[0] + u * Math.PI * 6, tg[1] + u * Math.PI * 4, tg[2] + u * Math.PI * 5);
      dr.position.set(u * 3.4, -.1 + Math.abs(Math.sin(k * Math.PI * 3.5)) * u * 1.7, -6 - u * 1.2); });
    snd('land'); shake();
    const mats = Array.isArray(dice.material) ? dice.material : [dice.material];
    await tween(520, k => { const a = Math.sin(Math.PI * k) * .7; mats.forEach(m => m.emissive.setRGB(a, a * .9, a * .5)); dr.scale.setScalar(1 + Math.sin(Math.PI * k) * .15); });
    mats.forEach(m => m.emissive.setRGB(0, 0, 0)); await wait(450);
    await tween(300, k => dr.scale.setScalar(1 - k)); dr.visible = false; dr.scale.setScalar(1);
  }

  // ── 走完一圈:棋盤格彩色相間跑馬燈 + 橋燈亮一拍
  async function lapShow() {
    if (W.auto) W.home();
    snd('lap'); confetti(RAINBOW, 90, .5, .4); cine('lap', '繞完一圈！', '+5 分', 1900); const lb = wait(1700);
    const lamp = tween(560, k => { W.bridgeLamp.intensity = 1.2 + 6 * Math.sin(Math.PI * k); W.bulb.scale.setScalar(1 + .9 * Math.sin(Math.PI * k)); });
    await tween(2000, k => pads.forEach((p, j) => { const m = p.body.material, on = (j + Math.floor(k * 34 * 2.2)) % 4 < 2;
      m.emissive.setHSL(((j / 34) + k) % 1, 1, .5); m.emissiveIntensity = on ? .95 : .12; }));
    await lamp; W.bridgeLamp.intensity = 1.2; W.bulb.scale.setScalar(1); repaint(); await lb;
  }

  // ── 卡牌:從卡堆抽出飛到畫面中央放大、翻面、離開
  const up = p => p.clone().setY(.6);
  async function cardFly(fromWorld, backText, backBg) {
    const rig = W.cardRig; W.cam.updateMatrixWorld(); const a = W.cam.worldToLocal(up(fromWorld)), b = new T.Vector3(0, 0, -5);
    snd('whoosh'); W.setCard(backText, backBg, ''); W.card.scale.x = 1; rig.visible = true; rig.position.copy(a); rig.scale.setScalar(.1); rig.rotation.set(-1.2, 0, 0);
    await tween(760, k => { rig.position.lerpVectors(a, b, k); rig.scale.setScalar(.1 + .9 * k); rig.rotation.x = -1.2 * (1 - k); });
  }
  async function flip(text, bg, icon) { snd('flip'); await tween(170, k => { W.card.scale.x = 1 - k; }); W.setCard(text, bg, icon); await tween(170, k => { W.card.scale.x = Math.max(.001, k); }); W.card.scale.x = 1; }
  async function cardAway(toWorld) {
    const rig = W.cardRig; W.cam.updateMatrixWorld(); const a = rig.position.clone(), b = W.cam.worldToLocal(up(toWorld));
    await tween(560, k => { rig.position.lerpVectors(a, b, k); rig.scale.setScalar(1 - .9 * k); rig.rotation.x = -1 * k; }); rig.visible = false; rig.scale.setScalar(1); rig.rotation.set(0, 0, 0); rig.position.set(0, 0, -5);
  }

  // ── 事件處理
  const here = pid => W.pad3(frogs()[pid].userData.at);
  async function cardEvent(e) {
    const ch = e.kind === 'chance', src = (ch ? W.deck.chance : W.deck.fate).position;
    W.closeup(src); await wait(350);
    await cardFly(src, ch ? '機會' : '命運', ch ? '#bfe8c8' : '#ffd0d0');
    snd(ch ? 'chance' : 'fate');
    confetti(ch ? ['#3ccf6e', '#8cf0a6', '#1f9e57', '#d9ffe3'] : ['#ff4d4d', '#ff8a8a', '#c62828', '#ffd6d6']);
    cine(ch ? 'chance' : 'fate', ch ? '機會！' : '命運！', '', 1300); const bn = wait(1300);
    await wait(520); await flip(e.text, ch ? '#f1ffe8' : '#fff0f0', ch ? '🟩' : '🟥'); await bn; await wait(500);
    await cardAway(here(e.pid)); W.home();
  }
  async function questionEvent(e) {
    const src = W.deck.q[e.tile].position; W.closeup(src); await wait(350);
    await cardFly(src, '題目', '#cfe6ff'); await flip(e.text, '#fffbe6', '📝');
    const q = $('qfx'); q.textContent = emojiFor(e.text); q.className = ''; void q.offsetWidth; q.className = 'show';   // 與題目相關的小動畫
    W.home();                                                                                                      // 作答時鏡頭停止移動
  }
  async function answerEvent(e) {
    const q = $('qfx'); q.className = ''; snd(e.ok ? 'ok' : e.timeout ? 'buzz' : 'bad'); flash(e.ok ? 'ok' : 'bad'); if (!e.ok) shake();
    cine(e.ok ? 'ok' : e.timeout ? 'time' : 'bad', e.ok ? '答對！' : e.timeout ? '時間到！' : '答錯了', e.ok ? '' : '不扣分，換下一位', e.ok ? 2000 : 2600, e.answer || ''); const s = sign(e.ok, e.timeout); if (e.ok && !skipping) { const fp = W.frogPos(W.S.cur, frogs()[W.S.cur].userData.at); W.burst(fp, '#ffe66d', 36); W.pulse(fp, '#ffe66d'); }
    await wait(e.ok ? 1100 : 1800);      // 答錯時多停一下,讓玩家看清楚正確答案
    await cardAway(e.ok ? W.frogPos(W.S.cur, frogs()[W.S.cur].userData.at) : W.deck.q[e.tile].position); await s;      // 答對收走、答錯放回該格底部
    W.home();
  }
  async function victoryDance(pids) {   // 優勝的青蛙原地連續跳躍轉圈
    if (skipping || !pids.length) return;
    await tween(2800, k => pids.forEach(pid => { const f = frogs()[pid], b = W.frogPos(pid, f.userData.at); f.position.set(b.x, b.y + Math.abs(Math.sin(k * Math.PI * 7)) * .9, b.z); f.rotation.y += .22; f.scale.set(1, 1 + Math.sin(k * Math.PI * 14) * .1, 1); }));
    pids.forEach(pid => { const f = frogs()[pid]; f.position.copy(W.frogPos(pid, f.userData.at)); f.scale.set(1, 1, 1); });
  }
  async function overEvent(st) {
    W.home(); snd('win'); const w = (st && st.winners) || [];
    const title = w.length > 1 ? '🤝 平手！' : w.length ? `🏆 ${st.players[w[0]].name} 優勝！` : '遊戲結束';
    confetti(RAINBOW, 170, .2, .6); confetti(RAINBOW, 170, .8, .6); cine('win', title, w.length === 1 ? '恭喜獲勝' : '', 3600); const bn = wait(3200);
    const fw = (async () => { for (let i = 0; i < 7; i++) { snd('boom'); firework(.15 + Math.random() * .7, .18 + Math.random() * .3, RAINBOW[i % 6]); await wait(430); } })();
    await Promise.all([bn, fw, victoryDance(w)]);
  }
  async function handle(e, st) {
    if (e.t === 'roll') await throwDice(e.d);
    else if (e.t === 'move') { for (const [k, i] of e.path.entries()) await hopTo(e.pid, i, k, k === e.path.length - 1); }
    else if (e.t === 'lap') await lapShow();
    else if (e.t === 'score') { pend.push({ pid: e.pid, n: e.n }); floatText(frogs()[e.pid].position, (e.n >= 0 ? '+' : '') + e.n, e.n >= 0 ? 'pos' : 'neg'); snd(e.n > 0 ? 'coin' : 'loss', e.n); }
    else if (e.t === 'note') { if (e.msg.startsWith('💡')) snd('hint'); else if (e.msg.startsWith('🚫')) snd('block'); }
    else if (e.t === 'card') await cardEvent(e);
    else if (e.t === 'question') await questionEvent(e);
    else if (e.t === 'answer') await answerEvent(e);
    else if (e.t === 'over') await overEvent(st);
  }
  return {
    skip() { skipping = true; },
    async play(events, state) {
      skipping = false; pend.length = 0;
      try { for (const e of events) await handle(e, state); }
      finally { skipping = false; W.diceRig.scale.setScalar(1); W.home(); }
      return pend.slice();
    },
  };
}
