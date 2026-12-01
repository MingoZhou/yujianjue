// 手势御剑：把摄像头里的手变成游戏输入（御剑诀新增）。
//   移动手        → 视角转动（与手同步，像用手拖着视线走）；手到标定框边缘时持续转向
//   捏合（拇指+食指）按住 → 施法按住（相当于鼠标左键）；捏合拖动再松开 → 剑气斩（Cleave 时拖出斩线）
//   结剑指（食指中指并拢）→ 换下一式
// 每来一帧摄像头画面就推理一次（tracker.js），光标经 One Euro 滤波 + 少量预测，左下角小窗画出关键点与标定框。
import { OneEuro } from './filters.js';
import { GestureClassifier, GESTURE_NAMES } from './gestures.js';

const CAL_KEY = 'yujianjue.calibration.v1';
const DEFAULT_CAL = { x0: 0.2, x1: 0.8, y0: 0.15, y1: 0.75 };
const CONNECTIONS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
// 标定框宽度对应的转角（弧度）：横向约 100°，纵向约 60°
const GAIN_X = 1.75, GAIN_Y = 1.05;
// 手进入边缘带后的持续转向速度（弧度/秒）
const EDGE = 0.1, EDGE_SPEED = 1.8;

export class HandControl {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.cls = new GestureClassifier();
    this.fx = new OneEuro(1.2, 0.08); this.fy = new OneEuro(1.2, 0.08);
    this.cal = this._loadCal();
    this.visible = false; this.gesture = 'none';
    this.cursor = { x: 0.5, y: 0.5 };
    this.look = { x: 0, y: 0 };      // 累积的视角增量，主循环读取后清零
    this.pinch = false;
    this.spellStep = 0;
    this.predictMs = 16;
    this.calibrating = null;
    this._prev = null; this._lastT = 0; this._lostSince = 0; this._prevGesture = 'none'; this._jzT = 0;
    this.onCalibrated = null;
  }
  _loadCal() { try { const c = JSON.parse(localStorage.getItem(CAL_KEY)); if (c && c.x1 > c.x0 && c.y1 > c.y0) return c; } catch { /* 无 */ } return { ...DEFAULT_CAL }; }
  _saveCal() { try { localStorage.setItem(CAL_KEY, JSON.stringify(this.cal)); } catch { /* 无 */ } }
  startCalibration(ms = 4500) { this.calibrating = { t0: performance.now(), dur: ms, minX: 1, maxX: 0, minY: 1, maxY: 0, n: 0 }; }
  get calibrationProgress() { const c = this.calibrating; return c ? Math.min(1, (performance.now() - c.t0) / c.dur) : 0; }

  /** 主循环每帧调用：取走这段时间的视角增量，并加上边缘持续转向。 */
  take(dt) {
    const out = { look: { x: this.look.x, y: this.look.y }, cast: this.visible && !this.calibrating ? this.pinch : false, spell: this.spellStep, visible: this.visible };
    this.look.x = this.look.y = 0; this.spellStep = 0;
    if (this.visible && !this.calibrating) {
      const c = this.cursor;
      if (c.x > 1 - EDGE) out.look.x += ((c.x - (1 - EDGE)) / EDGE) * EDGE_SPEED * dt;
      if (c.x < EDGE) out.look.x -= ((EDGE - c.x) / EDGE) * EDGE_SPEED * dt;
      if (c.y > 1 - EDGE) out.look.y += ((c.y - (1 - EDGE)) / EDGE) * EDGE_SPEED * 0.5 * dt;
      if (c.y < EDGE) out.look.y -= ((EDGE - c.y) / EDGE) * EDGE_SPEED * 0.5 * dt;
    }
    return out;
  }

  handle(res, now) {
    const dt = this._lastT ? (now - this._lastT) / 1000 : 1 / 30;
    this._lastT = now;
    const lm = res.landmarks?.[0], wl = res.worldLandmarks?.[0];
    if (!lm || !wl) {
      if (this.visible && !this._lostSince) this._lostSince = now;
      if (this._lostSince && now - this._lostSince > 160) this._lost();
      this._draw(null);
      return;
    }
    this._lostSince = 0;
    const g = this.cls.update(wl);
    // 光标：食指指尖，捏合时渐变到拇指与食指的中点（捏合不会让光标跳）；镜像，像照镜子
    const k = Math.max(0, Math.min(1, (0.5 - g.pinchD) / 0.25));
    const ax = lm[8].x + ((lm[4].x + lm[8].x) / 2 - lm[8].x) * k, ay = lm[8].y + ((lm[4].y + lm[8].y) / 2 - lm[8].y) * k;
    const rx = 1 - ax, ry = ay;
    if (this.calibrating) this._calibrate(rx, ry, now);
    const c = this.cal;
    let x = this.fx.filter((rx - c.x0) / (c.x1 - c.x0), dt), y = this.fy.filter((ry - c.y0) / (c.y1 - c.y0), dt);
    x += this.fx.v * (this.predictMs / 1000) * 0.6; y += this.fy.v * (this.predictMs / 1000) * 0.6;
    x = Math.max(-0.1, Math.min(1.1, x)); y = Math.max(-0.1, Math.min(1.1, y));
    if (this._prev && this.visible && !this.calibrating) {
      // 边缘带内不再叠加位移转向，避免出框时视角猛跳
      const cx = (v) => Math.max(0, Math.min(1, v));
      this.look.x += (cx(x) - cx(this._prev.x)) * GAIN_X;
      this.look.y += (cx(y) - cx(this._prev.y)) * GAIN_Y;
    }
    this._prev = { x, y };
    this.cursor.x = x; this.cursor.y = y;
    this.visible = true;
    this.pinch = g.gesture === 'pinch';
    if (g.gesture === 'jianzhi' && this._prevGesture !== 'jianzhi' && now - this._jzT > 450) { this._jzT = now; this.spellStep = 1; }
    this._prevGesture = g.gesture;
    this.gesture = g.gesture;
    this._draw({ lm, g });
  }

  _lost() { this.visible = false; this.pinch = false; this.gesture = 'none'; this._prevGesture = 'none'; this._prev = null; this.cls.reset(); this.fx.reset(); this.fy.reset(); }

  _calibrate(rx, ry, now) {
    const c = this.calibrating;
    c.minX = Math.min(c.minX, rx); c.maxX = Math.max(c.maxX, rx); c.minY = Math.min(c.minY, ry); c.maxY = Math.max(c.maxY, ry); c.n++;
    if (now - c.t0 < c.dur) return;
    const w = c.maxX - c.minX, h = c.maxY - c.minY, ok = c.n > 20 && w > 0.15 && h > 0.12;
    if (ok) { this.cal = { x0: c.minX + w * 0.08, x1: c.maxX - w * 0.08, y0: c.minY + h * 0.08, y1: c.maxY - h * 0.08 }; this._saveCal(); }
    this.calibrating = null; this._prev = null;
    this.onCalibrated?.(ok);
  }

  _draw(data) {
    const cv = this.canvas, g = this.ctx, W = cv.width, H = cv.height, u = W / 320;
    g.clearRect(0, 0, W, H);
    const X = (x) => (1 - x) * W, Y = (y) => y * H;
    const c = this.calibrating ? { x0: this.calibrating.minX, x1: this.calibrating.maxX, y0: this.calibrating.minY, y1: this.calibrating.maxY } : this.cal;
    g.save();
    g.strokeStyle = this.calibrating ? 'rgba(255,214,120,0.95)' : 'rgba(255,230,170,0.6)'; g.lineWidth = 2 * u;
    g.setLineDash(this.calibrating ? [] : [6 * u, 5 * u]);
    if (c.x1 > c.x0) g.strokeRect(c.x0 * W, c.y0 * H, (c.x1 - c.x0) * W, (c.y1 - c.y0) * H);
    g.restore();
    g.font = `${14 * u}px "Noto Serif SC","Songti SC","SimSun",serif`;
    if (!data) { g.fillStyle = 'rgba(255,240,210,0.9)'; g.textAlign = 'center'; g.fillText('把手举到镜头前', W / 2, H / 2); return; }
    const { lm, g: info } = data;
    g.lineCap = 'round'; g.shadowColor = 'rgba(255,210,120,0.9)'; g.shadowBlur = 8 * u;
    g.strokeStyle = 'rgba(255,250,235,0.95)'; g.lineWidth = 3 * u;
    g.beginPath(); for (const [a, b] of CONNECTIONS) { g.moveTo(X(lm[a].x), Y(lm[a].y)); g.lineTo(X(lm[b].x), Y(lm[b].y)); } g.stroke();
    g.shadowBlur = 0;
    for (let i = 0; i < 21; i++) { const tip = i % 4 === 0 && i > 0; g.fillStyle = tip ? '#ffd36e' : '#fff'; g.beginPath(); g.arc(X(lm[i].x), Y(lm[i].y), (tip ? 4.5 : 3) * u, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = info.gesture === 'pinch' ? '#7ff3ff' : '#ffd36e'; g.lineWidth = 2.5 * u;
    g.beginPath(); g.arc(X(lm[8].x), Y(lm[8].y), (info.gesture === 'pinch' ? 8 : 11) * u, 0, Math.PI * 2); g.stroke();
    g.textAlign = 'left'; g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(8 * u, H - 30 * u, 108 * u, 22 * u);
    g.fillStyle = '#ffe6a8'; g.fillText('手势：' + (GESTURE_NAMES[info.gesture] || '—'), 13 * u, H - 13 * u);
  }
}
