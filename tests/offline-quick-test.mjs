// What the offline copy answers, and that it finds a file of the app at the first look. To look for it without what stands after the question mark takes
// Chrome through every file that is kept, each time: 150 files times 150 was more than half of the start.
//   node tests/offline-quick-test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-sw-')), made = path.join(dir, 'sw.js');
let failed = 0, n = 0; const ok = (is, what) => { n++; if (!is) { failed++; console.log(`FAIL  ${what}`); } };
execFileSync(process.execPath, [path.join(root, 'tools/build-sw.mjs'), made]);
const text = fs.readFileSync(made, 'utf8'), FILES = JSON.parse(/const FILES = (\[[\s\S]*?\]);/.exec(text)[1]);
fs.rmSync(dir, { recursive: true, force: true });

const at = 'https://redline.test/redline/', full = u => new URL(u, at).href, bare = u => u.split('?')[0];
let kept, wide = 0, asked = [];
const cache = {
  async match(req, o = {}) { const url = full(req.url || req); if (!o.ignoreSearch) return kept.get(url); wide++; for (const [k, v] of kept) if (bare(k) === bare(url)) return v; },
  async put(req, res) { kept.set(full(req.url || req), res); },
};
const heard = {}, self = { location: new URL('sw.js', at), addEventListener: (type, fn) => { heard[type] = fn; } };
vm.runInNewContext(text, { self, URL, caches: { open: async () => cache }, fetch: async req => { asked.push(req.url); return { ok: true, from: 'network', clone() { return this; } }; } });
/** What it answers to this address; undefined: it leaves it to the browser. */
const get = (url, mode = 'no-cors', method = 'GET') => { let got; heard.fetch({ request: { url: full(url), mode, method }, respondWith: x => { got = x; } }); return got; };
kept = new Map(FILES.map(f => [full(f), { name: f }]));

for (const f of FILES) { const r = await get(f); ok(r && r.name === f, `${f} comes out of the offline copy`); }
ok(FILES.length > 100 && wide === 0, `every file of the app is found at the first look (${wide} times all ${FILES.length} were gone through)`);
ok((await get('./?from=home', 'navigate')).name === './', 'the start page with something after the question mark is the start page');
ok((await get('js/main.js?v=2')).name === './js/main.js', 'a file with something after the question mark is that file');
ok((await get('somewhere', 'navigate')).name === './index.html', 'an address nobody knows opens the app');
ok(!asked.length, 'nothing of that went to the network');
ok((await get('new.js')).from === 'network' && kept.has(full('new.js')), 'what is not kept is fetched, and kept');
ok(get('try/') === undefined && get('try/page.js') === undefined && get('js/main.js', 'cors', 'POST') === undefined && get('https://elsewhere.test/a.js') === undefined, 'what is none of its business it leaves alone');
console.log(`${n} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
