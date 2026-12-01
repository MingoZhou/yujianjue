// Whoever is walking in the meadow: seen through their eyes. They walk, run and jump over the ground as it lies,
// are stopped by trunks and stones, and cannot leave the meadow.
import * as THREE from 'three';

const EYE = 1.66, WALK = 4.2, RUN = 6.6;
// 御剑飞行：常速、疾飞（米/秒），离草地中心多远、多高为限
const FLY = 15, FLY_FAST = 38, FLY_EDGE = 320, FLY_TOP = 420;
/** How far the eye's rise and fall has gone per metre walked (radians): one dip, and so one step heard, every 1.85 m. */
export const BOB = 3.4;

export class Walker {
  constructor(world) {
    this.world = world;
    this.feet = new THREE.Vector3(world.start.x, world.ground(world.start.x, world.start.z), world.start.z);
    this.vel = new THREE.Vector3();
    this.yaw = world.start.yaw; // looks along (sin yaw, 0, cos yaw)
    this.pitch = 0.04; // + looks down
    this.speed = 0; this.stride = 0; this.air = 0; this.landed = 0; this.grounded = true; this.mode = 'move';
    this.turned = new THREE.Vector2(); // how far the eye turned this frame
    // A duel's way of moving, if there is one (duel.js, RULES.move): a jump whose height is held, and another in the air.
    // `hang`: carried by something else, he neither rises nor falls of himself. `steps`: jumps made in the air.
    this.kit = null; this.hang = false; this.asked = 0; this.spare = 0; this.steps = 0;
    // Held in the air by a spell (zenith.js): their feet are at this height, and they neither jump nor fall. null: not held.
    this.aloft = null;
    // 御剑诀：御剑飞行。flying：在剑上；landing：收剑落地途中；roll：转弯时的侧倾；ride：0 在地上，1 在剑上（过渡用）
    this.flying = false; this.landing = false; this.roll = 0; this.ride = 0; this.flySpeed = 0;
  }

  /** 起剑或收剑。 */
  fly(on) {
    if (on && !this.flying) { this.flying = true; this.landing = false; this.grounded = false; this.aloft = null; this.vel.y = Math.max(this.vel.y, 7); }
    else if (!on && this.flying) { this.flying = false; this.landing = true; }
  }

  /** Carried so far over the ground by something other than his own feet (a gust): in short steps, kept out of trunks, stones and what is built at each, and inside the meadow. */
  shove(dx, dz) {
    const w = this.world, f = this.feet, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
    for (let i = 0; i < n; i++) {
      f.x += dx / n; f.z += dz / n;
      for (const c of w.colliders) {
        if (c.tree?.down) continue;
        const ex = f.x - c.x, ez = f.z - c.z, d = Math.hypot(ex, ez), min = c.r + 0.32;
        if (d < min && d > 1e-4) { f.x = c.x + (ex / d) * min; f.z = c.z + (ez / d) * min; }
      }
      w.blockers?.(f);
      const hx = f.x - w.home[0], hz = f.z - w.home[1], d = Math.hypot(hx, hz);
      if (d > w.edge) { f.x = w.home[0] + (hx / d) * w.edge; f.z = w.home[1] + (hz / d) * w.edge; }
    }
  }

