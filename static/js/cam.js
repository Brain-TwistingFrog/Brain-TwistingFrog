// V4:運鏡與品質。開場推近、跳過、省電模式。(自動運鏡開關與視角切換在 main.js / scene3d.js)
export function attachCamera(W, D) {
  const NORMAL = W.camSpeed;
  let opening = false, timer = 0;
  const end = () => { opening = false; clearTimeout(timer); W.camSpeed = NORMAL; };
  return {
    // 鏡頭從遠處荷塘全景緩緩推近到棋盤,約 3 秒
    opening() {
      end(); opening = true; W.home();
      W.cam.position.set(0, W.dist * 2.4, W.dist * 1.9); W.look.set(0, 0, .2);
      W.camSpeed = 1.3;
      timer = setTimeout(end, 3200);
    },
    skipOpening() { if (!opening) return; end(); W.cam.position.copy(W.goal.p); W.look.copy(W.goal.l); },
    // 省電模式:降低解析度、關閉浮塵、彩帶減量(fx.js 讀 W.low)
    toggleLow() {
      W.low = !W.low;
      W.R.setPixelRatio(W.low ? 1 : Math.min(devicePixelRatio || 1, 1.75));
      W.dust.visible = !W.low; (W.petals || []).forEach(p => { p.visible = !W.low; }); W.fit();
      return W.low;
    },
  };
}
