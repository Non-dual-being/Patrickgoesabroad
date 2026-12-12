# Patrickgoesabroad

Patrick Holidays is een besloten reisboek. Elke vakantie heeft een eigen kaart, albums, verhalen en geluiden. De kaart doorzoekt ook de tekst van de scènes. Je kunt samen aan dezelfde reis werken en je eigen bijdragen verwijderen.

## Radio, albums en adressen

Radio Patrick zet de nieuwste opnames van de gekozen reis bovenaan. In de Mixstudio kun je opnames met een beat en een stemeffect beluisteren. De browser maakt de mix lokaal en stuurt bij het opslaan alleen het resultaat als WAV naar de server. Zonder bewerking blijft het bestandsformaat gelijk. Met Remix bewaar je een nieuwe versie naast het origineel.

Je kunt een geluid koppelen aan meerdere albums van dezelfde reis of aan het hele fotoboek. Loskoppelen laat de opname op de radio staan. De afspeelknop werkt ook tijdens de diavoorstelling.

Zoeken in familieherinneringen gebeurt in de browser. Alleen wanneer je een adreszoekopdracht verstuurt, vraagt de server de locatie op bij [Photon](https://photon.komoot.io/). De server hergebruikt maximaal 50 zoekresultaten tot twaalf uur lang. Je kunt ook zelf een plek op de kaart prikken.

## Op de testlaptop

Open `Start.cmd` om de aparte Wamp-host te starten. Ga naar [de lokale testsite](http://127.0.0.42:8086/). Via het profiel wissel je tussen de gezinsleden. Sluit de losse Apache-instantie af met `bin/stop-wamp.ps1`. De testdatabase staat los van de productiegegevens.

De automatische aanmelding vereist zowel de lokale Apache-configuratie als het exacte loopbackadres. Schakel deze instelling nooit in op een gedeelde server.

## Installatie

De repository bevat de applicatie en de lokale startbestanden. Het persoonlijke reispakket en de beheerbestanden blijven buiten Git. Een losse clone heeft dit reispakket nodig.

- Gebruik PHP 8.5 met PDO SQLite, fileinfo, mbstring en sessies. Voor adreszoeken zijn de cURL-extensie en uitgaand HTTPS naar photon.komoot.io nodig. Een Node-build is niet nodig.
- Stel de webroot uitsluitend in op `public/`. Gebruik HTTPS voor aanmelding en microfoontoegang.
- Laat `PH_FAMILY` wijzen naar de afgeschermde map met `familie.php` (array van gebruikersnamen en weergavenamen), `reisboek.js` (de functie `window.reisboek(media)`), `bonnieux.png` en `album/`. De eerste editie gebruikt twintig genummerde foto's. De illustraties voor de overige bestemmingen horen in `public/assets/`.
- Laat `PH_DATA` wijzen naar een aparte, beschrijfbare map voor de SQLite-database en uploads. Bewaar ook sessies en tijdelijke bestanden buiten de webroot.
- Maak op een nieuwe installatie eenmalig de accounts met `php bin/accounts.php` onder de toepassingsgebruiker. Bewaar de gegenereerde codes uit `PH_DATA/toegang` afgeschermd. Een bestaande gebruiker houdt zijn code.
- De Wamp-scripts gaan uit van de paden onder `C:\wamp64` en de daar geïnstalleerde versies van PHP en Apache. De lokale privébestanden staan onder `sites\patrickholidays`.

## Controleren

Voer `php bin/test-audio.php` uit voor de regressietests van de audiobestanden. Een opname heeft een instelbare limiet van één, twee of drie minuten. Kortere fragmenten zijn welkom. De server controleert zelf de lengte. De uploadlimiet is 16 MB per bestand en 48 MB per bijdrage.

Controleer bij een release dat een bezoeker zonder sessie geen toegang krijgt tot het reisboek of de media. Maak bij versie-updates apart een back-up van de database, de uploads en het persoonlijke reispakket.

De kaart gebruikt Leaflet en kaarttegels van OpenStreetMap. De lettertypen, de JavaScript-bibliotheek en hun licenties staan in `public/assets/`.
