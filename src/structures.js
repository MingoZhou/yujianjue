// What stands in the meadow to be broken: a hamlet at the foot of the path. A keep with its forecourt by the ford,
// a cottage with its yard, garden and shed, a windmill on the pond's side, and the ruin of an abbey, its nave open
// to the sky, looked down from where the path begins.
//
// Each is built piece by piece, as it would be: stone laid in bond with its corners tied, a timber frame with panels
// between its posts, purlins from gable to gable with the roof laid on them, boards on joists. Every piece is a
// box; the builder welds each to what it touches, and the physics gives each weld the strength of what it carries
// (physics/structure.ts). So each comes down by what held it up.
//
// The meadow is made for them: the ground is levelled where each stands (PADS), lanes are worn from the path to
// their doors (LANES), their yards are trodden bare (YARDS) and the garden is sown (GARDENS). The meadow reads
// those when it is made; all four are in the meadow's own measures (x, z).
//
// Inside `plan` the measures are the physics' own: x east, y north (the meadow's z, the other way about), z up.
import { Builder, frame, len, lerp3, norm, overlapDepth, qmul, sub } from './physics/builder.ts';

const S2 = Math.SQRT1_2;
/** Where each stands (x, z). */
export const SITES = { keep: [-22, 17], cottage: [-10, 30], mill: [22.5, 20.5], abbey: [27, 42] };
/** Ground made level: about (x, z), so far each way, easing back into the meadow over `fall`. Those of one group lie at one height. */
export const PADS = [
  { name: 'keep', group: 'west', x: -22, z: 19.9, hx: 6.4, hz: 7.4, fall: 4.5 },
  { name: 'cottage', group: 'west', x: -10, z: 30.3, hx: 9.5, hz: 7.3, fall: 5 },
  { name: 'mill', x: 22.5, z: 20.9, hx: 3.6, hz: 4.2, fall: 4 },
  { name: 'abbey', x: 27, z: 42, hx: 10.6, hz: 5.6, fall: 5 },
];
/** Lanes, from the path to each door. */
export const LANES = [
  [[-0.8, 31], [-5, 32.6], [-10.6, 33.1]],
  [[-10.6, 33.3], [-17, 31.4], [-21.6, 28], [-22, 20.6]],
  [[-0.7, 29], [8, 30], [16, 27], [22.5, 23.6]],
  [[0, 36], [8, 40], [17.6, 42]],
];
/** Ground trodden bare (x0, z0, x1, z1), and ground sown with flowers. */
export const YARDS = [[-16, 32.7, -8, 35.3], [-26.4, 20.5, -17.6, 25.4], [20.6, 22.6, 24.4, 24.4]];
export const GARDENS = [[-7.5, 34.0, -2.6, 36.9]];

