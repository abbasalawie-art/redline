// Count a symbol, on sheets that are drawn in odd ways: a viewport with a slanting edge, a patch over old lights, a plan plotted twice,
// dashed lights that are there already, circuits beside the code, a legend of single words. Each sheet is made here, with a few dozen
// symbols whose places are known, and the number of the panel is held against them. Usage: node tests/alike-odd-test.mjs [part of a name …]
import { PDFDocument, StandardFonts, PDFName } from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { readPieces } from '../app/js/strokes.js';
import { Sheet, atPoint, findLike, otherSizes, search, sortHits, tagsOf, linesOf } from '../app/js/alike.js';
import { sum, headline, question } from '../app/js/find-count.js';

let bad = 0, n = 0;
const ok = (c, t, more = '') => { n++; if (!c) bad++; console.log(`${c ? 'ok   ' : 'FAIL '} ${t}${c || !more ? '' : `   ${more}`}`); };
globalThis.DOMMatrix ??= class { constructor(m) { [this.a, this.b, this.c, this.d, this.e, this.f] = m || [1, 0, 0, 1, 0, 0]; } };
globalThis.Path2D ??= class {}; globalThis.ImageData ??= class {};
const warn = console.warn; console.warn = (...a) => { if (!/polyfill|Cannot|canvas/i.test(String(a[0]))) warn(...a); };
const pdfjs = await import('../app/vendor/pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../app/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

// ---- a sheet, drawn as AutoCAD plots it: ends rounded to 1/600 inch, y downwards here ----
const H = 1191, W = 1684, r6 = v => String(Math.round(v * 8.3333) / 8.3333).slice(0, 9), hex = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const random = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
class Plan {
  out = ['1 J 1 j']; at = [];
  raw(s) { this.out.push(s); return this; }
  path(pts) { return pts.map(([x, y], i) => `${r6(x)} ${r6(H - y)} ${i ? 'l' : 'm'}`).join(' '); }
  line(pts, { c = '#1d6fb8', w = 0.7, dash = '' } = {}) { return this.raw(`${hex(c)} RG ${w} w [${dash}] 0 d ${this.path(pts)} S`); }
  ring(x, y, r = 3.6, o = {}) {
    const k = 0.5523 * r, p = [[r, 0], [r, k], [k, r], [0, r], [-k, r], [-r, k], [-r, 0], [-r, -k], [-k, -r], [0, -r], [k, -r], [r, -k], [r, 0]].map(([u, v]) => `${r6(x + u)} ${r6(H - y - v)}`), { c = '#1d6fb8', w = 0.7, dash = '' } = o;
    return this.raw(`${hex(c)} RG ${w} w [${dash}] 0 d ${p[0]} m ${[1, 4, 7, 10].map(i => `${p.slice(i, i + 3).join(' ')} c`).join(' ')} h S`);
  }
  box(x, y, w, h, o) { return this.line([[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h], [x - w, y - h]], o); }
  fill(pts, c, how = 'f') { return this.raw(`${hex(c)} rg ${pts[0][0].length ? pts.map(p => `${this.path(p)} h`).join(' ') : `${this.path(pts)} h`} ${how}`); }
  word(x, y, s, { size = 6.5, c = '#000000' } = {}) { return this.raw(`BT /F1 ${size} Tf ${hex(c)} rg 1 0 0 1 ${r6(x)} ${r6(H - y)} Tm (${s.replace(/[()\\]/g, m => '\\' + m)}) Tj ET`); }
  /** a downlight with its code; it is one of those that count unless `not` */
  light(x, y, code = 'D1', { not = false, ...o } = {}) { this.ring(x, y, 3.6, o); if (code) this.word(x + 5, y + 9, code); if (!not) this.at.push([x, y]); return this; }
}
const each = (count, f, { x0 = 140, y0 = 140, dx = 62, dy = 74, cols = 8 } = {}) => { for (let i = 0; i < count; i++) f(x0 + (i % cols) * dx, y0 + Math.floor(i / cols) * dy, i); };
async function read(p) {
  const doc = await PDFDocument.create({ updateMetadata: false }), cx = doc.context, page = doc.addPage([W, H]), font = await doc.embedFont(StandardFonts.Helvetica);
  page.node.set(PDFName.of('Resources'), cx.obj({ Font: { F1: font.ref }, ExtGState: { Half: { ca: 0.4 }, Full: { ca: 1 } } }));
  page.node.set(PDFName.of('Contents'), cx.register(cx.flateStream(p.out.join('\n'))));
  const got = await pdfjs.getDocument({ data: new Uint8Array(await doc.save()), verbosity: 0 }).promise, sheet = await got.getPage(1), P = await readPieces({ steps: await sheet.getOperatorList({ annotationMode: 0 }), OPS: pdfjs.OPS, vp: sheet.getViewport({ scale: 1 }), slice: 0 });
  await got.loadingTask.destroy();
  return { S: new Sheet(P), tags: tagsOf(P), lines: linesOf(P) };
}
/**
 * One sheet: tapped at `tap`, everything sure must stand on a light that counts, one on each. `asked`: how many places are a question. `line`: such a line
 * must be there, with so many places, under these words. `own`: the name. `all`: what "Yes to all" comes to. `not`: how many may stand under "Not counted".
 */
async function sheet(name, draw, { tap = p => [p.at[3][0] + 3.6, p.at[3][1]], own = 'D1', asked = 0, sure = null, line = null, words = '', all = null, says = '', not = null } = {}) {
  if (process.argv.length > 2 && !process.argv.slice(2).some(t => name.includes(t))) return;
  const p = new Plan(); draw(p);
  const s = await read(p), ids = atPoint(s.S, ...tap(p), 3), f = ids.length && !ids.line && findLike(s.S, ids, { tags: s.tags, lines: s.lines });
  if (!f) return ok(false, name, 'nothing was picked');
  otherSizes(s.S, f.sym, f, { lines: s.lines }); f.ask(null);
  const answers = new Map(), look = () => { f.ask(answers); const lines = sortHits([f], f.sym.tag, { names: f.names }); return { lines, sum: sum({ ...f, answers }) }; }, of = (r, state) => r.lines.filter(l => l.state === state).flatMap(l => l.items);
  let r = look(); const first = r, yes = of(r, 'sure'), free = [...p.at], wrong = yes.filter(i => { const k = free.findIndex(a => Math.hypot(a[0] - i.x, a[1] - i.y) < 7); if (k >= 0) free.splice(k, 1); return k < 0; });
  const told = `${headline(r.sum, { own: f.sym.tag, elsewhere: f.elsewhere }).says} [${r.lines.map(l => `${l.state} ${l.key} ${l.items.length}`).join(', ')}]`;
  ok(!wrong.length && yes.length === (sure ?? p.at.length - asked), `${name}: ${yes.length} counted`, `${wrong.length} of them wrong, ${free.length} not among them. ${told}`);
  ok(f.sym.tag === own && of(r, 'ask').length === asked && (not === null || of(r, 'other').length === not), `  marked ${own || 'nothing'}, ${asked} asked`, `${f.sym.tag}: ${told}`);
  if (line) { const l = r.lines.find(q => q.key === line[0]); ok(l && l.items.length === line[1] && (!words || question({ ...l, tags: l.items.map(i => i.it.tag) }, own) === words), `  ${line[1]} under “${words || line[0]}”`, `${l && question({ ...l, tags: l.items.map(i => i.it.tag) }, own)} ${told}`); }
  if (says) ok(told.startsWith(says), `  “${says}”`, told);
  if (all !== null) { for (let k = 0; k < 5 && r.sum.toCheck; k++) { for (const l of r.lines) if (l.state === 'ask') for (const i of l.items) if (!answers.has(i.it)) answers.set(i.it, true); r = look(); } ok(r.sum.counted === all, `  all yes comes to ${all}`, `it came to ${r.sum.counted}`); }
  return first;
}

// ---- what is not to be seen is not counted ----
const Y = v => H - v;
await sheet('a viewport with a slanting edge', p => { p.raw(`q 100 ${Y(100)} m 620 ${Y(100)} l 100 ${Y(420)} l h W n`); each(32, (x, y) => p.light(x, y, 'D1', { not: (x - 100) / 520 + (y - 100) / 320 > 1 })); p.raw('Q'); }, { tap: p => [p.at[2][0] + 3.6, p.at[2][1]] });
await sheet('a viewport like an L, and lights beside it that belong to the sheet', p => {
  p.raw(`q 100 ${Y(100)} m 620 ${Y(100)} l 620 ${Y(180)} l 300 ${Y(180)} l 300 ${Y(420)} l 100 ${Y(420)} l h W n`); each(32, (x, y) => p.light(x, y, 'D1', { not: y > 180 && x > 300 })); p.raw('Q');
  each(6, (x, y) => p.light(x, y), { x0: 800 });
});
await sheet('two viewports, one in the other', p => { p.raw(`q 100 ${Y(100)} 520 -320 re W n 100 ${Y(100)} m 620 ${Y(100)} l 100 ${Y(420)} l h W* n`); each(32, (x, y) => p.light(x, y, 'D1', { not: (x - 100) / 520 + (y - 100) / 320 > 1 })); p.raw('Q'); }, { tap: p => [p.at[2][0] + 3.6, p.at[2][1]] });
await sheet('a white patch over six of them', p => { each(24, (x, y, i) => p.light(x, y, 'D1', { not: i > 17 })); p.fill([[250, 268], [700, 268], [700, 312], [250, 312]], '#ffffff'); p.word(300, 292, 'EXISTING LIGHTING TO REMAIN', { size: 8 }); });
await sheet('a patch that is no upright rectangle', p => { each(24, (x, y, i) => p.light(x, y, 'D1', { not: i === 16 || i === 17 })); p.fill([[100, 230], [330, 330], [100, 330]], '#ffffff'); });
await sheet('a patch under them, one that is glassy, one with a hole', p => {
  p.fill([[100, 100], [700, 100], [700, 160], [100, 160]], '#ffeeaa'); each(24, (x, y) => p.light(x, y));
  p.raw('/Half gs'); p.fill([[100, 190], [700, 190], [700, 240], [100, 240]], '#ffeeaa'); p.raw('/Full gs');
  p.fill([[[90, 260], [710, 260], [710, 330], [90, 330]], [[100, 268], [700, 268], [700, 312], [100, 312]]], '#ffffff', 'f*');
});

// ---- drawn twice is there once ----
await sheet('every block twice, one after the other', p => each(24, (x, y) => { p.light(x, y); p.light(x, y, 'D1', { not: true }); }), { all: 24, says: 'D1 is written 24 times.' });
await sheet('the whole plan twice', p => { each(24, (x, y) => p.light(x, y)); each(24, (x, y) => p.light(x, y, 'D1', { not: true })); }, { all: 24, says: 'D1 is written 24 times.' });
await sheet('a ring with a letter in it, twice', p => each(24, (x, y) => { for (const k of [0, 1]) { p.ring(x, y, 4.4); p.word(x - 1.7, y + 1.9, 'S', { size: 5.4, c: '#1d6fb8' }); if (!k) p.at.push([x, y]); } }), { own: '', tap: p => [p.at[3][0] + 4.4, p.at[3][1]] });

// ---- what is there already, and what is taken out ----
await sheet('dashed ones', p => each(24, (x, y, i) => p.light(x, y, 'D1', { not: i > 15, dash: i > 15 ? '1.2 1.2' : '' })), { sure: 16, asked: 8, line: ['line dashed ', 8], words: 'The same symbol, in dashed lines.' });
await sheet('dashed ones, and one of these is tapped', p => each(24, (x, y, i) => p.light(x, y, 'D1', { not: i > 15, dash: i > 15 ? '' : '1.2 1.2' })), { sure: 16, asked: 8, line: ['line solid ', 8], words: 'The same symbol, in solid lines.' });
await sheet('much thinner ones', p => each(24, (x, y, i) => p.light(x, y, 'D1', { not: i > 15, w: i > 15 ? 0.18 : 1 })), { sure: 16, asked: 8, line: ['line thinner ', 8], words: 'The same symbol, in thinner lines.' });
await sheet('dashed ones with a code of their own', p => each(24, (x, y, i) => p.light(x, y, i > 15 ? 'X9' : 'D1', { not: i > 15, dash: i > 15 ? '1.2 1.2' : '' })), { sure: 16, not: 8 });
await sheet('a pen a little wider is no other kind', p => each(24, (x, y, i) => p.light(x, y, 'D1', { w: i % 2 ? 0.7 : 0.85 })));
await sheet('crossed out in red', p => { each(24, (x, y, i) => p.light(x, y, 'D1', { not: i > 19 })); each(24, (x, y, i) => { if (i > 19) for (const v of [1, -1]) p.line([[x - 6, y - 6 * v], [x + 6, y + 6 * v]], { c: '#ff0000' }); }); }, { sure: 20, asked: 4, all: 24 });

// ---- what stands beside the code ----
await sheet('a circuit under the code', p => each(24, (x, y, i) => p.light(x, y).word(x + 5, y + 15, `C${1 + i % 5}`, { size: 5 })), { says: 'D1 is written 24 times.' });
await sheet('the letter of a switch', p => each(24, (x, y, i) => p.light(x, y).word(x + 5, y - 3, 'abc'[i % 3], { size: 5 })), { says: 'D1 is written 24 times.' });
await sheet('a circuit that stands nearer than the code', p => each(24, (x, y, i) => p.light(x, y, '').word(x + 4.5, y - 1, `${1 + i % 5}/L2`, { size: 5 }).word(x + 5, y + 9, 'D1')), { says: 'D1 is written 24 times.' });
for (const t of ['WL2 300AFFL', 'WL2 @ 300 AFFL', 'WL2 +1500', '1200AFL WL2']) await sheet(`the height in one line with the code: ${t}`, p => each(24, (x, y) => p.light(x, y, t)), { own: 'WL2', says: 'WL2 is written 24 times.' });
for (const [t, own] of [['<#>', 'D1'], ['"#"', 'D1'], ['#,', 'D1'], ['#:', 'D1'], ['- # -', 'D1'], ['#.', 'D1'], ["#'", "D1'"], ['##', 'D1#']]) await sheet(`codes written ${t.replace('#', 'D1')}, and others ${t.replace('#', 'D2')}`, p => each(33, (x, y, i) => p.light(x, y, t.replace('#', i % 4 === 1 ? 'D2' : 'D1'), { not: i % 4 === 1 })), { own, not: 8, says: `${own} is written 25 times.` });
// Small lights in pairs, with a gap between them that is hardly to be seen: each has its own code, then each is one. With one code for the two they are one fitting.
const pairs = (p, two, y1 = 2.8) => { each(14, (x, y, i) => { const n = i < 11 ? 2 : 1; for (let k = 0; k < n; k++) { p.ring(x, y + k * y1, 0.8, { c: '#ff0000', w: 0.95 }); if (two || !k) { p.at.push([x, y + k * y1]); } } }); each(14, (x, y, i) => { const n = i < 11 ? 2 : 1; for (let k = 0; k < (two ? n : 1); k++) p.word(x + 3.5, y - 1 + k * 9, 'D1', { size: 9 }); }); };
await sheet('small lights in pairs, each with its code', p => pairs(p, true), { sure: 25, tap: p => [p.at[4][0] + 0.8, p.at[4][1]] });
await sheet('small lights in pairs, one code for the two', p => { pairs(p, false); p.at.splice(11, 3); }, { sure: 11, tap: p => [p.at[4][0] + 0.8, p.at[4][1]], asked: 3 });
// A plain ring in another pen and without a code, where ours have theirs, is something else: the O of a word that was plotted as lines. With our code it is asked, and so is a sign that is more than a ring.
const inBlack = { c: '#000000' };
await sheet('five rings in another colour that have no code', p => { each(24, (x, y) => p.light(x, y)); for (let i = 0; i < 5; i++) p.ring(1100 + i * 40, 300, 3.6, inBlack); }, { sure: 24, line: ['colour #000000 ', 5], not: 5 });
await sheet('five in another colour that have our code', p => { each(24, (x, y) => p.light(x, y)); for (let i = 0; i < 5; i++) p.light(1100 + i * 40, 300, 'D1', { ...inBlack, not: true }); }, { sure: 24, asked: 5, line: ['colour #000000 ', 5] });
await sheet('five in another colour without a code, where many of ours have none', p => { each(24, (x, y, i) => p.light(x, y, i % 3 ? '' : 'D1', { not: i % 3 > 0 })); for (let i = 0; i < 5; i++) p.ring(1100 + i * 40, 300, 3.6, inBlack); }, { tap: p => [p.at[3][0] + 3.6, p.at[3][1]], sure: 8, asked: 21, line: ['colour #000000 ', 5] });
const sign = (p, x, y, code, o) => { p.box(x, y, 6, 3, o); p.line([[x - 6, y - 3], [x + 6, y + 3]], o); if (code) p.word(x + 8, y + 9, code); };
await sheet('a sign of several strokes in another colour without a code', p => { each(24, (x, y) => { sign(p, x, y, 'D1'); p.at.push([x, y]); }); for (let i = 0; i < 5; i++) sign(p, 1100 + i * 40, 300, '', inBlack); }, { tap: p => [p.at[3][0] + 6, p.at[3][1]], sure: 24, asked: 5, line: ['colour #000000 ', 5] });
// A letter in it is never a speck, however small the sheet was plotted: an outlet with a W is another one.
const outlet = (p, x, y, w) => { p.line([[x - 1.8, y - 1.3], [x + 1.8, y - 1.3], [x + 1.8, y + 0.9], [x - 1.8, y + 0.9], [x - 1.8, y - 1.3]]); p.line([[x, y + 0.9], [x, y + 2.2]]); p.line([[x - 1.3, y + 2.2], [x + 1.3, y + 2.2]]); if (w) p.word(x - 0.6, y + 0.5, w, { size: 1.3 }); p.word(x + 5, y + 2, 'P1', { size: 5 }); };
await sheet('small outlets, three of them with a small W in it', p => each(24, (x, y, i) => { outlet(p, x, y, i % 8 === 5 ? 'W' : ''); if (i % 8 !== 5) p.at.push([x, y]); }), { tap: p => [p.at[3][0] + 1, p.at[3][1] - 1.3], own: 'P1', sure: 21, asked: 3 });
// Another type is another type, though its name is ours and two letters more, or has the building before it.
for (const [t, other] of [['B1E', 'B1ES'], ['D1', 'D1EM'], ['D4', 'A-D4'], ['A-D4', 'A-D2'], ['A-D4', 'D4']]) await sheet(`lights ${t}, and others of the same shape that are ${other}`, p => {
  // the codes after all the lights, and wherever there was room
  const at = i => [[5, 9], [-7, 14], [5, -5], [-22, 3]][(i >> 2) % 4];
  each(33, (x, y, i) => p.light(x, y, '', { not: i % 4 === 2 })); each(33, (x, y, i) => { const [dx, dy] = i % 4 === 2 ? at(i) : [5, 9]; p.word(x + dx, y + dy, i % 4 === 2 ? other : t); });
}, { own: t, not: 8 });
for (const [t, other] of [['DL-LED-01', 'DL-LED-02'], ['LED600x600', 'LED1200x300'], ['L01_A', 'L01_B'], ['D1&EM1', 'D1'], ['LÜ1', 'LÜ2']]) await sheet(`a long or strange code: ${t}, and others ${other}`, p => each(33, (x, y, i) => p.light(x, y, i % 4 === 1 ? other : t, { not: i % 4 === 1 })), { own: t, not: 8, says: `${t} is written 25 times.` });
for (const t of ['D1=C#', 'D1|C#', 'D1 DB01-L#']) await sheet(`the code with ever another circuit in one line: ${t}`, p => each(24, (x, y, i) => p.light(x, y, t.replace('#', 1 + i % 5))), { own: 'D1', says: 'D1 is written 24 times.' });
// The codes stand left of their lights here. One D1 is written right of its light, and nearer to it than to the next one, which has none: which of the two it is cannot be known, and the tapped one is no light without a code.
const between = (p, right) => { each(40, (x, y, i) => p.light(x, y, '', { not: i % 5 !== 3 })); each(40, (x, y, i) => i !== 19 && i !== 20 && p.word(x - 5.6 - 11.5, y + 3, ['D2', 'D3', 'D2', 'D1', 'D3'][i % 5])); p.light(900, 400, '').light(922, 400, '', { not: true }).word(905, 403, 'D1', { size: 8 }); };
await sheet('a D1 between two lights, nearer to the one that is tapped, where the codes stand at the left', p => between(p), { tap: () => [896.4, 400], own: 'D1', sure: 9, asked: 3 });
// A code with its circuit is a code while the name is not known yet, or the tapped one is a light without a name and those that have none are counted.
const codeAt = i => (i % 5 === 3 ? `D1 C${1 + (i >> 3) % 3}` : ['D11', 'D12', 'D11', '', ''][i % 5]), ringsFirst = (p, code) => { each(40, (x, y, i) => p.light(x, y, '', { not: i % 5 !== 3 })); each(40, (x, y, i) => code(i) && p.word(x + 5, y + 9, code(i))); };
await sheet('a D1 with its circuit in one line, among D11 and D12 without one and lights without a code', p => ringsFirst(p, codeAt), { tap: p => [p.at[1][0] + 3.6, p.at[1][1]], own: 'D1', sure: 8, asked: 8 });
await sheet('a light with circuit, switch and sensor in one line: which of them is the type is asked', p => each(24, (x, y, i) => p.light(x, y, `D1 C${1 + i % 5} S1 K2`)), { own: 'D1 C4 S1 K2', asked: 19, all: 24 });
await sheet('a long circuit nearer than the code', p => each(24, (x, y, i) => p.light(x, y, '').word(x + 4.5, y - 1, `DB-LG-01/L${1 + i % 5}`, { size: 5 }).word(x + 5, y + 9, 'D1')), { own: 'D1', says: 'D1 is written 24 times.' });
await sheet('TYPE 1 and TYPE 2 are two types', p => each(24, (x, y, i) => p.light(x, y, `TYPE ${1 + i % 2}`, { not: i % 2 > 0 })), { own: 'TYPE 1', not: 12 });
await sheet('the code in small letters at some', p => each(24, (x, y, i) => p.light(x, y, i % 3 ? 'DL1' : 'dl1')), { own: 'DL1', tap: p => [p.at[1][0] + 3.6, p.at[1][1]], asked: 8, all: 24 });
await sheet('2xD1 at some', p => each(24, (x, y, i) => p.light(x, y, i % 6 ? 'D1' : '2xD1')), { asked: 4, all: 24 });
await sheet('D1 (E) at some', p => each(24, (x, y, i) => p.light(x, y, i % 6 ? 'D1' : 'D1 (E)')), { asked: 4, line: ['tag D1 E', 4], words: 'The same symbol, marked D1 E.' });
await sheet('the code left and right of each', p => each(24, (x, y) => p.light(x, y).word(x - 14, y + 9, 'D1')), { own: 'D1', asked: 24, sure: 24 });

// ---- a code or a letter that stands in the symbol at some of them ----
await sheet('a code in the batten at some, under it at the others', p => each(24, (x, y, i) => { p.box(x, y, 12, 4); p.word(x - 5, i % 6 === 1 ? y + 2 : y + 12, 'L1E', { size: 6 }); p.at.push([x, y]); }), { own: 'L1E', tap: p => [p.at[3][0], p.at[3][1] - 4], says: 'L1E is written 24 times.' });
await sheet('the same, and one with the code in it is tapped', p => each(24, (x, y, i) => { p.box(x, y, 12, 4); p.word(x - 5, i % 6 === 1 ? y + 2 : y + 12, 'L1E', { size: 6 }); p.at.push([x, y]); }), { own: 'L1E', tap: p => [p.at[1][0], p.at[1][1] - 4], says: 'L1E is written 24 times.' });
await sheet('1G over the switch at some, beside it at the others', p => each(24, (x, y, i) => { p.ring(x, y, 1.9); p.line([[x + 1.4, y - 1.4], [x + 5.5, y - 5.5], [x + 7.6, y - 3.4]]); p.word(i % 6 === 1 ? x - 1 : x + 9, i % 6 === 1 ? y - 1 : y + 9, '1G', { size: 6 }); p.at.push([x + 2.5, y - 2]); }), { own: '1G', tap: p => [p.at[1][0] - 2.5 - 1.9, p.at[1][1] + 2] });

// ---- a curve in many short strokes is one curve, wherever it begins ----
for (const [name, R, n, part] of [['circles in twenty strokes', 4, 20, 1], ['large circles in forty-eight strokes', 9.6, 48, 1], ['socket outlets, half a circle in ten strokes', 4, 20, 0.5], ['large ones in twenty-four strokes', 9.6, 48, 0.5]]) await sheet(name, p => {
  const r = random(77); each(200, (x, y) => {
    const a = part < 1 ? 0 : r() * 6.28, dx = r(), dy = r(), at = Array.from({ length: n * part + 1 }, (_, k) => [x + dx + R * Math.cos(a - k * 2 * Math.PI / n), y + dy + R * Math.sin(a - k * 2 * Math.PI / n)]);
    for (let k = 1; k < at.length; k++) p.line([at[k - 1], at[k]]); if (part < 1) p.line([at[0], at.at(-1)]); p.at.push([x + dx, y + dy - (part < 1 ? R * 0.5 : 0)]);
  }, { x0: 120, y0: 120, dx: 40, dy: 40, cols: 25 });
}, { own: '', tap: p => [p.at[3][0], p.at[3][1] - (part < 1 ? R * 0.5 : R)] });

// ---- legends ----
const legend = (p, rows, { head = 'LEGEND', up = 32, dy = 24, code = 25, text = 60 } = {}) => { if (head) p.word(900, 200 - up, head, { size: 12 }); rows.forEach(([c, t, own], i) => { const y = 200 + i * dy; if (own) p.ring(908, y); else p.box(908, y, 3.5, 3.5); p.word(908 + code - 8, y + 2.5, c); p.word(908 + text, y + 2.5, t); }); };
const plan = p => each(24, (x, y) => p.light(x, y)), LONG = [['D1', 'RECESSED DOWNLIGHT', true], ['W1', 'WALL LIGHT'], ['S1', 'BATTEN, SURFACE MOUNTED']], ONE = [['D1', 'DOWNLIGHT', true], ['W1', 'SPEAKER'], ['S1', 'BATTEN']];
for (const [name, rows, o, asked = 0] of [
  ['a legend', LONG, {}], ['a legend with one word in each row', ONE, {}], ['the same without its heading', ONE, { head: '' }], ['a legend of two rows with one word each', ONE.slice(0, 2), {}],
  ['a legend whose rows stand far apart', LONG, { dy: 70, head: '' }, 1], ['a legend of one row far under its heading', LONG.slice(0, 1), { up: 70 }, 1],
]) await sheet(name, p => { plan(p); legend(p, rows, o); }, { asked, sure: 24, says: asked ? '' : 'D1 is written 24 times. (1 more in the legend and in notes)' });

// The same block as on the plan stands in the legend: the code at the upper corner of the light, higher than the words of its row. A code of letters only is one there too.
const corner = (p, x, y, code, own) => { if (own) p.ring(x, y, 5); else p.box(x, y, 5, 5); p.word(x + 7, y - 6, code, { size: 9 }); }, atCorner = code => p => {
  each(24, (x, y, i) => { corner(p, x, y, i % 3 ? code : 'W1', true); if (i % 3) p.at.push([x, y]); });
  p.word(1000, 120, 'LEGEND', { size: 18 }); [[code, 'RECESSED DOWNLIGHT', true], ['W1', 'WALL LIGHT', true], ['S1', 'BATTEN, SURFACE MOUNTED']].forEach(([c, t, own], i) => { const y = 190 + i * 60; corner(p, 1045, y, c, own); p.line([[1000, y - 30], [1500, y - 30], [1500, y + 30], [1000, y + 30], [1000, y - 30]], { c: '#000000' }); p.line([[1110, y - 30], [1110, y + 30]], { c: '#000000' }); p.word(1130, y + 5, t, { size: 13 }); });
};
for (const own of ['D1', 'EM']) for (const [how, tap] of [['', p => [p.at[3][0] + 5, p.at[3][1]]], [', and it is tapped there', () => [1050, 190]]]) await sheet(`a legend with ${own} at the corner of the light${how}`, atCorner(own), { tap, own, sure: 16, says: `${own} is written 16 times. (1 more in the legend and in notes)` });
// Words in a column beside it are what the thing is, and stand on no plan: it is counted as one without a code.
await sheet('a legend with SD in a column beside the symbol, and none on the plan, tapped there', p => { each(24, (x, y) => p.light(x, y, '')); p.word(900, 170, 'LEGEND', { size: 12 }); [['SD', 'SMOKE DETECTOR', true], ['HD', 'HEAT DETECTOR'], ['SP', 'SPEAKER, RECESSED']].forEach(([c, t, own], i) => { const y = 200 + i * 24; if (own) p.ring(908, y); else p.box(908, y, 3.5, 3.5); p.word(916, y + 2.5, c); p.word(960, y + 2.5, t); }); }, { own: '', sure: 24, tap: () => [911.6, 200] });

// ---- what stands beside them is not only the code ----
const second = { tap: p => [p.at[1][0] + 3.6, p.at[1][1]] }, mixed = (p, codes, more = () => {}, count = 24) => each(count, (x, y, i) => { p.light(x, y, codes[i % codes.length], { not: i % codes.length > 0 }); more(x, y, i); });
await sheet('the number of the type is written apart: DL 1, DL 2, DL 3', p => mixed(p, ['DL 1', 'DL 2', 'DL 3']), { ...second, own: 'DL 1' });
await sheet('an EM before the code', p => mixed(p, ['EM D1', 'EM D2', 'EM D3']), { ...second, own: 'EM D1' });
await sheet('all on one circuit: D1 C1, D2 C1, D3 C1', p => mixed(p, ['D1 C1', 'D2 C1', 'D3 C1']), { ...second, own: 'D1 C1', asked: 16, sure: 8 });
await sheet('the circuit L1 small over D1, D2 and D3', p => mixed(p, ['D1', 'D2', 'D3'], (x, y) => p.word(x + 5, y - 3, 'L1', { size: 4.5 }), 33), { ...second, own: 'D1 L1', asked: 22, sure: 11, says: 'D1 L1 is written 11 times.' });
await sheet('the circuit L1 small under them, and a legend', p => { mixed(p, ['D1', 'D2', 'D3'], (x, y) => p.word(x + 5, y + 15, 'L1', { size: 4.5 }), 33); legend(p, [['D1', 'RECESSED DOWNLIGHT', true], ['D2', 'RECESSED DOWNLIGHT, DIMMABLE', true], ['D3', 'SURFACE DOWNLIGHT', true]]); }, { ...second, own: 'D1 L1', asked: 22, sure: 11 });
await sheet('WP under D1, D2 and D3', p => mixed(p, ['D1', 'D2', 'D3'], (x, y) => p.word(x + 5, y + 15, 'WP', { size: 5 }), 33), { ...second, own: 'D1 WP', not: 22 });
await sheet('switches S1, S2 and S3 under one D1', p => each(24, (x, y, i) => p.light(x, y).word(x + 5, y + 15, `S${1 + i % 3}`, { size: 5 })), { says: 'D1 is written 24 times.' });
await sheet('another room under each DB', p => each(8, (x, y, i) => { p.box(x, y, 6, 3.5); p.line([[x - 6, y - 3.5], [x + 6, y + 3.5]]); p.word(x - 5, y - 6, 'DB'); p.word(x + 12, y - 6, `U${i + 1}`, { size: 8 }); p.at.push([x, y]); }), { own: 'DB', tap: p => [p.at[1][0], p.at[1][1] - 3.5] });
await sheet('a code with a long dash: D\u20131, D\u20132', p => mixed(p, ['D\x961', 'D\x962']), { ...second, own: 'D-1' });
await sheet('codes in grey', p => each(24, (x, y, i) => { p.ring(x, y); p.word(x + 5, y + 9, i % 2 ? 'D2' : 'D1', { c: '#808080' }); if (i % 2 === 0) p.at.push([x, y]); }), second);
await sheet('doors with a grey number near a third of the lights', p => each(24, (x, y, i) => { p.light(x, y, ''); if (i % 3 === 0) p.word(x + 6, y + 9, `D${10 + i}`, { c: '#909090' }); }), { own: '' });

// ---- something in another pen, or a letter plotted as an area, makes it another symbol ----
const third = f => p => each(24, (x, y, i) => { p.ring(x, y); if (i % 3 === 1) f(p, x, y); else p.at.push([x, y]); });
await sheet('some of them in a square of another pen', third((p, x, y) => p.box(x, y, 5, 5, { c: '#aa0000', w: 0.35 })), { ...second, own: '' });
await sheet('D1 in the tiles of a ceiling at some', p => each(24, (x, y, i) => { p.light(x, y); if (i % 3 === 1) p.box(x, y, 5, 5, { c: '#aa0000', w: 0.35 }); }), { tap: p => [p.at[2][0] + 3.6, p.at[2][1]], asked: 8, all: 24 });
await sheet('the one that is tapped stands on a desk', p => each(24, (x, y, i) => { p.ring(x, y); p.line([[x, y - 3.6], [x, y + 9]]); p.at.push([x, y + 2.7]); if (i === 3) p.box(x + 1, y + 3, 10, 7, { c: '#404040', w: 0.35 }); }), { own: '', tap: p => [p.at[3][0] + 3.6, p.at[3][1] - 2.7], asked: 1, all: 24 });
await sheet('short lines of the plan everywhere, one of them in some of the lights', p => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, stray = (x, y, l, a = rnd() < 0.5) => { p.line(a ? [[x - l, y], [x + l, y]] : [[x, y - l], [x, y + l]], { c: '#000000', w: 0.5 }); };
  each(24, (x, y, i) => { for (let k = 0; k < 40; k++) { const a = rnd() * 7, r = 9 + rnd() * 20; stray(x + r * Math.cos(a), y + r * Math.sin(a), 1 + rnd() * 3); } if (i % 4 === 1) { const [u, v, flat] = [[0.9, 2.2, true], [-1, -2, true], [2.1, 0.6, false], [-2.2, -0.8, false], [0.2, 1.6, true], [-1.5, 1, false]][(i - 1) / 4]; stray(x + u, y + v, 1.7, flat); } });
  each(24, (x, y) => { p.light(x, y); p.line([[x - 2.5, y - 2.5], [x + 2.5, y + 2.5]]); p.line([[x - 2.5, y + 2.5], [x + 2.5, y - 2.5]]); });
});
await sheet('one alone has a bar off its middle, in another pen and drawn last', p => { each(24, (x, y) => p.light(x, y)); const [x, y] = p.at.pop(); p.line([[x - 1.6, y + 1.7], [x + 1.6, y + 1.7]], { c: '#cc0000' }); }, { asked: 1, sure: 23 });
await sheet('some stand on a desk, near its edge', p => each(24, (x, y, i) => { p.light(x, y); if (i % 4 === 1) p.box(x + 3, y + 2.5, 7, 6.5, { c: '#806030', w: 0.35 }); }));
await sheet('large ones, some of them on a carpet', p => each(18, (x, y, i) => { p.box(x, y, 16, 8); p.line([[x - 16, y - 4], [x + 16, y - 4]]); p.line([[x - 12, y - 4], [x - 12, y + 8]]); p.line([[x + 12, y - 4], [x + 12, y + 8]]); p.at.push([x, y]); if (i % 4 === 1) p.box(x, y, 28, 19, { c: '#404040', w: 0.35 }); }, { dx: 100, dy: 100, cols: 6 }), { own: '', tap: p => [p.at[3][0] + 16, p.at[3][1]] });
await sheet('a stroke of another pen in some, drawn after all of them', p => { each(24, (x, y, i) => { p.ring(x, y); if (i % 3 !== 1) p.at.push([x, y]); }); each(24, (x, y, i) => { if (i % 3 === 1) p.line([[x - 1.8, y], [x + 1.8, y]], { c: '#cc0000' }); }); }, { ...second, own: '' });
await sheet('a broken line that runs through some of them', p => { each(24, (x, y) => p.light(x, y)); for (const y of [140, 288]) for (let x = 100; x < 660; x += 7) p.line([[x, y + 0.6], [x + 3.4, y + 0.6]], { c: '#0080ff', w: 0.5 }); });
const LETTERS = { S: [[0, 0], [4, 0], [4, 1], [1, 1], [1, 2], [4, 2], [4, 5], [0, 5], [0, 4], [3, 4], [3, 3], [0, 3]], H: [[0, 0], [1.1, 0], [1.1, 2], [2.9, 2], [2.9, 0], [4, 0], [4, 5], [2.9, 5], [2.9, 3], [1.1, 3], [1.1, 5], [0, 5]] }, glyph = (p, x, y, k) => p.fill(LETTERS[k].map(([u, v]) => [x - 2 + u, y - 2.5 + v]), '#1d6fb8');
await sheet('smoke and heat detectors, an S and an H plotted as areas', p => each(24, (x, y, i) => { p.ring(x, y, 4.6); glyph(p, x, y, i % 3 === 1 ? 'H' : 'S'); if (i % 3 !== 1) p.at.push([x, y]); }), { own: '', tap: p => [p.at[1][0] + 4.6, p.at[1][1]] });
await sheet('solid bars, their areas not closed and begun at another corner', p => each(24, (x, y, i) => { const c = [[x - 1.5, y - 6.4], [x + 1.5, y - 6.4], [x + 1.5, y + 6.4], [x - 1.5, y + 6.4]], k = i % 4; p.raw(`0 0 0 rg ${p.path([...c.slice(k), ...c.slice(0, k)])} f`); p.box(x, y, 1.5, 6.4, { c: '#000000', w: 0.25 }); p.at.push([x, y]); }), { own: '', tap: p => [p.at[3][0], p.at[3][1] - 6.4] });
await sheet('discs filled with stripes', p => { const r = random(5); each(24, (x, y) => { const u = x + r(), v = y + r(); p.ring(u, v, 5.6, { c: '#ed1f24' }); for (let k = -5.4; k < 5.5; k += 0.5) { const w = Math.sqrt(5.6 ** 2 - k * k); p.fill([[u - w, v + k], [u + w, v + k], [u + w, v + k + 0.3], [u - w, v + k + 0.3]], '#ff0000'); } p.at.push([u, v]); }); }, { own: '', tap: p => [p.at[3][0] + 5.6, p.at[3][1]] });

