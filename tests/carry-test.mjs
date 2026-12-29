// Checks the sums behind "Bring markups to a new revision":  node tests/carry-test.mjs
// Which sheet is which, how far a plan moved judged by the words on it, and moving a markup by the answer.
import { sheetNo, nameOf, matchPages, numberInText, wordsFrom, wordsInCommon, strongest, planShift, shiftAt, lineUp, place, resize, targetOf, copies, stillOpen } from '../app/js/carry.js';

let failed = 0;
const ok = (cond, what) => { if (!cond) failed++; console.log(`${cond ? 'ok   ' : 'FAIL '} ${what}`); };
const near = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;
const is = (got, want, what) => ok(JSON.stringify(got) === JSON.stringify(want), `${what}${JSON.stringify(got) === JSON.stringify(want) ? '' : ` (got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)})`}`);

// A made-up sheet in PDF space (origin bottom left): rooms on a plan, and a title block bottom right.
const W = 2384, H = 1684, flat = [1, 0, 0, -1, 0, H], quarter = [0, 1, 1, 0, 0, 0];      // the view transforms pdf.js gives for /Rotate 0 and 90
const text = (str, x, y, size = 12) => ({ str, transform: [size, 0, 0, size, x, y] });
const shx = (str, x, y, w = 80, h = 12) => ({ subtype: 'Square', titleObj: { str: 'AutoCAD SHX Text' }, contentsObj: { str }, rect: [x, y, x + w, y + h] });
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const rooms = Array.from({ length: 40 }, (_, i) => [`ROOM ${i + 1}.${String(i * 7 % 10)}`, 120 + rnd() * 1500, 450 + rnd() * 1100]);
const title = [['EXAMPLE APARTMENTS', 1969, 240], ['GROUND FLOOR', 1969, 205], ['SCALE', 1969, 165], ['1:100 @ A1', 2014, 165], ['DRAWING No.', 1969, 125], ['E101', 2044, 118, 26], ['CLIENT', 1969, 260], ['CHECKED', 1969, 60]];
const sheet = (dx = 0, dy = 0, list = rooms, to = flat) => wordsFrom([...list.map(([s, x, y]) => text(s, x + dx, y + dy)), ...title.map(([s, x, y, z]) => text(s, x, y, z))], [], to);
const A1 = { w: W, h: H };
const box = (x, y, w = 40, ht = 30) => ({ x, y, w, h: ht });
const at = (fit, b) => shiftAt(fit.ps, b, fit.W, fit.H, fit.sheet);

// ---- names and numbers
is(['E101 - GROUND FLOOR', 'E-101', 'E101_B', '24015-E-101 Lighting', 'Ground floor', 'PAGE1', 'NOTES @ A1', 'M2.04', null].map(sheetNo), ['E101', 'E101', 'E101', 'E101', null, null, null, 'M204', null], 'sheet numbers out of names');
is(nameOf({ label: 'E102', titles: ['Layout1', 'E102 - POWER [REV B]'] }), { name: 'E102 - POWER [REV B]', no: 'E102', keys: ['E102', 'E102POWER'] }, 'a name without the clutter and the revision');
is(nameOf({ titles: ['Model', 'Page 3', { toString: 1 }, null] }), { name: null, no: null, keys: [] }, 'only clutter is no name');

