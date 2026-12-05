"use strict";
(function () {
  const D = window.HLF_DATA;
  const app = document.getElementById("app");
  if (!D) {
    app.textContent = "Lipsește site/data.js. Rulează: python collector/export.py";
    return;
  }

  // ================= DOM (textul intră mereu ca text, niciodată ca HTML) =================
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : String(kid));
    }
    return el;
  }
  // Ca replaceChildren, dar ignoră null/false (replaceChildren nativ le-ar scrie ca text).
  const put = (container, ...kids) => container.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  // Reconstruiește o zonă și păstrează focusul pe controlul cu același data-focus.
  function rebuild(container, build) {
    const active = document.activeElement;
    const key = active && container.contains(active) ? active.dataset.focus : null;
    container.replaceChildren(...[build()].flat(Infinity).filter((x) => x != null && x !== false));
    if (key) {
      const el = container.querySelector(`[data-focus="${CSS.escape(key)}"]`);
      if (el) el.focus();
    }
  }
  const isPhone = () => window.matchMedia("(max-width: 640px)").matches;

  // ================= formatare =================
  const nf = new Intl.NumberFormat("ro-RO");
  const nf1 = new Intl.NumberFormat("ro-RO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pf = new Intl.NumberFormat("ro-RO", { style: "percent", maximumFractionDigits: 0 });
  const fmt = (n) => nf.format(n);
  const pad = (n) => String(n).padStart(2, "0");
  const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDay = (s) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const mondayOf = (d) => addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -((d.getDay() + 6) % 7));
  const dfDayLong = new Intl.DateTimeFormat("ro-RO", { weekday: "long", day: "numeric", month: "long" });
  const dfDayMonth = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "long" });
  const dfDM = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short" });
  const dfShort = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short", year: "numeric" });
  const dfMonth = new Intl.DateTimeFormat("ro-RO", { month: "long", year: "numeric" });
  const dfMonShort = new Intl.DateTimeFormat("ro-RO", { month: "short" });
  const WD = ["Dum", "Lun", "Mar", "Mie", "Joi", "Vin", "Sâm"];
  const cap = (s) => s.charAt(0).toLocaleUpperCase("ro-RO") + s.slice(1);
  const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const slugify = (s) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const titleCase = (s) => (s || "").toLocaleLowerCase("ro-RO")
    .replace(/(^|[\s\-.])(\p{L})/gu, (_, sep, ch) => sep + ch.toLocaleUpperCase("ro-RO"));
  const todayIso = isoDay(new Date());
  const dataAt = D.dataAt || D.generatedAt;

  const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
  function spanLabel(a, b) {
    if (a.getFullYear() !== b.getFullYear()) return `${dfShort.format(a)} – ${dfShort.format(b)}`;
    if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${dfDayMonth.format(b)} ${b.getFullYear()}`;
    return `${dfDayMonth.format(a)} – ${dfDayMonth.format(b)} ${b.getFullYear()}`;
  }
  const weekLabel = (mon) => spanLabel(mon, addDays(mon, 6));

  // Perioade relative la azi, ca interval [de, până) cu capătul din dreapta exclus.
  const PERIODS = [
    { key: "azi", label: "Azi" },
    { key: "maine", label: "Mâine" },
    { key: "weekend", label: "Weekend" },
    { key: "sapt", label: "Săptămâna curentă", short: "Săpt. curentă" },
    { key: "sapt1", label: "Săptămâna viitoare", short: "Săpt. viitoare" },
    { key: "luna", label: "Luna curentă", short: "Luna" },
  ];
  const PERIOD_LABEL = Object.fromEntries(PERIODS.map((p) => [p.key, p.label]));
  function periodRange(key) {
    const now = new Date();
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const mon = mondayOf(t);
    const span = (a, b) => [isoDay(a), isoDay(b)];
    switch (key) {
      case "azi": return span(t, addDays(t, 1));
      case "maine": return span(addDays(t, 1), addDays(t, 2));
      case "weekend": return span(addDays(mon, 4), addDays(mon, 7));
      case "sapt": return span(mon, addDays(mon, 7));
      case "sapt1": return span(addDays(mon, 7), addDays(mon, 14));
      case "luna": return span(new Date(t.getFullYear(), t.getMonth(), 1), new Date(t.getFullYear(), t.getMonth() + 1, 1));
      default: return null;
    }
  }

  // ================= categorii de ligă și roluri =================
  const CATS = [
    { key: "liga1", label: "Liga 1", short: "L1", col: "Liga 1" },
    { key: "liga2", label: "Liga 2", short: "L2", col: "Liga 2" },
    { key: "liga3", label: "Liga 3", short: "L3", col: "Liga 3" },
    { key: "cupa", label: "Cupă", short: "Cupă", col: "Cupă" },
    { key: "feminin", label: "Feminin", short: "Fem", col: "Feminin" },
    { key: "juniori", label: "Juniori & tineret", short: "Jun", col: "Juniori" },
    { key: "judetean", label: "Județean (AJF)", short: "AJF", col: "AJF" },
    { key: "alte", label: "Altele", short: "Alt", col: "Altele" },
  ];
  const CAT = {};
  CATS.forEach((c, i) => { CAT[c.key] = { ...c, order: i }; });
  const SENIOR = ["liga1", "liga2", "liga3", "cupa"];
  const ALL = CATS.map((c) => c.key);
  const PRESETS = [
    { key: "nat", label: "Național", title: "Toate competițiile naționale, fără ligile județene", cats: ALL.filter((k) => k !== "judetean") },
    { key: "seniori", label: "Seniori", title: "Liga 1 + Liga 2 + Liga 3 + Cupa României", cats: SENIOR },
    { key: "liga1", label: "Liga 1", cats: ["liga1"] },
    { key: "liga2", label: "Liga 2", cats: ["liga2"] },
    { key: "liga3", label: "Liga 3", cats: ["liga3"] },
    { key: "cupa", label: "Cupă", title: "Cupa și Supercupa României", cats: ["cupa"] },
    { key: "juniori", label: "Juniori & tineret", cats: ["juniori"] },
    { key: "feminin", label: "Feminin", cats: ["feminin"] },
    { key: "judetean", label: "Județean (AJF)", cats: ["judetean"] },
    { key: "toate", label: "Toate", cats: ALL },
  ];
  const PRESET = {};
  PRESETS.forEach((p) => { PRESET[p.key] = { ...p, set: new Set(p.cats) }; });
  const presetForCat = (c) => (PRESET[c] ? c : "toate");
  const LIST_DEFAULT_LIG = "nat";

  const ROLE_ORDER = ["Arbitru", "Arbitru 1", "Arbitru asistent 1", "Arbitru 2", "Arbitru asistent 2",
    "Arbitru rezerva", "Arbitru VAR", "Arbitru AVAR", "Observator arbitri", "Delegat de joc"];
  // La juniorii cu doi arbitri (Arbitru 1 / Arbitru 2), Arbitru 1 conduce jocul.
  const ROLE_GROUP = {
    "Arbitru": "central", "Arbitru 1": "central",
    "Arbitru asistent 1": "asistent", "Arbitru asistent 2": "asistent", "Arbitru 2": "asistent",
    "Arbitru VAR": "var", "Arbitru AVAR": "var", "Arbitru rezerva": "rezerva",
    "Observator arbitri": "observator", "Delegat de joc": "delegat",
  };
  const ROLE_GROUPS = [["central", "Arbitru central"], ["asistent", "Asistent"], ["var", "VAR / AVAR"],
    ["rezerva", "Rezervă"], ["observator", "Observator"], ["delegat", "Delegat de joc"], ["alt", "Alt rol"]];
  const GROUP_LABEL = Object.fromEntries(ROLE_GROUPS);
  const GROUP_SHORT = { central: "Central", asistent: "Asistent", var: "VAR/AVAR", rezerva: "Rezervă",
    observator: "Observator", delegat: "Delegat", alt: "Alt rol" };
  const ROLE_SHORT = {
    "Arbitru": "Arbitru", "Arbitru 1": "Arbitru 1", "Arbitru 2": "Arbitru 2",
    "Arbitru asistent 1": "Asistent 1", "Arbitru asistent 2": "Asistent 2", "Arbitru rezerva": "Rezervă",
    "Arbitru VAR": "VAR", "Arbitru AVAR": "AVAR", "Observator arbitri": "Observator", "Delegat de joc": "Delegat",
  };
  const ROLE_ABBR = {
    "Arbitru": "Arb", "Arbitru 1": "Arb 1", "Arbitru 2": "Arb 2", "Arbitru asistent 1": "A1", "Arbitru asistent 2": "A2",
    "Arbitru rezerva": "Rez", "Arbitru VAR": "VAR", "Arbitru AVAR": "AVAR", "Observator arbitri": "Obs", "Delegat de joc": "Del",
  };
  const PRIMARY_GROUPS = new Set(["central", "asistent"]);
  const STATUS = { 1: "Programat", 3: "Terminat", 5: "Anulat / amânat" };
  const roleLabel = (r) => ROLE_SHORT[r] || r;
  const roleAbbr = (r) => ROLE_ABBR[r] || r;
  const roleRank = (r) => { const k = ROLE_ORDER.indexOf(r); return k < 0 ? 99 : k; };

  // ================= model =================
  const competitions = D.competitions.map(([name, org, cards, cat], i) => ({
    i, name: (name || "").trim(), org: org || "", cards: !!cards, cat: CAT[cat] ? cat : "alte",
  }));
  const compLabel = (c) => (c.cat === "judetean" ? `${c.name} (${c.org})` : c.name);

  const clubSlugs = new Map();
  const clubs = D.clubs.map((name, i) => {
    const base = slugify(name) || `club-${i}`;
    const n = (clubSlugs.get(base) || 0) + 1;
    clubSlugs.set(base, n);
    return { i, name, norm: norm(name), slug: n === 1 ? base : `${base}-${n}`, matches: [] };
  });
  const UNKNOWN_CLUB = { i: -1, name: "?", norm: "", slug: null, matches: [] };

  const matches = D.matches.map((m, i) => {
    const home = clubs[m[2]] || UNKNOWN_CLUB;
    const away = clubs[m[3]] || UNKNOWN_CLUB;
    const match = {
      i, date: m[0], day: m[0].slice(0, 10), time: m[0].slice(11, 16), comp: competitions[m[1]],
      home, away, hg: m[4], ag: m[5], status: m[6], county: m[7],
      yellow: (m[9] || 0) + (m[10] || 0), red: (m[11] || 0) + (m[12] || 0),
      stadium: m[13], town: titleCase(m[14]), key: m[15] || `m${i}`, series: (D.series || [])[m[16]] || null,
      round: m[8], dels: [], removed: [], changes: [], changed: false,
    };
    if (home.slug) home.matches.push(match);
    if (away.slug && away !== home) away.matches.push(match);
    return match;
  });
  const officials = D.officials.map(([slug, last, first, cja, county, town], i) => {
    const name = titleCase(`${last} ${first}`.trim());
    return {
      i, slug, name, normName: norm(name), last: norm(last), first: norm(first),
      lastName: titleCase(last), firstName: titleCase(first),
      cja, county, town: titleCase(town), dels: [], byGroup: {},
    };
  });
  for (const [mi, oi, ri, addedAt] of D.delegations) {
    const role = D.roles[ri];
    const d = { m: matches[mi], o: officials[oi], role, group: ROLE_GROUP[role] || "alt", addedAt: addedAt || null };
    matches[mi].dels.push(d);
    officials[oi].dels.push(d);
  }
  for (const [mi, oi, ri, firstSeen, removedAt] of D.removed) {
    matches[mi].removed.push({ o: officials[oi], role: D.roles[ri], firstSeen, removedAt });
  }
  for (const m of matches) m.dels.sort((a, b) => roleRank(a.role) - roleRank(b.role));
  for (const o of officials) {
    o.dels.sort((a, b) => b.m.date.localeCompare(a.m.date));
    o.count = o.dels.length;
    o.firstDay = o.count ? o.dels[o.count - 1].m.day : null;
    for (const d of o.dels) o.byGroup[d.group] = (o.byGroup[d.group] || 0) + 1;
  }
  const bySlug = new Map(officials.map((o) => [o.slug, o]));
  const clubBySlug = new Map(clubs.map((c) => [c.slug, c]));
  const matchByKey = new Map(matches.map((m) => [m.key, m]));
  const countyBySlug = new Map(D.counties.map((c, i) => [slugify(c), i]));
  const countyName = (i) => (i >= 0 ? D.counties[i] : null);
  const officialCounty = (o) => o.cja || countyName(o.county);
  const townIfDifferent = (o) => (o.town && norm(o.town) !== norm(officialCounty(o)) ? o.town : null);

  // Schimbările din brigadă: retras + adăugat la același rol în aceeași zi = înlocuire; același oficial = rol schimbat.
  // Un nume corectat (același nume de familie, prenume prelungit, același județ) e aceeași persoană, nu o schimbare;
  // la fel aceleași nume în altă ordine sau cu alt județ (CJA schimbat în sursă).
  const nameKey = (o) => `${o.last} ${o.first}`.split(/[\s-]+/).filter(Boolean).sort().join(" ");
  const samePerson = (a, b) => nameKey(a) === nameKey(b) || (a.county === b.county && a.last === b.last && a.first && b.first
    && (a.first.startsWith(b.first) || b.first.startsWith(a.first)));
  for (const m of matches) {
    const added = m.dels.filter((d) => d.addedAt);
    const used = new Set();
    for (const r of m.removed) {
      const moved = added.find((d) => !used.has(d) && d.o === r.o);
      const repl = moved || added.find((d) => !used.has(d) && d.role === r.role && d.addedAt.slice(0, 10) === r.removedAt.slice(0, 10));
      if (moved) {
        used.add(moved);
        m.changes.push({ kind: "rol", m, role: moved.role, fromRole: r.role, from: r.o, to: r.o, at: r.removedAt });
      } else if (repl) {
        used.add(repl);
        m.changes.push({ kind: samePerson(r.o, repl.o) ? "corectie" : "inlocuit", m, role: r.role, from: r.o, to: repl.o, at: r.removedAt });
      } else {
        m.changes.push({ kind: "retras", m, role: r.role, from: r.o, at: r.removedAt });
      }
    }
    for (const d of added) if (!used.has(d)) m.changes.push({ kind: "adaugat", m, role: d.role, to: d.o, at: d.addedAt });
    m.changed = m.changes.some((e) => e.kind !== "corectie");
  }
  const changeEvents = matches.flatMap((m) => m.changes).filter((e) => e.kind !== "corectie")
    .sort((a, b) => b.at.localeCompare(a.at) || a.m.date.localeCompare(b.m.date));
  const correctionCount = matches.reduce((s, m) => s + m.changes.filter((e) => e.kind === "corectie").length, 0);
  const changedCount = matches.reduce((s, m) => s + (m.changed ? 1 : 0), 0);
  const PLATE = new Map(Object.entries({
    "Alba": "AB", "Arad": "AR", "Argeș": "AG", "Bacău": "BC", "Bihor": "BH", "Bistrița-Năsăud": "BN", "Botoșani": "BT",
    "Brăila": "BR", "Brașov": "BV", "București": "B", "Buzău": "BZ", "Călărași": "CL", "Caraș-Severin": "CS", "Cluj": "CJ",
    "Constanța": "CT", "Covasna": "CV", "Dâmbovița": "DB", "Dolj": "DJ", "Galați": "GL", "Giurgiu": "GR", "Gorj": "GJ",
    "Harghita": "HR", "Hunedoara": "HD", "Ialomița": "IL", "Iași": "IS", "Ilfov": "IF", "Maramureș": "MM", "Mehedinți": "MH",
    "Mureș": "MS", "Neamț": "NT", "Olt": "OT", "Prahova": "PH", "Sălaj": "SJ", "Satu Mare": "SM", "Sibiu": "SB",
    "Suceava": "SV", "Teleorman": "TR", "Timiș": "TM", "Tulcea": "TL", "Vâlcea": "VL", "Vaslui": "VS", "Vrancea": "VN",
  }).map(([name, code]) => [norm(name), code]));
  const plateOf = (o) => PLATE.get(norm(officialCounty(o))) || null;
  const upcomingStatus = (m) => m.status !== 3 && m.status !== 5;
  function nextDelegation(o) {
    // o.dels e sortat descrescător, deci prima potrivire de la coadă e cea mai apropiată.
    for (let k = o.dels.length - 1; k >= 0; k -= 1) {
      if (o.dels[k].m.day >= todayIso && upcomingStatus(o.dels[k].m)) return o.dels[k];
    }
    return null;
  }
  const nextMatch = (c) => c.matches.find((m) => m.day >= todayIso && upcomingStatus(m)) || null;
  const shortName = (o) => (o.firstName ? `${o.lastName} ${o.firstName.charAt(0)}.` : o.lastName || o.name);

  // ================= activitate (relativ la azi) =================
  const ACTIVE_DAYS = 30;
  const IDLE_DAYS = 45;
  const SPARK_WEEKS = 16;
  const ago = (n) => isoDay(addDays(parseDay(todayIso), -n));
  const thisMonday = isoDay(mondayOf(parseDay(todayIso)));
  function relDay(day) {
    const n = daysBetween(day, todayIso);
    if (n === 0) return "azi";
    if (n === 1) return "ieri";
    if (n > 1 && n < 7) return `acum ${n} zile`;
    return dfShort.format(parseDay(day));
  }
  // Delegări pe săptămână (luni–duminică), ultima valoare = săptămâna curentă.
  function weeklyCounts(dels) {
    const out = new Array(SPARK_WEEKS).fill(0);
    for (const d of dels) {
      const k = Math.floor(daysBetween(thisMonday, d.m.day) / 7);
      if (k <= 0 && k > -SPARK_WEEKS) out[SPARK_WEEKS - 1 + k] += 1;
    }
    return out;
  }
  const sparkLabel = (weeks) => `${fmt(weeks.reduce((s, v) => s + v, 0))} delegări în ultimele ${SPARK_WEEKS} săptămâni, ${fmt(weeks[weeks.length - 1])} în săptămâna curentă`;
  const mainGroup = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || "alt";

  // ================= preferințe (doar în acest browser, fără cont) =================
  const PREF_KEY = "rt.prefs.v1";
  const prefs = (() => {
    try {
      const v = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
      return v && typeof v === "object" ? v : {};
    } catch { return {}; }
  })();
  function setPref(key, value) {
    if (value) prefs[key] = value;
    else delete prefs[key];
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* stocare blocată: preferința ține până la reîncărcare */ }
  }
  const myCounty = () => (typeof prefs.judet === "string" && D.counties.includes(prefs.judet) ? prefs.judet : "");
  const myOfficial = () => (typeof prefs.eu === "string" && bySlug.get(prefs.eu)) || null;

  function scoreText(m) {
    if (m.status === 5) return "anulat";
    if (m.status !== 3 || m.hg == null) return "–";
    if (m.comp.cat === "judetean" && m.hg === 0 && m.ag === 0) return "—";
    return `${m.hg}–${m.ag}`;
  }
  const scoreTitle = (m) => (scoreText(m) === "—" ? "Scorul pare neînregistrat (0–0 la o competiție județeană)" : null);
  const venueText = (m) => [m.stadium, m.town, countyName(m.county)].filter(Boolean).join(", ");

  // ================= filtre comune (ligă, rol, județ) păstrate în adresă =================
  function readShared(q, defLig = LIST_DEFAULT_LIG) {
    return {
      lig: PRESET[q.get("lig")] ? q.get("lig") : defLig,
      rol: GROUP_LABEL[q.get("rol")] ? q.get("rol") : "",
      judet: D.counties.includes(q.get("judet")) ? q.get("judet") : "",
    };
  }
  // Ce filtre „poartă” linkurile din antet și linkurile către profiluri/echipe.
  const shared = { lig: "", rol: "", judet: "" };
  function setShared(F, defLig = LIST_DEFAULT_LIG) {
    shared.lig = F.lig === defLig ? "" : F.lig;
    shared.rol = F.rol || "";
    shared.judet = F.judet || "";
    updateTabs();
  }
  const sharedParams = (F, defLig = LIST_DEFAULT_LIG) => ({ lig: F.lig === defLig ? "" : F.lig, rol: F.rol, judet: F.judet });

  // ================= rutare =================
  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, "");
    const [path, qs] = raw.split("?");
    return { parts: path.split("/").filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(qs || "") };
  }
  function hashFor(path, params) {
    const qs = new URLSearchParams(Object.entries(params || {})
      .filter(([, v]) => v !== "" && v != null && v !== false)).toString();
    return `#/${path}${qs ? `?${qs}` : ""}`;
  }
  // Filtrele schimbă adresa fără intrare nouă în istoric; navigarea între pagini adaugă intrări.
  const replaceQuery = (path, params) => history.replaceState(null, "", hashFor(path, params));
  const officialHref = (o) => hashFor(`arbitru/${o.slug}`, { lig: shared.lig, rol: shared.rol });
  const clubHref = (c) => hashFor(`echipa/${c.slug}`, { lig: shared.lig });
  const compHref = (c) => hashFor("delegari", { lig: presetForCat(c.cat), comp: c.i });
  const matchHref = (m) => `#/meci/${encodeURIComponent(m.key)}`;
  const countyHref = (name) => `#/judet/${slugify(name)}`;

  // ================= componente =================
  const officialLink = (o) => h("a", { href: officialHref(o) }, o.name);
  const clubLink = (c) => (c.slug ? h("a", { href: clubHref(c) }, c.name) : h("span", {}, c.name));
  const catBadge = (cat) => h("span", { class: `badge cat-${cat}`, title: CAT[cat].label }, CAT[cat].short);
  const tile = (label, value, sub) => h("div", { class: "tile" },
    h("div", { class: "tile-label" }, label), h("div", { class: "tile-value" }, value),
    sub ? h("div", { class: "tile-sub" }, sub) : null);
  const section = (id, title, note, ...content) => h("section", { class: "panel", id },
    h("h2", {}, title), note ? h("p", { class: "muted note" }, note) : null, ...content);
  const pageHead = (title, sub) => h("div", { class: "page-head" },
    h("h1", { tabindex: "-1" }, title), sub ? h("p", { class: "muted lead" }, sub) : null);

  function selectField(label, name, value, options, onChange) {
    const opts = options.map((o) => (o.group
      ? h("optgroup", { label: o.group }, o.options.map(([v, t]) => h("option", { value: v, selected: String(v) === String(value) }, t)))
      : h("option", { value: o[0], selected: String(o[0]) === String(value) }, o[1])));
    return h("label", { class: "field" }, h("span", { class: "field-label" }, label),
      h("select", { "data-focus": name, onchange: (e) => onChange(e.target.value) }, opts));
  }
  function segmented(label, name, value, options, onChange) {
    return h("div", { class: "field" }, h("span", { class: "field-label" }, label),
      h("div", { class: "seg", role: "group", "aria-label": label }, options.map(([v, t]) => h("button", {
        type: "button", "data-focus": `${name}:${v}`, "aria-pressed": String(v === value), onclick: () => onChange(v),
      }, t))));
  }
  function leagueChips(current, onPick, counts) {
    return h("div", { class: "chips", role: "group", "aria-label": "Ligă" }, PRESETS.map((p) => h("button", {
      type: "button", class: "chip", "data-focus": `lig:${p.key}`, "aria-pressed": String(p.key === current),
      title: p.title || null, onclick: () => onPick(p.key),
    }, p.label, counts ? h("span", { class: "chip-count" }, fmt(counts[p.key] || 0)) : null)));
  }
  // Filtrele active, fiecare cu buton de eliminare, plus „Resetează filtrele”.
  function activeChips(items, onReset) {
    if (!items.length) return null;
    return h("div", { class: "active-chips", "aria-label": "Filtre active" },
      items.map(([label, remove, key]) => h("button", {
        type: "button", class: "active-chip", "data-focus": `x:${key}`, onclick: remove, "aria-label": `Elimină filtrul ${label}`,
      }, label, h("span", { "aria-hidden": "true" }, " ×"))),
      h("button", { type: "button", class: "btn ghost small", "data-focus": "reset", onclick: onReset }, "Resetează filtrele"));
  }
  // Panou lateral (ecran mare) sau de jos (telefon) pentru filtre avansate și previzualizări.
  let drawerSeq = 0;
  function makeDrawer(title, { onReset = null, cls = "" } = {}) {
    const id = `drawer-${++drawerSeq}`;
    const titleEl = h("h2", { id }, title);
    const body = h("div", { class: "sheet-body" });
    const foot = h("div", { class: "sheet-foot" });
    const el = h("dialog", {
      class: `sheet drawer ${cls}`.trim(), "aria-labelledby": id,
      onclick: (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); },
    },
    h("div", { class: "sheet-head" }, titleEl,
      onReset ? h("button", { type: "button", class: "btn ghost small", onclick: onReset }, "Resetează") : null,
      h("button", { type: "button", class: "btn icon ghost", "aria-label": "Închide", onclick: () => el.close() }, icon("x"))),
    body, foot);
    return { el, titleEl, body, foot, open: () => el.showModal(), close: () => el.close() };
  }
  // Câmp compact pentru bara de unelte: eticheta rămâne pentru cititoarele de ecran, vizual apare o pictogramă.
  function asTool(field, ic) {
    field.classList.add("tool");
    field.querySelector(".field-label")?.classList.add("sr-only");
    if (ic) field.prepend(icon(ic, "ic tool-icon"));
    return field;
  }
  function viewSwitch(name, value, options, onChange) {
    return h("div", { class: "seg seg-icons", role: "group", "aria-label": "Afișare" }, options.map(([v, label, ic]) => h("button", {
      type: "button", "data-focus": `${name}:${v}`, "aria-pressed": String(v === value), title: label, onclick: () => onChange(v),
    }, icon(ic), h("span", { class: "seg-label" }, label))));
  }
  function trendChip(cur, prev, vs) {
    const diff = cur - prev;
    const sign = diff > 0 ? "+" : "−";
    const text = !diff ? "=" : prev >= 10 ? `${sign}${Math.round((Math.abs(diff) * 100) / prev)}%` : `${sign}${fmt(Math.abs(diff))}`;
    return h("span", { class: `trend ${diff > 0 ? "up" : diff < 0 ? "down" : "flat"}`, title: `${fmt(prev)} ${vs}` },
      h("span", { "aria-hidden": "true" }, diff > 0 ? "▲ " : diff < 0 ? "▼ " : ""), text,
      h("span", { class: "sr-only" }, ` (${fmt(prev)} ${vs})`));
  }
  // Cifră-cheie cu pictogramă; cu `prev` arată și tendința față de perioada de comparație.
  function statTile({ ic, label, value, prev = null, vs = "", sub = null, tone = "", onClick = null, pressed = null, title = null }) {
    const kids = [
      h("span", { class: "stat-icon", "aria-hidden": "true" }, icon(ic)),
      h("span", { class: "stat-value" }, fmt(value)),
      h("span", { class: "stat-label" }, label),
      prev != null ? trendChip(value, prev, vs) : sub ? h("span", { class: "stat-sub" }, sub) : null,
    ];
    const cls = ["stat", tone ? `tone-${tone}` : "", onClick ? "tile-btn" : ""].filter(Boolean).join(" ");
    return onClick
      ? h("button", { type: "button", class: cls, title, "aria-pressed": pressed == null ? null : String(pressed), onclick: onClick }, kids)
      : h("div", { class: cls, title }, kids);
  }
  const countyOptions = [["", "Toate județele"], ...D.counties.map((c) => [c, c])];
  const roleOptions = [["", "Toate rolurile"], ...ROLE_GROUPS.filter(([k]) => k !== "alt")];

  // Tabel cu bare: cifra exactă e mereu în coloana alăturată, bara doar o arată vizual.
  // Cu `sort` ({ state: { key, dir }, onChange(key, dir) }), coloanele care au `key` devin sortabile.
  function dataTable(columns, rows, empty = "Nimic de afișat.", sort = null) {
    if (!rows.length) return h("p", { class: "muted" }, empty);
    let list = rows;
    let active = null;
    let dir = "desc";
    if (sort) {
      active = columns.find((c) => c.key && c.key === sort.state.key) || null;
      if (active) {
        dir = sort.state.dir || (active.num ? "desc" : "asc");
        const val = active.sort || active.value;
        const mul = dir === "asc" ? 1 : -1;
        list = [...rows].sort((a, b) => {
          const x = val(a);
          const y = val(b);
          return mul * (typeof x === "string" ? x.localeCompare(y, "ro") : x - y);
        });
      }
    }
    const maxes = columns.map((c) => (c.bar ? Math.max(1e-9, ...list.map(c.value)) : 0));
    const cls = (c, base) => [base, c.opt ? "opt" : "", c.cls || ""].filter(Boolean).join(" ") || null;
    const head = (c) => {
      const attrs = { scope: "col", class: cls(c, c.bar ? "barcol" : c.num ? "num" : ""), title: c.title || null };
      if (!sort || !c.key) return h("th", attrs, c.label);
      const on = active === c;
      return h("th", { ...attrs, "aria-sort": on ? (dir === "asc" ? "ascending" : "descending") : null },
        h("button", { type: "button", class: "sort", "data-focus": `sort:${c.key}`, onclick: () => sort.onChange(c.key, on ? (dir === "asc" ? "desc" : "asc") : "") },
          c.label, on ? h("span", { "aria-hidden": "true" }, dir === "asc" ? " ↑" : " ↓") : null));
    };
    return h("div", { class: "table-wrap" }, h("table", { class: "data" },
      h("thead", {}, h("tr", {}, columns.map(head))),
      h("tbody", {}, list.map((r) => h("tr", {}, columns.map((c, ci) => {
        if (c.bar) {
          const v = c.value(r);
          return h("td", { class: cls(c, "barcol") }, h("div", { class: "bar", "aria-hidden": "true" },
            h("span", { style: `width:${((100 * v) / maxes[ci]).toFixed(1)}%` })));
        }
        const v = c.render ? c.render(r) : c.value(r);
        return h("td", { class: cls(c, c.num ? "num" : "") }, typeof v === "number" ? fmt(v) : v);
      }))))));
  }

  function tabStrip(tabs, current, controls, onSelect) {
    return h("div", {
      class: "tabs-inline", role: "tablist", "aria-label": "Detalii",
      onkeydown: (e) => {
        const i = tabs.findIndex(([k]) => k === current);
        if (e.key === "ArrowRight") onSelect(tabs[(i + 1) % tabs.length][0]);
        if (e.key === "ArrowLeft") onSelect(tabs[(i + tabs.length - 1) % tabs.length][0]);
      },
    }, tabs.map(([k, label]) => h("button", {
      type: "button", role: "tab", "data-focus": `tab:${k}`, "aria-selected": String(current === k),
      "aria-controls": controls, tabindex: current === k ? "0" : "-1", onclick: () => onSelect(k),
    }, label)));
  }

  // ================= grafice SVG (cifrele exacte apar mereu și ca text) =================
  const SVG_NS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, ...kids) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) el.setAttribute(k, v);
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
    return el;
  }
  function columnChart(entries, label) {
    const W = Math.max(entries.length * 46, 240);
    const H = 150;
    const top = 18;
    const bottom = 22;
    const max = Math.max(1, ...entries.map(([, v]) => v));
    const bw = W / Math.max(entries.length, 1);
    return svg("svg", {
      class: "chart", viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img",
      "aria-label": `${label}: ${entries.map(([l, v]) => `${l} ${v}`).join(", ")}`,
    }, entries.map(([l, v], i) => {
      const bh = ((H - top - bottom) * v) / max;
      const x = i * bw + bw * 0.18;
      const w = bw * 0.64;
      const y = H - bottom - bh;
      return svg("g", {},
        svg("rect", { x, y, width: w, height: v ? Math.max(bh, 2) : 0, rx: 3, class: "chart-bar" }),
        svg("text", { x: x + w / 2, y: y - 5, "text-anchor": "middle", class: "chart-val" }, fmt(v)),
        svg("text", { x: x + w / 2, y: H - 6, "text-anchor": "middle", class: "chart-lbl" }, l));
    }));
  }
  function donut(segments, total, centerLabel) {
    const R = 62;
    const r = 40;
    const pt = (rad, ang) => `${(70 + rad * Math.cos(ang)).toFixed(2)} ${(70 + rad * Math.sin(ang)).toFixed(2)}`;
    let a0 = -Math.PI / 2;
    const arcs = segments.filter((sg) => sg.value).map((sg) => {
      const a1 = a0 + Math.min((2 * Math.PI * sg.value) / total, 2 * Math.PI - 1e-4);
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const d = `M ${pt(R, a0)} A ${R} ${R} 0 ${large} 1 ${pt(R, a1)} L ${pt(r, a1)} A ${r} ${r} 0 ${large} 0 ${pt(r, a0)} Z`;
      a0 = a1;
      return svg("path", { d, class: sg.cls });
    });
    return svg("svg", { class: "donut", viewBox: "0 0 140 140", "aria-hidden": "true" }, arcs,
      svg("text", { x: 70, y: 70, "text-anchor": "middle", class: "donut-total" }, fmt(total)),
      svg("text", { x: 70, y: 86, "text-anchor": "middle", class: "donut-sub" }, centerLabel));
  }
  const stackedBar = (segments, total) => h("div", { class: "stack", "aria-hidden": "true" },
    segments.filter((sg) => sg.value).map((sg) => h("span", { class: sg.cls, style: `width:${((100 * sg.value) / total).toFixed(2)}%` })));
  const legend = (segments, total) => h("ul", { class: "legend" }, segments.filter((sg) => sg.value).map((sg) => h("li", {},
    h("span", { class: `swatch ${sg.cls}`, "aria-hidden": "true" }), h("span", {}, sg.label),
    h("span", { class: "num" }, `${fmt(sg.value)} · ${pf.format(sg.value / total)}`))));
  const roleSegments = (dels) => ROLE_GROUPS.map(([g, label]) => ({ label, value: dels.filter((d) => d.group === g).length, cls: `rg-${g}` }));

  // Pictograme (24×24, contur), mereu decorative: textul alăturat poartă sensul.
  const ICONS = {
    search: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4.2-4.2",
    calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    pin: "M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21zM12 12.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    pitch: "M3 5h18v14H3zM12 5v14M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM3 9h3v6H3M21 9h-3v6h3",
    whistle: "M8.5 19a5 5 0 1 1 0-10H21v4h-7.5M8.5 14h.01M10 6 9 3.5",
    users: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.4 3.5 5.2",
    userPlus: "M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21c1-4 3.5-6 7-6 1.5 0 2.8.3 3.9 1M18 14v6M15 17h6",
    pulse: "M3 12h4l3-7 4 14 3-7h4",
    swap: "M4 8h14l-3.5-3.5M20 16H6l3.5 3.5",
    sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
    grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
    clock: "M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM12 7v5l3.5 2",
    table: "M4 5h16v14H4zM4 10h16M4 15h16M10 5v14",
    chev: "M9 6l6 6-6 6",
    x: "M6 6l12 12M18 6 6 18",
    eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  };
  const icon = (name, cls = "ic") => svg("svg", {
    class: cls, viewBox: "0 0 24 24", width: 16, height: 16, fill: "none", stroke: "currentColor", "stroke-width": 2,
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false",
  }, svg("path", { d: ICONS[name] }));

  // Bare mici pe săptămâni; ultima bară (săptămâna curentă) e accentuată.
  function spark(values, label, big = false) {
    const bw = big ? 12 : 5;
    const gap = big ? 4 : 2;
    const H = big ? 40 : 24;
    const W = values.length * (bw + gap) - gap;
    const max = Math.max(1, ...values);
    return svg("svg", { class: "spark", viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": label },
      values.map((v, i) => {
        const bh = v ? Math.max(3, (H * v) / max) : 1.5;
        return svg("rect", { x: i * (bw + gap), y: H - bh, width: bw, height: bh, rx: 1, class: !v ? "spark-zero" : i === values.length - 1 ? "spark-now" : "spark-bar" });
      }));
  }
  const GROUP_ABBR = { central: "Arb", asistent: "Asist", var: "VAR", rezerva: "Rez", observator: "Obs", delegat: "Del", alt: "Alt" };
  const initials = (o) => `${o.lastName.charAt(0)}${o.firstName.charAt(0)}`.toLocaleUpperCase("ro-RO") || "?";
  const avatar = (o, g, size = "") => h("span", { class: `avatar av-${g} ${size}`.trim(), "aria-hidden": "true" }, initials(o));
  // Distribuția pe roluri: bară stivuită plus primele trei roluri cu cifra exactă.
  function roleMix(counts, total) {
    const segs = ROLE_GROUPS.map(([g, label]) => ({ g, label, value: counts[g] || 0, cls: `rg-${g}` })).filter((s) => s.value);
    return h("div", { class: "rolemix" }, stackedBar(segs, total),
      h("span", { class: "rolemix-text" }, [...segs].sort((a, b) => b.value - a.value).slice(0, 3).map((s) => h("span", { class: "rm-item", title: s.label },
        h("i", { class: `dot rg-${s.g}`, "aria-hidden": "true" }), `${GROUP_ABBR[s.g]} ${fmt(s.value)}`))));
  }

  // ================= calendar (.ics) cu delegările viitoare =================
  function icsFor(o) {
    const up = o.dels.filter((d) => d.m.day >= todayIso && upcomingStatus(d.m)).reverse();
    if (!up.length) return null;
    const esc = (t) => String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
    const enc = new TextEncoder();
    // RFC 5545: rânduri de cel mult 75 de octeți, continuate cu un spațiu.
    const fold = (line) => {
      const parts = [];
      let cur = "";
      let bytes = 0;
      for (const ch of line) {
        const b = enc.encode(ch).length;
        if (bytes + b > 73) { parts.push(cur); cur = " "; bytes = 1; }
        cur += ch;
        bytes += b;
      }
      parts.push(cur);
      return parts.join("\r\n");
    };
    // Ora publicată de FRF e ora României; o scriem ca oră locală (fără fus), cum o vede utilizatorul.
    const local = (date, plusMin = 0) => {
      const x = new Date(`${date.slice(0, 10)}T${date.slice(11, 16) || "00:00"}:00`);
      x.setMinutes(x.getMinutes() + plusMin);
      return `${isoDay(x).replace(/-/g, "")}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
    };
    const now = new Date();
    const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Transparenta arbitri//RO", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      `X-WR-CALNAME:${esc(`Delegări ${o.name}`)}`];
    for (const d of up) {
      const m = d.m;
      lines.push("BEGIN:VEVENT", `UID:${m.key}-${o.slug}@transparenta-arbitri`, `DTSTAMP:${stamp}`,
        `DTSTART:${local(m.date)}`, `DTEND:${local(m.date, 120)}`,
        `SUMMARY:${esc(`${roleLabel(d.role)} · ${m.home.name} – ${m.away.name}`)}`,
        venueText(m) ? `LOCATION:${esc(venueText(m))}` : null,
        `DESCRIPTION:${esc([compLabel(m.comp), ...m.dels.map((x) => `${roleLabel(x.role)}: ${x.o.name}`)].join("\n"))}`,
        "END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    return `${lines.filter(Boolean).map(fold).join("\r\n")}\r\n`;
  }
  function icsButton(o, cls = "btn") {
    const has = !!nextDelegation(o);
    return h("button", {
      type: "button", class: cls, disabled: !has, title: has ? "Descarcă delegările viitoare ca fișier de calendar" : "Nicio delegare viitoare publicată",
      onclick: () => {
        const text = icsFor(o);
        if (!text) return;
        const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
        const a = h("a", { href: url, download: `delegari-${o.slug}.ics` });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    }, "Adaugă în calendar");
  }

  const isHl = (d, { hlCounty = -1, hlOfficial = null, hlWords = null } = {}) => (hlCounty >= 0 && d.o.county === hlCounty)
    || d.o === hlOfficial || (!!hlWords && hlWords.length > 0 && hlWords.every((w) => d.o.normName.includes(w)));
  // Pe telefon, cardul arată arbitrii de teren și oficialii evidențiați; ceilalți se deschid cu „+N”.
  const foldable = (d, ctx) => !PRIMARY_GROUPS.has(d.group) && !isHl(d, ctx);
  const CHANGE_KIND = {
    inlocuit: ["Înlocuit", "warn"], retras: ["Retras", "bad"], adaugat: ["Adăugat", "ok"],
    rol: ["Rol schimbat", "warn"], corectie: ["Nume corectat", ""],
  };
  const liveChanges = (m) => m.changes.filter((e) => e.kind !== "corectie");
  function changeTitle(e) {
    const when = dfDM.format(parseDay(e.at));
    if (e.kind === "inlocuit") return `În locul lui ${e.from.name}, ${when}`;
    if (e.kind === "rol") return `${roleLabel(e.fromRole)} → ${roleLabel(e.role)}, ${when}`;
    return `${CHANGE_KIND[e.kind][0]} ${when}`;
  }
  const changeMark = (e) => h("span", { class: `cmark ${CHANGE_KIND[e.kind][1]}`.trim(), title: changeTitle(e) }, CHANGE_KIND[e.kind][0]);
  // Tipurile de modificare ale unui meci, câte o etichetă colorată pentru fiecare.
  function changeFlags(m) {
    const kinds = [...new Set(liveChanges(m).map((e) => e.kind))];
    return kinds.length ? h("span", { class: "flags" }, kinds.map((k) => h("span", { class: `badge ${CHANGE_KIND[k][1]}`.trim() }, CHANGE_KIND[k][0]))) : null;
  }
  // Brigada, cu modificările marcate pe rând: cine a fost adăugat sau înlocuit și cine a fost retras (tăiat).
  function crewList(m, ctx = {}) {
    const marks = new Map(liveChanges(m).filter((e) => e.to).map((e) => [e.to, e]));
    const roleCell = (role, cls) => h("dt", { class: cls }, h("span", { class: "role-long" }, roleLabel(role)),
      h("span", { class: "role-short", "aria-hidden": "true" }, roleAbbr(role)));
    const plate = (o) => {
      const county = officialCounty(o);
      return county ? h("abbr", { class: "cc", title: county }, plateOf(o) || county) : null;
    };
    return h("dl", { class: "crew" },
      m.dels.map((d) => {
        const fold = foldable(d, ctx) ? "extra" : null;
        const e = marks.get(d.o);
        return [roleCell(d.role, fold),
          h("dd", { class: [fold, isHl(d, ctx) ? "hl" : null].filter(Boolean).join(" ") || null },
            h("span", { class: "crew-name" }, officialLink(d.o), e ? changeMark(e) : null), plate(d.o))];
      }),
      liveChanges(m).filter((e) => e.kind === "retras").map((e) => [roleCell(e.role, "gone"),
        h("dd", { class: "gone" }, h("span", { class: "crew-name" }, h("s", {}, officialLink(e.from)), changeMark(e)), plate(e.from))]));
  }
  // Brigada pe un rând: „Arb Ioniță E. · A1 Dobre V. · A2 Anghel L.”, cu oficialii evidențiați marcați.
  function crewInline(m, ctx = {}, { all = false, links = false } = {}) {
    const list = all ? m.dels : m.dels.filter((d) => PRIMARY_GROUPS.has(d.group) || isHl(d, ctx));
    return h("span", { class: "crew-inline" }, list.map((d, k) => [k ? " · " : "",
      h("span", { class: isHl(d, ctx) ? "ci hl" : "ci" }, h("span", { class: "ci-role" }, roleAbbr(d.role)), " ",
        links ? h("a", { href: officialHref(d.o) }, shortName(d.o)) : shortName(d.o))]));
  }
  const changeBadge = (e) => h("span", { class: `badge ${CHANGE_KIND[e.kind][1]}`.trim() }, CHANGE_KIND[e.kind][0]);
  function changeWhat(e) {
    if (e.kind === "rol") return [officialLink(e.to), `: ${roleLabel(e.fromRole)} → ${roleLabel(e.role)}`];
    if (e.kind === "retras") return [`${roleLabel(e.role)}: `, officialLink(e.from)];
    if (e.kind === "adaugat") return [`${roleLabel(e.role)}: `, officialLink(e.to)];
    return [`${roleLabel(e.role)}: `, officialLink(e.from), " → ", officialLink(e.to)];
  }
  const changesNote = (m) => (m.changed ? h("div", { class: "changes" }, h("strong", {}, "Brigadă modificată după publicare: "),
    liveChanges(m).map((e, k) => [k ? "; " : "", `${CHANGE_KIND[e.kind][0].toLowerCase()} `,
      ...changeWhat(e), ` (${dfDM.format(parseDay(e.at))})`])) : null);
  const involves = (e, ci) => [e.from, e.to].some((o) => o && o.county === ci) || e.m.dels.some((d) => d.o.county === ci);
  function changeItem(e, withMatch = true) {
    return h("li", {},
      h("div", {}, changeBadge(e), " ", ...changeWhat(e)),
      withMatch ? h("div", { class: "small muted" }, catBadge(e.m.comp.cat), " ",
        h("a", { href: matchHref(e.m) }, `${e.m.home.name} – ${e.m.away.name}`),
        ` · ${dfDM.format(parseDay(e.m.day))}, ${e.m.time} · detectat ${dfDM.format(parseDay(e.at))}`) : null);
  }

  // Golurile pe echipă, doar pentru meciurile terminate (0–0 la AJF = scor neînregistrat, afișat „—”).
  function goals(m) {
    if (m.status !== 3 || m.hg == null) return null;
    return scoreText(m) === "—" ? ["—", "—"] : [m.hg, m.ag];
  }
  // Ierarhia cardului: meciul (echipele) > competiție și oră > brigadă > stadion.
  function matchCard(m, ctx = {}) {
    const venue = venueText(m);
    const folded = m.dels.filter((d) => foldable(d, ctx));
    const g = goals(m);
    const lead = g && typeof g[0] === "number" ? Math.sign(g[0] - g[1]) : 0;
    const team = (c, n, won) => h("div", { class: `mc-team${won ? " won" : ""}` }, clubLink(c),
      g ? h("span", { class: "mc-goals", title: scoreTitle(m) }, String(n)) : null);
    return h("article", { class: ["card", "mcard", m.changed ? "changed" : "", m.status === 5 ? "cancelled" : ""].filter(Boolean).join(" ") },
      h("div", { class: "mc-top" },
        h("span", { class: "mc-time" }, m.time),
        catBadge(m.comp.cat),
        h("a", { class: "mc-comp", href: compHref(m.comp), title: [compLabel(m.comp), m.series].filter(Boolean).join(" · ") },
          [compLabel(m.comp), m.series].filter(Boolean).join(" · ")),
        m.status === 5 ? h("span", { class: "badge bad" }, "Anulat / amânat") : null,
        changeFlags(m)),
      h("div", { class: "mc-teams" }, team(m.home, g && g[0], lead > 0), team(m.away, g && g[1], lead < 0)),
      crewList(m, ctx),
      changesNote(m),
      h("div", { class: "mc-foot" },
        h("span", { class: "mc-venue", title: venue || null }, venue ? [icon("pin"), h("span", {}, venue)] : null),
        folded.length ? h("button", {
          type: "button", class: "btn ghost small crew-more", "aria-expanded": "false",
          onclick: (e) => e.currentTarget.setAttribute("aria-expanded", String(e.currentTarget.closest(".card").classList.toggle("show-all"))),
        }, `+${folded.length} ${[...new Set(folded.map((d) => roleAbbr(d.role)))].join(", ")}`) : null,
        h("a", { class: "match-link", href: matchHref(m), "aria-label": `Pagina meciului ${m.home.name} – ${m.away.name}` }, "Meci", icon("chev"))));
  }
  // Rând compact care se deschide cu brigada completă.
  function matchRow(m, { lead, extra, ctx = {} }) {
    const venue = venueText(m);
    return h("li", { class: `mrow${m.changed ? " changed" : ""}` }, h("details", {},
      h("summary", {},
        h("span", { class: "mrow-lead" }, lead),
        catBadge(m.comp.cat),
        h("span", { class: "mrow-teams" }, `${m.home.name} – ${m.away.name}`),
        h("span", { class: "score", title: scoreTitle(m) }, scoreText(m)),
        h("span", { class: "mrow-extra" }, extra || ""),
        changeFlags(m)),
      h("div", { class: "mrow-body" },
        h("div", { class: "muted small" }, h("a", { href: compHref(m.comp) }, compLabel(m.comp)),
          ` · ${cap(dfDayLong.format(parseDay(m.day)))}, ${m.time}`, venue ? ` · ${venue}` : ""),
        h("div", { class: "small" }, clubLink(m.home), " – ", clubLink(m.away)),
        crewList(m, ctx), changesNote(m),
        h("a", { class: "match-link small", href: matchHref(m) }, "Pagina meciului ›"))));
  }
  const centralOf = (m) => m.dels.find((d) => d.group === "central");
  function monthGroups(dels, rowFor) {
    const groups = new Map();
    for (const d of dels) {
      const key = d.m.day.slice(0, 7);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(d);
    }
    return [...groups].map(([key, list]) => h("section", { class: "month" },
      h("h3", { class: "month-title" }, `${cap(dfMonth.format(parseDay(`${key}-01`)))} · ${fmt(list.length)}`),
      h("ul", { class: "mlist" }, list.map(rowFor))));
  }

  // ================= Acasă =================
  function viewHome() {
    document.title = "Transparență arbitri — delegările oficialilor din fotbalul românesc";
    const countyBox = h("div", { class: "hero-county" });
    const quickBox = h("div");
    const meBox = h("div");
    const body = h("div", { class: "home-grid" });
    const within = (list, [a, b]) => list.filter((m) => m.day >= a && m.day < b);

    // Cu județ ales: meciurile cu cel puțin un oficial din județ, din toate ligile; altfel competițiile naționale.
    function scopeFor(ci) {
      return ci >= 0
        ? matches.filter((m) => m.dels.some((d) => d.o.county === ci))
        : matches.filter((m) => PRESET[LIST_DEFAULT_LIG].set.has(m.comp.cat));
    }

    function meCard() {
      const o = myOfficial();
      if (!o) {
        if (prefs.hideEuPrompt) return null;
        return h("section", { class: "panel me-card me-prompt" },
          h("p", {}, h("strong", {}, "Ești arbitru, asistent, observator sau delegat? "),
            "Caută-ți numele, deschide profilul și apasă „Acesta sunt eu”. Următoarea ta delegare va apărea aici la fiecare vizită."),
          h("button", { type: "button", class: "btn ghost small", onclick: () => { setPref("hideEuPrompt", "1"); put(meBox, meCard()); } }, "Ascunde"));
      }
      const next = nextDelegation(o);
      const last = o.dels.find((d) => d.m.day < todayIso || d.m.status === 3);
      return h("section", { class: "panel me-card", "aria-labelledby": "me-title" },
        h("div", { class: "me-head" },
          h("h2", { id: "me-title" }, h("span", { class: "kicker" }, "Eu · "), officialLink(o)),
          h("span", { class: "muted small" }, [officialCounty(o) ? `CJA ${officialCounty(o)}` : null, `${fmt(o.count)} meciuri în sezon`].filter(Boolean).join(" · ")),
          next ? icsButton(o, "btn small") : null,
          h("button", { type: "button", class: "btn ghost small", onclick: () => { setPref("eu", ""); put(meBox, meCard()); } }, "Nu sunt eu")),
        next
          ? [h("p", { class: "me-next" }, h("span", { class: "kicker" }, "Următoarea delegare "),
            h("strong", {}, `${cap(dfDayLong.format(parseDay(next.m.day)))}, ${next.m.time}`), ` · ${roleLabel(next.role)}`),
          matchCard(next.m, { hlOfficial: o })]
          : h("p", { class: "muted" }, "Nicio delegare viitoare publicată încă.",
            last ? ` Ultima: ${dfShort.format(parseDay(last.m.day))}, ${last.m.home.name} – ${last.m.away.name} (${roleLabel(last.role)}).` : ""));
    }

    function countyPanel(county, ci, list) {
      if (ci < 0) {
        return h("section", { class: "panel" }, h("h2", {}, "Județul tău"),
          h("p", { class: "muted" }, "Alege-ți județul din câmpul „Județul meu” de mai sus. Scurtăturile și listele de pe această pagină se vor limita atunci la oficialii din județul tău. Alegerea rămâne salvată doar în acest browser."));
      }
      const span = periodRange("sapt");
      const week = within(list, span);
      return h("section", { class: "panel" },
        h("h2", {}, `${county} · săptămâna ${weekLabel(parseDay(span[0]))}`),
        h("div", { class: "tiles tiles-4" },
          tile("Meciuri", fmt(week.length)),
          tile("Delegări", fmt(week.reduce((s, m) => s + m.dels.length, 0))),
          tile("Oficiali delegați", fmt(new Set(week.flatMap((m) => m.dels.map((d) => d.o))).size)),
          tile("Modificate", fmt(week.filter((m) => m.changed).length))),
        h("p", { class: "muted small" }, `Meciurile la care e delegat cel puțin un oficial din ${county}.`),
        h("div", { class: "link-row" },
          h("a", { class: "btn", href: hashFor("delegari", { p: "sapt", judet: county, lig: "toate" }) }, `Delegările din ${county} ›`),
          h("a", { class: "btn ghost", href: countyHref(county) }, `Pagina județului ${county} ›`)));
    }

    function upcomingPanel(county, ci, list) {
      const lig = county ? "toate" : "";
      const horizon = isoDay(addDays(parseDay(todayIso), 14));
      let pool = list.filter((m) => m.day >= todayIso && m.day < horizon && m.status !== 5);
      const upcoming = pool.length > 0;
      if (!upcoming) pool = list.filter((m) => m.day < todayIso);
      const allDays = [...new Set(pool.map((m) => m.day))].sort();
      const days = upcoming ? allDays.slice(0, 3) : allDays.slice(-3).reverse();
      let left = 8;
      const groups = [];
      for (const day of days) {
        if (!left) break;
        const ms = pool.filter((m) => m.day === day)
          .sort((a, b) => CAT[a.comp.cat].order - CAT[b.comp.cat].order || a.time.localeCompare(b.time));
        const take = ms.slice(0, left);
        left -= take.length;
        groups.push([day, take, ms.length]);
      }
      return h("section", { class: "panel" },
        h("h2", {}, upcoming ? "Următoarele delegări" : "Cele mai recente delegări"),
        upcoming ? null : h("p", { class: "muted small" }, "Nu sunt delegări publicate pentru zilele următoare. De obicei apar cu 1–2 zile înainte de meci."),
        groups.length
          ? groups.map(([day, ms, total]) => h("div", { class: "month" },
            h("h3", { class: "month-title" }, cap(dfDayLong.format(parseDay(day)))),
            h("ul", { class: "mlist" }, ms.map((m) => matchRow(m, {
              lead: m.time, extra: centralOf(m) ? centralOf(m).o.name : "", ctx: { hlCounty: ci },
            }))),
            total > ms.length ? h("a", { class: "small more-link", href: hashFor("delegari", { zi: day, judet: county, lig }) },
              `încă ${fmt(total - ms.length)} meciuri în această zi ›`) : null))
          : h("p", { class: "muted" }, "Nicio delegare."),
        h("a", { class: "btn", href: hashFor("delegari", { judet: county, lig }) }, "Toate delegările ›"));
    }

    function changesPanel(ci) {
      const mine = ci >= 0 ? changeEvents.filter((e) => involves(e, ci)) : changeEvents;
      const shown = (mine.length ? mine : changeEvents).slice(0, 5);
      return h("section", { class: "panel" },
        h("h2", {}, "Ultimele modificări"),
        ci >= 0 && !mine.length && changeEvents.length ? h("p", { class: "muted small" }, "Nicio modificare la oficialii din județul tău. Mai jos, cele din toată țara.") : null,
        shown.length ? h("ul", { class: "feed" }, shown.map((e) => changeItem(e)))
          : h("p", { class: "muted" }, "Nicio modificare detectată încă."),
        h("p", { class: "muted small" }, "Comparăm brigada fiecărui meci la fiecare actualizare a datelor."),
        changeEvents.length ? h("a", { class: "btn ghost small", href: hashFor("delegari/modificari", { judet: ci >= 0 && mine.length ? D.counties[ci] : "" }) },
          `Toate modificările (${fmt(ci >= 0 && mine.length ? mine.length : changeEvents.length)}) ›`) : null);
    }

    function topPanel(county, ci) {
      if (ci < 0) return null;
      const top = officials.filter((o) => o.county === ci && o.count)
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ro")).slice(0, 5);
      return h("section", { class: "panel" }, h("h2", {}, `Cei mai activi · ${county}`),
        top.length ? h("ol", { class: "ranklist" }, top.map((o) => h("li", {},
          h("span", { class: "rank-row" }, officialLink(o), h("span", { class: "num" }, fmt(o.count))))))
          : h("p", { class: "muted" }, "Niciun oficial cu delegări în acest sezon."),
        h("a", { class: "btn ghost small", href: hashFor("oficiali", { judet: county, lig: "toate" }) }, "Toți oficialii ›"));
    }

    function update() {
      const county = myCounty();
      const ci = D.counties.indexOf(county);
      const list = scopeFor(ci);
      const lig = county ? "toate" : "";
      rebuild(countyBox, () => selectField("Județul meu", "my-county", county, [["", "Toată țara"], ...D.counties.map((c) => [c, c])],
        (v) => { setPref("judet", v); updateTabs(); update(); }));
      rebuild(quickBox, () => h("div", { class: "quick", role: "group", "aria-label": county ? `Scurtături pentru ${county}` : "Scurtături" },
        ["azi", "maine", "weekend", "sapt"].map((k) => h("a", { href: hashFor("delegari", { p: k, judet: county, lig }) },
          PERIOD_LABEL[k], h("span", { class: "chip-count" }, fmt(within(list, periodRange(k)).length)))),
        h("a", { href: hashFor("delegari/modificari", { judet: county }) },
          "Modificări", h("span", { class: "chip-count" }, fmt(ci >= 0 ? changeEvents.filter((e) => involves(e, ci)).length : changeEvents.length)))));
      put(meBox, meCard());
      rebuild(body, () => [
        h("div", { class: "home-main" }, countyPanel(county, ci, list), upcomingPanel(county, ci, list)),
        h("div", { class: "home-side" }, changesPanel(ci), topPanel(county, ci)),
      ]);
    }

    const generated = new Date(dataAt);
    const ageDays = (Date.now() - generated) / 864e5;
    update();
    return h("div", { class: "home" },
      h("section", { class: "hero" },
        h("h1", { tabindex: "-1" }, "Delegările și activitatea oficialilor din fotbalul românesc"),
        h("p", { class: "hero-lead" }, "Cine arbitrează, unde și când: delegările publice FRF, cu istoric, modificări și statistici."),
        h("div", { class: "hero-row" }, h("div", { class: "hero-search" }, makeSearch("hero-q", "Caută arbitru, echipă, competiție sau județ")), countyBox),
        quickBox),
      meBox,
      h("div", { class: "tiles tiles-4" },
        tile("Meciuri cu delegări", fmt(matches.length)),
        tile("Delegări", fmt(D.delegations.length)),
        tile("Oficiali", fmt(officials.length)),
        tile("Competiții", fmt(competitions.length))),
      h("p", { class: `muted small freshness${ageDays > 2 ? " stale" : ""}` },
        `Sezonul ${D.season} · actualizat ${dfShort.format(generated)}, ${dataAt.slice(11, 16)}`,
        ageDays > 2 ? ` · datele au ${fmt(Math.floor(ageDays))} zile, delegările mai noi pot lipsi` : ""),
      body);
  }

  // ================= Delegări =================
  const DAY_VIEWS = [["carduri", "Carduri", "grid"], ["lista", "Listă", "list"], ["cronologic", "Cronologic", "clock"]];
  const QUICK_PERIODS = ["azi", "maine", "weekend", "sapt", "sapt1"];
  // Text normalizat pentru căutarea în delegări: echipe, competiție, stadion, localitate și brigadă.
  const matchText = (m) => (m.text ??= [m.home.norm, m.away.norm, norm(compLabel(m.comp)), norm(m.stadium), norm(m.town),
    ...m.dels.map((d) => d.o.normName)].join(" | "));
  const searchWords = (s) => norm(s).trim().split(/\s+/).filter(Boolean);

  function viewDelegations(q) {
    const F = readShared(q);
    const savedView = DAY_VIEWS.some(([k]) => k === prefs.vedere) ? prefs.vedere : null;
    const st = {
      q: q.get("q") || "",
      comp: competitions[q.get("comp")] ? q.get("comp") : "",
      mod: q.get("mod") === "loc" ? "loc" : "oficiali",
      vedere: DAY_VIEWS.some(([k]) => k === q.get("vedere")) ? q.get("vedere") : savedView,
      modif: q.get("modif") === "1",
      from: "", to: "", zi: "all", openGroups: {},
    };
    if (st.comp && !PRESET[F.lig].set.has(competitions[st.comp].cat)) F.lig = presetForCat(competitions[st.comp].cat);
    const phone = isPhone();
    const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");

    // Toate meciurile care trec de filtre (inclusiv căutarea), fără restricția de perioadă.
    function scope(lig = F.lig) {
      const cats = PRESET[lig].set;
      const ci = D.counties.indexOf(F.judet);
      const words = searchWords(st.q);
      return matches.filter((m) => cats.has(m.comp.cat)
        && (!st.comp || String(m.comp.i) === st.comp)
        && (ci < 0 || (st.mod === "loc" ? m.county === ci : m.dels.some((d) => d.o.county === ci)))
        && (!st.modif || m.changed)
        && (!words.length || words.every((w) => matchText(m).includes(w))));
    }
    const within = (list, a, b) => list.filter((m) => m.day >= a && m.day < b);
    const inWindow = (list) => (st.zi === "all" ? within(list, st.from, st.to) : list.filter((m) => m.day === st.zi));
    function defaultDay(list) {
      if (!list.length) return todayIso;
      const next = list.find((m) => m.day >= todayIso);
      return next ? next.day : list[list.length - 1].day;
    }
    function setRange(from, to, zi) {
      st.from = from;
      st.to = to;
      st.zi = daysBetween(from, to) === 1 ? from : zi;
    }
    function setWeekOf(day, zi) {
      const mon = mondayOf(parseDay(day));
      setRange(isoDay(mon), isoDay(addDays(mon, 7)), zi);
    }
    function goDefault() {
      const day = defaultDay(scope());
      setWeekOf(day, day);
    }
    function pickPeriod(key) {
      const [a, b] = periodRange(key);
      setRange(a, b, "all");
    }
    const qz = q.get("zi");
    if (periodRange(q.get("p"))) pickPeriod(q.get("p"));
    else if (isIso(q.get("de")) && isIso(q.get("pana"))) {
      const [a, b] = [q.get("de"), q.get("pana")].sort();
      setRange(a, isoDay(addDays(parseDay(b), 1)), "all");
    } else if (isIso(qz)) setWeekOf(qz, qz);
    else if (isIso(q.get("sapt"))) setWeekOf(q.get("sapt"), "all");
    else goDefault();
    if (isIso(qz) && qz >= st.from && qz < st.to) st.zi = qz;

    function unit() {
      const n = daysBetween(st.from, st.to);
      const f = parseDay(st.from);
      if (n === 1) return "zi";
      if (n === 3 && f.getDay() === 5) return "weekend";
      if (n === 7 && f.getDay() === 1) return "sapt";
      if (f.getDate() === 1 && st.to === isoDay(new Date(f.getFullYear(), f.getMonth() + 1, 1))) return "luna";
      return "interval";
    }
    const activePeriod = () => (PERIODS.find((p) => {
      const [a, b] = periodRange(p.key);
      return a === st.from && b === st.to;
    }) || {}).key || "";
    const spanOf = () => spanLabel(parseDay(st.from), addDays(parseDay(st.to), -1));
    function rangeLabel() {
      const u = unit();
      const f = parseDay(st.from);
      if (u === "zi") return cap(dfDayLong.format(f));
      if (u === "luna") return cap(dfMonth.format(f));
      return `${u === "weekend" ? "Weekend " : ""}${spanOf()}`;
    }
    // Perioada de aceeași lungime, înainte (dir = 1) sau înapoi (dir = -1); weekendul sare o săptămână.
    function stepRange(dir) {
      const f = parseDay(st.from);
      const u = unit();
      if (u === "luna") return [isoDay(new Date(f.getFullYear(), f.getMonth() + dir, 1)), isoDay(new Date(f.getFullYear(), f.getMonth() + dir + 1, 1))];
      const step = u === "weekend" ? 7 : daysBetween(st.from, st.to);
      return [isoDay(addDays(f, dir * step)), isoDay(addDays(parseDay(st.to), dir * step))];
    }
    function shift(dir, list) {
      const [from, to] = stepRange(dir);
      const first = within(list, from, to)[0];
      setRange(from, to, st.zi === "all" || !first ? "all" : first.day);
      update();
    }
    // Comparația pentru tendințe: o zi se compară cu aceeași zi de săptămâna trecută, restul cu perioada anterioară.
    function prevWindow() {
      if (st.zi !== "all") {
        const d = addDays(parseDay(st.zi), -7);
        return [isoDay(d), isoDay(addDays(d, 1))];
      }
      return stepRange(-1);
    }
    const windowText = ([a, b]) => (daysBetween(a, b) === 1 ? dfDM.format(parseDay(a))
      : `${dfDM.format(parseDay(a))} – ${dfDM.format(addDays(parseDay(b), -1))}`);
    function resetFilters() {
      F.lig = LIST_DEFAULT_LIG;
      F.judet = "";
      st.comp = "";
      st.mod = "oficiali";
      st.modif = false;
      st.q = "";
      searchInput.value = "";
      update();
    }

    // Bara lipită: căutarea rămâne același element (nu se reconstruiește), ca tastarea să nu fie întreruptă.
    let typing = 0;
    const searchInput = h("input", {
      type: "search", value: st.q, autocomplete: "off", "aria-label": "Caută în delegări",
      placeholder: phone ? "Caută echipă, arbitru…" : "Caută echipă, arbitru, competiție sau stadion",
      oninput: (e) => { st.q = e.target.value; clearTimeout(typing); typing = setTimeout(update, 150); },
    });
    const toolFields = h("div", { class: "tool-fields" });
    const filtersLabel = h("span");
    const filtersBtn = h("button", { type: "button", class: "btn tool-btn", "aria-haspopup": "dialog", onclick: () => drawer.open() },
      icon("sliders"), filtersLabel);
    const periodRow = h("div", { class: "chips periods", role: "group", "aria-label": "Perioadă" });
    const dayRow = h("div", { class: "dayrow" });
    const qbar = h("div", { class: "qbar" },
      h("div", { class: "toolbar" }, h("label", { class: "tsearch" }, icon("search"), searchInput), toolFields, filtersBtn),
      periodRow, dayRow);
    const activeBox = h("div", { class: "active-line" });
    const overview = h("div", { class: "overview" });
    const aside = h("aside", { class: "dl-aside", "aria-label": "Pe scurt" });
    const resultsHead = h("div", { class: "results-head" });
    const results = h("div", { class: "results" });
    const drawer = makeDrawer("Filtre avansate", { onReset: resetFilters });
    const drawerGo = h("button", { type: "button", class: "btn primary", onclick: () => drawer.close() });
    drawer.foot.append(drawerGo);

    function groupIsOpen(cat) {
      if (cat in st.openGroups) return st.openGroups[cat];
      const p = PRESET[F.lig];
      return !((cat === "judetean" || cat === "juniori") && p.cats.some((c) => SENIOR.includes(c)));
    }
    function categoryGroups(ms, ctx, view) {
      const byCat = new Map();
      for (const m of ms) {
        if (!byCat.has(m.comp.cat)) byCat.set(m.comp.cat, []);
        byCat.get(m.comp.cat).push(m);
      }
      const body = (list) => (view === "carduri"
        ? h("div", { class: "cards" }, list.map((m) => matchCard(m, ctx)))
        : h("ul", { class: "mlist dense" }, list.map((m) => matchRow(m, { lead: m.time, extra: crewInline(m, ctx), ctx }))));
      // O singură categorie în zi: antetul de grup n-ar adăuga nimic, insigna e deja pe fiecare meci.
      if (byCat.size === 1) return [body(ms)];
      return [...byCat].sort((a, b) => CAT[a[0]].order - CAT[b[0]].order).map(([cat, list]) => h("details", {
        class: "group", open: groupIsOpen(cat), ontoggle: (e) => { st.openGroups[cat] = e.target.open; },
      },
      h("summary", {}, catBadge(cat), h("span", { class: "group-title" }, CAT[cat].label),
        h("span", { class: "muted" }, `${fmt(list.length)} ${list.length === 1 ? "meci" : "meciuri"}`),
        list.some((m) => m.changed) ? h("span", { class: "badge warn" }, `${fmt(list.filter((m) => m.changed).length)} modificate`) : null),
      body(list)));
    }
    // Cronologic: o axă verticală pe ore de start; arată încărcarea pe intervale și suprapunerile.
    function timeline(ms, ctx) {
      const slots = new Map();
      const sorted = [...ms].sort((a, b) => a.time.localeCompare(b.time) || CAT[a.comp.cat].order - CAT[b.comp.cat].order);
      for (const m of sorted) {
        if (!slots.has(m.time)) slots.set(m.time, []);
        slots.get(m.time).push(m);
      }
      const item = (m) => {
        const g = goals(m);
        return h("li", { class: `tl-item${m.changed ? " changed" : ""}` },
          h("div", { class: "tl-head" }, catBadge(m.comp.cat),
            h("a", { class: "tl-teams", href: matchHref(m) }, `${m.home.name} – ${m.away.name}`),
            g ? h("span", { class: "score" }, `${g[0]}–${g[1]}`) : null, changeFlags(m)),
          h("div", { class: "tl-meta" }, [compLabel(m.comp), m.town].filter(Boolean).join(" · ")),
          crewInline(m, ctx, { all: true, links: true }));
      };
      return h("ol", { class: "timeline" }, [...slots].map(([time, list]) => h("li", { class: "slot" },
        h("div", { class: "slot-time" }, h("strong", {}, time), h("span", { class: "muted small" }, `${fmt(list.length)} ${list.length === 1 ? "meci" : "meciuri"}`)),
        h("ul", { class: "tl-list" }, list.map(item)))));
    }
    const dayBody = (ms, ctx, view) => (view === "cronologic" ? [timeline(ms, ctx)] : categoryGroups(ms, ctx, view));
    function intervalForm() {
      const de = h("input", { type: "date", "data-focus": "de", value: st.from, required: true });
      const pana = h("input", { type: "date", "data-focus": "pana", value: isoDay(addDays(parseDay(st.to), -1)), required: true });
      return h("form", {
        class: "interval",
        onsubmit: (e) => {
          e.preventDefault();
          if (!isIso(de.value) || !isIso(pana.value)) return;
          const [a, b] = [de.value, pana.value].sort();
          setRange(a, isoDay(addDays(parseDay(b), 1)), "all");
          update();
        },
      }, h("label", { class: "field" }, h("span", { class: "field-label" }, "De la"), de),
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Până la"), pana),
      h("button", { type: "submit", class: "btn" }, "Aplică"));
    }
    // ‹ zilele perioadei, fiecare cu numărul de meciuri › — sau doar eticheta, pentru o zi sau o perioadă lungă.
    function rangeNav(list, inRange) {
      const minDay = list.length ? list[0].day : st.from;
      const maxDay = list.length ? list[list.length - 1].day : st.from;
      const n = daysBetween(st.from, st.to);
      const days = n > 1 && n <= 31 ? Array.from({ length: n }, (_, k) => addDays(parseDay(st.from), k)) : [];
      const tab = (key, name, cnt, extra = {}) => h("button", {
        type: "button", class: `dtab${key === todayIso ? " today" : ""}`, "data-focus": `zi:${key}`,
        "aria-pressed": String(st.zi === key), onclick: () => { st.zi = key; update(); }, ...extra,
      }, h("span", { class: "dtab-name" }, name), h("span", { class: "dtab-count" }, cnt ? fmt(cnt) : "–"));
      return [
        h("button", { type: "button", class: "btn icon ghost", "data-focus": "prev", "aria-label": "Perioada anterioară", disabled: st.from <= minDay, onclick: () => shift(-1, list) }, "‹"),
        days.length
          ? h("div", { class: "daytabs", role: "group", "aria-label": "Ziua" }, tab("all", "Toate", inRange.length),
            days.map((d) => {
              const iso = isoDay(d);
              const cnt = inRange.filter((m) => m.day === iso).length;
              return tab(iso, `${WD[d.getDay()]} ${d.getDate()}`, cnt, { disabled: !cnt, "aria-label": `${cap(dfDayLong.format(d))}, ${cnt} meciuri` });
            }))
          : h("strong", { class: "range-label" }, rangeLabel()),
        h("button", { type: "button", class: "btn icon ghost", "data-focus": "next", "aria-label": "Perioada următoare", disabled: st.to > maxDay, onclick: () => shift(1, list) }, "›"),
      ];
    }
    const sidePanel = (title, count, tone, content) => h("details", { class: "panel side", open: !phone },
      h("summary", {}, h("h2", {}, title), h("span", { class: `side-count${count && tone ? ` ${tone}` : ""}` }, fmt(count))), content);
    // Oficialii din județ delegați în perioadă: cine, pe ce rol și când, fără să deschizi fiecare meci.
    function countyCrewPanel(shown, ci) {
      const per = new Map();
      for (const m of shown) {
        for (const d of m.dels) {
          if (d.o.county !== ci) continue;
          if (!per.has(d.o)) per.set(d.o, []);
          per.get(d.o).push(d);
        }
      }
      if (!per.size) return null;
      const rows = [...per].sort((a, b) => b[1].length - a[1].length || a[0].name.localeCompare(b[0].name, "ro"));
      const item = ([o, ds]) => h("li", {},
        h("div", { class: "cl-name" }, officialLink(o), ds.length > 1 ? h("span", { class: "muted small" }, `${fmt(ds.length)} meciuri`) : null),
        h("div", { class: "cl-dels" }, [...ds].sort((a, b) => a.m.date.localeCompare(b.m.date)).map((d) => h("a", {
          class: "cl-del", href: matchHref(d.m), title: `${d.m.home.name} – ${d.m.away.name}`,
        }, h("b", {}, roleAbbr(d.role)), ` ${WD[parseDay(d.m.day).getDay()]} ${parseDay(d.m.day).getDate()}, ${d.m.time}`))));
      return sidePanel(`Oficiali din ${F.judet}`, rows.length, "", [
        h("ul", { class: "crewlist" }, rows.slice(0, 12).map(item)),
        rows.length > 12 ? h("details", { class: "more-list" }, h("summary", {}, `Încă ${fmt(rows.length - 12)} oficiali`),
          h("ul", { class: "crewlist" }, rows.slice(12).map(item))) : null,
      ]);
    }
    function changesPanel(ci) {
      const since = isoDay(addDays(parseDay(dataAt), -7));
      const cats = PRESET[F.lig].set;
      const words = searchWords(st.q);
      const list = changeEvents.filter((e) => e.at.slice(0, 10) > since && cats.has(e.m.comp.cat)
        && (!st.comp || String(e.m.comp.i) === st.comp)
        && (ci < 0 || (st.mod === "loc" ? e.m.county === ci : involves(e, ci)))
        && (!words.length || words.every((w) => matchText(e.m).includes(w))));
      return sidePanel("Modificări · ultimele 7 zile", list.length, "warn", [
        list.length ? h("ul", { class: "feed compact" }, list.slice(0, 6).map((e) => changeItem(e)))
          : h("p", { class: "muted small" }, "Nicio brigadă modificată în ultimele 7 zile pentru aceste filtre."),
        h("a", { class: "btn ghost small", href: hashFor("delegari/modificari", { lig: F.lig === "toate" ? "" : F.lig, judet: F.judet }) },
          list.length > 6 ? `Toate cele ${fmt(list.length)} modificări ›` : "Istoricul modificărilor ›"),
      ]);
    }
    function countyCard(shown, ci) {
      const own = shown.flatMap((m) => m.dels).filter((d) => d.o.county === ci);
      const distinct = (g) => new Set(own.filter((d) => !g || d.group === g).map((d) => d.o)).size;
      const changed = shown.filter((m) => m.changed).length;
      const item = (v, label, tone = "") => h("span", { class: `cc-item${v && tone ? ` ${tone}` : ""}` }, h("b", {}, fmt(v)), h("span", {}, label));
      return h("section", { class: "county-card", "aria-label": `Rezumat ${F.judet}` },
        h("div", { class: "cc-title" }, icon("pin"), h("a", { href: countyHref(F.judet) }, F.judet), icon("chev", "ic cc-go")),
        h("div", { class: "cc-sub" }, `${st.mod === "loc" ? `Meciuri jucate în ${F.judet}` : `Oficiali din CJA ${F.judet}`} · ${pkLabel()}`),
        h("div", { class: "cc-items" },
          item(shown.length, shown.length === 1 ? "meci" : "meciuri"),
          item(distinct(null), "oficiali delegați"),
          item(distinct("observator"), "observatori"),
          item(changed, changed === 1 ? "modificat" : "modificate", "warn")));
    }
    const pkLabel = () => {
      const pk = activePeriod();
      if (st.zi !== "all") return cap(dfDayLong.format(parseDay(st.zi)));
      return pk ? PERIOD_LABEL[pk] : rangeLabel();
    };

    function update() {
      setShared(F);
      const pk = activePeriod();
      const dayParam = daysBetween(st.from, st.to) > 1 && st.zi !== "all" ? st.zi : "";
      const params = {
        ...sharedParams(F), rol: "", q: st.q.trim(), comp: st.comp, mod: F.judet && st.mod === "loc" ? "loc" : "",
        vedere: st.vedere && st.vedere !== savedView ? st.vedere : "", modif: st.modif ? "1" : "",
      };
      if (pk) Object.assign(params, { p: pk, zi: dayParam });
      else if (unit() === "sapt") Object.assign(params, st.zi === "all" ? { sapt: st.from } : { zi: st.zi });
      else Object.assign(params, { de: st.from, pana: isoDay(addDays(parseDay(st.to), -1)), zi: dayParam });
      replaceQuery("delegari", params);

      const list = scope();
      const inRange = within(list, st.from, st.to);
      const shown = st.zi === "all" ? inRange : inRange.filter((m) => m.day === st.zi);
      const prevSpan = prevWindow();
      const prev = within(list, ...prevSpan);
      const ci = D.counties.indexOf(F.judet);
      const ctx = { hlCounty: ci >= 0 && st.mod === "oficiali" ? ci : -1, hlWords: searchWords(st.q) };
      const p = PRESET[F.lig];
      const view = st.vedere || (phone && shown.length > 15 ? "lista" : "carduri");
      document.title = `Delegări · ${p.label}${F.judet ? ` · ${F.judet}` : ""} — Transparență arbitri`;

      // Bara: căutare + județ, competiție, zi (pe ecran mare) + filtre avansate; apoi perioadele și zilele.
      const counts = {};
      for (const pr of PRESETS) counts[pr.key] = inWindow(scope(pr.key)).length;
      const countySel = () => selectField("Județ (CJA)", "judet", F.judet, countyOptions, (v) => { F.judet = v; update(); });
      const compSel = () => selectField("Competiție", "comp", st.comp, compOptionsFor(p), (v) => { st.comp = v; update(); });
      const dayInput = () => h("label", { class: "field" }, h("span", { class: "field-label" }, "Mergi la ziua"),
        h("input", {
          type: "date", "data-focus": "goto", value: st.zi !== "all" ? st.zi : "",
          onchange: (e) => { if (isIso(e.target.value)) { setWeekOf(e.target.value, e.target.value); update(); } },
        }));
      const modeSeg = () => (F.judet ? segmented("Județul înseamnă", "mod", st.mod,
        [["oficiali", `Oficiali din ${F.judet}`], ["loc", `Meciuri în ${F.judet}`]], (v) => { st.mod = v; update(); }) : null);
      const modifBox = () => h("label", { class: "check" }, h("input", {
        type: "checkbox", "data-focus": "modif", checked: st.modif, onchange: (e) => { st.modif = e.target.checked; update(); },
      }), ` Doar delegări modificate după publicare (${fmt(changedCount)})`);
      const advanced = (F.lig !== LIST_DEFAULT_LIG ? 1 : 0) + (st.modif ? 1 : 0) + (F.judet && st.mod === "loc" ? 1 : 0)
        + (phone ? (F.judet ? 1 : 0) + (st.comp ? 1 : 0) : 0);
      filtersLabel.textContent = `${phone ? "Filtre" : "Filtre avansate"}${advanced ? ` (${advanced})` : ""}`;
      if (phone) toolFields.replaceChildren();
      else rebuild(toolFields, () => [asTool(countySel(), "pin"), asTool(compSel(), null), asTool(dayInput(), "calendar")]);

      const customLabel = pk === "luna" ? PERIOD_LABEL.luna : unit() === "luna" || unit() === "interval" ? rangeLabel() : "";
      rebuild(periodRow, () => [
        QUICK_PERIODS.map((k) => {
          const n = within(list, ...periodRange(k)).length;
          const pr = PERIODS.find((x) => x.key === k);
          return h("button", {
            type: "button", class: `chip${n ? "" : " zero"}`, "data-focus": `p:${k}`, "aria-pressed": String(pk === k), title: pr.label,
            onclick: () => { pickPeriod(k); update(); },
          }, pr.short || pr.label, h("span", { class: "chip-count" }, fmt(n)));
        }),
        customLabel ? h("button", { type: "button", class: "chip on", "data-focus": "p:custom", onclick: () => drawer.open() },
          icon("calendar"), customLabel) : null,
      ]);
      rebuild(dayRow, () => rangeNav(list, inRange));

      rebuild(drawer.body, () => [
        phone ? [countySel(), modeSeg(), compSel(), dayInput()] : modeSeg(),
        h("div", { class: "field" }, h("span", { class: "field-label" }, "Ligă"), leagueChips(F.lig, (k) => {
          F.lig = k;
          if (st.comp && !PRESET[k].set.has(competitions[st.comp].cat)) st.comp = "";
          update();
        }, counts)),
        h("div", { class: "field" }, h("span", { class: "field-label" }, "Altă perioadă"),
          h("div", { class: "chips" }, h("button", {
            type: "button", class: "chip", "data-focus": "p:luna", "aria-pressed": String(pk === "luna"), onclick: () => { pickPeriod("luna"); update(); },
          }, PERIOD_LABEL.luna, h("span", { class: "chip-count" }, fmt(within(list, ...periodRange("luna")).length)))),
          intervalForm()),
        modifBox(),
      ]);
      drawerGo.textContent = `Arată ${fmt(shown.length)} ${shown.length === 1 ? "meci" : "meciuri"}`;

      const active = [];
      if (st.q.trim()) active.push([`Caută: „${st.q.trim()}”`, () => { st.q = ""; searchInput.value = ""; update(); }, "q"]);
      if (F.judet) active.push([st.mod === "loc" ? `Meciuri în ${F.judet}` : `Oficiali din ${F.judet}`, () => { F.judet = ""; update(); }, "judet"]);
      if (st.comp) active.push([compLabel(competitions[st.comp]), () => { st.comp = ""; update(); }, "comp"]);
      if (F.lig !== LIST_DEFAULT_LIG) active.push([`Ligă: ${p.label}`, () => { F.lig = LIST_DEFAULT_LIG; st.comp = ""; update(); }, "lig"]);
      if (st.modif) active.push(["Doar modificate", () => { st.modif = false; update(); }, "modif"]);
      rebuild(activeBox, () => activeChips(active, resetFilters));

      // Rezumat cu tendință față de perioada de comparație, plus cardul județului ales.
      const delsOf = (ms) => ms.reduce((s, m) => s + m.dels.length, 0);
      const offOf = (ms) => new Set(ms.flatMap((m) => m.dels.map((d) => d.o))).size;
      const chgOf = (ms) => ms.filter((m) => m.changed).length;
      const vs = `față de ${windowText(prevSpan)}`;
      put(overview,
        h("div", { class: "stats" },
          statTile({ ic: "pitch", label: "Meciuri", value: shown.length, prev: prev.length, vs }),
          statTile({ ic: "whistle", label: "Delegări", value: delsOf(shown), prev: delsOf(prev), vs }),
          statTile({ ic: "users", label: "Oficiali", value: offOf(shown), prev: offOf(prev), vs }),
          statTile({
            ic: "swap", label: "Modificate", value: chgOf(shown), prev: chgOf(prev), vs, tone: "warn", pressed: st.modif,
            title: "Arată doar meciurile cu brigada modificată după publicare", onClick: () => { st.modif = !st.modif; update(); },
          })),
        ci >= 0 ? countyCard(shown, ci) : null);
      put(aside, ci >= 0 && st.mod === "oficiali" ? countyCrewPanel(shown, ci) : null, changesPanel(ci));

      const oneDay = daysBetween(st.from, st.to) === 1;
      const title = st.zi !== "all"
        ? `${oneDay && pk ? `${PERIOD_LABEL[pk]} · ` : ""}${cap(dfDayLong.format(parseDay(st.zi)))}`
        : pk ? `${PERIOD_LABEL[pk]} · ${unit() === "luna" ? cap(dfMonth.format(parseDay(st.from))) : spanOf()}` : rangeLabel();
      rebuild(resultsHead, () => [
        h("h2", { class: "results-title" }, title,
          h("span", { class: "results-count", "aria-live": "polite" }, `${fmt(shown.length)} ${shown.length === 1 ? "meci" : "meciuri"}`)),
        viewSwitch("vedere", view, DAY_VIEWS, (v) => { st.vedere = v; setPref("vedere", v); update(); }),
      ]);

      requestAnimationFrame(() => {
        const btn = dayRow.querySelector('.dtab[aria-pressed="true"]');
        const strip = btn && btn.parentElement;
        if (strip && strip.scrollWidth > strip.clientWidth) {
          strip.scrollLeft = btn.offsetLeft - strip.offsetLeft - (strip.clientWidth - btn.offsetWidth) / 2;
        }
      });

      if (!shown.length) {
        results.replaceChildren(h("div", { class: "empty" },
          h("p", {}, "Nicio delegare publicată pentru această selecție."),
          h("p", { class: "muted" }, `Delegările apar de obicei cu 1–2 zile înainte de meci. Ultima actualizare: ${dfShort.format(parseDay(dataAt))}.`),
          list.length ? h("button", { type: "button", class: "btn", onclick: () => { goDefault(); update(); } }, "Mergi la cea mai apropiată zi cu meciuri") : null));
        return;
      }
      if (st.zi === "all") {
        const days = new Map();
        for (const m of shown) { if (!days.has(m.day)) days.set(m.day, []); days.get(m.day).push(m); }
        results.replaceChildren(...[...days].map(([day, ms]) => h("section", { class: "day" },
          h("h3", { class: "day-title" }, cap(dfDayLong.format(parseDay(day))),
            h("span", { class: "day-count" }, `${fmt(ms.length)} ${ms.length === 1 ? "meci" : "meciuri"}`)),
          dayBody(ms, ctx, view))));
      } else {
        results.replaceChildren(...dayBody(shown, ctx, view));
      }
    }

    update();
    return h("div", { class: "dl-page" },
      h("div", { class: "head-row compact" }, pageHead("Delegări"),
        h("p", { class: "muted small" }, `Actualizat ${dfShort.format(parseDay(dataAt))}, ${dataAt.slice(11, 16)}`)),
      qbar, activeBox, overview,
      h("div", { class: "dl-layout" }, aside, h("div", { class: "dl-main" }, resultsHead, results)),
      drawer.el);
  }

  // ================= Modificări =================
  function viewChanges(q) {
    const F = readShared(q, "toate");
    const KINDS = ["inlocuit", "retras", "adaugat", "rol"];
    const st = { tip: KINDS.includes(q.get("tip")) ? q.get("tip") : "" };
    const bar = h("div", { class: "filterbar" });
    const summary = h("p", { class: "summary", "aria-live": "polite" });
    const results = h("div");

    function scope(lig = F.lig) {
      const cats = PRESET[lig].set;
      const ci = D.counties.indexOf(F.judet);
      return changeEvents.filter((e) => cats.has(e.m.comp.cat) && (!st.tip || e.kind === st.tip) && (ci < 0 || involves(e, ci)));
    }

    function update() {
      setShared(F, "toate");
      replaceQuery("delegari/modificari", { lig: F.lig === "toate" ? "" : F.lig, judet: F.judet, tip: st.tip });
      document.title = `Modificări de delegare${F.judet ? ` · ${F.judet}` : ""} — Transparență arbitri`;
      const counts = {};
      for (const p of PRESETS) counts[p.key] = scope(p.key).length;
      rebuild(bar, () => [
        leagueChips(F.lig, (k) => { F.lig = k; update(); }, counts),
        h("div", { class: "filter-row" },
          selectField("Județ", "judet", F.judet, countyOptions, (v) => { F.judet = v; update(); }),
          segmented("Tip", "tip", st.tip, [["", "Toate"], ...KINDS.map((k) => [k, CHANGE_KIND[k][0]])], (v) => { st.tip = v; update(); })),
      ]);
      const list = scope();
      summary.textContent = `${fmt(list.length)} ${list.length === 1 ? "modificare" : "modificări"} în ${fmt(new Set(list.map((e) => e.m)).size)} meciuri`;
      if (!list.length) {
        results.replaceChildren(h("p", { class: "muted empty" }, "Nicio modificare pentru aceste filtre."));
        return;
      }
      const byDay = new Map();
      for (const e of list) {
        const day = e.at.slice(0, 10);
        if (!byDay.has(day)) byDay.set(day, []);
        byDay.get(day).push(e);
      }
      results.replaceChildren(...[...byDay].map(([day, es]) => h("section", { class: "panel" },
        h("h2", {}, `Detectate ${dfDayLong.format(parseDay(day))} · ${fmt(es.length)}`),
        h("ul", { class: "feed" }, es.map((e) => changeItem(e))))));
    }

    update();
    return h("div", {},
      h("nav", { class: "crumbs", "aria-label": "Navigare" },
        h("a", { href: hashFor("delegari", { lig: shared.lig, judet: shared.judet }) }, "Delegări"), h("span", { "aria-hidden": "true" }, " › "), "Modificări"),
      pageHead("Modificări de delegare", "Ce s-a schimbat în brigăzi după prima publicare: oficiali înlocuiți, retrași, adăugați sau mutați pe alt rol."),
      bar, summary, results,
      h("p", { class: "muted small note-bottom" },
        "Comparăm brigada fiecărui meci la fiecare actualizare a datelor, deci o schimbare făcută și anulată între două actualizări nu apare. ",
        correctionCount ? `Corecturile de nume (aceeași persoană, nume scris diferit) nu sunt numărate: ${fmt(correctionCount)} până acum.` : ""));
  }

  // ================= Meci =================
  function viewMatch(q, [key]) {
    const m = matchByKey.get(key);
    if (!m) {
      document.title = "Meci negăsit — Transparență arbitri";
      return h("div", { class: "empty" }, h("h1", { tabindex: "-1" }, "Nu am găsit acest meci."), h("a", { href: "#/delegari" }, "Înapoi la delegări"));
    }
    const title = `${m.home.name} – ${m.away.name}`;
    const when = `${cap(dfDayLong.format(parseDay(m.day)))} ${m.day.slice(0, 4)}, ora ${m.time}`;
    document.title = `${title} · ${dfShort.format(parseDay(m.day))} — Transparență arbitri`;
    const venue = venueText(m);
    const central = centralOf(m);
    const shareText = () => [`${title} · ${when}`, compLabel(m.comp), ...m.dels.map((d) => `${roleLabel(d.role)}: ${d.o.name}`)].join("\n");
    const share = h("button", {
      type: "button", class: "btn primary",
      onclick: async (e) => {
        const btn = e.currentTarget;
        const url = location.href;
        try {
          if (navigator.share) await navigator.share({ title, text: shareText(), url });
          else if (navigator.clipboard) {
            await navigator.clipboard.writeText(`${shareText()}\n${url}`);
            btn.textContent = "Copiat ✓";
          } else window.prompt("Copiază linkul meciului:", url);
        } catch { /* partajare anulată de utilizator */ }
      },
    }, "Distribuie brigada");

    // Context: cât de des a mai condus arbitrul central echipele și de câte ori a mai lucrat aceeași brigadă de teren.
    const context = [];
    if (central) {
      for (const c of [m.home, m.away]) {
        if (!c.slug) continue;
        const n = central.o.dels.filter((d) => d.group === "central" && d.m !== m && (d.m.home === c || d.m.away === c)).length;
        context.push(h("li", {}, officialLink(central.o),
          n ? ` a mai condus ${n === 1 ? "un meci al" : `${fmt(n)} meciuri ale`} echipei ` : " nu a mai condus alte meciuri ale echipei ",
          clubLink(c), " în acest sezon."));
      }
      const field = m.dels.filter((d) => d.group === "central" || d.group === "asistent").map((d) => d.o);
      if (field.length >= 3) {
        const again = central.o.dels.filter((d) => d.m !== m && field.every((o) => d.m.dels.some((x) => x.o === o))).length;
        context.push(h("li", {}, again ? `Arbitrul și asistenții au mai lucrat împreună în ${fmt(again)} ${again === 1 ? "meci" : "meciuri"}.`
          : "Arbitrul și asistenții nu au mai lucrat împreună în acest sezon."));
      }
    }
    const crewEvents = [...m.changes].sort((a, b) => a.at.localeCompare(b.at));
    const firstSeen = m.removed.map((r) => r.firstSeen).filter(Boolean).sort()[0];

    return h("div", { class: "match-page" },
      h("nav", { class: "crumbs", "aria-label": "Navigare" },
        navCount > 0 ? h("button", { type: "button", class: "btn ghost small back", onclick: () => history.back() }, "← Înapoi") : null,
        h("a", { href: hashFor("delegari", { zi: m.day, lig: presetForCat(m.comp.cat) }) }, `Delegări · ${dfShort.format(parseDay(m.day))}`)),
      h("section", { class: "panel match-hero" },
        h("div", { class: "match-head" }, catBadge(m.comp.cat), h("a", { href: compHref(m.comp) }, compLabel(m.comp)),
          m.series ? h("span", {}, `· ${m.series}`) : null, m.round ? h("span", {}, `· Etapa ${m.round}`) : null,
          h("span", { class: "badge" }, STATUS[m.status] || "—"), m.changed ? h("span", { class: "badge warn" }, "Modificată") : null),
        h("p", { class: "match-when" }, when),
        h("h1", { class: "match-title", tabindex: "-1" },
          clubLink(m.home), h("span", { class: "score", title: scoreTitle(m) }, scoreText(m)), clubLink(m.away)),
        venue ? h("p", { class: "muted match-venue" }, venue) : null,
        m.status === 3 && m.comp.cards ? h("p", { class: "muted small" }, `Cartonașe: ${fmt(m.yellow)} galbene, ${fmt(m.red)} roșii.`) : null,
        h("div", { class: "link-row" }, share)),
      h("div", { class: "grid2" },
        section("brigada", "Brigada", null, h("div", { class: "crew-full" }, crewList(m))),
        section("istoric", "Istoric brigadă", null,
          crewEvents.length || firstSeen
            ? h("ul", { class: "feed" },
              firstSeen ? h("li", {}, h("span", { class: "badge" }, "Publicată"), ` brigada inițială, văzută prima dată ${dfShort.format(parseDay(firstSeen))}`) : null,
              crewEvents.map((e) => h("li", {}, h("span", { class: "muted small" }, `${dfShort.format(parseDay(e.at))} · `), changeBadge(e), " ", ...changeWhat(e))))
            : h("p", { class: "muted" }, "Nicio modificare detectată de la prima observare a brigăzii."),
          h("p", { class: "muted small" }, "Comparăm brigada la fiecare actualizare a datelor."))),
      context.length ? section("context", "Context", "Doar din meciurile cu delegări publicate în acest sezon. Frecvența singură nu indică o problemă.",
        h("ul", { class: "context-list" }, context)) : null);
  }

  // ================= Oficiali =================
  const OFF_SORTS = [["activ", "Cele mai active"], ["recent", "Delegați recent"], ["total", "Cele mai multe meciuri"],
    ["central", "Cei mai mulți ca central"], ["asistent", "Cei mai mulți ca asistent"], ["nume", "Nume A–Z"]];
  const OFF_VIEWS = [["randuri", "Rânduri", "list"], ["carduri", "Carduri", "grid"], ["tabel", "Tabel", "table"]];
  const ACTIVITY = [["", "Oficiali cu delegări", "users"], ["sapt", "Activi săptămâna aceasta", "calendar"],
    ["30", `Activi în ultimele ${ACTIVE_DAYS} de zile`, "pulse"], ["nou", `Noi în ultimele ${ACTIVE_DAYS} de zile`, "userPlus"]];
  const OFF_PAGE = 100;

  function viewOfficials(q) {
    const F = readShared(q);
    const phone = isPhone();
    const savedView = OFF_VIEWS.some(([k]) => k === prefs.oficialiVedere) ? prefs.oficialiVedere : "randuri";
    const st = {
      q: q.get("q") || "",
      def: q.get("defalcare") === "rol" ? "rol" : "categorie",
      sort: OFF_SORTS.some(([k]) => k === q.get("sort")) ? q.get("sort") : q.get("sort") === "ultima" ? "recent" : "activ",
      col: q.get("col") || "total",
      dir: q.get("dir") === "asc" ? "asc" : q.get("dir") === "desc" ? "desc" : null,
      vedere: OFF_VIEWS.some(([k]) => k === q.get("vedere")) ? q.get("vedere") : savedView,
      activ: ACTIVITY.some(([k]) => k && k === q.get("activ")) ? q.get("activ") : "",
      limit: OFF_PAGE,
    };
    const since = ago(ACTIVE_DAYS);
    const idleBefore = ago(IDLE_DAYS);
    const [weekA, weekB] = periodRange("sapt");

    let typing = 0;
    const search = h("input", {
      type: "search", value: st.q, placeholder: "Caută oficial după nume", autocomplete: "off", "aria-label": "Caută oficial după nume",
      oninput: (e) => { st.q = e.target.value; st.limit = OFF_PAGE; clearTimeout(typing); typing = setTimeout(update, 120); },
    });
    const toolFields = h("div", { class: "tool-fields" });
    const filtersLabel = h("span");
    const filtersBtn = phone ? h("button", { type: "button", class: "btn tool-btn", "aria-haspopup": "dialog", onclick: () => drawer.open() },
      icon("sliders"), filtersLabel) : null;
    const leagueRow = h("div");
    const qbar = h("div", { class: "qbar" },
      h("div", { class: "toolbar" }, h("label", { class: "tsearch" }, icon("search"), search), toolFields, filtersBtn), leagueRow);
    const overview = h("div", { class: "overview" });
    const activeBox = h("div", { class: "active-line" });
    const resultsHead = h("div", { class: "results-head" });
    const controls = h("div", { class: "list-controls" });
    const results = h("div");
    const drawer = makeDrawer("Filtre", { onReset: () => resetFilters() });
    const drawerGo = h("button", { type: "button", class: "btn primary", onclick: () => drawer.close() });
    drawer.foot.append(drawerGo);
    const peek = makeDrawer("Oficial", { cls: "peek" });

    function resetFilters() {
      F.lig = LIST_DEFAULT_LIG;
      F.rol = "";
      F.judet = "";
      st.activ = "";
      st.q = "";
      search.value = "";
      st.limit = OFF_PAGE;
      update();
    }

    // Câte un rând pe oficial, cu cifrele după filtrele de ligă și rol (căutarea și județul restrâng lista).
    function rowsFor(lig) {
      const cats = PRESET[lig].set;
      const ci = D.counties.indexOf(F.judet);
      const words = searchWords(st.q);
      const rows = [];
      for (const o of officials) {
        if (ci >= 0 && o.county !== ci) continue;
        if (words.length && !words.every((w) => o.normName.includes(w))) continue;
        const r = { o, total: 0, cat: {}, role: {}, latest: null, seniori: 0, last: null, next: null, recent: 0, week: 0 };
        for (const d of o.dels) {
          if (!cats.has(d.m.comp.cat) || (F.rol && d.group !== F.rol)) continue;
          const day = d.m.day;
          r.total += 1;
          if (!r.latest) r.latest = day;
          r.cat[d.m.comp.cat] = (r.cat[d.m.comp.cat] || 0) + 1;
          r.role[d.group] = (r.role[d.group] || 0) + 1;
          if (SENIOR.includes(d.m.comp.cat)) r.seniori += 1;
          // o.dels e descrescător: ultima delegare trecută e prima întâlnită, următoarea viitoare e ultima.
          if (day >= todayIso && upcomingStatus(d.m)) r.next = d;
          if (day <= todayIso && d.m.status !== 5 && !r.last) r.last = d;
          if (day > since && day <= todayIso) r.recent += 1;
          if (day >= weekA && day < weekB) r.week += 1;
        }
        if (r.total) rows.push(r);
      }
      return rows;
    }
    const isNew = (r) => !!r.o.firstDay && r.o.firstDay > since;
    const isIdle = (r) => !r.next && (!r.last || r.last.m.day <= idleBefore);
    const ACT_TEST = { sapt: (r) => r.week > 0, 30: (r) => r.recent > 0, nou: isNew };
    const byName = (a, b) => a.o.name.localeCompare(b.o.name, "ro");
    const lastDay = (r) => (r.last ? r.last.m.day : "");
    const SORT_FN = {
      activ: (a, b) => b.recent - a.recent || b.week - a.week || b.total - a.total || byName(a, b),
      recent: (a, b) => lastDay(b).localeCompare(lastDay(a)) || b.recent - a.recent || byName(a, b),
      total: (a, b) => b.total - a.total || byName(a, b),
      central: (a, b) => (b.role.central || 0) - (a.role.central || 0) || b.total - a.total || byName(a, b),
      asistent: (a, b) => (b.role.asistent || 0) - (a.role.asistent || 0) || b.total - a.total || byName(a, b),
      nume: byName,
    };
    const inFilter = (d) => PRESET[F.lig].set.has(d.m.comp.cat) && (!F.rol || d.group === F.rol);

    // Semnale: delegare viitoare, foarte activ (primii 10% din listă în ultimele 30 de zile), nou, inactiv.
    function signals(r, hot) {
      const out = [];
      if (r.next) {
        out.push(h("span", { class: "badge ok", title: `${roleLabel(r.next.role)} · ${r.next.m.home.name} – ${r.next.m.away.name}` },
          `Delegat ${dfDM.format(parseDay(r.next.m.day))}`));
      }
      if (r.recent >= hot) out.push(h("span", { class: "badge hot", title: `${fmt(r.recent)} delegări în ultimele ${ACTIVE_DAYS} de zile: printre cei mai activi 10% din listă` }, "Foarte activ"));
      if (isNew(r)) out.push(h("span", { class: "badge new", title: `Prima delegare din sezon în ultimele ${ACTIVE_DAYS} de zile` }, "Nou"));
      if (isIdle(r)) out.push(h("span", { class: "badge idle", title: `Nicio delegare în ultimele ${IDLE_DAYS} de zile (pentru filtrele alese)` }, "Inactiv"));
      return out.length ? h("span", { class: "badges" }, out) : null;
    }
    const tier = (r, hot) => (r.recent >= hot ? "hot" : isIdle(r) ? "idle" : "");
    const lastText = (r) => (r.last ? [
      h("span", { class: daysBetween(r.last.m.day, todayIso) < 7 ? "fresh" : null }, relDay(r.last.m.day)),
      h("span", { class: "sub" }, `${roleAbbr(r.last.role)} · ${CAT[r.last.m.comp.cat].short}`),
    ] : h("span", { class: "muted" }, "—"));
    const openPeek = (o) => (e) => { if (!e.target.closest("a, button")) preview(o); };
    const peekBtn = (o) => h("button", { type: "button", class: "btn icon ghost peek-btn", "aria-label": `Previzualizare ${o.name}`, title: "Previzualizare", onclick: () => preview(o) }, icon("eye"));

    function orow(r, hot) {
      const o = r.o;
      const weeks = weeklyCounts(o.dels.filter(inFilter));
      return h("li", { class: `orow${tier(r, hot) ? ` is-${tier(r, hot)}` : ""}`, onclick: openPeek(o) },
        avatar(o, mainGroup(r.role)),
        h("div", { class: "orow-who" },
          h("div", { class: "orow-name" }, h("a", { href: officialHref(o) }, o.name), signals(r, hot)),
          h("div", { class: "orow-sub" }, plateOf(o) ? h("abbr", { class: "cc", title: officialCounty(o) }, plateOf(o)) : null,
            [officialCounty(o) || "—", townIfDifferent(o)].filter(Boolean).join(" · "))),
        h("div", { class: "orow-total" }, h("b", {}, fmt(r.total)), h("span", {}, `${fmt(r.recent)} în ${ACTIVE_DAYS} zile`)),
        h("div", { class: "orow-roles" }, roleMix(r.role, r.total)),
        h("div", { class: "orow-spark" }, spark(weeks, sparkLabel(weeks))),
        h("div", { class: "orow-last" }, lastText(r)),
        peekBtn(o));
    }
    function ocard(r, hot) {
      const o = r.o;
      const weeks = weeklyCounts(o.dels.filter(inFilter));
      return h("article", { class: `ocard${tier(r, hot) ? ` is-${tier(r, hot)}` : ""}`, onclick: openPeek(o) },
        h("div", { class: "ocard-top" }, avatar(o, mainGroup(r.role), "lg"),
          h("div", { class: "ocard-id" }, h("a", { class: "ocard-name", href: officialHref(o) }, o.name),
            h("div", { class: "muted small" }, [officialCounty(o) || "—", townIfDifferent(o)].filter(Boolean).join(" · "))),
          peekBtn(o)),
        signals(r, hot),
        h("div", { class: "ocard-stats" },
          h("div", {}, h("b", {}, fmt(r.total)), h("span", {}, "meciuri")),
          h("div", {}, h("b", {}, fmt(r.recent)), h("span", {}, `în ${ACTIVE_DAYS} zile`)),
          spark(weeks, sparkLabel(weeks))),
        roleMix(r.role, r.total),
        h("div", { class: "ocard-last" }, h("span", { class: "kicker" }, "Ultimul meci"),
          r.last ? [h("a", { href: matchHref(r.last.m) }, `${r.last.m.home.name} – ${r.last.m.away.name}`),
            h("span", { class: "muted small" }, `${relDay(r.last.m.day)} · ${roleLabel(r.last.role)} · ${CAT[r.last.m.comp.cat].label}`)]
            : h("span", { class: "muted" }, "—")));
    }

    // Previzualizare rapidă: tot sezonul oficialului, fără să părăsești lista.
    function preview(o) {
      const next = nextDelegation(o);
      const recent = o.dels.filter((d) => d.m.day > since && d.m.day <= todayIso).length;
      const past = o.dels.filter((d) => d.m.day <= todayIso && d.m.status !== 5).slice(0, 5);
      const byComp = new Map();
      for (const d of o.dels) byComp.set(d.m.comp, (byComp.get(d.m.comp) || 0) + 1);
      const comps = [...byComp].sort((a, b) => b[1] - a[1]);
      const segs = roleSegments(o.dels);
      const weeks = weeklyCounts(o.dels);
      const mini = (v, label) => h("div", { class: "mini" }, h("b", {}, fmt(v)), h("span", {}, label));
      peek.titleEl.textContent = o.name;
      put(peek.body,
        h("div", { class: "peek-id" }, avatar(o, mainGroup(o.byGroup), "lg"),
          h("div", {}, h("div", {}, [o.cja ? `CJA ${o.cja}` : officialCounty(o), townIfDifferent(o)].filter(Boolean).join(" · ") || "—"),
            h("div", { class: "muted small" }, last30Text(recent)))),
        h("div", { class: "peek-stats" },
          mini(o.count, "meciuri în sezon"), mini(o.byGroup.central || 0, "ca arbitru central"), mini(o.byGroup.asistent || 0, "ca asistent")),
        next ? h("a", { class: "peek-next", href: matchHref(next.m) }, h("span", { class: "kicker" }, "Următoarea delegare"),
          h("strong", {}, `${next.m.home.name} – ${next.m.away.name}`),
          h("span", { class: "small" }, `${cap(dfDayLong.format(parseDay(next.m.day)))}, ${next.m.time} · ${roleLabel(next.role)}`)) : null,
        h("h3", { class: "sub-title" }, `Activitate · ultimele ${SPARK_WEEKS} săptămâni`), spark(weeks, sparkLabel(weeks), true),
        h("h3", { class: "sub-title" }, "Roluri"), stackedBar(segs, o.count), legend(segs, o.count),
        h("h3", { class: "sub-title" }, "Competiții"),
        h("ul", { class: "peek-comps" }, comps.slice(0, 5).map(([c, n]) => h("li", {}, catBadge(c.cat), h("span", {}, compLabel(c)), h("span", { class: "num" }, fmt(n))))),
        comps.length > 5 ? h("p", { class: "muted small" }, `și încă ${fmt(comps.length - 5)} competiții`) : null,
        h("h3", { class: "sub-title" }, "Ultimele delegări"),
        past.length ? h("ul", { class: "peek-last" }, past.map((d) => h("li", {},
          h("span", { class: "pl-date" }, dfDM.format(parseDay(d.m.day))),
          h("span", { class: "pl-role", title: roleLabel(d.role) }, roleAbbr(d.role)),
          h("a", { href: matchHref(d.m) }, `${d.m.home.name} – ${d.m.away.name}`),
          catBadge(d.m.comp.cat)))) : h("p", { class: "muted" }, "Nicio delegare jucată încă."));
      put(peek.foot, h("a", { class: "btn primary block", href: officialHref(o) }, "Deschide profilul complet"));
      peek.open();
    }
    const last30Text = (n) => (n ? `${fmt(n)} ${n === 1 ? "delegare" : "delegări"} în ultimele ${ACTIVE_DAYS} de zile` : `Nicio delegare în ultimele ${ACTIVE_DAYS} de zile`);

    // Tabelul detaliat (pentru cine vrea cifrele pe ligă sau pe rol), cu sortare pe coloane.
    const value = (r, key) => {
      if (key === "total") return r.total;
      if (key === "seniori") return r.seniori;
      if (key.startsWith("cat:")) return r.cat[key.slice(4)] || 0;
      if (key.startsWith("role:")) return r.role[key.slice(5)] || 0;
      return 0;
    };
    function columns(rows) {
      const p = PRESET[F.lig];
      let extra = [];
      if (st.def === "categorie") {
        const cats = p.cats.filter((c) => c !== "alte");
        const seniorCats = cats.filter((c) => SENIOR.includes(c));
        if (cats.length > 1) {
          // „Seniori” are sens doar lângă alte categorii; altfel ar repeta coloana Total.
          if (seniorCats.length > 1 && cats.length > seniorCats.length) extra.push({ key: "seniori", label: "Seniori", title: "Liga 1 + Liga 2 + Liga 3 + Cupă" });
          for (const c of cats) extra.push({ key: `cat:${c}`, label: CAT[c].col, title: CAT[c].label, opt: seniorCats.length > 1 && SENIOR.includes(c) });
        }
      } else if (!F.rol) {
        for (const [g] of ROLE_GROUPS) extra.push({ key: `role:${g}`, label: GROUP_SHORT[g], title: GROUP_LABEL[g] });
      }
      extra = extra.filter((c) => rows.some((r) => value(r, c.key) > 0));
      return [{ key: "nume", label: "Nume" }, { key: null, label: "Județ (CJA)", opt: true },
        { key: "total", label: "Total" }, ...extra, { key: "ultima", label: "Ultima delegare", opt: true }];
    }
    function tableView(rows) {
      const cols = columns(rows);
      if (!cols.some((c) => c.key === st.col)) { st.col = "total"; st.dir = null; }
      const dir = st.dir || (st.col === "nume" ? "asc" : "desc");
      const mul = dir === "asc" ? 1 : -1;
      rows.sort((a, b) => {
        if (st.col === "nume") return mul * byName(a, b);
        if (st.col === "ultima") return mul * (a.latest || "").localeCompare(b.latest || "") || byName(a, b);
        return mul * (value(a, st.col) - value(b, st.col)) || byName(a, b);
      });
      const thead = h("thead", {}, h("tr", {}, cols.map((c) => {
        const isNum = c.key !== "nume" && c.key !== null;
        return h("th", {
          scope: "col", class: [isNum ? "num" : "", c.opt ? "opt" : ""].filter(Boolean).join(" ") || null, title: c.title || null,
          "aria-sort": c.key && c.key === st.col ? (dir === "asc" ? "ascending" : "descending") : null,
        }, c.key ? h("button", {
          type: "button", class: "sort", "data-focus": `sort:${c.key}`,
          onclick: () => {
            if (st.col === c.key) st.dir = dir === "asc" ? "desc" : "asc";
            else { st.col = c.key; st.dir = null; }
            update();
          },
        }, c.label, c.key === st.col ? h("span", { "aria-hidden": "true" }, dir === "asc" ? " ↑" : " ↓") : null) : c.label);
      })));
      const tbody = h("tbody", {}, rows.slice(0, st.limit).map((r) => {
        const href = officialHref(r.o);
        return h("tr", { class: "clickable", onclick: (e) => { if (!e.target.closest("a")) location.hash = href; } },
          cols.map((c) => {
            if (c.key === "nume") {
              const nd = r.next;
              return h("td", {}, h("a", { href }, r.o.name),
                nd ? h("span", { class: "badge ok pill-next", title: `${roleLabel(nd.role)} · ${nd.m.home.name} – ${nd.m.away.name}` }, `delegat ${dfDM.format(parseDay(nd.m.day))}`) : null,
                h("div", { class: "mobile-only muted small" }, officialCounty(r.o) || ""));
            }
            if (c.key === null) return h("td", { class: "opt" }, officialCounty(r.o) || "—");
            if (c.key === "ultima") return h("td", { class: "num opt" }, r.latest ? dfShort.format(parseDay(r.latest)) : "—");
            const v = value(r, c.key);
            return h("td", { class: [c.key === "total" ? "num strong" : "num", c.opt ? "opt" : ""].join(" ") }, v ? fmt(v) : "·");
          }));
      }));
      return [
        h("div", { class: "table-wrap" }, h("table", { class: "data officials" }, thead, tbody)),
        h("p", { class: "muted small note-bottom" }, "„Seniori” = Liga 1 + Liga 2 + Liga 3 + Cupa României. La juniorii cu doi arbitri, „Arbitru 1” e numărat ca arbitru central."),
      ];
    }

    function update() {
      setShared(F);
      if (F.rol && (st.sort === "central" || st.sort === "asistent")) st.sort = "activ";
      const all = rowsFor(F.lig);
      const rows = st.activ ? all.filter(ACT_TEST[st.activ]) : all;
      const p = PRESET[F.lig];
      document.title = `Oficiali · ${p.label}${F.rol ? ` · ${GROUP_LABEL[F.rol]}` : ""} — Transparență arbitri`;

      // „Foarte activ” = primii 10% din listă după delegările din ultimele 30 de zile (cel puțin 3).
      const recents = all.map((r) => r.recent).filter(Boolean).sort((a, b) => a - b);
      const hot = recents.length ? Math.max(3, recents[Math.min(recents.length - 1, Math.floor(recents.length * 0.9))]) : Infinity;
      const actCount = { "": all.length, sapt: all.filter(ACT_TEST.sapt).length, 30: all.filter(ACT_TEST[30]).length, nou: all.filter(isNew).length };
      put(overview, h("div", { class: "stats stats-wrap" }, ACTIVITY.map(([k, label, ic]) => statTile({
        ic, label, value: actCount[k], pressed: st.activ === k,
        sub: k ? `${pf.format(all.length ? actCount[k] / all.length : 0)} din listă` : `${p.label}${F.judet ? ` · ${F.judet}` : ""}`,
        title: k ? "Arată doar acești oficiali" : "Arată toți oficialii",
        onClick: () => { st.activ = st.activ === k ? "" : k; st.limit = OFF_PAGE; update(); },
      }))));

      const counts = {};
      for (const pr of PRESETS) counts[pr.key] = (st.activ ? rowsFor(pr.key).filter(ACT_TEST[st.activ]) : rowsFor(pr.key)).length;
      const roleSel = () => selectField("Rol", "rol", F.rol, roleOptions, (v) => { F.rol = v; st.limit = OFF_PAGE; update(); });
      const countySel = () => selectField("Județ (CJA)", "judet", F.judet, countyOptions, (v) => { F.judet = v; st.limit = OFF_PAGE; update(); });
      if (phone) {
        filtersLabel.textContent = `Filtre${(F.rol ? 1 : 0) + (F.judet ? 1 : 0) ? ` (${(F.rol ? 1 : 0) + (F.judet ? 1 : 0)})` : ""}`;
        rebuild(drawer.body, () => [countySel(), roleSel()]);
        drawerGo.textContent = `Arată ${fmt(rows.length)} oficiali`;
      } else rebuild(toolFields, () => [asTool(countySel(), "pin"), asTool(roleSel(), "whistle")]);
      rebuild(leagueRow, () => leagueChips(F.lig, (k) => { F.lig = k; st.limit = OFF_PAGE; update(); }, counts));

      const active = [];
      if (st.q.trim()) active.push([`Caută: „${st.q.trim()}”`, () => { st.q = ""; search.value = ""; update(); }, "q"]);
      if (st.activ) active.push([ACTIVITY.find(([k]) => k === st.activ)[1], () => { st.activ = ""; update(); }, "activ"]);
      if (F.judet) active.push([F.judet, () => { F.judet = ""; update(); }, "judet"]);
      if (F.rol) active.push([GROUP_LABEL[F.rol], () => { F.rol = ""; update(); }, "rol"]);
      if (F.lig !== LIST_DEFAULT_LIG) active.push([p.label, () => { F.lig = LIST_DEFAULT_LIG; update(); }, "lig"]);
      rebuild(activeBox, () => activeChips(active, resetFilters));

      rebuild(resultsHead, () => [
        h("h2", { class: "results-title" }, `${fmt(rows.length)} oficiali`,
          h("span", { class: "results-count", "aria-live": "polite" }, [p.label, F.rol ? GROUP_LABEL[F.rol] : null, F.judet].filter(Boolean).join(" · "))),
        viewSwitch("vedere", st.vedere, OFF_VIEWS, (v) => { st.vedere = v; setPref("oficialiVedere", v); update(); }),
      ]);
      rebuild(controls, () => (st.vedere === "tabel"
        ? segmented("Coloane", "def", st.def, [["categorie", "Pe ligă"], ["rol", "Pe rol"]], (v) => { st.def = v; update(); })
        : h("div", { class: "chips sorts", role: "group", "aria-label": "Sortează după" },
          OFF_SORTS.filter(([k]) => !F.rol || (k !== "central" && k !== "asistent")).map(([k, label]) => h("button", {
            type: "button", class: "chip", "data-focus": `sort:${k}`, "aria-pressed": String(st.sort === k), onclick: () => { st.sort = k; update(); },
          }, label)))));

      const more = (n) => (n > st.limit ? h("button", {
        type: "button", class: "btn more", "data-focus": "more", onclick: () => { st.limit += OFF_PAGE; update(); },
      }, `Arată încă ${fmt(Math.min(OFF_PAGE, n - st.limit))} (din ${fmt(n)})`) : null);
      if (!rows.length) results.replaceChildren(h("p", { class: "muted empty" }, "Niciun oficial nu corespunde filtrelor."));
      else if (st.vedere === "tabel") rebuild(results, () => [tableView(rows), more(rows.length)]);
      else {
        rows.sort(SORT_FN[st.sort]);
        const shown = rows.slice(0, st.limit);
        rebuild(results, () => [
          st.vedere === "carduri"
            ? h("div", { class: "ocards" }, shown.map((r) => ocard(r, hot)))
            : [h("div", { class: "olist-head", "aria-hidden": "true" }, h("span"), h("span", {}, "Oficial"), h("span", {}, "Delegări"),
              h("span", { class: "h-roles" }, "Roluri"), h("span", {}, `Ultimele ${SPARK_WEEKS} săpt.`), h("span", {}, "Ultima delegare"), h("span")),
            h("ul", { class: "olist" }, shown.map((r) => orow(r, hot)))],
          more(rows.length),
          h("p", { class: "muted small note-bottom" }, `Activitatea se socotește pentru filtrele alese. „Foarte activ”: primii 10% din listă după delegările din ultimele ${ACTIVE_DAYS} de zile. „Inactiv”: nicio delegare în ultimele ${IDLE_DAYS} de zile și nicio delegare viitoare publicată. Apasă pe un rând pentru previzualizare.`),
        ]);
      }

      replaceQuery("oficiali", {
        ...sharedParams(F), q: st.q.trim(), activ: st.activ, sort: st.sort === "activ" ? "" : st.sort,
        vedere: st.vedere === savedView ? "" : st.vedere,
        col: st.vedere === "tabel" && st.col !== "total" ? st.col : "", dir: st.vedere === "tabel" ? st.dir || "" : "",
        defalcare: st.vedere === "tabel" && st.def === "rol" ? "rol" : "",
      });
    }

    update();
    return h("div", { class: "off-page" },
      pageHead("Oficiali", "Arbitri, asistenți, observatori și delegați de joc: cine e activ, unde și pe ce rol."),
      overview, qbar, activeBox, resultsHead, controls, results, phone ? drawer.el : null, peek.el);
  }

  // ================= Profil oficial =================
  function pinButton(o) {
    const note = h("span", { class: "muted small" });
    const btn = h("button", {
      type: "button", class: "btn pin",
      onclick: () => { setPref("eu", prefs.eu === o.slug ? "" : o.slug); sync(); },
    }, "Acesta sunt eu");
    function sync() {
      const on = prefs.eu === o.slug;
      btn.setAttribute("aria-pressed", String(on));
      note.textContent = on ? "Următoarea ta delegare apare pe pagina Acasă." : "";
    }
    sync();
    return h("div", { class: "pin-box" }, btn, note);
  }
  function viewProfile(q, [slug]) {
    const o = bySlug.get(slug);
    if (!o) {
      document.title = "Oficial negăsit — Transparență arbitri";
      return h("div", { class: "empty" }, h("h1", { tabindex: "-1" }, "Nu am găsit acest oficial."), h("a", { href: "#/oficiali" }, "Înapoi la listă"));
    }
    const F = readShared(q, "toate");
    const TAB_ALIAS = new Map([["competitii", "statistici"], ["cluburi", "echipe"]]);
    const qt = TAB_ALIAS.get(q.get("tab")) || q.get("tab");
    const st = { tab: ["meciuri", "statistici", "brigada", "echipe"].includes(qt) ? qt : "meciuri" };
    const county = officialCounty(o);
    const central = o.byGroup.central || 0;
    const carded = o.dels.filter((d) => d.group === "central" && d.m.status === 3 && d.m.comp.cards);
    const yellowAvg = carded.length ? carded.reduce((s, d) => s + d.m.yellow, 0) / carded.length : null;
    const next = nextDelegation(o);
    const last = o.dels.find((d) => d.m.day <= todayIso && d.m.status !== 5);
    const active = !!next || (last && daysBetween(last.m.day, todayIso) <= 30);

    const matrixBox = h("div");
    const kpiBox = h("div");
    const filterLine = h("div", { class: "filterline", "aria-live": "polite" });
    const tabsBox = h("div");
    const panel = h("div", { role: "tabpanel", id: "profile-panel", class: "tabpanel" });

    const inCat = (d, c) => (c === "toate" ? true : c === "seniori" ? SENIOR.includes(d.m.comp.cat) : d.m.comp.cat === c);
    const filtered = () => o.dels.filter((d) => PRESET[F.lig].set.has(d.m.comp.cat) && (!F.rol || d.group === F.rol));

    function pick(lig, rol) {
      F.lig = lig;
      F.rol = rol;
      st.tab = "meciuri";
      update();
      filterLine.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    function matrix() {
      const groups = ROLE_GROUPS.map(([g]) => g).filter((g) => o.byGroup[g]);
      const present = CATS.map((c) => c.key).filter((c) => o.dels.some((d) => d.m.comp.cat === c));
      const seniorPresent = present.filter((c) => SENIOR.includes(c));
      const withSum = seniorPresent.length > 1 && present.length > seniorPresent.length;
      const cols = [
        ...seniorPresent.map((c) => ({ key: c, label: CAT[c].col, opt: withSum })),
        ...(withSum ? [{ key: "seniori", label: "Seniori" }] : []),
        ...present.filter((c) => !SENIOR.includes(c)).map((c) => ({ key: c, label: CAT[c].col })),
        { key: "toate", label: "Total" },
      ];
      const ligFor = (c) => (c === "toate" ? "toate" : c === "seniori" ? "seniori" : presetForCat(c));
      const cell = (g, c) => {
        const n = o.dels.filter((d) => (!g || d.group === g) && inCat(d, c.key)).length;
        const pressed = F.lig === ligFor(c.key) && F.rol === (g || "");
        return h("td", { class: [c.key === "toate" ? "num strong" : "num", c.opt ? "opt" : ""].join(" ") }, n
          ? h("button", {
            type: "button", class: "cellbtn", "aria-pressed": String(pressed), "data-focus": `m:${g}:${c.key}`,
            "aria-label": `${fmt(n)} meciuri, ${g ? GROUP_LABEL[g] : "toate rolurile"}, ${c.label}: arată-le`,
            onclick: () => pick(ligFor(c.key), g || ""),
          }, fmt(n))
          : h("span", { class: "muted" }, "·"));
      };
      return h("div", { class: "table-wrap" }, h("table", { class: "data matrix" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Rol"),
          cols.map((c) => h("th", { scope: "col", class: ["num", c.opt ? "opt" : ""].join(" ") }, c.label)))),
        h("tbody", {},
          groups.map((g) => h("tr", {}, h("th", { scope: "row" }, GROUP_LABEL[g]), cols.map((c) => cell(g, c)))),
          groups.length > 1 ? h("tr", { class: "total-row" }, h("th", { scope: "row" }, "Toate rolurile"), cols.map((c) => cell(null, c))) : null)));
    }

    function update() {
      setShared(F, "toate");
      replaceQuery(`arbitru/${o.slug}`, { ...sharedParams(F, "toate"), judet: "", tab: st.tab === "meciuri" ? "" : st.tab });
      document.title = `${o.name} — Transparență arbitri`;
      const fd = filtered();
      rebuild(matrixBox, matrix);
      rebuild(kpiBox, () => h("div", { class: "kpi-row", role: "group", "aria-label": "Arată meciurile după rol" },
        [["", "Toate rolurile", o.count], ...ROLE_GROUPS.filter(([g]) => o.byGroup[g]).map(([g]) => [g, GROUP_SHORT[g], o.byGroup[g]])]
          .map(([g, label, n]) => h("button", {
            type: "button", class: "kpi", "data-focus": `kpi:${g}`, "aria-pressed": String(F.rol === g && (Boolean(g) || F.lig === "toate")),
            onclick: () => pick(g ? F.lig : "toate", g),
          }, h("b", {}, fmt(n)), h("span", {}, label)))));
      const isFiltered = F.lig !== "toate" || F.rol;
      put(filterLine,
        h("span", {}, h("strong", {}, `${fmt(fd.length)} meciuri`), ` · ${PRESET[F.lig].label} · ${F.rol ? GROUP_LABEL[F.rol] : "toate rolurile"}`),
        isFiltered ? h("button", { type: "button", class: "btn ghost small", onclick: () => pick("toate", "") }, "Arată toate") : null);

      const tabs = [["meciuri", "Meciuri"], ["statistici", "Statistici"], ["brigada", "Brigadă"], ["echipe", "Echipe"]];
      const selectTab = (k) => { st.tab = k; update(); tabsBox.querySelector(`[data-focus="tab:${k}"]`).focus(); };
      rebuild(tabsBox, () => h("div", {
        class: "tabs-inline", role: "tablist", "aria-label": "Detalii",
        onkeydown: (e) => {
          const i = tabs.findIndex(([k]) => k === st.tab);
          if (e.key === "ArrowRight") selectTab(tabs[(i + 1) % tabs.length][0]);
          if (e.key === "ArrowLeft") selectTab(tabs[(i + tabs.length - 1) % tabs.length][0]);
        },
      }, tabs.map(([k, label]) => h("button", {
        type: "button", role: "tab", "data-focus": `tab:${k}`, "aria-selected": String(st.tab === k),
        "aria-controls": "profile-panel", tabindex: st.tab === k ? "0" : "-1", onclick: () => selectTab(k),
      }, label))));

      if (st.tab === "meciuri") {
        const up = fd.filter((d) => d.m.status !== 3 && d.m.day >= todayIso).reverse();
        const past = fd.filter((d) => !(d.m.status !== 3 && d.m.day >= todayIso));
        const row = (d) => matchRow(d.m, { lead: dfDM.format(parseDay(d.m.day)), extra: roleLabel(d.role), ctx: { hlOfficial: o } });
        put(panel,
          up.length ? h("section", { class: "month" }, h("h3", { class: "month-title" }, `Delegări viitoare · ${fmt(up.length)}`), h("ul", { class: "mlist" }, up.map(row))) : null,
          ...monthGroups(past, row),
          fd.length ? null : h("p", { class: "muted" }, "Niciun meci pentru acest filtru."));
      } else if (st.tab === "statistici") {
        const byMonth = new Map();
        for (const d of fd) byMonth.set(d.m.day.slice(0, 7), (byMonth.get(d.m.day.slice(0, 7)) || 0) + 1);
        const byComp = new Map();
        for (const d of fd) byComp.set(d.m.comp, (byComp.get(d.m.comp) || 0) + 1);
        const byRole = roleSegments(fd);
        const months = [...byMonth].sort((a, b) => a[0].localeCompare(b[0]));
        put(panel,
          fd.length ? h("div", { class: "grid2" },
            h("div", {}, h("h3", { class: "sub-title" }, "Activitate pe lună"),
              columnChart(months.map(([k, n]) => [dfMonShort.format(parseDay(`${k}-01`)).replace(".", ""), n]), "Meciuri pe lună")),
            h("div", {}, h("h3", { class: "sub-title" }, "Pe rol"), stackedBar(byRole, fd.length), legend(byRole, fd.length)))
            : h("p", { class: "muted" }, "Niciun meci pentru acest filtru."),
          h("h3", { class: "sub-title" }, "Pe competiție"),
          dataTable([
            { label: "Competiție", render: ([c]) => h("span", {}, catBadge(c.cat), " ", h("a", { href: compHref(c) }, compLabel(c))) },
            { label: "Meciuri", num: true, value: ([, n]) => n },
            { label: "", bar: true, opt: true, value: ([, n]) => n },
          ], [...byComp].sort((a, b) => b[1] - a[1]), "Niciun meci pentru acest filtru."));
      } else if (st.tab === "brigada") {
        const partners = new Map();
        const trios = new Map();
        for (const d of fd) {
          for (const x of d.m.dels) {
            if (x.o === o) continue;
            if (!partners.has(x.group)) partners.set(x.group, new Map());
            const mp = partners.get(x.group);
            mp.set(x.o, (mp.get(x.o) || 0) + 1);
          }
          const field = d.m.dels.filter((x) => x.group === "central" || x.group === "asistent");
          if (field.length < 3 || !field.some((x) => x.o === o)) continue;
          const k = field.map((x) => x.o.i).sort((a, b) => a - b).join("-");
          const t = trios.get(k) || { os: field.map((x) => x.o), n: 0 };
          t.n += 1;
          trios.set(k, t);
        }
        const trioRows = [...trios.values()].filter((t) => t.n >= 2).sort((a, b) => b.n - a.n).slice(0, 5);
        put(panel,
          h("p", { class: "muted note" }, "Cu cine a fost delegat cel mai des în aceeași brigadă, pe rolul colegului (după filtrele de mai sus)."),
          partners.size ? h("div", { class: "grid2" }, ROLE_GROUPS.filter(([g]) => partners.has(g)).map(([g, label]) => h("div", {},
            h("h3", { class: "sub-title" }, label),
            dataTable([
              { label: "Oficial", render: ([x]) => officialLink(x) },
              { label: "Județ", opt: true, render: ([x]) => officialCounty(x) || "—" },
              { label: "Meciuri împreună", num: true, value: ([, n]) => n },
            ], [...partners.get(g)].sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name, "ro")).slice(0, 5)))))
            : h("p", { class: "muted" }, "Niciun coleg de brigadă pentru acest filtru."),
          trioRows.length ? [h("h3", { class: "sub-title" }, "Brigăzi de teren repetate (arbitru + asistenți)"), dataTable([
            { label: "Brigadă", render: (t) => t.os.map((x, k) => [k ? " · " : "", officialLink(x)]) },
            { label: "Meciuri", num: true, value: (t) => t.n },
          ], trioRows)] : null);
      } else {
        const byClub = new Map();
        for (const d of fd) {
          for (const c of [d.m.home, d.m.away]) {
            if (!c.slug) continue;
            const r = byClub.get(c) || { c, total: 0, home: 0, away: 0, central: 0 };
            r.total += 1;
            if (c === d.m.home) r.home += 1;
            else r.away += 1;
            if (d.group === "central") r.central += 1;
            byClub.set(c, r);
          }
        }
        panel.replaceChildren(
          h("p", { class: "muted note" }, "De câte ori a fost delegat la meciurile fiecărei echipe, când echipa a jucat acasă și în deplasare. Frecvența singură nu indică o problemă: în ligile mici sunt puțini arbitri."),
          dataTable([
            { label: "Echipă", render: (r) => clubLink(r.c) },
            { label: "Meciuri", num: true, value: (r) => r.total },
            { label: "", bar: true, opt: true, value: (r) => r.total },
            { label: "Acasă", num: true, value: (r) => r.home },
            { label: "Deplasare", num: true, value: (r) => r.away },
            { label: "Ca central", num: true, value: (r) => r.central },
          ], [...byClub.values()].sort((a, b) => b.total - a.total || b.central - a.central).slice(0, 30), "Niciun meci pentru acest filtru."));
      }
    }

    update();
    return h("div", {},
      h("nav", { class: "crumbs", "aria-label": "Navigare" },
        navCount > 0 ? h("button", { type: "button", class: "btn ghost small back", onclick: () => history.back() }, "← Înapoi") : null,
        h("a", { href: hashFor("oficiali", { lig: shared.lig, rol: shared.rol }) }, "Oficiali"),
        county && countyBySlug.has(slugify(county)) ? [h("span", { "aria-hidden": "true" }, " › "), h("a", { href: countyHref(county) }, county)] : null),
      h("div", { class: "head-row" },
        pageHead(o.name, [[o.cja ? `CJA ${o.cja}` : county ? `Județ ${county}` : null, townIfDifferent(o)].filter(Boolean).join(" · "), " ",
          h("span", { class: `badge ${active ? "ok" : ""}`.trim() }, active ? "Activ" : "Fără delegări recente")]),
        h("div", { class: "head-actions" }, icsButton(o), pinButton(o))),
      next ? h("section", { class: "panel me-card" },
        h("p", { class: "me-next" }, h("span", { class: "kicker" }, "Următoarea delegare "),
          h("strong", {}, `${cap(dfDayLong.format(parseDay(next.m.day)))}, ${next.m.time}`), ` · ${roleLabel(next.role)}`),
        matchCard(next.m, { hlOfficial: o })) : null,
      h("div", { class: "tiles tiles-3" },
        tile("Delegări în sezon", fmt(o.count), `${fmt(central)} ca arbitru central`),
        tile("Ultima delegare", last ? dfShort.format(parseDay(last.m.day)) : "—",
          last ? `${roleLabel(last.role)} · ${last.m.home.name} – ${last.m.away.name}` : null),
        yellowAvg != null ? tile("Galbene / meci ca central", nf1.format(yellowAvg), `${fmt(carded.length)} meciuri terminate cu cartonașe înregistrate`) : null),
      kpiBox,
      section("matrice", "Meciuri pe rol și ligă", "Apasă pe un număr ca să vezi meciurile respective.", matrixBox),
      h("section", { class: "panel" }, filterLine, tabsBox, panel));
  }

  // ================= Echipă =================
  function viewTeam(q, [slug]) {
    const club = clubBySlug.get(slug);
    if (!club) {
      document.title = "Echipă negăsită — Transparență arbitri";
      return h("div", { class: "empty" }, h("h1", { tabindex: "-1" }, "Nu am găsit această echipă."), h("a", { href: "#/delegari" }, "Înapoi la delegări"));
    }
    const F = readShared(q, "toate");
    const TABS = [["meciuri", "Meciuri"], ["oficiali", "Oficiali"], ["brigazi", "Brigăzi"]];
    const st = { tab: TABS.some(([k]) => k === q.get("tab")) ? q.get("tab") : "meciuri", rol: q.get("rol") === "toate" ? "toate" : "central" };
    const bar = h("div", { class: "filterbar" });
    const top = h("div");
    const tabsBox = h("div");
    const panel = h("div", { role: "tabpanel", id: "team-panel", class: "tabpanel" });
    const selectTab = (k) => { st.tab = k; update(); tabsBox.querySelector(`[data-focus="tab:${k}"]`)?.focus(); };

    function update() {
      setShared(F, "toate");
      replaceQuery(`echipa/${club.slug}`, { lig: F.lig === "toate" ? "" : F.lig, tab: st.tab === "meciuri" ? "" : st.tab, rol: st.rol === "central" ? "" : st.rol });
      document.title = `${club.name} — Transparență arbitri`;
      const counts = {};
      for (const p of PRESETS) counts[p.key] = club.matches.filter((m) => PRESET[p.key].set.has(m.comp.cat)).length;
      rebuild(bar, () => leagueChips(F.lig, (k) => { F.lig = k; update(); }, counts));
      const ms = club.matches.filter((m) => PRESET[F.lig].set.has(m.comp.cat));
      const next = ms.find((m) => m.day >= todayIso && upcomingStatus(m));
      const centrals = new Set(ms.map(centralOf).filter(Boolean).map((d) => d.o));
      put(top,
        h("div", { class: "tiles tiles-4" },
          tile("Meciuri cu delegări", fmt(ms.length)),
          tile("Competiții", fmt(new Set(ms.map((m) => m.comp)).size)),
          tile("Oficiali diferiți", fmt(new Set(ms.flatMap((m) => m.dels.map((d) => d.o))).size)),
          tile("Arbitri centrali diferiți", fmt(centrals.size))),
        next ? h("section", { class: "panel me-card" },
          h("p", { class: "me-next" }, h("span", { class: "kicker" }, "Următorul meci "),
            h("strong", {}, `${cap(dfDayLong.format(parseDay(next.day)))}, ${next.time}`), ` · ${next.home === club ? "acasă" : "în deplasare"}`),
          matchCard(next)) : null);
      rebuild(tabsBox, () => tabStrip(TABS, st.tab, "team-panel", selectTab));

      if (st.tab === "meciuri") {
        const isUp = (m) => m.day >= todayIso && upcomingStatus(m);
        const up = ms.filter(isUp);
        const past = ms.filter((m) => !isUp(m)).reverse();
        const row = ({ m }) => matchRow(m, { lead: dfDM.format(parseDay(m.day)), extra: centralOf(m) ? centralOf(m).o.name : "" });
        put(panel,
          up.length ? h("section", { class: "month" }, h("h3", { class: "month-title" }, `Urmează · ${fmt(up.length)}`), h("ul", { class: "mlist" }, up.map((m) => row({ m })))) : null,
          ...monthGroups(past.map((m) => ({ m })), row),
          ms.length ? null : h("p", { class: "muted" }, "Niciun meci pentru acest filtru."));
      } else if (st.tab === "oficiali") {
        const per = new Map();
        for (const m of ms) {
          for (const d of m.dels) {
            if (st.rol === "central" && d.group !== "central") continue;
            const r = per.get(d.o) || { o: d.o, total: 0, home: 0, away: 0 };
            r.total += 1;
            if (m.home === club) r.home += 1;
            else r.away += 1;
            per.set(d.o, r);
          }
        }
        put(panel,
          segmented("Rol", "rol", st.rol, [["central", "Arbitru central"], ["toate", "Toate rolurile"]], (v) => { st.rol = v; update(); }),
          h("p", { class: "muted note spaced" }, "Cei mai des delegați la meciurile echipei. Frecvența singură nu indică o problemă: în ligile mici sunt puțini arbitri."),
          dataTable([
            { label: "Oficial", render: (r) => officialLink(r.o) },
            { label: "Județ", opt: true, render: (r) => officialCounty(r.o) || "—" },
            { label: "Meciuri", num: true, value: (r) => r.total },
            { label: "", bar: true, opt: true, value: (r) => r.total },
            { label: "Acasă", num: true, value: (r) => r.home },
            { label: "Deplasare", num: true, value: (r) => r.away },
          ], [...per.values()].sort((a, b) => b.total - a.total || a.o.name.localeCompare(b.o.name, "ro")).slice(0, 30),
          "Niciun oficial pentru acest filtru."));
      } else {
        const crews = new Map();
        for (const m of ms) {
          const field = m.dels.filter((d) => d.group === "central" || d.group === "asistent");
          if (field.length < 2) continue;
          const key = field.map((d) => d.o.i).sort((a, b) => a - b).join("-");
          const c = crews.get(key) || { field, n: 0, last: m };
          c.n += 1;
          if (m.date > c.last.date) c.last = m;
          crews.set(key, c);
        }
        put(panel,
          h("p", { class: "muted note" }, "Brigăzile de teren (arbitru și asistenți) folosite la meciurile echipei."),
          dataTable([
            { label: "Brigadă", render: (c) => c.field.map((d, k) => [k ? " · " : "", h("span", { class: "muted small" }, `${roleAbbr(d.role)} `), officialLink(d.o)]) },
            { label: "Meciuri", num: true, value: (c) => c.n },
            { label: "Ultimul meci", cls: "nowrap", render: (c) => h("a", { href: matchHref(c.last) }, dfShort.format(parseDay(c.last.day))) },
          ], [...crews.values()].sort((a, b) => b.n - a.n || b.last.date.localeCompare(a.last.date)), "Nicio brigadă pentru acest filtru."));
      }
    }

    update();
    return h("div", {},
      h("nav", { class: "crumbs", "aria-label": "Navigare" },
        navCount > 0 ? h("button", { type: "button", class: "btn ghost small back", onclick: () => history.back() }, "← Înapoi") : null,
        h("a", { href: hashFor("echipe", { lig: shared.lig }) }, "Echipe"), h("span", { "aria-hidden": "true" }, " › "), "Echipă"),
      pageHead(club.name, "Meciurile cu delegări publicate și oficialii care le-au condus."), bar, top,
      h("section", { class: "panel" }, tabsBox, panel));
  }

  // ================= Echipe =================
  function viewTeams(q) {
    const F = readShared(q, "toate");
    const st = { q: q.get("q") || "", limit: 100 };
    const bar = h("div", { class: "filterbar" });
    const summary = h("p", { class: "summary", "aria-live": "polite" });
    const results = h("div");
    const search = h("input", {
      type: "search", value: st.q, placeholder: "Caută după nume", autocomplete: "off", "aria-label": "Caută echipă după nume",
      oninput: (e) => { st.q = e.target.value; st.limit = 100; update(); },
    });

    function rowsFor(lig) {
      const cats = PRESET[lig].set;
      const needle = norm(st.q).trim();
      const rows = [];
      for (const c of clubs) {
        if (!c.slug || (needle && !c.norm.includes(needle))) continue;
        const ms = c.matches.filter((m) => cats.has(m.comp.cat));
        if (!ms.length) continue;
        rows.push({
          c, n: ms.length,
          cats: [...new Set(ms.map((m) => m.comp.cat))].sort((a, b) => CAT[a].order - CAT[b].order),
          next: ms.find((m) => m.day >= todayIso && upcomingStatus(m)),
        });
      }
      return rows;
    }

    function update() {
      setShared(F, "toate");
      replaceQuery("echipe", { lig: F.lig === "toate" ? "" : F.lig, q: st.q });
      document.title = `Echipe · ${PRESET[F.lig].label} — Transparență arbitri`;
      const counts = {};
      for (const p of PRESETS) counts[p.key] = rowsFor(p.key).length;
      rebuild(bar, () => leagueChips(F.lig, (k) => { F.lig = k; st.limit = 100; update(); }, counts));
      const rows = rowsFor(F.lig).sort((a, b) => b.n - a.n || a.c.name.localeCompare(b.c.name, "ro"));
      summary.textContent = `${fmt(rows.length)} echipe · ${PRESET[F.lig].label}`;
      rebuild(results, () => [
        dataTable([
          { label: "Echipă", render: (r) => clubLink(r.c) },
          { label: "Competiții", opt: true, render: (r) => h("span", { class: "badges" }, r.cats.map((c) => catBadge(c))) },
          { label: "Meciuri", num: true, value: (r) => r.n },
          { label: "Următorul meci", cls: "nowrap", render: (r) => (r.next ? `${dfDM.format(parseDay(r.next.day))}, ${r.next.time}` : "—") },
        ], rows.slice(0, st.limit), "Nicio echipă nu corespunde filtrelor."),
        rows.length > st.limit ? h("button", {
          type: "button", class: "btn more", "data-focus": "more", onclick: () => { st.limit += 100; update(); },
        }, `Arată încă ${fmt(Math.min(100, rows.length - st.limit))} (din ${fmt(rows.length)})`) : null,
      ]);
    }

    update();
    return h("div", {},
      pageHead("Echipe", "Echipele cu meciuri la care s-au publicat delegări. Deschide o echipă ca să vezi cine i-a arbitrat meciurile."),
      h("div", { class: "searchline" }, search), bar, summary, results);
  }

  // ================= Județ =================
  function viewCounty(q, [slug]) {
    const ci = countyBySlug.has(slug) ? countyBySlug.get(slug) : -1;
    if (ci < 0) {
      document.title = "Județ negăsit — Transparență arbitri";
      return h("div", { class: "empty" }, h("h1", { tabindex: "-1" }, "Nu am găsit acest județ."), h("a", { href: "#/statistici" }, "Înapoi la statistici"));
    }
    const county = D.counties[ci];
    const F = readShared(q, "toate");
    const st = { rol: Object.hasOwn(GROUP_LABEL, q.get("rol") || "") ? q.get("rol") : "" };
    const bar = h("div", { class: "filterbar" });
    const body = h("div");
    const mine = officials.filter((o) => o.county === ci && o.count);
    const ajfCovered = competitions.some((c) => c.cat === "judetean" && norm(c.org).includes(norm(county)));

    function update() {
      setShared(F, "toate");
      replaceQuery(`judet/${slug}`, { lig: F.lig === "toate" ? "" : F.lig, rol: st.rol });
      document.title = `${county} — Transparență arbitri`;
      const cats = PRESET[F.lig].set;
      const counts = {};
      for (const p of PRESETS) counts[p.key] = mine.reduce((s, o) => s + o.dels.filter((d) => PRESET[p.key].set.has(d.m.comp.cat)).length, 0);
      rebuild(bar, () => leagueChips(F.lig, (k) => { F.lig = k; update(); }, counts));

      const dels = mine.flatMap((o) => o.dels).filter((d) => cats.has(d.m.comp.cat));
      const active = new Set(dels.map((d) => d.o));
      const played = matches.filter((m) => m.county === ci && cats.has(m.comp.cat)).length;
      const [a, b] = periodRange("sapt");
      const byDate = (x, y) => x.date.localeCompare(y.date);
      let list = [...new Set(dels.filter((d) => d.m.day >= a && d.m.day < b).map((d) => d.m))].sort(byDate);
      const thisWeek = list.length > 0;
      if (!thisWeek) list = [...new Set(dels.filter((d) => d.m.day < todayIso).map((d) => d.m))].sort(byDate).slice(-8).reverse();

      const top = [...active].map((o) => ({ o, n: o.dels.filter((d) => cats.has(d.m.comp.cat) && (!st.rol || d.group === st.rol)).length }))
        .filter((r) => r.n).sort((x, y) => y.n - x.n || x.o.name.localeCompare(y.o.name, "ro")).slice(0, 10);
      const home = dels.filter((d) => d.m.county === ci).length;
      const away = dels.filter((d) => d.m.county >= 0 && d.m.county !== ci).length;
      const byComp = new Map();
      for (const d of dels) byComp.set(d.m.comp, (byComp.get(d.m.comp) || 0) + 1);
      const changes = changeEvents.filter((e) => cats.has(e.m.comp.cat) && [e.from, e.to].some((o) => o && o.county === ci)).slice(0, 8);

      put(body,
        h("div", { class: "tiles tiles-4" },
          tile("Oficiali activi", fmt(active.size)),
          tile("Delegări", fmt(dels.length)),
          tile("Delegări / oficial", active.size ? nf1.format(dels.length / active.size) : "—"),
          tile("Meciuri jucate în județ", fmt(played))),
        cats.has("judetean") && !ajfCovered ? h("p", { class: "notice" },
          `Ligile județene ale AJF ${county} nu sunt (încă) în date, așa că cifrele acoperă doar competițiile naționale.`) : null,
        h("div", { class: "grid2" },
          section("saptamana", thisWeek ? `Săptămâna ${weekLabel(parseDay(a))}` : "Cele mai recente delegări",
            thisWeek ? `Meciurile la care e delegat cel puțin un oficial din ${county}.` : "Nicio delegare publicată în săptămâna curentă.",
            list.length ? h("ul", { class: "mlist" }, list.map((m) => matchRow(m, {
              lead: dfDM.format(parseDay(m.day)), extra: centralOf(m) ? centralOf(m).o.name : "", ctx: { hlCounty: ci },
            }))) : h("p", { class: "muted" }, "Nicio delegare."),
            h("a", { class: "btn more", href: hashFor("delegari", { judet: county, lig: "toate", p: "sapt" }) }, `Delegările din ${county} ›`)),
          section("activi", "Cei mai activi", null,
            segmented("Rol", "rol", st.rol, [["", "Toate"], ["central", "Central"], ["asistent", "Asistent"], ["observator", "Observator"], ["delegat", "Delegat"]],
              (v) => { st.rol = v; update(); }),
            top.length ? h("ol", { class: "ranklist spaced" }, top.map((r) => h("li", {},
              h("span", { class: "rank-row" }, officialLink(r.o), h("span", { class: "num" }, fmt(r.n))))))
              : h("p", { class: "muted" }, "Niciun oficial pentru acest rol."),
            h("a", { class: "btn ghost small", href: hashFor("oficiali", { judet: county, lig: F.lig === "nat" ? "" : F.lig }) }, `Toți oficialii din ${county} ›`))),
        h("div", { class: "grid2" },
          section("unde", "Unde arbitrează", "După județul stadionului, pentru delegările oficialilor din acest județ.",
            dataTable([
              { label: "Loc", render: (r) => r[0] },
              { label: "Delegări", num: true, value: (r) => r[1] },
              { label: "", bar: true, opt: true, value: (r) => r[1] },
            ], [[`În ${county}`, home], ["În alte județe", away], ["Stadion necunoscut", dels.length - home - away]].filter((r) => r[1])),
            dataTable([
              { label: "Competiție", render: ([c]) => h("span", {}, catBadge(c.cat), " ", h("a", { href: compHref(c) }, compLabel(c))) },
              { label: "Delegări", num: true, value: ([, n]) => n },
            ], [...byComp].sort((x, y) => y[1] - x[1]).slice(0, 6))),
          section("modificari", "Modificări recente", null,
            changes.length ? h("ul", { class: "feed" }, changes.map((e) => changeItem(e)))
              : h("p", { class: "muted" }, "Nicio modificare la oficialii din acest județ."),
            changes.length ? h("a", { class: "btn ghost small", href: hashFor("delegari/modificari", { judet: county }) }, "Toate modificările ›") : null)));
    }

    update();
    return h("div", {},
      h("nav", { class: "crumbs", "aria-label": "Navigare" },
        h("a", { href: hashFor("statistici", {}) }, "Statistici"), h("span", { "aria-hidden": "true" }, " › "), "Județ"),
      pageHead(county, `Oficialii din CJA ${county} în sezonul ${D.season}: unde și cât arbitrează.`),
      bar, body);
  }

  // ================= Statistici =================
  const STAT_TABS = [["judete", "Județe"], ["competitii", "Competiții"], ["clasament", "Clasament"], ["roluri", "Roluri"]];
  const AJF_COVERED = [...new Set(competitions.filter((c) => c.cat === "judetean").map((c) => c.org))].sort((a, b) => a.localeCompare(b, "ro"));
  // Hartă din pătrate: fiecare județ are o poziție aproximativ geografică pe o grilă de 8 × 7.
  const TILE_GRID = {
    SM: [1, 0], MM: [2, 0], SV: [4, 0], BT: [5, 0],
    BH: [0, 1], SJ: [1, 1], CJ: [2, 1], BN: [3, 1], NT: [4, 1], IS: [5, 1],
    AR: [0, 2], AB: [1, 2], MS: [2, 2], HR: [3, 2], BC: [4, 2], VS: [5, 2],
    TM: [0, 3], HD: [1, 3], SB: [2, 3], BV: [3, 3], CV: [4, 3], VN: [5, 3], GL: [6, 3],
    CS: [0, 4], GJ: [1, 4], VL: [2, 4], AG: [3, 4], PH: [4, 4], BZ: [5, 4], BR: [6, 4], TL: [7, 4],
    MH: [0, 5], DJ: [1, 5], OT: [2, 5], DB: [3, 5], IF: [4, 5], IL: [5, 5], CT: [6, 5],
    TR: [2, 6], GR: [3, 6], B: [4, 6], CL: [5, 6],
  };
  function countyMap(values, format) {
    const max = Math.max(1e-9, ...values.values());
    return h("ul", { class: "tilemap", "aria-label": "Hartă pe județe" }, D.counties.map((name, i) => {
      const code = PLATE.get(norm(name));
      const pos = code && TILE_GRID[code];
      if (!pos) return null;
      const v = values.get(i) || 0;
      // Scară cu rădăcină pătrată: un județ foarte mare (ex. Cluj, cu ligile AJF) nu șterge diferențele dintre celelalte.
      const level = v ? Math.max(1, Math.ceil(Math.sqrt(v / max) * 4)) : 0;
      return h("li", { style: `grid-column:${pos[0] + 1};grid-row:${pos[1] + 1}` },
        h("a", { class: `l${level}`, href: countyHref(name), title: `${name}: ${format(v)}`, "aria-label": `${name}: ${format(v)}` },
          h("span", { class: "tc-code", "aria-hidden": "true" }, code), h("span", { class: "tc-val", "aria-hidden": "true" }, v ? format(v) : "–")));
    }));
  }
  const compOptionsFor = (p) => [["", "Toate competițiile"], ...CATS.filter((c) => p.set.has(c.key)).map((c) => ({
    group: c.label,
    options: competitions.filter((x) => x.cat === c.key).sort((a, b) => a.name.localeCompare(b.name, "ro")).map((x) => [String(x.i), compLabel(x)]),
  })).filter((g) => g.options.length)];

  function viewStats(q, [tabArg]) {
    const tab = STAT_TABS.some(([k]) => k === tabArg) ? tabArg : "judete";
    const F = readShared(q);
    const MIN_CARD_MATCHES = 8;
    const MAP_METRICS = [["dels", "Delegări"], ["ofic", "Oficiali"], ["ratio", "Delegări / oficial"]];
    const st = {
      sort: { key: q.get("sort") || "", dir: ["asc", "desc"].includes(q.get("dir")) ? q.get("dir") : "" },
      comp: competitions[q.get("comp")] ? q.get("comp") : "",
      metric: q.get("metric") === "galbene" ? "galbene" : "meciuri",
      harta: MAP_METRICS.some(([k]) => k === q.get("harta")) ? q.get("harta") : "dels",
    };
    if (st.comp && !PRESET[F.lig].set.has(competitions[st.comp].cat)) st.comp = "";
    const tabsNav = h("nav", { class: "tabs-inline stat-tabs", "aria-label": "Secțiuni statistici" });
    const bar = h("div", { class: "qbar" });
    const tiles = h("div");
    const results = h("div");
    const onSort = (key, dir) => { st.sort = { key, dir }; update(); };

    function judete(p, ms, allDels) {
      const dels = F.rol ? allDels.filter((d) => d.group === F.rol) : allDels;
      const counties = D.counties.map((name, i) => ({ i, name, officials: new Set(), dels: 0, played: 0 }));
      for (const d of dels) {
        if (d.o.county < 0) continue;
        counties[d.o.county].officials.add(d.o);
        counties[d.o.county].dels += 1;
      }
      for (const m of ms) if (m.county >= 0) counties[m.county].played += 1;
      const rows = counties.filter((c) => c.dels || c.played)
        .map((c) => ({ ...c, ofic: c.officials.size, ratio: c.officials.size ? c.dels / c.officials.size : 0 }));
      const [pick, format] = { dels: [(c) => c.dels, fmt], ofic: [(c) => c.ofic, fmt], ratio: [(c) => c.ratio, (v) => nf1.format(v)] }[st.harta];
      return [
        p.set.has("judetean") ? h("p", { class: "notice" },
          `Ligile județene sunt incluse doar pentru ${AJF_COVERED.join(", ")}, deci comparația între județe nu e echilibrată.`) : null,
        h("div", { class: "grid2" },
          section("harta", "Harta județelor", "Fiecare pătrat e un județ, așezat aproximativ ca pe hartă. Apasă pe un județ pentru pagina lui.",
            segmented("Arată", "harta", st.harta, MAP_METRICS, (v) => { st.harta = v; update(); }),
            countyMap(new Map(rows.map((c) => [c.i, pick(c)])), format),
            h("div", { class: "map-legend", "aria-hidden": "true" }, "mai puțin", [0, 1, 2, 3, 4].map((l) => h("span", { class: `sw l${l}` })), "mai mult")),
          section("clasament-judete", `Clasament județe${F.rol ? ` · ${GROUP_LABEL[F.rol]}` : ""}`,
            "Oficialii sunt atribuiți județului CJA; delegații de joc fără CJA, județului de domiciliu. Apasă pe titlul unei coloane ca să sortezi.",
            dataTable([
              { key: "name", label: "Județ", sort: (c) => c.name, render: (c) => h("a", { href: countyHref(c.name) }, c.name) },
              { key: "ofic", label: "Oficiali", num: true, value: (c) => c.ofic },
              { key: "dels", label: "Delegări", num: true, value: (c) => c.dels },
              { key: "ratio", label: "Deleg. / oficial", num: true, value: (c) => c.ratio, render: (c) => (c.ofic ? nf1.format(c.ratio) : "—") },
              { key: "played", label: "Meciuri în județ", num: true, opt: true, value: (c) => c.played },
            ], rows, "Nicio delegare.", { state: { key: st.sort.key || "dels", dir: st.sort.dir }, onChange: onSort }))),
      ];
    }

    function competitii(ms) {
      const stats = new Map();
      for (const m of ms) {
        const s = stats.get(m.comp) || { c: m.comp, name: compLabel(m.comp), n: 0, dels: 0, officials: new Set(), centrals: new Set(), changed: 0 };
        s.n += 1;
        s.dels += m.dels.length;
        for (const d of m.dels) {
          s.officials.add(d.o);
          if (d.group === "central") s.centrals.add(d.o);
        }
        if (m.changed) s.changed += 1;
        stats.set(m.comp, s);
      }
      const rows = [...stats.values()].map((s) => ({ ...s, ofic: s.officials.size, cen: s.centrals.size, avg: s.officials.size ? s.dels / s.officials.size : 0 }));
      return section("competitii", "Competiții",
        "„Delegări / oficial” arată de câte ori a fost folosit, în medie, fiecare oficial în competiție. Apasă pe o competiție pentru delegările ei.",
        dataTable([
          { key: "name", label: "Competiție", sort: (s) => s.name, render: (s) => h("span", {}, catBadge(s.c.cat), " ", h("a", { href: compHref(s.c) }, s.name)) },
          { key: "n", label: "Meciuri", num: true, value: (s) => s.n },
          { label: "", bar: true, opt: true, value: (s) => s.n },
          { key: "ofic", label: "Oficiali", num: true, value: (s) => s.ofic },
          { key: "avg", label: "Deleg. / oficial", num: true, value: (s) => s.avg, render: (s) => nf1.format(s.avg) },
          { key: "cen", label: "Arbitri centrali", num: true, opt: true, value: (s) => s.cen },
          { key: "changed", label: "Modificate", num: true, opt: true, value: (s) => s.changed },
        ], rows, "Nicio competiție.", { state: { key: st.sort.key || "n", dir: st.sort.dir }, onChange: onSort }));
    }

    function clasament(p, ms, allDels) {
      const ci = D.counties.indexOf(F.judet);
      const inScope = (d) => (ci < 0 || d.o.county === ci) && (!st.comp || String(d.m.comp.i) === st.comp);
      const pool = allDels.filter((d) => (!F.rol || d.group === F.rol) && inScope(d));
      const metric = F.rol === "central" ? st.metric : "meciuri";
      const acc = new Map();
      for (const d of pool) {
        if (metric === "galbene" && (d.m.status !== 3 || !d.m.comp.cards)) continue;
        const r = acc.get(d.o) || { o: d.o, n: 0, y: 0, sen: 0, jun: 0 };
        r.n += 1;
        r.y += d.m.yellow;
        if (SENIOR.includes(d.m.comp.cat)) r.sen += 1;
        if (d.m.comp.cat === "juniori") r.jun += 1;
        acc.set(d.o, r);
      }
      const rows = [...acc.values()]
        .filter((r) => metric !== "galbene" || r.n >= MIN_CARD_MATCHES)
        .map((r) => ({ ...r, v: metric === "galbene" ? r.y / r.n : r.n }))
        .sort((a, b) => b.v - a.v || b.n - a.n || a.o.name.localeCompare(b.o.name, "ro"))
        .map((r, k) => ({ ...r, rank: k + 1 }));
      const show = (r) => (metric === "galbene" ? nf1.format(r.v) : fmt(r.v));
      const unit = metric === "galbene" ? "galbene / meci" : "meciuri";
      const showSplit = metric !== "galbene" && p.cats.some((c) => SENIOR.includes(c)) && p.set.has("juniori");

      // Arbitru central – club, pe aceleași filtre de județ și competiție.
      const clubTotal = new Map();
      for (const m of ms) {
        if (st.comp && String(m.comp.i) !== st.comp) continue;
        for (const c of [m.home, m.away]) clubTotal.set(c, (clubTotal.get(c) || 0) + 1);
      }
      const pairs = new Map();
      for (const d of allDels) {
        if (d.group !== "central" || !inScope(d)) continue;
        for (const c of [d.m.home, d.m.away]) {
          if (!c.slug) continue;
          const key = `${d.o.i}:${c.i}`;
          const pr = pairs.get(key) || { o: d.o, club: c, n: 0 };
          pr.n += 1;
          pairs.set(key, pr);
        }
      }
      const pairRows = [...pairs.values()].filter((pr) => pr.n >= 3)
        .map((pr) => ({ ...pr, total: clubTotal.get(pr.club), share: pr.n / clubTotal.get(pr.club) }))
        .sort((a, b) => b.n - a.n || b.share - a.share).slice(0, 25);
      const scopeLabel = [F.rol ? GROUP_LABEL[F.rol] : "toate rolurile", F.judet, st.comp ? compLabel(competitions[st.comp]) : null].filter(Boolean).join(" · ");

      return [
        F.rol === "central" ? h("div", { class: "metric-row" },
          segmented("Măsură", "metric", metric, [["meciuri", "Meciuri"], ["galbene", "Galbene pe meci"]], (v) => { st.metric = v; update(); }),
          metric === "galbene" ? h("p", { class: "muted small" },
            `Minimum ${MIN_CARD_MATCHES} meciuri terminate ca central, doar în competițiile cu cartonașe înregistrate.`) : null) : null,
        rows.length ? h("ol", { class: "podium", "aria-label": "Primii trei" }, rows.slice(0, 3).map((r) => h("li", { class: "tile podium-item" },
          h("span", { class: "rank-badge" }, String(r.rank)),
          h("div", { class: "podium-name" }, officialLink(r.o)),
          h("div", { class: "muted small" }, officialCounty(r.o) || "—"),
          h("div", { class: "tile-value" }, show(r)), h("div", { class: "tile-sub" }, unit)))) : null,
        section("clasament", `Clasament · ${scopeLabel}`, null,
          dataTable([
            { label: "#", num: true, value: (r) => r.rank },
            { label: "Oficial", render: (r) => officialLink(r.o) },
            { label: "Județ", opt: true, render: (r) => officialCounty(r.o) || "—" },
            { label: metric === "galbene" ? "Galbene / meci" : "Meciuri", num: true, value: (r) => r.v, render: show },
            ...(metric === "galbene" ? [{ label: "Meciuri", num: true, opt: true, value: (r) => r.n }] : []),
            ...(showSplit ? [{ label: "Seniori", num: true, opt: true, value: (r) => r.sen }, { label: "Juniori", num: true, opt: true, value: (r) => r.jun }] : []),
            { label: "", bar: true, opt: true, value: (r) => r.v },
          ], rows.slice(3, 50), rows.length ? "Doar trei oficiali corespund filtrelor." : "Niciun oficial pentru aceste filtre.")),
        section("perechi", "Arbitru central – club: cele mai dese întâlniri",
          "De câte ori a condus același arbitru meciuri ale aceluiași club. Frecvența singură nu indică o problemă (în ligile mici sunt puțini arbitri), dar e un punct de plecare pentru întrebări.",
          dataTable([
            { label: "Arbitru", render: (pr) => officialLink(pr.o) },
            { label: "Club", render: (pr) => clubLink(pr.club) },
            { label: "Meciuri conduse", num: true, value: (pr) => pr.n },
            { label: "Meciuri ale clubului", num: true, opt: true, value: (pr) => pr.total },
            { label: "Pondere", num: true, render: (pr) => pf.format(pr.share) },
            { label: "", bar: true, opt: true, value: (pr) => pr.share },
          ], pairRows, "Nicio pereche cu cel puțin 3 meciuri.")),
      ];
    }

    function roluri(p, ms, allDels) {
      const presentCats = CATS.map((c) => c.key).filter((c) => p.set.has(c) && ms.some((m) => m.comp.cat === c));
      const seniorPresent = presentCats.filter((c) => SENIOR.includes(c));
      // Coloana „Seniori” (L1+L2+L3+Cupă) apare după Cupă, când există și alte categorii de comparat.
      const catCols = [...seniorPresent.map((c) => ({ key: c, label: CAT[c].col, opt: true }))];
      if (seniorPresent.length > 1 && presentCats.length > seniorPresent.length) catCols.push({ key: "seniori", label: "Seniori" });
      else catCols.forEach((c) => { c.opt = false; });
      catCols.push(...presentCats.filter((c) => !SENIOR.includes(c)).map((c) => ({ key: c, label: CAT[c].col })));
      const inCol = (d, key) => (!key || (key === "seniori" ? SENIOR.includes(d.m.comp.cat) : d.m.comp.cat === key));
      const groups = ROLE_GROUPS.map(([g]) => g).filter((g) => allDels.some((d) => d.group === g));
      const cellCount = (g, key) => allDels.filter((d) => (!g || d.group === g) && inCol(d, key)).length;
      const officialsIn = (key) => new Set(allDels.filter((d) => inCol(d, key)).map((d) => d.o)).size;
      const ligOf = (key) => (key === "seniori" ? "seniori" : presetForCat(key));
      const colCls = (c) => ["num", c.opt ? "opt" : ""].join(" ").trim();
      const segs = roleSegments(allDels);
      return [
        section("roluri", "Delegări pe rol", "„Arbitru 1” de la juniorii cu doi arbitri e numărat ca central.",
          allDels.length ? h("div", { class: "donut-wrap" }, donut(segs, allDels.length, "delegări"), legend(segs, allDels.length))
            : h("p", { class: "muted" }, "Nicio delegare.")),
        section("roluri-ligi", "Pe rol și ligă", "Apasă pe un număr ca să vezi oficialii.",
          h("div", { class: "table-wrap" }, h("table", { class: "data matrix" },
            h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Rol"),
              catCols.map((c) => h("th", { scope: "col", class: colCls(c) }, c.label)), h("th", { scope: "col", class: "num" }, "Total"))),
            h("tbody", {},
              groups.map((g) => h("tr", {}, h("th", { scope: "row" }, GROUP_LABEL[g]),
                catCols.map((c) => {
                  const n = cellCount(g, c.key);
                  return h("td", { class: `${colCls(c)}${c.key === "seniori" ? " strong" : ""}` },
                    n ? h("a", { href: hashFor("oficiali", { lig: ligOf(c.key), rol: g }), title: "Vezi oficialii" }, fmt(n)) : "·");
                }),
                h("td", { class: "num strong" }, fmt(cellCount(g, null))))),
              h("tr", { class: "total-row" }, h("th", { scope: "row" }, "Oficiali distincți"),
                catCols.map((c) => h("td", { class: colCls(c) }, fmt(officialsIn(c.key)))), h("td", { class: "num strong" }, fmt(officialsIn(null)))))))),
      ];
    }

    function update() {
      setShared(F);
      const p = PRESET[F.lig];
      replaceQuery(`statistici/${tab}`, {
        ...sharedParams(F), judet: tab === "clasament" ? F.judet : "", rol: tab === "judete" || tab === "clasament" ? F.rol : "",
        comp: tab === "clasament" ? st.comp : "", sort: st.sort.key, dir: st.sort.dir,
        metric: tab === "clasament" && F.rol === "central" && st.metric !== "meciuri" ? st.metric : "",
        harta: tab === "judete" && st.harta !== "dels" ? st.harta : "",
      });
      document.title = `Statistici · ${STAT_TABS.find(([k]) => k === tab)[1]} · ${p.label} — Transparență arbitri`;
      const ms = matches.filter((m) => p.set.has(m.comp.cat));
      const allDels = ms.flatMap((m) => m.dels);
      const changes = changeEvents.filter((e) => p.set.has(e.m.comp.cat));

      put(tabsNav, STAT_TABS.map(([k, label]) => h("a", {
        href: hashFor(`statistici/${k}`, { lig: sharedParams(F).lig }), "aria-current": k === tab ? "page" : null,
      }, label)));
      const counts = {};
      for (const pr of PRESETS) counts[pr.key] = matches.reduce((s, m) => s + (PRESET[pr.key].set.has(m.comp.cat) ? 1 : 0), 0);
      rebuild(bar, () => [
        leagueChips(F.lig, (k) => {
          F.lig = k;
          if (st.comp && !PRESET[k].set.has(competitions[st.comp].cat)) st.comp = "";
          update();
        }, counts),
        tab === "judete" || tab === "clasament" ? h("div", { class: "qbar-row" },
          selectField("Rol", "rol", F.rol, roleOptions, (v) => { F.rol = v; update(); }),
          tab === "clasament" ? [
            selectField("Județ (CJA)", "judet", F.judet, countyOptions, (v) => { F.judet = v; update(); }),
            selectField("Competiție", "comp", st.comp, compOptionsFor(p), (v) => { st.comp = v; update(); }),
          ] : null) : null,
      ]);
      put(tiles, h("div", { class: "tiles" },
        tile("Meciuri cu delegări", fmt(ms.length)),
        tile("Oficiali", fmt(new Set(allDels.map((d) => d.o)).size)),
        tile("Delegări", fmt(allDels.length)),
        tile("Competiții", fmt(new Set(ms.map((m) => m.comp)).size)),
        h("a", { class: "tile tile-btn", href: hashFor("delegari/modificari", { lig: F.lig === "toate" ? "" : F.lig }) },
          h("div", { class: "tile-label" }, "Modificări după publicare"), h("div", { class: "tile-value" }, fmt(changes.length)),
          h("div", { class: "tile-sub" }, "vezi lista ›"))));
      rebuild(results, () => (tab === "judete" ? judete(p, ms, allDels)
        : tab === "competitii" ? competitii(ms)
          : tab === "clasament" ? clasament(p, ms, allDels)
            : roluri(p, ms, allDels)));
    }

    update();
    return h("div", {}, pageHead("Statistici", `Sezonul ${D.season}, din datele publice de delegare.`), tabsNav, bar, tiles, results);
  }

  // ================= căutare (oficiali, echipe, județe, competiții) =================
  let countyFactsCache = null;
  function countyFacts() {
    if (!countyFactsCache) {
      const [a, b] = periodRange("sapt");
      countyFactsCache = D.counties.map(() => ({ officials: 0, week: new Set() }));
      for (const o of officials) if (o.county >= 0 && o.count) countyFactsCache[o.county].officials += 1;
      for (const m of matches) {
        if (m.day < a || m.day >= b) continue;
        for (const d of m.dels) if (d.o.county >= 0) countyFactsCache[d.o.county].week.add(m);
      }
    }
    return countyFactsCache;
  }
  const countyEntries = D.counties.map((name, i) => ({ name, i, norm: norm(name) }));

  // Fiecare rezultat are un fapt-cheie, ca multe întrebări să aibă răspuns fără niciun clic.
  function findAll(text) {
    const n = norm(text).trim();
    if (n.length < 2) return [];
    const score = (s) => (s.startsWith(n) ? 0 : s.includes(` ${n}`) ? 1 : s.includes(n) ? 2 : -1);
    const ranked = (arr, key, weight) => arr.map((x) => [x, score(key(x))]).filter(([, s]) => s >= 0)
      .sort((a, b) => a[1] - b[1] || weight(b[0]) - weight(a[0])).map(([x]) => x);
    const facts = countyFacts();
    // Două cuvinte care se regăsesc în gazde și în oaspeți („fcsb cfr”) caută meciul dintre ele.
    const words = n.split(/\s+/).filter((w) => w.length >= 3);
    const matchHits = words.length < 2 ? [] : matches
      .filter((m) => words.every((w) => m.home.norm.includes(w) || m.away.norm.includes(w))
        && words.some((w) => m.home.norm.includes(w)) && words.some((w) => m.away.norm.includes(w)))
      .sort((a, b) => Math.abs(daysBetween(todayIso, a.day)) - Math.abs(daysBetween(todayIso, b.day))).slice(0, 5)
      .map((m) => ({
        group: "Meciuri", label: `${m.home.name} – ${m.away.name}`, href: matchHref(m),
        sub: `${dfShort.format(parseDay(m.day))} · ${CAT[m.comp.cat].short} · ${scoreText(m)}`,
      }));
    return [
      ...matchHits,
      ...ranked(officials.filter((o) => o.count), (o) => o.normName, (o) => o.count).slice(0, 6).map((o) => {
        const next = nextDelegation(o);
        return {
          group: "Oficiali", label: o.name, href: `#/arbitru/${o.slug}`,
          sub: [officialCounty(o), `${fmt(o.count)} meciuri`, next ? `delegat ${dfDM.format(parseDay(next.m.day))}` : null].filter(Boolean).join(" · "),
        };
      }),
      ...ranked(clubs.filter((c) => c.matches.length), (c) => c.norm, (c) => c.matches.length).slice(0, 5).map((c) => {
        const next = nextMatch(c);
        return {
          group: "Echipe", label: c.name, href: `#/echipa/${c.slug}`,
          sub: [`${fmt(c.matches.length)} meciuri`, next ? `următorul ${dfDM.format(parseDay(next.day))}` : null].filter(Boolean).join(" · "),
        };
      }),
      ...ranked(countyEntries, (c) => c.norm, (c) => facts[c.i].officials).slice(0, 3).map((c) => ({
        group: "Județe", label: c.name, href: countyHref(c.name),
        sub: `${fmt(facts[c.i].officials)} oficiali · ${fmt(facts[c.i].week.size)} meciuri săptămâna aceasta`,
      })),
      ...ranked(competitions, (c) => norm(`${c.name} ${c.org}`), () => 0).slice(0, 5)
        .map((c) => ({ group: "Competiții", label: compLabel(c), sub: CAT[c.cat].label, href: compHref(c) })),
    ];
  }

  const searchToggle = document.getElementById("search-toggle");
  // Cu câmpul gol: scurtături personale și ultimele căutări (doar linkuri interne, validate la citire).
  function suggestions() {
    const out = [];
    const me = myOfficial();
    const county = myCounty();
    if (me) out.push({ group: "Scurtături", label: me.name, sub: "Profilul meu", href: `#/arbitru/${me.slug}`, keep: false });
    if (county) out.push({ group: "Scurtături", label: county, sub: "Județul meu", href: countyHref(county), keep: false });
    for (const r of Array.isArray(prefs.recent) ? prefs.recent : []) {
      if (r && typeof r.label === "string" && typeof r.href === "string" && r.href.startsWith("#/")) {
        out.push({ group: "Recente", label: r.label, sub: typeof r.sub === "string" ? r.sub : "", href: r.href });
      }
    }
    return out;
  }
  function remember(it) {
    if (it.keep === false) return;
    const recent = (Array.isArray(prefs.recent) ? prefs.recent : []).filter((r) => r && r.href !== it.href);
    setPref("recent", [{ label: it.label, sub: it.sub, href: it.href }, ...recent].slice(0, 5));
  }
  function closeSearchOverlay(restoreFocus) {
    if (!document.body.classList.contains("search-open")) return;
    document.body.classList.remove("search-open");
    if (searchToggle) {
      searchToggle.setAttribute("aria-expanded", "false");
      if (restoreFocus) searchToggle.focus();
    }
  }

  function makeSearch(id, placeholder) {
    const input = h("input", {
      type: "search", id, role: "combobox", "aria-expanded": "false", "aria-controls": `${id}-list`,
      "aria-autocomplete": "list", "aria-label": "Caută arbitru, echipă, județ sau competiție", placeholder, autocomplete: "off",
    });
    const list = h("ul", { id: `${id}-list`, role: "listbox", class: "search-list", hidden: true, "aria-label": "Rezultate" });
    let items = [];
    let active = -1;

    function draw() {
      const typed = input.value.trim().length >= 2;
      const open = typed || (!input.value.trim() && items.length > 0 && document.activeElement === input);
      list.replaceChildren();
      let lastGroup = null;
      items.forEach((it, i) => {
        if (it.group !== lastGroup) {
          list.append(h("li", { class: "search-group", role: "presentation" }, it.group));
          lastGroup = it.group;
        }
        list.append(h("li", {
          id: `${id}-${i}`, role: "option", class: "search-opt", "aria-selected": String(i === active),
          onmousedown: (e) => { e.preventDefault(); go(i); },
        }, h("span", {}, it.label), h("span", { class: "muted small" }, it.sub)));
      });
      if (typed && !items.length) list.append(h("li", { class: "search-empty", role: "presentation" }, "Niciun rezultat"));
      list.hidden = !open;
      input.setAttribute("aria-expanded", String(open));
      if (active >= 0) {
        input.setAttribute("aria-activedescendant", `${id}-${active}`);
        document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
      } else input.removeAttribute("aria-activedescendant");
    }
    function close() { list.hidden = true; input.setAttribute("aria-expanded", "false"); }
    function go(i) {
      const it = items[i];
      if (!it) return;
      remember(it);
      input.value = "";
      items = [];
      active = -1;
      close();
      input.blur();
      closeSearchOverlay(false);
      location.hash = it.href;
    }
    input.addEventListener("input", () => {
      items = input.value.trim() ? findAll(input.value) : suggestions();
      active = items.length && input.value.trim() ? 0 : -1;
      draw();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" && items.length) { active = (active + 1) % items.length; draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp" && items.length) { active = (active - 1 + items.length) % items.length; draw(); e.preventDefault(); }
      else if (e.key === "Enter" && active >= 0) { go(active); e.preventDefault(); }
      else if (e.key === "Escape") {
        if (!input.value) closeSearchOverlay(true);
        input.value = "";
        items = [];
        close();
      }
    });
    input.addEventListener("blur", () => setTimeout(close, 150));
    input.addEventListener("focus", () => {
      if (!input.value.trim()) { items = suggestions(); active = -1; }
      draw();
    });
    return h("div", { class: "search-box" }, input, list);
  }

  function setupHeaderSearch() {
    const wrap = document.getElementById("search");
    if (!wrap) return;
    const box = makeSearch("global-q", "Caută arbitru, echipă, județ  /");
    const input = box.querySelector("input");
    wrap.append(box, h("button", { type: "button", class: "btn search-close", onclick: () => closeSearchOverlay(true) }, "Închide"));
    const open = () => {
      document.body.classList.add("search-open");
      if (searchToggle) searchToggle.setAttribute("aria-expanded", "true");
      input.focus();
    };
    if (searchToggle) searchToggle.addEventListener("click", open);
    document.addEventListener("keydown", (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : "";
      if (e.key === "/" && !/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) {
        e.preventDefault();
        if (isPhone()) open();
        else input.focus();
      }
    });
  }

  // ================= pornire =================
  const ROUTES = {
    acasa: viewHome, delegari: (q, rest) => (rest[0] === "modificari" ? viewChanges(q) : viewDelegations(q)),
    meci: viewMatch, oficiali: viewOfficials, arbitri: viewOfficials, arbitru: viewProfile,
    echipe: viewTeams, echipa: viewTeam, judet: viewCounty, statistici: viewStats,
  };
  const TAB_OF = {
    acasa: "acasa", delegari: "delegari", meci: "delegari", oficiali: "oficiali", arbitri: "oficiali", arbitru: "oficiali",
    echipe: "echipe", echipa: "echipe", judet: "statistici", statistici: "statistici",
  };
  let activeTab = "acasa";
  function navHref(route) {
    if (route === "acasa") return "#/";
    if (route === "delegari") {
      // Fără județ ales în sesiune, „Delegări” se deschide pe județul salvat, cu toate ligile lui.
      const judet = shared.judet || myCounty();
      return hashFor("delegari", { lig: shared.lig || (judet && !shared.judet ? "toate" : ""), judet });
    }
    if (route === "echipe") return hashFor("echipe", { lig: shared.lig });
    return hashFor(route, shared);
  }
  function updateTabs() {
    for (const a of document.querySelectorAll("a[data-route]")) {
      a.setAttribute("href", navHref(a.dataset.route));
      if (a.dataset.route === activeTab) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
  }
  const scrollMem = new Map();
  let navCount = 0;
  let firstRender = true;
  function render(quiet = false) {
    const { parts, q } = parseHash();
    const route = Object.hasOwn(ROUTES, parts[0]) ? parts[0] : "acasa";
    activeTab = TAB_OF[route];
    closeSearchOverlay(false);
    app.replaceChildren(ROUTES[route](q, parts.slice(1)));
    updateTabs();
    window.scrollTo(0, scrollMem.get(location.hash) || 0);
    if (!firstRender && !quiet) {
      const h1 = app.querySelector("h1");
      if (h1) h1.focus({ preventScroll: true });
    }
    firstRender = false;
  }
  window.addEventListener("hashchange", (e) => {
    scrollMem.set(new URL(e.oldURL).hash, window.scrollY);
    navCount += 1;
    render();
  });
  // Telefon ↔ ecran mare schimbă așezarea filtrelor, deci pagina se redesenează din adresă.
  window.matchMedia("(max-width: 640px)").addEventListener("change", () => {
    scrollMem.set(location.hash, window.scrollY);
    render(true);
  });
  const topBar = document.querySelector(".top");
  if (topBar && "ResizeObserver" in window) {
    new ResizeObserver(() => document.documentElement.style.setProperty("--header-h", `${topBar.offsetHeight}px`)).observe(topBar);
  }
  // Pe telefon, antetul se ascunde la derulare în jos și revine la derulare în sus, ca filtrele lipite să aibă loc.
  let lastY = window.scrollY;
  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    if (Math.abs(y - lastY) < 8) return;
    document.body.classList.toggle("header-hidden", isPhone() && y > lastY && y > 120 && !document.body.classList.contains("search-open"));
    lastY = y;
  }, { passive: true });
  // Lucru fără semnal (pe teren): ultima versiune descărcată rămâne disponibilă. Doar pe http(s), nu din fișier local.
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
  const skip = document.getElementById("skip");
  if (skip) {
    skip.addEventListener("click", (e) => {
      e.preventDefault();
      const target = app.querySelector("h1") || app;
      target.focus();
    });
  }

  document.getElementById("foot").append(
    h("p", {}, "Date preluate din pagina publică de delegări a hailafotbal.ro (FRF). Proiect independent, neafiliat FRF sau Hai la fotbal."),
    h("p", {}, `Sezonul ${D.season} · actualizat ${dfShort.format(parseDay(dataAt))}, ${dataAt.slice(11, 16)}`
      + ` · ${fmt(matches.length)} meciuri cu delegări, ${fmt(officials.length)} oficiali`));
  setupHeaderSearch();
  render();
})();
