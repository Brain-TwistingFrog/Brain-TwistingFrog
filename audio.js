// V7 音訊引擎:全部用 Web Audio 即時合成(不需任何音檔)。
//   sfx   :擲骰、跳格、水花、翻牌、得分金幣、繞圈號角、勝利、倒數滴答/心跳…
//   music :荷塘氛圍(流水聲 + 偶爾的蛙鳴)+ 輕柔的五聲音階隨機旋律(會隨作答階段變小聲,最後 10 秒完全安靜讓緊張感更強)
// 瀏覽器規定要有點擊/按鍵才能發聲,所以第一次操作之後才會有聲音。音效與音樂各有獨立開關(存在 localStorage)。
let ctx = null, master, sfxBus, musBus, ambBus, noiseBuf, comp;
const load = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* 忽略 */ } };
let sfxOn = load('bf_sfx', true), musOn = load('bf_mus', true), mood = 'calm', started = false;

export function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = .9; master.connect(comp);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? 1 : 0; sfxBus.connect(master);
    const rev = ctx.createConvolver(), irLen = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.7); }
    rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = .3; sfxBus.connect(rg).connect(rev).connect(master);      // 殘響讓衝擊音有「大空間」的震撼感
    musBus = ctx.createGain(); musBus.gain.value = 0; musBus.connect(master);
    ambBus = ctx.createGain(); ambBus.gain.value = 0; ambBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { ac(); if (!started) startMusic(); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; document.hidden ? ctx.suspend() : ctx.resume(); });

function tone(f, dur = .1, type = 'square', vol = .06, delay = 0, to = 0, bus = null) {
  const c = ac(); if (!c || (!bus && !sfxOn)) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(bus || sfxBus); o.start(t); o.stop(t + dur + .03);
}
function noise(dur = .2, { f = 1000, to = 0, q = 1, type = 'bandpass', vol = .08, delay = 0, bus = null, pan = 0 } = {}) {
  const c = ac(); if (!c || (!bus && !sfxOn)) return;
  const t = c.currentTime + delay, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  let out = g; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
  s.connect(fl).connect(g); out.connect(bus || sfxBus); s.start(t, Math.random()); s.stop(t + dur + .03);
}
const N = n => 440 * 2 ** (n / 12);          // 以 A4 為 0 的半音換算頻率
const MAJ = [0, 4, 7, 12, 16, 19, 24];

