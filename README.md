# Patrickgoesabroad

Patrick Holidays is een besloten reisboek. Elke vakantie heeft een eigen kaart, albums, verhalen en geluiden. De kaart doorzoekt ook de tekst van de scènes. Je kunt samen aan dezelfde reis werken en je eigen bijdragen verwijderen.

## DJ Patrick

Kies **Borden → Guilty Pleasures**, start de beat met de gele afspeelknop en tik op **Hie-hie!**. Probeer ook **Drumkit**, **DJ FX**, **Arcade**, **Patrick op reis** en **Feest in Bonnieux**. Met **Hits 1** en **Hits 2** kies je uit achttien eigen arrangementen op het tempo van bekende nummers. Onder **Genres** staan negen andere beats. De kreten en ritmes maakt de browser met een synthesizer.

Open **Samples**, kies de doeltegel en zoek op titel of categorie. Onder **Muziek** staan 50 fragmenten en onder **Drops** 45 korte geluiden. **Familie** verzamelt per reis de geluidsfragmenten uit bewaarde borden, ook als iemand ze later opnieuw gebruikt. Je kunt ook zoeken op bordnaam en maker van het bord. Beluister een fragment met de afspeelknop. Met **+** open je het in de editor.

Open **Radio Patrick → Open mengpaneel** in een reis. Tik op de negen tegels of speel met de toetsen 1 t/m 9. Elke tik start een los geluid opnieuw. De kleine stopknop zet één tegel stil. Met **Stop alles** of Escape rond je de opname af en stop je alle geluiden.

Kies **Wijzig** of tik op de schuifjes van een tegel. Neem tot drie minuten op, sleep een bestand van maximaal 15 minuten en 80 MB op een tegel of kies een opname van Radio Patrick of je laatste mix. Versleep de gele randen op de golfvorm om maximaal 30 seconden uit de opname te halen. Met **Inzoomen** en de tijdvelden kun je de selectie nauwkeurig bijstellen. Gebruik **Luister** en daarna **Op tegel zetten**. Alleen de gekozen uitsnede van een nieuw bestand gaat mee bij het bewaren. Een nummer van Radio Patrick kun je ook in zijn geheel gebruiken. Gebruik audio die je met de familie mag delen.

Zet **Loop** aan en tik op een tegel. Met een beat erbij start de lus op een hele of halve tel. De ingebouwde drums volgen het tempo. De volledige fragmenten uit de platenkoffer veranderen in een loop iets van snelheid en toonhoogte om op hele tellen te passen. Bij eigen opnames en bijgeknipte fragmenten vult het paneel de laatste halve tel zo nodig met stilte. De toonhoogte van stemmen blijft zo behouden. Wissel van beat om alle lopende lussen opnieuw uit te lijnen. Tik nogmaals op de tegel om de lus te stoppen.

Speel of stop de gekozen beat met de knop naast de maatlampjes. Stel met **Tap**, de plus en min of het getal een tempo van 60 tot 190 bpm in. Lopende loops houden hun positie en veranderen mee in snelheid en toonhoogte. Met **Op tel** vallen ook losse tikken op de eerstvolgende halve tel. Zet het filter naar links om hoog weg te draaien of naar rechts om laag weg te draaien. Tik op de filterwaarde om het filter uit te schakelen.

Onder **Kanalen** regel je het volume per tegel. Met **Mute** demp je een tegel. Met **Solo** hoor je alleen de gekozen tegels. Beide werken live in de opname. Een bord onthoudt de volumes, beat, tempo, filter, **Op tel**, **Master**, **Bas** en **Hoog**. Mute en Solo zijn tijdelijk. **Reset** zet de hoofdregelaars terug en heft Mute en Solo op.

**Bord bewaren** maakt per reis een nieuwe versie met een eigen naam, maker en verwijzing naar het oorspronkelijke bord. Via **Borden → Kopieer link** stuur je de laatst bewaarde versie door aan andere familieleden. De site blijft achter de familielogin. Ook als een radiobijdrage wordt verwijderd, blijft de kopie op een bewaard bord afspeelbaar.

**Mix opnemen** neemt tot drie minuten van het mengpaneel op. Luister terug, download het WAV-bestand of zet het met een titel en genre op Radio Patrick. De mix en het bord bewaar je apart. Onbewaarde opnames en wijzigingen blijven alleen in het geopende tabblad beschikbaar.

