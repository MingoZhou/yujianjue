// The staff, as it is held: old twisted wood, a wrapped grip, and at its head three prongs grown round a crystal
// that hangs between them without touching, turning slowly. A band of runes is cut into the wood under the head.
// It is drawn by itself after the world, close to the eye, and moves as a held thing does: it lags a turn of the
// head, dips with each step, and is never quite still.
import * as THREE from 'three';
import { SIGIL } from './sigil.js';
import { CELLS } from './air.js';
import { knead, roll } from './shape.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, HEART = V(0.002, 0.198, 0);

// The staff itself, whoever holds it: its wood, runes, crystal and what keeps the crystal company.
function build({ air, atlas }) {
  const U = air.uniforms;
  const own = {
    uSunV: { value: V(0, 1, 0) }, uSunCol: U.uSunCol, uSkyCol: U.uSkyCol, uNow: U.uNow, uShade: { value: 1 },
    uGlow: { value: new THREE.Color('#58d8ff') }, uHeart: { value: V(0, 0, -1) }, uPower: { value: 1 }, tRunes: { value: atlas },
  };
  const rig = new THREE.Group();

  // --- the wood ---
  const parts = [];
  // (a rolled piece knows, at each point of its skin, how far along it that is and how far round: the grain follows that)
  const coil = (g, points) => {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal'), len = curve.getLength(), N = 160, P = [], Nn = [], B = [], t = V(0, 0, 0), nrm = V(0, 1, 0);
    curve.getTangentAt(0, t);
    if (Math.abs(t.y) > 0.9) nrm.set(1, 0, 0);
    for (let i = 0; i <= N; i++) { curve.getTangentAt(i / N, t); nrm.addScaledVector(t, -nrm.dot(t)).normalize(); P.push(curve.getPointAt(i / N)); Nn.push(nrm.clone()); B.push(V(0, 0, 0).crossVectors(t, nrm)); }
    const p = g.attributes.position, c = new Float32Array(p.count * 3), v = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      let best = 0, bd = 1e9;
      for (let j = 0; j <= N; j++) { const d = v.distanceToSquared(P[j]); if (d < bd) { bd = d; best = j; } }
      v.sub(P[best]);
      const a = Math.atan2(v.dot(B[best]), v.dot(Nn[best]));
      c.set([Math.cos(a), Math.sin(a), (best / N) * len], i * 3);
    }
    g.setAttribute('coil', new THREE.BufferAttribute(c, 3));
    return g;
  };
  const add = (g, colour, kind) => {
    const n = g.attributes.position.count, c = new THREE.Color(colour), tint = new Float32Array(n * 3), k = new Float32Array(n);
    for (let i = 0; i < n; i++) { tint.set([c.r, c.g, c.b], i * 3); k[i] = kind; }
    g.setAttribute('tint', new THREE.BufferAttribute(tint, 3)); g.setAttribute('kind', new THREE.BufferAttribute(k, 1));
    if (!g.attributes.coil) { const co = new Float32Array(n * 3); for (let i = 0; i < n; i++) co[i * 3] = 1; g.setAttribute('coil', new THREE.BufferAttribute(co, 3)); }
    if (!g.attributes.normal) g.computeVertexNormals();
    g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  // 御剑诀：法杖换成仙剑（七星剑）。剑身六棱截面、中脊起线、两刃开锋，近剑格处竖刻「敕令天雷」，其上嵌北斗七星金点；
  // 剑格是一朵如意云头，两端卷起，正中嵌玉；缠丝剑柄，金箍；剑首又是一朵小如意，下挂红穗。
  // (y 轴为剑的方向：剑尖在上；剑柄在 GRIP 处，与原法杖握点相同，剑光所在的 HEART 落在剑身上段)
  const GOLD = '#d9ae4e', STEEL = '#d0d3d2';
  const y0 = -0.43, y1 = 0.41, BW = 0.0195, Tk = 0.0048;
  let bladeG;
  { // 剑身 —— kind 5（精钢），coil = (横向 -1..1, 0, 沿剑长 m)
    const N = 48, pos = [], co = [];
    const wAt = (u) => (u < 0.84 ? BW * (1 - 0.2 * u) : BW * 0.832 * Math.pow(Math.max(0, (1 - u) / 0.16), 0.7));
    const ring = (u) => { const y = y0 + (y1 - y0) * u, w = wAt(u), t = Tk * Math.max(0.2, w / BW); return [[w, y, 0, 1], [0.62 * w, y, 0.8 * t, 0.62], [0, y, t, 0], [-0.62 * w, y, 0.8 * t, -0.62], [-w, y, 0, -1], [-0.62 * w, y, -0.8 * t, -0.62], [0, y, -t, 0], [0.62 * w, y, -0.8 * t, 0.62]]; };
    for (let i = 0; i < N; i++) {
      const a = ring(i / N), b = ring((i + 1) / N);
      for (let k = 0; k < 8; k++) {
        const k2 = (k + 1) % 8, quad = [a[k], b[k], b[k2], a[k], b[k2], a[k2]];
        for (const q of quad) { pos.push(q[0], q[1], q[2]); co.push(q[3], 0, q[1] - y0); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('coil', new THREE.Float32BufferAttribute(co, 3));
    g.computeVertexNormals();
    bladeG = g.clone();
    add(g, STEEL, 5);
  }
  // 如意云头：右半边的轮廓（下沿、卷云、上沿），镜像成整朵，挤出成片，边上倒角
  const ruyi = (sx, sy, depth) => {
    const R = [[0, -0.02], [0.012, -0.018], [0.024, -0.0145], [0.035, -0.0095], [0.044, -0.0035]];
    for (let k = 0; k <= 14; k++) { const th = -1.2 + (k / 14) * 4.6, r = 0.0125 - 0.006 * (k / 14); R.push([0.05 + Math.cos(th) * r, 0.008 + Math.sin(th) * r]); }
    R.push([0.04, 0.0125], [0.028, 0.0105], [0.017, 0.013], [0.007, 0.018], [0, 0.0205]);
    const pts = [...R.map(([x, y]) => new THREE.Vector2(x * sx, y * sy)), ...R.slice(1, -1).reverse().map(([x, y]) => new THREE.Vector2(-x * sx, y * sy))];
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0018, bevelSegments: 2, curveSegments: 4 });
    return g.translate(0, 0, -depth / 2);
  };
  add(ruyi(1.2, 1.1, 0.02).translate(0, -0.447, 0), GOLD, 2);
  for (const e of [-1, 1]) add(new THREE.SphereGeometry(0.0075, 12, 8).scale(1, 1.25, 0.45).translate(0, -0.444, e * 0.0125), '#4fc79a', 2);
  // 剑柄：缠丝，两头金箍
  add(new THREE.CylinderGeometry(0.0155, 0.0145, 0.012, 16).translate(0, -0.472, 0), GOLD, 2);
  const GRIP0 = [V(0, -0.478, 0), V(0, -0.56, 0), V(0, -0.638, 0)];
  add(coil(roll(GRIP0, (t) => 0.0118 + 0.0014 * Math.sin(t * Math.PI), { around: 12, every: 0.01 }), GRIP0), '#1a2233', 1);
  add(new THREE.CylinderGeometry(0.0138, 0.015, 0.012, 16).translate(0, -0.644, 0), GOLD, 2);
  // 剑首：一朵小如意，下面一只小环挂剑穗
  add(ruyi(0.55, 0.62, 0.016).rotateZ(Math.PI).translate(0, -0.662, 0), GOLD, 2);
  add(new THREE.TorusGeometry(0.006, 0.0018, 6, 14).rotateY(Math.PI / 2).translate(0, -0.681, 0), GOLD, 2);
  const woodMaterial = new THREE.ShaderMaterial({
    uniforms: own,
    vertexShader: /* glsl */ `
      attribute vec3 tint; attribute float kind; attribute vec3 coil; varying vec3 vRest; varying vec3 vN; varying vec3 vTint; varying float vKind; varying vec3 vView; varying vec3 vCoil;
      void main() { vRest = position; vN = normalize(normalMatrix * normal); vTint = tint; vKind = kind; vCoil = coil; vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: CELLS + /* glsl */ `
      varying vec3 vRest; varying vec3 vN; varying vec3 vTint; varying float vKind; varying vec3 vView; varying vec3 vCoil;
      uniform vec3 uSunV; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uGlow; uniform vec3 uHeart; uniform float uShade; uniform float uPower; uniform float uNow; uniform sampler2D tRunes;
      float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      void main() {
        vec3 N = normalize(vN), alb = vTint, lit = vec3(0.0);
        // how far round the piece this is (in turns), and how far along it (m)
        float th = atan(vCoil.y, vCoil.x) / 6.2832, s = vCoil.z, spec = 0.0;
        if (vKind < 0.5) {
          // Old wood, grown with a twist in it. Its grain runs along it in long lines that wander: dark in the furrow, with a
          // pale edge beside each where it is worn. Broader bands of two browns. Here and there a knot the grain goes round.
          float tw = th + s * 0.9;
          float cell = floor(s / 0.19), ks = (cell + 0.3 + 0.4 * h1(cell)) * 0.19, ka = h1(cell + 9.0), has = step(0.35, h1(cell + 4.0));
          vec2 kd = vec2((fract(tw - ka + 0.5) - 0.5) * 0.13, s - ks); float kr = length(kd * vec2(1.0, 0.75)), knot = (1.0 - smoothstep(0.004, 0.02, kr)) * has;
          alb = mix(alb, vTint * 0.42, (1.0 - smoothstep(0.003, 0.008, kr)) * has);
          alb *= 1.0 - 0.3 * knot * (0.5 + 0.5 * sin(kr * 1400.0));
          float g1 = sin(tw * 6.2832 * 9.0 + sin(s * 34.0) * 1.1 + sin(s * 7.0 + tw * 12.0) * 1.6 + knot * 5.0);
          float g2 = sin(tw * 6.2832 * 23.0 + sin(s * 61.0) * 1.3 + 2.0);
          alb *= 0.86 + 0.2 * smoothstep(-0.3, 0.7, sin(tw * 6.2832 * 3.0 + sin(s * 11.0) * 2.0)) + 0.05 * g2;
          float furrow = smoothstep(0.72, 0.95, g1);
          alb = mix(alb, vTint * 0.42, furrow * 0.85);
          alb += vTint * 0.3 * smoothstep(0.35, 0.7, g1) * (1.0 - furrow);
          // A channel is cut into it that winds up it once and again, and the crystal's light runs up the channel to the crystal.
          float mask = smoothstep(-0.37, -0.33, vRest.y) * (1.0 - smoothstep(-0.16, -0.15, vRest.y) * (1.0 - smoothstep(-0.07, -0.06, vRest.y)));
          float ch = abs(fract(th + s * 4.6) - 0.5), cut = (1.0 - smoothstep(0.035, 0.06, ch)) * mask, core = (1.0 - smoothstep(0.0, 0.03, ch)) * mask;
          alb = mix(alb, vTint * 0.28, cut);
          lit = uGlow * core * uPower * (0.55 + 0.75 * pow(0.5 + 0.5 * sin(s * 26.0 - uNow * 3.2), 3.0));
          // small marks cut beside it, like tallies
          float tk = fract(s * 46.0), tm = step(0.42, tk) * step(tk, 0.58) * step(0.075, ch) * step(ch, 0.12) * mask * step(0.5, h1(floor(s * 46.0)));
          alb = mix(alb, vTint * 0.35, tm); lit += uGlow * tm * uPower * 0.25;
        } else if (vKind < 1.5) {
          // leather, wound round: a line at each turn, and a line of stitches up it
          float turn = fract(s * 40.0 + th);
          alb *= 0.74 + 0.32 * smoothstep(0.04, 0.16, turn) * (1.0 - 0.6 * smoothstep(0.86, 1.0, turn));
          alb *= 0.92 + 0.1 * sin(th * 6.2832 * 40.0 + s * 300.0);
          float st = abs(fract(th + 0.25) - 0.5);
          alb = mix(alb, vec3(0.8, 0.7, 0.5), (1.0 - smoothstep(0.004, 0.009, abs(st - 0.02))) * step(0.3, fract(s * 85.0)) * 0.85);
        } else if (vKind < 2.5) {
          // gold: darker in the lines engraved round it, and it shines
          float a = atan(vRest.z, vRest.x);
          alb *= 0.72 + 0.4 * smoothstep(-0.3, 0.5, sin(a * 18.0));
          spec = 1.0;
        } else if (vKind > 4.5) {
          // 精钢剑身：两刃开锋处更亮，中脊一线剑光随施法颜色流动；近剑格竖刻四字，其上嵌北斗七星
          float across = abs(vCoil.x), u = vCoil.z, edge = smoothstep(0.6, 0.66, across);
          alb = vTint * mix(0.62 + 0.12 * sin(vRest.y * 210.0 + across * 3.0), 1.05, edge);
          spec = mix(1.3, 2.2, edge);
          float ridge = 1.0 - smoothstep(0.0, 0.08, across);
          float flow = pow(0.5 + 0.5 * sin(u * 22.0 - uNow * 5.0), 6.0);
          lit = uGlow * uPower * (ridge * (0.12 + 0.5 * flow) * (0.3 + 0.7 * smoothstep(0.1, 0.8, u)) + 0.015);
          lit += vec3(1.0) * smoothstep(0.93, 1.0, across) * 0.3 * uShade;
          float uu = (u - 0.045) / 0.034, gi = floor(uu);
          if (gi >= 0.0 && gi < 4.0 && across < 0.6) {
            float id = gi < 0.5 ? 24.0 : gi < 1.5 ? 21.0 : gi < 2.5 ? 26.0 : 25.0;
            vec2 q = vec2((vRest.z < 0.0 ? -vCoil.x : vCoil.x) / 1.25 + 0.5, fract(uu));
            q = (q - 0.5) * 1.12 + 0.5;
            float gch = (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) ? texture2D(tRunes, (vec2(mod(id, 8.0), 3.0 - floor(id / 8.0)) + q) / vec2(8.0, 4.0)).r : 0.0;
            alb *= 1.0 - 0.55 * gch; lit += (uGlow * (0.5 + 0.9 * uPower) + vec3(0.25, 0.18, 0.05)) * gch * 0.8;
          }
          float star = 0.0;
          for (int k = 0; k < 7; k++) {
            float fk = float(k); vec2 sp = vec2(k == 0 ? 0.0 : k == 1 ? 0.3 : k == 2 ? 0.12 : k == 3 ? -0.18 : k == 4 ? -0.05 : k == 5 ? 0.22 : 0.36, 0.2 + fk * 0.034);
            star = max(star, 1.0 - smoothstep(0.0018, 0.0028, length(vec2((vCoil.x - sp.x) * 0.018, u - sp.y))));
          }
          alb = mix(alb, vec3(0.95, 0.74, 0.32), star); spec = mix(spec, 2.4, star); lit += vec3(1.0, 0.75, 0.3) * star * (0.15 + 0.35 * uPower);
        } else if (vKind > 3.5) {
          // a leaf: lighter where it is turned to the sky
          alb *= 0.85 + 0.3 * smoothstep(0.0, 1.0, N.y * 0.5 + 0.5);
        }
        float sun = smoothstep(-0.1, 0.55, dot(N, uSunV)) * uShade;
        vec3 col = alb * (uSunCol * sun + uSkyCol * (0.75 + 0.6 * (N.y * 0.5 + 0.5)) + vec3(0.06, 0.07, 0.04));
        // (a light along its edges, as a painter puts on a round thing to turn it)
        col += alb * uSunCol * pow(1.0 - abs(dot(N, normalize(-vView))), 3.0) * 0.5 * uShade;
        vec3 R = reflect(normalize(vView), N);
        col += spec * (uSunCol * pow(max(dot(R, uSunV), 0.0), 16.0) * 1.3 * uShade + alb * uSkyCol * 0.5 * pow(max(R.y, 0.0), 2.0));
        // the crystal's light on what is round it
        float d = distance(vView, uHeart);
        col += alb * uGlow * uPower * (1.6 / (1.0 + 900.0 * d * d)) * (0.4 + 0.6 * max(dot(N, normalize(uHeart - vView)), 0.0)) * (1.0 + spec);
        if (vKind > 4.5 && vKind < 5.5) col = mix(col, vec3(dot(col, vec3(0.3, 0.4, 0.3))) * vec3(1.02, 1.0, 0.97), 0.55);
        gl_FragColor = vec4(col + lit * 1.6, 1.0);
      }`,
  });
  const wood = new THREE.Mesh(mergeGeometries(parts), woodMaterial);
  rig.add(wood);
  // 剑气：剑身外一层淡淡的光，随所施法诀变色，越近剑尖越淡
  {
    const g = bladeG; g.scale(2.4, 1.02, 5).translate(0, 0.004, 0); g.deleteAttribute('normal');
    const aura = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: own,
      vertexShader: /* glsl */ `attribute vec3 coil; varying vec3 vC; void main() { vC = coil; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vC; uniform vec3 uGlow; uniform float uPower; uniform float uNow;
        void main() { float a = pow(1.0 - abs(vC.x), 2.0) * smoothstep(0.0, 0.08, vC.z) * (1.0 - smoothstep(0.62, 0.84, vC.z)) * (0.8 + 0.2 * sin(vC.z * 30.0 - uNow * 4.0));
          gl_FragColor = vec4(uGlow * a * (0.1 + 0.22 * uPower), 1.0); }`,
    }));
    aura.renderOrder = 2; rig.add(aura);
  }

  // --- the runes cut round it, under the head ---（仙剑上不刻西式符文）
  if (false) {
    const pos = [], uv = [], index = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, glyph = (i * 5 + 3) % 32, u0 = (glyph % 8) / 8, v0 = 1 - (Math.floor(glyph / 8) + 1) / 4, r = 0.0265, hw = 0.01, hh = 0.015, p = pos.length / 3;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const b = a + (x * hw) / r; pos.push(Math.cos(b) * r, -0.11 + y * hh, Math.sin(b) * r); uv.push(u0 + ((1 - x) / 2) / 8, v0 + ((y + 1) / 2) / 4); }
      index.push(p, p + 1, p + 2, p, p + 2, p + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    rig.add(new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...own, tRunes: { value: atlas } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying float vA; void main() { vUv = uv; vA = atan(position.z, position.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vA; uniform sampler2D tRunes; uniform vec3 uGlow; uniform float uNow; uniform float uPower;
        void main() { float a = texture2D(tRunes, vUv).r; gl_FragColor = vec4(uGlow * a * uPower * (1.2 + 1.2 * sin(uNow * 1.6 - vA)), 1.0); }`,
    })));
  }

  // --- the crystal ---
  const gemOf = (small) => new THREE.ShaderMaterial({
    defines: small ? { SMALL: 1 } : {},
    uniforms: own,
    vertexShader: /* glsl */ `varying vec3 vView; varying vec3 vRest; void main() { vRest = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vView; varying vec3 vRest; uniform vec3 uGlow; uniform vec3 uSunV; uniform float uNow; uniform float uPower;
      void main() {
        vec3 N = normalize(cross(dFdx(vView), dFdy(vView))), E = normalize(-vView);
        float facing = abs(dot(N, E)), rim = pow(1.0 - facing, 2.0);
        // each face has its own depth of colour, by which way it is turned; it is brightest along its edges and at its
        // heart; within it are flaws, planes that catch the light and lose it as it turns; and white where a face catches the sun
        float face = 0.3 + 0.7 * pow(max(dot(N, normalize(vec3(-0.4, 0.5, 0.75))), 0.0), 1.5);
        float heart = exp(-dot(vRest.xz, vRest.xz) * 9000.0 - vRest.y * vRest.y * 1400.0);
        #ifdef SMALL
        heart *= 0.1;
        #endif
        vec3 into = vRest - E * 0.006;
        float flaw = pow(abs(sin(dot(into, vec3(210.0, 95.0, 160.0)) + uNow * 0.4)), 14.0) + 0.7 * pow(abs(sin(dot(into, vec3(-130.0, 180.0, 90.0)) + 1.7)), 18.0);
        float vein = smoothstep(0.75, 1.0, sin(vRest.y * 180.0 - uNow * 2.4 + sin(vRest.x * 400.0) * 1.5)) * heart;
        vec3 col = (uGlow * (0.22 + 0.9 * face + 1.7 * rim + 0.55 * flaw) + vec3(0.7, 1.0, 1.0) * (1.3 * heart + 0.8 * vein)) * (0.85 + 0.15 * sin(uNow * 2.3)) * uPower;
        col += vec3(1.0) * (pow(max(dot(reflect(-E, N), uSunV), 0.0), 24.0) * 2.8 + pow(max(dot(reflect(-E, N), normalize(vec3(0.3, 0.8, 0.5))), 0.0), 40.0) * 1.2);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const gemMaterial = gemOf(false), chipMaterial = gemOf(true);
  const shard = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 6).toNonIndexed();
  const gem = new THREE.Mesh(shard([[0, -0.056], [0.011, -0.036], [0.0185, -0.014], [0.021, 0.012], [0.014, 0.038], [0.0, 0.062]]), gemMaterial);
  // small pieces of it keep it company, going slowly round
  const chips = [0, 1, 2].map((i) => { const m = new THREE.Mesh(shard([[0, -0.012], [0.0042, -0.003], [0.0036, 0.006], [0, 0.014]]), chipMaterial); rig.add(m); return { m, r: 0.034 + 0.006 * i, sp: 0.5 + 0.17 * i, ph: i * 2.1, y: (i - 1) * 0.03 }; });
  // and a charm hangs from the curl by a cord: a bead of gold and a drop of the same crystal. It hangs as the world has down, and swings.
  const charm = new THREE.Group();
  charm.position.set(0, -0.686, 0); // 剑穗挂在剑首环下
  rig.add(charm);
  {
    const bits = [], put = (g, colour, kind) => { const n = g.attributes.position.count, c = new THREE.Color(colour), tint = new Float32Array(n * 3), k = new Float32Array(n).fill(kind), co = new Float32Array(n * 3); for (let i = 0; i < n; i++) { tint.set([c.r, c.g, c.b], i * 3); co[i * 3] = 1; } g.setAttribute('tint', new THREE.BufferAttribute(tint, 3)); g.setAttribute('kind', new THREE.BufferAttribute(k, 1)); g.setAttribute('coil', new THREE.BufferAttribute(co, 3)); g.deleteAttribute('uv'); bits.push(g.index ? g.toNonIndexed() : g); };
    put(new THREE.CylinderGeometry(0.0012, 0.0012, 0.03, 5).translate(0, -0.015, 0), '#b81e1e', 3);
    put(new THREE.SphereGeometry(0.0075, 10, 8).translate(0, -0.034, 0), '#4fb88c', 2); // 玉珠
    put(new THREE.CylinderGeometry(0.006, 0.004, 0.012, 10).translate(0, -0.046, 0), '#c8a040', 2);
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; put(new THREE.CylinderGeometry(0.0016, 0.001, 0.085, 4).rotateZ(Math.cos(a) * 0.1).rotateX(Math.sin(a) * 0.1).translate(Math.cos(a) * 0.004, -0.095, Math.sin(a) * 0.004), k % 3 ? '#c4231d' : '#9e1712', 3); }
    const hung = new THREE.Mesh(mergeGeometries(bits), woodMaterial);
    hung.frustumCulled = false;
    charm.add(hung);
  }
  gem.position.copy(HEART);
  rig.add(gem);
  // (仙剑没有悬浮的水晶：只留剑身上的光晕)
  gem.visible = false; for (const c of chips) c.m.visible = false;
  // its glow in the air round it, and the motes that keep to it
  const soft = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...own, uSize: { value: 1 } },
    vertexShader: /* glsl */ `varying vec2 vC; uniform float uSize; void main() { vC = position.xy; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vC; uniform vec3 uGlow; uniform float uPower; void main() { float r = length(vC); gl_FragColor = vec4(uGlow * uPower * (exp(-r * r * 7.0) * 0.5 + exp(-r * r * 60.0) * 0.6) * (1.0 - smoothstep(0.8, 1.0, r)), 1.0); }`,
  });
  const quad = new THREE.PlaneGeometry(2, 2);
  const halo = new THREE.Mesh(quad, soft.clone());
  halo.material.uniforms = { ...own, uSize: { value: 0.13 } };
  halo.position.copy(HEART);
  rig.add(halo);
  const motes = Array.from({ length: 7 }, (_, i) => {
    const m = new THREE.Mesh(quad, soft.clone());
    m.material.uniforms = { ...own, uSize: { value: 0.006 + 0.004 * (i % 3) } };
    rig.add(m);
    return { m, r: 0.035 + 0.025 * ((i * 7) % 5) / 4, sp: 0.9 + 0.5 * ((i * 3) % 4), ph: i * 1.7, tilt: (i - 3) * 0.35 };
  });
  return { U, own, rig, gem, chips, charm, halo, motes, wood, quad };
}

/** The staff as whoever holds it sees it: drawn by itself after the world, close to the eye. */
export function createStaff({ air, atlas }) {
  const { U, own, rig, gem, chips, charm, halo, motes, wood, quad } = build({ air, atlas });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.01, 20);
  scene.add(rig);
  // The circle a spell draws in the air before the staff as it is gathered: rings, a three-cornered figure, runes
  // round the rim, turning; it grows with the spell.
  const ring = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { ...own, tRunes: { value: atlas }, uCircle: { value: 0 }, uSides: { value: 3 } },
    vertexShader: /* glsl */ `varying vec2 vC; void main() { vC = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vC; uniform sampler2D tRunes; uniform vec3 uGlow; uniform float uNow; uniform float uCircle; uniform float uSides;
      ` + SIGIL + /* glsl */ `
      void main() {
        float r = length(vC), I = sigil(vC, uSides, uNow * 1.1, 1.0, length(fwidth(vC)));
        // (it is small in the eye: only its strong lines are kept, or it would be a plate of light over the crystal)
        I = max(I - 0.22, 0.0) * 0.95 + 0.06 * exp(-(r - 0.94) * (r - 0.94) * 280.0);
        gl_FragColor = vec4((uGlow * min(I, 1.5) + vec3(1.0) * max(I - 0.9, 0.0) * 0.4) * uCircle * 1.5 * step(r, 1.0), 1.0);
      }`,
  }));
  ring.renderOrder = 3;
  scene.add(ring);
  for (const o of [halo, gem, wood, ring, ...motes.map((x) => x.m), ...chips.map((x) => x.m)]) o.frustumCulled = false;
  const want = new THREE.Color('#58d8ff'), cast = { power: 1, circle: 0, kick: 0 }, swing = new THREE.Vector2(), hang = new THREE.Quaternion(), sway = new THREE.Quaternion(), tilt = new THREE.Euler();

  const handOff = new THREE.Vector2();
  const REST = V(0.34, -0.02, -1.2), lag = new THREE.Vector2(), sunV = new THREE.Vector3(), q = new THREE.Quaternion();
  // 御剑飞行时剑在脚下：剑尖朝前、剑面朝天，从眼睛看过去的位置与朝向
  const rideP = V(0, 0, 0), rideQ = new THREE.Quaternion(), rideB = new THREE.Matrix4(), rideX = V(0, 0, 0), rideY = V(0, 0, 0), rideZ = V(0, 1, 0), bank = new THREE.Quaternion(), eyeQi = new THREE.Quaternion();
  return {
    scene, camera, hand: null,
    /** The spell in the staff: its colour, how strongly it is held, how far gathered (0 to 1), and the kick of one thrown. */
    cast(colour, power, circle, kick, dt, sides = 3) {
      ring.material.uniforms.uSides.value = sides;
      own.uGlow.value.lerp(want.copy(colour), Math.min(1, dt * 9));
      cast.power += (power - cast.power) * Math.min(1, dt * 10); cast.circle += (circle - cast.circle) * Math.min(1, dt * 10); cast.kick = kick;
      own.uPower.value = cast.power;
    },
    /** Where the crystal is in the world, as the eye sees it (into `out`). */
    tip(eye, out) {
      const k = Math.tan((eye.fov * Math.PI) / 360) / Math.tan((camera.fov * Math.PI) / 360), h = own.uHeart.value;
      return out.set(h.x * k, h.y * k, h.z).applyQuaternion(eye.quaternion).add(eye.position);
    },
    resize(aspect) {
      camera.aspect = aspect; camera.updateProjectionMatrix();
      // (it is drawn into the nearest sliver of depth there is, so that it is in front of the whole world without the world's depth being lost)
      const e = camera.projectionMatrix.elements;
      for (let c = 0; c < 4; c++) e[c * 4 + 2] = 0.01 * e[c * 4 + 2] - 0.99 * e[c * 4 + 3];
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    },
    /** walker: who holds it. eye: the camera the world is seen through. sun: how much sun reaches them, 0 to 1. */
    update(dt, walker, eye, sun) {
      const t = U.uNow.value, s = Math.min(1, walker.speed / 4.2);
      // it lags a turn of the head and comes after
      lag.x += (-walker.turned.x * 2.2 - lag.x * 9) * dt * 3.2; lag.y += (-walker.turned.y * 2.2 - lag.y * 9) * dt * 3.2;
      lag.clampLength(0, 0.2);
      // (a spell thrown kicks it back; one being gathered lifts it a little)
      const kx = cast.kick, lift = cast.circle * 0.03;
      rig.position.set(REST.x + lag.x * 0.25 + Math.cos(walker.stride * 1.7) * 0.012 * s, REST.y + lag.y * 0.2 + Math.sin(walker.stride * 3.4) * 0.011 * s + Math.sin(t * 1.1) * 0.003 - 0.05 * walker.landed - 0.02 * (walker.grounded ? 0 : 1) + lift, REST.z + kx * 0.07);
      // 御剑诀：仙剑悬浮，随手势移动（hand: 0..1 屏幕位置）并轻轻起伏
      if (this.hand) { const hx = Math.max(0, Math.min(1, this.hand.x)) - 0.5, hy = Math.max(0, Math.min(1, this.hand.y)) - 0.5; handOff.x += (hx * 0.34 - handOff.x) * Math.min(1, dt * 30); handOff.y += (-hy * 0.2 - handOff.y) * Math.min(1, dt * 30); } else { handOff.x *= 1 - Math.min(1, dt * 4); handOff.y *= 1 - Math.min(1, dt * 4); }
      rig.position.x += handOff.x; rig.position.y += handOff.y + Math.sin(t * 1.7) * 0.008;
      rig.rotation.set(-0.22 + lag.y * 0.5 + Math.sin(t * 0.9) * 0.008 + kx * 0.3 - cast.circle * 0.12, -0.25 + lag.x * 0.6, 0.62 + lag.x * 0.4 + Math.cos(walker.stride * 1.7) * 0.02 * s);
      // 御剑：剑飞到脚下，变大，剑尖朝着前进的方向（只转偏航，不随低头抬头），转弯时随身侧倾
      const e = walker.ride ?? 0;
      if (e > 0.001) {
        const E = e * e * (3 - 2 * e), sy = Math.sin(walker.yaw), cy = Math.cos(walker.yaw), k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((eye.fov * Math.PI) / 360);
        rideY.set(sy, 0, cy); rideX.crossVectors(rideY, rideZ);
        rideQ.setFromRotationMatrix(rideB.makeBasis(rideX, rideY, rideZ)).premultiply(bank.setFromAxisAngle(rideY, -(walker.roll ?? 0) * 0.8 + Math.sin(t * 1.3) * 0.02));
        eyeQi.copy(eye.quaternion).invert();
        rideP.set(sy * 1.3, -1.2 + Math.sin(t * 1.6) * 0.02, cy * 1.3).applyQuaternion(eyeQi);
        rideP.x *= k; rideP.y *= k;
        rig.position.lerp(rideP, E);
        rig.quaternion.slerp(rideQ.premultiply(eyeQi), E);
        rig.scale.setScalar(1 + 1.1 * E);
      } else rig.scale.setScalar(1);
      gem.rotation.y = t * 0.7; gem.position.y = HEART.y + Math.sin(t * 1.4) * 0.006;
      for (const o of chips) { const a = t * o.sp + o.ph; o.m.position.set(HEART.x + Math.cos(a) * o.r, gem.position.y + o.y + Math.sin(a * 1.7) * 0.008, Math.sin(a) * o.r); o.m.rotation.set(a * 1.3, a * 0.9, 0.4); }
      // the charm hangs straight down whatever way the staff is held, and swings after a turn of the head or a step
      swing.x += ((lag.x * 2.2 + Math.cos(walker.stride * 1.7) * 0.12 * s) - swing.x) * Math.min(1, dt * 5); swing.y += ((lag.y * 2.2 + Math.sin(t * 1.3) * 0.03) - swing.y) * Math.min(1, dt * 5);
      charm.quaternion.copy(hang.copy(rig.quaternion).invert()).multiply(sway.setFromEuler(tilt.set(swing.y, 0, swing.x)));
      halo.position.copy(gem.position);
      for (const o of motes) { const a = t * o.sp + o.ph; o.m.position.set(HEART.x + Math.cos(a) * o.r, HEART.y + Math.sin(a * 1.3 + o.ph) * 0.035 + Math.sin(o.tilt) * 0.02, Math.sin(a) * o.r); }
      // the sun, as the hand sees it
      own.uSunV.value.copy(sunV.copy(U.uSun.value).applyQuaternion(q.copy(eye.quaternion).invert()));
      own.uShade.value += (sun - own.uShade.value) * Math.min(1, dt * 6);
      rig.updateMatrixWorld(true);
      own.uHeart.value.copy(gem.position).applyMatrix4(rig.matrixWorld);
      ring.position.copy(own.uHeart.value); ring.position.z += 0.02;
      ring.scale.setScalar(0.035 + 0.075 * cast.circle);
      ring.material.uniforms.uCircle.value = Math.min(1, cast.circle * 2);
      halo.material.uniforms.uSize.value = 0.13 * (0.8 + 0.25 * cast.power);
    },
  };
}

/** The same staff as others see it: a thing in the world, to be put in a hand. `group` is the staff, its grip at
 *  GRIP below its head; update it once whoever holds it has moved. */
export const GRIP = new THREE.Vector3(0.008, -0.56, 0);
export function createHeld({ air, atlas }) {
  const { U, own, rig, gem, chips, charm, halo, motes } = build({ air, atlas });
  rig.traverse((o) => { o.frustumCulled = false; });
  const want = new THREE.Color('#58d8ff'), sunV = new THREE.Vector3(), q = new THREE.Quaternion(), away = new THREE.Matrix4();
  let power = 1;
  return {
    group: rig,
    /** The spell in it: its colour, and how strongly it is held. */
    cast(colour, strength, dt) { own.uGlow.value.lerp(want.copy(colour), Math.min(1, dt * 9)); power += (strength - power) * Math.min(1, dt * 10); own.uPower.value = power; },
    /** Where the crystal is in the world (into `out`). */
    heart(out) { return out.copy(gem.position).applyMatrix4(rig.matrixWorld); },
    /** eye: the camera the world is seen through. sun: how much sun reaches it, 0 to 1. */
    update(dt, eye, sun = 1) {
      const t = U.uNow.value;
      gem.rotation.y = t * 0.7; gem.position.y = HEART.y + Math.sin(t * 1.4) * 0.006;
      for (const o of chips) { const a = t * o.sp + o.ph; o.m.position.set(HEART.x + Math.cos(a) * o.r, gem.position.y + o.y + Math.sin(a * 1.7) * 0.008, Math.sin(a) * o.r); o.m.rotation.set(a * 1.3, a * 0.9, 0.4); }
      halo.position.copy(gem.position);
      for (const o of motes) { const a = t * o.sp + o.ph; o.m.position.set(HEART.x + Math.cos(a) * o.r, HEART.y + Math.sin(a * 1.3 + o.ph) * 0.035 + Math.sin(o.tilt) * 0.02, Math.sin(a) * o.r); }
      // the charm hangs as the world has down, however the staff is held
      rig.updateWorldMatrix(true, false);
      charm.quaternion.copy(rig.getWorldQuaternion(q).invert());
      rig.updateMatrixWorld(true);
      own.uSunV.value.copy(sunV.copy(U.uSun.value).applyQuaternion(q.copy(eye.quaternion).invert()));
      own.uShade.value += (sun - own.uShade.value) * Math.min(1, dt * 6);
      own.uHeart.value.copy(gem.position).applyMatrix4(rig.matrixWorld).applyMatrix4(away.copy(eye.matrixWorld).invert());
      halo.material.uniforms.uSize.value = 0.13 * (0.8 + 0.25 * power);
    },
  };
}