  update(dt, inp) {
    const w = this.world, f = this.feet;
    this.yaw -= inp.look.x;
    this.pitch = THREE.MathUtils.clamp(this.pitch + inp.look.y, -1.35, 1.35);
    this.turned.set(inp.look.x, inp.look.y);
    this.ride += ((this.flying ? 1 : 0) - this.ride) * Math.min(1, dt * 3);
    if (this.flying || this.landing) { this.soar(dt, inp); return; }
    this.roll *= 1 - Math.min(1, dt * 6);
    // where they mean to go
    const top = inp.sprint ? RUN : WALK, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = (inp.move.y * sy - inp.move.x * cy) * top, wz = (inp.move.y * cy + inp.move.x * sy) * top;
    const k = 1 - Math.exp(-dt * (this.grounded ? 11 : 2.5));
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;
    f.x += this.vel.x * dt; f.z += this.vel.z * dt;
    // trunks and stones
    for (const c of w.colliders) {
      if (c.tree?.down) continue;
      const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz), min = c.r + 0.32;
      if (d < min && d > 1e-4) { f.x = c.x + (dx / d) * min; f.z = c.z + (dz / d) * min; }
    }
    // and whatever is built and still standing
    w.blockers?.(f);
    // the meadow's edge
    { const dx = f.x - w.home[0], dz = f.z - w.home[1], d = Math.hypot(dx, dz); if (d > w.edge) { f.x = w.home[0] + (dx / d) * w.edge; f.z = w.home[1] + (dz / d) * w.edge; } }
    // the ground, and leaving it
    const g = (w.walk ?? w.ground)(f.x, f.z, f.y), kit = this.kit;
    if (this.aloft != null) { f.y = Math.max(g, this.aloft); this.vel.y = 0; this.grounded = false; this.air += dt; }
    else if (!kit) {
      if (this.grounded) {
        if (inp.jump) { this.vel.y = 4.6; this.grounded = false; this.air = 0; } else f.y = g;
      }
      if (!this.grounded) {
        this.vel.y -= 12.5 * dt; f.y += this.vel.y * dt; this.air += dt;
        if (f.y <= g && this.vel.y < 0) { f.y = g; this.landed = Math.min(1, -this.vel.y / 6); this.vel.y = 0; this.grounded = true; }
      }
    } else {
      // (a jump asked for a moment before landing is not lost; and there is one more to be had in the air)
      this.asked = inp.jump ? kit.early : Math.max(0, this.asked - dt);
      if (this.grounded) this.spare = kit.airJumps;
      if (this.asked > 0 && this.grounded && !this.hang) { this.vel.y = kit.jump; this.grounded = false; this.air = 0; this.asked = 0; }
      else if (inp.jump && !this.grounded && this.spare > 0 && !this.hang) { this.vel.y = kit.airJump; this.spare--; this.steps++; this.asked = 0; }
      // (the ground gone from under them, as off the edge of something stood on: they fall)
      if (this.grounded && f.y - g > 0.8) { this.grounded = false; this.air = 0; this.vel.y = 0; }
      if (this.grounded) f.y = g;
      else {
        this.air += dt;
        // (held, a jump goes its full height; let go, it is cut short. Falling is faster than rising)
        if (this.hang) this.vel.y = 0; else this.vel.y -= (this.vel.y > 0 ? (inp.jumpHeld ? kit.gravity : kit.gravity * 2.4) : kit.fall) * dt;
        f.y += this.vel.y * dt;
        if (f.y <= g && this.vel.y <= 0) { f.y = g; this.landed = Math.min(1, -this.vel.y / 9); this.vel.y = 0; this.grounded = true; }
      }
    }
    this.landed = Math.max(0, this.landed - dt * 3.2);
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded) this.stride += this.speed * dt;
  }

  /** 御剑飞行：往看着的方向飞，空格升、C 降、Shift 疾飞；有惯性，转弯时侧倾；低处才会被树和房子挡住。 */
  soar(dt, inp) {
    const w = this.world, f = this.feet, g0 = (w.walk ?? w.ground)(f.x, f.z, f.y);
    const top = inp.sprint ? FLY_FAST : FLY, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const up = (inp.jumpHeld ? 1 : 0) - (inp.down ? 1 : 0);
    let tx = (inp.move.y * sy * cp - inp.move.x * cy) * top, tz = (inp.move.y * cy * cp + inp.move.x * sy) * top, ty = -inp.move.y * sp * top + up * top * 0.6;
    if (this.landing) { ty = Math.min(ty, -Math.min(45, 11 + 0.25 * Math.max(0, f.y - g0 - 20))); tx *= 0.6; tz *= 0.6; }
    // (悬停时轻轻地浮动)
    if (!inp.move.x && !inp.move.y && !up && !this.landing) ty += Math.sin(performance.now() / 700) * 0.25;
    const k = 1 - Math.exp(-dt * (inp.sprint ? 1.6 : 2.4));
    this.vel.x += (tx - this.vel.x) * k; this.vel.y += (ty - this.vel.y) * k; this.vel.z += (tz - this.vel.z) * k;
    f.x += this.vel.x * dt; f.y += this.vel.y * dt; f.z += this.vel.z * dt;
    // (低空才会撞上树干、石头和房子)
    if (f.y - g0 < 14) {
      for (const c of w.colliders) {
        if (c.tree?.down) continue;
        const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz), min = c.r + 0.32;
        if (d < min && d > 1e-4) { f.x = c.x + (dx / d) * min; f.z = c.z + (dz / d) * min; }
      }
      w.blockers?.(f);
    }
    // 天地之限：远到一定程度就被轻轻推回来
    { const dx = f.x - w.home[0], dz = f.z - w.home[1], d = Math.hypot(dx, dz); if (d > FLY_EDGE) { f.x = w.home[0] + (dx / d) * FLY_EDGE; f.z = w.home[1] + (dz / d) * FLY_EDGE; this.vel.x *= 0.9; this.vel.z *= 0.9; } }
    if (f.y > FLY_TOP) { f.y = FLY_TOP; this.vel.y = Math.min(0, this.vel.y); }
    const g = (w.walk ?? w.ground)(f.x, f.z, f.y), floor = Math.max(g, (w.water ?? -1e9) + 0.15);
    if (f.y < floor + 0.4) {
      if (this.landing) { f.y = g; this.landing = false; this.grounded = true; this.landed = Math.min(1, -this.vel.y / 14); this.vel.y = 0; this.air = 0; }
      else { f.y = floor + 0.4; this.vel.y = Math.max(0, this.vel.y); }
    }
    this.air += dt;
    // 转弯时侧倾，横移时也倾一点
    const want = THREE.MathUtils.clamp(-this.turned.x / Math.max(dt, 1e-3) * 0.05 - inp.move.x * 0.12, -0.45, 0.45) * (this.landing ? 0.3 : 1);
    this.roll += (want - this.roll) * Math.min(1, dt * 4);
    this.flySpeed = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
    this.speed = 0;
  }

  /** Puts the eye where theirs is. */
  look(camera) {
    const f = this.feet, s = Math.min(1, this.speed / WALK);
    const bob = Math.sin(this.stride * BOB) * 0.028 * s, sway = Math.cos(this.stride * BOB * 0.5) * 0.016 * s;
    camera.position.set(f.x + Math.cos(this.yaw) * sway, f.y + EYE + bob - 0.09 * this.landed, f.z - Math.sin(this.yaw) * sway);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(-this.pitch, this.yaw + Math.PI, this.roll);
  }

  place(x, z, yaw) {
    this.flying = this.landing = false; this.roll = 0;
    this.feet.set(x, this.world.ground(x, z), z);
    this.vel.set(0, 0, 0); this.yaw = yaw; this.grounded = true; this.speed = 0;
  }
}
