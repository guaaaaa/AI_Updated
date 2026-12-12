/* The cards' art: every card gets a BORDER ornament (on or outside its rim) and a BACKGROUND (inside the glass, behind
   the text, parted around every line). The pair changes from card to card (a kit's deck), and within a piece the
   placement, the colours and the arrangement change too (each card's own numbers). One kit per theme:
     Spring garden  "garden"  cut-paper flowers, as the page's collage
     Sakura         "sakura"  the same places, as cherry: boughs, blossom, loose petals
     Night sky      "mix"     engraved linework (constellations, orbits, star trails) and soft light (dawn on the rim,
                              a comet, stardust, a nebula's veil)
   Reading comes first:
     - art outside a card is checked against every line of text near it; a piece that would cover a word moves to
       another free place, and with none the card goes without it;
     - art inside a card is parted round every line, button and chip by a feathered mask, so it dissolves under text
       with no edge to see; behind a word it keeps 12-30% of its strength (the faint sheen 45%);
     - a bright point (a star, the sun's mark) behind a word is dimmed to a fixed budget;
     - a piece meant for a gap in a row is sized to the gap that card really has.
   Nothing here runs with the scroll: a card's art is painted once, in idle time, before the card reaches the screen
   (see the engine), with backdrop.js's painters (window.__bgxArt). window.__cardArt is for checks.
   ?cards=0 no art · ?b=<border|none> ?g=<background|none> one piece on every card.
   This file: drawing helpers and the engine, then the light kits, then the night kit. */
