# NT Køreplaner

Hurtig og overskuelig knap-oversigt over alle busser, regionaltog og telebusser i **Nordjyllands Trafikselskab (NT)** – baseret på åbne GTFS-data fra Ruteplan Labs.

**Live side:** https://gonzstyrer.github.io/koereplaner/

## Funktioner
* Opdelt i 5 farvekodede kategorier med NT-farver: **Bybus**, **Regional**, **Lokal & Telebus**, **Xbus** og **Natbus** (inkl. natkørende Xbusser).
* Hurtig søgning på linjenummer, by, kommune eller stoppested samt by-/kommune-filtre og favoritter.
* Interaktiv køreplan-popup med retningsvalg, dagtype (*I dag / Hverdag / Lørdag / Søndag / valgfri dato*), automatisk fremhævning af næste afgang og klikbare stoppesteder.
* **Offline PWA** (kan installeres direkte på mobilen fra GitHub Pages) + GitHub Actions workflow til både ugentlig GTFS-opdatering og **Android `.apk`-byg**.

## Lokal brug
```bash
npm run update:gtfs   # Henter nyeste GTFS.zip fra Ruteplan Labs og bygger public/data/
npm run serve         # Starter lokal server på http://localhost:4173
```
