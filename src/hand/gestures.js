// 基于 21 个关键点的手势判别
const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };

const FINGERS = { index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };

export function fingerExtended(w, [mcp, pip, dip, tip]) {
  const a = norm(sub(w[pip], w[mcp])), b = norm(sub(w[tip], w[pip]));
  const straight = dot(a, b) > 0.55;
  const far = d3(w[0], w[tip]) > d3(w[0], w[pip]) * 1.12;
  return straight && far;
}

export const GESTURE_NAMES = { jianzhi: '剑指', point: '指点', pinch: '捏合', palm: '张掌', fist: '握拳', other: '—', none: '未检测到手' };

export class GestureClassifier {
  constructor() { this.pinched = false; this.stable = 'none'; this._cand = 'none'; this._candN = 0; }
  update(world) {
    const scale = d3(world[0], world[5]) + d3(world[5], world[9]) * 0.5;
    const pinchD = d3(world[4], world[8]) / scale;
    // 迟滞阈值，避免捏合边界抖动
    if (!this.pinched && pinchD < 0.3) this.pinched = true;
    else if (this.pinched && pinchD > 0.45) this.pinched = false;
    const ext = {};
    for (const [k, v] of Object.entries(FINGERS)) ext[k] = fingerExtended(world, v);
    let g = 'other';
    if (this.pinched) g = 'pinch';
    else if (ext.index && ext.middle && !ext.ring && !ext.pinky) g = 'jianzhi';
    else if (ext.index && !ext.middle && !ext.ring && !ext.pinky) g = 'point';
    else if (ext.index && ext.middle && ext.ring && ext.pinky) g = 'palm';
    else if (!ext.index && !ext.middle && !ext.ring && !ext.pinky) g = 'fist';
    // 捏合即时生效（低延迟），其余手势需连续 2 帧确认
    if (g === 'pinch' || g === this.stable) { this.stable = g; this._candN = 0; }
    else if (g === this._cand) { if (++this._candN >= 2) { this.stable = g; this._candN = 0; } }
    else { this._cand = g; this._candN = 1; }
    return { gesture: this.stable, raw: g, pinchD, ext };
  }
  reset() { this.pinched = false; this.stable = 'none'; }
}
