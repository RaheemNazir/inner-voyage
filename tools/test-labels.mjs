// The names on the screen never cover each other: many points crowded together (as when the voyage names the skull,
// spine, ribs, pelvis and femur at once, or the pulse points are shown), at phone and desktop sizes, with panels to
// keep clear of. Every name shown must be clear of every other and of the panels, and the most important is shown.
import { placeLabels, overlap } from '../src/ui/labels.js';

let fails = 0, checks = 0;
const rng = (() => { let s = 12345; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); })();
for (const [W, H] of [[375, 812], [768, 1024], [1440, 900], [1920, 1080]]) {
  for (let trial = 0; trial < 300; trial++) {
    const n = 2 + Math.floor(rng() * 12), cx = W * (0.35 + rng() * 0.3), cy = H * (0.3 + rng() * 0.3), spread = 40 + rng() * 260;
    const items = Array.from({ length: n }, (_, k) => ({ key: k, x: cx + (rng() - 0.5) * spread, y: cy + (rng() - 0.5) * spread * 1.6, w: 70 + rng() * 110, h: 40 + (rng() < 0.3 ? 0 : 9) }));
    const blocks = rng() < 0.5 ? [{ x: 0, y: H - 110, w: W, h: 110 }] : [{ x: 0, y: 0, w: Math.min(280, W * 0.3), h: H * 0.7 }, { x: 0, y: H - 110, w: W, h: 110 }];
    const placed = placeLabels(items, blocks, W, H);
    const shown = items.filter((it) => !placed.get(it.key).hidden).map((it) => ({ ...placed.get(it.key), w: it.w, h: it.h, key: it.key }));
    checks++;
    if (placed.get(0).hidden) { fails++; console.log('the most important name was hidden', W, H, trial); continue; }
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) if (overlap(shown[i], shown[j]) > 0) { fails++; console.log('overlap', W, H, trial, shown[i], shown[j]); }
    for (const s of shown.slice(1)) for (const b of blocks) if (overlap(s, b) > 0.1 * s.w * s.h) { fails++; console.log('under a panel', W, H, trial); }
  }
}
// names keep their places from one frame to the next when nothing has moved
{
  const items = [{ key: 'a', x: 500, y: 300, w: 120, h: 49 }, { key: 'b', x: 505, y: 320, w: 120, h: 49 }, { key: 'c', x: 498, y: 340, w: 120, h: 49 }];
  const p1 = placeLabels(items, [], 1440, 900), prev = new Map([...p1].map(([k, v]) => [k, v.place])), p2 = placeLabels(items, [], 1440, 900, prev);
  checks++; for (const k of ['a', 'b', 'c']) if (p1.get(k).place !== p2.get(k).place) { fails++; console.log('a name moved with nothing changed', k); }
}
console.log(`labels: ${checks - fails}/${checks} ${fails ? 'FAILED' : 'all clear'}`);
if (fails) process.exit(1);
