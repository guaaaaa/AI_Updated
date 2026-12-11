/* Night backdrop ("Voyage"). In dark mode the page travels through the night sky: stars at three depths and the
   Milky Way drift past at their own speeds as you scroll. The journey sets off above a planet's night side, whose
   glowing horizon sinks away, passes a violet-teal nebula and ends in the deep field. Light mode keeps the layered
   sky that style.css paints on body::before, and this script adds nothing to the page.
   Layers, back to front: .bgx-sky (the hour's sky, the tab's glows and the day's fingerprint: CSS gradients with eased
   edges), .bgx-fx (soft fields on a quarter-resolution canvas that the browser upscales, so they blur for free) and
   .bgx-p (stars, at up to 2x resolution).
   Only the scroll position moves it, so nothing moves while you read; with reduced motion it stays at the start.
   Stars dim behind text that sits straight on the backdrop (headings, the day's summary, the footer), so that text
   keeps its contrast. While it draws, <html> carries data-backdrop="voyage": style.css then hides the CSS sky and
   gives the cards their night colours. */
(() => {
  "use strict";
  const R = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const darkMQ = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => (R.dataset.theme ? R.dataset.theme === "dark" : darkMQ.matches);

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

  // ---------- layers, made on the first dark frame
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

  let W = 0, H = 0, dpr = 1, gh = 250, on = false, builtKey = "";
  const tabHue = () => parseFloat(R.style.getPropertyValue("--tab-hue")) || parseFloat(getComputedStyle(R).getPropertyValue("--th")) || 250;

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
  function fadeText(C, k) {
    if (k >= 1 || !openText.length) return;
    const q = 1 / 10, pad = 14, mw = Math.ceil(W * q) + 1, mh = Math.ceil(H * q) + 1;
    if (!mask || mask.width !== mw || mask.height !== mh) { mask = document.createElement("canvas"); mask.width = mw; mask.height = mh; }
    const g = mask.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, mw, mh); g.setTransform(q, 0, 0, q, 0, 0);
    g.beginPath();                     // one path, so overlapping lines do not fade twice
    for (const n of openText) {
      range.selectNodeContents(n);
      for (const b of range.getClientRects()) {
        if (b.bottom < -pad || b.top > H + pad || b.width < 1) continue;
        g.rect(b.left - pad, b.top - pad * 0.7, b.width + 2 * pad, b.height + 1.4 * pad);
      }
    }
    g.fillStyle = `rgba(0,0,0,${1 - k})`; g.fill("nonzero");
    C.save(); C.setTransform(dpr, 0, 0, dpr, 0, 0); C.globalCompositeOperation = "destination-out";
    C.imageSmoothingEnabled = true; C.drawImage(mask, 0, 0, mw / q, mh / q); C.restore();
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
    sky.style.setProperty("--fp", fpGlows());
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
  function drawStars(y, below) {
    setPx(P, dpr); P.clearRect(0, 0, W, H);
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
  function draw(y, p) {          // y: scroll position; p: progress through the journey, 0..1
    const w0 = 1 - ss(0.1, 0.5, p), w2 = ss(0.52, 0.95, p), w1 = Math.max(0, 1 - w0 - w2);
    sky.style.opacity = (0.3 + 0.7 * w0).toFixed(3);    // the hour's sky stays underneath the start of the page
    sky.style.transform = `translate3d(0, ${(-0.05 * H * Math.sin(y / (1.4 * H))).toFixed(1)}px, 0)`;
    setPx(F, 1 / 4); F.clearRect(0, 0, W, H);
    // each place's ground colour, so the hour's sky gives way gradually
    [[w1, 0.15, 0.05, safe(mixHue(gh, 285, 0.6))], [w2, 0.13, 0.045, 262]].forEach(([wt, L, C, Hh]) => {
      if (wt < 0.01) return;
      const gr = F.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, ok(L, C, Hh, wt * 0.7)); gr.addColorStop(1, ok(L + 0.03, C, wrapH(Hh + 20), wt * 0.7));
      F.fillStyle = gr; F.fillRect(0, 0, W, H);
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
    // where the journey starts: the planet's night side, its atmosphere glowing along the horizon
    let below = null;
    const top = 0.78 * H + 0.35 * y;
    if (w0 > 0.01 && top < 1.3 * H) {
      const R2 = Math.max(1.25 * W, 1.4 * H), cx = W * 0.4, cy = top + R2;
      F.globalAlpha = w0;
      const atm = F.createRadialGradient(cx, cy, R2 * 0.995, cx, cy, R2 * 1.1);
      atm.addColorStop(0, ok(0.5, 0.09, 215, 0.5)); atm.addColorStop(0.08, ok(0.46, 0.1, safe(mixHue(gh, 220, 0.5)), 0.36));
      atm.addColorStop(0.3, ok(0.38, 0.1, safe(gh), 0.16)); atm.addColorStop(0.62, ok(0.32, 0.09, safe(gh), 0.05)); atm.addColorStop(1, ok(0.3, 0.08, safe(gh), 0));
      F.fillStyle = atm; F.beginPath(); F.arc(cx, cy, R2 * 1.1, 0, 7); F.fill();
      const body = F.createRadialGradient(cx, cy - R2 * 0.5, R2 * 0.2, cx, cy, R2);
      body.addColorStop(0, ok(0.11, 0.025, 260, 1)); body.addColorStop(0.95, ok(0.13, 0.035, 252, 1)); body.addColorStop(1, ok(0.19, 0.06, 225, 1));
      F.fillStyle = body; F.beginPath(); F.arc(cx, cy, R2, 0, 7); F.fill();
      F.globalAlpha = 1;
      below = (x) => { const dx = x - cx; return Math.abs(dx) < R2 ? cy - Math.sqrt(R2 * R2 - dx * dx) : 9e9; };
    }
    drawStars(y, below);
    fadeText(P, 0.35);              // a star right behind a small word (a dot, a comma) dims
  }

  // ---------- frame and setup
  let queued = false, rz = 0;
  function frame() {
    queued = false;
    if (!on) return;
    const y = still.matches ? 0 : window.scrollY;
    const maxY = Math.max(1, R.scrollHeight - H);
    draw(y, Math.min(1, y / Math.min(maxY, 3.5 * H)));
  }
  const queue = () => { if (on && !queued) { queued = true; requestAnimationFrame(frame); } };

  function build() {
    clearTimeout(rz);
    if (!isDark() || !layers()) {
      if (on) { on = false; bg.hidden = true; delete R.dataset.backdrop; }
      return;
    }
    W = innerWidth; H = innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    bg.hidden = false; R.dataset.backdrop = "voyage"; on = true;
    gh = safe(tabHue());
    collectOpenText();
    const key = `${W}|${H}|${dpr}`;
    if (key !== builtKey) {
      fx.width = Math.ceil(W / 4); fx.height = Math.ceil(H / 4);
      pc.width = Math.round(W * dpr); pc.height = Math.round(H * dpr);
      stars = makeStars(); builtKey = key;
    }
    mwCache.clear();               // the Milky Way takes the tab's hue
    paintSky();
    frame();
  }
  const later = (ms) => { clearTimeout(rz); rz = setTimeout(build, ms); };

  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", () => later(120));
  darkMQ.addEventListener("change", build);
  still.addEventListener("change", queue);
  // a theme switch repaints at once (no frame of the other scheme's sky); tab, route and layout changes re-plan the
  // colours and the text that sits on the backdrop
  new MutationObserver((recs) => (recs.some((m) => m.attributeName === "data-theme") ? build() : later(60)))
    .observe(R, { attributes: true, attributeFilter: ["data-theme", "data-tab", "style"] });
  const main = document.getElementById("main");
  if (main) new MutationObserver(() => later(120)).observe(main, { childList: true });
  const layout = document.querySelector(".layout");
  if (layout) new MutationObserver(() => later(60)).observe(layout, { attributes: true, attributeFilter: ["class"] });
  build();
})();
