// What the headings of two drawings side by side say of their names: what tells them apart comes first, whole. Two revisions must never look the same.
// Usage: node tests/split-test.mjs [-v]
import { apart } from '../app/js/split.js';

let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const is = (a, b, A, B, common) => { const [x, y] = apart(a, b), c = [].concat(common ?? '', common ?? '').slice(0, 2).map((v, i) => (Array.isArray(common) ? common[i] : v)); ok(x.own === A && y.own === B && x.common === c[0] && y.common === c[1], `${a} | ${b}\n      ${JSON.stringify([x, y])}`); };

is('2024-117 Ground floor lighting rev C.pdf', '2024-117 Ground floor lighting rev D.pdf', 'rev C', 'rev D', '2024-117 Ground floor lighting');
is('Example job.pdf', 'Example job rev C.pdf', '', 'rev C', 'Example job');
is('2024-117_E201_Lighting_P1.pdf', '2024-117_E201_Lighting_P2.pdf', 'Lighting P1', 'Lighting P2', '2024-117 E201');          // so short a word takes the one before it along
is('2024-117 Ground floor lighting.pdf', '2024-117 Level 1 lighting.pdf', 'Ground floor', 'Level 1', '2024-117 lighting');
is('Architect.pdf', 'Electrical.PDF', 'Architect', 'Electrical', '');
is('Job level 1 lighting.pdf', 'Job level 2 lighting.pdf', 'level 1', 'level 2', 'Job lighting');
is('EXAMPLE JOB rev a.pdf', 'Example job Rev B.pdf', 'rev a', 'Rev B', ['EXAMPLE JOB', 'Example job']);
is('Plan (1).pdf', 'Plan (2).pdf', '(1)', '(2)', 'Plan');
is('A.pdf', 'B.pdf', 'A', 'B', '');
{ const [x, y] = apart('Same.pdf', 'Same.pdf'); ok(!x.own && !y.own && x.common === 'Same' && y.common === 'Same', 'one name twice has nothing of its own: the app says when each was opened'); }
{ const [x, y] = apart('.pdf', 'Plan.pdf'); ok(x.own === '' && x.common === '' && y.own === 'Plan', 'a name that is empty'); }

// Whatever the names are: nothing is lost, nothing is made up, and two that differ are told apart.
const W = ['2024', '117', 'Ground', 'floor', 'Level', '1', '2', 'rev', 'A', 'B', 'E201', 'lighting', 'plan', 'P1'], bits = s => s.replace(/\.pdf$/i, '').split(/[\s_\-.,]+/).filter(Boolean).sort().join(' ');
let seed = 7; const rnd = k => (seed = (seed * 1103515245 + 12345) % 2147483648) % k, lost = [], alike = [];
for (let i = 0; i < 4000; i++) {
  const name = () => `${Array.from({ length: 1 + rnd(7) }, () => W[rnd(W.length)] + [' ', '-', '_', ' - '][rnd(4)]).join('').replace(/[\s_-]+$/, '')}.pdf`, a = name(), b = rnd(3) ? name() : a.replace(/\w+(?=\.pdf$)/, W[rnd(W.length)]), [x, y] = apart(a, b);
  if (bits(`${x.own} ${x.common}`) !== bits(a) || bits(`${y.own} ${y.common}`) !== bits(b)) lost.push([a, b]);
  if (bits(a) !== bits(b) && x.own === y.own) alike.push([a, b]);
}
ok(!lost.length, `every word of a name is in its heading once (${JSON.stringify(lost.slice(0, 2))})`);
ok(!alike.length, `two names that differ never have the same difference (${JSON.stringify(alike.slice(0, 2))})`);
const t = performance.now(), long = k => `${Array.from({ length: 300 }, (_, i) => `w${i * k}`).join(' ')}.pdf`; apart(long(1), long(3)); ok(performance.now() - t < 200, 'very long names take no time');

console.log(bad ? `${bad} FAILED of ${n}` : `all ${n} good`);
process.exit(bad ? 1 : 0);
