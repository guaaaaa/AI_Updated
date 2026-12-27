/* The sidebar as one piece (wide layout only): one pane of glass from top to bottom (frosted by day, clear over the
   stars at night) with no sill, and the art in the space below the last nav item. A canvas behind the nav carries
   that art's sky up the bar's whole height: by day the hour's light and a few paper clouds, at night stars and a
   veil of the sky's own dark behind the list; all of it keeps clear of the words.
   night  an astrolabe set for New York: the plate (horizon, circles of altitude, tropics) is cut for the city's
          latitude, and the ecliptic, the sun and the moon (in its phase) lie where they are at this hour.
          The rete is the site's: one star per nav item, in the nav's order and colours; the page's own is the
          bright one. It is geared to the scroll: every px turns it clockwise by the same angle on every page, so
          the page's star leaves its place and crosses the sky as you read. Its path shows the way it has come, the
          page's headings (marks) and where the page ends. A change of page never turns the rete: a spark runs along
          the figure to the new page's star, which lights with a ring. Click a star or a mark to go there; point at a
          nav item and its star is named, point at a star and its nav item answers. A window too short for the
          instrument shows tonight's moon.
   day    the hour's cut-paper landscape; the page's headings are flowers on the near hill, each one opening as you
          reach it (click one to go there). The caption is a herbarium label. In the Sakura style the hills are in
          blossom under a far peak, and the headings are the buds on a cherry branch that comes in across the top.
   It paints with backdrop.js's helpers (window.__bgxArt) and follows its frames. ?hour=H previews another hour (as in
   index.html), ?moon=0..1 a phase of the moon. */