const P = (no, ...keys) => ({ no, keys });
const pairs = r => r.map(x => [x.page, x.to, x.guess]);
is(pairs(matchPages([P('E101'), P('E102'), P('E201')], [P('E300'), P('E102'), P('E101'), P('E201')], [0, 1, 2])), [[0, 2, false], [1, 1, false], [2, 3, false]], 'sheets found by number in another order');
is(pairs(matchPages([P('E101'), P('E102'), P('E103')], [P('E101'), P('E103')], [0, 1, 2])), [[0, 0, false], [1, -1, true], [2, 1, false]], 'a sheet that is gone is left out, not guessed');
is(pairs(matchPages([P(null), P(null), P(null)], [P(null), P(null), P(null), P(null)], [1, 2])), [[1, 1, true], [2, 2, true]], 'nothing to go by: by place, and marked as a guess');
is(pairs(matchPages([P('E101'), P(null)], [P('E001'), P('E101'), P(null)], [0, 1])), [[0, 1, false], [1, 2, true]], 'by place counts from the nearest sheet that was found');
is(pairs(matchPages([P(null)], [P(null)], [0])), [[0, 0, false]], 'one sheet on each side is not a guess');
is(pairs(matchPages([P('E101')], [P('E102')], [0])), [[0, -1, true]], 'one sheet on each side with another number is not taken for the same');
is(pairs(matchPages([P(null, 'GROUNDLIGHTING'), P(null, 'ROOFPLAN')], [P(null, 'ROOFPLAN'), P(null, 'GROUNDLIGHTING')], [0, 1])), [[0, 1, false], [1, 0, false]], 'by name when there are no numbers');
is(pairs(matchPages([{ no: 'E101', keys: [] }, { no: null, keys: [], textNo: 'E102' }], [{ no: null, keys: [], textNo: 'E102' }, { no: null, keys: [], textNo: 'E101' }], [0, 1])), [[0, 1, false], [1, 0, false]], 'a bookmark on one side, the number on the sheet on the other');
is(pairs(matchPages([P('E1'), P('E101', 'E101PART1'), P('E101', 'E101PART2')], [P('E101', 'E101PART1'), P('E101', 'E101PART2')], [2])), [[2, 1, false]], 'the same number twice: the name decides');
is(pairs(matchPages([P('E101'), P('E101')], [P('E300'), P('E101'), P('E101')], [1])), [[1, 2, true]], 'the same number twice and no names: in order, as a guess');
is(numberInText(sheet(), W, H), 'E101', 'the number printed in the title block');
is(numberInText(wordsFrom([text('SEE E102', 100, 50), text('E101', 2044, 118, 26), text('DB12', 500, 900, 14)], [], flat), W, H), 'E101', 'not a reference to another sheet');
is(numberInText(wordsFrom([text('GPO 10A DB-L1 CCT 12', 2000, 100), text('L1', 900, 900, 40)], [], flat), W, H), null, 'not a board or a circuit on the plan');
is(numberInText(wordsFrom([text('Drawing No. E-101', 1960, 120)], [], flat), W, H), 'E101', 'with its caption on the same line');
is(numberInText(wordsFrom([text('J2045', 2000, 300, 30), text('E101', 2044, 118, 26)], [], flat), W, H, new Set(['J2045'])), 'E101', 'nor a job number known to be one');

// ---- the shift
let fit = lineUp(sheet(), sheet(43, -27), A1, A1);
let s = at(fit, box(600, 600));
ok(fit.s === 1 && fit.turn === 0 && near(s.dx, 43) && near(s.dy, 27) && s.how === 'near', `the plan moved: ${s.dx}, ${s.dy} (${s.how})`);
s = at(fit, box(2030, H - 140, 80, 30));
ok(near(s.dx, 0) && near(s.dy, 0), `a cloud in the title block stays (${s.dx}, ${s.dy})`);
s = at(fit, box(1850, H - 420));
ok(near(s.dx, 43) && near(s.dy, 27), `near the title block but not in it: goes with the plan (${s.dx}, ${s.dy}, ${s.how})`);
s = at(lineUp(sheet(), sheet(), A1, A1), box(600, 600));
ok(s.dx === 0 && s.dy === 0 && s.how === 'near', 'nothing moved');

