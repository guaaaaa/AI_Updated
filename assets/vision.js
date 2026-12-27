/* Updated — the Vision page (#/vision[/<date>[/<pick>]]): one edition a week, on Sunday, with up to three people at the
   frontier: what they say and do, where it leads and how to start (made by RUNBOOK_VISION.md).
   Data: data/vision/editions/<date>.json. app.js loads the list of editions (data/vision/index.json: the calendar and
   Today need it too) and scrolls to the pick an address names. All text goes in with textContent. */
(() => {
  "use strict";
  const KIND = { opinion: "Opinion", fact: "Fact", practice: "Practice" };
  const READ = { partial: "Read in part", reported: "Known only through quotes in search results and articles" };
  let H = null;                                          // helpers from app.js
  let shown = null;                                      // the header of the edition on the page
  const files = new Map();                               // the editions read so far
  const href = (date, pick) => `#/vision/${date}${pick ? `/${pick}` : ""}`;
  const names = (list) => new Intl.ListFormat("en-GB").format(list);

  function edition(date) {
    if (!files.has(date)) files.set(date, H.getJSON(`data/vision/editions/${date}.json`).catch((e) => { files.delete(date); throw e; }));
    return files.get(date);
  }

  // Text with citations, "... [1, 2]": each number becomes a small link to that source.
  function cited(text, sources) {
    const out = [];
    let last = 0;
    for (const m of text.matchAll(/\s*\[(\d+(?:, ?\d+)*)\]/g)) {
      out.push(text.slice(last, m.index), H.el("span", { class: "refs" }, m[1].split(",").map((n) => {
        const s = sources[n - 1], u = s && H.safeUrl(s.url);
        return u ? H.el("a", { class: "ref", href: u, target: "_blank", rel: "noopener", title: `${s.outlet}: ${s.title}`, "aria-label": `Source ${+n}, ${s.outlet}`, text: String(+n) }) : null;
      })));
      last = m.index + m[0].length;
    }
    return [...out, text.slice(last)];
  }

  function overview(e) {
    return H.el("nav", { class: "card v-toc", "aria-label": "In this edition" }, H.el("ol", {}, e.picks.map((p) =>
      H.el("li", { dataset: { g: p.domain } }, H.el("a", { href: href(e.date, p.id) },
        H.el("span", { class: "v-who" }, H.el("strong", { text: names(p.people.map((x) => x.name)) }), " ", H.el("span", { text: p.people.map((x) => x.role).join("; ") })),
        H.el("span", { class: "v-claim", text: p.title }), H.ico("caret-right"))))));
  }

  function pick(p) {
    const paras = (text) => text.split(/\n\s*\n/).map((t) => H.el("p", {}, cited(t.trim(), p.sources)));
    return H.el("article", { class: "card v-pick", id: `item-${p.id}`, dataset: { g: p.domain } },
      H.el("div", { class: "card-top" }, H.el("span", { class: "kind", text: p.field })),
      p.people.map((x) => H.el("p", { class: "v-who" }, H.el("strong", { text: x.name }), " ", H.el("span", { text: x.role }))),
      H.el("h2", { dataset: { mark: p.people[0].name }, text: p.title }),       // (its name in the sidebar's art)
      H.el("p", { class: "v-gist", text: p.gist }),
      H.el("h3", { text: "Evidence" }),
      H.el("ul", { class: "v-evidence" }, p.evidence.map((x) => H.el("li", {}, H.el("span", { class: "v-kind", text: KIND[x.kind] }), " ", paras(x.text)))),
      H.el("h3", { text: "What to take from it" }), paras(p.lesson),
      H.el("h3", { text: "Vision" }), paras(p.vision),
      H.el("h3", { text: "Why it matters" }), paras(p.why),
      H.el("h3", { text: "Get started" }),
      H.el("ol", { class: "v-start" }, p.start.map((s) => H.el("li", {}, H.el("strong", { text: s.title }), H.el("p", {}, cited(s.text, p.sources))))),
      H.el("div", { class: "v-sources" }, H.el("h3", { text: "Sources" }), H.el("ol", {}, p.sources.map((s) => {
        const u = H.safeUrl(s.url);
        return H.el("li", {}, u ? H.el("a", { href: u, target: "_blank", rel: "noopener", text: s.title }) : s.title,
          H.el("span", { class: "v-meta", text: [s.outlet, H.fmtDay(s.published, "numeric"), READ[s.read]].filter(Boolean).join(" · ") }));
      }))));
  }

  // The ranking behind the picks: every candidate with its points and what kept it out. A table on every width: on a
  // phone each row folds (style.css), so the roles say again what it is.
  function ranking(e) {
    const cell = (tag, role, cls, text) => H.el(tag, { role, class: cls }, text);
    return H.el("details", { class: "card v-how" },
      H.el("summary", {}, H.el("h2", { dataset: { mark: "The ranking" }, text: "How these were picked" }), H.ico("caret-right")),
      H.el("p", { text: "Each candidate gets up to 100 points: fame and position count for 40%, the strength of the vision 25%, lasting skill 20% and evidence 15%. A field or a person that repeats costs up to 12 points." }),
      H.el("table", { role: "table" },
        H.el("caption", { text: `Candidates published ${H.fmtRange(e.window.start, e.window.end)}` }),
        H.el("thead", { role: "rowgroup" }, H.el("tr", { role: "row" }, [["v-cand", "Candidate"], ["v-num", "Points"], ["v-num", "Minus"], ["v-out", "Outcome"]].map(([c, t]) => cell("th", "columnheader", c, t)))),
        H.el("tbody", { role: "rowgroup" }, e.ranking.map((r) => H.el("tr", { role: "row", class: r.outcome === "Picked" ? "on" : null },
          H.el("th", { role: "rowheader", class: "v-cand" }, H.el("strong", { text: r.name }), H.el("span", { class: "v-meta", text: r.title })),
          cell("td", "cell", "v-num", String(r.importance)), cell("td", "cell", "v-num", r.cost ? `−${r.cost}` : "–"), cell("td", "cell", "v-out", r.outcome))))));
  }

  function archive(eds, date) {
    return H.el("section", { class: "card v-all" }, H.el("h2", { text: "All editions" }), H.el("ol", {}, eds.map((x) =>
      H.el("li", {}, H.el("a", { href: href(x.date), "aria-current": x.date === date ? "page" : null },
        H.el("span", { class: "v-date", text: H.fmtDay(x.date, "numeric") }), " ", H.el("strong", { text: x.headline }), " ", H.el("span", { class: "v-meta", text: names(x.people) }))))));
  }

  async function render(main, eds, date) {
    if (shown && shown.isConnected && shown.dataset.date === date) return;      // (another pick of the edition on the page)
    const i = eds.findIndex((x) => x.date === date);
    if (i < 0) {
      const known = !Number.isNaN(+H.dObj(date));
      main.replaceChildren(H.el("div", { class: "day-head" }, H.el("h1", { text: "Vision" })), H.el("div", { class: "empty" },
        !eds.length ? "The first edition comes out on a Sunday morning (ET)."
          : [`No Vision edition for ${known ? H.fmtLong(date) : "this address"}. `, H.el("a", { href: "#/vision", text: "Go to the newest." })]));
      return;
    }
    const e = await edition(date), at = (k) => (eds[k] || {}).date;
    shown = H.el("div", { class: "day-head v-head", dataset: { date } },
      H.el("p", { class: "eyebrow", text: `Vision · Week of ${H.fmtDay(date, "numeric")}` }),
      H.el("h1", { text: e.headline }),
      e.backfill ? H.el("div", { class: "day-meta", text: "Made later, from what had been published by that date." }) : null,
      H.pager("edition", at(i + 1), at(i - 1), href));
    main.replaceChildren(shown, overview(e), ...e.picks.map(pick), ranking(e), archive(eds, date));
  }

  // Today's card for the newest edition.
  function teaser(e) {
    return H.el("a", { class: "card v-teaser", href: "#/vision", style: `--sh: ${H.hue}` }, H.tile("vision", H.hue),
      H.el("span", { class: "v-meta", text: `Vision · Week of ${H.fmtDay(e.date)}` }), " ", H.el("strong", { text: e.headline }), " ",
      H.el("span", { class: "v-meta v-names", text: names(e.people) }), H.ico("caret-right"));
  }

  window.AIUVision = { init(helpers) { H = helpers; }, render, teaser };
})();