export function plan(gnd, trees = [], parts = []) {
  const b = new Builder(11), R = b.random, floors = [], G = -0.19;

  /** A site: the means to build there, measured from its middle and from the level its walls start at. (G: where the bare ground is, a little lower.) */
  const site = (name) => {
    const [wx, wz] = SITES[name], pad = PADS.find((p) => p.name === name), base = gnd(wx, wz) + 0.15, O = [wx, -wz, base];
    b.group = name;
    // the level ground itself, for the physics: things set down on it stay; walls built on it are footed in it
    b.span('ground', [pad.x - Math.min(pad.hx, 9.9), -(pad.z + pad.hz), base + G - 3], [pad.x + Math.min(pad.hx, 9.9), -(pad.z - pad.hz), base + G], { fixed: true, role: 'ground' });
    const box = (mat, x0, y0, z0, x1, y1, z1, o = {}) => b.span(mat, [O[0] + x0, O[1] + y0, O[2] + z0], [O[0] + x1, O[1] + y1, O[2] + z1], o);
    const at = (x, y, z) => [O[0] + x, O[1] + y, O[2] + z];
    /** What a building stands on: stone flags laid on the level ground, flush with its walls' feet. It is walked on.
     *  (Pieces like any other: they are mortared to the ground, to one another and to the walls on them, and can be
     *  broken up, thrown, and dropped into a hole. Nothing of a building is beyond breaking.) */
    const foot = (x0, y0, x1, y1, role = 'footing') => {
      const nx = Math.max(1, Math.round((x1 - x0) / 1.25)), ny = Math.max(1, Math.round((y1 - y0) / 1.25));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) box('stone', x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny, G, x0 + ((x1 - x0) * (i + 1)) / nx, y0 + ((y1 - y0) * (j + 1)) / ny, 0, { role }); floors.push({ x0: wx + x0, x1: wx + x1, z0: wz - y1, z1: wz - y0, y: base }); };
    return { O, box, at, foot };
  };

  /** Stone laid in a square ring, each course breaking joint with the last and bonded at the corners. Openings: { wall: 'y-' | 'y+' | 'x-' | 'x+', c0, c1, w, t }
   * (from course c0 up to c1, w wide, centred t along the wall). Corner stones are quoins; the courses in `bands` are a different stone. */
  const ring = (s, { n, L = 1.0, courses, H = 0.5, z0 = 0, openings = [], bands = [], role = 'stone' }) => {
    const W = L / 2, S = n * L, c0 = S / 2 - W / 2;
    const lay = (c, wall, ta, tb, r) => {
      const side = wall[1] === '-' ? -1 : 1, za = z0 + c * H, zb = za + H;
      // what is left of this block once the openings in its wall are taken out of it
      let parts = [[ta, tb]];
      for (const o of openings) if (o.wall === wall && c >= o.c0 && c < o.c1) { const a = (o.t ?? 0) - o.w / 2, e = (o.t ?? 0) + o.w / 2; parts = parts.flatMap(([p, q]) => (e <= p || a >= q ? [[p, q]] : [[p, Math.min(q, a)], [Math.max(p, e), q]].filter(([u, v]) => v - u > 0.05))); }
      for (const [p, q] of parts) { if (wall[0] === 'y') s.box('stone', p, side * c0 - W / 2, za, q, side * c0 + W / 2, zb, { role: r }); else s.box('stone', side * c0 - W / 2, p, za, side * c0 + W / 2, q, zb, { role: r }); }
    };
    for (let c = 0; c < courses; c++) {
      const even = c % 2 === 0, r = bands.includes(c) ? 'band' : c === 0 && z0 === 0 ? 'base' : role;
      for (const sd of ['-', '+']) {
        // the walls that run the whole side this course (their end stones are the quoins), and those that fit between them
        for (let k = 0; k < n; k++) { const t = -S / 2 + L / 2 + k * L; lay(c, (even ? 'y' : 'x') + sd, t - L / 2, t + L / 2, (k === 0 || k === n - 1) && r === role ? 'quoin' : r); }
        for (let k = 0; k < n - 1; k++) { const t = -(S / 2 - W) + L / 2 + k * L; lay(c, (even ? 'x' : 'y') + sd, t - L / 2, t + L / 2, r); }
      }
    }
    return S;
  };

  /** A straight wall of bonded blocks. along: 'x' or 'y'; at: where its middle line is on the other; from, to: its ends. open: [{ a, b, c0, c1 }], holes in it.
   * reach(c): how far course c runs, for a wall that is broken off or comes to a gable. cope: the top course's stone. */
  const wall = (s, { along, at, from, to, thick, courses, H = 0.5, z0 = 0, L = 1.1, role = 'ashlar', open = [], reach = null, cope = null }) => {
    for (let c = 0; c < courses; c++) {
      const [ra, rb] = reach ? reach(c) : [from, to];
      if (rb - ra < 0.2) continue;
      let runs = [[ra, rb]];
      for (const o of open) if (c >= o.c0 && c < o.c1) runs = runs.flatMap(([p, q]) => (o.b <= p || o.a >= q ? [[p, q]] : [[p, Math.min(q, o.a)], [Math.max(p, o.b), q]].filter(([u, v]) => v - u > 0.05)));
      for (const [p, q] of runs) {
        // (cut at every L from a start that shifts each course, so no joint stands over another)
        const marks = [p]; for (let m = from + (c % 2 ? L / 2 : 0); m < q - 0.25; m += L) if (m > p + 0.25) marks.push(m); marks.push(q);
        for (let i = 0; i + 1 < marks.length; i++) { const r = cope && c === courses - 1 ? cope : role, za = z0 + c * H, zb = za + H; if (along === 'x') s.box('stone', marks[i], at - thick / 2, za, marks[i + 1], at + thick / 2, zb, { role: r }); else s.box('stone', at - thick / 2, marks[i], za, at + thick / 2, marks[i + 1], zb, { role: r }); }
      }
    }
  };

  /** A pitched roof with its ridge along one axis, from gable to gable. h: half the span, to the wall line. a0, a1: where the gables stand along the ridge. off: where
   * the ridge is across. z0: the top of the wall plate. stop: where the roof ends along the ridge (it overhangs the gables unless told). */
  const gable = (s, { h, a0, a1, z0, along = 'x', off = 0, wall: mat = 'plaster', over = 0.3, stop = null }) => {
    const n = Math.floor((h + 0.1 - 0.3) / 0.4 + 0.001) + 1, P = (a, c, z) => (along === 'x' ? [a, c + off, z] : [c + off, a, z]);
    const span = (m, aA, cA, zA, aB, cB, zB, o) => { const p = P(aA, cA, zA), q = P(aB, cB, zB); return s.box(m, p[0], p[1], p[2], q[0], q[1], q[2], o); };
    // the gables: stepped rows, each narrower than the last
    for (const a of [a0, a1]) for (let i = 0; i < n; i++) span(mat, a - 0.1, -(h + 0.1 - 0.4 * i), z0 + 0.4 * i, a + 0.1, h + 0.1 - 0.4 * i, z0 + 0.4 * (i + 1), { role: mat === 'plaster' ? 'gable' : 'cladding' });
    // purlins from gable to gable, one on each step, and the ridge on the peak
    const segs = Math.max(1, Math.round((a1 - a0) / 2.4)), cut = (k) => a0 - 0.1 + ((a1 - a0 + 0.2) * k) / segs;
    for (let k = 0; k < segs; k++) {
      for (let i = 1; i < n; i++) for (const e of [-1, 1]) span('timber', cut(k), e * (h + 0.3 - 0.4 * i) - 0.08, z0 + 0.4 * i, cut(k + 1), e * (h + 0.3 - 0.4 * i) + 0.08, z0 + 0.4 * i + 0.16, { role: 'purlin' });
      span('timber', cut(k), -0.08, z0 + 0.4 * n, cut(k + 1), 0.08, z0 + 0.4 * n + 0.16, { role: 'purlin' });
    }
    // Between the top of each side wall and the underside of the roof there is more than half a metre (the roof
    // rides on purlins that stand on the gables' steps), and the sky was seen through it under the eaves. It is
    // closed: a low run of wall on the plate, on the wall's outer face, clear of the lowest purlin behind it.
    { const m = Math.max(1, Math.round((a1 - a0) / 1.2)); for (const e of [-1, 1]) for (let k = 0; k < m; k++) span(mat, a0 + 0.1 + ((a1 - a0 - 0.2) * k) / m, e > 0 ? h : -(h + 0.1), z0, a0 + 0.1 + ((a1 - a0 - 0.2) * (k + 1)) / m, e > 0 ? h + 0.1 : -h, z0 + 0.42, { role: mat === 'plaster' ? 'gable' : 'cladding' }); }
    // the roof: slabs of tile laid on the slope, each nailed to the purlins under it
    const c0 = z0 + h + 0.58, t = 0.1, eave = h + 0.55, top = 0.06, rows = Math.max(1, Math.round(((eave - top) * Math.SQRT2) / 1.4)), dc = (eave - top) / rows;
    const r0 = a0 - over, r1 = stop ?? a1 + over, cols = Math.max(1, Math.round((r1 - r0) / 1.3)), da = (r1 - r0) / cols, tops = [];
    for (const e of [-1, 1]) for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const cA = eave - r * dc, cB = cA - dc, cm = (cA + cB) / 2, am = r0 + (k + 0.5) * da;
      const ang = ((along === 'x' ? -e : e) * Math.PI) / 4, rot = along === 'x' ? [Math.sin(ang / 2), 0, 0, Math.cos(ang / 2)] : [0, Math.sin(ang / 2), 0, Math.cos(ang / 2)];
      const size = along === 'x' ? [da, dc * Math.SQRT2, t] : [dc * Math.SQRT2, da, t];
      const id = b.box('tile', s.at(...P(am, e * (cm + (t / 2) * S2), c0 - cm + (t / 2) * S2)), size, { rot, role: along === 'x' ? 'tile' : 'tile-x', shade: R() });
      const aw = Math.min(a1, Math.max(a0, am));
      for (let i = 1; i < n; i++) { const c = h + 0.3 - 0.4 * i; if (c > cB - 0.06 && c < cA + 0.06) b.weldToAny(id, s.at(...P(aw, e * c, z0 + 0.4 * i + 0.1)), 0.02); }
      if (r === rows - 1) { b.weldToAny(id, s.at(...P(aw, 0, z0 + 0.4 * n + 0.1)), 0.02); tops.push([id, am, e]); }
    }
    // and a cap along the ridge, that ties the two slopes together
    for (let k = 0; k < cols; k++) {
      const cap = span('tile', r0 + k * da, -0.2, c0 + 0.03, r0 + (k + 1) * da, 0.2, c0 + 0.13, { role: 'ridge', manual: true });
      for (const [id, am, e] of tops) if (Math.abs(am - (r0 + (k + 0.5) * da)) < 0.01) b.weld(cap, id, s.at(...P(am, e * 0.12, c0 - 0.02)));
    }
  };

  // ============================================================================================================ 御剑诀：中式古建
  // 原作的英式村落换成一处山中道观：五层宝塔（原 keep 位）、五开间庑殿大殿（原 cottage 位）、钟亭（原 mill 位）、
  // 山门牌坊与一座已坍的配殿（原 abbey 位）。仍旧一块块搭：柱立在柱础上，额枋架在柱头，斗拱从额枋挑出托住挑檐桁，
  // 抬梁一层层收短、瓜柱撑起，檩上铺瓦；屋角起翘，戗脊压角，正脊两端立鸱吻。每块都是一个盒子，焊在它碰到的东西上。
  const Q = (axis, a) => (axis === 'x' ? [Math.sin(a / 2), 0, 0, Math.cos(a / 2)] : axis === 'y' ? [0, Math.sin(a / 2), 0, Math.cos(a / 2)] : [0, 0, Math.sin(a / 2), Math.cos(a / 2)]);
  const TK = 0.12;
  /** 一块块铺开的方块（台基、地面），在 (x0..x1, y0..y1, z0..z1) 里按约 `cell` 的格子切开。 */
  const deck = (s, x0, y0, x1, y1, z0, z1, role, cell = 1.25, mat = 'stone') => {
    const nx = Math.max(1, Math.round((x1 - x0) / cell)), ny = Math.max(1, Math.round((y1 - y0) / cell));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) s.box(mat, x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny, z0, x0 + ((x1 - x0) * (i + 1)) / nx, y0 + ((y1 - y0) * (j + 1)) / ny, z1, { role });
  };
  /** 一段直的（沿 x 或 y）方木，按不超过 `seg` 的长度分段，段与段端面相接。 */
  const run = (s, mat, along, a0, a1, c0, c1, z0, z1, role, seg = 2.6) => {
    const n = Math.max(1, Math.ceil((a1 - a0) / seg - 1e-6));
    for (let k = 0; k < n; k++) { const p = a0 + ((a1 - a0) * k) / n, q = a0 + ((a1 - a0) * (k + 1)) / n; if (along === 'x') s.box(mat, p, c0, z0, q, c1, z1, { role }); else s.box(mat, c0, p, z0, c1, q, z1, { role }); }
  };
  /** 瓦面：从内框 (ax, ay)（屋脊，或檐所出的墙线；相对 cx, cy）往外一行行铺到檐口。rows 由内向外：{ dc 宽, p 坡度 }；z 为内框处瓦面高。
   *  四面各成一行，长边铺到这一行的外缘（两面在角上互相穿过，看得见的恰是戗脊两侧的坡），角上两面的瓦焊在一起；每行的角上压一块戗脊，
   *  最外一行的四角起翘。`perch`：瓦下另有托它的檩，离内框多远（瓦焊在上面）。 */
  const skirt = (s, { cx = 0, cy = 0, ax, ay, z, rows, tile = 'tile', perch = [], wings = true, bells = false }) => {
    const out = [];
    let d = 0, zi = z, prev = null;
    for (let j = 0; j < rows.length; j++) {
      const { dc, p } = rows[j], d1 = d + dc, zo = zi - dc * Math.tan(p), dm = d + dc / 2, zm = (zi + zo) / 2, sl = dc / Math.cos(p), cur = {};
      for (const n of ['y', 'x']) for (const e of [-1, 1]) {
        const half = (n === 'y' ? ax : ay) + d1, base = n === 'y' ? ay : ax, cols = Math.max(1, Math.round((2 * half) / 1.4)), da = (2 * half) / cols, list = [];
        const at = (a, c, h) => (n === 'y' ? s.at(cx + a, cy + e * c, h) : s.at(cx + e * c, cy + a, h));
        for (let k = 0; k < cols; k++) {
          const a0 = -half + k * da, a1 = a0 + da, am = (a0 + a1) / 2;
          const id = b.box('tile', at(am, base + dm + Math.sin(p) * TK / 2, zm + Math.cos(p) * TK / 2), n === 'y' ? [da, sl, TK] : [sl, da, TK], { rot: n === 'y' ? Q('x', -e * p) : Q('y', e * p), role: n === 'y' ? tile : tile + '-x', shade: R() });
          for (const a of [a0 + 0.12, am, a1 - 0.12]) b.weldToAny(id, at(a, base + d + 0.03, zi - 0.1), 0.06);
          for (const o of perch) if (o > d && o < d1) for (const a of [a0 + 0.12, am, a1 - 0.12]) b.weldToAny(id, at(a, base + o, zi - (o - d) * Math.tan(p) - 0.1), 0.06);
          if (prev) for (const q of prev[n + e]) if (q.a1 > a0 + 0.05 && q.a0 < a1 - 0.05) b.weld(id, q.id, at((Math.max(a0, q.a0) + Math.min(a1, q.a1)) / 2, base + d, zi));
          list.push({ id, a0, a1 });
        }
        cur[n + e] = list;
      }
      // 角上：两面的瓦焊住，压一块戗脊；最外一行起翘，挂一只风铃
      for (const ex of [-1, 1]) for (const ey of [-1, 1]) {
        const ly = cur['y' + ey], lx = cur['x' + ex], A = ly[ex < 0 ? 0 : ly.length - 1].id, B = lx[ey < 0 ? 0 : lx.length - 1].id;
        b.weld(A, B, s.at(cx + ex * (ax + dm), cy + ey * (ay + dm), zm));
        const hip = s.box('tile', cx + ex * (ax + dm) - 0.13, cy + ey * (ay + dm) - 0.13, zm + 0.02, cx + ex * (ax + dm) + 0.13, cy + ey * (ay + dm) + 0.13, zm + 0.26, { role: tile === 'tile' ? 'ridge' : tile[0] + 'ridge', manual: true });
        b.weld(hip, A, s.at(cx + ex * (ax + dm), cy + ey * (ay + dm), zm + 0.05)); b.weld(hip, B, s.at(cx + ex * (ax + dm), cy + ey * (ay + dm), zm + 0.05));
        if (wings && j === rows.length - 1) {
          const L = 0.85, lift = 0.42, g = Math.SQRT1_2, ux = ex * g, uy = ey * g, ox = ax + d1 + 0.02, oy = ay + d1 + 0.02;
          const wing = b.box('tile', s.at(cx + ex * ox, cy + ey * oy, zo + 0.14), [L, 0.3, 0.14], { rot: qmul(Q('z', Math.atan2(uy, ux)), Q('y', -lift)), role: tile === 'tile' ? 'ridge' : tile[0] + 'ridge' });
          b.weld(wing, hip, s.at(cx + ex * (ax + dm), cy + ey * (ay + dm), zm + 0.1)); b.weld(wing, A, s.at(cx + ex * (ox - 0.2), cy + ey * (oy - 0.2), zo + 0.05)); b.weld(wing, B, s.at(cx + ex * (ox - 0.2), cy + ey * (oy - 0.2), zo + 0.05));
          if (bells) { const r = ox + 0.32, q = oy + 0.32, bell = s.box('steel', cx + ex * r - 0.06, cy + ey * q - 0.06, zo - 0.08, cx + ex * r + 0.06, cy + ey * q + 0.06, zo + 0.1, { role: 'bell', manual: true }); b.weld(bell, wing, s.at(cx + ex * r, cy + ey * q, zo + 0.1)); }
        }
      }
      out.push({ d, d1, zi, zo, sides: cur });
      prev = cur; d = d1; zi = zo;
    }
    return out;
  };
  /** 挑檐桁：离墙线 o 处一圈方木（顶在 zt），由墙上一攒攒斗拱（两层出跳）挑着。墙线为 (wx, wy)；px、py：沿 x 向、y 向墙上斗拱的位置。 */
  const perchRing = (s, { cx = 0, cy = 0, wx, wy, o, zt, px, py, face = 0.12 }) => {
    const X = wx + o, Y = wy + o;
    for (const e of [-1, 1]) {
      run(s, 'timber', 'x', cx - X - 0.09, cx + X + 0.09, cy + e * Y - 0.09, cy + e * Y + 0.09, zt - 0.18, zt, 'purlin', 3.2);
      run(s, 'timber', 'y', cy - Y + 0.09, cy + Y - 0.09, cx + e * X - 0.09, cx + e * X + 0.09, zt - 0.18, zt, 'purlin', 3.2);
      for (const a of px) {
        const [c0, c1] = e < 0 ? [-(Y + 0.09), -(wy + face)] : [wy + face, Y + 0.09], [k0, k1] = e < 0 ? [-(wy + face + 0.3), -(wy + face)] : [wy + face, wy + face + 0.3];
        s.box('timber', cx + a - 0.08, cy + c0, zt - 0.36, cx + a + 0.08, cy + c1, zt - 0.18, { role: 'bracket' });
        s.box('timber', cx + a - 0.1, cy + k0, zt - 0.52, cx + a + 0.1, cy + k1, zt - 0.36, { role: 'bracket' });
      }
      for (const a of py) {
        const [c0, c1] = e < 0 ? [-(X + 0.09), -(wx + face)] : [wx + face, X + 0.09], [k0, k1] = e < 0 ? [-(wx + face + 0.3), -(wx + face)] : [wx + face, wx + face + 0.3];
        s.box('timber', cx + c0, cy + a - 0.08, zt - 0.36, cx + c1, cy + a + 0.08, zt - 0.18, { role: 'bracket' });
        s.box('timber', cx + k0, cy + a - 0.1, zt - 0.52, cx + k1, cy + a + 0.1, zt - 0.36, { role: 'bracket' });
      }
    }
  };
  /** 柱网上的一整座屋顶：抬梁、瓜柱、檩、挑檐桁、斗拱、瓦、正脊与鸱吻（或攒尖的宝顶）。
   *  ax/ay：屋脊半长（一个为 0；都为 0 是攒尖）。wx/wy：墙线（柱中线）。zc：柱头。rows 由脊向外，最后一行是出檐，倒数第二行的外缘恰在墙线上。
   *  at：抬梁所在（沿屋脊方向）。px、py：斗拱的位置。返回脊高。 */
  const roofOn = (s, { cx = 0, cy = 0, ax, ay, wx, wy, zc, rows, at, px, py, tile = 'tile', bells = false, top = 'ridge' }) => {
    const along = ax >= ay ? 'x' : 'y', L = Math.max(ax, ay), m = rows.length - 1;
    // 每一圈檩的离脊距离与瓦面高（从墙线往上推）
    const D = [0]; for (let j = 0; j < rows.length; j++) D.push(D[j] + rows[j].dc);
    const Z = new Array(rows.length + 1); Z[m] = zc + 0.86; for (let j = m - 1; j >= 0; j--) Z[j] = Z[j + 1] + rows[j].dc * Math.tan(rows[j].p);
    Z[m + 1] = Z[m] - rows[m].dc * Math.tan(rows[m].p);
    const B = (mat, a0, c0, z0, a1, c1, z1, role, o = {}) => (along === 'x' ? s.box(mat, cx + a0, cy + c0, z0, cx + a1, cy + c1, z1, { role, ...o }) : s.box(mat, cx + c0, cy + a0, z0, cx + c1, cy + a1, z1, { role, ...o }));
    const A = (mat, a0, a1, c0, c1, z0, z1, role, seg) => run(s, mat, along, (along === 'x' ? cx : cy) + a0, (along === 'x' ? cx : cy) + a1, (along === 'x' ? cy : cx) + c0, (along === 'x' ? cy : cx) + c1, z0, z1, role, seg);
    const C = (mat, c0, c1, a0, a1, z0, z1, role, seg) => run(s, mat, along === 'x' ? 'y' : 'x', (along === 'x' ? cy : cx) + c0, (along === 'x' ? cy : cx) + c1, (along === 'x' ? cx : cy) + a0, (along === 'x' ? cx : cy) + a1, z0, z1, role, seg);
    // 额枋（柱头上，沿墙线）与其上的垫板
    const W = along === 'x' ? wy : wx, Lw = along === 'x' ? wx : wy;
    for (const e of [-1, 1]) {
      A('timber', -Lw - 0.12, Lw + 0.12, e * W - 0.12, e * W + 0.12, zc, zc + 0.45, 'beam', 2.6);
      C('timber', -W + 0.12, W - 0.12, e * Lw - 0.12, e * Lw + 0.12, zc, zc + 0.45, 'beam', 2.6);
      A('timber', -Lw - 0.12, Lw + 0.12, e * W - 0.12, e * W + 0.12, zc + 0.45, Z[m] - 0.21, 'board', 2.6);
      C('timber', -W + 0.12, W - 0.12, e * Lw - 0.12, e * Lw + 0.12, zc + 0.45, Z[m] - 0.21, 'board', 2.6);
    }
    // 檩：每圈四根；墙线那圈落在垫板上
    for (let j = 1; j <= m; j++) {
      const d = D[j];
      for (const e of [-1, 1]) {
        A('timber', -(L + d) - 0.09, L + d + 0.09, e * d - 0.09, e * d + 0.09, Z[j] - 0.21, Z[j] - 0.03, 'purlin', 3.2);
        if (d > 0.3) C('timber', -d + 0.09, d - 0.09, e * (L + d) - 0.09, e * (L + d) + 0.09, Z[j] - 0.21, Z[j] - 0.03, 'purlin', 3.2);
      }
    }
    if (L > 0) A('timber', -L - 0.09, L + 0.09, -0.09, 0.09, Z[0] - 0.21, Z[0] - 0.03, 'purlin', 3.2);
    // 抬梁与瓜柱
    for (const t of at) {
      for (let j = 1; j <= m; j++) {
        const d = D[j]; if (Math.abs(t) > L + d - 0.2) continue;
        const reach = j === m ? d - 0.12 : d + 0.09;
        B('timber', t - 0.11, -reach, Z[j] - 0.41, t + 0.11, reach, Z[j] - 0.21, 'beam');
        const up = D[j - 1], zTop = j === 1 ? Z[0] - 0.21 : Z[j - 1] - 0.41;
        if (j === 1 && L === 0) { B('timber', t - 0.1, -0.1, Z[1] - 0.21, t + 0.1, 0.1, Z[0] - 0.03, 'post'); continue; }
        if (Math.abs(t) > L + up - (j === 1 ? -0.01 : 0.2)) continue;
        if (zTop - (Z[j] - 0.21) < 0.05) continue;
        for (const e of up > 0 ? [-1, 1] : [0]) B('timber', t - 0.09, e * up - 0.09, Z[j] - 0.21, t + 0.09, e * up + 0.09, zTop, 'post');
      }
    }
    // 出檐：挑檐桁离墙线 0.55 个出檐宽，由斗拱挑着
    const o = rows[m].dc * 0.55, zt = Z[m] - o * Math.tan(rows[m].p) - 0.03;
    perchRing(s, { cx, cy, wx, wy, o, zt, px, py });
    const laid = skirt(s, { cx, cy, ax, ay, z: Z[0], rows, tile, perch: [D[m] + o], bells });
    // 正脊与鸱吻，或攒尖的宝顶
    const top0 = laid[0].sides, ridgeRole = tile === 'tile' ? 'ridge' : tile[0] + 'ridge';
    if (L > 0) {
      const segs = Math.max(1, Math.round((2 * L + 0.5) / 1.6)), caps = [];
      for (let k = 0; k < segs; k++) {
        const a0 = -L - 0.25 + ((2 * L + 0.5) * k) / segs, a1 = -L - 0.25 + ((2 * L + 0.5) * (k + 1)) / segs, id = B('tile', a0, -0.17, Z[0] + 0.02, a1, 0.17, Z[0] + 0.36, ridgeRole, { manual: true });
        if (k) b.weld(id, caps[k - 1], along === 'x' ? s.at(cx + a0, cy, Z[0] + 0.2) : s.at(cx, cy + a0, Z[0] + 0.2));
        for (const key of along === 'x' ? ['y-1', 'y1'] : ['x-1', 'x1']) for (const q of top0[key]) if (q.a1 > a0 && q.a0 < a1) b.weld(id, q.id, along === 'x' ? s.at(cx + (Math.max(a0, q.a0) + Math.min(a1, q.a1)) / 2, cy, Z[0] + 0.05) : s.at(cx, cy + (Math.max(a0, q.a0) + Math.min(a1, q.a1)) / 2, Z[0] + 0.05));
        caps.push(id);
      }
      for (const e of [-1, 1]) {
        const a0 = e < 0 ? -L - 0.25 : L - 0.15, a1 = e < 0 ? -L + 0.15 : L + 0.25;
        const w0 = B('tile', a0, -0.16, Z[0] + 0.36, a1, 0.16, Z[0] + 0.98, 'chiwen', { manual: true });
        const w1 = B('tile', e < 0 ? a1 : a0 - 0.22, -0.12, Z[0] + 0.62, e < 0 ? a1 + 0.22 : a0, 0.12, Z[0] + 0.86, 'chiwen', { manual: true });
        b.weld(w0, caps[e < 0 ? 0 : caps.length - 1], along === 'x' ? s.at(cx + (a0 + a1) / 2, cy, Z[0] + 0.36) : s.at(cx, cy + (a0 + a1) / 2, Z[0] + 0.36));
        b.weld(w1, w0, along === 'x' ? s.at(cx + (e < 0 ? a1 : a0), cy, Z[0] + 0.74) : s.at(cx, cy + (e < 0 ? a1 : a0), Z[0] + 0.74));
      }
    } else {
      // 宝顶：一只金色的宝瓶，几道相轮，一根刹杆
      const base = B('steel', -0.28, -0.28, Z[0] - 0.02, 0.28, 0.28, Z[0] + 0.3, 'gold', { manual: true });
      for (const key of ['y-1', 'y1', 'x-1', 'x1']) for (const q of top0[key]) b.weld(base, q.id, s.at(cx, cy, Z[0]));
      b.weldToAny(base, s.at(cx, cy, Z[0] - 0.05), 0.05);
      let z = Z[0] + 0.3, below = base;
      for (const [w, h] of [[0.4, 0.12], [0.24, 0.1], [0.46, 0.1], [0.22, 0.1], [0.4, 0.1], [0.2, 0.1], [0.34, 0.1], [0.18, 0.12], [0.3, 0.26], [0.12, 0.2], [0.07, 0.7]]) {
        const id = B('steel', -w / 2, -w / 2, z, w / 2, w / 2, z + h, 'gold', { manual: true });
        b.weld(id, below, s.at(cx, cy, z)); below = id; z += h;
      }
    }
    return Z[0];
  };
  /** 一根柱子立在柱础上。 */
  const pillar = (s, x, y, z0, z1, r = 0.16, role = 'pillar', pr = 0.27) => { s.box('stone', x - pr, y - pr, z0, x + pr, y + pr, z0 + 0.14, { role: 'plinth' }); s.box('timber', x - r, y - r, z0 + 0.14, x + r, y + r, z1, { role }); };
  /** 柱间的一格：墙、门、窗。face 'y-' 等；k0、k1：两柱中心；z0..z1；kind：'wall' 红墙，'door' 隔扇门，'window' 槛墙上的槛窗。 */
  const bayFill = (s, face, w, k0, k1, z0, z1, kind, r = 0.16) => {
    const e = face[1] === '-' ? -1 : 1, a0 = k0 + r, a1 = k1 - r;
    const put = (mat, za, zb, role, p = a0, q = a1, t = 0.06) => (face[0] === 'y' ? s.box(mat, p, e * w - t, za, q, e * w + t, zb, { role }) : s.box(mat, e * w - t, p, za, e * w + t, q, zb, { role }));
    if (kind === 'wall') { const zm = z0 + (z1 - z0) * 0.55; put('plaster', z0, zm, 'redwall', a0, a1, 0.08); put('plaster', zm, z1, 'redwall', a0, a1, 0.08); return; }
    if (kind === 'door') { const am = (a0 + a1) / 2, zt = z1 - 0.55; put('board', z0, zt, 'lattice', a0, am, 0.04); put('board', z0, zt, 'lattice', am, a1, 0.04); put('timber', zt, zt + 0.1, 'beam', a0, a1, 0.06); put('board', zt + 0.1, z1, 'lattice', a0, a1, 0.04); return; }
    put('brick', z0, z0 + 0.9, 'dado', a0, a1, 0.1); put('timber', z0 + 0.9, z0 + 1.0, 'beam', a0, a1, 0.06); put('board', z0 + 1.0, z1, 'lattice', a0, a1, 0.04);
  };
  /** 石灯：座、柱、灯室（有光）、盖、宝珠。 */
  const lantern = (s, x, y, z = G) => {
    s.box('stone', x - 0.26, y - 0.26, z, x + 0.26, y + 0.26, z + 0.2, { role: 'ashlar' });
    s.box('stone', x - 0.11, y - 0.11, z + 0.2, x + 0.11, y + 0.11, z + 1.0, { role: 'drum' });
    s.box('stone', x - 0.24, y - 0.24, z + 1.0, x + 0.24, y + 0.24, z + 1.1, { role: 'ashlar' });
    s.box('board', x - 0.18, y - 0.18, z + 1.1, x + 0.18, y + 0.18, z + 1.42, { role: 'pane' });
    s.box('stone', x - 0.34, y - 0.34, z + 1.42, x + 0.34, y + 0.34, z + 1.56, { role: 'cap' });
    s.box('stone', x - 0.2, y - 0.2, z + 1.56, x + 0.2, y + 0.2, z + 1.66, { role: 'cap' });
    s.box('stone', x - 0.08, y - 0.08, z + 1.66, x + 0.08, y + 0.08, z + 1.84, { role: 'quoin' });
  };
  /** 一只只放着的东西（陶坛），推得动、打得飞。 */
  const jar = (s, x, y, w = 0.55, h = 0.7, z = 0) => s.box('brick', x - w / 2, y - w / 2, G + z, x + w / 2, y + w / 2, G + z + h, { role: 'jar', manual: true });

  // ============================================================================================================ 宝塔（五层，方形楼阁式）
  {
    const s = site('keep');
    s.foot(-4.4, -4.4, 4.4, 4.4);
    // 两层台基，南面一道踏跺
    deck(s, -3.6, -3.6, 3.6, 3.6, 0, 0.55, 'plinth', 1.2);
    for (const [ya, za] of [[-4.55, 0], [-4.2, 0.18], [-3.9, 0.36]]) s.box('stone', -1.1, ya, za, 1.1, -3.6, za + 0.18 + (za === 0.36 ? 0.01 : 0), { role: 'step' });
    const W = [2.6, 2.3, 2.0, 1.7, 1.4], H = [3.0, 2.45, 2.25, 2.05, 1.9];
    let zb = 0.55;
    for (let i = 0; i < W.length; i++) {
      const w = W[i], zc = zb + 0.14 + H[i], ks = [-w, -w / 3, w / 3, w], last = i === W.length - 1;
      // 柱：四角与每面两根
      for (const x of ks) for (const y of [-w, w]) pillar(s, x, y, zb, zc, 0.13, 'pillar', 0.18);
      for (const y of [-w / 3, w / 3]) for (const x of [-w, w]) pillar(s, x, y, zb, zc, 0.13, 'pillar', 0.18);
      // 柱间：底层南面开门，各层每面正中开窗，其余是红墙
      for (const f of ['y-', 'y+', 'x-', 'x+']) for (let k = 0; k < 3; k++) bayFill(s, f, w, ks[k], ks[k + 1], zb + 0.14, zc, k === 1 ? (i === 0 && f === 'y-' ? 'door' : 'window') : 'wall', 0.13);
      if (last) {
        // 顶层：攒尖顶，金色宝顶
        roofOn(s, { ax: 0, ay: 0, wx: w, wy: w, zc, rows: [{ dc: w / 2, p: 1.0 }, { dc: w / 2, p: 0.7 }, { dc: 0.75, p: 0.36 }], at: [0], px: ks.concat([0]), py: ks.concat([0]), tile: 'gtile', bells: true });
        break;
      }
      // 额枋一圈，楼板，平座的边框；腰檐从墙线挑出，斗拱托着挑檐桁
      const h = 0.13;
      for (const e of [-1, 1]) { run(s, 'timber', 'x', -w - h, w + h, e * w - h, e * w + h, zc, zc + 0.3, 'beam'); run(s, 'timber', 'y', -w + h, w - h, e * w - h, e * w + h, zc, zc + 0.3, 'beam'); }
      { const n = Math.round((2 * w + 2 * h) / 0.9); for (let k = 0; k < n; k++) s.box('board', -w - h, -w - h + ((2 * w + 2 * h) * k) / n, zc + 0.3, w + h, -w - h + ((2 * w + 2 * h) * (k + 1)) / n, zc + 0.38, { role: 'floor' }); }
      for (const e of [-1, 1]) { const [r0, r1] = e < 0 ? [-w - h, -w + 0.1] : [w - 0.1, w + h]; run(s, 'timber', 'x', -w - h, w + h, r0, r1, zc + 0.38, zc + 0.62, 'beam'); run(s, 'timber', 'y', -w + 0.1, w - 0.1, r0, r1, zc + 0.38, zc + 0.62, 'beam'); }
      const rows = [{ dc: 0.6, p: 0.44 }, { dc: 0.6, p: 0.3 }], zIn = zc + 0.64, zt = zIn - 0.6 * Math.tan(0.44) - 0.06 * Math.tan(0.3) - 0.03;
      perchRing(s, { wx: w, wy: w, o: 0.66, zt, px: ks.concat([0]), py: ks.concat([0]), face: 0.13 });
      skirt(s, { ax: w, ay: w, z: zIn, rows, tile: 'gtile', perch: [0.66], bells: true });
      zb = zc + 0.38;
    }
    // 塔前：一对石灯，一只青铜香炉（鼎），几只陶坛
    for (const e of [-1, 1]) lantern(s, e * 2.4, -6.2);
    s.box('stone', -0.75, -7.35, G, 0.75, -6.25, G + 0.35, { role: 'ashlar' });
    s.box('steel', -0.55, -7.15, G + 0.35, 0.55, -6.45, G + 0.95, { role: 'bell' });
    s.box('steel', -0.62, -7.22, G + 0.95, 0.62, -6.38, G + 1.05, { role: 'bell' });
    for (const e of [-1, 1]) s.box('steel', e * 0.45 - 0.07, -6.87, G + 1.05, e * 0.45 + 0.07, -6.73, G + 1.35, { role: 'bell' });
    for (const [x, y, z] of [[-4.6, -5.0, 0], [-4.0, -5.3, 0], [-4.3, -5.15, 0.7], [3.9, -4.9, 0], [4.5, -5.4, 0]]) jar(s, x, y, 0.55, 0.7, z);
  }

  // ============================================================================================================ 大殿（五开间、庑殿顶、黄琉璃）
  {
    const s = site('cottage');
    s.foot(-5.8, -4.6, 5.8, 4.0);
    deck(s, -5.2, -3.4, 5.2, 3.4, 0, 0.6, 'plinth', 1.3);
    for (const [ya, za] of [[-4.45, 0], [-4.1, 0.2], [-3.75, 0.4]]) s.box('stone', -1.6, ya, za, 1.6, -3.4, za + 0.2, { role: 'step' });
    const XS = [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5], YS = [-2.7, -0.9, 0.9, 2.7], z0 = 0.6, zc = 4.1;
    for (const x of XS) for (const y of [-2.7, 2.7]) pillar(s, x, y, z0, zc);
    for (const y of [-0.9, 0.9]) for (const x of [-4.5, 4.5]) pillar(s, x, y, z0, zc);
    for (let k = 0; k < 5; k++) {
      bayFill(s, 'y-', 2.7, XS[k], XS[k + 1], z0 + 0.14, zc, k === 0 || k === 4 ? 'window' : 'door');
      bayFill(s, 'y+', 2.7, XS[k], XS[k + 1], z0 + 0.14, zc, k === 2 ? 'window' : 'wall');
    }
    for (let k = 0; k < 3; k++) for (const f of ['x-', 'x+']) bayFill(s, f, 4.5, YS[k], YS[k + 1], z0 + 0.14, zc, k === 1 ? 'window' : 'wall');
    roofOn(s, { ax: 1.8, ay: 0, wx: 4.5, wy: 2.7, zc, rows: [{ dc: 0.9, p: 0.95 }, { dc: 0.9, p: 0.74 }, { dc: 0.9, p: 0.54 }, { dc: 1.0, p: 0.3 }], at: [-0.9, 0.9, -2.7, 2.7], px: [-4.5, -3.6, -2.7, -1.8, -0.9, 0, 0.9, 1.8, 2.7, 3.6, 4.5], py: [-2.7, -1.8, -0.9, 0, 0.9, 1.8, 2.7], tile: 'jtile' });
    // 殿前：一对石灯；院里一口井，井上一座小亭；坛子摞着
    for (const e of [-1, 1]) lantern(s, e * 3.4, -5.0);
    {
      const X = -7.6, Y = -2.2;
      for (const c of [0, 1]) for (const e of [-1, 1]) { s.box('stone', X - 0.7, Y + e * 0.55 - 0.15, G + c * 0.35, X + 0.7, Y + e * 0.55 + 0.15, G + (c + 1) * 0.35, { role: 'kerb' }); s.box('stone', X + e * 0.55 - 0.15, Y - 0.4, G + c * 0.35, X + e * 0.55 + 0.15, Y + 0.4, G + (c + 1) * 0.35, { role: 'kerb' }); }
      for (const ex of [-1, 1]) for (const ey of [-1, 1]) s.box('timber', X + ex * 0.85 - 0.07, Y + ey * 0.85 - 0.07, G, X + ex * 0.85 + 0.07, Y + ey * 0.85 + 0.07, G + 2.2, { role: 'pillar' });
      for (const e of [-1, 1]) s.box('timber', X - 0.92, Y + e * 0.85 - 0.07, G + 2.2, X + 0.92, Y + e * 0.85 + 0.07, G + 2.36, { role: 'beam' });
      s.box('timber', X - 0.92, Y - 0.78, G + 2.2, X - 0.78, Y + 0.78, G + 2.36, { role: 'beam' }); s.box('timber', X + 0.78, Y - 0.78, G + 2.2, X + 0.92, Y + 0.78, G + 2.36, { role: 'beam' });
      s.box('timber', X - 0.78, Y - 0.06, G + 2.2, X + 0.78, Y + 0.06, G + 2.36, { role: 'beam' });
      s.box('timber', X - 0.12, Y - 0.12, G + 2.36, X + 0.12, Y + 0.12, G + 3.26, { role: 'post' });
      skirt(s, { cx: X, cy: Y, ax: 0, ay: 0, z: G + 3.3, rows: [{ dc: 0.85, p: 0.75 }, { dc: 0.45, p: 0.35 }] });
    }
    for (const [x, y, z] of [[6.4, -5.2, 0], [7.0, -5.3, 0], [6.7, -5.25, 0.7], [-6.2, 2.4, 0], [-6.3, 1.7, 0]]) jar(s, x, y, 0.55, 0.7, z);
    // 菜园的竹篱：桩与两道横栏，留一个口
    {
      const x0 = 2.4, x1 = 7.5, y0 = -7.0, y1 = -5.6, posts = [];
      for (let x = x0; x <= x1 + 0.01; x += 1.7) { posts.push([x, y0]); posts.push([x, y1]); }
      for (const [x, y] of posts) s.box('timber', x - 0.06, y - 0.06, G, x + 0.06, y + 0.06, G + 1.0, { role: 'pole' });
      for (const z of [0.4, 0.8]) for (let x = x0; x < x1 - 0.1; x += 1.7) { s.box('timber', x + 0.06, y0 - 0.03, G + z, x + 1.64, y0 + 0.03, G + z + 0.08, { role: 'pole' }); if (Math.abs(x - 4.1) > 0.1) s.box('timber', x + 0.06, y1 - 0.03, G + z, x + 1.64, y1 + 0.03, G + z + 0.08, { role: 'pole' }); }
    }
  }

  // ============================================================================================================ 钟亭（四柱攒尖，亭中悬一口铜钟）与石碑
  {
    const s = site('mill');
    s.foot(-2.6, -3.9, 2.6, 2.6);
    deck(s, -2.2, -2.2, 2.2, 2.2, 0, 0.5, 'plinth', 1.1);
    for (const [ya, za] of [[-3.0, 0], [-2.6, 0.25]]) s.box('stone', -0.9, ya, za, 0.9, -2.2, za + 0.25, { role: 'step' });
    const w = 1.6, zc = 3.3;
    for (const x of [-w, w]) for (const y of [-w, w]) pillar(s, x, y, 0.5, zc, 0.15);
    // 柱间的挂落
    for (const e of [-1, 1]) { s.box('board', -w + 0.15, e * w - 0.03, zc - 0.38, w - 0.15, e * w + 0.03, zc, { role: 'lattice' }); s.box('board', e * w - 0.03, -w + 0.15, zc - 0.38, e * w + 0.03, w - 0.15, zc, { role: 'lattice' }); }
    roofOn(s, { ax: 0, ay: 0, wx: w, wy: w, zc, rows: [{ dc: 0.8, p: 1.0 }, { dc: 0.8, p: 0.68 }, { dc: 0.85, p: 0.34 }], at: [0], px: [-w, 0, w], py: [-w, 0, w], tile: 'tile', bells: true });
    // 钟：挂在墙线那道梁下
    { const zB = zc + 0.86 - 0.41; let z = zB - 0.42; s.box('timber', -0.07, -0.07, z, 0.07, 0.07, zB, { role: 'post' });
      for (const [r, h] of [[0.2, 0.14], [0.3, 0.2], [0.36, 0.42], [0.4, 0.34], [0.46, 0.14]]) { s.box('steel', -r, -r, z - h, r, r, z, { role: 'bell' }); z -= h; } }
    // 石碑（龟趺、碑身、碑首）与一盏石灯
    s.box('stone', 1.3, -3.8, 0, 2.4, -3.0, 0.45, { role: 'ashlar' });
    s.box('stone', 1.5, -3.52, 0.45, 2.2, -3.28, 2.15, { role: 'stele' });
    s.box('stone', 1.4, -3.58, 2.15, 2.3, -3.22, 2.5, { role: 'cap' });
    lantern(s, -1.9, -3.4, 0);
  }

  // ============================================================================================================ 山门牌坊，与已坍的配殿
  {
    const s = site('abbey');
    s.foot(-9.6, -4.75, 9.95, 4.75, 'paving');
    // 牌坊：三间四柱三楼，横跨来路
    {
      const X = -7.6, YC = 1.2, YS = 3.4;
      for (const y of [-YS, -YC, YC, YS]) { s.box('stone', X - 0.45, y - 0.45, 0, X + 0.45, y + 0.45, 1.0, { role: 'ashlar' }); s.box('timber', X - 0.2, y - 0.2, 1.0, X + 0.2, y + 0.2, Math.abs(y) < 2 ? 5.6 : 4.4, { role: 'pillar' }); }
      const bayAt = (y0, y1, zA, zB, zTop, roofY, L) => {
        s.box('timber', X - 0.14, y0, zA, X + 0.14, y1, zA + 0.3, { role: 'beam' });
        const m = (y0 + y1) / 2, hw = Math.min(0.75, (y1 - y0) / 2 - 0.3);
        s.box('board', X - 0.07, m - hw, zA + 0.3, X + 0.07, m + hw, zB, { role: 'plaque' });
        s.box('board', X - 0.05, y0, zA + 0.3, X + 0.05, m - hw, zB, { role: 'lattice' }); s.box('board', X - 0.05, m + hw, zA + 0.3, X + 0.05, y1, zB, { role: 'lattice' });
        s.box('timber', X - 0.14, y0, zB, X + 0.14, y1, zB + 0.3, { role: 'beam' });
        s.box('timber', X - 0.12, y0, zB + 0.3, X + 0.12, y1, zTop, { role: 'board' });
        const zR = zTop + 0.5; s.box('timber', X - 0.2, roofY - L - 0.2, zTop, X + 0.2, roofY + L + 0.2, zR - 0.06, { role: 'bracket' });
        const laid = skirt(s, { cx: X, cy: roofY, ax: 0, ay: L, z: zR, rows: [{ dc: 0.35, p: 0.7 }, { dc: 0.35, p: 0.45 }, { dc: 0.3, p: 0.25 }], tile: 'jtile' });
        const cap = s.box('tile', X - 0.13, roofY - L - 0.2, zR + 0.02, X + 0.13, roofY + L + 0.2, zR + 0.28, { role: 'jridge', manual: true });
        for (const key of ['x-1', 'x1']) for (const q of laid[0].sides[key]) b.weld(cap, q.id, s.at(X, roofY + (q.a0 + q.a1) / 2, zR + 0.05));
        for (const e of [-1, 1]) { const w0 = s.box('tile', X - 0.12, roofY + e * (L + 0.2) - 0.15, zR + 0.28, X + 0.12, roofY + e * (L + 0.2) + 0.15, zR + (L > 1 ? 0.72 : 0.6), { role: 'chiwen', manual: true }); b.weld(w0, cap, s.at(X, roofY + e * (L + 0.2), zR + 0.28)); }
      };
      bayAt(-YC + 0.2, YC - 0.2, 3.6, 4.6, 5.6, 0, 1.5);
      for (const e of [-1, 1]) { const y0 = e < 0 ? -YS + 0.2 : YC + 0.2, y1 = e < 0 ? -YC - 0.2 : YS - 0.2; bayAt(y0, y1, 2.8, 3.6, 4.4, e * 3.02, 0.6); }
    }
    // 配殿遗址：台基上两排柱子，北排还托着额枋，南排已断；后面一道红墙，墙头覆瓦，东头塌了一截
    deck(s, -2.4, -3.4, 8.4, 3.0, 0, 0.5, 'plinth', 1.35);
    const XS = [-1.4, 1.6, 4.6, 7.4];
    XS.forEach((x, i) => { pillar(s, x, 2.3, 0.5, 4.2); const h = [3.7, 2.2, 1.2, 0.6][i]; s.box('stone', x - 0.27, -2.7 - 0.27, 0.5, x + 0.27, -2.7 + 0.27, 0.64, { role: 'plinth' }); for (let z = 0.64; z < 0.5 + h - 0.05; z += 1.0) s.box('timber', x - 0.16, -2.86, z, x + 0.16, -2.54, Math.min(z + 1.0, 0.5 + h), { role: 'pillar' }); });
    for (let k = 0; k < 3; k++) s.box('timber', XS[k] + 0.16, 2.18, 3.75, XS[k + 1] - 0.16, 2.42, 4.2, { role: 'beam' });
    run(s, 'timber', 'x', XS[0] - 0.16, XS[2] + 0.16, 2.14, 2.46, 4.2, 4.45, 'board', 1.8);
    wall(s, { along: 'x', at: 3.9, from: -6.5, to: 9.6, thick: 0.5, courses: 6, z0: 0, L: 1.2, role: 'redwall', reach: (c) => (c < 2 ? [-6.5, 9.6] : c < 4 ? [-6.5, 7.8] : [-6.5, 5.6]) });
    skirt(s, { cx: -0.45, cy: 3.9, ax: 6.05, ay: 0, z: 3.14, rows: [{ dc: 0.45, p: 0.55 }], wings: false });
    // 塌下来的瓦与柱段散在地上；殿前一只铜鼎
    for (const [x, y, w, h, r] of [[3.4, -1.0, 1.3, 0.12, 'tile'], [5.6, -0.4, 1.3, 0.12, 'tile'], [6.2, -1.7, 1.0, 0.3, 'pillar'], [2.6, 0.6, 1.0, 0.3, 'pillar'], [4.9, 1.2, 1.3, 0.12, 'tile']]) s.box(r === 'tile' ? 'tile' : 'timber', x, y, 0.5, x + w, y + (r === 'tile' ? 0.9 : 0.3), 0.5 + (r === 'tile' ? h : 0.3), { role: r === 'tile' ? 'jtile' : 'pillar', manual: true });
    s.box('stone', 2.4, -4.6, 0, 3.6, -3.6, 0.3, { role: 'ashlar' });
    s.box('steel', 2.55, -4.45, 0.3, 3.45, -3.75, 0.85, { role: 'bell', manual: true });
    for (const e of [-1, 1]) lantern(s, -5.2, e * 2.6, 0);
  }

  // ============================================================================================================ the trees
  // Of each tree only its trunk is here, a piece for every stretch of it along its own line, and each is held fast where it stands: a thing to be struck, to stop what is
  // thrown at it. A tree is not moved by the physics (trees.js does that, by rule). When a tree is destroyed these are let go, and are then logs like any other timber.
  b.group = 'trees';
  const Ph = (v) => [v[0], -v[2], v[1]];
  for (const t of trees) {
    if (!t || !t.parts?.length || !t.kind) continue;
    for (const id of t.parts) {
      const p = parts[id];
      if (p.kind !== 'trunk') continue;
      const a = Ph(p.a), e = Ph(p.b), d = sub(e, a), w = p.r * 1.8;
      p.piece = b.box('timber', lerp3(a, e, 0.5), [len(d), w, w], { rot: frame(norm(d)), manual: true, fixed: true, role: 'tree' });
    }
  }

  // ============================================================================================================ the ground about them
  // What falls must land on something: squares of ground five metres across, each as high as the meadow is there.
  b.group = 'ground';
  const T = 5, seen = new Set();
  for (const [wx, wz] of Object.values(SITES)) for (let i = Math.floor((wx - 24) / T); i <= Math.floor((wx + 24) / T); i++) for (let j = Math.floor((wz - 24) / T); j <= Math.floor((wz + 24) / T); j++) {
    if (seen.has(i + ',' + j)) continue;
    seen.add(i + ',' + j);
    const top = gnd((i + 0.5) * T, (j + 0.5) * T) - 0.08;
    b.span('ground', [i * T, -(j + 1) * T, top - 6], [(i + 1) * T, -j * T, top], { fixed: true, manual: true, role: 'ground' });
  }
  // (and further off, wherever anything may be thrown or a tree may fall, in broader squares)
  const T2 = 8;
  for (let i = Math.floor(-92 / T2); i <= Math.floor(92 / T2); i++) for (let j = Math.floor(-96 / T2); j <= Math.floor(88 / T2); j++) {
    const cx = (i + 0.5) * T2, cz = (j + 0.5) * T2;
    if (Math.hypot(cx, cz + 4) > 94 || Object.values(SITES).some(([wx, wz]) => Math.abs(cx - wx) < 20 && Math.abs(cz - wz) < 20)) continue;
    // (never higher than the lowest of the meadow there: on a slope a square at its middle's height would bury the foot of whatever stands on it)
    let top = 1e9; for (let u = 0; u <= 1; u += 0.5) for (let v = 0; v <= 1; v += 0.5) top = Math.min(top, gnd((i + u) * T2, (j + v) * T2)); top -= 0.1;
    b.span('ground', [i * T2, -(j + 1) * T2, top - 6], [(i + 1) * T2, -j * T2, top], { fixed: true, manual: true, role: 'ground' });
  }
  // (and far under all of it, one floor: whatever slips through the ground where it has been dug comes to rest there, out of sight, and the physics can rest too)
  b.group = 'ground';
  b.span('ground', [-110, -110, -16], [110, 110, -14], { fixed: true, manual: true, role: 'bedrock' });
  // ============================================================================================================ earth
  // What the ground is broken into, when it is broken: sods (a slab of earth with its turf on it) and clods. They are
  // pieces like the rest, so every spell does to them what it does to a stone. Until the ground is broken somewhere
  // they are kept out of the way, on a shelf of their own far off and far down, and when it is they are put there.
  b.group = 'earth';
  {
    const X = 400, Y = 0, Z = -30, GAP = 2.7, ROW = 16;
    b.span('ground', [X - 3, Y - 3, Z - 2], [X + ROW * GAP + 1, Y + 15 * GAP + 1, Z], { fixed: true, manual: true, role: 'shelf' });
    const SODS = [[1.7, 1.3, 0.42], [1.3, 1.1, 0.36], [2.1, 1.5, 0.46], [1.0, 0.9, 0.32], [1.5, 1.0, 0.4]], CLODS = [[0.56, 0.5, 0.4], [0.42, 0.4, 0.34], [0.34, 0.3, 0.26], [0.7, 0.5, 0.36]];
    for (let q = 0; q < 224; q++) {
      const sod = q < 72, size = sod ? SODS[q % SODS.length] : CLODS[q % CLODS.length];
      b.box('earth', [X + (q % ROW) * GAP, Y + Math.floor(q / ROW) * GAP, Z + size[2] / 2 + 0.003], size, { manual: true, role: sod ? 'sod' : 'clod' });
    }
  }
  // 御剑诀：屋面上的瓦、脊、翼角这些斜放或手焊的件，凡是嵌进了别的构件里的，都焊上（焊住的两件不会互相顶开）
  {
    const P = b.pieces.filter((p) => p.group !== 'earth' && p.group !== 'ground' && p.group !== 'trees'), cell = 1.5, grid = new Map(), seen = new Set(b.welds.map((w) => Math.min(w.a, w.b) * 1e6 + Math.max(w.a, w.b)));
    const rad = (p) => Math.hypot(p.size[0], p.size[1], p.size[2]) / 2;
    for (const p of P) { const r = rad(p); for (let x = Math.floor((p.pos[0] - r) / cell); x <= Math.floor((p.pos[0] + r) / cell); x++) for (let y = Math.floor((p.pos[1] - r) / cell); y <= Math.floor((p.pos[1] + r) / cell); y++) for (let z = Math.floor((p.pos[2] - r) / cell); z <= Math.floor((p.pos[2] + r) / cell); z++) { const k = x + ',' + y + ',' + z; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); } }
    for (const list of grid.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j], key = Math.min(A.id, B.id) * 1e6 + Math.max(A.id, B.id);
      if (seen.has(key) || !(A.manual || B.manual) || (A.fixed && B.fixed)) continue;
      seen.add(key);
      if (overlapDepth(A, B) > 0.006) b.weld(A.id, B.id, lerp3(A.pos, B.pos, 0.5));
    }
  }
  b.autoWeld();
  return { builder: b, floors };
}