// A detail that moved on its own.
const detail = Array.from({ length: 6 }, (_, i) => [`DETAIL ${i + 1}`, 1750 + (i % 3) * 150, 1000 + (i > 2 ? 300 : 0)]);
fit = lineUp(sheet(0, 0, [...rooms, ...detail]), wordsFrom([...rooms.map(([t, x, y]) => text(t, x, y)), ...detail.map(([t, x, y]) => text(t, x - 80, y + 60)), ...title.map(([t, x, y, z]) => text(t, x, y, z))], [], flat), A1, A1);
s = at(fit, box(1900, H - 1150));
ok(near(s.dx, -80) && near(s.dy, -60), `a detail moved by itself takes its markup along (${s.dx}, ${s.dy})`);
s = at(fit, box(700, 700));
ok(near(s.dx, 0) && near(s.dy, 0), 'while the plan beside it stays');

// Some labels were edited or nudged.
const nudged = rooms.map(([t, x, y], i) => (i % 4 === 0 ? [t, x + 30 * rnd(), y - 25 * rnd()] : i % 7 === 0 ? [`${t} NEW`, x, y] : [t, x, y]));
s = at(lineUp(sheet(), sheet(43, -27, nudged), A1, A1), box(800, 700));
ok(near(s.dx, 43) && near(s.dy, 27), 'a quarter of the labels nudged about does not matter');

// Few words.
fit = lineUp(wordsFrom(rooms.slice(0, 3).map(([t, x, y]) => text(t, x, y)), [], flat), wordsFrom(rooms.slice(0, 3).map(([t, x, y]) => text(t, x + 43, y - 27)), [], flat), A1, A1);
s = at(fit, box(600, 600));
ok(s.dx === 0 && s.dy === 0 && s.how === 'none', 'three words are too few to go by: no shift, and it says so');
s = at(lineUp(wordsFrom(rooms.slice(0, 4).map(([t, x, y]) => text(t, x, y)), [], flat), wordsFrom(rooms.slice(0, 4).map(([t, x, y]) => text(t, x + 43, y - 27)), [], flat), A1, A1), box(600, 600));
ok(near(s.dx, 43) && s.how !== 'none', `four are enough (${s.how})`);

// Repeated words.
const same = rooms.map(([, x, y]) => ['BED 1', x, y]);
is(wordsInCommon(sheet(0, 0, same), sheet(43, -27, same)).length, title.length, 'words that are there more than once are not used');
s = at(lineUp(sheet(0, 0, same), sheet(43, -27, same), A1, A1), box(600, 600));
ok(s.dx === 0 && s.dy === 0, 'a plan with nothing but repeated words: no shift');
s = at(lineUp(sheet(0, 0, [...same, ...rooms.slice(0, 9)]), sheet(43, -27, [...same, ...rooms.slice(0, 9)]), A1, A1), box(600, 600));
ok(near(s.dx, 43) && near(s.dy, 27), 'a few words of its own among the repeated ones are enough');
is(wordsInCommon(wordsFrom([text('DB1', 10, 10), text('DB1', 10.3, 10)], [], flat), wordsFrom([text('DB1', 20, 10)], [], flat)).length, 1, 'a word drawn twice on one spot counts once');

// No text at all, and things that are not what they should be.
fit = lineUp([], [], A1, A1);
s = at(fit, box(600, 600));
ok(s.how === 'none' && s.dx === 0 && s.dy === 0 && !fit.sized, 'no text at all: no shift');
is(wordsFrom([null, {}, { str: 5, transform: [1] }, { str: 'X', transform: [1, 0, 0, 1, NaN, 0] }, text('  ', 1, 1)], [null, {}, { subtype: 'Square', titleObj: {}, contentsObj: { str: 'x' }, rect: [0, 0, 1, 1] }, { subtype: 'Square', titleObj: { str: 'AutoCAD SHX Text' }, contentsObj: { str: 'x' } }], flat), [], 'odd values are passed over');
ok(strongest([]) === null && planShift([], W, H) === null, 'nothing in, nothing out');

