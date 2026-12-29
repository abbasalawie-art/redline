// Review stamps: where they go on a set of sheets, what is drawn on them, and that their date stays. Everything in here is made up.
// Usage: node tests/stamp-test.mjs   (-v for every check; writes tests/out/stamped.pdf for a look)
import fs from 'node:fs';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { inkMap, inkIn, spots, placeOf, onBlock, takenBy } from '../app/js/stampspot.js';
import { buildShapes } from '../app/js/shapes.js';
import { drawStamp, stampWords, weighty, initReviewStamp } from '../app/js/review-stamp.js';
import { makeFont } from '../app/js/text.js';
import { hashId } from '../app/js/assets.js';
import { exportPdf, importPdf } from '../app/js/pdf-export.js';
import { reader } from '../app/js/foreign.js';
import { addDays, dayText, today } from '../app/js/days.js';

const here = new URL('.', import.meta.url), font = makeFont(PDFLib);
fs.mkdirSync(new URL('out/', here), { recursive: true });
let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const words = a => a.items.filter(i => i.t === 'text').map(i => i.s);

/** A sheet `w` x `h` points with these boxes drawn on, looked at at 640 pixels, on paper of this grey. */
function sheet(w, h, k, boxes, { paper = 255, ink = 90, sw = 200, sh = 88 } = {}) {
  const z = 640 / Math.max(w, h), W = Math.round(w * z), H = Math.round(h * z), d = new Uint8ClampedArray(W * H * 4).fill(paper);
  for (const [x, y, bw, bh] of boxes) for (let j = Math.floor(y * z); j < Math.min(H, Math.ceil((y + bh) * z)); j++) for (let i = Math.floor(x * z); i < Math.min(W, Math.ceil((x + bw) * z)); i++) d.fill(ink, (j * W + i) * 4, (j * W + i) * 4 + 3);
  return { map: inkMap(d, W, H), w, h, k, sw: sw * k, sh: sh * k };
}
/** The four lines round the title block, which is empty inside but for its number: a stamp would fit in there. */
const frame = ([x, y, w, h]) => [[x, y, w, 2], [x, y + h - 2, w, 2], [x, y, 2, h], [x + w - 2, y, 2, h]];
/** A piece of the sheet full of lines, with less room between them than a stamp needs, and more paper than ink. */
const busy = (x, y, w, h) => Array.from({ length: Math.ceil(h / 24) }, (_, i) => [x, y + i * 24, w, 6]);
const W = 1190, H = 842, block = [W - 150, 0, 150, H], plan = [260, 200, 600, 420], NUMBER = { u: 0.93, v: 0.95 };

