/* Updated — static front end. One tab per domain (data/domains.json): AI (data/index.json + data/days/) and the
   other domains (data/<id>/index.json + data/<id>/days/). Two pages belong to no domain: Today, and the weekly Vision
   edition (assets/vision.js).
   Routes: #/ · #/vision[/<date>[/<pick>]] · #/<domain>[/day/<date>[/<item>] | /week/<id> | /browse?...]; old #/day and
   #/browse links are AI's (parseRoute has the other old ones).
   All content is rendered with textContent (never innerHTML) so digest text can't inject markup. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const S = {
    domains: [], dom: null, D: null, byDom: new Map(), editions: [],
    index: null, dayFiles: new Map(), groupOf: {}, dates: [], dateSet: new Set(),
    calMonth: null, calMode: "day", rangeStart: null, reviewOn: {}, weekOf: {},
    others: {}, place: null,
    f: { type: "all", tags: new Set(), cats: new Set(), q: "", from: null, to: null },
  };

  // ---------- helpers
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (k === "dataset") Object.assign(n.dataset, v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) n.append(c instanceof Node ? c : document.createTextNode(c));
    return n;
  }
  const dObj = (iso) => new Date(iso + "T12:00:00");
  const fmtLong = (iso) => dObj(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const fmtShort = (iso) => dObj(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const fmtDay = (iso, year) => dObj(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year });
  const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const safeUrl = (u) => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);
  // Icons: Phosphor (MIT) path data from assets/icons.js, drawn as inline SVG (filled variant for selected tabs).
  const SVGNS = "http://www.w3.org/2000/svg";
  function ico(name, fill = false, cls = "ico") {
    const I = (window.AIUIcons || {})[name] || {}, ds = (fill && I.f) || I.r || [];
    const s = document.createElementNS(SVGNS, "svg");
    s.setAttribute("viewBox", "0 0 256 256"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", cls); s.setAttribute("fill", "currentColor");
    for (const d of ds) { const p = document.createElementNS(SVGNS, "path"); p.setAttribute("d", d); s.append(p); }
    return s;
  }
  const TOPIC_ICON = { vision: "compass", ai: "sparkle", business: "chart-line-up", science: "atom", biology: "dna", tech: "cpu" };
  const tile = (id, hue) => el("span", { class: "tile-ico", style: `--nh: ${hue}` }, ico(TOPIC_ICON[id] || "newspaper", true));
  const dayName = (iso) => dObj(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  function fmtRange(a, b) {
    const A = dObj(a), B = dObj(b), m = (d) => d.toLocaleDateString("en-US", { month: "short" });
    return A.getMonth() === B.getMonth() ? `${m(A)} ${A.getDate()}–${B.getDate()}, ${B.getFullYear()}`
      : `${m(A)} ${A.getDate()} – ${m(B)} ${B.getDate()}, ${B.getFullYear()}`;
  }

  async function getJSON(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
  }
  const dataBase = (dom) => (dom === "ai" ? "data/" : `data/${dom}/`);
  const home = (dom = S.dom) => `#/${dom}`;
  const dayHref = (date, item, dom = S.dom) => `#/${dom}/day/${date}${item ? "/" + item : ""}`;
  const paperWord = () => (S.D && S.D.paper_label) || "Papers";
  const paperNoun = (n) => (paperWord() === "Research" ? "research paper" : "paper") + (n === 1 ? "" : "s");
  const weekHref = (id) => `#/${S.dom}/week/${id}`;
  // items live in monthly files (index.item_months); only browsing and search need them
  async function loadItems(D = S.D, index = S.index) {
    if (index.items) return index.items;
    const base = D.index.replace(/index\.json$/, "");
    const parts = await Promise.all((index.item_months || []).map((m) => getJSON(`${base}items/${m.month}.json`).catch(() => [])));
    return (index.items = parts.flat());
  }
  // A search matches when every word is there, in any order; "words in quotes" must stand together.
  function matcher(q) {
    const words = [...q.toLowerCase().replace(/[“”]/g, '"').matchAll(/"([^"]+)"|[^\s"]+/g)].map((m) => (m[1] || m[0]).trim()).filter(Boolean);
    return (it) => { const t = `${it.title} ${it.tldr} ${it.byline}`.toLowerCase(); return words.every((w) => t.includes(w)); };
  }

  async function getDay(date, dom = S.dom) {
    const k = `${dom}/${date}`;
    if (!S.dayFiles.has(k)) S.dayFiles.set(k, getJSON(`${dataBase(dom)}days/${date}.json`));
    return S.dayFiles.get(k);
  }

  // Switch the digest state (index, dates, tag groups, calendar marks) to a domain; cached per domain.
  async function useDomain(dom) {
    if (S.dom === dom && S.index) return;
    if (!S.byDom.has(dom)) {
      const D = S.domains.find((d) => d.id === dom);
      let index;
      try { index = await getJSON(D.index); } catch (e) { index = { days: [], items: [], tag_groups: {}, tag_counts: {}, news_categories: [], category_counts: {}, weeks: [] }; }
      const st = { D, index, dates: index.days.map((d) => d.date), groupOf: {}, reviewOn: {}, weekOf: {} };
      st.dateSet = new Set(st.dates);
      for (const [g, tags] of Object.entries(index.tag_groups)) for (const t of tags) st.groupOf[t] = g;
      // a week's review belongs to the Sunday after it, which has no digest
      for (const w of index.weeks || []) {
        const sun = dObj(w.end); sun.setDate(sun.getDate() + 1);
        st.reviewOn[isoOf(sun)] = w.id;
        for (let d = dObj(w.start); isoOf(d) <= w.end; d.setDate(d.getDate() + 1)) st.weekOf[isoOf(d)] = w;
      }
      S.byDom.set(dom, st);
    }
    const st = S.byDom.get(dom);
    Object.assign(S, { dom, D: st.D, index: st.index, dates: st.dates, dateSet: st.dateSet, groupOf: st.groupOf, reviewOn: st.reviewOn, weekOf: st.weekOf });
    S.f = blankFilters(); S.rangeStart = null;
    $("#search").placeholder = `Search ${st.D.name}`;            // (a search covers one topic; its results link to the others)
    const latest = S.dates[0] ? dObj(S.dates[0]) : new Date();
    S.calMonth = new Date(latest.getFullYear(), latest.getMonth(), 1);
    $("#typeSeg").children[1].textContent = paperWord();
    $("#typeSeg").hidden = !st.D.papers;                         // news-only domains have no papers
    $("#tagsTitle").closest(".panel").hidden = !st.D.papers;
    $("#tagsTitle").textContent = `${paperWord() === "Papers" ? "Paper" : paperWord()} tags`;
  }

  // ---------- routing
  function filtersActive() {
    const f = S.f;
    return f.type !== "all" || f.tags.size || f.cats.size || f.q || f.from;
  }
  function browseHash() {
    const f = S.f, p = new URLSearchParams();
    if (f.type !== "all") p.set("type", f.type);
    if (f.tags.size) p.set("tags", [...f.tags].join("|"));
    if (f.cats.size) p.set("cats", [...f.cats].join("|"));
    if (f.q) p.set("q", f.q);
    if (f.from) p.set("from", f.from);
    if (f.to) p.set("to", f.to);
    return `#/${S.dom}/browse` + (p.toString() ? "?" + p : "");
  }
  // typing: the searches made while one query is typed share a Back step.
  function applyFilters({ typing = false } = {}) {
    const to = filtersActive() ? browseHash() : home();
    if (to === location.hash) { syncSidebar(S.current); return; }
    S.filtering = true;                                          // (read by onRoute)
    const now = Date.now(), going = typing && S.lastTyped && now - S.lastTyped < 4000 && S.current && S.current.view === "browse";
    S.lastTyped = typing ? now : 0;
    if (going) location.replace(to); else location.hash = to;
  }

  // Today and Vision stand apart from the topics: no filters, no calendar, no topic switch.
  const VISION = { id: "vision", name: "Vision", hue: 350 };
  const apart = (r) => r.view === "today" || r.view === "vision";

  function parseRoute() {
    let full = location.hash.replace(/^#/, "").replace(/^\/health(?=\/|$)/, "/biology");   // Health became Biology
    // Trends was part of AI until Vision replaced it: only its Week in review lives on, in the AI tab
    const old = full.match(/^(?:\/ai)?\/trends(?:\/week\/([\w-]+))?(?=[/?]|$)/);
    if (old) { full = old[1] ? `/ai/week/${old[1]}` : "/vision"; history.replaceState(history.state, "", `#${full}`); }
    if (full === "" || full === "/" || full === "/today") return { view: "today", dom: S.dom || "ai" };
    const v = full.match(/^\/vision(?=[/?]|$)(?:\/([\w-]+)(?:\/([\w.-]+))?)?/);
    if (v) return { view: "vision", date: v[1] || null, item: v[2] || null, dom: S.dom || "ai" };
    const dm = full.match(/^\/([a-z]+)(\/.*)?$/);
    const known = dm && S.domains.some((d) => d.id === dm[1]);
    const dom = known ? dm[1] : "ai", h = known ? dm[2] || "" : full;   // old links without a domain are AI
    if (!known && !/^\/(day|browse)(?=[/?]|$)/.test(h)) {                // not a page (any more): show Today, at its own address
      history.replaceState(null, "", "#/");
      return { view: "today", dom: S.dom || "ai" };
    }
    const m = h.match(/^\/day\/(\d{4}-\d{2}-\d{2})(?:\/([\w.-]+))?/);
    if (m) return { view: "day", date: m[1], item: m[2] || null, dom };
    const wk = h.match(/^\/week\/([\w-]+)/);
    if (wk) return { view: "week", id: wk[1], dom };
    if (h.startsWith("/browse")) {
      const p = new URLSearchParams(h.split("?")[1] || "");
      S.f.type = ["paper", "news"].includes(p.get("type")) ? p.get("type") : "all";
      S.f.tags = new Set((p.get("tags") || "").split("|").filter(Boolean));
      S.f.cats = new Set((p.get("cats") || "").split("|").filter(Boolean));
      S.f.q = p.get("q") || "";
      S.f.from = p.get("from"); S.f.to = p.get("to") || p.get("from");
      return { view: "browse", dom, keep: true };
    }
    return { view: "day", date: null, dom };
  }

  // Each history entry keeps where the reader was (scroll, opened stories and lists, shelf positions, the focused link),
  // so Back, Forward and a reload return there. The entry's key lives in history.state, the places in sessionStorage.
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  const places = (() => { try { return new Map(JSON.parse(sessionStorage.getItem("places") || "[]")); } catch (e) { return new Map(); } })();
  function leavePlace() {
    if (!S.place) return;
    const main = $("#main"), a = document.activeElement;
    places.delete(S.place);
    places.set(S.place, {
      y: window.scrollY,
      open: [...main.querySelectorAll(".card.expanded")].map((c) => c.id),
      lists: [...main.querySelectorAll("details")].map((d) => d.open),
      shelves: [...main.querySelectorAll(".today-grid")].map((g) => g.scrollLeft),
      link: a && main.contains(a) ? a.getAttribute("href") : null,
    });
    while (places.size > 60) places.delete(places.keys().next().value);
  }
  function storePlaces() {
    leavePlace();
    try { sessionStorage.setItem("places", JSON.stringify([...places])); } catch (e) { /* storage unavailable */ }
  }
  async function returnToPlace(p) {
    const main = $("#main");
    await Promise.all(p.open.map((id) => {
      const card = document.getElementById(id);
      return card && !card.classList.contains("expanded") && card.openStory ? card.openStory() : null;
    }));
    [...main.querySelectorAll("details")].forEach((d, i) => { if (p.lists[i] != null) d.open = p.lists[i]; });
    [...main.querySelectorAll(".today-grid")].forEach((g, i) => { g.scrollLeft = p.shelves[i] || 0; });
    if (S.also) await Promise.race([S.also, new Promise((done) => setTimeout(done, 600))]);   // (the line above the results that comes late)
    window.scrollTo({ top: p.y });
    return p.link && [...main.querySelectorAll("a[href]")].find((x) => x.getAttribute("href") === p.link);
  }

  // One route at a time: a change that arrives while a page is loading is drawn right after it.
  let routing = false, routeAgain = false;
  async function onRoute() {
    S.byFilter = S.filtering; S.filtering = false;               // the filters asked for this page: they keep the focus and stay open
    if (!S.byFilter) { S.dropSearch(); S.lastTyped = 0; }                             // going elsewhere ends a search still being typed
    if (routing) { routeAgain = true; return; }
    routing = true;
    try { do { routeAgain = false; await route(); } while (routeAgain); } finally { routing = false; }
  }

  async function route() {
    const main = $("#main"), had = document.activeElement, byFilter = S.byFilter;
    const keep = had && had.dataset ? had.dataset.keep : null, first = !S.current;
    leavePlace();
    S.place = null;
    let key = (history.state || {}).place;
    S.also = null;
    let r = parseRoute();
    const back = key ? places.get(key) : null;
    if (!key) { key = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; history.replaceState({ place: key }, ""); }
    // the page stays until the next one is ready; only a slow load shows a notice
    const slow = setTimeout(() => main.replaceChildren(el("div", { class: "loading", text: "Loading…" })), first ? 0 : 250);
    if (!apart(r) && r.dom !== S.dom) {
      const filters = r.view === "browse" ? { ...S.f } : null;
      await useDomain(r.dom);
      if (filters) r = parseRoute();   // browse filters were parsed before the switch reset them
    }
    if (r.view !== "browse") { S.f = blankFilters(); S.rangeStart = null; }
    if (r.view === "day") {
      r.date = r.date || S.dates[0];
      if (r.date) S.calMonth = new Date(dObj(r.date).getFullYear(), dObj(r.date).getMonth(), 1);
    }
    if (r.view === "vision" && S.editions.length) r.date = r.date || S.editions[0].date;
    if (S.f.from) {                                               // a date range (also from a link): shown as one in the calendar
      const range = `${S.dom} ${S.f.from} ${S.f.to}`;
      if (S.rangeShown !== range) S.calMonth = new Date(dObj(S.f.to).getFullYear(), dObj(S.f.to).getMonth(), 1);
      S.rangeShown = range; setCalMode("range");
    } else { S.rangeShown = null; if (r.view !== "browse") setCalMode("day"); }
    const tab = apart(r) ? r.view : r.dom, tabD = [VISION, ...S.domains].find((d) => d.id === tab);
    document.documentElement.dataset.tab = tab;
    document.documentElement.style.setProperty("--tab-hue", String((tabD && tabD.hue) || 172));   // style.css derives --th from it
    $(".layout").classList.toggle("wide", apart(r));
    for (const a of document.querySelectorAll("#viewNav a")) {
      const on = a.dataset.view === tab;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
    const tabKey = apart(r) ? r.view : "topics";
    if (tabKey === "topics") S.lastTopic = r.dom;
    for (const a of document.querySelectorAll("#tabBar a")) {
      const on = a.dataset.tab === tabKey;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      a.querySelector("svg").replaceWith(ico(a.dataset.icon, on));
      if (a.dataset.tab === "topics") a.href = `#/${S.lastTopic || "ai"}`;
    }
    if (!byFilter) S.typing = false;                              // (not a search under way)
    syncSidebar(r);
    try {
      if (r.view === "today") await renderToday();
      else if (r.view === "vision") await window.AIUVision.render(main, S.editions, r.date);
      else if (r.view === "day") await renderDay(r.date, r.item);
      else if (r.view === "week") await renderWeek(r.id);
      else { await loadItems(); renderBrowse(); }
      if (!apart(r)) main.prepend(topicSeg(r));
    } catch (e) {
      main.replaceChildren(el("div", { class: "empty", text: `Could not load this view (${e.message}).` }));
    }
    clearTimeout(slow);
    const name = pageName(r);
    document.title = `${name} · Updated`;
    main.setAttribute("aria-label", name);
    for (const g of main.querySelectorAll(".seg")) {             // a row that scrolls shows its chosen button
      const on = g.querySelector(".on"), a = on && on.getBoundingClientRect(), b = g.getBoundingClientRect();
      if (on && (a.left < b.left || a.right > b.right)) g.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
    }
    paintBackdrop(r);
    if (S.wantSearch && !apart(r)) { S.setFilters(true, false); $("#search").focus({ preventScroll: true }); }
    else if (window.innerWidth < 900 && !(byFilter && r.view !== "today")) S.setFilters(false, false);
    S.wantSearch = false;
    $("#filtersToggle").classList.toggle("active", Boolean(filtersActive()));
    // where the reader lands: back where they were, else the linked story, else the top
    const target = r.item && document.getElementById(`item-${r.item}`);
    let land = null;
    if (back) land = await returnToPlace(back);
    else if (target) { target.scrollIntoView({ block: "start" }); target.tabIndex = -1; land = target; }
    else window.scrollTo({ top: 0 });
    if (keep && !back) land = main.querySelector(`[data-keep="${keep}"]`) || land;
    const sheetOpen = window.innerWidth < 900 && $("#sidebar").classList.contains("open");
    const now = document.activeElement, elsewhere = now && now !== document.body && !main.contains(now);
    if (!first && !sheetOpen && !(byFilter && elsewhere)) (land || main).focus({ preventScroll: true });
    S.place = key;
  }

  // The page's name, for the window title and for screen readers.
  function pageName(r) {
    if (r.view === "today") return "Today";
    const h1 = $("#main h1"), h = h1 ? h1.textContent : "", story = r.item && $(`#item-${CSS.escape(r.item)} :is(h2, h3)`);
    const part = r.view === "vision" ? VISION.name : S.D.name;
    if (story) return `${story.textContent} · ${part}`;
    if (r.view === "day") return location.hash.includes("/day/") && r.date ? `${S.D.name}, ${fmtShort(r.date)}` : S.D.name;
    if (r.view === "browse") return S.f.q ? `Search “${S.f.q}” · ${S.D.name}` : `Browse ${S.D.name}`;
    return h && h !== part ? `${h} · ${part}` : part;
  }

  // A segmented row that scrolls fades at the edge that hides more.
  const segEdge = (g) => { g.classList.toggle("scrolls", g.scrollLeft + g.clientWidth < g.scrollWidth - 2); g.classList.toggle("scrolled", g.scrollLeft > 2); };
  let fxQueued = false;
  function controlFx() {
    fxQueued = false;
    for (const g of document.querySelectorAll("#main .seg")) segEdge(g);
  }
  const queueFx = () => { if (!fxQueued) { fxQueued = true; requestAnimationFrame(controlFx); } };

  // Topic switcher for narrow windows (the sidebar lists the topics on wide ones).
  function topicSeg(r) {                                        // (on search results it takes the search along)
    return el("nav", { class: "seg topic-seg", "aria-label": "Topics" }, S.domains.map((d) =>
      el("a", { href: r.view === "browse" && S.f.q ? searchHref(d.id) : `#/${d.id}`, class: d.id === r.dom ? "on" : null, "aria-current": d.id === r.dom ? "page" : null, text: d.name })));
  }

  // ---------- sidebar
  function syncSidebar(r) {
    S.current = r;
    const box = $("#search");
    if (!(S.typing && document.activeElement === box)) box.value = S.f.q;   // never under the reader's typing
    for (const b of $("#typeSeg").children) setOn(b, b.dataset.type === S.f.type);
    renderCalendar();
    renderTags();
  }

  const setOn = (b, on) => { b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); };
  function setCalMode(mode) { S.calMode = mode; for (const b of document.querySelectorAll("[data-mode]")) setOn(b, b.dataset.mode === mode); }
  // Redraws a control's contents and gives the focus back to the button that had it (found again by its name).
  function redraw(box, ...kids) {
    const a = document.activeElement, name = (b) => b.getAttribute("aria-label") || (b.firstChild && b.firstChild.textContent);
    const had = a && box.contains(a) ? name(a) : null;
    box.replaceChildren(...kids);
    if (!had) return;
    const all = [...box.querySelectorAll("button:not(:disabled)")], same = all.find((b) => name(b) === had) || all[0];
    if (same) same.focus({ preventScroll: true });
  }

  // A Sunday has no digest: it opens the Vision edition of that day or, before there were any, the tab's Week in review
  // (which every day of its week links to as well).
  function sundayPage(iso) {
    const e = S.editions.find((x) => x.date === iso), week = S.reviewOn[iso];
    return e ? { href: `#/vision/${iso}`, name: "Vision edition", title: `Vision: ${e.headline}`, cls: "sum vision" }
      : week ? { href: weekHref(week), name: "week in review", title: "Week in review", cls: "sum" } : null;
  }

  function renderCalendar() {
    const box = $("#calendar");
    const m = S.calMonth;
    const first = new Date(m.getFullYear(), m.getMonth(), 1);
    const nDays = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const minD = S.dates.length ? dObj(S.dates[S.dates.length - 1]) : new Date();
    const maxD = S.dates.length ? dObj(S.dates[0]) : new Date();
    const prevOk = new Date(m.getFullYear(), m.getMonth(), 0) >= new Date(minD.getFullYear(), minD.getMonth(), 1);
    const nextOk = new Date(m.getFullYear(), m.getMonth() + 1, 1) <= maxD;
    const grid = el("div", { class: "cal-grid" }, ..."SMTWTFS".split("").map((c) => el("div", { class: "cal-dow", text: c })));
    for (let i = 0; i < first.getDay(); i++) grid.append(el("div"));
    const today = isoOf(new Date());
    const sel = S.current && S.current.view === "day" ? S.current.date : null;
    const from = S.rangeStart || S.f.from, to = S.rangeStart ? S.rangeStart : S.f.to;
    for (let d = 1; d <= nDays; d++) {
      const iso = isoOf(new Date(m.getFullYear(), m.getMonth(), d));
      const has = S.dateSet.has(iso);
      const sun = !has && sundayPage(iso);
      const ranged = S.calMode === "range";
      const cls = ["cal-day", has && "has", sun && sun.cls, ranged && "pickable", iso === today && "today",
        (iso === sel || iso === from || iso === to) && "sel",
        from && to && iso > from && iso < to && "inrange"].filter(Boolean).join(" ");
      grid.append(el("button", {
        class: cls, text: String(d), disabled: !has && !sun && !ranged, "aria-current": iso === sel ? "date" : null,
        "aria-pressed": ranged && from ? String(iso >= from && iso <= (to || from)) : null,
        "aria-label": fmtLong(iso) + (has ? " (digest available)" : sun ? ` (${sun.name})` : ""),
        title: sun ? sun.title : null,
        onclick: () => (sun && !ranged ? (location.hash = sun.href) : pickDate(iso)),
      }));
    }
    const head = el("div", { class: "cal-head" },
      el("button", { class: "cal-nav", "aria-label": "Previous month", disabled: !prevOk, onclick: () => shiftMonth(-1), text: "‹" }),
      el("strong", { text: m.toLocaleDateString("en-US", { month: "long", year: "numeric" }) }),
      el("button", { class: "cal-nav", "aria-label": "Next month", disabled: !nextOk, onclick: () => shiftMonth(1), text: "›" }));
    redraw(box, head, grid);
    const rings = [S.editions.length && "Vision", (S.index.weeks || []).length && "the Week in review"].filter(Boolean).join(" or ");
    $("#calHint").textContent = S.calMode === "range"
      ? (S.rangeStart ? "Now pick the end date." : (S.f.from ? `Showing ${fmtShort(S.f.from)} – ${fmtShort(S.f.to)}` : "Pick a start date."))
      : `Dots mark days with a digest${rings && `; ringed Sundays open ${rings}`}.`;
  }
  function shiftMonth(k) { S.calMonth = new Date(S.calMonth.getFullYear(), S.calMonth.getMonth() + k, 1); renderCalendar(); }

  function pickDate(iso) {
    if (S.calMode === "day") { location.hash = dayHref(iso); return; }
    if (!S.rangeStart) { S.rangeStart = iso; renderCalendar(); return; }
    const [a, b] = [S.rangeStart, iso].sort();
    S.rangeStart = null; S.f.from = a; S.f.to = b;
    applyFilters();
  }

  function renderTags() {
    const ix = S.index;
    const groups = Object.entries(ix.tag_groups).map(([g, tags]) =>
      el("div", { class: "tag-group" }, el("p", { class: "tag-group-name", text: g }),
        el("div", { class: "chips" }, tags.map((t) => chip(t, ix.tag_counts[t] || 0, S.f.tags, g)))));
    redraw($("#tags"), ...groups);
    redraw($("#cats"), ...ix.news_categories.map((c) => chip(c, ix.category_counts[c] || 0, S.f.cats, "news")));
  }
  function chip(label, n, set, group) {
    return el("button", {
      class: "chip" + (set.has(label) ? " on" : ""), dataset: { g: group }, disabled: !n && !set.has(label),
      "aria-pressed": set.has(label) ? "true" : "false",
      onclick: () => { set.has(label) ? set.delete(label) : set.add(label); applyFilters(); },
    }, label, el("span", { class: "n", text: String(n) }));
  }

  // ---------- cards
  function tagChips(item, isNews) {
    if (isNews) return el("div", { class: "chips" }, el("button", { class: "chip", dataset: { g: "news" },
      onclick: () => only("cats", item.category) }, item.category));
    return el("div", { class: "chips" }, (item.tags || []).map((t) => el("button", {
      class: "chip" + (t === item.primary_tag ? " on" : ""), dataset: { g: S.groupOf[t] || "" },
      onclick: () => only("tags", t),
    }, t)));
  }
  // A label on a story: everything under that label; on search results, within that search and date range.
  function only(set, label) {
    const f = S.f; S.f = blankFilters();
    if (S.current.view === "browse") Object.assign(S.f, { q: f.q, from: f.from, to: f.to });
    S.f[set].add(label); applyFilters();
  }
  const blankFilters = () => ({ type: "all", tags: new Set(), cats: new Set(), q: "", from: null, to: null });

  function byline(item, isNews) {
    if (isNews) return (item.sources || []).map((s) => s.name).join(" · ");
    const a = item.authors || [];
    let s = a.slice(0, 4).join(", ") + (a.length > 4 ? ` +${a.length - 4}` : "");
    if (item.affiliations && item.affiliations.length) s += " — " + item.affiliations.slice(0, 4).join(", ");
    return s;
  }

  // Cards open collapsed: label, title and the one-sentence summary. "Read summary" reveals the rest.
  const say = (text) => { $("#status").textContent = text; };
  async function copyLink(btn, href) {
    const url = location.href.split("#")[0] + href;
    let ok = true;
    try { await navigator.clipboard.writeText(url); } catch (e) {         // (no clipboard access: the older way)
      const t = el("textarea", { class: "sr-only", readonly: true }); t.value = url;
      btn.after(t); t.select(); ok = document.execCommand("copy"); t.remove(); btn.focus({ preventScroll: true });
    }
    btn.textContent = ok ? "Link Copied" : "Could Not Copy";
    say(btn.textContent);
    setTimeout(() => { btn.textContent = "Copy Link"; say(""); }, 2000);
  }
  function cardLinks(item, isNews, date) {
    const box = el("div", { class: "card-links" });
    if (isNews) {
      for (const s of item.sources || []) { const u = safeUrl(s.url); if (u) box.append(el("a", { href: u, target: "_blank", rel: "noopener", text: s.name })); }
    } else {
      const L = item.links || {};
      for (const [n, u] of [["arXiv", L.arxiv], ["PDF", L.arxiv && L.arxiv.replace("/abs/", "/pdf/")], ["Paper", L.paper], ["DOI", L.doi], ["Code", L.code]])
        if (safeUrl(u)) box.append(el("a", { href: u, target: "_blank", rel: "noopener", text: n }));
    }
    box.append(el("button", { class: "copy-link", type: "button", onclick: (e) => copyLink(e.currentTarget, dayHref(date, item.id)), text: "Copy Link" }));
    return box;
  }

  function fullCard(item, isNews, date, open = false) {
    const L0 = item.links || {}, venue = (item.signals || {}).venue;
    const href = isNews ? safeUrl((item.sources || [])[0] && item.sources[0].url) : safeUrl(L0.arxiv || L0.paper || L0.doi);
    const when = isNews && item.published ? fmtShort(item.published.slice(0, 10))
      : (!isNews && item.announced ? `${venue || "arXiv"} ${fmtShort(item.announced.slice(0, 10))}` : fmtShort(date));
    const L = item.links || {};
    const more = isNews ? [] : [["alphaXiv", L.alphaxiv], ["Project", L.project]].filter(([, u]) => safeUrl(u));
    const body = el("div", { class: "body", tabindex: "-1" },
      el("p", { class: "byline", text: byline(item, isNews) }),
      tagChips(item, isNews),
      (item.sections || []).map((s) => [
        el("h4", { text: s.heading }),
        ...String(s.body || "").split(/\n\s*\n/).map((p) => el("p", { text: p.trim() })),
      ]),
      item.why_selected || more.length ? el("p", { class: "why" }, item.why_selected ? "Why it's here: " + item.why_selected + " " : "",
        more.map(([n, u]) => el("a", { href: u, target: "_blank", rel: "noopener", text: n }))) : null);
    body.hidden = !open;
    const toggle = el("button", { class: "toggle", "aria-expanded": String(open), text: open ? "Show Less" : "Read Summary" });
    const flip = () => {
      const hidden = body.hidden = !body.hidden;
      toggle.textContent = hidden ? "Read Summary" : "Show Less";
      toggle.setAttribute("aria-expanded", String(!hidden));
      toggle.closest(".card").classList.toggle("expanded", !hidden);   // (the opened story's pane is denser: style.css)
    };
    toggle.addEventListener("click", (e) => {
      flip();
      if (body.hidden) { if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: "start" }); }   // closed from its foot: the story stays in view
      else if (!e.detail) body.focus({ preventScroll: true });                                                  // opened from the keyboard: on to the text, which lies above the button
    });
    const card = el("article", { class: `card ${isNews ? "news" : "paper"}${open ? " expanded" : ""}`, id: `item-${item.id}`, dataset: { g: isNews ? "news" : S.groupOf[item.primary_tag] || "" } },
      el("div", { class: "card-top" }, el("span", { class: "kind", text: isNews ? item.category : item.primary_tag }), el("span", { class: "card-date", text: when })),
      el("h3", {}, href ? el("a", { href, target: "_blank", rel: "noopener", text: item.title }) : item.title),
      el("p", { class: "tldr", text: item.tldr }),
      body,
      el("div", { class: "card-foot" }, toggle, cardLinks(item, isNews, date)));
    card.openStory = () => { if (body.hidden) flip(); };
    return card;
  }

  function compactCard(it) {
    const isNews = it.type === "news";
    const card = el("article", { class: `card ${isNews ? "news" : "paper"}`, id: `item-${it.id}`, dataset: { g: isNews ? "news" : S.groupOf[it.primary_tag] || "" } });
    const open = async (e) => {
      try {
        const day = await getDay(it.date);
        const full = (isNews ? day.news : day.papers).find((x) => x.id === it.id);
        if (!full) return;
        const next = fullCard(full, isNews, it.date, true), had = card.contains(document.activeElement);
        card.replaceWith(next);
        if (had) next.querySelector(e && !e.detail ? ".body" : ".toggle").focus({ preventScroll: true });
      } catch (e) { btn.textContent = "Could not load"; }
    };
    const btn = el("button", { class: "toggle", text: "Read Summary", onclick: open });
    card.openStory = open;
    card.append(
      el("div", { class: "card-top" }, el("span", { class: "kind", text: isNews ? it.category : it.primary_tag }),
        el("a", { class: "card-date", href: dayHref(it.date), text: fmtShort(it.date) })),
      el("h3", {}, el("a", { href: dayHref(it.date, it.id), text: it.title,
        onclick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); open(e); } })),
      el("p", { class: "tldr", text: it.tldr }),
      el("div", { class: "card-foot" }, btn));
    return card;
  }

  // The day's fingerprint: one glow per story group on screen (its hue from the group's --gh), sized by its share and
  // nudged toward the tab's hue; on Today, one glow per tab sized by its stories. Positions shift with the date.
  function paintBackdrop(r) {
    const R = document.documentElement;
    let rows = [];
    if (r.view === "today") rows = [...document.querySelectorAll(".today-tab")].map((s) => [+s.style.getPropertyValue("--sh") || 172, +s.dataset.n || 1]);
    else if (r.view === "day" || r.view === "browse" || r.view === "vision") {
      const m = new Map();
      for (const c of document.querySelectorAll("#main .card[data-g]")) {
        const h = parseFloat(getComputedStyle(c).getPropertyValue("--gh"));
        if (!Number.isNaN(h)) m.set(h, (m.get(h) || 0) + 1);
      }
      rows = [...m.entries()].sort((a, b) => b[1] - a[1]);
    }
    if (!rows.length) { R.style.setProperty("--fp", "none"); return; }
    const total = rows.reduce((a, x) => a + x[1], 0), today = r.view === "today";
    const anchors = today ? ["6% -8%", "100% 2%", "96% 70%", "-4% 96%", "50% 108%"] : ["96% 74%", "-4% 96%", "50% 108%", "28% 46%", "78% 34%", "8% 58%"];
    const seed = today ? 0 : [...(r.date || "")].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    R.style.setProperty("--fp", rows.slice(0, anchors.length).map(([h, n], i) => {
      const s = Math.round((today ? 640 : 480) + 820 * n / total), col = `oklch(var(--fp-l) var(--fp-c) ${h} / var(--fp-a))`;
      return `radial-gradient(${s}px ${Math.round(s * .78)}px at ${anchors[(i + seed) % anchors.length]}, ` +
        (today ? col : `color-mix(in oklab, ${col} 75%, oklch(var(--fp-l) var(--fp-c) var(--th) / var(--fp-a)))`) + ", transparent 62%)";
    }).join(", "));
  }

  // ---------- views
  // Today: the latest digest of every tab, three highlights each (news first, at least one paper where a tab has them)
  async function renderToday() {
    const doms = S.domains.filter((d) => d.latest);
    const [days, idxs] = await Promise.all([
      Promise.all(doms.map((d) => getDay(d.latest, d.id).catch(() => null))),
      Promise.all(doms.map((d) => (S.byDom.has(d.id) ? Promise.resolve(S.byDom.get(d.id).index) : getJSON(d.index)).catch(() => ({}))))]);
    const latest = doms.map((d) => d.latest).sort().pop();
    const sections = doms.map((d, i) => {
      const j = days[i];
      if (!j) return null;
      const groupOf = {};
      for (const [g, tags] of Object.entries(idxs[i].tag_groups || {})) for (const t of tags) groupOf[t] = g;
      const news = j.news || [], papers = j.papers || [];
      const nP = papers.length ? Math.min(papers.length, Math.max(1, 3 - Math.min(news.length, 2))) : 0;
      const picks = [...news.slice(0, 3 - nP).map((x) => [x, true]), ...papers.slice(0, nP).map((x) => [x, false])];
      const word = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
      return el("section", { class: "today-tab", style: `--sh: ${d.hue || 172}`, "data-id": d.id, "data-n": String(news.length + papers.length) },
        el("div", { class: "today-tab-head" },
          tile(d.id, d.hue || 172),
          el("div", { class: "tth-text" },
            el("h2", {}, el("a", { href: `#/${d.id}`, text: d.name })),
            el("span", { class: "day-meta", text: [j.date !== latest ? fmtShort(j.date) : null, word(news.length, "story").replace("storys", "stories"),
              d.papers && papers.length ? word(papers.length, d.paper_label === "Research" ? "research paper" : "paper") : null].filter(Boolean).join(" · ") })),
          el("a", { class: "today-more", href: dayHref(j.date, null, d.id), "aria-label": `See all of the ${d.name} digest` }, "See All", ico("caret-right"))),
        el("div", { class: "today-grid" }, ...picks.map(([x, isNews]) =>
          el("article", { class: `card compact ${isNews ? "news" : "paper"}`, dataset: { g: isNews ? "news" : groupOf[x.primary_tag] || "" } },
            el("div", { class: "card-top" }, el("span", { class: "kind", text: isNews ? x.category : x.primary_tag }),
              el("span", { class: "card-date", text: isNews ? (x.sources || []).slice(0, 2).map((s) => s.name).join(" · ")
                : ((x.signals || {}).venue || (d.id === "ai" ? "arXiv" : "")) })),
            el("h3", {}, el("a", { href: dayHref(j.date, x.id, d.id), text: x.title })),
            el("p", { class: "tldr", text: x.tldr })))));
    });
    $("#main").replaceChildren(
      el("div", { class: "day-head" }, el("div", {},
        el("p", { class: "eyebrow", text: latest ? dayName(latest) : "" }),
        el("h1", { text: "Today" }),
        el("div", { class: "day-meta" }, "The latest digest from every topic",
          el("a", { href: "data/feeds/all.xml", class: "rss" }, ico("rss"), "RSS")))),
      ...(S.editions.length ? [window.AIUVision.teaser(S.editions[0])] : []),
      ...(sections.some(Boolean) ? sections.filter(Boolean) : [el("div", { class: "empty", text: "No digests yet." })]));
  }

  // The pager beside a page's title: the day (or edition) before this one and the one after.
  function pager(what, older, newer, href) {
    const step = (date, name, icon, key) => (date
      ? el("a", { href: href(date), title: `${fmtShort(date)} (${key})`, "aria-label": `${name} ${what}, ${fmtLong(date)}` }, ico(icon))
      : el("span", { class: "off", "aria-hidden": "true" }, ico(icon)));
    return el("div", { class: "day-nav", role: "group", "aria-label": `Other ${what}s` },
      step(older, "Previous", "caret-left", "←"), step(newer, "Next", "caret-right", "→"));
  }

  async function renderDay(date, itemId) {
    const main = $("#main");
    if (!date) { main.replaceChildren(el("div", { class: "empty", text: `No ${S.D.name} digests yet: the first one arrives on a weekday morning (ET).` })); return; }
    if (!S.dateSet.has(date)) { main.replaceChildren(el("div", { class: "empty" }, `No ${S.D.name} digest for ${fmtLong(date)}. `, el("a", { href: home(), text: "Go to the latest." }))); return; }
    const j = await getDay(date);
    const i = S.dates.indexOf(date);
    const weekend = j.edition === "weekend";
    const nN = (j.news || []).length, nP = (j.papers || []).length;
    const meta = [S.dom === "ai" && weekend ? "Weekend edition" : null, `${nN} news ${nN === 1 ? "story" : "stories"}`,
      S.D.papers ? `${nP} ${paperNoun(nP)}` : null, j.backfill ? "backfilled" : null].filter(Boolean).join(" · ");
    const head = el("div", { class: "day-head" },
      el("div", {}, el("p", { class: "eyebrow", text: fmtLong(date) }), el("h1", { text: S.D.name }),
        el("div", { class: "day-meta" }, meta,
          S.weekOf[date] ? el("a", { href: weekHref(S.weekOf[date].id) }, "Week in Review", ico("caret-right")) : null)),
      pager("day", S.dates[i + 1], S.dates[i - 1], (d) => dayHref(d)));
    const out = [head];
    if (j.summary) out.push(el("p", { class: "day-summary", text: j.summary }));
    out.push(el("h2", { class: "section-title", text: "News" }));
    if ((j.news || []).length) out.push(...j.news.map((n) => fullCard(n, true, date, n.id === itemId)));
    else out.push(el("p", { class: "note", text: "No news story cleared the bar for this window." }));
    if (S.D.papers) {
      out.push(el("h2", { class: "section-title", text: S.dom === "ai" && weekend ? "Best papers of the week" : paperWord() }));
      if ((j.papers || []).length) out.push(...j.papers.map((p) => fullCard(p, false, date, p.id === itemId)));
      else out.push(el("p", { class: "note", text: `No ${paperWord().toLowerCase()} this time.` }));
    }
    main.replaceChildren(...out);
  }

  // Week in review: lists that pipeline/week_review.py makes from the week's digests and their candidate pools.
  async function renderWeek(id) {
    const main = $("#main"), weeks = S.index.weeks || [];
    const head = el("div", { class: "day-head" }, el("div", {}, el("p", { class: "eyebrow", text: S.D.name }), el("h1", { text: "Week in Review" })));
    if (!weeks.length) { main.replaceChildren(head, el("div", { class: "empty", text: `No ${S.D.name} Week in review yet.` })); return; }
    const at = weeks.findIndex((w) => w.id === id), i = Math.max(0, at);
    const j = await getJSON(`${dataBase(S.dom)}weeks/${weeks[i].id}.json`);
    const step = (w, name, key, sign) => (w ? el("a", { class: "icon-btn small", href: weekHref(w.id), "aria-label": name, dataset: { keep: key }, text: sign })
      : el("button", { class: "icon-btn small", "aria-label": name, disabled: true, text: sign }));
    const row = (title, href, meta) => {
      const out = safeUrl(href);
      return el("li", {}, href ? el("a", { href, target: out && "_blank", rel: out && "noopener", text: title }) : el("span", { text: title }), el("span", { class: "rank-meta", text: meta }));
    };
    const list = (title, rows) => el("div", {}, el("h4", { text: title }), rows.length ? el("ol", { class: "rank" }, rows) : el("p", { class: "note", text: "Nothing this week." }));
    const research = paperWord() === "Research", inDigest = (x) => (x ? " · in digest" : "");
    main.replaceChildren(head, el("section", { class: "card week-card" },
      el("div", { class: "card-top" }, el("span", { class: "kind", text: "Week in review" }),
        el("div", { class: "week-nav" }, step(weeks[i + 1], "Previous week", "week-prev", "‹"),
          el("span", { text: fmtRange(j.start, j.end) + (j.complete ? "" : " (so far)") }),
          step(weeks[i - 1], "Next week", "week-next", "›"))),
      at < 0 ? el("p", { class: "note", text: "There is no review for that week. Showing the latest." }) : null,
      el("div", { class: "week-cols" },
        j.items ? list("Featured this week", j.items.map((x) => row(x.title, dayHref(x.date, x.id), `${x.type === "news" ? "News" : research ? "Research" : "Paper"} · ${fmtShort(x.date)}`)))
          : list("Most-upvoted papers", j.papers.map((p) => row(p.title, p.featured ? dayHref(p.featured, p.id) : `https://arxiv.org/abs/${p.id}`, `${p.hf} upvotes${inDigest(p.featured)}`))),
        list("Most-covered stories", j.stories.map((x) => row(x.title, x.covered && dayHref(x.covered.slice(0, 10), x.covered), `${x.outlets} outlets${inDigest(x.covered)}`)))),
      el("p", { class: "week-foot", text: `Automatic lists from the week's ${j.digests} digests and their candidate pools. ` +
        `We featured ${j.featured.news} news stories and ${j.featured.papers} ${research ? "research items" : "papers"}.` })));
  }

  const searchHref = (dom) => `#/${dom}/browse?${new URLSearchParams({ q: S.f.q })}`;
  // The same search elsewhere: the other topics, with how many items each holds, and the newest Vision editions whose
  // headline or people match (the list of editions is at hand; their full text would take a file each).
  async function elsewhere() {
    const q = S.f.q, match = matcher(q);
    const rows = await Promise.all(S.domains.filter((d) => d.id !== S.dom).map(async (d) => {
      const st = S.byDom.get(d.id), index = st ? st.index : (S.others[d.id] = S.others[d.id] || await getJSON(d.index));
      return [d, (await loadItems(d, index)).filter(match).length];
    }));
    const eds = S.editions.filter((e) => match({ title: e.headline, tldr: "", byline: e.people.join(" ") })).slice(0, 3);
    return [...rows.filter(([, n]) => n).map(([d, n]) => el("a", { href: `#/${d.id}/browse?${new URLSearchParams({ q })}` }, d.name, " ", el("span", { class: "n", text: String(n) }))),
      ...eds.map((e) => el("a", { href: `#/vision/${e.date}` }, "Vision ", el("span", { class: "n", text: fmtDay(e.date) })))];
  }

  function renderBrowse() {
    const f = S.f, match = matcher(f.q);
    const items = S.index.items.filter((it) => {
      if (f.type !== "all" && it.type !== f.type) return false;
      if (f.from && (it.date < f.from || it.date > f.to)) return false;
      if (f.tags.size || f.cats.size) {
        const okP = it.type === "paper" && f.tags.size && it.tags.some((t) => f.tags.has(t));
        const okN = it.type === "news" && f.cats.size && f.cats.has(it.category);
        if (!okP && !okN) return false;
      }
      return match(it);
    });
    // what is being shown, one removable token per filter
    const token = (label, drop) => el("button", { class: "chip", type: "button", "aria-label": `Remove ${label}`, onclick: () => { drop(); applyFilters(); } }, label, ico("x"));
    const tokens = [
      f.q ? token(`“${f.q}”`, () => { f.q = ""; }) : null,
      f.type !== "all" ? token(f.type === "paper" ? paperWord() : "News", () => { f.type = "all"; }) : null,
      ...[...f.tags].map((t) => token(t, () => f.tags.delete(t))), ...[...f.cats].map((c) => token(c, () => f.cats.delete(c))),
      f.from ? token(f.from === f.to ? fmtShort(f.from) : `${fmtShort(f.from)} – ${fmtShort(f.to)}`, () => { f.from = f.to = null; }) : null].filter(Boolean);
    const count = `${items.length} result${items.length === 1 ? "" : "s"}`;
    const also = el("p", { class: "also-in" });
    const out = [el("div", { class: "day-head" }, el("div", {}, el("h1", { text: `Browse ${S.D.name}` }),
      tokens.length ? el("div", { class: "chips tokens", role: "group", "aria-label": "Filters in use" }, tokens,
        tokens.length > 1 ? el("button", { class: "link-btn", type: "button", onclick: () => { S.f = blankFilters(); applyFilters(); }, text: "Clear All" }) : null)
        : el("div", { class: "day-meta", text: "Everything so far" })),
      el("a", { class: "to-latest", href: home() }, "Latest Digest", ico("caret-right")))];
    out.push(el("p", { class: "result-count", text: count + (f.tags.size + f.cats.size > 1 ? ", each with at least one of these labels" : "") }), also);
    let cur = null;
    for (const it of items) {
      if (it.date !== cur) { cur = it.date; out.push(el("p", { class: "group-date" }, el("a", { href: dayHref(it.date), text: fmtLong(it.date) }))); }
      out.push(compactCard(it));
    }
    const clash = f.type === "paper" && f.cats.size && !f.tags.size ? "News categories only apply to news, and these results are limited to papers."
      : f.type === "news" && f.tags.size && !f.cats.size ? "Tags only apply to papers, and these results are limited to news." : "";
    if (!items.length) out.push(el("p", { class: "note", text: clash || (f.q ? `Nothing in ${S.D.name} matches this search. Try fewer words, or remove a filter above.` : "Nothing matches these filters. Remove one above.") }));
    $("#main").replaceChildren(...out);
    say(count);
    $("#sheetDone").textContent = items.length ? `Show ${items.length}` : "Done";
    if (f.q) S.also = elsewhere().then((links) => { if (links.length && also.isConnected) also.replaceChildren(`“${f.q}” elsewhere: `, ...links); }).catch(() => {});
  }

  // ---------- the theme menu: Spring garden and Sakura (both light), Night sky (dark), or the device's setting.
  // <html> carries the choice (data-theme, plus data-style="sakura"), as index.html's first script sets it from storage.
  function wireTheme() {
    const D = document.documentElement, btn = $("#themeBtn"), menu = $("#themeMenu"), still = matchMedia("(prefers-reduced-motion: reduce)");
    const chosen = () => (D.dataset.theme === "dark" ? "dark" : D.dataset.theme === "light" ? (D.dataset.style === "sakura" ? "sakura" : "light") : "auto");
    const items = [["light", "Spring garden"], ["sakura", "Sakura"], ["dark", "Night sky"], ["auto", "Match system"]].map(([id, label]) =>
      el("button", { class: "menu-item", type: "button", role: "menuitemradio", tabindex: "-1", dataset: { pick: id }, onclick: () => { pick(id); close(true); } },
        el("span", { class: "menu-check" }, ico("check-bold")), el("span", { class: "menu-label", text: label }), el("span", { class: "menu-swatch" })));
    menu.replaceChildren(el("div", { class: "menu-title", "aria-hidden": "true", text: "Theme" }), ...items.slice(0, 3), el("div", { class: "menu-sep", role: "separator" }), items[3]);
    const mark = () => { const c = chosen(); for (const b of items) b.setAttribute("aria-checked", String(b.dataset.pick === c)); };
    function pick(id) {
      if (id === "sakura") D.dataset.style = "sakura"; else delete D.dataset.style;
      if (id === "auto") delete D.dataset.theme; else D.dataset.theme = id === "dark" ? "dark" : "light";
      try { if (id === "auto") localStorage.removeItem("theme"); else localStorage.setItem("theme", id); } catch (e) { /* storage unavailable */ }
      mark();
    }
    let leaving = null;
    const isOpen = () => btn.getAttribute("aria-expanded") === "true";
    function open(last) {
      if (leaving) { leaving.cancel(); leaving = null; }
      mark(); menu.hidden = false; menu.classList.remove("closing"); btn.setAttribute("aria-expanded", "true");
      if (!still.matches && menu.animate) menu.animate([{ opacity: 0, transform: "scale(0.9)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });
      (last ? items[items.length - 1] : items.find((b) => b.getAttribute("aria-checked") === "true") || items[0]).focus({ preventScroll: true });
    }
    function close(refocus) {
      if (!isOpen()) return;
      btn.setAttribute("aria-expanded", "false");
      if (refocus) btn.focus({ preventScroll: true });
      if (still.matches || !menu.animate) { menu.hidden = true; return; }
      menu.classList.add("closing");               // it takes no clicks while it fades, and stays faded until it is put away
      const a = leaving = menu.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease-in", fill: "forwards" });
      a.onfinish = () => { if (leaving !== a) return; menu.hidden = true; menu.classList.remove("closing"); leaving = null; a.cancel(); };
    }
    btn.addEventListener("click", () => (isOpen() ? close(false) : open(false)));
    btn.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault(); open(e.key === "ArrowUp");
    });
    menu.addEventListener("keydown", (e) => {
      const i = items.indexOf(document.activeElement), n = items.length;
      let to = -1;
      if (e.key === "ArrowDown") to = (i + 1) % n;
      else if (e.key === "ArrowUp") to = (i + n - 1) % n;
      else if (e.key === "Home") to = 0;
      else if (e.key === "End") to = n - 1;
      else if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      else if (e.key === "Tab") { close(false); return; }
      else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {   // a letter: the next item that starts with it
        const k = e.key.toLowerCase();
        for (let j = 1; j <= n && to < 0; j++) if (items[(i + j + n) % n].textContent.trim().toLowerCase().startsWith(k)) to = (i + j + n) % n;
      }
      if (to >= 0) { e.preventDefault(); items[to].focus({ preventScroll: true }); }
    });
    document.addEventListener("pointerdown", (e) => { if (isOpen() && !menu.contains(e.target) && !btn.contains(e.target)) close(false); });
    addEventListener("hashchange", () => close(false));
    mark();
  }

  // ---------- wiring
  function wire() {
    let t;
    const search = (typing) => { clearTimeout(t); const q = $("#search").value.trim(); if (q !== S.f.q) { S.f.q = q; applyFilters({ typing }); } };
    S.dropSearch = () => clearTimeout(t);
    $("#search").addEventListener("input", () => { S.typing = true; clearTimeout(t); t = setTimeout(() => search(true), 250); });
    $("#search").addEventListener("blur", () => { S.typing = false; });
    $("#search").addEventListener("keydown", (e) => {              // Return: search now, and show the results
      if (e.key !== "Enter") return;
      e.preventDefault();                                          // (else the button that gets the focus back is pressed too)
      search(true);
      if (window.innerWidth < 900) { S.filtering = false; setFilters(false, false); }
    });
    for (const b of $("#typeSeg").children) b.addEventListener("click", () => { S.f.type = b.dataset.type; applyFilters(); });
    for (const b of document.querySelectorAll("[data-mode]")) b.addEventListener("click", () => {
      setCalMode(b.dataset.mode); S.rangeStart = null;
      if (S.calMode === "day" && S.f.from) { S.f.from = S.f.to = null; applyFilters(); } else renderCalendar();
    });
    $("#clearAll").addEventListener("click", () => { S.f = blankFilters(); S.rangeStart = null; applyFilters(); });
    // On narrow windows the filters are a sheet over the page: a dialog that takes the focus, keeps it, and gives it back.
    const behind = [".nav-sidebar", ".toolbar", "#tabBar", "#tabSearch", "#main", ".footer"].map((x) => $(x));
    let opener = null;
    const setFilters = (open, remember) => {
      const side = $("#sidebar"), was = side.classList.contains("open"), modal = open && window.innerWidth < 900;
      if (modal && !was) opener = document.activeElement;
      for (const n of behind) n.inert = modal;
      if (modal) { side.setAttribute("role", "dialog"); side.setAttribute("aria-modal", "true"); } else { side.removeAttribute("role"); side.removeAttribute("aria-modal"); }
      if (!S.current || S.current.view !== "browse") $("#sheetDone").textContent = "Done";
      $("#sidebar").classList.toggle("open", open);
      $(".layout").classList.toggle("filters-open", open);
      $("#filtersToggle").setAttribute("aria-expanded", String(open));
      if (modal && !was) $("#sheetDone").focus({ preventScroll: true });
      else if (!open && was && window.innerWidth < 900) {
        const to = opener && opener.isConnected && opener !== document.body ? opener : $("#filtersToggle");
        to.focus({ preventScroll: true }); opener = null;
      }
      if (remember) try { localStorage.setItem("filters", open ? "open" : "closed"); } catch (e) { /* storage unavailable */ }
    };
    S.setFilters = setFilters;
    new MutationObserver(queueFx).observe($("#main"), { childList: true, subtree: true });
    addEventListener("resize", queueFx);
    document.addEventListener("focusin", (e) => {                 // a shelf brings the card with the keyboard's focus into view
      const card = e.target.closest(".today-grid .card");
      if (card && e.target.matches(":focus-visible")) card.scrollIntoView({ block: "nearest", inline: "start" });
    });
    $(".skip-link").addEventListener("click", (e) => { e.preventDefault(); $("#main").focus(); });
    document.addEventListener("scroll", (e) => { const g = e.target; if (g.classList && g.classList.contains("seg")) segEdge(g); }, true);
    $("#filtersToggle").addEventListener("click", () => setFilters(!$("#sidebar").classList.contains("open"), window.innerWidth >= 900));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && window.innerWidth < 900 && $("#sidebar").classList.contains("open")) { e.preventDefault(); setFilters(false, false); }
    });
    $("#sheetDone").addEventListener("click", () => setFilters(false, false));
    document.querySelector(".scrim").addEventListener("click", () => setFilters(false, false));
    $("#tabSearch").addEventListener("click", () => {
      if (S.current && apart(S.current)) { S.wantSearch = true; location.hash = `#/${S.lastTopic || "ai"}/browse`; }
      else { setFilters(true, false); $("#search").focus({ preventScroll: true }); }
    });
    const wideMQ = matchMedia("(min-width: 900px)"), box = $("#searchBox");
    const placeSearch = () => (wideMQ.matches ? $("#sideSearchSlot").append(box) : $("#sheetSearchSlot").after(box));
    wideMQ.addEventListener("change", () => { placeSearch(); setFilters($("#sidebar").classList.contains("open") && wideMQ.matches, false); }); placeSearch();
    let remembered = null;
    try { remembered = localStorage.getItem("filters"); } catch (e) { /* storage unavailable */ }
    if (remembered === "open" && window.innerWidth >= 900) setFilters(true, false);
    wireTheme();
    document.addEventListener("keydown", (e) => {
      const { view, date } = S.current || {}, dates = view === "day" ? S.dates : view === "vision" ? S.editions.map((x) => x.date) : [];
      if (!dates.length || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target.closest("input, textarea, select, [role=menu], .seg, #sidebar") || !$("#themeMenu").hidden) return;
      const i = dates.indexOf(date), to = i >= 0 && dates[i + { ArrowLeft: 1, ArrowRight: -1 }[e.key]];
      if (to) location.hash = view === "day" ? dayHref(to) : `#/vision/${to}`;
    });
    window.addEventListener("hashchange", onRoute);
    window.addEventListener("pagehide", storePlaces);
  }

  async function init() {
    [S.domains, S.editions] = await Promise.all([
      getJSON("data/domains.json").then((j) => j.domains, () => [{ id: "ai", name: "AI", index: "data/index.json", paper_label: "Papers", papers: 5 }]),
      getJSON("data/vision/index.json").then((j) => j.editions, () => [])]);
    const navItem = (d) => el("a", { href: `#/${d.id}`, dataset: { view: d.id } }, tile(d.id, d.hue || 172), el("span", { text: d.name }));
    $("#viewNav").replaceChildren(
      el("a", { href: "#/", dataset: { view: "today" } }, el("span", { class: "tile-ico today" }, ico("sun-horizon", true)), el("span", { text: "Today" })),
      navItem(VISION),
      el("p", { class: "nav-group", text: "Topics" }),
      ...S.domains.map(navItem));
    $("#tabBar").replaceChildren(...[["today", "#/", "sun-horizon", "Today"], ["vision", "#/vision", "compass", "Vision"], ["topics", "#/ai", "newspaper", "Topics"]]
      .map(([k, href, icon, label]) => el("a", { href, dataset: { tab: k, icon } }, ico(icon), el("span", { text: label }))));
    $("#tabSearch").append(ico("magnifying-glass"));
    $("#filtersToggle").append(ico("sliders-horizontal"));
    $("#themeBtn").append(ico("palette"));
    const feeds = $("#feeds");
    if (feeds) feeds.replaceChildren("RSS: ", el("a", { href: "data/feeds/all.xml", text: "all tabs" }),
      ...S.domains.flatMap((d) => [" · ", el("a", { href: d.feed || `data/feeds/${d.id}.xml`, text: d.name })]));
    window.AIUVision.init({ el, ico, tile, getJSON, dObj, fmtDay, fmtLong, fmtRange, safeUrl, pager, hue: VISION.hue });
    await useDomain("ai");
    if (window.__sky) setInterval(window.__sky, 10 * 60 * 1000);   // the sky follows the clock
    wire();
    onRoute();
  }
  init();
})();
