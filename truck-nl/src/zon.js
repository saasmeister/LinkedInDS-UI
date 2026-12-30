// Schaduw van de zon in drie zones: vlakbij heel fijn (schoenen, spaken, spiegels), daarna steeds grover.
// Afgeleid van SunLightShadow uit three.js (MIT), dat maar twee zones kent en die anders verdeelt.
import * as T from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightShadow } from 'three/addons/lights/SunLightShadow.js';
export const ZONES = 3;
const C = T.ShaderChunk; if (!C.shadowmap_pars_fragment.includes('#define SUN_LIGHT_CASCADES 2')) throw new Error('zonneschaduw: shader van three is veranderd'); C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace('#define SUN_LIGHT_CASCADES 2', `#define SUN_LIGHT_CASCADES ${ZONES}`);
const { min, max, sqrt, round, abs, ceil } = Math, V = () => new T.Vector3(), _d = V(), _u = V(), _c = V(), _lo = new T.Matrix4(), _vl = new T.Matrix4(), _n = [V(), V(), V(), V()], _f = [V(), V(), V(), V()], _h = Array.from({ length: 8 }, V), VAAG = .1;

/** overal in beeld, voor groepen die zelf bijhouden wat waar staat */
export const OVERAL = new T.Sphere(new T.Vector3(), 1e6);
/** zonT = tot en met deze zone een schaduw, zonV = pas vanaf deze zone (0 dichtbij .. 2 ver weg) */
class Vak extends T.Frustum { constructor(z) { super(); this.z = z; } intersectsObject(o) { return !(o.zonT < this.z) && !(o.zonV > this.z) && super.intersectsObject(o); } }

class ZonSchaduw extends SunLightShadow {
  constructor() { super(); this.grens = [22, 80]; this._viewportCount = ZONES; this._frameExtents.set(ZONES, 1); this._cascadeSplits = new Array(ZONES + 1).fill(0); for (const [k, K] of [['_cameras', T.OrthographicCamera], ['_matrices', T.Matrix4], ['_frustums', T.Frustum], ['_cascadeData', T.Vector4], ['_viewports', T.Vector4]]) while (this[k].length < ZONES) this[k].push(new K()); this._frustums = [0, 1, 2].map(z => new Vak(z)); }
  updateMatrices(licht, kijk) {
    if (!kijk) return; const mx = this.mapSize.x, my = this.mapSize.y, ix = min(.25, (ceil(this.radius) + 1) / mx), iy = min(.25, (ceil(this.radius) + 1) / my); for (let i = 0; i < ZONES; i++) this._viewports[i].set(i + ix, iy, 1 - 2 * ix, 1 - 2 * iy);
    const rx = mx * (1 - 2 * ix), ry = my * (1 - 2 * iy), res = min(rx, ry), cam = this.camera, cn = kijk.near, cf = max(cn + 1e-6, min(cam.far, kijk.far)), S = this._cascadeSplits; S[0] = cn; for (let i = 1; i < ZONES; i++) S[i] = max(S[i - 1] + .01, min(this.grens[i - 1], cf * (i / ZONES + .2))); S[ZONES] = max(cf, S[ZONES - 1] + .01);
    _d.setFromMatrixPosition(licht.matrixWorld).negate().normalize(); _u.set(0, 1, 0); if (abs(_u.dot(_d)) > .99) _u.set(0, 0, 1); _lo.lookAt(_c.set(0, 0, 0), _d, _u); _vl.copy(_lo).transpose().multiply(kijk.matrixWorld); const inv = kijk.projectionMatrixInverse; let top = -Infinity;
    for (let i = 0; i < 4; i++) { const a = _n[i].set(i < 2 ? 1 : -1, i === 0 || i === 3 ? 1 : -1, kijk.reversedDepth ? 1 : -1).applyMatrix4(inv), b = _f[i]; if (kijk.isPerspectiveCamera) b.copy(a).multiplyScalar(cf / cn); else b.set(a.x, a.y, -cf); a.applyMatrix4(_vl); b.applyMatrix4(_vl); top = max(top, a.z, b.z); } top += cf;
    for (let i = 0; i < ZONES; i++) {
      const van = i ? this._cascadeData[i - 1].z : S[0], tot = S[i + 1]; this._cascadeData[i].set(i ? van : -1e10, tot, tot - VAAG * (tot - S[i]), 0); const p = (van - cn) / (cf - cn), q = (tot - cn) / (cf - cn); _c.set(0, 0, 0); for (let j = 0; j < 4; j++) { _h[2 * j].lerpVectors(_n[j], _f[j], p); _h[2 * j + 1].lerpVectors(_n[j], _f[j], q); _c.add(_h[2 * j]).add(_h[2 * j + 1]); } _c.multiplyScalar(1 / 8); if (i === 1) _c.set(0, 0, -min(tot * .38, 32)).applyMatrix4(_vl);   /* de middelste zone reikt ook ver achter de truck: voor de spiegels */
      let r = 0, laag = Infinity; for (const h of _h) { r = max(r, h.distanceToSquared(_c)); laag = min(laag, h.z); } r = sqrt(r); if (res > 1) { r /= 1 - 1 / res; const tx = 2 * r / rx, ty = 2 * r / ry; _c.x = round(_c.x / tx) * tx; _c.y = round(_c.y / ty) * ty; } _c.z = top + cam.near; _c.applyMatrix4(_lo); const k = this._cameras[i]; k.position.copy(_c); k.quaternion.setFromRotationMatrix(_lo); k.left = -r; k.right = r; k.top = r; k.bottom = -r; k.near = cam.near; k.far = top - laag + 2 * cam.near; k.coordinateSystem = cam.coordinateSystem; k._reversedDepth = cam.reversedDepth; k.updateProjectionMatrix(); k.updateMatrixWorld(); this._updateMatrix(k, this._matrices[i], this._frustums[i], this._viewports[i]);
    }
  }
}
export class Zon extends SunLight { constructor(kleur, sterkte) { super(kleur, sterkte); this.shadow = new ZonSchaduw(); } }
