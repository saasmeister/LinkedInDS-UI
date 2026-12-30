"""Dealers, truckwasstraten en bandencentra een langer terrein geven, zodat je er met een oplegger in een rechte lijn doorheen kunt rijden:
38 meter aanloop, een hal van 32 meter en 25 meter uitloop. Zoekt net als poi.py de beste rechte strook zo dicht mogelijk bij het echte adres.
De volgorde blijft gelijk en bedrijven, vestigingen, tankstations en de verzekeraar blijven staan."""
import json, sys, numpy as np, multiprocessing as mp, poi
from poi import O, MAP, MAAT, zoek, doos, log
MAAT['s'] = (90, 20, 46); poi.MARGE = 3.5
if __name__ == '__main__':
    J = json.load(open(f'{MAP}/poi.json')); echt = {(p['t'], p['n'], p.get('b')): p for p in O['plek'] if p['t'] not in 'cd'}; S = J['serv']; L = [i for i, q in enumerate(S) if q['t'] in ('dealer', 'wash', 'band')]
    P = [p for p in O['plek'] if p['t'] not in ('c', 'd')]; assert [p['n'] for p in P] == [q['n'] for q in S], 'volgorde'; vast = lambda q, m: doos((0, q['e'], q['s'], q['d'], q['x'], q['y']), m)
    bezet = [vast(q, 'c') for q in J['companies']] + [vast(q, 'd') for q in J['depots']] + [vast(q, 'f') for q in J['fuel']] + [vast(q, 'c') for q in S if q['t'] == 'verz']; log('bezet', len(bezet))
    with mp.get_context('fork').Pool(3) as po: R = po.map(zoek, [(P[i]['x'], P[i]['y'], 'c', 's', 3600, 8) for i in L], chunksize=2)
    log('gezocht'); mis = []; af = []
    for i, r in zip(L, R):
        for q in r:
            b = doos(q, 's')
            if any(b.intersects(o) for o in bezet if o.distance(b) < 1): continue
            bezet.append(b); c, e, s, d, x, y, a = q; oud = S[i]; af.append((round(np.hypot(x - oud['x'], y - oud['y'])), round(a), oud['off'], oud['n'], round(c))); S[i] = {**oud, 'e': e, 's': round(s, 1), 'd': d, 'x': round(x, 1), 'y': round(y, 1), 'off': round(a)}; break
        else: mis.append(S[i]['n'])
    af.sort(reverse=True); print('zonder plek', mis); print('verschoven | afstand tot adres nu, eerst | naam | kosten'); [print(*a) for a in af]; A = np.array([a[:3] for a in af]); print('p50/90/max verschoven', np.percentile(A[:, 0], [50, 90, 100]), 'afstand nu', np.percentile(A[:, 1], [50, 90, 100]), 'eerst', np.percentile(A[:, 2], [50, 90, 100]))
    if not mis and 'schrijf' in sys.argv: json.dump(J, open(f'{MAP}/poi.json', 'w'), ensure_ascii=False, separators=(',', ':')); log('geschreven')
