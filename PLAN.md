# Referee Transparency — plan inițial

Obiectiv: un loc public unde oricine poate vedea **delegările arbitrilor** (pe județ, pe săptămână/etapă),
**istoricul meciurilor arbitrate** și **statistici** (meciuri per arbitru, per județ, per competiție, per rol).

---

## 1. Ce am aflat despre sursa de date

Pagina `https://hailafotbal.ro/arbitri/delegari` este o aplicație Angular (SPA). HTML-ul nu conține date,
totul vine dintr-un API JSON al FRF:

| Element | Valoare |
|---|---|
| API | `https://api.datalake.frf.ro/HaiLaFotbal/...` (data lake FRF) |
| Metodă | `POST` cu corp JSON, răspuns `{ responseData, erorrMessages }` |
| Autentificare | `Bearer` token obținut de frontend de la `/Auth/GetToken` cu un cont de aplicație public (același pentru orice vizitator) |
| URL pagină | `/arbitri/delegari/{sezon}/{faza}/{serie}/{etapa}/{tourRoundId}` |

**Endpoint-uri folosite de pagina de delegări** (văzute în cod, încă netestate):

| Endpoint | Parametri | Rol |
|---|---|---|
| `GetSeasons` | `{}` | sezoane |
| `GetCounties` | `{}` | județe |
| `GetCompetitions` | `{ SportsCategoryId: 1, OrganizationId? }` | competiții (1 = fotbal) |
| `GetCompetitionStages` | filtre | faze (tur/retur, play-off...) |
| serii / etape (`GetTourRounds`) | filtre | serii și etape |
| **`GetMatches`** | `{ SeasonId, CompetitionId, StageId, SeriesId, TourRoundId? }` | **`{ matches, delegates, rankings }`**, sursa principală |
| `GetCompetitionStageStandings`, `GetMatchesGoals`, `GetMatchSheets` | — | clasamente, goluri, foi de joc (extra) |

**Câmpurile unei delegări** (`delegates[]`): `matchId`, `delegateType`, `delegateLastName`, `delegateFirstName`,
`town`, `townCJA` (localitatea CJA, adică Comisia Județeană de Arbitri), `countyId`.

Roluri recunoscute de site: Arbitru (principal), Arbitru asistent 1/2, Al patrulea oficial / Arbitru de rezervă,
Observator de arbitri, Delegat / Delegat de joc.

**Câmpurile unui meci** (parțial): `matchId`, `startDate`, cluburi (gazdă/oaspete prin id), anulat (da/nu), etapă.

### Confirmat din date reale (sondaj din 2026-11-06)
1. **Istoric**: competițiile există doar pentru 2024-25, 2025-26 și 2026-27 (curent). SuperLiga 2025-26 are meciurile,
   dar **fără delegări, scoruri sau cartonașe**. În sezonul curent însă **toate meciurile jucate au brigada completă**,
   deci istoricul pornește din iulie 2026 și se completează prin rulări periodice.
2. **Delegările viitoare** apar cu câteva zile înainte (vineri apar cele pentru weekend).
3. **Nu există ID de arbitru.** Câmpuri: `delegateLastName`, `delegateFirstName`, `townCJA`, `town`,
   `countyid` (cod SIRUTA al județului de domiciliu), `delegateType`, `ord`. Identitatea se face după
   nume normalizat + CJA. „Delegat de joc” nu are CJA, deci folosim județul.
4. **Roluri**: Arbitru, Arbitru asistent 1/2, Arbitru rezerva, Observator arbitri, Delegat de joc, Arbitru VAR, Arbitru AVAR.
5. **Acoperire în sezonul curent**: 166 de competiții, 480 de serii. Din FRF/LPF intră SuperLiga, Liga 2, Liga 3,
   feminin, Cupa, juniori, iar din ~27 de AJF-uri ligile 4/5 și campionatele județene de juniori
   (cel mai multe la Sibiu, Cluj, Hunedoara și Bihor). Delegări confirmate până acum pentru SuperLiga și Liga 2.
   Ligile județene se verifică la prima colectare completă.
