/* The page's backdrop: layers painted once and moved by the scroll; one design for each scheme.
   Dark mode, "Voyage": the page travels through the night sky. Stars at three depths and the Milky Way drift past at
   their own speeds; the journey sets off above a planet's night side, which recedes into a globe with dawn on its rim,
   passes a violet-teal nebula and ends in the deep field.
   Light mode, "Painted-paper collage": climbing plants cut from sheets of watercolour paper that were painted first grow
   up both sides. Every piece has a crisp cut edge with a thin, uneven rim of the paper's white core and casts a soft
   shadow on what lies under it; inside, it shows the wash it was cut from. Two layers of vines slide at different speeds
   over a sheet of watercolour paper with big, faint washes.
   The light mode has a second style, "Sakura" (<html data-style="sakura">, the theme menu's choice): the same collage
   with cherry branches in blossom in place of the vines, on rosier paper.
   How it moves: nothing is drawn while you scroll. Every layer is a canvas painted once (again only when the window,
   the scheme, the tab's hue or the page's length changes) and an animation on the page's scroll timeline slides, scales
   or fades it. The browser runs those off the main thread, in step with the scroll itself, so the backdrop cannot fall
   behind and catch up in a jump. Where scroll timelines are missing, the same animations are set to the scroll position
   once per frame. With reduced motion everything stays at the start.
   Layers, back to front: .bgx (fixed) holds .bgx-sky (the hour's sky and the tab's glows, plus the day's fingerprint at
   night: CSS gradients with eased edges) and the soft fields (at night the places on the way, the Milky Way and the
   planet; by day the sheet of paper with its washes); .bgx-cut and .bgx-art (fixed) hold the dawn on the planet's rim
   and the stars, or the vines. Few layers cover the whole screen (each is one more pass for the compositor): the
   stars beyond the far ones are sprites.
   Behind text that sits straight on the backdrop (headings, the day's summary, the footer) the stars dim and the paper
   fades, as far as each line's ink needs (keepDay, keepNight: a heading or a summary keeps most of the art, a grey
   label less), so that text keeps its contrast. By day that text is printed on the paper (multiply: ink x paper,
   .bgx-ink), which darkens it over the art, and the paper pales round each whole block of text in one wide, soft mist
   (MIST). At night the fade hugs the letters (a soft halo round each line's). Either has to move with the text. A CSS mask as long as the page
   would do it, but a browser that is busy may draw a frame before the mask's tiles are ready, and then the art is
   gone for that frame. So the art is blended instead, each box as a whole, and a "dimmer" lies on top inside each
   box: small canvases of the halos round the open text near the screen, in a holder that slides with the page.
   At night .bgx-art adds the stars' light to the sky (screen) and the dimmer is black, which adds nothing: under it
   the stars only lose light; .bgx-cut does the same for the dawn on the planet's rim, with a dimmer three times as
   strong. By day opaque paper has to cover the sheet, which no single blend does without changing the
   paper's colours, so "paper over sheet" is split into its two halves: .bgx-cut multiplies the sheet by what the
   pieces leave of it (their shapes in black; its dimmer is white, which takes nothing away) and .bgx-art then adds
   the pieces' own colour (plus-lighter; its dimmer is black). Together that is exactly the paper laid on the sheet,
   at a fraction of its strength under the dimmers. A browser without plus-lighter multiplies the pieces onto the
   sheet instead (a little darker).
   While it runs, <html> carries data-backdrop="voyage" or "collage": style.css then hides the CSS sky (which stays as
   the fallback) and gives the cards the scheme's colours. */