// ---- 1. what is drawn where ------------------------------------------------------------------------------------
{
  const s = sheet(W, H, 1, [plan]);
  ok(inkIn(s.map, W, H, { x: 300, y: 300, w: 100, h: 100 }) === 1 && inkIn(s.map, W, H, { x: 20, y: 20, w: 100, h: 100 }) === 0, 'what is drawn on and what is not');
  ok(inkIn(sheet(W, H, 1, [plan], { paper: 225, ink: 60 }).map, W, H, { x: 20, y: 20, w: 100, h: 100 }) === 0, 'the grey of a scan is paper');
  const z = 640 / W, w = 640, h = Math.round(H * z), m = inkMap(new Uint8ClampedArray(w * h * 4).fill(255), w, h, [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }]);
  ok(inkIn(m, W, H, { x: 0.12 * W, y: 0.12 * H, w: 50, h: 50 }) === 1 && inkIn(m, W, H, { x: 0.5 * W, y: 0.12 * H, w: 50, h: 50 }) === 0, 'a markup counts as drawn on');
}
{
  // A count over the whole sheet and a cable run round it leave room for a stamp between them; the inside of a cloud is none.
  const m = (type, more) => ({ id: 'a', page: 0, k: 1, color: '#16a34a', width: 1.5, opacity: 1, type, ...more }), taken = x => takenBy(x.type, buildShapes(x, font, null), 6), hits = (bs, x, y) => bs.some(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  const count = taken(m('count', { size: 1, label: 'D1', pts: [[40, 40], [W - 40, 40], [40, H - 40], [W - 80, H - 40]] })), run = taken(m('path', { fontSize: 10, pts: [[30, 30], [W - 30, 30], [W - 30, H - 30]] })), slant = taken(m('arrow', { p1: { x: 100, y: 100 }, p2: { x: 700, y: 700 }, head: 'open' }));
  ok(hits(count, 40, 40) && hits(count, 40, H - 40) && hits(count, W - 66, H - 40) && !hits(count, W / 2, H / 2) && !hits(count, W / 2, 40), 'a count takes up its ticks and its number');
  ok(hits(run, W / 3, 30) && hits(run, W - 30, H / 3) && !hits(run, W / 2, H / 2), 'a cable run the way it goes'); ok(hits(slant, 400, 400) && !hits(slant, 650, 150), 'a line aslant');
  ok(hits(taken(m('cloud', { rect: { x: 100, y: 100, w: 400, h: 300 } })), 300, 250), 'a cloud with all that is in it');
}
// ---- 2. one place for all, and aside where that is taken --------------------------------------------------------
{
  const set = [sheet(W, H, 1, [block, plan]), sheet(W, H, 1, [block, plan, [20, 20, 200, 120]]), sheet(W, H, 1, [block, plan]), sheet(W, H, 1, [[20, 20, 700, 290], [20, 400, 700, 260]])], got = spots(set, { avoid: NUMBER });
  ok(got.every(g => g.clear && !g.moved) && new Set(got.map(g => `${g.x},${g.y}`)).size === 1, `one place that is clear on all: ${got[0].x},${got[0].y}`);
  ok(got[0].x + 200 < W - 150, 'not in the title block');
  const hand = { x: 30, y: 30, w: 200, h: 88 }, kept = spots(set, { want: placeOf({ w: W, h: H, k: 1 }, hand) });
  ok(kept[0].x === 30 && kept[0].y === 30 && !kept[0].moved && !kept[2].moved, 'the place chosen by hand');
  ok(kept[1].moved && kept[1].clear && kept[3].moved && kept[3].clear, `moved aside where something is drawn there: ${JSON.stringify(kept)}`);
  // By hand it may touch a line: it would hide next to nothing.
  const line = spots([sheet(W, H, 1, [[30, 74, 200, 0.5]])], { want: placeOf({ w: W, h: H, k: 1 }, { x: 30, y: 72, w: 200, h: 88 }) })[0]; ok(line.moved || line.clear, 'one that touches a line is not called lying over something');
}
{
  // In a long set every sheet is asked: what stands on each fourth one only is not to be missed.
  const long = Array.from({ length: 200 }, (_, i) => sheet(W, H, 1, [block, plan, ...(i % 4 === 3 ? [[20, 20, 200, 120], [820, 20, 200, 120]] : [])])), t = performance.now(), got = spots(long, { avoid: NUMBER }), ms = Math.round(performance.now() - t);
  ok(got.every(g => g.clear && !g.moved), `one place that is clear on all of 200 sheets: ${got[0].x},${got[0].y}, ${got.filter(g => g.moved).length} moved`); ok(ms < 3000, `in ${ms} ms`);
  if (process.argv.includes('-v')) console.log(`      200 sheets in ${ms} ms`);
}
// ---- 3. a title block that is empty inside ----------------------------------------------------------------------------
{
    // 260 wide: a stamp fits in it. What is free of the drawing is a strip at the bottom left.
  const wide = [W - 260, 0, 260, H], lines = [...frame(wide), [W - 200, 790, 100, 30]], at = { u: 0.9, v: 0.95 }, room = spots([1, 2].map(() => sheet(W, H, 1, [...lines, ...busy(0, 0, 930, 700)])), { avoid: at });
  ok(room.every(g => g.clear && g.x + 200 < W - 260), `an empty field of the title block is not a clear place: ${room[0].x},${room[0].y}`);
  const left = spots([1, 2].map(() => sheet(W, H, 1, [...lines, ...busy(0, 0, 930, H)])), { avoid: at }); ok(left.every(g => g.clear && g.x > W - 260 && g.x + 200 <= W), `unless there is no other: ${left[0].x},${left[0].y}`);
  const flat = [0, H - 110, W, 110], low = spots([1, 2].map(() => sheet(W, H, 1, [...frame(flat), [W - 80, H - 60, 50, 20], ...busy(0, 0, 900, 700)])), { avoid: { u: 0.95, v: 0.95 } }); ok(low.every(g => g.clear && g.y + 88 < H - 110), `the same with one along the bottom, whose strip at the side is free to use: ${low[0].x},${low[0].y}`);
  ok(onBlock({ w: W, h: H }, { x: 1000, y: 750, w: 100, h: 50 }, NUMBER) === 2 && onBlock({ w: W, h: H }, { x: 1100, y: 50, w: 80, h: 50 }, NUMBER) === 1 && onBlock({ w: W, h: H }, { x: 50, y: 50, w: 100, h: 50 }, NUMBER) === 0 && onBlock({ w: W, h: H }, { x: 50, y: 50, w: 100, h: 50 }, null) === 0, 'in its corner, on its strip, elsewhere, unknown');
}
// ---- 4. sheets of more than one size, and full ones --------------------------------------------------------------------
{
  const got = spots([sheet(W, H, 1, [block, plan]), sheet(W * 2, H * 2, 2, [plan.map(v => v * 2), block.map(v => v * 2)])], { avoid: NUMBER });
  ok(Math.abs(got[1].x - got[0].x * 2) < 1 && Math.abs(got[1].y - got[0].y * 2) < 1, 'the same place to the eye on a sheet of twice the size');
  const tall = spots([sheet(H, W, 1, [[100, 300, 600, 600]]), sheet(W, H, 1, [plan])]); ok(tall.every(g => g.clear), 'an upright sheet among them');
  const full = spots([sheet(W, H, 1, busy(0, 0, W, H)), sheet(W, H, 1, [plan])], {}); ok(!full[0].clear && !full[0].moved && full[0].x >= 0 && full[0].y >= 0 && full[0].x + 200 <= W && full[0].y + 88 <= H && full[1].clear, 'a full sheet: it says so, and the stamp is still on the sheet');
  const tight = spots([sheet(W, H, 1, [plan]), sheet(W, H, 1, [...busy(0, 0, W, 500), ...busy(0, 583, W, 259)])]); ok(tight[1].clear && tight[1].moved && tight[1].y > 485 && tight[1].y + 88 < 584, `where it only just fits is better than over something: ${JSON.stringify(tight[1])}`);
  const small = spots([sheet(180, 80, 1, [])], {}); ok(small.length === 1 && Number.isFinite(small[0].x) && !small[0].clear, 'a sheet smaller than the stamp');
  ok(!spots([], {}).length, 'no sheets');
}
// ---- 5. what is drawn on it ----------------------------------------------------------------------------------------------
const base = { title: 'REVIEWED', color: '#1d4ed8', firm: '', name: '', date: '', job: '', rev: '', note: '', sign: null };
{
  ok(words(drawStamp(font, base)).join() === 'REVIEWED', 'what is not known is left out, not shown empty');
  const who = { firm: 'Example Engineers', name: 'M. Tester', date: '2026-12-24', job: 'EX1001' }, usual = drawStamp(font, { ...base, ...who }), long = drawStamp(font, { ...base, ...who, title: 'REVIEWED WITH COMMENTS' });
  ok(usual.w === 200 && usual.h > 78 && usual.h < 98 && long.h < 105, `the usual size: ${usual.w} x ${usual.h}, on two lines ${long.h}`);
  ok(words(usual).includes('24 Dec 2026'), 'the date in words');
  const sign = { aspect: 3, strokes: [[[0, 0], [1, 1]], [[0.5, 0.5]]] }, signed = drawStamp(font, { ...base, title: 'APPROVED FOR CONSTRUCTION', firm: 'Example Engineers', name: 'M. Tester', date: '2026-12-24', job: 'EX1001', rev: 'C', note: 'Checked against the design only. Dimensions to be confirmed on site.', sign });
  ok(signed.h <= 150, `with a signature and words no higher than 150: ${signed.h}`);
  const all = { ...base, title: 'A TITLE THAT GOES ON AND ON AND WILL NOT FIT ON ONE LINE OR ON TWO', firm: 'An Example Firm With A Very Long Name Indeed And Partners Pty Ltd', name: 'Somebody With A Remarkably Long Double-Barrelled Name', date: '2026-12-24', job: 'EX1001', rev: 'C', note: 'word '.repeat(300), sign }, a = drawStamp(font, all);
  ok(a.items.filter(i => i.t === 'text').every(i => { const w = font.width(i.s, i.size, i.bold); return i.x - w / 2 >= 0 && i.x + w / 2 <= a.w && i.y - i.size / 2 >= 0 && i.y + i.size / 2 <= a.h; }), 'all the lettering stays inside');
  ok(words(a).join(' ').split('word').length === 301, 'and says all of it');
  ok(drawStamp(font, { ...base, title: 'Ελλάδα 日本' }).items.length > 1 && drawStamp(font, { ...base, title: '' }).items.length > 1, 'letters the font has not, and no title');
  ok(stampWords({ ...base, name: 'A. Smith', date: '2026-12-24', rev: 'C' }) === 'REVIEWED\nA. Smith, 24 Dec 2026\nRevision C', 'its words');
  ok(weighty({ title: 'NOT APPROVED' }) && weighty({ title: 'Approved' }) && weighty({ title: 'REVIEWED', sign }) && !weighty(base) && !weighty({ title: 'REVISE AND RESUBMIT' }), 'which are asked about once more');
}
// ---- 6. the date stays, whatever the clock says ------------------------------------------------------------------------------
{
  const D = Date, app = { ui: { h() {} }, assets: { hashId }, font, on() {}, markups: [], me: { name: 'M. Tester', firm: 'Example Engineers', is: x => x === 'M. Tester' }, job: { now: { number: 'EX1001', rev: '' } }, prefs: { tools: { stamp: { lib: 'a:1' } } }, savePrefs() {} };
  initReviewStamp(app);
  const put = () => { const e = app.reviewStamp.entry('review:reviewed'); return { m: { id: 'STAMP' + 'X'.repeat(11), page: 0, type: 'stamp', k: 1, sym: e.asset, name: e.name, nw: e.w, nh: e.h, rect: { x: 40, y: 40, w: e.w, h: e.h }, rot: 0, tint: null, opacity: 1, ...e.more }, a: e.make }; };
  const day = today(), one = put(), src = new Uint8Array(fs.readFileSync(new URL('revu-like.pdf', here)));
  ok(one.m.rs.date === day && words(one.a).includes(dayText(day)), `placed today it says ${dayText(day)}`);
  const out = await exportPdf(PDFLib, src, [one.m], { font, author: 'M. Tester', assets: new Map([[one.a.id, one.a]]), registry: {} });
  fs.writeFileSync(new URL('out/stamped.pdf', here), out);
  const late = D.now() + 7 * 864e5;
  globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [late])); } static now() { return late; } };
  try {
    const then = put(); ok(then.m.rs.date === addDays(day, 7) && words(then.a).includes(dayText(addDays(day, 7))) && then.m.sym !== one.m.sym, `a week on a new one says ${dayText(addDays(day, 7))}`);
    const back = await importPdf(PDFLib, out), m = back.markups.find(x => x.id === one.m.id), a = back.assets.find(x => x.id === one.a.id);
    ok(m && m.rs.date === day && a && words(a).includes(dayText(day)) && m.says === one.m.says, 'the one from last week still says its own day when the file is opened');
    const again = await importPdf(PDFLib, await exportPdf(PDFLib, back.baseBytes, back.markups, { font, author: 'M. Tester', assets: new Map(back.assets.map(x => [x.id, x])), registry: back.foreign ? back.foreign.registry : {} }));
    ok(again.markups[0].rs.date === day && words(again.assets.find(x => x.id === again.markups[0].sym)).includes(dayText(day)), 'and when that is saved again');
  } finally { globalThis.Date = D; }
  // What Revu gets: one stamp, made of lines and lettering.
  const doc = await PDFLib.PDFDocument.load(out, { updateMetadata: false }), N = PDFLib.PDFName.of, list = doc.getPages()[0].node.Annots(), mine = Array.from({ length: list.size() }, (_, i) => reader(PDFLib, doc.context, doc.context.lookup(list.get(i)))).filter(r => r.text('NM') === one.m.id);
  ok(mine.length === 1 && mine[0].name('Subtype') === 'Stamp' && mine[0].text('Subj') === 'REVIEWED' && mine[0].text('T') === 'M. Tester', `one annotation, a stamp called by what it says: ${mine.map(r => r.name('Subtype') + ' ' + r.text('Subj'))}`);
  ok(/^REVIEWED\s+Example Engineers\s+M\. Tester, \d+ \w{3} \d{4}\s+Job EX1001$/.test(mine[0].text('Contents')), `all its words in the comments column: ${JSON.stringify(mine[0].text('Contents'))}`);
  const pictures = d => doc.context.enumerateIndirectObjects().filter(([, o]) => o.dict && o.dict.get(N('Subtype')) === N('Image')).length, plain = await PDFLib.PDFDocument.load(src, { updateMetadata: false }), before = plain.context.enumerateIndirectObjects().filter(([, o]) => o.dict && o.dict.get(N('Subtype')) === N('Image')).length;
  ok(pictures() === before, 'and no picture in it');
}
console.log(`${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