// ---- a legend that is wide, that has its symbols at the right, that has no codes ----
const FIVE = [['D1', 'RECESSED DOWNLIGHT', true], ['W1', 'WALL LIGHT'], ['S1', 'BATTEN, SURFACE MOUNTED'], ['EX1', 'EXIT SIGN, SINGLE SIDED'], ['EM1', 'EMERGENCY LIGHT']];
const wide = (p, { sym = 0, code = 16, text = 50, head = 'LEGEND', codes = true, up = 22 }) => { if (head) p.word(1200, 300 - up, head, { size: 9 }); FIVE.forEach(([c, t, own], i) => { const y = 300 + i * 24; if (own) p.ring(1200 + sym, y); else p.box(1200 + sym, y, 3.5, 3.5); if (codes) p.word(1200 + code, y + 2.5, c); p.word(1200 + text, y + 2.5, t); }); };
for (const [name, o] of [['with a wide column for the symbol', { code: 60, text: 110 }], ['with a very wide one', { code: 90, text: 150 }], ['with the symbol at the right', { code: 0, text: 40, sym: 200 }], ['with the code before the symbol', { code: 0, sym: 60, text: 120 }]]) {
  await sheet(`a legend ${name}`, p => { plan(p); wide(p, o); }, { sure: 24 });
  await sheet(`a legend ${name}, no codes on the sheet`, p => { each(24, (x, y) => p.light(x, y, '')); wide(p, { ...o, codes: false }); }, { own: '', sure: 24 });
  await sheet(`a legend ${name}, and it is tapped there`, p => { each(24, (x, y, i) => p.light(x, y, i % 3 ? 'D1' : 'W1', { not: i % 3 === 0 })); wide(p, o); }, { sure: 16, tap: () => [1200 + (o.sym || 0) + 3.6, 300] });
}
await sheet('no heading and no codes, the symbol far at the right', p => { each(24, (x, y) => p.light(x, y, '')); wide(p, { text: 40, sym: 200, codes: false, head: '' }); }, { own: '', sure: 24, asked: 1, words: 'With a line of words beside it, as in a legend.', line: ['row', 1] });
await sheet('a list of notes at the edge, and the lights of the plan in line with it', p => { each(40, (x, y) => p.light(x, y), { x0: 380, y0: 140, dx: 62, dy: 24, cols: 5 }); ['BALUSTRADE LAMP TO STAY', 'BRACKET ON THE POST', 'SEE THE SKETCH FOR SCREWS', 'AWNINGS THAT FOLD WITH', 'HIDDEN STRIP', 'TIMED OFF BY DOOR CONTACT', 'HEDGES WITH ROPE LIGHTS'].forEach((t, i) => p.word(120, 142 + i * 24, t)); });

