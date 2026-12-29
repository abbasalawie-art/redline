// Count a symbol without the screen: on every made-up sheet (make-symbols.mjs) and for every kind on it nothing that is sure
// may be wrong, and nothing that is there may be passed over without a word. Usage: node tests/alike-test.mjs [E105 …]
import fs from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { readPieces } from '../app/js/strokes.js';
import { Sheet, inLegend, atPoint, inBox, findLike, otherSizes, search, sortHits, tagsOf, linesOf, pairUp, touching } from '../app/js/alike.js';
import { sum, headline, buttons, question, oldLines } from '../app/js/find-count.js';

let bad = 0, n = 0;
const ok = (c, t, more = '') => { n++; if (!c) bad++; console.log(`${c ? 'ok   ' : 'FAIL '} ${t}${c || !more ? '' : `   ${more}`}`); };
globalThis.DOMMatrix ??= class { constructor(m) { [this.a, this.b, this.c, this.d, this.e, this.f] = m || [1, 0, 0, 1, 0, 0]; } };
globalThis.Path2D ??= class {}; globalThis.ImageData ??= class {};
const warn = console.warn; console.warn = (...a) => { if (!/polyfill|Cannot|canvas/i.test(String(a[0]))) warn(...a); };
const pdfjs = await import('../app/vendor/pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../app/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(new URL('./test-symbols.pdf', import.meta.url))), verbosity: 0 }).promise, truth = JSON.parse(fs.readFileSync(new URL('./test-symbols.json', import.meta.url)));
const PAGE = { E101: 1, E102: 2, E104: 4, E105: 5, E106: 6, E107: 7, E108: 8, E109: 9 }, only = process.argv.slice(2), wanted = name => !only.length || only.includes(name);
const sheets = {};
async function read(name) {
  if (sheets[name]) return sheets[name];
  const page = await doc.getPage(PAGE[name]), vp = page.getViewport({ scale: 1 }), oc = await doc.getOptionalContentConfig();
  const P = await readPieces({ steps: await page.getOperatorList({ annotationMode: 0 }), OPS: pdfjs.OPS, vp, shows: w => oc.isVisible(w), slice: 0 });
  return sheets[name] = { name, S: new Sheet(P), tags: tagsOf(P), lines: linesOf(P) };
}
/** Tapped here: all that is found, in the lines of the panel, with an answer for each question. */
function pick(s, at, by = 'tap') {
  const ids = by === 'tap' ? atPoint(s.S, at[0], at[1], 5) : inBox(s.S, at, 0.6);
  return !ids.length ? null : all(s, findLike(s.S, ids, { tags: s.tags, lines: s.lines }));
}
function all(s, f, sym = f.sym) {
  otherSizes(s.S, sym, f, { lines: s.lines }); f.ask(null);
  const r = { f, own: sym.tag, answers: new Map() };
  r.go = () => { f.ask(r.answers); r.lines = sortHits([f], r.own, { names: f.names }); r.sum = sum({ ...f, answers: r.answers }); return r; };
  r.say = (item, what) => { r.answers.set(item.it, what); return r; };
  r.open = () => r.lines.filter(l => l.state === 'ask').flatMap(l => l.items.filter(i => r.answers.get(i.it) === undefined).map(i => ({ ...i, kind: l.kind })));
  r.yes = () => { for (let k = 0; k < 5 && r.open().length; k++) { for (const i of r.open()) r.say(i, true); r.go(); } return r; };
  return r.go();
}
const line = r => r.lines.map(l => `${l.state} ${l.key} ${l.items.length}`).join(', ');
// Where a symbol stands is the middle of all its strokes; the truth has the point it was drawn from.
const near = (list, [x, y], d = 7) => list.find(i => Math.hypot(i.x - x, i.y - y) < d);
/** Every sure one stands on one of its own kind. */
const wrong = (r, places) => r.lines.filter(l => l.state === 'sure').flatMap(l => l.items).filter(i => !places.some(p => Math.hypot(p[0] - i.x, p[1] - i.y) < 7));
const inTwo = r => { const seen = new Set(); return r.lines.flatMap(l => l.items).some(i => { const again = seen.has(i.it); seen.add(i.it); return again; }); };

// ---- what a word is ----
{
  const word = t => { const P = { n: 1, kind: [5], at: [0, 0, 10, 0, 5, 0, 10, 6], words: [t], word: [0], style: [0], styles: [{ color: '#000000', layer: '' }], box: () => [0, 0, 10, 6] }; return tagsOf(P)[0]?.text || ''; };
  for (const [t, want] of [['D1.2', 'D1.2'], ['D1', 'D1'], ['D1 2.4', 'D1'], ['2.4', ''], ['2700', ''], ['900AFFL', ''], ['12.5 sq m', ''], ['WL-2A', 'WL-2A'], ['.75', ''], ['GPO', 'GPO']]) ok(word(t) === want, `"${t}" is ${want ? `the code ${want}` : 'no code'}`, `it said "${word(t)}"`);
}

// ---- what is a legend ----
{
  const at = (x, y, w, text, h = 7) => ({ text, box: [x, y - h / 2, x + w, y + h / 2], h }), P = list => ({ n: list.length, kind: list.map(() => 5), at: list.flatMap(t => [0, 0, 0, 0, (t.box[0] + t.box[2]) / 2, (t.box[1] + t.box[3]) / 2, t.box[2] - t.box[0], t.h]), words: list.map(t => t.text), word: list.map((_, i) => i), style: list.map(() => 0), styles: [{ color: '#000000', layer: '' }], box: i => list[i].box });
  const is = (list, y = 100) => inLegend([96.4, y - 3.6, 103.6, y + 3.6], 3.6, linesOf(P(list)));
  const row = (y, text, code) => [...(code ? [at(110, y, 12, code)] : []), at(code ? 145 : 120, y, 90, text)];
  for (const [what, list, want] of [
    ['three rows with a word each', [...row(100, 'RECESSED DOWNLIGHT'), ...row(120, 'EXIT SIGN, WALL'), ...row(140, 'ONE GANG SWITCH')], 2],
    ['the same with the code between', [...row(100, 'RECESSED DOWNLIGHT', 'D1'), ...row(120, 'RECESSED DOWNLIGHT', 'D2'), ...row(140, 'WALL LIGHT', 'W1')], 2],
    ['two rows under LEGEND', [at(96, 75, 50, 'LEGEND', 12), ...row(100, 'RECESSED DOWNLIGHT', 'D1'), ...row(120, 'WALL LIGHT', 'W1')], 2],
    ['one row under LIGHTING LEGEND:', [at(96, 75, 90, 'LIGHTING LEGEND:', 12), ...row(100, 'RECESSED DOWNLIGHT', 'D1')], 2],
    ['two rows and no heading', [...row(100, 'RECESSED DOWNLIGHT', 'D1'), ...row(120, 'WALL LIGHT', 'W1')], 1],
    ['a note of three lines beside a light', [...row(100, 'PROVIDE A SWITCHED'), ...row(110, 'OUTLET IN CEILING'), ...row(120, 'FOR THIS LIGHT')], 1],
    ['the same code three times, as in rooms one below the other', [...row(100, 'MEETING ROOM 1', 'D1'), ...row(120, 'MEETING ROOM 2', 'D1'), ...row(140, 'MEETING ROOM 3', 'D1')], 1],
    ['a legend that has EX1 twice, with and without an arrow', [...row(100, 'RECESSED DOWNLIGHT', 'D1'), ...row(120, 'WALL LIGHT', 'W1'), ...row(140, 'EXIT SIGN, WALL', 'EX1'), ...row(160, 'EXIT SIGN WITH ARROW', 'EX1')], 2],
    ['a light beside a table, whose numbers stand in a column of their own', [at(110, 100, 12, 'D1'), ...[['12', 'CAR PARKING SPACES'], ['31', 'STORE ROOMS, LEVEL 1'], ['6', 'VISITOR PARKING'], ['1', 'CAR WASH BAY']].flatMap(([n, t], i) => [at(170, 100 + i * 14, 10, n, 9), at(190, 100 + i * 14, 110, t, 9)])], 1],
    ['the name of a room', row(100, 'MEETING ROOM 1', 'D1'), 0],
    ['the name of a room in two lines', [...row(100, 'MEETING ROOM 1', 'D1'), ...row(112, 'AND KITCHENETTE')], 0],
    ['the same with a light before each line', [...row(100, 'MEETING ROOM 1', 'D1'), ...row(112, 'AND KITCHENETTE', 'D1')], 0],
    ['a line that is drawn twice', [...row(100, 'MEETING ROOM 1', 'D1'), ...row(100, 'MEETING ROOM 1')], 0],
    ['two close rows, but with codes in a column', [...row(100, 'RECESSED DOWNLIGHT', 'D1'), ...row(112, 'WALL LIGHT', 'W1')], 1],
    ['four of them', [...row(100, 'RECESSED DOWNLIGHT', 'D1'), ...row(112, 'WALL LIGHT', 'W1'), ...row(124, 'WALL LIGHT', 'W2'), ...row(136, 'EXIT SIGN, WALL', 'EX1')], 2],
    ['a room and its area', [...row(100, 'MEETING ROOM 1'), ...row(110, 'AREA 24 M2 NFA')], 0],
    ['REFER TO LEGEND above a room', [at(96, 75, 90, 'REFER TO LEGEND', 7), ...row(100, 'MEETING ROOM 1', 'D1')], 0],
    ['LEGEND, but on the other side of the sheet', [at(700, 75, 50, 'LEGEND', 12), ...row(100, 'MEETING ROOM 1', 'D1')], 0],
  ]) ok(is(list) === want, `${what}: ${['no legend', 'perhaps a legend, so it is asked', 'a legend'][want]}`, `it said ${is(list)}`);
}

// ---- the easy sheets: every kind ----
const CODE = { D1: 'D1', D2: 'D2', EM1: 'EM1', EX1: 'EX1', '1G': '1G', '2G': '2G', single: '', double: '' };
for (const name of ['E101', 'E102'].filter(wanted)) {
  const s = await read(name), T = truth[name];
  for (const [kind, code] of Object.entries(CODE)) {
    if (!T[kind]) continue;
    const places = T[kind], at = places[0], r = pick(s, kind === 'EX1' ? [at[0] - 9, at[1]] : [at[0] + (/D\d|EM/.test(kind) ? (kind === 'EM1' ? 5 : 3.6) : kind.endsWith('G') ? 1.9 : 0), at[1]]);
    ok(!!r && r.own === code, `${name} ${kind}: its code is "${code}"`, r && r.own);
    if (!r) continue;
    ok(!wrong(r, places).length, `${name} ${kind}: ${r.sum.counted} sure, and all of them are right`, line(r));
    ok(places.every(p => near(r.lines.filter(l => l.state !== 'other').flatMap(l => l.items), p)), `${name} ${kind}: none of the ${places.length} is passed over`, line(r));
    ok(!inTwo(r), `${name} ${kind}: no place is asked about twice`);
  }
}
if (wanted('E101')) {
  const s = await read('E101'), r = pick(s, [truth.E101.D1[8][0] + 3.6, truth.E101.D1[8][1]]);
  ok(r.sum.counted === 24 && r.sum.toCheck === 3 && r.sum.written === 27 && r.sum.state === 'check' && !r.sum.over, 'E101 D1: 24 counted, 3 to check, 27 times written', JSON.stringify(r.sum));
  ok(r.lines.some(l => l.kind === 'size' && l.times === 2 && l.items.length === 2) && r.lines.some(l => l.kind === 'loose' && l.items.length === 1), 'E101 D1: the two in the enlarged view and the code nobody drew a light for', line(r));
  ok(r.lines.some(l => l.key === 'tag D2' && l.state === 'other' && l.items.length === 9), 'E101 D1: the 9 D2 are told, and not counted', line(r));
  r.yes(); ok(r.sum.counted === 27 && r.sum.state === 'agree' && !r.sum.over, 'E101 D1, all yes: 27, as often as it is written', JSON.stringify(r.sum));
  const o = pick(s, [truth.E101.single[0][0], truth.E101.single[0][1]]); ok(o.sum.state === 'noCode' && o.sum.counted === 16 && !o.sum.written, 'E101 outlets: 16, and there is no code beside them', JSON.stringify(o.sum));
  // Another sheet, with the symbol of this one
  const b = await read('E102'), q = all(b, search(b.S, r.f.sym, { tags: b.tags, lines: b.lines }), r.f.sym); ok(q.sum.counted === 15 && q.sum.state === 'agree', 'E102 with the D1 of E101: 15', line(q));
}
// ---- two types drawn alike ----
if (wanted('E104')) {
  const s = await read('E104');
  for (const [kind, want] of [['D1.1', 12], ['D1.2', 9]]) {
    const at = truth.E104[kind][1], r = pick(s, [at[0] + 3.6, at[1]]), other = kind === 'D1.1' ? 'D1.2' : 'D1.1';
    ok(r.own === kind && r.sum.counted === want && !r.sum.toCheck && r.sum.written === want && r.sum.state === 'agree' && !wrong(r, truth.E104[kind]).length, `E104 ${kind}: ${want} counted, nothing to check`, `${r.own} ${line(r)} ${JSON.stringify(r.sum)}`);
    ok(r.lines.some(l => l.key === `tag ${other}` && l.items.length === 21 - want) && !r.lines.some(l => l.kind === 'untag'), `E104 ${kind}: the ${21 - want} others are "marked ${other}", not "without ${kind}"`, line(r));
    const more = kind === 'D1.1' ? 3 : 2;
    ok(r.f.elsewhere === more && headline(r.sum, { own: kind, elsewhere: r.f.elsewhere }).says === `${kind} is written ${want} times. (${more} more in the legend and in notes)`, `E104 ${kind}: the ${more} in the legend, the schedule and a note are no lights, and are told`, `${r.f.elsewhere} ${JSON.stringify(headline(r.sum, { own: kind, elsewhere: r.f.elsewhere }))}`);
    ok(r.lines.filter(l => l.items.some(p => p.x > 1280)).every(l => l.key === 'legend' && l.state === 'other' && l.items.length === 2), `E104 ${kind}: the two drawn in the legend are "In the legend", though it has only two rows`, line(r));
    const by = pick(s, [1303.6, kind === 'D1.1' ? 160 : 186]); ok(by && by.own === kind && by.sum.counted === want && !by.sum.toCheck, `E104 ${kind}: picked in the legend it is the same`, by && `${by.own} ${line(by)}`);
  }
}
// ---- codes a little away ----
if (wanted('E105')) {
  const s = await read('E105'), T = truth.E105; let same0 = true, first = '';
  T.D1.forEach((at, k) => {
    const r = pick(s, [at[0] + 3.6, at[1]]), now = `${r.own} ${JSON.stringify(r.sum)}`; first ||= now; if (now !== first) { same0 = false; console.log(`      tapped ${k}: ${now}`); }
    if (k) return;
    const sure = r.lines.filter(l => l.state === 'sure').flatMap(l => l.items), ask = r.open(), T2 = T.D2;
    ok(r.own === 'D1' && !wrong(r, T.D1).length, `E105 D1: ${sure.length} sure, and all of them are right`, line(r));
    ok(sure.length + ask.length === 40 && r.sum.written === 40, 'E105 D1: sure and asked about together 40, as often as it is written', `${line(r)} ${JSON.stringify(r.sum)}`);
    ok(!inTwo(r), 'E105 D1: no place is in two questions');
    const out = r.lines.filter(l => l.state === 'other').flatMap(l => l.items); ok(!T.D1.some(p => near(out, p)), 'E105 D1: none of them is under "not counted"', line(r));
    ok(T2.every(p => near(out, p) || near(ask, p)) && !T2.some(p => near(sure, p)), 'E105 D1: no D2 is counted', line(r));
    r.yes(); ok(r.sum.counted === 40 && !r.sum.over && r.sum.state === 'agree', 'E105 D1, all yes: 40 and not more', JSON.stringify(r.sum));
    console.log(`      sure ${sure.length}, asked ${ask.length}: ${[...new Set(r.f.pairs.map(p => p.why))].join(' ')}`);
  });
  ok(same0, `E105 D1: whichever of the 40 is tapped, the sum is the same (${first})`);
  const d = pick(s, [T.D2[0][0] + 3.6, T.D2[0][1]]); ok(d.own === 'D2' && !wrong(d, T.D2).length && d.sum.written === 8 && T.D2.every(p => near(d.lines.filter(l => l.state !== 'other').flatMap(l => l.items), p)), 'E105 D2: all 8 sure or asked about, nothing sure is wrong', line(d));
}
// ---- two that touch ----
if (wanted('E106')) {
  const s = await read('E106'), at = truth.E106.T8;
  for (const [what, r] of [['the left one tapped', pick(s, [at[0][0] - 3, at[0][1] + 3])], ['the right one tapped', pick(s, [at[1][0] + 4.5, at[1][1]])], ['a box round the two', pick(s, [at[0][0] - 6, at[0][1] - 6, at[1][0] + 6, at[1][1] + 6], 'box')]]) {
    const q = r.lines.find(l => l.kind === 'touch');
    ok(r.own === 'T8' && !!q && q.state === 'ask' && q.items.length === 10 && q.items.every(i => i.n === 2) && r.sum.counted === 0 && r.sum.toCheck === 10, `E106, ${what}: 10 questions "one or two?" and nothing counted yet`, `${r.own} ${line(r)} ${JSON.stringify(r.sum)}`);
    if (!q) continue;
    for (const i of q.items) r.say(i, 1); r.go(); ok(r.sum.counted === 10 && r.sum.state === 'agree' && !r.sum.over, `E106, ${what}: one each is 10`, JSON.stringify(r.sum));
    for (const i of q.items) r.say(i, 2); r.go(); ok(r.sum.counted === 20 && r.sum.over, `E106, ${what}: two each is 20, and more than the code is written`, JSON.stringify(r.sum));
  }
}
// ---- too small ----
if (wanted('E107')) { const s = await read('E107'), at = truth.E107.P1[3], r = pick(s, [at[0] - 2, at[1] - 2, at[0] + 2, at[1] + 2], 'box'); ok(r.sum.state === 'tooSmall', `E107: too small to tell from dashes, ${r.f.hits.length} look alike`, JSON.stringify(r.sum)); }
// ---- a badly chosen one ----
if (wanted('E108')) {
  const s = await read('E108'), at = truth.E108['D5 out of the middle'][0], r = pick(s, [at[0] + 3.6, at[1]]), good = truth.E108.D5[0], q = pick(s, [good[0] + 3.6, good[1]]);
  ok(r.own === 'D5' && r.sum.counted === 2 && r.sum.written === 18 && r.sum.state === 'few', 'E108, a badly drawn one tapped: only 2 are like it, but D5 is written 18 times', `${line(r)} ${JSON.stringify(r.sum)}`);
  ok(q.sum.counted === 16 && q.sum.toCheck === 2 && q.sum.written === 18, 'E108, another D5 tapped: 16, and 2 to check', `${line(q)} ${JSON.stringify(q.sum)}`);
}

// ---- nothing hangs together but what the eye puts together ----
if (wanted('E109')) {
  const s = await read('E109'), T = truth.E109, now = new Set();
  let off = 0; for (const [x, y] of T.D1) { const r = pick(s, [x - 2.8, y - 0.5]); now.add(r ? `${r.own} ${r.f.sym.parts.length} ${JSON.stringify(r.sum)}` : 'nothing'); off += r ? wrong(r, T.D1).length : 1; }
  ok(!off, 'E109 D1: nothing sure is wrong, whichever is tapped', String(off));
  ok(now.size === 1 && [...now][0].startsWith('D1 3 {"counted":36,"toCheck":0'), 'E109 D1: 36 counted, whichever of them is tapped, with a cable on it or not', [...now].join('\n        '));
  const f = pick(s, [T.D1[0][0] - 2.8, T.D1[0][1]]), far = f.f.pairs.filter(p => !near([{ x: p.hit.x, y: p.hit.y }], [p.tag.x, p.tag.y], 24)); ok(!far.length, 'E109 D1: each has the code beside it, not the one at the end of a wall', far.map(p => `${p.hit.x},${p.hit.y} ${p.why}`).join(' '));
  const [x, y] = T.D1[5], cable = atPoint(s.S, x, y + 14, 3); ok(cable.line === true, 'E109: a cable with corners is a line, not a symbol', String(cable.length));
  const w = f.f.pairs[0].tag, words = atPoint(s.S, w.x, w.y, 3); ok(words.words === true, 'E109: a tap on the code is a tap on a word');
  const q = pick(s, [T.switch[0][0] - 2.8, T.switch[0][1] - 1]); ok(q.own === '1G' && !wrong(q, T.switch).length && q.sum.written === 2, 'E109, a switch tapped: its code is 1G', `${q.own} ${line(q)}`);
}

// ---- which of the six cases it is ----
{
  const hit = (sure = true) => ({ hit: {}, sure }), many = (k, f) => Array.from({ length: k }, f), S = o => sum(o);
  ok(S({ pairs: many(24, () => hit()) }).state === 'agree', 'nothing to check: they agree');
  const c = S({ pairs: [...many(24, () => hit()), hit(false), hit(false)], codes: [{}] }); ok(c.state === 'check' && c.counted === 24 && c.toCheck === 3 && c.written === 27, 'some to check', JSON.stringify(c));
  const a = S({ pairs: [...many(96, () => hit()), ...many(48, () => hit(false))], codes: many(10, () => ({})) }); ok(a.state === 'apart' && a.matched === 96 && a.toCheck === 58 && a.written === 154, 'far apart: 154 written, 96 with their symbol, 58 to check', JSON.stringify(a));
  ok(S({ pairs: many(20, () => hit()), codes: many(3, () => ({})) }).state === 'check', 'three codes too many are not far apart'); ok(S({ pairs: many(41, () => hit()), codes: many(4, () => ({})) }).state === 'check', 'nor are four of forty-five');
  ok(S({ pairs: many(2, () => hit()), codes: many(16, () => ({})) }).state === 'few', 'two found and 18 written: another one should be tried'); ok(S({ pairs: many(2, () => hit()), codes: many(3, () => ({})) }).state !== 'few', 'two of five is not that');
  ok(S({ alone: many(24, () => ({ state: 'sure' })) }).state === 'noCode', 'no code beside it');
  ok(S({ alone: many(120, () => ({ state: 'ask' })) }).state === 'tooSmall' && S({ alone: many(1001, () => ({ state: 'sure' })) }).state === 'tooSmall', 'none sure and more than 100 in doubt, or more than 1000 alike: too small');
  const alone = many(8, () => ({ state: 'ask' })), o = S({ pairs: many(24, () => hit()), alone, answers: new Map(alone.map(h => [h, true])) }); ok(o.over && o.counted === 32 && o.written === 24, 'yes to eight without a code: more than are written, and that is said', JSON.stringify(o));
  const p = many(154, () => hit(false)), ans = new Map(p.map((q, i) => [q.hit, i > 57])), d = S({ pairs: p, answers: ans }); ok(d.state === 'agree' && d.counted === 96 && !d.toCheck, 'every place answered, 58 times no: that is the number', JSON.stringify(d));
}
// ---- in words, and which button goes on ----
{
  const hit = (sure = true) => ({ hit: {}, sure }), many = (k, f) => Array.from({ length: k }, (_, i) => f(i)), lone = state => ({ state });
  const told = (o, more = {}) => { const s = sum(o), l = headline(s, { own: 'D1', ...more }); return [l.number === null ? '' : `${l.number} counted${l.ask ? `, ${l.ask} to check` : ''}`, l.says, l.warn, buttons(s, { own: 'D1', ...more }).map(b => b.label).join(' / ')].join(' | '); };
  const says = (o, want, more) => { const is = told(o, more); ok(is === want, want, is); };
  says({ pairs: many(24, () => hit()) }, '24 counted | D1 is written 24 times. |  | Count 24');
  says({ pairs: many(24, () => hit()) }, '24 counted | D1 is written 24 times. (4 more in the legend and in notes) |  | Count 24', { elsewhere: 4 });
  says({ pairs: many(1, () => hit()) }, '1 counted | D1 is written once. |  | Count 1');
  says({ pairs: [...many(24, () => hit()), hit(false)], codes: [{}], alone: [lone('ask'), lone('other')] }, '24 counted, 3 to check | D1 is written 26 times. |  | Check 3 / Count 24, leave out 3');
  says({ pairs: many(96, () => hit()), codes: many(58, () => ({})) }, ' | D1 is written 154 times. 96 have their symbol beside them. |  | Check 58 / Count 96, leave out 58');
  const few = { pairs: many(2, () => hit()), codes: many(16, () => ({})) };
  says(few, ' | Only 2 are drawn like the one you picked, but D1 is written 18 times. |  | Start from another D1 / Count 2, leave out 16');
  says(few, ' | Only 2 are drawn like the one you picked, but D1 is written 18 times. |  | Check 16 / Count 2, leave out 16', { tried: true });
  says({ alone: many(24, () => lone('sure')) }, '24 counted | There is no code beside this symbol: types that are drawn alike are counted together. |  | Count 24');
  const alone = many(8, () => lone('ask'));
  says({ pairs: many(154, () => hit()), alone, answers: new Map(alone.map(h => [h, true])) }, '162 counted |  | That makes 162, more than the 154 times D1 is written. Some may be counted twice. | Count 162');
  says({ alone: many(120, () => lone('ask')) }, ' | This symbol is too small to tell apart from dots and dashes. Count it one by one. |  | Count one by one');
  says({ alone: many(120, () => ({ ...lone('ask'), kind: 'tag', tag: 'D1' })) }, '0 counted, 120 to check | There is no code beside this symbol: types that are drawn alike are counted together. |  | Check 120 / Count 0, leave out 120', { own: '' });
  says({ alone: many(240, i => ({ ...lone('ask'), kind: 'tag', tag: `D${i % 7}` })) }, ' | This symbol is too small to tell apart from dots and dashes. Count it one by one. |  | Count one by one', { own: '' });
  says({ alone: [{ ...lone('other'), kind: 'legend' }] }, '0 counted | Here D1 is only in the legend or in notes. |  | Count 0', { elsewhere: 1 });
  const asks = (l, want) => { const is = question(l, 'D1'); ok(is === want, `"${want}"`, is); };
  for (const [l, want] of [[{ kind: 'away' }, 'D1 stands a little away from it.'], [{ kind: 'rival', rival: 'D2' }, 'The same symbol, a D2 is nearer.'], [{ kind: 'untag' }, 'The same symbol, without D1 beside it.'], [{ kind: 'loose' }, 'D1 is written there, but no such symbol is beside it.'],
    [{ kind: 'touch', n: 2 }, 'Two touch here. Count one or two?'], [{ kind: 'touch', n: 3 }, 'Three touch here. Count one or three?'], [{ kind: 'tag', tag: 'D2' }, 'The same symbol, marked D2.'], [{ kind: 'named', tags: ['L-01', 'L-02', 'L-03', 'L-04'] }, 'The same symbol, with words beside it: L-01, L-02, L-03 …'],
    [{ kind: 'more', tag: 'EM1' }, 'With something more in it, marked EM1.'], [{ kind: 'less' }, 'With something missing.'], [{ kind: 'colour' }, 'In another colour.'], [{ kind: 'legend' }, 'In the legend.'], [{ kind: 'size', times: 2 }, 'Twice the size. An enlarged view may show the same ones again.'],
    [{ kind: 'size', times: 0.5, elsewhere: 'E105' }, 'Half the size on E105. A plan at another scale, or an enlarged view of the same ones.'], [{ kind: 'else' }, 'Only a part is alike.'], [{ kind: 'row' }, 'With a line of words beside it, as in a legend.'], [{ kind: 'looks' }, 'Looks alike.'], [{ kind: 'hand' }, 'Added by you.']]) asks(l, want);
  const lines = oldLines({ old: [[0, 24], [1, 15], [2, 5], [3, 5]], now: new Map([[0, 26], [1, 15], [3, 0], [4, 0]]), searched: new Set([0, 1, 3, 4]), nameOf: i => `E10${i + 1}` });
  ok(lines.map(l => l.text).join('; ') === 'E101: 24 becomes 26; E102: 15 becomes 15; E103 has a count of 5 from before. It was not searched and stays as it is.; E104: 5 becomes 0', 'the old count, sheet by sheet', lines.map(l => l.text).join('; '));
  ok(lines.map(l => (l.gone ? 'gone' : l.stays ? 'stays' : '')).join() === ',,stays,gone', 'only the one that would be left with none is to be noticed, and one that was not searched stays');
}
// ---- a set of drawings has to fit into the memory of an iPad ----
{
  setFlagsFromString('--expose_gc'); const tidyUp = runInNewContext('gc');
  const page = await doc.getPage(PAGE.E101), oc = await doc.getOptionalContentConfig();
  const [kept, r] = await (async () => { const P = await readPieces({ steps: await page.getOperatorList({ annotationMode: 0 }), OPS: pdfjs.OPS, vp: page.getViewport({ scale: 1 }), shows: w => oc.isVisible(w), slice: 0 }); return [new WeakRef(P), pick({ S: new Sheet(P), tags: tagsOf(P), lines: linesOf(P) }, [truth.E101.D1[8][0] + 3.6, truth.E101.D1[8][1]])]; })();
  for (let k = 0; k < 5 && kept.deref(); k++) { await new Promise(q => setTimeout(q, 5)); tidyUp(); }
  const at = r.open()[0]; r.say(at, true).go(); ok(!kept.deref() && r.sum.counted === 25, 'what was found can be asked about and answered without the lines of the sheet, and does not hold on to them', kept.deref() ? 'it holds on to them' : JSON.stringify(r.sum));
}
console.log(`${n - bad} of ${n} right`); process.exit(bad ? 1 : 0);
