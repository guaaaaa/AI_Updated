/* The page's backdrop, drawn on canvases that move with the scroll; one design for each scheme.
   Dark mode, "Voyage": the page travels through the night sky. Stars at three depths and the Milky Way drift past at
   their own speeds; the journey sets off above a planet's night side, whose glowing horizon sinks away, passes a
   violet-teal nebula and ends in the deep field.
   Light mode, "Painted-paper collage": climbing plants cut from sheets of watercolour paper that were painted first grow
   up both sides. Every piece has a crisp cut edge with a thin, uneven rim of the paper's white core and casts a soft
   shadow on what lies under it; inside, it shows the wash it was cut from. Two layers of vines slide at different speeds
   over a sheet of watercolour paper with big, faint washes.
   The light mode has a second style, "Sakura" (<html data-style="sakura">, the theme menu's choice): the same collage
   with cherry branches in blossom in place of the vines, on rosier paper.
   Layers, back to front: .bgx-sky (the hour's sky and the tab's glows, plus the day's fingerprint at night: CSS
   gradients with eased edges), .bgx-fx (soft fields, drawn small and stretched by the browser, then blurred a little by
   style.css so the stretch leaves no grid) and .bgx-p (stars or paper, at up to 2x resolution).
   Only the scroll position moves it, so nothing moves while you read; with reduced motion it stays at the start.
   Behind text that sits straight on the backdrop (headings, the day's summary, the footer) the stars dim and the paper
   fades, so that text keeps its contrast. While it draws, <html> carries data-backdrop="voyage" or "collage":
   style.css then hides the CSS sky (which stays as the fallback) and gives the cards the scheme's colours. */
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

  // ---------- layers, made on the first frame
  let bg = null, sky, fx, pc, F, P, failed = false;
  function layers() {
    if (bg || failed) return !!bg;
    const mk = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };
    const box = mk("div", "bgx"), s = mk("div", "bgx-sky"), f = mk("canvas", "bgx-fx"), p = mk("canvas", "bgx-p");
    F = f.getContext("2d"); P = p.getContext("2d");
    if (!F || !P) { failed = true; return false; }
    box.setAttribute("aria-hidden", "true"); box.append(s, f, p); document.body.append(box);
    [bg, sky, fx, pc] = [box, s, f, p];
    return true;
  }

  let W = 0, H = 0, dpr = 1, gh = 250, scene = null, builtKey = "";
  let sideL = 0;                     // the right edge of the glass sidebar on wide windows (art at the left starts there)
  const tabHue = () => parseFloat(R.style.getPropertyValue("--tab-hue")) || parseFloat(getComputedStyle(R).getPropertyValue("--th")) || 250;
  function measureSides() {
    const nav = document.querySelector(".nav-sidebar"), nb = nav && nav.getBoundingClientRect();
    sideL = nb && nb.width > 0 && nb.left < W / 3 ? nb.right : 0;
  }

  // ---------- text that sits straight on the backdrop (not the text on glass cards and controls)
  let openText = [], mask = null;
  function collectOpenText() {
    const cache = new Map();
    const onSurface = (e) => {         // does e, or anything it sits in, paint its own background (or glass)?
      if (!e || e === document.body || e === R) return false;
      if (cache.has(e)) return cache.get(e);
      const cs = getComputedStyle(e), bf = cs.backdropFilter || cs.webkitBackdropFilter || "none";
      const m = cs.backgroundColor.match(/[\d.]+/g);
      const v = bf !== "none" || cs.backgroundImage !== "none" || (!!m && (m.length < 4 || +m[3] > 0.02)) || onSurface(e.parentElement);
      cache.set(e, v); return v;
    };
    openText = [];
    for (const root of [document.getElementById("main"), document.querySelector(".footer")]) {
      if (!root) continue;
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (tw.nextNode()) {
        const n = tw.currentNode;
        if (n.nodeValue.trim() && n.parentElement && !onSurface(n.parentElement)) openText.push(n);
      }
    }
  }
  // the layer C keeps k of its strength behind open text, with soft edges (a tenth-size mask, smoothed when drawn)
  const range = document.createRange();
  // reuse: composite the mask the previous call built (same frame), at another strength
  let fadeBands = [];
  function fadeText(C, k, reuse = false) {
    if (k >= 1 || !openText.length) return;
    const q = 1 / 10;
    if (!reuse) fadeBands = fadeMask(q);
    if (!fadeBands.length) return;
    C.save(); C.setTransform(dpr, 0, 0, dpr, 0, 0); C.globalCompositeOperation = "destination-out"; C.globalAlpha = 1 - k; C.imageSmoothingEnabled = true;
    for (const [t0, t1, l0, l1] of fadeBands) {
      const sx = Math.max(0, l0), sy = Math.max(0, t0), ex = Math.min(mask.width, l1), ey = Math.min(mask.height, t1);
      if (ex > sx && ey > sy) C.drawImage(mask, sx, sy, ex - sx, ey - sy, sx / q, sy / q, (ex - sx) / q, (ey - sy) / q);
    }
    C.restore();
  }
  function fadeMask(q) {
    const pad = 14, mw = Math.ceil(W * q) + 1, mh = Math.ceil(H * q) + 1;
    if (!mask || mask.width !== mw || mask.height !== mh) { mask = document.createElement("canvas"); mask.width = mw; mask.height = mh; }
    const g = mask.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, mw, mh); g.setTransform(q, 0, 0, q, 0, 0);
    g.beginPath();                     // one path, so overlapping lines do not fade twice
    const strips = [];                 // [top, bottom, left, right] in mask px, 2 px clear of the line's soft edge
    for (const n of openText) {
      range.selectNodeContents(n);
      for (const b of range.getClientRects()) {
        if (b.bottom < -pad || b.top > H + pad || b.width < 1) continue;
        const x = b.left - pad, y = b.top - pad * 0.7, w = b.width + 2 * pad, h = b.height + 1.4 * pad;
        g.rect(x, y, w, h);
        strips.push([Math.floor(y * q) - 2, Math.ceil((y + h) * q) + 2, Math.floor(x * q) - 2, Math.ceil((x + w) * q) + 2]);
      }
    }
    if (!strips.length) return [];
    g.fillStyle = "#000"; g.fill("nonzero");
    // the mask is clear outside the strips, so only they are composited (most of the screen is skipped); strips that
    // overlap in height merge into one band, so no pixel is faded twice
    strips.sort((a, b) => a[0] - b[0]);
    const bands = [];
    for (const t of strips) {
      const l = bands[bands.length - 1];
      if (l && t[0] <= l[1]) { l[1] = Math.max(l[1], t[1]); l[2] = Math.min(l[2], t[2]); l[3] = Math.max(l[3], t[3]); } else bands.push(t);
    }
    return bands;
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
    sky.style.setProperty("--sky", ease(cs.getPropertyValue("--sky").trim()));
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
  const setPx = (C, q) => C.setTransform(q, 0, 0, q, 0, 0);
  // the soft-field canvas reaches FXM css px past the screen on every side, so its blur (style.css) has no edge on
  // screen; this sets it up for drawing in screen coordinates and clears it
  const FXM = 4;
  function softField() {
    const q = 1 / scene.fxs;
    F.setTransform(q, 0, 0, q, FXM * q, FXM * q); F.clearRect(-FXM, -FXM, W + 2 * FXM, H + 2 * FXM);
  }
  // things set down an endless page: item k of a layer sits k*T + off down the page; the layer moves at `speed` x the
  // scroll, so it is drawn at k*T + off - y*speed on screen
  function tiles(y, T, speed, off, reach, fn) {
    const s = y * speed, k0 = Math.floor((s - off - reach) / T), k1 = Math.ceil((s - off + H + reach) / T);
    for (let k = k0; k <= k1; k++) fn(k, k * T + off - s);
  }

  // ==================================================================== DARK · Voyage
  // ---------- stars at three depths
  let stars = [];
  const mwCache = new Map();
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
  function makeStars() {
    const r = rng(9008 + Math.round(W / 50)), area = (W * H) / 1e6, out = [];
    const add = (n, f) => { for (let i = 0, k = Math.round(n * area); i < k; i++) out.push(f()); };
    const cols = [[255, 255, 255], [212, 224, 255], [255, 241, 226], [226, 214, 255]];
    const far = cols.map((c) => star(0.75, c)), mid = cols.map((c) => star(1.05, c, true)), near = cols.map((c) => star(1.5, c, true, true));
    const one = (spr, s, a, tw) => ({ spr, x: r() * W, y: r() * (H + spr.css + 8), s, a, tw, ph: r() * 6.283, f: 0.002 + r() * 0.006, m: spr.css / 2 + 4 });
    add(330, () => one(far[(r() * 4) | 0], 0.025 + r() * 0.02, 0.22 + r() * 0.5, 0.25));      // far: barely move
    add(64, () => one(mid[(r() * 4) | 0], 0.07 + r() * 0.03, 0.45 + r() * 0.4, 0.4));
    add(8, () => one(near[(r() * 4) | 0], 0.15 + r() * 0.05, 0.7 + r() * 0.3, 0.3));          // near: fastest, with spikes
    return out;
  }
  function drawStars(y, below, keep = false) {
    setPx(P, dpr); if (!keep) P.clearRect(0, 0, W, H);
    for (const s of stars) {
      const span = H + 2 * s.m;
      let sy = (s.y - y * s.s) % span; if (sy < 0) sy += span; sy -= s.m;
      if (below && sy > below(s.x) - 2) continue;        // behind the planet
      const a = s.a * (1 - s.tw * (0.5 + 0.5 * Math.sin(s.ph + y * s.f)));   // a slow twinkle as you scroll
      if (a < 0.02) continue;
      P.globalAlpha = a; P.drawImage(s.spr, s.x - s.spr.css / 2, sy - s.spr.css / 2, s.spr.css, s.spr.css);
    }
    P.globalAlpha = 1;
  }
  // the Milky Way: overlapping soft glows along a diagonal with dark dust lanes, cached per band (it only moves)
  function milkyWay(k) {
    if (mwCache.has(k)) return mwCache.get(k);
    const r = rng(4242 + k * 31), ang = -0.32 + (r() - 0.5) * 0.18, len = W * 1.5;
    const ext = (len / 2) * Math.abs(Math.sin(ang)) + 0.36 * H, w = W * 1.5;
    const [c, g] = canvasOf(w, 2 * ext, 1 / 4);
    g.translate(0.25 * W, ext);       // origin: the screen's left edge, on the band's centre line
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
    const out = { c, ext, w };
    mwCache.set(k, out); if (mwCache.size > 4) mwCache.delete(mwCache.keys().next().value);
    return out;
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
  function planetAt(y) {
    const R0 = Math.max(1.25 * W, 1.4 * H), x0 = 0.4 * W, t0 = 0.78 * H, narrow = W < 700;
    const R1 = narrow ? 0.85 * W : Math.min(0.4 * H, 0.27 * W);
    const x1 = narrow ? 0.78 * W : W - 0.5 * R1, t1 = H - (narrow ? 0.75 : 0.92) * R1;
    const u = ss(0, 1, y / Math.max(H, Math.min(maxY, 4.5 * H)));   // by the page's end, or after 4.5 screens
    const R = R0 * Math.pow(R1 / R0, u);
    return { R, cx: x0 + (x1 - x0) * u, cy: t0 + (t1 - t0) * u + R, u };
  }
  // its night side: the body and the atmosphere glowing along the rim (on the soft-field canvas); as you travel (u > 0)
  // the side toward the hidden sun, up and to the left, turns to twilight
  const SUN = -2.25;
  function planetBody(cx, cy, R, u) {
    const atm = F.createRadialGradient(cx, cy, R * 0.995, cx, cy, R * 1.1);
    atm.addColorStop(0, ok(0.5, 0.09, 215, 0.5)); atm.addColorStop(0.08, ok(0.46, 0.1, safe(mixHue(gh, 220, 0.5)), 0.36));
    atm.addColorStop(0.3, ok(0.38, 0.1, safe(gh), 0.16)); atm.addColorStop(0.62, ok(0.32, 0.09, safe(gh), 0.05)); atm.addColorStop(1, ok(0.3, 0.08, safe(gh), 0));
    F.fillStyle = atm; F.beginPath(); F.arc(cx, cy, R * 1.1, 0, 7); F.fill();
    const body = F.createRadialGradient(cx, cy - R * 0.5, R * 0.2, cx, cy, R);
    body.addColorStop(0, ok(0.11, 0.025, 260, 1)); body.addColorStop(0.95, ok(0.13, 0.035, 252, 1)); body.addColorStop(1, ok(0.19, 0.06, 225, 1));
    F.fillStyle = body; F.beginPath(); F.arc(cx, cy, R, 0, 7); F.fill();
    if (u < 0.02) return;
    const k = ss(0.02, 0.6, u), lx = cx + Math.cos(SUN) * R, ly = cy + Math.sin(SUN) * R;
    F.save(); F.beginPath(); F.arc(cx, cy, R, 0, 7); F.clip();
    const tw = F.createRadialGradient(lx, ly, 0, lx, ly, R * 0.95);
    tw.addColorStop(0, ok(0.36, 0.07, 228, 0.5 * k)); tw.addColorStop(0.25, ok(0.26, 0.06, 240, 0.28 * k)); tw.addColorStop(0.6, ok(0.18, 0.05, 250, 0.1 * k)); tw.addColorStop(1, ok(0.15, 0.04, 255, 0));
    F.fillStyle = tw; F.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    F.restore();
  }
  // dawn on the rim (on the sharp canvas, over the stars, so that like them it dims behind text): a thin lit crescent,
  // brightest where the sun is about to rise, and the light scattered around that point
  function planetRim(cx, cy, R, u) {
    if (u < 0.02) return;
    const k = ss(0.02, 0.6, u), lx = cx + Math.cos(SUN) * R, ly = cy + Math.sin(SUN) * R;
    setPx(P, dpr);
    const rim = P.createRadialGradient(lx, ly, 0, lx, ly, R * 1.3);
    rim.addColorStop(0, ok(0.95, 0.04, 85, 0.95 * k)); rim.addColorStop(0.1, ok(0.82, 0.08, 205, 0.7 * k)); rim.addColorStop(0.4, ok(0.66, 0.1, 225, 0.28 * k)); rim.addColorStop(1, ok(0.55, 0.1, 235, 0));
    P.strokeStyle = rim; P.lineWidth = Math.max(1.6, R * 0.007); P.beginPath(); P.arc(cx, cy, R * 1.002, 0, 7); P.stroke();
    blob(P, lx, ly, R * 0.34, R * 0.09, rgbOf(0.84, 0.07, 210), 0.36 * k, SUN + Math.PI / 2);
    blob(P, lx, ly, R * 0.1, R * 0.03, rgbOf(0.97, 0.05, 85), 0.6 * k, SUN + Math.PI / 2);
  }
  const voyage = {
    id: "voyage", fxs: 2, fp: true,
    build() { stars = makeStars(); },
    update() { mwCache.clear(); },   // the Milky Way takes the tab's hue
    draw(y, p) {                     // y: scroll position; p: progress through the journey, 0..1
      const w0 = 1 - ss(0.1, 0.5, p), w2 = ss(0.52, 0.95, p), w1 = Math.max(0, 1 - w0 - w2);
      sky.style.opacity = (0.3 + 0.7 * w0).toFixed(3);    // the hour's sky stays underneath the start of the page
      sky.style.transform = `translate3d(0, ${(-0.05 * H * Math.sin(y / (1.4 * H))).toFixed(1)}px, 0)`;
      softField();
      // each place's ground colour, so the hour's sky gives way gradually
      [[w1, 0.15, 0.05, safe(mixHue(gh, 285, 0.6))], [w2, 0.13, 0.045, 262]].forEach(([wt, L, C, Hh]) => {
        if (wt < 0.01) return;
        const gr = F.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, ok(L, C, Hh, wt * 0.7)); gr.addColorStop(1, ok(L + 0.03, C, wrapH(Hh + 20), wt * 0.7));
        F.fillStyle = gr; F.fillRect(-FXM, -FXM, W + 2 * FXM, H + 2 * FXM);
      });
      // the Milky Way: far away, so it drifts slowly; a band every 3.4 screens
      const period = 3.4 * H, off = y * 0.14;
      for (let k = Math.floor((off - 2 * H) / period); k <= Math.ceil((off + 2 * H) / period); k++) {
        const cy = k * period + 0.32 * H - off;
        if (cy < -1.4 * H || cy > 2.4 * H) continue;
        const b = milkyWay(k);
        F.drawImage(b.c, -0.25 * W, cy - b.ext, b.w, 2 * b.ext);
      }
      // the nebula, then the deep field: each place rises past as you travel through it
      [w1, w2].forEach((wt, i) => {
        if (wt < 0.01) return;
        const rise = (p - (i + 1) * 0.5) * -0.7 * H, Mx = Math.max(W, H);
        for (const [x, yy, rx, ry, L, C, hu, a] of VOY[i]) {
          const H2 = hu === 0 ? safe(gh) : hu === "teal" ? safe(mixHue(gh, 195, 0.7)) : hu === "rose" ? safe(mixHue(gh, 345, 0.65)) : hu;
          blob(F, x * W, yy * H + rise, rx * Mx, ry * Mx, rgbOf(L, C, H2), a * wt);
        }
      });
      // where the journey starts: the planet's night side, its atmosphere glowing along the horizon. It does not sink
      // away: as you travel it recedes toward the lower right and stays there, a globe with dawn breaking along its far rim
      const pl = planetAt(y);
      planetBody(pl.cx, pl.cy, pl.R, pl.u);
      const below = (x) => { const dx = x - pl.cx; return Math.abs(dx) < pl.R ? pl.cy - Math.sqrt(pl.R * pl.R - dx * dx) : 9e9; };
      // the dawn on the rim is far brighter than a star: behind words it fades twice (to 0.3 x 0.35), then the stars
      // are laid over it and fade once
      setPx(P, dpr); P.clearRect(0, 0, W, H);
      const lit = pl.u >= 0.02;
      if (lit) { planetRim(pl.cx, pl.cy, pl.R, pl.u); fadeText(P, 0.3); }
      drawStars(y, below, true);
      fadeText(P, 0.35, lit);         // a star right behind a small word (a dot, a comma) dims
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
    for (const d of [-0.5, 0.5]) cutPiece(x, leafPts(bx, by, ang + d, fr * 0.55, fr * 0.16, 0, 6), [0.68 + pale * 0.12, 0.075 * (1 - pale * 0.4), 28], r, [sh[0] * 0.7, sh[1] * 0.7, sh[2]]);
  }
  function cherryBud(x, bx, by, ang, s, hue, r, o = {}) {   // a round bud in a small red-brown calyx
    const c = Math.cos(ang), sn = Math.sin(ang), pale = o.pale || 0, sh = o.sh || [2.5, 1, 0.13];
    cutPiece(x, ovalPts(bx + c * s * 0.5, by + sn * s * 0.5, s * 0.44, s * 0.36, ang, 20, 0.3), [0.86 + pale * 0.05, 0.085 * (1 - pale * 0.4), hue], r, sh, 14);
    for (const d of [-0.5, 0.5]) cutPiece(x, leafPts(bx, by, ang + d, s * 0.42, s * 0.13, 0, 6), [0.68 + pale * 0.12, 0.075 * (1 - pale * 0.4), 28], r, sh);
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
      cutPiece(g, [...one, ...two.reverse()], [0.66 + lift, 0.045 * fd, 36], r, [sh[0] * 0.6, sh[1] * 0.6, sh[2]]);
    }
    cutPiece(g, [...left, ...right.reverse()], [0.62 + lift, 0.045 * fd, 40], r, [sh[0] * 0.7, sh[1] * 0.7, sh[2]]);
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
    return a;
  }
  // the art's scale: half the long side, but on a narrow screen at most 3/4 of its width (so it stays near the edges)
  const unit = () => Math.min(760, Math.max(300, Math.min(Math.max(W, H) * 0.5, W * 0.75)));
  const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn, 0));   // once the next frame is on screen
  let vines = null, job = 0;                 // the painted tiles in use; the painting under way
  const collage = {
    id: "collage", fxs: 6, fp: false,
    build() {
      const U = unit(), sk = isSakura(), v = vines;
      // a small change of height (a phone's toolbar sliding away) keeps the art: it only sets the vines' spacing
      if (v && v.sk === sk && v.U === U && v.dpr === dpr && Math.abs(H - v.H) <= 0.25 * v.H) return;
      if (v && v.sk !== sk) vines = null;    // the other style's plants leave at once, with its paper
      // painting a tile takes a few dozen ms, so they are painted one at a time once the page is on screen (the page
      // never waits for them); until they are all done, the vines already there stay
      const me = ++job, set = { U, dpr, H, sk, front: [], back: [] }, art = sk ? sakuraArt : collageArt;
      const todo = [[3, U, 0.9 * H, 1], [4, U, 0.9 * H, 1], [1, U * 0.85, 1.1 * H, 0], [2, U * 0.85, 1.1 * H, 0]];
      if (sk) todo.push([5, U, 0.9 * H, 1], [6, U * 0.85, 1.1 * H, 0]);   // a third stretch at each depth: the four cherries
      const step = () => {
        if (me !== job) return;              // a newer size or style took over
        const [seed, u, T, depth] = todo.shift();
        (depth ? set.front : set.back).push(collageTile(seed, u, T, depth, art));
        if (todo.length) return afterPaint(step);
        const fresh = !vines;
        vines = set; queue();
        if (fresh && scene === collage && !still.matches && pc.animate) pc.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });   // they arrive softly
      };
      afterPaint(step);
    },
    update() {},
    draw(y) {
      sky.style.opacity = "1"; sky.style.transform = "none";
      softField();
      const sk = isSakura();
      F.fillStyle = sk ? ok(0.985, 0.014, 15, 0.64) : ok(0.985, 0.012, 85, 0.6); F.fillRect(-FXM, -FXM, W + 2 * FXM, H + 2 * FXM);   // warm (sakura: rosy) paper over the hour's sky
      tiles(y, 1.5 * H, 0.08, 0.2 * H, H, (k, sy) => {                          // big, faint washes far behind
        const r = rng(k * 7 + 3), left = (k & 1) === 0, hu = (sk ? [350, 232, 8, 335] : [160, 230, 345, 290])[((k % 4) + 4) % 4];
        blob(F, (left ? 0.08 : 0.92) * W, sy, 0.5 * Math.max(W, H), 0.42 * H, rgbOf(0.93, 0.045, hu), 0.55 + r() * 0.2, (r() - 0.5) * 0.6);
      });
      setPx(P, dpr); P.clearRect(0, 0, W, H);
      if (!vines) return;
      // each tile lands on whole device px at 1:1, which the browser copies without resampling
      const snap = (v) => Math.round(v * dpr) / dpr;
      const put = (set, k, sy, left, inset) => {
        const s = set[((k % set.length) + set.length) % set.length], x = left ? sideL + inset - s.ml : W - inset + s.ml - s.cw;
        P.drawImage(left ? s : s.flip, snap(x), snap(sy - s.m), s.cw, s.ch);
      };
      const { back, front } = vines, Tb = back[0].T, Tf = front[0].T;
      tiles(y, Tb, 0.16, 0, back[0].m, (k, sy) => { put(back, k, sy, true, 0.035 * W); put(back, k + 1, sy, false, 0.035 * W); });
      tiles(y, Tf, 0.34, 0.3 * H, front[0].m, (k, sy) => { put(front, k, sy, true, -0.01 * W); put(front, k + 1, sy, false, -0.01 * W); });
      fadeText(P, sk ? 0.12 : 0.3);   // the paper fades behind open text, to 30% (a cherry's bough is darker: to 12%)
    },
  };

  // ---------- frame and setup
  let queued = false, rz = 0, maxY = 1;
  function frame() {
    queued = false;
    if (!scene) return;
    const y = still.matches ? 0 : window.scrollY;
    maxY = Math.max(1, R.scrollHeight - H);
    scene.draw(y, Math.min(1, y / Math.min(maxY, 3.5 * H)));
    if (art.onFrame) art.onFrame();   // the sidebar's window follows the same frame
  }
  const queue = () => { if (scene && !queued) { queued = true; requestAnimationFrame(frame); } };

  function build() {
    clearTimeout(rz);
    if (!layers()) return;           // no canvas: the CSS sky stays
    const next = isDark() ? voyage : collage;
    W = innerWidth; H = innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    R.dataset.backdrop = next.id; scene = next;
    gh = safe(tabHue());
    measureSides(); collectOpenText();
    const key = `${next.id}|${isSakura()}|${W}|${H}|${dpr}`;
    if (key !== builtKey) {
      fx.width = Math.ceil((W + 2 * FXM) / next.fxs); fx.height = Math.ceil((H + 2 * FXM) / next.fxs);
      pc.width = Math.round(W * dpr); pc.height = Math.round(H * dpr);
      next.build(); builtKey = key;
    }
    next.update();
    paintSky();
    frame();
  }
  const later = (ms) => { clearTimeout(rz); rz = setTimeout(build, ms); };

  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", () => later(120));
  darkMQ.addEventListener("change", build);
  still.addEventListener("change", queue);
  // a theme switch repaints at once (no frame of the other scheme's backdrop); tab, route and layout changes re-plan the
  // colours and the text that sits on the backdrop
  new MutationObserver((recs) => (recs.some((m) => m.attributeName === "data-theme" || m.attributeName === "data-style") ? build() : later(60)))
    .observe(R, { attributes: true, attributeFilter: ["data-theme", "data-style", "data-tab", "style"] });
  const main = document.getElementById("main");
  if (main) new MutationObserver(() => later(120)).observe(main, { childList: true });
  const layout = document.querySelector(".layout");
  if (layout) new MutationObserver(() => later(60)).observe(layout, { attributes: true, attributeFilter: ["class"] });
  // sidebar.js paints the sidebar's window with the same cut-paper and colour helpers, and sets onFrame to follow the scroll
  const art = window.__bgxArt = { cutPiece, leafPts, ovalPts, wash, ellipsePts, rng, ok, rgbOf, rgba, blob, ss, safe, blossom, cherryBud, loosePetal, PINKS, isSakura, onFrame: null };
  build();
})();
