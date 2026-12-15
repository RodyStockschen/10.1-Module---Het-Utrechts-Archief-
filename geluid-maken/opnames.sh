#!/bin/sh
# Downloadt de echte opnames uit de BBC Sound Effects-bank (map opnames/).
# Licentie (RemArc): alleen voor persoonlijk gebruik, onderwijs en onderzoek, met
# bronvermelding. Niet voor commerciële doeleinden. Daarom staan de bestanden zelf
# niet in git; dit script haalt ze opnieuw op.
cd "$(dirname "$0")"
mkdir -p opnames
haal() { [ -s "opnames/$1.mp3" ] || curl -sf -m 120 -o "opnames/$1.mp3" "https://sound-effects-media.bbcrewind.co.uk/mp3/$2.mp3" || echo "mislukt: $1"; }

haal water-open      07031093  # Water: River lapping
haal water-brug      07031069  # Water: Under bridge, atmosphere, Canal
haal wind            07061038  # Light neutral wind
haal publiek-nl-78   07039111  # Crowd: Dutch, chatter (from 78 disc)
haal publiek-nl      07039030  # Small Dutch crowd, mixed, animated
haal straat-nl       07037253  # Dutch street, children & adults in street
haal publiek-groot   07031061  # Crowd outdoor: close, good natured crowd
haal markt           07037252  # Amsterdam market, general atmosphere
haal tram-1904       07032033  # Leicester tram, exterior, approach & pass (tram built 1904)
haal trambel         07032002  # Blackpool tram, bell rung twice to start tram
haal tram-ver-1      07032040  # Tram approach & pass
haal tram-ver-2      07039402  # Tram, approach & pass
haal fietsbel        07043020  # Bicycle, 1936 Raleigh sports model, passing with bell
echo "klaar: $(ls opnames | wc -l | tr -d ' ') opnames"
