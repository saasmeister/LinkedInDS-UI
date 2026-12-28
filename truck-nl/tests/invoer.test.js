// Toetsen: typen in een tekstveld mag nooit iets in het spel doen, en buiten het rijden gaat alleen Escape terug.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, hidden: false };
const { Invoer, TOETSEN } = await import('../src/invoer.js');

const ALLES = [...new Set([...TOETSEN.flatMap(t => t[1]), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => c.length === 1 ? 'Key' + c : c).concat([...'0123456789'].map(c => 'Digit' + c)))];
function maak(rijdt) { const gedaan = [], inv = new Invoer({ addEventListener() {} }, a => { gedaan.push(a); return true; }, () => rijdt); return { inv, gedaan, druk(code, tagName, extra = {}) { let tegen = false; inv._neer({ code, target: { tagName }, preventDefault() { tegen = true; }, ...extra }); return tegen; } }; }

test('typen in een tekstveld is nooit een sneltoets', () => {
  for (const rijdt of [false, true]) for (const veld of ['INPUT', 'TEXTAREA', 'SELECT']) for (const code of ALLES) {
    if (code === 'Escape') continue; const q = maak(rijdt), tegen = q.druk(code, veld);
    assert.deepEqual(q.gedaan, [], `${code} in ${veld} deed ${q.gedaan}`); assert.equal(tegen, false, `${code} komt niet in ${veld}`); assert.equal(q.inv.in.size, 0, `${code} bleef hangen`);
  }
});
test('buiten het rijden gaat alleen Escape terug', () => {
  const p = maak(false); p.druk('KeyP', 'BODY'); assert.deepEqual(p.gedaan, []);
  for (const waar of ['BODY', 'INPUT']) { const e = maak(false); e.druk('Escape', waar); assert.deepEqual(e.gedaan, ['pauze']); }
});
test('tijdens het rijden is P pauze', () => { for (const c of ['KeyP', 'Escape']) { const q = maak(true); assert.equal(q.druk(c, 'CANVAS'), true); assert.deepEqual(q.gedaan, ['pauze']); } });