// ---- lists of codes whose rows are told by what else stands in them ----
/** Rows of a list: [code, words, how the light in it is drawn], one under the other. `pitch`: how far apart; `words`: where they begin, and how far under the code; `ring`: how large the light is drawn over the code, 0 for none. */
const list = (p, rows, { x = 1000, y = 200, pitch = 24, words = 60, under = 0, ring = 0 } = {}) => rows.forEach(([c, t], i) => { const v = y + i * pitch; if (ring) p.ring(x + 6, v - 13, ring); p.word(x, v, c); if (t) p.word(x + words, v + under, t); });
const AGAIN = ['D1', 'L2', 'D3', 'D1', 'S2', 'L2', 'D1', 'D3', 'D3', 'L4', 'D1', 'S2', 'L2', 'D1'], told = n => ({ says: `D1 is written 24 times. (${n} more in the legend and in notes)`, sure: 24 });
await sheet('a schedule that goes room by room, with the same codes again and again', p => { plan(p); list(p, AGAIN.map(c => [c, 'LED']), { pitch: 13 }); }, told(5));
await sheet('a schedule with a picture in each of its rows', p => { plan(p); list(p, [['P1', 'COURTYARD'], ['W1', 'LANDSCAPE'], ['D1', 'UNDERCROFT'], ['D2', 'UNDERCROFT'], ['L1', 'STAIR']], { pitch: 40, words: -90 }); }, told(1));
await sheet('a legend with the code under the light, and the words higher up', p => { plan(p); list(p, [['WL1', 'WALL LIGHT, REFER SCHEDULE'], ['D1', 'DOWN LIGHT, REFER SCHEDULE'], ['D2', 'DOWN LIGHT, REFER SCHEDULE'], ['D3', 'DOWN LIGHT, REFER SCHEDULE']], { pitch: 34, under: -9, words: 40, ring: 5.5 }); }, told(1));
for (const [name, rows, o, n] of [['the code under the light', [['WL1', 'WALL LIGHT, REFER SCHEDULE'], ['D1', 'DOWN LIGHT, REFER SCHEDULE'], ['D2', 'DOWN LIGHT, REFER SCHEDULE'], ['D3', 'DOWN LIGHT, REFER SCHEDULE']], { pitch: 34, under: -9, words: 40 }, 1],
  ['one code three times', [['D1', 'DOWN LIGHT'], ['D1', 'DOWN LIGHT WITH SENSOR'], ['D1', 'POOL DOWN LIGHT'], ['WL1', 'WALL LIGHT'], ['B1', 'BATTEN'], ['EX2', 'EXIT SIGN']], { pitch: 30, under: 8, words: 40 }, 3],
  ['the words before it', [['P1', 'POLE TOP LIGHT'], ['W1', 'WALL LIGHT'], ['D1', 'DOWNLIGHT'], ['D2', 'DOWNLIGHT, IP65'], ['L1', 'LED STRIP']], { pitch: 40, words: -110 }, 1]])
  for (const [how, more] of [[name, {}], [`${name}, and it is tapped there`, { tap: () => [1006 + 3.6, 200 - 13 + rows.findIndex(r => r[0] === 'D1') * o.pitch] }]])
    await sheet(`a legend without a heading, its lights as large as on the plan, ${how}`, p => { plan(p); list(p, rows, { ...o, ring: 3.6 }); }, { ...told(n), line: ['legend', n], ...more });
