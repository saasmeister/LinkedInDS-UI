// Bouwt kaartblokken op de achtergrond, zodat het beeld blijft lopen.
import { loadGraph } from './graph.js';
import { Builder } from './build.js';
import { cameras } from './law-data.js';
import f7 from '@fontsource/overpass/files/overpass-latin-700-normal.woff2?url';
import f8 from '@fontsource/overpass/files/overpass-latin-800-normal.woff2?url';
let B = null;
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'init') {
      const fonts = Promise.all([[f7, 700], [f8, 800]].map(async ([u, w]) => { try { const f = new FontFace('Overpass', `url(${u})`, { weight: w }); await f.load(); self.fonts.add(f); } catch { /* zonder dit lettertype werkt het ook */ } }));
      const j = async f => (await fetch(d.base + f)).json(); const [G, poi, list] = await Promise.all([loadGraph(d.base), j('poi.json'), j('regions.json'), fonts]);
      B = new Builder(G, poi, list, k => fetch(`${d.base}r/${k}.bin`).then(r => { if (!r.ok) throw new Error(`gebied ${k} ontbreekt`); return r.arrayBuffer(); }), (w, h) => new OffscreenCanvas(w, h)); B.firm = d.firm; B.cams = cameras(G); self.postMessage({ t: 'ready', cams: d.cams ? B.cams : null, traj: d.cams ? B.cams.traj : null });
    } else if (d.t === 'firm') B.firm = d.firm;
    else if (d.t === 'chunk') { const t0 = performance.now(), [o, tr] = await B.chunk(d.cx, d.cy, d.lod); self.postMessage({ t: 'chunk', id: d.id, o, ms: performance.now() - t0 }, [...new Set(tr)]); }
  } catch (e) { self.postMessage({ t: 'err', id: d.id, m: String(e?.stack || e) }); }
};
