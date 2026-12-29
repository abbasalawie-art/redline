// Every Node test there is: each tests/*-test.mjs, four at a time, and at the end one by one those that start a browser or are measured by the clock.
//   node tests/run-node.mjs [part of a name …]       only the tests with that in their name
// One line for each, with what it said last if it failed; what all of it said is in tests/out/node/. Exit code 1 if one failed.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, 'out', 'node'), wanted = process.argv.slice(2);
/** What some of them are run with, once for each line. All others need nothing. */
const WITH = {
  export: [['tests/test-2page.pdf', 'tests/out/node/export.pdf'], ['tests/test-2page.pdf', 'tests/out/node/export-flat.pdf', '--flatten']],
  secured: [['tests/test-a1-secured.pdf', 'tests/out/node/secured.pdf']],
  native: [['tests/out/node/native.pdf']],
};
const ALONE = ['dark', 'overlay', 'overlay-keep', 'overlay-meet', 'crash', 'offline-mixed', 'offline-try', 'offline-asks'], LONGEST = 10 * 60 * 1000;
const names = fs.readdirSync(here).filter(f => f.endsWith('-test.mjs')).map(f => f.slice(0, -9)).filter(n => !wanted.length || wanted.some(w => n.includes(w)));
const jobs = list => list.flatMap(n => (WITH[n] || [[]]).map((args, i) => ({ n, args, log: path.join(out, `${n}${i ? `-${i + 1}` : ''}.log`) })));
if (!names.length) { console.log('No test has that in its name'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

let failed = 0, done = 0; const t0 = Date.now();
const run = ({ n, args, log }) => new Promise(res => {
  const t = Date.now(), p = spawn(process.execPath, [path.join('tests', `${n}-test.mjs`), ...args], { cwd: path.dirname(here), windowsHide: true }), said = []; let late = false;
  const over = setTimeout(() => { late = true; p.kill(); }, LONGEST); for (const s of [p.stdout, p.stderr]) s.on('data', b => said.push(b));
  p.on('close', code => {
    clearTimeout(over); const text = Buffer.concat(said).toString('utf8'); fs.writeFileSync(log, text); done++; if (code !== 0) failed++;
    console.log(`${code === 0 ? 'ok  ' : 'FAIL'}  ${[n, ...args.filter(a => a.startsWith('-'))].join(' ')}, ${Math.round((Date.now() - t) / 1000)} s${code === 0 ? '' : `: ${late ? 'not done after ten minutes' : text.trim().split('\n').filter(l => /FAIL|Error/.test(l)).slice(0, 3).join(' | ').slice(0, 300) || `exit code ${code}`}`}`); res();
  });
});
const queue = jobs(names.filter(n => !ALONE.includes(n)));
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await run(queue.shift()); }));
for (const j of jobs(ALONE.filter(n => names.includes(n)))) await run(j);
console.log(`${done} run, ${failed ? `${failed} FAILED` : 'all good'}, ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(failed ? 1 : 0);
