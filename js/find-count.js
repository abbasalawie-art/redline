// Count a symbol: tap one downlight, and Redline finds every other one on the sheet or in the whole drawing. The sure ones are
// counted, the doubtful ones are asked about, and what comes out is a Count like any other: ticks, total, legend, report.
// An electrician orders fittings by it. So everything it finds is sure, or a question, or a sentence; never silence.
//
//   strokes.js        the lines of a sheet, from the drawing steps of the PDF
//   alike.js          the same strokes again, moved, turned or mirrored; alike-pair.js: which code belongs to which
//   alike-picture.js  places that look alike, for scans: never counted unseen
//
//   app.alike = { ready, showing, start(), tap(p), box(rect), close(), resume(count), handOn(gone, left) }
// The words and the sum are at the top, without the app, so that they can be tried without a screen.
import { icon } from './icons.js';
import { el } from './render-svg.js';
import { newId } from './tools.js';
import { madeNow } from './shapes.js';
import { COLORS } from './tooldefs.js';
import { keptSteps } from './snap-lines.js';
import { readPieces, SEG, ARC, RING, FILL, TEXT } from './strokes.js';
import { Sheet, atPoint, loneLine, inBox, finding1, searching, sizing, slowly, sortHits, tagsOf, linesOf } from './alike.js';
import { REACH, gap, isGrey } from './alike-pair.js';
import { boxOf, findPicture, inkOf } from './alike-picture.js';
import { STOPPED, whileOpen } from './work.js';
import { unlessPressed } from './panel-parts.js';
import { inPart } from './counted.js';

const FAR = 3, TENTH = 0.1;            // "far apart": more than 3 codes without their symbol, and more than a tenth of all
const r2 = v => Math.round(v * 100) / 100;

// ---- what is said about it -------------------------------------------------

/**
 * What is said about the number, and nothing but this decides it (SPEC 3.3).
 *   pairs    [{ hit, sure }] places with our code      alone   hits without it, each with `state`: 'sure' | 'ask' | 'other'
 *   codes    our code with no symbol                   answers Map: hit or word → false, true, or how many fittings it is
 *   written  how often the code stands on the plan, if that is more than what is in the lists
 * Gives { counted, toCheck, matched, alike, written, state, over }; state is
 *   'agree'     nothing to check                        'check'   some to check
 *   'apart'     many codes have no symbol yet: no number to believe in
 *   'few'       hardly any is drawn like the picked one, and the code is written much more often
 *   'noCode'    there is no code to compare with        'tooSmall' what looks alike is chance
 * over: more are counted than are written. alike: how many are drawn like the picked one, asked about or not.
 */
export function sum({ pairs = [], alone = [], codes = [], answers = new Map(), written = 0 }) {
  let counted = 0, toCheck = 0, matched = 0, sure = 0, alike = 0; const marked = new Map();
  const take = (said, state) => { if (said !== undefined) { counted += Number(said); return Number(said) > 0; } if (state === 'sure') { counted++; sure++; return true; } if (state === 'ask') toCheck++; return false; };
  for (const p of pairs) { if (take(answers.get(p.hit), p.sure ? 'sure' : 'ask')) matched++; alike++; }
  for (const h of alone) { if (h.kind === 'tag' && h.state === 'ask') marked.set(h.tag, (marked.get(h.tag) || 0) + 1); take(answers.get(h), h.state); if (h.state !== 'other' && h.kind !== 'hand' && h.kind !== 'old') alike++; }
  for (const t of codes) if (take(answers.get(t), 'ask')) matched++;
  written = Math.max(written, pairs.length + codes.length);
  const some = answers.size > 0, gap = written - matched;
  // Most of them with one and the same code beside them are no dots: picked in a legend that does not say what they are called.
  const state = (!sure && !some && toCheck - Math.max(0, ...marked.values()) > 100) || alike > 1000 ? 'tooSmall'
    : written && alike <= 3 && written >= 3 * Math.max(1, alike) && toCheck ? 'few'
    : written && toCheck && gap > FAR && gap > TENTH * written ? 'apart'
    : !written ? 'noCode' : toCheck ? 'check' : 'agree';
  return { counted, toCheck, matched, alike, written, state, over: written > 0 && counted > written };
}

/** The sum in words: { number: null if there is none to believe in, ask: how many to check, says, warn }. */
export function headline(s, { own = '', names = false, elsewhere = 0, scan = false } = {}) {
  const times = s.written === 1 ? 'once' : `${s.written} times`, more = elsewhere ? ` (${elsewhere} more in the legend and in notes)` : '';
  if (s.state === 'tooSmall') return { number: null, ask: 0, says: 'This symbol is too small to tell apart from dots and dashes. Count it one by one.', warn: '' };
  if (s.state === 'few') return { number: null, ask: 0, says: `${s.alike > 1 ? `Only ${s.alike} are` : 'Nothing else is'} drawn like the one you picked, but ${own} is written ${times}.${more}`, warn: '' };
  if (s.state === 'apart') return { number: null, ask: 0, says: `${own} is written ${times}. ${!s.matched ? 'None of them is sure yet' : s.matched === 1 ? '1 has its symbol beside it' : `${s.matched} have their symbol beside them`}.${more}`, warn: '' };
  if (own && elsewhere && !s.written && !s.counted) return { number: 0, ask: s.toCheck, says: `Here ${own} is only in the legend or in notes.`, warn: '' };
  const none = names ? 'Nearly every one has another word beside it' : 'There is no code beside this symbol';
  return {
    number: s.counted, ask: s.toCheck,
    says: scan || s.over ? '' : s.written ? `${own} is written ${times}.${more}` : s.alike === 1 ? 'Nothing else is drawn like the one you picked. Pick another one, or drag a box round it.' : `${none}: types that are drawn alike are counted together.`,
    warn: s.over ? `That makes ${s.counted}, more than the ${s.written} times ${own} is written. Some may be counted twice.` : '',
  };
}
/** The buttons at the foot, the one to go on with first. `tried`: another one was tried already, and none finds more. */
export function buttons(s, { own = '', tried = false } = {}) {
  const make = label => ({ key: 'make', label }), check = { key: 'check', label: `Check ${s.toCheck}` }, count = make(`Count ${s.counted}${s.toCheck ? `, leave out ${s.toCheck}` : ''}`);
  if (s.state === 'tooSmall') return [{ key: 'single', label: 'Count one by one' }];
  if (s.state === 'few' && !tried) return [{ key: 'another', label: `Start from another ${own}` }, count];
  return s.toCheck ? [check, count] : [count];
}

const allOf = n => (n === 2 ? 'Both sheets' : `All ${n} sheets`);
const NUMBER = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'], number = n => NUMBER[n] || String(n);
const TIMES = f => (f === 2 ? 'Twice the size' : f === 0.5 ? 'Half the size' : f > 1 ? `${r2(f)} times the size` : `${Math.round(f * 100)}% of the size`);
/**
 * What is odd about a place, in words (SPEC 3.4).
 *   l   { kind, tag, rival, times, tags: the words beside them, look: what its lines are like, n: how many touch, elsewhere: the name of the sheet if it is not the one that was tapped }
 */
export const question = (l, own) => { const t = odd(l, own); return /[.?…]$/.test(t) ? t : `${t}.`; };
function odd(l, own) {
  const tags = [...new Set(l.tags || [])].filter(Boolean), few = `${tags.slice(0, 3).join(', ')}${tags.length > 3 ? ' …' : ''}`, marked = l.tag || (tags.length === 1 && tags[0] !== own ? tags[0] : '');
  switch (l.kind) {
    case 'same': return own ? `Marked ${own}` : 'The same symbol';
    case 'away': return `${own} stands a little away from it`;
    case 'rival': return `The same symbol, a ${l.rival || 'different code'} is nearer`;
    case 'untag': return `The same symbol, without ${own} beside it`;
    case 'loose': return `${own} is written there, but no such symbol is beside it`;
    case 'touch': return l.n ? `${number(l.n)} touch here. Count one or ${number(l.n).toLowerCase()}?` : 'Some touch here. Count one, or one for each?';
    case 'tag': return `The same symbol, marked ${l.tag || few}`;
    case 'named': return few ? `The same symbol, with words beside it: ${few}` : 'The same symbol, with words beside it';
    case 'more': return `With something more in it${marked ? `, marked ${marked}` : ''}`;
    case 'less': return `With something missing${marked ? `, marked ${marked}` : ''}`;
    case 'colour': return `In another colour${marked ? `, marked ${marked}` : ''}`;
    case 'line': return `The same symbol, in ${/^(dashed|solid|thinner|thicker)$/.test(l.look) ? l.look : 'other'} lines${marked ? `, marked ${marked}` : ''}`;
    case 'legend': return 'In the legend';
    case 'row': return 'With a line of words beside it, as in a legend';
    case 'size': return l.elsewhere ? `${TIMES(l.times || 1)} on ${l.elsewhere}. A plan at another scale, or an enlarged view of the same ones` : `${TIMES(l.times || 1)}. An enlarged view may show the same ones again`;
    case 'looks': return 'Looks alike';
    case 'hand': return 'Added by you';
    case 'old': return 'Counted before, but not found now';
    default: return 'Only a part is alike';
  }
}
/**
 * What becomes of the counts of that name that are there already, sheet by sheet: [{ page, text, gone, stays }].
 *   old  [[page, ticks], …]    now  Map: page → ticks of the new one    searched  Set of pages; only on those is a count ever taken away
 */
