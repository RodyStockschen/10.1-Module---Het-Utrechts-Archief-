# Geluid onder de video

De geluidsband van `website/assets/video/hua-oudegracht-1929-mail.mp4` wordt door
`geluid.swift` gemaakt uit echte opnames van **BBC Sound Effects**
(sound-effects.bbcrewind.co.uk): water (open en onder bruggen), wind, Nederlands publiek
op de bruggen, een markt, trams (een tram uit 1904 op 1:17) en een fietsbel uit 1936.
Welke opnames precies: zie `opnames.sh`.

**Licentie (RemArc):** gratis voor persoonlijk gebruik, onderwijs en onderzoek, met
vermelding van de BBC (staat in het colofon op de site). **Niet commercieel**: wordt de
site ooit verkocht, met reclame betaald of gesponsord, dan moeten de opnames gekocht
worden via Pro Sound Effects. De opnames zelf staan daarom niet in git.

## Opnieuw maken (alleen op een Mac)

Gebruik als bron de originele video **zonder** geluid uit git (`samenvoegen` neemt daar
alleen het beeld van over):

```sh
cd geluid-maken
git show 7503710:website/assets/video/hua-oudegracht-1929-mail.mp4 > zonder-geluid.mp4
sh opnames.sh
swiftc -O geluid.swift -o geluid && ./geluid 182.767 geluidsband.m4a
swiftc -O samenvoegen.swift -o samenvoegen && ./samenvoegen zonder-geluid.mp4 geluidsband.m4a ../website/assets/video/hua-oudegracht-1929-mail.mp4
```

Verhoog daarna het getal in `?v=5` achter de video in `website/index.php` en `website/cms/locatie-form.php`,
zodat browsers de nieuwe versie ophalen.

Tijden (trams, bruggen, mensen) en volumes staan per laag in `geluid.swift`.
Bij het draaien laat het programma per laag zien hoe hard die is.
