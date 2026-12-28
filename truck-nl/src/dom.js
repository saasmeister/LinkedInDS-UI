// Kleine hulpjes om schermen te bouwen zonder raamwerk. Tekst gaat altijd als tekst de pagina in, nooit als HTML.
const plat = c => c.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== '');
export function h(naam, p, ...c) {
  const [tag, ...kl] = naam.split('.'), e = document.createElement(tag || 'div'); if (kl.length) e.className = kl.join(' ');
  if (p !== null && p !== undefined && (typeof p !== 'object' || p.nodeType || Array.isArray(p))) { c.unshift(p); p = null; }
  for (const k in p || {}) { const v = p[k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') { for (const s in v) s.startsWith('--') ? e.style.setProperty(s, v[s]) : e.style[s] = v[s]; } else if (k === 'class') e.className += ' ' + v; else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...plat(c)); return e;
}
export const zet = (e, ...c) => { e.replaceChildren(...plat(c)); return e; };
/** alleen schrijven als de tekst echt anders is */
export const tekst = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } };
export const toon = (e, aan) => { if (e._a !== aan) { e._a = aan; e.hidden = !aan; } };
export const klas = (e, k, aan) => { const n = '_k' + k; if (e[n] !== aan) { e[n] = aan; e.classList.toggle(k, aan); } };
export const slaap = ms => new Promise(r => setTimeout(r, ms));
export const getal = (n, d = 0) => n.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });

const PAD = {
  rit: 'M2 6h11v9H2zM13 9h4l4 3.5V15h-8zM6.5 18.2a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8zM16.7 18.2a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8z',
  kaart: 'M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21zM9 3v15.5M15 5.5V21', bedrijf: 'M3 21V9l6 3V9l6 3V4h6v17zM7 21v-4h4v4M16 8h2M16 12h2M16 16h2', partner: 'M8 12.5 5.5 10 2 13.500l4 4 1.500-1.500M16 11.500l2.500-2.500L22 12.500l-5 5.500-3 2-6-4.500M8 12.500l4-4 3 1 4 4', geld: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.500 8.500a4.500 4.500 0 1 0 0 7M6.500 11h6M6.500 13.300h5', regel: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', truck: 'M4 20V6l2-3h12l2 3v14zM6 7h12v6H6zM7 17h2M15 17h2M4 20h16M6 20v2M18 20v2',
  tank: 'M4 21V4.500A1.500 1.500 0 0 1 5.500 3h7A1.500 1.500 0 0 1 14 4.500V21M3 21h12M6.500 6h5v4h-5zM14 12h2v5a1.700 1.700 0 0 0 3.400 0V9L17 6.500', was: 'M12 3c3.500 4.200 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.800 5.500-10zM9.500 13.500a2.500 2.500 0 0 0 2.500 2.500', band: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v5M12 16v5M3 12h5M16 12h5', polis: 'M12 3 4.500 6v5.500c0 4.500 3 7.700 7.500 9.500 4.500-1.800 7.500-5 7.500-9.500V6zM8.500 12l2.500 2.500 4.500-5', moer: 'M20 7.500a5 5 0 0 1-6.700 5L7 19a2.100 2.100 0 0 1-3-3l6.500-6.300A5 5 0 0 1 17 4l-3 3 .8 2.200L17 10z',
  mens: 'M12 4a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM5 20c.5-4 3.300-6 7-6s6.500 2 7 6z', klok: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.500 2', weg: 'M9 3 5 21M15 3l4 18M12 4v3M12 10v3M12 16v4', plus: 'M12 5v14M5 12h14', min: 'M5 12h14', kruis: 'M6 6l12 12M18 6 6 18', pijl: 'M5 12h14M13 6l6 6-6 6', slot: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', bel: 'M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z', bed: 'M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M6.500 9.500a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400z', ster: 'M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900L6.700 20l1.100-6L3.400 9.800l6-.8z', vlag: 'M5 21V4h13l-2.500 4L18 12H5', doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', geluid: 'M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11',
};
export function ikoon(n, k = '') { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ik ' + k); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PAD[n] || PAD.pijl); s.append(p); return s; }
/** wegnummer als bordje: A rood, N geel, E groen */
export function schild(ref) { const m = /^([AENS])\s?(\d+[a-z]?)$/i.exec((ref || '').split(/[;/]/)[0].trim()); return m ? h('span.schild', { class: m[1].toLowerCase() }, m[1].toUpperCase() + m[2]) : null; }
/** knop met icoon; doe mag een tekst teruggeven als het niet lukt */
export const knop = (t, doe, o = {}) => h('button.knop', { type: 'button', class: (o.k || '') + (o.los ? ' los' : ''), disabled: o.uit, title: o.titel, 'aria-label': o.label, onclick: doe, autofocus: o.focus }, o.ik ? ikoon(o.ik) : null, t ? h('span', t) : null);