6. **Bonus**: `GetMatches` întoarce și golurile, cartonașele galbene/roșii și schimbările, deci putem
   calcula media de cartonașe per arbitru.
7. Un meci are: echipe (cu id), scor, status (1 = programat, 3 = terminat), stadion cu localitate și județ.
8. **Limită de trafic**: după ~300-400 de cereri la rând (~27/min), serverul refuză temporar conexiunile.
   Colectorul merge acum cu 2 s între cereri, reîncearcă după 30 s → 5 min și poate relua o rulare oprită.
9. **Delegări confirmate** (după 294/480 serii): SuperLiga, Liga 2, Liga 3, Cupa României, campionatele naționale
   de juniori, feminin, și ligile/juniorii județeni din AJF Cluj, Sibiu, Hunedoara, Prahova, Alba, Bihor.

---

## 2. Arhitectură propusă (simplă, de pornire)

```
 [Colector Python]  ->  [Arhivă JSON brută]  ->  [Normalizare]  ->  [SQLite]  ->  [Statistici + site]
   rulat zilnic         (provenință, diff-uri)                     un singur fișier   static / Datasette
```

- **Python 3.12** (e deja instalat), `httpx` pentru apeluri, `sqlite3` pentru stocare.
- **Arhivă brută**: fiecare răspuns salvat cu dată/oră, ca să putem dovedi ce era publicat și când
  (util pentru transparență: delegări schimbate în ultimul moment).
- **SQLite** la început; trecem la Postgres doar dacă e nevoie.
- **Programare**: Windows Task Scheduler local sau GitHub Actions (cron) mai târziu.

### Model de date

```
counties(id, name)
seasons(id, name)
competitions(id, name, organization_id, county_id?)
stages(id, competition_id, season_id, name)
series(id, stage_id, name)
tour_rounds(id, series_id, name, order)
clubs(id, name, county_id?)
matches(id, tour_round_id, home_club_id, away_club_id, start_date, cancelled, score?)
officials(id, last_name, first_name, town, town_cja, county_id, identity_key)
delegations(match_id, official_id, role, first_seen_at, last_seen_at, removed_at?)
snapshots(id, fetched_at, endpoint, params, sha256, path_to_raw_json)
```

`first_seen_at` / `removed_at` pe delegări ne arată **modificările de delegare** în timp.

---

## 3. Ce va putea vedea utilizatorul (MVP)

1. **Delegările săptămânii pe județ**: alegi județul, apar toate meciurile din weekend cu brigada completă.
2. **Profil arbitru**: toate meciurile, pe rol, competiție, sezon; cluburile arbitrate cel mai des.
3. **Statistici județ**: câți arbitri activi, câte meciuri per arbitru, distribuția pe roluri.
4. **Clasamente**: cei mai folosiți arbitri, perechi arbitru–club repetate frecvent (indicator de transparență),
   arbitri delegați în afara județului propriu.
5. **Istoric modificări**: delegări schimbate după publicare.

---

## 4. Etape de lucru

