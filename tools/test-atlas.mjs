// checks the atlas: every part a world names has an entry, no entry is missing a field, no id is used twice
import fs from 'node:fs';
const { SYSTEMS, PARTS } = await import('../src/content/index.js');
const { WORLDS } = await import('../src/worlds/index.js');
let fail = 0;
const fields = ['name', 'plain', 'what', 'structure', 'supply', 'nerve', 'clinical'];
const seen = new Set();
for (const s of SYSTEMS) for (const p of s.parts) {
  if (seen.has(p.id)) { console.log('used twice:', p.id); fail++; }
  seen.add(p.id);
  for (const f of fields) if (!p[f]) { console.log('empty field:', p.id, f); fail++; }
}
for (const w of WORLDS) for (const id of w.parts) if (!PARTS.has(id)) { console.log('world', w.id, 'names a part with no entry:', id); fail++; }
// every stop in every world file names a part with an entry
for (const w of WORLDS) {
  const src = fs.readFileSync(new URL('../src/worlds/' + w.id + '.js', import.meta.url), 'utf8');
  for (const m of src.matchAll(/(?:stop\(|part: )'([a-z0-9-]+)'/g)) if (!PARTS.has(m[1])) { console.log('world', w.id, 'labels a part with no entry:', m[1]); fail++; }
}
// the syllabus: every one of the 156 outcomes once, each with its texts, every atlas id it names real
const { SYLLABUS, outcomeParts } = await import('../src/content/syllabus.js');
const nums = SYLLABUS.outcomes.map((o) => o.n).sort((a, b) => a - b);
for (let n = 1; n <= 156; n++) if (nums.filter((x) => x === n).length !== 1) { console.log('syllabus outcome', n, 'appears', nums.filter((x) => x === n).length, 'times'); fail++; }
for (const o of SYLLABUS.outcomes) {
  for (const f of ['title', 'plain', 'med', 'clinical']) if (!o[f] || o[f].length < (f === 'title' ? 8 : 40)) { console.log('syllabus outcome', o.n, 'short or missing', f); fail++; }
  for (const id of o.parts || []) if (!PARTS.has(id)) { console.log('syllabus outcome', o.n, 'names a part with no entry:', id); fail++; }
}
// the 3D body: the outcomes' patterns find something in it (a few name parts the body does not have yet)
let empty = 0;
try {
  const man = JSON.parse(fs.readFileSync(new URL('../assets/body/male/manifest.json', import.meta.url), 'utf8'));
  const M = { find: (re) => man.parts.filter((p) => re.test(p.name)) };
  for (const o of SYLLABUS.outcomes) { const hit = outcomeParts(o, M).length > 0; if ((o.match || []).length && !hit) { empty++; console.log('  (outcome', o.n, 'lights nothing in the male body yet)'); } }
  // and nothing from the wrong limb: an upper-limb outcome lighting a toe, or a lower-limb one a finger
  const WRONG = { 'upper-limb': /\btoes?\b|hallucis|femoris/i, 'lower-limb': /finger|thumb|pollicis|carpi/i };
  for (const o of SYLLABUS.outcomes) for (const p of WRONG[o.region] ? outcomeParts(o, M) : []) if (WRONG[o.region].test(p.name)) { console.log('syllabus outcome', o.n, 'lights', p.name); fail++; }
} catch (e) { console.log('  (no built body to check the outcomes against)'); }
console.log(`${SYSTEMS.length} systems, ${PARTS.size} parts, ${WORLDS.length} worlds, ${SYLLABUS.outcomes.length} syllabus outcomes (${empty} light nothing yet): ${fail ? fail + ' problems' : 'all good'}`);
process.exit(fail ? 1 : 0);
