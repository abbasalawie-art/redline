// Takes the pictures of this folder anew, with pictures.js in a browser of its own: every look they are for, one after the other.
//   node docs/design-0.8/pictures.mjs            all
//   node docs/design-0.8/pictures.mjs count      those whose name begins with "count"
// The drawings, names and firms in them are made up (tests/). Those of saving to OneDrive (drive-*.png) are not among them: that comes with 0.8.1.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..'), out = path.join(root, 'tests/out'), only = process.argv.slice(2);
const names = fs.readdirSync(here).filter(f => f.endsWith('.png') && !f.startsWith('drive-')), took = new Set(), script = path.join(out, 'pictures.js');          // tests/out is not in the repository
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(script, `const ONLY = ${JSON.stringify(only)};\n${fs.readFileSync(path.join(here, 'pictures.js'), 'utf8')}`);
let bad = 0;
for (const look of [['--size', '1440x900'], ['--ipad'], ['--ipad', '--dark'], ['--ipad', '--size', '820x1180'], ['--phone']]) {
  const r = spawnSync(process.execPath, [path.join(root, 'tests/drive.mjs'), script, ...look, '--timeout', '300'], { encoding: 'utf8' });
  if (r.status) { bad++; console.log(look.join(' '), r.stdout, r.stderr); }
  for (const [, n] of r.stdout.matchAll(/^ok +([a-z-]+)$/gm)) if (names.includes(`${n}.png`) && fs.existsSync(path.join(out, `${n}.png`))) { fs.renameSync(path.join(out, `${n}.png`), path.join(here, `${n}.png`)); took.add(n); }
}
const left = names.map(f => f.slice(0, -4)).filter(n => !took.has(n) && (!only.length || only.some(w => n.startsWith(w))));
console.log(`${took.size} taken${left.length ? `, not taken: ${left.join(', ')}` : ''}`);
process.exit(bad || left.length ? 1 : 0);