export const sfx = {
  click: () => tone(1100, .05, 'sine', .04, 0, 800),
  tick: s => tone(700 + (10 - s) * 70, .07, 'square', .05),                    // 倒數滴答:越接近 0 音越高
  beat: s => { const v = s <= 3 ? .35 : .22; tone(70, .16, 'sine', v); tone(55, .2, 'sine', v, .17); },
  buzz: () => { tone(160, .6, 'sawtooth', .12, 0, 90); tone(120, .6, 'square', .08, 0, 70); },
  start: () => { tone(660, .08, 'triangle', .06); tone(990, .12, 'triangle', .06, .09); },
  ok: () => { MAJ.slice(0, 4).forEach((n, i) => tone(N(n + 3), .18, 'triangle', .08, i * .07)); noise(.5, { f: 6000, type: 'highpass', vol: .03, delay: .2 }); },
  bad: () => { tone(220, .18, 'sawtooth', .08); tone(165, .3, 'sawtooth', .08, .16); },
  roll: () => { for (let i = 0; i < 11; i++) noise(.05, { f: 2200 + Math.random() * 1500, q: 4, vol: .07, delay: i * (.05 + i * .012), pan: Math.random() - .5 }); tone(260, 1.1, 'triangle', .03, 0, 120); },
  land: () => { tone(130, .25, 'sine', .22, 0, 45); noise(.18, { f: 400, type: 'lowpass', vol: .12 }); },
  hop: k => tone(330 + k * 38, .13, 'sine', .09, 0, 560 + k * 38),             // 一格一格往上爬音階
  splash: () => noise(.28, { f: 1800, to: 500, q: .8, vol: .09 }),
  whoosh: () => noise(.35, { f: 300, to: 3200, q: 1.2, vol: .07 }),
  flip: () => { tone(1500, .04, 'square', .04); noise(.08, { f: 4000, type: 'highpass', vol: .04 }); },
  chance: () => [0, 4, 7, 12].forEach((n, i) => tone(N(n + 3), .22, 'triangle', .08, i * .09)),       // 機會:明亮上行
  fate: () => [7, 3, 0, -5].forEach((n, i) => tone(N(n), .3, 'sawtooth', .05, i * .13)),               // 命運:低沉下行
  coin: n => { for (let i = 0; i < Math.min(Math.abs(n), 6); i++) { tone(988, .09, 'square', .05, i * .07); tone(1319, .22, 'square', .05, i * .07 + .06); } },
  loss: () => tone(300, .3, 'triangle', .07, 0, 140),
  lap: () => { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone(N(n), .25, 'square', .05, i * .08)); tone(N(28), .9, 'triangle', .08, .58); noise(.9, { f: 7000, type: 'highpass', vol: .035, delay: .5 }); },
  turn: () => { tone(880, .12, 'sine', .07); tone(1320, .25, 'sine', .07, .1); },
  hint: () => { tone(600, .5, 'sine', .07, 0, 1900); [0, 2, 4].forEach(i => tone(2400 + i * 400, .1, 'sine', .03, .35 + i * .06)); },
  block: () => { tone(180, .15, 'square', .08); tone(140, .25, 'square', .08, .12); },
  win: () => { [[0, 4, 7], [5, 9, 12], [7, 11, 14], [12, 16, 19]].forEach((c, i) => c.forEach(n => tone(N(n), i === 3 ? 1.2 : .35, 'triangle', .06, i * .3))); noise(1.2, { f: 6000, type: 'highpass', vol: .04, delay: .9 }); },
  boom: () => { noise(.5, { f: 900, to: 80, q: .6, vol: .14, type: 'lowpass' }); tone(90, .4, 'sine', .15, 0, 40); noise(.8, { f: 5000, type: 'highpass', vol: .04, delay: .1 }); },
  croak: (v = .05, pan = 0) => { for (let i = 0; i < 3; i++) { tone(150 - i * 8, .09, 'sawtooth', v, i * .11, 95, musBus); noise(.09, { f: 700, q: 3, vol: v * .8, delay: i * .11, bus: musBus, pan }); } },
};