// The plan's own lettering is only lines, so the title block has all the words, and it stays put whatever the plan does.
fit = lineUp(sheet(0, 0, []), sheet(0, 0, []), A1, A1);
is([box(1690, 1190, 140, 140), box(1390, 890, 420, 320), box(490, 290, 420, 320)].map(b => at(fit, b).how), ['none', 'none', 'none'], 'the title block does not say where the plan is, however near');
is([box(2030, H - 140, 80, 30), box(1965, H - 250, 170, 26)].map(b => at(fit, b).how), ['near', 'near'], 'only where the title block itself is');

// CAD text only.
const cad = d => wordsFrom([], rooms.map(([t, x, y]) => shx(t, x + d[0], y + d[1])), flat);
s = at(lineUp(cad([0, 0]), cad([43, -27]), A1, A1), box(600, 600));
ok(near(s.dx, 43) && near(s.dy, 27), 'AutoCAD SHX text says it as well');

// ---- a page turned by 90 degrees
const turnedPage = { w: H, h: W };
fit = lineUp(sheet(0, 0, rooms, quarter), sheet(43, -27, rooms, quarter), turnedPage, turnedPage);
s = at(fit, box(600, 900));
ok(fit.turn === 0 && near(s.dx, -27) && near(s.dy, 43), `both pages turned: the shift is as it looks on screen (${s.dx}, ${s.dy})`);
// Old upright, new turned: in PDF space (x, y) is at (x, H - y) on the old page and at (y, x) on the new one.
fit = lineUp(sheet(), sheet(43, -27, rooms, quarter), A1, turnedPage);
{
  const m = { type: 'rect', rect: { x: 500, y: H - 900, w: 60, h: 40 }, k: 2, width: 4 };                       // PDF x 500 to 560, y 860 to 900
  place(m, fit, A1);
  const v = shiftAt(fit.ps, m.rect, fit.W, fit.H, fit.sheet), x = m.rect.x + v.dx, y = m.rect.y + v.dy;
  ok(fit.turn > 0 && near(x, 860 - 27) && near(y, 500 + 43) && near(m.rect.w, 40) && near(m.rect.h, 60), `only the new page turned: the box turns with it (${fit.turn} quarter turns, at ${x.toFixed(1)}, ${y.toFixed(1)})`);
  // Words 260 wide and 40 high round (630, 70), with the line Revu gave them.
  const note = turn => { const n = { type: 'callout', tip: { x: 400, y: 300 }, box: { ax: 500, ay: 60, w: 260 }, lead: [[480, 60], [500, 60]], k: 2, width: 4 }; place(n, { turn, s: 1, look: 1 }, A1, { x: 500, y: 50, w: 260, h: 40 }); return n; };
  is([1, 2, 3].map(note).map(n => [n.box.ax + 130, n.box.ay + 10]), [[H - 70, 630], [W - 630, H - 70], [70, W - 630]], 'words on a turned page stay level, with their middle where it was on the plan');
  ok(!note(1).lead && note(0).lead && near(note(1).tip.x, H - 300) && near(note(1).tip.y, 400), 'their line finds its own way to the box, from the same tip');
}

