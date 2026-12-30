// Vaste objecten (palen, viaducten, hekken) van een kaartblok in vakken leggen, zodat het spel alleen tekent wat je ziet.
// Drukke stukken krijgen vakken van 125 meter, stille stukken een vak van 250 of 500 meter. In elk vak staan de kleine
// onderdelen achteraan: ver weg worden die overgeslagen.
const { min, max, floor, hypot } = Math, N = 8, M = 1000 / N, VOL = 8000, KLEIN = .3;

/** o = net { pos, idx }; Q = losse palen van 7 getallen [x, y, z, soort, h, van, tot]. Zet de driehoeken in o.idx in een andere
 *  volgorde en maakt o.vak = per vak [begin, grote onderdelen, alles, x, y, z, straal]. De plek van elke paal in de lijst
 *  schuift mee; zijn kleine onderdelen staan in de lijst die je terugkrijgt: per paal [van, tot] */
export function inVakken(o, Q) {
  const I = o.idx, P = o.pos, n = I.length / 3, V = new Uint8Array(n), K = new Uint8Array(n), tel = new Uint32Array(N * N), W = new Uint8Array(n), cel = (x, z) => max(0, min(N - 1, floor(x / M))) + N * max(0, min(N - 1, floor(-z / M)));
  if (Q) for (let q = 0; q < Q.length; q += 7) { const k = cel(Q[q], Q[q + 2]); for (let t = Q[q + 5] / 3; t < Q[q + 6] / 3; t++) { V[t] = k; W[t] = 1; } }
  for (let t = 0; t < n; t++) { const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2], d = (i, j) => hypot(P[i] - P[j], P[i + 1] - P[j + 1], P[i + 2] - P[j + 2]); if (!W[t]) V[t] = cel((P[a] + P[b] + P[c]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3); K[t] = max(d(a, b), d(b, c), d(a, c)) < KLEIN ? 1 : 0; tel[V[t]]++; }
  // stille vakken samenvoegen
  const naar = Uint8Array.from({ length: N * N }, (_, i) => i); for (const m of [2, 4, 8]) for (let j = 0; j < N; j += m) for (let i = 0; i < N; i += m) { let s = 0; for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) s += tel[(j + b) * N + i + a]; if (s <= VOL) for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) naar[(j + b) * N + i + a] = j * N + i; }
  // op vak sorteren, met behoud van de volgorde binnen een vak
  const start = new Uint32Array(2 * N * N + 1), plek = new Uint32Array(n); for (let t = 0; t < n; t++) start[2 * naar[V[t]] + K[t] + 1]++; for (let i = 1; i < start.length; i++) start[i] += start[i - 1]; const zet = start.slice(); for (let t = 0; t < n; t++) plek[t] = zet[2 * naar[V[t]] + K[t]]++;
  const J = new I.constructor(I.length); for (let t = 0; t < n; t++) { const p = 3 * plek[t]; J[p] = I[3 * t]; J[p + 1] = I[3 * t + 1]; J[p + 2] = I[3 * t + 2]; } o.idx = J;
  const vak = []; for (let k = 0; k < N * N; k++) { const a = start[2 * k], b = start[2 * k + 1], c = start[2 * k + 2]; if (a === c) continue; const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 3 * a; i < 3 * c; i++) for (let q = 0; q < 3; q++) { const v = P[3 * J[i] + q]; if (v < B[q]) B[q] = v; if (v > B[q + 3]) B[q + 3] = v; } vak.push(3 * a, 3 * (b - a), 3 * (c - a), (B[0] + B[3]) / 2, (B[1] + B[4]) / 2, (B[2] + B[5]) / 2, hypot(B[3] - B[0], B[4] - B[1], B[5] - B[2]) / 2); } o.vak = new Float32Array(vak);
  if (!Q) return null; const uit = new Uint32Array(Q.length / 7 * 2); for (let q = 0; q < Q.length; q += 7) { const S = [[0, 0], [0, 0]]; for (let t = Q[q + 5] / 3; t < Q[q + 6] / 3; t++) { const s = S[K[t]]; if (!s[1]) s[0] = plek[t]; s[1]++; } Q[q + 5] = 3 * S[0][0]; Q[q + 6] = 3 * (S[0][0] + S[0][1]); uit[q / 7 * 2] = 3 * S[1][0]; uit[q / 7 * 2 + 1] = 3 * (S[1][0] + S[1][1]); } return uit;
}