// ── V8 震撼音效:衝擊音、上升音、鼓、銅鈸、閃爍高音、和弦重擊
const stab = (notes, dur = .7, vol = .035, delay = 0, type = 'sawtooth') => notes.forEach(n => { tone(N(n), dur, type, vol, delay); tone(N(n) * 1.007, dur, type, vol, delay); tone(N(n) * .5, dur, 'sine', vol * 1.4, delay); });
Object.assign(sfx, {
  slam: (v = 1) => { tone(75, 1.1, 'sine', .4 * v, 0, 26); noise(.7, { f: 260, to: 60, type: 'lowpass', vol: .3 * v, q: .5 }); noise(.12, { f: 3500, type: 'highpass', vol: .12 * v }); },     // 重擊:低頻下沉 + 碎裂高頻
  riser: (d = 1) => { noise(d, { f: 200, to: 7000, q: 1.4, vol: .09 }); tone(180, d, 'sawtooth', .04, 0, 1800); },                                      // 上升音:製造期待感
  shimmer: (n = 9) => { for (let i = 0; i < n; i++) tone(2200 + Math.random() * 3200, .25 + Math.random() * .3, 'sine', .028, Math.random() * .55); },       // 閃閃發亮
  cymbal: (d = 1.8, v = .09) => noise(d, { f: 7500, type: 'highpass', vol: v, q: .3 }),
  timp: (v = .3, delay = 0) => { tone(120, .35, 'sine', v, delay, 58); noise(.12, { f: 500, type: 'lowpass', vol: v * .6, delay }); },
  crackle: (n = 6) => { for (let i = 0; i < n; i++) noise(.06, { f: 6500, type: 'highpass', vol: .06, delay: .05 + Math.random() * .5 }); },
  glass: () => { for (let i = 0; i < 9; i++) tone(2600 + Math.random() * 3800, .35, 'triangle', .035, Math.random() * .25); noise(.4, { f: 7000, type: 'highpass', vol: .1 }); },
  count: n => { const k = 6 - n; tone(95, .28, 'sine', .16 + k * .05, 0, 40); noise(.1, { f: 2500 + k * 500, type: 'highpass', vol: .04 + k * .012 }); if (n <= 3) tone(N(-9 + (4 - n) * 3), .4, 'sawtooth', .035); },   // 最後 5 秒:每秒一次越來越重的悶響
  ok: () => { sfx.riser(.28); sfx.slam(.55); stab([3, 7, 10, 15], .9, .03, .28, 'sawtooth'); [15, 19, 22, 27].forEach((n, i) => tone(N(n), .3, 'triangle', .07, .3 + i * .07)); sfx.shimmer(12); sfx.cymbal(1.3, .05); },
  bad: () => { sfx.slam(.9); tone(220, .5, 'sawtooth', .09, 0.02, 110); tone(156, .6, 'sawtooth', .09, .18, 70); noise(.35, { f: 1200, to: 150, q: .8, vol: .1, delay: .05 }); },
  buzz: () => { sfx.slam(1.2); tone(200, 1.4, 'sine', .3, 0, 28); tone(160, .8, 'sawtooth', .1, 0, 60); sfx.glass(); sfx.cymbal(1.5, .06); },
  lap: () => { sfx.riser(.7); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone(N(n), .3, 'square', .045, .6 + i * .07)); stab([0, 7, 12, 16], 1.4, .035, 1.1); sfx.cymbal(2, .1); sfx.shimmer(16); sfx.timp(.3, .7); },
  win: () => {
    for (let i = 0; i < 9; i++) sfx.timp(.18 + i * .02, i * (.2 - i * .012));                                      // 越來越快的定音鼓滾奏
    sfx.riser(1.5);
    [[0, 4, 7], [5, 9, 12], [7, 11, 14], [12, 16, 19, 24]].forEach((c, i) => stab(c, i === 3 ? 2.6 : .6, .04, 1.4 + i * .34));      // 銅管和弦,最後一個長長收尾
    sfx.cymbal(3, .13); sfx.shimmer(24); sfx.slam(1);
    [0, 4, 7, 12, 16, 19, 24, 28].forEach((n, i) => tone(N(n + 12), .5, 'triangle', .05, 2.4 + i * .09));
  },
  boom: () => { sfx.slam(.7); sfx.crackle(8); },
});
// 倒數張力:持續升高的低頻嗡鳴(level 0~1;null 代表關閉)
let drone = null;
export function tension(level) {
  const c = ac(); if (!c) return;
  if (level === null || !sfxOn) { if (drone) { const d = drone; drone = null; d.g.gain.setTargetAtTime(0, c.currentTime, .15); setTimeout(() => { try { d.o1.stop(); d.o2.stop(); } catch { /* 已停止 */ } }, 700); } return; }
  if (!drone) {
    const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o1.type = o2.type = 'sawtooth'; f.type = 'lowpass'; f.Q.value = 6; g.gain.value = 0; o1.connect(f); o2.connect(f); f.connect(g).connect(sfxBus); o1.start(); o2.start(); drone = { o1, o2, f, g };
  }
  const t = c.currentTime, fr = 60 + level * 190;
  drone.o1.frequency.setTargetAtTime(fr, t, .2); drone.o2.frequency.setTargetAtTime(fr * 1.012, t, .2); drone.f.frequency.setTargetAtTime(260 + level * 2200, t, .2); drone.g.gain.setTargetAtTime(.03 + level * .08, t, .2);
}

