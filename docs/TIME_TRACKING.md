# Evidencija rada na zadacima

Modul proširuje Tapiz Boards OSS ručnom evidencijom rada, ličnim pregledom i projektnim izveštajem sa CSV i PDF izvozom. Postojeća procena zadatka i planiranje kapaciteta ostaju deo originalne aplikacije.

## Pokretanje i promena baze

Potrebni su Node.js 20+, npm i MySQL 8+. Osnovna instalacija i pravljenje administratorskog naloga opisani su u [README-u](../README.md#local-development).

1. Instalirajte zavisnosti komandom `npm install`.
2. Podesite lokalni `.env` prema `.env.example`. `DATABASE_URL` mora pokazivati na izabranu bazu. Za lokalni rad postavite `AUTH_URL` i `NEXT_PUBLIC_SITE_URL` na `http://localhost:3004`; `AUTH_SECRET` mora biti popunjen, a `AUTH_TRUST_HOST=true`.
3. Pre promene postojeće baze napravite rezervnu kopiju i zaustavite aplikacione upise. Proverite cilj bez prikazivanja lozinke:

   ```powershell
   node --env-file=.env -e "const u=new URL(process.env.DATABASE_URL); console.log({host:u.hostname,port:u.port||'3306',database:u.pathname.slice(1)});"
   ```

4. Za postojeću instalaciju pokrenite `npm run db:upgrade`, prema postupku u README-u. Za novu, praznu bazu primenite šemu:

   ```powershell
   node --env-file=.env node_modules/drizzle-kit/bin.cjs push
   ```

   Pregledajte predložene SQL izmene pre potvrde. Za ovu nadogradnju dodaje se tabela `time_entries`, njeni strani ključevi i indeksi. Eventualne druge izmene zavise od početnog stanja baze i treba ih zasebno proveriti.

5. Pokrenite `npm run dev` i otvorite `http://localhost:3004`.

Produkcioni build ne primenjuje šemu automatski. `.env` i lokalne testne konfiguracije ne dodaju se u Git. Lozinka u `DATABASE_URL` mora biti URL-kodirana ako sadrži rezervisane znakove.

## Evidentiranje rada

1. Otvorite projekat, pa zadatak na Boardu ili u Backlogu.
2. Ispod opisa pronađite **Evidencija rada** i kliknite **Dodaj radni unos**.
3. Unesite datum rada, cele sate i minute i opis obavljenog posla.
4. Kliknite **Sačuvaj unos**. Autor se automatski određuje iz prijavljene sesije.

Jedan unos traje od 1 do 1440 minuta. Polje za minute u formi prihvata 0–59, a opis mora imati 1–1000 znakova nakon uklanjanja spoljašnjih razmaka. Datum mora biti stvaran i ne sme biti u budućnosti prema vremenskoj zoni `Europe/Belgrade`.

Jedan zadatak može imati više unosa istog ili različitih korisnika. Sprint nije uslov za unos. Korisnik može da izmeni datum, trajanje i opis svog unosa ili da ga obriše uz potvrdu. Autor i zadatak se ne menjaju kroz izmenu unosa.

Ukupno vreme zadatka predstavlja zbir trajanja svih njegovih unosa. Čuva se trajanje svakog unosa u minutima; zbir se izračunava pri prikazu. Postojeća procena u satima pretvara se u minute radi poređenja. Ako procena nije postavljena, odstupanje se ne prikazuje.

Primer: Andreja evidentira 120 minuta, a Ana 30 minuta. Zadatak ima ukupno 2 h 30 min evidentiranog rada. Ako je procena 4 h, evidentirano je 1 h 30 min manje od procene. To ne predstavlja automatski uštedu: zadatak možda još nije završen.

**Dodela i autor rada nisu isto.** Originalna aplikacija podržava jednog izvršioca i jednu procenu po zadatku. Drugi korisnik može doprineti i evidentirati rad bez promene izvršioca. Planirano opterećenje sprinta i dalje se zasniva na dodeli i procenama, a ne na radnim unosima.

## Moja evidencija rada

Otvorite **Moja evidencija rada** u navigaciji ili `/my-time-entries`.

- Prikazuju se samo unosi prijavljenog korisnika, nezavisno od trenutne dodele zadataka.
- Početni period je tekući mesec; početni izbor obuhvata sve aktivne projekte.
- Izaberite početni datum, krajnji datum i opcioni projekat, pa kliknite **Prikaži**.
- Oba granična dana uključena su u rezultate. Filter se odnosi na datum rada, ne na datum kreiranja unosa.
- Stranica prikazuje ukupno vreme, zbir po projektu i tabelu unosa. Naziv projekta vodi na njegov Board.
- Period bez unosa daje zbir nula i poruku da nema radnih unosa.

Izmena polja filtera sama ne menja rezultate. Period prikazan uz zbir označava poslednje uspešno primenjene filtere. Izmena i brisanje obavljaju se u detaljima zadatka.

## Projektni izveštaj

Vlasnik projekta otvara **Board → Izveštaj o radu**. Adresa je `/projects/ID-PROJEKTA/time-report`.

Izveštaj prikazuje rad svih autora u tom projektu, uz filtere perioda, autora i zadatka. Klik na **Prikaži** učitava rezultat i obnavlja ukupno vreme, zbir po autoru i zbir po zadatku.

Filter **Autor rada** označava ko je evidentirao rad, a ne kome je zadatak dodeljen. Opcije autora i zadataka pripremaju se iz postojećih unosa projekta kroz sve periode, tako da prazan tekući mesec ne uklanja istorijske opcije. Posle novih unosa drugog korisnika osvežite stranicu da ažurirate ove opcije.

Procena se u ovom izveštaju ne poredi sa filtriranim radom: izabrani period ili autor mogu obuhvatati samo deo rada na zadatku. Poređenje ukupnog rada i procene ostaje u detaljima zadatka.

### CSV izvoz

Kliknite **Izvezi CSV** nakon primene filtera. Preuzima se poslednji učitani rezultat, sa kolonama: datum, projekat, autor, zadatak, opis i trajanje u minutima.

Format koristi UTF-8 BOM, tačku-zarez kao separator i CRLF završetke redova. Navodnici i višeredni opisi obrađuju se kao CSV polja. Tekst koji liči na formulu dobija zaštitni apostrof za otvaranje u tabelarnim programima. Ako program ne prepozna kolone automatski, pri uvozu izaberite separator `;` i UTF-8 kodiranje.

CSV nema zbirne redove; zbir se dobija sabiranjem kolone trajanja. Dugme je onemogućeno ako rezultat nema unosa ili se novi rezultat učitava.

### PDF izvoz

Kliknite **Izvezi u PDF**, pa u dijalogu pregledača izaberite **Sačuvaj kao PDF** ili **Microsoft Print to PDF**.

Štampa se kopija poslednjeg učitanog izveštaja: naziv projekta, primenjeni filteri, ukupno vreme, zbirni prikazi i tabela. Navigacija i kontrole ne ulaze u kopiju. Format je A4, a originalna stranica i njeni filteri ostaju otvoreni. Konačan izgled i dodatna zaglavlja/podnožja zavise i od podešavanja dijaloga pregledača. Nije potreban serverski PDF servis.

## Pristup i životni ciklus podataka

| Operacija | Pravilo |
| --- | --- |
| Evidentiranje rada i pregled unosa zadatka | Aktivan prijavljen nalog na aktivnom projektu, prema otvorenom modelu OSS aplikacije |
| Izmena i brisanje unosa | Samo autor; vlasnik i administrator nemaju poseban izuzetak |
| Lična evidencija | Samo sopstveni unosi; ID korisnika dolazi iz sesije |
| Projektni izveštaj i njegovi izvozi | Vlasnik projekta; administrator koji nije vlasnik nema poseban pristup |
| Javni link projekta | Ne prikazuje radne unose |

Provere se sprovode na serveru. Skrivanje dugmadi nije jedina zaštita; upiti za izmenu i brisanje ograničeni su i autorom i projektom.

- Uklanjanje članstva ne briše radne unose.
- Brisanje naloga postavlja `user_id` na `NULL`, a zadržava unos i sačuvano ime autora. Takav unos više nema nalog koji ga može menjati.
- Brisanje zadatka trajno briše njegove unose i uklanja ih iz zbirnih prikaza.
- Projekat u korpi ne pojavljuje se u pregledima i njegovi unosi ne mogu da se menjaju. Vraćanje projekta vraća dostupnost sačuvanih unosa.
- Trajno brisanje projekta briše zadatke i njihove radne unose.

## Struktura implementacije

| Sloj | Fajl i uloga |
| --- | --- |
| Baza | [schema.ts](../src/infrastructure/db/schema.ts): `time_entries`, veze i indeksi po zadatku/datumu i korisniku/datumu |
| Tipovi i validacija | [time-entry.types.ts](../src/domain/types/time-entry.types.ts), [time-entry.schema.ts](../src/domain/validation/time-entry.schema.ts) |
| Ugovor repozitorijuma | [time-entries.port.ts](../src/application/ports/time-entries.port.ts) |
| Servis | [time-entries.service.ts](../src/application/time-entries.service.ts): validacija i pravila pristupa |
| Upiti | [time-entries.repo.ts](../src/infrastructure/repositories/time-entries.repo.ts): MySQL/Drizzle čitanje i upis |
| Serverske akcije | [time-entries.actions.ts](../src/lib/actions/time-entries.actions.ts): identitet iz sesije, poziv servisa i rezultat |
| Detalji zadatka | [StoryTimeEntriesSection.tsx](../src/features/board/story/StoryTimeEntriesSection.tsx) |
| Lični pregled | [MyTimeEntriesView.tsx](../src/features/mywork/MyTimeEntriesView.tsx) |
| Projektni izveštaj | [ProjectTimeReportView.tsx](../src/features/board/report/ProjectTimeReportView.tsx) |
| Izvozi | [time-report-csv.ts](../src/features/board/report/time-report-csv.ts), [print-time-report.ts](../src/features/board/report/print-time-report.ts) |

Prvo učitavanje stranice na serveru poziva servis direktno nakon provere sesije. Promena filtera ili unos iz pregledača ide kroz serversku akciju. Oba puta koriste isti servis i repozitorijum.

## Automatske provere

Provere bez testnih upisa u bazu:

```powershell
npm run lint
npm run typecheck
npm run build
npm run test:design
npm run test:project-import
npm run test:sprint-capacity
npm run test:project-report
```

### Namenska lokalna testna baza

Integraciona skripta upisuje i briše privremene podatke. Ne koristi razvojnu bazu sa korisničkim projektima niti produkciju.

1. Na lokalnom MySQL serveru napravite posebnu bazu:

   ```sql
   CREATE DATABASE tapiz_boards_time_entries_test
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_unicode_ci;
   ```

2. Napravite ignorisani `.env.time-entries-test.local`, na primer kopiranjem `.env.example`. U njemu postavite sopstvenu lokalnu konekciju i pool:

   ```dotenv
   DATABASE_URL="mysql://USER:PASSWORD@127.0.0.1:3306/tapiz_boards_time_entries_test"
   DATABASE_POOL_LIMIT=8
   ```

   `USER` i `PASSWORD` su mesta za sopstvene podatke. Skripta prihvata isključivo host `127.0.0.1` ili `localhost`, navedeni naziv baze i pool `8`.

3. Proverite cilj, pa inicijalizujte šemu:

   ```powershell
   node --env-file=.env.time-entries-test.local -e "const u=new URL(process.env.DATABASE_URL); console.log({host:u.hostname,port:u.port||'3306',database:u.pathname.slice(1)});"
   node --env-file=.env.time-entries-test.local node_modules/drizzle-kit/bin.cjs push
   ```

4. Pokrenite integracione provere:

   ```powershell
   node --env-file=.env.time-entries-test.local node_modules/tsx/dist/cli.mjs scripts/time-entries-integrity.ts
   ```

Skripta proverava CRUD, validaciju, autorstvo, izolaciju projekata, lične i projektne filtere, vlasnička prava, tačnost zbirova, CSV i ponašanje pri brisanju. Privremeni podaci uklanjaju se u `finally` bloku. Trenutni skup sadrži 73 imenovane provere.

Za regresione testove originalne aplikacije na istoj namenskoj bazi koristite direktni runner, kako npm skripte ne bi učitale razvojni `.env`:

```powershell
node --env-file=.env.time-entries-test.local node_modules/tsx/dist/cli.mjs scripts/smoke.ts
node --env-file=.env.time-entries-test.local node_modules/tsx/dist/cli.mjs scripts/board-integrity.ts
```

Pokrećite ove skripte redom. Nakon prinudnog prekida proverite da li su privremeni podaci ostali. Testna konfiguracija i sama baza nisu deo repozitorijuma i moraju se pripremiti na drugom računaru.

### Ručna provera interfejsa

Sa dva naloga proverite dodavanje, izmenu, brisanje, opstanak nakon osvežavanja i odsustvo dugmadi za tuđe unose. Sa dva projekta proverite lični zbir, pojedinačne filtere i prazan period. Vlasnik projekta treba da vidi izveštaj svih autora; drugi korisnik treba da dobije 404 i pri direktnom otvaranju adrese. CSV i PDF uporedite sa poslednjim primenjenim filterima, uključujući višeredni opis i više stranica pri štampi.

## Ograničenja prve verzije

- Nema automatskog tajmera, odobravanja unosa, obračuna zarade ili zaključavanja perioda.
- Ograničenje 24 sata važi za jedan unos; ne proverava se zbir svih korisnikovih unosa tokom dana.
- Novi unosi nisu uključeni u postojeći JSON uvoz/izvoz, CSV ZIP niti kompletan projektni izveštaj. JSON izvoz i ponovni uvoz projekta ne prenose evidenciju rada. Posebni CSV i PDF nisu format za ponovno učitavanje u aplikaciju.
- Nema nepromenljivih istorijskih izveštaja po sprintovima. Brisanje zadatka menja i ranije zbirne rezultate jer briše njegove unose.
- Čuva se ime autora u trenutku unosa. Nakon brisanja naloga ne postoji njegov stabilan ID, pa se ti unosi ne nude kao pojedinačni autor filtera i u zbirnom prikazu se ne spajaju po imenu; ostaju u ukupnom rezultatu i tabeli.
- Projektna stranica pri početnom učitavanju čita postojeće unose projekta kroz sve datume radi pripreme opcija filtera. Pregledi nemaju paginaciju; za veoma velike evidencije potrebni su ograničenje rezultata, agregacija na serveru i zasebni upiti za opcije.
- Rad se evidentira ručno. Broj sati nije samostalna mera produktivnosti niti dokaz razloga prekoračenja procene.

## Provereni rezultat

Na lokalnoj namenskoj bazi, 4. decembra 2026, prošle su sve 73 imenovane provere modula, 16 postojećih testova uvoza/kapaciteta/izveštaja, smoke i board-integrity provere i dizajn provera. Prošli su `npm run typecheck` i produkcioni build. Lint je završen bez grešaka, uz postojeće upozorenje u `ProjectExportPanel.tsx` o navigaciji preko `window.location.assign()`.

Kroz interfejs su ručno provereni osnovni unos, izmena i brisanje, više autora i projekata, filteri, zabrana pristupa projektnom izveštaju drugom korisniku i CSV/PDF tokovi. Integraciona skripta ne predstavlja automatski test browser sesije, serverskih akcija ili vizuelnog izgleda PDF-a.