// Rows that say no more than where: that may as well be a column of lights and the rooms beside them. It is asked.
await sheet('a legend without a heading, its lights as large as on the plan, that says only where they are', p => { plan(p); list(p, [['P1', 'COURTYARD'], ['W1', 'LANDSCAPE'], ['D1', 'UNDERCROFT'], ['D2', 'LOBBY'], ['L1', 'STAIR']], { pitch: 40, words: -90, ring: 3.6 }); }, { sure: 24, asked: 1, line: ['row', 1] });
await sheet('a legend with one code three times', p => { plan(p); list(p, [['D1', 'DOWN LIGHT'], ['D1', 'DOWN LIGHT WITH SENSOR'], ['D1', 'POOL DOWN LIGHT'], ['WL1', 'WALL LIGHT'], ['B1', 'BATTEN'], ['EX2', 'EXIT SIGN']], { pitch: 30, under: 8, words: 40, ring: 5.5 }); }, told(3));
// A long legend that was put together by hand: the codes under, over and beside lights of every size, the words a little off, rows of every height.
const LONGER = [['WL1', 13, 41, 4], ['D1', 13, 31, 6], ['D2', 13, 58, 5], ['B1', 15, 37, -9], ['B1S', 13, 37, -9], ['B1E', 13, 76, -9], ['B2', 5, 37, -11], ['B2E', 2, 67, -12], ['HB1', 0, 42, -8], ['HB2', 1, 28, -12], ['PN1', 8, 66, -12], ['BL1', 19, 34, -10], ['PL1', 22, 47, -9], ['SL1', 7, 24, 5], ['EM1', 7, 30, 8], ['EM2', 8, 26, 8], ['EM3', 8, 30, 12], ['EX1', 7, 23, 4], ['EX1', 7, 0, 5]];
const byHand = p => LONGER.reduce((y, [c, dx, dy, off], i) => { p.word(1000 + dx, y, c, { size: 7.5 }); p.word(1034 + [0, 0.7, 1.4, 0.3][i % 4], y + off, `${c[0] === 'E' ? 'EMERGENCY' : 'LED'} LIGHT, SURFACE MOUNTED`, { size: 7.5 }); return y + dy; }, 150);
await sheet('a long legend put together by hand', p => { plan(p); byHand(p); }, told(1));
await sheet('eight rows of it, and in one of them only the sign', p => { plan(p); [['SL1', 'STAIR LIGHT'], ['PL2', 'PENDANT LIGHT'], ['D1', 'DOWNLIGHT, RECESSED'], ['EM1', 'EMERGENCY LIGHT'], ['EM2', 'EMERGENCY SPOT LIGHT'], ['EM3', 'EMERGENCY LIGHT, WALL'], ['EX1', 'EXIT SIGN'], ['EX2', '']].forEach(([c, t], i) => { p.word(1000 + [0, 6, 12, 4][i % 4], 150 + i * 28, c, { size: 7.5 }); if (t) p.word(1050 + [0, 1, 0.4][i % 3], 145 + i * 28, t, { size: 7.5 }); }); }, told(1));
await sheet('and one kind of light on the plan that is an EM1', p => { each(24, (x, y) => p.light(x, y, 'EM1')); byHand(p); }, { own: 'EM1', sure: 24, says: 'EM1 is written 24 times. (1 more in the legend and in notes)' });
const called = (p, x, y, type) => { p.word(x, y, type, { size: 8 }); p.word(x, y + 10, 'SURFACE MOUNTED DOWNLIGHT,', { size: 8 }); p.word(x, y + 20, 'WHITE TRIM', { size: 8 }); p.line([[x - 60, y - 3], [x - 4, y - 3]], { c: '#000000' }); };
await sheet('TYPE D1 and what that is, once beside the plan', p => { plan(p); called(p, 900, 200, 'TYPE D1'); called(p, 900, 300, 'TYPE D2'); }, told(1));
await sheet('where that is how all of them are marked', p => { each(24, (x, y) => p.light(x, y, 'TYPE D1')); called(p, 900, 200, 'TYPE D1'); }, { own: 'TYPE D1', sure: 24, asked: 1, line: ['loose', 1] });
await sheet('TYPE D1 beside a light that is drawn in some other way', p => { plan(p); p.box(890, 197, 5, 2); p.word(900, 200, 'TYPE D1'); }, { sure: 24, asked: 1, line: ['loose', 1] });