// ── 音樂與氛圍
let timer = 0, nextT = 0, step = 0, ambSrc = null, lead = 6;
const CHORDS = [[-21, -9, -5, -2], [-24, -12, -8, -5], [-28, -16, -12, -9], [-26, -14, -10, -7]];    // C、Am、F、G 的低音與和弦音
const PENT = [0, 2, 4, 7, 9];                                                                         // 五聲音階:怎麼排都不會難聽
const pent = i => PENT[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
function playStep(when) {                       // when:這一拍要發聲的絕對時間
  const d = when - ctx.currentTime, tn = (f, du, ty, v, de = 0, to = 0) => tone(f, du, ty, v, Math.max(0, d) + de, to, musBus);
  const bar = Math.floor(step / 8) % 4, s = step % 8, ch = CHORDS[bar];
  if (s === 0) { tn(N(ch[0]), 1.9, 'sine', .11); ch.slice(1).forEach(n => tn(N(n + 12), 2.4, 'sine', .028)); }
  if (s === 4) tn(N(ch[0] + 7), .8, 'sine', .07);
  if (mood === 'calm') {                       // 輕快的鼓組與琶音:讓平常的音樂更有律動
    if (s % 4 === 0) tn(120, .18, 'sine', .13, 0, 42);
    if (s === 4) { noise(.14, { f: 1900, q: 1, vol: .05, delay: Math.max(0, d), bus: musBus }); }
    if (s % 2) noise(.04, { f: 8500, type: 'highpass', vol: .022, delay: Math.max(0, d), bus: musBus });
    tn(N(ch[1 + step % 3] + 24), .22, 'sine', .026);
  }
  if (Math.random() < (s % 2 ? .4 : .7)) {      // 旋律:在五聲音階上小步隨機漫步,偶爾疊一個高八度的鈴音
    lead = Math.max(2, Math.min(11, lead + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
    const f = N(pent(lead) - 9 + 12); tn(f, .55, 'triangle', .06); if (Math.random() < .3) tn(f * 2, .35, 'sine', .018, .02);
  }
  step++;
}
function pump() { if (!ctx || ctx.state !== 'running') return; while (nextT < ctx.currentTime + .5) { playStep(nextT); nextT += .3125; } }
function ambient() {      // 流水聲(持續的低通噪音)+ 隨機的遠處蛙鳴
  const c = ac(); if (!c || ambSrc) return;
  ambSrc = c.createBufferSource(); ambSrc.buffer = noiseBuf; ambSrc.loop = true;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 480;
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .12; lg.gain.value = 160; lfo.connect(lg).connect(lp.frequency); lfo.start();
  ambSrc.connect(lp).connect(ambBus); ambSrc.start();
  const next = () => setTimeout(() => { if (musOn && mood !== 'off' && !document.hidden) sfx.croak(.03 + Math.random() * .03, Math.random() * 1.6 - .8); next(); }, 5000 + Math.random() * 9000);
  next();
}
function applyVolumes() {
  if (!ctx) return;
  const on = musOn && mood !== 'off', t = ctx.currentTime;
  musBus.gain.setTargetAtTime(on ? (mood === 'quiet' ? .1 : .4) : 0, t, .5);       // 音樂是背景,音量要明顯小於音效
  ambBus.gain.setTargetAtTime(on ? (mood === 'quiet' ? .02 : .05) : 0, t, .6);
}
export function startMusic() {
  const c = ac(); if (!c) return; started = true;
  if (!timer) { nextT = c.currentTime + .1; timer = setInterval(pump, 120); }
  ambient(); applyVolumes();
}
// mood: 'calm' 平常 / 'quiet' 作答中(音樂變小聲) / 'off' 倒數最後 10 秒與結算(完全安靜)
export function setMood(m) { if (m === mood) return; mood = m; applyVolumes(); }
export const isSfxOn = () => sfxOn, isMusicOn = () => musOn;
export function toggleSfx() { sfxOn = !sfxOn; save('bf_sfx', sfxOn); if (ctx) sfxBus.gain.value = sfxOn ? 1 : 0; return sfxOn; }
export function toggleMusic() { musOn = !musOn; save('bf_mus', musOn); if (musOn) startMusic(); applyVolumes(); return musOn; }
