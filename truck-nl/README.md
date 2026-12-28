# Truck NL

Vrachtwagensimulator op de echte Nederlandse wegen. Je begint met een budget, koopt een truck, rijdt ladingen voor Nederlandse bedrijven en bouwt een eigen transportbedrijf. Het spel draait in de browser.

## Starten op je eigen computer

Je hebt [Node.js](https://nodejs.org) 22.12 of nieuwer nodig, en Chrome of Edge. In Safari en Firefox is het spel nog niet getest.

```
cd truck-nl
npm install
npm run dev
```

Open daarna http://localhost:5173. Stoppen doe je met Ctrl+C in hetzelfde venster.

`npm install` is alleen de eerste keer nodig, of na een update.

## Bediening

| Toets | Wat het doet |
| --- | --- |
| W of ↑ | Gas geven |
| S of ↓ | Remmen. Sta je stil, dan is opnieuw indrukken achteruit |
| A en D, of ← en → | Sturen |
| Spatie | Handrem |
| E | Laden, lossen, tanken en alles wat je op een terrein kunt doen |
| Tab | Kantoor: ritten, trucks, personeel, geld en verzekeringen |
| M | Kaart van Nederland |
| C, of 1 tot en met 5 | Andere camera |
| Muis slepen, Q en F | Rondkijken |
| , en . | Richtingaanwijzers |
| X | Alarmlichten |
| L | Lampen |
| B, + en − | Cruisecontrol |
| J en K | Retarder |
| T | Lang stuk snelweg overslaan |
| U | Rijhulp: uit, strook houden of automatisch |
| H | Toeter |
| Esc of P | Pauze |

Een gamepad of racestuur werkt ook. Alle toetsen staan in het spel onder Kantoor, Instellingen.

Je spel wordt vanzelf bewaard in de browser. Onder Instellingen kun je het ook als bestand opslaan en op een andere computer openen.

## Loopt het niet soepel?

- Zet in de browser hardwareversnelling aan. Zonder videokaart is het spel erg traag, en het menu waarschuwt dan.
- Kies in Instellingen een lagere beeldkwaliteit. Op "automatisch" past het spel de scherpte zelf aan.
- Zet bij Instellingen, Beeld de bewegingsonscherpte of de scherptediepte uit. Dat scheelt rekenwerk, en het beeld blijft in beweging helemaal scherp.

## Op een VPS zetten

```
cd truck-nl
npm install
npm run build
```

Zet de inhoud van de map `dist` op je webserver. Het zijn gewone bestanden, dus nginx, Apache of Caddy is genoeg. Er is geen database en geen serverprogramma nodig. Het spel mag ook in een submap staan.

De bouw bekijken voordat je hem verstuurt kan met `npm run preview`, op http://localhost:4173.

## Partners

Alle partners staan in `public/partners.json`: verzekering, banden, truckwash en truckmerken, met hun producten, prijzen en kleuren. Je past ze aan zonder te programmeren.

- `status: "demo"` laat overal in het spel het label "Conceptvoorbeeld" zien. Zet hem op `"actief"` als er een overeenkomst is.
- `aan: false` haalt een partner uit het spel. Er komt dan een neutrale aanbieder voor in de plaats.

Er is nog met geen enkele partner een overeenkomst. Regel vóór een openbare lancering toestemming voor de merknamen, de logo's en de bedrijfsnamen.

## Wat is echt en wat niet

- Echt: het wegennet (snelwegen, provinciale wegen en doorgaande wegen), wegnummers, straatnamen, gebouwen, water, bos, spoor, hoogte en de plek van de bedrijven, op schaal 1:1.
- Benaderd: het aantal rijstroken waar de kaart dat niet vermeldt, de precieze plek van flitspalen en trajectcontroles, en het uiterlijk van bedrijfsterreinen.
- Verzonnen: vrachtprijzen, polissen, voorwaarden en het rijgedrag van het verkeer.

Van de trucks is nu de nieuwe DAF XF klaar. Andere merken volgen.

## Tests

```
npm test
```

Dit controleert het wegennet, het rijgedrag van de truck, de bedrijfsvoering en een hele rit zonder beeld.

## Mappen

- `src`: het spel
- `public/map`: de kaart van Nederland
- `public/assets`: 3D-modellen en materialen
- `tools`: hiermee zijn de kaart en de 3D-modellen gemaakt (Python en Blender). Voor het spelen heb je dit niet nodig.

## Bronnen

- Luchten: foto's van [ambientCG](https://ambientcg.com/), vrij te gebruiken onder [CC0 1.0](https://docs.ambientcg.com/license/)
- Kaart: © OpenStreetMap-bijdragers via Overture Maps, onder de [Open Database License](https://opendatacommons.org/licenses/odbl/)
- Hoogte: Terrain Tiles (Mapzen, op AWS), met onder meer AHN
- Lettertypen: Overpass en Overpass Mono, onder de SIL Open Font License