// And what is no list, though it looks a little like one: the code of a light that is drawn in some other way is asked about.
const lone = (n, at = {}) => ({ sure: 24, asked: n, line: ['loose', n], ...at });
await sheet('rooms one over the other, the same lights in each', p => { plan(p); list(p, ['D1', 'D2', 'EM1', 'D1', 'D2', 'EM1', 'D1', 'D2', 'EM1'].map((c, i) => [c, i % 3 ? '' : 'STORE']), { pitch: 20 }); }, lone(3));
await sheet('rooms one over the other, a name beside each light', p => { plan(p); list(p, ['D1', 'D2', 'D1', 'EM1', 'D1', 'D2'].map(c => [c, 'STORE']), { pitch: 44 }); }, lone(3));
// Lights that hang under one another, of three kinds, and the same word beside each: they are lights all the same.
const downWith = (p, words, pitch = 34) => ['D1', 'D2', 'D1', 'EM1', 'WL1', 'D1'].forEach((c, i) => { const y = 200 + i * pitch; p.light(1000, y, c, { not: c !== 'D1' }); if (words) p.word(1025, y + 9, typeof words === 'string' ? words : words[i % words.length]); });
for (const w of ['DALI', 'SENSOR', ['DALI', 'DIMMED'], '2200 AFFL', 'WET AREA']) await sheet(`six lights under one another, with ${w} beside each`, p => { plan(p); downWith(p, w); }, { sure: 27 });
await sheet('six lights under one another, and a block of notes', p => { plan(p); downWith(p, ''); for (let i = 0; i < 30; i++) p.word(1030, 190 + i * 9, `ALL LIGHTS ${i + 1} SHALL BE DIMMED`, { size: 6 }); }, { sure: 24, asked: 3, line: ['row', 3] });
// The same sign twice and three times in a long legend whose words have no code: they are in the legend.
for (const [n, at] of [[2, [3, 9]], [3, [4, 5, 6]]]) await sheet(`a legend without codes, in which our light is there ${n} times`, p => {
  plan(p); for (let i = 0; i < 14; i++) { const y = 150 + i * 26; if (at.includes(i)) p.ring(1000, y, 3.6); else p.box(1000, y, 6, 3); p.word(1020, y + 2, `LIGHT NUMBER ${'ABCDEFGHIJKLMNOP'[i]}, AS SCHEDULED`); }
}, { sure: 24, line: ['legend', n] });
// The words of the plan beneath, in grey, are no legend of lights in ink: a note of three lines beside a light, and the names of rooms one under the other.
const GREY = { size: 6, c: '#969696' };
await sheet('a note of the plan beneath, three lines in grey beside a light', p => { plan(p); const [x, y] = p.at[9]; ['EXISTING', 'SAFETY SHOWER', 'AND EYEWASH'].forEach((t, i) => p.word(x + 22, y - 6 + i * 8, t, GREY)); }, { sure: 24 });
await sheet('the same note in ink', p => { plan(p); const [x, y] = p.at[9]; ['EXISTING', 'SAFETY SHOWER', 'AND EYEWASH'].forEach((t, i) => p.word(x + 22, y - 6 + i * 8, t, { size: 6 })); }, { sure: 23, asked: 1, line: ['row', 1] });
await sheet('three lights under one another, and a note of five lines beside them', p => { plan(p); for (let i = 0; i < 3; i++) { p.light(1000, 200 + i * 24, ''); p.word(980, 209 + i * 24, 'D1'); } ['ALL WORKS TO BE COORDINATED', 'REFER TO THE ARCHITECT', 'EXISTING SERVICES TO REMAIN', 'CEILING VOID ABOVE', 'KEEP CLEAR OF DUCTWORK'].forEach((t, i) => p.word(1012, 203 + i * 12, t, { size: 8 })); }, { sure: 24, asked: 3, line: ['row', 3] });
// Three rows with the words far from the symbols: too little to be sure, too much to be silent. Three lights beside the names of three rooms are lights.
const three = (p, says, not) => ['D1', 'D12', 'T1'].forEach((c, i) => { const y = 200 + i * 26; if (i < 2) p.light(1000, y, '', { not: not || i > 0 }); else p.box(1000, y, 4, 2); p.word(i === 1 ? 977 : 982, y + 3, c, { size: 8 }); p.word(1075, y + 3, says[i], { size: 8 }); });
await sheet('a legend of three rows without a heading, the words far off', p => { plan(p); three(p, ['PENDANT BY OTHERS', 'GARDEN SPIKE LIGHT', 'WALL LIGHT, REFER SCHEDULE'], true); }, { sure: 24, asked: 1, line: ['row', 1] });
await sheet('three lights beside the names of three rooms', p => { plan(p); three(p, ['WAITING', 'STORE 12', 'KITCHENETTE'], false); }, { sure: 25, asked: 0 });
// A line of the furniture from a box to the word of its neighbour is no leader where each of the two has its code right beside it.
const pairsOf = (p, b, not) => { const all = f => each(24, f, { dx: 100 }); all((x, y) => { p.box(x, y, 5, 5); p.box(x + 36, y, 5, 5); p.at.push([x, y]); if (!not) p.at.push([x + 36, y]); }); all((x, y, i) => i % 6 === 1 && p.line([[x + 31, y], [x + 18, y]])); all((x, y) => p.word(x + 43, y + 3, b, { size: 8 })); all((x, y) => p.word(x + 7, y + 3, 'P1', { size: 8 })); };
await sheet('boxes P1 and P2 side by side, a line between some of them', p => pairsOf(p, 'P2', true), { tap: p => [p.at[3][0] + 5, p.at[3][1] + 1], own: 'P1', sure: 24, asked: 0 });
await sheet('boxes P1 side by side, a line between some of them', p => pairsOf(p, 'P1', false), { tap: p => [p.at[6][0] + 5, p.at[6][1] + 1], own: 'P1', sure: 48, asked: 0 });
// And none to a tag a little further on, where the light has its code right beside it and nobody else is near that.
await sheet('a line from the light to the tag of a door, and D1 right under the light', p => { const all = f => each(24, f); all((x, y) => { p.ring(x, y, 3.6); p.at.push([x, y]); }); all((x, y, i) => i % 6 === 1 && p.line([[x + 3, y + 2.4], [x + 14, y + 14]], { c: '#804000' })); all((x, y, i) => i % 6 === 1 && p.word(x + 14, y + 20, 'C02', { size: 6 })); all((x, y) => p.word(x - 6, y + 12, 'D1', { size: 8 })); }, { sure: 24, asked: 0 });
// Few exit lights, each with its code in another place, and the code of the light below nearly touches one of them: two codes near, and each has its light.
for (const [other, w, tapped] of [['A-D4', 'above'], ['D4', 'above'], ['A-D4', 'at the right of'], ['D4', 'above', true], ['A-D4', 'at the right of', true]]) await sheet(`EM1 ${w} its light, and the ${other} of the light below close to it${tapped ? ', that light tapped' : ''}`, p => {
  const all = f => each(4, f), up = w === 'above', two = i => i === 1;
  all((x, y, i) => two(i) && p.ring(x, y + 14, 2, { c: '#0000ff' }));
  all((x, y) => { p.ring(x, y, 2.8); p.line([[x - 2, y - 2], [x + 2, y + 2]]).line([[x - 2, y + 2], [x + 2, y - 2]]); p.at.push([x, y]); });
  all((x, y, i) => { const [u, v] = [[-4.5, 13], up ? [-4.5, -7.7] : [6.6, 1.8], [-16, 1.8], [2, -9]][i]; p.word(x + u, y + v, 'EM1', { size: 5 }); });
  all((x, y, i) => two(i) && p.word(x + (up ? 3.4 : -4.4), y + (up ? 6.8 : 7.6), other, { size: 5 }));
}, { own: 'EM1', sure: 4, asked: 0, ...(tapped ? { tap: p => [p.at[1][0] + 2.8, p.at[1][1]] } : {}) });
// A tight row: the W1 at the left of the tapped D2 nearly touches it, but it stands as near to its own box, and so does the D2 to the box at the right. Nothing here is a code without a symbol of its own.
await sheet('W1, D2 and W1 in one tight row, the D2 tapped', p => {
  const all = f => each(5, f), row = i => i === 2; all((x, y, i) => { p.box(x - (row(i) ? 14 : 26), y, 2.2, 1.3, { c: '#00a040' }); if (row(i)) p.box(x + 14, y, 2.2, 1.3, { c: '#00a040' }); }); all((x, y) => { p.ring(x, y, 2.2); p.at.push([x, y]); });
  all((x, y, i) => { if (row(i)) p.word(x + 11, y - 4, 'W1', { size: 5 }); p.word(x - (row(i) ? 10 : 22), y - 2, 'W1', { size: 5 }); }); all((x, y) => p.word(x + 4, y + 2, 'D2', { size: 5 }));
}, { own: 'D2', sure: 5, asked: 0, tap: p => [p.at[2][0] + 2.2, p.at[2][1]] });
// The W1 of a row of boxes, each right beside its box, is by chance at one and the same step from the row of lights below: 60 points off, and no code of theirs.
await sheet('a row of W1 far above a row of D1, in the same steps', p => {
  const all = f => each(4, f, { dx: 18 }); all((x, y) => p.box(x - 14, y - 62, 2.2, 1.3, { c: '#00a040' })); all((x, y) => { p.ring(x, y, 2.2); p.at.push([x, y]); });
  all((x, y) => p.word(x - 10, y - 60, 'W1', { size: 5 })); all((x, y, i) => p.word(...[[x - 10, y + 6], [x + 3, y + 7], [x - 4, y - 4], [x + 4, y - 2]][i], 'D1', { size: 5 }));
}, { own: 'D1', sure: 4, asked: 0 });
// The codes stand right below their lights here. One light has its own above it or at its left, and the code of its neighbour is nearly at that place too, but right beside the neighbour.
const placed = (p, next, words) => { next(930, 400); const all = f => each(16, f, { dx: 90, dy: 90 }); all((x, y) => p.ring(x, y, 2.2)); all((x, y, i) => i % 4 !== 1 && p.at.push([x, y])); p.at.push([930, 400]); all((x, y, i) => p.word(x + 4, y + 8, i % 4 === 1 ? 'D2' : 'D1', { size: 8 })); for (const [u, v, t] of words) p.word(930 + u, 400 + v, t, { size: 8 }); };
await sheet('a D1 above its light, and the D2 of the light at the right nearly at the usual place, the D1 tapped', p => placed(p, (x, y) => p.ring(x, y, 2.2).ring(x + 21, y, 2.2), [[7, 8, 'D2'], [-5, -4, 'D1']]), { own: 'D1', sure: 13, asked: 0, tap: () => [932.2, 400] });
await sheet('a D1 left of its light, and the B1E of a box at the right nearly at the usual place, the D1 tapped', p => placed(p, (x, y) => p.box(x + 14, y, 2.2, 1.3, { c: '#00a040' }).ring(x, y, 2.2), [[6, 9, 'B1E'], [-14, 3, 'D1']]), { own: 'D1', sure: 13, asked: 0, tap: () => [932.2, 400] });
// A second code at the same place beside each of them is a circuit; the code of another fitting that always stands there is not.
await sheet('strips L6, each with a small L3 fitting beside it at the same place', p => {
  const all = f => each(6, f); all((x, y) => { p.box(x, y, 1.2, 9, { c: '#c00000' }); p.at.push([x, y]); }); all((x, y) => p.ring(x - 8, y + 2, 1.6, { c: '#ff0000' }));
  all((x, y) => p.word(x + 3, y + 2, 'L6', { size: 7 })); all((x, y) => p.word(x - 17.8, y + 1, 'L3', { size: 7 }));
}, { own: 'L6', sure: 6, asked: 0, tap: p => [p.at[2][0] + 1.2, p.at[2][1]] });
// Lights of two types one under the other in even steps: the D4 of the light above is at one place from each of them, but that is not the usual place of their codes, which touch them.
await sheet('M1 touching its light, at another side each time, and a D4 at the same place far above all of them', p => {
  const all = f => each(4, f, { dy: 40 }); all((x, y) => p.ring(x, y - 50, 2, { c: '#0000ff' })); all((x, y) => { p.ring(x, y, 2.8); p.line([[x - 2, y - 2], [x + 2, y + 2]]).line([[x - 2, y + 2], [x + 2, y - 2]]); p.at.push([x, y]); });
  all((x, y, i) => { const [u, v] = [[2.4, 5.5], [-10, 5.5], [2.4, -1.9], [-10, -1.9]][i]; p.word(x + u, y + v, 'M1', { size: 5 }); }); all((x, y) => p.word(x - 3.5, y - 34, 'D4', { size: 5 }));
}, { own: 'M1', sure: 4, asked: 0 });
// Each code drawn right after its light, but here and there two lights first and then their two codes: what was drawn after the second is the code of the first.
await sheet('two lights, then the two codes D1 and D2, where the others are drawn one by one', p => { plan(p); for (let i = 0; i < 4; i++) { const x = 1000, y = 160 + i * 60; p.light(x, y, ''); p.light(x + 22, y, '', { not: true }); p.word(x + 1, y + 10, 'D1', { size: 6 }); p.word(x + 24, y - 5, 'D2', { size: 6 }); } }, { sure: 28, asked: 0, not: 4 });
await sheet('TYPE D1 and what it is, both set to the right', p => { plan(p); p.word(1166, 300, 'TYPE D1', { size: 8 }).word(1139, 311, 'LIGHT TO WALL', { size: 8 }); }, { sure: 24, asked: 0 });
// Rows of a schedule that are no plain code (P1(down)) do not end it: the three codes after them are still in it.
await sheet('a schedule room by room, with P1(down) and P1(up) before its last three rows', p => { plan(p); ['D2', 'D3', 'D1', 'D2', 'S1', 'D1', 'D3', 'D2', 'D3', 'D2', 'D3', 'S1', 'P1(down)', 'P1(up)', 'D8', 'D1', 'D5'].forEach((c, i) => { p.word(1300, 200 + i * 10, c, { size: 5 }); p.word(1360, 200 + i * 10, 'LED', { size: 5 }); }); }, { sure: 24, asked: 0 });
// Two lights at a slant, nearly touching, D4 at the right of the one and D2 at the left of the other. The cable that comes to the second runs past the end of the D4: no leader, as the D4 is where all the others have theirs.
const slant = (p, tag) => { const all = f => each(24, f, { dx: 90 }), two = f => all((x, y, i) => i % 5 === 1 && f(x + 5, y + 6, i)); all((x, y) => { p.ring(x, y, 2.6); if (tag === 'D4') p.at.push([x, y]); }); two((x, y) => { p.ring(x, y, 2.6); if (tag === 'D2') p.at.push([x, y]); }); two((x, y, i) => i % 2 && p.line([[x + 60, y - 6], [x, y - 6], [x, y - 2.6]], { c: '#1d6fb8' })); all((x, y) => p.word(x + 5.4, y + 1.8, 'D4', { size: 5 })); two((x, y) => p.word(x - 13, y + 1.8, 'D2', { size: 5 })); };
await sheet('two lights D4 and D2 at a slant, a cable past the end of the D4', p => slant(p, 'D4'), { own: 'D4', sure: 24, asked: 0 });
await sheet('the same, counting the D2: the three with the end of a cable at them are asked, no D4 is among them', p => slant(p, 'D2'), { own: 'D2', sure: 2, asked: 3, tap: p => [p.at[1][0] - 2.6, p.at[1][1]] });
// A legend in paragraphs: the symbol stands beside the middle of three or four lines, and only a few of them have a code.
const paragraphs = (p, codes) => { let y = 160; for (let i = 0; i < 7; i++) { const n = 3 + i % 2, m = y + (n - 1) * 9.5 / 2 - 3; for (let k = 0; k < n; k++) p.word(1040, y + k * 9.5, ['PROVIDE AND INSTALL', 'REFER TO THE SCHEDULE', 'COMPLETE WITH ALL FIXINGS', 'AND CONNECT TO CIRCUIT'][(i + k) % 4], { size: 8 }); if (i === 2) p.light(1000, m, '', { not: true }); else p.box(1000, m, 5, 3); if (codes && i % 3 === 2) p.word(1016, m + 3, i === 2 ? 'D1' : 'B4'); y += n * 9.5 + 9; } };
await sheet('a legend in paragraphs without codes', p => { plan(p); paragraphs(p, false); }, { sure: 24, asked: 0, line: ['legend', 1] });
await sheet('a legend in paragraphs, two of them with a code', p => { plan(p); paragraphs(p, true); }, { sure: 24, asked: 0, line: ['legend', 1] });
await sheet('six lights under one another, close, and the names of rooms in grey in one line', p => { plan(p); downWith(p, ''); ['LIVING ROOM', 'BATHROOM 1', 'KITCHEN', 'MASTER BEDROOM', 'LAUNDRY ROOM', 'STORE ROOM'].forEach((t, i) => p.word(1025, 209 + i * 34, t, GREY)); }, { sure: 27 });
await sheet('six lights under one another, and the names of rooms in one line', p => { plan(p); downWith(p, ['LIVING', 'BATH 1', 'KITCHEN', 'STUDY', 'LAUNDRY', 'STORE'], 48); }, { sure: 27 });
await sheet('six lights under one another, close, and the names of rooms in one line', p => { plan(p); downWith(p, ['LIVING ROOM', 'BATHROOM 1', 'KITCHEN', 'MASTER BEDROOM', 'LAUNDRY ROOM', 'STORE ROOM'], 34); }, { sure: 24, asked: 3, line: ['row', 3] });
await sheet('lights of five kinds in a row down the sheet, and notes beside them', p => { plan(p); list(p, ['D1', 'D2', 'EM1', 'WL1', 'EX1'].map(c => [c, '']), { pitch: 40 }); for (let i = 0; i < 20; i++) p.word(1060, 192 + i * 10, `${i + 1}. ALL LIGHTS SHALL BE DIMMED`, { size: 6 }); }, lone(1));
await sheet('the same, and the notes far apart', p => { plan(p); list(p, ['D1', 'D2', 'EM1', 'WL1', 'EX1'].map(c => [c, '']), { pitch: 40 }); for (let i = 0; i < 12; i++) p.word(1060, 190 + i * 17, `${i + 1}. ALL LIGHTS SHALL BE DIMMED`, { size: 6 }); }, lone(1));
await sheet('the same, with the height of each beside it', p => { plan(p); list(p, ['D1', 'D2', 'EM1', 'WL1', 'EX1'].map((c, i) => [c, `${2200 + i * 100} AFFL`]), { pitch: 40, words: 14 }); }, lone(1));

