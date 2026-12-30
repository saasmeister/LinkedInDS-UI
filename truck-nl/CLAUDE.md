# Truck NL: uitleg voor Claude Code

Vrachtwagensimulator over de echte Nederlandse wegen, in de browser. Three.js 0.188 (WebGL2), Vite 8 en gewone ES-modules, zonder framework. Alle teksten in het spel zijn Nederlands.

De gebruiker spreekt Nederlands en is geen programmeur. Antwoord kort en in gewone taal, en geef het commando erbij als er een nieuwe versie klaarstaat.

## Eerst lezen

Staat er een map `werkmap/` (niet in git)? Lees dan `werkmap/LEESMIJ.md` en `werkmap/OVERDRACHT.md` voordat je begint. Zoek in `werkmap/NASLAG.md` en `werkmap/NOTITIES.md` als je details nodig hebt; lees ze niet in één keer helemaal.

## Commando's

```
npm install          # eerste keer en na een update
npm run dev          # http://localhost:5173, ook bereikbaar via het netwerkadres dat Vite toont
npm test             # alle tests
node --test tests/klus.test.js   # één testbestand
npm run build        # controle of alles bouwt
```

Draai alle tests en de bouw voordat je iets pusht. Een bewaard spel staat in de browser bij het adres http://localhost:5173, dus houd die poort aan.

## Opbouw

| Plek | Wat |
|---|---|
| `src/main.js` | de app: standen, menu's, rijden, klussen (`window.spel` in de browser) |
| `src/beeld.js`, `post.js`, `materials.js`, `sky.js`, `zon.js` | beeld, licht, lucht en nabewerking |
| `src/world.js`, `worker.js`, `build.js` | de wereld laden en bouwen per vierkante kilometer |
| `src/graph.js`, `lanes.js` | wegennet, rijstroken en routes |
| `src/sim.js`, `drive.js`, `pilot.js`, `traffic.js` | simulatie, truck, automatische bestuurder en verkeer |
| `src/game.js`, `econ.js` | geld, ritten, personeel, verzekering en partners |
| `src/crash.js`, `wrak.js`, `plek.js`, `stuiter.js` | botsingen en schade |
| `src/hal.js`, `klus.js`, `regie.js`, `loper.js`, `sproei.js` | garage, wasstraat en tanken |
| `src/chauffeur.js`, `rijder.js`, `persoon.js`, `maker.js` | jezelf maken en je eigen handen in de cabine |
| `src/volk.js`, `stoep.js`, `fietsen.js`, `mensen.js` | voetgangers en fietsers |
| `src/menu.js`, `kantoor.js`, `deel.js`, `dialoog.js`, `hud.js`, `dom.js`, `style.css` | schermen |
| `public/partners.json` | partners en hun producten, aan te passen zonder programmeren |
| `public/map/`, `public/assets/` | kaart en modellen, gemaakt met `tools/` |
| `tools/` | kaartbouwers (Python) en modellen (Blender via `bpy`) |

## Afspraken in de code

- Kaart: Rijksdriehoek in meters. In beeld is x = oost − oorsprong en z = −(noord − oorsprong), met y omhoog. Modellen kijken naar −Z. In Blender is +Y vooruit en +Z omhoog.
- Een videokaart op een Mac kan 16 texturen per materiaal aan. De eigen truck gebruikt er al 15: voeg daar geen textuur meer aan toe.
- Regels zijn lang en bestaan vaak uit een keten. Zet daar nooit `//`-commentaar midden in, gebruik `/* */`.
- Sneltoetsen mogen niet werken in een tekstveld. Test formulieren met echte toetsaanslagen.
- Schermen: toetsenbord, voldoende contrast, `aria-live` en minder beweging blijven werken.
- Zet geen foto's van anderen in het project, alleen eigen maten en vrij te gebruiken materiaal. Noem elke bron in `README.md`.
- Merken staan er als voorbeeld in. Laat het label "Conceptvoorbeeld" staan bij elke partner zonder akkoord.