export function oldLines({ old, now, searched, nameOf }) {
  const was = new Map(); for (const [i, n] of old) was.set(i, (was.get(i) || 0) + n);
  return [...new Set([...was.keys(), ...now.keys()])].sort((a, b) => a - b).map(i => {
    const a = was.get(i) || 0, b = now.get(i) || 0;
    if (!searched.has(i)) return a ? { page: i, text: `${nameOf(i)} has a count of ${a} from before. It was not searched and stays as it is.`, gone: false, stays: true } : null;
    return a || b ? { page: i, text: `${nameOf(i)}: ${a} becomes ${b}`, gone: a > 0 && !b, stays: false } : null;
  }).filter(Boolean);
}

// ---- in the app ------------------------------------------------------------

const MOST = 2.5e6;                    // drawing steps of a sheet: with more an iPad runs out of memory
const MANY = 200000;                   // pieces of a sheet from which on searching takes long enough to say so
const TRIES = 5;                       // "Start from another D1": so many other places
const A_PICTURE = 'This sheet is a picture, not lines. Drag a box round one symbol: Redline looks for places that look like it, and you check each one.';
const tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const wait = ms => new Promise(r => setTimeout(r, ms));

export function initFindCount(app) {
  const { h } = app.ui;
  const runs = new WeakMap();          // drawing → what is being counted on it. It lives as long as the drawing is open and its pages are as they were
  let run = null;                      // the one of the drawing in view
  let walk = null;                     // { list, i, back } while "Check" goes from place to place
  let kept = null;                     // the lines of the sheet read last. They take up a lot of room, so there is only ever one
  let turn = 0;                        // goes up with every tap that starts something: what was begun before stops
  const up = () => !!run && run.up, shows = () => up() && run.sum.state !== 'tooSmall', tap0 = () => (app.look.pc ? 'Click' : 'Tap');

  // ---- reading a sheet -------------------------------------------------------
  /** The steps the page was drawn by. pdf.js has them from drawing it; asking again takes seconds on a large sheet, and as much memory once more. */
  async function stepsOf(page, stale) {
    for (let idle = 0; page._intentStates && idle < 300;) {
      if (stale()) throw STOPPED;
      const drawing = app.el.layer.classList.contains('loading'), steps = !drawing && keptSteps(page);
      if (steps) return steps;
      await wait(40); if (!drawing) idle += 40;
    }
    return page.getOperatorList({ annotationMode: 0 });
  }
  /** { page, heavy } or { page, S, tags, lines, scan, picture }: the pieces of a sheet, and its words. */
  const read = (i, stale) => whileOpen(app.doc.pdf, () => readNow(i, stale));
  async function readNow(i, stale) {
    const doc = app.doc, set = doc.layers || null, { pdf } = doc;
    if (kept && kept.pdf === pdf && kept.page === i && kept.set === set) return kept;
    const page = await pdf.getPage(i + 1), here = i === doc.pageIndex, steps = here ? await stepsOf(page, stale) : await page.getOperatorList({ annotationMode: 0 });
    try {
      if (stale()) throw STOPPED;
      if (steps.fnArray.length > MOST) return { page: i, heavy: true };
      const oc = await (app.layers.renderOptions(pdf).optionalContentConfigPromise || pdf.getOptionalContentConfig()), vp = page.getViewport({ scale: 1 }), T = vp.transform, at = (x, y) => [T[0] * x + T[2] * y + T[4], T[1] * x + T[3] * y + T[5]];
      const P = await readPieces({ steps, OPS: app.pdfjs.OPS, vp, shows: what => oc.isVisible(what), stop: stale });
      if (!P || stale()) throw STOPPED;
      // Words that AutoCAD drew as lines stand in notes nobody sees.
      const notes = (await app.annotsOf(i, pdf)).filter(a => a && a.subtype === 'Square' && a.titleObj && a.titleObj.str === 'AutoCAD SHX Text' && Array.isArray(a.rect)).map(a => {
        const [x1, y1] = at(a.rect[0], a.rect[1]), [x2, y2] = at(a.rect[2], a.rect[3]);
        return { text: (a.contentsObj && a.contentsObj.str) || '', x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
      });
      if (stale()) throw STOPPED;
      const large = P.picArea > 0.35 * vp.width * vp.height, tags = tagsOf(P, notes); for (const t of tags) t.page = i;
      const s = { pdf, page: i, set, P, S: new Sheet(P), tags, lines: linesOf(P, notes), scan: large && P.n - P.words.length < 400, picture: large };
      if (here) kept = s;
      return s;
    } finally { if (!here && app.doc === doc) app.viewer.letGo(page); }
  }
  const letGoOfLines = () => { if (!up() && app.tool !== 'alike') kept = null; };

  // ---- searching -------------------------------------------------------------
  /** What was found, with the number of its sheet on each place, and the same symbol at another size. */
  async function complete(s, sym, f, breath) {
    await slowly(sizing(s.S, sym, f, { lines: s.lines, budget: app.look.pc ? 4000 : 2500 }), breath);
    for (const x of [...f.hits, ...f.big.map(b => b.hit)]) x.page = s.page;
    f.ask(null);
    return { f, hand: [], cut: !!f.cut, picture: s.picture, why: '' };
  }
  const stopFor = stale => async () => { await tick(); if (stale()) throw STOPPED; };
  /** What is said over everything while a search takes longer, with Stop: then one can tap another symbol. It is taken away by who put it there, also if the search was given up meanwhile. */
  function cover(text, stale) {
    const veil = app.work.cover(() => { turn++; }), put = t => { if (!stale()) veil.put(t); }, soon = setTimeout(put, 250, text);
    return { put: t => { clearTimeout(soon); put(t); }, off: () => { clearTimeout(soon); veil.off(); } };
  }

  async function begin({ at = null, rect = null }) {
    const my = ++turn, doc = app.doc, page = doc.pageIndex, stale = () => my !== turn || app.doc !== doc, breath = stopFor(stale), veil = cover('Reading the lines of this sheet…', stale), quiet = veil.off;
    try {
      const s = await read(page, stale);
      if (s.heavy) { quiet(); return app.ui.alert('Too many lines to search', 'This sheet has millions of lines. Count it one by one.'); }
      if (s.scan) { if (!at) return await scanned(page, rect, stale, veil); quiet(); return askForBox(); }
      const ids = at ? atPoint(s.S, at.x, at.y, Math.max(3, 14 / app.viewer.view.scale)) : inBox(s.S, [rect.x, rect.y, rect.x + rect.w, rect.y + rect.h], 0.6);
      const single = at ? ids.line : loneLine(s.P, ids);
      if (!ids.length || (at && ids.words && !single)) { quiet(); return app.ui.toast(at ? `No lines there. ${tap0()} the symbol itself, or drag a box round it.` : 'No lines in that box.'); }
      if (single) { quiet(); return app.ui.toast(`That is a single line. ${tap0()} the symbol itself, or drag a box round it.`); }
      if (s.P.n > MANY) { veil.put('Searching this sheet…'); await wait(30); }
      const odds = [], f = await slowly(finding1(s.S, ids, { tags: s.tags, lines: s.lines, odds }), breath);
      if (!f) { quiet(); return app.ui.toast(`No lines there. ${tap0()} the symbol itself, or drag a box round it.`); }
      const k = await complete(s, f.sym, f, breath);
      quiet();
      setUp(fresh(doc, page, { sym: f.sym, own: f.own, names: f.names, odds }), k);
    } catch (e) {
      if (e !== STOPPED && !stale()) { console.error(e); quiet(); app.ui.toast('The lines of this sheet could not be read'); }
    } finally { quiet(); }
  }
  const fresh = (doc, from, more) => ({
    doc, from, size: doc.bytes && doc.bytes.length, sym: null, own: '', names: false, odds: [], scan: false, all: false, sheets: new Map(), answers: new Map(), moved: new Map(), before: new Map(), byHand: [],
    left: 0, name: more.names ? '' : more.own || '', color: freeColour(), replace: true, others: false, bySheet: true, up: true, busy: 0, note: '', tried: false, armed: true, ...more,
  });
  /** Marks that were added by hand before another one was tried stay, on every sheet. */
  const keep = (r, i, k) => { if (k.hand) k.hand.push(...r.byHand.filter(q => q.page === i)); r.sheets.set(i, k); };
  function setUp(r, k) {
    runs.set(r.doc, r); run = r; walk = null;
    keep(r, r.from, k);
    reckon(); show(); inSight();
    (body.closest('.sheet-body') || body).scrollTop = 0;
  }
  const askForBox = () => { app.ui.toast(A_PICTURE); tell(A_PICTURE); };

  /** A scan has no lines: a cut-out of its picture is slid over the sheet. It can tell shapes apart, not a letter from another, so nothing of it is counted unseen. */
  async function scanned(page, rect, stale, veil) {
    const doc = app.doc, p = await doc.pdf.getPage(page + 1), vp1 = p.getViewport({ scale: 1 });
    // About 150 dots an inch, but no more than Safari can draw in one picture
    const z = Math.min(150 / 72, Math.sqrt(16e6 / (vp1.width * vp1.height)), 60 / Math.max(6, Math.min(rect.w, rect.h)));
    veil.put('Looking for places that look alike…');
    const vp = p.getViewport({ scale: z }), c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await whileOpen(doc.pdf, () => p.render({ canvasContext: x, viewport: vp, annotationMode: 0 }).promise);
    if (stale()) throw STOPPED;
    const pic = inkOf(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); c.width = c.height = 0;
    const cut = [rect.x * z, rect.y * z, (rect.x + rect.w) * z, (rect.y + rect.h) * z], bad = boxOf(pic, cut), wider = 'Drag the box a little wider, so that more of the symbol is in it.';
    if (bad) { veil.off(); return app.ui.toast(bad === 'small' ? wider : 'No lines in that box.'); }
    const hits = await findPicture(pic, cut, { need: 0.68, stop: stale });
    if (stale()) throw STOPPED;
    veil.off();
    if (hits.length > 400) return app.ui.alert('Too much looks like that', wider);
    const looks = hits.map(q => ({ kind: 'looks', state: 'ask', page, x: q.x / z, y: q.y / z, tag: '', box: [(q.x - q.w / 2) / z, (q.y - q.h / 2) / z, (q.x + q.w / 2) / z, (q.y + q.h / 2) / z] }));
    const home = looks.find(q => q.x > rect.x && q.x < rect.x + rect.w && q.y > rect.y && q.y < rect.y + rect.h);
    if (home) home.home = true;
    const r = fresh(doc, page, { sym: { size: Math.hypot(rect.w, rect.h) / 2.6, parts: [] }, scan: true, own: '' });
    if (home) r.answers.set(home, true);                                     // the one the box was drawn round
    return setUp(r, { f: { pairs: [], alone: looks, codes: [], written: 0, elsewhere: 0, ask: () => {} }, looks: true, hand: [], cut: false, picture: false, why: '' });
  }

  /** The other sheets, one after the other. The numbers grow meanwhile, and one can go on drawing. */
  async function everywhere() {
    const r = run, { doc } = r, n = doc.pageCount, { left } = r;
    if (r.busy) return;
    const done = await app.work.run('Counting', async job => {
      const stale = () => job.stopped || r.left !== left || runs.get(doc) !== r, breath = stopFor(stale);
      r.all = true;
      for (let i = 0; i < n; i++) {
        if (r.sheets.has(i)) continue;
        r.busy = i + 1; refill();
        job.say(`Searching sheet ${i + 1} of ${n}…`, i, n);
        try {
          await breath();
          const s = await read(i, stale);
          if (s.heavy || s.scan) { r.sheets.set(i, { why: s.heavy ? 'too many lines' : 'a scan' }); continue; }
          const until = performance.now() + 6000, late = () => performance.now() > until; let cut = false;
          const f = await slowly(searching(s.S, r.sym, { tags: s.tags, lines: s.lines, odds: r.odds, stop: () => (cut ||= late()) }), breath), k = await complete(s, r.sym, f, breath);
          keep(r, i, { ...k, cut: k.cut || cut });
        } catch (e) {
          if (e === STOPPED || stale()) return null;
          console.warn('a sheet could not be searched', e);
          r.sheets.set(i, { why: 'could not be read' });
        }
      }
      return true;
    }, { into: workBox });
    r.busy = 0;
    // Stopped by the person: as before. Stopped because another drawing came up: it goes on when this one is back.
    r.half = !done && r.left !== left && r.all;
    if (!done && !r.half) r.all = false;
    refill();
    if (r.half && run === r) goOnWithAll();                                  // it is back already
  }
  /** One long job at a time: if another has begun meanwhile, it is this sheet alone again. */
  function goOnWithAll() { run.half = false; if (app.work.on) { run.all = false; refill(); } else everywhere(); }

  /** The one that was tapped is drawn as hardly any other. So from other places where the code is written: whichever finds most is kept. */
  async function another() {
    const r = run, { doc } = r, my = ++turn, stale = () => my !== turn || app.doc !== doc || run !== r, breath = stopFor(stale), found = f => f.pairs.length;
    const veil = cover(`Starting from another ${r.own}…`, stale), wholeSet = r.all;
    let best = null, tries = 0;
    try {
      for (const page of [r.from, ...scope().filter(i => i !== r.from)]) {
        const k = r.sheets.get(page); if (!k || k.why || tries >= TRIES) continue;
        const codes = k.f.codes; if (!codes.length) continue;
        const s = await read(page, stale), seen = [];
        // Not five in a row, which may be the same wrong ones: from all over the sheet.
        for (const t of spread(codes)) {
          if (tries >= TRIES) break;
          const ids = beside(s, t); if (!ids || seen.some(o => o.some(i => ids.includes(i)))) continue;
          seen.push(ids); tries++;
          const odds = [], f = await slowly(finding1(s.S, ids, { tags: s.tags, lines: s.lines, odds, own: r.own }), breath);
          if (f && found(f) > (best ? found(best.f) : found(k.f))) best = { f, s, odds };
        }
      }
      if (best) {
        const { f, s, odds } = best, next = fresh(doc, s.page, { sym: f.sym, own: r.own, odds, name: r.name, color: r.color, replace: r.replace, tried: true, byHand: [...r.byHand.filter(q => !r.sheets.has(q.page)), ...[...r.sheets.values()].flatMap(k => k.hand || [])], note: `Started from another ${r.own}: ${found(f)} found.` }), k = await complete(s, f.sym, f, breath);
        veil.off();
        setUp(next, k);
        if (app.doc.pageIndex !== s.page) await app.goPage(s.page);
        if (wholeSet && run === next) await everywhere();
        return;
      }
      r.tried = true; r.note = `No other ${r.own} finds more. Check the places one by one, or count them by hand.`;
      refill();
    } catch (e) { if (e !== STOPPED && !stale()) { console.error(e); app.ui.toast('The lines of this sheet could not be read'); } } finally { veil.off(); }
  }
  /** The first, the last, the middle one, then those between. */
  function* spread(list) { const had = new Set(); for (let step = list.length - 1 || 1; ; step /= 2) { for (let x = 0; x <= list.length - 1; x += step) { const i = Math.round(x); if (!had.has(i)) { had.add(i); yield list[i]; } } if (step < 1) return; } }
  /** The pieces of what is drawn beside a word, or null. */
  function beside({ S, P }, t) {
    let near = -1, d = REACH;
    S.each(t.box[0] - REACH - 10, t.box[1] - REACH - 10, t.box[2] + REACH + 10, t.box[3] + REACH + 10, i => { if (P.kind[i] >= TEXT || isGrey(P.styles[P.style[i]].color) || P.at[i * 8 + 6] > 60) return false; const g = gap(P.box(i), t.box); if (g < d) { d = g; near = i; } return false; });
    if (near < 0) return null;
    const k = near * 8, ids = atPoint(S, P.at[k + 4] + (P.kind[near] === RING ? P.at[k + 7] : 0), P.at[k + 5], 3);
    return ids.length && !ids.line && !ids.words ? ids : null;
  }

  // ---- what counts -----------------------------------------------------------
  /** The sheets that are in question: the one that was tapped on, or all. */
  const scope = () => (run.all ? [...run.sheets.keys()].sort((a, b) => a - b) : [run.from]);
  const nameOf = i => { const { number: no } = app.sheets.label(i), twin = no && twins().get(no).length > 1; return no ? (twin ? `${no} (page ${i + 1})` : no) : app.sheets.nameOf(i); };
  /** How a sheet stands under `missed`, or stood there before its title block was read. */
  const named = i => [`${nameOf(i)} (`, `Page ${i + 1} (`];
  const twins = () => { const by = new Map(); for (let i = 0; i < app.doc.pageCount; i++) { const { number: no } = app.sheets.label(i); if (no) by.set(no, [...(by.get(no) || []), i]); } return by; };

  /** Put what was found into lines, and count. Everything on the screen comes from here. */
  function reckon() {
    const r = run, on = scope().map(i => [i, r.sheets.get(i)]).filter(([, k]) => !k.why), plain = on.filter(([, k]) => !k.looks).map(([, k]) => k.f), hand = on.flatMap(([, k]) => k.hand);
    const lines = sortHits(plain, r.own, { names: r.names }), item = q => ({ it: q, x: q.x, y: q.y, box: q.box, page: q.page, n: 1, home: q.home });
    const looks = on.filter(([, k]) => k.looks).flatMap(([, k]) => k.f.alone);
    if (looks.length) lines.push({ key: 'looks', kind: 'looks', state: 'ask', tag: '', items: looks.map(item) });
    // What was put there by hand, now or in the count that this one takes the place of, unless it is found by now
    const solid = new Map(on.map(([i]) => [i, []])), reach = Math.max(6, r.sym.size * 1.3); for (const l of lines) for (const e of l.items) if (l.state !== 'other' || r.answers.get(e.it)) solid.get(e.page).push(...(e.group || [e]));
    const free = q => !solid.get(q.page).some(e => Math.hypot(e.x - q.x, e.y - q.y) < reach), own = hand.filter(free); for (const q of own) solid.get(q.page).push(q);
    // An old tick beside a code whose symbol is not found answers for that code: one light is one question, and the tick will stand where it stood.
    const lone = lines.filter(l => l.kind === 'loose').flatMap(l => l.items), took = new Set(), old = before(solid).filter(q => {
      if (!free(q)) return false;
      const e = lone.find(c => c.page === q.page && !took.has(c) && gap([q.x, q.y, q.x, q.y], c.box) < REACH); if (!e) return true;
      took.add(e); if (!r.moved.has(e.it)) r.moved.set(e.it, [q.x, q.y]); return false;
    });
    if (own.length) lines.push({ key: 'hand', kind: 'hand', state: 'sure', tag: '', items: own.map(item) });
    if (old.length) lines.push({ key: 'old', kind: 'old', state: 'ask', tag: '', items: old.map(item) });
    r.lines = lines; r.items = new Map();
    for (const l of lines) for (const e of l.items) {
      e.line = l;
      const to = r.moved.get(e.it); if (to) [e.x, e.y] = to;
      else if (e.group && e.n > 1) { e.x = e.group.reduce((t, q) => t + q.x, 0) / e.n; e.y = e.group.reduce((t, q) => t + q.y, 0) / e.n; }
      r.items.set(e.it, e);
    }
    const all = on.map(([, k]) => k.f), tally = f => f.reduce((t, k) => t + k, 0);
    r.sum = sum({ pairs: all.flatMap(f => f.pairs), alone: [...all.flatMap(f => f.alone), ...own, ...old], codes: all.flatMap(f => f.codes), answers: r.answers, written: tally(all.map(f => f.written)) });
    r.elsewhere = tally(all.map(f => f.elsewhere));
    r.by = new Map(on.map(([i]) => [i, 0])); for (const e of r.items.values()) r.by.set(e.page, r.by.get(e.page) + ticks(e));
  }
  /** The ticks of the count that will be replaced, one object for each as long as the search goes on: the answers hang on it. Also those that were still open from the last time. */
  function before(pages) {
    const r = run, out = [];
    for (const m of goes()) for (const [x, y, page] of [...m.pts.map(p => [p[0], p[1], m.page]), ...((m.alike && m.alike.open) || []).filter(o => o.kind === 'old').map(o => [o.x, o.y, o.page ?? m.page])]) {
      if (!pages.has(page)) continue;
      const key = `${page} ${x} ${y}`; if (!r.before.has(key)) r.before.set(key, { kind: 'old', state: 'ask', tag: '', page, x, y, box: [x - 3, y - 3, x + 3, y + 3] });
      out.push(r.before.get(key));
    }
    return [...new Set(out)];
  }
  /** How many fittings a place is counted as. */
  const ticks = e => { const said = run.answers.get(e.it); return said === undefined ? (e.line.state === 'sure' ? 1 : 0) : Number(said); };
  const open = e => e.line.state === 'ask' && run.answers.get(e.it) === undefined;
  const wordsFor = (l, items = l.items) => { const n = new Set(items.map(e => e.n)), page = items[0].page; return question({ ...l, kind: l.key === 'named' ? 'named' : l.key === 'else' ? 'else' : l.kind, tags: items.map(e => (l.kind === 'loose' ? '' : e.it.tag)), n: n.size === 1 ? items[0].n : 0, elsewhere: page === run.from ? '' : nameOf(page) }, run.own); };

  /** The person says what a place is: false, true, or how many. An answer can change what is asked about its neighbours. */
  function say(items, what) {
    for (const e of items) { const w = typeof what === 'function' ? what(e) : what; run.answers.set(e.it, w); if (!w) run.moved.delete(e.it); }
    for (const i of new Set(items.map(e => e.page))) run.sheets.get(i).f.ask(run.answers);
    reckon();
  }

  /** The first of the usual colours that no other count of this drawing has. */
  function freeColour() {
    const used = new Set(app.markups.filter(m => m.type === 'count').map(m => m.color)), mine = app.optionsOf('count').color;
    return !used.has(mine) ? mine : COLORS.map(c => c[0]).find(c => !used.has(c) && !/^#(000000|ffffff|facc15)$/i.test(c)) || mine;
  }

  // ---- on the drawing ----------------------------------------------------------
  function draw() {
    const g = app.el.alike; g.textContent = ''; app.alike.showing = shows();
    if (!up() || !app.doc || run.doc !== app.doc || run.sum.state === 'tooSmall') return;
    const i = app.doc.pageIndex, now = walk && walk.list[walk.i], r = Math.max(4, run.sym.size * 1.3), out = [];
    const ring = (e, how) => {
      const R = r2(e.group && e.n > 1 ? r + Math.max(...e.group.map(q => Math.hypot(q.x - e.x, q.y - e.y))) : r * (e.line.times || 1));
      out.push(el('circle', { cx: r2(e.x), cy: r2(e.y), r: R, class: `al ${how}${now && (e === now || (e.it && e.it === now.it)) ? ' now' : ''}` }));
      if (how === 'ask') { const t = el('text', { x: r2(e.x + R * 0.72), y: r2(e.y - R * 0.72), class: 'al-ask', 'font-size': r2(Math.max(5, r * 0.9)) }); t.textContent = '?'; out.push(t); }
    };
    if (run.rest) for (const e of walk.list) { if (e.page === i) ring(e, e.said === undefined ? 'ask' : e.said ? 'yes' : 'no'); }
    // What only looks like it is marked while its list is open, or while it is gone through.
    else for (const e of run.items.values()) if (e.page === i && (e.line.state !== 'other' || ticks(e) || run.others || (walk && walk.list.some(q => q.it === e.it)))) ring(e, open(e) ? 'ask' : ticks(e) ? 'yes' : 'no');
    if (run.from === i && run.sym.parts.length) out.push(el('path', { d: strokesOf(run.sym, run.sym.cx, run.sym.cy, 1).lines, class: 'al-pick' }));
    g.append(...out);
  }
  /** The strokes that are looked for, as paths: on the sheet, and small in the panel. */
  function strokesOf(sym, cx, cy, f) {
    const X = x => r2(cx + x * f), Y = y => r2(cy + y * f), d = { lines: '', fills: '' };
    for (const p of sym.parts) {
      if (p.kind === SEG) d.lines += `M${X(p.ax)} ${Y(p.ay)}L${X(p.bx)} ${Y(p.by)}`;
      else if (p.kind === RING) { const r = r2(p.e * f); d.lines += `M${X(p.mx - p.e)} ${Y(p.my)}a${r} ${r} 0 1 0 ${r2(2 * r)} 0a${r} ${r} 0 1 0 ${r2(-2 * r)} 0`; }
      else if (p.kind === ARC) { const qx = 2 * p.mx - (p.ax + p.bx) / 2, qy = 2 * p.my - (p.ay + p.by) / 2; d.lines += `M${X(p.ax)} ${Y(p.ay)}Q${X(qx)} ${Y(qy)} ${X(p.bx)} ${Y(p.by)}`; }
      else if (p.kind === FILL) { const u = p.bx - p.ax, v = p.by - p.ay, l = Math.hypot(u, v) || 0.01, rx = r2(2 * l * f), ry = r2(Math.max(0.3, 2 * p.e * f)), t = r2(Math.atan2(v, u) * 180 / Math.PI); d.fills += `M${r2(X(p.mx) - u / l * rx)} ${r2(Y(p.my) - v / l * rx)}A${rx} ${ry} ${t} 1 0 ${r2(X(p.mx) + u / l * rx)} ${r2(Y(p.my) + v / l * rx)}A${rx} ${ry} ${t} 1 0 ${r2(X(p.mx) - u / l * rx)} ${r2(Y(p.my) - v / l * rx)}`; }
    }
    return d;
  }
  function sample() {
    const s = run.sym, W = 44;
    if (!s.parts.length) return h('span', { class: 'al-pic', html: icon(run.rest ? 'tag' : 'alike', 24) });
    const f = (W - 8) / Math.max(4, s.box[2] - s.box[0], s.box[3] - s.box[1]), mx = (s.box[0] + s.box[2]) / 2, my = (s.box[1] + s.box[3]) / 2, d = strokesOf(s, W / 2 - mx * f, W / 2 - my * f, f);
    const letters = s.parts.filter(p => p.kind === TEXT).map(p => `<text x="${r2(W / 2 + (p.mx - mx) * f)}" y="${r2(W / 2 + (p.my - my) * f)}" font-size="${r2(Math.min(20, p.e * f * 1.35))}" text-anchor="middle" dominant-baseline="central">${p.word.replace(/[<&>]/g, '')}</text>`).join('');
    return h('span', { class: 'al-pic', html: `<svg width="${W}" height="${W}" viewBox="0 0 ${W} ${W}" aria-hidden="true"><path class="full" d="${d.fills}"/><path d="${d.lines}"/>${letters}</svg>` });
  }

  /** A press on the sheet while the result is up: takes a mark out or in, or adds one that was missed. */
  function touchMark(p) {
    const i = app.doc.pageIndex, k = run.sheets.get(i), zoom = app.viewer.view.scale, reach = Math.max(run.sym.size * 1.3, 14 / zoom);
    if (!scope().includes(i)) return app.ui.toast(run.all ? 'This sheet has not been searched yet' : `Only ${nameOf(run.from)} was searched. Choose “${allOf(app.doc.pageCount)}” to go on here.`);
    if (k.why) return app.ui.toast(`This sheet was not searched: ${k.why}`);
    const near = [...run.items.values()].filter(e => e.page === i).map(e => [Math.min(...(e.group || [e]).map(q => Math.hypot(q.x - p.x, q.y - p.y)), Math.hypot(e.x - p.x, e.y - p.y)), e]).filter(q => q[0] < reach).sort((a, b) => a[0] - b[0])[0];
    if (near) {
      const e = near[1];
      if (e.line.kind === 'hand') { k.hand.splice(k.hand.indexOf(e.it), 1); reckon(); } else if (e.n > 1) return go([e]); else say([e], !ticks(e));
      return paint();
    }
    const [x, y] = middleOf(i, p);
    // One that stands by a code nobody drew a symbol for, as far as Redline can see: that is the answer to that question, and not one light more.
    const code = [...run.items.values()].filter(e => e.page === i && e.line.kind === 'loose' && open(e)).map(e => [gap([x, y, x, y], e.box), e]).filter(q => q[0] < REACH).sort((a, b) => a[0] - b[0])[0];
    if (code) { run.moved.set(code[1].it, [x, y]); say([code[1]], true); } else { k.hand.push({ kind: 'hand', state: 'sure', tag: '', page: i, x, y, box: [x - 3, y - 3, x + 3, y + 3] }); reckon(); }
    paint();
  }
  /** The middle of what is drawn there, if that is about as large as the symbol; else the point itself. */
  function middleOf(i, p) {
    if (!kept || kept.page !== i || kept.pdf !== app.doc.pdf) return [p.x, p.y];
    const ids = atPoint(kept.S, p.x, p.y, 3); if (!ids.length) return [p.x, p.y];
    const b = ids.map(n => kept.P.box(n)).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]), d = Math.hypot(b[2] - b[0], b[3] - b[1]) / 2;
    return d < run.sym.size * 1.6 && d > run.sym.size * 0.5 ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : [p.x, p.y];
  }

  // ---- the panel -----------------------------------------------------------------
  const part = (cls, tag = 'div') => h(tag, { class: cls });
  const live = h('p', { class: 'unseen', role: 'status' }), head = part('al-head'), notes = part('al-notes'), nameIn = h('input', { type: 'text', class: 'line-in', placeholder: 'Downlight', 'aria-label': 'Name of the count', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  const nameRow = h('label', { class: 'al-name' }, h('span', {}, 'Name'), nameIn), where = part('al-where'), workBox = part('al-work'), asks = part('al-asks'), rest = part('al-rest'), sheetsBox = part('al-by'), oldBox = part('al-oldbox'), pick = part('al-again'), small = part('al-small', 'p'), foot = part('al-end');
  const list = h('div', { class: 'al-list-of' }, notes, nameRow, where, workBox, asks, rest, sheetsBox, oldBox, pick, small), one = h('div', { class: 'al-one', hidden: true });
  const body = h('div', { class: 'alike' }, live, head, list, one, foot);
  const panel = h('section', { id: 'alikepanel', role: 'dialog', 'aria-label': 'Count a symbol', tabindex: '-1', hidden: true },
    h('div', { class: 'al-top' }, h('h2', {}, 'Count a symbol'), h('button', { class: 'tb icon', 'aria-label': 'Close', html: icon('close'), onclick: () => end() })));
  document.getElementById('app').append(panel);
  const aside = h('div', { id: 'alikework', class: 'stage-ui', hidden: true }); app.el.stage.append(aside);          // how far it is, while another panel stands there
  nameIn.addEventListener('input', () => { if (!run) return; run.name = nameIn.value; refill(); });
  nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') nameIn.blur(); });
  small.textContent = 'Check the number before you order from it. It works on drawings plotted from CAD, with the code beside each symbol.';

  const btn = (label, key, onclick, more = {}) => h('button', { type: 'button', class: `btn slim${more.main ? ' primary' : ''}`, 'data-k': key, onclick, ...Object.fromEntries(Object.entries(more).filter(([k]) => k !== 'main')) }, label);

  /** The drawing stands still on the screen while a panel comes or goes, and its view is moved for that a moment later. Whoever moves it waits until then. */
  let still = Promise.resolve();
  const settle = () => { still = new Promise(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 200); }); };
  function show() {
    const was = run; if (!was) return;
    if (panel.hidden && app.ui.panel !== 'alike') settle();
    was.up = true; aside.hidden = true;
    if (app.look.phone) {
      app.ui.closeSheet({ soft: true });
      if (body.parentNode !== panel) panel.append(body);
      if (panel.hidden) { panel.hidden = false; app.ui.panelStands('alike', () => { if (app.look.phone) end(); }); }          // not a phone any more: the window of an iPad was made wide, and it goes to the side
    } else {
      if (!panel.hidden) { panel.hidden = true; app.ui.panelStands('alike'); }
      app.ui.openSheet('Count a symbol', body, { panel: 'alike', onClose: gone });
    }
    paint(); tell();
    app.ui.refresh();
  }
  /** The frame has put the panel away. If nothing stands there now it was the cross; another panel is heard of below. */
  function gone() { queueMicrotask(() => { if (up() && !app.ui.panel) end(); }); }
  function hide() {
    if (!panel.hidden || app.ui.panel === 'alike') settle();
    if (!panel.hidden) { panel.hidden = true; app.ui.panelStands('alike'); } else if (app.ui.panel === 'alike') app.ui.dropPanel('alike');
    app.el.alike.textContent = ''; app.alike.showing = shows();
    tell();
  }
  /** Another panel, or another search, instead of this one: it waits, and the bar of the Count tool leads back to it. */
  function putAway() {
    if (!up()) return;
    run.up = false; walk = null;
    if (run.rest) run = runs.get(app.doc) || null;
    if (run && run.busy) { aside.append(workBox); aside.hidden = false; }
    hide(); app.ui.refresh();
  }
  /** The search is over. */
  function end() {
    if (!run) return;
    const r = run;
    turn++; walk = null; r.up = false;
    if (r.rest) run = runs.get(app.doc) || null; else { runs.delete(r.doc); run = null; if (r.busy) app.work.stop(); }
    aside.hidden = true; hide(); letGoOfLines();
    app.ui.refresh();
  }
  /** What comes next, in the prompt. */
  let hinted = false;
  function tell(text = !up() ? '' : walk ? 'Is the marked one to be counted? Answer in the panel.' : app.tool === 'alike' && run.sum.state !== 'tooSmall' ? `${tap0()} a mark to take it out or in. ${tap0()} anywhere else to add one that was missed.` : '') {
    if (!app.doc || (!text && !hinted)) return;
    hinted = !!text; app.ui.hint(text || null);
  }

  /** On the phone the panel stands on the drawing: at the bottom, or at the left while it lies down. What it leaves free: */
  function free() {
    const w = app.el.stage.clientWidth, tall = app.el.stage.clientHeight, side = !panel.hidden && panel.offsetWidth < w ? panel.offsetWidth : 0;
    return { left: side, width: w - side, height: tall - (panel.hidden || side ? 0 : panel.offsetHeight) };
  }
  /** The symbol that was tapped stays in sight, though a panel stands where it was now. */
  async function inSight() {
    const r = run, q = r.sym; await still; if (run !== r || walk || !up() || r.from !== app.doc.pageIndex) return;
    const home = [...run.items.values()].find(e => e.home), at = home || (q.cx !== undefined ? { x: q.cx, y: q.cy } : null); if (!at) return;
    const v = app.viewer.view, f = free(), x = v.tx + at.x * v.scale, y = v.ty + at.y * v.scale, dx = x < f.left + 40 || x > f.left + f.width - 20 ? f.left + f.width / 2 - x : 0, dy = y > f.height - 40 ? f.height / 2 - y : 0;
    if (dx || dy) app.viewer.setView({ scale: v.scale, tx: v.tx + dx, ty: v.ty + dy }, { settle: true });
  }

  /** Something was found or has changed: count again, and show it if the panel is there. */
  function refill() { if (!run || run.rest) return; reckon(); if (up()) { paint(); if (!walk) tell(); } }
  /** One more sheet has been searched, or the names of the sheets have come, while a button is being pressed: it stays till it is let go, or the press is lost. */
  const paint = () => unlessPressed([body], paintNow);
  function paintNow() {
    if (!up()) return;
    // Whoever goes on with the keys stays on the button it was, though the number on it is another now.
    const held = body.contains(document.activeElement) && document.activeElement.dataset.k;
    app.ui.redraw(body, () => {
      list.hidden = !!walk; one.hidden = !walk; foot.hidden = !!walk;
      if (walk) paintOne(); else paintAll();
    });
    const b = held && body.querySelector(`[data-k="${CSS.escape(held)}"]:not(:disabled)`); if (b && b !== document.activeElement) b.focus({ preventScroll: true });
    if (held && !(b && b.getClientRects().length)) { if (panel.hidden) app.ui.intoPanel(); else panel.focus({ preventScroll: true }); }          // "Check" has gone, and what is asked stands there now: Tab leads to it
    draw();
  }

  function paintAll() {
    const r = run, s = r.sum, line = headline(s, { own: r.own, names: r.names, elsewhere: r.elsewhere, scan: r.scan }), pages = app.doc.pageCount, ks = scope().map(i => r.sheets.get(i));
    head.replaceChildren(sample(), h('div', { class: 'al-sum' },
      line.number === null ? null : h('p', { class: 'al-n' }, h('strong', {}, String(line.number)), h('span', {}, ` counted${line.ask ? `, ${line.ask} to check` : ''}`)),
      line.says ? h('p', {}, line.says) : null, line.warn ? h('p', { class: 'al-warn' }, line.warn) : null));
    const said = [...head.querySelectorAll('.al-sum p')].map(p => p.textContent.replace(/\.?$/, '.')).join(' '); if (live.textContent !== said) live.textContent = said;
    notes.replaceChildren(...[
      r.note,
      r.scan && 'This sheet is a picture. Redline only sees what looks alike and can take one symbol for another: check each one.',
      ks.some(k => k.cut) && (r.all ? `${ks.filter(k => k.cut).length === 1 ? 'One sheet has' : 'Some sheets have'} so many lines that not all of ${ks.filter(k => k.cut).length === 1 ? 'it' : 'each'} was searched. The number may be too low.` : 'This sheet has so many lines that not all of it was searched. The number may be too low.'),
      ks.some(k => k.picture) && 'There is a large picture among the lines. What is drawn in the picture was not searched.',
      r.layers && 'Layers were switched on or off since. Pick the symbol again for a number that goes with them.',
    ].filter(Boolean).map(t => h('p', { class: 'al-note' }, t)));
    if (nameIn.value !== r.name) nameIn.value = r.name;
    nameRow.hidden = s.state === 'tooSmall';
    where.replaceChildren(...(pages > 1 && !r.scan && s.state !== 'tooSmall' ? [h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Where' },
      h('button', { type: 'button', 'aria-pressed': String(!r.all), 'data-k': 'here', onclick: onlyHere }, 'This sheet'),
      h('button', { type: 'button', 'aria-pressed': String(!!r.all), 'data-k': 'all', onclick: () => { if (!r.all) everywhere(); } }, allOf(pages)))] : []));
    if (workBox.parentNode !== list) where.after(workBox);
    paintAsks(); paintSheets(); paintOld(); paintFoot();
    pick.replaceChildren(btn('Pick another symbol', 'again', () => { end(); start(); }));
  }
  function onlyHere() {
    const r = run;
    if (r.busy) app.work.stop();
    r.all = false; r.half = false; refill();
    if (app.doc.pageIndex !== r.from) app.goPage(r.from);
  }

  /** The lines of doubt, and what only looks like it. */
  function paintAsks() {
    const r = run, small0 = r.sum.state === 'tooSmall', lines = small0 ? [] : r.lines, ask = lines.filter(l => l.state === 'ask'), other = lines.filter(l => l.state === 'other'), left = ask.some(l => l.items.some(open));
    const all = (l, what) => { say([...l.items], what); paint(); };
    const row = l => {
      const on = l.items.filter(e => ticks(e)).length, openOnes = l.items.filter(open).length, text = wordsFor(l), n = l.items.length, twos = l.kind === 'touch' && l.items.every(e => e.n === 2);
      const mark = h('i', { class: `al-key ${openOnes ? 'ask' : on ? 'yes' : 'no'}`, 'aria-hidden': 'true' }), ink = l.kind === 'colour' && l.look ? h('i', { class: 'al-ink', 'aria-hidden': 'true' }) : null; if (ink) ink.style.background = l.look;
      const line = h('div', { class: 'al-line' }, mark, h('span', {}, text, ink), h('b', {}, l.state === 'other' || openOnes === n || !on || on === n ? String(n) : `${on} of ${n}`));
      const b = (label, key, go0, about, more = {}) => btn(label, `${key} ${l.key}`, go0, { 'aria-label': `${label}: ${text}`, title: about || null, ...more });
      if (l.state === 'other') return h('li', {}, line, h('div', { class: 'al-do' }, b('Show', 'look', () => go(l.items)), b(on ? 'Leave out' : n === 1 ? 'Count this too' : 'Count these too', 'too', () => all(l, !on))));
      const every = what => !openOnes && l.items.every(e => ticks(e) === what(e));
      return h('li', {}, line, h('div', { class: 'al-do' },
        b(openOnes ? 'Check' : 'Check again', 'check', () => go(l.items)),
        l.kind === 'looks' ? null : l.kind === 'touch' ? [b(n === 1 ? 'One' : 'One each', 'yes', () => all(l, 1), null, { 'aria-pressed': String(every(() => 1)) }), b(!twos ? 'All of them' : n === 1 ? 'Two' : 'Two each', 'two', () => all(l, e => e.n), null, { 'aria-pressed': String(every(e => e.n)) })]
          : b(n === 1 ? 'Yes' : 'Yes to all', 'yes', () => all(l, true), null, { 'aria-pressed': String(every(() => 1)) }),
        b(n === 1 ? 'No' : 'No to all', 'no', () => all(l, false), null, { 'aria-pressed': String(!openOnes && !on) })));
    };
    asks.replaceChildren(...(ask.length ? [h('h3', {}, left ? 'To check' : 'Checked'), h('ul', { class: 'al-list' }, ask.map(row))] : []));
    const n = other.reduce((t, l) => t + l.items.filter(e => !ticks(e)).length, 0);
    rest.replaceChildren(...(other.length ? [h('details', { class: 'al-more', open: r.others, ontoggle: e => { if (r.others !== e.target.open) { r.others = e.target.open; draw(); } } },
      h('summary', { 'data-k': 'others' }, `Not counted: ${n} that ${n === 1 ? 'looks' : 'look'} like it`), h('ul', { class: 'al-list' }, other.map(row)))] : []));
  }

  function paintSheets() {
    const r = run, on = r.all && !r.busy && r.sum.state !== 'tooSmall', has = i => r.sheets.get(i), missed = i => has(i).why, ask = new Map();
    for (const e of r.items.values()) if (open(e)) ask.set(e.page, (ask.get(e.page) || 0) + 1);
    if (!on) return sheetsBox.replaceChildren();
    const both = [...twins()].filter(([, l]) => l.length > 1 && l.some(i => has(i) && !missed(i)));
    const told = ([no, l]) => { const some = l.filter(i => has(i) && !missed(i)), list0 = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`), at = l.map(i => String(i + 1)); return `${no} is there ${l.length === 2 ? 'twice' : `${l.length} times`}, on pages ${list0(at)}. ${some.length < l.length ? `Only page${some.length > 1 ? 's' : ''} ${list0(some.map(i => String(i + 1)))} ${some.length > 1 ? 'are' : 'is'} in this number.` : l.length === 2 ? 'Both are in this number.' : 'All of them are in this number.'}${some.length > 1 ? ' If they show the same lights, count only one of them.' : ''}`; };
    sheetsBox.replaceChildren(h('details', { class: 'al-sheets', open: r.bySheet, ontoggle: e => { r.bySheet = e.target.open; } }, h('summary', { 'data-k': 'sheets' }, 'By sheet'),
      h('ul', {}, scope().map(i => h('li', {}, h('button', { type: 'button', 'aria-current': i === app.doc.pageIndex ? 'true' : null, title: app.sheets.nameOf(i), onclick: () => app.goPage(i) }, h('span', {}, nameOf(i)), h('b', { class: missed(i) ? 'none' : null }, missed(i) ? `not searched: ${missed(i)}` : [r.by.get(i), ask.get(i) && `${ask.get(i)} to check`, has(i).cut && 'not all of it searched'].filter(x => x !== undefined && x !== false).join(', '))))))),
      ...both.map(b => h('p', { class: 'al-note' }, told(b))));
  }

  // ---- the count that is there already ---------------------------------------------
  const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  /** Counts of the same name, on all sheets: made by hand before, or on the drawing as it was. */
  const oldOnes = () => (run.name.trim() ? app.markups.filter(m => m.type === 'count' && same(m.label, run.name)) : []);
  const searched = () => new Set(scope().filter(i => !run.sheets.get(i).why));
  const goes = () => { const on = searched(); return run.replace ? oldOnes().filter(m => on.has(m.page)) : []; };
  function paintOld() {
    const r = run, old = r.sum.state === 'tooSmall' ? [] : oldOnes(), on = searched();
    if (!old.length) return oldBox.replaceChildren();
    const there = old.filter(m => on.has(m.page)), lines = oldLines({ old: old.map(m => [m.page, m.pts.length]), now: r.by, searched: on, nameOf }).filter(l => there.length || l.stays), label = there.length ? there[0].label.trim() : '', before = there.reduce((t, m) => t + m.pts.length, 0);
    const tickBox = there.length ? h('label', { class: 'al-old' }, h('input', { type: 'checkbox', checked: r.replace, 'data-k': 'replace', onchange: e => { r.replace = e.target.checked; refill(); } }), h('span', {}, `Replace the count “${label}” that is there`)) : null;
    oldBox.replaceChildren(...[tickBox, there.length && !r.replace ? h('p', { class: 'al-both' }, `Both stay: ${label} will be ${before} and ${r.sum.counted}`)
      : h('ul', { class: 'al-becomes' }, lines.map(l => h('li', { class: l.gone ? 'al-warn' : l.stays ? 'stays' : null }, l.text)))].filter(Boolean));
  }

  function paintFoot() {
    const r = run, act = { check: () => go([...r.items.values()].filter(open)), make, another, single: () => { end(); app.setTool('count'); } };
    foot.replaceChildren(...buttons(r.sum, { own: r.own, tried: r.tried }).map(({ key, label }, i) => btn(label, key, act[key], { main: !i, disabled: (key === 'make' && !r.sum.counted) || (key !== 'check' && !!r.busy) })));
  }

  // ---- one by one ------------------------------------------------------------------
  function go(items) {
    const v = app.viewer.view, order = [...run.lines], at = e => [e.page === app.doc.pageIndex ? -1 : e.page, order.indexOf(e.line), Math.round(e.y / 20), e.x], cmp = (a, b) => { const p = at(a), q = at(b); for (let i = 0; i < 4; i++) if (p[i] !== q[i]) return p[i] - q[i]; return 0; };
    const all = [...items].sort(cmp); if (!all.length) return;
    walk = { list: all, i: Math.max(0, all.findIndex(open)), all: true, view: app.view, back: { page: app.doc.pageIndex, scale: v.scale, tx: v.tx, ty: v.ty } };
    tell(); visit();
  }
  /** It goes on in the half it was begun in, also when the sheet beside that was looked at meanwhile. If that half is gone, or shows another drawing, it is the one in hand from now on, and that stays where it is at the end. */
  function ownHalf(w) { if (w.view === app.view) return; const i = app.views.indexOf(w.view); if (i < 0 || w.view.doc !== app.doc || !app.split.take(i)) { w.view = app.view; w.back = null; } }
  async function visit() {
    const w = walk, e = w.list[w.i];
    ownHalf(w);
    paint();
    if (e.page !== app.doc.pageIndex) await app.goPage(e.page);
    await still;
    if (walk !== w || w.list[w.i] !== e || !app.doc || !up()) return;
    const f = free(), r = run.sym.size * ((e.line && e.line.times) || 1), scale = Math.min(Math.max(app.viewer.fitScale * 2, Math.min(f.width, f.height) / (r * 18)), 12);      // near enough to see it, far enough to see where it is
    app.viewer.setView({ scale, tx: f.left + f.width / 2 - e.x * scale, ty: f.height / 2 - e.y * scale }, { settle: true });
    draw();
  }
  function step(by) {
    if (!walk) return;
    walk.i += by;
    if (walk.i < 0) walk.i = 0;
    if (walk.i >= walk.list.length) stopWalk(); else visit();
  }
  /** Those of the walk that touch in the same way as this one: the answer for one is the answer for all of them. */
  const mates = e => (e.n > 1 && !run.rest ? walk.list.filter(q => q.n === e.n && (q === e || nowOf(q).line.state === 'ask' && run.answers.get(q.it) === undefined) && Math.abs(wide(q) - wide(e)) < 0.1 * run.sym.size + 0.2) : [e]);
  const wide = e => Math.max(...e.group.map(q => Math.hypot(q.x - e.x, q.y - e.y)));
  /** The place as it stands after the last answer: the line it is in may be another now. */
  const nowOf = e => (run.rest ? e : run.items.get(e.it) || e);
  function answer(what) {
    if (!walk) return;
    const e = walk.list[walk.i];
    if (run.rest) { if (!answerLeft(e, what)) return; } else {
      const l = walk.all && what !== false ? mates(e) : [e];
      say(l, what);
      if (l.length > 1) while (walk.i + 1 < walk.list.length && l.includes(walk.list[walk.i + 1])) walk.i++;
    }
    step(1);
  }
  /** Back to the whole, and to where the person was looking. */
  async function stopWalk() {
    if (!walk) return;
    ownHalf(walk);
    const { back } = walk, left = !!run.rest;
    if (left) endLeft(); else { walk = null; tell(); paint(); }
    const r = run, { doc } = app;
    if (back && back.page !== app.doc.pageIndex) await app.goPage(back.page);
    await still;
    if (run !== r || walk || app.doc !== doc) return;
    if (back) app.viewer.setView({ scale: back.scale, tx: back.tx, ty: back.ty }, { settle: true });
    if (!left && up() && app.look.pc) { const b = foot.querySelector('.btn:not(:disabled)'); if (b && !body.contains(document.activeElement)) b.focus({ preventScroll: true }); }
  }
  function paintOne() {
    const w = walk, e = w.list[w.i], now = nowOf(e), text = run.rest ? question(e.line, run.own) : wordsFor(now.line, [now]), n = e.n || 1, twin = n > 1, said = run.rest ? e.said : run.answers.get(e.it), kin = twin ? mates(e).length : 1;
    head.replaceChildren(sample(), h('div', { class: 'al-sum' }, h('p', { class: 'al-n' }, h('strong', {}, String(w.i + 1)), h('span', {}, ` of ${w.list.length}`)), h('p', {}, w.list.length > 1 || run.rest ? nameOf(e.page) : '')));
    if (live.textContent !== `${w.i + 1} of ${w.list.length}. ${text}`) live.textContent = `${w.i + 1} of ${w.list.length}. ${text}`;
    const say1 = (label, key, what, on, main) => h('button', { type: 'button', class: `btn${main ? ' primary' : ''}`, 'data-k': key, 'aria-pressed': String(on), onclick: () => answer(what) }, label);
    one.replaceChildren(...[
      h('p', { class: 'al-ask-text' }, text),
      twin ? h('div', { class: 'al-yn three' }, say1('No', 'no', false, said === false), say1('One', 'one', 1, Number(said) === 1 && said !== undefined), say1(number(n), 'two', n, Number(said) === n))
        : h('div', { class: 'al-yn' }, say1('No', 'no', false, said === false), say1('Yes, count it', 'yes', true, said === true, true)),
      kin > 1 ? h('label', { class: 'al-old' }, h('input', { type: 'checkbox', checked: w.all, 'data-k': 'same', onchange: ev => { w.all = ev.target.checked; } }), h('span', {}, `The same for all ${kin}`)) : null,
      h('div', { class: 'al-do flat' }, btn('Back', 'back', () => step(-1), { disabled: w.i === 0 }), btn('Skip', 'skip', () => step(1)), btn('Done', 'done', stopWalk)),
      app.look.pc ? h('p', { class: 'al-help' }, twin ? `Keys: 1 for One, 2 for ${number(n)}, N for No, Backspace for Back.` : 'Keys: Y for Yes, N for No, Backspace for Back.') : null,
    ].filter(Boolean));
  }

  // ---- the count itself ----------------------------------------------------------------
  /** Where the ticks of a place go: on each of those that touch if it is one fitting for each, else in the middle. */
  const pointsOf = (e, n) => (e.group && n === e.n ? e.group.map(q => [q.x, q.y]) : [[e.x, e.y]]).map(([x, y]) => [r2(x), r2(y)]);
  async function make() {
    const r = run, { doc } = r, old = goes(), pages = [...searched()];
    if (r.making || r.busy) return;
    r.making = true;
    try {
      if (old.length && !(await app.mayDelete(old))) return;                                            // somebody has replied to one of them
      const ks = new Map(await Promise.all(pages.map(async i => [i, (await app.viewer.pageInfo(i)).k])));
      if (run !== r || app.doc !== doc) return;
      const d = app.optionsOf('count'), label = r.name.trim(), items = [...r.items.values()], left = items.filter(open), made = [];
      const namesake = old[0] || label && app.markups.find(m => m.type === 'count' && same(m.label, label)), look = namesake || { color: r.color, size: d.size, opacity: d.opacity };       // one kind, one look, on every sheet
      // What the old one on that sheet had besides its ticks: its layer, its group, and what stands in the columns of Revu.
      const kept0 = i => { const was = old.find(m => m.page === i); return was ? Object.fromEntries(['oc', 'group', 'cols'].filter(k => was[k] !== undefined).map(k => [k, was[k]])) : {}; };
      const at = madeNow(), missed = scope().map(i => [i, r.sheets.get(i)]).filter(([, k]) => k.why || partOf(k)).map(([i, k]) => (k.why ? `${nameOf(i)} (${k.why})` : inPart(nameOf(i), partOf(k))));
      for (const i of pages) {
        // From top to bottom: the total stands beside the last one.
        const pts = items.filter(e => e.page === i && ticks(e)).flatMap(e => pointsOf(e, ticks(e))).sort((a, b) => Math.round((a[1] - b[1]) / 20) || a[0] - b[0]);
        const part = partOf(r.sheets.get(i));
        if (pts.length) made.push({ id: newId(), made: at, page: i, type: 'count', k: d.k || ks.get(i), color: look.color, size: look.size ?? 1, opacity: look.opacity ?? 1, label, ...(d.also || {}), ...kept0(i), pts, alike: { by: 'redline', code: r.own, written: r.sheets.get(i).f.written, n: pts.length, open: [], ...(part ? { part } : {}), ...(r.all || doc.pageCount < 2 ? {} : { only: doc.pageCount }), at: new Date().toISOString() } });
      }
      if (!made.length) return;
      // A place still open goes with the count of its sheet. A sheet with nothing counted has none: then with the first, or nobody would ever hear of it.
      for (const e of left) (made.find(m => m.page === e.page) || made[0]).alike.open.push(openOf(e));
      // What the old ones still had open on sheets that were not looked at now, is still open.
      for (const { alike: a } of old) if (a) {
        for (const o of a.open || []) if (o.page !== undefined && !pages.includes(o.page)) (made.find(m => m.page === o.page) || made[0]).alike.open.push(o);
        for (const t of a.missed || []) if (!missed.includes(t) && !pages.some(i => named(i).some(n => String(t).startsWith(n)))) missed.push(t);
      }
      if (missed.length) made[0].alike.missed = missed;
      app.pushUndo();
      const gone0 = new Set(old.map(m => m.id));
      app.markups = [...app.markups.filter(m => !gone0.has(m.id)).map(m => (r.replace && label && m.type === 'count' && same(m.label, label) ? settled(m, items, pages) : m)), ...made];
      if (old.some(m => app.picked().includes(m))) app.select(null);
      end();
      app.changed();                                       // and the tool stays in the hand: the next kind is one tap away
      const n = made.reduce((t, m) => t + m.pts.length, 0);
      app.ui.toast(`${n} counted${label ? ` as ${label}` : ''}${made.length > 1 ? ` on ${made.length} sheets` : ''}${left.length ? `, ${left.length} not checked` : ''}`);
    } catch (e) { console.error(e); app.ui.toast('The count could not be made'); } finally { r.making = false; }
  }
  /** Was only a part of the sheet searched? 'lines': there are too many of them; 'picture': what is in the picture among them cannot be. */
  const partOf = k => (k.cut ? 'lines' : k.picture && !k.looks ? 'picture' : '');
  /** What a count of that name on another sheet still had open here, and was looked at now, it no longer asks: else it would be "3 not checked" for ever. */
  function settled(m, items, pages) {
    const a = m.alike; if (!a) return m;
    const seen = o => items.some(e => e.page === (o.page ?? m.page) && (ticks(e) || open(e) || run.answers.get(e.it) !== undefined) && Math.hypot(e.x - o.x, e.y - o.y) < Math.max(6, run.sym.size)), done = pages.filter(i => run.own === a.code && !partOf(run.sheets.get(i))).flatMap(named);
    const left = (a.open || []).filter(o => !seen(o)), missed = (a.missed || []).filter(t => !done.some(n => String(t).startsWith(n)));
    if (left.length === (a.open || []).length && missed.length === (a.missed || []).length) return m;
    const { missed: gone1, ...is } = a; return { ...m, alike: { ...is, open: left, ...(missed.length ? { missed } : {}) } };
  }
  /**
   * `gone` are about to be deleted, `left` stay. The first count of a search also says what is open on sheets where nothing was counted, and
   * which were not searched: the next one of that name says it from now on, or the number would look surer than it is. Gives `left`.
   */
  function handOn(gone, left) {
    for (const m of gone) {
      const a = m.type === 'count' && m.alike, k = a ? left.findIndex(c => c.type === 'count' && c.alike && same(c.label, m.label)) : -1; if (k < 0) continue;
      const open = (a.open || []).filter(o => (o.page ?? m.page) !== m.page), missed = [...new Set([...(left[k].alike.missed || []), ...(a.missed || [])])];
      if (open.length || a.missed) left = left.map((c, i) => (i === k ? { ...c, alike: { ...c.alike, open: [...(c.alike.open || []), ...open], ...(missed.length ? { missed } : {}) } } : c));
    }
    return left;
  }
  /** A place nobody has looked at yet, as it is kept with the count: enough to find it again and to ask the same. */
  function openOf(e) {
    const l = e.line, o = { x: r2(e.x), y: r2(e.y), kind: l.key === 'named' ? 'named' : l.kind, page: e.page, r: r2(run.sym.size) }, tag = l.kind === 'rival' ? l.rival : l.kind === 'loose' ? '' : e.it.tag !== run.own ? e.it.tag : '';
    if (tag) o.tag = tag; if (e.n > 1) o.n = e.n; if (l.kind === 'size') o.times = l.times; if (l.kind === 'line') o.look = l.look;
    return o;
  }

  // ---- afterwards: "Check the 3 left" ------------------------------------------------------
  /** The places a count still has open, on sheets that are there: another program may have taken some out of the PDF. */
  const openOn = m => (app.doc && m && m.type === 'count' && m.alike && Array.isArray(m.alike.open) ? m.alike.open.filter(o => o && (o.page ?? m.page) < app.doc.pageCount) : []);
  function resume(m) {
    const a = m && m.alike, left = openOn(m); if (!app.doc || !left.length) return;
    putAway();
    const v = app.viewer.view, places = left.map(o => ({ o, x: o.x, y: o.y, page: o.page ?? m.page, n: o.n || 1, said: undefined, line: { kind: o.kind, tag: o.kind === 'rival' ? '' : o.tag || '', rival: o.tag || '', tags: [o.tag || ''], times: o.times || 1, look: o.look, n: o.n || 0, elsewhere: '' } }));
    run = { rest: true, id: m.id, doc: app.doc, own: a.code || m.label || '', up: true, from: -1, sym: { size: left[0].r || 6, parts: [] }, sum: {}, undo: null };
    walk = { list: places, i: 0, all: false, view: app.view, back: { page: app.doc.pageIndex, scale: v.scale, tx: v.tx, ty: v.ty } };
    show(); visit();
  }
  const equal = (a, b) => a.x === b.x && a.y === b.y && a.kind === b.kind && a.page === b.page;             // storeys have the same light at the same place
  /** Yes adds a tick at once, no closes the place. All answers of one go are one step of Undo. */
  function answerLeft(e, what) {
    const m = app.getMarkup(run.id); if (!m || !m.alike) { end(); return false; }
    if (run.undo === null || app.undoStack.at(-1) !== run.undo) run.undo = app.pushUndo();
    if (e.said) for (const [id, x, y] of e.at) { const c = app.getMarkup(id), k = c ? c.pts.findIndex(p => p[0] === x && p[1] === y) : -1; if (k >= 0) c.pts.splice(k, 1); }
    m.alike = { ...m.alike, open: m.alike.open.filter(o => !equal(o, e.o)) };
    e.said = what; e.at = [];
    if (what) {
      const n = Number(what), off = run.sym.size / 2, pts = n > 1 ? Array.from({ length: n }, (_, i) => [r2(e.x + (i * 2 - n + 1) * off), r2(e.y)]) : [[r2(e.x), r2(e.y)]];
      let c = m.page === e.page ? m : app.markups.find(q => q.type === 'count' && q.page === e.page && same(q.label, m.label));
      if (!c) { const { alike, ...as } = m; c = { ...as, id: newId(), made: madeNow(), page: e.page, pts: [] }; app.markups.push(c); }
      // One that was ticked by hand since then is not ticked a second time.
      for (const p of pts) if (n > 1 || !c.pts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < run.sym.size)) { c.pts.push(p); e.at.push([c.id, ...p]); }
    }
    app.markups = app.markups.filter(q => q === m || q.type !== 'count' || q.pts.length);             // a count made for a tick that was taken back
    mine = true; app.changed(); mine = false;
    return true;
  }
  let mine = false;
  function endLeft() {
    const m = app.getMarkup(run.id), left = m && m.alike && m.alike.open ? m.alike.open.length : 0, some = walk.list.some(e => e.said !== undefined);
    end();
    if (m && some) app.ui.toast(`${m.label ? `${m.label}: ` : ''}${m.pts.length} counted${left ? `, ${left} not checked` : ''}`);
  }

  // ---- wiring ----------------------------------------------------------------------------------
  function start() { if (!app.doc) return; putAway(); app.setTool('alike'); }
  function press(p) { if (!app.doc) return; if (up() && run.sum.state !== 'tooSmall') { if (!walk) touchMark(p); } else begin({ at: p }); }
  function box(rect) { if (app.doc && rect && (!up() || run.sum.state === 'tooSmall')) begin({ rect }); }
  function goOn() { const r = app.doc && runs.get(app.doc); if (!r) return; run = r; if (app.tool !== 'alike') app.setTool('alike'); show(); }

  panel.addEventListener('pointerdown', e => e.stopPropagation());
  body.addEventListener('click', () => { if (up() && !run.rest && app.tool !== 'alike') { app.setTool('alike'); tell(); } }, true);            // back from another tool
  window.addEventListener('keydown', e => {
    if (!walk || !up() || e.ctrlKey || e.metaKey || e.altKey || app.ui.boxOpen() || (e.target.closest && e.target.closest('input:not([type="checkbox"]), textarea, select'))) return;
    const k = e.key.toLowerCase(), n = walk.list[walk.i].n || 1;
    if (k === 'backspace') step(-1); else if (k === 'n') answer(false); else if (n > 1 && k === '1') answer(1); else if (n > 1 && k === '2') answer(n); else if (n === 1 && k === 'y') answer(true); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // First "Check" is ended, then the search, and only then a half-drawn shape is asked.
  app.keys.onEsc(35, () => { if (walk) { stopWalk(); return true; } if (!up() && !app.alike.showing) return false; app.alike.close(); return true; });

  /** Another drawing is in view, or this one came back: its own search with it, answers included. */
  function sync() {
    const r = (app.doc && runs.get(app.doc)) || null, was = run;
    turn++;
    if (was && was !== r) was.left++;                                         // what is still at work for it stops
    if (r && r.size !== (app.doc.bytes && app.doc.bytes.length)) { runs.delete(app.doc); run = null; walk = null; return hide(); }
    if (r === was && r && r.up) return;
    walk = null; kept = null; run = r; aside.hidden = true;
    if (r && r.up) { reckon(); show(); back = r; } else hide();
  }
  let back = null;            // a search that has come back with its drawing: the sheet is not drawn yet
  app.on('tool', t => { if (run && run.doc === app.doc) run.armed = t === 'alike'; if (t !== 'alike') { if (!up()) turn++; letGoOfLines(); } tell(); });
  app.on('page', () => {
    if (back && back === run) {
      const r = back; back = null;
      if (r.armed && app.tool !== 'alike') app.setTool('alike');
      if (r.half) goOnWithAll();
    }
    if (kept && app.doc && kept.page !== app.doc.pageIndex && !up()) kept = null;
    unlessPressed([sheetsBox], () => { if (up() && !walk && !run.rest) paintSheets(); });
    draw(); tell();
  });
  app.on('doc', sync);
  app.on('split', () => { if (!run || !run.rest || !run.up || run.doc !== app.doc) sync(); });          // what a count still has open is no search of its own: the other half of the same drawing leaves it
  app.on('close', () => { turn++; if (run) run.left++; run = null; walk = null; kept = null; aside.hidden = true; hide(); });
  app.on('pages', () => { runs.delete(app.doc); });
  app.on('layers', () => { kept = null; if (run && !run.rest) { run.layers = true; if (up() && !walk) paint(); } });
  app.on('sheets', () => { if (up() && !walk && !run.rest) paint(); });
  app.on('look', () => { if (up()) show(); });
  app.on('panel', name => { if (up() && name && name !== 'alike' && !app.ui.boxOpen()) putAway(); });
  app.on('change', () => {
    if (mine || !up()) return;
    if (!run.rest) { if (!walk) refill(); return; }
    // Undo while the open places are gone through: what the count says now is what holds.
    const m = app.getMarkup(run.id); if (!m || !m.alike) return void queueMicrotask(end);
    for (const e of walk.list) if (m.alike.open.some(o => equal(o, e.o))) { e.said = undefined; e.at = []; }
    run.undo = null; paint();
  });
  app.on('props', ({ m, type, props, actions, act }) => {
    const n = openOn(m).length;
    if (n && !up()) actions.unshift(act('alike', `Check the ${n} left`, () => resume(m), '', 'Check'));
    const r = !m && (type === 'count' || type === 'alike') && app.doc && runs.get(app.doc);
    if (r && !r.up) actions.unshift(act('alike', `Go on counting ${r.name.trim()}`.trim(), goOn, '', 'Go on'));
  });

  app.ui.registerPanel('alike', { title: 'Count a symbol', icon: 'alike', strip: false, there: () => app.alike.ready, open: () => { if (!run || !run.up) { if (app.ui.panel === 'alike') app.ui.dropPanel('alike'); } else paint(); } });
  app.alike = { ready: true, start, tap: press, box, close: end, resume, handOn, showing: false, get run() { return run; }, get walk() { return walk; } };
}
