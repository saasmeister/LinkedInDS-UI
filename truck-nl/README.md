# Truck NL

Vrachtwagensimulator op de echte Nederlandse wegen. Je begint met een budget, koopt een truck, rijdt ladingen voor Nederlandse bedrijven en bouwt een eigen transportbedrijf. Het spel draait in de browser.

## Starten op je eigen computer

Je hebt [Node.js](https://nodejs.org) 22.12 of nieuwer nodig, en Chrome of Edge. In Safari en Firefox is het spel nog niet getest.

Ga in Terminal naar de map van het spel en voer dit uit:

```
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
| T | Lang stuk snelweg overslaan, of het werk in de garage, wasstraat of bij de pomp |
| U | Rijhulp: uit, strook houden of automatisch |
| H | Toeter |
| Esc of P | Pauze |

Een gamepad of racestuur werkt ook. Alle toetsen staan in het spel onder Kantoor, Instellingen.

Je spel wordt vanzelf bewaard in de browser. Onder Instellingen kun je het ook als bestand opslaan en op een andere computer openen.

## Jezelf maken

Bij een nieuw bedrijf maak je na je truck ook je eigen chauffeur. Later pas je hem aan via Kantoor (Tab), Bedrijf, Uiterlijk aanpassen.

- **Gezicht:** meng twee van de 29 gezichten, en stel daarna neus, kaak, kin, mond, oren en meer apart bij.
- **Huid en ogen:** huidskleur, oogkleur, wenkbrauwen, rimpels, sproeten en lippenstift.
- **Haar en baard:** 28 kapsels en zeven baarden, in elke kleur en zo grijs als je wilt.
- **Lichaam en kleding:** lengte, bouw en buik, 26 soorten kleding, en je bedrijfsnaam op de borst of rug.

In de cabine zie je je eigen handen aan het stuur. Ze pakken over in bochten en bedienen de handrem, de richtingaanwijzer en de toeter. Van buiten zie je jezelf achter het stuur zitten.

## Je truck pimpen

Ga naar Kantoor (Tab), Trucks en kies Pimpen. In de werkplaats kies je een complete stijl of stel je alles zelf samen:

- **Lak en striping:** kleur en afwerking van de cabine, en apart van de velgen, spatborden, grille, bumper en tanks. Er zijn tien ontwerpen voor de striping.
- **Airbrush, tekst en stickers:** acht schilderijen of je eigen foto, je naam in negen lettertypen, en stickers. Je pakt ze met de muis vast en schuift ze op hun plek.
- **Achter de ruit:** kentekenplaten met een naam, vaantjes, gordijntjes en dobbelstenen.
- **Lampen en aanbouw:** verstralers, een verlichte naambak, luchthoorns, een zonneklep, buizen, een spoiler en meer.
- **Interieur:** leer in je eigen kleur, een bekleed dashboard en sfeerverlichting.

Uitproberen is gratis. Je betaalt pas als je alles laat monteren, en wat je al hebt gekocht betaal je niet nog een keer. Een deel van het geld krijg je terug als je de truck verkoopt. Je eigen foto blijft op je eigen computer.

## Garage, wasstraat en tanken

- Garage en bandencentrum: rijd het terrein op en dan de linkerdeur in. De deur gaat vanzelf open. Stop met je voorbumper bij de witte streep. Dan verschijnt de werkbon. Je kiest wat er moet gebeuren en ziet vooraf wat het kost en hoe lang het duurt. De monteur gaat de put in, werkt aan de wielen of loopt de keuring na. Per onderdeel zie je een balk.
- Wasstraat: rijd naar binnen tot de streep, kies een programma en blijf zitten.
- Tanken: stop bij een tankstation, druk op E en kies hoeveel liter. Je chauffeur stapt vanzelf uit en tankt.
- Wil je niet wachten, druk dan op T. De klok, je geld en je truck komen dan net zo uit.
- Sta je lang genoeg stil bij de garage, dan telt dat mee als pauze.

## Een ongeluk gehad?

Bij een harde klap zie je de botsing eerst vertraagd. Daarna krijg je een schadeformulier. Kan de truck niet meer rijden, bel dan met E eerst 112 en laat hem bergen. In de werkplaats betaal je het herstel, of je verzekering doet dat. Heb je te weinig geld, dan kan het op rekening.

Wat je raakt gaat ook kapot. Geparkeerde auto's deuken in en schuiven weg. In een huis, winkel, schuur of hal komt een gat, met de kamer erachter en puin op straat. Tuinmuren vallen om. Bankjes, prullenbakken, paaltjes, kliko's, bushokjes, containers en geparkeerde fietsen rijd je omver. Vangrails, geluidsschermen, hekken en heggen gaan nog niet stuk zoals een muur. De schade aan andermans spullen staat op je schadeformulier.

Het vertraagde beeld zet je uit bij Instellingen.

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

Er is nog met geen enkele partner een overeenkomst. Regel vóór een openbare lancering toestemming voor de merknamen, de logo's en de bedrijfsnamen. Dat geldt ook voor de automerken in het verkeer en voor de huisstijl van de politie.

## Wat is echt en wat niet

- Echt: het wegennet (snelwegen, provinciale wegen en doorgaande wegen), wegnummers, straatnamen, wegvlakken, parkeervakken, strepen, vangrails, stoepen, fietspaden, heggen en muren die in de kaart staan, water, bos, spoor, hoogte en de plek van de bedrijven, op schaal 1:1.
- Echt per gebouw: de plek, de vorm van muren en dak, de hoogte, het bouwjaar en het gebruik (woning, winkel, kantoor, bedrijf, school of kerk).
- Benaderd: ramen, deuren, stenen en kleuren van gebouwen. Die kiest het spel op basis van het soort gebouw en het bouwjaar. Welke auto in een parkeervak staat, is toeval. Hoogte en soort van heggen en muren zijn geschat. De kamer die je ziet als je door een muur rijdt, is verzonnen.
- Ook benaderd: het aantal rijstroken en de strepen op wegen waar de officiële kaart ze niet heeft, en het verloop van diepe tunnels.
- Straatspullen: bankjes, prullenbakken, ondergrondse containers, bushokjes, brievenbussen, paaltjes, schakelkasten, fietsenrekken en speeltoestellen staan op hun echte plek, voor zover de gemeente ze op de kaart heeft gezet. Sommige steden hebben weinig vastgelegd. Model, kleur en richting zijn geschat.
- Straatnaamborden hebben de echte namen. Waar de kaart geen bord heeft, zet het spel er een op de hoek.
- Verzonnen: waar fietsen en kliko's staan, en de ophaaldag. De affiches in bushokjes en reclamezuilen zijn verzonnen. Die met een partner erop hebben het label "Conceptvoorbeeld".
- Geschat: hoeveel mensen er lopen en fietsen. Dat volgt uit de gebouwen langs de straat, het uur en het weer. Er lopen bewust geen kinderen langs de weg.
- Verzonnen: de terreinen waar je laadt, lost, tankt en wast, met hun hallen, werkplaatsen, wasstraten, kantoren, pompen en vlaggen. Ze liggen bij het echte adres, maar zien er niet uit zoals het bedrijf in het echt. Een deel staat wat verderop, omdat er bij het adres geen plek was voor een hal waar je doorheen rijdt.
- Verzonnen: vrachtprijzen, polissen, voorwaarden en het rijgedrag van het verkeer.

Van de trucks is nu de nieuwe DAF XF klaar. Andere merken volgen.

Deze voertuigen in het verkeer zijn opgemeten uit foto's van het echte model:

- Auto's: Kia Picanto, Toyota Yaris, Toyota Yaris Cross, Toyota Corolla Touring Sports, Škoda Enyaq
- Bestelbussen: Toyota Proace en Toyota Proace Max
- Motoren: BMW R 1250 GS, BMW R 1250 RT en Kawasaki Z900
- Politie: Škoda Enyaq en BMW R 1250 RT-P
- Fietsen: omafiets, opafiets, stadsfiets, e-bike, sportieve e-bike, elektrische bakfiets en fatbike, zonder merk en opgemeten uit productfoto's van fietsmerken

De bakwagen, de ambulance, de wagen van Rijkswaterstaat en de bus zijn nog algemene modellen zonder merk. Hoe vaak een model voorbijkomt, volgt de aantallen op kenteken uit de open data van de [RDW](https://opendata.rdw.nl/).

## Tests

```
npm test
```

Dit controleert het wegennet, de verkeersborden, het rijgedrag van de truck, botsingen, de garage en wasstraat, straatspullen, voetgangers en fietsers, de bedrijfsvoering, het pimpen, je eigen chauffeur en een hele rit zonder beeld.

## Mappen

- `src`: het spel
- `public/map`: de kaart van Nederland
- `public/assets`: 3D-modellen en materialen
- `tools`: hiermee zijn de kaart en de 3D-modellen gemaakt (Python en Blender). Voor het spelen heb je dit niet nodig.

## Bronnen

Kaart:

- Wegvlakken, stoepen, fietspaden, parkeervakken, heggen, muren, bermen, water, borden, lantaarnpalen, straatmeubilair en de plek van straatnamen: Basisregistratie Grootschalige Topografie (BGT), via [PDOK](https://www.pdok.nl/)
- Strepen, pijlen en vangrails van de rijkswegen: Digitaal Topografisch Bestand (DTB) van Rijkswaterstaat
- Verkeersborden: open data van het [Nationaal Dataportaal Wegverkeer (NDW)](https://docs.ndw.nu/algemeen/data-gebruiksvoorwaarden/), onder CC0 1.0. De borden zijn zelf getekend naar de officiële vormen. De plek klopt op één à twee meter; hoogte en grootte zijn geschat uit het soort weg.
- Hoogtes: Actueel Hoogtebestand Nederland (AHN4), en op grotere afstand Terrain Tiles (Mapzen, op AWS)
- Wegennet, straatnamen en maximumsnelheden: © OpenStreetMap-bijdragers, onder de [Open Database License](https://opendatacommons.org/licenses/odbl/)
- Vorm en hoogte van gebouwen: © [3DBAG](https://docs.3dbag.nl/en/copyright/) by tudelft3d and 3DGI, onder [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). De vormen zijn voor het spel vereenvoudigd en samengevoegd.
- Bouwjaar en gebruik van gebouwen: Basisregistratie Adressen en Gebouwen (BAG) van het Kadaster, via [PDOK](https://www.pdok.nl/)
- Bedrijven en landgebruik: © OpenStreetMap-bijdragers via Overture Maps, onder de Open Database License

De luchtfoto's van PDOK zijn alleen gebruikt om de wegen te controleren. Ze zitten niet in het spel.

Beeld:

- Baksteen en dakpannen worden steen voor steen berekend, op echte maat. De indeling van ramen en deuren, de steenkleur en de dakkapellen zijn geschat uit bouwjaar en soort gebouw. De namen op de winkels zijn verzonnen.
- Welke boomsoort waar staat is geschat. De plek en hoogte van losse bomen komen van de kaart, voor zover ze daarop staan.
- Luchten, asfalt, straatstenen, stucwerk, hout, leer, bladeren, varens, boomschors, gras, puin en andere materialen: scans en foto's van [ambientCG](https://ambientcg.com/) en [Poly Haven](https://polyhaven.com/), vrij te gebruiken onder [CC0 1.0](https://docs.ambientcg.com/license/)
- De DAF XF, de auto's, de motoren, de fietsen en het straatmeubilair zijn zelf gemodelleerd en opgemeten uit foto's van de fabrikanten en uit nieuwsfoto's. De foto's zelf zitten niet in het spel.
- De mensen op straat, de monteurs en hun bewegingen: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), © 2020 Microsoft, onder de MIT-licentie (`public/assets/mens/LICENSE.txt`). Voor het spel zijn ze vereenvoudigd en krijgen ze andere kleuren kleding. Uit dezelfde bibliotheek komen de gezichten, kapsels, baarden en kleren van je eigen chauffeur (`public/assets/ch/LICENSE.txt`). Die zijn uit elkaar gehaald, zodat je ze kunt mengen.
- Lettertypen: Overpass, Overpass Mono en Michroma, onder de SIL Open Font License. Voor teksten op de truck ook Alfa Slab One, Anton, Great Vibes, Kaushan Script, Pacifico, Racing Sans One, Rye en UnifrakturCook, onder dezelfde licentie (`public/assets/letters/OFL.txt`)
- Schilderijen voor de airbrush en de affiches, vrij van auteursrecht volgens de musea:
  - Cleveland Museum of Art: [Jean-Léon Gérôme](https://www.clevelandart.org/art/1945.25), [Jacob van Ruisdael](https://www.clevelandart.org/art/1967.19) en [Martin Johnson Heade](https://www.clevelandart.org/art/1970.161)
  - Art Institute of Chicago: [Pierre Andrieu](https://www.artic.edu/artworks/884), [Katsushika Hokusai](https://www.artic.edu/artworks/24645), [Adolphe Schreyer](https://www.artic.edu/artworks/895), [Thomas Birch](https://www.artic.edu/artworks/120163) en [Frederic Edwin Church](https://www.artic.edu/artworks/76571)
