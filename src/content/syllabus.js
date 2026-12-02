// The anatomy syllabus: the 156 learning outcomes of the Anatomical Society's core regional anatomy syllabus for
// undergraduate medicine (Smith, Finn, Stewart et al., Journal of Anatomy 2016, doi:10.1111/joa.12405), each put in our
// own words with a plain explanation, what to know, its clinical point, and a view of the 3D body set up to show it.
// The outcomes' wording is the authors'; ours is a teaching summary, so read the paper for the outcomes themselves.
import terms from './syllabus/terms.js';
import headNeck from './syllabus/head-neck.js';
import back from './syllabus/back.js';
import thorax from './syllabus/thorax.js';
import upperLimb from './syllabus/upper-limb.js';
import abdomen from './syllabus/abdomen.js';
import pelvis from './syllabus/pelvis.js';
import lowerLimb from './syllabus/lower-limb.js';

const sections = [terms, headNeck, back, thorax, upperLimb, abdomen, pelvis, lowerLimb];
export const SYLLABUS = {
  about: 'The core of regional anatomy a doctor needs, as agreed by the Anatomical Society (Smith et al., Journal of Anatomy, 2016: 156 learning outcomes in 8 regions). Each outcome below is summarised in our own words and opens the 3D body set up to show it. Useful for medical and nursing students, and for GCSE and A-level biology as a guide to what the body is like.',
  regions: sections.map((s) => ({ id: s.id, name: s.name, plain: s.plain })),
  // (each region's usual view first, then what the outcome asks for)
  outcomes: sections.flatMap((s) => s.outcomes.map((o) => ({ ...(s.view || {}), ...o, region: s.id }))),
};
// the outcomes that name an atlas entry
const byPart = new Map();
for (const o of SYLLABUS.outcomes) for (const id of o.parts || []) { if (!byPart.has(id)) byPart.set(id, []); byPart.get(id).push(o); }
export const outcomesFor = (id) => byPart.get(id) || [];

// The 3D parts an outcome lights. Its patterns are kept short, so a few also catch a namesake in another region (the
// toes' phalanges for "phalanx of right", biceps femoris for biceps, the circumflex femoral for the heart's circumflex):
// a structure whose name places it elsewhere is left out. `B` is anything with find(re), the body or a manifest.
const ELSEWHERE = {
  'upper-limb': /\btoes?\b|hallucis|plantar|tars|\bfoot\b|femor|tibia|fibul|glute|poplit|sural|saphenous/i,
  'lower-limb': /finger|thumb|pollicis|palmar|carpi|carpal|metacarp|\bhand\b|brachi|humer|\bulnar?\b|radius|radial/i,
  thorax: /abdominal aorta|colic|femor|iliac/i,
  'head-neck': /inferior phrenic|thoracic aorta|abdominal/i,
};
export function outcomeParts(o, B) {
  const not = ELSEWHERE[o.region], out = [], seen = new Set();
  for (const re of o.match || []) for (const p of B.find(re)) if (!seen.has(p) && !(not && not.test(p.name))) { seen.add(p); out.push(p); }
  return out;
}
