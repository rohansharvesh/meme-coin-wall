(() => {
  const canvas = document.createElement("canvas"); canvas.id = "snow";
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const count = innerWidth < 700 ? 40 : 85;
  const layers = [
    { s: 2, a: .5, v: .00035, f: 6 },
    { s: 3, a: .78, v: .0006, f: 9 },
    { s: 4, a: .95, v: .001, f: 13 },
  ];
  const flakes = Array.from({ length: count }, () => {
    const L = layers[Math.random() < .45 ? 0 : Math.random() < .75 ? 1 : 2];
    return { x: Math.random(), y: Math.random(), s: L.s, a: L.a, v: L.v * (.7 + Math.random() * .6), f: L.f, p: Math.random() * 6.283 };
  });
  (function draw() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = "#fff";
    for (const f of flakes) {
      if (!still) f.y = (f.y + f.v) % 1;
      ctx.globalAlpha = f.a;
      ctx.fillRect(Math.round(f.x * w + Math.sin(f.y * f.f + f.p) * 9), Math.round(f.y * h), f.s, f.s);
    }
    ctx.globalAlpha = 1;
    if (!still) requestAnimationFrame(draw);
  })();
})();
