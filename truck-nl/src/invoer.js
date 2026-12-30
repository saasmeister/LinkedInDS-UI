// Toetsenbord, muis, gamepad en racestuur. Geeft elke stap gas, rem en stuur door en roept losse acties aan.
const { abs, min, max, sign, pow } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** [actie, toetsen, uitleg] */
export const TOETSEN = [
  ['gas', ['KeyW', 'ArrowUp'], 'Gas geven'], ['rem', ['KeyS', 'ArrowDown'], 'Remmen. Sta je stil: opnieuw indrukken is achteruit'], ['links', ['KeyA', 'ArrowLeft'], 'Naar links sturen'], ['rechts', ['KeyD', 'ArrowRight'], 'Naar rechts sturen'], ['handrem', ['Space'], 'Handrem'],
  ['actie', ['KeyE', 'Enter'], 'Laden, lossen, tanken en meer'], ['kantoor', ['Tab'], 'Kantoor'], ['kaart', ['KeyM'], 'Kaart'], ['camera', ['KeyC'], 'Volgende camera'], ['kijkl', ['KeyQ'], 'Naar links kijken'], ['kijkr', ['KeyF'], 'Naar rechts kijken'],
  ['ril', ['Comma'], 'Richting links'], ['rir', ['Period'], 'Richting rechts'], ['alarm', ['KeyX'], 'Alarmlichten'], ['lampen', ['KeyL'], 'Lampen'], ['toeter', ['KeyH'], 'Toeter'], ['cruise', ['KeyB'], 'Cruisecontrol'], ['plus', ['Equal', 'NumpadAdd'], 'Cruise sneller'], ['min', ['Minus', 'NumpadSubtract'], 'Cruise langzamer'],
  ['retm', ['KeyJ'], 'Retarder minder'], ['retp', ['KeyK'], 'Retarder meer'], ['motor', ['KeyN'], 'Motor aan of uit'], ['achteruit', ['KeyR'], 'Vooruit of achteruit'], ['spring', ['KeyT'], 'Lang stuk overslaan'], ['hulp', ['KeyU'], 'Rijhulp wisselen'], ['pauze', ['Escape', 'KeyP'], 'Pauze'],
];
const NAAM = { KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Spatie', Tab: 'Tab', Enter: 'Enter', Escape: 'Esc', Comma: ',', Period: '.', Equal: '+', Minus: '−', NumpadAdd: 'Num +', NumpadSubtract: 'Num −' };
export const toetsNaam = c => NAAM[c] || c.replace(/^(Key|Digit|Numpad)/, '');
export const toets = a => toetsNaam(TOETSEN.find(t => t[0] === a)[1][0]);
const RIJ = new Set(['gas', 'rem', 'links', 'rechts', 'kijkl', 'kijkr', 'toeter']);

export class Invoer {
  /** doe(actie): losse handeling, vrij(): mag de speler nu rijden? */
  constructor(cv, doe, vrij) {
    this.cv = cv; this.doe = doe; this.vrij = vrij; this.in = new Set(); this.gas = 0; this.rem = 0; this.st = 0; this.gp = null; this.knop = []; this.cal = null; this.sleep = null; this.kijkT = 9; this.wiel = 0; this.dx = 0; this.dy = 0; this.pad = false; this.map = new Map(); for (const [a, K] of TOETSEN) for (const k of K) this.map.set(k, a);
    addEventListener('keydown', e => this._neer(e)); addEventListener('keyup', e => { const a = this.map.get(e.code); if (a) this.in.delete(a); }); addEventListener('blur', () => this.in.clear()); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.in.clear(); this.doe('verborgen'); } });
    cv.addEventListener('pointerdown', e => { if (e.button > 1) return; this.sleep = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch { /* geen echte muis */ } cv.focus({ preventScroll: true }); }); cv.addEventListener('pointermove', e => { if (this.sleep !== e.pointerId) return; this.dx += e.movementX; this.dy += e.movementY; this.kijkT = 0; }); const los = e => { if (this.sleep === e.pointerId) this.sleep = null; }; cv.addEventListener('pointerup', los); cv.addEventListener('pointercancel', los); cv.addEventListener('wheel', e => { this.wiel += sign(e.deltaY); e.preventDefault(); }, { passive: false }); cv.addEventListener('contextmenu', e => e.preventDefault());
  }
  _neer(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; const a = this.map.get(e.code), esc = e.code === 'Escape', t = e.target, veld = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (veld && !esc) return; // wie typt, geeft geen opdrachten: de P is ook pauze
    if (!this.vrij()) { if (!e.repeat && (esc || a === 'kantoor' || a === 'kaart' || a === 'spring') && this.doe(a, true)) e.preventDefault(); return; } // buiten het rijden gaat alleen Escape terug, en T slaat een klus over
    if (/^Digit[1-5]$/.test(e.code)) { this.doe('camera' + e.code[5]); return; } if (!a) return; e.preventDefault(); if (RIJ.has(a)) { if (a === 'toeter' && !e.repeat) this.doe(a); this.in.add(a); return; } if (!e.repeat || a === 'plus' || a === 'min') this.doe(a);
  }
  leeg() { this.in.clear(); this.gas = this.rem = this.st = 0; }
  _as(P, i, om) { const v = P.axes[i] ?? 0; return clamp((om ? -v : v) * .5 + .5, 0, 1); }
  /** gamepad of stuur uitlezen */
  _pad() {
    const L = navigator.getGamepads?.() || []; let P = null; for (const p of L) if (p?.connected && (!P || this.cal && p.id === this.cal.id)) P = p; if (!P) { this.gp = null; return null; } this.gp = P; const c = this.cal && this.cal.id === P.id ? this.cal : null, B = P.buttons.map(b => b.pressed || b.value > .5), op = i => B[i] && !this.knop[i]; let o; const drukt = [];
    if (c) { const z = P.axes[c.as] ?? 0; o = { st: clamp(z * (c.om ? -1 : 1) * (c.k || 1.6), -1, 1), gas: this._ped(P, c.gas), rem: this._ped(P, c.rem), direct: true }; for (const [i, a] of [[0, 'actie'], [1, 'camera'], [2, 'lampen'], [3, 'toeter'], [4, 'rir'], [5, 'ril'], [6, 'plus'], [7, 'min'], [8, 'kantoor'], [9, 'pauze']]) if (op(i)) drukt.push(a); }
    else { const x = P.axes[0] || 0, d = .09, y = abs(x) < d ? 0 : sign(x) * pow((abs(x) - d) / (1 - d), 1.7); o = { st: y, gas: P.buttons[7]?.value || 0, rem: P.buttons[6]?.value || 0, direct: true }; const kx = P.axes[2] || 0, ky = P.axes[3] || 0; if (abs(kx) > .15 || abs(ky) > .15) { this.dx += (abs(kx) > .15 ? kx : 0) * 9; this.dy += (abs(ky) > .15 ? ky : 0) * 6; this.kijkT = 0; } for (const [i, a] of [[0, 'actie'], [1, 'handrem'], [2, 'camera'], [3, 'lampen'], [4, 'ril'], [5, 'rir'], [8, 'kantoor'], [9, 'pauze'], [10, 'toeter'], [11, 'cruise'], [12, 'plus'], [13, 'min'], [14, 'retm'], [15, 'retp']]) if (op(i)) drukt.push(a); }
    this.knop = B; if (abs(o.st) > .04 || o.gas > .05 || o.rem > .05 || drukt.length) this.pad = true; else if (this.in.size) this.pad = false; for (const a of drukt) if (this.vrij() || ['pauze', 'kantoor', 'spring'].includes(a)) this.doe(a, !this.vrij()); return o;
  }
  _ped(P, q) { if (!q) return 0; if (q.b !== undefined) return P.buttons[q.b]?.value || 0; const v = P.axes[q.a] ?? q.r; return clamp((v - q.r) / (q.v - q.r || 1), 0, 1); }
  /** meting voor het instellen van een stuur: welke as of knop bewoog het meest sinds het begin? */
  stand() { const P = [...(navigator.getGamepads?.() || [])].find(p => p?.connected); return P ? { id: P.id, a: [...P.axes], b: P.buttons.map(b => b.value) } : null; }
  static verschil(s0, s1) { let q = null, m = .35; s1.a.forEach((v, i) => { const d = v - (s0.a[i] ?? 0); if (abs(d) > m) { m = abs(d); q = { a: i, r: s0.a[i], v, d }; } }); s1.b.forEach((v, i) => { const d = v - (s0.b[i] ?? 0); if (abs(d) > m) { m = abs(d); q = { b: i, d }; } }); return q; }
  /** elke beeldstap; geeft {gas, brake, steer, direct} */
  lees(dt) {
    const p = this._pad(), I = this.in, k = I.has('rechts') - I.has('links'); this.kijkT += dt; const g = I.has('gas') ? 1 : 0, r = I.has('rem') ? 1 : 0; this.gas += clamp(g - this.gas, -dt * 6, dt * 2.6); this.rem += clamp(r - this.rem, -dt * 8, dt * 2.1); if (!this.vrij()) return { gas: 0, brake: 0, steer: 0, direct: false };
    if (p && this.pad && !I.size) return { gas: p.gas, brake: p.rem, steer: p.st, direct: true }; return { gas: this.gas, brake: this.rem, steer: k, direct: false };
  }
  /** verschuiving van de muis sinds de vorige keer */
  muis() { const o = [this.dx, this.dy, this.wiel]; this.dx = this.dy = this.wiel = 0; return o; }
}
export { min, max };
