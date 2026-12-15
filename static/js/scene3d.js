// V2.0:3D 場景與角色(程序化建模、日系動畫風:賽璐璐兩階明暗 + 深色輪廓線)
import * as THREE from 'three';
export const COL = ['#e8505b', '#3d8bfd', '#f4b41a', '#9b59d0'];
const KC = { start: 0xffe08a, question: 0x9ed8e6, chance: 0xa6e3a1, fate: 0xf2a0a0 };
const KT = { start: '起點', question: '題目', chance: '機會', fate: '命運' };
const OFF = [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]], INK = 0x14323a;
const PS = (() => { const a = []; for (let c = 0; c < 10; c++) a.push([0, c]); for (let r = 1; r < 8; r++) a.push([r, 9]);
  for (let c = 9; c >= 0; c--) a.push([8, c]); for (let r = 7; r > 0; r--) a.push([r, 0]); return a; })();
export const pad3 = i => new THREE.Vector3(PS[i][1] - 4.5, 0, PS[i][0] - 4);
const rnd = (a, b) => a + Math.random() * (b - a);

export function init(stage) {
  let W_PETALS = [];
  const canvas = document.createElement('canvas'); canvas.id = 'cv'; stage.prepend(canvas);
  const R = new THREE.WebGLRenderer({ canvas, antialias: true }); R.shadowMap.enabled = true; R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcdeee6); scene.fog = new THREE.Fog(0xcdeee6, 24, 52);
  const cam = new THREE.PerspectiveCamera(40, 1, .1, 100); scene.add(cam);
  const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const cv2 = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  // 黃昏天空:上方水藍 → 地平線青瓷 → 下方暖杏
  { const [c, x] = cv2(4, 256), gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#79c3ea'); gr.addColorStop(.5, '#cdeee6'); gr.addColorStop(1, '#ffe3b8');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 256); scene.background = tex(c); }
  // 柔光貼圖(螢火蟲、光暈、火花共用)
  const glowTex = (() => { const [c, x] = cv2(64, 64), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return tex(c); })();

  // 光源:左前上方暖黃主光、冷色環境光、對側冷藍輪廓光
  scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x7fb5a8, 1.05));
  const sun = new THREE.DirectionalLight(0xffe0b0, 2.3); sun.position.set(-7, 11, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: .5, far: 40 }); sun.shadow.camera.updateProjectionMatrix(); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9ccaff, 1); rim.position.set(7, 5, -9); scene.add(rim);

  // 材質:兩階賽璐璐 + 反面外擴輪廓線
  const gm = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat); gm.minFilter = gm.magFilter = THREE.NearestFilter; gm.needsUpdate = true;
  const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap: gm });
  function outlined(geo, color, ink = 1.07) {
    const g = new THREE.Group(), m = new THREE.Mesh(geo, toon(color)), o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
    o.scale.setScalar(ink); m.castShadow = m.receiveShadow = true; g.add(m, o); g.body = m; return g;
  }

  // 水面與小波紋
  const water = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshStandardMaterial({ color: 0x86dcd4, transparent: true, opacity: .93, roughness: .15, metalness: .1 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -.2; water.receiveShadow = true; scene.add(water);
  // 水面流動的光紋(可無縫平鋪的貼圖,迴圈中緩慢位移)
  const waterTex = (() => { const [c, x] = cv2(256, 256); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(95,190,210,.4)'; x.lineWidth = 3;
    for (let i = 0; i < 26; i++) { const px = rnd(0, 256), py = rnd(0, 256), w = rnd(20, 50), rot = rnd(-.3, .3);
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.ellipse(px + ox, py + oy, w, w * .22, rot, 0, 7); x.stroke(); } }
    const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); water.material.map = t; water.material.needsUpdate = true; return t; })();
  const ripples = Array.from({ length: 7 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(.5, .56, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.y = -.18; m.userData = { t: Math.random() * 4, x: rnd(-9, 9), z: rnd(-8, 8) }; scene.add(m); return m; });

  // 荷葉格(34 格,與原程式相同的環形順序)+ 朝上的格號與類型文字
  const pads = [];
  for (let i = 0; i < 34; i++) {
    const g = outlined(new THREE.CylinderGeometry(.46, .5, .25, 28), KC.question); g.position.copy(pad3(i));
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(.8, .8), new THREE.MeshBasicMaterial({ transparent: true })); lab.rotation.x = -Math.PI / 2; lab.position.y = .131;
    g.add(lab); g.lab = lab; g.body.material.emissive = new THREE.Color(0); scene.add(g); pads.push(g);
  }
  const labelCache = {};
  const labelTex = (i, k) => labelCache[i + k] || (labelCache[i + k] = makeLabel(i, k));   // 快取,避免每次同步都新建貼圖造成記憶體洩漏
  function makeLabel(i, k) { const [c, x] = cv2(128, 128); x.textAlign = 'center'; x.fillStyle = '#123'; x.font = 'bold 54px sans-serif'; x.fillText(String(i).padStart(2, '0'), 64, 62);
    x.font = 'bold 34px sans-serif'; x.fillText(KT[k], 64, 104); return tex(c); }

  // 起點橋與橋燈、中央題台、蓮燈
  const bridge = outlined(new THREE.BoxGeometry(2.4, .14, .9), 0xd2a468); bridge.position.set(-6.3, -.02, -4); scene.add(bridge);
  const post = outlined(new THREE.CylinderGeometry(.07, .07, 1, 8), 0x9b6b3c); post.position.set(-7.2, .5, -4.4); scene.add(post);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd27a })); bulb.position.set(-7.2, 1.15, -4.4); scene.add(bulb);
  const bridgeLamp = new THREE.PointLight(0xffd27a, 1.2, 9); bridgeLamp.position.copy(bulb.position); scene.add(bridgeLamp);
  const stand = outlined(new THREE.CylinderGeometry(1.7, 1.9, .25, 40), 0xbfe8dc); stand.position.y = -.02; scene.add(stand);
  const lotus = [[-9, -7], [9, -7], [-9, 7], [9, 7]].map(([x, z]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffc46b }));
    m.position.set(x, .2, z); const l = new THREE.PointLight(0xffc46b, .8, 7); l.position.copy(m.position); scene.add(m, l); return l; });
  const dust = (() => { const n = 90, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([rnd(-11, 11), rnd(.3, 5), rnd(-9, 9)], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff3c4, size: .06, transparent: true, opacity: .7 })); scene.add(pts); return pts; })();

  // ── V5 視覺強化:光暈、螢火蟲、火花、落點漣漪、輪到誰的標記、水面荷葉與荷花
  const halos = [];
  const halo = (pos, color, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.copy(pos); sp.scale.setScalar(s); sp.userData.s = s; scene.add(sp); halos.push(sp); return sp; };
  lotus.forEach(l => halo(l.position, 0xffc46b, 1.7)); halo(bulb.position, 0xffd27a, 1.9);

  const FF = 40, ffP = new Float32Array(FF * 3), ffS = Array.from({ length: FF }, () => ({ x: rnd(-11, 11), y: rnd(.5, 3.5), z: rnd(-9, 9), p: rnd(0, 6.28), s: rnd(.3, .8) }));
  const fireflies = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: glowTex, color: 0xfff1a8, size: .5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  fireflies.geometry.setAttribute('position', new THREE.BufferAttribute(ffP, 3)); fireflies.frustumCulled = false; scene.add(fireflies);

  const SP = 120, spP = new Float32Array(SP * 3).fill(-100), spC = new Float32Array(SP * 3), spV = new Float32Array(SP * 3), spL = new Float32Array(SP);
  const sparksGeo = new THREE.BufferGeometry(); sparksGeo.setAttribute('position', new THREE.BufferAttribute(spP, 3)); sparksGeo.setAttribute('color', new THREE.BufferAttribute(spC, 3));
  const sparks = new THREE.Points(sparksGeo, new THREE.PointsMaterial({ map: glowTex, size: .35, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; scene.add(sparks); let spN = 0;
  const burst = (pos, color, n = 14) => { const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) { const i = spN++ % SP; spP.set([pos.x, pos.y + .15, pos.z], i * 3); spV.set([rnd(-1.2, 1.2), rnd(1.2, 3), rnd(-1.2, 1.2)], i * 3); spC.set([c.r, c.g, c.b], i * 3); spL[i] = 1; } };

  const rings = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(.3, .38, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.userData = { age: 1 }; scene.add(m); return m; });
  let ringN = 0;
  const pulse = (pos, color) => { const m = rings[ringN++ % rings.length]; m.position.set(pos.x, .16, pos.z); m.material.color.set(color); m.userData.age = 0; m.visible = true; };

  const marker = new THREE.Group(), arrow = new THREE.Mesh(new THREE.ConeGeometry(.13, .3, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  arrow.rotation.x = Math.PI; marker.add(arrow);
  const mglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); mglow.scale.setScalar(.9); mglow.position.y = .1; marker.add(mglow);
  marker.visible = false; scene.add(marker);

  { let s = 7; const r2 = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 24; i++) { const x = (r2() - .5) * 26, z = (r2() - .5) * 22; if (Math.abs(x) < 6.8 && Math.abs(z) < 5.8) continue;
      const g = outlined(new THREE.CylinderGeometry(.55 + r2() * .35, .6, .08, 24), 0x6fcf8a, 1.06); g.position.set(x, -.12, z); g.rotation.y = r2() * 6; scene.add(g);
      if (r2() < .55) { const fl = new THREE.Group();
        for (let k = 0; k < 6; k++) { const a = k * 1.047, p = new THREE.Mesh(new THREE.ConeGeometry(.1, .34, 8), new THREE.MeshToonMaterial({ color: 0xffb3d1, gradientMap: gm }));
          p.position.set(Math.cos(a) * .1, .16, Math.sin(a) * .1); p.rotation.set(Math.sin(a) * .7, 0, -Math.cos(a) * .7); fl.add(p); }
        fl.position.set(x, -.05, z); scene.add(fl); } } }


  // ── V6 背景強化:更多荷葉與荷花、水草蘆葦、岸石與石燈籠、錦鯉、漂浮與飄落的花瓣(全部程序化建模)
  const anim = [];                                     // 每幀呼叫的小動畫 (t, dt)
  const inBoard = (x, z) => Math.abs(x) < 6.3 && Math.abs(z) < 5.5;    // 棋盤範圍內不放景物
  { let sd = 31; const r3 = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const spot = (minD) => { for (let k = 0; k < 40; k++) { const x = (r3() - .5) * 23, z = (r3() - .5) * 19; if (!inBoard(x, z)) return [x, z]; } return [9.5, -7.5]; };
    // 更多荷葉(兩種綠色)與荷花(粉、白)
    for (let i = 0; i < 26; i++) { const [x, z] = spot(); const g = outlined(new THREE.CylinderGeometry(.5 + r3() * .5, .55 + r3() * .4, .07, 24), i % 3 ? 0x74d68f : 0x5fc27d, 1.06); g.position.set(x, -.11, z); g.rotation.y = r3() * 6; scene.add(g);
      if (i % 4 === 0) { const fl = new THREE.Group(), col = i % 8 === 0 ? 0xffffff : 0xffb3d1;
        for (let k = 0; k < 8; k++) { const a = k * .785, pt = new THREE.Mesh(new THREE.ConeGeometry(.11, .38, 8), new THREE.MeshToonMaterial({ color: col, gradientMap: gm })); pt.position.set(Math.cos(a) * .12, .17, Math.sin(a) * .12); pt.rotation.set(Math.sin(a) * .8, 0, -Math.cos(a) * .8); fl.add(pt); }
        const ct = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe08a })); ct.position.y = .15; fl.add(ct); fl.position.set(x, -.04, z); scene.add(fl); } }
    // 蘆葦叢與香蒲(會隨風輕輕擺動)
    const reedMat = [0x4fae6a, 0x62c27c, 0x3f9a5c].map(c => new THREE.MeshToonMaterial({ color: c, gradientMap: gm })), cat = new THREE.MeshToonMaterial({ color: 0x8a5a33, gradientMap: gm });
    for (let i = 0; i < 12; i++) { const [x, z] = spot(), grp = new THREE.Group(); grp.position.set(x, -.15, z);
      for (let k = 0; k < 7; k++) { const h = 1.1 + r3() * 1.2, st = new THREE.Mesh(new THREE.CylinderGeometry(.015, .03, h, 5), reedMat[k % 3]); st.position.set((r3() - .5) * .35, h / 2, (r3() - .5) * .35); st.rotation.z = (r3() - .5) * .3; grp.add(st);
        if (k % 3 === 0) { const hd = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .3, 8), cat); hd.position.set(st.position.x + Math.sin(st.rotation.z) * -h / 2, h + .08, st.position.z); hd.rotation.z = st.rotation.z; grp.add(hd); } }
      scene.add(grp); const ph = r3() * 6; anim.push(t => { grp.rotation.z = Math.sin(t * 1.1 + ph) * .05; grp.rotation.x = Math.cos(t * .9 + ph) * .04; }); }
    // 岸石與石燈籠(暖色光暈,不另外加光源以免拖慢畫面)
    for (let i = 0; i < 10; i++) { const [x, z] = spot(), rk = outlined(new THREE.IcosahedronGeometry(.3 + r3() * .35, 0), i % 2 ? 0x9db8b0 : 0xb5c7bd, 1.07); rk.position.set(x, -.05, z); rk.scale.y = .65; rk.rotation.set(r3(), r3() * 6, 0); scene.add(rk); }
    [[-8.3, -6.6], [8.4, -6.4], [-8.4, 6.2], [8.3, 6.3]].forEach(([x, z], i) => { const L = new THREE.Group(), st = 0xc9d3cf;
      [[.34, .14, .34, 0], [.12, .55, .12, .35], [.3, .08, .3, .66]].forEach(([w, h, d, y]) => { const b = outlined(new THREE.BoxGeometry(w, h, d), st, 1.08); b.position.y = y; L.add(b); });
      const box = new THREE.Mesh(new THREE.BoxGeometry(.2, .24, .2), new THREE.MeshBasicMaterial({ color: 0xffd27a })); box.position.y = .86; L.add(box);
      const roof = outlined(new THREE.ConeGeometry(.3, .24, 4), 0x8aa39b, 1.08); roof.position.y = 1.12; roof.rotation.y = Math.PI / 4; L.add(roof);
      L.position.set(x, -.02, z); scene.add(L); const hs = halo(new THREE.Vector3(x, .86, z), 0xffc46b, 1.5); anim.push(t => { hs.userData.s = 1.4 + Math.sin(t * 2 + i) * .15; }); });
    // 錦鯉:繞著棋盤外圍悠游,身體隨游動擺尾
    [[8.4, 6.7, .16, 0, 0xff8a3d], [7.8, 6.1, -.13, 2.1, 0xfff1e0], [8.8, 7.2, .1, 4, 0xffc23d]].forEach(([rx, rz, sp, ph, col], i) => { const k = new THREE.Group(), bd = outlined(new THREE.SphereGeometry(.2, 14, 10), col, 1.08); bd.scale.set(.8, .45, 2.2); k.add(bd);
      const tl = outlined(new THREE.ConeGeometry(.14, .42, 4), col, 1.08); tl.rotation.x = -Math.PI / 2; tl.position.z = -.58; tl.scale.set(1, .25, 1); k.add(tl);
      const spot2 = new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 6), new THREE.MeshToonMaterial({ color: i === 1 ? 0xff6a3d : 0xffffff, gradientMap: gm })); spot2.scale.set(1, .4, 1.6); spot2.position.set(0, .07, .02); k.add(spot2);
      scene.add(k); anim.push(t => { const a = ph + t * sp, x = Math.cos(a) * rx, z = Math.sin(a) * rz, dx = -Math.sin(a) * rx * Math.sign(sp), dz = Math.cos(a) * rz * Math.sign(sp);
        k.position.set(x, -.12 + Math.sin(t * 2 + i) * .02, z); k.rotation.y = Math.atan2(dx, dz); tl.rotation.z = Math.sin(t * 6 + i) * .35; }); });
    // 花瓣:水面上漂浮的粉色花瓣、空中飄落的櫻花瓣
    const petalTex = (() => { const [c, x] = cv2(32, 32); x.fillStyle = '#ffc2d8'; x.beginPath(); x.ellipse(16, 16, 11, 7, .6, 0, 7); x.fill(); x.fillStyle = '#ff9ec0'; x.beginPath(); x.ellipse(13, 14, 6, 3, .6, 0, 7); x.fill(); return tex(c); })();
    const mkPetals = (n, y0, y1, size) => { const pos = new Float32Array(n * 3), st = Array.from({ length: n }, () => ({ x: rnd(-11, 11), y: rnd(y0, y1), z: rnd(-9, 9), p: rnd(0, 6.3), v: rnd(.2, .5) }));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: petalTex, size, transparent: true, depthWrite: false, alphaTest: .05 })); pts.frustumCulled = false; scene.add(pts);
      return { pts, step: (t, dt) => { for (let i = 0; i < n; i++) { const q = st[i]; q.x += dt * .22 * q.v + Math.sin(t * .7 + q.p) * dt * .25; if (y1 > y0 + .5) { q.y -= dt * q.v * .9; if (q.y < 0) q.y = y1; q.z += Math.cos(t * .6 + q.p) * dt * .3; } if (q.x > 11) q.x = -11; pos.set([q.x, q.y, q.z], i * 3); } g.attributes.position.needsUpdate = true; } }; };
    const onWater = mkPetals(46, -.16, -.16, .26), falling = mkPetals(34, 0, 5, .3); anim.push(onWater.step, falling.step); W_PETALS = [onWater.pts, falling.pts];
  }

  // 卡堆:機會、命運、25 疊題目卡(依剩餘題數增減)
  function stack(n, w, d, color, y0 = .13) { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const c = outlined(new THREE.BoxGeometry(w, .045, d), color, 1.05);
    c.position.set(rnd(-.02, .02), y0 + i * .05, rnd(-.02, .02)); c.rotation.y = rnd(-.06, .06); g.add(c); } return g; }
  const deck = { chance: stack(7, .9, .6, 0x8fd99a), fate: stack(7, .9, .6, 0xf08a8a), q: [] };
  deck.chance.position.set(-1.9, 0, .7); deck.fate.position.set(1.9, 0, .7); scene.add(deck.chance, deck.fate);
  const SPECIAL = new Set([0, 4, 12, 21, 29, 8, 16, 25, 31]);   // 起點、機會格、命運格沒有題目卡堆
  for (let i = 0; i < 34; i++) { if (SPECIAL.has(i)) continue; const [r, c] = PS[i];
    const dx = c === 0 ? 1 : c === 9 ? -1 : 0, dz = r === 0 ? 1 : r === 8 ? -1 : 0;
    deck.q[i] = stack(3, .5, .36, 0x9ec9ff); deck.q[i].position.copy(pad3(i)).add(new THREE.Vector3(dx * .8, 0, dz * .8)); scene.add(deck.q[i]); }

  // 奶蛙棋子:圓潤身體、大眼、腮紅、四肢,顏色 + 號碼徽章區分
  function makeFrog(i) {
    const g = new THREE.Group(), body = outlined(new THREE.SphereGeometry(.28, 22, 16), COL[i]); body.scale.set(1, .75, 1.1); body.position.y = .22; g.add(body);
    [-.12, .12].forEach(x => { const e = outlined(new THREE.SphereGeometry(.085, 14, 10), 0xffffff); e.position.set(x, .43, .12); g.add(e);
      const p = new THREE.Mesh(new THREE.SphereGeometry(.04, 10, 8), new THREE.MeshBasicMaterial({ color: INK })); p.position.set(x, .44, .19); g.add(p); });
    [-.17, .17].forEach(x => { const ch = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff9aa8 })); ch.position.set(x, .3, .26); g.add(ch); });
    [[-.2, -.15], [.2, -.15], [-.2, .17], [.2, .17]].forEach(([x, z]) => { const l = outlined(new THREE.BoxGeometry(.11, .1, .22), COL[i]); l.position.set(x, .07, z); g.add(l); });
    const [c, x] = cv2(64, 64); x.fillStyle = COL[i]; x.beginPath(); x.arc(32, 32, 29, 0, 7); x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = '#fff'; x.font = 'bold 38px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i + 1, 32, 35);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), depthTest: false })); s.scale.set(.36, .36, 1); s.position.y = .88; s.renderOrder = 5; g.add(s);
    g.userData = { at: 0, moving: false }; scene.add(g); return g;
  }
  let frogs = [];
  const frogPos = (pid, i) => pad3(i).add(new THREE.Vector3(OFF[pid][0], .13, OFF[pid][1]));

  // 骰子(掛在相機前方,畫面中央大顆顯示)與卡牌(同樣掛在相機前方)
  const diceRig = new THREE.Group(); diceRig.position.set(0, -.1, -6); diceRig.visible = false; cam.add(diceRig);
  const PIPS = { 1: [[.5, .5]], 2: [[.25, .25], [.75, .75]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.25, .25], [.75, .25], [.25, .75], [.75, .75]],
    5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.3, .22], [.7, .22], [.3, .5], [.7, .5], [.3, .78], [.7, .78]] };
  const faceMat = n => { const [c, x] = cv2(128, 128); x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#e0a21a'; x.lineWidth = 8; x.strokeRect(4, 4, 120, 120);
    x.fillStyle = n === 1 ? '#e8505b' : '#173d3d'; PIPS[n].forEach(([a, b]) => { x.beginPath(); x.arc(a * 128, b * 128, n === 1 ? 17 : 12, 0, 7); x.fill(); });
    return new THREE.MeshToonMaterial({ map: tex(c), gradientMap: gm, emissive: new THREE.Color(0) }); };
  // BoxGeometry 面序 +x,-x,+y,-y,+z,-z → 3,4,1,6,2,5
  const dice = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), [3, 4, 1, 6, 2, 5].map(faceMat)); diceRig.add(dice);
  const diceEdge = new THREE.Mesh(dice.geometry, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); diceEdge.scale.setScalar(1.05); dice.add(diceEdge);
  // 骰子掛在相機前,玩家看到的是朝向相機的 +z 面;下表把各點數的面轉到 +z
  const DICE_UP = { 1: [Math.PI / 2, 0, 0], 2: [0, 0, 0], 3: [0, -Math.PI / 2, 0], 4: [0, Math.PI / 2, 0], 5: [Math.PI, 0, 0], 6: [-Math.PI / 2, 0, 0] };

  const cardRig = new THREE.Group(); cardRig.position.set(0, 0, -5); cardRig.visible = false; cam.add(cardRig);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.75), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: cardTex('荷', '#bfe8c8') }));
  const cardEdge = new THREE.Mesh(new THREE.PlaneGeometry(2.88, 1.83), new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide })); cardEdge.position.z = -.01;
  cardRig.add(cardEdge, card);
  function cardTex(txt, bg, icon = '') { const [c, x] = cv2(640, 400); x.fillStyle = bg; x.fillRect(0, 0, 640, 400); x.strokeStyle = '#2f9e63'; x.lineWidth = 16; x.strokeRect(8, 8, 624, 384);
    x.fillStyle = '#173d3d'; x.textAlign = 'center'; x.font = 'bold 44px sans-serif'; const L = txt.match(/.{1,11}/g) || ['']; if (icon) { x.font = '56px sans-serif'; x.fillText(icon, 320, 70); x.font = 'bold 44px sans-serif'; }
    L.forEach((l, i) => x.fillText(l, 320, 215 + (i - (L.length - 1) / 2) * 60)); return tex(c); }
  const setCard = (txt, bg, icon) => { if (card.material.map) card.material.map.dispose(); card.material.map = cardTex(txt, bg, icon); card.material.needsUpdate = true; };

  // 基本相機(斜俯視約 45° / 頂視),視窗改變時依棋盤包圍盒重新取景
  const look = new THREE.Vector3(0, 0, .2), goal = { p: new THREE.Vector3(), l: new THREE.Vector3(0, 0, .2) };
  const W = { THREE, scene, cam, R, pads, sun, dust, lotus, camSpeed: 5, deck, frogs, dice, diceRig, cardRig, card, setCard, cardTex, bulb, bridgeLamp, look, goal, DICE_UP, pad3, frogPos, COL, KC, S: null, pulse, burst,
    dist: 14, top: false, auto: true, onFrame: [], stage, canvas, busy: false };
  W.petals = W_PETALS;
  W.home = () => { const d = W.dist; goal.p.set(0, W.top ? d : d * .72, W.top ? .01 : d * .72); goal.l.set(0, 0, .2); };
  W.closeup = pos => { if (!W.auto) return; goal.p.set(pos.x * .6, 4.6, pos.z * .6 + 5.2); goal.l.copy(pos); };
  W.setView = top => { W.top = top; W.home(); };
  W.fit = () => { const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const t = Math.tan(cam.fov * Math.PI / 360); W.dist = Math.max(12 / (2 * t * cam.aspect), 11 / (2 * t)) * 1.1; W.home(); };
  addEventListener('resize', W.fit);

  // 依狀態對齊:棋子位置、格子變色(棋子所在格用該玩家顏色發光)、卡堆高度、骰子與題卡可見
  W.paint = () => { const S = W.S; if (!S) return; pads.forEach((p, i) => { const who = S.players.findIndex(q => q.pos === i), m = p.body.material;
    m.emissive.set(who >= 0 ? COL[who] : 0x000000); m.emissiveIntensity = who >= 0 ? .55 : 0; }); };
  W.sync = S => {
    W.S = S;
    S.kinds.forEach((k, i) => { pads[i].body.material.color.setHex(KC[k]); pads[i].lab.material.map = labelTex(i, k); pads[i].lab.material.needsUpdate = true; });
    if (frogs.length !== S.players.length) { frogs.forEach(f => scene.remove(f)); frogs = S.players.map((_, i) => makeFrog(i)); W.frogs = frogs; }
    S.players.forEach((p, i) => { frogs[i].position.copy(frogPos(i, p.pos)); frogs[i].userData.at = p.pos; });
    W.paint();
    deck.q.forEach((d, i) => { if (d) { const n = Math.min(3, Math.ceil(S.counts[i] / 2)); d.children.forEach((c, k) => { c.visible = k < n; }); d.visible = n > 0; } });
    diceRig.visible = S.phase === 'roll' && !S.over; cardRig.visible = S.phase === 'answer' && !S.over;
    if (cardRig.visible) { setCard(S.question, '#fffbe6', '📝'); cardRig.position.set(0, 0, -5); cardRig.scale.setScalar(1); card.scale.x = 1; }
    W.home();
  };

  // 動畫迴圈:相機緩動、棋子待機呼吸、水波、蓮燈閃動、浮塵
  let t0 = performance.now(), last = t0;
  (function loop(now) {
    const t = (now - t0) / 1000, dt = Math.min(.1, (now - last) / 1000); last = now;
    cam.position.lerp(goal.p, Math.min(1, dt * W.camSpeed)); look.lerp(goal.l, Math.min(1, dt * W.camSpeed)); cam.lookAt(look);
    frogs.forEach((f, i) => { if (!f.userData.moving) f.scale.y = 1 + Math.sin(t * 3 + i) * .03; });
    ripples.forEach(r => { const u = r.userData; u.t += dt * .5; const k = u.t % 3 / 3; r.position.x = u.x; r.position.z = u.z; r.scale.setScalar(1 + k * 3); r.material.opacity = (1 - k) * .35; });
    lotus.forEach((l, i) => { l.intensity = .75 + Math.sin(t * 2.3 + i * 1.7) * .15; });
    dust.rotation.y = t * .01; dust.position.y = Math.sin(t * .4) * .15;
    waterTex.offset.set(t * .012, t * .007);
    halos.forEach((h, i) => h.scale.setScalar(h.userData.s * (1 + Math.sin(t * 2.3 + i * 1.7) * .12)));
    fireflies.visible = dust.visible;      // 省電模式會關閉浮塵,螢火蟲一起關
    for (let i = 0; i < FF; i++) { const s = ffS[i]; ffP[i * 3] = s.x + Math.sin(t * s.s + s.p) * .8; ffP[i * 3 + 1] = s.y + Math.sin(t * s.s * 1.7 + s.p) * .4; ffP[i * 3 + 2] = s.z + Math.cos(t * s.s + s.p) * .8; }
    fireflies.geometry.attributes.position.needsUpdate = true; fireflies.material.opacity = .6 + Math.sin(t * 3) * .3;
    for (let i = 0; i < SP; i++) if (spL[i] > 0) { const j = i * 3, k = 1 - dt * 1.5; spL[i] -= dt * 1.6; spV[j + 1] -= 5 * dt;
      spP[j] += spV[j] * dt; spP[j + 1] += spV[j + 1] * dt; spP[j + 2] += spV[j + 2] * dt; spC[j] *= k; spC[j + 1] *= k; spC[j + 2] *= k; if (spL[i] <= 0) spP[j + 1] = -100; }
    sparksGeo.attributes.position.needsUpdate = true; sparksGeo.attributes.color.needsUpdate = true;
    rings.forEach(m => { const u = m.userData; if (u.age >= 1) { m.visible = false; return; } u.age += dt * 1.4; m.scale.setScalar(1 + u.age * 3); m.material.opacity = Math.max(0, 1 - u.age) * .8; });
    { const S = W.S, f = S && frogs[S.cur]; marker.visible = !!f && !S.over;   // 目前輪到的玩家頭上有旋轉的箭頭與光暈
      if (marker.visible) { marker.position.set(f.position.x, f.position.y + 1.3 + Math.sin(t * 4) * .08, f.position.z); marker.rotation.y = t * 2; const c = COL[S.cur]; arrow.material.color.set(c); mglow.material.color.set(c); } }
    if (diceRig.visible && !W.busy) { dice.rotation.set(.5 + Math.sin(t) * .1, t * .5, .2); diceRig.position.y = -.1 + Math.sin(t * 2) * .05; }
    anim.forEach(f => f(t, dt)); W.onFrame.forEach(f => f(t, dt)); R.render(scene, cam); requestAnimationFrame(loop);
  })(t0);
  W.fit(); look.copy(goal.l); cam.position.copy(goal.p);
  return W;
}