(() => {
  "use strict";
  const R = document.documentElement, qs = new URLSearchParams(location.search);
  const A = () => window.__bgxArt;
  const V = (window.__cardArt = { kits: {} });
  const dark = () => R.dataset.backdrop === "voyage";
  const el = (tag, cls, props = {}) => Object.assign(document.createElement(tag), { className: cls }, props);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);
  const tabHue = () => parseFloat(R.style.getPropertyValue("--tab-hue")) || 250;
  const debounce = (fn) => { let t = 0; return (ms = 80) => { clearTimeout(t); t = setTimeout(fn, ms); }; };
  // canvases off the page: an OffscreenCanvas where there is one, as its encoder does not wait for the page to be idle.
  // They are kept in memory, not on the GPU: each is painted once, read back (where its paint lies) and encoded
  const canvasOf = (w, h) => (typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h }));
  const encode = (c) => (c.convertToBlob ? c.convertToBlob() : new Promise((res) => c.toBlob(res)));
  function sprite(w, h, draw, lw = 0) {   // an offscreen canvas of w x h css px at the screen's density, drawn in css px
    const d = DPR(), c = canvasOf(Math.max(1, Math.ceil(w * d)), Math.max(1, Math.ceil(h * d)));
    const x = c.getContext("2d", { willReadFrequently: true }); x.setTransform(d, 0, 0, d, 0, 0);
    if (lw) wider(x, lw);
    draw(x); c.w = w; c.h = h; return c;
  }
  // every stroke on x drawn lw css px wider than its painter asks (and read back as asked): a fine line gains half
  // its width, a wide soft halo next to nothing
  function wider(x, lw) {
    const pd = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(x), "lineWidth");
    if (!pd || !pd.get || !pd.set) return;
    Object.defineProperty(x, "lineWidth", { configurable: true, get() { return pd.get.call(this) - lw; }, set(v) { pd.set.call(this, v + lw); } });
    x.lineWidth = 1;
  }
  const hash = (a, b = 0, c = 0) => { let h = (a * 2654435761) ^ (b * 40503) ^ (c * 9973) ^ 0x9e3779b9; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
  const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

  // ---------- cut paper (the collage's own painter, backdrop.js's cutPiece)
  const bez = (P0, P1, P2, P3) => (t) => { const m = 1 - t; return [0, 1].map((k) => m * m * m * P0[k] + 3 * m * m * t * P1[k] + 3 * m * t * t * P2[k] + t * t * t * P3[k]); };
  const along = (pt, t) => { const [x0, y0] = pt(Math.max(0, t - 0.005)), [x1, y1] = pt(Math.min(1, t + 0.005)); return Math.atan2(y1 - y0, x1 - x0); };
  // a stem: a strip of paper along a curve, wf(t) wide
  function stem(x, pt, wf, col, r, n = 50, sh = [4, 1.6, 0.14]) {
    const L = [], Rt = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, [px, py] = pt(t), q = along(pt, t), w = wf(t);
      L.push([px + Math.sin(q) * w, py - Math.cos(q) * w]); Rt.push([px - Math.sin(q) * w, py + Math.cos(q) * w]);
    }
    A().cutPiece(x, [...L, ...Rt.reverse()], col, r, sh);
  }
  function leaf(x, bx, by, ang, L, col, r, veins = true, sh = [5, 2, 0.16], wid = 0.36) {   // a leaf with its midrib and side veins
    const a = A();
    a.cutPiece(x, a.leafPts(bx, by, ang, L, L * wid, (r() - 0.5) * 0.1), col, r, sh);
    if (!veins || L < 14) return;
    const c = Math.cos(ang), s = Math.sin(ang), P = (u, v) => [bx + c * u - s * v, by + s * u + c * v];
    x.save(); x.strokeStyle = "rgba(255,255,255,0.62)"; x.lineWidth = L < 24 ? 0.7 : 1; x.lineCap = "round"; x.beginPath();
    x.moveTo(...P(L * 0.1, 0)); x.lineTo(...P(L * 0.86, 0));
    for (const u of [0.3, 0.48, 0.66]) for (const sd of [-1, 1]) { x.moveTo(...P(L * u, 0)); x.lineTo(...P(L * (u + 0.15), sd * L * 0.19 * (1 - u * 0.5))); }
    x.stroke(); x.restore();
  }
  function tape(x, cx, cy, w, h, rot, col, stripes = 0) {                     // a strip of washi tape, torn at both ends
    x.save(); x.translate(cx, cy); x.rotate(rot); x.beginPath(); x.moveTo(-w / 2, -h / 2); x.lineTo(w / 2, -h / 2);
    for (let i = 1; i <= 5; i++) x.lineTo(w / 2 + (i % 2 ? 1.6 : -0.6), -h / 2 + (h * i) / 5);
    x.lineTo(-w / 2, h / 2);
    for (let i = 4; i >= 0; i--) x.lineTo(-w / 2 + (i % 2 ? -1.6 : 0.6), -h / 2 + (h * i) / 5);
    x.closePath(); x.save(); x.shadowColor = "rgba(80,60,30,0.16)"; x.shadowBlur = 2.5 * DPR(); x.shadowOffsetY = 0.8 * DPR();
    x.fillStyle = col; x.fill(); x.restore();
    if (stripes) { x.clip(); x.strokeStyle = "rgba(255,255,255,0.5)"; x.lineWidth = 1.6; x.beginPath(); for (let u = -w; u < w; u += stripes) { x.moveTo(u, -h); x.lineTo(u + h * 2, h); } x.stroke(); }
    x.restore();
  }
  function tendril(x, px, py, q, d, s = 1, col = null) {   // a curl of paper thread, tightening as it goes
    x.save(); x.strokeStyle = col || A().ok(0.7, 0.09, 145, 0.9); x.lineWidth = 1.1 * Math.max(0.7, s); x.lineCap = "round"; x.beginPath(); x.moveTo(px, py);
    let cx = px, cy = py;
    for (let i = 1; i <= 40; i++) { const k = i / 40; q += d * (0.03 + k * 0.32); cx += Math.cos(q) * 1.1 * s * (1 - k * 0.7); cy += Math.sin(q) * 1.1 * s * (1 - k * 0.7); x.lineTo(cx, cy); }
    x.stroke(); x.restore();
  }

  // ---------- the night sky
  // Bright points are noted as they are painted (a star's core and spikes, a sun, a small moon): the centre, and the
  // radius inside which the paint is too strong for a text mask to tame, in the canvas's px. A background keeps a part
  // of its strength behind the text (its k); a bright point there would still show through the letters, so the engine
  // cuts those out whole (knock()). Painting is synchronous, so one list at a time is enough.
  let REC = null;
  const note = (x, cx, cy, r, a = 1) => {
    a *= x.globalAlpha;
    if (!REC || a < 0.15 || r > 18) return;
    const m = x.getTransform();
    REC.push([m.a * cx + m.c * cy + m.e, m.b * cx + m.d * cy + m.f, r * Math.hypot(m.a, m.b), a]);
  };
  function glow(x, cx, cy, rr, rgb, a = 1) {           // a star: a white core in a coloured halo
    note(x, cx, cy, rr * 0.35, a);
    const gl = x.createRadialGradient(cx, cy, 0, cx, cy, rr), f = A().rgba;
    gl.addColorStop(0, `rgba(255,255,255,${a})`); gl.addColorStop(0.18, f(rgb, 0.75 * a)); gl.addColorStop(0.5, f(rgb, 0.16 * a)); gl.addColorStop(1, f(rgb, 0));
    x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill();
  }
  function spikes(x, cx, cy, L, rgb, a = 1, rot = 0) { // a bright star's four diffraction spikes
    note(x, cx, cy, L * 0.55, 0.9 * a);
    const f = A().rgba;
    for (const q of [rot, rot + Math.PI / 2]) {
      const dx = Math.cos(q) * L, dy = Math.sin(q) * L, sp = x.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      sp.addColorStop(0, f(rgb, 0)); sp.addColorStop(0.5, `rgba(255,255,255,${0.9 * a})`); sp.addColorStop(1, f(rgb, 0));
      x.strokeStyle = sp; x.lineWidth = 1; x.beginPath(); x.moveTo(cx - dx, cy - dy); x.lineTo(cx + dx, cy + dy); x.stroke();
    }
  }
  const speck = (x, cx, cy, rr, a) => { x.fillStyle = `rgba(228,234,255,${a})`; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); };
  // the kinds of star: round (a core in its halo), cross / six / eight (with that many spikes), flare (one long
  // streak), sparkle (four points of light), ring (a halo ring), double (a companion beside it). s: the halo's radius
  function drawStar(x, kind, cx, cy, s, rgb, a = 1, rot = 0) {
    const f = A().rgba;
    const ray = (q, L, w = 1, al = 0.9) => {
      const dx = Math.cos(q) * L, dy = Math.sin(q) * L, g = x.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      g.addColorStop(0, f(rgb, 0)); g.addColorStop(0.5, `rgba(255,255,255,${al * a})`); g.addColorStop(1, f(rgb, 0));
      x.strokeStyle = g; x.lineWidth = w; x.beginPath(); x.moveTo(cx - dx, cy - dy); x.lineTo(cx + dx, cy + dy); x.stroke();
    };
    note(x, cx, cy, s * (kind === "sparkle" ? 0.9 : kind === "flare" ? 1.6 : kind === "cross" || kind === "six" || kind === "eight" ? 1 : 0.4), a);
    if (kind === "sparkle") {
      glow(x, cx, cy, s * 0.95, rgb, 0.45 * a);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, s * 1.3), tip = (i) => { const q = rot - Math.PI / 2 + (i * Math.PI) / 2, L = (i % 2 ? 0.74 : 1.3) * s; return [cx + Math.cos(q) * L, cy + Math.sin(q) * L]; };
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.35, f(rgb, 0.95 * a)); g.addColorStop(1, f(rgb, 0.25 * a));
      x.fillStyle = g; x.beginPath(); x.moveTo(...tip(0));
      for (let i = 0; i < 4; i++) { const m = rot - Math.PI / 2 + (i + 0.5) * (Math.PI / 2); x.quadraticCurveTo(cx + Math.cos(m) * s * 0.1, cy + Math.sin(m) * s * 0.1, ...tip(i + 1)); }
      x.closePath(); x.fill(); return;
    }
    glow(x, cx, cy, s, rgb, a);
    if (kind === "cross") { ray(rot, s * 1.7); ray(rot + Math.PI / 2, s * 1.7); }
    else if (kind === "six") { for (let i = 0; i < 3; i++) ray(rot + Math.PI / 2 + (i * Math.PI) / 3, s * 1.8, 0.9); }
    else if (kind === "eight") { ray(rot, s * 2); ray(rot + Math.PI / 2, s * 2); ray(rot + Math.PI / 4, s * 1.15, 0.8, 0.6); ray(rot - Math.PI / 4, s * 1.15, 0.8, 0.6); }
    else if (kind === "flare") { ray(rot, s * 3.2, 1.1); ray(rot + Math.PI / 2, s * 1.2, 0.9, 0.7); }
    else if (kind === "ring") { x.strokeStyle = f(rgb, 0.45 * a); x.lineWidth = 0.8; x.beginPath(); x.arc(cx, cy, s * 0.92, 0, 7); x.stroke(); }
    else if (kind === "double") glow(x, cx + s * 0.8, cy - s * 0.5, s * 0.6, [255, 226, 200], 0.9 * a);
  }
  // the moon in its phase (0 new, 0.5 full), lit side toward +x when waxing; as on the sidebar's astrolabe
  function moon(g, x, y, r, ph, o = {}) {
    note(g, x, y, r + 1, 1);                           // (a small one, as a chart's mark; a large disc is not a point)
    const { ok, blob, rgbOf } = A(), waxing = ph < 0.5, lit = (1 - Math.cos(2 * Math.PI * ph)) / 2;
    const f = o.bead && lit > 0.012 ? Math.min(Math.cos(2 * Math.PI * ph), 0.66) : Math.cos(2 * Math.PI * ph);
    if (o.halo !== 0) {
      const hr = r * (o.halo || 5), halo = g.createRadialGradient(x, y, r * 0.8, x, y, hr);
      halo.addColorStop(0, ok(0.92, 0.03, 250, 0.1 + 0.22 * lit)); halo.addColorStop(0.35, ok(0.8, 0.05, 255, 0.04 + 0.08 * lit)); halo.addColorStop(1, ok(0.6, 0.05, 260, 0));
      g.fillStyle = halo; g.fillRect(x - hr, y - hr, hr * 2, hr * 2);
    }
    const es = g.createRadialGradient(x + r * 0.3, y - r * 0.2, r * 0.2, x, y, r);   // the dark side, faintly lit by earthshine
    es.addColorStop(0, ok(0.4, 0.03, 250, 0.42)); es.addColorStop(1, ok(0.3, 0.035, 258, 0.36));
    g.fillStyle = es; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.save(); g.beginPath();
    if (waxing) g.arc(x, y, r, -Math.PI / 2, Math.PI / 2, false); else g.arc(x, y, r, Math.PI / 2, -Math.PI / 2, false);
    if (waxing) g.ellipse(x, y, r * Math.abs(f), r, 0, Math.PI / 2, -Math.PI / 2, f > 0); else g.ellipse(x, y, r * Math.abs(f), r, 0, -Math.PI / 2, Math.PI / 2, f > 0);
    g.closePath(); g.clip();
    const body = g.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r * 1.05);
    body.addColorStop(0, ok(0.97, 0.02, 95)); body.addColorStop(0.7, ok(0.92, 0.025, 85)); body.addColorStop(1, ok(0.82, 0.03, 75));
    g.fillStyle = body; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    for (const [mx, my, mr, a] of [[-0.32, -0.34, 0.3, 0.2], [0.2, -0.3, 0.2, 0.17], [0.34, 0.02, 0.24, 0.16], [-0.5, 0.12, 0.34, 0.15], [0.05, 0.36, 0.16, 0.12], [-0.08, -0.02, 0.16, 0.1]])
      blob(g, x + mx * r, y + my * r, mr * r, mr * r * 0.85, rgbOf(o.seas ? 0.56 : 0.7, 0.02, 250), Math.min(0.9, a * (o.seas || 1)));
    g.restore();
    if (o.bead) { g.strokeStyle = ok(0.9, 0.035, 250, 0.5); g.lineWidth = 0.9; g.beginPath(); g.arc(x, y, r + 0.2, 0, 7); g.stroke(); }
  }
  Object.assign(V, { A, clamp, bez, along, stem, leaf, tape, tendril, glow, spikes, speck, drawStar, moon, hot: note });

  // ---------- pieces
  // A piece is an image set against the card. It is drawn in the frame of a SPOT on the card's rim: the origin on the
  // rim, +x along the edge, +y into the card (so y < 0 is outside). box = [x0, y0, x1, y1] bounds the drawing there.
  //   spot = { edge: "t" | "b" | "l" | "r", at: px along the edge from its start (left / top), end: measured from the
  //            other end instead, flip: +x runs the other way }
  // The four corners are spots too (V.CORNER): tl and bl run rightwards, tr and br leftwards. A canvas's shadows keep
  // falling down the page whichever way a frame is turned.
  const CORNER = { tl: { edge: "t", at: 0 }, tr: { edge: "t", at: 0, end: true, flip: true }, bl: { edge: "b", at: 0 }, br: { edge: "b", at: 0, end: true, flip: true } };
  const O = 48;                                        // how far the outer layer reaches past the card
  function piece(layer, key, spot, box, draw, extra = {}) {
    if (typeof spot === "string") spot = CORNER[spot];
    const [x0, y0, x1, y1] = box.map(Math.round), { edge, at = 0, end = false, flip = false } = spot, o = layer === "out" ? O : 0;
    const horiz = edge === "t" || edge === "b", w = horiz ? x1 - x0 : y1 - y0, h = horiz ? y1 - y0 : x1 - x0;
    const run = !end ? (flip ? at - x1 : at + x0) : (flip ? at + x0 : at - x1);   // from the edge's start (or its end) to the image
    const css = horiz ? `${end ? "right" : "left"} ${Math.round(o + run)}px ${edge === "t" ? "top" : "bottom"} ${o + y0}px`
      : `${edge === "l" ? "left" : "right"} ${o + y0}px ${end ? "bottom" : "top"} ${Math.round(o + run)}px`;
    const paint = (x) => {
      x.save();
      if (horiz) x.transform(flip ? -1 : 1, 0, 0, edge === "t" ? 1 : -1, flip ? x1 : -x0, edge === "t" ? -y0 : y1);
      else x.transform(0, flip ? -1 : 1, edge === "l" ? 1 : -1, 0, edge === "l" ? -y0 : y1, flip ? x1 : -x0);
      draw(x); x.restore();
    };
    return { layer, key: `${key}|${edge}${flip ? 1 : 0}|${w}x${h}|${DPR()}`, w, h, css, paint, geo: { edge, end, run: Math.round(run), y0 }, ...extra };
  }
  // what lies over the card is erased, so an ornament seems to sit behind it (in a corner's frame, or a mid-edge's)
  function behind(x, rad, corner = true) {
    x.save(); x.globalCompositeOperation = "destination-out"; x.fillStyle = "#000"; x.beginPath();
    if (corner) { x.moveTo(rad, 0); x.lineTo(4000, 0); x.lineTo(4000, 4000); x.lineTo(0, 4000); x.lineTo(0, rad); x.arcTo(0, 0, rad, 0, rad); }
    else x.rect(-4000, 0, 8000, 4000);
    x.closePath(); x.fill(); x.restore();
  }
  // the rim's path in a corner's frame, just outside the card: from `top` px along the top edge, round the corner,
  // `left` px down the side; rim(t) for t in 0..1, and where on it a point of either edge lies
  function rimPath(rad, top, left, out = 2) {
    const rr = rad + out, a = top - rad, b = (Math.PI / 2) * rr, L = a + b + (left - rad);
    const rim = (t) => {
      const u = t * L;
      if (u < a) return [top - u, -out + Math.sin(u / 9) * 1.2];
      if (u < a + b) { const q = -Math.PI / 2 - (u - a) / rr; return [rad + Math.cos(q) * rr, rad + Math.sin(q) * rr]; }
      return [-out + Math.sin((u - a - b) / 9) * 1.2, rad + (u - a - b)];
    };
    return { rim, L, tc: (a + b / 2) / L, atX: (px) => (top - px) / L, atY: (py) => (a + b + py - rad) / L };
  }
  // an image set in a corner of the card with no overhang, drawn in its own px (origin top-left, y down)
  const raw = (key, corner, w, h, draw, extra) => piece("in", key, corner, [0, 0, w, h], (x) => {
    if (corner === "tr") x.transform(-1, 0, 0, 1, w, 0); else if (corner === "bl") x.transform(1, 0, 0, -1, 0, h); else if (corner === "br") x.transform(-1, 0, 0, -1, w, h);
    draw(x);
  }, extra);
  // the corner a background's mass goes to: of those the border has left free, the one where a w x h box holds the
  // least text (corners within 6% of the best count as equal; the first of them in the card's own order wins)
  const free = (c, prefs, w = 0, h = 0) => {
    const open = prefs.filter((z) => !c.has(z));
    if (!open.length) return prefs[0];
    if (!w || !c.cover) return open[0];
    const cv = open.map((z) => c.cover(z, w, h)), best = Math.min(...cv);
    return open[cv.findIndex((v) => v <= best + 0.06)];
  };
  // tonight's phase, 0 new .. 0.5 full .. 1 (mean lunation; ?moon=0..1 as on the sidebar's astrolabe)
  const moonNow = () => { const q = qs.get("moon"); return q !== null ? +q : ((((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853) % 1) + 1) % 1; };
  Object.assign(V, { piece, behind, rimPath, CORNER, raw, free, moonNow });

  // ---------- the engine
  // Nothing here runs with the scroll. A card's art is prepared once, in the main thread's idle time, while the card is
  // still up to 1,500px from the screen (the nearest card first; where the page's backdrop is drawn by this thread,
  // only once the scroll has paused), and is then two layers of images that the browser scrolls with the card.
  function start() {
    const main = document.getElementById("main");
    if (!main || !A() || qs.get("cards") === "0") return;
    const FORCE_B = qs.get("b"), FORCE_G = qs.get("g");   // ?b=<border|none> ?g=<background|none>: one piece on every card (for checks)
    const plain = matchMedia("(prefers-contrast: more), (forced-colors: active)"), calm = matchMedia("(prefers-reduced-motion: reduce)");
    const kitOf = () => V.kits[dark() ? "mix" : R.dataset.style === "sakura" ? "sakura" : "garden"];
    const S = new WeakMap();                           // each card's state
    const st = (card) => { let s = S.get(card); if (!s) S.set(card, s = { i: -1 }); return s; };
    const stats = (V.stats = { plans: 0, planMs: 0, cards: 0, cardMs: 0, cardMax: 0, paints: 0, paintMs: 0, inks: 0, masks: 0, maskMs: 0, measMs: 0, looseMs: 0, findMs: 0, bytes: 0, slices: 0, forced: 0, held: 0, fxMs: 0, limMs: 0, limited: 0 });

    // ---------- how much of the text's contrast the art may take
    // Text on the glass keeps 4.5:1 (large text 3:1) with the art behind it. What the art inside a card does to the
    // glass is known px by px (each inner piece's "reach", below). What the glass itself is like behind a given line
    // is not (it is frosted sky), only the range it was measured in behind card text: luminance 0.011-0.072 at night,
    // 0.75-0.96 by day (the sRGB greys in GLASS). Two tests, px by px; the art stays where either holds:
    //   - the line's ink still has its 4.5:1 (x 1.03) on the glass at its worst (night: the lightest, day: the
    //     darkest; `abs`), with the art on it. Then it has it on any glass. The primary inks pass with room to spare.
    //   - the art takes no more than WEAK of the contrast, whatever the glass (tested on the greys `rel`; the reach
    //     against a grey between the two `refs` is at most what lies between the two reaches). This is for
    //     the secondary and coloured inks and for text on a fill of its own (a chip, a selected segment): with no art
    //     at all they were measured as low as 4.81:1 (night) and 4.80:1 (day), so that is what they can spare.
    const GLASS = { night: { refs: [27, 76], abs: 1, rel: [27, 45, 76] }, day: { refs: [221, 250], abs: 0, rel: [250] } };
    const WEAK = { night: 0.045, day: 0.045 }, FX = 8;
    const LUT = new Float32Array(257);
    for (let i = 0; i < 257; i++) { const v = Math.min(255, i) / 255; LUT[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    const lin = (v) => { const i = v < 0 ? 0 : v > 255 ? 255 : v | 0; return LUT[i] + (v - i) * (LUT[i + 1] - LUT[i]); };   // v: 0..255
    const unlin = (L) => 255 * (L <= 0.0031308 ? 12.92 * L : 1.055 * Math.pow(L, 1 / 2.4) - 0.055);
    const cols = new Map(), probe = canvasOf(1, 1).getContext("2d", { willReadFrequently: true });
    function rgbaOf(str) {                             // a computed colour as [r, g, b, a]; null when it cannot be read
      let v = cols.get(str);
      if (v !== undefined) return v;
      const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(str);
      if (m) v = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
      else {
        v = null;
        try {
          probe.fillStyle = "#010203"; probe.fillStyle = str;
          if (probe.fillStyle !== "#010203") { probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; v = [d[0], d[1], d[2], d[3] / 255]; }
        } catch (err) { /* unreadable: the text counts as weak */ }
      }
      cols.set(str, v); return v;
    }
    // the luminance the glass at its worst may come to behind a line, by the line's ink (night: at most, day: at
    // least); null when only the second test can pass (a fill of its own, or an ink with no such room)
    function bound(ink, dk) {
      if (ink.own) return null;
      const need = (ink.big ? 3 : 4.5) * 1.03, G = dk ? GLASS.night : GLASS.day, Lw = LUT[G.refs[G.abs]];
      const lim = dk ? (ink.l + 0.05) / need - 0.05 : need * (ink.l + 0.05) - 0.05;
      return (dk ? lim > Lw : lim < Lw) ? lim : null;
    }

    // ---------- paintings: one image per piece, shared by every card that uses it
    const shop = new Map();                            // key -> { cnv, hot, ink, fx, url, href, img }
    const entry = (p) => { let e = shop.get(p.key); if (!e) shop.set(p.key, e = { cnv: null, hot: [], ink: null, url: null, href: "", img: null }); return e; };
    function paint(p) {                                // the piece on a canvas; its bright points [x, y, r, a] (css px) are noted
      const t0 = performance.now();
      REC = [];
      try {
        const cnv = sprite(p.w, p.h, p.paint, p.layer === "out" && dark() ? 0.55 : 0), d = cnv.width / Math.max(1, p.w), pts = [];
        for (const [X, Y, r, a] of REC) {              // (a star notes itself and so does its halo: one point)
          const o = pts.find((m) => Math.hypot(m[0] - X / d, m[1] - Y / d) < 1.5);
          if (o) { o[2] = Math.max(o[2], r / d); o[3] = Math.max(o[3], a); } else pts.push([X / d, Y / d, r / d, a]);
        }
        entry(p).hot = pts;
        if (p.layer === "in") entry(p).fx = reach(cnv, p, pts);
        else bolder(cnv, dark());
        return cnv;
      } finally { REC = null; stats.paints++; stats.paintMs += performance.now() - t0; }
    }
    // A border is there to be noticed. At night its fine lines are drawn wider (sprite's lw, 0.55 css px) and, once
    // painted, it is laid over itself at half strength: what is faint (a glow's reach, a line's edge, a tail) comes
    // up by about half, what is full stays so. By day its colour is deepened (a third more colour, coloured paper up
    // to a tenth darker; white and grey, the paper's cut edges, stay as they are) and its shadow firmer. Before its
    // grid is read (inked), so the checks that keep it off the text see it as it shows.
    function bolder(cnv, dk) {
      const g = cnv.getContext("2d");
      if (dk) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.5; g.drawImage(cnv, 0, 0); g.restore(); return; }
      const im = g.getImageData(0, 0, cnv.width, cnv.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (!a) continue;
        const r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), sat = mx ? (mx - Math.min(r, gg, b)) / mx : 0;
        const y = 0.299 * r + 0.587 * gg + 0.114 * b, y2 = y * (1 - 0.1 * Math.min(1, 4 * sat));
        d[i] = y2 + (r - y) * 1.35; d[i + 1] = y2 + (gg - y) * 1.35; d[i + 2] = y2 + (b - y) * 1.35;   // (the array clamps)
        if (a < 250) d[i + 3] = a * 1.35;
      }
      g.putImageData(im, 0, 0);
    }
    // An inner piece's reach: how far, at full strength, it moves the glass behind it (lighter at night, darker by
    // day), per 8px cell and colour channel: the most any of its paint does there, against the two greys GLASS.refs
    // (six numbers a cell, each rounded up). Read at one px per css px (a denser painting is scaled down first) and
    // sampled every second px along each row and each column, the rows staggered: a hairline is met too.
    function reach(cnv, p, hot) {
      const t0 = performance.now(), dk = dark(), [B0, B1] = (dk ? GLASS.night : GLASS.day).refs, S = (dk ? 1 : -1) / 255;
      const W = Math.max(1, Math.round(p.w)), H = Math.max(1, Math.round(p.h)), cw = Math.ceil(W / FX), ch = Math.ceil(H / FX), out = new Uint8Array(6 * cw * ch);
      let src = cnv.getContext("2d");
      if (cnv.width !== W || cnv.height !== H) {
        src = canvasOf(W, H).getContext("2d", { willReadFrequently: true });
        src.imageSmoothingQuality = cnv.width > 2.5 * W ? "medium" : "low"; src.drawImage(cnv, 0, 0, cnv.width, cnv.height, 0, 0, W, H);
      }
      const d = src.getImageData(0, 0, W, H).data, col = new Int32Array(W);
      for (let x = 0; x < W; x++) col[x] = 6 * Math.min(cw - 1, (x / FX) | 0);
      for (let y = 0; y < H; y++) {
        const row = 6 * cw * Math.min(ch - 1, (y / FX) | 0);
        for (let x = y & 1, i = 4 * (y * W + x); x < W; x += 2, i += 8) {
          const a = d[i + 3];
          if (a < 3) continue;
          const k = a * S, o0 = B0 * k - 1, o1 = B1 * k - 1, cr = d[i] * k, cg = d[i + 1] * k, cb = d[i + 2] * k, q = row + col[x];
          let v;                                           // (kept as whole numbers, rounded up: v + 1 cut off)
          if ((v = cr - o0) > out[q]) out[q] = v;
          if ((v = cg - o0) > out[q + 1]) out[q + 1] = v;
          if ((v = cb - o0) > out[q + 2]) out[q + 2] = v;
          if ((v = cr - o1) > out[q + 3]) out[q + 3] = v;
          if ((v = cg - o1) > out[q + 4]) out[q + 4] = v;
          if ((v = cb - o1) > out[q + 5]) out[q + 5] = v;
        }
      }
      // (a star's core is white, whatever the sampling met of it)
      if (dk) for (const [hx, hy, , ha] of hot) {
        if (hx < 0 || hy < 0 || hx >= W || hy >= H) continue;
        const q = 6 * (Math.min(ch - 1, (hy / FX) | 0) * cw + Math.min(cw - 1, (hx / FX) | 0)), a = Math.min(1, ha);
        for (let c = 0; c < 6; c++) { const v = Math.ceil((255 - (c < 3 ? B0 : B1)) * a); if (v > out[q + c]) out[q + c] = v; }
      }
      stats.fxMs += performance.now() - t0;
      return { cw, ch, dk, d: out };
    }
    function art(p) {                                  // a promise of the piece's image: encoded off this thread, decoded before it is shown
      const e = entry(p);
      if (!e.url) {
        const cnv = e.cnv || paint(p);
        e.cnv = null;
        e.url = encode(cnv).then(async (blob) => {
          stats.bytes += blob.size;
          e.href = URL.createObjectURL(blob); e.img = new Image(); e.img.src = e.href;
          try { await e.img.decode(); } catch (err) { /* it shows once it has loaded */ }
          return e.href;
        }).catch(() => "");
      }
      return e.url;
    }
    // where a piece has paint, as a grid of 2px cells (read from the same painting that becomes its image); paint
    // fainter than 2.5% (the far edge of a shadow or a glow) does not count
    const CELL = 2;
    function inked(p) {
      const e = entry(p);
      if (!e.ink) {
        const cnv = e.cnv || paint(p);
        if (!e.url) e.cnv = cnv;                       // (kept for its image, if this piece is the one chosen)
        const d = cnv.getContext("2d").getImageData(0, 0, cnv.width, cnv.height).data, sc = cnv.width / p.w;
        const cols = Math.ceil(p.w / CELL), rows = Math.ceil(p.h / CELL), g = new Uint8Array(cols * rows);
        for (let y = 0, i = 3; y < cnv.height; y++) {
          const ro = Math.min(rows - 1, (y / sc / CELL) | 0) * cols;
          for (let x = 0; x < cnv.width; x++, i += 4) if (d[i] > 2) g[ro + Math.min(cols - 1, (x / sc / CELL) | 0)] = 1;
        }
        e.ink = { g, cols, rows }; stats.inks++;
      }
      return e.ink;
    }
    function sweep() {                                 // images that no card on the page uses any more are let go
      if (shop.size < 400) return;
      const used = new Set();
      for (const c of main.querySelectorAll(".card.has-art")) for (const k of (S.get(c) || {}).keys || []) used.add(k);
      for (const [k, e] of shop) if (!used.has(k) && !(e.url && !e.href)) { if (e.href) URL.revokeObjectURL(e.href); shop.delete(k); }
    }

    // ---------- where the text is. Measured when a card's art is prepared, and kept until the layout may have changed
    let epoch = 1, pageList = null, looseList = null;
    const stale = () => { epoch++; pageList = looseList = null; };
    const range = document.createRange();
    // the part of the screen an element's text can show in: what its clipping ancestors below `root` leave (a source
    // line cut with an ellipsis, a summary clamped to three lines still measure their full length); [l, t, r, b] or null
    function clipper(root) {
      const seen = new Map();
      const of = (e) => {
        if (!e || e === root || e === document.body) return null;
        if (seen.has(e)) return seen.get(e);
        const up = of(e.parentElement), cs = getComputedStyle(e);
        let v = up;
        if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
          const b = e.getBoundingClientRect(), x = cs.overflowX !== "visible", y = cs.overflowY !== "visible";
          v = [Math.max(x ? b.left : -1e9, up ? up[0] : -1e9), Math.max(y ? b.top : -1e9, up ? up[1] : -1e9), Math.min(x ? b.right : 1e9, up ? up[2] : 1e9), Math.min(y ? b.bottom : 1e9, up ? up[3] : 1e9)];
        }
        seen.set(e, v); return v;
      };
      return of;
    }
    const cut = (b, cb) => (cb ? [Math.max(b.left, cb[0]), Math.max(b.top, cb[1]), Math.min(b.right, cb[2]), Math.min(b.bottom, cb[3])] : [b.left, b.top, b.right, b.bottom]);
    const cardsOnPage = () => pageList || (pageList = [...main.querySelectorAll(".card")]);
    const rectOf = (card) => {                         // a card's box on the page
      const s = st(card);
      if (!s.r || s.r.epoch !== epoch) { const b = card.getBoundingClientRect(); s.r = { epoch, x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; }
      return s.r;
    };
    // a card's lines of text, its buttons, chips and data bars (boxes) and its small images (marks), card-relative:
    // [l, t, w, h]. The art inside parts round lines and boxes; the art outside keeps clear of all three.
    const BOXES = "button, .chip, .crit-bar, .expo-bar, .score-bar, .div-bar", MARKS = "a .ico, img", HOVER = "h3 a";
    // Its own clipping counts (a clamped summary), a scroller it sits in does not: that shows the rest when it is moved
    function measure(card) {
      const s = st(card);
      if (s.m && s.m.epoch === epoch) return s.m;
      const rc = card.getBoundingClientRect(), lines = [], boxes = [], marks = [];
      if (rc.width) {
        const clip = clipper(card.parentElement), tw = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
        // a line's ink: its colour's luminance, whether it is large text, and whether it stands on a fill of its own
        // (a chip, a button, a marked cell: then the glass says little about what is behind it)
        const inks = new Map(), fills = new Map();
        const filled = (a) => {                          // (seen through: counts as on a fill, too)
          let f = fills.get(a);
          if (f === undefined) { const cs = getComputedStyle(a), bc = rgbaOf(cs.backgroundColor); fills.set(a, f = cs.backgroundImage !== "none" || !bc || bc[3] > 0.02 || +cs.opacity < 1); }
          return f;
        };
        const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]), dk = dark();
        const inkOf = (e) => {
          let k = inks.get(e);
          if (!k) {
            const cs = getComputedStyle(e), c = rgbaOf(cs.color), px = parseFloat(cs.fontSize) || 16;
            let own = !c || c[3] < 0.999, l = c ? lum(c) : 0.5;
            // a title turns to its category's ink under the pointer (style.css: .card h3 a:hover): the weaker of
            // the two inks counts, so that it reads there as well
            if (!own && e.matches(HOVER)) {
              const h = rgbaOf((cs.getPropertyValue("--ci") || cs.getPropertyValue("--accent")).trim());
              if (!h || h[3] < 0.999) own = true; else l = dk ? Math.min(l, lum(h)) : Math.max(l, lum(h));
            }
            for (let a = e; a && a !== card && !own; a = a.parentElement) own = filled(a);
            inks.set(e, k = { l, big: px >= 24 || (px >= 18.66 && (+cs.fontWeight || 400) >= 700), own });
          }
          return k;
        };
        while (tw.nextNode()) {
          const n = tw.currentNode;
          if (!n.nodeValue.trim()) continue;
          const cb = clip(n.parentElement), ink = inkOf(n.parentElement);
          range.selectNodeContents(n);
          for (const b of range.getClientRects()) { const [l, t, r, bt] = cut(b, cb); if (r > l && bt > t) lines.push([l - rc.left, t - rc.top, r - l, bt - t, ink]); }
        }
        for (const e of card.querySelectorAll(BOXES + ", " + MARKS)) {
          const b = e.getBoundingClientRect();
          if (b.width && b.height) (e.matches(BOXES) ? boxes : marks).push([b.left - rc.left, b.top - rc.top, b.width, b.height]);
        }
      }
      s.r = { epoch, x: rc.left + scrollX, y: rc.top + scrollY, w: rc.width, h: rc.height };
      return (s.m = { ...s.r, lines, boxes, marks, rects: null });
    }
    const inside = (m) => {                            // what a card's own art parts around: its lines, cut to the card, and its controls
      if (m.rects) return m.rects;
      const out = [];
      for (const [l, t, w, h, ink] of m.lines) { const x0 = Math.max(0, l), y0 = Math.max(0, t), x1 = Math.min(m.w, l + w), y1 = Math.min(m.h, t + h); if (x1 > x0 && y1 > y0) out.push([x0, y0, x1 - x0, y1 - y0, ink]); }
      return (m.rects = out.concat(m.boxes));
    };
    // text and controls outside the cards (a heading, a count under it), as far as they show: [l, t, r, b] on the page
    function loose() {
      if (looseList) return looseList;
      const t0 = performance.now(), out = [], sx = scrollX, sy = scrollY, clip = clipper(main);
      const add = (b, cb, pad) => { const [l, t, r, bt] = cut(b, cb); if (r > l && bt > t) out.push([l + sx - pad, t + sy - pad, r + sx + pad, bt + sy + pad]); };
      const tw = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        { acceptNode: (n) => (n.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : n.classList.contains("card") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) });
      while (tw.nextNode()) {
        const n = tw.currentNode;
        if (!n.nodeValue.trim() || !n.parentElement) continue;
        const cb = clip(n.parentElement);
        range.selectNodeContents(n);
        for (const b of range.getClientRects()) add(b, cb, 2);
      }
      for (const e of main.querySelectorAll(BOXES + ", " + MARKS)) if (!e.closest(".card")) add(e.getBoundingClientRect(), clip(e.parentElement), 0);
      // the filters panel beside the column (it stays in place while the page scrolls): its whole column is kept clear
      const sb = document.getElementById("sidebar"), lay = main.closest(".layout");
      if (sb && lay && sb.offsetWidth && getComputedStyle(sb).position !== "fixed") {
        const q = sb.getBoundingClientRect(), L = lay.getBoundingClientRect();
        if (q.left >= main.getBoundingClientRect().right - 1) out.push([q.left + sx, L.top + sy, q.right + sx, L.bottom + sy]);
      }
      stats.looseMs += performance.now() - t0;
      return (looseList = out);
    }
    // What an ornament outside its card must keep clear of: every line of text, button and chip within its reach: the
    // card's own (the outer layer lies above the text), those of the cards next to it, and what stands between the
    // cards. Page px; [l, t, r, b]. A line of text keeps a clear margin of 2px
    function around(card, m) {
      const x0 = m.x - O - 2, y0 = m.y - O - 2, x1 = m.x + m.w + O + 2, y1 = m.y + m.h + O + 2, out = [];
      const add = (l, t, r, b) => { if (r > x0 && l < x1 && b > y0 && t < y1) out.push([l, t, r, b]); };
      for (const c of cardsOnPage()) {
        const q = c === card ? m : rectOf(c);
        if (!q.w || q.x >= x1 || q.x + q.w <= x0 || q.y >= y1 || q.y + q.h <= y0) continue;
        const n = c === card ? m : measure(c);
        for (const [l, t, w, h] of n.lines) add(n.x + l - 2, n.y + t - 2, n.x + l + w + 2, n.y + t + h + 2);
        for (const list of [n.boxes, n.marks]) for (const [l, t, w, h] of list) add(n.x + l, n.y + t, n.x + l + w, n.y + t + h);
      }
      for (const q of loose()) add(q[0], q[1], q[2], q[3]);
      return out;
    }
    // an outer piece's box, card-relative (its image is laid from one edge of the card: see piece())
    const boxOf = (p, W, H) => {
      const { edge, end, run, y0 } = p.geo;
      if (edge === "t" || edge === "b") { const l = end ? W - run - p.w : run, t = edge === "t" ? y0 : H - y0 - p.h; return [l, t, l + p.w, t + p.h]; }
      const l = edge === "l" ? y0 : W - y0 - p.w, t = end ? H - run - p.h : run; return [l, t, l + p.w, t + p.h];
    };
    // does an outer piece's paint lie over any of those?
    const blocked = (card, m, p, obst) => {
      const [l, t, r, b] = boxOf(p, m.w, m.h), X = m.x + l, Y = m.y + t;
      let o = null;
      for (const q of obst) {
        if (X >= q[2] || X + (r - l) <= q[0] || Y >= q[3] || Y + (b - t) <= q[1]) continue;
        o = o || inked(p);
        const c0 = Math.max(0, Math.floor((q[0] - X) / CELL)), c1 = Math.min(o.cols - 1, Math.ceil((q[2] - X) / CELL) - 1);
        const r0 = Math.max(0, Math.floor((q[1] - Y) / CELL)), r1 = Math.min(o.rows - 1, Math.ceil((q[3] - Y) / CELL) - 1);
        for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) if (o.g[y * o.cols + x]) {
          if (V.why) V.why.push({ card: st(card).i, piece: p.key.split("|")[0], cell: [x, y], rect: q.map(Math.round), box: [Math.round(X), Math.round(Y), r - l, b - t] });
          return true;
        }
      }
      return false;
    };

    // ---------- the plan: each card's pair from the deck, its border's place, its numbers (the whole page at once)
    // a card that holds a chart, a table, a sparkline or sliders stays clean: nothing may sit beside a data mark
    const skip = (card) => card.matches(".weights-card") || !!card.querySelector("canvas, table, svg:not(.ico), .viz-plot, .stock-plot");
    // a top zone of this card meets a bottom zone of the card above it. A border that runs along the gap between two
    // cards (its style's `gap`) has the whole gap: prev then holds "b*" for any place on the upper card's bottom edge
    const clash = (place, prev, gap) => place.some((z) => z[0] === "t" && (prev.includes("b" + z[1]) || (gap && prev.includes("b*"))));
    const near = (card) => { const r = rectOf(card); return r.w > 0 && r.y + r.h > scrollY - 1500 && r.y < scrollY + innerHeight + 1500; };
    const far = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting && (S.get(e.target) || {}).wait) enqueue(e.target);
    }, { rootMargin: "1500px 0px" });
    function strip(card, gone) {                       // a card's art is taken away (another kit is coming, or none; gone: for good)
      const s = S.get(card);
      if (!s) return;
      s.gen = ""; s.keys = []; s.ins = []; s.shown = false;   // (art that is still being encoded is dropped when it arrives)
      if (s.lin) s.lin.style.backgroundImage = s.lout.style.backgroundImage = "none";
      if (gone && s.lin) { s.lin.remove(); s.lout.remove(); s.lin = s.lout = null; card.classList.remove("has-art"); }
      delete card.dataset.art; delete card.dataset.artReady; delete card.dataset.artPlace; delete card.dataset.artCut; delete card.dataset.artLim;
    }
    let kitId = "", due = false;
    function decorate() {
      const t0 = performance.now(), kit = plain.matches ? null : kitOf(), dk = dark(), narrow = innerWidth < 600;
      due = false;
      if (!kit || kit.id !== kitId) for (const c of cardsOnPage()) strip(c);
      kitId = kit ? kit.id : "";
      if (!kit) { todo.clear(); return; }
      const list = [], shows = new Map();
      for (const c of cardsOnPage()) {
        if (!skip(c)) { list.push(c); continue; }
        const s = S.get(c);                              // (a chart was drawn into a card that had art: it goes)
        if (s && s.P) { strip(c, true); s.P = null; s.wait = false; todo.delete(c); }
      }
      const salt = hashStr((R.dataset.tab || "") + "|" + location.hash.split("/").slice(0, 3).join("/"));
      let prev = null, prevBot = [];
      list.forEach((card, i) => {
        const pe = card.parentElement;
        let pd = shows.get(pe);
        if (pd === undefined) shows.set(pe, pd = pe ? getComputedStyle(pe).display : "");
        const tight = /grid|flex/.test(pd) || card.offsetWidth < 330;
        const [bn, gn] = kit.deck[(i + salt) % kit.deck.length];
        const bId = FORCE_B ? (FORCE_B === "none" ? null : FORCE_B) : bn, gId = FORCE_G ? (FORCE_G === "none" ? null : FORCE_G) : gn;
        const B = bId && kit.borders[bId], G = gId && kit.bgs[gId];
        const pick = (n, s = 0) => hash(i, salt, s) % n;
        let place = [], tries = [];
        if (B) {
          const opts = (tight && B.tight) || (narrow && B.narrow) || B.places, at = pick(opts.length, 7);
          const up = card.previousElementSibling;
          const above = tight ? [] : prev && up === prev ? prevBot : up && !up.matches(".card") && up.textContent.trim() ? ["bl", "bm"] : [];
          place = opts[at];
          for (let k = 0; k < opts.length; k++) { const p = opts[(at + k) % opts.length]; if (!clash(p, above, B.gap)) { place = p; break; } }
          // the places to try, the planned one first (decorateCard takes the first whose pieces lie clear of the text);
          // after this card's own list, the border's single spots from its full list, so that a blocked ornament moves
          // rather than goes
          const seen = new Set();
          tries = [place, ...opts, ...(opts.some((p) => p.length) ? B.places.filter((p) => p.length === 1) : [])]
            .filter((p, k) => { const id = p.join(); if (seen.has(id) || (k && clash(p, above, B.gap))) return false; seen.add(id); return true; });
        }
        const s = st(card);
        s.i = i; s.P = { i, kit, B, G, bId, gId, place, tries, tight, pick, salt, dk, narrow };
        prev = card; prevBot = tight ? [] : place.filter((z) => z[0] === "b");
        if (B && B.gap && prevBot.length) prevBot.push("b*");
        if (!s.seen) { s.seen = true; far.observe(card); ro.observe(card); }
        if (near(card)) enqueue(card); else { s.wait = true; todo.delete(card); }
      });
      sweep();
      stats.plans++; stats.planMs += performance.now() - t0;
    }

    // ---------- one card
    function decorateCard(card) {
      const s = st(card), P = s.P;
      if (!P || !card.isConnected) return;
      const t0 = performance.now(), m = measure(card);
      stats.measMs += performance.now() - t0;
      if (!m.w) { s.wait = true; return; }             // (not shown: it is done when it comes near the screen)
      s.wait = false;
      const cs = getComputedStyle(card);
      let hue = parseFloat(cs.getPropertyValue("--gh")) || parseFloat(cs.getPropertyValue("--hh")) || tabHue();
      hue = Math.round((P.dk ? A().safe(hue) : hue) / 5) * 5;
      const W = Math.ceil(m.w / 10) * 10, H = Math.round(m.h / 20) * 20, rects = inside(m);
      const top = rowGap(rects, m.w, m.h, false), foot = rowGap(rects, m.w, m.h, true);
      const below = rects.length ? m.h - Math.max(...rects.map((q) => q[1] + q[3])) : 0;   // empty room under the last row
      const gap = {
        top: top && top.w >= 56 ? top : null,
        // a centrepiece at the foot goes in an empty band under the text (a grid card's spare height), else in the
        // last row's widest gap; with neither (a phone's foot row is full) it is left out
        foot: below >= 44 ? { off: Math.round(m.w * 0.45 / 4) * 4, dy: Math.round(below / 2), w: Math.round(m.w * 0.8), ok: 1 }
          : foot && foot.w >= 110 ? { off: foot.off, dy: foot.y, w: foot.w, ok: 1 }
          : { off: Math.round(Math.min(m.w * 0.42, 330) / 4) * 4, dy: 30, w: 0, ok: 0 },
      };
      // The room an ornament has past the rim at a place: the gap to the card above or under this one (a place on the
      // top or bottom edge) and to the card beside it (a place at a corner), so that it lies in the gap between two
      // cards and never over the next one's glass, or under it. With no card there, the outer layer's whole reach.
      const gapTo = { t: O, b: O, l: O, r: O };
      for (const o of card.parentElement ? card.parentElement.children : []) {
        if (o === card || !o.matches(".card")) continue;
        const q = rectOf(o);
        if (!q.w) continue;
        const ox = q.x < m.x + m.w - 1 && q.x + q.w > m.x + 1, oy = q.y < m.y + m.h - 1 && q.y + q.h > m.y + 1;
        if (ox && q.y >= m.y + m.h - 1) gapTo.b = Math.min(gapTo.b, q.y - m.y - m.h);
        if (ox && q.y + q.h <= m.y + 1) gapTo.t = Math.min(gapTo.t, m.y - q.y - q.h);
        if (oy && q.x >= m.x + m.w - 1) gapTo.r = Math.min(gapTo.r, q.x - m.x - m.w);
        if (oy && q.x + q.w <= m.x + 1) gapTo.l = Math.min(gapTo.l, m.x - q.x - q.w);
      }
      const room = (z) => Math.round(Math.min(gapTo[z[0]], z[1] === "m" ? O : gapTo[z[1]]));
      // how much of a w x h box in a corner the text takes (0..1): a background settles where there is most room
      const cover = (z, w, h) => {
        const x0 = z[1] === "r" ? m.w - w : 0, y0 = z[0] === "b" ? m.h - h : 0;
        let a = 0;
        for (const [l, t, rw, rh] of rects) a += Math.max(0, Math.min(l + rw, x0 + w) - Math.max(l, x0)) * Math.max(0, Math.min(t + rh, y0 + h) - Math.max(t, y0));
        return a / Math.max(1, w * h);
      };
      // a: the attempt. A later attempt deals the card other numbers (another spot along the edge, another arrangement)
      // and a smaller piece (sz: a border's size at this attempt; a narrow gap between two cards on a phone has room
      // for a smaller bough where the full one would reach the next card's text). The last takes a `BIG` border back
      // down to 0.64 of its plain size (1.12 x 0.57), as small as it was tried before it grew.
      const ctx = (place, a = 0) => {
        const pick = a ? (n, sd = 0) => hash(P.i, P.salt + a * 7919, sd) % n : P.pick, k = [1, 0.8, 0.64, 0.57][a] || 0.57;
        return { i: P.i, v: pick(3, 1), pick, hue, dk: P.dk, narrow: P.narrow, tight: P.tight, s: P.tight ? 0.62 : 1, rad: Math.round(parseFloat(cs.borderTopRightRadius) || 22),
          sz: (b) => Math.max(Math.min(b, 0.55), Math.round(b * k * 100) / 100),
          W, H, gap, place, has: (z) => place.includes(z), cover, room, seed: (sd) => (hash(P.i, 77, sd) % 9973) + 1, sp: pick(9973, 21) };
      };
      // The border goes where no piece of it outside the card lies over text: this card's, another card's, or text on
      // the page (a count under a heading, the sources of the card above). First its planned place, then its other
      // places, then each again with other numbers and smaller; with none clear, the card has no border.
      let place = [], border = [], att = 0, obst = null;
      const tried = [], t1 = performance.now();
      search: for (let a = 0; a < 4 && P.B; a++) for (const pl of P.tries) {
        const made = pl.length ? P.B.make(ctx(pl, a), pl).filter(Boolean) : [];
        tried.push(...made);
        if (made.every((p) => p.layer !== "out" || !blocked(card, m, p, obst || (obst = around(card, m))))) { place = pl; border = made; att = a; break search; }
      }
      stats.findMs += performance.now() - t1;
      const keep = new Set(border.map((p) => p.key));
      for (const p of tried) if (!keep.has(p.key)) { const e = shop.get(p.key); if (e) e.cnv = null; }   // (a painting that was not taken: only its grid is kept)
      const c = ctx(place);
      const lay = hashStr(rects.map((q) => `${Math.round(q[0] / 2)},${Math.round(q[1] / 2)},${Math.round(q[2] / 2)},${Math.round(q[3] / 2)}${q[4] ? (q[4].own ? "o" : q[4].big ? "b" : Math.round(q[4].l * 50)) : ""}`).join(";"));   // where the text lies, and in what ink (a background settles by it)
      const gen = `${P.kit.id}|${P.bId}|${P.gId}|${place}|${att}|${P.dk}|${hue}|${P.i}|${P.tight}|${P.narrow}|${c.rad}|${W}x${H}|${JSON.stringify(gap)}|${lay}|${Object.values(gapTo).map(Math.round)}|${DPR()}`;
      // for the checks: planned (as dealt), moved (another place or other numbers), none (nowhere clear), "" (no border by design)
      card.dataset.artPlace = P.B && P.place.length ? (place.length ? (place === P.place && !att ? "planned" : "moved") : "none") : "";
      if (s.gen === gen && !(s.lin && s.lin.parentNode !== card)) { if (s.dirty) knock(card); return; }
      s.gen = gen;
      card.dataset.art = `${P.kit.id}:${P.bId || "-"}+${P.gId || "-"}`;   // for the checks
      apply(card, s, [...border, ...(P.G ? P.G.make(c) : [])].filter(Boolean), gen);
    }
    let applying = 0;
    async function apply(card, s, list, gen) {
      applying++;
      let urls;
      try { urls = await Promise.all(list.map(art)); } finally { applying--; }
      if (s.gen !== gen || !card.isConnected) return;  // repainted since, or gone
      if (!s.lin) {
        s.lin = el("i", "cardart in"); s.lout = el("i", "cardart out");
        s.lin.setAttribute("aria-hidden", "true"); s.lout.setAttribute("aria-hidden", "true");
      }
      if (s.lin.parentNode !== card) { card.classList.add("has-art"); card.prepend(s.lin, s.lout); }   // (new, or the card's contents were replaced)
      const ps = list.filter((p, i) => urls[i]), href = new Map(list.map((p, i) => [p, urls[i]]));
      s.keys = ps.map((p) => p.key); s.ins = ps.filter((p) => p.layer === "in");
      for (const [node, name] of [[s.lin, "in"], [s.lout, "out"]]) {
        const mine = ps.filter((p) => p.layer === name);
        node.style.backgroundImage = mine.length ? mine.map((p) => `url(${href.get(p)})`).join(",") : "none";
        node.style.backgroundSize = mine.map((p) => `${p.w}px ${p.h}px`).join(",");
        node.style.backgroundPosition = mine.map((p) => p.css).join(",");
      }
      // the first inner piece says how the art parts round the text: k of its strength is left behind a line, f is
      // the mask's feather (px), band: whole rows part it
      // (gently: of what a piece would take away behind a line, 45% stays, over a feather a quarter wider; limit()
      // then takes the art down only where a line's ink needs it)
      const p0 = s.ins[0];
      s.op = p0 && p0.op != null ? p0.op : 1; s.k = p0 && p0.k != null ? Math.round((p0.k + (1 - p0.k) * 0.45) * 100) / 100 : null;
      s.f = ((p0 && p0.f) || 5) * 1.25; s.band = !!(p0 && p0.band);
      s.lin.style.opacity = s.op; s.lin.classList.toggle("soft", !!(p0 && p0.soft));
      knock(card);
      if (!s.shown && !calm.matches && s.lin.animate) for (const n of [s.lin, s.lout]) n.animate({ opacity: [0, n === s.lin ? s.op : 1] }, { duration: 320, easing: "ease-out" });
      s.shown = true;
      card.dataset.artReady = "1";                       // for the checks: this card's art is in place
    }
    // the widest gap in a card's first or last row of text (css px): its centre's distance from the right edge, its
    // width, and how far the row's middle is from the card's top (first row) or bottom (last row)
    function rowGap(rects, W, H, last) {
      if (!rects.length) return null;
      const e = rects.reduce((m, q) => (last ? q[1] + q[3] > m[1] + m[3] : q[1] < m[1]) ? q : m);
      const row = rects.filter((q) => (last ? q[1] + q[3] / 2 > e[1] - 2 : q[1] + q[3] / 2 < e[1] + e[3] + 2)).sort((p, q) => p[0] - q[0]);
      let best = { c: 0, w: 0 }, at = 18;
      for (const [l, , w] of [...row, [W - 18, 0, 0]]) { if (l - at > best.w) best = { c: (at + l) / 2, w: l - at }; at = Math.max(at, l + w); }
      const mid = row.reduce((m, q) => m + q[1] + q[3] / 2, 0) / row.length;
      return { off: Math.round((W - best.c) / 4) * 4, w: Math.round(best.w), y: Math.round(last ? H - mid : mid) };
    }
    // The art parts around every line of text: behind a line it keeps only k of its strength, and it comes back
    // smoothly, with no edge to see (a quarter-size mask, smoothed again when it is stretched over the card).
    const HOT = 0.07;                                  // the most light (as white, 0..1) a point may leave behind a line of text
    function knock(card) {
      const s = S.get(card);
      if (!s || !s.lin) return;
      s.dirty = false;
      if (s.k == null) { s.lin.style.webkitMaskImage = s.lin.style.maskImage = ""; return; }
      const m = measure(card);
      if (!m.w) { s.dirty = true; return; }
      const t0 = performance.now(), q = 0.25, mw = Math.ceil(m.w * q) + 1, mh = Math.ceil(m.h * q) + 1, kk = s.k;
      const sx = mw / m.w, sy = mh / m.h;              // the mask is stretched over the card: its px per card px
      const f = s.f, rects = inside(m);
      // Cover: 1 behind a line of text, falling smoothly to 0 about 3.5 f to its sides and 2 f above and below (rows
      // of text stand close). Each line's box is grown a little and blurred. The blur is a shadow's: the boxes are
      // drawn off the canvas and only their shadows land on it; the canvas is taller than the mask by 1 / AY, so the
      // same blur reaches less far up and down. band: a line parts the art across the card's whole width (for light
      // that lies along the foot: it then fades evenly as it rises to the text).
      const AY = 0.6, ch = Math.ceil(mh / AY) + 1, cy = ch / m.h, OFF = 8192, ex = 1.5 * f, ey = ex * AY;
      const cov = Object.assign(document.createElement("canvas"), { width: mw, height: ch }), g = cov.getContext("2d");
      g.shadowColor = "#000"; g.shadowBlur = 2 * f * sx; g.shadowOffsetX = OFF; g.fillStyle = "#000";
      for (const [l, t, w, h] of rects) g.fillRect((s.band ? -4 * f : l - ex) * sx - OFF, (t - ey) * cy, (s.band ? m.w + 8 * f : w + 2 * ex) * sx, (h + 2 * ey) * cy);
      const cnv = Object.assign(document.createElement("canvas"), { width: mw, height: mh });
      const x = cnv.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#000"; x.fillRect(0, 0, mw, mh);
      x.globalCompositeOperation = "destination-out";
      x.globalAlpha = 1 - kk; x.drawImage(cov, 0, 0, mw, mh); x.globalAlpha = 1;
      // A bright point behind a line of text (a star's core, a sun's ring) would still show through the letters at k
      // of its strength: there it is taken down further, to what the text can bear. One that stands clear of the
      // text stays whole.
      let n = 0;
      for (const p of s.ins || []) {
        const hs = (shop.get(p.key) || {}).hot;
        if (!hs || !hs.length) continue;
        const [bl, bt] = boxOf(p, m.w, m.h);
        for (const [hx, hy, hr, ha] of hs) {
          const left = ha * kk * s.op;                   // the light it would leave behind the text
          if (left <= HOT) continue;
          const X = bl + hx, Y = bt + hy, mg = hr + 2;
          if (!rects.some(([l, t, w, h]) => X > l - mg && X < l + w + mg && Y > t - mg && Y < t + h + mg)) continue;
          const R0 = (hr + 10) * q, gr = x.createRadialGradient(X * sx, Y * sy, 0, X * sx, Y * sy, R0), a0 = (1 - HOT / left).toFixed(3);
          gr.addColorStop(0, `rgba(0,0,0,${a0})`); gr.addColorStop((hr + 4) / (hr + 10), `rgba(0,0,0,${a0})`); gr.addColorStop(1, "rgba(0,0,0,0)");
          x.fillStyle = gr; x.beginPath(); x.arc(X * sx, Y * sy, R0, 0, 7); x.fill(); n++;
        }
      }
      card.dataset.artCut = n || "";                     // for the checks: how many bright points were taken down behind its text
      card.dataset.artLim = limit(s, m, x, mw, mh, sx, sy, rects) || "";   // ... and how many px of the mask came down for an ink
      s.lin.style.webkitMaskImage = s.lin.style.maskImage = `url(${cnv.toDataURL()})`;
      stats.masks++; stats.maskMs += performance.now() - t0;
    }

    // What the mask leaves behind a line may still be more than that line's ink can spare (see GLASS): px by px, the
    // mask then comes down to what it can. Behind the primary ink this does not bite; behind a secondary or coloured
    // ink it holds a strong part of the art (a petal, a nebula's heart, a star, a ruled line) to a few per cent.
    function limit(s, m, x, mw, mh, sx, sy, rects) {
      const lines = rects.filter((q) => q[4]);
      if (!lines.length || !s.ins.length) return 0;
      const t0 = performance.now(), dk = dark(), G = dk ? GLASS.night : GLASS.day, sg = dk ? 1 : -1, weak = dk ? WEAK.night : WEAK.day;
      // the art's reach over the card, on a grid of 8px cells (each piece's own grid, laid where the piece lies)
      const gw = Math.ceil(m.w / FX) + 1, gh = Math.ceil(m.h / FX) + 1, rw = 6 * gw, D = new Uint8Array(rw * gh), up = new Uint8Array(256);
      let X0 = gw, X1 = -1, Y0 = gh, Y1 = -1;         // the cells that hold art
      for (const p of s.ins) {
        const fx = (shop.get(p.key) || {}).fx;
        if (!fx || fx.dk !== dk) continue;
        const [bl, bt] = boxOf(p, m.w, m.h), T = s.ins.length > 1 ? new Uint8Array(D.length) : D, f = fx.d;
        for (let v = 0; v < 256; v++) up[v] = Math.ceil(v * s.op);
        for (let j = 0; j < fx.ch; j++) {
          const y0 = Math.max(0, Math.floor((bt + j * FX) / FX)), y1 = Math.min(gh - 1, Math.floor((bt + j * FX + FX - 0.01) / FX));
          if (y1 < y0) continue;
          for (let i = 0, o = 6 * j * fx.cw; i < fx.cw; i++, o += 6) {
            if (!(f[o] | f[o + 1] | f[o + 2] | f[o + 3] | f[o + 4] | f[o + 5])) continue;
            const x0 = Math.max(0, Math.floor((bl + i * FX) / FX)), x1 = Math.min(gw - 1, Math.floor((bl + i * FX + FX - 0.01) / FX));
            if (x1 < x0) continue;
            if (x0 < X0) X0 = x0;
            if (x1 > X1) X1 = x1;
            if (y0 < Y0) Y0 = y0;
            if (y1 > Y1) Y1 = y1;
            for (let Y = y0; Y <= y1; Y++) for (let q = Y * rw + 6 * x0, e = Y * rw + 6 * x1; q <= e; q += 6)
              for (let c = 0; c < 6; c++) { const v = up[f[o + c]]; if (v > T[q + c]) T[q + c] = v; }
          }
        }
        if (T !== D) for (let q = 0; q < D.length; q++) D[q] = Math.min(255, D[q] + T[q]);   // (pieces one over the other: at most the sum)
      }
      if (X1 < 0) return 0;
      // ... each cell with its neighbours' (a px of the mask is stretched over four of the card's and blends into the
      // next): along the rows, then down the columns. M: the most a cell holds
      X0 = Math.max(0, X0 - 1); X1 = Math.min(gw - 1, X1 + 1); Y0 = Math.max(0, Y0 - 1); Y1 = Math.min(gh - 1, Y1 + 1);
      const E = new Uint8Array(D.length), N = new Uint8Array(D.length), M = new Uint8Array(gw * gh);
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0, q = Y * rw + 6 * X0; X <= X1; X++) for (let c = 0; c < 6; c++, q++) {
        let v = D[q];
        if (X > 0 && D[q - 6] > v) v = D[q - 6];
        if (X < gw - 1 && D[q + 6] > v) v = D[q + 6];
        E[q] = v;
      }
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0, q = Y * rw + 6 * X0; X <= X1; X++) {
        let top = 0;
        for (let c = 0; c < 6; c++, q++) {
          let v = E[q];
          if (Y > 0 && E[q - rw] > v) v = E[q - rw];
          if (Y < gh - 1 && E[q + rw] > v) v = E[q + rw];
          N[q] = v;
          if (v > top) top = v;
        }
        M[Y * gw + X] = top;
      }
      // the glass at grey g with the art of cell q on it at strength k (signed): its luminance. w: where g lies
      // between the two greys the reach was taken against
      const [R0, R1] = G.refs, absG = G.refs[G.abs], absW = G.abs;
      const mix = (g, w, k, q) => {
        const d0 = N[q] + (N[q + 3] - N[q]) * w, d1 = N[q + 1] + (N[q + 4] - N[q + 1]) * w, d2 = N[q + 2] + (N[q + 5] - N[q + 2]) * w;
        return 0.2126 * lin(g + k * d0) + 0.7152 * lin(g + k * d1) + 0.0722 * lin(g + k * d2);
      };
      const tests = G.rel.map((g) => ({ g, w: (g - R0) / (R1 - R0), L: lin(g), by: weak * (lin(g) + 0.05) }));
      const fits = (mm, q, lim) => {
        const k = sg * mm;
        if (lim !== null && sg * (mix(absG, absW, k, q) - lim) <= 0) return true;
        for (const t of tests) if (sg * (mix(t.g, t.w, k, q) - t.L) > t.by) return false;
        return true;
      };
      // (a grey reach of `quick` at full strength passes the second test, one of `room` the first: most px need no
      // more than this look)
      const span = (g, L1) => Math.floor(Math.abs(unlin(Math.max(0, Math.min(1, L1))) - g));
      let quick = 255;
      for (const t of tests) quick = Math.min(quick, span(t.g, t.L + sg * t.by));
      // F: the share of the mask a px may keep (1: all of it); lo, hi: where each row of the mask has px that may not
      const img = x.getImageData(0, 0, mw, mh), A = img.data, F = new Float32Array(mw * mh).fill(1), lo = new Int16Array(mh).fill(mw), hi = new Int16Array(mh).fill(-1);
      let cut = 0;
      for (const [l, t, w, h, ink] of lines) {
        const lim = bound(ink, dk), room = lim === null ? quick : Math.max(quick, span(absG, lim));
        const px0 = Math.max(0, Math.floor(l * sx) - 1), px1 = Math.min(mw - 1, Math.ceil((l + w) * sx)), py0 = Math.max(0, Math.floor(t * sy) - 1), py1 = Math.min(mh - 1, Math.ceil((t + h) * sy));
        for (let py = py0; py <= py1; py++) {
          const cy = Math.min(gh - 1, ((py + 0.5) / sy / FX) | 0) * gw;
          for (let px = px0; px <= px1; px++) {
            const a = A[4 * (py * mw + px) + 3];
            if (!a) continue;
            const cell = cy + Math.min(gw - 1, ((px + 0.5) / sx / FX) | 0), mm = a / 255;
            if (M[cell] * mm <= room || fits(mm, 6 * cell, lim)) continue;
            let m0 = 0, m1 = mm;
            for (let it = 0; it < 7; it++) { const mid = (m0 + m1) / 2; if (fits(mid, 6 * cell, lim)) m0 = mid; else m1 = mid; }
            const f = m0 / mm, i = py * mw + px;
            if (f < F[i]) { if (F[i] === 1) cut++; F[i] = f; }
            if (px < lo[py]) lo[py] = px;
            if (px > hi[py]) hi[py] = px;
          }
        }
      }
      if (cut) {
        // The cut is feathered, so that no edge shows where the art gives way: each px takes the least share within
        // R px of it, and that is then averaged over R px (so no px keeps more than its own share). Only the rows
        // and stretches within reach of a cut are gone over (a..b in each row).
        const R = 2, a = new Int16Array(mh).fill(mw), b = new Int16Array(mh).fill(-1), P = new Float32Array(mw * mh).fill(1), Q = new Float32Array(mw * mh).fill(1);
        for (let y = 0; y < mh; y++) if (hi[y] >= 0) for (let v = Math.max(0, y - 2 * R); v <= Math.min(mh - 1, y + 2 * R); v++) {
          a[v] = Math.min(a[v], Math.max(0, lo[y] - 2 * R)); b[v] = Math.max(b[v], Math.min(mw - 1, hi[y] + 2 * R));
        }
        const each = (fn) => { for (let y = 0; y < mh; y++) for (let X = a[y], i = y * mw + X; X <= b[y]; X++, i++) fn(X, y, i); };
        each((X, y, i) => { let v = 1; for (let u = Math.max(0, X - R), j = i + u - X; u <= Math.min(mw - 1, X + R); u++, j++) if (F[j] < v) v = F[j]; P[i] = v; });
        each((X, y, i) => { let v = 1; for (let u = Math.max(0, y - R), j = i + (u - y) * mw; u <= Math.min(mh - 1, y + R); u++, j += mw) if (P[j] < v) v = P[j]; Q[i] = v; });
        each((X, y, i) => { let v = 0, n = 0; for (let u = Math.max(0, X - R), j = i + u - X; u <= Math.min(mw - 1, X + R); u++, j++, n++) v += Q[j]; P[i] = v / n; });
        each((X, y, i) => { let v = 0, n = 0; for (let u = Math.max(0, y - R), j = i + (u - y) * mw; u <= Math.min(mh - 1, y + R); u++, j += mw, n++) v += P[j]; if (v < n) A[4 * i + 3] = Math.floor(A[4 * i + 3] * Math.min(F[i], v / n)); });
        x.putImageData(img, 0, 0);
      }
      stats.limMs += performance.now() - t0; stats.limited += cut;
      return cut;
    }

    // ---------- when the work is done: in idle time, the card nearest the screen first
    const todo = new Set(), SLICE = 6;                 // ms: no further card is begun in a slice after this
    let pumping = false, scrolled = -1e9, still = 2;
    const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 200 }) : (fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 40);
    // the page's backdrop moves off this thread (and the browser says when this one is idle): work here cannot hold it up
    const smooth = !!(window.requestIdleCallback && A().info && A().info().timeline);
    addEventListener("scroll", () => { scrolled = performance.now(); still = 0; }, { passive: true });
    function enqueue(card) { todo.add(card); if (!pumping) { pumping = true; idle(pump); } }
    // Where the backdrop is moved by this thread (no scroll timeline), the work waits for the scroll to pause: 160 ms
    // and two frames without a scroll event (on a slow machine one frame alone can take longer than that).
    const moving = () => !smooth && (still < 2 || performance.now() - scrolled < 160);
    function hold() { requestAnimationFrame(() => { still++; if (moving()) setTimeout(hold, 50); else idle(pump); }); }
    function pump(d) {
      const t0 = performance.now();
      if (moving()) { stats.held++; return void hold(); }
      stats.slices++; if (d.didTimeout) stats.forced++;
      do {
        let best = null, bd = Infinity;
        for (const c of todo) {
          if (!c.isConnected) { todo.delete(c); continue; }
          const r = c.getBoundingClientRect(), dist = r.bottom < 0 ? -r.bottom : r.top > innerHeight ? r.top - innerHeight : 0;
          if (dist < bd) { bd = dist; best = c; }
        }
        if (!best) break;
        todo.delete(best);
        const t1 = performance.now();
        try { decorateCard(best); } catch (err) { console.error("card art", err); }
        const dt = performance.now() - t1;
        stats.cards++; stats.cardMs += dt; stats.cardMax = Math.max(stats.cardMax, dt);
      } while (todo.size && performance.now() - t0 < Math.min(SLICE, d.timeRemaining()));
      if (todo.size) idle(pump); else pumping = false;
    }

    // ---------- what sets it off
    const replan = debounce(decorate), later = (ms) => { due = true; replan(ms); };
    const onScreen = (card) => { const r = card.getBoundingClientRect(); return r.width > 0 && r.bottom > -200 && r.top < innerHeight + 200; };
    const ro = new ResizeObserver((es) => {
      const grown = [];
      for (const e of es) {
        const s = S.get(e.target), w = Math.round(e.contentRect.width), h = Math.round(e.contentRect.height);
        if (!s || (s.rw === w && s.rh === h)) continue;
        const first = s.rw === undefined;
        s.rw = w; s.rh = h;
        if (!first) grown.push(e.target);
      }
      if (!grown.length) return;
      stale();
      // a card on screen has its art parted round its new text before the next frame is drawn; the rest is redone in idle time
      for (const c of grown) { const s = S.get(c); if (s.lin && s.k != null) { if (onScreen(c)) knock(c); else s.dirty = true; } }
      later(150);
    });
    const own = (n) => n.nodeType === 1 && n.classList.contains("cardart");
    // a change inside a card that carries no art (a chart's tooltip, a quote that follows the pointer) moves nothing here
    const quiet = (r) => { const c = r.target.closest(".card"), s = c && S.get(c); return !!c && !(s && s.P) && skip(c); };
    new MutationObserver((recs) => {
      if (recs.every((r) => quiet(r) || [...r.addedNodes, ...r.removedNodes].every(own))) return;
      stale(); later(60);
    }).observe(main, { childList: true, subtree: true });
    new MutationObserver(() => later(30)).observe(R, { attributes: true, attributeFilter: ["data-backdrop", "data-style", "data-tab"] });
    addEventListener("resize", () => { stale(); later(200); });
    if (plain.addEventListener) plain.addEventListener("change", () => later(30));
    if (document.fonts) {                              // (text set in a font that arrives late lies elsewhere)
      document.fonts.ready.then(() => { stale(); later(50); });
      if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", () => { stale(); later(50); });
    }
    // for the checks: the plan again at once, what is still to do, and where each card stands
    V.run = decorate;
    V.busy = () => todo.size + applying + (due ? 1 : 0);
    V.report = () => {
      const o = { cards: 0, ready: 0, waiting: 0, pending: 0, planned: 0, moved: 0, none: 0, plain: 0 };
      for (const c of cardsOnPage()) {
        const s = S.get(c);
        if (!s || !s.P) continue;
        o.cards++;
        if (c.dataset.artReady) { o.ready++; o[c.dataset.artPlace || "plain"]++; } else if (s.wait) o.waiting++; else o.pending++;
      }
      return o;
    };
    later(0);
  }
  V.start = start;
})();

