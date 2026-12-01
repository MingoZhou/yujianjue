// 御剑诀 · 天庭：远处天上的仙宫。
// 浮在云海上的仙岛，岛上是汉白玉台基、红柱金顶的宫阙：凌霄宝殿、九层宝塔、圆形的祈年式三重檐殿、南天门牌坊；
// 岛与岛之间架着虹桥，岛边垂下飞瀑，岛下是翻涌的云海；宝殿身后一轮缓缓转动的八卦金光法阵，天上放出祥光。
// 它们都很远、很大，只为看，不为碰：不进物理，不投影子，也不受法术影响（只随天光明暗）。
import * as THREE from 'three';
import { AIR } from '../air.js';
import { rng } from '../noise.js';
import { knead, smooth } from '../shape.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
// 天庭的中心，在路的前方偏右的天上（从村口看去，雪山在左，天庭在右）
export const COURT = V(450, 0, -1020);
const HOME = V(0, 0, -4);
// 天庭的坐标系：F 朝向草地，R 是从草地望去的右手
const F = V(HOME.x - COURT.x, 0, HOME.z - COURT.z).normalize(), R = V(-F.z, 0, F.x).negate();
const FACE = Math.atan2(F.x, F.z);
// (整个天庭再低一些，从草地平视就能看全)
const LIFT = -70;
const at = (lx, y, lz) => COURT.clone().addScaledVector(R, lx).addScaledVector(F, lz).setY(y + LIFT);
/** 法阵的中心：凌霄宝殿身后。天空的祥光从这里放出。 */
export const HALO = at(0, 520, -150);
export const HALO_R = 250;

const WHITE = '#ece6d8', MARBLE = '#d9d3c6', RED = '#a8291f', DEEPRED = '#6e1a16', GOLD = '#e3aa38', BLUE = '#2b5878', TEAL = '#2f7a6a', SKYBLUE = '#2f58a8', ROCK = '#8a8796', DARK = '#1d2a44';

