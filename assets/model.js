/* Dixon–Coles scoreline model. Pure functions, no DOM. */
window.Match = (function () {
  "use strict";
  var MAX = 20; // goals per side; the tail beyond this is negligible for means up to 4.5

  function poisson(mean) {
    var p = [Math.exp(-mean)];
    for (var k = 1; k <= MAX; k++) p.push(p[k - 1] * mean / k);
    return p;
  }

  // Low-score correction, Dixon & Coles (1997). h = home goals, a = away goals.
  function tau(h, a, lh, la, rho) {
    if (h === 0 && a === 0) return 1 - lh * la * rho;
    if (h === 0 && a === 1) return 1 + lh * rho;
    if (h === 1 && a === 0) return 1 + la * rho;
    if (h === 1 && a === 1) return 1 - rho;
    return 1;
  }

  function price(lh, la, rho) {
    var H = poisson(lh), A = poisson(la);
    var out = { m: [], home: 0, draw: 0, away: 0, over: 0, total: 0 };
    for (var h = 0; h <= MAX; h++) {
      out.m.push([]);
      for (var a = 0; a <= MAX; a++) {
        var p = H[h] * A[a] * tau(h, a, lh, la, rho);
        out.m[h].push(p);
        out.total += p;
        if (h > a) out.home += p; else if (h === a) out.draw += p; else out.away += p;
        if (h + a > 2.5) out.over += p;
      }
    }
    return out;
  }

  // Independent check: draw two Poisson counts by Knuth's method and accept them
  // with probability tau / max(tau). It never reads the matrix from price().
  function draw(mean) {
    var L = Math.exp(-mean), k = 0, p = Math.random();
    while (p > L) { k++; p *= Math.random(); }
    return k;
  }
  function simulate(n, lh, la, rho) {
    var top = Math.max(1, tau(0, 0, lh, la, rho), tau(0, 1, lh, la, rho), tau(1, 0, lh, la, rho), tau(1, 1, lh, la, rho));
    var c = { home: 0, draw: 0, away: 0, over: 0 }, i = 0;
    while (i < n) {
      var h = draw(lh), a = draw(la);
      if (Math.random() * top > tau(h, a, lh, la, rho)) continue;
      i++;
      if (h > a) c.home++; else if (h === a) c.draw++; else c.away++;
      if (h + a > 2.5) c.over++;
    }
    return { home: c.home / n, draw: c.draw / n, away: c.away / n, over: c.over / n };
  }

  return { price: price, simulate: simulate };
})();