/* ---------------------------------------------------------------- the light kits: "garden" (cut-paper flowers, as the
   page's collage) and "sakura" (branches in blossom).
   Borders are drawn in the frame of a spot on the card's rim (see piece()): origin on the rim, +x along the edge, +y
   into the card. Backgrounds lie inside the glass and part around the text. */
(() => {
  "use strict";
  const V = window.__cardArt, { A, piece, behind, rimPath, raw, free, clamp, stem, leaf, tape, tendril, bez, along } = V;
  const rng = (s) => A().rng(s), TAU = 6.2832, SH = [4, 1.6, 0.16];

  // ================================================================ flora: what grows on an arrangement
  // Every flower is cut paper (backdrop.js's cutPiece): (x, cx, cy, fr, hue, r, o). fr: its radius; o.pale: pressed
  // and faded (for the backgrounds); o.sh: its shadow; o.rot: turned; o.ang: where a flower seen from the side points.
  const mod = (n, m) => ((n % m) + m) % m;
  const tn = (L, C, h, pale = 0) => [L + pale * 0.07, C * (1 - pale * 0.4), h];
  const frameAt = (cx, cy, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return (u, v) => [cx + c * u - s * v, cy + s * u + c * v]; };
  // a flower's heart: yellow, or orange in a yellow flower
  const heartCol = (hue) => (Math.abs(mod(hue - 92 + 180, 360) - 180) < 34 ? [0.8, 0.125, 58] : [0.87, 0.11, 92]);
  const heart = (x, cx, cy, rr, r, o, col = [0.87, 0.11, 92]) => A().cutPiece(x, A().ovalPts(cx, cy, rr, rr * 0.94, 0, 20), tn(col[0], col[1], col[2], (o.pale || 0) * 0.6), r, [3, 1.2, (o.sh || SH)[2]], -20);
  // a rosette cut from one piece: n lobes between the radii r0 (its notches) and r1 (its tips); a small p rounds the lobes
  function rosettePts(cx, cy, n, r0, r1, rot, p = 0.6, m = 8) {
    const out = [];
    for (let i = 0; i < n * m; i++) { const q = (i / (n * m)) * TAU, k = Math.pow(Math.abs(Math.cos((n * q) / 2)), p), d = r0 + (r1 - r0) * k; out.push([cx + Math.cos(q + rot) * d, cy + Math.sin(q + rot) * d]); }
    return out;
  }
  // a petal that widens from its base to a toothed tip
  function wedgePts(cx, cy, L, Wd, ang, teeth = 3, n = 6) {
    const P = frameAt(cx, cy, ang), out = [], side = (sg) => bez([0, 0], [L * 0.3, sg * Wd * 0.16], [L * 0.62, sg * Wd * 0.5], [L * 0.9, sg * Wd * 0.5]);
    for (let i = 0; i <= n; i++) out.push(P(...side(-1)(i / n)));
    for (let i = 0; i < teeth * 2 - 1; i++) out.push(P(L * (i % 2 ? 0.9 : 1), -Wd * 0.5 + (Wd * (i + 1)) / (teeth * 2)));
    for (let i = n; i >= 0; i--) out.push(P(...side(1)(i / n)));
    return out;
  }
  function daisy(x, cx, cy, fr, hue, r, o = {}) {      // oval petals round a paper heart
    const a = A(), n = o.n || 6, rot = o.rot ?? 0.2, pale = o.pale || 0, sh = o.sh || SH, col = o.white ? [0.972, 0.014, hue] : tn(0.83, 0.095, hue, pale);
    for (let i = 0; i < n; i++) { const q = (i / n) * TAU + rot; a.cutPiece(x, a.ovalPts(cx + Math.cos(q) * fr * 0.62, cy + Math.sin(q) * fr * 0.62, fr * 0.64, fr * 0.43, q, 24, 0.1), [col[0], col[1], col[2] + (i % 2) * 10], r, sh, 18); }
    heart(x, cx, cy, fr * 0.34, r, o, o.white ? undefined : heartCol(hue));
  }
  function cosmos(x, cx, cy, fr, hue, r, o = {}) {     // broad petals with toothed tips
    const a = A(), n = fr < 9 ? 6 : 8, rot = o.rot ?? 0.2, pale = o.pale || 0, sh = o.sh || SH;
    for (let i = 0; i < n; i++) { const q = rot + (i / n) * TAU; a.cutPiece(x, wedgePts(cx + Math.cos(q) * fr * 0.1, cy + Math.sin(q) * fr * 0.1, fr * 0.92, fr * (n === 8 ? 0.6 : 0.76), q), tn(0.84 - (i % 2) * 0.015, 0.1, hue + (i % 2) * 8, pale), r, sh, 16); }
    heart(x, cx, cy, fr * 0.24, r, o, heartCol(hue));
  }
  function tulip(x, cx, cy, fr, hue, r, o = {}) {      // from the side: two petals closed round a third
    const a = A(), ang = o.ang ?? -Math.PI / 2, pale = o.pale || 0, sh = o.sh || SH, P = frameAt(cx, cy, ang);
    a.cutPiece(x, a.ovalPts(...P(fr * 0.16, 0), fr * 0.7, fr * 0.4, ang, 24, 0.38), tn(0.875, 0.08, hue + 14, pale), r, sh, 14);
    for (const sd of [-1, 1]) a.cutPiece(x, a.ovalPts(...P(-fr * 0.06, sd * fr * 0.33), fr * 0.64, fr * 0.34, ang + sd * 0.1, 24, 0.42), tn(0.8, 0.11, hue, pale), r, sh, 14);
  }
  // round petals, every other one laid first, round a dark heart in a ring of stamens
  function roundFlower(x, cx, cy, fr, hue, r, o, n, col, dark) {
    const a = A(), rot = o.rot ?? 0.4, pale = o.pale || 0, sh = o.sh || SH, wide = n <= 4;
    for (const i of [...Array(n).keys()].sort((p, q) => (p % 2) - (q % 2))) {
      const q = rot + (i / n) * TAU, d = fr * (wide ? 0.4 : 0.52);
      a.cutPiece(x, a.ovalPts(cx + Math.cos(q) * d, cy + Math.sin(q) * d, fr * (wide ? 0.62 : 0.5), fr * (wide ? 0.56 : 0.4), q, 24), tn(col[0] - (i % 2 ? 0 : 0.025), col[1], hue + (i % 2 ? 0 : -8), pale), r, sh, 16);
    }
    heart(x, cx, cy, fr * 0.2, r, o, [dark[0] + pale * 0.25, dark[1], dark[2]]);
    const m = fr < 9 ? 6 : 10;
    x.save(); x.fillStyle = a.ok(0.9, 0.11 * (1 - pale * 0.4), 95, 0.95);
    for (let i = 0; i < m; i++) { const q = rot + (i / m) * TAU; x.beginPath(); x.arc(cx + Math.cos(q) * fr * 0.3, cy + Math.sin(q) * fr * 0.3, Math.max(0.6, fr * 0.045), 0, 7); x.fill(); }
    x.restore();
  }
  const poppy = (x, cx, cy, fr, hue, r, o = {}) => roundFlower(x, cx, cy, fr, hue, r, o, 4, [0.8, 0.115], [0.45, 0.04, 300]);
  const anemone = (x, cx, cy, fr, hue, r, o = {}) => roundFlower(x, cx, cy, fr, hue, r, o, 6, [0.85, 0.085], [0.48, 0.05, 280]);
  function five(x, cx, cy, fr, hue, r, o = {}) {       // five round petals cut in one piece, a white eye
    const a = A(), pale = o.pale || 0, sh = o.sh || SH, rot = o.rot ?? 0.3;
    a.cutPiece(x, rosettePts(cx, cy, 5, fr * 0.45, fr, rot, 0.45), tn(0.83, 0.09, hue, pale), r, sh, 16);
    x.save(); x.fillStyle = "rgba(255,255,255,0.92)"; x.beginPath(); x.arc(cx, cy, fr * 0.3, 0, 7); x.fill();
    x.fillStyle = a.ok(0.86, 0.12 * (1 - pale * 0.4), 92); x.beginPath(); x.arc(cx, cy, Math.max(0.8, fr * 0.15), 0, 7); x.fill(); x.restore();
  }
  function bell(x, cx, cy, fr, hue, r, o = {}) {       // a bellflower from the side: a cup with three points at its rim
    const a = A(), ang = o.ang ?? -Math.PI / 2, pale = o.pale || 0, sh = o.sh || SH, P = frameAt(cx, cy, ang), L = fr * 1.7, Wd = fr * 0.72, out = [];
    const side = (sg) => bez([-L * 0.5, sg * Wd * 0.14], [-L * 0.3, sg * Wd * 0.75], [L * 0.05, sg * Wd * 0.6], [L * 0.32, sg * Wd * 0.98]);
    for (let i = 0; i <= 8; i++) out.push(P(...side(-1)(i / 8)));
    for (let i = 0; i < 5; i++) out.push(P(L * (i % 2 ? 0.34 : 0.5), -Wd * 0.98 + (Wd * 1.96 * (i + 1)) / 6));
    for (let i = 8; i >= 0; i--) out.push(P(...side(1)(i / 8)));
    a.cutPiece(x, out, tn(0.82, 0.095, hue, pale), r, sh, 16);
    for (const sd of [-1, 1]) a.cutPiece(x, a.leafPts(...P(-L * 0.52, 0), ang + sd * 0.7, fr * 0.5, fr * 0.14, 0, 6), tn(0.76, 0.08, 145, pale * 1.1), r, [sh[0] * 0.7, sh[1] * 0.7, sh[2]]);
  }
  function aster(x, cx, cy, fr, hue, r, o = {}) {      // two rings of narrow petals, each ring cut in one piece
    const a = A(), pale = o.pale || 0, sh = o.sh || SH, rot = o.rot ?? 0.1, n = fr < 9 ? 9 : 13;
    a.cutPiece(x, rosettePts(cx, cy, n, fr * 0.42, fr, rot, 0.9), tn(0.82, 0.1, hue, pale), r, sh, 16);
    a.cutPiece(x, rosettePts(cx, cy, n - 2, fr * 0.3, fr * 0.66, rot + 0.3, 0.9), tn(0.875, 0.08, hue + 14, pale), r, [sh[0] * 0.6, sh[1] * 0.6, sh[2] * 0.8], 16);
    heart(x, cx, cy, fr * 0.22, r, o, heartCol(hue));
  }
  function rose(x, cx, cy, fr, hue, r, o = {}) {       // rings of petals, smaller and paler toward the middle
    const a = A(), pale = o.pale || 0, sh = o.sh || SH, rot = o.rot ?? 0.5;
    [[5, 1, 0.8, 0.105, 0], [4, 0.72, 0.845, 0.09, 0.5], [3, 0.47, 0.885, 0.075, 1.1]].forEach(([n, k, L, C, dq], i) =>
      a.cutPiece(x, rosettePts(cx, cy, n, fr * k * 0.74, fr * k, rot + dq, 0.4), tn(L, C, hue + i * 6, pale), r, [sh[0] * (1 - i * 0.25), sh[1] * (1 - i * 0.25), sh[2]], 14));
    a.cutPiece(x, a.ovalPts(cx, cy, fr * 0.16, fr * 0.14, rot, 14), tn(0.78, 0.115, hue - 6, pale), r, [2, 0.8, sh[2] * 0.8], 14);
  }
  function lavender(x, cx, cy, fr, hue, r, o = {}) {   // a spike of florets up a stalk; (cx, cy) is its middle
    const a = A(), ang = o.ang ?? -Math.PI / 2, pale = o.pale || 0, sh = o.sh || SH, P = frameAt(cx, cy, ang), n = fr < 9 ? 3 : 4, s2 = [sh[0] * 0.7, sh[1] * 0.7, sh[2]];
    a.cutPiece(x, a.leafPts(...P(-fr * 1.05, 0), ang, fr * 1.9, fr * 0.07, 0, 8), tn(0.76, 0.085, 148, pale * 1.1), r, s2);
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
      const u = -fr * 0.35 + (i / n) * fr * 1.1, k = 1 - i * 0.12;
      a.cutPiece(x, a.ovalPts(...P(u + fr * 0.1, sd * fr * 0.2 * k), fr * 0.3 * k, fr * 0.19 * k, ang + sd * 0.55, 16, 0.2), tn(0.8 + (i % 2) * 0.03, 0.095, hue + (i % 2) * 14, pale), r, s2, 14);
    }
    a.cutPiece(x, a.ovalPts(...P(fr * 0.92, 0), fr * 0.28, fr * 0.18, ang, 16, 0.3), tn(0.84, 0.085, hue + 8, pale), r, s2, 14);
  }
  function clematis(x, cx, cy, fr, hue, r, o = {}) {   // six pointed petals, each with its rib
    const a = A(), pale = o.pale || 0, sh = o.sh || SH, rot = o.rot ?? 0.26, n = 6;
    for (let i = 0; i < n; i++) { const q = rot + (i / n) * TAU; a.cutPiece(x, a.leafPts(cx + Math.cos(q) * fr * 0.08, cy + Math.sin(q) * fr * 0.08, q, fr * 0.96, fr * 0.27, 0, 10), tn(0.82 + (i % 2) * 0.02, 0.095, hue + (i % 2) * 10, pale), r, sh, 16); }
    if (fr >= 9) {
      x.save(); x.strokeStyle = "rgba(255,255,255,0.6)"; x.lineWidth = fr < 20 ? 0.7 : 1; x.lineCap = "round"; x.beginPath();
      for (let i = 0; i < n; i++) { const q = rot + (i / n) * TAU; x.moveTo(cx + Math.cos(q) * fr * 0.3, cy + Math.sin(q) * fr * 0.3); x.lineTo(cx + Math.cos(q) * fr * 0.84, cy + Math.sin(q) * fr * 0.84); }
      x.stroke(); x.restore();
    }
    heart(x, cx, cy, fr * 0.2, r, o, [0.93, 0.075, 105]);
  }
  const SPECIES = { daisy, cosmos, tulip, poppy, anemone, five, bell, aster, rose, lavender, clematis };
  const ALL = ["daisy", "tulip", "five", "cosmos", "rose", "bell", "poppy", "aster", "lavender", "anemone", "clematis"];
  const SMALL = ["daisy", "five", "rose", "tulip", "poppy", "aster", "bell"];     // those that still read at a few px
  const SIDE = { tulip: 1, bell: 1, lavender: 1 };                                // seen from the side: they point somewhere
  function gardenBud(x, bx, by, ang, s, hue, r, o = {}) {   // a closed bud: a pointed oval in two sepals
    const a = A(), c = Math.cos(ang), sn = Math.sin(ang), pale = o.pale || 0, sh = o.sh || [3, 1.2, 0.14];
    a.cutPiece(x, a.ovalPts(bx + c * s * 0.58, by + sn * s * 0.58, s * 0.6, s * 0.34, ang, 22, 0.55), [0.82 + pale * 0.07, 0.1 * (1 - pale * 0.4), hue], r, sh);
    for (const d of [-0.55, 0.55]) a.cutPiece(x, a.leafPts(bx, by, ang + d, s * 0.62, s * 0.17, 0, 8), [0.76 + pale * 0.08, 0.08 * (1 - pale * 0.4), 145], r, sh);
  }
  function ovalPetal(x, cx, cy, s, rot, hue, r, pale = 0) {
    A().cutPiece(x, A().ovalPts(cx, cy, s, s * 0.62, rot, 22, 0.12), [0.84 + pale * 0.06, 0.09 * (1 - pale * 0.4), hue], r, [3, 1.2, 0.12], 18);
  }
  // ---------- leaves: 0 the vine's own, 1 lance, 2 round, 3 heart, 4 lobed, 5 a leaf of five leaflets
  function heartLeafPts(bx, by, ang, L) {
    const P = frameAt(bx, by, ang), out = [], W = L * 0.5;
    const s1 = (sg) => bez([L * 0.1, 0], [-L * 0.14, sg * W * 0.7], [L * 0.2, sg * W * 1.25], [L * 0.52, sg * W * 0.72]);
    const s2 = (sg) => bez([L * 0.52, sg * W * 0.72], [L * 0.7, sg * W * 0.42], [L * 0.86, sg * W * 0.14], [L, 0]);
    for (let i = 0; i < 10; i++) out.push(P(...s1(-1)(i / 10)));
    for (let i = 0; i <= 8; i++) out.push(P(...s2(-1)(i / 8)));
    for (let i = 7; i >= 0; i--) out.push(P(...s2(1)(i / 8)));
    for (let i = 9; i >= 1; i--) out.push(P(...s1(1)(i / 10)));
    return out;
  }
  function lobedLeafPts(bx, by, ang, L) {                // five lobes, as ivy; its corners rounded off twice
    const P = frameAt(bx, by, ang), half = [[0, 0], [-0.04, 0.16], [0.06, 0.4], [0.24, 0.3], [0.3, 0.2], [0.44, 0.44], [0.62, 0.3], [0.66, 0.16], [1, 0]];
    let pts = [...half.map(([u, v]) => [u, -v]), ...half.slice(1, -1).reverse()];
    for (let k = 0; k < 2; k++) { const nx = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; nx.push([0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]); }); pts = nx; }
    return pts.map(([u, v]) => P(u * L, v * L));
  }
  function leafV(x, kind, bx, by, ang, L, col, r, veins = true, sh = [5, 2, 0.16]) {
    const a = A(), P = frameAt(bx, by, ang);
    if (kind === 1) return leaf(x, bx, by, ang, L * 1.12, col, r, veins, sh, 0.22);
    if (kind === 2) return leaf(x, bx, by, ang, L * 0.86, col, r, veins, sh, 0.54);
    if (kind === 5 && L >= 13) {                         // a rachis, two pairs of leaflets, one at its tip
      a.cutPiece(x, a.leafPts(bx, by, ang, L * 0.74, L * 0.035, 0, 6), col, r, [sh[0] * 0.6, sh[1] * 0.6, sh[2]]);
      for (const [u, k] of [[0.26, 1], [0.52, 0.86]]) for (const sd of [-1, 1]) a.cutPiece(x, a.leafPts(...P(L * u, 0), ang + sd * 0.95, L * 0.42 * k, L * 0.14 * k, 0, 10), col, r, sh);
      a.cutPiece(x, a.leafPts(...P(L * 0.7, 0), ang, L * 0.4, L * 0.13, 0, 10), col, r, sh);
      return;
    }
    if ((kind === 3 || kind === 4) && L >= 9) {
      a.cutPiece(x, (kind === 3 ? heartLeafPts : lobedLeafPts)(bx, by, ang, L), col, r, sh);
      if (!veins || L < 14) return;
      x.save(); x.strokeStyle = "rgba(255,255,255,0.62)"; x.lineWidth = L < 24 ? 0.7 : 1; x.lineCap = "round"; x.beginPath();
      x.moveTo(...P(L * 0.14, 0)); x.lineTo(...P(L * 0.88, 0));
      for (const [u, tu, tv] of kind === 3 ? [[0.22, 0.34, 0.3], [0.4, 0.56, 0.24]] : [[0.16, 0.1, 0.3], [0.34, 0.44, 0.34]]) for (const sd of [-1, 1]) { x.moveTo(...P(L * u, 0)); x.lineTo(...P(L * tu, sd * L * tv)); }
      x.stroke(); x.restore();
      return;
    }
    return leaf(x, bx, by, ang, L, col, r, veins, sh);
  }
  // ---------- cherry blossom
  // a cherry petal: rounded, with a notch at its tip
  function notchPts(cx, cy, L, Wd, ang, n = 7) {
    const c = Math.cos(ang), s = Math.sin(ang), P = (u, v) => [cx + c * u - s * v, cy + s * u + c * v], out = [];
    const side = (sg) => bez([0, 0], [L * 0.3, sg * Wd * 0.78], [L * 0.86, sg * Wd * 0.82], [L, sg * Wd * 0.24]);
    for (let i = 0; i <= n; i++) out.push(P(...side(-1)(i / n)));
    out.push(P(L * 0.85, 0));
    for (let i = n; i >= 0; i--) out.push(P(...side(1)(i / n)));
    return out;
  }
  function blossom(x, cx, cy, fr, hue, r, o = {}) {    // five notched petals, a deeper heart, a few stamens; o.white, o.deep
    const a = A(), pale = o.pale || 0, deep = o.deep || 0, sh = o.sh || [3, 1.2, 0.14], rot = o.rot ?? r() * TAU;
    const L = o.white ? 0.975 : 0.935 + pale * 0.02 - deep * 0.045, C = o.white ? 0.012 : (0.045 + deep * 0.04) * (1 - pale * 0.45);
    for (let i = 0; i < 5; i++) { const q = rot + (i / 5) * TAU; a.cutPiece(x, notchPts(cx + Math.cos(q) * fr * 0.08, cy + Math.sin(q) * fr * 0.08, fr, fr * 0.56, q), [L - (i % 2) * 0.012, C, hue + (i % 2) * 6], r, sh, 14); }
    x.save(); x.fillStyle = a.ok(0.76 + pale * 0.1, 0.12 * (1 - pale * 0.5), 2, 0.8); x.beginPath();
    for (let i = 0; i < 10; i++) { const q = rot + (i / 10) * TAU + 0.314, k = i % 2 ? 0.11 : 0.34; x.lineTo(cx + Math.cos(q) * fr * k, cy + Math.sin(q) * fr * k); }
    x.closePath(); x.fill();
    if (fr >= 5) { x.fillStyle = a.ok(0.9, 0.12 * (1 - pale * 0.4), 95, 0.95); for (let i = 0; i < 5; i++) { const q = rot + (i / 5) * TAU + 0.314; x.beginPath(); x.arc(cx + Math.cos(q) * fr * 0.4, cy + Math.sin(q) * fr * 0.4, Math.max(0.55, fr * 0.06), 0, 7); x.fill(); } }
    x.restore();
  }
  function yae(x, cx, cy, fr, hue, r, o = {}) {        // a double blossom: a second, smaller ring of petals over the first
    const a = A(), pale = o.pale || 0, sh = o.sh || [3, 1.2, 0.14], rot = o.rot ?? r() * TAU;
    for (let i = 0; i < 6; i++) { const q = rot + (i / 6) * TAU; a.cutPiece(x, notchPts(cx + Math.cos(q) * fr * 0.1, cy + Math.sin(q) * fr * 0.1, fr * 0.96, fr * 0.5, q), [0.895 + pale * 0.03 - (i % 2) * 0.012, 0.08 * (1 - pale * 0.45), hue + (i % 2) * 6], r, sh, 14); }
    for (let i = 0; i < 5; i++) { const q = rot + 0.5 + (i / 5) * TAU; a.cutPiece(x, notchPts(cx + Math.cos(q) * fr * 0.04, cy + Math.sin(q) * fr * 0.04, fr * 0.6, fr * 0.36, q, 5), [0.94 + pale * 0.02, 0.048 * (1 - pale * 0.45), hue + 4], r, [sh[0] * 0.6, sh[1] * 0.6, sh[2] * 0.8], 14); }
    x.save(); x.fillStyle = a.ok(0.8 + pale * 0.08, 0.11 * (1 - pale * 0.5), 5, 0.85); x.beginPath(); x.arc(cx, cy, Math.max(0.8, fr * 0.12), 0, 7); x.fill(); x.restore();
  }
  function halfOpen(x, cx, cy, fr, hue, r, o = {}) {   // from the side, half open: three petals in a calyx
    const a = A(), ang = o.ang ?? -Math.PI / 2, pale = o.pale || 0, deep = o.deep || 0, sh = o.sh || [3, 1.2, 0.14], P = frameAt(cx, cy, ang), base = P(-fr * 0.55, 0);
    for (const d of [0, -0.5, 0.5]) a.cutPiece(x, notchPts(base[0], base[1], fr * (d ? 1.2 : 1.3), fr * 0.48, ang + d), [(d ? 0.925 : 0.95) + pale * 0.02 - deep * 0.035, (d ? 0.055 : 0.04) * (1 + deep * 0.6) * (1 - pale * 0.45), hue + (d ? 0 : 6)], r, sh, 14);
    for (const d of [-0.5, 0.5]) a.cutPiece(x, a.leafPts(base[0], base[1], ang + d, fr * 0.55, fr * 0.16, 0, 6), [0.68 + pale * 0.12, 0.075 * (1 - pale * 0.4), 28], r, [sh[0] * 0.7, sh[1] * 0.7, sh[2]]);
  }
  function cherryBud(x, bx, by, ang, s, hue, r, o = {}) {   // a round bud in a small red-brown calyx
    const a = A(), c = Math.cos(ang), sn = Math.sin(ang), pale = o.pale || 0, sh = o.sh || [2.5, 1, 0.13];
    a.cutPiece(x, a.ovalPts(bx + c * s * 0.5, by + sn * s * 0.5, s * 0.44, s * 0.36, ang, 20, 0.3), [0.86 + pale * 0.05, 0.085 * (1 - pale * 0.4), hue], r, sh, 14);
    for (const d of [-0.5, 0.5]) a.cutPiece(x, a.leafPts(bx, by, ang + d, s * 0.42, s * 0.13, 0, 6), [0.68 + pale * 0.12, 0.075 * (1 - pale * 0.4), 28], r, sh);
  }
  function notchPetal(x, cx, cy, s, rot, hue, r, pale = 0) {
    A().cutPiece(x, notchPts(cx - Math.cos(rot) * s * 0.5, cy - Math.sin(rot) * s * 0.5, s * 1.25, s * 0.66, rot, 6), [0.94 + pale * 0.015, 0.045 * (1 - pale * 0.4), hue], r, [2.5, 1, 0.11], 14);
  }
  // the four cherries: 0 somei (pale pink, five petals), 1 yae (double, deeper), 2 white, 3 open and half-open together
  const CHERRY = ["somei", "yae", "white", "half"];
  const noGreen = (h) => { h = mod(h, 360); return h > 95 && h < 190 ? (h < 142 ? 88 : 205) : h; };   // petals are never leaf-green
  const GARDEN = {
    id: "garden", stem: [0.76, 0.085, 148], stemW: 1, leafK: 1, leafy: 1, curl: true,
    greens: [[0.8, 0.085, 150], [0.82, 0.08, 168], [0.81, 0.085, 134]], pale: [[0.87, 0.055, 150], [0.89, 0.05, 168], [0.88, 0.055, 134]], paleStem: [0.85, 0.06, 148],
    hue: (c, k = 0) => noGreen(c.hue + [0, 28, -22, 45, -40][mod(k, 5)]),
    // a card's numbers choose its flowers (slot k of a card: its k-th kind) and its leaves
    tag: (c) => `${(c.sp || 0) % ALL.length}.${Math.floor((c.sp || 0) / 11) % 6}`,
    species(c, k, size) { const list = size < 7.5 ? SMALL : ALL; return list[mod((c.sp || 0) + k * 3, list.length)]; },
    cluster(x, cx, cy, size, c, k, r, o = {}) { const sp = o.sp || this.species(c, k, size); SPECIES[sp](x, cx, cy, size * (SIDE[sp] ? 1.12 : 1), this.hue(c, k), r, { rot: 0.3 + k, ...o }); },
    leaf(x, c, ...rest) { leafV(x, Math.floor((c.sp || 0) / 11) % 6, ...rest); },
    bud: gardenBud, petal: ovalPetal,
  };
  const SAKURA = {
    id: "sakura", stem: [0.6, 0.05, 42], stemW: 1.3, leafK: 0.7, leafy: 0.22, curl: false,
    greens: [[0.8, 0.075, 122], [0.82, 0.07, 138], [0.79, 0.075, 108]], pale: [[0.88, 0.045, 125], [0.9, 0.04, 140], [0.88, 0.045, 110]], paleStem: [0.8, 0.035, 45],
    hue: (c, k = 0) => [350, 358, 342, 4, 336][mod(k, 5)],                  // pinks, whatever the card's colour
    tag: (c) => `${(c.sp || 0) % 4}`,
    // one blossom of a card's cherry (cv); i: its place in a cluster (the first is the largest)
    one(x, cx, cy, fr, hue, r, o = {}, cv = 0, i = 0, k = 0) {
      if (cv === 1) yae(x, cx, cy, fr * 1.05, hue, r, o);
      else if (cv === 3 && i) halfOpen(x, cx, cy, fr * 0.95, hue, r, { deep: 1, ...o });
      else blossom(x, cx, cy, fr, hue, r, { deep: cv === 2 ? 0 : (k + i) % 3 === 1 ? 1 : 0, white: cv === 2, ...o });
    },
    cluster(x, cx, cy, size, c, k, r, o = {}) {        // two or three blossoms close together, the first the largest, and a bud
      const cv = o.cv ?? (c.sp || 0) % 4, q0 = r() * TAU, n = size > 7.5 ? 3 : 2;
      for (let i = n - 1; i >= 0; i--) { const q = q0 + i * 2.2, d = i ? size * 0.95 : 0; this.one(x, cx + Math.cos(q) * d, cy + Math.sin(q) * d, size * (i ? 0.72 : 1), this.hue(c, k + i), r, { ...o, ang: q }, cv, i, k); }
      if (size > 6) cherryBud(x, cx + Math.cos(q0 + 4.1) * size * 0.9, cy + Math.sin(q0 + 4.1) * size * 0.9, q0 + 4.1, size * 0.8, this.hue(c, k + 1), r, o);
    },
    leaf(x, c, ...rest) { leaf(x, ...rest); },
    bud: cherryBud, petal: notchPetal,
  };

  // ================================================================ arrangements
  // a vine that follows the rim round a corner: leaves lean out (small ones in, within the padding), flowers where asked
  function rimVine(x, c, F, o) {
    const P = rimPath(c.rad, o.top, o.left), r = rng(o.seed), s = o.s, sh = [3, 1.2, 0.14];
    stem(x, P.rim, (t) => (0.6 + 1.3 * s * Math.sin(Math.PI * clamp(t, 0, 1))) * F.stemW, F.stem, r, Math.max(30, Math.round(P.L / 3.2)), sh);
    const half = ((Math.PI / 4) * (c.rad + 2)) / P.L + 0.035;
    let k = 0;
    for (let d = (16 + r() * 10) * s; d < P.L - 10 * s; d += (23 + r() * 12) * s, k++) {
      const t = d / P.L;
      if (Math.abs(t - P.tc) < half) continue;        // the corner itself is kept for its flower
      const [px, py] = P.rim(t), out = k % 3 === 2 ? -1 : 1;
      const gdir = t < P.tc ? along(P.rim, t) + Math.PI : along(P.rim, t), turn = (t < P.tc ? -1 : 1) * out;
      if (out > 0) F.leaf(x, c, px, py, gdir + turn * (0.95 + r() * 0.3), (12 + r() * 5) * s, F.greens[k % 3], r, true, sh);
      else leaf(x, px, py, gdir + turn * (0.95 + r() * 0.3), 7 * s, F.greens[k % 3], r, true, sh);
    }
    tendril(x, ...P.rim(0), 0, -1, s); tendril(x, ...P.rim(1), Math.PI / 2, 1, s);
    const where = (w) => (w === "corner" ? P.tc : w === "end" ? 0.985 : w[0] === "x" ? P.atX(w[1] * s) : P.atY(w[1] * s));
    for (const [w, size, kk] of o.heads) { const t = where(w), [px, py] = P.rim(t), cn = w === "corner"; F.cluster(x, px + (cn ? -2 : t < P.tc ? 0 : -3) * s, py + (cn ? -2 : t < P.tc ? -3 : 0) * s, size * s, c, o.k0 + kk, r, { ang: cn ? -2.356 : t < P.tc ? -Math.PI / 2 : Math.PI }); }
    for (const [w, size, kk] of o.buds || []) { const t = where(w), [px, py] = P.rim(t); F.bud(x, px, py, t < P.tc ? -Math.PI / 2 - 0.35 : Math.PI - 0.35, size * s, F.hue(c, o.k0 + kk), r); }
  }
  // a branch along a curve: twigs first (they lie under it), then the branch, then what the twigs carry
  //   o.twigs: [t on the branch, side (+1 / -1), length, size of its cluster (0: a bud), colour index]
  function bough(x, pt, o, F, c, r) {
    const sh = o.sh || [3, 1.2, 0.14], ends = [], col = o.pale ? F.paleStem : F.stem;
    for (const [t, sd, len, size, k] of o.twigs) {
      const [px, py] = pt(t), q = along(pt, t) + sd * (0.75 + r() * 0.35), ex = px + Math.cos(q) * len, ey = py + Math.sin(q) * len;
      const tw = bez([px, py], [px + Math.cos(q - sd * 0.3) * len * 0.4, py + Math.sin(q - sd * 0.3) * len * 0.4], [ex - Math.cos(q + sd * 0.25) * len * 0.3, ey - Math.sin(q + sd * 0.25) * len * 0.3], [ex, ey]);
      stem(x, tw, (u) => o.w1 * (1.15 - 0.45 * u), col, r, 12, sh);
      ends.push([ex, ey, q, size, k]);
    }
    stem(x, pt, (u) => o.w0 + (o.w1 - o.w0) * u, col, r, o.n || 40, sh);
    for (const [t, sd, L] of o.leaves || []) { const [px, py] = pt(t); leaf(x, px, py, along(pt, t) + sd * 0.9, L, (o.pale ? F.pale : F.greens)[Math.round(t * 7) % 3], r, L >= 14, sh); }
    for (const [ex, ey, q, size, k] of ends) size ? F.cluster(x, ex, ey, size, c, o.k0 + k, r, o.pale ? { pale: 1, sh } : {}) : F.bud(x, ex, ey, q, o.bud || 7, F.hue(c, o.k0 + k), r, o.pale ? { pale: 1, sh } : {});
  }
  // a few loose petals scattered in a region: [x0, y0, x1, y1], n of them
  function scatter(x, F, c, r, box, n, size, k0, pale = 0) {
    for (let i = 0; i < n; i++) F.petal(x, box[0] + r() * (box[2] - box[0]), box[1] + r() * (box[3] - box[1]), size * (0.75 + r() * 0.5), r() * TAU, F.hue(c, k0 + i), r, pale);
  }

  // ================================================================ borders (the "out" layer)
  const BIG = 1.12;                                    // a border's size on a card of its own (a tight grid card keeps its own)
  const borders = (F) => ({
    // 1 · a garland round a corner (garden) / a bough over a corner (sakura)
    garland: {
      places: [["tl", "br"], ["tr", "bl"], ["tl"], ["tr"]], tight: [["tl"]],
      make(c, place) {
        const s = c.sz(c.tight ? 0.62 : 1.1 * BIG), k0 = c.pick(5, 3);
        return place.map((z, j) => {
          const ss = j ? s * 0.82 : s, arr = c.pick(3, 20 + j), seed = 101 + c.v * 7 + arr * 31 + j * 97;
          if (F.id === "sakura") {
            const len = [150, 118, 176][arr] * ss;
            return piece("out", `bough-${F.tag(c)}-${k0}-${arr}-${ss}-${seed}`, z, [-40 * ss, -34 * ss, len + 44 * ss, 46 * ss], (x) => {
              const r = rng(seed), pt = bez([-34 * ss, 10 * ss], [4 * ss, -14 * ss], [len * 0.5, 2 * ss], [len, -7 * ss]);
              bough(x, pt, { w0: 2.5 * ss, w1: 0.8 * ss, k0, bud: 7 * ss, n: 44,
                twigs: [[0.2, -1, 15 * ss, 8 * ss, 0], [0.42, 1, 12 * ss, 0, 1], [0.58, -1, 17 * ss, 6.4 * ss, 2], [0.8, 1, 10 * ss, 0, 3], [0.97, -1, 9 * ss, 5.6 * ss, 4]].filter((_, i) => arr !== 1 || i !== 3),
                leaves: [[0.34, -1, 9 * ss], [0.7, 1, 8 * ss]] }, F, c, r);
              scatter(x, F, c, r, [len + 8 * ss, -15 * ss, len + 36 * ss, -4 * ss], 3, 3.2 * ss, k0 + 1);
            });
          }
          const top = [150, 112, 172][arr] * ss, left = [100, 132, 58][arr] * ss;
          return piece("out", `garland-${F.tag(c)}-${c.hue}-${k0}-${arr}-${ss}-${c.rad}-${seed}`, z, [-34 * ss, -26 * ss, top + 16 * ss, left + 16 * ss], (x) =>
            rimVine(x, c, F, { top, left, s: ss, seed, k0, heads: [["corner", 10, 0], [["x", [46, 60, 84][arr]], 6, 1]], buds: [[["y", [46, 62, 34][arr]], 9, 2]] }));
        });
      },
    },
    // 2 · a vine up one side from a corner (garden) / a branch along one side (sakura)
    vine: {
      places: [["bl"], ["br"], ["tl"], ["tr"]], tight: [["bl"]],
      make(c, place) {
        const s = c.sz(c.tight ? 0.62 : BIG), k0 = c.pick(5, 4), z = place[0], len = clamp(c.H * 0.62, 70, 190) * (c.tight ? 0.7 : 1), seed = 211 + c.v * 11 + (c.i % 4) * 3;
        if (F.id === "sakura") return [piece("out", `sidebough-${F.tag(c)}-${k0}-${Math.round(len)}-${s}-${seed}`, z, [-36 * s, -30 * s, 30 * s, len + 20 * s], (x) => {
          const r = rng(seed), pt = bez([8 * s, -26 * s], [-12 * s, len * 0.25], [3 * s, len * 0.6], [-6 * s, len]);
          bough(x, pt, { w0: 2.4 * s, w1: 0.8 * s, k0, bud: 7 * s, n: 44,
            twigs: [[0.24, 1, 15 * s, 7.6 * s, 0], [0.45, -1, 9 * s, 0, 1], [0.62, 1, 16 * s, 6.2 * s, 2], [0.82, -1, 8 * s, 0, 3], [0.98, 1, 10 * s, 5.4 * s, 4]], leaves: [[0.36, 1, 9 * s]] }, F, c, r);
        })];
        return [piece("out", `vine-${F.tag(c)}-${c.hue}-${k0}-${Math.round(len)}-${s}-${c.rad}-${seed}`, z, [-30 * s, -22 * s, 56 * s, len + 22 * s], (x) =>
          rimVine(x, c, F, { top: 36 * s, left: len, s, seed, k0, heads: [["end", 9, 0], [["y", (len * 0.46) / s], 6, 1]], buds: [[["y", (len * 0.76) / s], 8, 2]] }))];
      },
    },
    // 3 · a posy tucked behind a top corner: its flowers peek out over the rim
    tucked: {
      places: [["tr"], ["tl"]], tight: [["tr"]],
      make(c, place) {
        const s = c.sz(c.tight ? 0.7 : (c.narrow ? 0.9 : 1.15) * BIG), k0 = c.pick(5, 5), seed = 307 + c.v * 13, dx = c.narrow ? 6 : 0;
        return [piece("out", `tucked-${F.id}-${F.tag(c)}-${c.hue}-${k0}-${s}-${c.rad}-${seed}`, place[0], [-40 * s, -32 * s, 34 * s, 30 * s], (x) => {
          const r = rng(seed), T = [18 * s, 20 * s], heads = [[-12 * s + dx, -11 * s, 9.5, 0], [10 * s + dx, -15 * s, 6.4, 1], [-22 * s, 6 * s, 7, 2]].slice(0, c.narrow ? 2 : 3);
          const sts = heads.map(([hx, hy]) => bez(T, [T[0] + (hx - T[0]) * 0.3, T[1] + (hy - T[1]) * 0.6], [hx + 5 * s, hy + 8 * s], [hx, hy]));
          sts.forEach((st, i) => {
            stem(x, st, (t) => (1.5 - 0.5 * t) * F.stemW, F.stem, r, 20, [3, 1.2, 0.14]);
            if (F.leafy > 0.5 || i === 0) { const [lx, ly] = st(0.66); F.leaf(x, c, lx, ly, along(st, 0.66) + (i % 2 ? 1 : -1) * 1.05, 13 * s * F.leafK, F.greens[i % 3], r, true, [3, 1.2, 0.14]); }
          });
          heads.forEach(([hx, hy, size, k], i) => (i === 2 ? F.bud(x, hx, hy, along(sts[2], 1), 9 * s, F.hue(c, k0 + k), r) : F.cluster(x, hx, hy, size * s, c, k0 + k, r, { ang: along(sts[i], 1) })));
          behind(x, c.rad);
        })];
      },
    },
    // 4 · a tuft of small flowers growing on the top edge (garden) / a twig in blossom lying on it (sakura)
    blooms: {
      places: [["tm"]], tight: [["tm"]],
      make(c) {
        const s = c.sz(c.tight ? 0.7 : BIG), k0 = c.pick(5, 6), seed = 401 + c.v * 17 + (c.i % 3), at = Math.round(c.W * [0.27, 0.5, 0.72][c.pick(3, 8)]);
        return [piece("out", `blooms-${F.id}-${F.tag(c)}-${c.hue}-${k0}-${s}-${seed}`, { edge: "t", at }, [-50 * s, -32 * s, 50 * s, 9 * s], (x) => {
          const r = rng(seed);
          if (F.id === "sakura") {
            const pt = bez([-40 * s, 1 * s], [-16 * s, -9 * s], [12 * s, 1 * s], [38 * s, -6 * s]);
            bough(x, pt, { w0: 1.9 * s, w1: 0.7 * s, k0, bud: 6.5 * s, n: 30, twigs: [[0.3, -1, 11 * s, 7 * s, 0], [0.62, -1, 13 * s, 5.8 * s, 1], [0.9, -1, 7 * s, 0, 2]] }, F, c, r);
            return;
          }
          const n = 3 + (seed % 2);
          for (let i = 0; i < 9; i++) leaf(x, (-38 + i * 9.6 + r() * 6) * s, 3, -Math.PI / 2 + (r() - 0.5) * 0.9, (8 + r() * 7) * s, F.greens[i % 3], r, false, [2, 0.8, 0.1], 0.2);
          for (let i = 0; i < n; i++) {
            const px = (-30 + (60 * i) / (n - 1) + (r() - 0.5) * 6) * s, hgt = (11 + r() * 8) * s, q = -Math.PI / 2 + (r() - 0.5) * 0.5, hx = px + Math.cos(q) * hgt, hy = 3 + Math.sin(q) * hgt;
            stem(x, (t) => [px + (hx - px) * t, 3 + (hy - 3) * t], () => 0.8, F.stem, r, 8, [2, 0.8, 0.1]);
            if (i % 3 === 2) F.bud(x, hx, hy, q, 8.5 * s, F.hue(c, k0 + i), r); else F.cluster(x, hx, hy, (6 + r() * 1.4) * s, c, k0 + i, r, { n: 5, rot: r() * 3, ang: q, sh: [2.5, 1, 0.13] });
          }
        })];
      },
    },
    // 5 · washi tape across two opposite corners, a pressed sprig under the first
    tapes: {
      places: [["tl", "br"], ["tr", "bl"]], tight: [["tl"]],
      make(c, place) {
        const s = c.sz(c.tight ? 0.75 : BIG), k0 = c.pick(5, 9), seed = 503 + c.v * 19, pat = c.pick(3, 10);
        return place.map((z, j) => piece("out", `tape-${F.id}-${F.tag(c)}-${c.hue}-${k0}-${pat}-${s}-${j}-${seed}`, z, [-28 * s, -28 * s, (j ? 34 : 92) * s, 36 * s], (x) => {
          const r = rng(seed + j), hue = F.id === "sakura" ? [350, 20, 330][pat] : c.hue + [35, -30, 60][pat];
          if (!j) {                                      // the sprig, held by the tape
            const st = bez([4 * s, 3 * s], [28 * s, -6 * s], [50 * s, 1 * s], [70 * s, -5 * s]);
            if (F.id === "sakura") bough(x, st, { w0: 1.6 * s, w1: 0.6 * s, k0, bud: 6 * s, n: 28, twigs: [[0.5, -1, 9 * s, 0, 1], [0.97, -1, 5 * s, 6.4 * s, 0]] }, F, c, r);
            else {
              stem(x, st, (t) => 1.3 - 0.5 * t, F.stem, r, 26, [3, 1.2, 0.14]);
              for (const [t, sd, L] of [[0.3, -1, 12], [0.52, 1, 9], [0.74, -1, 10]]) { const [px, py] = st(t); F.leaf(x, c, px, py, along(st, t) + sd * 0.95, L * s, F.greens[Math.round(t * 9) % 3], r, true, [3, 1.2, 0.14]); }
              F.cluster(x, 72 * s, -6 * s, 6.8 * s, c, k0, r, { n: 5, rot: 0.4, ang: -0.25 });
            }
          }
          tape(x, 4 * s, 4 * s, 50 * s, 13 * s, -Math.PI / 4, A().ok(0.91, 0.05, hue, 0.8), pat === 1 ? 7 : 0);
        }));
      },
    },
    // 6 · a paper butterfly on the rim (garden) / loose petals drifting past a corner (sakura)
    butterfly: {
      places: F.id === "sakura" ? [["br"], ["bl"], ["tr"]] : [["tm"], ["rm"], ["tm"]], tight: F.id === "sakura" ? [["tr"]] : [["tm"]], narrow: F.id === "sakura" ? null : [["tm"]],
      make(c, place) {
        const s = c.sz(c.tight ? 0.72 : BIG), k0 = c.pick(5, 12), seed = 601 + c.v * 23 + (c.i % 5);
        if (F.id === "sakura") return [piece("out", `drift-${k0}-${s}-${seed}`, place[0], [-36 * s, -32 * s, 120 * s, 60 * s], (x) => {
          const r = rng(seed);
          for (let i = 0; i < 11; i++) { const t = i / 10 + (r() - 0.5) * 0.08, q = -2.6 + t * 2.2, d = (26 + r() * 22) * s; F.petal(x, 30 * s + Math.cos(q) * d * 1.9, 26 * s + Math.sin(q) * d, (3.6 + r() * 2.6) * s, r() * TAU, F.hue(c, k0 + i), r); }
        })];
        const z = place[0], tilt = [-0.35, 0.3, 0.12][c.pick(3, 13)], hue = F.hue(c, k0);
        const spot = z === "tm" ? { edge: "t", at: Math.round(c.W * [0.3, 0.62, 0.8][c.pick(3, 14)]) } : { edge: "r", at: Math.round(clamp(c.H * 0.34, 34, 90)) };
        if (c.pick(3, 15) === 2) return [piece("out", `bee-${tilt}-${s}-${seed}`, spot, [-22 * s, -27 * s, 26 * s, 8 * s], (x) => {
          const r = rng(seed), a = A();                  // a paper bee, the way it came dotted behind it
          x.translate(0, -10 * s); x.rotate(tilt * 0.6);
          x.save(); x.setLineDash([1.5, 3.5]); x.strokeStyle = a.ok(0.58, 0.04, 80, 0.55); x.lineWidth = 0.9; x.lineCap = "round"; x.beginPath(); x.moveTo(8 * s, 1 * s); x.bezierCurveTo(17 * s, 7 * s, 23 * s, -5 * s, 14 * s, -7 * s); x.stroke(); x.restore();
          for (const sd of [-1, 1]) a.cutPiece(x, a.ovalPts(sd * 3 * s - 0.5 * s, -5.4 * s, 5.4 * s, 3.1 * s, sd > 0 ? -0.95 : -2.2, 18, 0.1), [0.955, 0.02, 225], r, [2.5, 1, 0.12], 10);
          a.cutPiece(x, a.ovalPts(0, 0, 6.4 * s, 4.2 * s, 0, 22), [0.88, 0.115, 92], r, [3, 1.2, 0.14], -16);
          x.save(); x.strokeStyle = a.ok(0.42, 0.03, 70, 0.9); x.lineWidth = 1.5 * s; x.lineCap = "round";
          for (const u of [-1.5, 1.7]) { x.beginPath(); x.moveTo(u * s, -3.2 * s); x.quadraticCurveTo((u + 0.9) * s, 0, u * s, 3.2 * s); x.stroke(); }
          x.restore();
          a.cutPiece(x, a.ovalPts(-7.4 * s, 0, 2.6 * s, 2.4 * s, 0, 14), [0.5, 0.03, 70], r, [2, 0.8, 0.12], 0);
        })];
        return [piece("out", `fly-${hue}-${tilt}-${s}-${seed}`, spot, [-24 * s, -28 * s, 24 * s, 10 * s], (x) => {
          const r = rng(seed), a = A();
          x.translate(0, -5 * s); x.rotate(tilt);
          for (const sd of [-1, 1]) {
            a.cutPiece(x, a.ovalPts(sd * 7.5 * s, -5.5 * s, 8.6 * s, 6 * s, sd > 0 ? -0.55 : Math.PI + 0.55, 22, 0.22), [0.86, 0.085, hue], r, [3, 1.2, 0.14], 20);
            a.cutPiece(x, a.ovalPts(sd * 5.6 * s, 3.6 * s, 5.6 * s, 4.6 * s, sd > 0 ? 0.6 : Math.PI - 0.6, 20, 0.15), [0.9, 0.07, hue + 30], r, [3, 1.2, 0.14], -20);
          }
          x.fillStyle = a.ok(0.5, 0.04, 60); x.beginPath(); x.ellipse(0, -1 * s, 1.35 * s, 6.6 * s, 0, 0, 7); x.fill();
          x.strokeStyle = a.ok(0.5, 0.04, 60, 0.85); x.lineWidth = 0.8; x.lineCap = "round";
          for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(sd * 0.6 * s, -7 * s); x.quadraticCurveTo(sd * 3 * s, -11 * s, sd * 5.6 * s, -12.6 * s); x.stroke(); }
        })];
      },
    },
  });

  // ================================================================ backgrounds (the "in" layer)
  const pen = (x, col, w = 1.1) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = "round"; x.lineJoin = "round"; };
  const curve = (x, pts) => { x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i + 2 < pts.length; i += 3) x.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]); x.stroke(); };
  const bgs = (F) => ({
    // 1 · a pressed spray lying along the foot, its flower in the widest gap of the last row
    spray: {
      make(c) {
        const W = c.W, f = c.gap.foot, Hh = 150, dir = c.pick(2, 30) ? 1 : -1, k0 = c.pick(5, 31), seed = 55 + c.v * 13, sh = [4, 1.4, 0.1];
        return [raw(`spray-${F.id}-${F.tag(c)}-${c.hue}-${k0}-${dir}-${W}-${f.off}-${f.dy}-${f.ok}-${c.tight}-${seed}`, "bl", W, Hh, (x) => {
          const r = rng(seed), hx = W - f.off, hy = Hh - f.dy, run = Math.min((dir > 0 ? W - hx : hx) + 24, 360);
          if (dir < 0) { x.translate(2 * hx, 0); x.scale(-1, 1); }   // the same spray, coming from the left
          const main = bez([hx + run, hy + 30], [hx + run * 0.7, hy + 36], [hx + run * 0.34, hy + 26], [hx, hy]);
          if (F.id === "sakura") {
            bough(x, main, { w0: 2.6, w1: 1, k0, pale: 1, sh, bud: 8, n: 60, twigs: [[0.22, -1, 26, 9, 1], [0.4, 1, 16, 0, 2], [0.56, -1, 30, 10, 3], [0.76, 1, 14, 0, 4], [0.88, -1, 18, 7, 2]], leaves: [[0.3, 1, 16], [0.68, -1, 14]] }, F, c, r);
            F.cluster(x, hx, hy, c.tight ? 11 : 13, c, k0, r, { pale: 1, sh });
            scatter(x, F, c, r, [hx - 70, hy - 26, hx - 16, hy + 22], 3, 5, k0, 1);
            return;
          }
          const side = bez(main(0.4), [hx + run * 0.52, hy - 6], [hx + run * 0.44, hy - 28], [hx + run * 0.38, hy - 40]);
          const twig = bez(main(0.7), [hx + 70, hy + 40], [hx + 40, hy + 44], [hx + 10, hy + 38]);
          stem(x, side, (q) => 1.5 - 0.6 * q, F.paleStem, r, 30, sh); stem(x, twig, (q) => 1.3 - 0.5 * q, F.paleStem, r, 24, sh); stem(x, main, (q) => 2.2 - 1.0 * q, F.paleStem, r, 70, sh);
          [[0.16, -1, 34], [0.3, 1, 30], [0.52, -1, 28], [0.74, 1, 24], [0.86, -1, 20]].forEach(([q, sd, Lf], i) => { const [qx, qy] = main(q); F.leaf(x, c, qx, qy, along(main, q) + sd * (0.9 + r() * 0.25), Lf * (c.tight ? 0.8 : 1), F.pale[i % 3], r, true, sh); });
          { const [qx, qy] = side(0.55); F.leaf(x, c, qx, qy, along(side, 0.55) - 1.1, 20, F.pale[1], r, true, sh); }
          F.cluster(x, hx, hy, c.tight ? 16 : 20, c, k0, r, { n: 6, rot: 0.2, pale: 1, sh, ang: along(main, 1) });
          F.cluster(x, ...side(1), 12, c, k0 + 1, r, { n: 5, rot: 0.6, pale: 1, sh, ang: along(side, 1) });
          F.bud(x, ...twig(1), along(twig, 1), 11, F.hue(c, k0 + 2), r, { pale: 1, sh });
          scatter(x, F, c, r, [hx - 60, hy - 24, hx - 22, hy + 20], 2, 6, k0, 1);
        }, { op: 0.75, k: 0.17 })];
      },
    },
    // 2 · a watercolour wash in a corner, with a couple of pressed leaves (garden) or blossoms (sakura)
    wash: {
      make(c) {
        const s = c.tight ? 0.7 : 1, z = free(c, [["tr", "bl", "br"], ["bl", "tr", "br"], ["br", "tr", "bl"]][c.pick(3, 32)], 230 * s, 130 * s), k0 = c.pick(5, 33), seed = 71 + c.v * 5, sh = [4, 1.4, 0.1];
        return [piece("in", `wash-${F.id}-${F.tag(c)}-${c.hue}-${k0}-${s}-${seed}`, z, [0, 0, 230 * s, 130 * s], (x) => {
          const r = rng(seed), a = A(), hue = F.hue(c, k0);
          for (let i = 0; i < 3; i++) a.wash(x, a.ellipsePts((62 + i * 34) * s, (34 + i * 14) * s, (74 - i * 12) * s, (38 - i * 6) * s, -0.25 + i * 0.3, 12, 0.2, r), a.rgbOf(0.9 - i * 0.01, F.id === "sakura" ? 0.05 : 0.07, hue + i * (F.id === "sakura" ? 8 : 24)), r, 5, 0.075, 3, 0);
          if (F.id === "sakura") { F.cluster(x, 44 * s, 38 * s, 11 * s, c, k0, r, { pale: 1, sh }); scatter(x, F, c, r, [70 * s, 30 * s, 150 * s, 76 * s], 4, 5 * s, k0, 1); return; }
          F.leaf(x, c, 28 * s, 60 * s, -0.5, 30 * s, F.pale[0], r, true, sh); F.leaf(x, c, 30 * s, 62 * s, 0.25, 24 * s, F.pale[1], r, true, sh);
          F.cluster(x, 30 * s, 56 * s, 10 * s, c, k0, r, { n: 5, rot: 0.5, pale: 1, sh, ang: -2.2 });
          scatter(x, F, c, r, [84 * s, 40 * s, 150 * s, 78 * s], 2, 5.5 * s, k0 + 1, 1);
        }, { op: 0.8, k: 0.17, f: 8 })];
      },
    },
    // 3 · petals drifting down one side of the card and along its foot
    petals: {
      make(c) {
        const W = c.W, H = c.H, right = !c.has("tr") && !c.has("br") ? c.pick(3, 34) !== 0 : c.has("tl") || c.has("bl"), k0 = c.pick(5, 35), seed = 83 + c.v * 7 + (c.i % 4);
        return [raw(`petals-${F.id}-${F.tag(c)}-${c.hue}-${k0}-${right}-${W}x${H}-${seed}`, right ? "tr" : "tl", W, H + 12, (x) => {
          const r = rng(seed), n = c.tight ? 7 : 13;
          if (!right) { x.translate(W, 0); x.scale(-1, 1); }
          // image px with the origin at the card's left: down the side strip, then along the foot
          for (let i = 0; i < n; i++) {
            const t = (i + r() * 0.8) / n, along2 = t < 0.6;
            const px = along2 ? W - 6 - r() * 26 - 34 * Math.pow(1 - t / 0.6, 2) : W - 30 - ((t - 0.6) / 0.4) * W * 0.5 - r() * 20;
            const py = along2 ? 14 + (t / 0.6) * (H - 40) + r() * 10 : H - 10 - r() * 22;
            F.petal(x, px, py, (4.4 + r() * 3.4) * (c.tight ? 0.85 : 1), r() * TAU, F.hue(c, k0 + i), r, 1);
          }
          if (F.id === "garden") for (let i = 0; i < 2; i++) F.cluster(x, W - 16 - r() * 26, H * (0.3 + 0.4 * i) + r() * 20, 5.6, c, k0 + i, r, { n: 5, pale: 1, sh: [3, 1.2, 0.1] });
        }, { op: 0.9, k: 0.2 })];
      },
    },
    // 4 · a botanical line drawing in the foot's gap: a tulip, a daisy or a leafy sprig (garden) / a cherry twig (sakura)
    line: {
      make(c) {
        const W = c.W, f = c.gap.foot, Hh = 112, sp = c.pick(6, 36), seed = 97 + c.v * 3, hue = F.id === "sakura" ? 352 : c.hue;
        return [raw(`line-${F.id}-${hue}-${sp}-${W}-${f.off}-${seed}`, "bl", W, Hh, (x) => {
          const r = rng(seed), a = A(), bx = W - f.off + (f.ok ? 0 : 40), by = Hh + 4, jit = () => (r() - 0.5) * 1.6;
          pen(x, a.ok(0.56, 0.085, hue, 0.62), 1.15);
          x.translate(bx, by);
          if (F.id === "sakura") {                       // a twig with three blossoms and two buds, in outline
            curve(x, [[14, 0], [6, -24], [-10, -44], [-4, -70], [0, -84], [10, -92], [20, -98]]);
            curve(x, [[-6, -40], [-20, -46], [-30, -58], [-34, -72]]); curve(x, [[2, -20], [14, -28], [22, -36], [26, -48]]);
            const flower = (fx, fy, fr, rot) => { for (let i = 0; i < 5; i++) { const q = rot + (i / 5) * TAU, c1 = q - 0.42, c2 = q + 0.42; x.beginPath(); x.moveTo(fx, fy); x.bezierCurveTo(fx + Math.cos(c1) * fr * 0.8, fy + Math.sin(c1) * fr * 0.8, fx + Math.cos(c1) * fr * 1.1, fy + Math.sin(c1) * fr * 1.1, fx + Math.cos(q) * fr * 0.9, fy + Math.sin(q) * fr * 0.9); x.bezierCurveTo(fx + Math.cos(c2) * fr * 1.1, fy + Math.sin(c2) * fr * 1.1, fx + Math.cos(c2) * fr * 0.8, fy + Math.sin(c2) * fr * 0.8, fx, fy); x.stroke(); }
              x.beginPath(); x.arc(fx, fy, 1.2, 0, 7); x.stroke(); };
            flower(-36, -80, 11, 0.3); flower(22, -106 + 4, 10, 1.1); flower(28, -56, 9, 2.0);
            for (const [ux, uy, q] of [[-12, -60, -2.4], [8, -90, -1.2]]) { x.beginPath(); x.ellipse(ux + Math.cos(q) * 6, uy + Math.sin(q) * 6, 4.2, 2.8, q, 0, 7); x.stroke(); x.beginPath(); x.moveTo(ux, uy); x.lineTo(ux + Math.cos(q) * 2.5, uy + Math.sin(q) * 2.5); x.stroke(); }
            return;
          }
          if (sp === 0) {                                // a tulip
            curve(x, [[0, 0], [2 + jit(), -26], [-6, -48], [-2, -66]]);
            curve(x, [[-2, -66], [-16, -70], [-18, -88], [-8, -100], [-6, -90], [-2, -84], [-2, -100], [2, -84], [6, -90], [8, -100], [18, -88], [14, -70], [-2, -66]]);
            curve(x, [[0, -6], [-22, -16], [-32, -40], [-28, -62], [-18, -44], [-8, -26], [0, -6]]);
            curve(x, [[1, -4], [18, -12], [30, -30], [30, -50], [20, -36], [10, -22], [1, -4]]);
          } else if (sp === 1) {                         // a daisy
            curve(x, [[0, 0], [-4 + jit(), -24], [6, -46], [0, -68]]);
            for (let i = 0; i < 10; i++) { const q = (i / 10) * TAU + 0.2, c1 = q - 0.24, c2 = q + 0.24, fy = -76; x.beginPath(); x.moveTo(Math.cos(q) * 4.5, fy + Math.sin(q) * 4.5); x.bezierCurveTo(Math.cos(c1) * 13, fy + Math.sin(c1) * 13, Math.cos(c1) * 17, fy + Math.sin(c1) * 17, Math.cos(q) * 17.5, fy + Math.sin(q) * 17.5); x.bezierCurveTo(Math.cos(c2) * 17, fy + Math.sin(c2) * 17, Math.cos(c2) * 13, fy + Math.sin(c2) * 13, Math.cos(q) * 4.5, fy + Math.sin(q) * 4.5); x.stroke(); }
            x.beginPath(); x.arc(0, -76, 4.5, 0, 7); x.stroke();
            curve(x, [[-1, -22], [-14, -26], [-22, -36], [-24, -46], [-14, -40], [-6, -32], [-1, -22]]);
            curve(x, [[2, -36], [12, -38], [20, -46], [22, -54], [14, -50], [6, -44], [2, -36]]);
          } else if (sp === 2) {                         // a leafy sprig
            curve(x, [[0, 0], [-6, -30], [4, -60], [-4, -94]]);
            const st = bez([0, 0], [-6, -30], [4, -60], [-4, -94]);
            for (let i = 0; i < 7; i++) { const t = 0.16 + i * 0.12, [px, py] = st(t), sd = i % 2 ? 1 : -1, q = along(st, t) + sd * 0.9, L = 19 - i * 1.4; x.beginPath(); x.moveTo(px, py); x.bezierCurveTo(px + Math.cos(q - 0.5) * L * 0.5, py + Math.sin(q - 0.5) * L * 0.5, px + Math.cos(q - 0.2) * L, py + Math.sin(q - 0.2) * L, px + Math.cos(q) * L, py + Math.sin(q) * L); x.bezierCurveTo(px + Math.cos(q + 0.2) * L, py + Math.sin(q + 0.2) * L, px + Math.cos(q + 0.5) * L * 0.5, py + Math.sin(q + 0.5) * L * 0.5, px, py); x.stroke(); }
            x.beginPath(); x.ellipse(-4.5, -100, 3.4, 5.4, -0.08, 0, 7); x.stroke();
          } else if (sp === 3) {                         // lily of the valley: an arching stem, three bells, two broad leaves
            curve(x, [[0, 0], [-4, -30], [-6, -62], [6, -82], [14, -94], [26, -94], [33, -82]]);
            for (const [px, py] of [[9, -85], [20, -92], [31, -85]]) {
              x.beginPath(); x.moveTo(px, py); x.lineTo(px, py + 4); x.stroke();
              x.beginPath(); x.moveTo(px - 5, py + 12); x.bezierCurveTo(px - 6, py + 3, px + 6, py + 3, px + 5, py + 12); x.quadraticCurveTo(px + 2.5, py + 10, px, py + 12.6); x.quadraticCurveTo(px - 2.5, py + 10, px - 5, py + 12); x.stroke();
            }
            curve(x, [[0, -2], [-26, -18], [-30, -52], [-14, -78], [-10, -50], [-6, -24], [0, -2]]);
            curve(x, [[2, -2], [22, -14], [30, -40], [22, -62], [16, -40], [8, -20], [2, -2]]);
          } else if (sp === 4) {                         // a poppy: an open cup, its stamens, a nodding bud
            curve(x, [[0, 0], [3, -28], [-5, -52], [0, -74]]);
            curve(x, [[0, -74], [-20, -72], [-25, -96], [-12, -105], [-7, -96], [-3, -88], [0, -80]]);
            curve(x, [[0, -74], [20, -72], [25, -96], [12, -105], [7, -96], [3, -88], [0, -80]]);
            curve(x, [[-12, -105], [-4, -111], [4, -111], [12, -105]]);
            x.beginPath(); x.arc(0, -86, 3.2, 0, 7); x.stroke();
            for (let i = 0; i < 7; i++) { const q = -Math.PI + (i / 6) * Math.PI; x.beginPath(); x.moveTo(Math.cos(q) * 4.6, -86 + Math.sin(q) * 4.6); x.lineTo(Math.cos(q) * 8, -86 + Math.sin(q) * 8); x.stroke(); }
            curve(x, [[1, -30], [14, -40], [22, -54], [20, -64]]);
            x.beginPath(); x.ellipse(19, -70, 4, 6.4, 0.3, 0, 7); x.stroke();
            curve(x, [[0, -14], [-12, -16], [-24, -28], [-27, -44], [-17, -36], [-9, -30], [-1, -20]]);
          } else {                                       // lavender: three spikes of florets, two fine leaves
            for (const [dx, top, lean] of [[0, -100, 0], [-13, -84, -0.22], [12, -78, 0.2]]) {
              const st = bez([dx * 0.2, 0], [dx * 0.5, top * 0.35], [dx * 0.9, top * 0.7], [dx + lean * 20, top]);
              x.beginPath(); for (let i = 0; i <= 12; i++) { const [px, py] = st(i / 12); if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke();
              for (let i = 0; i < 6; i++) { const t = 0.56 + i * 0.08, [px, py] = st(t), q = along(st, t); for (const sd of [-1, 1]) { x.beginPath(); x.ellipse(px + Math.cos(q + sd * 1.2) * 3.4, py + Math.sin(q + sd * 1.2) * 3.4, 3.1 - i * 0.2, 1.7, q + sd * 0.7, 0, 7); x.stroke(); } }
            }
            curve(x, [[1, -4], [10, -14], [20, -30], [24, -44], [16, -34], [8, -20], [1, -4]]);
            curve(x, [[-1, -6], [-8, -14], [-17, -26], [-22, -38], [-13, -30], [-6, -20], [-1, -6]]);
          }
        }, { op: 1, k: 0.2 })];
      },
    },
    // 5 · a fern frond arching in from a corner (garden) / the soft shadow of a branch in blossom (sakura)
    fern: {
      make(c) {
        const s = c.tight ? 0.66 : 1, sak = F.id === "sakura", z = free(c, [["br", "bl", "tr"], ["bl", "br", "tr"], ["tr", "br", "bl"]][c.pick(3, 37)], (sak ? 250 : 190) * s, (sak ? 150 : 120) * s), seed = 113 + c.v * 9;
        if (F.id === "sakura") return [piece("in", `shadow-${s}-${seed}`, z, [0, 0, 250 * s, 150 * s], (x) => {
          const r = rng(seed), a = A(), pt = bez([-12 * s, -8 * s], [50 * s, 14 * s], [110 * s, 40 * s], [200 * s, 58 * s]);
          x.fillStyle = a.ok(0.56, 0.07, 350, 0.2); x.strokeStyle = a.ok(0.5, 0.05, 20, 0.2); x.lineCap = "round";
          const limb = (p, w0, w1) => { for (let i = 0; i < 24; i++) { const [x0, y0] = p(i / 24), [x1, y1] = p((i + 1) / 24); x.lineWidth = w0 + (w1 - w0) * (i / 24); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); } };
          const bl = (fx, fy, fr) => { const q0 = r() * TAU; for (let i = 0; i < 5; i++) { const q = q0 + (i / 5) * TAU; x.beginPath(); x.ellipse(fx + Math.cos(q) * fr * 0.55, fy + Math.sin(q) * fr * 0.55, fr * 0.56, fr * 0.42, q, 0, 7); x.fill(); } };
          limb(pt, 6 * s, 1.6 * s);
          for (const [t, sd, len] of [[0.25, -1, 30], [0.45, 1, 40], [0.62, -1, 34], [0.8, 1, 26], [0.95, -1, 20]]) {
            const [px, py] = pt(t), q = along(pt, t) + sd * 0.8, ex = px + Math.cos(q) * len * s, ey = py + Math.sin(q) * len * s;
            limb((u) => [px + (ex - px) * u, py + (ey - py) * u + Math.sin(u * 3.1) * 3 * s * sd], 2.6 * s, 0.9 * s);
            bl(ex, ey, (10 + r() * 4) * s); bl(px + (ex - px) * 0.55 + sd * 7 * s, py + (ey - py) * 0.55 - 6 * s, (7 + r() * 3) * s);
          }
          for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse((40 + r() * 190) * s, (50 + r() * 90) * s, 4.4 * s, 2.8 * s, r() * 3, 0, 7); x.fill(); }
        }, { op: 1, k: 0.3, soft: 1, f: 8 })];
        const v = c.pick(3, 100);                          // a fern, a branch of round leaves, a spray of long ones
        return [piece("in", `fern-${v}-${s}-${seed}`, z, [0, 0, 190 * s, 120 * s], (x) => {
          const r = rng(seed), pt = bez([-8 * s, -6 * s], [48 * s, 4 * s], [104 * s, 34 * s], [166 * s, 92 * s]), sh = [3, 1.2, 0.09];
          if (v === 0) for (let i = 0; i < 15; i++) {
            const t = 0.07 + i * 0.062, [px, py] = pt(t), L = (9 + 21 * Math.sin(Math.PI * (0.12 + 0.8 * t)) ** 0.9) * s;
            for (const sd of [-1, 1]) leaf(x, px, py, along(pt, t) + sd * (1.15 - t * 0.3), L * (sd > 0 ? 1 : 0.92), F.pale[(i + (sd > 0)) % 3], r, false, sh, 0.24);
          }
          else if (v === 1) for (let i = 0; i < 8; i++) {
            const t = 0.1 + i * 0.11, [px, py] = pt(t), L = (18 - i * 0.9) * s;
            for (const sd of [-1, 1]) leaf(x, px, py, along(pt, t) + sd * 1.2, L, F.pale[(i + (sd > 0)) % 3], r, false, sh, 0.56);
          }
          else for (let i = 0; i < 11; i++) { const t = 0.08 + i * 0.082, [px, py] = pt(t), sd = i % 2 ? 1 : -1; leaf(x, px, py, along(pt, t) + sd * 0.7, (31 - i * 1.3) * s, F.pale[i % 3], r, i < 6, sh, 0.17); }
          stem(x, pt, (t) => (1.9 - 1.3 * t) * s, F.paleStem, r, 40, sh);
        }, { op: 0.72, k: 0.17 })];
      },
    },
    // 6 · a dandelion clock at the foot (in the gap of the card's last row, else in a bottom corner), its seeds
    //     drifting up across the card (garden) / falling petals (sakura)
    dandelion: {
      make(c) {
        const W = c.W, H = c.H, fg = c.gap.foot, inGap = F.id === "garden" && fg.ok, seed = 127 + c.v * 11, k0 = c.pick(5, 39);
        const left = inGap ? W - fg.off < W / 2 : c.has("bl") ? false : c.has("br") ? true : c.pick(2, 38) === 0;   // (the seeds drift toward the far side)
        const gx = inGap ? Math.round(left ? W - fg.off : fg.off) : 0, gy = inGap ? Math.round(Math.max(34, fg.dy + 12)) : 0;
        return [raw(`dand-${F.id}-${c.hue}-${k0}-${left}-${W}x${H}-${c.tight}-${gx}-${gy}-${seed}`, left ? "bl" : "br", W, H + 10, (x) => {
          const r = rng(seed), a = A(), Hh = H + 10, s = c.tight ? 0.7 : 1;
          if (!left) { x.translate(W, 0); x.scale(-1, 1); }
          if (F.id === "sakura") {                       // petals falling from the top corner, turning as they go
            for (let i = 0; i < (c.tight ? 7 : 12); i++) { const t = (i + r() * 0.7) / 12, px = 20 + t * W * 0.5 + Math.sin(t * 9 + seed) * 16, py = 16 + (Hh - 40) * (1 - t) + r() * 12; F.petal(x, px, py, (4.2 + r() * 3.2) * s, r() * TAU, F.hue(c, k0 + i), r, 1); }
            return;
          }
          const hx = gx || 40 * s, hy = Hh - (gy || 46 * s), col = a.ok(0.55, 0.035, 85, 0.6);
          pen(x, col, 1); curve(x, [[hx - 10 * s, Hh + 4], [hx - 8 * s, Hh - 16 * s], [hx - 4 * s, hy + 16 * s], [hx, hy]]);
          pen(x, col, 0.7);
          for (let i = 0; i < 30; i++) {                 // the clock: bristles, fewer on the side the wind takes them from
            const q = (i / 30) * TAU, gone = Math.cos(q + 0.9) > 0.35 && r() < 0.75;
            if (gone) continue;
            const L = (13 + r() * 2.5) * s, ex = hx + Math.cos(q) * L, ey = hy + Math.sin(q) * L;
            x.beginPath(); x.moveTo(hx + Math.cos(q) * 2.4 * s, hy + Math.sin(q) * 2.4 * s); x.lineTo(ex, ey); x.stroke();
            for (const d of [-0.5, 0, 0.5]) { x.beginPath(); x.moveTo(ex, ey); x.lineTo(ex + Math.cos(q + d) * 3.2 * s, ey + Math.sin(q + d) * 3.2 * s); x.stroke(); }
          }
          x.fillStyle = a.ok(0.62, 0.05, 85, 0.7); x.beginPath(); x.arc(hx, hy, 2.4 * s, 0, 7); x.fill();
          const path = bez([hx + 14 * s, hy - 12 * s], [hx + (W * 0.84 - hx) * 0.33, Hh * 0.55], [hx + (W * 0.84 - hx) * 0.64, Hh * 0.2], [Math.max(W * 0.84, hx + 60), 14]);
          for (let i = 0; i < (c.tight ? 5 : 9); i++) {  // seeds on the wind, smaller as they go
            const t = 0.06 + (i / 9) * 0.92 + (r() - 0.5) * 0.05, [px, py] = path(clamp(t, 0, 1)), k = (1 - t * 0.35) * s, q = -1.2 + (r() - 0.5) * 0.9, sx = px + (r() - 0.5) * 14, sy = py + (r() - 0.5) * 14;
            const tx = sx + Math.cos(q) * 7 * k, ty = sy + Math.sin(q) * 7 * k;
            x.beginPath(); x.moveTo(sx, sy); x.lineTo(tx, ty); x.stroke();
            for (const d of [-0.9, -0.45, 0, 0.45, 0.9]) { x.beginPath(); x.moveTo(tx, ty); x.lineTo(tx + Math.cos(q + d) * 4.4 * k, ty + Math.sin(q + d) * 4.4 * k); x.stroke(); }
            x.beginPath(); x.ellipse(sx, sy, 1.5 * k, 0.8 * k, q, 0, 7); x.fill();
          }
        }, { op: F.id === "sakura" ? 0.9 : 1, k: 0.22 })];
      },
    },
  });

  // ================================================================ the kits: each card takes the next pair of the deck
  const DECK = [["garland", "petals"], ["vine", "wash"], ["tucked", "line"], ["blooms", "fern"], ["tapes", "spray"], ["butterfly", "dandelion"],
    ["garland", "line"], ["vine", "spray"], ["tucked", "petals"], [null, "fern"], ["blooms", "wash"], ["tapes", "dandelion"], ["garland", null]];
  V.kits.garden = { id: "garden", borders: borders(GARDEN), bgs: bgs(GARDEN), deck: DECK };
  V.kits.sakura = { id: "sakura", borders: borders(SAKURA), bgs: bgs(SAKURA), deck: DECK };
})();