// ---------------------------------------------------------------------------------------------------------- 造型
/** 收集一块块造型，合成一个网格。kind: 0 彩画 1 柱廊 2 金瓦 3 岛石 4 汉白玉 5 树 6 蓝瓦 7 匾。glow：自发光。 */
function collector() {
  const P = [], N = [], C = [], K = [], L = [], col = new THREE.Color(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  return {
    add(g, colour, kind, m, glow = 0, p1 = 0) {
      if (!g.attributes.normal) g.computeVertexNormals();
      if (g.index) g = g.toNonIndexed();
      const p = g.attributes.position, n = g.attributes.normal;
      col.set(colour); nm.getNormalMatrix(m);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i); L.push(v.x, v.y, v.z); v.applyMatrix4(m); P.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
        C.push(col.r, col.g, col.b); K.push(kind, glow, p1, 0);
      }
    },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setAttribute('kk', new THREE.Float32BufferAttribute(K, 4));
      g.setAttribute('loc', new THREE.Float32BufferAttribute(L, 3));
      g.computeBoundingSphere();
      return g;
    },
  };
}
const Q = new THREE.Quaternion(), S1 = V(1, 1, 1);
const M = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), Q.setFromAxisAngle(V(0, 1, 0), ry).clone(), s === 1 ? S1 : V(s, s, s));
/** 在某处、朝某向的局部坐标里再挪一点 */
const sub = (base, x, y, z, ry = 0) => base.clone().multiply(M(x, y, z, ry));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** 庑殿顶（四坡，正脊，四角起翘），或一圈腰檐（tMax < 1）。W 宽、D 深、H 高、lift 翼角起翘。底在 y = 0。 */
function roof(W, D, H, lift, tMax = 1, rows = 10, per = 14) {
  const pos = [], idx = [], ring = per * 4;
  for (let i = 0; i <= rows; i++) {
    const t = (i / rows) * tMax, a = W / 2 - (t * D) / 2, b = (D / 2) * (1 - t), Cn = [[a, b], [-a, b], [-a, -b], [a, -b]];
    for (let j = 0; j < ring; j++) {
      const s = j / per, k = Math.floor(s) % 4, f = s - Math.floor(s), p0 = Cn[k], p1 = Cn[(k + 1) % 4];
      const corner = Math.max(0, 1 - (Math.min(f, 1 - f) * 2) / 0.4) ** 2, out = 1 + 0.05 * corner * (1 - t) ** 2;
      pos.push((p0[0] + (p1[0] - p0[0]) * f) * out, H * t ** 1.6 + lift * corner * (1 - t / tMax) ** 2.4, (p0[1] + (p1[1] - p0[1]) * f) * out);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < ring; j++) { const a = i * ring + j, b = i * ring + ((j + 1) % ring), c = a + ring, d = b + ring; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // (面朝上：若算出来朝下，翻过来)
  if (g.attributes.normal.getY(Math.floor(rows / 2) * ring + 3) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
/** 圆攒尖顶（祈年殿那样的圆顶）：凹曲的圆锥。 */
function roundRoof(r, H, rTop = 0) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(Math.max(0.001, r - (r - rTop) * t), H * t ** 1.7 - (i === 0 ? H * 0.04 : 0))); }
  const g = new THREE.LatheGeometry(pts.reverse(), 40);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------------------------------------- 建筑
function terrace(b, base, W, D, H, steps = 3) {
  let y = 0;
  for (let i = 0; i < steps; i++) {
    const k = 1 - 0.09 * i, h = H / steps;
    b.add(box(W * k, h, D * k), i % 2 ? MARBLE : WHITE, 4, sub(base, 0, y + h / 2, 0));
    // (栏杆：一圈细白边)
    b.add(box(W * k - 1, h * 0.25, 1.2), WHITE, 4, sub(base, 0, y + h + h * 0.12, (D * k) / 2 - 0.8));
    b.add(box(W * k - 1, h * 0.25, 1.2), WHITE, 4, sub(base, 0, y + h + h * 0.12, -(D * k) / 2 + 0.8));
    y += h;
  }
  // 正面的御道台阶
  b.add(box(W * 0.16, H * 0.9, H * 1.6), MARBLE, 4, sub(base, 0, H * 0.42, D / 2 + H * 0.6).multiply(new THREE.Matrix4().makeRotationX(-0.5)));
  return y;
}
/** 一座殿：柱廊、额枋、（腰檐、上层）、庑殿顶、正脊与鸱吻、匾。 */
function hall(b, base, W, D, colH, roofH, double = true, roofCol = GOLD, roofKind = 2) {
  b.add(box(W, colH, D), RED, 1, sub(base, 0, colH / 2, 0), 0.7, W / Math.max(5, Math.round(W / 11)));
  b.add(box(W * 1.02, colH * 0.13, D * 1.02), BLUE, 0, sub(base, 0, colH * 1.065, 0));
  b.add(box(W * 1.03, colH * 0.05, D * 1.03), TEAL, 0, sub(base, 0, colH * 1.15, 0));
  let y = colH * 1.17, ridgeW;
  const o = Math.max(D * 0.22, 6);
  if (double) {
    b.add(roof(W + 2 * o, D + 2 * o, roofH * 1.2, roofH * 0.32, 0.42), roofCol, roofKind, sub(base, 0, y - 1, 0), 0.08);
    y += roofH * 1.2 * 0.42 ** 1.6 - 2;
    const uw = W * 0.82, ud = D * 0.68, uh = colH * 0.42;
    b.add(box(uw, uh, ud), RED, 1, sub(base, 0, y + uh / 2, 0), 0.8, uw / Math.max(4, Math.round(uw / 11)));
    b.add(box(uw * 1.02, uh * 0.2, ud * 1.02), BLUE, 0, sub(base, 0, y + uh * 1.05, 0));
    // 匾
    b.add(box(uw * 0.16, uh * 0.55, 1.2), DARK, 7, sub(base, 0, y + uh * 0.62, ud / 2 + 0.9), 0.6);
    y += uh * 1.15;
    b.add(roof(uw + 2 * o, ud + 2 * o, roofH, roofH * 0.3), roofCol, roofKind, sub(base, 0, y - 1, 0), 0.08);
    y += roofH - 1;
    ridgeW = uw + 2 * o - (ud + 2 * o);
  } else {
    b.add(box(W * 0.14, colH * 0.3, 1.2), DARK, 7, sub(base, 0, colH * 0.86, D / 2 + 0.9), 0.6);
    b.add(roof(W + 2 * o, D + 2 * o, roofH, roofH * 0.32), roofCol, roofKind, sub(base, 0, y - 1, 0), 0.08);
    y += roofH - 1;
    ridgeW = W + 2 * o - (D + 2 * o);
  }
  // 正脊与两头的鸱吻
  const rh = Math.max(2.5, roofH * 0.08);
  b.add(box(Math.max(ridgeW, 2), rh, rh * 0.7), GOLD, 2, sub(base, 0, y + rh / 2, 0), 0.2);
  for (const e of [-1, 1]) b.add(box(rh * 0.9, rh * 2.6, rh * 0.8), GOLD, 2, sub(base, (e * Math.max(ridgeW, 2)) / 2, y + rh * 1.2, 0), 0.25);
  return y + rh;
}
/** 宝塔：层层收分，每层一圈腰檐，顶上攒尖与金刹。 */
function pagoda(b, base, w0, tiers, tierH) {
  let y = 0;
  b.add(box(w0 * 1.5, tierH * 0.5, w0 * 1.5), WHITE, 4, sub(base, 0, tierH * 0.25, 0));
  y = tierH * 0.5;
  for (let i = 0; i < tiers; i++) {
    const k = 1 - (0.5 * i) / tiers, w = w0 * k, h = tierH * (i ? 0.72 : 1) * (1 - 0.15 * (i / tiers));
    b.add(box(w, h, w), RED, 1, sub(base, 0, y + h / 2, 0), 0.75, w / 3);
    b.add(box(w * 1.03, h * 0.12, w * 1.03), BLUE, 0, sub(base, 0, y + h * 1.04, 0));
    y += h * 1.08;
    const o = w * 0.38;
    b.add(roof(w + 2 * o, w + 2 * o, w * 0.75, w * 0.22, 0.42, 8, 10), GOLD, 2, sub(base, 0, y - 0.6, 0), 0.08);
    y += w * 0.75 * 0.42 ** 1.6 - 0.6;
  }
  const w = w0 * 0.5;
  b.add(roof(w * 1.4, w * 1.4, w * 1.3, w * 0.2), GOLD, 2, sub(base, 0, y, 0), 0.1);
  y += w * 1.3;
  // 金刹：相轮与宝珠
  b.add(new THREE.CylinderGeometry(w * 0.05, w * 0.08, w * 1.6, 8), GOLD, 2, sub(base, 0, y + w * 0.8, 0), 0.5);
  for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(w * (0.2 - 0.025 * i), w * (0.2 - 0.025 * i), w * 0.07, 12), GOLD, 2, sub(base, 0, y + w * (0.25 + 0.2 * i), 0), 0.5);
  b.add(new THREE.SphereGeometry(w * 0.16, 12, 8), '#ffd27a', 2, sub(base, 0, y + w * 1.7, 0), 1.2);
  return y + w * 1.9;
}
/** 祈年殿式的圆殿：三层圆台、三重蓝瓦圆檐、金顶。 */
function roundHall(b, base, r0) {
  let y = 0;
  for (let i = 0; i < 3; i++) { const r = r0 * (1.75 - 0.18 * i), h = r0 * 0.13; b.add(new THREE.CylinderGeometry(r, r * 1.02, h, 40), i % 2 ? MARBLE : WHITE, 4, sub(base, 0, y + h / 2, 0)); y += h; }
  for (let i = 0; i < 3; i++) {
    const r = r0 * (1 - 0.22 * i), h = r0 * (i ? 0.32 : 0.55);
    b.add(new THREE.CylinderGeometry(r * 0.9, r * 0.9, h, 32), RED, 1, sub(base, 0, y + h / 2, 0), 0.75, (r * 0.9 * TAU) / 20);
    b.add(new THREE.CylinderGeometry(r * 0.92, r * 0.92, h * 0.15, 32), BLUE, 0, sub(base, 0, y + h * 1.05, 0));
    y += h * 1.1;
    const rh = r0 * (i === 2 ? 0.75 : 0.28);
    b.add(roundRoof(r * 1.3, rh, i === 2 ? 0 : r * 0.72), SKYBLUE, 6, sub(base, 0, y - 0.5, 0), 0.06);
    y += i === 2 ? rh : rh * 0.55;
  }
  b.add(new THREE.SphereGeometry(r0 * 0.1, 12, 8), GOLD, 2, sub(base, 0, y + r0 * 0.06, 0), 0.9);
  return y + r0 * 0.15;
}
/** 亭：四柱、攒尖。 */
function pavilion(b, base, w, h) {
  b.add(box(w * 1.3, h * 0.12, w * 1.3), WHITE, 4, sub(base, 0, h * 0.06, 0));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(box(w * 0.09, h * 0.75, w * 0.09), RED, 0, sub(base, (sx * w) / 2.3, h * 0.12 + h * 0.375, (sz * w) / 2.3));
  b.add(box(w * 0.98, h * 0.08, w * 0.98), BLUE, 0, sub(base, 0, h * 0.9, 0));
  b.add(roof(w * 1.6, w * 1.6, h * 0.8, h * 0.18), GOLD, 2, sub(base, 0, h * 0.92, 0), 0.1);
  b.add(new THREE.SphereGeometry(w * 0.07, 8, 6), GOLD, 2, sub(base, 0, h * 1.75, 0), 0.8);
}
/** 南天门：三门四柱的大牌坊，汉白玉柱上缠金箍，额枋彩画，中间高、两边低三座金顶，正中一块匾。 */
function gate(b, base, W, H) {
  const xs = [-W / 2, -W / 6, W / 6, W / 2], pw = W * 0.07;
  b.add(box(W * 1.25, H * 0.06, W * 0.32), WHITE, 4, sub(base, 0, H * 0.03, 0));
  for (const x of xs) {
    const h = Math.abs(x) < W / 4 ? H : H * 0.78;
    b.add(box(pw, h, pw), WHITE, 4, sub(base, x, H * 0.06 + h / 2, 0));
    for (const f of [0.3, 0.62, 0.9]) b.add(box(pw * 1.12, H * 0.025, pw * 1.12), GOLD, 2, sub(base, x, H * 0.06 + h * f, 0), 0.3);
    // 柱顶的云纹华表头
    b.add(new THREE.SphereGeometry(pw * 0.75, 10, 8), WHITE, 4, sub(base, x, H * 0.06 + h + pw * 0.4, 0));
    // 夹杆石
    b.add(box(pw * 1.8, H * 0.1, pw * 2.6), MARBLE, 4, sub(base, x, H * 0.11, 0));
  }
  // 中门
  const y1 = H * 0.06 + H * 0.74;
  b.add(box(W / 3 + pw, H * 0.07, pw * 0.7), BLUE, 0, sub(base, 0, y1, 0));
  b.add(box(W / 3 + pw, H * 0.05, pw * 0.7), TEAL, 0, sub(base, 0, y1 + H * 0.11, 0));
  b.add(box(W * 0.16, H * 0.1, pw * 0.4), DARK, 7, sub(base, 0, y1 + H * 0.055, pw * 0.4), 0.9);
  b.add(roof(W / 3 + pw * 3, pw * 3.2, H * 0.17, H * 0.07), GOLD, 2, sub(base, 0, y1 + H * 0.15, 0), 0.12);
  b.add(box(W / 3 - pw, H * 0.025, H * 0.025), GOLD, 2, sub(base, 0, y1 + H * 0.33, 0), 0.3);
  // 两侧门
  for (const e of [-1, 1]) {
    const cx = (e * W) / 3, y2 = H * 0.06 + H * 0.56;
    b.add(box(W / 3 + pw * 0.6, H * 0.06, pw * 0.6), BLUE, 0, sub(base, cx, y2, 0));
    b.add(roof(W / 3 + pw * 2, pw * 2.6, H * 0.13, H * 0.06), GOLD, 2, sub(base, cx, y2 + H * 0.06, 0), 0.12);
  }
}
/** 一座浮空的仙岛：平顶，向下收成参差的石锥，底下再垂几根石笋；顶上绿草与几棵树（有桃花）。 */
function island(b, R0, x, y, z, r, dep, seed) {
  const rand = rng(seed), prof = [];
  const P = [[0, -1], [0.1, -0.93], [0.22, -0.8], [0.34, -0.66], [0.48, -0.5], [0.62, -0.36], [0.76, -0.22], [0.88, -0.11], [0.96, -0.04], [1, -0.012], [0.995, 0], [0.6, 0.004], [0, 0.004]];
  for (const [a, h] of P) prof.push(new THREE.Vector2(a * r, h * dep));
  let g = smooth(new THREE.LatheGeometry(prof, 72));
  g = knead(g, r * 0.11, 3.2 / r, seed, 0);
  g = knead(g, r * 0.045, 11 / r, seed + 7, 0);
  // (顶面压平，只留一点起伏)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > -0.03 * dep) p.setY(i, p.getY(i) * 0.12);
  g.computeVertexNormals();
  b.add(g, ROCK, 3, M(x, y, z, rand() * TAU), 0, dep);
  // 垂下的石笋
  for (let k = 0; k < 4; k++) {
    const a = rand() * TAU, d = r * (0.3 + 0.4 * rand()), rr = r * (0.12 + 0.12 * rand()), dd = dep * (0.35 + 0.35 * rand());
    let s = smooth(new THREE.ConeGeometry(rr, dd, 14, 6).rotateX(Math.PI).translate(Math.cos(a) * d, -dep * (0.2 + 0.2 * rand()) - dd / 2, Math.sin(a) * d));
    s = knead(s, rr * 0.25, 2.5 / rr, seed + k * 13, 0);
    b.add(s, ROCK, 3, M(x, y, z), 0, dep);
  }
  // 岛边一圈白石栏
  b.add(new THREE.CylinderGeometry(r * 0.97, r * 0.97, Math.max(1.5, r * 0.018), 64, 1, true), WHITE, 4, M(x, y + Math.max(0.8, r * 0.009), z));
  // 树：松、团团的绿树、桃花
  for (let k = 0; k < Math.round(r / 9); k++) {
    const a = rand() * TAU, d = r * (0.55 + 0.38 * Math.sqrt(rand())), tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d, s = r * (0.035 + 0.03 * rand()), pick = rand();
    if (pick < 0.35) b.add(new THREE.ConeGeometry(s * 0.9, s * 3.2, 7), '#1f5a44', 5, M(tx, y + s * 1.6, tz));
    else b.add(new THREE.IcosahedronGeometry(s * 1.2, 1), pick < 0.65 ? '#f2a6c0' : '#4f9a4c', 5, M(tx, y + s * 1.3, tz));
  }
  return y;
}
/** 虹桥：两岛之间一道白石拱桥，两边红栏。 */
function bridge(b, A, B, w, rise) {
  const n = 26, mid = A.clone().lerp(B, 0.5).add(V(0, rise, 0)), pt = (t) => A.clone().multiplyScalar((1 - t) ** 2).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(B, t * t), up = V(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const a = pt(i / n), c = pt((i + 1) / n), d = c.clone().sub(a), L = d.length(); d.normalize();
    const side = V().crossVectors(d, up).normalize(), u = V().crossVectors(side, d);
    const m = new THREE.Matrix4().makeBasis(d, u, side).setPosition(a.clone().lerp(c, 0.5));
    b.add(box(L * 1.04, w * 0.14, w), WHITE, 4, m);
    for (const e of [-1, 1]) b.add(box(L * 1.04, w * 0.16, w * 0.08), RED, 0, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, w * 0.14, (e * w) / 2)));
  }
}

