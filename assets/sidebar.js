/* The sidebar's window: the space below the last nav item, left clear of the frosted glass (wide layout only).
   night  an astrolabe hung in the window and set for New York: the plate (horizon, circles of altitude, tropics) is cut
          for the city's latitude, and the ecliptic, the sun and the moon (in its phase) lie where they are at this hour.
          The rete is the site's: one star per nav item, in its colour. It turns as you scroll, so the page's star rises
          on the left, crosses the meridian and sets on the right; the marks on its path are the page's headings. The
          rete has some weight: it follows the scroll like a damped spring and swings round when the page changes.
          Click a star or a mark to go there; point at a nav item and its star is named, point at a star and its nav
          item answers. A window too short for the instrument shows tonight's moon.
   day    the hour's cut-paper landscape; the page's headings are flowers on the near hill, each one opening as you
          reach it (click one to go there). The caption is a herbarium label.
   It paints with backdrop.js's helpers (window.__bgxArt) and follows its frames. ?hour=H previews another hour (as in
   index.html), ?moon=0..1 a phase of the moon. */
(() => {
  "use strict";
  const R = document.documentElement, qs = new URLSearchParams(location.search), art = window.__bgxArt;
  const side = document.querySelector(".nav-sidebar");
  if (!art || !side) return;
  const { ok, rgbOf, rgba, safe, blob, rng, ss, cutPiece, leafPts, ovalPts, ellipsePts, wash } = art;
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
  // and below the nav the art, the click targets on it and the caption
  const clear = el("div", { className: "side-layer side-clear" }), frost = el("div", { className: "side-layer side-frost" });
  side.prepend(clear, frost);
  const foot = el("div", { className: "side-win" }), cv = el("canvas", { className: "side-art" }), hits = el("div", { className: "side-hits" }), cap = el("div", { className: "side-cap" });
  cv.setAttribute("aria-hidden", "true");
  foot.append(cv, hits, cap); side.append(foot);
  side.classList.add("has-win");
  const say = (head, sub) => cap.replaceChildren(el("b", { textContent: head }), el("span", { textContent: sub }));
  const hook = window.__sideWin = { bare: false };       // for the checks; bare: names are drawn without their letters
  let fw = 0, fh = 0, g = null, painted = "", pageH = 0, sc = null;
  let shown = null, vel = 0, goal = 0, at0 = 0, follow = 0, lastP = 0;   // the rete: its turn as drawn, its speed, where it is going; the loop that brings it there
  function fit() {
    const r = foot.getBoundingClientRect(), d = DPR();
    fw = Math.round(r.width); fh = Math.round(r.height);
    const cw = Math.max(1, Math.round(fw * d)), ch = Math.max(1, Math.round(fh * d));
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; painted = ""; }   // a resize clears it
    g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0);
    side.style.setProperty("--win-top", `${Math.round(foot.offsetTop)}px`);   // where the frost ends and the window begins
  }
  // the page's sections: where each heading comes up in the scroll (0 = top, 1 = bottom)
  function sections() {
    const maxY = Math.max(1, R.scrollHeight - innerHeight), out = [];
    for (const h of document.querySelectorAll("#main h2")) {
      const label = h.textContent.trim();
      if (!label || label.length > 32 || !h.getClientRects().length) continue;
      const y = h.getBoundingClientRect().top + scrollY - innerHeight * 0.3;   // reached once it is in the top third
      out.push({ el: h, label, t: clamp(y / maxY, 0, 1) });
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
    const { t } = nyNow(), m = moonPhase(new Date()), mr = clamp(fh * 0.09, 14, 24), mx = fw * 0.28, my = clamp(fh * 0.22, mr * 2.2, fh * 0.42);
    const bg = sprite(fw, fh, (b) => {
      drawMoon(b, mx, my, mr, m.ph);
      const rr = rng(5);
      for (let i = 0; i < 11; i++) {                  // a few nearer stars, crisp over the glass
        const sx = fw * (0.08 + rr() * 0.84), sy = fh * (0.05 + rr() * 0.62), sz = 0.5 + rr() * 0.8;
        if (Math.hypot(sx - mx, sy - my) < mr * 2.4) continue;
        glow(b, sx, sy, sz * 4, [220, 230, 255], 0.85);
      }
    });
    sc = { dark: true, frame: frameMoon, bg, secs: [], hover: -1, key: "" };
    say(m.name, `${Math.round(m.lit * 100)}% lit · ${t} in New York`);
  }
  function frameMoon() {
    if (sc.key) return;
    sc.key = "moon";
    g.clearRect(0, 0, fw, fh); g.drawImage(sc.bg, 0, 0, fw, fh);
  }

  // ---------- night: an astrolabe hung in the window, set for New York
  // South is at the top, east on the left, as on the instrument: the sky turns clockwise. Everything is placed by
  // the same projection (from the south celestial pole onto the equator's plane), so the sun and the moon cross the
  // horizon's arc when they really rise and set over the city.
  const LAT = (40.71 * Math.PI) / 180, LON = -74.006, EPS = (23.439 * Math.PI) / 180, TAU = 2 * Math.PI;
  // the rete's stars, one per nav item in order: the angle on the rete (degrees) and the distance from the pole (of
  // the plate's radius). Seven stars in a zigzag chain, like the Plough wheeling round the pole; all of them rise
  // and set at this latitude.
  const RETE = [[-54, 0.8], [-31, 0.6], [-13, 0.76], [8, 0.52], [27, 0.69], [45, 0.48], [60, 0.73]];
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
    const room = (capH) => {
      let top = 22, Rr = Math.min(fw / 2 - 15, (fh - capH - top - 6) / 2);
      if (Rr < 62) { top = 8; Rr = Math.min(fw / 2 - 15, (fh - capH - top - 4) / 2); }   // a short window: no throne
      return { top, Rr, capH };
    };
    let f = room(fh < 150 ? 40 : 58);
    if (f.Rr < 46 && f.capH === 58) f = room(40);        // a caption of one line leaves the room
    if (f.Rr < 46) return null;
    const Rr = Math.min(f.Rr, 112);
    return { cx: fw / 2, cy: f.top + Rr + Math.max(0, fh - f.capH - f.top - 2 * Rr) * 0.35, Rr, throne: f.top === 22, capH: f.capH };
  }
  function paintAstro() {
    const fit = astroFit();
    if (!fit) return false;
    if (fit.capH === 40) foot.dataset.small = "1";       // the caption keeps its first line only
    const { cx, cy, Rr, throne, capH } = fit, sky = skyNow(), { t } = nyNow(), fine = Rr >= 78;   // fine: room for the finer engraving
    const Rp = Rr - 11, Rc = Rp - 7, Req = Rc / Math.tan((Math.PI / 2 + EPS) / 2);   // the plate; the tropic of Capricorn; the equator
    const rOf = (dec) => Req * Math.tan((Math.PI / 2 - dec) / 2);
    const at = (ha, r) => [cx + r * Math.sin(ha), cy - r * Math.cos(ha)];
    const alm = (alt) => { const k = Math.sin(LAT) + Math.sin(alt); return [cy - (Req * Math.cos(LAT)) / k, (Req * Math.cos(alt)) / k]; };   // a circle of altitude: its centre's y, its radius
    const [hzY, hzR] = alm(0), up = (x, y) => Math.hypot(x - cx, y - hzY) < hzR;
    const sunP = at(sky.sun.ha, rOf(sky.sun.dec)), moonP = at(sky.moon.ha, rOf(sky.moon.dec)), mr = clamp(Rr * 0.082, 6, 9);
    const bg = sprite(fw, fh, (b) => {
      const circle = (r, x = cx, y = cy) => { b.beginPath(); b.arc(x, y, r, 0, TAU); };
      const line = (x0, y0, x1, y1) => { b.beginPath(); b.moveTo(x0, y0); b.lineTo(x1, y1); b.stroke(); };
      const rr = rng(5);
      for (let i = 0; i < 12; i++) {                    // a few nearer stars round the instrument, crisp over the glass
        const sx = fw * (0.05 + rr() * 0.9), sy = fh * (0.02 + rr() * 0.84), sz = 0.5 + rr() * 0.7;
        if (Math.hypot(sx - cx, sy - cy) > Rr + 7 && sy < fh - capH) glow(b, sx, sy, sz * 4, [220, 230, 255], 0.8);
      }
      if (throne) {                                     // the cord it hangs by (from the window's sill), the ring, the throne
        const ty = cy - Rr;
        b.strokeStyle = "rgba(215,225,255,0.3)"; b.lineWidth = 1; line(cx, 0, cx, ty - 17.5);
        b.strokeStyle = "rgba(228,234,255,0.72)"; b.lineWidth = 1.3; circle(4.6, cx, ty - 13); b.stroke();
        b.beginPath(); b.moveTo(cx - 14, ty + 1.5); b.bezierCurveTo(cx - 9, ty - 2.5, cx - 6.5, ty - 3, cx - 4.2, ty - 8.6);
        b.lineTo(cx + 4.2, ty - 8.6); b.bezierCurveTo(cx + 6.5, ty - 3, cx + 9, ty - 2.5, cx + 14, ty + 1.5); b.closePath();
        b.fillStyle = "rgba(190,205,255,0.16)"; b.fill(); b.strokeStyle = "rgba(228,234,255,0.6)"; b.lineWidth = 1; b.stroke();
      }
      // the limb: a rim of glass with the scale of hours (noon at the top), its edge iridescent like the cards'
      b.beginPath(); b.arc(cx, cy, Rr, 0, TAU); b.arc(cx, cy, Rp + 1, 0, TAU, true); b.fillStyle = "rgba(175,195,255,0.075)"; b.fill();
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

      b.save(); circle(Rp); b.clip();                    // ---- the plate
      const gl = b.createRadialGradient(cx - Rp * 0.4, cy - Rp * 0.55, Rp * 0.1, cx, cy, Rp * 1.1);   // glass, faintly lit from the upper left
      gl.addColorStop(0, "rgba(200,212,255,0.085)"); gl.addColorStop(1, "rgba(150,170,255,0.02)");
      b.fillStyle = gl; b.fillRect(cx - Rp, cy - Rp, 2 * Rp, 2 * Rp);
      // circles of altitude every 15 degrees up to the zenith
      b.lineWidth = 0.8; b.strokeStyle = "rgba(205,216,255,0.13)";
      for (const alt of fine ? [15, 30, 45, 60, 75] : [30, 60]) { const [y, r] = alm((alt * Math.PI) / 180); circle(r, cx, y); b.stroke(); }
      speck(b, cx, alm(Math.PI / 2 - 1e-6)[0], 1.1, 0.5);                     // the zenith
      // below the horizon: the Earth, dark, with first light along its rim (the backdrop's planet, in small)
      b.beginPath(); b.rect(cx - Rp - 2, cy - Rp - 2, 2 * Rp + 4, 2 * Rp + 4); b.arc(cx, hzY, hzR, 0, TAU, true);
      const eg = b.createLinearGradient(0, hzY + hzR, 0, cy + Rp);
      eg.addColorStop(0, ok(0.17, 0.05, 262, 0.74)); eg.addColorStop(1, ok(0.1, 0.035, 262, 0.9));
      b.fillStyle = eg; b.fill("evenodd");
      b.save(); circle(hzR, cx, hzY); b.clip();          // the rim's glow reaches up into the sky only
      for (const [w, al] of [[16, 0.045], [9, 0.07], [4, 0.1]]) { b.strokeStyle = ok(0.84, 0.09, 210, al); b.lineWidth = w; circle(hzR, cx, hzY); b.stroke(); }
      b.restore();
      b.strokeStyle = ok(0.9, 0.07, 205, 0.9); b.lineWidth = 1.2; circle(hzR, cx, hzY); b.stroke();
      if (fine) { const [y, r] = alm((-18 * Math.PI) / 180); b.save(); b.setLineDash([2, 3.4]); b.strokeStyle = ok(0.8, 0.06, 225, 0.26); b.lineWidth = 0.8; circle(r, cx, y); b.stroke(); b.restore(); }   // where twilight ends
      // the equator and the tropics, the meridian and the east-west line
      b.lineWidth = 0.8;
      b.strokeStyle = "rgba(205,216,255,0.2)"; circle(Req); b.stroke();
      b.strokeStyle = "rgba(205,216,255,0.13)"; circle(rOf(EPS)); b.stroke(); circle(Rc); b.stroke();
      b.strokeStyle = "rgba(205,216,255,0.12)"; line(cx, cy - Rp, cx, cy + Rp); b.strokeStyle = "rgba(205,216,255,0.08)"; line(cx - Rp, cy, cx + Rp, cy);
      // the ecliptic, where it lies at this hour, marked every 30 degrees
      const ec = at(sky.lst - 1.5 * Math.PI, Req * Math.tan(EPS)), eR = Req / Math.cos(EPS);
      b.strokeStyle = ok(0.84, 0.08, 292, 0.1); b.lineWidth = 3.4; circle(eR, ...ec); b.stroke();
      b.strokeStyle = ok(0.88, 0.07, 292, 0.5); b.lineWidth = 1; circle(eR, ...ec); b.stroke();
      for (let k = 0; fine && k < 12; k++) {
        const e = sky.at((k / 12) * TAU), [x, y] = at(e.ha, rOf(e.dec)), q = Math.atan2(y - ec[1], x - ec[0]);
        line(x - Math.cos(q) * 2.4, y - Math.sin(q) * 2.4, x + Math.cos(q) * 2.4, y + Math.sin(q) * 2.4);
      }
      b.restore();                                       // ---- (the plate)

      // the rule, laid over the sun: it reads the hour on the limb
      const q = sky.sun.ha;
      b.strokeStyle = "rgba(226,233,255,0.24)"; b.lineWidth = 1; line(cx, cy, ...at(q, Rp + 1));
      b.fillStyle = "rgba(236,241,255,0.95)"; b.beginPath(); b.moveTo(...at(q, Rr - 6.5)); b.lineTo(...at(q - 3.6 / Rr, Rr + 1.5)); b.lineTo(...at(q + 3.6 / Rr, Rr + 1.5)); b.closePath(); b.fill();
      // the sun and the moon, where they are
      const sunUp = up(...sunP);
      if (sunUp) glow(b, ...sunP, 17, rgbOf(0.9, 0.09, 85), 0.6);
      b.fillStyle = ok(0.95, 0.07, 88, sunUp ? 1 : 0.85); circle(2.5, ...sunP); b.fill();
      b.strokeStyle = ok(0.93, 0.07, 88, sunUp ? 0.9 : 0.62); b.lineWidth = 1; circle(5.2, ...sunP); b.stroke();
      {                                                  // the moon: its lit side turned along the ecliptic toward the sun
        const wax = sky.m.ph < 0.5, n = sky.at(sky.lamM + (wax ? -0.04 : 0.04), sky.betM), [nx, ny] = at(n.ha, rOf(n.dec));
        b.save(); b.translate(...moonP); b.rotate(Math.atan2(ny - moonP[1], nx - moonP[0])); b.globalAlpha = up(...moonP) ? 1 : 0.7;
        drawMoon(b, 0, 0, mr, wax ? sky.m.ph : 1 - sky.m.ph, true); b.restore();
      }
      // the index at the top of the meridian, and the pin at the pole
      b.fillStyle = ok(0.88, 0.09, 205, 0.95); b.beginPath(); b.moveTo(cx - 3.8, cy - Rp - 1); b.lineTo(cx + 3.8, cy - Rp - 1); b.lineTo(cx, cy - Rp + 5.5); b.closePath(); b.fill();
      b.fillStyle = "rgba(232,238,255,0.92)"; circle(1.8); b.fill(); b.strokeStyle = "rgba(226,233,255,0.5)"; b.lineWidth = 1; circle(4.3); b.stroke();
    });

    // the rete: the nav's items as stars; the page's own star, its arc above the horizon and the headings on it
    const items = [...document.querySelectorAll("#viewNav a")].filter((a) => !a.classList.contains("nav-sub")).slice(0, RETE.length);
    const stars = items.map((a, i) => {
      const ti = a.querySelector(".tile-ico"), hue = ti && ti.classList.contains("today") ? 45 : parseFloat(ti && getComputedStyle(ti).getPropertyValue("--nh")) || 250;
      const r = RETE[i][1] * Rp, dec = Math.PI / 2 - 2 * Math.atan(r / Req);
      return { link: a, label: a.textContent.trim(), col: rgbOf(0.86, 0.11, safe(hue)), a: (RETE[i][0] * Math.PI) / 180, r, H0: Math.acos(clamp(-Math.tan(LAT) * Math.tan(dec), -1, 1)) };
    });
    const on = items.findIndex((a) => a.dataset.view === R.dataset.tab), secs = on >= 0 ? sections() : [];
    const heads = secs.map((s) => ({ ...s, p: at((2 * s.t - 1) * 0.9 * stars[on].H0, stars[on].r) }));
    sc = { dark: true, frame: frameAstro, pos: {}, names: {}, taken: [], trail: Array.from({ length: 49 }, (_, i) => ok(0.86, 0.07, 210, 0.16 + 0.7 * (i / 48))), bg, secs, stars, on, heads, cx, cy, Rp, Rr, at, up, hzY, hzR, hover: -1, key: "", path: on >= 0 ? stars[on].r : 0,
      beads: [[...sunP, 9], [...moonP, mr + 5]] };
    const hit = (label, go, id) => {
      const b = el("button", { className: "side-hit", tabIndex: -1 });   // no title: the name appears on the instrument
      b.setAttribute("aria-label", `Go to ${label}`); b.style.left = b.style.top = "0";
      const mark = (yes) => { if (id < 100 && stars[id]) stars[id].link.classList.toggle("hot", yes); };   // its nav item answers
      b.onclick = () => { mark(false); go(); }; b.onmouseenter = () => { sc.hover = id; mark(true); tick(); }; b.onmouseleave = () => { sc.hover = -1; mark(false); tick(); };
      return b;
    };
    sc.btn = stars.map((s, i) => hit(s.label, () => (i === on ? scrollTo({ top: 0, behavior: smooth() }) : s.link.click()), i));
    hits.replaceChildren(...sc.btn, ...heads.map((hd, j) => {
      const b = hit(hd.label, () => hd.el.scrollIntoView({ behavior: smooth(), block: "start" }), 100 + j);
      b.style.transform = `translate(${Math.round(hd.p[0] - 12)}px,${Math.round(hd.p[1] - 12)}px)`;
      return b;
    }));
    say(sky.m.name, `${Math.round(sky.m.lit * 100)}% lit · ${t} in New York`);
    return true;
  }
  // a name beside a point on the instrument: where it clears the limb's scale, the page star's path, the horizon's
  // rim, the other stars, the sun and the moon. A soft dark backing keeps it readable over the fine lines.
  const NAME_FONT = "600 10px Inter, system-ui, sans-serif";
  function nameAt(x, y, txt, avoid, keep, id) {
    const bare = !!hook.bare, nk = `${txt}|${bare}`;
    if (!sc.names[nk]) {
      g.font = NAME_FONT;
      const tw = g.measureText(txt).width;
      sc.names[nk] = sprite(tw + 28, 34, (b) => {
        // a soft dark backing the size of the name and 4 px more, so the letters keep their contrast over a star,
        // the horizon's rim or the scale (it is the shadow of a shape drawn far off to the side; it fades over 4 px)
        const d = b.getTransform().a;
        b.save(); b.shadowColor = "rgba(6,8,26,0.94)"; b.shadowBlur = 4 * d; b.shadowOffsetX = 4000 * d; b.fillStyle = "#000";
        b.beginPath(); if (b.roundRect) b.roundRect(10 - 4000, 7, tw + 8, 20, 7); else b.rect(10 - 4000, 7, tw + 8, 20);
        b.fill(); b.restore();
        b.font = NAME_FONT; b.textBaseline = "middle";
        if (!bare) { b.fillStyle = "rgba(242,245,255,0.97)"; b.fillText(txt, 14, 17); }
      });
      sc.names[nk].tw = tw;
    }
    const sp = sc.names[nk], w = sp.tw, { cx, cy, Rp, hzY, hzR, path } = sc;
    const clash = (lx, ly) => {
      let n = 0;
      for (let k = 0; k <= 6; k++) for (const dy of [-6, 0, 6]) {
        const px = lx + (w * k) / 6, py = ly + dy, d = Math.hypot(px - cx, py - cy);
        if (d > Rp - 3) n += 3;
        if (path && Math.abs(d - path) < 5) n += 2;
        if (Math.abs(Math.hypot(px - cx, py - hzY) - hzR) < 5) n += 2;
      }
      for (const [ox, oy, or] of avoid) if (Math.hypot(clamp(ox, lx, lx + w) - ox, clamp(oy, ly - 6, ly + 6) - oy) < or) n += 6;
      for (const [tx, ty, tw, th] of sc.taken) if (lx < tx + tw + 5 && lx + w + 5 > tx && ly - 6 < ty + th + 4 && ly + 6 + 4 > ty) n += 12;   // another name
      return n;
    };
    // it keeps its side of the star while the star moves, until another side is clearly better
    const [[lx, ly], , pick] = [[x + 12, y - 11], [x - 12 - w, y - 11], [x + 12, y + 12], [x - 12 - w, y + 12], [x - w / 2, y - 17], [x - w / 2, y + 18], [x + 14, y], [x - 14 - w, y]]
      .map((c, i) => [c, (c[0] < 4 || c[0] + w > fw - 4 || c[1] < 8 || c[1] > fh - 62 ? 1e4 : 0) + clash(...c) * 10 + i - (sc.pos[id] === i ? 45 : 0), i]).sort((p, q) => p[1] - q[1])[0];
    sc.pos[id] = pick;
    sc.taken.push([lx, ly - 6, w, 12]);
    if (keep) sc.label = [lx, ly - 6, w, 12];
    g.drawImage(sp, Math.round(lx) - 14, Math.round(ly) - 17, sp.w, sp.h);
  }
  const wrap = (q) => q - TAU * Math.round(q / TAU);     // an angle, to within half a turn of zero
  // The rete has some weight: it follows the scroll like a critically damped spring (it settles in about 0.4 s),
  // so a change of page or a jump down the page swings it round, the short way, instead of snapping it there.
  const W0 = 17;
  const atRest = () => Math.abs(wrap(goal - shown)) < 0.0015 && Math.abs(vel) < 0.02;
  function advance(dt) {                                 // the spring over dt seconds, in steps of 8 ms at most
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { vel += (-W0 * W0 * wrap(shown - goal) - 2 * W0 * vel) * h; shown += vel * h; }
    if (atRest()) { shown = goal; vel = 0; }
  }
  function followOn(now) {
    follow = 0;
    if (!sc || sc.frame !== frameAstro || shown === null) return;
    advance(Math.min(0.12, Math.max(0, now - at0) / 1000)); at0 = now;
    if (!atRest()) follow = requestAnimationFrame(followOn); else sc.key = "";   // the frame at rest is drawn exactly there
    drawAstro();
  }
  function frameAstro(p) {
    const { stars, on } = sc;
    // where the rete should be: the page's star goes from just above the eastern horizon to just above the western
    // one (with Reduce Motion, or on a page too short to scroll, it stays on the meridian)
    const pp = still.matches || R.scrollHeight - innerHeight < 40 ? 0.5 : p;
    goal = on >= 0 ? (2 * pp - 1) * 0.9 * stars[on].H0 - stars[on].a : (2 * pp - 1) * 1.3;
    lastP = p;
    if (shown === null || still.matches) { shown = goal; vel = 0; }
    else if (!follow && !atRest()) { at0 = performance.now(); follow = requestAnimationFrame(followOn); }
    drawAstro();
  }
  function drawAstro() {
    const { bg, stars, on, heads, cx, cy, at, up, hzY, hzR, hover } = sc, turn = shown;
    const step = Math.round(turn * 250), P = stars.map((s) => at(s.a + turn, s.r));
    if (!follow && sc.btnAt !== step) {                  // the buttons go to their stars once the rete is at rest
      sc.btnAt = step;
      sc.btn.forEach((b, i) => { b.style.transform = `translate(${Math.round(P[i][0] - 12)}px,${Math.round(P[i][1] - 12)}px)`; });
    }
    const cur = current(lastP), key = `${step}|${cur}|${hover}|${!!hook.bare}`;
    if (key === sc.key) return;
    sc.key = key;
    g.clearRect(0, 0, fw, fh); g.drawImage(bg, 0, 0, fw, fh);
    // the figure: a line through the stars in the nav's order, fainter under the Earth
    const fig = () => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    g.lineWidth = 1; g.lineJoin = "round";
    g.save(); g.beginPath(); g.arc(cx, hzY, hzR, 0, TAU); g.clip(); g.strokeStyle = "rgba(218,227,255,0.36)"; fig(); g.restore();
    g.save(); g.beginPath(); g.rect(0, 0, fw, fh); g.arc(cx, hzY, hzR, 0, TAU, true); g.clip("evenodd"); g.strokeStyle = "rgba(218,227,255,0.14)"; fig(); g.restore();
    if (on >= 0) {
      // the page star's arc from rising to setting, dotted; the way travelled, solid and brightening toward the star
      const s = stars[on], h0 = -0.9 * s.H0, h1 = Math.min(wrap(s.a + turn), s.H0), Q = Math.PI / 2;
      g.save(); g.setLineDash([1.4, 4.2]); g.lineCap = "round"; g.strokeStyle = "rgba(212,223,255,0.42)"; g.lineWidth = 1.2;
      g.beginPath(); g.arc(cx, cy, s.r, -s.H0 - Q, s.H0 - Q); g.stroke(); g.restore();
      const m = Math.max(1, Math.round((h1 - h0) / 0.07));
      g.lineCap = "round"; g.lineWidth = 1.5;
      for (let i = 1; i <= m && h1 - h0 > 0.004; i++) {
        g.strokeStyle = sc.trail[Math.round((48 * i) / m)];
        g.beginPath(); g.arc(cx, cy, s.r, h0 + ((h1 - h0) * (i - 1)) / m - Q, h0 + ((h1 - h0) * i) / m - Q); g.stroke();
      }
      heads.forEach((hd, j) => {                         // the page's headings: marks on the path, lit once reached
        const [x, y] = hd.p, hot = hover === 100 + j;
        if (hot) glow(g, x, y, 9, [190, 232, 245]);
        if (j <= cur || hot) { g.fillStyle = "rgba(226,246,252,0.96)"; g.beginPath(); g.arc(x, y, 2.3, 0, 7); g.fill(); }
        else { g.fillStyle = "rgba(12,16,44,0.9)"; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); g.strokeStyle = "rgba(218,227,255,0.7)"; g.lineWidth = 1; g.stroke(); }
      });
    }
    // the stars: lit above the horizon, rings under it; the page's own shines
    stars.forEach((s, i) => {
      const [x, y] = P[i], big = i === on, hot = i === hover;
      if (!big && !hot && !up(x, y)) { g.strokeStyle = rgba(s.col, 0.55); g.lineWidth = 1; g.beginPath(); g.arc(x, y, 2.8, 0, 7); g.stroke(); return; }
      glow(g, x, y, big ? 15 : hot ? 11 : 8, s.col, 1);
      if (big || hot) spikes(g, x, y, big ? 14 : 9, s.col);
    });
    // names: the page's star always, and whatever the pointer is on
    const pts = [...P.map(([x, y]) => [x, y, 11]), ...heads.map((hd) => [hd.p[0], hd.p[1], 7]), ...sc.beads];
    const others = (k) => pts.filter((_, i) => i !== k);
    sc.label = null; sc.taken = [];
    if (on >= 0) nameAt(P[on][0], P[on][1], stars[on].label.toUpperCase(), others(on), true, on);
    if (hover >= 100 && heads[hover - 100]) nameAt(...heads[hover - 100].p, heads[hover - 100].label.toUpperCase(), others(stars.length + hover - 100), on < 0, hover);
    else if (hover >= 0 && hover !== on && stars[hover]) nameAt(P[hover][0], P[hover][1], stars[hover].label.toUpperCase(), others(hover), on < 0, hover);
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
  function paintLight() {
    const ph = R.dataset.skyLight || "day", P = PHASE[ph] || PHASE.day, r = rng(77), hue = tabHue();
    const secs = fh < 170 ? [] : sections(), n = secs.length, heads = [];
    const W = fw, Hh = fh, hz = Hh * 0.6;              // hz: where the far hills meet the sky
    const bg = sprite(fw, fh, (b) => {
      // the sky: a glow of the hour's colours around the sun (or the moon), a paler band along the horizon
      const [s0, s1] = P.sky, sun = P.sun || [P.moon[0], P.moon[1]];
      const sx = W * sun[0], sy = Math.min(hz - 30, Hh * sun[1]);
      for (let i = 0; i < 3; i++) wash(b, ellipsePts(sx, sy, W * (0.42 + i * 0.2), Hh * (0.16 + i * 0.07), 0, 12, 0.16, r), rgbOf(...(i ? s1 : s0)), r, 5, 0.06, 3, 0);
      wash(b, ellipsePts(W * 0.5, hz, W * 0.8, Hh * 0.08, 0, 12, 0.12, r), rgbOf(...s1), r, 5, 0.08, 3, 0);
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
    // each head twice, painted once: the closed bud and the open flower
    const r2 = rng(31);
    heads.forEach((h, i) => {
      h.t = secs[i].t;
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
      if (k < 1) { g.globalAlpha = 1 - k; g.drawImage(h.bud, h.x - 15, h.y - 25, 30, 30); g.globalAlpha = 1; }
      if (k > 0) {
        const s = (0.45 + 0.55 * k) * big;
        g.save(); g.translate(h.x, h.y - 1); g.rotate((1 - k) * -0.7); g.scale(s, s); g.globalAlpha = Math.min(1, k * 1.5);
        g.drawImage(h.open, -20, -20, 40, 40); g.restore();
      }
    });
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
    const key = `${R.dataset.backdrop}|${fw}x${fh}|${tabHue()}|${R.dataset.skyLight}|${R.dataset.skyDark}|${location.hash}|${pageH}|${(document.querySelector("#viewNav a.on") || {}).textContent}`;
    if (!force && key === painted) return;
    painted = key;
    foot.dataset.small = fh < 150 ? "1" : "";
    const was = sc && sc.frame === frameAstro && sc.hover < 100 ? sc.hover : -1;   // a star that is pointed at stays so through a repaint
    sc = null; hits.replaceChildren(); cap.replaceChildren();
    if (fh < 90) { g.clearRect(0, 0, fw, fh); return; }
    if (!dark()) paintLight(); else if (!paintAstro()) paintMoon();
    if (sc.frame !== frameAstro) { shown = null; vel = 0; } else if (was >= 0 && was < sc.stars.length) sc.hover = was;
    if (!dark()) caption(current(clamp(scrollY / Math.max(1, R.scrollHeight - innerHeight), 0, 1)));
    tick();
  }
  const later = debounce(() => paint());
  art.onFrame = tick;
  new MutationObserver(() => later(30)).observe(R, { attributes: true, attributeFilter: ["data-backdrop", "data-tab", "data-sky-light", "data-sky-dark", "style"] });
  new ResizeObserver(() => later(60)).observe(foot);
  const main = document.getElementById("main");
  if (main) new MutationObserver(() => later(150)).observe(main, { childList: true });
  const nav = document.getElementById("viewNav");
  if (nav) {
    new MutationObserver(() => later(30)).observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    // a nav item under the pointer, or focused: its star shines and is named
    const starOf = (t) => { const a = t && t.closest ? t.closest("a") : null; return a && nav.contains(a) && sc && sc.stars ? sc.stars.findIndex((s) => s.link === a) : -1; };
    const point = (i) => { if (sc && sc.stars && sc.hover !== i && (i >= 0 || sc.hover < 100)) { sc.hover = i; tick(); } };
    nav.addEventListener("mouseover", (e) => { const i = starOf(e.target); if (i >= 0) point(i); });
    nav.addEventListener("mouseout", (e) => { if (starOf(e.target) >= 0 && starOf(e.relatedTarget) < 0) point(-1); });
    nav.addEventListener("focusin", (e) => { const i = starOf(e.target); if (i >= 0) point(i); });
    nav.addEventListener("focusout", (e) => { if (starOf(e.target) >= 0) point(-1); });
  }
  // the caption tells the time, and the sky turns
  setInterval(() => { if (!document.hidden) paint(true); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) paint(true); });
  // for the checks: repaint now; whether the rete is at rest; where the names on the instrument are (page px)
  hook.paint = () => paint(true);
  hook.settled = () => !follow;
  hook.labels = () => { const b = cv.getBoundingClientRect(); return sc && sc.dark && sc.taken ? sc.taken.map(([x, y, w, h]) => [b.left + x, b.top + y, w, h]) : []; };
  later(0);
})();
