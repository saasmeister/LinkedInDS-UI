// Losse dingen die je omver rijdt: een blok met acht hoeken dat valt, rolt, schuift en door wagens wordt weggeduwd.
// RD-assen: x oost, y noord, z omhoog, meters.
const { sqrt, abs, min, max, hypot, cos, sin, exp, ceil, random, sign } = Math, STAP = 1 / 180, G = 9.81;

export class Stuiter {
  /** m: massa (kg); hl, hw: halve lengte en breedte; h: hoogte; x, y, z: midden van de voet; a: hoek van de voorkant */
  constructor({ m, hl, hw, h, x, y, z, a, mu = .52, e = .2 }) {
    const hc = h * .46, l = max(hl, .05), w = max(hw, .05); Object.assign(this, { m, hl, hw, h, hc, mu, e, x, y, z: z + hc, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, stil: 0, rust: false, duw: 0, r: hypot(hl, hw, h) });
    this.q = [cos(a / 2), 0, 0, sin(a / 2)]; this.I = [3 / (m * (w * w + h * h / 4)), 3 / (m * (l * l + h * h / 4)), 3 / (m * (l * l + w * w))]; this.R = new Float64Array(9); this.P = new Float64Array(24); this.gr = new Float64Array(8).fill(z); this._R();
  }
  /** draaimatrix (kolommen: voor, links, boven) en de acht hoeken ten opzichte van het zwaartepunt */
  _R() {
    const [w, x, y, z] = this.q, R = this.R, P = this.P; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y + w * z); R[2] = 2 * (x * z - w * y); R[3] = 2 * (x * y - w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z + w * x); R[6] = 2 * (x * z + w * y); R[7] = 2 * (y * z - w * x); R[8] = 1 - 2 * (x * x + y * y);
    for (let i = 0; i < 8; i++) { const a = i & 1 ? this.hl : -this.hl, b = i & 2 ? this.hw : -this.hw, c = i & 4 ? this.h - this.hc : -this.hc; for (let k = 0; k < 3; k++) P[3 * i + k] = R[k] * a + R[3 + k] * b + R[6 + k] * c; }
  }
  /** 1/massa zoals een duw in richting n op punt r (vanaf het zwaartepunt) die voelt */
  _im(rx, ry, rz, nx, ny, nz) { const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, R = this.R; let s = 1 / this.m; for (let k = 0; k < 3; k++) { const l = R[3 * k] * cx + R[3 * k + 1] * cy + R[3 * k + 2] * cz; s += l * l * this.I[k]; } return s; }
  _stoot(rx, ry, rz, jx, jy, jz) { const m = this.m, cx = ry * jz - rz * jy, cy = rz * jx - rx * jz, cz = rx * jy - ry * jx, R = this.R; this.vx += jx / m; this.vy += jy / m; this.vz += jz / m; for (let k = 0; k < 3; k++) { const l = (R[3 * k] * cx + R[3 * k + 1] * cy + R[3 * k + 2] * cz) * this.I[k]; this.wx += R[3 * k] * l; this.wy += R[3 * k + 1] * l; this.wz += R[3 * k + 2] * l; } }
  /** botsing in punt r met normaal n tegen iets dat (ux, uy, uz) gaat; geeft de stoot */
  _raak(rx, ry, rz, nx, ny, nz, ux, uy, uz, e, mu, bij = 0) {
    const vx = this.vx + this.wy * rz - this.wz * ry - ux, vy = this.vy + this.wz * rx - this.wx * rz - uy, vz = this.vz + this.wx * ry - this.wy * rx - uz, vn = vx * nx + vy * ny + vz * nz; if (vn >= bij) return 0;
    const j = (bij - vn * (1 + (vn < -.7 ? e : 0))) / this._im(rx, ry, rz, nx, ny, nz), tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz, t = hypot(tx, ty, tz); this._stoot(rx, ry, rz, nx * j, ny * j, nz * j); if (t > 1e-3) { const k = -min(mu * j, t / this._im(rx, ry, rz, tx / t, ty / t, tz / t)) / t; this._stoot(rx, ry, rz, tx * k, ty * k, tz * k); } return j;
  }
  /** grond(x, y, z) -> hoogte; W: wagens [x, y, hoek, achter, voor, halve breedte, z, vx, vy, draaisnelheid] */
  stap(dt, grond, W) {
    for (const w of W) this._wagen(w, dt); if (this.rust || !(dt > 0)) return; const P = this.P, D = this.gr, n = max(1, ceil(dt / STAP - .01)), h = dt / n; for (let i = 0; i < 8; i++) D[i] = grond(this.x + P[3 * i], this.y + P[3 * i + 1], D[i]);
    for (let s = 0; s < n; s++) {
      this.vz -= G * h; const w = hypot(this.wx, this.wy, this.wz); if (w > 22) { this.wx *= 22 / w; this.wy *= 22 / w; this.wz *= 22 / w; }
      this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h; const q = this.q, a = this.wx * h / 2, b = this.wy * h / 2, c = this.wz * h / 2, [Q, X, Y, Z] = q; q[0] = Q - a * X - b * Y - c * Z; q[1] = X + a * Q + b * Z - c * Y; q[2] = Y + b * Q + c * X - a * Z; q[3] = Z + c * Q + a * Y - b * X; const l = 1 / hypot(...q); for (let k = 0; k < 4; k++) q[k] *= l; this._R();
      let diep = 0, op = 0; for (let k = 0; k < 3; k++) for (let i = 0; i < 8; i++) { const d = D[i] - this.z - P[3 * i + 2]; if (d < -.002) continue; if (!k) { diep = max(diep, d); op++; } this._raak(P[3 * i], P[3 * i + 1], P[3 * i + 2], 0, 0, 1, 0, 0, 0, this.e, this.mu); } if (diep > .003) this.z += (diep - .003) * .5; this.op = op;
    }
    const v = hypot(this.vx, this.vy, this.vz), w = hypot(this.wx, this.wy, this.wz), k = exp(-dt * (this.op ? .9 : .12)); this.wx *= k; this.wy *= k; this.wz *= k; if (this.op && v < .10 && w < .22) { if ((this.stil += dt * (this.op > 2 ? 1 : .3)) > .35) { this.rust = true; this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0; } } else this.stil = 0;
  }
  /** uit een wagen schuiven en zijn snelheid overnemen; wat plat genoeg ligt gaat onder de bumper door */
  _wagen([wx, wy, a, f0, f1, hb, wz, ux, uy, dr], dt) {
    const X = this.x - wx, Y = this.y - wy; if (hypot(X, Y) > max(f1, -f0) + this.r + hb) { return; } const c = cos(a), s = sin(a), P = this.P; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, top = -1e9, bot = 1e9; for (let i = 0; i < 8; i++) { const x = X + P[3 * i], y = Y + P[3 * i + 1], u = x * c + y * s, v = y * c - x * s, z = this.z + P[3 * i + 2]; u0 = min(u0, u); u1 = max(u1, u); v0 = min(v0, v); v1 = max(v1, v); top = max(top, z); bot = min(bot, z); }
    if (top < wz + .30 || bot > wz + 3.9) return; const K = [[f1 - u0, 1, 0], [u1 - f0, -1, 0], [hb - v0, 0, 1], [v1 + hb, 0, -1]]; let b = null; for (const k of K) { if (k[0] <= 0) return; if (!b || k[0] < b[0]) b = k; } const [d, nu, nv] = b, nx = nu * c - nv * s, ny = nu * s + nv * c, uit = d + .004; if (d > 1.6 && this.duw <= 0) return; /* ligt er al onder */
    this.x += nx * uit; this.y += ny * uit; this.rust = false; this.stil = 0; this.duw = .4; let rx = 0, ry = 0, rz = 0, n = 0, laag = 1e9; for (let i = 0; i < 8; i++) laag = min(laag, P[3 * i] * nx + P[3 * i + 1] * ny); for (let i = 0; i < 8; i++) if (P[3 * i] * nx + P[3 * i + 1] * ny < laag + .06) { rx += P[3 * i]; ry += P[3 * i + 1]; rz += P[3 * i + 2]; n++; } rx /= n; ry /= n; rz = max(rz / n, wz + .35 - this.z);
    const px = this.x + rx - wx, py = this.y + ry - wy, vx = ux - dr * py, vy = uy + dr * px; this._raak(rx, ry, rz, nx, ny, 0, vx, vy, 0, .12, .3); if (nu) { const v = Y * c - X * s, k = sign(v || random() - .5) * min(1.6, abs(vx * nx + vy * ny) * .10) * dt * 6; this.vx += -s * k; this.vy += c * k; } /* glijdt langzaam naar opzij voor de neus weg */
  }
  /** plek van de voet en de assen, voor het tekenen */
  voet() { const R = this.R; return [this.x - R[6] * this.hc, this.y - R[7] * this.hc, this.z - R[8] * this.hc]; }
}

/** loslaten na een klap: v (m/s) in richting a, met een tik tegen de bovenkant */
export function schop(b, v, a, k = 1) { const c = cos(a), s = sin(a), R = (p, q) => p + (q - p) * random(), t = R(.35, .8) * k * v / max(.5, b.h), f = R(.92, 1.12), z = (random() - .5) * v * .16; b.vx = c * v * f - s * z; b.vy = s * v * f + c * z; b.vz = min(3.2, v * R(.03, .13)) * k; b.wx = -s * t; b.wy = c * t; b.wz = R(-1, 1) * min(5, v * .35); return b; }