// ---------------------------------------------------------------------------------------------------------- 云
/** 一堆云：许多个圆团挤在一起，顶上翻滚、底下平。 */
function cloudBank(list, rand, x, y, z, rx, rz, n, size) {
  for (let i = 0; i < n; i++) {
    const a = rand() * TAU, d = Math.sqrt(rand()), px = x + Math.cos(a) * rx * d, pz = z + Math.sin(a) * rz * d;
    const s = size * (0.55 + 0.7 * rand()) * (1.15 - 0.45 * d);
    list.push([px, y + s * (0.15 + 0.35 * rand()) * (1 - 0.5 * d), pz, s, y, size]);
  }
}

export function createHeaven(U, group) {
  const rand = rng(777), b = collector(), clouds = [], falls = [];
  const base = (lx, y, lz, turn = 0) => M(...at(lx, y, lz).toArray(), FACE + turn);

  // ---- 主岛：凌霄宝殿
  const isles = [];
  const isle = (lx, y, lz, r, dep, cloud = 1) => { const p = at(lx, y, lz); island(b, null, p.x, p.y, p.z, r, dep, 100 + isles.length * 17); isles.push({ p, r, dep }); if (cloud) cloudBank(clouds, rand, p.x, p.y - dep * 0.62, p.z, r * 1.25, r * 1.1, Math.round(10 + r / 7), r * 0.42); return p; };
  isle(0, 330, 0, 210, 300);
  {
    const m = base(0, 330, 10), top = terrace(b, m, 280, 180, 36);
    hall(b, sub(m, 0, top, -8), 190, 86, 40, 56, true);
    for (const e of [-1, 1]) {
      hall(b, sub(m, e * 160, 0, -30, -e * 0.25), 62, 36, 20, 22, false);
      // 两座阙楼
      const q = sub(m, e * 98, 0, 104);
      b.add(box(26, 30, 26), WHITE, 4, sub(q, 0, 15, 0));
      hall(b, sub(q, 0, 30, 0), 20, 20, 13, 16, false);
    }
    // 宝殿前的两只鼎（金色的点）
    for (const e of [-1, 1]) b.add(new THREE.CylinderGeometry(4, 3, 7, 10), GOLD, 2, sub(m, e * 40, top + 3.5, 60), 0.4);
  }
  // ---- 南天门：前面低一点的岛，正对草地
  isle(-150, 250, 360, 105, 175);
  gate(b, base(-150, 250, 370), 175, 112);
  // 门里透出的金光
  const gateLight = at(-150, 250 + 56, 370);
  // 从南天门到宝殿的长桥
  bridge(b, at(-130, 251, 272), at(-50, 331, 190), 16, 26);
  // ---- 左：九层宝塔
  isle(-340, 300, 70, 88, 220);
  pagoda(b, base(-340, 300, 70), 40, 9, 22);
  bridge(b, at(-262, 301, 60), at(-195, 331, 30), 10, 30);
  // ---- 右：圆殿（祈年殿式）
  isle(320, 272, 120, 108, 200);
  roundHall(b, base(320, 272, 120), 34);
  bridge(b, at(222, 273, 100), at(190, 331, 60), 10, 28);
  // ---- 后面更高处的两岛
  isle(-200, 455, -330, 125, 250);
  { const m = base(-200, 455, -320); const top = terrace(b, m, 150, 90, 20, 2); hall(b, sub(m, 0, top, 0), 104, 50, 24, 32, true); }
  bridge(b, at(-120, 456, -250), at(-60, 332, -150), 10, 40);
  isle(230, 410, -290, 100, 220);
  pagoda(b, base(260, 410, -300), 26, 7, 17);
  pavilion(b, base(195, 410, -250), 22, 22);
  bridge(b, at(150, 411, -220), at(90, 332, -140), 9, 36);
  // ---- 四散的小岛，每座一亭
  for (const [lx, y, lz, r] of [[-500, 215, 270, 42], [500, 200, 320, 46], [400, 540, -480, 50], [-470, 390, -150, 40], [470, 340, -60, 44], [-150, 175, 520, 32], [60, 260, 620, 26], [-620, 300, 520, 36]]) {
    isle(lx, y, lz, r, r * 1.9);
    pavilion(b, base(lx, y, lz, rand() * 1.2 - 0.6), r * 0.42, r * 0.5);
  }
  // ---- 草地四周天上另外几座：抬头、回身都看得到
  const FAR = [
    // [x, y, z, 半径, 建筑]
    [-150, 265, 640, 62, 'pavilion'], [930, 320, 140, 80, 'pagoda'], [-980, 350, -260, 92, 'hall'], [-640, 235, 760, 52, 'pavilion'], [700, 390, 820, 74, 'round'], [140, 430, -260, 40, 'pavilion'], [-380, 300, 260, 34, 'pavilion'],
  ];
  for (const [x, y, z, r, kind] of FAR) {
    island(b, null, x, y, z, r, r * 2, 900 + x);
    isles.push({ p: V(x, y, z), r, dep: r * 2 });
    cloudBank(clouds, rand, x, y - r * 1.25, z, r * 1.3, r * 1.2, Math.round(9 + r / 6), r * 0.45);
    const face = Math.atan2(HOME.x - x, HOME.z - z), m = M(x, y, z, face);
    if (kind === 'pavilion') pavilion(b, m, r * 0.4, r * 0.48);
    else if (kind === 'pagoda') pagoda(b, m, r * 0.32, 7, r * 0.2);
    else if (kind === 'round') roundHall(b, m, r * 0.3);
    else { const top = terrace(b, m, r * 1.1, r * 0.7, r * 0.12, 2); hall(b, sub(m, 0, top, 0), r * 0.75, r * 0.38, r * 0.18, r * 0.24, true); }
  }
  // ---- 云海：天庭底下连成一片，往两边铺开
  for (let i = 0; i < 32; i++) {
    const lx = -820 + 1640 * (i / 31) + (rand() - 0.5) * 80, lz = -520 + rand() * 1000, p = at(lx, 0, lz);
    cloudBank(clouds, rand, p.x, p.y + 125 + 70 * rand() + 40 * Math.cos((lx / 760) * 1.5), p.z, 150 + 80 * rand(), 110 + 60 * rand(), 16, 44 + 30 * rand());
  }
  // ---- 飞瀑：从岛边垂下，落进云里
  for (const [k, ang, w, len] of [[0, 0.15, 34, 260], [0, -0.55, 22, 220], [1, 0.4, 16, 150], [2, 0.3, 18, 190], [3, -0.2, 22, 200], [4, 0.5, 20, 240], [6, 0.2, 14, 120], [13, 0.1, 14, 150], [14, 0.5, 18, 180]]) {
    const is = isles[k]; if (!is) continue;
    const dir = F.clone().applyAxisAngle(V(0, 1, 0), ang + (k >= 13 ? Math.atan2(HOME.x - is.p.x, HOME.z - is.p.z) - FACE : 0)), top = is.p.clone().addScaledVector(dir, is.r * 0.985);
    falls.push({ top, dir, w, len: Math.min(len, is.p.y - 60) });
  }

  // ---------------------------------------------------------------------------------------------- 宫阙与仙岛的材质
  const shared = Object.fromEntries(Object.keys(U).map((k) => [k, U[k]]));
  const HAZE = /* glsl */ `
    vec3 heavenAir(vec3 col, vec3 world) {
      vec3 v = world - cameraPosition; float d = length(v);
      float f = (1.0 - exp(-d * 0.0004)) * 0.7;
      vec3 haze = mix(uHaze, uHazeSun, pow(max(dot(v / max(d, 1e-3), uSun), 0.0), 3.0) * 0.7);
      return mix(col, haze, f);
    }`;
  const arch = new THREE.Mesh(b.build(), new THREE.ShaderMaterial({
    vertexColors: true, side: THREE.DoubleSide, uniforms: shared,
    vertexShader: /* glsl */ `attribute vec4 kk; attribute vec3 loc; varying vec3 vC; varying vec3 vN; varying vec3 vW; varying vec4 vK; varying vec3 vL;
      void main() { vC = color; vN = normal; vK = kk; vL = loc; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: AIR + HAZE + /* glsl */ `
      varying vec3 vC; varying vec3 vN; varying vec3 vW; varying vec4 vK; varying vec3 vL;
      void main() {
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        vec3 Vv = normalize(cameraPosition - vW), alb = vC;
        float kind = vK.x, glow = vK.y;
        if (kind > 0.5 && kind < 1.5) {
          // 柱廊：一根根红柱，柱间是透着暖光的隔扇门；上面一道暗红的额
          float s = (vL.x + vL.z) / max(vK.z, 1.0), fw = fwidth(s) + 1e-4, col = abs(fract(s) - 0.5);
          float pillar = smoothstep(0.32 - fw, 0.32 + fw, col);
          alb = mix(vec3(0.9, 0.55, 0.22) * (0.75 + 0.25 * step(0.5, fract(vL.y * 0.25))), vC, pillar);
          glow *= 1.0 - pillar;
        } else if (kind > 1.5 && kind < 2.5 || kind > 5.5 && kind < 6.5) {
          // 金瓦、蓝瓦：顺坡一垄垄，远了就不画
          float s = (vL.x + vL.z) * 0.5, fw = fwidth(s);
          alb *= 1.0 - 0.18 * (1.0 - smoothstep(0.2, 0.6, fw)) * smoothstep(0.3, 0.5, abs(fract(s) - 0.5));
        } else if (kind > 2.5 && kind < 3.5) {
          // 岛石：一层层的岩，顶上青草，靠上的边上一点苔
          float dep = max(vK.z, 1.0), down = clamp(-vL.y / dep, 0.0, 1.0);
          float strata = aNoise(vec2(vL.y * 0.06 + aNoise(vL.xz * 0.02) * 2.0, atan(vL.z, vL.x) * 3.0));
          alb = mix(vec3(0.68, 0.63, 0.6), vec3(0.42, 0.38, 0.47), down) * (0.8 + 0.35 * strata);
          alb = mix(alb, vec3(0.78, 0.66, 0.55), 0.25 * smoothstep(0.5, 0.8, strata) * (1.0 - down));
          float grass = smoothstep(0.55, 0.8, N.y) * (1.0 - smoothstep(0.0, 0.05, down));
          alb = mix(alb, vec3(0.33, 0.6, 0.3) * (0.85 + 0.3 * aNoise(vW.xz * 0.05)), grass);
          alb = mix(alb, vec3(0.3, 0.5, 0.3), 0.5 * smoothstep(0.1, 0.5, N.y) * (1.0 - smoothstep(0.02, 0.12, down)) * (1.0 - grass));
        } else if (kind > 3.5 && kind < 4.5) {
          alb *= 0.94 + 0.08 * aNoise(vW.xz * 0.3 + vW.y * 0.2);
        } else if (kind > 6.5) {
          // 匾：深蓝底，金边，金字（一团团金点）
          float e = max(abs(vL.x), abs(vL.y));
          alb = mix(vC, vec3(1.0, 0.75, 0.3), 0.6 * step(0.5, aNoise(vL.xy * 0.9)));
        }
        float sun = max(dot(N, uSun), 0.0), sky = 0.5 + 0.5 * N.y;
        vec3 col = alb * (uSunCol * sun * 0.95 + uSkyCol * (0.5 + 0.5 * sky) + vec3(0.22, 0.18, 0.2) * (1.0 - sky) * 0.6);
        // 金的反光
        if (kind > 1.5 && kind < 2.5) col += alb * (pow(max(dot(reflect(-Vv, N), uSun), 0.0), 6.0) * 1.4 + 0.18) * dot(uSunCol, vec3(0.33));
        // 逆光时的金边
        col += vec3(1.0, 0.82, 0.5) * pow(1.0 - max(dot(N, Vv), 0.0), 3.0) * pow(max(dot(-Vv, uSun), 0.0), 1.5) * 0.9 * dot(uSunCol, vec3(0.33));
        // 灯火、宝珠
        col += alb * glow * vec3(1.2, 0.85, 0.45);
        gl_FragColor = vec4(heavenAir(col, vW), 1.0);
      }`,
  }));
  arch.frustumCulled = false;
  group.add(arch);

  // ---------------------------------------------------------------------------------------------- 云海
  {
    const geos = [new THREE.IcosahedronGeometry(1, 1), new THREE.IcosahedronGeometry(1, 2)], P = [], N = [], D = [];
    for (const [x, y, z, s, by, size] of clouds) {
      const geo = geos[s > 45 ? 1 : 0], gp = geo.attributes.position, gn = geo.attributes.normal, ix = geo.index ? geo.index.array : null, count = ix ? ix.length : gp.count;
      const sq = 0.62 + 0.2 * rand(), sx = s * (1.15 + 0.3 * rand()), seed = rand() * 50;
      for (let q = 0; q < count; q++) {
        const i = ix ? ix[q] : q, nx = gn.getX(i), ny = gn.getY(i), nz = gn.getZ(i);
        // (底下压平)
        const vy = gp.getY(i) < 0 ? gp.getY(i) * 0.45 : gp.getY(i);
        P.push(x + gp.getX(i) * sx, y + vy * s * sq, z + gp.getZ(i) * sx);
        N.push(nx, ny, nz);
        D.push(by, size, seed, 0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('cl', new THREE.Float32BufferAttribute(D, 4));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: shared,
      vertexShader: /* glsl */ `uniform float uNow; attribute vec4 cl; varying vec3 vN; varying vec3 vW; varying vec4 vCl;
        float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
        void main() { vN = normal; vCl = cl; vec4 w = modelMatrix * vec4(position, 1.0);
          // (一团团鼓起来，慢慢翻涌)
          vec3 q = w.xyz / max(cl.y, 1.0) * 1.6 + cl.z;
          w.xyz += normal * cl.y * (0.22 * (n3(q) - 0.45) + 0.1 * (n3(q * 2.7) - 0.5) + 0.05 * sin(uNow * 0.15 + cl.z + position.y * 0.01)) * step(0.0, normal.y + 0.3);
          vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: AIR + HAZE + /* glsl */ `
        varying vec3 vN; varying vec3 vW; varying vec4 vCl;
        void main() {
          vec3 N = normalize(vN), Vv = normalize(cameraPosition - vW);
          float n = aNoise3(vW * 0.012 + vCl.z), n2 = aNoise3(vW * 0.035 - vCl.z);
          N = normalize(N + (vec3(n, n2, aNoise3(vW * 0.02 + 9.0)) - 0.5) * 0.7);
          float wrap = dot(N, uSun) * 0.5 + 0.5;
          vec3 shade = vec3(0.52, 0.58, 0.9), mid = vec3(1.02, 0.85, 0.88), top = vec3(1.28, 1.14, 0.96);
          vec3 alb = mix(shade, mid, smoothstep(0.25, 0.62, wrap));
          alb = mix(alb, top, smoothstep(0.55, 0.92, wrap + 0.2 * (n - 0.5)));
          vec3 col = alb * (uSunCol * 0.62 + uSkyCol * 0.55);
          // 逆光处的银边
          float rim = pow(1.0 - max(dot(N, Vv), 0.0), 2.2), back = pow(max(dot(-Vv, uSun), 0.0), 2.0);
          col += vec3(1.0, 0.86, 0.62) * rim * (0.25 + 1.3 * back) * dot(uSunCol, vec3(0.33));
          // (边上虚一点，融进天里)
          col = mix(col, mix(uHaze, uHazeSun, 0.5) * 1.1, pow(rim, 1.6) * 0.45);
          // 底下融进天色
          float low = clamp((vW.y - vCl.x + vCl.y * 0.3) / (vCl.y * 1.3), 0.0, 1.0);
          vec3 v = vW - cameraPosition; float d = length(v);
          vec3 haze = mix(uHaze, uHazeSun, pow(max(dot(v / d, uSun), 0.0), 3.0) * 0.7);
          col = mix(haze * 1.05, col, smoothstep(0.0, 0.85, low));
          gl_FragColor = vec4(heavenAir(col, vW), 1.0);
        }`,
    }));
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // ---------------------------------------------------------------------------------------------- 飞瀑
  {
    const P = [], UV = [], I = [];
    for (const { top, dir, w, len } of falls) {
      const side = V(-dir.z, 0, dir.x), n0 = P.length / 3, rows = 16;
      for (let i = 0; i <= rows; i++) {
        const t = i / rows, out = w * 0.6 * Math.sqrt(t) + 4 * t, y = top.y - len * t, spread = 1 + 0.6 * t;
        for (const e of [-1, 1]) { const p = top.clone().addScaledVector(dir, out).addScaledVector(side, (e * w * spread) / 2); P.push(p.x, y, p.z); UV.push(e * 0.5 + 0.5, t); }
      }
      for (let i = 0; i < rows; i++) { const a = n0 + i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(I);
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending, uniforms: shared,
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: AIR + HAZE + /* glsl */ `
        varying vec2 vUv; varying vec3 vW;
        void main() {
          float x = vUv.x, t = vUv.y;
          float streak = aNoise(vec2(x * 22.0, t * 6.0 - uNow * 0.9)) * 0.6 + aNoise(vec2(x * 50.0, t * 14.0 - uNow * 1.6)) * 0.4;
          float edge = smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x);
          float a = edge * (0.45 + 0.55 * smoothstep(0.35, 0.7, streak)) * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(0.0, 0.03, t);
          vec3 col = mix(vec3(0.75, 0.86, 1.0), vec3(1.15), smoothstep(0.5, 0.8, streak)) * (uSunCol * 0.55 + uSkyCol * 0.6);
          gl_FragColor = vec4(heavenAir(col, vW), a * 0.85);
        }`,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    group.add(mesh);
  }

  // ---------------------------------------------------------------------------------------------- 金光法阵与南天门里的光
  {
    const plane = new THREE.PlaneGeometry(HALO_R * 2.3, HALO_R * 2.3);
    const mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, tRunes: U.tRunes },
      vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vW; void main() { vP = position.xy / ${(HALO_R).toFixed(1)}; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: AIR + /* glsl */ `
        uniform sampler2D tRunes;
        varying vec2 vP; varying vec3 vW;
        float glyph(float id, vec2 uv) { if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0; float g = mod(floor(id), 32.0); return texture2D(tRunes, (vec2(mod(g, 8.0), 3.0 - floor(g / 8.0)) + uv) / vec2(8.0, 4.0)).r; }
        float line(float d, float w) { float px = fwidth(d) + 1e-4; return 1.0 - smoothstep(w - px, w + px, d); }
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x), t = uNow;
          if (r > 1.12) discard;
          float I = 0.0;
          I += line(abs(r - 1.0), 0.008) + line(abs(r - 0.965), 0.004) + line(abs(r - 0.79), 0.006) + line(abs(r - 0.62), 0.005) + line(abs(r - 0.3), 0.006);
          // 二十四字，慢慢地转
          float a1 = a + t * 0.02, k1 = a1 / 6.2832 * 24.0;
          I += glyph(8.0 + mod(floor(k1) + 24.0, 24.0), vec2(1.0 - fract(k1) * 1.0, (r - 0.81) / 0.14)) * 0.95;
          // 八卦，反着转
          float a2 = a - t * 0.03, k2 = a2 / 6.2832 * 8.0;
          I += glyph(mod(floor(k2) + 8.0, 8.0), vec2(0.5 + (fract(k2) - 0.5) * 2.2, (r - 0.645) / 0.13)) * 0.9;
          // 中间放出的光芒
          float rays = pow(0.5 + 0.5 * cos(a * 12.0 + t * 0.05), 8.0) * (1.0 - smoothstep(0.3, 0.6, r)) * smoothstep(0.31, 0.33, r);
          I += rays * 0.5;
          // 太极：外圈一道，内里阴阳
          float a3 = a + t * 0.05; vec2 q = r * vec2(cos(a3), sin(a3));
          float yang = step(0.0, q.y); if (length(q - vec2(0.15, 0.0)) < 0.15) yang = 0.0; if (length(q + vec2(0.15, 0.0)) < 0.15) yang = 1.0;
          if (length(q - vec2(0.15, 0.0)) < 0.045) yang = 1.0; if (length(q + vec2(0.15, 0.0)) < 0.045) yang = 0.0;
          I += step(r, 0.3) * (0.12 + 0.35 * yang);
          // 整个法阵的辉光
          I += 0.18 * exp(-abs(r - 0.95) * 10.0) + 0.1 * (1.0 - smoothstep(0.0, 1.1, r));
          float sun = dot(uSunCol, vec3(0.33));
          vec3 col = vec3(1.0, 0.74, 0.32) * I * 0.8 * (0.45 + 0.55 * sun) * (1.0 - smoothstep(1.0, 1.12, r));
          vec3 v = vW - cameraPosition; col *= 1.0 - (1.0 - exp(-length(v) * 0.00045)) * 0.6;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    mesh.position.copy(HALO);
    mesh.rotation.y = FACE;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    group.add(mesh);
    // 南天门中门里的金光
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(46, 70), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uNow; uniform vec3 uSunCol; varying vec2 vUv; void main() { vec2 p = vUv - 0.5; float a = (1.0 - smoothstep(0.2, 0.5, abs(p.x))) * (1.0 - smoothstep(0.1, 0.5, abs(p.y))); gl_FragColor = vec4(vec3(1.0, 0.8, 0.45) * a * (0.55 + 0.1 * sin(uNow * 0.7)) * dot(uSunCol, vec3(0.33)), 1.0); }`,
    }));
    glow.position.copy(gateLight);
    glow.rotation.y = FACE;
    glow.renderOrder = 3;
    group.add(glow);
  }
  return { halo: HALO.clone() };
}
