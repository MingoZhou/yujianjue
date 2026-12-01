// One Euro Filter：低速时强平滑去抖，高速时几乎无延迟（Casiez et al. 2012）
class LowPass {
  constructor() { this.y = null; }
  filter(x, a) { this.y = this.y === null ? x : a * x + (1 - a) * this.y; return this.y; }
}
const alpha = (cutoff, dt) => { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); };
export class OneEuro {
  constructor(minCutoff = 1.6, beta = 0.04, dCutoff = 1.2) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
    this.x = new LowPass(); this.dx = new LowPass(); this.prev = null; this.v = 0;
  }
  reset() { this.x = new LowPass(); this.dx = new LowPass(); this.prev = null; this.v = 0; }
  filter(value, dt) {
    if (this.prev === null) { this.prev = value; this.x.filter(value, 1); this.dx.filter(0, 1); return value; }
    dt = Math.max(1e-3, dt);
    const d = (value - this.prev) / dt; this.prev = value;
    const ed = this.dx.filter(d, alpha(this.dCutoff, dt));
    this.v = ed;
    const cutoff = this.minCutoff + this.beta * Math.abs(ed);
    return this.x.filter(value, alpha(cutoff, dt));
  }
}
