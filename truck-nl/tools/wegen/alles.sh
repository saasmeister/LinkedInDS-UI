#!/bin/bash
# Het hele wegennet opnieuw maken (ongeveer zeven minuten). Nodig: WEG_SRC (gedownloade kaarten) en MAP_SRC.
cd "$(dirname "$0")"; set -e
# eenmalig vooraf: osm_lees osm_werk lokaal
for s in ${@:-graaf uitlijn profiel stroken naden busstrook schrijf uitvoer verf}; do echo "== $s"; python3 $s.py; done
echo ALLES KLAAR