// ---- when the time is short: tries are counted here instead of seconds ----
// A sensor is twenty strokes of a point, and in a carpet of such strokes half of them are found anywhere. They are to be found all the same, and long before the time is up; and so is the black one that stands on the carpet itself.
if (process.argv.length < 3 || process.argv.slice(2).some(t => 'a sensor on a carpet'.includes(t))) {
  const p = new Plan(), R = random(77), dashes = (x, y, r, n, c = '#139b48') => { for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, b = a + Math.PI / n * 1.2; p.line([[x + r * Math.cos(a), y + r * Math.sin(a)], [x + r * Math.cos(b), y + r * Math.sin(b)]], { c, w: 0.3 }); } };
  for (let i = 0; i < 24000; i++) { const x = 700 + 100 * R(), y = 200 + 90 * R(), a = Math.PI * R(); p.line([[x, y], [x + 1.1 * Math.cos(a), y + 1.1 * Math.sin(a)]], { c: '#c1c1c1', w: 0.1 }); }
  dashes(750, 245, 3, 11, '#000000'); dashes(750, 245, 1.6, 9, '#000000');
  each(12, (x, y) => { dashes(x, y, 3, 11); dashes(x, y, 1.6, 9); p.word(x + 6, y + 2, 'MD1'); p.at.push([x, y]); });
  const s = await read(p), f = findLike(s.S, atPoint(s.S, p.at[3][0] + 3, p.at[3][1], 1.5), { tags: s.tags, lines: s.lines }); let calls = 0; const most = 400, g = search(s.S, f.sym, { tags: s.tags, lines: s.lines, stop: () => ++calls > most }), there = p.at.filter(a => g.hits.some(h => Math.hypot(h.x - a[0], h.y - a[1]) < 1.5)).length;
  ok(f.sym.tag === 'MD1' && f.sym.parts.length === 20, 'a sensor on a carpet: MD1 of 20 strokes', `${f.sym.tag} ${f.sym.parts.length}`);
  ok(g.hits.some(h => h.shape === 'colour' && Math.hypot(h.x - 750, h.y - 245) < 1.5), '  and the black one on the carpet', g.hits.filter(h => h.shape === 'colour').map(h => [h.x, h.y].map(Math.round)).slice(0, 5).join(' '));
  ok(there === 12 && calls <= most, `  all 12 of them, and the search is through`, `${there} of 12, ${calls} looks at the clock, ${g.hits.length} places`);
}
// Where the time does run out, each light found till then is there once, though it was found from several of its strokes and turned both ways.
if (process.argv.length < 3 || process.argv.slice(2).some(t => 'the time is up'.includes(t))) {
  const p = new Plan(); each(160, (x, y) => { p.box(x, y, 5, 5).line([[x - 5, y - 5], [x + 5, y + 5]]).line([[x - 5, y + 5], [x + 5, y - 5]]); p.at.push([x, y]); }, { cols: 20, x0: 60, y0: 60, dx: 40, dy: 60 });
  const s = await read(p), f = findLike(s.S, atPoint(s.S, p.at[3][0] + 5, p.at[3][1], 3), { tags: s.tags, lines: s.lines }); let twice = 0, some = 0;
  for (const most of [2, 4, 8, 16]) { let calls = 0; const g = search(s.S, f.sym, { tags: s.tags, lines: s.lines, stop: () => ++calls > most }), at = new Set(g.hits.map(h => `${Math.round(h.x)},${Math.round(h.y)}`)); if (calls > most && g.hits.length) some++; twice += g.hits.length - at.size; }
  ok(some > 1 && !twice, 'the time is up: each light that was found is there once', `${twice} of them more than once, ${some} searches cut short`);
}

// ---- the one that was tapped is like no other ----
await sheet('the only one of its kind', p => { each(24, (x, y) => p.light(x, y, '', { not: true })); p.line([[800, 303], [808, 303], [804, 296], [800, 303]]); p.at.push([804, 301]); }, { own: '', tap: () => [804, 303], says: 'Nothing else is drawn like the one you picked. Pick another one, or drag a box round it.' });

console.log(bad ? `\n${bad} of ${n} failed` : `\n${n} of ${n} right`); process.exit(bad ? 1 : 0);