/* ---------------------------------------------------------------- the night kit, in two hands:
     engraved   fine linework, as on the sidebar's astrolabe: constellations, orbits, star trails, a planet's ring
     soft light dawn on the card's rim, a comet, a glint on the glass, stardust, a veil of nebula, a planet's limb
   Borders are drawn in the frame of a spot on the card's rim (see piece()): origin on the rim, +x along the edge, +y
   into the card. Each is one gesture that runs with the rim (a line, a ribbon, a band of light), never a row of small
   objects; they keep to the rim and to the room beside the card, clear of the text. Backgrounds lie inside the glass,
   thin out before they end, and part smoothly around the text. */
(() => {
  "use strict";
  const V = window.__cardArt, { A, piece, behind, raw, free, clamp, glow, spikes, speck, drawStar, moon, moonNow, CORNER } = V;
  const rng = (s) => A().rng(s), TAU = 6.2832, STAR = [228, 234, 255];
  const gauss = (r) => (r() + r() + r() + r() - 2) * 1.732;
  // starlight's colours: white, ice blue, gold, rose, sea green, lilac
  const SC = [STAR, [176, 208, 255], [255, 222, 168], [255, 194, 200], [180, 238, 232], [216, 200, 255]];
  const ink = (a) => `rgba(228,234,255,${+a.toFixed(3)})`;                       // starlight
  const tintRGB = (c, L, C, dh = 0) => A().rgbOf(L, C, A().safe(c.hue + dh));    // the card's own colour (never a brown)
  const tint = (c, L, C, a = 1, dh = 0) => A().rgba(tintRGB(c, L, C, dh), a);
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const fade = (t, a = 0.2, b = 0.8) => ease(t / a) * ease((1 - t) / (1 - b));    // in over 0..a, out over b..1
  const seg = (x, x0, y0, x1, y1) => { x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  const arc = (x, cx, cy, r, a0 = 0, a1 = TAU) => { x.beginPath(); x.arc(cx, cy, r, a0, a1); x.stroke(); };
  const dot = (x, cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  // the rim's line in a corner's frame, d px inside the card: from `top` px along the top edge, round the corner,
  // `left` px down the side. pt(t) = [x, y, nx, ny], (nx, ny) pointing into the card; a: the top run's length
  function rimLine(rad, top, left, d = 0.5) {
    const rr = rad - d, a = top - rad, b = (Math.PI / 2) * rr, L = a + b + (left - rad);
    const pt = (t) => {
      const u = t * L;
      if (u < a) return [top - u, d, 0, 1];
      if (u < a + b) { const q = -Math.PI / 2 - (u - a) / rr; return [rad + Math.cos(q) * rr, rad + Math.sin(q) * rr, -Math.cos(q), -Math.sin(q)]; }
      return [d, rad + (u - a - b), 1, 0];
    };
    return { pt, L, a, b };
  }
  // a line whose strength changes along it: short pieces, each with its own alpha
  function graded(x, pt, n, col, w, t0 = 0, t1 = 1) {
    x.lineWidth = w;
    for (let k = 0; k < n; k++) {
      const ta = t0 + ((t1 - t0) * k) / n, tb = t0 + ((t1 - t0) * (k + 1)) / n, p = pt(ta), q = pt(tb);
      x.strokeStyle = col((ta + tb) / 2); seg(x, p[0], p[1], q[0], q[1]);
    }
  }
  // light along a path: a crisp core in a halo (wide, faint strokes under it)
  function lightLine(x, pt, n, core, halo, w = 1.2) {
    const run = () => { x.beginPath(); for (let i = 0; i <= n; i++) { const p = pt(i / n); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); } x.stroke(); };
    x.save(); x.lineCap = "round"; x.lineJoin = "round";
    for (const [lw, a] of [[20, 0.03], [13, 0.045], [8, 0.07], [4, 0.13]]) { x.strokeStyle = halo(a); x.lineWidth = lw; run(); }
    x.strokeStyle = core; x.lineWidth = w; run(); x.restore();
  }
  // what has been drawn keeps only what a gradient lets through
  const through = (x, grad) => { x.save(); x.globalCompositeOperation = "destination-in"; x.fillStyle = grad; x.fillRect(-4000, -4000, 8000, 8000); x.restore(); };
  // a trail of light along pt, from t0 (its faint tail) to t1 (its head): n short pieces
  function trail(x, pt, t0, t1, rgb, a, w = 0.9, n = 56) {
    const f = A().rgba;
    x.save(); x.lineCap = "butt"; x.lineWidth = w;
    for (let k = 0; k < n; k++) {
      const p = pt(t0 + ((t1 - t0) * k) / n), q = pt(t0 + ((t1 - t0) * (k + 1)) / n);
      x.strokeStyle = f(rgb, a * ease((k + 0.5) / n / 0.72)); seg(x, p[0], p[1], q[0], q[1]);
    }
    x.restore();
  }
  // a background set in a corner thins to nothing before its far sides, so it has no edge inside the glass
  // (in the corner's frame: from fx of its width and fy of its height on)
  function edgeFade(x, w, h, fx = 0.5, fy = 0.45) {
    for (const [x0, y0, x1, y1] of [[w * fx, 0, w, 0], [0, h * fy, 0, h]]) {
      const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "#000"); g.addColorStop(0.5, "rgba(0,0,0,0.6)"); g.addColorStop(0.82, "rgba(0,0,0,0.16)"); g.addColorStop(1, "rgba(0,0,0,0)");
      through(x, g);
    }
  }

  // ---------- constellations: stars [u, v, brightness] in a box `w` wide for 1 high, and the lines that join them
  const FIG = {
    cassiopeia: { w: 1.5, s: [[0, 0.28, 2], [0.24, 0.8, 1.6], [0.5, 0.42, 2.1], [0.74, 0.95, 1.5], [1, 0.25, 1.2]], l: [[0, 1], [1, 2], [2, 3], [3, 4]] },
    dipper: { w: 2, s: [[0, 0.2, 1.8], [0.2, 0.08, 1.7], [0.38, 0.22, 1.6], [0.55, 0.4, 1.2], [0.6, 0.78, 1.5], [0.9, 0.86, 1.6], [1, 0.48, 1.8]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
    orion: { w: 0.8, s: [[0.14, 0, 2.2], [0.86, 0.06, 1.6], [0.36, 0.47, 1.3], [0.5, 0.5, 1.4], [0.64, 0.53, 1.3], [0.2, 1, 1.4], [0.9, 0.94, 2.3]], l: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 1]] },
    cygnus: { w: 1.1, s: [[0.5, 0, 2.1], [0.5, 0.36, 1.6], [0.5, 1, 1.4], [0, 0.42, 1.3], [1, 0.3, 1.3], [0.5, 0.68, 0.9]], l: [[0, 1], [1, 5], [5, 2], [3, 1], [1, 4]] },
    lyra: { w: 0.7, s: [[0.3, 0, 2.4], [0.62, 0.3, 1], [0.2, 0.42, 1], [0.78, 0.86, 1.2], [0.36, 1, 1.2]], l: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4]] },
    corona: { w: 1.6, s: [[0, 0.2, 1], [0.12, 0.62, 1.1], [0.32, 0.9, 1.3], [0.56, 0.96, 2], [0.78, 0.8, 1.2], [0.94, 0.5, 1.1], [1, 0.14, 1]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]] },
    scorpius: { w: 1.3, s: [[0, 0, 1.3], [0.06, 0.16, 1.5], [0.02, 0.34, 1.3], [0.24, 0.3, 2.3], [0.4, 0.5, 1.2], [0.5, 0.74, 1.3], [0.62, 0.94, 1.3], [0.82, 1, 1.4], [0.98, 0.86, 1.6], [0.94, 0.66, 1.4]], l: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]] },
    leo: { w: 1.5, s: [[0.3, 0.02, 1.2], [0.14, 0.08, 1.2], [0.04, 0.3, 1.3], [0.16, 0.5, 1.5], [0.22, 0.82, 2.2], [0.72, 0.52, 1.5], [1, 0.72, 1.9], [0.74, 0.86, 1.4]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [5, 6], [6, 7], [7, 4]] },
  };
  const FIGS = Object.keys(FIG);
  // a figure in a box whose short... `size` is its height (its width if turned on its side); lines stop short of the stars
  function figure(x, name, x0, y0, size, c, o = {}) {
    const f = FIG[name], k = o.k || 1, sz = o.sz || 1;
    const pts = f.s.map(([u, v, m]) => (o.turn ? [x0 + (1 - v) * size, y0 + u * size * f.w, m] : [x0 + u * size * f.w, y0 + v * size, m]));
    x.save(); x.lineCap = "round"; x.strokeStyle = ink(0.42 * k); x.lineWidth = o.lw || 0.9;
    for (const [i, j] of f.l) {
      const [ax, ay, am] = pts[i], [bx, by, bm] = pts[j], d = Math.hypot(bx - ax, by - ay), ga = (2.4 + am * 1.3) * sz, gb = (2.4 + bm * 1.3) * sz;
      if (d > ga + gb + 2) seg(x, ax + ((bx - ax) * ga) / d, ay + ((by - ay) * ga) / d, bx - ((bx - ax) * gb) / d, by - ((by - ay) * gb) / d);
    }
    x.restore();
    const top = f.s.reduce((m, s, i) => (s[2] > f.s[m][2] ? i : m), 0);   // its brightest star takes the card's colour
    const kv = c.pick ? c.pick(5, 94) : 0, acc = c.pick ? c.pick(5, 96) : 0, odd = (kv + 1 + top) % pts.length;
    pts.forEach(([px, py, m], i) => {
      const rgb = i === top ? tintRGB(c, 0.82, 0.13) : i === odd ? SC[1 + acc] : STAR, a = Math.min(1, (0.5 + m * 0.22) * k), sz2 = (2.4 + m * 1.9) * sz;
      if (i === top && !o.flat) drawStar(x, ["cross", "six", "sparkle", "eight", "flare"][kv], px, py, sz2 * 1.15, rgb, a);
      else if (m >= 2 && !o.flat) drawStar(x, "cross", px, py, sz2, rgb, a);
      else drawStar(x, i === odd && !o.flat ? ["ring", "double", "round"][kv % 3] : "round", px, py, sz2, rgb, a);
    });
  }

  // ================================================================ engraved · borders
  const AB = {
    // 1 · a constellation hung beside a corner (three stars in a row on the rim where there is no room beside the card)
    figure: {
      places: [["tr"], ["tl"], ["br"], ["bl"]], tight: [["tm"]], narrow: [["tm"]],
      make(c, place) {
        const z = place[0], name = FIGS[c.pick(FIGS.length, 44)], f = FIG[name], s = c.tight ? 0.8 : 1;
        if (z === "tm") return [piece("out", `belt-${c.hue}-${s}`, { edge: "t", at: Math.round(c.W * [0.3, 0.7, 0.5][c.pick(3, 45)]) }, [-34 * s, -12, 34 * s, 12], (x) => {
          x.strokeStyle = ink(0.4); x.lineWidth = 0.9; x.lineCap = "round";
          const P3 = [[-22 * s, 1.5, 1.5], [0, -0.5, 1.9], [21 * s, -2.5, 1.4]];
          seg(x, P3[0][0] + 5, P3[0][1] - 0.4, P3[1][0] - 6, P3[1][1] + 0.5); seg(x, P3[1][0] + 6, P3[1][1] - 0.5, P3[2][0] - 5, P3[2][1] + 0.4);
          P3.forEach(([px, py, m], i) => { glow(x, px, py, 2.6 + m * 2, i === 1 ? tintRGB(c, 0.82, 0.13) : STAR, 0.95); if (i === 1) spikes(x, px, py, 9, STAR, 0.7); });
        })];
        const turn = f.w > 1, size = turn ? 36 : Math.min(58, 40 / f.w), w = turn ? size : size * f.w, h = turn ? size * f.w : size;
        return [piece("out", `fig-${name}-${c.hue}`, z, [-w - 16, -24, 12, h + 8], (x) => figure(x, name, -w - 6, -14, size, c, { turn }))];
      },
    },
    // 2 · orbits coming out from behind the card's side, a planet on each
    orbits: {
      places: [["tr"], ["tl"], ["br"], ["bl"]], tight: [["tr"]], narrow: [[]],
      make(c, place) {
        const s = c.tight ? 0.66 : 1, seed = c.seed(46), cy = Math.round([40, 56, 30][c.pick(3, 47)] * s), cx = 10 * s, ring = c.pick(2, 97);
        return [piece("out", `orbits-${c.hue}-${c.rad}-${s}-${cy}-${ring}-${seed}`, place[0], [-48, -18, 14, cy + 60 * s], (x) => {
          const r = rng(seed);
          x.lineCap = "round"; x.lineWidth = 0.9;
          [30, 41, 54].forEach((r0, i) => {
            const rr = r0 * s, q = Math.PI * (0.8 + r() * 0.42);
            x.strokeStyle = ink(0.4 - i * 0.08); x.setLineDash(i === 1 ? [1.5, 4] : []); arc(x, cx, cy, rr); x.setLineDash([]);
            const px = cx + Math.cos(q) * rr, py = cy + Math.sin(q) * rr;
            if (i === 1) glow(x, px, py, 6.5 * s, tintRGB(c, 0.82, 0.13), 0.95); else dot(x, px, py, (i ? 1.7 : 2.1) * s, i ? ink(0.9) : tint(c, 0.88, 0.09, 1, 40));
            if (i === 2 && ring) { x.strokeStyle = ink(0.62); x.lineWidth = 0.8; x.beginPath(); x.ellipse(px, py, 4.8 * s, 1.7 * s, -0.5, 0, 7); x.stroke(); }
          });
          behind(x, c.rad);
        })];
      },
    },
    // 3 · a constellation strung along the rim: a fine line from star to star, round a corner or along an edge. Small
    //     stars; the line is the border. One of them takes the card's colour
    thread: {
      gap: true, places: [["tr"], ["tl"], ["tm"], ["bl"], ["br"], ["bm"]], tight: [["tm"], ["tr"], ["tl"]],
      make(c, place) {
        const z = place[0], s = c.tight ? 0.8 : 1, v = c.pick(3, 116), seed = c.seed(117), kind = ["cross", "six", "sparkle"][c.pick(3, 118)], acc = 1 + c.pick(5, 119);
        const fit = +clamp((c.room(z) - 3) / 20, 0.45, 1).toFixed(2);   // (between two cards it keeps closer to the rim)
        const draw = (x, K, lead) => {                   // K: the stars [x, y, brightness]; the line stops short of each, its ends fade
          x.lineCap = "round"; x.lineWidth = 1.1;
          for (let i = 0; i + 1 < K.length; i++) {
            const [ax, ay, am] = K[i], [bx, by, bm] = K[i + 1], d = Math.hypot(bx - ax, by - ay), ga = 2.4 + am * 1.3, gb = 2.4 + bm * 1.3;
            if (d < ga + gb + 3) continue;
            const x0 = ax + ((bx - ax) * ga) / d, y0 = ay + ((by - ay) * ga) / d, x1 = bx - ((bx - ax) * gb) / d, y1 = by - ((by - ay) * gb) / d;
            const g = x.createLinearGradient(x0, y0, x1, y1);
            g.addColorStop(0, ink(i ? 0.6 : 0.12)); g.addColorStop(1, ink(i + 2 < K.length ? 0.6 : 0.12)); x.strokeStyle = g; seg(x, x0, y0, x1, y1);
          }
          K.forEach(([px, py, m], i) => {
            const end = i === 0 || i === K.length - 1;
            if (i === lead) drawStar(x, kind, px, py, (4 * s + 0.9) * Math.max(0.72, fit), tintRGB(c, 0.84, 0.13), 0.95);
            else glow(x, px, py, (2.7 + m * 1.05) * (end ? 0.85 : 1), i === (lead + 2) % K.length ? SC[acc] : STAR, end ? 0.72 : 0.95);
          });
        };
        if (z[1] === "m") {
          const half = Math.round(clamp(c.W * [0.24, 0.3, 0.19][c.pick(3, 120)], 60, 210)), at = Math.round(clamp(c.W * [0.38, 0.62, 0.5][c.pick(3, 121)], half + 18, c.W - half - 18));
          return [piece("out", `thread-m-${c.hue}-${half}-${v}-${kind}-${acc}-${s}-${fit}-${seed}`, { edge: z[0], at }, [-half - 9, -27, half + 9, 3], (x) => {
            const r = rng(seed), ys = [[5, 14, 6, 15, 4], [13, 5, 12, 4, 9], [4, 9, 15, 8, 13]][v], n = c.tight || half < 90 ? 4 : 5;
            const K = Array.from({ length: n }, (_, i) => [-half + ((i + (i && i < n - 1 ? (r() - 0.5) * 0.4 : 0)) / (n - 1)) * 2 * half, -(ys[i] * (c.tight ? 0.85 : 1) + r() * 1.5) * fit, [1, 1.5, 2.2, 1.3, 1][i]]);
            draw(x, K, n > 4 ? 2 : 1);
          })];
        }
        const top = Math.round(clamp(c.W * [0.4, 0.28, 0.5][c.pick(3, 120)], 104, 340) * s), left = Math.round(clamp(c.H * [0.5, 0.36, 0.68][c.pick(3, 121)], 50, 164) * s);
        return [piece("out", `thread-c-${c.hue}-${c.rad}-${top}-${left}-${v}-${kind}-${acc}-${s}-${fit}-${seed}`, z, [-27, -27, top + 8, left + 8], (x) => {
          const r = rng(seed), P = rimLine(c.rad, top, left, 0), T = (P.a + P.b / 2) / P.L, S = 1 - T;
          // where each star is: along the top (-1 its far end .. 0 the corner), down the side (.. 1), how far out, how bright
          const plan = [[[-0.98, 5, 1], [-0.6, 13, 1.4], [-0.27, 5, 1.2], [0, 12, 2.2], [0.5, 5, 1.3], [0.97, 11, 1]],
            [[-0.98, 12, 1], [-0.66, 5, 1.5], [-0.3, 14, 2.2], [0, 11, 1.2], [0.55, 6, 1.4], [0.97, 4, 1]],
            [[-0.98, 4, 1], [-0.5, 10, 2.2], [0, 13, 1.3], [0.42, 5, 1.2], [0.97, 9, 1]]][v];
          const K = plan.map(([u, out, m], i) => {
            const t = T + (u < 0 ? u * T : u * S) + (i && i < plan.length - 1 && u ? (r() - 0.5) * 0.05 : 0), p = P.pt(clamp(t, 0, 1)), o = (out * (c.tight || c.narrow ? 0.8 : 1) + r() * 1.5) * fit;
            return [p[0] - p[2] * o, p[1] - p[3] * o, m];
          });
          draw(x, K, plan.findIndex((k) => k[2] > 2));
        })];
      },
    },
    // 4 · star trails: the sky turning behind the card. Fine lines that keep to the rim, each a different stretch of it,
    //     faint at its tail and ending in its star; round a corner, or rising and setting behind an edge
    trails: {
      gap: true, places: [["tl"], ["tr"], ["tm"], ["br"], ["bl"], ["bm"]], tight: [["tl"], ["tr"], ["tm"]],
      make(c, place) {
        const z = place[0], s = c.tight ? 0.78 : 1, lim = c.room(z), n = c.tight || c.narrow || lim < 24 ? 3 : 3 + c.pick(2, 110), fwd = c.pick(2, 111), pal = c.pick(3, 113), seed = c.seed(112);
        const rgbs = [tintRGB(c, 0.86, 0.1), SC[[1, 2, 4][pal]], STAR, SC[[5, 3, 1][pal]]];
        const pat = n > 3 ? [0, 1, 2, 3] : [[0, 1, 2], [0, 1, 3], [0, 3, 2]][c.pick(3, 109)];
        const head = (x, px, py, i) => { glow(x, px, py, i ? 3.4 : 4.4, rgbs[i], 0.95); if (!i) spikes(x, px, py, 7, STAR, 0.62); };
        if (z[1] === "m") {
          const half = Math.round(clamp(c.W * [0.27, 0.21, 0.33][c.pick(3, 114)], 64, 240)), hm = Math.min((n > 3 ? 19 : 15) * s, Math.max(9, lim - 5)), D = (half * half - hm * hm) / (2 * hm);
          const at = Math.round(clamp(c.W * [0.5, 0.36, 0.64][c.pick(3, 115)], half + 16, c.W - half - 16));
          return [piece("out", `trails-m-${c.hue}-${half}-${n}-${fwd}-${pal}-${pat}-${s}-${hm}-${seed}`, { edge: z[0], at }, [-half - 9, -hm - 9, half + 9, 4], (x) => {
            const r = rng(seed);
            if (!fwd) x.scale(-1, 1);
            for (let i = 0; i < n; i++) {                // arcs about a point far inside the card: each rises from behind the edge, or sets behind it
              const h = 4 * s + (i * (hm - 4 * s)) / (n - 1), R = D + h, ch = Math.sqrt(R * R - D * D);
              const [u0, u1] = [[-1.05, 0.3], [-0.5, 0.78], [-0.86, -0.1], [-0.14, 0.6]][pat[i]].map((u) => u + (r() - 0.5) * 0.1);
              const pt = (t) => { const px = (u0 + (u1 - u0) * t) * ch; return [px, D - Math.sqrt(R * R - px * px)]; };
              trail(x, pt, 0, 1, rgbs[i], 0.84 - i * 0.08, i ? 1.05 : 1.25, Math.ceil(((u1 - u0) * ch) / 4));
              head(x, ...pt(1), i);
            }
            behind(x, c.rad, false);
          })];
        }
        const top = Math.round(clamp(c.W * [0.42, 0.3, 0.54][c.pick(3, 114)], 100, 380) * s), left = Math.round(clamp(c.H * [0.52, 0.36, 0.72][c.pick(3, 115)], 48, 180) * s);
        const gap = +Math.min((c.narrow ? 3.7 : 4.6) * (c.tight ? 0.85 : 1), Math.max(2.6, (lim - 8) / (n - 1))).toFixed(2), dm = 4 + (n - 1) * gap;
        return [piece("out", `trails-c-${c.hue}-${c.rad}-${top}-${left}-${n}-${fwd}-${pal}-${pat}-${gap}-${seed}`, z, [-dm - 8, -dm - 8, top + 6, left + 6], (x) => {
          const r = rng(seed);
          for (let i = 0; i < n; i++) {                  // lines beside the rim: -1 the far end of the top run .. 0 the corner .. 1 the end of the side
            const P = rimLine(c.rad, top, left, -(4 + i * gap)), T = (P.a + P.b / 2) / P.L, S = 1 - T;
            const [u0, u1] = [[-1, 0.7], [-0.6, 1], [-0.3, 0.44], [-0.92, -0.14]][pat[i]].map((u) => clamp(u + (r() - 0.5) * 0.1, -1, 1));
            let t0 = T + (u0 < 0 ? u0 * T : u0 * S), t1 = T + (u1 < 0 ? u1 * T : u1 * S);
            if (!fwd) [t0, t1] = [t1, t0];
            trail(x, P.pt, t0, t1, rgbs[i], 0.82 - i * 0.08, i ? 1.05 : 1.25, Math.ceil((Math.abs(t1 - t0) * P.L) / 4));
            const [hx, hy] = P.pt(t1); head(x, hx, hy, i);
          }
        })];
      },
    },
    // 5 · a planet's ring passing behind the card: it comes round a corner, widest there, and runs along the edge as a
    //     fine banded ribbon until it goes behind the glass
    ring: {
      gap: true, places: [["tr"], ["tl"], ["br"], ["bl"]], tight: [["tr"], ["tl"]],
      make(c, place) {
        const s = c.tight ? 0.74 : 1, a0 = Math.round(clamp(c.W * [0.3, 0.24, 0.36][c.pick(3, 122)], 84, 290) * (c.tight ? 0.82 : 1)), b0 = Math.round([24, 30, 20][c.pick(3, 123)] * s), tilt = [0.08, 0.11, 0.055][c.pick(3, 124)];
        const lim = Math.max(8, c.room(place[0]) - 3), out = Math.min(lim, Math.round([12, 15, 10][c.pick(3, 125)] * (c.narrow || c.tight ? 0.8 : 1))), rise = Math.min(lim, Math.round([14, 16, 12][c.pick(3, 126)] * (c.tight ? 0.85 : 1))), bead = c.pick(3, 108), sty = c.pick(2, 106);
        const E = Math.hypot(a0 * Math.sin(tilt), b0 * Math.cos(tilt)), cx = a0 * Math.cos(tilt) - out, cy = E - rise;   // its tip `out` px beside the card, its bow `rise` px over the edge
        return [piece("out", `ring-${c.hue}-${c.rad}-${a0}-${b0}-${tilt}-${out}-${rise}-${bead}-${sty}`, place[0], [-out - 5, -rise - 6, Math.round(cx + a0 + 2), 20], (x) => {
          const f = A().rgba, rgb = tintRGB(c, 0.86, 0.1), rgb2 = tintRGB(c, 0.78, 0.13, 40);
          const band = (k0, k1, al) => { x.beginPath(); x.ellipse(cx, cy, a0 * k1, b0 * k1, tilt, 0, TAU); x.ellipse(cx, cy, a0 * k0, b0 * k0, tilt, 0, TAU, true); x.fillStyle = f(rgb2, al); x.fill("evenodd"); };
          const lines = sty ? [[1, 0.86], [0.935, 0.44], [0.9, 0.44], [0.81, 0.6]] : [[1, 0.84], [0.95, 0.4], [0.86, 0.58]];
          if (sty) { band(0.935, 1, 0.2); band(0.81, 0.9, 0.13); } else band(0.86, 0.95, 0.16);
          x.lineWidth = 1.1;
          for (const [k, al] of lines) { x.strokeStyle = k === 1 ? f(rgb, al) : ink(al); x.beginPath(); x.ellipse(cx, cy, a0 * k, b0 * k, tilt, 0, TAU); x.stroke(); }
          const g = x.createLinearGradient(-out, 0, cx + a0 * 0.62, 0);        // it fades along its bow, to where it goes behind the card
          g.addColorStop(0, "#000"); g.addColorStop(0.34, "rgba(0,0,0,0.86)"); g.addColorStop(0.72, "rgba(0,0,0,0.3)"); g.addColorStop(1, "rgba(0,0,0,0)");
          through(x, g);
          if (bead) {                                    // a shepherd moon on it
            const q = Math.PI + [0, 0.55, 1.0][bead], ct = Math.cos(tilt), st = Math.sin(tilt), px = cx + a0 * Math.cos(q) * ct - b0 * Math.sin(q) * st, py = cy + a0 * Math.cos(q) * st + b0 * Math.sin(q) * ct;
            glow(x, px, py, 4.2, rgb, 0.95);
          }
          behind(x, c.rad);
        })];
      },
    },
  };

  // ================================================================ engraved · backgrounds
  const AG = {
    // 1 · a chart's graticule fanning out from a corner: parallels and meridians, a few stars pinned on it
    graticule: {
      make(c) {
        const s = c.tight ? 0.66 : 1, v = c.pick(2, 71), seed = c.seed(72), w = Math.round(Math.min(c.W * 0.62, 330 * s)), h = Math.round(Math.min(c.H * 0.9, 200 * s));
        const z = free(c, [["br", "tr", "bl"], ["tr", "br", "bl"], ["bl", "br", "tr"]][c.pick(3, 70)], w, h);
        return [piece("in", `grat-${w}x${h}-${v}-${c.sp % 40}-${seed}`, z, [0, 0, w, h], (x) => {
          const cx = -w * (v ? 0.1 : 0.3), cy = -h * (v ? 0.55 : 0.2), D = Math.hypot(w, h), R0 = Math.hypot(w - cx, h - cy), step = R0 / 7, r = rng(seed);
          const g = x.createRadialGradient(0, 0, 0, 0, 0, D * 0.98); g.addColorStop(0, ink(0.46)); g.addColorStop(0.5, ink(0.25)); g.addColorStop(1, ink(0));
          x.strokeStyle = g; x.lineWidth = 0.8;
          for (let k = 1; k <= 7; k++) { x.setLineDash(k % 2 ? [] : [1.5, 4]); arc(x, cx, cy, k * step, -0.3, Math.PI / 2 + 0.5); }
          x.setLineDash([]);
          for (let k = 0; k <= 9; k++) { const q = -0.25 + (k / 9) * (Math.PI / 2 + 0.6); seg(x, cx + Math.cos(q) * step, cy + Math.sin(q) * step, cx + Math.cos(q) * R0, cy + Math.sin(q) * R0); }
          for (let i = 0; i < 8; i++) {
            const q = r() * 1.5, d = (0.3 + r() * 0.6) * R0, px = cx + Math.cos(q) * d, py = cy + Math.sin(q) * d, f = 1 - Math.hypot(px, py) / D;
            if (px > 8 && py > 8 && f > 0.2) drawStar(x, ["round", "cross", "round", "sparkle", "double", "round", "ring", "six"][(i + c.sp) % 8], px, py, 2.4 + r() * 3, i % 3 === 1 ? SC[1 + ((i + c.sp) % 5)] : STAR, 0.3 + 0.6 * f);
          }
          edgeFade(x, w, h, 0.6, 0.55);
        }, { op: 1, k: 0.22, f: 6 })];
      },
    },
    // 2 · the sky unrolled along the foot: the equator, the ecliptic crossing it, and the sun and the moon where they
    //     are on it today
    ecliptic: {
      make(c) {
        const W = c.W, Hh = Math.round(Math.min(118, c.H * 0.7)), top = false, ph = moonNow();   // along the foot: a card's head is full of text
        const sun = ((((280.46 + 0.9856474 * ((Date.now() - Date.UTC(2000, 0, 1, 12)) / 864e5)) % 360) + 360) % 360), mn = (sun + ph * 360) % 360;
        return [raw(`ecl-${c.hue}-${W}x${Hh}-${top}-${Math.round(sun)}-${Math.round(mn / 3)}`, top ? "tl" : "bl", W, Hh, (x) => {
          const y0 = Hh * 0.52, amp = Hh * 0.3, X = (lon) => 16 + ((W - 32) * lon) / 360, Y = (lon) => y0 - amp * Math.sin((lon * Math.PI) / 180);
          const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, ink(0)); g.addColorStop(0.1, ink(0.38)); g.addColorStop(0.9, ink(0.38)); g.addColorStop(1, ink(0));
          x.strokeStyle = g; x.lineWidth = 0.8; x.lineCap = "round"; seg(x, 0, y0, W, y0);
          for (let hr = 0; hr <= 24; hr += 6) seg(x, X(hr * 15), y0 - 3, X(hr * 15), y0 + 3);   // the equinoxes and the solstices
          x.setLineDash([5, 4]); x.strokeStyle = tint(c, 0.82, 0.1, 0.66); x.lineWidth = 1; x.beginPath();
          for (let l = 0; l <= 360; l += 5) { if (l) x.lineTo(X(l), Y(l)); else x.moveTo(X(l), Y(l)); }
          x.stroke(); x.setLineDash([]);
          glow(x, X(sun), Y(sun), 11, [255, 222, 150], 0.9);                                 // the sun: a ring with its point
          x.strokeStyle = "rgba(255,236,190,0.95)"; x.lineWidth = 1; arc(x, X(sun), Y(sun), 4.6); dot(x, X(sun), Y(sun), 1.3, "rgba(255,244,214,1)");
          moon(x, X(mn), Y(mn), 4.6, ph, { halo: 0, bead: true });
        }, { op: 1, k: 0.22, f: 6 })];
      },
    },
    // 3 · a constellation set in a corner, in its patch of sky: a little light about it, its field of faint stars
    constellation: {
      make(c) {
        const name = FIGS[c.pick(FIGS.length, 74)], f = FIG[name], seed = c.seed(73);
        const size = Math.round(clamp(c.H * 0.56, 64, 140) * (c.tight ? 0.8 : 1)), w = Math.round(size * f.w) + 84, h = size + 72;
        const z = free(c, [["br", "bl", "tr"], ["bl", "br", "tr"], ["tr", "br", "bl"]][c.pick(3, 75)], w, h);
        return [piece("in", `const-${name}-${c.hue}-${size}-${seed}`, z, [0, 0, w, h], (x) => {
          const r = rng(seed);
          A().blob(x, w * 0.44, h * 0.44, w * 0.5, h * 0.48, tintRGB(c, 0.72, 0.1), 0.1);
          for (let i = 0; i < 18; i++) speck(x, 8 + r() * (w - 16), 8 + r() * (h - 16), 0.4 + r() * r() * 0.8, 0.16 + r() * 0.3);
          figure(x, name, 30, 28, size - 6, c, { k: 0.85 });
          edgeFade(x, w, h, 0.74, 0.74);
        }, { op: 0.95, k: 0.2, f: 6 })];
      },
    },
    // 4 · an orrery: orbits round a sun that lies just off the card's corner, a planet on each
    orrery: {
      make(c) {
        const s = c.tight ? 0.62 : 1, seed = c.seed(77), w = Math.round(Math.min(c.W * 0.7, 340 * s)), h = Math.round(Math.min(c.H, 220 * s));
        const z = free(c, [["br", "bl", "tr"], ["bl", "br", "tr"], ["tr", "bl", "br"]][c.pick(3, 76)], w, h);
        return [piece("in", `orrery-${c.hue}-${w}x${h}-${seed}`, z, [0, 0, w, h], (x) => {
          const r = rng(seed), cx = 44 * s, cy = -20 * s, D = Math.hypot(w, h);
          const g = x.createRadialGradient(cx, cy, 10, cx, cy, D * 0.92); g.addColorStop(0, ink(0.52)); g.addColorStop(0.55, ink(0.27)); g.addColorStop(1, ink(0));
          glow(x, cx, cy + 22 * s, 26 * s, [255, 226, 160], 0.5);                           // the sun's light over the corner
          [40, 64, 92, 124, 160, 200, 244].forEach((r0, i) => {
            const rr = r0 * s; x.strokeStyle = g; x.lineWidth = 0.8; x.setLineDash(i % 3 === 2 ? [1.5, 4] : []); arc(x, cx, cy, rr, 0, Math.PI); x.setLineDash([]);
            const q = 0.5 + r() * 2.1, px = cx + Math.cos(q) * rr, py = cy + Math.sin(q) * rr, f = 1 - Math.hypot(px - cx, py - cy) / (D * 0.92);
            if (px < 6 || py < 6 || px > w - 6 || py > h - 6 || f < 0.12) return;
            if (i % 3 === 1) glow(x, px, py, (5 + r() * 3) * s, tintRGB(c, 0.82, 0.13, i * 25), 0.5 + 0.5 * f);
            else { const pr = (1.3 + r() * 1.2) * s, pa = 0.35 + 0.6 * f; V.hot(x, px, py, pr, pa); dot(x, px, py, pr, ink(pa)); }
          });
          edgeFade(x, w, h, 0.62, 0.58);
        }, { op: 1, k: 0.22, f: 6 })];
      },
    },
    // 5 · the sky turning about its pole: star trails in a corner, each a short stretch of its circle, the pole star
    //     still, close in the corner (in the card's margin, clear of the text)
    polar: {
      make(c) {
        const s = c.tight ? 0.66 : 1, seed = c.seed(108), sweep = [0.42, 0.6, 0.3][c.pick(3, 109)], w = Math.round(Math.min(c.W * 0.62, 320 * s)), h = Math.round(Math.min(c.H, 210 * s));
        const z = free(c, [["br", "tr", "bl"], ["tr", "br", "bl"], ["bl", "br", "tr"]][c.pick(3, 110)], w, h);
        return [piece("in", `polar-${c.hue}-${w}x${h}-${sweep}-${c.sp % 7}-${seed}`, z, [0, 0, w, h], (x) => {
          const r = rng(seed), cx = 17 * s, cy = 15 * s, D = Math.hypot(w - cx, h - cy), f = A().rgba;
          x.lineCap = "round";
          // a card that is all text (a phone's) gets a few long trails, evenly spread: many short ones would show between its lines as scratches
          const few = c.narrow || c.tight, n = few ? 11 : 46;
          for (let i = 0; i < n; i++) {
            const rr = few ? 12 * s + ((i + 0.15 + r() * 0.7) / n) * (D - 22) : 9 * s + Math.pow(r(), 0.75) * (D - 16), fall = 1 - rr / D;
            const sw = few ? Math.min(1.25, sweep * 1.9) * (0.85 + r() * 0.3) : sweep * (0.75 + r() * 0.5), q0 = -0.25 + r() * (Math.PI / 2 + 0.5 - sw);
            const rgb = i % 4 === 1 ? SC[1 + ((i + c.sp) % 5)] : i % 7 === 3 ? tintRGB(c, 0.84, 0.12) : STAR, al = (0.24 + 0.4 * r()) * Math.min(1, fall * 1.9), lw = 0.7 + r() * 0.45;
            if (fall < 0.05) continue;
            x.strokeStyle = f(rgb, al); x.lineWidth = lw; arc(x, cx, cy, rr, q0, q0 + sw);
          }
          drawStar(x, ["cross", "sparkle", "six"][c.sp % 3], cx, cy, 4.2 * s, tintRGB(c, 0.84, 0.12), 0.9);
          edgeFade(x, w, h, 0.56, 0.52);
        }, { op: 1, k: 0.22, f: 6 })];
      },
    },
    // 6 · the analemma, lying in the gap of the card's last row: the sun's place at noon through the year, today's lit
    analemma: {
      make(c) {
        const W = c.W, f = c.gap.foot, Hh = 60, wk = Math.floor((((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 1)) / 864e5) / 365.25) * 52) % 52;
        if (!f.ok) return [];
        return [raw(`ana-${c.hue}-${W}-${f.off}-${f.dy}-${wk}`, "bl", W, Hh, (x) => {
          const cx = W - f.off, cy = Hh - clamp(f.dy, 14, Hh - 14), P = (k) => { const t = (k / 52) * TAU; return [cx + 40 * Math.cos(t), cy + (6 + 3.4 * Math.cos(t)) * Math.sin(2 * t)]; };
          x.strokeStyle = ink(0.28); x.lineWidth = 0.8; x.beginPath(); for (let k = 0; k <= 104; k++) { const [px, py] = P(k / 2); if (k) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke();
          for (let k = 0; k < 52; k++) { const [px, py] = P(k); dot(x, px, py, k % 13 === 0 ? 1.5 : 0.9, ink(k % 13 === 0 ? 0.8 : 0.5)); }
          const [sx, sy] = P(wk); glow(x, sx, sy, 8, [255, 222, 150], 0.95); dot(x, sx, sy, 1.6, "rgba(255,244,214,1)");
        }, { op: 1, k: 0.3 })];
      },
    },
  };

  // ================================================================ soft light · borders
  const hump = (g, peak) => { for (const [t, a] of [[0, 0], [peak * 0.45, 0.2], [peak * 0.8, 0.78], [peak, 1], [peak + (1 - peak) * 0.2, 0.78], [peak + (1 - peak) * 0.55, 0.2], [1, 0]]) g.addColorStop(t, `rgba(0,0,0,${a})`); return g; };
  const NB = {
    // 1 · dawn on the rim: a stretch of the card's edge lit, brightest off-centre, in the card's colour, a warm dawn or ice
    rimlight: {
      places: [["bm"], ["tl"], ["br"], ["tm"], ["tr"], ["bl"], ["tl", "br"], ["tr", "bl"]], tight: [["bm"], ["tl"], ["br"]],
      make(c, place) {
        const z = place[0], pal = c.pick(3, 50), a = A();
        const cols = pal === 0 ? [tintRGB(c, 0.78, 0.15), tintRGB(c, 0.86, 0.1, 40)] : pal === 1 ? [a.rgbOf(0.78, 0.14, 8), a.rgbOf(0.88, 0.1, 30)] : [a.rgbOf(0.8, 0.12, 232), a.rgbOf(0.9, 0.07, 195)];
        if (z[1] === "m") {
          const len = Math.round(clamp(c.W * [0.62, 0.46, 0.74][c.pick(3, 51)], 110, 560)), peak = [0.34, 0.66, 0.5][c.pick(3, 52)], at = Math.round(c.W * [0.5, 0.42, 0.58][c.pick(3, 53)]);
          return [piece("out", `rim-e-${pal}-${c.hue}-${len}-${peak}`, { edge: z[0], at }, [-len / 2 - 6, -20, len / 2 + 6, 14], (x) => {
            const lg = (al) => { const g = x.createLinearGradient(-len / 2, 0, len / 2, 0); g.addColorStop(0, a.rgba(cols[0], al)); g.addColorStop(1, a.rgba(cols[1], al)); return g; };
            lightLine(x, (t) => [-len / 2 + t * len, 0.5], 2, "rgba(255,255,255,0.96)", lg);
            through(x, hump(x.createLinearGradient(-len / 2, 0, len / 2, 0), peak));
            glow(x, -len / 2 + peak * len, 0.5, 9, cols[1], 0.95);                                // the sun about to come over it
          })];
        }
        // (a pair of opposite corners: the second one shorter, and in the other colour)
        return place.map((zz, j) => {
          const q = j ? 0.62 : 1, top = Math.round(clamp(c.W * [0.4, 0.28, 0.5][c.pick(3, 51)], 90, 330) * (c.tight ? 0.8 : 1) * q), left = Math.round(clamp(c.H * [0.5, 0.7, 0.36][c.pick(3, 52)], 44, 170) * q);
          return piece("out", `rim-c-${pal}-${c.hue}-${c.rad}-${top}-${left}-${j}`, zz, [-20, -20, top + 6, left + 6], (x) => {
            const P = rimLine(c.rad, top, left, 0.5), k = c.rad * 0.3;
            lightLine(x, P.pt, 96, "rgba(255,255,255,0.96)", (al) => a.rgba(cols[j], al));
            // it dies away along both runs (an ellipse: the run along the edge is longer than the one down the side)
            x.save(); x.translate(k, k); x.scale(top - k, left - k);
            const m = x.createRadialGradient(0, 0, 0, 0, 0, 1); m.addColorStop(0, "#000"); m.addColorStop(0.22, "rgba(0,0,0,0.8)"); m.addColorStop(0.6, "rgba(0,0,0,0.25)"); m.addColorStop(1, "rgba(0,0,0,0)");
            through(x, m); x.restore();
            glow(x, k, k, j ? 6 : 8, cols[1 - j], 0.9);
          });
        });
      },
    },
    // 2 · a comet passing just above the card: its dust tail fanning out, its ion tail straight
    comet: {
      gap: true, places: [["tm"], ["tl"], ["tr"]], tight: [["tm"]],
      make(c, place) {
        const z = place[0], s = c.tight ? 0.72 : 1, len = Math.round([120, 92, 150][c.pick(3, 57)] * s), dir = z === "tr" ? -1 : z === "tl" ? 1 : c.pick(2, 58) ? 1 : -1;
        const at = z === "tl" ? Math.round(30 * s + 12) : z === "tr" ? c.W - Math.round(30 * s + 12) : Math.round(c.W * [0.4, 0.62, 0.5][c.pick(3, 59)]);
        return [piece("out", `comet-${c.hue}-${len}-${dir}-${s}`, { edge: "t", at }, [-len - 14, -30, len + 14, 6], (x) => {
          const a = A(), rgb = tintRGB(c, 0.84, 0.1), hy = -7 * s;
          if (dir < 0) x.scale(-1, 1);
          x.save(); x.translate(0, hy); x.rotate(-0.06);
          const tail = (L, w, al, col) => {
            const g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, a.rgba(col, al)); g.addColorStop(0.35, a.rgba(col, al * 0.42)); g.addColorStop(1, a.rgba(col, 0));
            x.fillStyle = g; x.beginPath(); x.moveTo(0, -1.3); x.quadraticCurveTo(L * 0.5, -w * 0.55, L, -w); x.lineTo(L, w * 0.45); x.quadraticCurveTo(L * 0.5, w * 0.3, 0, 1.3); x.closePath(); x.fill();
          };
          tail(len, 8.5 * s, 0.36, rgb); x.rotate(-0.05); tail(len * 0.82, 2 * s, 0.55, STAR);
          x.restore();
          glow(x, 0, hy, 10 * s, rgb, 1); glow(x, 0, hy, 4 * s, STAR, 1);
        })];
      },
    },
    // 3 · a glint on the glass: a star on the rim, its long spike lying along the edge, two smaller ones beside it
    glint: {
      places: [["tl"], ["tr"], ["bl"], ["br"], ["tm"]], tight: [["tl"], ["tr"]],
      make(c, place) {
        const z = place[0], mid = z === "tm", s = c.tight ? 0.72 : 1, long = Math.round(clamp(c.W * 0.3, 70, 190) * s), back = mid ? long : Math.round(15 * s), pal = c.pick(2, 63), v = c.pick(3, 98);
        const rgb = pal ? tintRGB(c, 0.84, 0.12) : [200, 218, 255];
        const spot = mid ? { edge: "t", at: Math.round(c.W * [0.33, 0.67, 0.5][c.pick(3, 64)]) } : { ...CORNER[z], at: c.rad + Math.round(10 * s) };
        return [piece("out", `glint-${pal}-${v}-${c.hue}-${long}-${back}-${s}`, spot, [-back - 4, -20 * s - 2, long + 4, 16 * s + 2], (x) => {
          const f = A().rgba, sp = (x0, y0, x1, y1, at, w) => {
            const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, f(rgb, 0)); g.addColorStop(at, "rgba(255,255,255,0.95)"); g.addColorStop(1, f(rgb, 0));
            x.strokeStyle = g; x.lineWidth = w; seg(x, x0, y0, x1, y1);
          };
          sp(-back, 0.5, long, 0.5, back / (back + long), 1.1); sp(0, -17 * s, 0, 13 * s, 17 / 30, 1);
          if (v === 1) drawStar(x, "sparkle", 0, 0.5, 8 * s, rgb, 1); else if (v === 2) drawStar(x, "six", 0, 0.5, 7 * s, rgb, 1, 0.26); else glow(x, 0, 0.5, 11 * s, rgb, 1);
          drawStar(x, v === 1 ? "sparkle" : "round", long * 0.42, 0.5, 4.5 * s, rgb, 0.9); glow(x, long * 0.68, 0.5, 3 * s, STAR, 0.8);
        })];
      },
    },
    // 4 · stardust on the rim: fine specks in a faint glow, thick at one place and thinning along the edge
    dust: {
      gap: true, places: [["tl"], ["br"], ["tr"], ["bl"], ["tm"], ["bm"]], tight: [["tl"], ["tr"], ["tm"]],
      make(c, place) {
        const z = place[0], s = c.tight ? 0.78 : 1, pal = c.pick(3, 127), seed = c.seed(128), a = A();
        const cols = [[tintRGB(c, 0.9, 0.08), tintRGB(c, 0.78, 0.14, 30)], [[255, 232, 196], a.rgbOf(0.8, 0.12, 20)], [[206, 226, 255], a.rgbOf(0.8, 0.1, 215)]][pal];
        // at(u, o): the point u (0..1) along the rim's line, o px outside it, and the line's direction there
        const haze = (x, at, pk, len) => {
          x.save(); x.globalCompositeOperation = "lighter";
          const m = Math.ceil(len / 14);
          for (let i = 0; i <= m; i++) { const u = i / m, e = u < pk ? (pk - u) / pk : (u - pk) / (1 - pk), [px, py, q] = at(u, 3); a.blob(x, px, py, 22, 9, cols[1], 0.12 * Math.exp(-2.6 * e), q); }
          x.restore();
        };
        const scatter = (x, r, n, at, pk, reach) => {
          for (let i = 0; i < n; i++) {
            const e = -Math.log(1 - r() * 0.9) / 2.3, u = r() < pk ? pk - e * pk : pk + e * (1 - pk);
            const o = -Math.log(1 - r() * 0.96) * reach * 0.3 - 2, m = r(), f = (1 - e * 0.55) * (1 - Math.max(0, o) / (reach * 1.15));
            if (f <= 0.05) continue;
            const [px, py] = at(u, o);
            dot(x, px, py, 0.45 + r() * r(), a.rgba(m < 0.62 ? STAR : m < 0.9 ? cols[0] : cols[1], (0.4 + 0.6 * r()) * f));
          }
        };
        const glints = (x, r, at, pk) => { for (let i = 0; i < 3; i++) { const [px, py] = at(clamp(pk + (r() - 0.5) * 0.24, 0.03, 0.97), 3 + r() * 7); glow(x, px, py, 3.2 + r() * 1.6, cols[0], 0.92); } };
        if (z[1] === "m") {
          const half = Math.round(clamp(c.W * [0.3, 0.22, 0.36][c.pick(3, 129)], 64, 250)), pk = [0.5, 0.3, 0.7][c.pick(3, 131)], reach = Math.min(Math.round(15 * s), Math.max(8, c.room(z) - 2));
          const at0 = Math.round(clamp(c.W * [0.5, 0.38, 0.62][c.pick(3, 130)], half + 14, c.W - half - 14));
          return [piece("out", `dust-m-${pal}-${c.hue}-${half}-${pk}-${reach}-${seed}`, { edge: z[0], at: at0 }, [-half - 4, -reach - 7, half + 4, 8], (x) => {
            const r = rng(seed), at = (u, o) => [-half + u * 2 * half, -o, 0];
            haze(x, at, pk, 2 * half); scatter(x, r, Math.round(half * 1.3), at, pk, reach); glints(x, r, at, pk);
          })];
        }
        const top = Math.round(clamp(c.W * [0.46, 0.34, 0.58][c.pick(3, 129)], 110, 400) * s), left = Math.round(clamp(c.H * [0.62, 0.44, 0.8][c.pick(3, 130)], 50, 190) * s), bias = [0, -0.3, 0.35][c.pick(3, 131)], reach = Math.min(c.narrow || c.tight ? 12 : 16, Math.max(8, c.room(z) - 2));
        return [piece("out", `dust-c-${pal}-${c.hue}-${c.rad}-${top}-${left}-${bias}-${reach}-${seed}`, z, [-reach - 7, -reach - 7, top + 4, left + 4], (x) => {
          const r = rng(seed), P = rimLine(c.rad, top, left, 0), T = (P.a + P.b / 2) / P.L, pk = T + (bias < 0 ? bias * T : bias * (1 - T));
          const at = (u, o) => { const p = P.pt(u); return [p[0] - p[2] * o, p[1] - p[3] * o, Math.atan2(-p[2], p[3])]; };
          haze(x, at, pk, P.L); scatter(x, r, Math.round(P.L * 0.62), at, pk, reach); glints(x, r, at, pk);
        })];
      },
    },
    // 5 · a veil of nebula behind the card: soft cloud in two near colours along the rim, a bright thread or two in it
    wisp: {
      gap: true, places: [["tr"], ["bl"], ["tl"], ["br"], ["tm"], ["bm"]], tight: [["tr"], ["tl"], ["tm"]],
      make(c, place) {
        const z = place[0], s = c.tight ? 0.76 : 1, pal = c.pick(3, 132), seed = c.seed(133), a = A();
        const hs = [[0, 30], [-26, 12], [16, 46]][pal].map((d) => a.safe(c.hue + d));
        const veil = (x, r, at, pk, len) => {
          const m = Math.max(5, Math.round(len / 26));
          x.save(); x.globalCompositeOperation = "lighter";
          for (let i = 0; i <= m; i++) {
            const u = clamp((i + (r() - 0.5) * 0.5) / m, 0, 1), e = u < pk ? (pk - u) / pk : (u - pk) / (1 - pk), w = Math.exp(-2.6 * e * e);
            const [px, py, q] = at(u, 5 + r() * 5);
            a.blob(x, px, py, (26 + r() * 22) * (0.55 + 0.45 * w) * s, (7 + r() * 6) * (0.6 + 0.4 * w) * s, a.rgbOf(0.6 + 0.12 * r(), 0.15, hs[i % 2]), (0.24 + 0.14 * r()) * w, q + (r() - 0.5) * 0.36);
          }
          x.restore(); x.lineCap = "butt";
          for (let j = 0; j < 2; j++) {                  // threads of light in it, wavering
            const u0 = clamp(pk - (0.16 + r() * 0.14), 0, 1), u1 = clamp(pk + 0.12 + r() * 0.16, 0, 1), ph = r() * 6, off = 4 + j * 4.5, rgb = a.rgbOf(0.86, 0.09, hs[j]);
            graded(x, (t) => { const u = u0 + (u1 - u0) * t; return at(u, off + Math.sin((u * len) / 17 + ph) * 1.8); }, Math.ceil(((u1 - u0) * len) / 4), (t) => a.rgba(rgb, 0.4 * fade(t, 0.35, 0.65)), 1.2);
          }
          for (let i = 0; i < 6; i++) { const [px, py] = at(clamp(pk + (r() - 0.5) * 0.5, 0, 1), 3 + r() * 11); dot(x, px, py, 0.6 + r() * 0.7, ink(0.45 + r() * 0.45)); }
        };
        if (z[1] === "m") {
          const half = Math.round(clamp(c.W * [0.28, 0.2, 0.34][c.pick(3, 140)], 70, 240)), pk = [0.5, 0.34, 0.66][c.pick(3, 141)], at0 = Math.round(clamp(c.W * [0.5, 0.36, 0.64][c.pick(3, 142)], half + 12, c.W - half - 12));
          return [piece("out", `wisp-m-${pal}-${c.hue}-${half}-${pk}-${s}-${seed}`, { edge: z[0], at: at0 }, [-half - 30, -34, half + 30, 4], (x) => {
            const r = rng(seed); veil(x, r, (u, o) => [-half + u * 2 * half, -o, 0], pk, 2 * half);
            through(x, hump(x.createLinearGradient(-half - 30, 0, half + 30, 0), pk)); behind(x, c.rad, false);
          })];
        }
        const top = Math.round(clamp(c.W * [0.44, 0.32, 0.56][c.pick(3, 140)], 110, 380) * s), left = Math.round(clamp(c.H * [0.6, 0.42, 0.8][c.pick(3, 141)], 50, 180) * s), bias = [0, -0.28, 0.3][c.pick(3, 142)];
        return [piece("out", `wisp-c-${pal}-${c.hue}-${c.rad}-${top}-${left}-${bias}-${s}-${seed}`, z, [-34, -34, top + 20, left + 20], (x) => {
          const r = rng(seed), P = rimLine(c.rad, top, left, 0), T = (P.a + P.b / 2) / P.L, pk = T + (bias < 0 ? bias * T : bias * (1 - T));
          veil(x, r, (u, o) => { const p = P.pt(u); return [p[0] - p[2] * o, p[1] - p[3] * o, Math.atan2(-p[2], p[3])]; }, pk, P.L);
          // it thins to nothing toward both ends of its run
          x.save(); x.translate(c.rad * 0.3, c.rad * 0.3); x.scale(top + 14, left + 14);
          const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, "#000"); g.addColorStop(0.5, "rgba(0,0,0,0.8)"); g.addColorStop(0.82, "rgba(0,0,0,0.22)"); g.addColorStop(1, "rgba(0,0,0,0)");
          through(x, g); x.restore();
          behind(x, c.rad);
        })];
      },
    },
    // 6 · a planet's limb behind the edge: a long shallow arc, dawn at one place on it, its dark body under the arc
    horizon: {
      gap: true, places: [["tm"], ["bm"]], tight: [["tm"]],
      make(c, place) {
        const z = place[0], s = c.tight ? 0.82 : 1, half = Math.round(clamp(c.W * [0.3, 0.24, 0.36][c.pick(3, 134)], 70, 260)), rise = Math.min(Math.round([15, 12, 18][c.pick(3, 135)] * s), Math.max(8, c.room(z) - 5)), dawn = [0.3, 0.7, 0.55][c.pick(3, 136)], pal = c.pick(3, 137), bands = c.pick(2, 138), a = A();
        const R0 = (half * half + rise * rise) / (2 * rise), at = Math.round(clamp(c.W * [0.5, 0.4, 0.6][c.pick(3, 139)], half + 14, c.W - half - 14));
        const cols = pal === 0 ? [tintRGB(c, 0.8, 0.14), tintRGB(c, 0.9, 0.08, 40)] : pal === 1 ? [a.rgbOf(0.8, 0.13, 10), a.rgbOf(0.9, 0.09, 30)] : [a.rgbOf(0.8, 0.12, 232), a.rgbOf(0.9, 0.07, 195)];
        return [piece("out", `horizon-${c.hue}-${half}-${rise}-${dawn}-${pal}-${bands}`, { edge: z[0], at }, [-half - 8, -rise - 16, half + 8, 4], (x) => {
          const cy = R0 - rise, limb = (d) => (t) => { const px = -half + t * 2 * half; return [px, cy - Math.sqrt(Math.max(0, (R0 - d) * (R0 - d) - px * px))]; };
          lightLine(x, limb(0), 64, "rgba(255,255,255,0.96)", (al) => a.rgba(cols[0], al * 1.1), 1.3);
          through(x, hump(x.createLinearGradient(-half, 0, half, 0), dawn));
          glow(x, ...limb(0)(dawn), 9, cols[1], 0.92);     // the sun about to rise over it
          x.save(); x.globalCompositeOperation = "destination-over";
          if (bands) for (const [d, w, al] of [[4, 1.8, 0.3], [7.5, 1.1, 0.2], [11, 2.4, 0.17]]) {     // its cloud bands, under the limb
            const g = x.createLinearGradient(-half, 0, half, 0); g.addColorStop(0, a.rgba(cols[0], 0)); g.addColorStop(0.3, a.rgba(cols[0], al)); g.addColorStop(0.7, a.rgba(cols[0], al)); g.addColorStop(1, a.rgba(cols[0], 0));
            x.strokeStyle = g; x.lineWidth = w; x.beginPath(); x.arc(0, cy, R0 - d, 0, TAU); x.stroke();
          }
          const body = x.createLinearGradient(0, -rise, 0, 2); body.addColorStop(0, "rgba(7,9,26,0.66)"); body.addColorStop(1, "rgba(7,9,26,0.46)");
          x.fillStyle = body; x.beginPath(); x.arc(0, cy, R0, 0, TAU); x.fill();
          x.restore();
          behind(x, c.rad, false);
        })];
      },
    },
  };

  // ================================================================ soft light · backgrounds
  const NG = {
    // 1 · a nebula in a corner: clouds of two or three colours, a lane of dust, a few stars
    nebula: {
      make(c) {
        const s = c.tight ? 0.66 : 1, seed = c.seed(82), pal = c.pick(3, 83), w = Math.round(Math.min(c.W * 0.7, 340 * s)), h = Math.round(Math.min(c.H, 200 * s));
        const z = free(c, [["tr", "br", "bl"], ["br", "tr", "bl"], ["bl", "tr", "br"]][c.pick(3, 81)], w, h);
        return [piece("in", `neb-${c.hue}-${w}x${h}-${pal}-${c.sp % 3}-${seed}`, z, [0, 0, w, h], (x) => {
          // (colours near the card's own: a cloud of another hue would lie on the glass like a stain)
          const r = rng(seed), a = A(), hs = [[0, 28, -26], [0, -36, 16], [20, -20, 44]][pal].map((d) => a.safe(c.hue + d));
          x.globalCompositeOperation = "lighter";
          for (let i = 0; i < 6; i++) {
            const k = i / 5;
            a.blob(x, w * (0.06 + 0.52 * k + (r() - 0.5) * 0.16), h * (0.08 + 0.4 * k * k + (r() - 0.5) * 0.16), (74 - 26 * k + r() * 30) * s, (42 - 12 * k + r() * 18) * s, a.rgbOf(0.62, 0.14, hs[i % 3]), 0.3 - 0.15 * k, r() * 3);
          }
          x.globalCompositeOperation = "source-over";
          a.blob(x, w * 0.3, h * 0.24, 64 * s, 13 * s, [6, 8, 26], 0.42, 0.45);
          for (let i = 0; i < 18; i++) { const px = r() * w * 0.8, py = r() * h * 0.7, f = 1 - Math.hypot(px / w, py / h); if (f > 0.2) speck(x, px, py, 0.5 + r() * 0.8, 0.3 + 0.5 * f * r()); }
          drawStar(x, ["cross", "sparkle", "six"][c.sp % 3], w * 0.15, h * 0.18, 6 * s, STAR, 0.85);
          drawStar(x, "double", w * 0.4, h * 0.1, 3.4 * s, SC[1], 0.7);
          edgeFade(x, w, h, 0.6, 0.55);
        }, { op: 1, k: 0.3, f: 9 })];
      },
    },
    // 2 · the Milky Way crossing the card: a band of faint stars, lit from within, a dark lane down its middle
    milkyway: {
      make(c) {
        const W = c.W, H = c.H + 12, seed = c.seed(84), up = c.pick(2, 85);
        return [raw(`mw-${c.hue}-${W}x${H}-${up}-${c.sp % 3}-${seed}`, "tl", W, H, (x) => {
          const r = rng(seed), L = Math.hypot(W, H), bw = Math.min(64, H * 0.3);
          x.save(); x.translate(W / 2, H / 2); x.rotate(Math.atan2(up ? -H : H, W) * 0.7);
          const g = x.createLinearGradient(0, -bw, 0, bw);
          g.addColorStop(0, ink(0)); g.addColorStop(0.36, tint(c, 0.74, 0.09, 0.12)); g.addColorStop(0.5, ink(0.03)); g.addColorStop(0.64, tint(c, 0.74, 0.09, 0.1, 40)); g.addColorStop(1, ink(0));
          x.fillStyle = g; x.fillRect(-L, -bw, 2 * L, 2 * bw);
          for (let i = 0; i < Math.round(W * 0.55); i++) speck(x, (r() - 0.5) * L * 1.1, gauss(r) * bw * 0.36, 0.35 + r() * r() * 1.1, 0.2 + r() * 0.5);
          for (let i = 0; i < 4; i++) drawStar(x, ["sparkle", "cross", "round", "double"][(i + c.sp) % 4], (r() - 0.5) * L * 0.8, gauss(r) * bw * 0.3, 3 + r() * 2.4, i ? SC[(i + c.sp) % 6] : tintRGB(c, 0.86, 0.1), 0.8);
          x.restore();
        }, { op: 1, k: 0.3 })];
      },
    },
    // 3 · the moon rising behind the card's foot, in the gap of its last row: pale, its limb soft, in a glow of the
    //     card's colour
    moonwm: {
      make(c) {
        const W = c.W, fg = c.gap.foot, R0 = Math.round(clamp(W * 0.11, 42, 84)), cap = Math.round(R0 * [0.46, 0.58, 0.38][c.pick(3, 86)]), Hh = cap + 46;
        const cx = fg.ok ? Math.round(clamp(W - fg.off, R0 * 0.8, W - R0 * 0.8)) : Math.round(W * [0.4, 0.5, 0.33, 0.58][c.pick(4, 87)]);
        return [raw(`moonrise-${c.hue}-${W}-${R0}-${cap}-${cx}`, "bl", W, Hh, (x) => {
          const a = A(), cy = Hh - cap + R0;
          x.globalAlpha = 0.42; moon(x, cx, cy, R0, 0.5, { halo: 0, seas: 2 }); x.globalAlpha = 1;
          const m = x.createRadialGradient(cx, cy, R0 * 0.82, cx, cy, R0 + 0.5); m.addColorStop(0, "#000"); m.addColorStop(0.7, "rgba(0,0,0,0.78)"); m.addColorStop(1, "rgba(0,0,0,0)");
          through(x, m);                                 // its limb, softened
          x.save(); x.globalCompositeOperation = "source-atop"; x.fillStyle = tint(c, 0.8, 0.1, 0.2); x.fillRect(0, 0, W, Hh); x.restore();   // a little of the card's colour on it
          x.save(); x.globalCompositeOperation = "destination-over"; a.blob(x, cx, Hh - cap * 0.45, R0 * 1.9, cap + 38, tintRGB(c, 0.8, 0.08), 0.2); x.restore();   // its glow, under it
        }, { op: 1, k: 0.12, f: 8 })];
      },
    },
    // 4 · a field of stars, thick in one corner and thinning across the card
    stars: {
      make(c) {
        const W = c.W, H = c.H + 12, seed = c.seed(88), cnr = c.pick(4, 89);
        return [raw(`stars-${c.hue}-${W}x${H}-${cnr}-${c.sp % 35}-${seed}`, "tl", W, H, (x) => {
          const r = rng(seed), fx = cnr % 2 ? W : 0, fy = cnr > 1 ? H : 0, D = Math.hypot(W, H);
          for (let i = 0; i < Math.round((W * H) / 900); i++) {
            const px = r() * W, py = r() * H, f = Math.pow(1 - Math.hypot(px - fx, py - fy) / D, 2.4);
            if (r() < f * 1.5 + 0.04) speck(x, px, py, 0.4 + r() * r() * 1.3, 0.25 + r() * 0.55);
          }
          for (let i = 0; i < 5; i++) {                  // the bright ones: each of another kind and colour
            const q = r() * 1.5, d = (0.07 + r() * 0.3) * D, px = clamp(fx + Math.cos(q) * d * (fx ? -1 : 1), 12, W - 12), py = clamp(fy + Math.sin(q) * d * (fy ? -1 : 1), 12, H - 12);
            drawStar(x, ["cross", "sparkle", "round", "six", "double", "ring", "eight"][(i * 3 + c.sp) % 7], px, py, 3.6 + r() * 3.4, [tintRGB(c, 0.84, 0.11), STAR, SC[2], SC[1], SC[3]][i], 0.85);
          }
        }, { op: 1, k: 0.3 })];
      },
    },
    // 5 · an afterglow along the foot, over a thin bright horizon
    afterglow: {
      make(c) {
        const W = c.W, Hh = Math.round(Math.min(120, c.H * 0.6)), pal = c.pick(3, 90), at = [0.3, 0.7, 0.5][c.pick(3, 91)];
        return [raw(`after-${c.hue}-${W}x${Hh}-${pal}-${at}`, "bl", W, Hh, (x) => {
          const a = A(), cols = pal === 0 ? [tintRGB(c, 0.68, 0.17), tintRGB(c, 0.82, 0.12, 50)] : pal === 1 ? [a.rgbOf(0.66, 0.18, 5), a.rgbOf(0.84, 0.11, 28)] : [a.rgbOf(0.64, 0.15, 255), a.rgbOf(0.84, 0.1, 205)];
          // (the light keeps low, under the card's last row; over it only a haze, which the row parts across its whole width)
          a.blob(x, W * at, Hh + 6, W * 0.6, Hh * 0.8, cols[0], 0.13); a.blob(x, W * at, Hh + 10, W * 0.5, 44, cols[0], 0.5); a.blob(x, W * at, Hh + 6, W * 0.26, 24, cols[1], 0.45);
          const g = x.createLinearGradient(0, 0, W, 0);
          g.addColorStop(0, a.rgba(cols[1], 0)); g.addColorStop(clamp(at - 0.22, 0.04, 0.9), a.rgba(cols[1], 0.5)); g.addColorStop(at, "rgba(255,255,255,0.92)"); g.addColorStop(clamp(at + 0.22, 0.1, 0.96), a.rgba(cols[1], 0.5)); g.addColorStop(1, a.rgba(cols[1], 0));
          x.strokeStyle = g; x.lineWidth = 1.1; x.beginPath(); x.moveTo(0, Hh - 3); x.quadraticCurveTo(W / 2, Hh - 10, W, Hh - 3); x.stroke();
        }, { op: 1, k: 0.3, f: 9, band: true })];
      },
    },
    // 6 · a sheen: two bands of light lying across the glass
    sheen: {
      make(c) {
        const W = c.W, H = c.H + 12, v = c.pick(3, 92);
        return [raw(`sheen-${W}x${H}-${v}`, "tl", W, H, (x) => {
          x.translate(W * [0.3, 0.62, 0.8][v], H / 2); x.rotate(0.5);
          for (const [off, bw, al] of [[0, 46, 0.085], [66, 13, 0.07]]) {
            const g = x.createLinearGradient(off - bw, 0, off + bw, 0); g.addColorStop(0, ink(0)); g.addColorStop(0.5, ink(al)); g.addColorStop(1, ink(0));
            x.fillStyle = g; x.fillRect(off - bw, -2 * H - W, 2 * bw, 4 * H + 2 * W);
          }
        }, { op: 1, k: 0.45, f: 12 })];
      },
    },
    // 7 · a spiral galaxy seen at a slant: in a corner that is clear of text, else in the gap of the card's last row
    galaxy: {
      make(c) {
        const s = c.tight ? 0.66 : 1, seed = c.seed(105), tilt = [-0.5, 0.4, -0.2][c.pick(3, 106)], fg = c.gap.foot, fl = 0.42;
        const w = Math.round(Math.min(c.W * 0.6, 250 * s)), h = Math.round(Math.min(c.H, 150 * s));
        const z = free(c, [["br", "tr", "bl"], ["tr", "br", "bl"], ["bl", "br", "tr"]][c.pick(3, 104)], w, h);
        const draw = (x, cx, cy, R0, star) => {
          const r = rng(seed), a = A(), ct = Math.cos(tilt), st = Math.sin(tilt), at = (u, v) => [cx + u * ct - v * fl * st, cy + u * st + v * fl * ct];
          a.blob(x, cx, cy, R0 * 1.05, R0 * 1.05 * fl, tintRGB(c, 0.62, 0.13), 0.22, tilt);
          a.blob(x, cx, cy, R0 * 0.6, R0 * 0.6 * fl, tintRGB(c, 0.72, 0.1, 40), 0.2, tilt);
          for (const arm of [0, Math.PI]) for (let i = 0; i < 150; i++) {     // two arms of stars, winding out
            const t = Math.pow(r(), 0.8), q = arm + t * 4.4 + gauss(r) * 0.12, d = R0 * (0.14 + 0.86 * t) * (1 + gauss(r) * 0.05), [px, py] = at(Math.cos(q) * d, Math.sin(q) * d);
            speck(x, px, py, 0.35 + r() * r() * 1.1, (0.2 + r() * 0.5) * (1 - t * 0.55));
          }
          for (let i = 0; i < 40; i++) { const q = r() * TAU, d = R0 * Math.sqrt(r()) * 1.05, [px, py] = at(Math.cos(q) * d, Math.sin(q) * d); speck(x, px, py, 0.3 + r() * 0.5, 0.14 + r() * 0.2); }
          glow(x, cx, cy, R0 * 0.3, [255, 236, 214], 0.75);
          if (star) drawStar(x, "cross", w * 0.84, h * 0.2, 3.4, STAR, 0.7);
        };
        if (c.cover && c.cover(z, w, h) > 0.1 && fg.ok && fg.w >= 170) {
          const W = c.W, R0 = Math.round(Math.min(70 * s + 8, fg.w * 0.34)), Hh = Math.round(Math.min(c.H, R0 * 1.5 + 30)), ext = R0 * Math.hypot(Math.sin(tilt), fl * Math.cos(tilt));
          return [raw(`galaxy-f-${c.hue}-${W}-${Hh}-${fg.off}-${fg.dy}-${R0}-${tilt}-${seed}`, "bl", W, Hh, (x) => draw(x, W - fg.off, Hh - Math.max(fg.dy, ext + 5), R0, false), { op: 1, k: 0.3, f: 8 })];
        }
        return [piece("in", `galaxy-${c.hue}-${w}x${h}-${tilt}-${seed}`, z, [0, 0, w, h], (x) => draw(x, w * 0.4, h * 0.42, Math.min(w * 0.36, h * 0.62), true), { op: 1, k: 0.3, f: 8 })];
      },
    },
  };

  // ================================================================ the kit: "mix", all eleven borders and all thirteen backgrounds
  // (the deck never deals a border with a background of the same motif: a thread with a constellation, a veil with a
  //  nebula, stardust with a field of stars, light on the rim with light along the foot)
  V.kits.mix = { id: "mix", borders: { ...AB, ...NB }, bgs: { ...AG, ...NG },
    deck: [["rimlight", "graticule"], ["thread", "moonwm"], ["comet", "constellation"], ["dust", "polar"], ["glint", "orrery"], ["trails", "afterglow"], ["figure", "stars"], ["orbits", "sheen"],
      ["wisp", "analemma"], ["ring", "nebula"], [null, "galaxy"], ["horizon", "graticule"], ["rimlight", "constellation"], ["thread", "ecliptic"], ["trails", "milkyway"], ["comet", "polar"]] };
})();

window.__cardArt.start();
