// Builds the explorer's male body from BodyParts3D (BodyParts3D, (c) The Database Center for Life Science, licensed
// under CC Attribution 4.0 International): its parts (and those built to fit it), packed for the browser.
//
//   node tools/body/build-male.mjs      (reads ../Inner_Voyage_data/bp3d, writes assets/body/male/)
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from './bp3d-source.mjs';
import { loadBodyParts } from './bp3d-parts.mjs';
import { packBody } from './pack.mjs';

const OUT = path.resolve(DATA, '../Inner_Voyage/assets/body/male');
fs.mkdirSync(OUT, { recursive: true });
const parts = await loadBodyParts();
await packBody(parts, OUT, { sex: 'male', credit: 'BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International' });
