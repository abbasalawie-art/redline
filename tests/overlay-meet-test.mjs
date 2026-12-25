// The lines of two sheets say where one belongs on the other (app/js/overlay-meet.js), and never say so when they do not know.
//   node tests/overlay-meet-test.mjs [how many pairs of strangers, 40]
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import * as P from './overlay-plans.js';
import { wallsOf, settle, seek } from '../app/js/overlay-meet.js';
import * as S from '../app/js/snap-lines.js';

let bad = 0, n = 0;
const ok = (c, t) => { n++; if (!c) bad++; console.log(`${c ? 'ok   ' : 'FAIL '} ${t}`); };
globalThis.DOMMatrix ??= class { constructor(m) { [this.a, this.b, this.c, this.d, this.e, this.f] = m || [1, 0, 0, 1, 0, 0]; } };
globalThis.Path2D ??= class {}; globalThis.ImageData ??= class {};
const warn = console.warn; console.warn = (...a) => { if (!/polyfill|Cannot|canvas/i.test(String(a[0]))) warn(...a); };
const pdfjs = await import('../app/vendor/pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../app/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

/** The walls of a PDF, read as the app reads them. */
async function walls(bytes, each) {
  const task = pdfjs.getDocument({ data: bytes, verbosity: 0 }), page = await (await task.promise).getPage(1), vp = page.getViewport({ scale: 1 });
  const ix = await S.makeIndex(await S.tidy(await S.readLines({ steps: await page.getOperatorList({ annotationMode: 0 }), OPS: pdfjs.OPS, vp, shows: () => true })));
  await task.destroy();
  return wallsOf(ix, vp.width, vp.height, each ? { each } : {});
}
const about = (m, x, y, { s = 1, turn = 0, dx = 0, dy = 0 }) => { const c = Math.cos(turn) * s, q = Math.sin(turn) * s, k = [c, q, -q, c, x - c * x + q * y + dx, y - q * x - c * y + dy]; return [...[0, 2].flatMap(i => [k[0] * m[i] + k[2] * m[i + 1], k[1] * m[i] + k[3] * m[i + 1]]), k[0] * m[4] + k[2] * m[5] + k[4], k[1] * m[4] + k[3] * m[5] + k[5]]; };

const b = P.plan(11), main = await walls(await P.sheet(L, b)), r = P.dice(5);
for (const [name, { m, size }] of Object.entries(P.CASES)) {
  const over = await walls(await P.sheet(L, b, { as: 'arch', m, size }), 30), t = P.back(m), [p, q] = P.corners(b);
  // Laid by one or by two taps, each up to `near` points out: a tap 5 pixels off on an A1 sheet that fills the screen.
  let met = 0, worst = 0, wrong = 0;
  for (let i = 0; i < 24; i++) {
    const near = [2, 6, 12][i % 3], two = i % 2, off = () => (r() - 0.5) * 2 * near, L2 = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const from = two ? about(t, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { s: 1 + off() / L2, turn: off() / L2, dx: off(), dy: off() }) : about(t, ...p, { dx: off(), dy: off(), s: name === 'shrunk' ? 0.97 : 1, turn: name === 'askew' ? 1.5 * Math.PI / 180 : 0 });
    const f = await settle(over, main, from, { at: two ? { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 } : { x: p[0], y: p[1] }, near: 22, grow: two ? 0.012 : 0.035, spin: two ? 0.012 : 0.035 }), d = P.out(f.m, t, size);
    if (f.met) { met++; worst = Math.max(worst, d); if (d > 0.5) wrong++; }
  }
  ok(met === 24 && !wrong, `${name}: placed roughly 24 times, ${met} times the lines say where it belongs, the corners at most ${worst.toFixed(3)} mm out`);
  const f = await seek(over, main, {}), d = f && P.out(f.m, t, size);
  ok(name === 'askew' ? !f || !f.met || d < 0.5 : f && f.met && d < 0.5, `${name}: with nothing to start from ${f && f.met ? `found, ${d.toFixed(3)} mm out` : 'not claimed (only quarter turns are looked for)'}`);
}
{
  const m = P.CASES.shrunk.m, one = P.plan(4, { kind: 'single', w: 44, h: 30 }), A = await walls(await P.sheet(L, one, { as: 'bare' })), B = await walls(await P.sheet(L, one, { as: 'bare', m })), f = await seek(B, A, {});
  ok(f && f.met && P.out(f.m, P.back(m), P.A1) < 0.5, `a plan of single lines without a word, printed at 97 %: ${f && f.met ? 'found' : 'not found'}`);
  const next = await walls(await P.sheet(L, P.revised(b), { as: 'arch', m: P.CASES.same.m }), 30), g = await settle(next, main, about(P.back(P.CASES.same.m), 900, 700, { dx: 6, dy: -5 }), { at: { x: 900, y: 700 }, near: 14, grow: 0.01, spin: 0.01 });
  ok(g.met && P.out(g.m, P.back(P.CASES.same.m), P.A1) < 0.5, 'the next issue, every fifth wall elsewhere: it still says where');
}

// Sheets that have nothing to do with each other. None may claim a fit, however they are laid.
const N = Number(process.argv[2]) || 40, kinds = ['double', 'single', 'grid'], of = (seed, kind) => { const q = P.dice(seed), s = q() < 0.3 ? 0.5 : 1; return { ...P.plan(seed, { kind, w: (34 + q() * 20) / s, h: (22 + q() * 14) / s }), s, dx: q() * 160 - 80, dy: q() * 160 - 80 }; };
const bare = o => { const a = P.segments(o, [o.s, 0, 0, o.s, o.dx, o.dy]); return { n: a.length / 4, a, w: P.A1[0], h: P.A1[1] }; };
let claims = 0, laid = 0, high = 0, spared = 0;
for (let i = 0; i < N; i++) {
  const A = bare(of(3000 + i * 2, kinds[i % 3])), B = bare(of(3001 + i * 2, kinds[(i / 3 | 0) % 3])), f = await seek(B, A, {}), q = P.dice(i);
  if (f && f.met) claims++;
  for (let j = 0; j < 3; j++) { const s = [1, 1, 0.5, 2, 0.97][Math.floor(q() * 5)], g = await settle(B, A, [s, 0, 0, s, (q() - 0.5) * 600 + (1 - s) * 900, (q() - 0.5) * 400 + (1 - s) * 600], { at: { x: 500 + q() * 900, y: 300 + q() * 700 }, near: 22, grow: 0.035, spin: 0.035 }); if (g.met) laid++; if (g.fits) spared++; high = Math.max(high, g.lead || 0); }
}
ok(!claims, `${N} pairs of strangers: ${claims} of them claim to fit`); ok(!laid, `and laid by hand ${3 * N} times: ${laid}`); ok(spared <= N / 20, `and of so many ${spared} are not told that the lines do not meet`);
{
  // Rows of a schedule, a few rooms: laid exactly nobody can tell for certain that it is right, so it is not claimed. Nor is it said that the lines do not meet, for they do. Beside its place it is.
  const COLS = [100, 180, 420, 520, 640, 900, 1000], table = n => [...Array.from({ length: n + 1 }, (_, i) => [100, 120 + i * 24, 1000, 120 + i * 24]), ...COLS.map(x => [x, 120, x, 120 + n * 24])], rooms = [[300, 250, 1000, 250], [300, 730, 1000, 730], [300, 250, 300, 730], [1000, 250, 1000, 730], [455, 250, 455, 520], [640, 250, 640, 610], [810, 250, 810, 470], [300, 400, 610, 400], [300, 560, 540, 560]];
  const of = (list, m = [1, 0, 0, 1, 0, 0]) => ({ n: list.length, a: Float64Array.from(list.flatMap(([a, b, c, d]) => [...P.go(m, a, b), ...P.go(m, c, d)])), w: 1684, h: 1191 }), half = [0.5, 0, 0, 0.5, 60, 40], t = P.back(half), say = [];
  for (const [name, a, b] of [['six rows', 6, 6], ['twelve and thirteen', 12, 13], ['thirty', 30, 30], ['rooms']]) for (const [off, want] of [[0, null], [4, false]]) {
    const A = of(name === 'rooms' ? rooms : table(a)), B = of(name === 'rooms' ? rooms : table(b), half), g = await settle(B, A, [t[0], 0, 0, t[3], t[4] + off, t[5] - off], { at: { x: 550, y: 260 }, near: 12, grow: 0.012, spin: 0.012 });
    if (off ? g.fits || g.met : g.met !== want || !g.fits) say.push(`${name}, ${off} beside: ${g.met} ${g.fits}`);
  }
  ok(!say.length, `a schedule and a few rooms, laid exactly: not certain, and nothing is said against it (${say.join('; ')})`);
}
{
  // Equal bays, laid a whole bay to the side or down: where another place is clearly better it is said that the lines do not meet; a right one is never told so.
  let wrong = 0, told = 0, denied = 0, claimed = 0;
  for (let i = 0; i < 30; i++) {
    const q = P.dice(i + 9), g = P.plan(500 + i, { kind: 'grid', w: 20 + q() * 34, h: 14 + q() * 24, part: 0.1 + q() * 0.3 }), of = b => { const a = P.segments(b); return { n: a.length / 4, a, w: P.A1[0], h: P.A1[1] }; }, A = of(g), B = of(i % 2 ? P.revised(g) : g), bay = v => (v[1] - v[0]) * P.METRE;
    for (const [dx, dy] of [[0.1, -0.1], [bay(g.xs), 0], [0, bay(g.ys)], [2 * bay(g.xs), 0]]) { const f = await settle(B, A, [1, 0, 0, 1, dx, dy], { at: { x: 190 + 0.4 * g.xs.at(-1) * P.METRE, y: 170 + 0.4 * g.ys.at(-1) * P.METRE }, near: 6, grow: 0.004, spin: 0.004 }); if (dx < 1 && dy < 1) { if (f.met === false) denied++; } else { wrong++; if (f.met) claimed++; if (f.met === false) told++; } }
  }
  ok(!claimed && !denied && told >= wrong * 0.6, `equal bays, laid a bay or two off ${wrong} times: ${told} times the lines do not meet, ${claimed} times they do; laid right 30 times, ${denied} times it is denied`);
}
{
  // Two jobs of one office: the frame and the title block are the same to the hair.
  let same = 0; for (let i = 0; i < 6; i++) { const A = await walls(await P.sheet(L, P.plan(200 + i))), B = await walls(await P.sheet(L, P.plan(300 + i), { as: 'arch' })), f = await seek(B, A, {}), g = await settle(B, A, [1, 0, 0, 1, 0, 0], { near: 6, grow: 0.004, spin: 0.004 }); if ((f && f.met) || g.met) same++; }
  ok(!same, `two jobs in the same frame, 6 times: ${same} claim to fit`);
}
{
  let stopped = null; try { await seek(main, main, { rest: S.rests(1, () => true) }); } catch (e) { stopped = e; }
  ok(stopped === S.STOPPED, 'told to stop, it stops');
}
console.log(bad ? `${bad} of ${n} FAILED` : `${n} checks, all good`);
process.exit(bad ? 1 : 0);
