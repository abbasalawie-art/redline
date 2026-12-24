// Takes the NEW files out of a trial and leaves its changes to files that were there already alone:
//   node docs/design-0.8/trials/take.mjs count          all new files of count.patch
//   node docs/design-0.8/trials/take.mjs reply talk     only those with "talk" in their path
//   node docs/design-0.8/trials/take.mjs --list side    say which there are, take nothing
// A file that is there already is not touched, but named: compare by hand. Only a stub, a file whose first line holds the words
// "Stub for", gives way. The changes to old files are to be read in the patch and written anew: the patches were made on the frame
// of 0.7, before its tabs, table, snaps and overlay were in.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), only = args[0] === '--list' && !!args.shift(), [name, part = ''] = args;
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../..'), patch = path.join(here, `${name}.patch`);
if (!name || !fs.existsSync(patch)) { console.error(`Which one? ${fs.readdirSync(here).filter(f => f.endsWith('.patch')).map(f => f.slice(0, -6)).join(', ')}`); process.exit(1); }
const news = [...fs.readFileSync(patch, 'utf8').matchAll(/^diff --git a\/(\S+) b\/\S+\nnew file mode/gm)].map(m => m[1]).filter(f => f.includes(part));
const there = news.filter(f => fs.existsSync(path.join(root, f)) && !fs.readFileSync(path.join(root, f), 'utf8').split('\n', 1)[0].includes('Stub for'));
const take = news.filter(f => !there.includes(f));
if (!only && take.length) {
  for (const f of take) fs.rmSync(path.join(root, f), { force: true });
  execFileSync('git', ['apply', ...take.map(f => `--include=${f}`), patch], { cwd: root, stdio: 'inherit' });
}
for (const f of take) console.log(`${only ? 'new' : 'taken'}      ${f}`);
for (const f of there) console.log(`is there   ${f}`);
