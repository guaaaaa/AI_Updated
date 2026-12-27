/* Updated — the Vision page (#/vision[/<date>[/<pick>]]): one edition a week, on Sunday, on one person at the
   frontier (or a few who spoke together): what they say and do and what it implies, where it leads and how to start
   (made by RUNBOOK_VISION.md).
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

  function pick(p) {
    const paras = (text) => text.split(/\n\s*\n/).map((t) => H.el("p", {}, cited(t.trim(), p.sources)));
    const titled = (list) => list.map((x) => [H.el("h4", { text: x.title }), paras(x.text)]);
    return H.el("article", { class: "card v-pick", id: `item-${p.id}`, dataset: { g: p.domain } },
      H.el("div", { class: "card-top" }, H.el("span", { class: "kind", text: p.field })),
      p.people.map((x) => H.el("p", { class: "v-who" }, H.el("strong", { text: x.name }), " ", H.el("span", { text: x.role }))),
      H.el("h2", { dataset: { mark: p.people[0].name }, text: p.title }),       // (its name in the sidebar's art)
      H.el("p", { class: "v-gist", text: p.gist }),
      H.el("h3", { text: "Evidence" }),
      H.el("ol", { class: "v-evidence" }, p.evidence.map((x) => H.el("li", {},
        H.el("h4", { text: x.label }), H.el("p", {}, H.el("span", { class: "v-kind", text: KIND[x.kind] }), " ", cited(x.what, p.sources)),
        H.el("p", { class: "v-implies" }, H.el("span", { class: "v-kind", text: "What it implies" }), " ", cited(x.implies, p.sources))))),
      H.el("h3", { text: "Vision" }), titled(p.vision),
      H.el("h3", { text: "Why it matters" }), titled(p.why),
      H.el("h3", { text: "Reasons for doubt" }), paras(p.doubt),
      H.el("h3", { text: "Get started" }),
      H.el("ol", { class: "v-start" }, p.start.map((x) => H.el("li", {}, H.el("h4", { text: x.title }), paras(x.text)))),
      H.el("div", { class: "v-sources" }, H.el("h3", { text: "Sources" }), H.el("ol", {}, p.sources.map((x) => {
        const u = H.safeUrl(x.url);
        return H.el("li", {}, u ? H.el("a", { href: u, target: "_blank", rel: "noopener", text: x.title }) : x.title,
          H.el("span", { class: "v-meta", text: [x.outlet, H.fmtDay(x.published, "numeric"), READ[x.read]].filter(Boolean).join(" · ") }));
      }))));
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
    main.replaceChildren(shown, ...e.picks.map(pick), archive(eds, date));
  }

  // Today's card for the newest edition.
  function teaser(e) {
    return H.el("a", { class: "card v-teaser", href: "#/vision", style: `--sh: ${H.hue}` }, H.tile("vision", H.hue),
      H.el("span", { class: "v-meta", text: `Vision · Week of ${H.fmtDay(e.date)}` }), " ", H.el("strong", { text: e.headline }), " ",
      H.el("span", { class: "v-meta v-names", text: names(e.people) }), H.ico("caret-right"));
  }

  window.AIUVision = { init(helpers) { H = helpers; }, render, teaser };
})();
