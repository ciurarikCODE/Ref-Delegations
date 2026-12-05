# Referee Transparency: UX/UI redesign proposal

> **Status:** proposal (December 2026). Applies to the static front-end in `site/`; the collector and the data contract stay as they are, except for two small additions to the export (§14).
> **Language:** this document is in English. Every label in the wireframes is the Romanian UI copy being proposed.
> **Data basis:** the `site/data.js` export of 14 Nov 2026, with 7,349 matches, 23,682 delegations, 1,668 officials, 92 competitions, 522 clubs, 42 counties and 16 detected removals.
> Official names in the wireframes are fictional. Counts on the Statistics screens and the totals come from the real data. All other numbers are made up for illustration.

## Deliverables index

| # | Deliverable | Section |
|---|---|---|
| 1 | Complete UX redesign proposal | [§1](#1-the-proposal-in-one-page), [§2](#2-design-principles), [§3](#3-users-and-their-top-tasks) |
| 2 | Full information architecture | [§4](#4-information-architecture) |
| 3 | Desktop wireframes | [§6](#6-page-specifications), D1–D5 |
| 4 | Mobile wireframes | [§6](#6-page-specifications), M1–M6 |
| 5 | Component hierarchy | [§7](#7-component-hierarchy) |
| 6 | Dashboard layout | [§6.1](#61-acasă-dashboard) |
| 7 | Delegations page layout | [§6.2](#62-delegări) |
| 8 | Official profile layout | [§6.6](#66-profil-oficial) |
| 9 | Team page layout | [§6.7](#67-echipe--echipă) |
| 10 | Statistics page layout | [§6.9](#69-statistici) |
| 11 | Design system recommendations | [§8](#8-design-system) |
| 12 | React component structure | [§9](#9-react-architecture) |
| 13 | Responsive behavior | [§10](#10-responsive-behavior) |
| 14 | User journeys for referees | [§11](#11-user-journeys) |
| 15 | UI improvements prioritized by impact | [§13](#13-improvements-prioritized-by-impact) |

---

## 1. The proposal in one page

**Problem.** Today's site is a well-built data browser. It has four tabs, strong filters, and accurate tables. The catch is that users have to turn every question into filters themselves: league chips, then a county select, then "what does the county mean", then the week, then the day. On a Friday evening a referee wants one answer: *"Sunt delegat în weekend? Cu cine? Unde?"* ("Am I delegated this weekend? With whom? Where?"). Getting it takes about five interactions today. Even then, the answer sits inside a list of every match.

**Direction.** Move the site from *filters first* to *answers first*.

| # | Decision | Why |
|---|---|---|
| 1 | Add a new **Acasă** home page with a large search box, date shortcuts, a "my county" snapshot, upcoming delegations and the latest changes | Every top task can start here and finish in at most one click |
| 2 | **Personalization without accounts.** "Județul meu" and "Acesta sunt eu" are stored in `localStorage` | A referee sees their own next delegation as soon as the site opens (0 clicks) |
| 3 | **Delegări gets one sticky bar** with county, date preset and a day strip. Everything else moves to a "Filtre" sheet | The three controls used every week stay visible, and rarely used ones stop taking up space |
| 4 | **Every number is a filter and every name is a link** | No dead ends. Drilling down always takes one tap |
| 5 | **Each match gets its own page and URL** (`#/meci/:id`) | Crews get passed around in WhatsApp groups, so one link should answer "who is on the crew?" |
| 6 | **Changes become a first-class feed** (added, removed, replaced) | FRF doesn't show this. It is what makes the platform unique |
| 7 | **The official profile is rebuilt** around the next delegation, crew analysis and team analysis | This is the page referees will check, both for themselves and for colleagues |
| 8 | **Mobile:** bottom navigation, sticky filters, compact crew cards, 44 px touch targets | Most visits happen on a phone, held in one hand |
| 9 | **Move to React + Vite + TypeScript.** The site stays static, keeps hash routes and builds to a single file | Components get reused across 10 page types, and both "open `index.html`" and GitHub Pages keep working |

**What stays.** The current app already does these well, so the redesign must not make them worse:

- Hash URLs that encode the filters, so any view can be shared. Old routes keep working as aliases.
- Accessibility: focus moves to the `h1` after navigation, summaries use `aria-live`, the search is a combobox with a `/` shortcut, there is a skip link, and Back restores the scroll position.
- Honest caveats:
  - AJF coverage is partial.
  - A `0–0` in a county league often means the score was never recorded.
  - Seeing the same referee with the same club often is not evidence of wrongdoing.
- Dark mode.
- All text is rendered as text, never as HTML. This is an XSS-safe pattern and React keeps it by default.

**How this relates to the attached mockup.** The proposal follows its structure: a dashboard, the Delegations filter bar, a profile with KPI cards, a statistics page with a role donut, and mobile variants. It differs in six places:

- Bottom navigation instead of a hamburger menu, for one-handed use.
- A personal "Eu" card.
- The duplicate "Delegări = Meciuri" KPI is removed (see §14).
- A changes feed.
- County plate codes (VS, BC, …) in the crew lists.
- A dedicated match page.

---

## 2. Design principles

1. **Answer first, then details.** Every page opens with the answer, such as the next delegation, this week's count or the top official. The supporting list comes after.
2. **Three-click budget.** Each of the eight key questions is checked against it in §12. Typing in search does not count as a click.
3. **Remember the context.** County, league, "me" and view mode carry across pages. The URL holds them so they can be shared, and `localStorage` holds the defaults.
4. **Every name is a door.** Official, team, competition, county and match are always links.
5. **Numbers are filters.** Tapping a KPI filters the list underneath it.
6. **Neutral language.** Show frequencies, never suspicions, and keep the existing disclaimers. There are no composite "scores" for people.
7. **Mobile first, thumb first.** Primary actions sit in the bottom half of the screen. Nothing important is only reachable by hover.
8. **Never hide filters behind ambiguity.** Active filters are always shown as removable chips.

---

## 3. Users and their top tasks

| User | Typical moment | Top tasks | Best entry point |
|---|---|---|---|
| Referee or assistant | Thursday–Friday evening, on a phone | Am I delegated? With whom? Where and when? | Acasă → "Eu" card |
| Observer or match delegate | Before the weekend | Which matches do I cover? Who is the crew? | Acasă → "Eu" card → Meci |
| CJA staff | Monday and Thursday, on desktop | All delegations of county officials, changes, workload balance | Acasă → "Județul meu" → Delegări / Județ |
| AJF staff | Weekly | Crews for county-league matches; did every match get a crew? | Delegări (county = "Meciuri în județ") |
| Journalist | Big matches, incidents | Who referees X–Y? A referee's history with a club? Late changes? | Search → Meci / Echipă / Profil |
| Supporter | Matchday | Who referees my team next? | Search → Echipă → "Următorul meci" |

---

## 4. Information architecture

```mermaid
flowchart TD
  H["Acasă  #/"] --> D["Delegări  #/delegari"]
  H --> O["Oficiali  #/oficiali"]
  H --> E["Echipe  #/echipe"]
  H --> S["Statistici  #/statistici"]
  H --> CH["Modificări  #/delegari/modificari"]
  H --> J["Județ  #/judet/:slug"]
  D --> CH
  D --> M["Meci  #/meci/:id"]
  O --> P["Profil oficial  #/arbitru/:slug"]
  E --> T["Echipă  #/echipa/:slug"]
  S --> SJ["Județe"]
  S --> SC["Competiții"]
  S --> SL["Clasament"]
  S --> SR["Roluri"]
  SJ --> J
  SC --> D
  SL --> P
  M --> P
  M --> T
  P --> M
  T --> M
  T --> P
  J --> P
  J --> D
  CH --> M
```

**Primary navigation** (always visible): **Acasă · Delegări · Oficiali · Echipe · Statistici**.
**Secondary destinations**, reached only through links:

- **Meci**
- **Modificări**
- **Județ** (a county hub)
- **Competiție.** This is a filtered Delegări view rather than its own page, to keep the number of page types down.

### URL map

| Route | Page | Query parameters | Compatibility |
|---|---|---|---|
| `#/` | Acasă | — | new (today `#/` opens Delegări) |
| `#/delegari` | Delegări | `judet`, `mod=oficiali\|loc`, `lig`, `comp`, `p=azi\|maine\|weekend\|sapt\|sapt1\|luna`, `de`, `pana`, `zi`, `vedere=carduri\|lista\|cronologic`, `modif=1` | same route; old `sapt` / `zi` still accepted |
| `#/delegari/modificari` | Modificări | `judet`, `lig`, `tip=adaugat\|retras\|inlocuit` | replaces the "Modificări" section in Statistici |
| `#/meci/:id` | Meci | — | new (today a match is only an expandable row) |
| `#/oficiali` | Oficiali | `q`, `judet`, `rol`, `lig`, `sort`, `dir` | same; `#/arbitri` kept as alias |
| `#/arbitru/:slug` | Profil oficial | `tab=meciuri\|statistici\|brigada\|echipe`, `lig`, `rol` | same; old `tab=competitii` → `statistici`, `tab=cluburi` → `echipe` |
| `#/echipe` | Echipe (index) | `q`, `lig`, `judet` | new |
| `#/echipa/:slug` | Echipă | `lig`, `tab=meciuri\|oficiali\|brigazi` | same |
| `#/judet/:slug` | Județ | `lig` | new |
| `#/statistici/:tab` | Statistici | `lig`, `rol`, `judet`, `comp`, `sort` | `#/statistici` → `#/statistici/judete` |

**State rules.**

- The URL is the source of truth for filters, so every view can be shared.
- `localStorage` only fills in defaults when the URL has none: county, view mode, "me".
- Changing a filter calls `replaceState` and does not add a history entry. Moving to another page calls `pushState`. The current app already works this way.

---

## 5. Global shell

### 5.1 Desktop header (sticky, 64 px)

- Logo mark plus "Referee Transparency" on the left, the five primary tabs, and a search field on the right (min 320 px) with a `/` hint.
- The active tab gets a 3 px underline in `--c-blue-600` and `aria-current="page"`.
- The header carries the remembered filters (league, county) in its links, just as the current `updateTabs()` does.

### 5.2 Mobile shell

- **Header (56 px).** It shows the logo mark, the page title and a search icon. The header hides when the user scrolls down and comes back when they scroll up, which leaves room for the sticky filters.
- **Bottom navigation (64 px plus the safe-area inset).** It holds five items, each an icon with an 11 px label. It is always visible and sits in the thumb zone. The current page is shown with a filled icon and a navy label.
- **Search overlay.** It opens full screen with the keyboard already up. Results are 56 px rows. The empty state shows recent searches plus the "Eu" and "Județul meu" shortcuts.

### 5.3 Global search

```text
[ vaslui|                                                       ]  Esc
ECHIPE
  CSM Vaslui                         L3 · următorul meci Sâm 14 nov
  CSM Vaslui U19                     Juniori · 9 meciuri
JUDEȚE
  Vaslui                             17 oficiali · 8 meciuri săptămâna aceasta
OFICIALI
  (niciun nume care să conțină „vaslui”)
COMPETIȚII
  Liga 3 · Seria 1                   Liga 3
```

- Results come in four groups: **Oficiali, Echipe, Județe, Competiții**. Județe is new. Each result shows **one key fact**, so many questions are answered before any click: a match count, the next delegation, or this week's activity.
- Search ignores diacritics (this already exists), ranks prefix matches first, then word starts, then substrings, and puts more active entities first.
- Enter opens the first result, `/` focuses the field, and Esc clears it.
- P2: typing two team names (`fcsb cfr`) also returns the matching **Meci** results.

---

## 6. Page specifications

### 6.1 Acasă (Dashboard)

**Purpose.** Get the user to any answer in at most one click. When the user is personalized, the most common answer is on screen before any click.

**D1 – Desktop**

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ TopBar (sticky): RT · Acasă Delegări Oficiali Echipe Statistici · [Caută /]  │
├──────────────────────────────────────────────────────────────────────────────┤
│ HERO (navy)                                                                  │
│ Delegările și activitatea oficialilor din fotbalul românesc                  │
│ [ Caută arbitru, echipă, competiție sau județ        ]   Județul meu [▾]     │
│ (Azi 3) (Mâine 4) (Weekend 8) (Săptămâna curentă 8) (Modificări 1)           │
├──────────────────────────────────────────────────────────────────────────────┤
│ EU (dacă e fixat): Popescu A. · Sâm 14 nov, 11:00 · Asistent 1 · CSM Vaslui ›│
├───────────────────┬───────────────────┬──────────────────┬───────────────────┤
│ 7.349 meciuri     │ 23.682 delegări   │ 1.668 oficiali   │ 92 competiții     │
├───────────────────┴───────────────────┴──────┬───────────┴───────────────────┤
│ JUDEȚUL MEU · Vaslui · 9–15 nov              │ ULTIMELE MODIFICĂRI           │
│ 8 meciuri · 31 delegări · 14 oficiali        │ [Înlocuit] Asistent 2         │
│ [Delegări Vaslui ›]  [Județ Vaslui ›]        │   Dobre C. → Stan V.          │
├──────────────────────────────────────────────┤   L3 CSM Vaslui – FC Bârlad   │
│ DELEGĂRI · URMĂTOARELE 3 ZILE CU MECIURI     │ [Retras] Observator           │
│ VINERI 13 NOV                                │   L2 Gloria Buzău – Mioveni   │
│ 20:30 L1 FCSB – CFR Cluj                   › │ [Toate modificările ›]        │
│       Arb Marin P. · A1 … · A2 … · Rez …     ├───────────────────────────────┤
│ SÂMBĂTĂ 14 NOV                               │ CEI MAI ACTIVI · VASLUI       │
│ 11:00 L2 Gloria Buzău – CS Mioveni         › │ 1. Georgescu Dan       14     │
│ [Toate delegările ›]                         │ 2. Popescu Andrei      12     │
└──────────────────────────────────────────────┴───────────────────────────────┘
```

**M1 – Mobile**

```text
┌────────────────────────────────────┐
│ RT Referee Transparency    [Caută] │
├────────────────────────────────────┤
│ Delegările și activitatea          │
│ oficialilor din fotbalul românesc  │
│ [ Caută arbitru, echipă, județ… ]  │
│ Județul meu: [Vaslui           ▾]  │
│ (Azi 3) (Mâine 4) (Weekend 8) (…)  │
├────────────────────────────────────┤
│ EU · Următoarea delegare           │
│ Sâm 14 nov · 11:00 · Asistent 1    │
│ L3 CSM Vaslui – FC Bârlad        › │
├────────────────────────────────────┤
│ VASLUI · SĂPTĂMÂNA ACEASTA         │
│ 8 meciuri  31 deleg.  14 oficiali  │
│ 1 modificare                     › │
├────────────────────────────────────┤
│ DELEGĂRI · URMĂTOARELE ZILE        │
│ VINERI 13 NOV                      │
│ 20:30 L1 FCSB – CFR Cluj         › │
│       Arb Marin P. · A1 Rusu B.    │
│ SÂMBĂTĂ 14 NOV                     │
│ 11:00 L2 Gloria Buzău – Mioveni  › │
├────────────────────────────────────┤
│ MODIFICĂRI RECENTE               › │
│ [Înlocuit] A2 · CSM Vaslui–Bârlad  │
├────────────────────────────────────┤
│ Acasă  Deleg.  Ofic.  Echipe  Stat.│
└────────────────────────────────────┘
```

**Blocks**

| Block | Content | Rule | Tap → |
|---|---|---|---|
| Hero search | Large field (56 px) | Same engine as the global search | Result page |
| Date shortcuts | Azi · Mâine · Weekend · Săptămâna curentă · Modificări, each with a count | Counts follow "Județul meu" when it is set, otherwise they are national. Chips with 0 are disabled | Delegări with the preset applied |
| "Eu" card | Next delegation (date, time, role, match, venue, crew), plus this season's count | Shown only when a profile is pinned. Otherwise a one-line prompt appears ("Ești arbitru? Fixează-ți profilul"); dismissing it is remembered | Meci / Profil |
| KPI row | Meciuri · Delegări · Oficiali · Competiții, plus "actualizat 14 nov, 13:16" | Current season. If the data is more than 48 h old, a subtle "date vechi" warning appears | Statistici |
| Județul meu | This week's meciuri, delegări, oficiali and modificări | The same numbers as Delegări filtered by county = officials from the county, current week | Delegări / Județ |
| Upcoming delegations | Timeline grouped by day: the next 3 days that have matches, at most 8 rows | Matches with a county official come first, then by league order (L1 → AJF), then by time | Meci |
| Latest changes | The 5 most recent change events | From the changes feed (§6.3) | Modificări / Meci |
| Most active · county | Top 5 officials of the CJA this season | Sorted by delegations | Profil |

### 6.2 Delegări

**Purpose.** This is the most-used page, so it has to be fast. Its main question is "who refs what, when, where" for a chosen county and period.

**D2 – Desktop (card view)**

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Delegări                                      [Carduri] [Listă] [Cronologic] │
├──────────────────────────────────────────────────────────────────────────────┤
│ STICKY  [Județ: Vaslui ▾] (Oficiali din | Meciuri în) [Competiție ▾] [Filtre]│
│         (Azi) (Mâine) (Weekend) [Săpt. curentă] (Săpt. viitoare) (Lună) (…)  │
│         ‹ 9–15 noiembrie 2026 ›                                              │
│         Lu9 – | Ma10 – | Mi11 – | Jo12 – | Vi13 3 | [Sâ14 4] | Du15 1        │
├───────────────────┬───────────────────┬──────────────────┬───────────────────┤
│ 8 meciuri         │ 31 delegări       │ 14 oficiali      │ 1 modificare ›    │
├───────────────────┴───────────────────┴──────────────────┴───────────────────┤
│ Filtre active: [Oficiali din Vaslui ×] [Săptămâna curentă ×]   Resetează     │
├──────────────────────────────────────────────────────────────────────────────┤
│ SÂMBĂTĂ, 14 NOIEMBRIE · 4 meciuri                                            │
│ ▾ L3 Liga 3 · 2 meciuri                                                      │
│ ┌───────────────────────────────────┐  ┌───────────────────────────────────┐ │
│ │ L3  Liga 3 · Seria 1        11:00 │  │ L3  Liga 3 · Seria 1        14:00 │ │
│ │ CSM Vaslui                      – │  │ Știința Miroslava               – │ │
│ │ FC Bârlad                       – │  │ CSM Pașcani                     – │ │
│ │ Stadionul Municipal, Vaslui       │  │ Stadion Comunal, Miroslava        │ │
│ ├───────────────────────────────────┤  ├───────────────────────────────────┤ │
│ │ Arb   Georgescu Dan            VS │  │ Arb   Rusu Bogdan              IS │ │
│ │ A1    Popescu Andrei           VS │  │ A1    Lazăr Ovidiu             IS │ │
│ │ A2    Stan Vlad                BC │  │ A2    Cojocaru Dan             VS │ │
│ │ Obs   Ionescu Mihai            IS │  │ Obs   Matei Emil               BC │ │
│ │ Del   Dima Radu                VS │  │ Del   Pavel Sorin              IS │ │
│ │ [Modificată] A2 înlocuit 12 nov   │  │                                   │ │
│ └───────────────────────────────────┘  └───────────────────────────────────┘ │
│ ▸ Juniori & tineret · 2 meciuri (restrâns)                                   │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Alternative views.** The user switches with `vedere=`, and the choice is remembered per device.

*Compact list.* The default on phones when a day has more than 15 matches. Rows expand in place to show the full crew.

```text
SÂMBĂTĂ, 14 NOIEMBRIE
11:00  L3   CSM Vaslui – FC Bârlad                 –    Arb Georgescu D. (VS)   [Modif.]  ›
14:00  L3   Știința Miroslava – CSM Pașcani        –    Arb Rusu B. (IS)                  ›
15:00  JUN  FC Bârlad U17 – CSM Vaslui U17         –    Arb Nistor I. (VS)                ›
```

*Timeline.* Grouped by kick-off slot. It shows load per time slot, which helps CJA planning, and makes double bookings easy to spot.

```text
SÂMBĂTĂ, 14 NOIEMBRIE
11:00 ──┬── L3   CSM Vaslui – FC Bârlad              Arb Georgescu D. · A1 Popescu A. · A2 Stan V.
        └── JUN  FC Bârlad U17 – CSM Vaslui U17      Arb Nistor I. · A1 … · A2 …
14:00 ───── L3   Știința Miroslava – CSM Pașcani     Arb Rusu B. · A1 Lazăr O. · A2 Cojocaru D.
```

**M2 – Mobile**

```text
┌────────────────────────────────────┐
│ Delegări                   [Caută] │
├────────────────────────────────────┤
│ [Vaslui ▾] [Săptămâna ▾] [Filtre]  │
│ Vi 13   [Sâ 14]   Du 15   Lu 16  › │
│  3        4        1       –       │
├────────────────────────────────────┤
│ 4 meciuri · 15 delegări · 1 modif. │
│ SÂMBĂTĂ 14 NOV · LIGA 3            │
│ ┌────────────────────────────────┐ │
│ │ 11:00 L3 Seria 1    Programat  │ │
│ │ CSM Vaslui                   – │ │
│ │ FC Bârlad                    – │ │
│ │ Arb  Georgescu Dan         VS  │ │
│ │ A1   Popescu Andrei        VS  │ │
│ │ A2   Stan Vlad             BC  │ │
│ │ +2 Obs, Del           [Meci ›] │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ 14:00 L3 Seria 1    Programat  │ │
│ │ …                              │ │
├────────────────────────────────────┤
│ Acasă  Deleg.  Ofic.  Echipe  Stat.│
└────────────────────────────────────┘
```

**M3 – Mobile filter sheet** (bottom sheet, opened from `[Filtre]`)

```text
┌────────────────────────────────────┐
│ (conținutul paginii, estompat)     │
├────────────────────────────────────┤
│               ────                 │
│ Filtre                   Resetează │
│ Județ                              │
│ [Vaslui                         ▾] │
│ (•) Oficiali din Vaslui            │
│ ( ) Meciuri jucate în Vaslui       │
│ Competiție                         │
│ (Toate) (L1) (L2) (L3) (Cupă) (AJF)│
│ [Toate competițiile             ▾] │
│ Perioadă                           │
│ (Azi) (Mâine) (Weekend) (Săpt.)    │
│ (Săpt. viitoare) (Lună) (Interval) │
│ [ ] Doar delegări modificate (16)  │
│ [        Arată 12 meciuri        ] │
└────────────────────────────────────┘
```

**Filter behavior**

| Control | Behavior |
|---|---|
| Județ | Searchable select (42 counties). Next to it is a two-option toggle: **Oficiali din** (default, the referee's view) or **Meciuri în** (the AJF view). The default comes from "Județul meu" |
| Perioadă presets | **Azi · Mâine · Weekend** (Fri–Sun) **· Săptămâna curentă · Săptămâna viitoare · Luna · Interval…** (two native date inputs). A preset sets `de`/`pana`. The day strip then narrows to a single day (`zi`) |
| Day strip | One chip per day of the selected range, with its match count. Days with 0 are disabled. On a phone it scrolls horizontally and snaps, and today is underlined. For "Luna", it becomes a scrollable list of dates |
| Competiție | League chips (Național, Seniori, L1, L2, L3, Cupă, Juniori, Feminin, AJF, Toate) plus a select for a specific competition. The presets are the existing `PRESETS` |
| Doar modificate | Checkbox, showing the total count |
| Summary cards | Meciuri · Delegări · Oficiali · Modificări. Tapping **Modificări** turns on "Doar modificate" |
| Active filter chips | Each chip can be removed on its own, plus "Resetează" |
| Default state | Current week, nearest day with matches (the current `defaultDay()` logic), county from preferences, view chosen by device |
| Empty state | "Nicio delegare publicată încă. Delegările apar de obicei cu 1–2 zile înainte." It shows the last update time and offers a **Mergi la cea mai apropiată zi cu meciuri** button |

**Match card anatomy**

1. Header: competition badge, competition and series name, kick-off time on the right (tabular numbers), status pill (Programat / Terminat / Anulat).
2. Teams on two lines with the score on the right. Both team names are links.
3. Venue: stadium and town (muted, 13 px).
4. Crew: role abbreviation, name (a link) and county plate code. Officials who match the county filter get a navy left border and a tinted background. On phones only Arb, A1 and A2 are shown, followed by "+N".
5. Change strip, only when the crew was modified: an amber left border with "[Modificată] A2 înlocuit 12 nov". It links to the match page history.

### 6.3 Modificări (changes feed)

**Purpose.** This is the platform's unique value. It answers *"what changed after the first publication?"*

```text
JOI, 12 NOIEMBRIE 2026 · detectat la actualizarea de 06:10
[Înlocuit]  Asistent 2   Dobre Cristian → Stan Vlad
            L3 · CSM Vaslui – FC Bârlad · Sâm 14 nov, 11:00                 [Meci ›]
[Retras]    Observator   Lungu Sorin · fără înlocuitor publicat
            L2 · Gloria Buzău – CS Mioveni · Sâm 14 nov, 11:00             [Meci ›]
[Adăugat]   Delegat      Nistor Ilie · adăugat după publicarea brigăzii
            L3 · Știința Miroslava – CSM Pașcani · Sâm 14 nov, 14:00       [Meci ›]
```

- There are three event types:
  - **Retras**: someone was removed from the crew. The export already includes this as `removed`.
  - **Adăugat ulterior**: someone was added after the crew was first seen. This needs `first_seen` for active delegations (§14).
  - **Înlocuit**: a removal and an addition for the same match and role, detected in the same crawl.
- Filters: Județ, Ligă, Tip. The feed is grouped by detection date, newest first.
- Fixed caveat line: *"Detectăm modificările doar între două actualizări (zilnic). O schimbare făcută și anulată între ele nu apare."* ("Changes are only detected between two daily updates. A change made and undone between them won't show up.")

### 6.4 Meci (match page, new)

**Purpose.** Show the whole crew in one link that is easy to share.

**M5 – Mobile** (on desktop the same content uses two columns: crew and history on the left, context on the right)

```text
┌────────────────────────────────────┐
│ ‹ Înapoi              [Distribuie] │
├────────────────────────────────────┤
│ L3 Liga 3 · Seria 1 · Etapa 12     │
│ Sâmbătă, 14 noiembrie · 11:00      │
│                                    │
│   CSM Vaslui      vs     FC Bârlad │
│ Stadionul Municipal, Vaslui        │
├────────────────────────────────────┤
│ BRIGADA                            │
│ Arbitru     Georgescu Dan       VS │
│ Asistent 1  Popescu Andrei      VS │
│ Asistent 2  Stan Vlad           BC │
│ Observator  Ionescu Mihai       IS │
│ Delegat     Dima Radu           VS │
├────────────────────────────────────┤
│ ISTORIC BRIGADĂ                    │
│ 10 nov  Publicată                  │
│ 12 nov  [Înlocuit] Asistent 2      │
│         Dobre C. → Stan V.         │
├────────────────────────────────────┤
│ CONTEXT                            │
│ Georgescu D. a mai condus 1 meci   │
│ al CSM Vaslui în acest sezon     › │
├────────────────────────────────────┤
│ Acasă  Deleg.  Ofic.  Echipe  Stat.│
└────────────────────────────────────┘
```

- **Distribuie** uses the Web Share API on mobile and "Copiază linkul" on desktop. The shared text is plain: "CSM Vaslui – FC Bârlad, Sâm 14 nov 11:00 · Arbitru: … · Asistenți: …".
- **Context** is derived from existing data only: how often the central referee has worked each team's matches this season, and, if recorded, the yellow and red cards.
- Score and cards are shown only when the status is Terminat. The existing "0–0 in AJF = not recorded" rule still applies.

### 6.5 Oficiali (directory)

**Purpose.** Find a person quickly and see how active they are.

- Opens with a large search field and the `Județ (CJA)` and `Rol` filters, plus league chips.
- **Default sort:** delegations this season, descending. Alternatives: name, last delegation.
- **Row** (one design for every screen size): name · CJA code · total · a mini stacked bar by role group · last delegation · a "Delegat: Sâm 14" pill when a future delegation exists.
- **Desktop only:** an optional "Coloane: Pe ligă / Pe rol" table mode for power users. The current table is kept here.
- "Arată încă 150" pagination, as today. Virtualization is not needed for 1,668 rows.

### 6.6 Profil oficial

**Purpose.** This is the referee's own page. It answers what comes next, how much they have done, and with whom.

**D3 – Desktop**

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ ‹ Înapoi   Oficiali › Vaslui                                                 │
├──────────────────────────────────────────────────────────────────────────────┤
│ (PA)  Popescu Andrei                     [Acesta sunt eu]  [Distribuie]      │
│       CJA Vaslui · Bârlad · Activ · ultima delegare 8 nov 2026   [Sezon ▾]   │
├──────────────────────────────────────────────────────────────────────────────┤
│ URMĂTOAREA DELEGARE  Sâm 14 nov, 11:00 · Asistent 1                          │
│ L3 CSM Vaslui – FC Bârlad · Stadionul Municipal, Vaslui                      │
│ Brigada: Arb Georgescu D. · A2 Stan V. · Obs Ionescu M.             [Meci ›] │
├─────────────┬────────────┬────────────┬────────────┬────────────┬────────────┤
│ 18 meciuri  │ 6 arbitru  │ 11 asistent│ 1 rezervă  │ 0 observat.│ 3 compet.  │
├─────────────┴────────────┴────────────┴────────────┴────────────┴────────────┤
│ [Meciuri]   Statistici   Brigadă   Echipe                                    │
├──────────────────────────────────────────────┬───────────────────────────────┤
│ URMEAZĂ · 1                                  │ ACTIVITATE PE LUNĂ            │
│ 14 nov  L3 CSM Vaslui – FC Bârlad       [A1] │ iul  ██ 2                     │
│ NOIEMBRIE 2026 · 2                           │ aug  ████ 4                   │
│ 08 nov  L3 Aerostar – CSM Adjud  2–1    [Arb]│ sep  ███ 3                    │
│ 01 nov  L3 CSM Vaslui – Focșani 1–0     [A2] │ oct  █████ 5                  │
│ OCTOMBRIE 2026 · 5                           │ nov  ███ 3                    │
│ 25 oct  L3 Focșani – Bacău      1–1     [A1] ├───────────────────────────────┤
│ …                                            │ LUCREAZĂ CEL MAI DES CU       │
│                                              │ Arb  Georgescu D.        5    │
│                                              │ Arb  Lungu S.            3    │
│                                              │ Obs  Ionescu M.          3    │
└──────────────────────────────────────────────┴───────────────────────────────┘
```

**M4 – Mobile**

```text
┌────────────────────────────────────┐
│ ‹ Oficiali            [Distribuie] │
├────────────────────────────────────┤
│ (PA) Popescu Andrei                │
│      CJA Vaslui · Activ            │
│      Ultima delegare: 8 nov 2026   │
│ [ Acesta sunt eu ]                 │
├────────────────────────────────────┤
│ URMĂTOAREA · Sâm 14 nov, 11:00     │
│ Asistent 1 · L3 CSM Vaslui – Bârlad│
│ Arb Georgescu D. · A2 Stan V.    › │
├────────────────────────────────────┤
│ ┌───────┐ ┌───────┐ ┌───────┐ ┌────│
│ │  18   │ │   6   │ │  11   │ │  1 │
│ │meciuri│ │arbitru│ │asist. │ │rez.│
│ └───────┘ └───────┘ └───────┘ └────│
├────────────────────────────────────┤
│ [Meciuri] Statistici Brigadă Echipe│
├────────────────────────────────────┤
│ URMEAZĂ                            │
│ 14 nov  L3 CSM Vaslui – Bârlad  A1 │
│ NOIEMBRIE 2026 · 2                 │
│ 08 nov  L3 Aerostar – Adjud 2–1 Arb│
│ 01 nov  L3 Vaslui – Focșani 1–0 A2 │
├────────────────────────────────────┤
│ Acasă  Deleg.  Ofic.  Echipe  Stat.│
└────────────────────────────────────┘
```

**Sections**

| Section | Content | Notes |
|---|---|---|
| Header | Initials avatar, name, CJA (links to the Județ page), town if different, status pill, last delegation date, season selector, **Acesta sunt eu** pin, share | **Activ** means a delegation in the last 30 days or one scheduled. The season selector stays hidden until a second season has delegations |
| Next delegation | Date, time, role, match, venue, the rest of the crew | Hidden when nothing is scheduled. Replaced by "Nicio delegare viitoare publicată" |
| KPI cards | Meciuri, Arbitru (central), Asistent, Rezervă, VAR/AVAR (only if more than 0), Observator, Delegat, Competiții | **Each card is a filter toggle** for the timeline. On desktop, zero values are dimmed; on mobile they are hidden. "Total delegations" and "Total matches" are merged into one card (see §14) |
| Tab **Meciuri** | Timeline: "Urmează" first, then grouped by month. Row: date · badge · match · score · role pill. Tap → Meci | Desktop sidebar: monthly bars and the top 3 crew partners |
| Tab **Statistici** | Activity per month (bars), per competition (bar list), per role (stacked bar), role × league matrix (desktop), yellow cards per match as central (only with at least 8 finished matches where cards are recorded) | Charts are SVG, and each has a table fallback |
| Tab **Brigadă** | **Crew analysis.** If the official was central: most frequent A1, A2, rezervă, observator, delegat. If assistant: most frequent central and partner assistant. If observer or delegate: the centrals they worked with most. Also the **most frequent full trio** (Arb + A1 + A2) | New value that FRF doesn't offer. Every name is a link |
| Tab **Echipe** | **Team analysis.** Teams officiated most often, with total · acasă · deplasare · ca central | Includes the existing disclaimer: frequency alone does not mean a problem |

### 6.7 Echipe / Echipă

**Echipe (index, new).** A search field, league chips and a county filter. The county is the stadium county of the team's home matches. Each row shows team · competition badges · matches with delegations · next match date.

**D4 – Echipă, desktop**

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ ‹ Înapoi   Echipe › Liga 3                                                   │
├──────────────────────────────────────────────────────────────────────────────┤
│ CSM Vaslui                                                    [L3] [Cupă]    │
│ Stadionul Municipal, Vaslui · 14 meciuri cu delegări                         │
├───────────────────┬───────────────────┬──────────────────┬───────────────────┤
│ 14 meciuri        │ 2 competiții      │ 37 oficiali      │ 9 arbitri centrali│
├───────────────────┴───────────────────┴──────┬───────────┴───────────────────┤
│ URMĂTORUL MECI                               │ OFICIALI FRECVENȚI            │
│ Sâm 14 nov, 11:00 · vs FC Bârlad (acasă)     │ [Central] Toate rolurile      │
│ Arb Georgescu D. · A1 Popescu A. · A2 Stan V.│ Oficial      Tot Acasă Depl.  │
├──────────────────────────────────────────────┤ Georgescu D.   2    1    1    │
│ MECIURI · URMEAZĂ                            │ Lungu S.       1    1    0    │
│ 14 nov  L3 vs FC Bârlad  –   Georgescu D.  › │ Ionescu M.     1    0    1    │
│ NOIEMBRIE 2026                               │ …                             │
│ 01 nov  L3 vs Focșani   1–0  Lungu S.      › ├───────────────────────────────┤
│ OCTOMBRIE 2026                               │ BRIGĂZI DISTINCTE · 12        │
│ 25 oct  L3 la Aerostar  0–0  Georgescu D.  › │ Georgescu · Popescu · Stan    │
│ …                                            │ Lungu · Dobre · Cojocaru      │
└──────────────────────────────────────────────┴───────────────────────────────┘
```

| Section | Content |
|---|---|
| Overview KPIs | Meciuri · Competiții · Oficiali diferiți · Arbitri centrali diferiți |
| Next match | Date, opponent, home or away, full crew |
| Match history | Timeline: "Urmează", then by month. Each row shows the central referee. Tap → Meci |
| Officials | Toggle **Central / Toate rolurile**. Columns Tot · Acasă · Deplasare. Sorted by Tot |
| Crews used | Distinct Arb + A1 + A2 trios with their frequency ("Official crews used") |

On mobile it is a single column. The tabs **Meciuri | Oficiali | Brigăzi** stay sticky under the header, and the next-match card sits above the tabs.

### 6.8 Județ (county hub, new)

This page is reached from the Acasă county card, the county ranking in Statistici, and the CJA link on a profile.

- **KPIs:** oficiali activi, delegări (season), meciuri jucate în județ, delegări/oficial.
- **Săptămâna aceasta:** a compact list of the county officials' delegations, one tap away from the full Delegări view.
- **Cei mai activi:** top 10, with role tabs (Central / Asistent / Observator / Delegat).
- **Modificări recente** involving county officials.
- **Unde arbitrează:** the share of delegations inside and outside the county, and the top competitions. This uses the stadium county versus the official's CJA.
- A coverage note appears whenever AJF leagues of this county are missing from the data.

### 6.9 Statistici

**Purpose.** Turn today's long stack of tables into four focused dashboards with one sticky filter bar.

**D5 – Desktop (tab Județe).** These numbers are real.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Statistici · Sezonul 2026-2027                                               │
│ [Județe]  Competiții  Clasament  Roluri                                      │
├──────────────────────────────────────────────────────────────────────────────┤
│ STICKY  [Ligă: Toate ▾]  [Rol: Toate ▾]  [Județ ▾]                           │
├───────────────────┬───────────────────┬──────────────────┬───────────────────┤
│ 42 județe         │ 1.668 oficiali    │ 23.682 delegări  │ 14,2 deleg./ofic. │
├───────────────────┴───────────────────┴──────┬───────────┴───────────────────┤
│ CLASAMENT JUDEȚE (sortabil)                  │ DELEGĂRI PE ROL               │
│ Județ        Ofic.  Deleg.  /ofic.  Meciuri  │ Central     ██████        31% │
│ Cluj           209   3.345    16,0    1.594  │ Asistent    ██████████    50% │
│ București      113   2.142    19,0      565  │ Observator  █              7% │
│ Sibiu          152   2.064    13,6      856  │ Rezervă     █              6% │
│ Hunedoara       66   1.554    23,5      753  │ Delegat     █              5% │
│ Alba           102   1.269    12,4      303  │ VAR/AVAR                   1% │
│ Prahova        138   1.188     8,6      344  │                               │
│ …                                            │ Total 23.682 delegări         │
│ Atenție: ligile AJF sunt acoperite parțial   │ [Rol × ligă ›]                │
└──────────────────────────────────────────────┴───────────────────────────────┘
```

**M6 – Mobile.** Tables become ranked lists, each with one bar.

```text
┌────────────────────────────────────┐
│ Statistici                 [Caută] │
├────────────────────────────────────┤
│ [Județe] Competiții Clasament Rol… │
│ [Ligă ▾] [Rol ▾] [Sortează ▾]      │
├────────────────────────────────────┤
│ Județ        Ofic.  Deleg. /ofic.  │
│ Cluj           209   3.345   16,0  │
│ ██████████████████████             │
│ București      113   2.142   19,0  │
│ ██████████████                     │
│ Sibiu          152   2.064   13,6  │
│ █████████████                      │
│ Acoperire AJF parțială. Detalii ›  │
├────────────────────────────────────┤
│ Acasă  Deleg.  Ofic.  Echipe  Stat.│
└────────────────────────────────────┘
```

| Tab | Content | Interaction |
|---|---|---|
| **Județe** | For each county: Oficiali · Delegări · Delegări/oficial · Meciuri jucate în județ. Bars on the sorted column | Sort by any column. Tap a county → Județ hub. Cluj tops the ranking mainly because AJF Cluj leagues are covered, so the coverage notice is always shown when AJF is included |
| **Competiții** | For each competition: Meciuri · Oficiali · Delegări/oficial (average appointments) · Arbitri centrali distincți · Modificări | Tap → Delegări filtered by that competition |
| **Clasament** | Top-3 podium cards, then ranks 4–50. Metric switch: **Meciuri / Ca central / Galbene pe meci** (minimum 8 matches). Below it, the referee–club pairs section with its disclaimer | Filters: Sezon · Competiție · Județ · Rol |
| **Roluri** | Donut of delegations by role group (center = total), plus the role × league matrix (today's table) | Tapping a cell → Oficiali filtered by role and league |

There is deliberately **no composite "activity score"**. The county ranking uses **delegări / oficial**, a ratio anyone can check, and shows both of its inputs next to it.

---

## 7. Component hierarchy

```text
App
└─ DataProvider                      window.HLF_DATA → indexes (built once)
   └─ PreferencesProvider            localStorage: myCounty, myOfficial, view, recentSearches
      └─ HashRouter
         └─ AppShell
            ├─ TopBar                Logo · PrimaryNav · GlobalSearch           (≥ 1024 px)
            ├─ MobileHeader          Logo · PageTitle · SearchButton → SearchOverlay
            ├─ <Outlet/>             current page
            ├─ BottomNav             5 × NavItem                                (< 1024 px)
            └─ Footer                source · last update · disclaimer

DashboardPage
├─ Hero ─ HeroSearch · CountyPicker · QuickActions (DatePresetChip × 4, ChangesChip)
├─ MyDelegationCard ─ NextDelegation · CrewInline          (only if myOfficial)
├─ KpiRow ─ KpiCard × 4 · FreshnessNote
├─ CountySnapshot ─ KpiInline × 4 · LinkButton × 2
├─ UpcomingTimeline ─ DayHeader · MatchRow(compact)
├─ ChangeFeed(limit = 5) ─ ChangeItem
└─ RankList(county top officials)

DelegationsPage
├─ PageHeader ─ Title · ViewSwitch
├─ StickyFilterBar
│  ├─ CountyPicker · CountyModeToggle
│  ├─ CompetitionPicker ─ LeagueChips · CompetitionSelect
│  ├─ DatePresetBar ─ DatePresetChip × 6 · DateRangePicker
│  ├─ WeekNav · DayStrip ─ DayChip(count)
│  └─ FiltersButton → FilterSheet (mobile) / FilterPopover (desktop)
├─ SummaryCards ─ KpiCard × 4
├─ ActiveFilterChips
└─ Results
   ├─ DaySection ─ CategoryGroup (collapsible)
   │  ├─ MatchCard     CompetitionBadge · KickoffTime · StatusPill · TeamLine × 2 · ScoreBox · Venue · CrewList · ChangeStrip
   │  ├─ MatchRow      KickoffTime · CompetitionBadge · Teams · ScoreBox · CentralRef · ChangeBadge → expands CrewList
   │  └─ TimelineSlot  SlotTime · MatchRow × n
   └─ EmptyState

ChangesPage     FilterBar · ChangeFeed ─ ChangeDayGroup ─ ChangeItem
MatchPage       MatchHeader · CrewList(size = lg) · CrewHistory · MatchContext · ShareButton
OfficialsPage   SearchField · FilterBar · OfficialRow × n · LoadMore
OfficialPage
├─ Breadcrumbs · ProfileHeader ─ Avatar · Name · CjaLink · StatusPill · SeasonSelect · PinButton · ShareButton
├─ NextDelegationCard
├─ KpiFilterRow ─ KpiFilterCard × 7
├─ Tabs
│  ├─ Meciuri     ActivityTimeline ─ MonthSection ─ MatchRow(rolePill)
│  ├─ Statistici  MonthBars · BarList · StackedBar · RoleLeagueMatrix · CardsAverage
│  ├─ Brigadă     CrewPartners(per role) · StableTrios
│  └─ Echipe      TeamAffinityTable · Disclaimer
└─ ProfileSidebar (desktop) ─ MonthBars · CrewPartners(top 3)
TeamsPage       SearchField · LeagueChips · TeamRow × n
TeamPage        TeamHeader · KpiRow · NextMatchCard · Tabs(Meciuri | Oficiali | Brigăzi)
CountyPage      CountyHeader · KpiRow · WeekDelegations · TopOfficials(RoleTabs) · ChangeFeed · WhereTheyWork
StatisticsPage  Tabs · StickyFilterBar · CountyRanking | CompetitionTable | Leaderboard(Podium + RankList) | RoleBreakdown(Donut + Matrix)
```

---

## 8. Design system

### 8.1 Color

```css
:root {
  /* brand */
  --c-navy-900: #0a1f44;   /* header, hero, L1 badge */
  --c-navy-700: #12357a;   /* primary button, active nav label */
  --c-blue-600: #1f5bd8;   /* links, focus ring, selected chip border */
  --c-blue-50:  #eef3fd;   /* selected chip, highlighted crew row */
  /* neutrals */
  --c-bg: #ffffff;  --c-surface-2: #f5f7fa;  --c-line: #e3e7ee;
  --c-ink: #0e1726; --c-ink-2: #556070;
  /* status (text on tint) */
  --c-ok: #12805c;   --c-ok-bg: #dcfce7;     /* Terminat, Adăugat */
  --c-warn: #8a5a00; --c-warn-bg: #fef3c7;   /* Modificată, Înlocuit */
  --c-bad: #b42318;  --c-bad-bg: #fee4e2;    /* Retras, red card */
}
```

- The page is white and cards have a 1 px `--c-line` border. Navy is used only where it carries weight: the header, the hero, primary actions and the selected state.
- Every text and background pair must meet WCAG AA, which means 4.5:1 for body text. `--c-ink-2` on white is about 6.4:1.
- **Dark mode is kept.** Dark tokens are defined alongside the light ones, as in the current `style.css`.

### 8.2 Competition badges

| Category | Badge | Background / text |
|---|---|---|
| Liga 1 | `L1` | `#0a1f44` / white (solid, the only solid badge) |
| Liga 2 | `L2` | `#dbe7fd` / `#123a8a` |
| Liga 3 | `L3` | `#d5f0f5` / `#0b5566` |
| Cupă | `Cupă` | `#fdf3d7` / `#7a4f00` |
| Feminin | `Fem` | `#fce7f3` / `#9d174d` |
| Juniori & tineret | `Jun` | `#dcfce7` / `#166534` |
| Județean (AJF) | `AJF` | `#eef0f3` / `#3f4856` |

A badge always contains text, so color is never the only signal.

### 8.3 Roles

| Role group | Label | Short label (mobile) | Icon |
|---|---|---|---|
| Arbitru / Arbitru 1 | Arbitru | `Arb` | whistle (custom SVG) |
| Asistent 1 / 2, Arbitru 2 | Asistent 1 / Asistent 2 | `A1` / `A2` | flag |
| Rezervă | Rezervă | `Rez` | substitution board (custom SVG) |
| VAR / AVAR | VAR / AVAR | `VAR` / `AVAR` | monitor |
| Observator | Observator | `Obs` | eye |
| Delegat de joc | Delegat | `Del` | clipboard-check |

Crew lists always follow the existing `ROLE_ORDER`. Juniors' "Arbitru 1" still counts as central.

### 8.4 Typography

| Token | Size / line height / weight | Use |
|---|---|---|
| `display` | 32/40/700 (24/32 on mobile) | Hero |
| `h1` | 24/32/700 | Page title |
| `h2` | 18/26/650 | Section title |
| `label-caps` | 12/16/700, `letter-spacing: .04em` | Day headers ("SÂMBĂTĂ 14 NOV") |
| `body` | 15/22/400 | Default |
| `small` | 13/18/400 | Venue, metadata |
| `micro` | 11/14/600 | Badges, bottom-nav labels |
| `kpi` | 28/32/700 | KPI values |

- Font: the system stack (`system-ui, -apple-system, "Segoe UI", Roboto`), which needs no web-font download and renders ă/ș/ț correctly.
- Use `font-variant-numeric: tabular-nums` for every time, score and count.

### 8.5 Spacing, shape, elevation, motion

- **Spacing:** a 4 px grid (4 · 8 · 12 · 16 · 24 · 32 · 48). Card padding is 12 px on mobile and 16 px on desktop. Grid gaps are 12 px.
- **Radius:** 6 px for chips and badges, 12 px for cards, 16 px for the hero and sheets, 999 px for pills.
- **Elevation:** cards are flat with a border. Shadows are only used on sticky bars (`0 4px 12px rgb(16 24 40 / .06)`) and overlays (`0 12px 32px rgb(16 24 40 / .18)`).
- **Motion:** 150 ms ease-out for state changes and 250 ms for sheets. All motion respects `prefers-reduced-motion`.
- **Touch targets:** at least 44 × 44 px. Chips are 36 px high, with padding that extends the hit area to 44 px.

### 8.6 States and patterns

- **Hover:** `--c-surface-2`. **Selected:** `--c-blue-50` background plus a `--c-navy-700` border. **Focus-visible:** a 2 px `--c-blue-600` ring with a 2 px offset. **Disabled:** 40 % opacity.
- **Loading:** skeleton cards. The data is local, so this matters only for the first parse on slow phones.
- **Empty states** always explain *why* and offer *one* next action.
- **Icons:** Lucide (MIT) plus two custom SVGs (whistle, substitution board). 20 px in the navigation, 16 px inline. Icons always come with a text label, except the search icon, which has an `aria-label`.
- **Data visualization:**
  - Bars use one hue for magnitude. The categorical palette is reserved for roles and leagues.
  - Every chart shows numeric labels and has a `<table>` fallback for screen readers.
  - No 3D charts and no pie charts with more than 6 slices.

### 8.7 Content rules

- Dates are written like "Sâm 14 nov"; the year is added only when it is not the current season. Times use the 24 h clock.
- Numbers use the `ro-RO` format (7.349 · 14,2).
- Names are written "Nume Prenume" in title case.
- Crews show county plate codes (VS, BC, IS, …, B for București), using a static map in the front-end.
- Wording stays neutral: "a condus de 3 ori" ("has refereed 3 times"), never "favorit" ("favorite").

---

## 9. React architecture

### 9.1 Stack

| Concern | Choice | Reason |
|---|---|---|
| Build | **Vite + React 18 + TypeScript (strict)** | Fast, standard, typed data model |
| Routing | `react-router` with `createHashRouter` | Static hosting with no rewrite rules, and today's URLs keep working |
| State | No global store library. Data is read-only and lives in a `DataContext`. Filters live in URL search params. Preferences live in `localStorage` | Nothing is mutable except preferences |
| Styling | CSS Modules plus the design tokens as CSS custom properties | No runtime CSS-in-JS and a small bundle |
| Charts | Hand-written SVG components (`BarList`, `MonthBars`, `StackedBar`, `Donut`) | A few KB, accessible, no chart dependency |
| Icons | `lucide-react` (tree-shaken) | Consistent, MIT licensed |
| Tests | **Vitest** for the selectors (counts, presets, change detection). **Playwright** for the eight click-budget tasks in §12 | Pins down both correctness and the UX goals |
| Output | `vite-plugin-singlefile` builds one `index.html` with inlined JS and CSS, plus the classic `data.js` script | Opening the file straight from disk (`file://`) keeps working. External module scripts would be blocked there |

### 9.2 Folder structure

```text
web/
├─ index.html                     loads ./data.js (classic script) before the bundle
├─ vite.config.ts                 base "./", outDir "../site", emptyOutDir: false (keeps data.js)
├─ tsconfig.json
└─ src/
   ├─ main.tsx
   ├─ app/
   │  ├─ App.tsx                  providers + router
   │  ├─ routes.tsx               routes + legacy redirects (#/arbitri, tab=cluburi, …)
   │  └─ shell/                   AppShell · TopBar · MobileHeader · BottomNav · Footer
   ├─ data/
   │  ├─ raw.ts                   HlfData: typed contract of collector/export.py
   │  ├─ model.ts                 Competition · Club · Official · Match · Delegation · ChangeEvent
   │  ├─ buildIndex.ts            one pass: byDay, byOfficial, byClub, byCounty, search index
   │  ├─ DataProvider.tsx
   │  └─ selectors/
   │     ├─ dates.ts              presetRange('azi' | 'maine' | 'weekend' | 'sapt' | 'sapt1' | 'luna')
   │     ├─ delegations.ts        matchesInRange · summarize
   │     ├─ officials.ts          officialKpis · status · crewPartners · stableTrios · teamAffinity · monthlyActivity
   │     ├─ teams.ts              teamOverview · teamOfficials · distinctCrews
   │     ├─ counties.ts           countySnapshot · countyRanking · whereTheyWork
   │     ├─ competitions.ts       competitionTable
   │     ├─ leaderboard.ts
   │     └─ changes.ts            changeFeed (retras / adăugat / înlocuit)
   ├─ domain/                     ported 1:1 from app.js
   │  ├─ categories.ts            CATS · PRESETS (mirrors league_category() in export.py)
   │  ├─ roles.ts                 ROLE_ORDER · ROLE_GROUP · labels · icons
   │  └─ counties.ts              plate codes
   ├─ state/
   │  ├─ useFilters.ts            typed URL params with defaults; replace vs push
   │  ├─ usePreferences.ts        localStorage, versioned key
   │  └─ useScrollRestoration.ts
   ├─ components/
   │  ├─ ui/                      Button · Chip · ChipGroup · SegmentedControl · Select · Sheet · Popover · Tabs ·
   │  │                           Card · KpiCard · Badge · Pill · Avatar · EmptyState · Skeleton · Icon
   │  ├─ charts/                  BarList · MonthBars · StackedBar · Donut
   │  ├─ match/                   MatchCard · MatchRow · MatchTimeline · CrewList · ScoreBox · CompetitionBadge · ChangeStrip
   │  ├─ filters/                 StickyFilterBar · CountyPicker · CompetitionPicker · DatePresetBar · DayStrip · WeekNav ·
   │  │                           FilterSheet · ActiveFilterChips
   │  ├─ official/                ProfileHeader · NextDelegationCard · KpiFilterRow · ActivityTimeline · CrewPartners ·
   │  │                           TeamAffinity · RoleLeagueMatrix
   │  ├─ team/                    TeamHeader · TeamOfficials · DistinctCrews
   │  ├─ changes/                 ChangeFeed · ChangeItem
   │  └─ search/                  GlobalSearch · SearchOverlay · SearchResults
   ├─ pages/                      Dashboard · Delegations · Changes · Match · Officials · Official · Teams · Team ·
   │                              County · Statistics · NotFound
   ├─ lib/                        format.ts (ro-RO Intl) · normalize.ts · slug.ts
   └─ styles/                     tokens.css · base.css
```

### 9.3 Data model (excerpt)

```ts
type Cat = "liga1" | "liga2" | "liga3" | "cupa" | "feminin" | "juniori" | "judetean" | "alte";
type RoleGroup = "central" | "asistent" | "var" | "rezerva" | "observator" | "delegat" | "alt";

interface Match {
  i: number; id: string; date: string; day: string; time: string;
  comp: Competition; home: Club; away: Club;
  score: [number, number] | null; status: 1 | 3 | 5;
  county: number; venue: string; round: number | null;
  dels: Delegation[]; changes: ChangeEvent[];
}
interface Delegation { m: Match; o: Official; role: string; group: RoleGroup; firstSeen?: string }
type ChangeEvent =
  | { kind: "retras"; m: Match; role: string; from: Official; at: string }
  | { kind: "adaugat"; m: Match; role: string; to: Official; at: string }
  | { kind: "inlocuit"; m: Match; role: string; from: Official; to: Official; at: string };
```

- **Selectors are pure functions** of `(index, filters, today)`. Pages call them inside `useMemo`.
- The index is built once from about 1 MB of data (`data.js` is 1.07 MB before compression). That is a single linear pass, the same as the current `app.js`.
- If load time on low-end phones becomes a problem, the next step is to split `data.js` into a core file plus per-month match chunks. Until measurements show it is needed, there is no Web Worker and no virtualization.

### 9.4 Migration path

1. **Foundation.** Scaffold `web/`, port the `domain/` constants and the model building from `app.js`, and reach **parity** with today's four views. Selector tests check that the counts match the current app.
2. **Shell.** Add the design tokens, top bar and bottom nav, the search overlay and `usePreferences`.
3. **Acasă** and **Delegări** (presets, views, sheet).
4. **Profil** with its tabs (crew and team analysis).
5. **Export additions** (§14), then **Meci** and **Modificări**.
6. **Statistici** tabs, the **Echipe** index, and the **Județ** hub.

`site/app.js` stays in place until parity is reached, so the published site never regresses.

---

## 10. Responsive behavior

**Breakpoints:** `sm` < 640 px (phone) · `md` 640–1023 px (tablet) · `lg` 1024–1279 px · `xl` ≥ 1280 px. Content is capped at 1200 px.

| Element | Phone | Tablet | Desktop |
|---|---|---|---|
| Primary nav | Bottom nav, 5 items | Bottom nav | Top bar tabs |
| Search | Icon → full-screen overlay | Field in the header | Field in the header, `/` shortcut |
| Filters | One sticky row of 3 pills (Județ · Perioadă · Filtre n), plus the sticky day strip; everything else in a bottom sheet | Inline row plus a sheet | Full inline bar, sticky under the header |
| Match cards | 1 column. Crew shows Arb/A1/A2 + "+N" | 2 columns | 2–3 columns (min 340 px each) |
| Default Delegări view | List when a day has more than 15 matches, otherwise cards | Cards | Cards |
| KPI rows | Horizontal scroll with snapping, 2.5 cards visible | 4 per row | All on one row |
| Tables | Become ranked lists (name, one key metric, one bar) | Optional columns hidden (`.opt`) | Full table |
| Profile | Single column, sticky tabs | Single column | 8/4 grid with a sidebar |
| Charts | Full width, 160 px high | Same | In the sidebar or a 2-column grid |
| Dialogs | Bottom sheets | Bottom sheets | Popovers and a side drawer |

**Sticky budget on a phone:**

- The header (56 px) hides while scrolling down.
- The filter row (48 px) and the day strip (52 px) stay pinned. Together with the bottom nav (64 px), that leaves at least 60 % of a 700 px viewport for content.
- Pinned areas never cover focused elements, because `scroll-padding-top` is set to match the sticky height.

---

## 11. User journeys

```mermaid
flowchart LR
  A([Deschide site-ul]) --> B{Profil fixat?}
  B -- da --> C["Card Eu: următoarea delegare - 0 clicuri"]
  B -- nu --> D["Tastează numele în căutare"] --> E["Profil - 1 clic"] --> F["Acesta sunt eu - 2 clicuri"] --> C
  C --> G["Meci: brigadă, stadion, istoric - 1 clic"] --> H["Distribuie în grupul brigăzii - 2 clicuri"]
  C --> I["Profilul unui coleg din brigadă - 2 clicuri"]
```

| # | Persona and moment | Steps | Clicks |
|---|---|---|---|
| J1 | **Referee, Friday 20:00, phone.** "Am I delegated this weekend?" | Open the site → the "Eu" card shows the next delegation and crew | **0** (first time: search → profile → pin = 2) |
| J2 | **Assistant.** "Who is my central and who observes us?" | "Eu" card → Meci (full crew, venue, change history) → Distribuie | **1** (+1 to share) |
| J3 | **Observer, planning travel.** | "Eu" card → Profil → Meciuri tab, "Urmează" section, then the Brigadă tab to see which referees they observed most | **1–2** |
| J4 | **CJA Vaslui, Monday.** "All our officials' delegations this week and next" | Acasă (county remembered) → "Săptămâna curentă" → change the preset to "Săptămâna viitoare" | **1–2** |
| J5 | **CJA Vaslui.** "Is the workload balanced?" | Acasă county card → Județ hub → "Cei mai activi" with role tabs | **1–2** |
| J6 | **Journalist, after an incident.** | Search the team → Echipă → match row → Meci (crew, change log, context) → referee profile | **2–3** |
| J7 | **Supporter.** "Who refs my team next?" | Search the team → Echipă "Următorul meci" card | **1** |
| J8 | **Change monitor.** | Acasă → "Modificări" shortcut (already filtered to "Județul meu") | **1** |

---

## 12. Task validation (the three-click budget)

Typing in search does not count as a click. "First time" means "Județul meu" or "Eu" has not been set yet.

| Question | Path | Clicks (returning / first time) |
|---|---|---|
| What delegations exist this week in my county? | Acasă → "Săptămâna curentă" | **1** / 2 (pick the county once) |
| What matches do officials from Vaslui have this weekend? | Acasă → "Weekend" (with Județul meu = Vaslui) | **1** / 2 |
| How many delegations does a specific referee have this season? | Type the name; the search result shows "N meciuri" | **0** / 0 (1 to open the profile) |
| What matches has a referee officiated? | Search → Profil (the Meciuri tab is the default) | **1** |
| Which officials are the most active in a county? | Acasă county card → Județ → "Cei mai activi" | **1–2** (or Statistici → Clasament = 2) |
| What changes were made after the initial publication? | Acasă → "Modificări" | **1** |
| Which officiating crew worked a specific match? | Search the team → Echipă → tap the match | **2** |
| What matches did a team play and who officiated them? | Search → Echipă (each timeline row shows the central; expand for the full crew) | **1** |

Each row becomes a Playwright test that asserts the number of clicks.

---

## 13. Improvements prioritized by impact

Effort sizes: **S** is a single component or selector, **M** is a page or a cross-cutting feature, **L** is a foundation piece.

| Priority | Improvement | Impact | Effort | Depends on |
|---|---|---|---|---|
| **P0** | "Acesta sunt eu" pin plus the "Eu" card (next delegation and crew) | Very high | S | — |
| **P0** | Delegări date presets (Azi · Mâine · Weekend · Săpt. · Săpt. viitoare · Lună · Interval) | High | S | — |
| **P0** | "Județul meu" preference, applied as the default everywhere | High | S | — |
| **P0** | Acasă dashboard (hero search, shortcuts, county snapshot, upcoming timeline) | High | M | items above |
| **P0** | Mobile shell: bottom nav, sticky filter row and day strip, filter bottom sheet | High | M | — |
| **P0** | Compact crew cards with role abbreviations, county codes and "+N" | High | S | — |
| **P0** | Search shows one key fact per result, and searches counties too | Medium–high | S | — |
| **P1** | Match page with its own URL and share button | High | M | export: match id |
| **P1** | Changes feed (retras / adăugat / înlocuit) plus the Acasă widget | High | M | export: `first_seen` |
| **P1** | Profile: KPIs as filters, next-delegation card, tabs, **crew analysis**, **team analysis** | High | M | — |
| **P1** | Echipe index page | Medium | S | — |
| **P1** | Județ hub | Medium–high | M | — |
| **P2** | Statistici as four tabbed dashboards with sorting and drill-down | Medium | M | — |
| **P2** | Timeline view on Delegări | Medium | M | — |
| **P2** | SVG charts (monthly activity, role breakdown, donut) | Medium | S | — |
| **P2** | PWA: installable, works offline from the last data (weak signal at grounds) | Medium | S | — |
| **P2** | Calendar export (`.ics`) of your own upcoming delegations | Medium | S | "Eu" |
| **P3** | Season selector and season-over-season comparisons | Low now | S | a second season with delegations |
| **P3** | County choropleth map in Statistici | Low | M | GeoJSON asset |
| **P3** | Two-team match search ("fcsb cfr") | Low | S | — |
| **Foundation** | React + Vite + TS scaffold at parity with today's app | Enabler | L | — |

If shipping quickly matters more than the stack, most P0 items can go into the current vanilla `app.js` first: the pin, the presets, "Județul meu", compact crews and search facts. They don't depend on React, and they deliver most of the gain for referees.

---

## 14. Data requirements and open questions

**Export additions.** These add no new source data; the information is already in SQLite and only needs to reach `site/data.js`:

| Need | For | Change in `collector/export.py` |
|---|---|---|
| A stable match id (the DB id, or its first 8 hex characters) | `#/meci/:id` and sharing | Add `m["id"]` to each `matches` row |
| `first_seen` on active delegations, only when later than the crew's first publication | "Adăugat ulterior" and "Înlocuit" events | Add an optional 4th field to `delegations` rows |
| Series name (optional) | "Liga 3 · Seria 1" on cards | Add a `series` lookup |

**Rule for additions.** A delegation counts as "added later" only when the match already had a crew in an *earlier* snapshot. Without this rule, every delegation from the first full crawl on 6 Nov would show up as an addition.

**Definitions to fix in the UI copy:**

- **Activ:** at least one delegation in the last 30 days, or one scheduled.
- **Weekend:** Friday 00:00 to Sunday 23:59. Monday matches appear under "Săptămâna curentă".
- **Săptămâna:** Monday to Sunday, the same as today.
- **Delegări / oficial:** delegations of the county's officials ÷ officials with at least one delegation.

**Open questions:**

1. **"Total delegations" vs "total matches" on a profile.** In the current data an official holds one role per match, with 1 exception in 23,682 delegations. Two separate KPIs would therefore show the same number. The proposal uses one **Meciuri** KPI and gives the freed slot to **Competiții**.
2. **Season selector.** PLAN.md notes that 2025-26 has no delegations, so the selector stays hidden until 2027-28 data exists.
3. **AJF coverage.** County comparisons are skewed: Cluj leads with 3,345 delegations mainly because AJF Cluj leagues are covered. The coverage notice is mandatory wherever AJF is included.
4. **Freshness.** The crawl runs daily, so "live" metrics are labeled with "actualizat la …" rather than presented as real time.
5. **Official access.** As PLAN.md §5/§7 say, official access from FRF / Hai la fotbal should be requested before promoting a public launch.