// ---- another sheet size
const small = (list, f) => wordsFrom(list.map(([t, x, y, z = 12]) => text(t, x * f, y * f, z * f)), [], [1, 0, 0, -1, 0, H * f]);
fit = lineUp(small([...rooms, ...title], 1), small([...rooms, ...title], 0.5), A1, { w: W / 2, h: H / 2 });
ok(near(fit.s, 0.5, 1e-9) && near(fit.look, 0.5, 1e-9) && !fit.sized, `A1 printed on A3: half the size (${fit.s})`);
s = at(fit, box(300, 300));
ok(near(s.dx, 0) && near(s.dy, 0), 'and no shift on top of it');
// The plan redrawn at 1:50 on the same paper, 100 to the right.
const twice = wordsFrom([...rooms.map(([t, x, y]) => text(t, x * 2 - 100, y * 2 - 900)), ...title.map(([t, x, y, z]) => text(t, x, y, z))], [], flat);
fit = lineUp(sheet(), twice, A1, A1);
ok(near(fit.s, 2, 0.001) && fit.look === 1 && !!fit.plain, `the plan at twice the scale on the same paper (${fit.s})`);
{
  const [, x, y] = rooms[5], m = { type: 'text', box: { ax: x, ay: H - y, w: 80 }, k: 2, width: 2, fontSize: 24 };
  place(m, fit, A1);
  const v = at(fit, box(m.box.ax, m.box.ay));
  ok(near(m.box.ax + v.dx, x * 2 - 100, 0.5) && near(m.box.ay + v.dy, H - (y * 2 - 900), 0.5) && m.fontSize === 24 && m.box.w === 80, 'a note goes to its room and keeps its lettering');
  s = shiftAt(fit.plain.ps, box(2030, H - 140, 80, 30), W, H, null);
  ok(s.how === 'near' && s.dx === 0, 'the title block is still told apart');
}
fit = lineUp([], [], A1, { w: W / 2, h: H / 2 });
ok(fit.sized && near(fit.s, 0.5, 1e-9), 'another size and no text: sized with the paper, and said so');
fit = lineUp([], [], A1, { w: 1000, h: 1000 });
ok(fit.sized && fit.s === 1, 'another shape and no text: left as it is, and said so');
fit = lineUp(sheet(), wordsFrom([...rooms, ...title].map(([t, x, y, z]) => text(t, x + 60, y + 10, z)), [], [1, 0, 0, -1, 0, H + 50]), A1, { w: W + 100, h: H + 50 });
s = at(fit, box(600, 600));
ok(!fit.sized && fit.s === 1 && near(s.dx, 60) && near(s.dy, 40), 'a little more paper round the same drawing is only a shift');

// Lots of words, quickly.
{
  const many = Array.from({ length: 5000 }, (_, i) => [`W${i}`, rnd() * W, rnd() * H]), t0 = performance.now();
  fit = lineUp(sheet(0, 0, many), sheet(12, 5, many), A1, A1);
  for (let i = 0; i < 100; i++) s = at(fit, box(rnd() * W, rnd() * 1200));
  const ms = performance.now() - t0;
  ok(ms < 4000 && near(s.dx, 12), `5000 words and 100 markups in ${Math.round(ms)} ms`);
}

