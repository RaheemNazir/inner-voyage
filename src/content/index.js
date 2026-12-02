// The atlas: every system of the body and its parts. One file per system (or a few per file); this joins them.
import respiratory from './respiratory.js';
import cardiovascular from './cardiovascular.js';
import nervous from './nervous.js';
import digestive from './digestive.js';
import urinary from './urinary.js';
import { skeletal, muscular, integumentary } from './musculoskeletal.js';
import { endocrine, immune, senses } from './regulation.js';
import reproductive from './reproductive.js';

export const SYSTEMS = [respiratory, cardiovascular, nervous, digestive, urinary, skeletal, muscular, integumentary, endocrine, immune, senses, reproductive];

// every part by id, with its system attached
export const PARTS = new Map();
for (const s of SYSTEMS) for (const p of s.parts) {
  if (PARTS.has(p.id)) console.warn('atlas: the id', p.id, 'is used twice');
  PARTS.set(p.id, { ...p, system: s });
}
export const partOf = (id) => PARTS.get(id) || null;
