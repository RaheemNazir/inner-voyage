// Where each name goes on the screen. A name sits beside its point, on the side away from the middle of the picture
// (where the body or the world is), with a thin line back to the point. It must not cover another name, another
// name's point, a panel or the edge of the screen: it tries the other side, rows above and below, then further out.
// When there is no room at all the less important names give way (they fade out) rather than pile up. The place a
// name had last frame is tried first, so names do not hop about as the picture moves.

// candidate places, in order of preference: [side (1: the outward side, -1: the other), row (0 level, -1 up, 1 down), reach]
export const PLACES = [];
for (const reach of [1, 1.9, 3]) for (const side of [1, -1]) for (const row of [0, -1, 1, -2, 2]) PLACES.push([side, row, reach]);

const area = (r) => r.w * r.h;
export const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const grow = (r, p) => ({ x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p });

/**
 * items:  [{ key, x, y, w, h }] most important first. x, y: the point on the screen; w, h: the size of its name
 * blocks: [{ x, y, w, h }] parts of the screen to keep clear (panels, the control bar)
 * W, H:   the screen
 * prev:   Map key -> the place (an index into PLACES) each name had last frame
 * returns Map key -> { x, y, place, hidden }: where the name's top-left corner goes, or that it should give way
 */
export function placeLabels(items, blocks, W, H, prev = new Map(), opts = {}) {
  const reach0 = opts.reach ?? Math.max(36, Math.min(76, W * 0.065)), lift = opts.lift ?? Math.max(14, Math.min(34, H * 0.04)), gap = opts.gap ?? 6;
  const screen = { x: 6, y: 6, w: W - 12, h: H - 12 };
  const dots = items.map((it) => ({ key: it.key, x: it.x - 8, y: it.y - 8, w: 16, h: 16 }));
  const taken = [], out = new Map();
  for (let n = 0; n < items.length; n++) {
    const it = items[n], outward = it.x < W / 2 ? -1 : 1, a = Math.max(1, it.w * it.h);
    const was = prev.get(it.key), order = was != null ? [was, ...PLACES.keys()] : [...PLACES.keys()];
    let best = null, bestCost = Infinity;
    for (const pi of order) {
      const [side, row, reach] = PLACES[pi], s = side * outward;
      const x = s > 0 ? it.x + reach0 * reach : it.x - reach0 * reach - it.w;
      const y = it.y - lift - it.h / 2 + row * (it.h + gap);
      const r = { x, y, w: it.w, h: it.h };
      let hit = (a - overlap(r, screen)) * 30;
      for (const t of taken) hit += overlap(r, grow(t, gap)) * 12;
      for (const d of dots) if (d.key !== it.key) hit += overlap(r, d) * 6;
      for (const b of blocks) hit += overlap(r, b) * 8;
      const cost = hit + pi * 3 - (pi === was ? 50 : 0);
      if (cost < bestCost) { bestCost = cost; best = { x, y, place: pi, r, hit }; }
      if (hit === 0) break;   // free: nothing later in the order is better
    }
    // a name that would still touch another at all, or sit partly under a panel or off the screen, gives way (the
    // first, most important, one never does)
    const r = best.r;
    const touches = taken.some((t) => overlap(r, t) > 0), under = blocks.reduce((s, b) => s + overlap(r, b), 0);
    best.hidden = n > 0 && (touches || under > 0.1 * a || area(r) - overlap(r, screen) > 0.35 * a);
    if (!best.hidden) taken.push(r);
    out.set(it.key, best);
  }
  return out;
}