// ---- moving markups
{
  const m = { type: 'dim', p1: { x: 100, y: 100 }, p2: { x: 300, y: 100 }, mpp: 0.02, k: 2, width: 3, fontSize: 20 };
  resize(m, 0.5);
  ok(m.p2.x === 150 && near((m.p2.x - m.p1.x) * m.mpp, 4, 1e-9) && m.k === 1 && m.fontSize === 10, 'a length still reads the same on a smaller sheet');
  // What only markups out of Revu carry has to go along too.
  const pen = { type: 'pen', pts: [[100, 100], [200, 100]], more: [[[300, 100], [400, 100]]], k: 1, width: 3 };
  const call = () => ({ type: 'callout', tip: { x: 100, y: 100 }, box: { ax: 300, ay: 100, w: 80, h: 40 }, lead: [[280, 100], [300, 100]], k: 1, width: 2, fontSize: 20, pad: 6 }), c1 = call(), c2 = call();
  resize(pen, 0.5); resize(c1, 0.5); resize(c2, 2, 1);
  is([pen.pts, pen.more], [[[50, 50], [100, 50]], [[[150, 50], [200, 50]]]], 'every stroke of a pen mark');
  is([c1.lead, c1.box, c1.pad], [[[140, 50], [150, 50]], { ax: 150, ay: 50, w: 40, h: 20 }, 3], 'the line, the box and the margin of a callout');
  is([c2.lead, c2.box, c2.pad, c2.tip], [undefined, { ax: 600, ay: 200, w: 80, h: 40 }, 6, { x: 200, y: 200 }], 'words that keep their size: their line finds its own way');
  const cp = { type: 'cloudplus', rect: { x: 0, y: 0, w: 100, h: 100 }, bump: 2, width: 2, boxWidth: 6, k: 1 }, len = { type: 'dim', p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 }, off: -30, k: 1 }, lg = { type: 'legend', at: { x: 40, y: 40 }, size: 20, k: 2 }, tick = { type: 'count', pts: [[10, 10]], size: 1.4, k: 2 };
  for (const x of [cp, len, lg, tick]) resize(x, 0.5);
  is([cp.bump, cp.boxWidth, len.off, lg.size, tick.size, tick.k], [1, 3, -15, 10, 1.4, 1], 'the bumps of a cloud, the line round its note, the offset of a length, the letters of a legend; a tick only by k');
  const st = { type: 'stamp', rect: { x: 100, y: 100, w: 20, h: 20 }, nw: 20, nh: 20, k: 2 };
  resize(st, 2, 1);
  is(st.rect, { x: 210, y: 210, w: 20, h: 20 }, 'a symbol keeps its size when only the plan is larger');
}
is(targetOf({ type: 'callout', tip: { x: 5, y: 6 } }, box(0, 0)), { x: 5, y: 6, w: 0, h: 0 }, 'a callout belongs where its tip is');
{
  const src = [{ id: 'AAAAAAAAAAAAAAAA', group: 'GGGGGGGGGGGGGGGG', type: 'rect', rect: { x: 1 } }, { id: 'BBBBBBBBBBBBBBBB', group: 'GGGGGGGGGGGGGGGG', type: 'count', pts: [[1, 2]] }, { id: 'CCCCCCCCCCCCCCCC', type: 'legend', of: ['BBBBBBBBBBBBBBBB'], names: { AAAAAAAAAAAAAAAA: 'x' } }];
  const c = copies(src);
  ok(c.every((m, i) => m.id !== src[i].id) && c[0].group === c[1].group && c[0].group !== src[0].group, 'copies: ids of their own, the group stays a group');
  ok(c[2].of[0] === c[1].id && c[2].names[c[0].id] === 'x', 'and what refers to a copied markup refers to the copy');
  c[0].rect.x = 9;
  ok(src[0].rect.x === 1 && src[0].id === 'AAAAAAAAAAAAAAAA', 'the originals are left alone');
}

{
  // A count that Redline made: what is open on it goes along, or its number would look sure on the new revision.
  const alike = { by: 'redline', n: 3, open: [{ x: 10, y: 20, kind: 'size', page: 0, r: 4 }, { x: 30, y: 40, kind: 'loose', page: 2 }, { x: 1, y: 1, kind: 'loose', page: 5 }, { x: 2, y: 2, kind: 'loose', page: 5 }], missed: ['E103 (a scan)'] }, keep = JSON.stringify(alike);
  const got = stillOpen(alike, 0, (p, o) => (p === 5 ? null : { page: p + 1, x: o.x + 100, y: o.y }), p => `E10${p + 1}`);
  is(got, { by: 'redline', n: 3, open: [{ x: 110, y: 20, kind: 'size', page: 1, r: 4 }, { x: 130, y: 40, kind: 'loose', page: 3 }], missed: ['E103 (a scan)', 'E106 (2 places not checked)'] }, 'places go where their sheets go, and a sheet that does not come along is named');
  ok(JSON.stringify(alike) === keep, 'what the old revision says is left alone');
  is(stillOpen({ by: 'redline', n: 3 }, 0, () => null, String), { by: 'redline', n: 3, open: [] }, 'nothing open, nothing said');
}

console.log(failed ? `${failed} FAILED` : 'all good');
process.exit(failed ? 1 : 0);
