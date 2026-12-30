// Spiegelbeeld van de omgeving: rond de truck wordt elk beeld één kant van een kubus opnieuw opgenomen. Lak, chroom en ruiten lezen
// daaruit, zodat je de gevels, de bomen, de weg en de lucht in een auto ziet in plaats van alleen de lucht.
import * as T from 'three';
import { U } from './materials.js';

const LAAG = 4, { hypot } = Math;
/** dit ding is te zien in spiegelingen */
export const spiegelt = m => { m.layers.enable(LAAG); return m; };

export class Omring {
  constructor(renderer, q) { this.r = renderer; this.i = 0; this.oud = 6; this.beurt = 0; this.setQuality(q); }
  setQuality(q) {
    const n = q.kub || 0; this.om = q.kubOm || 1; if (n === this.maat) return; this.rt?.dispose(); this.rt = null; this.maat = n; this.oud = 6; U.uOmP.value.set(0, 0, 0); U.uOmr.value = null; if (!n) return;
    this.rt = new T.WebGLCubeRenderTarget(n, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); U.uOmr.value = this.rt.texture;
    const c = new T.CubeCamera(.3, 2600, this.rt); c.coordinateSystem = this.r.coordinateSystem; c.updateCoordinateSystem(); this.cam = c.children.slice(); for (const k of this.cam) { k.layers.set(LAAG); k.matrixWorldAutoUpdate = false; k.updateMatrix(); }
  }
  /** nulpunt van de wereld verplaatst */
  schuif(dx, dz) { for (const q of U.uOmQ.value) { q.x += dx; q.z += dz; } }
  /** x, y, z = plek van opname in de wereld van het beeld, g = hoogte van de weg, k = sterkte; cabine = van binnenuit gezien, dan is de helft genoeg */
  update(scene, x, y, z, g, k, cabine) {
    const P = U.uOmP.value; if (!this.rt || k <= .001) { P.x = 0; return; } const r = this.r, Q = U.uOmQ.value, v = this.v ||= new T.Vector3(1e9, 0, 0); if (hypot(v.x - x, v.z - z) > 40) this.oud = 6; v.set(x, y, z); P.set(k, g, this.maat);
    let n = this.oud; if (!n) { if (++this.beurt < this.om * (cabine ? 2 : 1)) return; this.beurt = 0; n = 1; } this.oud = 0;
    const s = r.shadowMap, au = s.autoUpdate, need = s.needsUpdate, doel = r.getRenderTarget(), kant = r.getActiveCubeFace(), wis = r.autoClear, t = this.rt.texture; s.autoUpdate = s.needsUpdate = false; r.autoClear = true;
    for (let j = 0; j < n; j++) { const i = this.i = (this.i + 1) % 6, c = this.cam[i]; c.matrixWorld.copy(c.matrix).setPosition(x, y, z); c.matrixWorldInverse.copy(c.matrixWorld).invert(); Q[i].set(x, y, z); t.generateMipmaps = j === n - 1; r.setRenderTarget(this.rt, i); U.uZonR.value = 1; r.render(scene, c); U.uZonR.value = 0; }
    t.generateMipmaps = true; r.setRenderTarget(doel, kant); r.autoClear = wis; s.autoUpdate = au; s.needsUpdate = need;
  }
  /** alles opnieuw opnemen: na een sprong in plaats, tijd of weer */
  nieuw() { this.oud = 6; }
}
