(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement, reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var redraws = [];

  /* colours come from the site's own variables: --water for low values, --alpha for high */
  var pal = {};
  function rgb(s) {
    s = s.trim();
    if (s[0] === "#") { if (s.length === 4) s = "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]; return [1, 3, 5].map(function (i) { return parseInt(s.substr(i, 2), 16); }); }
    return (s.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
  }
  function readPalette() {
    var cs = getComputedStyle(root);
    ["--water", "--alpha", "--text", "--text-2", "--text-3", "--bg", "--line"].forEach(function (k) { pal[k] = rgb(cs.getPropertyValue(k)); });
  }
  function mix(a, b, t) { return a.map(function (x, i) { return Math.round(x + (b[i] - x) * t); }); }
  function heat(v) {   /* low: water, middle: grey, high: alpha */
    v = Math.max(0, Math.min(1, v));
    var mid = pal["--text-2"];
    return v < 0.5 ? mix(pal["--water"], mid, v * 2) : mix(mid, pal["--alpha"], v * 2 - 1);
  }
  function css(c, a) { return a === undefined ? "rgb(" + c + ")" : "rgba(" + c + "," + a + ")"; }
  function refresh() { readPalette(); redraws.forEach(function (f) { f(); }); }
  new MutationObserver(refresh).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", refresh);
  readPalette();

  function tween(ms, fn) {
    if (reduce.matches) { fn(1); return function () {}; }
    var t0 = null, id = requestAnimationFrame(function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / ms);
      fn(1 - Math.pow(1 - p, 4));
      if (p < 1) id = requestAnimationFrame(step);
    });
    return function () { cancelAnimationFrame(id); };
  }
  function canvas(el) {
    var g = el.getContext("2d"), o = { g: g, w: 0, h: 0 };
    o.fit = function () {
      var r = Math.min(2, devicePixelRatio || 1);
      o.w = el.clientWidth; o.h = el.clientHeight;
      el.width = Math.round(o.w * r); el.height = Math.round(o.h * r);
      g.setTransform(r, 0, 0, r, 0, 0);
    };
    return o;
  }
  function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); }

  /* ---------- Fig. 1: implied volatility / expected goals surface ---------- */
  (function () {
    var el = $("surf"); if (!el) return;
    var c = canvas(el), L = 34, P = 70, mode = 0, yaw = -0.55, hover = null, drag = null, stop = function () {};
    /* SSVI with power-law phi; eta (1 + |rho|) <= 2, so no butterfly arbitrage */
    function iv(k, T) {
      var rho = -0.6, th = 0.04 * T, q = 1.1 / Math.sqrt(th) * k;
      return Math.sqrt(th / 2 * (1 + rho * q + Math.sqrt((q + rho) * (q + rho) + 1 - rho * rho)) / T);
    }
    /* logistic in shot distance and the angle between the posts; illustrative coefficients */
    function xg(x, y) {
      var ang = Math.atan2(7.32 * x, x * x + y * y - 3.66 * 3.66);
      return 1 / (1 + Math.exp(0.9 - 1.3 * ang + 0.12 * Math.hypot(x, y)));
    }
    function kOf(p) { return -0.5 + p / (P - 1); }
    function tOf(l) { return 0.08 + 1.92 * Math.pow(l / (L - 1), 1.5); }
    function yOf(p) { return -34 + 68 * p / (P - 1); }
    function xOf(l) { return 0.6 + 39.4 * l / (L - 1); }
    var V = [], G = [], O = [];
    for (var l = 0; l < L; l++) for (var p = 0; p < P; p++) { V.push(iv(kOf(p), tOf(l))); G.push(xg(xOf(l), yOf(p))); }
    function project(a, b, h) {
      var X = a * Math.cos(yaw) - b * Math.sin(yaw), Q = a * Math.sin(yaw) + b * Math.cos(yaw);
      var s = Math.min(c.w * 0.42, c.h * 1.02) / (1 - Q * 0.15);
      return [c.w / 2 + s * X, c.h * (0.66 + 0.06 * mode) + s * (Q * 0.4 - h * 0.62 * (1 - 0.22 * mode))];
    }
    var marks = (function () {
      var arc = [];
      for (var d = -0.925; d <= 0.926; d += 0.0925) arc.push([11 + 9.15 * Math.cos(d), 9.15 * Math.sin(d)]);
      return [[[0, -34], [0, 34], [40, 34], [40, -34], [0, -34]], [[0, -20.16], [16.5, -20.16], [16.5, 20.16], [0, 20.16]], [[0, -9.16], [5.5, -9.16], [5.5, 9.16], [0, 9.16]], arc];
    })();
    function draw() {
      var g = c.g, i, n = 0;
      g.clearRect(0, 0, c.w, c.h);
      if (mode > 0.02) {   /* the pitch, under the expected-goals surface */
        g.strokeStyle = css(pal["--text-3"], 0.5 * mode); g.lineWidth = 1; g.beginPath();
        marks.forEach(function (m) { m.forEach(function (q, j) { var s = project(q[1] / 34, (q[0] / 20 - 1) * 0.59 * mode + (1 - mode) * (q[0] / 20 - 1) * 0.8, 0); j ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); });
        g.stroke();
      }
      O.length = 0;
      for (l = 0; l < L; l++) {
        var prev = null;
        for (p = 0; p < P; p++, n++) {
          var v0 = (V[n] - 0.12) / 0.46, v1 = G[n] / 0.85, b = 2 * l / (L - 1) - 1;
          var q = project(2 * p / (P - 1) - 1, b * (0.8 - 0.21 * mode), v0 * (1 - mode) + v1 * mode);
          var v = Math.sqrt(Math.max(0, v0)) * (1 - mode) + Math.sqrt(G[n] / 0.6) * mode;
          O.push(q[0], q[1]);
          if (prev) { g.strokeStyle = css(heat(v)); g.lineWidth = 1.1; g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(q[0], q[1]); g.stroke(); }
          prev = q;
        }
      }
      if (hover) readout();
    }
    function readout() {
      var g = c.g, best = 600, n = -1;
      for (var i = 0; i < O.length; i += 2) { var dx = O[i] - hover[0], dy = O[i + 1] - hover[1], q = dx * dx + dy * dy; if (q < best) { best = q; n = i / 2; } }
      if (n < 0) return;
      var l = Math.floor(n / P), p = n % P, x = O[2 * n], y = O[2 * n + 1], T = tOf(l);
      var s = mode < 0.5
        ? (100 * V[n]).toFixed(1) + "% at a " + Math.round(100 * Math.exp(kOf(p))) + "% strike, " + (T < 1 ? Math.round(12 * T) + " months" : T.toFixed(1) + " years")
        : G[n].toFixed(2) + " xG from " + Math.round(Math.hypot(xOf(l), yOf(p))) + " m";
      g.fillStyle = css(pal["--text"]); g.strokeStyle = css(pal["--bg"]); g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.stroke();
      g.font = "13px system-ui, -apple-system, 'Segoe UI', sans-serif";
      var tw = g.measureText(s).width, tx = x + 10 + tw > c.w - 4 ? x - 10 - tw : x + 10;
      g.lineWidth = 5; g.lineJoin = "round"; g.strokeText(s, tx, y - 9); g.fillText(s, tx, y - 9);
    }
    el.addEventListener("pointerdown", function (e) {
      if (drag || e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX }; hover = null;
      el.setPointerCapture(e.pointerId); el.classList.add("held");
    });
    el.addEventListener("pointermove", function (e) {
      if (drag) { if (e.pointerId === drag.id) { yaw -= (e.clientX - drag.x) * 0.006; drag.x = e.clientX; draw(); } return; }
      if (e.pointerType === "mouse") { var b = el.getBoundingClientRect(); hover = [e.clientX - b.left, e.clientY - b.top]; draw(); }
    });
    el.addEventListener("pointerleave", function () { if (!drag) { hover = null; draw(); } });
    ["pointerup", "pointercancel"].forEach(function (t) { el.addEventListener(t, function (e) { if (drag && e.pointerId === drag.id) { drag = null; el.classList.remove("held"); } }); });
    var caps = ["Implied volatility across strike and maturity, from an SSVI parametrisation. Drag to turn it; point at a line to read a value.",
      "Expected goals for a shot from anywhere in the final 40 metres, from shot distance and the angle between the posts. The coefficients are illustrative."];
    var btns = document.querySelectorAll("#surf-tabs button");
    btns.forEach(function (b) { b.addEventListener("click", function () {
      var to = +b.dataset.m, from = mode;
      btns.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      $("surf-cap").textContent = caps[to];
      el.setAttribute("aria-label", to ? "Expected goals surface over the final 40 metres of a pitch" : "Implied volatility surface by strike and maturity");
      stop(); stop = tween(500, function (e) { mode = from + (to - from) * e; draw(); });
    }); });
    function fit() { c.fit(); draw(); }
    new ResizeObserver(fit).observe(el); redraws.push(draw);
  })();

  /* ---------- Fig. 2: break tests on pure noise ---------- */
  (function () {
    var el = $("noise"); if (!el) return;
    var c = canvas(el), D = 24, P = 120, W = [], from = null, k = 1, stop = function () {};
    function days() {
      var out = [];
      for (var d = 0; d < D; d++) { var w = [0]; for (var p = 1; p < P; p++) w.push(w[p - 1] + gauss() / Math.sqrt(P - 1)); out.push(w); }
      return out;
    }
    /* standardised CUSUM of a driftless walk: |B(u) - u B(1)| / sqrt(u (1 - u)), trimmed 10% at each end */
    function stat(w, p) { var u = p / (P - 1); return Math.abs(w[p] - u * w[P - 1]) / Math.sqrt(u * (1 - u)); }
    function draw() {
      var g = c.g, x0 = 4, x1 = c.w - 4, gap = (c.h - 30) / D;
      g.clearRect(0, 0, c.w, c.h);
      var lo = Math.round(0.1 * (P - 1)), hi = Math.round(0.9 * (P - 1));
      for (var d = 0; d < D; d++) {
        var w = W[d].map(function (v, i) { return from ? from[d][i] + (v - from[d][i]) * k : v; });
        var base = 26 + d * gap + gap, top = 0, at = lo;
        g.beginPath();
        for (var p = lo; p <= hi; p++) {
          var s = stat(w, p), x = x0 + (x1 - x0) * (p - lo) / (hi - lo), y = base - s * gap * 0.9;
          if (s > top) { top = s; at = p; }
          p === lo ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.strokeStyle = css(pal["--text-3"], 0.75); g.lineWidth = 1; g.stroke();
        var bx = x0 + (x1 - x0) * (at - lo) / (hi - lo);
        g.fillStyle = css(pal["--alpha"]); g.beginPath(); g.arc(bx, base - top * gap * 0.9, 2.6, 0, 7); g.fill();
      }
      g.fillStyle = css(pal["--text-3"]); g.font = "12px system-ui, -apple-system, 'Segoe UI', sans-serif";
      g.fillText("open", x0, 12); g.textAlign = "right"; g.fillText("close", x1, 12); g.textAlign = "left";
    }
    $("noise-new").addEventListener("click", function () {
      stop(); from = W.map(function (w) { return w.slice(); }); W = days(); k = 0;
      stop = tween(450, function (e) { k = e; draw(); });
    });
    W = days();
    function fit() { c.fit(); draw(); }
    new ResizeObserver(fit).observe(el); redraws.push(draw);
  })();

  /* ---------- Fig. 3: Dixon–Coles scorelines ---------- */
  (function () {
    var grid = $("cells"); if (!grid || !window.Match) return;
    var N = 6, RHO = -0.10, MIN = 0.2, MAX = 4.5, ball = $("ball"), inH = $("lh"), inA = $("la"), cells = [], drag = null, stop = function () {};
    var lh = +inH.value, la = +inA.value;
    for (var i = 0; i < N * N; i++) cells.push(grid.appendChild(document.createElement("span")));
    function clamp(v) { return Math.min(MAX, Math.max(MIN, v)); }
    function pct(p) { return (p * 100).toFixed(1) + "%"; }
    function place() { ball.style.transform = "translate(" + (la + 0.5) * grid.clientWidth / N + "px," + (lh + 0.5) * grid.clientHeight / N + "px)"; }
    function render() {
      var r = Match.price(lh, la, RHO), top = 0, best = "";
      for (var h = 0; h < N; h++) for (var a = 0; a < N; a++) if (r.m[h][a] > top) { top = r.m[h][a]; best = h + "–" + a; }
      cells.forEach(function (el, k) {
        var p = r.m[Math.floor(k / N)][k % N], q = Math.sqrt(p / top);
        var col = mix(pal["--bg"], heat(q), Math.min(1, 0.1 + 0.75 * q));
        el.style.background = css(col);
        el.style.color = css(0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2] > 140 ? [28, 28, 28] : [240, 240, 238]);
        el.textContent = p < 0.005 ? "" : Math.round(p * 100) + "%";
      });
      grid.setAttribute("aria-label", "Scoreline probabilities. Most likely, home first: " + best + " at " + pct(top) + ".");
      $("p-h").textContent = pct(r.home); $("p-d").textContent = pct(r.draw); $("p-a").textContent = pct(r.away);
      inH.value = lh; inA.value = la;
      $("lh-out").textContent = lh.toFixed(2); $("la-out").textContent = la.toFixed(2);
      place();
    }
    function set(h, a) { lh = clamp(h); la = clamp(a); $("sim-out").textContent = ""; render(); }
    function at(e) { var b = grid.getBoundingClientRect(); return { h: (e.clientY - b.top) / b.height * N - 0.5, a: (e.clientX - b.left) / b.width * N - 0.5 }; }
    ball.addEventListener("pointerdown", function (e) {
      if (drag || e.button !== 0) return;
      stop(); e.preventDefault();
      var p = at(e);
      drag = { id: e.pointerId, dh: lh - p.h, da: la - p.a };
      ball.setPointerCapture(e.pointerId); ball.classList.add("held");
    });
    ball.addEventListener("pointermove", function (e) { if (drag && e.pointerId === drag.id) { var p = at(e); set(p.h + drag.dh, p.a + drag.da); } });
    ["pointerup", "pointercancel"].forEach(function (t) { ball.addEventListener(t, function (e) { if (drag && e.pointerId === drag.id) { drag = null; ball.classList.remove("held"); } }); });
    grid.addEventListener("click", function (e) {
      stop();
      var p = at(e), h0 = lh, a0 = la, h1 = clamp(p.h), a1 = clamp(p.a);
      stop = tween(240, function (k) { set(h0 + (h1 - h0) * k, a0 + (a1 - a0) * k); });
    });
    [inH, inA].forEach(function (el) { el.addEventListener("input", function () { stop(); set(+inH.value, +inA.value); }); });
    $("sim").addEventListener("click", function () {
      stop();
      var s = Match.simulate(10000, lh, la, RHO);
      $("sim-out").textContent = "Simulated: " + pct(s.home) + ", " + pct(s.draw) + ", " + pct(s.away) + ".";
    });
    new ResizeObserver(place).observe(grid); redraws.push(render);
    render();
  })();
})();