(() => {
  "use strict";
  const R = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const darkMQ = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => (R.dataset.theme ? R.dataset.theme === "dark" : darkMQ.matches);
  const isSakura = () => R.dataset.style === "sakura" && !isDark();

  // ---------- colour: OKLCH -> sRGB
  const lin2s = (x) => { x = Math.min(1, Math.max(0, x)); return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); };
  function rgbOf(L, C, H) {
    const h = (H * Math.PI) / 180, A = C * Math.cos(h), B = C * Math.sin(h);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [lin2s(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      lin2s(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      lin2s(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
  }
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${+a.toFixed(4)})`;
  const ok = (L, C, H, a = 1) => rgba(rgbOf(L, C, H), a);
  const wrapH = (h) => ((h % 360) + 360) % 360;
  // the hue of a mix of two hues in OKLab (as CSS color-mix(in oklab) does it)
  function mixHue(h1, h2, t) {
    const a = (1 - t) * Math.cos((h1 * Math.PI) / 180) + t * Math.cos((h2 * Math.PI) / 180);
    const b = (1 - t) * Math.sin((h1 * Math.PI) / 180) + t * Math.sin((h2 * Math.PI) / 180);
    return wrapH((Math.atan2(b, a) * 180) / Math.PI);
  }
  // night colours never sit in the brown band (dark orange, olive): such hues step to rose or green
  const safe = (h) => { h = wrapH(h); return h > 35 && h < 112 ? (h < 74 ? 28 : 118) : h; };
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // seeded, so every visit looks the same
  function rng(seed) {
    return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const gauss = (r) => (r() + r() + r() + r() - 2) * 1.732;

  // ---------- the frame the layers sit in, made on the first build
  let bg = null, sky, cutBox, artBox, failed = false;
  function layers() {
    if (bg || failed) return !!bg;
    const probe = document.createElement("canvas");
    if (!probe.getContext || !probe.getContext("2d")) { failed = true; return false; }
    const mk = (cls, ...kids) => { const e = document.createElement("div"); e.className = cls; e.setAttribute("aria-hidden", "true"); e.append(...kids); return e; };
    sky = mk("bgx-sky"); bg = mk("bgx", sky);
    cutBox = mk("bgx-cut"); artBox = mk("bgx-art");  // the stars or the vines, which fade behind open text
    document.body.append(bg, cutBox, artBox);
    return true;
  }

  // can the page add light without clipping its alpha? (by day the vines' colour is added to the sheet)
  const ADD = !!(window.CSS && CSS.supports && CSS.supports("mix-blend-mode", "plus-lighter"));
  const blend = (cut, art) => { cutBox.style.mixBlendMode = cut; artBox.style.mixBlendMode = art; };
  let W = 0, H = 0, dpr = 1, gh = 250, scene = null;
  // the scroll range; the same rounded up (layers are painted with that much room); where the keyframes end; the
  // page's height; the page's open text
  let maxY = 0, capY = 2000, endY = 2000, docH = 0, boxes = [];
  // the journey's pace follows the page's length, but not the part of it that the reader adds by opening a story
  // (what they see must not shift under them): the scroll range the journey is paced for, and what a click added
  let pace = 0, added = 0, paced = false, clicked = -1e9;
  let sideL = 0;                     // the right edge of the glass sidebar on wide windows (art at the left starts there)
  const tabHue = () => parseFloat(R.style.getPropertyValue("--tab-hue")) || parseFloat(getComputedStyle(R).getPropertyValue("--th")) || 250;
  function measureSides() {
    const nav = document.querySelector(".nav-sidebar"), nb = nav && nav.getBoundingClientRect();
    sideL = nb && nb.width > 0 && nb.left < W / 3 ? nb.right : 0;
  }

  // ---------- text that sits straight on the backdrop (not the text on glass cards and controls)
  const linC = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const inkCols = new Map(), probe1 = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  function inkRGBA(str) {            // a computed colour as [r, g, b, a] (an oklch() one through a canvas); null if unreadable
    let v = inkCols.get(str);
    if (v !== undefined) return v;
    const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(str);
    if (m) v = [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
    else {
      v = null;
      try {
        probe1.clearRect(0, 0, 1, 1); probe1.fillStyle = "#010203"; probe1.fillStyle = str;
        if (probe1.fillStyle !== "#010203") { probe1.fillRect(0, 0, 1, 1); const d = probe1.getImageData(0, 0, 1, 1).data; v = [d[0], d[1], d[2], d[3] / 255]; }
      } catch (e) { v = null; }
    }
    inkCols.set(str, v); return v;
  }
  // By day a line of open text is printed: its element blends with multiply (style.css, .bgx-ink), so its letters show
  // ink x what lies under them, as ink on a collage does. Over the art they darken with it, and the art behind them
  // needs little or no fading (keepDay). Only where the blend reaches the backdrop: no element the line sits in may
  // form a stacking context (the blend would end there), and the element must hold no surface of its own (a chip, a
  // button, an image: the group would multiply that too). Not when more contrast or forced colours are asked for.
  const MUL = !!(window.CSS && CSS.supports && CSS.supports("mix-blend-mode", "multiply"));
  const plainInk = matchMedia("(prefers-contrast: more), (forced-colors: active)");
  const has = (v, none) => !!v && v !== none;
  const STACKS = (cs, own) => cs.position === "fixed" || cs.position === "sticky" || cs.zIndex !== "auto" || cs.opacity !== "1" || has(cs.transform, "none")
    || has(cs.translate, "none") || has(cs.rotate, "none") || has(cs.scale, "none") || has(cs.filter, "none") || has(cs.backdropFilter || cs.webkitBackdropFilter, "none")
    || has(cs.perspective, "none") || has(cs.clipPath, "none") || has(cs.maskImage || cs.webkitMaskImage, "none") || (has(cs.mixBlendMode, "normal") && !own)
    || cs.isolation === "isolate" || /layout|paint|strict|content/.test(cs.contain || "") || has(cs.containerType, "normal") || has(cs.contentVisibility, "visible")
    || has(cs.viewTransitionName, "none") || /transform|translate|rotate|scale|opacity|filter|perspective|mask|clip|isolation|blend|contain|z-index/.test(cs.willChange || "")
    || cs.transformStyle === "preserve-3d" || has(cs.offsetPath, "none") || has(cs.webkitBoxReflect, "none") || has(cs.maskBorderSource || cs.webkitMaskBoxImageSource, "none");
  const paints = (cs) => { const m = cs.backgroundColor.match(/[\d.]+/g); return has(cs.backdropFilter || cs.webkitBackdropFilter, "none") || cs.backgroundImage !== "none" || (!!m && (m.length < 4 || +m[3] > 0.02)); };
  // a surface of its own inside a line's element: the group would multiply it too (a fill under text is then
  // darkened with its text, and loses contrast). Its icons are ink (currentColor), any other picture is not.
  const SURF = "img, picture, video, canvas, iframe, object, embed, button, input, select, textarea, svg:not(.ico)";
  const pseudoPaints = (d) => { for (const w of ["::before", "::after"]) { const p = getComputedStyle(d, w); if (p.content !== "none" && p.content !== "normal" && paints(p)) return true; } return false; };
  const holds = (e) => { if (pseudoPaints(e)) return true; for (const d of e.querySelectorAll("*")) if (d.matches(SURF) || paints(getComputedStyle(d)) || pseudoPaints(d)) return true; return false; };
  // What decides a line's ink and whether it is printed, with the caches of one pass. `kept`: an element printed by
  // the last plan counts as printed (the quick pass for new text, which only adds)
  function sorter(kept) {
    const cache = new Map(), inks = new Map(), stops = new Map(), printed = new Set();
    const day = MUL && scene === collage && !plainInk.matches;
    // can a blend from e reach the backdrop? 1: yes; 2: e already lies in a printed element; 0: a stacking context ends
    // it (the multiply a printed element has from an earlier pass is no stacking context of the page's own)
    const reach = (e) => {
      for (let a = e.parentElement; a && a !== document.body && a !== R; a = a.parentElement) {
        if (printed.has(a) || (kept && a.classList.contains("bgx-ink"))) return 2;
        let v = stops.get(a);
        if (v === undefined) stops.set(a, (v = STACKS(getComputedStyle(a), a.classList.contains("bgx-ink"))));
        if (v) return 0;
      }
      return 1;
    };
    // a line's ink: its colour (and luminance), whether it is large text and whether it is printed; null for a
    // see-through ink (what lies behind decides how it reads: it gets the strongest fade). An ink too light to read
    // on white at 3:1 is never printed (multiply cannot lighten: it would sink into the paper), nor is an element
    // with no box of its own (display: contents: there is nothing to blend)
    const inkOf = (e) => {
      if (inks.has(e)) return inks.get(e);
      const cs = getComputedStyle(e), c = inkRGBA(cs.color), px = parseFloat(cs.fontSize) || 16;
      let v = null;
      if (c && c[3] >= 0.999) {
        const L = 0.2126 * linC(c[0]) + 0.7152 * linC(c[1]) + 0.0722 * linC(c[2]);
        v = { L, rgb: [c[0], c[1], c[2]], big: px >= 24 || (px >= 18.66 && (+cs.fontWeight || 400) >= 700), printed: false };
        const r = day && L <= 0.3 ? reach(e) : 0;
        if (r === 2 || (r === 1 && cs.display !== "contents" && !holds(e))) {
          v.printed = true;
          if (r === 1) printed.add(e);
        }
      }
      inks.set(e, v); return v;
    };
    const onSurface = (e) => {         // does e, or anything it sits in, paint its own background (or glass)?
      if (!e || e === document.body || e === R) return false;
      if (cache.has(e)) return cache.get(e);
      const v = paints(getComputedStyle(e)) || onSurface(e.parentElement);
      cache.set(e, v); return v;
    };
    return { inkOf, onSurface, printed, inks };
  }
  // New text (a route, a search, a story opened) is printed before it is first painted: the plan that fits the fades
  // to it comes 60-120 ms later, and until then it would show as plain ink, under fades meant for printed ink, and
  // then change colour. Only marks: styles are read, nothing is laid out. Cards and their art are passed over.
  const skipCard = (x) => (x.nodeType === 1 && (x.classList.contains("card") || x.classList.contains("cardart")) ? NodeFilter.FILTER_REJECT : x.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP);
  const quick = { runs: 0, ms: 0, max: 0 };           // (for the checks: the quick passes and their time)
  function printNew(recs) {
    if (!MUL || scene !== collage || plainInk.matches) return;
    const t0 = performance.now();
    let s = null;
    for (const m of recs) for (const n of m.addedNodes) {
      const e = n.nodeType === 1 ? n : n.nodeType === 3 ? n.parentElement : null;
      if (!e || !e.isConnected || e.closest(".card, .cardart")) continue;
      s = s || sorter(true);
      const look = (t) => { if (t.nodeValue.trim() && t.parentElement && !s.onSurface(t.parentElement)) s.inkOf(t.parentElement); };
      if (n.nodeType === 3) { look(n); continue; }
      const tw = document.createTreeWalker(n, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: skipCard });
      while (tw.nextNode()) look(tw.currentNode);
    }
    if (!s) return;
    for (const e of s.printed) e.classList.add("bgx-ink");
    const dt = performance.now() - t0;
    quick.runs++; quick.ms += dt; quick.max = Math.max(quick.max, dt);
  }
  // The lines a text node is laid out in: each line's box (from its first to its last letter, as tall as the font's
  // ascent and descent) and its text as shown (CSS's spaces collapsed, the case transformed). One Range per letter is
  // read only at a line's two ends and, for a node over several lines, in a binary search for where each line begins.
  // A line whose letters cannot be told (its pieces lie at other heights: a drop cap) is given its box instead.
  const shown = (t, cs) => {
    t = /^pre/.test(cs.whiteSpace) ? t : t.replace(/[ \t\n\r\f]+/g, " ");     // (a no-break or thin space stays)
    const tt = cs.textTransform;
    return tt === "uppercase" ? t.toUpperCase() : tt === "lowercase" ? t.toLowerCase() : t;
  };
  function piecesOf(n, range) {                       // a node's boxes on the page, one per line, top to bottom
    range.selectNodeContents(n);
    const frs = [];
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const f = frs.find((q) => Math.abs(q.top - r.top) < 1);        // (pieces on one line count as one)
      if (f) { f.left = Math.min(f.left, r.left); f.right = Math.max(f.right, r.right); } else frs.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    return frs.sort((p, q) => p.top - q.top);
  }
  const hyphen = (cs) => (not(cs.hyphenateCharacter, "auto") ? cs.hyphenateCharacter.replace(/^["']|["']$/g, "") : "\u2010");
  function linesOf(n, range, cs, frs) {
    const raw = n.nodeValue, out = [], vis = [];
    for (let i = 0; i < raw.length; i++) {
      const c = raw.charCodeAt(i);
      if ((c & 0xfc00) === 0xdc00 && (raw.charCodeAt(i - 1) & 0xfc00) === 0xd800) continue;   // (a pair's second half)
      if (!/\s/.test(raw[i])) vis.push(i);
    }
    if (!vis.length || !frs.length) return out;
    const end = (i) => ((raw.charCodeAt(i) & 0xfc00) === 0xd800 && (raw.charCodeAt(i + 1) & 0xfc00) === 0xdc00 ? i + 2 : i + 1);
    const rects = (i) => { range.setStart(n, i); range.setEnd(n, end(i)); return range.getClientRects(); };
    const at = (i) => {                      // a letter's box (after a hyphenation break, the hyphen's box comes first)
      const rs = rects(i);
      return rs.length ? rs[rs.length - 1] : range.getBoundingClientRect();
    };
    const starts = [0];
    for (let j = 1; j < frs.length; j++) {                           // the first letter below the middle of two lines
      const cut = (frs[j - 1].top + frs[j - 1].bottom + frs[j].top + frs[j].bottom) / 4;
      let lo = starts[j - 1], hi = vis.length;
      while (lo < hi) { const m = (lo + hi) >> 1, r = at(vis[m]); if ((r.top + r.bottom) / 2 > cut) hi = m; else lo = m + 1; }
      starts.push(lo);
    }
    starts.push(vis.length);
    for (let j = 0; j < frs.length; j++) {
      const a = starts[j], b = starts[j + 1] - 1, f = frs[j];
      if (b < a) { out.push({ l: f.left, r: f.right, t: f.top, b: f.bottom, s: null }); continue; }
      const ra = at(vis[a]), rz = rects(vis[b]), rb = rz.length ? rz[rz.length - 1] : range.getBoundingClientRect(), nx = end(vis[b]);
      const hy = cs.hyphens === "auto" && raw[vis[b]] !== "\u00ad" && ((rz.length > 1 && Math.abs(rz[rz.length - 2].top - rb.top) < 1 && rb.left >= rz[rz.length - 2].right - 1) ||
        (j < frs.length - 1 && nx < raw.length && !/\s/.test(raw[nx])));
      let l = ra.left, r = rb.right;
      if (!(r - l >= 1) || l < f.left - 2 || r > f.right + 2) { l = f.left; r = f.right; }
      let s = shown(raw.slice(vis[a], end(vis[b])), cs);
      if (s.endsWith("\u00ad")) s = s.slice(0, -1) + hyphen(cs);       // (broken at a soft hyphen: it shows)
      out.push({ l, r, t: f.top, b: f.bottom, s, hy: hy ? hyphen(cs) : "" });
    }
    return out;
  }
  // what clips an element's text: the boxes of its ancestors that clip their overflow (each axis on its own: overflow-x:
  // clip leaves the lines below; at the padding box, or at overflow-clip-margin's box and margin where overflow is clip
  // or paint is contained), clip-path or clip (the border box), intersected; EMPTY when nothing of it shows (a screen
  // reader's text, content-visibility: hidden); null when nothing clips it. A box-less element (display: contents)
  // clips nothing. An element out of the flow is clipped by the boxes from its containing block up only (the boxes
  // between it and that clip it with clip-path or clip alone).
  const EMPTY = { left: 0, top: 0, right: 0, bottom: 0, empty: true };
  const not = (v, d) => v != null && v !== "" && v !== d;     // (a style that is set, and not to its default)
  const ALL = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
  const meet = (p, q) => {                         // (null: no clip)
    if (p === EMPTY || q === EMPTY) return EMPTY;
    if (!p || !q) { if (!(p = p || q)) return null; q = ALL; }
    const v = { left: Math.max(p.left, q.left), top: Math.max(p.top, q.top), right: Math.min(p.right, q.right), bottom: Math.min(p.bottom, q.bottom) };
    return v.right - v.left < 2 || v.bottom - v.top < 2 ? EMPTY : v;
  };
  const shapes = (cs) => cs.display !== "contents" && (cs.clipPath !== "none" || not(cs.clip, "auto"));
  // (a preserve-3d box holds them only where it clips them itself: there every engine clips, while under an outer clip
  // WebKit shows them whole, and a fade cut short there would leave letters bare)
  const holdsOut = (cs, fixed) => cs.display !== "contents" && ((!fixed && cs.position !== "static") || cs.transform !== "none" || cs.perspective !== "none" ||
    cs.filter !== "none" || not(cs.backdropFilter, "none") || not(cs.translate, "none") || not(cs.rotate, "none") || not(cs.scale, "none") ||
    (cs.transformStyle === "preserve-3d" && (cs.overflowX !== "visible" || cs.overflowY !== "visible")) || not(cs.offsetPath, "none") ||
    /paint|layout|strict|content/.test(cs.contain) ||
    /auto|hidden/.test(cs.contentVisibility || "") || /transform|translate|rotate|scale|perspective|filter|offset-path/.test(cs.willChange));
  function clipper(stop) {
    const memo = new Map();
    const top = (e) => !e || e === stop || e === document.body;
    const own = (e, cs) => {                         // the box an element clips what it holds to (null: none)
      if (cs.display === "contents") return null;
      if (cs.contentVisibility === "hidden") return EMPTY;
      const pc = /paint|strict|content/.test(cs.contain) || cs.contentVisibility === "auto", shape = shapes(cs);
      const cx = pc || cs.overflowX !== "visible", cy = pc || cs.overflowY !== "visible";
      if (!cx && !cy && !shape) return null;
      const b = e.getBoundingClientRect(), mg = cs.overflowClipMargin || "", px = (v) => parseFloat(v) || 0;
      const ref = /content-box/.test(mg) ? 2 : /border-box/.test(mg) ? 0 : 1, m = Math.max(0, px((/(-?[\d.]+)px/.exec(mg) || [])[1]));
      const edge = (o) => (pc || o === "clip" ? [ref, m] : [1, 0]);    // [its box: 0 border, 1 padding, 2 content; margin]
      const inset = (side, r) => (r > 0 ? px(cs[`border${side}Width`]) : 0) + (r > 1 ? px(cs[`padding${side}`]) : 0);
      const [rx, mx] = edge(cs.overflowX), [ry, my] = edge(cs.overflowY);
      const v = { left: cx ? b.left + inset("Left", rx) - mx : -Infinity, right: cx ? b.right - inset("Right", rx) + mx : Infinity,
        top: cy ? b.top + inset("Top", ry) - my : -Infinity, bottom: cy ? b.bottom - inset("Bottom", ry) + my : Infinity };
      if (shape) { v.left = Math.max(v.left, b.left); v.right = Math.min(v.right, b.right); v.top = Math.max(v.top, b.top); v.bottom = Math.min(v.bottom, b.bottom); }
      return v;
    };
    const of = (e) => {
      if (top(e)) return null;
      if (memo.has(e)) return memo.get(e);
      const cs = getComputedStyle(e), pos = cs.position;
      let up;
      if (pos === "absolute" || pos === "fixed") {
        let a = e.parentElement, cut = null;
        for (; !top(a); a = a.parentElement) {
          const as = getComputedStyle(a);
          if (holdsOut(as, pos === "fixed")) break;
          if (shapes(as)) cut = meet(cut, a.getBoundingClientRect());
        }
        up = meet(cut, top(a) ? null : of(a));
      } else up = of(e.parentElement);
      const o = own(e, cs), v = o ? meet(o, up || ALL) : up;
      memo.set(e, v); return v;
    };
    return of;
  }
  const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;   // right-to-left letters
  // the canvas draws text as the page does unless it is justified (its spaces widen), its case is transformed other
  // than to upper or lower (capitalize: the browser finds the words), or a font feature has no canvas setting (these
  // widen some letters, not all, which stretching the line cannot mend)
  const canDraw = (cs) => !/justify/.test(`${cs.textAlign} ${cs.textAlignLast || ""}`) && /^(none|uppercase|lowercase)$/.test(cs.textTransform) &&
    !not(cs.fontVariantNumeric, "normal") && !not(cs.fontFeatureSettings, "normal") && !not(cs.fontVariationSettings, "normal") &&
    !not(cs.fontVariantLigatures, "normal") && !not(cs.fontVariantPosition, "normal") && !not(cs.fontVariantEastAsian, "normal") &&
    !not(cs.fontVariantAlternates, "normal") && !not(cs.fontSizeAdjust, "none") && !not(cs.webkitTextStrokeWidth, "0px") && stretchOf(cs) != null;
  const STRETCH = { "50%": "ultra-condensed", "62.5%": "extra-condensed", "75%": "condensed", "87.5%": "semi-condensed", "100%": "normal", "112.5%": "semi-expanded", "125%": "expanded", "150%": "extra-expanded", "200%": "ultra-expanded" };
  const stretchOf = (cs) => (!cs.fontStretch || cs.fontStretch === "normal" ? "normal" : STRETCH[cs.fontStretch] || (/^[a-z-]+$/.test(cs.fontStretch) ? cs.fontStretch : null));
  const RENDER = { auto: "auto", optimizespeed: "optimizeSpeed", optimizelegibility: "optimizeLegibility", geometricprecision: "geometricPrecision" };
  const fontOf = (cs) => `${cs.fontStyle !== "normal" ? cs.fontStyle + " " : ""}${cs.fontVariantCaps === "small-caps" ? "small-caps " : ""}${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  // The open text's lines in page coordinates: [x, y, w, h, ink, glyphs], glyphs being the line's text and font (or an
  // icon's outline: the icons that sit in a line of text, which are ink too). With `mark`, the printed lines' elements
  // get the class .bgx-ink (and lose it once they are no longer printed). The list's `where` says where the text lies
  // and what it says, without reading a letter's box: with `quick`, that is all that is made (a click compares it).
  function openTextBoxes(mark, quick) {
    const { inkOf, onSurface, printed, inks } = sorter(false);
    const range = document.createRange(), sx = window.scrollX, sy = window.scrollY, out = [], where = [];
    // a line in page coordinates, cut to what shows of it: its letters, or (cut short, or its letters not known) the
    // box of the part that shows
    const put = (l, t, r, b, ink, clip, gl) => {
      if (clip) {
        if (clip === EMPTY || r <= clip.left || l >= clip.right || b <= clip.top || t >= clip.bottom) return;
        const side = l < clip.left - 1 || r > clip.right + 1, across = t < clip.top - 1 || b > clip.bottom + 1;
        if (side || (across && gl.s == null)) {
          l = Math.max(l, clip.left); r = Math.min(r, clip.right); t = Math.max(t, clip.top); b = Math.min(b, clip.bottom); gl = { box: 1 };
        } else if (across) gl = { ...gl, cut: [Math.max(t, clip.top) + sy, Math.min(b, clip.bottom) + sy] };
      }
      out.push([l + sx, t + sy, r - l, b - t, ink, gl]);
    };
    for (const root of [document.getElementById("main"), document.querySelector(".footer")]) {
      if (!root) continue;
      const clipOf = clipper(root.parentElement), anyShut = !!root.querySelector("details:not([open])");
      const shut = (e) => {                          // inside a closed <details>, outside its summary: not shown
        if (!anyShut) return false;
        for (let a = e; a && a !== root; a = a.parentElement) {
          const d = a.parentElement;
          if (d && d.localName === "details" && !d.open && a !== d.querySelector(":scope > summary")) return true;
        }
        return false;
      };
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (tw.nextNode()) {
        const n = tw.currentNode, e = n.parentElement;
        if (!n.nodeValue.trim() || !e || onSurface(e) || shut(e)) continue;
        const ink = inkOf(e), cs = getComputedStyle(e);
        if (cs.visibility !== "visible") continue;
        const frs = piecesOf(n, range);
        if (!frs.length) continue;
        where.push(n.nodeValue + frs.map((f) => `@${Math.round(f.left + sx)},${Math.round(f.top + sy)},${Math.round(f.right - f.left)}`).join(""));
        if (quick) continue;
        const font = fontOf(cs), clip = clipOf(e), draw = canDraw(cs);
        const gl = { font, ls: cs.letterSpacing, ws: cs.wordSpacing, dir: cs.direction, caps: cs.fontVariantCaps, kern: cs.fontKerning || "auto",
          tr: RENDER[(cs.textRendering || "auto").toLowerCase()] || "auto", fs: draw ? stretchOf(cs) : "normal" };
        let ps;
        try { ps = linesOf(n, range, cs, frs); } catch (err) { ps = frs.map((f) => ({ l: f.left, r: f.right, t: f.top, b: f.bottom, s: null })); }   // (its boxes)
        for (const p of ps) put(p.l, p.t, p.r, p.b, ink, clip, p.s == null || !draw || RTL.test(p.s) ? { box: 1 } : { ...gl, s: p.s, hy: p.hy });
      }
      for (const ic of root.querySelectorAll("svg.ico")) {
        const host = ic.parentElement, ink = host ? inks.get(host) : undefined;
        if (ink === undefined || shut(host)) continue;                  // (no line of text beside it: a control's icon)
        const b = ic.getBoundingClientRect(), vb = ic.viewBox && ic.viewBox.baseVal;
        if (b.width < 1 || b.height < 1 || getComputedStyle(ic).visibility !== "visible") continue;
        where.push(`icon@${Math.round(b.left + sx)},${Math.round(b.top + sy)},${Math.round(b.width)}`);
        if (quick) continue;
        const d = [...ic.querySelectorAll("path")].map((p) => p.getAttribute("d")).filter(Boolean);
        put(b.left, b.top, b.right, b.bottom, ink, clipOf(ic), { icon: d, vb: vb && vb.width ? [vb.x, vb.y, vb.width, vb.height] : [0, 0, 256, 256] });
      }
    }
    if (mark) {
      for (const e of document.querySelectorAll(".bgx-ink")) if (!printed.has(e)) e.classList.remove("bgx-ink");
      for (const e of printed) e.classList.add("bgx-ink");
    }
    out.where = where.join("\n");
    return quick ? out.where : out;
  }
  // How much of its strength the art keeps behind a line of open text: as much as the line's ink can spare (the line
  // keeps 4.5:1, large text 3:1, x 1.03, with the art at its strongest behind it), at most CAP. By day the paper is
  // laid on the sheet at k of its strength (each encoded channel: sheet + k (paper - sheet)), and the fade is solved
  // over the scene's darkest papers and sheets (PAPER). Printed lines need far less of it: with the deeper inks of
  // open small print and links (--open-2, --open-accent) a garden's art could keep all of its strength and a cherry's
  // 97%. That is what contrast needs; for ease of reading the day's art pales further, evenly (MIST). At night the stars add their light to a sky of up to 0.03, and a
  // bright star's glow over the part of a line's box that counts comes to 0.3; the planet's dawn rim is about three
  // times as bright and has a dimmer of its own, at a third.
  const CAP = { day: 1, night: 0.45 };
  const need = (ink) => (ink.big ? 3 : 4.5) * 1.03;
  // A printed line's ink also keeps SAFE as plain ink with the fade it gets: in a browser whose blend does not reach
  // the backdrop (only Chromium's is checked) it still reads at 3:1. This costs little: a garden's
  // and a cherry's --open-* inks keep the art to within 3%.
  const SAFE = 3;
  // By day: the art's darkest papers, and the darkest sheets they lie on (encoded sRGB, measured over every hour, tab
  // and width with the text and the fades hidden; re-measure if the art or the sky changes). The papers are the ones
  // that bind some ink: leaves, a lilac and a pink petal, a blue one in the garden; the cherry's boughs.
  const PAPER = {
    garden: { id: "g", sheets: [[250, 236, 218], [234, 238, 228], [221, 238, 225], [216, 238, 228], [232, 239, 239], [237, 238, 244], [241, 237, 242], [243, 237, 240]], papers: [[127, 173, 167], [126, 172, 140], [176, 150, 193], [208, 151, 172], [119, 177, 210]] },
    sakura: { id: "s", sheets: [[251, 235, 223], [241, 240, 235], [240, 241, 239], [235, 243, 242], [236, 239, 243], [240, 237, 244], [244, 227, 240], [244, 225, 236]], papers: [[146, 131, 134], [160, 137, 137], [178, 140, 130]] },
  };
  const lum = (r, g, b) => 0.2126 * linC(r) + 0.7152 * linC(g) + 0.0722 * linC(b);
  const keeps = new Map();
  // The share k of the art's strength that can stay behind a line and leave it the ratio n. Over a sheet S and a paper
  // P the background is S + k (P - S) in each encoded channel (without plus-lighter the paper is multiplied onto the
  // sheet: S x P); a printed line shows ink x background in each encoded channel (as browsers blend), a plain one its
  // ink. The largest k that every pair allows (to 1/1000): for a dark ink the contrast falls as the paper comes in, so
  // the k that pass run from 0 up (a light ink, which only forced colours give, gains from the art: it keeps all).
  function keepOver(set, rgb, n, printed) {
    const id = `${set.id}|${rgb}|${n}|${printed}`;
    if (keeps.has(id)) return keeps.get(id);
    let k = 1;
    for (const S of set.sheets) for (const P0 of set.papers) {
      const P = ADD ? P0 : [(S[0] * P0[0]) / 255, (S[1] * P0[1]) / 255, (S[2] * P0[2]) / 255];
      const ok = (t) => {
        const r = S[0] + t * (P[0] - S[0]), g = S[1] + t * (P[1] - S[1]), b = S[2] + t * (P[2] - S[2]), Lb = lum(r, g, b);
        const Lt = printed ? lum((r * rgb[0]) / 255, (g * rgb[1]) / 255, (b * rgb[2]) / 255) : lum(rgb[0], rgb[1], rgb[2]);
        return (Math.max(Lb, Lt) + 0.05) / (Math.min(Lb, Lt) + 0.05) >= n;
      };
      if (ok(k)) continue;
      let lo = 0, up = k;
      for (let i = 0; i < 10; i++) { const m = (lo + up) / 2; if (ok(m)) lo = m; else up = m; }
      k = lo;
    }
    keeps.set(id, k); return k;
  }
  const keepDay = (ink, set) => {
    if (!ink) return 0.06;
    let k = keepOver(set, ink.rgb, need(ink), ink.printed);
    if (ink.printed) k = Math.min(k, keepOver(set, ink.rgb, SAFE, false));
    return Math.min(CAP.day, Math.max(0.06, k));
  };
  const keepNight = (ink, floor) => (ink ? Math.min(CAP.night, Math.max(0.04, ((ink.L + 0.05) / need(ink) - 0.05 - 0.03) / 0.3)) : floor);
  // The dimmer, at night (by day: MIST, below): the art fades behind a line only round its letters, so no box shows behind the text. Each line's text
  // is drawn into the dimmer as it stands on the page (in its font, stretched to the line's measured width; an icon by
  // its outline; a line whose text would need more than a few % of stretching, or that the canvas cannot draw as the
  // page does, by its box), and the art there takes `ink` (the colour that changes nothing in its group's blend) at
  // 1 - keep(line's ink): whole within HALO css px of a letter, then less and less over a soft shoulder (a Gaussian of
  // TAIL px, cut at REACH), so that no edge shows and the art runs on between the lines. Where two strengths meet, the
  // stronger holds. Lines whose halos meet form a cluster, drawn on one canvas placed where it lies on the page, in a
  // holder that slides with the page (it keeps canvases for the clusters near the screen: see fit). The canvases hold
  // Q px per css px (the halo is soft, and the browser stretches them smoothly); every px a letter touches by more than
  // INK/255 counts as ink, and HALO allows for the stretch: within 2 css px of a letter the fade keeps at least 95% of
  // its strength (98% at the 2nd percentile, Inter at 11-34 px). The contrast checks measure a line there, around its
  // letters: a halo is the text's background (WCAG), and the art beyond it is not. (A tight shoulder looked most
  // natural in a blind comparison: wider ones spread into bands, and none showed a box.)
  const HALO = 3.5, TAIL = 2, REACH = HALO + 3 * TAIL, Q = 0.5, INK = 24;
  // Without a scroll timeline the backdrop is moved from script, a frame after the text: there the fade reaches 8 css
  // px further above and below the letters, so that a line keeps its fade while the page moves (up to 8 px a frame).
  const lagY = () => (TL ? 0 : 8);
  // By day the art thins in a "mist" instead: one soft clearing round a whole block of text, never a strip per line (a
  // fade that comes and goes with each line cuts bands across a bough, and with none a bough under small print is hard
  // to read through). Every line's box grows by `grow` css px, so that the lines of a block and its heading run
  // together, and the shape is blurred (three box blurs of `b` canvas px, close to a Gaussian of 18 css px): the art
  // pales over some 90 css px, with no edge and no corner. All text gets the same strength, so that nothing steps
  // inside a block: behind it the art keeps `keep` of its strength (less if an ink needs it).
  const MIST = { keep: 0.3, grow: 32, b: 4, q: 0.25 }, MIST_REACH = MIST.grow + (3 * MIST.b) / MIST.q;
  const misty = () => scene === collage;
  function mistAlpha(items, x0, y0, w, h) {
    const t0 = performance.now(), n = w * h, D = new Uint16Array(n).fill(60000), S = MIST.q;
    let a = 0;
    for (const it of items) {
      a = Math.max(a, it[6]);
      const xa = Math.max(0, Math.floor((it[0] - x0) * S)), xb = Math.min(w, Math.ceil((it[0] + it[2] - x0) * S));
      const ya = Math.max(0, Math.floor((it[1] - y0) * S)), yb = Math.min(h, Math.ceil((it[1] + it[3] - y0) * S));
      for (let y = ya; y < yb; y++) D.fill(0, y * w + xa, y * w + xb);
    }
    chamfer(D, w, h);
    let P = new Float32Array(n), T = new Float32Array(n);
    const g3 = 3 * MIST.grow * S, r = MIST.b, k = 1 / (2 * r + 1);
    for (let i = 0; i < n; i++) P[i] = D[i] <= g3 ? 1 : 0;
    const blur = (lines, len, step, next) => {        // a running mean along each line (outside the canvas: 0)
      for (let l = 0; l < lines; l++) {
        const o = l * next;
        let s = 0;
        for (let i = 0; i < r && i < len; i++) s += P[o + i * step];
        for (let i = 0; i < len; i++) {
          if (i + r < len) s += P[o + (i + r) * step];
          if (i - r - 1 >= 0) s -= P[o + (i - r - 1) * step];
          T[o + i * step] = s * k;
        }
      }
      [P, T] = [T, P];
    };
    for (let i = 0; i < 3; i++) { blur(h, w, 1, w); blur(w, h, w, 1); }
    const A = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) A[i] = 255 * a * P[i];
    halo.runs++; halo.ms += performance.now() - t0; halo.px += n;
    return A;
  }
  function clustersOf(items, rx, ry) {               // the lines whose halos meet, together (rx, ry: their reach)
    const cl = [];
    for (const it of items.slice().sort((p, q) => p[1] - q[1])) {
      const x0 = it[0] - rx, y0 = it[1] - ry, x1 = it[0] + it[2] + rx, y1 = it[1] + it[3] + ry;
      let host = null;
      for (let i = cl.length - 1; i >= 0; i--) {
        const c = cl[i];
        if (x0 >= c.x1 || x1 <= c.x0 || y0 >= c.y1 || y1 <= c.y0) continue;
        if (!host) { host = c; c.items.push(it); c.x0 = Math.min(c.x0, x0); c.y0 = Math.min(c.y0, y0); c.x1 = Math.max(c.x1, x1); c.y1 = Math.max(c.y1, y1); continue; }
        host.items.push(...c.items); host.x0 = Math.min(host.x0, c.x0); host.y0 = Math.min(host.y0, c.y0); host.x1 = Math.max(host.x1, c.x1); host.y1 = Math.max(host.y1, c.y1);
        cl.splice(i, 1);
      }
      if (!host) cl.push({ x0, y0, x1, y1, items: [it] });
    }
    return cl;
  }
  let inkPad = null;
  function drawInk(g, it, x0, y0, S) {                 // a line's letters (or an icon), solid, in the canvas's px
    const [x, y, w, h, , gl] = it;
    if (gl.s && (!gl.caps || gl.caps === "normal" || gl.caps === "small-caps" || "fontVariantCaps" in g) && (gl.kern !== "none" || "fontKerning" in g) &&
        (gl.tr !== "optimizeSpeed" || "textRendering" in g) && (gl.fs === "normal" || "fontStretch" in g)) {
      g.font = gl.font; g.direction = gl.dir === "rtl" ? "rtl" : "ltr"; g.textAlign = "left";
      if ("fontKerning" in g) g.fontKerning = gl.kern;
      if ("textRendering" in g) g.textRendering = gl.tr;
      if ("fontStretch" in g) g.fontStretch = gl.fs;
      if ("letterSpacing" in g) g.letterSpacing = gl.ls && gl.ls !== "normal" ? gl.ls : "0px";
      if ("wordSpacing" in g) g.wordSpacing = gl.ws && gl.ws !== "normal" ? gl.ws : "0px";
      if ("fontVariantCaps" in g) try { g.fontVariantCaps = gl.caps || "normal"; } catch (e) { /* a value the canvas lacks */ }
      let s = gl.s, m = g.measureText(s);
      if (gl.hy) { const m2 = g.measureText(s + gl.hy); if (Math.abs(w - m2.width) < Math.abs(w - m.width)) { s += gl.hy; m = m2; } }
      const k = m.width > 0 ? w / m.width : 0;
      if (k > 0.92 && k < 1.09) {
        const asc = m.fontBoundingBoxAscent > 0 ? m.fontBoundingBoxAscent : h * 0.8;
        if (gl.cut) { g.save(); g.beginPath(); g.rect(0, (gl.cut[0] - y0) * S, g.canvas.width, (gl.cut[1] - gl.cut[0]) * S); g.clip(); }
        g.setTransform(k * S, 0, 0, S, (x - x0) * S, (y - y0 + asc) * S); g.fillText(s, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
        if (gl.cut) g.restore();
        return;
      }
    } else if (gl.icon && gl.icon.length) {
      const [vx, vy, vw, vh] = gl.vb, sx = w / vw, sy = h / vh;
      g.setTransform(sx * S, 0, 0, sy * S, (x - x0 - vx * sx) * S, (y - y0 - vy * sy) * S);
      for (const d of gl.icon) try { g.fill(new Path2D(d)); } catch (e) { /* a path the canvas cannot read */ }
      g.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    const ya = gl.cut ? Math.max(y, gl.cut[0]) : y, yb = gl.cut ? Math.min(y + h, gl.cut[1]) : y + h;   // (a box, or a font that would not match)
    if (yb > ya) { g.setTransform(S, 0, 0, S, 0, 0); g.fillRect(x - x0, ya - y0, w, yb - ya); g.setTransform(1, 0, 0, 1, 0, 0); }
  }
  // the letters reach r px further up and down (D: 0 on a letter)
  function stretchY(D, w, h, r) {
    for (let x = 0; x < w; x++) {
      let last = -1e9;
      for (let y = 0, i = x; y < h; y++, i += w) { if (D[i] === 0) last = y; else if (y - last <= r) D[i] = 1; }
      last = 1e9;
      for (let y = h - 1, i = x + (h - 1) * w; y >= 0; y--, i -= w) { if (D[i] === 0) last = y; else if (last - y <= r) D[i] = 1; }
    }
    for (let i = 0; i < D.length; i++) if (D[i] === 1) D[i] = 0;
  }
  // every px's distance from the nearest letter, in thirds of a px: two passes of a 3-4 chamfer
  function chamfer(D, w, h) {
    for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) {
      let v = D[i];
      if (!v) continue;
      if (x > 0) v = Math.min(v, D[i - 1] + 3);
      if (y > 0) { v = Math.min(v, D[i - w] + 3); if (x > 0) v = Math.min(v, D[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, D[i - w + 1] + 4); }
      D[i] = v;
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1, i = y * w + w - 1; x >= 0; x--, i--) {
      let v = D[i];
      if (!v) continue;
      if (x < w - 1) v = Math.min(v, D[i + 1] + 3);
      if (y < h - 1) { v = Math.min(v, D[i + w] + 3); if (x < w - 1) v = Math.min(v, D[i + w + 1] + 4); if (x > 0) v = Math.min(v, D[i + w - 1] + 4); }
      D[i] = v;
    }
  }
  const halo = { runs: 0, ms: 0, px: 0, canvases: 0 };   // (for the checks)
  // the shoulder: the share of a line's fade at a distance from its letters (in thirds of a canvas px, as the chamfer
  // counts them)
  const SHOULDER = (() => {
    const n = Math.ceil(3 * REACH * Q), t = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) { const d = i / (3 * Q) - HALO; t[i] = d <= 0 ? 1 : Math.exp(-(d * d) / (2 * TAIL * TAIL)); }
    return t;
  })();
  const itemSig = (it, x0, y0) => `${+(it[0] - x0).toFixed(1)},${+(it[1] - y0).toFixed(1)},${+it[2].toFixed(1)},${+it[3].toFixed(1)},${it[5].s != null ? [it[5].s, it[5].font, it[5].ls, it[5].ws, it[5].dir, it[5].caps, it[5].kern, it[5].tr, it[5].fs, it[5].hy].join("|") : it[5].icon ? it[5].icon.join(" ") : "box"}${it[5].cut ? `|cut${+(it[5].cut[0] - y0).toFixed(1)}:${+(it[5].cut[1] - y0).toFixed(1)}` : ""}`;
  // the fade's strength px by px (0..255) over a cluster: for each strength, the distance of every px from its letters
  // through the shoulder; the strongest holds. (A distance field is kept for the pass in `memo`: at night the rim's
  // dimmer has the same letters at other strengths.)
  function haloAlpha(items, x0, y0, w, h, ly, memo) {
    const t0 = performance.now(), n = w * h, far = SHOULDER.length - 1, A = new Uint8ClampedArray(n), lut = new Uint8Array(far + 1);
    const levels = new Map();
    for (const it of items) { if (!levels.has(it[6])) levels.set(it[6], []); levels.get(it[6]).push(it); }
    for (const [a, its] of levels) {
      const key = `${ly}|${w}x${h}|${its.map((it) => itemSig(it, x0, y0)).join(";")}`;
      let D = memo.get(key);
      if (!D) {
        if (!inkPad) inkPad = document.createElement("canvas");
        if (inkPad.width < w || inkPad.height < h) { inkPad.width = Math.max(inkPad.width, w); inkPad.height = Math.max(inkPad.height, h); }
        const g = inkPad.getContext("2d", { willReadFrequently: true });
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = "#000";
        for (const it of its) drawInk(g, it, x0, y0, Q);
        const px = g.getImageData(0, 0, w, h).data;
        D = new Uint16Array(n);
        for (let i = 0, j = 3; i < n; i++, j += 4) D[i] = px[j] > INK ? 0 : 60000;
        if (ly) stretchY(D, w, h, Math.round(ly * Q));
        chamfer(D, w, h);
        memo.set(key, D); halo.px += n;
      }
      for (let i = 0; i <= far; i++) lut[i] = Math.round(255 * a * SHOULDER[i]);
      for (let i = 0; i < n; i++) { const d = D[i]; if (d <= far && lut[d] > A[i]) A[i] = lut[d]; }
    }
    halo.runs++; halo.ms += performance.now() - t0;
    return A;
  }
  // A dimmer's clusters are listed at each plan, and its holder keeps a fixed set of canvases (slots), as many as the
  // clusters that can lie within 2 VIEW screens of the screen at once (twice what fit holds: text scrolled back to is
  // often still painted), plus those of the page's first and last screens, which keep theirs for good (pin: End, Home
  // and a drag to either end land on painted fades). Each slot shows a cluster where it lies on the page; in idle
  // time, a few ms at a time and nearest first over all the dimmers, a cluster that comes within VIEW screens and has
  // no slot takes the one whose cluster lies farthest away (painted afresh and moved). The browser scrolls on its
  // compositor, a frame ahead of the page's own work, so the scroll event itself keeps AHEAD screens above and below
  // the screen painted, and, the way the page goes, what lies within 1.25 times as far as it moved since the last
  // event (VIEW screens at most; a jump of over 2.5 screens is not followed): a drag or a fling outruns idle time
  // (bare, then fit). A plan paints AHEAD screens at once too; the rest, and the pins, follow in idle time. A jump
  // that still lands past that shows its text unfaded for a frame or so. So the compositor moves a few canvases
  // however long the page (an archive has a heading for every day), and none is put in or taken out while the page
  // scrolls (the browser would lay out its layers again, and paint the sky afresh, mid-scroll). A slot is known by
  // what it shows: a plan that only moves a cluster moves its slot and paints nothing. Once #main's content is
  // replaced (a route) its clusters are out of date (gone): nothing is painted until a plan has gone through (one that
  // throws leaves gone set).
  const VIEW = 2, AHEAD = 0.5, halos = new Map();    // name -> { hold, rgb, cs (clusters by top), slots: [{ el, c }], live }
  let fitT = 0, gone = false, lastTop = 0;
  function dimmer(keep, ink, parent, name) {
    const items = [];
    for (const b of boxes) { const a = Math.round((1 - (misty() ? Math.min(MIST.keep, keep(b[4])) : keep(b[4]))) * 100) / 100; if (a > 0) items.push([b[0], b[1], b[2], b[3], b[4], b[5], a]); }
    if (!items.length) return;
    const hold = box(`${name}H`, parent), mist = misty(), ly = mist ? 0 : lagY(), q = mist ? MIST.q : Q, u = 1 / q, rx = mist ? MIST_REACH : REACH, rgb = ink === "#fff" ? 255 : 0;
    drive(hold, [[0, ty(0)], [endY, ty(-endY)]], true);              // also with reduced motion: it belongs to the text
    let d = halos.get(name);
    if (!d) halos.set(name, (d = { slots: [] }));
    d.hold = hold; d.rgb = rgb; d.live = true;
    const dup = new Map();
    d.cs = clustersOf(items, rx, rx + ly).map((c) => {
      const w = Math.ceil((c.x1 - c.x0) / u) * u, h = Math.ceil((c.y1 - c.y0) / u) * u;
      const what = `${mist ? "mist" : ly}|${w}x${h}|${c.items.map((it) => `${it[6]}:${itemSig(it, c.x0, c.y0)}`).join(";")}`, k = (dup.get(what) || 0) + 1;
      dup.set(what, k);
      return { x: c.x0, y: c.y0, w, h, ly, q, mist, items: c.items, what, id: `${rgb}|${what}#${k}`, pin: c.y0 < H || c.y1 > docH - H };
    }).sort((p, q) => p.y - q.y);
    const byId = new Map(d.cs.map((c) => [c.id, c]));
    for (const sl of d.slots) {                       // a slot keeps its cluster if that is still there (moved, perhaps)
      const c = sl.c && byId.get(sl.c.id);
      if (c) { if (c.x !== sl.c.x) sl.el.style.left = `${c.x}px`; if (c.y !== sl.c.y) sl.el.style.top = `${c.y}px`; sl.c = c; }
      else if (sl.c) { sl.c = null; sl.el.width = sl.el.height = 1; sl.el.style.width = sl.el.style.height = "1px"; }
    }
    // as many slots as free clusters can meet a stretch of 1 + 4 VIEW screens, and one for each pinned cluster. fit
    // holds only the band VIEW screens above and below the screen (1 + 2 VIEW screens and a px, edges and all), so a
    // cluster it wants always finds a slot; the rest keep what they last showed, and text scrolled back to is painted
    const span = H * (1 + 4 * VIEW), cs = d.cs, free = cs.filter((c) => !c.pin);
    let need = 1;
    for (const c of free) for (const s of [c.y - span + 0.5, c.y + c.h - 0.5]) {
      let n = 0;
      for (const e of free) if (e.y < s + span && e.y + e.h > s) n++;
      if (n > need) need = n;
    }
    if (!free.length) need = 0;
    need += cs.length - free.length;
    if (d.slots.length < need) {
      while (d.slots.length < need) { const el = document.createElement("canvas"); el.className = "bgx-l"; el.width = el.height = 1; el.style.width = el.style.height = "1px"; d.slots.push({ el, c: null }); }
    } else if (d.slots.length > need + 4) {           // (far fewer needed: the free ones go first, then the farthest)
      const top = window.scrollY, dist = (sl) => (!sl.c ? Infinity : sl.c.pin ? 0 : sl.c.y + sl.c.h < top ? top - sl.c.y - sl.c.h : Math.max(0, sl.c.y - top - H));
      d.slots.sort((a, b) => dist(a) - dist(b));
      for (const sl of d.slots.splice(need)) sl.el.width = sl.el.height = 0;
    }
    const els = d.slots.map((sl) => sl.el), cur = hold.children;
    if (cur.length !== els.length || els.some((e, i) => cur[i] !== e)) hold.replaceChildren(...els);
  }
  function paintInto(sl, c, rgb, memo) {             // a slot takes a cluster: its halo, where it lies
    const fw = c.w * c.q, fh = c.h * c.q, el = sl.el;
    let A = memo.a.get(c.what);
    if (!A) memo.a.set(c.what, (A = c.mist ? mistAlpha(c.items, c.x, c.y, fw, fh) : haloAlpha(c.items, c.x, c.y, fw, fh, c.ly, memo.f)));
    el.width = fw; el.height = fh; el.style.width = `${c.w}px`; el.style.height = `${c.h}px`; el.style.left = `${c.x}px`; el.style.top = `${c.y}px`;
    const g = el.getContext("2d"), img = g.createImageData(fw, fh), o = img.data;
    for (let k = 0, j = 0; k < A.length; k++, j += 4) { o[j] = o[j + 1] = o[j + 2] = rgb; o[j + 3] = A[k]; }
    g.putImageData(img, 0, 0); halo.canvases++;
    sl.c = c;
  }
  // every cluster within reach px above the screen, and below px under it, has its slot; in idle time (idle), every
  // pinned one too, a few ms at a time (a paint that fails counts; the rest in the next idle time). Nearest first, over
  // all the dimmers. Idle time takes the scroll position that the last scroll event or plan read: reading it afresh can
  // make the browser lay the page out there and then.
  function fit(reach, idle = false, below = reach) {
    const until = idle ? performance.now() + 6 : Infinity, top = idle ? lastTop : window.scrollY;
    const near = VIEW * H, lo = top - reach, hi = top + H + below, memo = { a: new Map(), f: new Map() };
    const away = (c) => (c.y + c.h < top ? top - c.y - c.h : Math.max(0, c.y - top - H)), dist = (c) => (c.pin ? 0 : away(c));
    const want = [], full = new Set();
    for (const d of halos.values()) {
      const held = new Set();
      for (const sl of d.slots) if (sl.c) held.add(sl.c.id);
      for (const c of d.cs) if (!held.has(c.id) && !c.bad && ((idle && c.pin) || (c.y < hi && c.y + c.h > lo))) want.push([d, c]);
    }
    want.sort((p, q) => away(p[1]) - away(q[1]));
    let tried = 0, more = false;
    for (const [d, c] of want) {
      if (full.has(d)) continue;
      if (tried && performance.now() > until) { more = true; break; }
      let best = null, far = -1;
      for (const sl of d.slots) { const f = sl.c ? dist(sl.c) : Infinity; if (f > far) { far = f; best = sl; } }
      if (!best || (best.c && far <= near)) { full.add(d); continue; }   // (every slot holds a near one: never with enough)
      tried++;
      try { paintInto(best, c, d.rgb, memo); } catch (err) { best.c = null; best.el.width = best.el.height = 1; c.bad = true; }
    }
    if (tried && inkPad) inkPad.width = inkPad.height = 0;   // (the scratch canvas goes, painted or not)
    if (more) fitSoon();
  }
  const fitIdle = () => { fitT = 0; if (!gone) fit(VIEW * H, true); };
  const fitSoon = () => { if (!fitT && !gone && halos.size) fitT = window.requestIdleCallback ? requestIdleCallback(fitIdle, { timeout: 100 }) : setTimeout(fitIdle, 50); };
  function bare(ahead, below = ahead) {               // a cluster within ahead px above the screen (below px under it)
    const top = window.scrollY, lo = top - ahead, hi = top + H + below;   // that no slot shows
    for (const d of halos.values())
      for (const c of d.cs) {
        if (c.y >= hi) break;
        if (c.y + c.h > lo && !c.bad && !d.slots.some((sl) => sl.c === c)) return true;
      }
    return false;
  }

  // ---------- the sky layer: the CSS sky's glows with eased edges
  // themes.css ends every glow with a straight fade to "transparent 62%", which leaves a faint ring on a dark sky.
  // These stops follow a(u) = (1 - u)(1 - u^2): the same start and reach, never denser, and no corner where it ends.
  const COL = String.raw`(?:oklch|rgba?|color-mix)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)`;
  const GLOW = new RegExp(String.raw`radial-gradient\(([^,()]+(?:\([^()]*\)[^,()]*)*), (${COL}), transparent (\d+)%\)`, "g");
  const eased = (col, end) => [[100, 0], [77, 0.2], [50, 0.4], [37, 0.5], [26, 0.6], [15, 0.7], [7, 0.8], [2, 0.9]]
    .map(([k, t]) => (k === 100 ? `${col} 0%` : `color-mix(in oklab, ${col} ${k}%, transparent) ${Math.round(t * end)}%`)).join(", ") + `, transparent ${end}%`;
  const ease = (v) => v.replace(GLOW, (m, geo, col, end) => `radial-gradient(${geo}, ${eased(col, +end)})`);
  // the day's fingerprint (app.js paintBackdrop sets it on <html>), with night-safe hues
  const FP_HUE = /oklch\(var\(--fp-l\) var\(--fp-c\) ([\d.]+) \//g;
  function fpGlows() {
    const v = R.style.getPropertyValue("--fp").trim();
    return !v || v === "none" ? "none" : ease(v.replace(FP_HUE, (m, h) => `oklch(var(--fp-l) var(--fp-c) ${safe(+h)} /`));
  }
  function paintSky() {
    const cs = getComputedStyle(R);
    sky.style.setProperty("--sky-scene", ease(cs.getPropertyValue("--sky-scene").trim()));
    sky.style.setProperty("--tab-scene", ease(cs.getPropertyValue("--tab-scene").trim()));
    sky.style.setProperty("--fp", scene.fp ? fpGlows() : "none");
  }

  // ---------- drawing helpers
  // a soft blob: radial falloff shaped like smoothstep, so it has no visible edge
  function blob(C, x, y, rx, ry, col, a, rot = 0) {
    if (a <= 0.002 || rx <= 0) return;
    C.save(); C.translate(x, y); if (rot) C.rotate(rot); C.scale(1, ry / rx);
    const gr = C.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [t, k] of [[0, 1], [0.2, 0.9], [0.4, 0.65], [0.6, 0.35], [0.8, 0.1], [1, 0]]) gr.addColorStop(t, rgba(col, a * k));
    C.fillStyle = gr; C.beginPath(); C.arc(0, 0, rx, 0, 7); C.fill(); C.restore();
  }
  function canvasOf(w, h, q) {   // an offscreen canvas for w x h css px at q device px per css px, drawing in css px
    const c = document.createElement("canvas");
    c.width = Math.max(2, Math.ceil(w * q)); c.height = Math.max(2, Math.ceil(h * q));
    const g = c.getContext("2d"); g.setTransform(q, 0, 0, q, 0, 0);
    return [c, g];
  }
  // ---------- painted layers
  // a layer is a canvas painted once (again only when `sig`, what it shows, changes); plan() lists the layers a scene
  // needs, in order, and those no longer listed are dropped
  const pool = new Map();
  let used = new Map(), drives = [];
  const place = (parent, el) => { if (!used.has(parent)) used.set(parent, []); used.get(parent).push(el); return el; };
  function layer(name, parent, sig, w, h, q, paint) {   // w x h css px at q bitmap px per css px; paint(g) draws in css px
    let L = pool.get(name);
    if (!L) pool.set(name, (L = { el: document.createElement("canvas"), sig: null }));
    const c = L.el;
    if (L.sig !== sig) {
      c.className = "bgx-l"; c.width = Math.max(1, Math.round(w * q)); c.height = Math.max(1, Math.round(h * q));
      c.style.width = `${w}px`; c.style.height = `${h}px`;
      const g = c.getContext("2d"); g.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
      paint(g); L.sig = sig;
    }
    L.live = true;
    return place(parent, c);
  }
  function box(name, parent) {          // a plain element that holds layers and moves them together
    let L = pool.get(name);
    if (!L) { pool.set(name, (L = { el: document.createElement("div"), sig: "" })); L.el.className = "bgx-l"; }
    L.live = true;
    return place(parent, L.el);
  }
  // a soft field's bitmap: one px per css px (stretched further, smooth colour shows the bitmap's grid), fewer on a huge window
  const softQ = (w, h) => Math.min(1, Math.sqrt(3e6 / (w * h)));

  // ---------- motion
  // every layer follows the scroll through animations on the page's scroll timeline; the keyframes are positions along
  // the scroll, [y, { transform | opacity }]. The browser runs them on its compositor thread. Their range is given in
  // px (0 to endY, further than the page goes), so they stay right when the page grows or shrinks; a browser without
  // such ranges gets keyframes over the page's own length, and new ones when that changes.
  const TL = (() => { try { return new ScrollTimeline({ source: R, axis: "block" }); } catch (e) { return null; } })();
  const RANGE = !!TL && "rangeEnd" in Animation.prototype;
  let anims = [];                    // { el, prop, sig, a }: the animations that run
  const drive = (el, frames, always) => drives.push([el, frames, always]);
  function run(el, frames, always, old) {
    const prop = Object.keys(frames[0][1])[0];
    el.style[prop] = frames[0][1][prop];                             // where it rests: the start of the page
    if ((still.matches && !always) || endY < 1 || frames.length < 2 || !el.animate) return;
    const sig = `${endY}|${frames.map(([y, v]) => `${+y.toFixed(2)}:${v[prop]}`).join("|")}`;
    const i = old.findIndex((o) => o.el === el && o.prop === prop && o.sig === sig);
    if (i >= 0) return anims.push(old.splice(i, 1)[0]);            // it already runs just so
    const kf = []; let o = 0;
    for (const [y, v] of frames) { o = Math.max(o, Math.min(1, y / endY)); kf.push(Object.assign({ offset: o }, v)); }
    if (kf[0].offset > 0) kf.unshift(Object.assign({}, kf[0], { offset: 0 }));
    if (kf[kf.length - 1].offset < 1) kf.push(Object.assign({}, kf[kf.length - 1], { offset: 1 }));
    try {
      const a = el.animate(kf, RANGE ? { timeline: TL, rangeStart: "0px", rangeEnd: `${endY}px`, fill: "both", easing: "linear" }
        : TL ? { timeline: TL, fill: "both", easing: "linear" } : { duration: 1000, fill: "both", easing: "linear" });
      if (!TL) a.pause();
      anims.push({ el, prop, sig, a });
    } catch (e) { /* the layer stays where it rests */ }
  }
  const ty = (v) => ({ transform: `translate3d(0, ${v.toFixed(2)}px, 0)` });
  // n + 1 samples of fn between y0 and y1 (no further than the keyframes go)
  function curve(y0, y1, n, fn) {
    const out = [], b = Math.max(y0, Math.min(y1, endY));
    for (let i = 0; i <= n; i++) { const y = y0 + ((b - y0) * i) / n; out.push([y, fn(y)]); }
    return out;
  }
  // a layer that slides up at `speed` x the scroll and starts again from `hi` every `period` px of its travel (what it
  // shows repeats at that period, or is off screen at that moment); it is at `hi` when it has travelled v0
  function saw(speed, period, v0, hi, fmt = ty) {
    const vmax = speed * endY, mod = (a, n) => ((a % n) + n) % n;
    let v = 0, val = hi - mod(-v0, period);
    const out = [[0, fmt(val)]];
    for (;;) {
      const left = val - (hi - period);            // travel left before it starts again
      if (v + left >= vmax - 1e-6) { out.push([endY, fmt(val - (vmax - v))]); break; }
      v += left; out.push([v / speed, fmt(hi - period)], [v / speed, fmt(hi)]); val = hi;
    }
    return out;
  }

  // ==================================================================== DARK · Voyage
  // ---------- stars at three depths
  let starSet = null;
  function sprite(size, draw) {
    const c = document.createElement("canvas");
    c.width = c.height = Math.max(2, Math.ceil(size * dpr));
    const g = c.getContext("2d"); g.scale(dpr, dpr); draw(g, size / 2, size); c.css = size; return c;
  }
  function star(r, col, halo, spikes) {
    return sprite(halo ? r * 9 : r * 2.6, (g, c, s) => {
      if (halo) {
        const gr = g.createRadialGradient(c, c, 0, c, c, c);
        gr.addColorStop(0, rgba(col, 0.42)); gr.addColorStop(0.18, rgba(col, 0.16)); gr.addColorStop(0.5, rgba(col, 0.04)); gr.addColorStop(1, rgba(col, 0));
        g.fillStyle = gr; g.fillRect(0, 0, s, s);
      }
      if (spikes) {
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const gr = g.createLinearGradient(c - dx * c, c - dy * c, c + dx * c, c + dy * c);
          gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.5, rgba(col, 0.55)); gr.addColorStop(1, rgba(col, 0));
          g.fillStyle = gr; g.fillRect(dx ? 0 : c - 0.35, dy ? 0 : c - 0.35, dx ? s : 0.7, dy ? s : 0.7);
        }
      }
      const core = g.createRadialGradient(c, c, 0, c, c, r);
      core.addColorStop(0, "rgba(255,255,255,1)"); core.addColorStop(0.45, rgba(col, 0.95)); core.addColorStop(1, rgba(col, 0));
      g.fillStyle = core; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill();
    });
  }
  function starField() {             // the same stars on every visit, by the window's size
    const key = `${W}|${H}|${dpr}`;
    if (starSet && starSet.key === key) return starSet;
    const r = rng(9008 + Math.round(W / 50)), area = (W * H) / 1e6, out = { key, far: [], mid: [], near: [] };
    const add = (to, n, f) => { for (let i = 0, k = Math.round(n * area); i < k; i++) to.push(f()); };
    const cols = [[255, 255, 255], [212, 224, 255], [255, 241, 226], [226, 214, 255]];
    const far = cols.map((c) => star(0.75, c)), mid = cols.map((c) => star(1.05, c, true)), near = cols.map((c) => star(1.5, c, true, true));
    const one = (spr, s, a, tw) => ({ spr, x: r() * W, y: r() * (H + spr.css + 8), s, a, tw, ph: r() * 6.283, f: 0.002 + r() * 0.006, m: spr.css / 2 + 4 });
    add(out.far, 330, () => one(far[(r() * 4) | 0], 0.025 + r() * 0.02, 0.22 + r() * 0.5, 0.25));      // far: barely move
    add(out.mid, 64, () => one(mid[(r() * 4) | 0], 0.07 + r() * 0.03, 0.45 + r() * 0.4, 0.4));
    add(out.near, 8, () => one(near[(r() * 4) | 0], 0.15 + r() * 0.05, 0.7 + r() * 0.3, 0.3));         // near: fastest, with spikes
    if (out.near.length > 48) out.near.length = 48;
    return (starSet = out);
  }
  // the far stars (hundreds of faint dots) are painted on one sheet, which slides at their speed and starts again
  // after a screen's height (the sheet holds the field once more below itself, so the restart cannot be seen); it is
  // only as tall as the page makes it travel
  function starSheet(name, list, speed) {
    if (!list.length) return;
    const m = list[0].m, P = H + 2 * m, hc = Math.ceil(H + Math.min(P, speed * capY));
    const q = Math.min(dpr, 1.5, Math.sqrt(9e6 / (W * hc)));     // the stars are soft dots: 1.5 px per css px is all they show
    const el = layer(name, artBox, `${W}|${H}|${hc}|${q}`, W, hc, q, (g) => {
      for (const s of list) {
        g.globalAlpha = s.a * (1 - s.tw / 2);
        for (let y = s.y - m; y < hc + m; y += P) g.drawImage(s.spr, s.x - s.spr.css / 2, y - s.spr.css / 2, s.spr.css, s.spr.css);
      }
    });
    drive(el, saw(speed, P, 0, 0));
  }
  // the middle and the near stars are single sprites: each keeps its own speed and its slow twinkle, and costs the
  // compositor a few px instead of a screen
  function starSprites(name, list) {
    list.forEach((s, i) => {
      const z = s.spr.css, span = H + 2 * s.m, el = box(`${name}${i}`, artBox);
      if (!s.spr.url) s.spr.url = `url(${s.spr.toDataURL()})`;
      el.style.width = el.style.height = `${z}px`; el.style.left = `${(s.x - z / 2).toFixed(1)}px`;
      el.style.background = `${s.spr.url} 0 0 / 100% 100%`;
      drive(el, saw(s.s, span, s.y, span - s.m - z / 2));
      drive(el, curve(0, endY, Math.min(160, Math.ceil((endY * s.f) / 0.7) + 1), (y) => ({ opacity: (s.a * (1 - s.tw * (0.5 + 0.5 * Math.sin(s.ph + y * s.f)))).toFixed(3) })));
    });
  }
  // the Milky Way: overlapping soft glows along a diagonal with dark dust lanes; band k (one every 3.4 screens)
  function mwBand(k) {
    const r = rng(4242 + k * 31), ang = -0.32 + (r() - 0.5) * 0.18, len = W * 1.5;
    const ext = (len / 2) * Math.abs(Math.sin(ang)) + 0.36 * H;
    return { ext, paint(g) {
      g.translate(0, ext);            // origin: the screen's left edge, on the band's centre line
      const x0 = W / 2 - (Math.cos(ang) * len) / 2, y0 = -(Math.sin(ang) * len) / 2;
      const hs = [safe(gh), 268, 250, safe(mixHue(gh, 330, 0.5))];
      const n = Math.max(6, Math.round(22 * Math.min(1, len / (2.4 * H))));
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1) + (r() - 0.5) * 0.04, x = x0 + Math.cos(ang) * len * t, yy = y0 + Math.sin(ang) * len * t + (r() - 0.5) * H * 0.05;
        blob(g, x, yy, H * (0.16 + r() * 0.16), H * (0.06 + r() * 0.06), rgbOf(0.44 + r() * 0.08, 0.05 + r() * 0.04, hs[(r() * hs.length) | 0]), 0.13 + r() * 0.09, ang);
      }
      g.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 9; i++) {
        const t = 0.08 + (i / 8) * 0.84, x = x0 + Math.cos(ang) * len * t, yy = y0 + Math.sin(ang) * len * t + (r() - 0.5) * H * 0.03;
        blob(g, x, yy, H * (0.1 + r() * 0.1), H * (0.012 + r() * 0.014), [0, 0, 0], 0.35 + r() * 0.25, ang + (r() - 0.5) * 0.25);
      }
    } };
  }
  // ---------- the journey
  // the places on the way: [x, y, rx, ry (of the screen), L, C, hue, alpha]; hue 0 is the tab's, "teal" / "rose" lean
  // the tab's hue that way
  const VOY = [
    [[0.16, 0.5, 0.62, 0.48, 0.38, 0.14, 0, 0.78], [0.86, 0.32, 0.5, 0.42, 0.42, 0.1, "teal", 0.6], [0.56, 0.78, 0.36, 0.28, 0.44, 0.13, "rose", 0.5], [0.4, 0.2, 0.3, 0.2, 0.4, 0.11, 0, 0.42]],
    [[0.82, 0.66, 0.66, 0.5, 0.33, 0.13, 270, 0.78], [0.12, 0.3, 0.46, 0.36, 0.38, 0.13, "rose", 0.58], [0.5, 0.96, 0.6, 0.34, 0.42, 0.09, 236, 0.55], [0.3, 0.62, 0.3, 0.22, 0.36, 0.11, 0, 0.42]],
  ];
  // ---------- the planet
  // where it is after scrolling y: the start is the earlier horizon (78% down, a vast arc). It recedes toward the lower
  // right (its radius shrinks evenly in log scale) and is done by the end of the page, or after 4.5 screens on a long
  // one; then it stays: on a wide window a globe whose upper part shows in the corner, on a narrow one a larger cap
  // that rises above the tab bar
  const planetEnd = () => Math.max(H, Math.min(pace, 4.5 * H));
  function planetAt(y) {
    const R0 = Math.max(1.25 * W, 1.4 * H), x0 = 0.4 * W, t0 = 0.78 * H, narrow = W < 700;
    const R1 = narrow ? 0.85 * W : Math.min(0.4 * H, 0.27 * W);
    const x1 = narrow ? 0.78 * W : W - 0.5 * R1, t1 = H - (narrow ? 0.75 : 0.92) * R1;
    const u = ss(0, 1, y / planetEnd());   // by the page's end, or after 4.5 screens
    const R = R0 * Math.pow(R1 / R0, u);
    return { R, cx: x0 + (x1 - x0) * u, cy: t0 + (t1 - t0) * u + R, u };
  }
  // its night side: the body and the atmosphere glowing along the rim
  const SUN = -2.25;
  function planetBody(g, cx, cy, R) {
    const atm = g.createRadialGradient(cx, cy, R * 0.995, cx, cy, R * 1.1);
    atm.addColorStop(0, ok(0.5, 0.09, 215, 0.5)); atm.addColorStop(0.08, ok(0.46, 0.1, safe(mixHue(gh, 220, 0.5)), 0.36));
    atm.addColorStop(0.3, ok(0.38, 0.1, safe(gh), 0.16)); atm.addColorStop(0.62, ok(0.32, 0.09, safe(gh), 0.05)); atm.addColorStop(1, ok(0.3, 0.08, safe(gh), 0));
    g.fillStyle = atm; g.beginPath(); g.arc(cx, cy, R * 1.1, 0, 7); g.fill();
    const body = g.createRadialGradient(cx, cy - R * 0.5, R * 0.2, cx, cy, R);
    body.addColorStop(0, ok(0.11, 0.025, 260, 1)); body.addColorStop(0.95, ok(0.13, 0.035, 252, 1)); body.addColorStop(1, ok(0.19, 0.06, 225, 1));
    g.fillStyle = body; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  }
  // as you travel, the side toward the hidden sun, up and to the left, turns to twilight (a layer that fades in)
  function planetDusk(g, cx, cy, R) {
    const lx = cx + Math.cos(SUN) * R, ly = cy + Math.sin(SUN) * R;
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
    const tw = g.createRadialGradient(lx, ly, 0, lx, ly, R * 0.95);
    tw.addColorStop(0, ok(0.36, 0.07, 228, 0.5)); tw.addColorStop(0.25, ok(0.26, 0.06, 240, 0.28)); tw.addColorStop(0.6, ok(0.18, 0.05, 250, 0.1)); tw.addColorStop(1, ok(0.15, 0.04, 255, 0));
    g.fillStyle = tw; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  }
  // dawn on the rim (over the stars, and like them it dims behind text): a thin lit crescent, brightest where the sun
  // is about to rise, and the light scattered around that point
  function planetRim(g, cx, cy, R) {
    const lx = cx + Math.cos(SUN) * R, ly = cy + Math.sin(SUN) * R;
    const rim = g.createRadialGradient(lx, ly, 0, lx, ly, R * 1.3);
    rim.addColorStop(0, ok(0.95, 0.04, 85, 0.95)); rim.addColorStop(0.1, ok(0.82, 0.08, 205, 0.7)); rim.addColorStop(0.4, ok(0.66, 0.1, 225, 0.28)); rim.addColorStop(1, ok(0.55, 0.1, 235, 0));
    g.strokeStyle = rim; g.lineWidth = Math.max(1.6, R * 0.007); g.beginPath(); g.arc(cx, cy, R * 1.002, 0, 7); g.stroke();
    blob(g, lx, ly, R * 0.34, R * 0.09, rgbOf(0.84, 0.07, 210), 0.36, SUN + Math.PI / 2);
    blob(g, lx, ly, R * 0.1, R * 0.03, rgbOf(0.97, 0.05, 85), 0.6, SUN + Math.PI / 2);
  }
  const voyage = {
    id: "voyage", fp: true,
    // behind words the stars keep what each line's ink can spare (keepNight; a see-through ink: a ninth), the dawn on
    // the planet's rim a third of that: it lies in .bgx-cut, a second group that adds its light, with its own dimmer
    keep: (ink) => keepNight(ink, 0.11),
    plan() {
      blend("screen", "screen");
      const J = Math.max(1, Math.min(pace, 3.5 * H));            // the journey takes this much scroll
      const wOf = (y) => { const p = Math.min(1, y / J), w0 = 1 - ss(0.1, 0.5, p), w2 = ss(0.52, 0.95, p); return [w0, Math.max(0, 1 - w0 - w2), w2]; };
      // the hour's sky stays underneath the start of the page, and sways a little
      drive(sky, curve(0, J, 40, (y) => ({ opacity: (0.3 + 0.7 * wOf(y)[0]).toFixed(3) })));
      drive(sky, curve(0, endY, Math.min(240, Math.ceil(endY / (0.3 * H)) + 1), (y) => ty(-0.05 * H * Math.sin(y / (1.4 * H)))));
      // the nebula, then the deep field: [ground L, C, hue; the journey's progress while it shows]. Each place is one
      // painting: its ground colour, so the hour's sky gives way gradually, and its glows. It rises past as you travel
      // through it, and is painted with the room that takes.
      [[0.15, 0.05, safe(mixHue(gh, 285, 0.6)), 0.1, 0.95], [0.13, 0.045, 262, 0.52, 1]].forEach(([L, C, Hh, pa, pb], i) => {
        const rise = (p) => (p - (i + 1) * 0.5) * -0.7 * H, mid = rise((pa + pb) / 2);
        const y0 = -rise(pa), hB = Math.ceil(H - rise(pb) + rise(pa)), q = softQ(W, hB), Mx = Math.max(W, H);
        const el = layer(`place${i}`, bg, `${W}|${H}|${gh}|${q}`, W, hB, q, (g) => {
          g.translate(0, -y0);
          const gr = g.createLinearGradient(0, -mid, 0, H - mid);
          gr.addColorStop(0, ok(L, C, Hh, 0.7)); gr.addColorStop(1, ok(L + 0.03, C, wrapH(Hh + 20), 0.7));
          g.fillStyle = gr; g.fillRect(0, y0, W, hB);
          for (const [x, yy, rx, ry, L2, C2, hu, a] of VOY[i]) {
            const H2 = hu === 0 ? safe(gh) : hu === "teal" ? safe(mixHue(gh, 195, 0.7)) : hu === "rose" ? safe(mixHue(gh, 345, 0.65)) : hu;
            blob(g, x * W, yy * H, rx * Mx, ry * Mx, rgbOf(L2, C2, H2), a);
          }
        });
        drive(el, [[0, ty(y0 + rise(0))], [J, ty(y0 + rise(1))]]);
        drive(el, curve(0, J, 40, (y) => ({ opacity: wOf(y)[i + 1].toFixed(3) })));
      });
      // the Milky Way: far away, so it drifts slowly; a band every 3.4 screens
      for (let k = 0; k < 40; k++) {
        const b = mwBand(k), c0 = k * 3.4 * H + 0.32 * H;
        if (c0 - b.ext - 0.14 * capY > H) break;                  // the page never reaches this band
        const h2 = Math.ceil(2 * b.ext), q = softQ(W, h2);
        drive(layer(`mw${k}`, bg, `${W}|${H}|${gh}|${q}`, W, h2, q, b.paint), [[0, ty(c0 - b.ext)], [endY, ty(c0 - b.ext - 0.14 * endY)]]);
      }
      // where the journey starts: the planet's night side, its atmosphere glowing along the horizon. It does not sink
      // away: as you travel it recedes toward the lower right and stays there, a globe with dawn breaking along its far
      // rim. One painting of its upper half, scaled and moved.
      const Rr = Math.round(Math.min(planetAt(0).R / 2, 1100)), ys = curve(0, planetEnd(), 48, (y) => planetAt(y));
      const pose = (ox, oy, r0) => ys.map(([y, p]) => [y, { transform: `translate(${(p.cx - (ox * p.R) / r0).toFixed(2)}px, ${(p.cy - (oy * p.R) / r0).toFixed(2)}px) scale(${(p.R / r0).toFixed(5)})` }]);
      const lit = ys.map(([y, p]) => [y, { opacity: ss(0.02, 0.6, p.u).toFixed(3) }]);
      const globe = box("planet", bg), bw = Math.ceil(2.2 * Rr), bh = Math.ceil(1.1 * Rr);
      globe.style.width = `${bw}px`; globe.style.height = `${bh}px`;
      drive(globe, pose(1.1 * Rr, 1.1 * Rr, Rr));
      layer("body", globe, `${Rr}|${gh}`, bw, bh, 1, (g) => planetBody(g, 1.1 * Rr, 1.1 * Rr, Rr));
      drive(layer("dusk", globe, `${Rr}`, bw, bh, 0.5, (g) => planetDusk(g, 1.1 * Rr, 1.1 * Rr, Rr)), lit);
      // the light, added to all that: stars at three depths (on a huge window the middle ones share a sheet too); the
      // planet's shade, which takes out the stars behind it; over it the dawn on its rim; and the dimmer
      const st = starField();
      starSheet("far", st.far, 0.035);
      if (st.mid.length > 120) starSheet("mid", st.mid, 0.085); else starSprites("mid", st.mid);
      starSprites("near", st.near);
      const Rs = 512;
      drive(layer("shade", artBox, "1", Math.ceil(2.2 * Rs), Math.ceil(1.1 * Rs), 1, (g) => { g.fillStyle = "#000"; g.beginPath(); g.arc(1.1 * Rs, 1.1 * Rs, Rs, 0, 7); g.fill(); }), pose(1.1 * Rs, 1.1 * Rs, Rs));
      const rim = layer("rim", cutBox, `${Rr}`, Math.ceil(1.8 * Rr), Math.ceil(1.08 * Rr), 1, (g) => planetRim(g, 1.08 * Rr, 1.08 * Rr, Rr));
      drive(rim, pose(1.08 * Rr, 1.08 * Rr, Rr)); drive(rim, lit);
      dimmer(this.keep, "#000", artBox, "dimA");
      dimmer((ink) => this.keep(ink) / 3, "#000", cutBox, "dimR");
    },
  };

  // ==================================================================== LIGHT · painted-paper collage
  // ---------- watercolour washes
  // an outline broken up the way a wet edge spreads: each step puts a randomly pushed point between every two
  function wcDeform(pts, depth, r) {
    for (let d = 0; d < depth; d++) {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        out.push(a);
        const len = Math.hypot(b.x - a.x, b.y - a.y), v = (a.v + b.v) / 2, ang = r() * 6.2832, m = gauss(r) * len * v * 0.5;
        out.push({ x: (a.x + b.x) / 2 + Math.cos(ang) * m, y: (a.y + b.y) / 2 + Math.sin(ang) * m, v: v * (0.72 + r() * 0.5) });
      }
      pts = out;
    }
    return pts;
  }
  function ellipsePts(cx, cy, rx, ry, rot, n, v, r) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
      out.push({ x: cx + x * Math.cos(rot) - y * Math.sin(rot), y: cy + x * Math.sin(rot) + y * Math.cos(rot), v: v * (0.7 + r() * 0.6) });
    }
    return out;
  }
  // a wash: many thin, slightly different layers of one shape, so its edge pools darker, as pigment does. d0: how often
  // the base shape's edge is broken up; d1: how much each layer then strays from it (each step doubles the points).
  // With d1 = 0 every layer has the same shape, so one fill and one stroke carry their summed density.
  function wash(g, base, col, r, layers, alpha, d0, d1) {
    const b0 = wcDeform(base, d0, r), n = Math.round(layers * 1.7), a = alpha * 0.62;
    g.fillStyle = rgba(col, 1); g.strokeStyle = rgba(col.map((v) => v * 0.86), 1); g.lineWidth = 0.9;
    if (!d1) {
      g.beginPath(); g.moveTo(b0[0].x, b0[0].y); for (const p of b0) g.lineTo(p.x, p.y); g.closePath();
      g.globalAlpha = 1 - (1 - a) ** n; g.fill(); g.globalAlpha = 1 - (1 - a * 1.2) ** Math.ceil(n / 4); g.stroke();
      g.globalAlpha = 1; return;
    }
    for (let i = 0; i < n; i++) {
      const s = wcDeform(b0, d1, r);
      g.globalAlpha = a; g.beginPath(); g.moveTo(s[0].x, s[0].y); for (const p of s) g.lineTo(p.x, p.y); g.closePath(); g.fill();
      if (i % 4 === 0) { g.globalAlpha = a * 1.2; g.stroke(); }          // the pooled, darker rim where the wash dried
    }
    g.globalAlpha = 1;
  }
  // ---------- cut pieces
  const PAPER_WHITE = [0.988, 0.012, 88];
  function leafPts(x, y, a, len, wid, tipBend, n = 22) {   // a leaf's outline: one side base -> tip, then back
    const c = Math.cos(a), s = Math.sin(a), out = [];
    const sides = [[[0, 0], [len * 0.22, -wid * 1.02], [len * 0.7, -wid * 0.8 + tipBend * len], [len, tipBend * len]],
      [[len, tipBend * len], [len * 0.7, wid * 0.8 + tipBend * len], [len * 0.22, wid * 1.02], [0, 0]]];
    for (const [p0, p1, p2, p3] of sides) {
      for (let i = 0; i < n; i++) {
        const t = i / n, m = 1 - t;
        const u = m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0];
        const v = m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1];
        out.push([x + c * u - s * v, y + s * u + c * v]);
      }
    }
    return out;
  }
  function ovalPts(cx, cy, rx, ry, rot, n = 28, tip = 0) {  // tip > 0 draws out a point at +x
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, k = 1 + tip * Math.max(0, Math.cos(a)) ** 3, x = Math.cos(a) * rx * k, y = Math.sin(a) * ry;
      out.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
    }
    return out;
  }
  const trace = (g, pts) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
  // the rim: the outline pushed out along its normals by an uneven 1-2.6 px, where the paper's white core shows
  function rimPts(pts, r) {
    const n = pts.length; let area = 0;
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
    const sg = area > 0 ? 1 : -1, ph = [r() * 6.28, r() * 6.28, r() * 6.28];
    return pts.map((pt, i) => {
      const p = pts[(i - 1 + n) % n], q = pts[(i + 1) % n], nx = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nx, ny) || 1;
      const u = (i / n) * 6.2832, w = 1.7 + 0.55 * Math.sin(3 * u + ph[0]) + 0.35 * Math.sin(7 * u + ph[1]) + 0.2 * Math.sin(13 * u + ph[2]);
      return [pt[0] + (sg * nx * w) / l, pt[1] + (sg * ny * w) / l];
    });
  }
  // one cut piece: the rim and its shadow first, then the painted paper inside the crisp cut
  //   col: [L, C, H] of the wash; sh: [blur, drop, strength] of the shadow; dh: hue step of the bleed
  let reach = null, measuring = false;   // while a tile is laid out: [left, right] of everything cut so far (css px)
  const NO_PAINT = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} };
  function cutPiece(g, pts, col, r, sh, dh = r() < 0.5 ? -24 : 24) {
    const rim = rimPts(pts, r);
    // the paint has its own random stream, so how finely it is painted never moves the layout
    const wr = rng((r() * 4294967296) | 0);
    if (reach) {                       // the shadow's blur fades out within 1.5 x its blur (sigma = blur / 2)
      const e = 1.5 * sh[0] + 1;
      for (const [x] of rim) { reach[0] = Math.min(reach[0], x - e); reach[1] = Math.max(reach[1], x + e + sh[1] * 0.4); }
    }
    if (measuring) return;
    g.save();
    g.shadowColor = `rgba(40,58,80,${sh[2]})`; g.shadowBlur = sh[0] * dpr; g.shadowOffsetY = sh[1] * dpr; g.shadowOffsetX = sh[1] * 0.4 * dpr;
    g.fillStyle = ok(...PAPER_WHITE); trace(g, rim); g.fill();
    g.restore();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, R0 = Math.max(rx, ry);
    // the washes' edges are broken up down to about 3 px (finer detail does not show in a piece this size)
    const depth = (ex, ey) => { const D = Math.round(Math.log2((6.2832 * Math.sqrt((ex * ex + ey * ey) / 2)) / 27));
      return [Math.max(2, Math.min(3, D)), Math.max(0, Math.min(3, D - 3))]; };
    g.save(); trace(g, pts); g.clip();
    // a graded wash: deeper at one end, thinning toward the other (and leaning to a neighbouring colour there)
    const a = wr() * 6.2832, gx = Math.cos(a) * R0, gy = Math.sin(a) * R0;
    const gr = g.createLinearGradient(cx - gx, cy - gy, cx + gx, cy + gy);
    gr.addColorStop(0, ok(col[0], col[1], col[2])); gr.addColorStop(0.55, ok(col[0] + 0.04, col[1] * 0.75, col[2] + dh * 0.3));
    gr.addColorStop(1, ok(Math.min(0.975, col[0] + 0.08), col[1] * 0.5, col[2] + dh * 0.6));
    g.fillStyle = gr; g.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    // a bloom near the deep end, where the paint pooled as it dried
    const [bx, by] = [rx * 0.72 + 2, ry * 0.72 + 2];
    wash(g, ellipsePts(cx - gx * 0.3, cy - gy * 0.3, bx, by, 0, 9, 0.16, wr), rgbOf(col[0] - 0.03, col[1] * 1.1, col[2]), wr, 7, 0.07, ...depth(bx, by));
    // a bleed of the neighbouring colour from the far end
    wash(g, ellipsePts(cx + gx * 0.62, cy + gy * 0.62, R0 * 0.42, R0 * 0.36, wr() * 3, 8, 0.18, wr), rgbOf(col[0], col[1] * 1.05, col[2] + dh), wr, 6, 0.055, ...depth(R0 * 0.42, R0 * 0.36));
    g.restore();
  }
  // ---------- a stretch of vine: a stem, leaves along it (some cut in two tones), one flower, a bud on some
  function collageArt(g, seed, U, T, depth, m, ml) {
    const r = rng(seed * 83 + 13);
    const A = U * 0.05, x0 = ml + U * 0.07, xs = (v) => x0 + A * Math.sin((6.2832 * v) / T + 0.6) + A * 0.3 * Math.sin((12.566 * v) / T);
    const dxs = (v) => ((A * 6.2832) / T) * Math.cos((6.2832 * v) / T + 0.6) + ((A * 0.3 * 12.566) / T) * Math.cos((12.566 * v) / T);
    const Y = (v) => m + v;                                   // tile space v in [-m, T + m]
    const k = depth ? 1 : 0.86, lift = depth ? 0 : 0.04, fade = depth ? 1 : 0.7;   // the far layer: smaller, paler
    const sh = depth ? [8, 3.6, 0.2] : [5, 2.2, 0.13];
    const tone = ([L, C, H]) => [L + lift, C * fade, H];
    const greens = [[0.8, 0.085, 150], [0.82, 0.08, 170], [0.83, 0.08, 134]].map(tone);
    // the stem: one long strip of painted paper; its tapered ends slip under and over the next tile's
    const ext = Math.min(0.1 * T, 0.8 * m), sw = depth ? 7 : 5.5, left = [], right = [];
    for (let v = -ext; v <= T + ext + 0.1; v += 8) {
      const taper = Math.min(1, (v + ext) / ext, (T + ext - v) / ext), half = (sw / 2) * (0.3 + 0.7 * taper) * (1 + 0.12 * Math.sin(v / 37 + seed));
      const d = dxs(v), l = Math.hypot(1, d), nx = 1 / l, ny = -d / l;
      left.push([xs(v) - nx * half, Y(v) - ny * half]); right.push([xs(v) + nx * half, Y(v) + ny * half]);
    }
    cutPiece(g, [...left, ...right.reverse()], greens[0], r, [sh[0] * 0.7, sh[1] * 0.7, sh[2]]);
    const n = 4 + ((r() * 2) | 0), fl = (r() * n) | 0, bud = r() < 0.55 ? (fl + 2) % n : -1;
    for (let i = 0; i < n; i++) {
      if (i === fl || i === bud) continue;
      const v = (T * (i + 0.35 + r() * 0.3)) / n, px = xs(v), py = Y(v), side = i % 2 ? 1 : -1;
      const L = U * (0.15 + r() * 0.07) * k, a = -Math.PI / 2 + side * (0.75 + r() * 0.5), tb = (r() - 0.5) * 0.1;
      const pts = leafPts(px, py, a, L, L * 0.36, tb);
      cutPiece(g, pts, greens[i % 3], r, sh);
      if (r() < 0.45) {                     // a half leaf of another green laid over one side of the midrib
        const half = pts.slice(0, 23), [gl, gc, gh2] = greens[(i + 1) % 3];
        cutPiece(g, half, [gl - 0.03, gc * 1.1, gh2], r, [3, 1.2, 0.12]);
      }
      g.strokeStyle = "rgba(255,255,255,0.62)"; g.lineWidth = 1;   // the vein: a fine cut
      g.beginPath(); g.moveTo(px + Math.cos(a) * L * 0.12, py + Math.sin(a) * L * 0.12); g.lineTo(px + Math.cos(a) * L * 0.84, py + Math.sin(a) * L * 0.84); g.stroke();
    }
    const hue = [350, 300, 230, 20][(seed + depth) % 4];
    if (bud >= 0) {                         // a closed bud in two sepals
      const v = (T * (bud + 0.5)) / n, px = xs(v), py = Y(v), side = bud % 2 ? 1 : -1, a = -Math.PI / 2 + side * 0.5, L = U * 0.07 * k;
      const bx = px + Math.cos(a) * L * 0.9, by = py + Math.sin(a) * L * 0.9;
      cutPiece(g, ovalPts(bx, by, L * 0.62, L * 0.36, a, 26, 0.55), tone([0.82, 0.1, hue]), r, sh);
      for (const s2 of [-1, 1]) cutPiece(g, leafPts(px + Math.cos(a) * L * 0.3, py + Math.sin(a) * L * 0.3, a + s2 * 0.42, L * 0.85, L * 0.2, 0), greens[1], r, [3, 1.4, 0.14]);
    }
    {
      const v = (T * (fl + 0.5)) / n, px = xs(v) + U * 0.05, py = Y(v), pr = U * (0.065 + r() * 0.02) * k, rot = r() * 6;
      for (let i = 0; i < 6; i++) {
        const a = rot + (i / 6) * 6.2832;
        cutPiece(g, ovalPts(px + Math.cos(a) * pr * 0.62, py + Math.sin(a) * pr * 0.62, pr * 0.64, pr * 0.43, a, 28, 0.1), tone([0.83, 0.095, hue + (i % 2) * 10]), r, [sh[0] * 0.8, sh[1] * 0.7, sh[2]], 18);
      }
      cutPiece(g, ovalPts(px, py, pr * 0.34, pr * 0.32, rot, 24), tone([0.87, 0.11, 92]), r, [4, 1.6, 0.16], -20);
    }
  }
  // ---------- cherry blossom (the Sakura style; the sidebar's window paints with these too)
  // a cherry petal: rounded, with a notch at its tip
  function notchPts(cx, cy, L, Wd, ang, n = 7) {
    const c = Math.cos(ang), s = Math.sin(ang), out = [];
    const at = (sg, t) => {              // one side of the petal: a cubic from its base to the tip's shoulder
      const m = 1 - t, u = 3 * m * m * t * L * 0.3 + 3 * m * t * t * L * 0.86 + t * t * t * L, v = sg * Wd * (3 * m * m * t * 0.78 + 3 * m * t * t * 0.82 + t * t * t * 0.24);
      return [cx + c * u - s * v, cy + s * u + c * v];
    };
    for (let i = 0; i <= n; i++) out.push(at(-1, i / n));
    out.push([cx + c * L * 0.85, cy + s * L * 0.85]);
    for (let i = n; i >= 0; i--) out.push(at(1, i / n));
    return out;
  }
  const PINKS = [350, 358, 342, 4, 336];
  // five notched petals, a deeper heart, a few stamens. o.pale: pressed and faded (the far layer); o.deep: a deeper
  // pink; o.white; o.rot; o.sh: its shadow
  function blossom(x, cx, cy, fr, hue, r, o = {}) {
    const pale = o.pale || 0, deep = o.deep || 0, sh = o.sh || [3, 1.2, 0.14], rot = o.rot ?? r() * 6.2832;
    const L = o.white ? 0.975 : 0.935 + pale * 0.02 - deep * 0.045, C = o.white ? 0.012 : (0.045 + deep * 0.04) * (1 - pale * 0.45);
    for (let i = 0; i < 5; i++) { const q = rot + (i / 5) * 6.2832; cutPiece(x, notchPts(cx + Math.cos(q) * fr * 0.08, cy + Math.sin(q) * fr * 0.08, fr, fr * 0.56, q), [L - (i % 2) * 0.012, C, hue + (i % 2) * 6], r, sh, 14); }
    if (measuring) return;
    x.save(); x.fillStyle = ok(0.76 + pale * 0.1, 0.12 * (1 - pale * 0.5), 2, 0.8); x.beginPath();
    for (let i = 0; i < 10; i++) { const q = rot + (i / 10) * 6.2832 + 0.314, k = i % 2 ? 0.11 : 0.34; x.lineTo(cx + Math.cos(q) * fr * k, cy + Math.sin(q) * fr * k); }
    x.closePath(); x.fill();
    if (fr >= 5) { x.fillStyle = ok(0.9, 0.12 * (1 - pale * 0.4), 95, 0.95); for (let i = 0; i < 5; i++) { const q = rot + (i / 5) * 6.2832 + 0.314; x.beginPath(); x.arc(cx + Math.cos(q) * fr * 0.4, cy + Math.sin(q) * fr * 0.4, Math.max(0.55, fr * 0.06), 0, 7); x.fill(); } }
    x.restore();
  }
  function doubleBlossom(x, cx, cy, fr, hue, r, o = {}) {   // yae: a second, smaller ring of petals over the first
    const pale = o.pale || 0, sh = o.sh || [3, 1.2, 0.14], rot = o.rot ?? r() * 6.2832;
    for (let i = 0; i < 6; i++) { const q = rot + (i / 6) * 6.2832; cutPiece(x, notchPts(cx + Math.cos(q) * fr * 0.1, cy + Math.sin(q) * fr * 0.1, fr * 0.96, fr * 0.5, q), [0.895 + pale * 0.03 - (i % 2) * 0.012, 0.08 * (1 - pale * 0.45), hue + (i % 2) * 6], r, sh, 14); }
    for (let i = 0; i < 5; i++) { const q = rot + 0.5 + (i / 5) * 6.2832; cutPiece(x, notchPts(cx + Math.cos(q) * fr * 0.04, cy + Math.sin(q) * fr * 0.04, fr * 0.6, fr * 0.36, q, 5), [0.94 + pale * 0.02, 0.048 * (1 - pale * 0.45), hue + 4], r, [sh[0] * 0.6, sh[1] * 0.6, sh[2] * 0.8], 14); }
    if (measuring) return;
    x.save(); x.fillStyle = ok(0.8 + pale * 0.08, 0.11 * (1 - pale * 0.5), 5, 0.85); x.beginPath(); x.arc(cx, cy, Math.max(0.8, fr * 0.12), 0, 7); x.fill(); x.restore();
  }
  function halfOpen(x, cx, cy, fr, hue, r, o = {}) {        // seen from the side, half open: three petals in a calyx
    const ang = o.ang ?? -Math.PI / 2, pale = o.pale || 0, deep = o.deep || 0, sh = o.sh || [3, 1.2, 0.14];
    const bx = cx - Math.cos(ang) * fr * 0.55, by = cy - Math.sin(ang) * fr * 0.55;
    for (const d of [0, -0.5, 0.5]) cutPiece(x, notchPts(bx, by, fr * (d ? 1.2 : 1.3), fr * 0.48, ang + d), [(d ? 0.925 : 0.95) + pale * 0.02 - deep * 0.035, (d ? 0.055 : 0.04) * (1 + deep * 0.6) * (1 - pale * 0.45), hue + (d ? 0 : 6)], r, sh, 14);
    for (const d of [-0.5, 0.5]) cutPiece(x, leafPts(bx, by, ang + d, fr * 0.55, fr * 0.16, 0, 6), [0.77 + pale * 0.08, 0.075 * (1 - pale * 0.4), 28], r, [sh[0] * 0.7, sh[1] * 0.7, sh[2]]);
  }
  function cherryBud(x, bx, by, ang, s, hue, r, o = {}) {   // a round bud in a small red-brown calyx
    const c = Math.cos(ang), sn = Math.sin(ang), pale = o.pale || 0, sh = o.sh || [2.5, 1, 0.13];
    cutPiece(x, ovalPts(bx + c * s * 0.5, by + sn * s * 0.5, s * 0.44, s * 0.36, ang, 20, 0.3), [0.86 + pale * 0.05, 0.085 * (1 - pale * 0.4), hue], r, sh, 14);
    for (const d of [-0.5, 0.5]) cutPiece(x, leafPts(bx, by, ang + d, s * 0.42, s * 0.13, 0, 6), [0.77 + pale * 0.08, 0.075 * (1 - pale * 0.4), 28], r, sh);
  }
  function loosePetal(x, cx, cy, s, rot, hue, r, pale = 0) {
    cutPiece(x, notchPts(cx - Math.cos(rot) * s * 0.5, cy - Math.sin(rot) * s * 0.5, s * 1.25, s * 0.66, rot, 6), [0.94 + pale * 0.015, 0.045 * (1 - pale * 0.4), hue], r, [2.5, 1, 0.11], 14);
  }
  // one blossom of a branch's cherry, kind: 0 somei (pale pink, five petals), 1 yae (double, deeper), 2 white,
  // 3 open and half-open together. i: its place in the cluster (the first is the largest)
  function cherry(x, cx, cy, fr, hue, r, o, kind, i, k) {
    if (kind === 1) doubleBlossom(x, cx, cy, fr * 1.05, hue, r, o);
    else if (kind === 3 && i) halfOpen(x, cx, cy, fr * 0.95, hue, r, { deep: 1, ...o });
    else blossom(x, cx, cy, fr, hue, r, { deep: kind === 2 ? 0 : (k + i) % 3 === 1 ? 1 : 0, white: kind === 2, ...o });
  }
  // a stretch of cherry branch in place of the vine: twigs that end in clusters of blossom, buds, a few young leaves,
  // petals on the air
  function sakuraArt(g, seed, U, T, depth, m, ml) {
    const r = rng(seed * 83 + 13), kind = [0, 1, 1, 2, 3, 0][(seed - 1) % 6], pink = (k) => PINKS[((k % 5) + 5) % 5];
    const A = U * 0.05, x0 = ml + U * 0.07, xs = (v) => x0 + A * Math.sin((6.2832 * v) / T + 0.6) + A * 0.3 * Math.sin((12.566 * v) / T);
    const dxs = (v) => ((A * 6.2832) / T) * Math.cos((6.2832 * v) / T + 0.6) + ((A * 0.3 * 12.566) / T) * Math.cos((12.566 * v) / T);
    const Y = (v) => m + v, k = depth ? 1 : 0.86, lift = depth ? 0 : 0.035, fd = depth ? 1 : 0.72;
    const sh = depth ? [7, 3.2, 0.19] : [5, 2.2, 0.13];
    const ext = Math.min(0.1 * T, 0.8 * m), sw = depth ? 10 : 8, left = [], right = [];
    for (let v = -ext; v <= T + ext + 0.1; v += 8) {
      const taper = Math.min(1, (v + ext) / ext, (T + ext - v) / ext), half = (sw / 2) * (0.3 + 0.7 * taper) * (1 + 0.16 * Math.sin(v / 29 + seed));
      const d = dxs(v), l = Math.hypot(1, d), nx = 1 / l, ny = -d / l;
      left.push([xs(v) - nx * half, Y(v) - ny * half]); right.push([xs(v) + nx * half, Y(v) + ny * half]);
    }
    const n = 4 + ((r() * 2) | 0), nodes = [];
    for (let i = 0; i < n; i++) {
      const v = (T * (i + 0.3 + r() * 0.4)) / n, side = i % 2 ? 1 : -1, a = -Math.PI / 2 + side * (0.8 + r() * 0.45), L = U * (0.1 + r() * 0.08) * k;
      nodes.push({ px: xs(v), py: Y(v), a, L, side, ex: xs(v) + Math.cos(a) * L, ey: Y(v) + Math.sin(a) * L });
    }
    for (const q of nodes) {                    // the twigs lie under the branch: strips that bow a little and taper
      const w0 = depth ? 3.2 : 2.6, bow = q.L * 0.09 * q.side, mx = (q.px + q.ex) / 2 + Math.sin(q.a) * bow, my = (q.py + q.ey) / 2 - Math.cos(q.a) * bow, one = [], two = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, u = 1 - t, bx = u * u * q.px + 2 * u * t * mx + t * t * q.ex, by = u * u * q.py + 2 * u * t * my + t * t * q.ey, w = w0 * (1 - 0.62 * t);
        one.push([bx - Math.sin(q.a) * w, by + Math.cos(q.a) * w]); two.push([bx + Math.sin(q.a) * w, by - Math.cos(q.a) * w]);
      }
      cutPiece(g, [...one, ...two.reverse()], [0.77 + lift, 0.045 * fd, 36], r, [sh[0] * 0.6, sh[1] * 0.6, sh[2]]);
    }
    cutPiece(g, [...left, ...right.reverse()], [0.74 + lift, 0.045 * fd, 40], r, [sh[0] * 0.7, sh[1] * 0.7, sh[2]]);
    const opt = { sh: [sh[0] * 0.7, sh[1] * 0.6, sh[2]], pale: depth ? 0 : 0.5 };
    nodes.forEach((q, i) => {
      const fr = U * (0.04 + r() * 0.012) * k;
      if (r() < 0.55) cutPiece(g, leafPts(q.px, q.py, q.a + q.side * 1.25, U * 0.078 * k, U * 0.023 * k, 0.04 * q.side), [0.8 + lift, 0.075 * fd, 112 + r() * 26], r, sh);
      const q0 = r() * 6.2832, cnt = 2 + (r() < 0.55 ? 1 : 0);    // the cluster at the twig's end
      for (let j = cnt - 1; j >= 0; j--) {
        const qq = q0 + j * 2.2, d = j ? fr * 1.25 : 0;
        cherry(g, q.ex + Math.cos(qq) * d, q.ey + Math.sin(qq) * d, fr * (j ? 0.82 : 1), pink(seed + i + j), r, { ...opt, ang: qq }, kind, j, i);
      }
      cherryBud(g, q.ex + Math.cos(q0 + 4.1) * fr * 1.2, q.ey + Math.sin(q0 + 4.1) * fr * 1.2, q0 + 4.1, fr * 0.9, pink(seed + i + 1), r, opt);
      if (i % 2 === 0) cherryBud(g, (q.px + q.ex) / 2, (q.py + q.ey) / 2, q.a - q.side * 0.9, fr * 0.8, pink(seed + i + 2), r, opt);
    });
    for (let i = 0; i < 4; i++) {               // petals on the air
      const v = r() * T;
      loosePetal(g, xs(v) + (r() - 0.25) * U * 0.2, Y(v), U * 0.017 * k, r() * 6.2832, pink(i), r, depth ? 0 : 0.5);
    }
  }
  // a tile: laid out once without paint to find how far its art reaches, then painted on a canvas cropped to that (most
  // of the room left for leaves is empty), in whole device px so that a frame copies it 1:1; plus a mirrored copy for
  // the right-hand side
  function collageTile(seed, U, T, depth, art) {
    const m = U * 0.24, ml = U * 0.22, w = U * 0.5 + ml, h = T + 2 * m;   // ml: room for leaves that lean out
    reach = [Infinity, -Infinity]; measuring = true;
    art(NO_PAINT, seed, U, T, depth, m, ml);
    measuring = false;
    const cx0 = Math.max(0, Math.floor(reach[0] * dpr)), cx1 = Math.min(Math.ceil(w * dpr), Math.ceil(reach[1] * dpr));
    reach = null;
    const a = document.createElement("canvas"); a.width = cx1 - cx0; a.height = Math.ceil(h * dpr);
    const g = a.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, -cx0, 0);
    art(g, seed, U, T, depth, m, ml);
    const b = document.createElement("canvas"); b.width = a.width; b.height = a.height;
    const gb = b.getContext("2d"); gb.setTransform(-1, 0, 0, 1, b.width, 0); gb.drawImage(a, 0, 0);
    a.flip = b; a.m = m; a.ml = ml - cx0 / dpr; a.cw = a.width / dpr; a.ch = a.height / dpr; a.T = T;
    for (const c of [a, b]) {
      if (ADD) {                           // its shape in black: what the piece leaves of the sheet under it
        const k = c.cut = document.createElement("canvas"); k.width = c.width; k.height = c.height;
        const gk = k.getContext("2d"); gk.drawImage(c, 0, 0); gk.globalCompositeOperation = "source-in"; gk.fillRect(0, 0, k.width, k.height);
      }
      for (const e of [c, c.cut]) if (e) { e.className = "bgx-l"; e.style.width = `${a.cw}px`; e.style.height = `${a.ch}px`; }
    }
    return a;
  }
  // the art's scale: half the long side, but on a narrow screen at most 3/4 of its width (so it stays near the edges)
  const unit = () => Math.min(760, Math.max(300, Math.min(Math.max(W, H) * 0.5, W * 0.75)));
  // the paper's mottling: soft noise, the same in every direction (no streaks, no specks), as a tile that repeats
  // without a seam; a few percent of dark where the noise is high
  let mottleTile = null;
  function mottle() {
    if (mottleTile) return mottleTile;
    const n = 256, c = document.createElement("canvas"); c.width = c.height = n;
    const g = c.getContext("2d"), img = g.createImageData(n, n), r = rng(4), sm = (t) => t * t * (3 - 2 * t);
    const oct = [[13, 8], [27, 4], [53, 2], [107, 1]].map(([cells, amp]) => ({ cells, amp: amp / 15, v: Float32Array.from({ length: cells * cells }, r) }));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let s = 0;
      for (const o of oct) {
        const fx = (x / n) * o.cells, fy = (y / n) * o.cells, x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) % o.cells, y1 = (y0 + 1) % o.cells, tx = sm(fx - x0), t2 = sm(fy - y0);
        s += o.amp * ((o.v[y0 * o.cells + x0] * (1 - tx) + o.v[y0 * o.cells + x1] * tx) * (1 - t2) + (o.v[y1 * o.cells + x0] * (1 - tx) + o.v[y1 * o.cells + x1] * tx) * t2);
      }
      img.data[(y * n + x) * 4 + 3] = 255 * Math.min(1, Math.max(0, 1.4 * s - 0.44));
    }
    g.putImageData(img, 0, 0);
    return (mottleTile = c);
  }
  const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn, 0));   // once the next frame is on screen
  let vines = null, job = 0;                 // the painted tiles in use; the painting under way
  const STRETCHES = 3;                       // painted stretches per depth: with three, none is needed in two places at once
  const drop = (v) => { for (const s of v.back.concat(v.front)) for (const c of [s, s.flip, s.cut, s.flip.cut]) if (c) { c.remove(); c.width = c.height = 0; } };
  const collage = {
    id: "collage", fp: false,
    // behind words the paper keeps what each line's ink can spare (keepDay; a see-through ink: 6%)
    keep: (ink) => keepDay(ink, isSakura() ? PAPER.sakura : PAPER.garden),
    build() {
      const U = unit(), sk = isSakura(), v = vines, n = STRETCHES;
      // a stretch comes round again n stretches further down; by then it must have left the screen
      const fits = (s) => (n - 1) * s.T >= H + 2 * s.m;
      // a small change of height (a phone's toolbar sliding away) keeps the art: it only sets the vines' spacing
      if (v && v.sk === sk && v.U === U && v.dpr === dpr && Math.abs(H - v.H) <= 0.25 * v.H && v.back.concat(v.front).every(fits)) return;
      if (v && v.sk !== sk) { drop(v); vines = null; }    // the other style's plants leave at once, with its paper
      // painting a tile takes a few dozen ms, so they are painted one at a time once the page is on screen (the page
      // never waits for them); until they are all done, the vines already there stay
      const me = ++job, set = { U, dpr, H, sk, front: [], back: [] }, art = sk ? sakuraArt : collageArt;
      const T = (nominal, u) => Math.max(nominal, (1.25 * H + 0.48 * u) / (n - 1));   // (room for the window to grow a quarter)
      const Tf = T(0.9 * H, U), Tb = T(1.1 * H, U * 0.85);
      const todo = [[3, U, Tf, 1], [4, U, Tf, 1], [1, U * 0.85, Tb, 0], [2, U * 0.85, Tb, 0], [5, U, Tf, 1], [sk ? 6 : 7, U * 0.85, Tb, 0]];
      const step = () => {
        if (me !== job) return;              // a newer size or style took over
        const [seed, u, t, depth] = todo.shift();
        (depth ? set.front : set.back).push(collageTile(seed, u, t, depth, art));
        if (todo.length) return afterPaint(step);
        const fresh = !vines;
        if (vines) drop(vines);
        vines = set; plan();
        if (fresh && scene === collage && !still.matches && artBox.animate) for (const e of [cutBox, artBox]) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });   // they arrive softly
      };
      afterPaint(step);
    },
    plan() {
      const sk = isSakura(), fade = () => { if (ADD) dimmer(this.keep, "#fff", cutBox, "dimC"); dimmer(this.keep, ADD ? "#000" : "#fff", artBox, "dimA"); };
      blend(ADD ? "multiply" : "", ADD ? "plus-lighter" : "multiply");
      sky.style.opacity = "1"; sky.style.transform = "none";
      // the sheet of watercolour paper: warm (sakura: rosy) paper over the hour's sky, big faint washes on it (one
      // every screen and a half, left and right in turn) and the paper's own mottling. Far behind, so it barely moves.
      const hw = Math.ceil(H + 0.08 * capY), q = softQ(W, hw);
      const sheet = layer("paper", bg, `${W}|${H}|${hw}|${q}|${sk}`, W, hw, q, (g) => {
        g.fillStyle = sk ? ok(0.985, 0.014, 15, 0.64) : ok(0.985, 0.012, 85, 0.6); g.fillRect(0, 0, W, hw);
        for (let k = -1; k * 1.5 * H + 0.2 * H < hw + H; k++) {
          const r = rng(k * 7 + 3), left = (k & 1) === 0, hu = (sk ? [350, 232, 8, 335] : [160, 230, 345, 290])[((k % 4) + 4) % 4];
          blob(g, (left ? 0.08 : 0.92) * W, k * 1.5 * H + 0.2 * H, 0.5 * Math.max(W, H), 0.42 * H, rgbOf(0.93, 0.045, hu), 0.55 + r() * 0.2, (r() - 0.5) * 0.6);
        }
        const t = mottle(), z = 480 / t.width;
        g.scale(z, z); g.globalAlpha = 0.021; g.fillStyle = g.createPattern(t, "repeat"); g.fillRect(0, 0, W / z, hw / z);
      });
      drive(sheet, [[0, ty(0)], [endY, ty(-0.08 * endY)]]);
      if (!vines || vines.sk !== sk) return fade();
      // the vines: every painted stretch is one layer (and its mirror image at the right, one stretch on). It slides up
      // at its depth's speed and, once off the top, comes round again below the screen
      const snap = (v) => Math.round(v * dpr) / dpr;
      [[vines.back, 0.16, 0, 0.035 * W], [vines.front, 0.34, 0.3 * H, -0.01 * W]].forEach(([set, speed, off, inset]) => {
        const n = set.length, T = set[0].T, lap = n * T;
        set.forEach((s, j) => [true, false].forEach((left) => {
          const c = left ? s : s.flip, x = `${snap(left ? sideL + inset - s.ml : W - inset + s.ml - s.cw)}px`;
          const path = saw(speed, lap, (left ? j : j - 1) * T + off - s.m + s.ch, lap - s.ch);
          for (const [e, to] of [[c.cut, cutBox], [c, artBox]]) if (e) { place(to, e); crisp.push(e); e.style.left = x; drive(e, path); }
        }));
      });
      fade();
    },
  };

  // ---------- setup
  let queued = false, rz = 0, pz = 0;
  function frame() {
    queued = false;
    if (!TL && anims.length) {       // no scroll timelines: set the animations to where the page is
      const t = (1000 * Math.min(endY, Math.max(0, window.scrollY))) / endY;
      for (const o of anims) o.a.currentTime = t;
    }
    if (art.onFrame) art.onFrame();   // the sidebar's window follows the same frame
  }
  const queue = () => { if (scene && !queued) { queued = true; requestAnimationFrame(frame); } };

  // painted paper has crisp cut edges, and a layer the compositor has slid mostly sits between two rows of px, which
  // softens them: once the scroll has come to rest, each stretch is nudged (less than a px) onto whole device px
  let crisp = [], settleT = 0;
  function settle() {
    const d = window.devicePixelRatio || 1;
    for (const el of crisp) {
      const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(el).transform), y = m ? +m[1].split(",")[5] : 0;
      el.style.translate = `0 ${(Math.round(y * d) / d - y).toFixed(3)}px`;
    }
  }
  const settleSoon = () => { clearTimeout(settleT); settleT = setTimeout(settle, 140); };

  // lay the scene's layers out for the page as it is now: the art it holds, the text that sits on it, and (where the
  // keyframes cannot be given in px) how far each layer travels. Layers and animations that are still right stay.
  function plan() {
    clearTimeout(pz);
    if (!scene) return;
    const next = openTextBoxes(true);                 // (read first: should it fail, the last plan stays as it was)
    const old = anims, was = maxY;
    anims = []; drives = []; used = new Map([[bg, [sky]], [cutBox, []], [artBox, []]]);
    for (const L of pool.values()) L.live = false;
    crisp = [];
    docH = Math.max(H, R.scrollHeight); maxY = Math.max(0, docH - H); capY = Math.ceil(Math.max(1, maxY) / 2000) * 2000;
    endY = TL && !RANGE ? maxY : capY;
    if (paced && performance.now() - clicked < 1500) added += maxY - was;     // the reader opened or closed something
    paced = true; pace = Math.max(0, maxY - added);
    boxes = next;
    for (const d of halos.values()) d.live = false;
    scene.plan();
    for (const [name, d] of halos) if (!d.live) { for (const sl of d.slots) sl.el.width = sl.el.height = 0; halos.delete(name); }
    for (const [parent, list] of used) {
      const cur = parent.children;
      if (cur.length !== list.length || list.some((e, i) => cur[i] !== e)) parent.replaceChildren(...list);
    }
    for (const [name, L] of pool) if (!L.live) { if (L.el.getContext) L.el.width = L.el.height = 0; pool.delete(name); }
    gone = false; lastTop = window.scrollY;           // (only a plan that goes through: one that throws leaves gone)
    fit(AHEAD * H); fitSoon();                        // (the screen now, the margin and the pins in idle time)
    for (const [el, frames, always] of drives) run(el, frames, always, old);
    for (const o of old) o.a.cancel();
    frame(); settleSoon();
  }
  const planSoon = () => { clearTimeout(pz); pz = setTimeout(plan, 80); };

  function build() {                 // the scheme, the window or the tab changed
    clearTimeout(rz);
    if (!layers()) return;           // no canvas: the CSS sky stays
    const next = isDark() ? voyage : collage;
    W = innerWidth; H = innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    R.dataset.backdrop = next.id; scene = next;
    paced = false; added = 0;        // a new page, window or scheme: the journey is paced afresh
    gh = safe(tabHue());
    measureSides();
    if (next.build) next.build();
    paintSky();
    plan();
  }
  const later = (ms) => { clearTimeout(rz); rz = setTimeout(build, ms); };

  addEventListener("scroll", () => {
    queue(); if (crisp.length) settleSoon();
    // what lies within AHEAD screens gets its fade at once and, the way the page goes, what lies within 1.25 x its
    // last step (the next frame's screen, if it keeps on so; VIEW screens at most, and none after a jump). A step the
    // layout makes (scroll anchoring, a rotation) is followed as a drag: a few paints early, which the next plan
    // mostly keeps
    const y = window.scrollY, v = y - lastTop, on = Math.abs(v) > 2.5 * H ? 0 : Math.min(VIEW * H, 1.25 * Math.abs(v));
    lastTop = y;
    const up = Math.max(AHEAD * H, v < 0 ? on : 0), down = Math.max(AHEAD * H, v > 0 ? on : 0);
    if (!gone && bare(up, down)) fit(up, false, down);
    fitSoon();
  }, { passive: true });
  addEventListener("resize", () => later(120));
  darkMQ.addEventListener("change", build);
  still.addEventListener("change", plan);
  plainInk.addEventListener("change", plan);         // (printed or plain ink: the fade behind the text changes with it)
  // a theme switch repaints at once (no frame of the other scheme's backdrop); tab, route and layout changes re-plan the
  // colours and the text that sits on the backdrop
  new MutationObserver((recs) => (recs.some((m) => m.attributeName === "data-theme" || m.attributeName === "data-style") ? build() : later(60)))
    .observe(R, { attributes: true, attributeFilter: ["data-theme", "data-style", "data-tab", "style"] });
  const main = document.getElementById("main");
  if (main) new MutationObserver(() => { gone = true; later(120); }).observe(main, { childList: true });
  const fresh = new MutationObserver(printNew);       // (a microtask: it runs before the new text is first painted)
  for (const n of [main, document.querySelector(".footer")]) if (n) fresh.observe(n, { childList: true, subtree: true });
  const layout = document.querySelector(".layout");
  if (layout) new MutationObserver(() => later(60)).observe(layout, { attributes: true, attributeFilter: ["class"] });
  // the page grew or shrank (a story opened, more items loaded, the fonts arrived): the layers travel a new distance and
  // the text has moved; a click can also move text without changing the page's height
  if (window.ResizeObserver) new ResizeObserver(planSoon).observe(document.body);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(planSoon);
  addEventListener("click", () => { clicked = performance.now(); setTimeout(() => { if (scene && openTextBoxes(false, true) !== boxes.where) plan(); }, 350); }, { passive: true });
  // sidebar.js paints the sidebar's window with the same cut-paper and colour helpers, and sets onFrame to follow the scroll
  const art = window.__bgxArt = { cutPiece, leafPts, ovalPts, wash, ellipsePts, rng, ok, rgbOf, rgba, blob, ss, safe, blossom, cherryBud, loosePetal, PINKS, isSakura, onFrame: null,
    inks: () => boxes.map((b) => [b[4], scene.keep(b[4]), b[5].s, ...b.slice(0, 4)]),
    info: () => ({ scene: scene && scene.id, maxY, capY, endY, pace, docH, timeline: !!TL, range: RANGE, anims: anims.length, layers: [...pool.keys()], quick: { ...quick },
      halo: Object.assign({ ...halo }, { slots: [...halos.values()].reduce((n, d) => n + d.slots.length, 0), held: [...halos.values()].reduce((n, d) => n + d.slots.filter((sl) => sl.c).length, 0), clusters: [...halos.values()].reduce((n, d) => n + d.cs.length, 0) }) }) };
  build();
})();