(() => {
  "use strict";
  const R = document.documentElement, qs = new URLSearchParams(location.search), art = window.__bgxArt;
  const side = document.querySelector(".nav-sidebar");
  if (!art || !side) return;
  const { ok, rgbOf, rgba, safe, blob, rng, ss, cutPiece, leafPts, ovalPts, ellipsePts, wash, blossom, cherryBud, loosePetal, PINKS, isSakura } = art;
  const dark = () => R.dataset.backdrop === "voyage";
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const tabHue = () => parseFloat(R.style.getPropertyValue("--tab-hue")) || 250;
  const debounce = (fn) => { let t = 0; return (ms = 80) => { clearTimeout(t); t = setTimeout(fn, ms); }; };
  function sprite(w, h, draw) {   // an offscreen canvas of w x h css px at the screen's density, drawn in css px
    const d = DPR(), cw = Math.max(1, Math.ceil(w * d)), ch = Math.max(1, Math.ceil(h * d));
    const c = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(cw, ch) : el("canvas", { width: cw, height: ch });
    const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); draw(x); c.w = w; c.h = h; return c;
  }

  // ---------- cut paper (the collage's own painter)
  // cut petals round a paper heart
  function flower(x, cx, cy, fr, hue, r, n = 6, rot = 0.2, sh = [4, 1.6, 0.16]) {
    for (let i = 0; i < n; i++) { const q = (i / n) * 6.2832 + rot; cutPiece(x, ovalPts(cx + Math.cos(q) * fr * 0.62, cy + Math.sin(q) * fr * 0.62, fr * 0.64, fr * 0.43, q, 24, 0.1), [0.83, 0.095, hue + (i % 2) * 10], r, sh, 18); }
    cutPiece(x, ovalPts(cx, cy, fr * 0.34, fr * 0.32, 0, 20), [0.87, 0.11, 92], r, [3, 1.2, sh[2]], -20);
  }
  function bud(x, bx, by, ang, s, hue, r, sh = [3, 1.2, 0.14]) {   // a closed bud: a pointed oval in two sepals
    const c = Math.cos(ang), sn = Math.sin(ang);
    cutPiece(x, ovalPts(bx + c * s * 0.58, by + sn * s * 0.58, s * 0.6, s * 0.34, ang, 22, 0.55), [0.82, 0.1, hue], r, sh);
    for (const d of [-0.55, 0.55]) cutPiece(x, leafPts(bx, by, ang + d, s * 0.62, s * 0.17, 0, 8), [0.76, 0.08, 145], r, sh);
  }

  // ---------- the night sky
  function glow(x, cx, cy, rr, rgb, a = 1) {           // a star: a white core in a coloured halo
    const gl = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
    gl.addColorStop(0, `rgba(255,255,255,${a})`); gl.addColorStop(0.18, rgba(rgb, 0.75 * a)); gl.addColorStop(0.5, rgba(rgb, 0.16 * a)); gl.addColorStop(1, rgba(rgb, 0));
    x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill();
  }
  function spikes(x, cx, cy, L, rgb, a = 1, rot = 0) { // a bright star's four diffraction spikes
    for (const q of [rot, rot + Math.PI / 2]) {
      const dx = Math.cos(q) * L, dy = Math.sin(q) * L, sp = x.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      sp.addColorStop(0, rgba(rgb, 0)); sp.addColorStop(0.5, `rgba(255,255,255,${0.9 * a})`); sp.addColorStop(1, rgba(rgb, 0));
      x.strokeStyle = sp; x.lineWidth = 1; x.beginPath(); x.moveTo(cx - dx, cy - dy); x.lineTo(cx + dx, cy + dy); x.stroke();
    }
  }
  const speck = (x, cx, cy, rr, a) => { x.fillStyle = `rgba(228,234,255,${a})`; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); };

  // ---------- time and sky, as the page shows them
  function nyNow() {
    const now = new Date(), f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", hourCycle: "h23" });
    let [h, m] = f.format(now).split(":").map(Number);
    if (qs.get("hour") !== null) h = +qs.get("hour");
    const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(now);   // "Dec 11": the label keeps one line
    const t = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    return { h, m, t, day, now };
  }
  const SKY_NAME = { dawn: "Dawn", day: "Daylight", golden: "Golden hour", blue: "Blue hour", dusk: "Dusk", night: "Night", predawn: "Before dawn" };
  // The sun's and the moon's places among the stars at an instant: ecliptic longitude (and the moon's latitude) in
  // degrees, from the largest terms of their theories (the sun within 0.01 degrees, the moon within about 0.3).
  const RAD = Math.PI / 180;
  function sunLon(date) {
    const d = (date - Date.UTC(2000, 0, 1, 12)) / 864e5, gm = (357.529 + 0.98560028 * d) * RAD;
    return 280.459 + 0.98564736 * d + 1.915 * Math.sin(gm) + 0.02 * Math.sin(2 * gm);
  }
  function moonPhase(date) {
    const T = (date - Date.UTC(2000, 0, 1, 12)) / 864e5 / 36525, s = (a, b) => Math.sin((a + b * T) * RAD), syn = 29.530588853;
    let lon = 218.32 + 481267.881 * T + 6.29 * s(135.0, 477198.87) - 1.27 * s(259.3, -413335.36) + 0.66 * s(235.7, 890534.22)
      + 0.21 * s(269.9, 954397.74) - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.5, 966404.03);
    let lat = 5.13 * s(93.3, 483202.02) + 0.28 * s(228.2, 960400.89) - 0.28 * s(318.3, 6003.15) - 0.17 * s(217.6, -407332.21);
    const sun = sunLon(date);
    let ph = ((((lon - sun) % 360) + 360) % 360) / 360;                       // how far round from the sun: 0 new, 0.5 full
    if (qs.get("moon") !== null) { ph = +qs.get("moon"); lon = sun + ph * 360; lat = 0; }
    // a quarter or a new or full moon is named for about a day either side of the exact moment, as almanacs do
    const d = ph * syn, q = syn / 4, near = (x) => Math.abs(d - x) < 1.1;
    const name = d < 1.1 || d > syn - 1.1 ? "New moon" : near(q) ? "First quarter" : near(2 * q) ? "Full moon" : near(3 * q) ? "Last quarter"
      : d < q ? "Waxing crescent" : d < 2 * q ? "Waxing gibbous" : d < 3 * q ? "Waning gibbous" : "Waning crescent";
    return { ph, lit: (1 - Math.cos(lat * RAD) * Math.cos(2 * Math.PI * ph)) / 2, name, lon, lat };
  }

  // ---------- the window: two glass layers behind the sidebar's content (frosted down to the window, clear over it),
  // and below the nav the art, the click targets on it and the day's caption
  const clear = el("div", { className: "side-layer side-clear" }), frost = el("div", { className: "side-layer side-frost" });
  const back = el("canvas", { className: "side-back" });   // behind the nav, for the bar's whole height
  back.setAttribute("aria-hidden", "true");
  side.prepend(clear, frost, back);
  const foot = el("div", { className: "side-win" }), cv = el("canvas", { className: "side-art" }), hits = el("div", { className: "side-hits" }), cap = el("div", { className: "side-cap" });
  // night: the layers of the instrument that lie over the plate. The rete is two layers that turn as one: under the
  // Earth's shade the figure and its stars (they dim when they set), over it what the pointer meets and the names.
  const sky = el("div", { className: "side-sky", hidden: true }), track = el("canvas"), veil = el("canvas", { className: "side-veil" });
  const reteA = el("div", { className: "side-rete" }), reteCv = el("canvas"), reteB = el("div", { className: "side-rete" });
  // the page star's tail turns with the rete too; the box it turns in shows it only along the way the star has come
  const tail = el("div", { className: "side-tail" }), tailRot = el("div", { className: "side-rete" }), tailCv = el("canvas");
  tailRot.append(tailCv); tail.append(tailRot);
  reteA.append(reteCv); sky.append(track, tail, reteA, veil, reteB);
  for (const c of [cv, track, tailCv, reteCv, veil]) c.setAttribute("aria-hidden", "true");
  foot.append(cv, sky, hits, cap); side.append(foot);
  side.classList.add("has-win");
  const say = (head, sub) => cap.replaceChildren(el("b", { textContent: head }), el("span", { textContent: sub }));
  const hook = window.__sideWin = { bare: false };       // for the checks; bare: names are shown without their letters
  let fw = 0, fh = 0, g = null, painted = "", pageH = 0, sc = null, gb = null, bw = 0, bh = 0;
  function fit() {
    const r = foot.getBoundingClientRect(), d = DPR();
    fw = Math.round(r.width); fh = Math.round(r.height);
    const cw = Math.max(1, Math.round(fw * d)), ch = Math.max(1, Math.round(fh * d));
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; painted = ""; }   // a resize clears it
    g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0);
    bw = side.clientWidth; bh = side.clientHeight;
    const w = Math.max(1, Math.round(bw * d)), h = Math.max(1, Math.round(bh * d));
    if (back.width !== w || back.height !== h) { back.width = w; back.height = h; painted = ""; }
    gb = back.getContext("2d"); gb.setTransform(d, 0, 0, d, 0, 0);
  }
  // the page's sections: where each heading comes up in the scroll (y in px; t: 0 = top, 1 = bottom). A mark shows the
  // heading's words, or the shorter name it carries (data-mark: a Vision pick's person)
  function sections() {
    const maxY = Math.max(1, R.scrollHeight - innerHeight), out = [];
    for (const h of document.querySelectorAll("#main h2")) {
      const label = h.dataset.mark || h.textContent.trim();
      if (!label || label.length > 32 || !h.getClientRects().length) continue;
      const y = clamp(h.getBoundingClientRect().top + scrollY - innerHeight * 0.3, 0, maxY);   // reached once it is in the top third
      out.push({ el: h, label, y, t: y / maxY });
    }
    return out.slice(0, 7);
  }
  const current = (p) => (sc ? sc.secs.reduce((c, s, i) => (p >= s.t - 0.002 ? i : c), -1) : -1);
  const smooth = () => (still.matches ? "auto" : "smooth");
  // ---------- night
  function drawMoon(g, x, y, r, ph, bead) {
    const waxing = ph < 0.5, lit = (1 - Math.cos(2 * Math.PI * ph)) / 2;
    // as a small bead on the instrument a thin crescent keeps a width that reads (a new moon stays dark)
    const f = bead && lit > 0.012 ? Math.min(Math.cos(2 * Math.PI * ph), 0.66) : Math.cos(2 * Math.PI * ph);
    const halo = g.createRadialGradient(x, y, r * 0.8, x, y, r * 5);
    halo.addColorStop(0, ok(0.92, 0.03, 250, 0.1 + 0.22 * lit)); halo.addColorStop(0.35, ok(0.8, 0.05, 255, 0.04 + 0.08 * lit)); halo.addColorStop(1, ok(0.6, 0.05, 260, 0));
    g.fillStyle = halo; g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
    const es = g.createRadialGradient(x + r * 0.3, y - r * 0.2, r * 0.2, x, y, r);   // the dark side, faintly lit by earthshine
    es.addColorStop(0, ok(0.4, 0.03, 250, 0.42)); es.addColorStop(1, ok(0.3, 0.035, 258, 0.36));
    g.fillStyle = es; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.save(); g.beginPath();                          // the lit side: a half disc and the terminator's half ellipse
    if (waxing) g.arc(x, y, r, -Math.PI / 2, Math.PI / 2, false); else g.arc(x, y, r, Math.PI / 2, -Math.PI / 2, false);
    if (waxing) g.ellipse(x, y, r * Math.abs(f), r, 0, Math.PI / 2, -Math.PI / 2, f > 0); else g.ellipse(x, y, r * Math.abs(f), r, 0, -Math.PI / 2, Math.PI / 2, f > 0);
    g.closePath(); g.clip();
    const body = g.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r * 1.05);
    body.addColorStop(0, ok(0.97, 0.02, 95)); body.addColorStop(0.7, ok(0.92, 0.025, 85)); body.addColorStop(1, ok(0.82, 0.03, 75));
    g.fillStyle = body; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    for (const [mx, my, mr, a] of [[-0.32, -0.34, 0.3, 0.2], [0.2, -0.3, 0.2, 0.17], [0.34, 0.02, 0.24, 0.16], [-0.5, 0.12, 0.34, 0.15], [0.05, 0.36, 0.16, 0.12], [-0.08, -0.02, 0.16, 0.1]])
      blob(g, x + mx * r, y + my * r, mr * r, mr * r * 0.85, rgbOf(0.7, 0.02, 250), a);   // the seas, where they are
    g.restore();
    if (bead) { g.strokeStyle = ok(0.9, 0.035, 250, 0.5); g.lineWidth = 0.9; g.beginPath(); g.arc(x, y, r + 0.2, 0, 7); g.stroke(); }   // the whole disc, outlined
  }
  // a window too short for the instrument: tonight's moon and a few stars
  function paintMoon() {
    const m = moonPhase(new Date()), mr = clamp(fh * 0.11, 12, 24), mx = fw * 0.3, my = clamp(fh * 0.42, mr * 2, fh - mr * 2);
    g.clearRect(0, 0, fw, fh);
    drawMoon(g, mx, my, mr, m.ph);
    sc = { dark: true, frame: () => {}, secs: [], hover: -1, keep: [mx, my, mr * 2.4] };   // keep: the bar's stars stay off it
  }

  // ---------- night: an astrolabe set for New York
  // South is at the top, east on the left, as on the instrument: the sky turns clockwise. Everything is placed by
  // the same projection (from the south celestial pole onto the equator's plane), so the sun and the moon cross the
  // horizon's arc when they really rise and set over the city.
  const LAT = (40.71 * Math.PI) / 180, LON = -74.006, EPS = (23.439 * Math.PI) / 180, TAU = 2 * Math.PI;
  // The rete's stars, one per nav item in order: where each stands while a page is at its top (its hour angle in
  // degrees: 0 on the meridian, east negative) and its distance from the pole (of the plate's radius). A zigzag
  // chain that has just risen in the east: each star is up for a long way from there (74 to 169 degrees), and no
  // two share a circle, so one star's path never runs through another's place. The places leave every page star's
  // name a side that is clear of the other stars (sideOf).
  const RETE = [[-82, 0.58], [-59, 0.43], [-37, 0.79], [-26, 0.5], [-13, 0.71], [1, 0.36], [8, 0.64]];
  // The rete is geared to the scroll: GEAR degrees clockwise for every px, on every page (a full turn in 7200 px).
  // The same scroll is always the same turn, whatever the page's length, and nothing else ever turns it. The scroll
  // timeline's animation (style.css) runs over SPAN px of scroll, far more than any page has, and ends at --turn-end.
  const GEAR = 0.05, SPAN = 1e7;
  sky.style.setProperty("--turn-end", `${GEAR * SPAN}deg`);
  function skyNow() {      // local sidereal time, and where the sun and the moon are (hour angle, declination)
    const { h, now } = nyNow();
    const realH = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(now);
    const date = new Date(now.getTime() + (h - realH) * 36e5);              // ?hour=H moves the instant too
    const d = (date - Date.UTC(2000, 0, 1, 12)) / 864e5;                    // days since J2000
    const lst = ((((18.697374558 + 24.06570982441908 * d + LON / 15) % 24) + 24) % 24) * 15 * RAD;
    // from the ecliptic (longitude l, latitude b) to the hour angle and the declination
    const at = (l, b = 0) => ({ ha: lst - Math.atan2(Math.sin(l) * Math.cos(EPS) - Math.tan(b) * Math.sin(EPS), Math.cos(l)),
      dec: Math.asin(Math.sin(b) * Math.cos(EPS) + Math.cos(b) * Math.sin(EPS) * Math.sin(l)) });
    const m = moonPhase(date), lamM = m.lon * RAD, betM = m.lat * RAD;
    return { lst, at, lamM, betM, sun: at(sunLon(date) * RAD), moon: at(lamM, betM), m };
  }
  function astroFit() {    // the instrument's centre and radius in this window; null when there is no room for it
    const Rr = Math.min(fw / 2 - 14, (fh - 20) / 2, 112);
    return Rr < 46 ? null : { cx: fw / 2, cy: 10 + Rr + (fh - 20 - 2 * Rr) * 0.42, Rr };
  }
  const wrap = (q) => q - TAU * Math.round(q / TAU);     // an angle, to within half a turn of zero
  // Where the browser has scroll timelines the turn is a scroll-driven animation (style.css): it runs with the scroll
  // itself, off the main thread, so it cannot lag behind the page. Elsewhere, and with Reduce Motion (the rete then
  // stays where it is), the script sets the angle.
  const timeline = typeof CSS !== "undefined" && CSS.supports && CSS.supports("animation-timeline: scroll()") && CSS.supports("animation-range: 0px 100px");
  const byHand = () => !timeline || still.matches;
  let reteKey = "", btns = [], names = [], lit = null, pageOn = -2, born = false, busyTill = 0, lastDeg = null, navAt = -1e9;
  function boxCanvas(c, bx, by, S) {                     // a canvas over the instrument's box, drawn in the window's coordinates
    const d = DPR(), n = Math.round(S * d);
    if (c.width !== n) c.width = c.height = n;
    const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, -bx * d, -by * d); x.clearRect(bx, by, S, S);
    return x;
  }
  function paintAstro(was) {
    const A = astroFit();
    if (!A) return false;
    const { cx, cy, Rr } = A, now = skyNow(), fine = Rr >= 78;                  // fine: room for the finer engraving
    const Rp = Rr - 11, Rc = Rp * 0.93, Req = Rc / Math.tan((Math.PI / 2 + EPS) / 2);   // the plate; the tropic of Capricorn; the equator
    const rOf = (dec) => Req * Math.tan((Math.PI / 2 - dec) / 2);
    const at = (ha, r) => [cx + r * Math.sin(ha), cy - r * Math.cos(ha)];
    const alm = (alt) => { const k = Math.sin(LAT) + Math.sin(alt); return [cy - (Req * Math.cos(LAT)) / k, (Req * Math.cos(alt)) / k]; };   // a circle of altitude: its centre's y, its radius
    const [hzY, hzR] = alm(0), up = (x, y) => Math.hypot(x - cx, y - hzY) < hzR;
    const sunP = at(now.sun.ha, rOf(now.sun.dec)), moonP = at(now.moon.ha, rOf(now.moon.dec)), mr = clamp(Rr * 0.082, 6, 9);
    const S = 2 * Rr + 8, bx = Math.round(cx - S / 2), by = Math.round(cy - S / 2);   // the box of the layers over the plate
    Object.assign(sky.style, { left: `${bx}px`, top: `${by}px`, width: `${S}px`, height: `${S}px` });
    sky.style.setProperty("--ox", `${cx - bx}px`); sky.style.setProperty("--oy", `${cy - by}px`);
    sky.hidden = false;
    const pen = (b) => ({ circle: (r, x = cx, y = cy) => { b.beginPath(); b.arc(x, y, r, 0, TAU); }, line: (x0, y0, x1, y1) => { b.beginPath(); b.moveTo(x0, y0); b.lineTo(x1, y1); b.stroke(); } });
    const earth = (b) => { b.beginPath(); b.rect(cx - Rp - 2, cy - Rp - 2, 2 * Rp + 4, 2 * Rp + 4); b.arc(cx, hzY, hzR, 0, TAU, true); };   // the plate below the horizon

    {                                                    // ---- the plate: it never moves
      const b = g, { circle, line } = pen(b);
      b.clearRect(0, 0, fw, fh);
      // the limb: a rim of glass with the scale of hours (noon at the top), its edge iridescent like the cards'
      const lg = b.createRadialGradient(cx, cy, Rp, cx, cy, Rr);
      lg.addColorStop(0, "rgba(175,195,255,0.045)"); lg.addColorStop(1, "rgba(188,205,255,0.11)");
      b.beginPath(); b.arc(cx, cy, Rr, 0, TAU); b.arc(cx, cy, Rp + 1, 0, TAU, true); b.fillStyle = lg; b.fill();
      for (let i = 0; i < 72; i++) {
        if (!fine && i % 3) continue;
        const q = (i / 72) * TAU, c = Math.sin(q), s0 = -Math.cos(q), l = i % 18 === 0 ? Rr - Rp - 3 : i % 3 === 0 ? 5 : 2.6;
        b.strokeStyle = `rgba(222,230,255,${i % 18 === 0 ? 0.85 : i % 3 === 0 ? 0.58 : 0.32})`; b.lineWidth = i % 3 === 0 ? 1 : 0.8;
        line(cx + c * (Rp + 1.5), cy + s0 * (Rp + 1.5), cx + c * (Rp + 1.5 + l), cy + s0 * (Rp + 1.5 + l));
      }
      b.strokeStyle = "rgba(222,230,255,0.36)"; b.lineWidth = 0.9; circle(Rp + 1); b.stroke();
      const con = b.createConicGradient ? b.createConicGradient(-2.4, cx, cy) : null, th = safe(tabHue());
      if (con) for (const [o, L, C, H, al] of [[0, 0.96, 0.03, 250, 0.95], [0.16, 0.87, 0.09, 205, 0.8], [0.36, 0.8, 0.1, th, 0.62], [0.55, 0.84, 0.08, 300, 0.45], [0.74, 0.86, 0.08, 350, 0.6], [0.9, 0.92, 0.05, 85, 0.75], [1, 0.96, 0.03, 250, 0.95]]) con.addColorStop(o, ok(L, C, H, al));
      b.strokeStyle = con || "rgba(228,234,255,0.7)"; b.lineWidth = 1.4; circle(Rr - 0.7); b.stroke();

      b.save(); circle(Rp); b.clip();
      const gl = b.createRadialGradient(cx - Rp * 0.4, cy - Rp * 0.55, Rp * 0.1, cx, cy, Rp * 1.1);   // glass, faintly lit from the upper left
      gl.addColorStop(0, "rgba(200,212,255,0.085)"); gl.addColorStop(1, "rgba(150,170,255,0.02)");
      b.fillStyle = gl; b.fillRect(cx - Rp, cy - Rp, 2 * Rp, 2 * Rp);
      // circles of altitude every 15 degrees up to the zenith
      b.lineWidth = 0.8; b.strokeStyle = "rgba(205,216,255,0.13)";
      for (const alt of fine ? [15, 30, 45, 60, 75] : [30, 60]) { const [y, r] = alm((alt * Math.PI) / 180); circle(r, cx, y); b.stroke(); }
      speck(b, cx, alm(Math.PI / 2 - 1e-6)[0], 1.1, 0.5);                     // the zenith
      // below the horizon the Earth, dark (the shade over the rete darkens it once more, and the stars that have set)
      earth(b);
      const eg = b.createLinearGradient(0, hzY + hzR, 0, cy + Rp);
      eg.addColorStop(0, ok(0.17, 0.05, 262, 0.42)); eg.addColorStop(1, ok(0.1, 0.035, 262, 0.78));
      b.fillStyle = eg; b.fill("evenodd");
      // the equator and the tropics, the meridian and the east-west line
      b.lineWidth = 0.8;
      b.strokeStyle = "rgba(205,216,255,0.2)"; circle(Req); b.stroke();
      b.strokeStyle = "rgba(205,216,255,0.13)"; circle(rOf(EPS)); b.stroke(); circle(Rc); b.stroke();
      b.strokeStyle = "rgba(205,216,255,0.12)"; line(cx, cy - Rp, cx, cy + Rp); b.strokeStyle = "rgba(205,216,255,0.08)"; line(cx - Rp, cy, cx + Rp, cy);
      // the ecliptic, where it lies at this hour, marked every 30 degrees
      const ec = at(now.lst - 1.5 * Math.PI, Req * Math.tan(EPS)), eR = Req / Math.cos(EPS);
      b.strokeStyle = ok(0.84, 0.08, 292, 0.1); b.lineWidth = 3.4; circle(eR, ...ec); b.stroke();
      b.strokeStyle = ok(0.88, 0.07, 292, 0.5); b.lineWidth = 1; circle(eR, ...ec); b.stroke();
      for (let k = 0; fine && k < 12; k++) {
        const e = now.at((k / 12) * TAU), [x, y] = at(e.ha, rOf(e.dec)), q = Math.atan2(y - ec[1], x - ec[0]);
        line(x - Math.cos(q) * 2.4, y - Math.sin(q) * 2.4, x + Math.cos(q) * 2.4, y + Math.sin(q) * 2.4);
      }
      b.restore();
      // the rule, laid over the sun: a hairline, and where it meets the limb a mark that reads the hour
      const q = now.sun.ha;
      b.strokeStyle = "rgba(226,233,255,0.2)"; b.lineWidth = 1; line(cx, cy, ...at(q, Rp + 1));
      b.strokeStyle = "rgba(240,244,255,0.95)"; b.lineWidth = 1.7; b.lineCap = "round"; line(...at(q, Rp + 3), ...at(q, Rr - 2.6)); b.lineCap = "butt";
    }

    {                                                    // ---- over the rete: the Earth's shade, the horizon's rim, the sun, the moon, the pin
      const b = boxCanvas(veil, bx, by, S), { circle } = pen(b);
      b.save(); circle(Rp); b.clip();
      earth(b); b.fillStyle = ok(0.13, 0.045, 262, 0.55); b.fill("evenodd");
      b.save(); circle(hzR, cx, hzY); b.clip();          // first light along the rim reaches up into the sky only (the backdrop's planet, in small)
      for (const [w, al] of [[16, 0.045], [9, 0.07], [4, 0.1]]) { b.strokeStyle = ok(0.84, 0.09, 210, al); b.lineWidth = w; circle(hzR, cx, hzY); b.stroke(); }
      b.restore();
      b.strokeStyle = ok(0.9, 0.07, 205, 0.9); b.lineWidth = 1.2; circle(hzR, cx, hzY); b.stroke();
      if (fine) { const [y, r] = alm((-18 * Math.PI) / 180); b.setLineDash([2, 3.4]); b.strokeStyle = ok(0.8, 0.06, 225, 0.26); b.lineWidth = 0.8; circle(r, cx, y); b.stroke(); b.setLineDash([]); }   // where twilight ends
      b.restore();
      // the sun and the moon, where they are
      const sunUp = up(...sunP);
      if (sunUp) glow(b, ...sunP, 17, rgbOf(0.9, 0.09, 85), 0.6);
      b.fillStyle = ok(0.95, 0.07, 88, sunUp ? 1 : 0.85); circle(2.5, ...sunP); b.fill();
      b.strokeStyle = ok(0.93, 0.07, 88, sunUp ? 0.9 : 0.62); b.lineWidth = 1; circle(5.2, ...sunP); b.stroke();
      {                                                  // the moon: its lit side turned along the ecliptic toward the sun
        const wax = now.m.ph < 0.5, n = now.at(now.lamM + (wax ? -0.04 : 0.04), now.betM), [nx, ny] = at(n.ha, rOf(n.dec));
        b.save(); b.translate(...moonP); b.rotate(Math.atan2(ny - moonP[1], nx - moonP[0])); b.globalAlpha = up(...moonP) ? 1 : 0.7;
        drawMoon(b, 0, 0, mr, wax ? now.m.ph : 1 - now.m.ph, true); b.restore();
      }
      b.fillStyle = "rgba(232,238,255,0.92)"; circle(1.8); b.fill(); b.strokeStyle = "rgba(226,233,255,0.5)"; b.lineWidth = 1; circle(4.3); b.stroke();   // the pin at the pole
    }

    // ---- the rete: the nav's items as stars on a line in the nav's order
    const items = [...document.querySelectorAll("#viewNav a")].slice(0, RETE.length);
    const stars = items.map((a, i) => {
      const ti = a.querySelector(".tile-ico"), hue = ti && ti.classList.contains("today") ? 45 : parseFloat(ti && getComputedStyle(ti).getPropertyValue("--nh")) || 250;
      const r = RETE[i][1] * Rp, dec = Math.PI / 2 - 2 * Math.atan(r / Req), h = RETE[i][0] * RAD;
      return { link: a, label: a.textContent.trim(), col: rgbOf(0.86, 0.11, safe(hue)), h, r, H0: Math.acos(clamp(-Math.tan(LAT) * Math.tan(dec), -1, 1)), p: at(h, r) };
    });
    {
      const b = boxCanvas(reteCv, bx, by, S);
      b.lineWidth = 1; b.lineJoin = "round"; b.strokeStyle = "rgba(218,227,255,0.38)";
      b.beginPath(); stars.forEach((s, i) => (i ? b.lineTo(...s.p) : b.moveTo(...s.p))); b.stroke();
      for (const s of stars) glow(b, ...s.p, 8, s.col, 1);
    }
    const key = `${bx},${by},${S}|${stars.map((s) => `${s.label}:${s.col}`).join()}`;
    if (key !== reteKey) {                               // its click targets and names are built once per size
      reteKey = key; pageOn = -2; lit = null;
      btns = stars.map((s, i) => {
        const b = el("button", { className: "side-hit side-star", tabIndex: -1 });   // no title: the name appears on the instrument
        b.setAttribute("aria-label", `Go to ${s.label}`);
        b.style.left = `${s.p[0] - bx - 12}px`; b.style.top = `${s.p[1] - by - 12}px`; b.style.setProperty("--c", s.col.join(" "));
        b.onclick = () => { point(-1); if (i === sc.on) scrollTo({ top: 0, behavior: smooth() }); else s.link.click(); };
        b.onmouseenter = () => point(i); b.onmouseleave = () => point(-1);
        return b;
      });
      names = stars.map((s) => {
        const n = el("div", { className: "side-up side-name" }), t = el("span", { className: "side-tag", textContent: s.label });
        n.style.left = `${s.p[0] - bx}px`; n.style.top = `${s.p[1] - by}px`; t.dataset.side = "0"; n.append(t);
        return n;
      });
      reteA.replaceChildren(reteCv); reteB.replaceChildren(...btns, ...names);
    }
    names.forEach((n) => { n.firstChild.w = n.firstChild.offsetWidth - 8; });   // the names' widths (the font may have loaded since)

    // ---- the page: its star, and on that star's path the page's headings as far as the star is up
    const on = items.findIndex((a) => a.dataset.view === R.dataset.tab), pg = on >= 0 ? stars[on] : null, old = was && was.frame === frameAstro ? was : null;
    // (a heading already in view at the top of the page is a mark at the star's own place, reached from the start)
    const heads = (pg ? sections() : []).map((s) => ({ ...s, y: s.y < 80 ? 0 : s.y })).map((s) => ({ ...s, q: pg.h + GEAR * RAD * s.y })).filter((s) => s.q < 0.94 * pg.H0).map((s) => ({ ...s, p: at(s.q, pg.r) }));
    sc = { dark: true, frame: frameAstro, secs: [], stars, on, heads, cx, cy, Rp, Rr, keep: [cx, cy, Rr + 9], at, hzY, hzR, bx, by, S, tx: boxCanvas(track, bx, by, S), key: "", way: "", lit: -1, taken: [],
      hover: old && old.hover < stars.length ? old.hover : -1, pos: old ? old.pos : {}, path: pg ? pg.r : 0, beads: [[...sunP, 9], [...moonP, mr + 5]] };
    sc.marks = heads.map((hd) => {
      const b = el("button", { className: "side-hit side-mark", tabIndex: -1 }), t = el("span", { className: "side-tag", textContent: hd.label });
      b.setAttribute("aria-label", `Go to ${hd.label}`);
      b.style.left = `${hd.p[0] - 12}px`; b.style.top = `${hd.p[1] - 12}px`;
      b.onclick = () => hd.el.scrollIntoView({ behavior: smooth(), block: "start" });
      b.append(t);
      return b;
    });
    hits.replaceChildren(...sc.marks);
    paintTail();
    sc.marks.forEach((b, j) => {                         // a mark's name shows when it is pointed at; its side is chosen once
      const t = b.firstChild, others = [...heads.filter((_, k) => k !== j).map((hd) => [hd.p[0], hd.p[1], 7]), ...sc.beads];
      t.dataset.side = String(sideOf(heads[j].p[0], heads[j].p[1], t.offsetWidth - 8, others, `m${j}`));
    });
    setPage();
    if (!born) { born = true; reveal(); }
    return true;
  }

  // A name beside a point on the instrument takes the side that clears the limb's scale, the page star's path, the
  // horizon's rim, the other stars, the sun and the moon, and keeps it until another side is clearly better. The
  // names are text on a soft dark backing (style.css), so the letters keep their contrast over anything.
  function sideOf(x, y, w, avoid, id) {
    const { cx, cy, Rp, hzY, hzR, path } = sc;
    const clash = (lx, ly) => {
      let n = 0;
      for (let k = 0; k <= 6; k++) for (const dy of [-6, 0, 6]) {
        const px = lx + (w * k) / 6, py = ly + dy, d = Math.hypot(px - cx, py - cy);
        if (d > Rp - 3) n += 3;
        if (path && Math.abs(d - path) < 6) n += 3;
        if (Math.abs(Math.hypot(px - cx, py - hzY) - hzR) < 5) n += 2;
      }
      for (const [ox, oy, or] of avoid) if (Math.hypot(clamp(ox, lx, lx + w) - ox, clamp(oy, ly - 6, ly + 6) - oy) < or) n += 6;
      for (const [tx, ty, tw, th] of sc.taken) if (lx < tx + tw + 5 && lx + w + 5 > tx && ly - 6 < ty + th + 4 && ly + 6 + 4 > ty) n += 12;   // another name
      return n;
    };
    // (the text's left edge and its middle line, for each side; style.css places the tags to match)
    const [[lx, ly], , pick] = [[x + 12, y - 11], [x - 12 - w, y - 11], [x + 12, y + 12], [x - 12 - w, y + 12], [x - w / 2, y - 17], [x - w / 2, y + 18], [x + 14, y], [x - 14 - w, y]]
      .map((c, i) => [c, (c[0] < 4 || c[0] + w > fw - 4 || c[1] < 8 || c[1] > fh - 8 ? 1e4 : 0) + clash(...c) * 10 + i - (sc.pos[id] === i ? 45 : 0), i]).sort((p, q) => p[1] - q[1])[0];
    sc.pos[id] = pick;
    sc.taken.push([lx, ly - 6, w, 12]);
    return pick;
  }
  function placeNames(turn) {                            // the page star's name, and the name of the star pointed at
    const { stars, on, hover, heads, beads, at } = sc, P = stars.map((s) => at(s.h + turn, s.r));
    const pts = [...P.map(([x, y]) => [x, y, 11]), ...heads.map((hd) => [hd.p[0], hd.p[1], 7]), ...beads];
    sc.taken = [];
    for (const i of [on, hover].filter((k, n, all) => k >= 0 && all.indexOf(k) === n)) {
      const t = names[i].firstChild, side = String(sideOf(P[i][0], P[i][1], t.w, pts.filter((_, k) => k !== i), i));
      if (t.dataset.side !== side) t.dataset.side = side;
    }
  }
  function point(i) {                                    // a star under the pointer, or its nav item: it shines and is named, and the other answers
    if (!sc || !sc.stars || sc.hover === i) return;
    const mark = (k, yes) => { if (k >= 0 && btns[k]) { btns[k].classList.toggle("hot", yes); names[k].classList.toggle("show", yes); sc.stars[k].link.classList.toggle("hot", yes); } };
    mark(sc.hover, false); sc.hover = i; mark(i, true);
    sc.key = ""; tick();
  }

  // ---------- night: what moves
  // The page's star is a brighter light on its seat. When the page changes the rete does not turn: the old light
  // goes out, a spark runs along the figure to the new page's star, and that one lights with a ring.
  const seat = (i) => [sc.stars[i].p[0] - sc.bx, sc.stars[i].p[1] - sc.by];
  function ring(i) {
    const p = el("div", { className: "side-ring" }), [x, y] = seat(i);
    p.style.left = `${x}px`; p.style.top = `${y}px`; p.style.setProperty("--c", sc.stars[i].col.join(" "));
    reteB.append(p); setTimeout(() => p.remove(), 900);
  }
  function spark(a, b) {                                 // from star a to star b along the figure; returns how long it takes (ms)
    const pts = [];
    for (let i = a; ; i += Math.sign(b - a)) { pts.push(seat(i)); if (i === b) break; }
    const len = pts.map((p, i) => (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0)), total = len.reduce((s, v) => s + v, 0) || 1;
    let run = 0;
    const frames = pts.map((p, i) => { run += len[i]; return { transform: `translate(${p[0]}px,${p[1]}px)`, offset: run / total }; });
    const dot = el("div", { className: "side-spark" }), ms = Math.min(460, 180 + 60 * (pts.length - 1));
    reteB.append(dot);
    if (!dot.animate) { dot.remove(); return 0; }
    dot.animate(frames, { duration: ms, easing: "ease-in-out", fill: "both" }).onfinish = () => dot.remove();
    return ms;
  }
  function setPage() {
    const { stars, on } = sc;
    if (on === pageOn && (on < 0 || (lit && lit.isConnected))) return;
    const from = pageOn, old = lit, first = !born, move = !still.matches && from >= 0 && on >= 0 && !!old && old.isConnected;
    pageOn = on; lit = null;
    names.forEach((n) => n.classList.remove("on"));
    if (old) { old.classList.add("gone"); setTimeout(() => old.remove(), 340); }
    if (on < 0) return;
    const s = stars[on], d = DPR(), me = lit = el("div", { className: "side-up side-on" }), c = el("canvas", { width: Math.ceil(56 * d), height: Math.ceil(56 * d) }), x = c.getContext("2d");
    x.setTransform(d, 0, 0, d, 0, 0); glow(x, 28, 28, 15, s.col, 1); spikes(x, 28, 28, 14, s.col);
    me.style.left = `${s.p[0] - sc.bx}px`; me.style.top = `${s.p[1] - sc.by}px`; me.append(c); reteA.append(me);
    const show = (flash) => { if (lit !== me) return; me.classList.remove("new"); names[on].classList.add("on"); if (flash) ring(on); };
    if (still.matches || !(move || first)) { show(false); return; }
    me.classList.add("new");
    const wait = move ? spark(from, on) : 120;
    busyTill = performance.now() + wait + 800;
    setTimeout(() => show(true), wait);
  }
  // The rete was moved at once (a new page starts at its top, a jump down the page): it comes back out of nothing
  // from that very frame on, so it is never seen to leap.
  function reveal() {
    if (still.matches || !sky.animate) return;
    busyTill = Math.max(busyTill, performance.now() + 380);
    for (const part of [track, tailRot, reteA, reteB, hits]) part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 340, easing: "ease-out" });
  }
  // The page star's path. Nothing of it is drawn while the page scrolls: the way ahead (dotted) is fixed on the plate,
  // and the way the star has come is its tail, a bright arc painted once behind the star on a layer that turns with
  // the rete. The tail's box (which does not turn) shows it only between where the star set out (or rose) and where
  // it sets, so the tail grows out of the star's first place as you scroll and goes down with it.
  function paintTail() {
    const { stars, on, cx, cy, bx, by, S } = sc, x = boxCanvas(tailCv, bx, by, S), Q = Math.PI / 2;
    if (on < 0) return;
    // (no longer than the part of the circle that is below the horizon: its far end must not come round again)
    const s = stars[on], L = Math.min(1.75, TAU - 2 * s.H0 - 0.09), con = x.createConicGradient ? x.createConicGradient(s.h - L - Q, cx, cy) : null, c = (a) => ok(0.86, 0.07, 210, a);
    if (con) for (const [t, a] of [[0, 0], [0.45, 0.2], [0.8, 0.5], [1, 0.86], [1.05, 0.86]]) con.addColorStop((t * L) / TAU, c(a));
    x.strokeStyle = con || c(0.5); x.lineWidth = 1.5; x.lineCap = "round";
    x.beginPath(); x.arc(cx, cy, s.r, s.h - L - Q, s.h - Q); x.stroke();
  }
  function drawWay(first, maxY) {   // first: the star has not set since the top of the page
    const { stars, on, cx, cy, bx, by, S, tx: x } = sc, Q = Math.PI / 2, deg = (q) => `${+(q / RAD).toFixed(2)}deg`;
    x.clearRect(bx, by, S, S);
    if (on < 0) return;
    // the way ahead runs from the star's place to where the page ends, or to the horizon if the page is longer
    // (on a very long page the star goes round: from then on its whole arc above the horizon is the way)
    const s = stars[on], from = first ? s.h : -s.H0, to = first ? Math.min(s.h + GEAR * RAD * maxY, s.H0) : s.H0;
    if (to - from > 0.01) {
      x.save(); x.setLineDash([1.4, 4.2]); x.lineCap = "round"; x.strokeStyle = "rgba(212,223,255,0.46)"; x.lineWidth = 1.2;
      x.beginPath(); x.arc(cx, cy, s.r, from - Q, to - Q); x.stroke(); x.restore();
    }
    tail.style.webkitMaskImage = tail.style.maskImage = `conic-gradient(from ${deg(from)} at ${cx - bx}px ${cy - by}px, #000 0 ${deg(s.H0 - from)}, transparent 0)`;
  }
  function frameAstro() {
    const maxY = Math.max(0, R.scrollHeight - innerHeight), y = still.matches ? 0 : clamp(scrollY, 0, maxY), deg = GEAR * y;
    if (lastDeg !== null && !still.matches && Math.abs(deg - lastDeg) > (performance.now() - navAt < 1500 ? 1 : 12)) reveal();
    if (byHand() && deg !== lastDeg) sky.style.setProperty("--turn", `${deg}deg`);
    lastDeg = deg;
    const s = sc.on >= 0 ? sc.stars[sc.on] : null, raw = s ? s.h + deg * RAD : 0, h = wrap(raw), first = !s || raw < s.H0;
    const way = `${maxY}|${first}`, lit = s && Math.abs(h) < s.H0 ? Math.round(ss(s.H0, s.H0 - 0.2, h) * 20) / 20 : 0;   // the tail goes out as the star goes down
    if (way !== sc.way) { sc.way = way; drawWay(first, maxY); }
    if (lit !== sc.lit) { sc.lit = lit; tail.style.opacity = lit; }
    const cur = sc.heads.reduce((c, s, i) => (y >= s.y - 2 ? i : c), -1), key = `${Math.round(y * 2)}|${cur}|${sc.hover}`;
    if (key === sc.key) return;
    sc.key = key;
    sc.marks.forEach((b, j) => b.classList.toggle("done", j <= cur));   // the headings reached so far
    placeNames(deg * RAD);
  }

  // ---------- day: the hour's cut-paper landscape, and the sections as flowers on the near hill
  const PHASE = {
    dawn: { sky: [[0.93, 0.045, 45], [0.91, 0.06, 20]], sun: [0.26, 0.6, 0.86, 0.12, 48] },
    day: { sky: [[0.92, 0.04, 228], [0.95, 0.03, 200]], sun: [0.72, 0.27, 0.93, 0.13, 95] },
    golden: { sky: [[0.9, 0.06, 75], [0.88, 0.07, 40]], sun: [0.74, 0.55, 0.83, 0.14, 55] },
    blue: { sky: [[0.84, 0.06, 278], [0.87, 0.05, 330]], moon: [0.7, 0.3] },
  };
  const ovalOf = (x, y, rr) => ovalPts(x, y, rr, rr, 0, 40);
  function starPts(x, y, rr) {
    const pts = [];
    for (let i = 0; i < 10; i++) { const q = -Math.PI / 2 + (i / 10) * 6.2832, k = i % 2 ? 0.45 : 1; pts.push([x + Math.cos(q) * rr * k, y + Math.sin(q) * rr * k]); }
    return pts;
  }
  // Sakura: the same hour's sky over hills in blossom and a far peak; a branch comes in across the top of the window,
  // and the page's sections are the buds at its twigs' ends, each opening as you reach it
  function sakuraScene(b, { W, Hh, hz, hill, r, P, n, heads }) {
    const fromLeft = (P.sun || P.moon)[0] > 0.5;            // the branch comes in from the corner away from the sun
    const base = hz + 14, px = W * (fromLeft ? 0.3 : 0.7), pk = hz - Math.min(Hh * 0.2, 70), bw = W * 0.36;
    const prof = (t) => [px - bw + 2 * bw * t, base - (base - pk) * Math.pow(1 - Math.abs(t - 0.5) * 2, 1.35)];
    const cone = [[px - bw, base]]; for (let i = 0; i <= 24; i++) cone.push(prof(i / 24)); cone.push([px + bw, base]);
    cutPiece(b, cone, [0.9, 0.03, 262], r, [5, 1.6, 0.1]);                               // a far peak
    const cap = []; for (let i = 0; i <= 12; i++) cap.push(prof(0.384 + (0.232 * i) / 12));
    const [cx1, cy1] = cap[12], [cx0] = cap[0];
    for (let j = 1; j < 6; j++) cap.push([cx1 + ((cx0 - cx1) * j) / 6, cy1 + (j % 2 ? 4.5 : -2)]);
    cutPiece(b, cap, [0.985, 0.006, 250], r, [3, 1, 0.1]);                               // its snow
    hill(hz, 9, 3.6, 0.4, [0.905, 0.04, 348], [5, 1.6, 0.1]);                            // far slopes, pink with blossom
    const mid = hill(hz + Hh * 0.07, 11, 4.6, 2.0, [0.86, 0.055, 152], [6, 2.2, 0.14]);
    for (const [tx, ts] of [[0.62, 1], [0.77, 0.78], [0.2, 0.74], [0.42, 0.6]]) {         // cherry trees: clouds of blossom on a trunk
      const x = W * tx, y = mid(x) + 3, cr = 13 * ts;
      cutPiece(b, leafPts(x, y + 2, -Math.PI / 2, cr * 1.7, 2, 0, 8), [0.6, 0.045, 40], r, [2, 1, 0.12]);
      for (const [dx, dy, k, col] of [[-0.55, -1.25, 0.7, [0.9, 0.065, 350]], [0.52, -1.35, 0.75, [0.925, 0.05, 358]], [0, -1.78, 0.85, [0.94, 0.045, 345]]])
        cutPiece(b, ovalPts(x + dx * cr, y + dy * cr, cr * k, cr * k * 0.92, 0, 26), col, r, [4, 1.6, 0.15]);
    }
    const near = hill(hz + Hh * 0.17, 10, 3.2, 4.0, [0.8, 0.085, 140], [7, 2.8, 0.18]);
    const r3 = rng(41);
    for (let i = 0; i < 10; i++) {                                                        // petals on the near hill and on the air
      const x = W * (0.06 + 0.88 * r3()), y = i < 4 ? near(x) + 7 + r3() * 14 : hz * (0.4 + 0.55 * r3());
      loosePetal(b, x, y, 2.6 + r3() * 1.6, r3() * 6.2832, PINKS[i % 5], r, 0);
    }
    const X = (u) => (fromLeft ? u : 1 - u) * W, y0 = Math.min(34, Hh * 0.12), dir = fromLeft ? 1 : -1;
    const B = [[X(-0.06), y0 * 0.3], [X(0.22), y0 * 1.75], [X(0.5), y0 * 0.85], [X(0.88), y0 * 2.05]];
    const pt = (t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * B[0][k] + 3 * u * u * t * B[1][k] + 3 * u * t * t * B[2][k] + t * t * t * B[3][k]); };
    const ang = (t) => { const [ax, ay] = pt(Math.max(0, t - 0.01)), [bx, by] = pt(Math.min(1, t + 0.01)); return Math.atan2(by - ay, bx - ax); };
    const count = n || 5, ends = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.55 : 0.16 + (0.8 * i) / (count - 1), [bx, by] = pt(t), down = i % 2 === 0 || by < 22;
      const q = ang(t) + (down ? 1 : -1) * dir * (0.85 + ((i * 7) % 5) * 0.07), len = (down ? 20 : 15) + ((i * 5) % 3) * 4;
      ends.push({ bx, by, q, x: bx + Math.cos(q) * len, y: by + Math.sin(q) * len, len });
    }
    for (const e of ends) cutPiece(b, leafPts(e.bx, e.by, e.q, e.len, 1.5, 0, 8), [0.64, 0.045, 38], r, [2, 1, 0.13]);   // twigs, under the branch
    const one = [], two = [];
    for (let i = 0; i <= 30; i++) { const t = i / 30, [bx, by] = pt(t), q = ang(t), w = 4.4 - 3.2 * t; one.push([bx + Math.sin(q) * w, by - Math.cos(q) * w]); two.push([bx - Math.sin(q) * w, by + Math.cos(q) * w]); }
    cutPiece(b, [...one, ...two.reverse()], [0.6, 0.045, 40], r, [4, 1.8, 0.17]);
    for (const [t, sd] of [[0.06, 1], [0.3, -1], [0.62, -1]]) {                          // small blossoms and buds on the branch itself
      const [bx, by] = pt(t), q = ang(t) + sd * dir * 1.2;
      if (by + Math.sin(q) * 10 > 7) blossom(b, bx + Math.cos(q) * 9, by + Math.sin(q) * 9, 6.2, PINKS[(t * 50) % 5 | 0], r, { rot: t * 9 });
      cherryBud(b, bx + Math.cos(q + 0.9) * 4, by + Math.sin(q + 0.9) * 4, q + 0.9, 7, 350, r);
    }
    ends.forEach((e, i) => {
      const s0 = 0.9 + 0.14 * ((i * 5) % 3) / 2, hue = PINKS[i % 5];
      if (n) heads.push({ x: e.x, y: e.y, hue, s: s0, ang: e.q, sakura: true });
      else if (i % 2) cherryBud(b, e.x, e.y, e.q, 11, hue, r); else blossom(b, e.x, e.y, 10.5 * s0, hue, r, { rot: i });
    });
  }
  function paintLight() {
    const ph = R.dataset.skyLight || "day", P = PHASE[ph] || PHASE.day, r = rng(77), hue = tabHue();
    const secs = fh < 170 ? [] : sections(), n = secs.length, heads = [];
    const W = fw, Hh = fh, hz = Hh * 0.6;              // hz: where the far hills meet the sky
    const bg = sprite(fw, fh, (b) => {
      // the sun (or the moon); the sky's light around it is the bar's own, so that it has no edge (barDay)
      const sun = P.sun || [P.moon[0], P.moon[1]];
      const sx = W * sun[0], sy = Math.min(hz - 30, Hh * sun[1]);
      const sh = [5, 2, 0.16];
      if (P.sun) cutPiece(b, ovalOf(sx, sy, Math.min(22, W * 0.09)), P.sun.slice(2), r, sh);
      else {
        const mr = Math.min(17, W * 0.07), pts = [];
        for (let i = 0; i <= 28; i++) { const q = -1.9 + (i / 28) * 3.8; pts.push([sx + Math.cos(q) * mr, sy + Math.sin(q) * mr]); }
        for (let i = 28; i >= 0; i--) { const q = -1.6 + (i / 28) * 3.2; pts.push([sx + mr * 0.42 + Math.cos(q) * mr * 0.82, sy - mr * 0.06 + Math.sin(q) * mr * 0.82]); }
        cutPiece(b, pts, [0.95, 0.05, 95], r, sh);
        for (const [px, py, pr] of [[0.24, 0.5, 5], [0.4, 0.4, 4], [0.9, 0.56, 3.5]]) cutPiece(b, starPts(W * px, Math.min(hz - 20, Hh * py), pr), [0.97, 0.03, 95], r, [3, 1, 0.14]);
      }
      // cut-paper hills, far to near; trees on the middle one
      const hill = (top, amp, f, ph0, col, s) => {
        const fy = (x) => top + amp * Math.sin((x / W) * f + ph0) + amp * 0.4 * Math.sin((x / W) * f * 2.3 + ph0 * 1.7);
        const pts = [[-8, Hh + 8]];
        for (let x = -8; x <= W + 8; x += 5) pts.push([x, fy(x)]);
        pts.push([W + 8, Hh + 8]);
        cutPiece(b, pts, col, r, s);
        return fy;
      };
      if (isSakura()) return sakuraScene(b, { W, Hh, hz, hill, r, P, n, heads });
      hill(hz, 9, 3.6, 0.4, [0.89, 0.04, 200], [5, 1.6, 0.1]);
      const mid = hill(hz + Hh * 0.07, 11, 4.6, 2.0, [0.85, 0.06, 168], [6, 2.2, 0.14]);
      for (const [tx, ts] of [[0.62, 1], [0.74, 0.8], [0.18, 0.7]]) {        // round paper trees
        const x = W * tx, y = mid(x) + 3, cr = 15 * ts;
        cutPiece(b, leafPts(x, y + 2, -Math.PI / 2, cr * 1.5, 1.6, 0, 8), [0.62, 0.05, 60], r, [2, 1, 0.12]);
        cutPiece(b, ovalPts(x, y - cr * 1.4, cr * 0.95, cr * 1.15, 0, 30), [0.76, 0.1, 150 - 12 * ts], r, [5, 2, 0.16]);
      }
      const near = hill(hz + Hh * 0.17, 10, 3.2, 4.0, [0.79, 0.09, 145], [7, 2.8, 0.18]);
      // the near hill's flowers: one for each section of the page (the heads are drawn per frame), or three
      const spots = n ? secs.map((_, i) => [n === 1 ? 0.55 : 0.15 + (0.72 * i) / (n - 1), 0.86 + 0.14 * ((i * 5) % 3) / 2, hue + [0, 35, -30, 18, -14, 42, -40][i % 7]])
        : [[0.5, 1, hue], [0.66, 0.8, hue + 35], [0.86, 0.92, hue - 30]];
      for (const [fx, s0f, hh] of spots) {
        const x = W * fx, y = near(x) + 8, L = (n ? 36 : 30) * s0f, ang = -Math.PI / 2 - 0.08;
        cutPiece(b, leafPts(x, y, ang, L, 2, 0.02, 12), [0.72, 0.09, 145], r, [3, 1.2, 0.14]);
        cutPiece(b, leafPts(x, y - L * 0.25, -Math.PI / 2 - 0.95, L * 0.55, L * 0.16, 0.05), [0.8, 0.09, 150], r, [3, 1.2, 0.14]);
        cutPiece(b, leafPts(x, y - L * 0.4, -Math.PI / 2 + 0.95, L * 0.45, L * 0.14, -0.05), [0.78, 0.09, 140], r, [3, 1.2, 0.14]);
        const hx = x + Math.cos(ang) * L, hy = y + Math.sin(ang) * L;
        if (n) heads.push({ x: hx, y: hy, hue: hh, s: s0f });
        else flower(b, hx, hy, 10 * s0f, hh, r, 5, 0.3);
      }
    });
    // each head twice, painted once: the closed bud and the open flower. ax, ay: where the bud's sprite is held
    const r2 = rng(31);
    heads.forEach((h, i) => {
      h.t = secs[i].t;
      if (h.sakura) {
        h.ax = 17; h.ay = 17;
        h.bud = sprite(34, 34, (x) => cherryBud(x, 17, 17, h.ang, 12 * h.s, h.hue, r2));
        h.open = sprite(40, 40, (x) => blossom(x, 20, 20, 12.5 * h.s, h.hue, r2, { rot: 0.3 + i }));
        return;
      }
      h.ax = 15; h.ay = 25;
      h.bud = sprite(30, 30, (x) => bud(x, 15, 25, -Math.PI / 2 - 0.08, 15 * h.s, h.hue, r2));
      h.open = sprite(40, 40, (x) => flower(x, 20, 20, 13 * h.s, h.hue, r2, 5, 0.3));
    });
    sc = { dark: false, frame: frameLight, bg, secs, heads, hover: -1, key: "", cur: -2 };
    hits.replaceChildren(...heads.map((h, i) => {         // a flower takes you to its section
      const s = secs[i], b = el("button", { className: "side-hit", title: s.label, tabIndex: -1 });
      b.setAttribute("aria-label", `Go to ${s.label}`);
      b.style.left = `${Math.round(h.x - 12)}px`; b.style.top = `${Math.round(h.y - 12)}px`;
      b.onclick = () => s.el.scrollIntoView({ behavior: smooth(), block: "start" });
      b.onmouseenter = () => { sc.hover = i; tick(); }; b.onmouseleave = () => { sc.hover = -1; tick(); };
      return b;
    }));
  }
  function caption(cur) {      // the herbarium label: the day of the year, where you are, the hour
    const { t, day } = nyNow(), ph = R.dataset.skyLight || "day";
    const doy = Math.floor((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 0)) / 864e5);
    const on = document.querySelector("#viewNav a.on"), what = cur >= 0 ? sc.secs[cur].label : on ? on.textContent.trim() : "Updated";
    say(`No. ${String(doy).padStart(4, "0")} · ${what}`, `${SKY_NAME[ph]} · ${t} · ${day}`);
  }
  function frameLight(p) {
    const { bg, heads, hover } = sc, cur = current(p);
    const ks = heads.map((h) => Math.round(ss(h.t - 0.05, h.t + 0.01, p) * 20) / 20), key = `${ks.join(",")}|${cur}|${hover}`;
    if (cur !== sc.cur) { sc.cur = cur; caption(cur); }
    if (key === sc.key) return;
    sc.key = key;
    g.clearRect(0, 0, fw, fh); g.drawImage(bg, 0, 0, fw, fh);
    heads.forEach((h, i) => {                        // a bud until its section comes up, then it opens
      const k = ks[i], big = i === cur || i === hover ? 1.16 : 1;
      if (k < 1) { g.globalAlpha = 1 - k; g.drawImage(h.bud, h.x - h.ax, h.y - h.ay, h.bud.w, h.bud.h); g.globalAlpha = 1; }
      if (k > 0) {
        const s = (0.45 + 0.55 * k) * big;
        g.save(); g.translate(h.x, h.y - 1); g.rotate((1 - k) * -0.7); g.scale(s, s); g.globalAlpha = Math.min(1, k * 1.5);
        g.drawImage(h.open, -20, -20, 40, 40); g.restore();
      }
    });
  }

  // ---------- the bar's own sky, behind the nav for its whole height (.side-back); painted with the window, never per frame
  function barBoxes() {       // where the bar's words, icons and fields are (bar px)
    const o = side.getBoundingClientRect(), out = [], rg = document.createRange();
    const add = (b) => { if (b.width > 0 && b.height > 0) out.push([b.left - o.left, b.top - o.top, b.right - o.left, b.bottom - o.top]); };
    const tw = document.createTreeWalker(side, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const n = tw.currentNode;
      if (!n.nodeValue.trim() || !n.parentElement || n.parentElement.closest(".side-win")) continue;
      rg.selectNodeContents(n); for (const b of rg.getClientRects()) add(b);
    }
    for (const e of side.querySelectorAll(".logo, .tile-ico, .ico, .side-search > *")) if (!e.closest(".side-win")) add(e.getBoundingClientRect());
    return out;
  }
  const boxFree = (boxes, l, t, r2, b, m) => boxes.every(([bl, bt, br, bb]) => r2 < bl - m || l > br + m || b < bt - m || t > bb + m);
  function bar() {
    gb.clearRect(0, 0, bw, bh);
    if (!bw || !bh) return;
    if (dark()) { shade(); barNight(); } else barDay();
  }
  // Night: the pane is clear, so the backdrop passes behind the bar. Behind the list (from the top of the bar to just
  // under its last item) lies an even veil of the sky's own dark that thins out below, so whatever passes is quiet
  // where the bar is read, and there is still no edge. The list never moves, so the veil costs nothing per frame.
  function shade() {
    const nav = document.getElementById("viewNav"), o = side.getBoundingClientRect();
    const end = (nav ? nav.getBoundingClientRect().bottom - o.top : bh * 0.55) + 8, tail = Math.min(96, Math.max(40, bh - end - 150)), H2 = end + tail;
    const col = "9,11,32", a = 0.58, gr = gb.createLinearGradient(0, 0, 0, H2);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(Math.max(0, (end - 24) / H2), `rgba(${col},${a})`);
    for (const [u, k] of [[0.3, 0.74], [0.55, 0.4], [0.8, 0.13]]) gr.addColorStop((end - 24 + (tail + 24) * u) / H2, `rgba(${col},${(a * k).toFixed(3)})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    gb.fillStyle = gr; gb.fillRect(0, 0, bw, H2);
  }
  // a star of one kind: round (a core in its halo), cross / six / eight (with that many spikes), sparkle (four points
  // of light), ring (a halo ring), double (a companion beside it). s: the halo's radius
  function drawStar(x, kind, cx, cy, s, rgb, a = 1, rot = 0) {
    const ray = (q, L, w = 1, al = 0.9) => {
      const dx = Math.cos(q) * L, dy = Math.sin(q) * L, gr = x.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      gr.addColorStop(0, rgba(rgb, 0)); gr.addColorStop(0.5, `rgba(255,255,255,${al * a})`); gr.addColorStop(1, rgba(rgb, 0));
      x.strokeStyle = gr; x.lineWidth = w; x.beginPath(); x.moveTo(cx - dx, cy - dy); x.lineTo(cx + dx, cy + dy); x.stroke();
    };
    if (kind === "sparkle") {
      glow(x, cx, cy, s * 0.95, rgb, 0.45 * a);
      const gr = x.createRadialGradient(cx, cy, 0, cx, cy, s * 1.3), tip = (i) => { const q = rot - Math.PI / 2 + (i * Math.PI) / 2, L = (i % 2 ? 0.74 : 1.3) * s; return [cx + Math.cos(q) * L, cy + Math.sin(q) * L]; };
      gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.35, rgba(rgb, 0.95 * a)); gr.addColorStop(1, rgba(rgb, 0.25 * a));
      x.fillStyle = gr; x.beginPath(); x.moveTo(...tip(0));
      for (let i = 0; i < 4; i++) { const m = rot - Math.PI / 2 + (i + 0.5) * (Math.PI / 2); x.quadraticCurveTo(cx + Math.cos(m) * s * 0.1, cy + Math.sin(m) * s * 0.1, ...tip(i + 1)); }
      x.closePath(); x.fill(); return;
    }
    glow(x, cx, cy, s, rgb, a);
    if (kind === "cross") { ray(rot, s * 1.7); ray(rot + Math.PI / 2, s * 1.7); }
    else if (kind === "six") { for (let i = 0; i < 3; i++) ray(rot + Math.PI / 2 + (i * Math.PI) / 3, s * 1.8, 0.9); }
    else if (kind === "eight") { ray(rot, s * 2); ray(rot + Math.PI / 2, s * 2); ray(rot + Math.PI / 4, s * 1.15, 0.8, 0.6); ray(rot - Math.PI / 4, s * 1.15, 0.8, 0.6); }
    else if (kind === "ring") { x.strokeStyle = rgba(rgb, 0.45 * a); x.lineWidth = 0.8; x.beginPath(); x.arc(cx, cy, s * 0.92, 0, 7); x.stroke(); }
    else if (kind === "double") glow(x, cx + s * 0.8, cy - s * 0.5, s * 0.6, [255, 226, 200], 0.9 * a);
  }
  const TINT = [[255, 255, 255], [212, 224, 255], [170, 205, 255], [255, 220, 165], [255, 190, 196], [180, 238, 232], [214, 196, 255]];
  // night: stars on the pane, placed round the words, the selected item's chip and the instrument (or the moon)
  function barNight() {
    const boxes = barBoxes(), r = rng(611), area = (bw * bh) / 1e6, o = side.getBoundingClientRect();
    const keep = sc && sc.keep ? [foot.offsetLeft + sc.keep[0], foot.offsetTop + sc.keep[1], sc.keep[2]] : null;
    const free = (x, y, m) => x > m + 3 && x < bw - m - 3 && y > m + 4 && y < bh - m - 4 && boxFree(boxes, x, y, x, y, m) && (!keep || Math.hypot(x - keep[0], y - keep[1]) > keep[2] + m);
    for (let i = 0, t = 0, n = Math.round(area * 120); i < n && t < n * 10; t++) {   // the faint ones
      const x = r() * bw, y = r() * bh, rr = 1.5 + r() * 1.9;
      if (!free(x, y, rr + 3)) continue;
      i++; glow(gb, x, y, rr, TINT[(r() * TINT.length) | 0], 0.4 + r() * 0.5);
    }
    const kinds = ["sparkle", "cross", "ring", "double", "six", "sparkle", "round", "eight"], onA = document.querySelector("#viewNav a.on");
    if (onA) { const q = onA.getBoundingClientRect(); boxes.push([q.left - o.left, q.top - o.top, q.right - o.left, q.bottom - o.top]); }   // the selected item's glass stays calm
    for (let i = 0, t = 0, n = Math.round(area * 26); i < n && t < n * 14; t++) {     // the brighter ones, of several kinds
      const x = r() * bw, y = r() * bh, s2 = 3 + r() * 2.4, k = kinds[i % kinds.length];
      if (!free(x, y, s2 * (k === "eight" || k === "six" || k === "cross" ? 2 : 1.3) + 5)) continue;
      drawStar(gb, k, x, y, s2, TINT[1 + ((i * 3) % 6)], 0.72 + r() * 0.2, i % 3 ? 0 : 0.4); i++;
    }
  }
  // day: the light round the sun goes on up the whole bar; a few paper clouds (blue hour: paper stars) where there
  // are no words
  function cloudPts(cx, cy, w, h, n) {      // a paper cloud: a flat base under n round tops
    const base = cy + h / 2, cs = [], pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, k = Math.sin(Math.PI * t), rr = (w / n) * (0.6 + 0.3 * k);
      cs.push([cx - w / 2 + w * t, base - h * (0.6 + 0.4 * k) + rr, rr]);
    }
    const x0 = cs[0][0] - cs[0][2], x1 = cs[n - 1][0] + cs[n - 1][2];
    pts.push([x0 + 2, base]);
    for (let i = 0; i <= 64; i++) {
      const x = x0 + ((x1 - x0) * i) / 64; let y = base;
      for (const [px, py, pr] of cs) if (Math.abs(x - px) < pr) y = Math.min(y, py - Math.sqrt(pr * pr - (x - px) * (x - px)));
      pts.push([x, y]);
    }
    pts.push([x1 - 2, base]);
    return pts;
  }
  function barDay() {
    const ph = R.dataset.skyLight || "day", P = PHASE[ph] || PHASE.day, r = rng(177), boxes = barBoxes();
    const [s0, s1] = P.sky, sun = P.sun || P.moon, top = foot.offsetTop;
    if (fh >= 90) {           // the scene's sky: a glow of the hour's colours round the sun (or the moon), a paler band along the horizon
      const W = fw, Hh = fh, hz = Hh * 0.6, sx = W * sun[0], sy = Math.min(hz - 30, Hh * sun[1]);
      gb.save(); gb.translate(foot.offsetLeft, top);
      for (let i = 0; i < 3; i++) wash(gb, ellipsePts(sx, sy, W * (0.42 + i * 0.2), Hh * (0.16 + i * 0.07), 0, 12, 0.16, r), rgbOf(...(i ? s1 : s0)), r, 5, 0.06, 3, 0);
      wash(gb, ellipsePts(W * 0.5, hz, W * 0.8, Hh * 0.08, 0, 12, 0.12, r), rgbOf(...s1), r, 5, 0.08, 3, 0);
      gb.restore();
    }
    for (let i = 0; i < 4; i++)   // and on up the bar, thinner with height
      wash(gb, ellipsePts(bw * (i % 2 ? 0.22 : 0.78), top * (0.86 - i * 0.25), bw * 0.72, top * 0.2, 0, 12, 0.16, r), rgbOf(...(i % 2 ? s0 : s1)), r, 4, 0.05 - i * 0.008, 3, 0);
    const placed = [];
    for (let t = 0; t < 500 && placed.length < 3; t++) {
      const w = ph === "blue" ? 9 : 30 + r() * 18, h = ph === "blue" ? 9 : w * 0.42, x = 12 + w / 2 + r() * (bw - 24 - w), y = 20 + r() * Math.max(1, top - 46);
      if (!boxFree(boxes, x - w / 2, y - h / 2, x + w / 2, y + h / 2, 8) || placed.some(([, py]) => Math.abs(py - y) < 84)) continue;
      placed.push([x, y]);
      if (ph === "blue") cutPiece(gb, starPts(x, y, 3.4 + r() * 1.6), [0.97, 0.03, 95], r, [3, 1, 0.14]);
      else cutPiece(gb, cloudPts(x, y, w, h, 3 + (placed.length % 2)), ph === "dawn" ? [0.975, 0.022, 40] : ph === "golden" ? [0.978, 0.024, 72] : [0.992, 0.006, 240], r, [5, 2, 0.13]);
    }
  }

  // ---------- per frame (the backdrop calls this after it draws) and on demand
  function tick() {
    if (R.scrollHeight !== pageH) later(150);             // the page grew or shrank: its headings have moved
    if (!sc || !g) return;
    sc.frame(clamp((still.matches ? 0 : scrollY) / Math.max(1, R.scrollHeight - innerHeight), 0, 1));
  }
  function paint(force) {
    if (!R.dataset.backdrop) return;
    fit();
    pageH = R.scrollHeight;
    const key = `${R.dataset.backdrop}|${isSakura()}|${fw}x${fh}|${tabHue()}|${R.dataset.skyLight}|${R.dataset.skyDark}|${location.hash}|${pageH}|${(document.querySelector("#viewNav a.on") || {}).textContent}`;
    if (!force && key === painted) return;
    painted = key;
    foot.dataset.small = fh < 150 ? "1" : "";
    foot.classList.toggle("bare", !!hook.bare);
    const was = sc;
    sc = null; hits.replaceChildren(); cap.replaceChildren();
    if (fh < 90 || !dark() || !paintAstro(was)) {         // no instrument here: its layers are put away
      sky.hidden = true; reteKey = ""; born = false;
      if (fh < 90) { g.clearRect(0, 0, fw, fh); bar(); return; }
      if (dark()) paintMoon(); else { paintLight(); caption(current(clamp(scrollY / Math.max(1, R.scrollHeight - innerHeight), 0, 1))); }
    }
    bar();
    tick();
  }
  const later = debounce(() => paint());
  art.onFrame = tick;
  new MutationObserver(() => later(30)).observe(R, { attributes: true, attributeFilter: ["data-backdrop", "data-style", "data-tab", "data-sky-light", "data-sky-dark", "style"] });
  new ResizeObserver(() => later(60)).observe(foot);
  const main = document.getElementById("main");
  if (main) new MutationObserver(() => later(150)).observe(main, { childList: true });
  const nav = document.getElementById("viewNav");
  if (nav) {
    new MutationObserver(() => later(30)).observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    // a nav item under the pointer, or focused: its star shines and is named
    const starOf = (t) => { const a = t && t.closest ? t.closest("a") : null; return a && nav.contains(a) && sc && sc.stars ? sc.stars.findIndex((s) => s.link === a) : -1; };
    nav.addEventListener("mouseover", (e) => { const i = starOf(e.target); if (i >= 0) point(i); });
    nav.addEventListener("mouseout", (e) => { if (starOf(e.target) >= 0 && starOf(e.relatedTarget) < 0) point(-1); });
    nav.addEventListener("focusin", (e) => { const i = starOf(e.target); if (i >= 0) point(i); });
    nav.addEventListener("focusout", (e) => { if (starOf(e.target) >= 0) point(-1); });
  }
  // a new page puts the scroll back at the top: the rete goes there unseen (frameAstro)
  addEventListener("hashchange", () => { navAt = performance.now(); tick(); });
  still.addEventListener("change", () => paint(true));
  // the sky turns, and the day's label tells the time
  setInterval(() => { if (!document.hidden) paint(true); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) paint(true); });
  // for the checks: repaint now; whether the instrument is at rest; where the names shown on it are (page px)
  hook.paint = () => paint(true);
  hook.settled = () => performance.now() > busyTill;
  hook.labels = () => [...foot.querySelectorAll(".side-tag")].filter((t) => +getComputedStyle(t).opacity > 0.5).map((t) => { const b = t.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => paint(true));   // the words have their final widths: the bar's sky parts round them
  later(0);
})();