| # | Etapă | Rezultat |
|---|---|---|
| 0 | ✅ Acces la date confirmat | mostre în `samples/` |
| 1 | ✅ Colector (scris, testat offline pe mostre) | `collector/crawl.py` + arhivă `data/raw/` |
| 2 | ✅ Normalizare SQLite + identificare arbitri + urmărire modificări | `collector/db.py`, `data/referees.db` |
| 3 | ✅ Prima colectare completă a sezonului curent | 6.640 meciuri cu delegări, 21.665 delegări, 1.631 oficiali |
| 4b | ✅ Site static (fără server): delegări pe județ/săptămână, listă și profil arbitri, statistici | `site/`, `collector/export.py` |
| 4c | ✅ Interfață v2 după analiza UX: filtru pe ligă peste tot (Liga 1/2/3, Cupă, Seniori, Juniori, Feminin, AJF), căutare globală, pagini de echipă, tabel rol × ligă în profil, navigare pe zile, revenire la poziție la „Înapoi” | `site/app.js` |
| 4d | ✅ Redesign UX ([REDESIGN.md](REDESIGN.md)): Acasă, „Județul meu” și „Acesta sunt eu”, perioade rapide, pagină de meci, flux de modificări, pagină de județ, statistici pe file cu hartă, export calendar, aplicație instalabilă (PWA) | `site/`, `collector/export.py` |
| 4 | Explorare rapidă cu **Datasette** peste SQLite | interfață web instant, fără cod de frontend |
| 5 | Site public static (GitHub Pages) cu paginile MVP | delegări pe județ, profiluri, statistici |
| 6 | Rulare automată zilnică + detectare modificări | istoric de schimbări |

---

## 5. Acces la date

- Token-ul se obține **automat** (`collector/auth.py`), exact cum face site-ul: `POST /Auth/GetToken` cu contul
  de aplicație public din codul JS al paginii (găsit automat și salvat în `data/auth_cache.json`, ignorat de git).
  Token-ul trăiește ~1 zi; colectorul îl refolosește cât e valid și cere altul la expirare sau la un 401.
  Opțional, în `.env`: `HLF_API_USER` / `HLF_API_PASSWORD` sau un `HLF_ACCESS_TOKEN` copiat manual.
- Pe termen lung: **acces oficial** cerut la FRF / Hai la fotbal (API sau export de date). Recomandat
  înainte de a publica un site.

## 6. Comenzi

```
python collector/check_token.py        # obține/verifică token-ul automat (--new: cere oricum unul nou)
python collector/crawl.py              # rulare zilnică, incrementală: doar seriile în care s-a putut schimba
                                       # ceva (meciuri în următoarele 3 zile, meciuri jucate de la ultima
                                       # descărcare, serii noi); ~20-220 apeluri/zi în loc de 480
python collector/crawl.py --dry-run    # arată ce ar descărca și de ce, fără să descarce meciurile
python collector/crawl.py --full       # tot sezonul curent (~480 apeluri, ~25 min), de ex. o verificare lunară;
                                       # dacă se oprește, o rulezi din nou și continuă de unde a rămas
python collector/stats.py              # statistici rapide din data/referees.db
python collector/load.py data/raw/*    # reconstruiește baza din arhiva brută, fără rețea
python collector/export.py             # regenerează site/data.js (crawl.py îl rulează automat la final)
```

Cum alege rularea incrementală: tabela `series_sync` ține ora ultimei descărcări a fiecărei serii. O serie se cere
din nou doar dacă are meciuri în următoarele `--ahead` zile (implicit 3; delegările apar de obicei cu 1-2 zile
înainte) sau meciuri jucate după ultima ei descărcare, o singură dată, la `--settle` zile după meci (implicit 2),
când scorul, cartonașele și brigada finală sunt completate. Meciurile deja încheiate și descărcate după aceea nu se
mai cer.

Site-ul: deschide `site/index.html` în browser (merge direct din fișier). Pentru publicare e suficient
să urci folderul `site/` pe orice hosting static (de ex. GitHub Pages). Instalarea pe telefon și funcționarea fără
semnal (`sw.js`, `manifest.webmanifest`) merg doar servit prin http(s), nu deschis din fișier.

## 7. Note legale / etice
- Numele arbitrilor sunt date personale (GDPR), dar sunt publicate oficial de FRF în calitate profesională.
  Publicăm doar ce publică deja sursa, citând sursa.
- Apeluri rare și politicoase (cache, pauze între cereri, rulare o dată pe zi).
- Contul de API din frontend este al aplicației Hai la fotbal; pentru un serviciu public pe termen lung,
  accesul oficial (secțiunea 5) este varianta corectă.
