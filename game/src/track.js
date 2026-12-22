// The Sunset Lantern Circuit: a closed Catmull-Rom spline sampled into points
// with tangents/normals. Progress, laps and AI steering all work in sample
// index space, which keeps lap counting exact.
const CONTROL = [
  [0, -980], [720, -920], [1180, -520], [1020, 60], [1340, 560], [880, 1020],
  [180, 860], [-380, 1120], [-1020, 800], [-860, 220], [-1300, -280], [-800, -820],
];
const PER_SEGMENT = 26;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export const POINTS = [];
{
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < PER_SEGMENT; j++) {
      const [x, y] = catmull(p0, p1, p2, p3, j / PER_SEGMENT);
      POINTS.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
    }
  }
  const m = POINTS.length;
  for (let i = 0; i < m; i++) {
    const a = POINTS[(i - 1 + m) % m], b = POINTS[(i + 1) % m], p = POINTS[i];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    p.tx = dx / len; p.ty = dy / len; p.nx = -p.ty; p.ny = p.tx;
  }
  for (let i = 0; i < m; i++) {
    const a = POINTS[(i - 6 + m) % m], b = POINTS[(i + 6) % m];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    POINTS[i].curve = Math.atan2(cross, dot); // signed bend over ~12 samples
  }
}
export const N = POINTS.length;
export const at = (i) => POINTS[((Math.round(i) % N) + N) % N];
export function pointAt(index, lateral = 0) {
  const p = at(index);
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: Math.atan2(p.ty, p.tx) };
}
/** Nearest sample to (x,y), searching a window around `hint` (or everywhere). */
export function nearest(x, y, hint = -1) {
  let best = 0, bestD = Infinity;
  const from = hint < 0 ? 0 : hint - 48;
  const to = hint < 0 ? N - 1 : hint + 48;
  for (let i = from; i <= to; i++) {
    const p = at(i);
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) { bestD = d; best = ((i % N) + N) % N; }
  }
  const p = POINTS[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, dist: Math.sqrt(bestD), lateral };
}
/** Deterministic decoration: trees/lanterns/flowers kept clear of the asphalt. */
export const DECOR = (() => {
  let seed = 987654321;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const items = [];
  for (let x = -1750; x <= 1750; x += 150) {
    for (let y = -1450; y <= 1450; y += 150) {
      const jx = x + (rnd() - 0.5) * 110, jy = y + (rnd() - 0.5) * 110;
      if (nearest(jx, jy).dist < 215) continue;
      const r = rnd();
      items.push({ x: jx, y: jy, kind: r < 0.62 ? 'tree' : r < 0.8 ? 'pine' : 'flowers', s: 0.75 + rnd() * 0.7, hue: rnd() });
    }
  }
  for (let i = 0; i < N; i += 13) { // lanterns hug both verges
    for (const side of [-1, 1]) {
      const p = pointAt(i + (side > 0 ? 6 : 0), side * 152);
      items.push({ x: p.x, y: p.y, kind: 'lantern', s: 1, hue: (i / 13 % 3) / 3 });
    }
  }
  return items;
})();
export const ITEM_BOX_SPOTS = [];
for (const frac of [0.055, 0.21, 0.38, 0.55, 0.72, 0.855]) {
  for (const lateral of [-62, 0, 62]) ITEM_BOX_SPOTS.push({ index: Math.floor(frac * N), lateral });
}
