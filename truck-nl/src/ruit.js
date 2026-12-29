// Door de ruit van een andere auto naar binnen kijken: stoelen, dashboard, stuur en bestuurder.
// Alles wordt per beeldpunt uitgerekend op het glas zelf, dus het kost geen extra driehoeken.
// Het model geeft per ruit mee: onderrand en dak (vU), en de plek van stoel, dashboard en achterklep (vC).
export const RUIT = /* glsl */`
#ifndef EIGEN
float dsR(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float kpl(vec3 p, vec3 a, vec3 b, float r) { vec3 u = p - a, v = b - a; return length(u - v * clamp(dot(u, v) / dot(v, v), 0., 1.)) - r; }
/** K: onderrand ruit, dak, stoel, dashboard. mee: zit er iemand naast. Uit: afstand en soort (0 stoel, 1 dashboard, 2 huid, 3 kleding, 4 haar, 5 stuur) */
vec2 inr(vec3 q, vec4 K, float mee, float bst) {
  float a = abs(q.x) - .37, h = q.z - K.x, y = q.y - K.z; vec2 r = vec2(dsR(vec3(a, y + .19 + (h + .22) * .30, h + .24), vec3(.245, .055, .36), .055), 0.);
  r.x = min(r.x, dsR(vec3(a, y + .36, h - .235), vec3(.125, .045, .085), .04)); r.x = min(r.x, dsR(vec3(q.x, y + 1.04 + (h + .25) * .3, h + .24), vec3(.62, .07, .30), .06)); r.x = min(r.x, dsR(vec3(a, y + 1.17, h - .14), vec3(.12, .045, .07), .035));
  float d = dsR(vec3(q.x, q.y - K.w - .42, h + .175), vec3(.74, .42, .15), .05); if (d < r.x) r = vec2(d, 1.);
  { vec3 s = vec3(q.x + .37, q.y - K.w + .13, h + .05); s.yz = vec2(.91 * s.y - .42 * s.z, .42 * s.y + .91 * s.z); d = min(length(vec2(length(s.xz) - .18, s.y)) - .016, kpl(s, vec3(0.), vec3(0., .16, 0.), .045)); if (d < r.x) r = vec2(d, 5.); }
  if (bst < .5) return r; vec3 m = vec3(mee > .5 ? a : q.x + .37, y, h); float hz = min(.31, K.y - K.x - .175), mx = abs(m.x);
  d = min(dsR(m - vec3(0., -.03, -.13), vec3(.200, .100, .235), .095), min(kpl(vec3(mx, m.yz), vec3(.185, -.02, .035), vec3(.245, .15, -.20), .052), kpl(vec3(mx, m.yz), vec3(.245, .15, -.20), vec3(.155, K.w - K.z - .17, .03), .042))); if (d < r.x) r = vec2(d, 3.);
  vec3 k = m - vec3(0., .015, hz); d = min((length(k / vec3(.078, .098, .118)) - 1.) * .080, kpl(m, vec3(0., -.02, .08), vec3(0., .005, hz), .050)); if (d < r.x) r = vec2(d, 2. + 2. * step(-.02, k.z - k.y * .9 + (k.y < -.02 ? .05 : -.045)));
  return r; }
/** hoe ver nog tot een wand (a), als de straal er met v heen gaat */
void wand(inout float tu, float a, float v) { if (v > 1e-4) tu = min(tu, max(a, 0.) / v); }
/** licht dat door de ruit naar buiten komt */
vec3 binnen(vec3 rw, float seed, float ver) {
  vec3 w = vC.rgb * vC.rgb * 6. - 3., d = rw * fMw, o = vec3(vP.x, -vP.z, vP.y), s = uSunW * fMw; d = vec3(d.x, -d.z, d.y); s = vec3(s.x, -s.z, s.y); vec4 K = vec4(vU.x, vU.y, w.x, w.y); float h1 = fract(seed * 91.7), h2 = fract(seed * 47.3), h3 = fract(seed * 17.9);
  float don = h1 < .5 ? .20 : .72, gl = o.y > K.z + .05 ? .78 : don; vec3 am = textureLod(envMap, envMapRotation * vec3(0., 1., 0.), ENVMAP_MAX_LOD).rgb * envMapIntensity, uit = vec3(0.); float t = .015, bst = step(.5, fB.w + abs(fC.x)), mee = step(h3, .28); vec2 r = vec2(1., 0.); bool raak = false; vec3 q = o;
  // waar verlaat de straal de auto: zijwanden (onder recht, boven schuin), dak, vloer, achterkant of voorruit
  float te = 6., hz_ = .30 * (o.z - K.x); wand(te, .77 - o.x, d.x); wand(te, .77 + o.x, -d.x); wand(te, .77 - o.x - hz_, d.x + .30 * d.z); wand(te, .77 + o.x - hz_, .30 * d.z - d.x); wand(te, K.y - .055 - o.z, d.z); wand(te, o.z - K.x + .42, -d.z); wand(te, o.y - w.z, -d.y); wand(te, K.w + .85 + (K.x - o.z) * 1.7 - o.y, d.y + 1.7 * d.z);
  if (ver < 60.) { for (int i = 0; i < 26 && t < te; i++) { q = o + d * t; r = inr(q, K, mee, bst); if (r.x < .006) { raak = true; break; } t += max(r.x * .94, .010); } if (!raak) q = o + d * te; }
  else { t = .7; q = o + d * t; }
  if (raak) { vec3 kl = h2 < .62 ? vec3(.035, .035, .038) : h2 < .82 ? vec3(.10, .10, .105) : vec3(.23, .19, .14); if (r.y > .5 && r.y < 1.5) kl = vec3(.030, .030, .032); else if (r.y > 4.5) kl = vec3(.022); else if (r.y > 3.5) kl = h1 < .3 ? vec3(.030, .022, .016) : h1 < .6 ? vec3(.10, .062, .035) : h1 < .8 ? vec3(.30, .21, .11) : vec3(.26, .25, .24); else if (r.y > 2.5) { float g = fract(seed * 63.1 + (q.x > 0. ? .37 : 0.)); kl = g < .3 ? vec3(.030, .038, .065) : g < .5 ? vec3(.26, .27, .28) : g < .65 ? vec3(.18, .030, .028) : g < .8 ? vec3(.05, .09, .06) : vec3(.45, .44, .42); } else if (r.y > 1.5) kl = h2 < .8 ? vec3(.46, .27, .19) : vec3(.16, .085, .055);
    float op = clamp((inr(q + vec3(0., 0., .07), K, mee, bst).x - r.x) / .07, 0., 1.), zn = clamp((inr(q + s * .06, K, mee, bst).x - r.x) / .06, 0., 1.), diep_ = smoothstep(-.42, .12, q.z - K.x);
    // zon door de ruiten: loopt de straal terug naar de zon door glas of door het dak?
    float tx = s.x > 0. ? (.70 - q.x) / max(s.x, 1e-3) : (-.70 - q.x) / min(s.x, -1e-3), ty = s.y > 0. ? (K.w + .55 - q.y) / max(s.y, 1e-3) : (w.z + .25 - q.y) / min(s.y, -1e-3), tu = min(tx, ty), zh = q.z + s.z * tu, zo = smoothstep(K.x - .01, K.x + .03, zh) * smoothstep(K.y - .05, K.y - .10, zh);
    uit = kl * am * (.12 + .55 * diep_ * (.35 + .65 * op) * mix(.75, 1.25, smoothstep(K.z - .3, K.w, q.y)));
    #if NUM_SUN_LIGHTS > 0
    uit += kl * RECIPROCAL_PI * sunLights[0].color * cloudSh(vWP) * zn * zo * .62;
    #endif
  } else { bool achter_ = q.y < w.z + .03, dicht = w.z > K.z - .9 /* bestelbus: tussenwand achter de stoelen */, raam = q.z > K.x + .01 && q.z < K.y - .06;
    // stijlen: naast de achterruit, achter de zijruit en tussen de deuren
    if (dicht ? achter_ || q.y < w.z + .16 : achter_ ? abs(q.x) > .60 - (q.z - K.x) * .25 || q.z > K.y - .13 : q.y < K.w && (q.y < w.z + .30 + (q.z - K.x) * .9 || abs(q.y - K.z + .21 + (q.z - K.x) * .16) < .055)) raam = false;
    if (raam && ver < 60.) { float tr = q.y > K.z + .05 ? .74 : don; uit = textureLod(envMap, envMapRotation * rw, roughnessToMip(.30)).rgb * envMapIntensity * tr * .85; } else uit = (q.z > K.y - .06 ? vec3(.40, .39, .37) * .34 : dicht && achter_ ? vec3(.17, .175, .18) * .30 : vec3(.03) * .3) * am; }
  return uit * gl; }
#endif
`;