## Radio, albums en adressen

Radio Patrick zet de nieuwste opnames van de gekozen reis bovenaan. In de Mixstudio kun je opnames met een beat en een stemeffect beluisteren. De browser maakt de mix lokaal en stuurt bij het opslaan alleen het resultaat als WAV naar de server. Zonder bewerking blijft het bestandsformaat gelijk. Met Remix bewaar je een nieuwe versie naast het origineel.

Je kunt een geluid koppelen aan meerdere albums van dezelfde reis of aan het hele fotoboek. Loskoppelen laat de opname op de radio staan. De afspeelknop werkt ook tijdens de diavoorstelling.

Zoeken in familieherinneringen gebeurt in de browser. Alleen wanneer je een adreszoekopdracht verstuurt, vraagt de server de locatie op bij [Photon](https://photon.komoot.io/). De server hergebruikt maximaal 50 zoekresultaten tot twaalf uur lang. Je kunt ook zelf een plek op de kaart prikken.

## Foto’s beheren

Onder een foto en in de grote weergave vind je **Album**, **Geluid** en **Plek**. Gebruik **Selecteer** om maximaal 80 foto’s tegelijk te bewerken. Op de computer kun je een foto ook naar een album slepen. Via **Herstel** draai je de laatste wijziging terug zolang de melding zichtbaar is.

Alle gezinsleden kunnen de foto’s van dezelfde reis ordenen. Vanuit een album verplaatst **Verplaatsen** de foto uit dat album en blijven andere albums behouden. Vanuit het volledige fotoboek zet die optie de foto alleen in het gekozen album. Gebruik **Ook toevoegen** om de bestaande albums te behouden. Onder **Losse foto’s** staan de foto’s zonder album. Een foto losmaken laat het bestand en de verhalen intact.

Kies voor één foto of een selectie een bestaand geluid van de reis of maak een nieuwe opname. Luisteren kan via de afspeelknop bij de grote foto. De muziek voor het hele album staat daar los van. Met **Plek** kies je een bekende plek, zoek je een adres of sleep je de pin. De foto is daarna via de reiskaart terug te vinden.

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

Voer `php bin/test-boards.php` uit voor de tests van de negen tegels, versiegeschiedenis, reisscheiding en het behoud van geluiden.

Met `node bin/test-deck.cjs` test je de timing op alle 27 beats, tempowisselingen, kwantisatie, filters, toonregeling en het opnieuw starten van geluidsfragmenten. Deze test gebruikt een gesimuleerde audioklok en heeft geen extra pakketten nodig. Met `node bin/test-samples.cjs` controleer je de audiobestanden, credits, speelduur en hitbeats. Met `node bin/test-drops.cjs` controleer je de 45 gesynthetiseerde geluiden.

Voer `php bin/test-audio.php` uit voor de regressietests van de audiobestanden. Een opname heeft een instelbare limiet van één, twee of drie minuten. Kortere fragmenten zijn welkom. De server controleert zelf de lengte. De uploadlimiet is 16 MB per bestand en 48 MB per bijdrage.

Voer `php bin/test-photos.php` uit om fotowijzigingen, gelijktijdige bewerkingen en het behoud van de originele bestanden te testen in een tijdelijke database.

Controleer bij een release dat een bezoeker zonder sessie geen toegang krijgt tot het reisboek of de media. Maak bij versie-updates apart een back-up van de database, de uploads en het persoonlijke reispakket.

De kaart gebruikt Leaflet en kaarttegels van OpenStreetMap. De lettertypen, de JavaScript-bibliotheek en hun licenties staan in `public/assets/`.

De platenkoffer bevat ingekorte opnames van [Kevin MacLeod](https://incompetech.com/music/royalty-free/) onder [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). De fragmenten zijn omgezet naar mono met korte fades en aangepast volume. Titels, aanvullende makers en broncodes staan in [de catalogus](public/samplebank.js) en bij de [muziekcredits](https://patrickholidays.nl/?do=credits). Deze lijst gaat mee in de metadata van WAV-mixen. Vermeld bij het delen de makers, titels, bron, licentie en bewerkingen van de gebruikte fragmenten. De nummers 01 tot en met 50 blijven gekoppeld aan dezelfde opnames voor bewaarde borden.
