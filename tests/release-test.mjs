// What goes up when the app is published: the version says the same in the app and in the README, every file the app asks for is there and in the offline list,
// and nothing goes up that is no part of it (no drawing, no set of symbols, no test, no address of a folder on somebody's PC).
//   node tests/release-test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), app = path.join(root, 'app'); let failed = 0;
const ok = (c, what) => { if (!c) failed++; console.log(`${c ? 'ok   ' : 'FAIL '} ${what}`); }, none = (l, what) => ok(!l.length, `${what}${l.length ? `: ${l.slice(0, 6).join(', ')}` : ''}`), read = f => fs.readFileSync(path.join(app, f), 'utf8');
const walk = (d = '') => fs.readdirSync(path.join(app, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${d}${e.name}/`) : [`${d}${e.name}`])), files = walk(), ours = files.filter(f => !f.startsWith('vendor/'));

// ---- the version ----
const version = (/^const VERSION = '(\d+\.\d+\.\d+)';$/m.exec(read('js/main.js')) || [])[1], newest = (/^New in version (\d+\.\d+\.\d+)/m.exec(fs.readFileSync(path.join(root, 'README.md'), 'utf8')) || [])[1];
ok(version && version === newest, `the app says it is ${version}, and the README says what is new in ${newest}`);

// ---- the offline list, as it would be written now ----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-release-')), at = path.join(tmp, 'sw.js'); let listed;
try { execFileSync(process.execPath, [path.join(root, 'tools/build-sw.mjs'), at], { stdio: 'ignore' }); listed = new Set(JSON.parse(/const FILES = (\[[\s\S]*?\]);/.exec(fs.readFileSync(at, 'utf8'))[1]).map(f => f.slice(2))); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
const asked = new Map(), ask = (from, to) => { if (!/^(https?:|data:|blob:|#|mailto:)/.test(to)) asked.set(path.posix.normalize(path.posix.join(path.posix.dirname(from), to.replace(/[?#].*$/, ''))), from); };
for (const f of files.filter(f => /\.m?js$/.test(f) && f !== 'sw.js')) for (const m of read(f).matchAll(/(?:^|[;\s}])(?:import|export)\s[^'"`;()]*?from\s*['"]([^'"\n]+)['"]|(?:^|[;\s])import\s*['"]([^'"\n]+)['"]|\bimport\(\s*['"]([^'"\n]+)['"]\s*\)|new URL\(\s*['"]([^'"\n]+)['"],\s*import\.meta\.url\s*\)/g)) { const to = m[1] || m[2] || m[3] || m[4]; if (/^\.{0,2}\//.test(to)) ask(f, to); }
for (const f of files.filter(f => f.endsWith('.css'))) for (const m of read(f).matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)|@import\s+['"]([^'"]+)['"]/g)) ask(f, m[1] || m[2]);
for (const m of read('index.html').matchAll(/\s(?:src|href)="([^"]+)"/g)) ask('index.html', m[1]);
const manifest = JSON.parse(read('manifest.webmanifest')); for (const i of manifest.icons) ask('index.html', i.src);
ok(asked.size > 100, `${asked.size} files are asked for`); none([...asked].filter(([f]) => !files.includes(f)).map(([f, from]) => `${f} (${from})`), 'every one of them is there'); none([...asked].filter(([f]) => files.includes(f) && !listed.has(f)).map(([f, from]) => `${f} (${from})`), 'and in the offline list');
none(ours.filter(f => /\.(js|css)$/.test(f) && f !== 'sw.js' && !asked.has(f)), 'none of ours goes up that nobody asks for'); none([...listed].filter(f => f && !files.includes(f)), 'nothing is in the list that is not there');

// ---- what goes up ----
none(files.filter(f => !/(^|\/)LICENSE/.test(f)).filter(f => /\.(pdf|dwg|dxf|btx|zip|redlinekit|map|xlsx|docx|jpe?g|heic|md|ps1)$/i.test(f) || /(^|\/)(tests?|docs|kits)\//.test(f) || (/(^|\/)\./.test(f) && f !== '.nojekyll')), 'no drawing, set of symbols, photo, test or source map');
none(files.filter(f => /\.(js|css|html|webmanifest|json|svg)$/.test(f) && /[A-Za-z]:\\{1,2}Users\\|\/Users\/\w|file:\/\/\/[A-Za-z]/.test(read(f))), 'no folder of somebody\'s PC in any of them');

console.log(failed ? `${failed} FAILED` : 'all good'); process.exit(failed ? 1 : 0);
