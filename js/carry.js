// Markups carried over to the next revision of a drawing, and the check that follows: keep, move or delete each one.
//
// Three steps. Which sheet of the new PDF is which (matchPages), how far the plan has moved on it, judged by the words
// both sheets share (lineUp, shiftAt), and then the bar that walks through what was brought over.
// Everything above initCarry is plain sums, tried out in tests/carry-test.mjs.
import { name16, isReply } from './talk.js';
import { icon } from './icons.js';
import { translate, rotateQuarter, toMiddle, MEASURE_TYPES } from './shapes.js';
import { clamp, ptsBounds } from './geometry.js';
import { newId } from './tools.js';
import { numberSpot, numberAt, spread } from './titleblock.js';
import * as store from './store.js';
import * as assets from './assets.js';

const SAME = 1.5;            // points: words that moved by this much more or less count as moved by the same amount
const FEW = 4;               // fewer words than this say nothing
const MOST_WORDS = 6000;     // on one page; anything past that adds nothing
const tidyText = s => (typeof s === 'string' ? s.slice(0, 400).replace(/\s+/g, ' ').trim() : '');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---- which sheet is which -----------------------------------------------------

const NOT_A_SHEET = /^(A[0-5]|(DB|MSB|MSSB|FFL|SSL|DN|GPO|RCD|CB|IP|REV|PAGE|PG|UNIT|ROOM|TYPE|ITEM|BLDG|NOTE)\d.*)$/;
/** The sheet number in a name or a line of text: "E-101 - Ground floor" gives "E101". Null if there is none. */
export function sheetNo(text) {
  const re = /(^|[^A-Za-z0-9])([A-Za-z]{1,4}[-.]?(?:\d{1,2}-\d{3,5}|\d{1,5}(?:\.\d{1,3})?)[A-Za-z]?)(?![A-Za-z0-9])/g;
  for (let m; (m = re.exec(tidyText(text))); ) {
    const no = m[2].toUpperCase().replace(/[-.]/g, '');
    if (!NOT_A_SHEET.test(no)) return no;
    re.lastIndex = m.index + m[0].length;
  }
  return null;
}

const CLUTTER = /^(layout ?\d*|model|sheets and views|sheet ?\d*|page ?\d*|untitled|\d{0,2}|(rev|revision|issue)[ .:_-]*([a-z]|[a-z]?\d{1,2})|(\[\d{1,3}\])?\W*)$/i;
/** A name with everything that changes from one issue to the next taken off, for comparing. */
const bare = s => tidyText(s).toUpperCase().replace(/[[(]?\b(REV|REVISION|ISSUE)\b[ .:_-]*[A-Z0-9]{1,3}\b[\])]?/g, '').replace(/[^A-Z0-9]/g, '');

/** What a page is called: { label, titles } as found in the PDF → { name, no, keys }. */
export function nameOf({ label = null, titles = [] } = {}) {
  const list = titles.map(tidyText).filter(t => t && !CLUTTER.test(t)), tag = tidyText(label);
  const lab = tag && !CLUTTER.test(tag) ? tag : null;
  const best = list.find(t => sheetNo(t)) || list[0] || null;
  return {
    name: (best || lab || '').slice(0, 90) || null,
    no: sheetNo(lab) || (best ? sheetNo(best) : null),
    keys: [...new Set([lab, ...list].map(bare).filter(k => k && k.length > 2))],
  };
}

/**
 * Pair the marked pages of the old file with pages of the new one.
 * Pages are { no, keys, textNo }: the sheet number and names from bookmarks and labels, and the number read off the sheet.
 * Gives [{ page, to, guess, how }]; `to` is -1 for a sheet that is not in the new file.
 */
export function matchPages(olds, news, marked) {
  const out = marked.map(page => ({ page, to: -1, guess: true, how: null })), used = new Set();
  const take = (r, to, how, guess = false) => { used.add(to); Object.assign(r, { to, how, guess }); };
  const open = () => out.filter(r => !r.how);
  const all = (list, test) => list.flatMap((p, i) => (test(p) ? [i] : []));

  // By sheet number. The same number twice (part 1, part 2): the one whose name fits too, else in the order they come,
  // else the nearest, and those two are guesses.
  for (const [mine, theirs] of [[p => p.no, p => p.no], [p => p.no || p.textNo, p => p.no || p.textNo]]) {
    for (const r of open()) {
      const no = mine(olds[r.page]);
      if (!no) continue;
      const hits = all(news, p => theirs(p) === no).filter(i => !used.has(i));
      if (hits.length === 1 && all(olds, p => mine(p) === no).length === 1) { take(r, hits[0], 'number'); continue; }
      if (!hits.length) continue;
      const named = hits.filter(i => (news[i].keys || []).some(k => (olds[r.page].keys || []).includes(k)));
      const twins = all(olds, p => mine(p) === no), nth = twins.length === all(news, p => theirs(p) === no).length ? all(news, p => theirs(p) === no)[twins.indexOf(r.page)] : -1;
      if (named.length === 1) take(r, named[0], 'number');
      else take(r, hits.includes(nth) ? nth : hits.sort((x, y) => Math.abs(x - r.page) - Math.abs(y - r.page))[0], 'number', true);
    }
    // By name, for sets whose bookmarks have words but no numbers.
    for (const r of open()) {
      const keys = olds[r.page].keys || [], hits = all(news, p => (p.keys || []).some(k => keys.includes(k)));
      if (hits.length === 1 && !used.has(hits[0])) take(r, hits[0], 'name');
    }
  }

  // By place in the set, never onto a sheet that says it is another one.
  const numberOf = p => p.no || p.textNo || null;
  const clash = (a, b) => numberOf(a) && numberOf(b) && numberOf(a) !== numberOf(b);
  const only = olds.length === 1 && news.length === 1;
  for (const r of open()) {
    const near = out.filter(x => x.how && x.how !== 'place').sort((a, b) => Math.abs(a.page - r.page) - Math.abs(b.page - r.page))[0];
    const tries = [near ? near.to + r.page - near.page : r.page, r.page, only ? 0 : -1];
    const to = tries.find(i => i >= 0 && i < news.length && !used.has(i) && !clash(olds[r.page], news[i]));
    if (to !== undefined) take(r, to, 'place', !only);
  }
  return out;
}

const JOB = /^[\s.:]*(?:\d{4,6}|\d{2}-\d{3})[-_](?=[A-Z]{1,4}[-._]?\d)/;       // "2134-E101": the job in front of the number
const TITLE_WORDS = /\b(SHEET|DRAWING|DRG|DWG|NUMBER|NO|REV|REVISION|ISSUE)\b/g;
/**
 * The sheet number as printed on the sheet: the largest thing near an edge that is a number like that and nothing else,
 * with a leaning towards the bottom right corner, where title blocks are. `skip` = numbers known to be something else.
 */
export function numberInText(words, W, H, skip = new Set()) {
  let best = null, top = 0;
  for (const w of words) {
    if (w.text.length > 24) continue;
    const no = sheetNo(w.text);
    if (!no || skip.has(no)) continue;
    // "E101" or "DRAWING No. E101" is one, "GPO 10A DB-L1" and "SEE E102" are not.
    if (w.text.toUpperCase().replace(TITLE_WORDS, '').replace(JOB, '').replace(/[^A-Z0-9]/g, '') !== no) continue;
    if (w.x > W * 0.15 && w.x < W * 0.7 && w.y > H * 0.15 && w.y < H * 0.75) continue;
    const score = w.size * (w.x > W * 0.6 && w.y > H * 0.6 ? 1.5 : 1);
    if (score > top) { top = score; best = no; }
  }
  return best;
}

// ---- how far the plan has moved -------------------------------------------------

const SHX = 'AutoCAD SHX Text';
const shxText = a => (a && a.subtype === 'Square' && a.titleObj && a.titleObj.str === SHX && a.contentsObj ? tidyText(a.contentsObj.str) : '');

/**
 * The words of a page and where they are, in view units: typed text (pdf.js text items) and AutoCAD's SHX text, which
 * comes as annotations. `to` is the page's view transform, so a page that is turned comes out the way it is read.
 */
export function wordsFrom(items, annots, to) {
  const at = (x, y) => ({ x: to[0] * x + to[2] * y + to[4], y: to[1] * x + to[3] * y + to[5] });
  const out = [];
  const add = (kind, text, p, size) => { if (text && Number.isFinite(p.x) && Number.isFinite(p.y) && out.length < MOST_WORDS) out.push({ key: `${kind} ${text}`, text, x: p.x, y: p.y, size: Number.isFinite(size) ? size : 0 }); };
  for (const it of items || []) {
    const t = it && it.transform;
    if (t && t.length === 6) add('t', tidyText(it.str), at(t[4], t[5]), Math.hypot(t[2], t[3]));
  }
  for (const a of annots || []) {
    const text = shxText(a), r = a && a.rect;
    if (text && r && r.length === 4) add('s', text, at((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), Math.min(Math.abs(r[2] - r[0]), Math.abs(r[3] - r[1])));
  }
  return out;
}

/** Words that are on both pages, once on each: { x, y } on the old one, { nx, ny } on the new one. */
export function wordsInCommon(olds, news) {
  const once = list => {
    const seen = new Map();
    for (const w of list) {
      const had = seen.get(w.key);
      if (had === undefined) seen.set(w.key, w);
      else if (had && Math.hypot(had.x - w.x, had.y - w.y) > 1) seen.set(w.key, null);     // (drawn twice on one spot is a bold letter)
    }
    return seen;
  };
  const a = once(olds), b = once(news), out = [];
  for (const [key, w] of a) { const v = w && b.get(key); if (v) out.push({ x: w.x, y: w.y, nx: v.x, ny: v.y }); }
  return out;
}

const r2 = n => Math.round(n * 100) / 100;
const middle = list => { const s = list.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/** The move most of these words agree on: { dx, dy, votes, of, members }, or null for no words. */
export function strongest(ps, tol = SAME) {
  if (!ps.length) return null;
  const cells = new Map(), c = v => Math.floor(v / tol);
  for (const p of ps) { const k = `${c(p.dx)},${c(p.dy)}`; if (cells.has(k)) cells.get(k).push(p); else cells.set(k, [p]); }
  const near = (x, y) => {
    const got = [], cx = c(x), cy = c(y);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (const p of cells.get(`${i},${j}`) || []) if (Math.hypot(p.dx - x, p.dy - y) <= tol) got.push(p);
    return got;
  };
  let best = [];
  // Thousands of words that all agree need not each be asked: a few hundred spread through them will do.
  const step = Math.max(1, Math.floor(ps.length / 400));
  for (let i = 0; i < ps.length; i += step) { const got = near(ps[i].dx, ps[i].dy); if (got.length > best.length) best = got; }
  const dx = middle(best.map(p => p.dx)), dy = middle(best.map(p => p.dy)), members = near(dx, dy);
  return { dx, dy, votes: members.length, of: ps.length, members };
}

const still = p => Math.hypot(p.dx, p.dy) <= SAME;
/** Right or bottom strip of the sheet, where the title block is. */
const inStrip = (p, W, H) => p.x > W * 0.75 || p.y > H * 0.8;

/** How far the drawing on this sheet moved as a whole, leaving out the title block (it stays put when the plan moves). */
export function planShift(ps, W, H) {
  const rest = ps.filter(p => !(still(p) && inStrip(p, W, H))), best = strongest(rest);
  if (!best || best.votes < FEW) return null;
  const others = new Set(best.members), second = strongest(rest.filter(p => !others.has(p)));
  return second && second.votes * 1.5 > best.votes ? null : best;
}

const boxDist = (p, b) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));

/**
 * How far to move something that sits at `box`. The words nearest to it decide, as few of them as give a clear answer:
 * a detail may move while the plan beside it stays. Without one, the sheet as a whole (`sheet`, from planShift), then nothing.
 * `how`: 'near' | 'sheet' | 'none'.
 */
export function shiftAt(ps, box, W, H, sheet = planShift(ps, W, H)) {
  const long = Math.max(W, H);
  let near = ps.map(p => ({ p, d: boxDist(p, box) })).filter(n => n.d <= long * 0.3);
  if (!sheet || !still(sheet)) {
    // The plan moved and the title block did not, or nothing on the plan says whether it moved. Its words only speak for what is in it or right beside it.
    const title = n => still(n.p) && inStrip(n.p, W, H);
    if (!near.some(n => title(n) && n.d < long * 0.025)) near = near.filter(n => !title(n));
  }
  near = near.sort((a, b) => a.d - b.d).slice(0, 24).map(n => n.p);
  for (let k = FEW; k <= near.length; k++) {
    const s = strongest(near.slice(0, k));
    if (s.votes >= FEW && s.votes >= k * 0.6) return { dx: r2(s.dx), dy: r2(s.dy), how: 'near' };
  }
  return sheet ? { dx: r2(sheet.dx), dy: r2(sheet.dy), how: 'sheet' } : { dx: 0, dy: 0, how: 'none' };
}

/** Points of a page (W, H) after `turn` quarter turns clockwise. */
function turned(ps, turn, W, H) {
  for (let q = 0; q < turn; q++) { ps = ps.map(p => ({ ...p, x: H - p.y, y: p.x })); [W, H] = [H, W]; }
  return ps;
}
const moves = (ps, s) => ps.map(p => ({ x: p.x * s, y: p.y * s, dx: p.nx - p.x * s, dy: p.ny - p.y * s }));

/** How much larger the new drawing is, from the distances between the same words on both. Null if they do not agree. */
function growth(ps, long) {
  const step = Math.max(1, Math.floor(ps.length / 120)), some = ps.filter((p, i) => i % step === 0), logs = [];
  for (let i = 0; i < some.length; i++) {
    for (let j = i + 1; j < some.length; j++) {
      const a = some[i], b = some[j], was = Math.hypot(a.x - b.x, a.y - b.y), now = Math.hypot(a.nx - b.nx, a.ny - b.ny);
      if (was > long * 0.06 && now > 1) logs.push(Math.log(now / was));
    }
  }
  if (logs.length < 6) return null;
  logs.sort((a, b) => a - b);
  let from = 0, n = 0;
  for (let i = 0, j = 0; j < logs.length; j++) { while (logs[j] - logs[i] > 0.004) i++; if (j - i + 1 > n) { n = j - i + 1; from = i; } }
  if (n < 6 || n < logs.length * 0.25) return null;
  let s = Math.exp(middle(logs.slice(from, from + n)));
  // Sharpen it with the words that fit, so that it is still right from one end of the sheet to the other.
  const got = strongest(moves(ps, s).map((p, i) => ({ ...p, i })), 5);
  if (got && got.votes >= FEW) {
    const fit = got.members.map(m => ps[m.i]), mean = k => fit.reduce((t, p) => t + p[k], 0) / fit.length;
    const mx = mean('x'), my = mean('y'), mnx = mean('nx'), mny = mean('ny');
    let up = 0, down = 0;
    for (const p of fit) { up += (p.x - mx) * (p.nx - mnx) + (p.y - my) * (p.ny - mny); down += (p.x - mx) ** 2 + (p.y - my) ** 2; }
    if (down > 0 && up > 0) s = up / down;
  }
  return s > 0.1 && s < 10 ? s : null;
}

/**
 * How one sheet became the other. `a` and `b` are the two page sizes { w, h }, the words are from wordsFrom.
 * Gives { turn, s, look, sized, W, H, ps, sheet }:
 *   turn   quarter turns clockwise to give the old page first
 *   s      how much larger the drawing is on the new sheet (1 = the same)
 *   look   the same for lines and lettering: it follows the paper, not the drawing's scale
 *   sized  the paper changed and the words could not say what that did to the drawing
 *   ps     the shared words, where they were (after turning and sizing) and how far they moved
 *   plain  only when the plan was redrawn at another scale on the same paper: the same without turning or sizing,
 *          for what sits in the title block
 */
export function lineUp(olds, news, a, b) {
  const common = wordsInCommon(olds, news);
  const fits = [];
  for (let turn = 0; turn < 4; turn++) {
    const ps = turned(common, turn, a.w, a.h), W = turn % 2 ? a.h : a.w, H = turn % 2 ? a.w : a.h, long = Math.max(W, H);
    const paper = Math.abs(b.w / W - b.h / H) < 0.01 ? b.w / W : 0;            // the same shape of sheet, larger or smaller
    const add = s => { const p = moves(ps, s), top = strongest(p); fits.push({ turn, s, paper, W: W * s, H: H * s, ps: p, votes: top ? top.votes : 0 }); };
    add(1);
    let s = growth(ps, long);
    if (s && paper && Math.abs(s / paper - 1) < 0.003) s = paper;
    if (s && Math.abs(s - 1) > 0.004) add(s);
  }
  const plain = fits[0];
  let best = plain;
  // Anything but the plain case needs clearly more words on its side. A page whose sides swapped is a hint of a turn.
  for (const f of fits.slice(1)) {
    const swapped = f.turn % 2 === 1 && Math.abs(f.paper - 1) < 0.01 && Math.abs(plain.paper - 1) > 0.01;
    if (f.votes >= (f.s === 1 && swapped ? FEW : 6) && f.votes > best.votes && f.votes >= plain.votes * 1.5) best = f;
  }
  let sized = false;
  const resized = Math.abs(b.w - a.w) > 2 || Math.abs(b.h - a.h) > 2;
  if (best === plain && resized && plain.votes < FEW) {
    // No words to go by. A sheet of the same shape is most likely the same drawing printed larger or smaller.
    sized = true;
    if (plain.paper) { const s = plain.paper; best = { ...plain, s, W: b.w, H: b.h, ps: moves(common, s) }; }
  }
  const look = best.paper && Math.abs(best.s / best.paper - 1) < 0.01 ? best.s : 1;
  const made = (f, extra) => ({ turn: f.turn, s: f.s, look: 1, sized, W: f.W, H: f.H, ps: f.ps, sheet: planShift(f.ps, f.W, f.H), ...extra });
  return made(best, { look, plain: best !== plain && !best.turn && look === 1 ? { ...made(plain), sheet: null } : null });
}

// ---- moving a markup ---------------------------------------------------------------

const KEEPS_SIZE = new Set(['stamp', 'sig', 'ext']);       // a symbol is as large as the legend says, whatever the plan's scale

/** Make a markup larger or smaller with its page, about the page's top left corner. `look` is for lines and lettering. */
export function resize(m, s, look = s) {
  const at = p => { p.x *= s; p.y *= s; };
  if (m.rect) {
    const r = m.rect;
    if (KEEPS_SIZE.has(m.type)) { const cx = (r.x + r.w / 2) * s, cy = (r.y + r.h / 2) * s, w = r.w * look, h = r.h * look; m.rect = { x: cx - w / 2, y: cy - h / 2, w, h }; }
    else m.rect = { x: r.x * s, y: r.y * s, w: r.w * s, h: r.h * s };
  }
  if (m.box) { m.box.ax *= s; m.box.ay *= s; for (const key of ['w', 'h']) if (m.box[key] != null) m.box[key] *= look; }
  for (const key of ['tip', 'p', 'p1', 'p2', 'at']) if (m[key]) at(m[key]);
  const all = list => list.map(p => [p[0] * s, p[1] * s, ...p.slice(2)]);
  if (m.pts) m.pts = all(m.pts);
  if (m.more) m.more = m.more.map(all);                     // the other strokes of a pen mark out of Revu
  if (m.lead) { if (look === s) m.lead = all(m.lead); else delete m.lead; }       // Revu's line to the words: they keep their size here, so it finds its own way
  if (m.off) m.off *= s;                                    // how far a length out of Revu stands from what it measures
  if (m.mpp) m.mpp /= s;                                    // the same metres are now a longer line
  // `size` is a height only in a legend; for pins and ticks it is a number of times k.
  for (const key of ['k', 'width', 'boxWidth', 'fontSize', 'pad', 'bump', 'nw', 'nh', 'w', ...(m.type === 'legend' ? ['size'] : [])]) if (m[key] > 0) m[key] *= look;
}

/** translate(), and a legend's corner with it whether or not translate() knows about legends. */
function shift(m, dx, dy) {
  const at = m.at && { ...m.at };
  translate(m, dx, dy);
  if (at && m.at.x === at.x && m.at.y === at.y) { m.at.x += dx; m.at.y += dy; }
}

/** Turn and size a markup from the old page (a = { w, h }) the way lineUp says. The move comes after that. Its words (`box`) stay level and turn about their middle. */
export function place(m, fit, a, box = null) {
  const mid = fit.turn && box ? toMiddle(m, box) : null;
  for (let q = 0, W = a.w, H = a.h; q < fit.turn; q++, [W, H] = [H, W]) rotateQuarter(m, W, H, mid);
  if (fit.s !== 1 || fit.look !== 1) resize(m, fit.s, fit.look);
}

/**
 * What is still open on a count that Redline made, on the new revision: else its number would look sure there. `at(page, place, own)` says where a place
 * goes, `own` if it is on the sheet of the count, or null if its sheet is not brought over; another sheet than the count's is then at least named among those not searched.
 */
export function stillOpen(alike, page, at, nameOf) {
  const open = [], left = new Map();
  for (const o of Array.isArray(alike.open) ? alike.open : []) {
    const p = (o && o.page) ?? page, to = o && at(p, o, p === page);
    if (to) open.push({ ...o, ...to }); else if (o && p !== page) left.set(p, (left.get(p) || 0) + 1);
  }
  const missed = [...new Set([...(Array.isArray(alike.missed) ? alike.missed : []), ...[...left].map(([p, n]) => `${nameOf(p)} (${plural(n, 'place')} not checked)`)])], { missed: was, ...rest } = alike;
  return { ...rest, open, ...(missed.length ? { missed } : null) };
}

/** What a markup points at, when that is not the whole of it: the tip of a leader, the clouded part. */
export function targetOf(m, bbox) {
  const dot = p => ({ x: p.x, y: p.y, w: 0, h: 0 });
  if (m.type === 'callout' && m.tip) return dot(m.tip);
  if (m.type === 'arrow' && m.head !== 'none' && m.p2) return dot(m.p2);
  if (m.type === 'cloudplus') return m.rect || (m.pts ? ptsBounds(m.pts) : bbox);
  return bbox;
}

/** Copies with ids of their own. Groups stay groups, and anything that mentions another markup by id goes on doing so. */
export function copies(list) {
  const ids = new Map();
  for (const m of list) for (const id of [m.id, m.group]) if (id && !ids.has(id)) ids.set(id, newId());
  const swap = v => {
    if (typeof v === 'string') return ids.get(v) || v;
    if (Array.isArray(v)) return v.map(swap);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [ids.get(k) || k, swap(x)]));
    return v;
  };
  return list.map(swap);
}

const unite = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };

// ---- in the app ----------------------------------------------------------------------

export function initCarry(app) {
  const { h } = app.ui;
  const pick = h('input', { type: 'file', id: 'carry-file', accept: 'application/pdf,.pdf', hidden: true });
  document.body.append(pick);
  const bar = h('div', { id: 'carrybar', class: 'stage-ui', hidden: true, role: 'group', 'aria-label': 'Markups brought over' });
  app.el.stage.append(bar);

  const short = name => tidyText(name).replace(/\.pdf$/i, '');
  const breath = () => new Promise(r => setTimeout(r, 0));      // lets the screen catch up during long reading

  // ---- reading a PDF ----------------------------------------------------------
  /** What each page of a PDF is called: bookmarks that lead to it, and its page label. */
  async function namesIn(pdf) {
    const pages = Array.from({ length: pdf.numPages }, () => ({ label: null, titles: [] }));
    try {
      const labels = await pdf.getPageLabels();
      if (Array.isArray(labels)) labels.forEach((l, i) => { if (pages[i] && typeof l === 'string' && l !== String(i + 1)) pages[i].label = l; });
    } catch (e) { console.warn('page labels not read', e && e.message); }
    try {
      const marks = [], walk = (items, deep) => { for (const it of items || []) { if (marks.length > 4000 || deep > 12) return; marks.push(it); walk(it.items, deep + 1); } };
      walk(await pdf.getOutline(), 0);
      const pageOf = async it => {
        try {
          const dest = typeof it.dest === 'string' ? await pdf.getDestination(it.dest) : it.dest, to = Array.isArray(dest) ? dest[0] : null;
          return Number.isInteger(to) ? to : to && typeof to === 'object' ? await pdf.getPageIndex(to) : -1;
        } catch { return -1; }
      };
      for (let i = 0; i < marks.length; i += 100) {
        const some = marks.slice(i, i + 100), at = await Promise.all(some.map(pageOf));
        at.forEach((p, k) => { if (pages[p] && pages[p].titles.length < 20) pages[p].titles.push(some[k].title); });
      }
    } catch (e) { console.warn('bookmarks not read', e && e.message); }
    return pages.map(nameOf);
  }

  /** { words, w, h } of a page, the words in view units. */
  async function read(pdf, i) {
    const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 });
    const text = await page.getTextContent().catch(e => { console.warn('text not read', e && e.message); return { items: [] }; });
    return { words: wordsFrom(text.items, await app.annotsOf(i, pdf), vp.transform), w: vp.width, h: vp.height };
  }

  /**
   * Sheets the bookmarks do not settle: read the number off the sheets themselves. Pages nearest to where the sheet
   * should be come first, and it stops as soon as every one is found (or after a while, in a very long set).
   */
  async function readNumbers(oldPdf, olds, newPdf, news, marked) {
    let want = matchPages(olds, news, marked).filter(r => r.how !== 'number' && r.how !== 'name').map(r => r.page);
    if (!want.length || (want.every(i => olds[i].no) && news.every(p => p.no))) return;
    // The number stands in the same place on every sheet of a set. Where that place cannot be found (one or two sheets,
    // or a title block that is only lines), the largest number near the edge has to do.
    const spotOf = async (pdf, first) => {
      const pages = [];
      for (const i of [...new Set([...first, ...spread(pdf.numPages)])].slice(0, 12)) pages.push(await read(pdf, i));
      return numberSpot(pages);
    };
    const oldSpot = await spotOf(oldPdf, want.slice(0, 5)), newSpot = await spotOf(newPdf, []);
    const spotFor = pdf => (pdf === oldPdf ? oldSpot || newSpot : newSpot || oldSpot);
    const number = async (pdf, i, skip) => {
      const s = await read(pdf, i), spot = spotFor(pdf), at = spot && numberAt(s, spot);
      return spot ? at && (sheetNo(at) || at) : numberInText(s.words, s.w, s.h, skip);
    };
    // A job number can look like a sheet number too. If two sheets of a set give the same answer, it is not the answer.
    const skip = new Set(), spare = olds.map((p, i) => i).filter(i => !want.includes(i)).slice(0, 2);
    for (let round = 0; round < 3 && !oldSpot && !newSpot; round++) {
      const times = new Map();
      for (const i of [...want.slice(0, 6), ...spare]) { const no = await number(oldPdf, i, skip); if (no) times.set(no, (times.get(no) || 0) + 1); }
      const twice = [...times].filter(([, n]) => n > 1);
      if (!twice.length) break;
      for (const [no] of twice) skip.add(no);
    }
    for (const i of want) if (!olds[i].no) olds[i].textNo = await number(oldPdf, i, skip);
    const no = i => olds[i].no || olds[i].textNo;
    want = want.filter(no);
    if (!want.length) return;
    const away = i => Math.min(...want.map(w => Math.abs(w - i)));
    const order = news.map((p, i) => i).filter(i => !news[i].no).sort((a, b) => away(a) - away(b));
    const until = performance.now() + 25000, found = new Set();
    for (const [n, i] of order.entries()) {
      if (want.every(w => found.has(no(w))) || performance.now() > until) break;
      if (n % 5 === 0) { app.ui.busy(`Reading sheet ${n + 1} of ${order.length}…`); await breath(); }
      news[i].textNo = await number(newPdf, i, skip);
      if (news[i].textNo) found.add(news[i].textNo);
    }
  }

  // ---- bringing them over -----------------------------------------------------
  /** From the More list: choose the PDF of the new revision. */
  function start() {
    app.ui.closeSheet({ soft: true });
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    if (!app.markups.length) return app.ui.toast('There are no markups on this drawing yet');
    pick.click();
  }
  pick.addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f && app.doc) await bring(f.name, new Uint8Array(await f.arrayBuffer()), f.lastModified);
  });

  /** Is this the PDF that is open? Its bytes are kept without Redline's own markups, so the size it came with counts too. */
  function isOpenOne(bytes, fp) {
    const d = app.doc;
    if (d.fp && d.fp === fp && app.sameFile(bytes)) return true;
    return d.bytes.length === bytes.length && d.bytes.every((v, i) => v === bytes[i]);
  }

  /** The whole of it: look at the new PDF, ask which sheet is which, work out the moves, open it, put the markups on. */
  async function bring(name, bytes, modified = 0) {
    const doc = app.doc;
    app.tools.cancelPending({ discard: true });
    app.ui.busy('Looking at the new revision…');
    let pdf = null, plan = null, skipped = 0;
    bringing = true;
    try {
      pdf = await app.loadPdfjs(bytes);
      if (app.doc !== doc) return;
      const fp = (pdf.fingerprints || [])[0] || null;
      if (isOpenOne(bytes, fp)) { app.ui.busy(null); return app.ui.alert('That is the drawing you have open', 'Choose the PDF of the new revision instead.'); }

      // The new revision may have been opened before. Then the markups go onto that copy, beside what is on it.
      const kin = (await store.listDocs().catch(() => [])).filter(d => d.id !== doc.id && d.name === name && d.fp === fp);
      const sum = app.sumOf(bytes);
      let twin = kin.find(d => (d.srcSum ? d.srcSum === sum : d.srcSize === bytes.length)) || null;
      const other = !twin && kin.find(d => (d.markups || []).length);
      if (other) {
        // The same drawing, marked up here and exported since: its file now has another size.
        app.ui.busy(null);
        const answer = await app.ui.choose('This drawing is already on this device', 'The copy here has markups on it. Put these beside them, or open the file you chose as a second drawing with the same name?', ['Put them on my copy', 'Open it as a second drawing']);
        if (answer < 0 || app.doc !== doc) return;
        if (answer === 0) twin = other;
        app.ui.busy('Looking at the new revision…');
      }
      const cameFrom = id => ((twin.carried.place || {})[id] || {}).from ?? twin.carried.fromId;
      if (twin && twin.carried && (twin.markups || []).some(m => twin.carried.ids && twin.carried.ids[m.id] && cameFrom(m.id) === doc.id)) {
        app.ui.busy(null);
        const answer = await app.ui.choose('These were brought over before', 'The new revision already has markups from this drawing on it. Bringing them again puts a second copy on top.', ['Open the new revision', 'Bring them again']);
        if (answer < 0 || app.doc !== doc) return;
        if (answer === 0) { await app.openStored(twin.id); if (left()) await review(); return; }
        app.ui.busy('Looking at the new revision…');
      }

      // The copy here may have had pages taken out, added or moved since: which sheet is which goes by the pages it has now.
      const kept = twin && await store.loadFile(twin.id);
      if (kept) { app.closePdf(pdf); pdf = null; pdf = await app.loadPdfjs(new Uint8Array(kept)); }
      if (app.doc !== doc) return;

      // Stamps and the like from Revu go along as pictures. What only means something in the old file stays there: the
      // layer a markup is on, and its columns.
      if (app.extPics) await app.extPics.ready(app.markups.filter(m => m.type === 'ext'));
      if (app.doc !== doc) return;
      // What was said about a markup goes with it, each reply under the name and the time it had.
      const named = new Map(), nameFor = (m, n) => { const id = name16(); if (n.key) named.set(`${m.id}:${n.key}`, id); return id; };
      const said = m => app.replies.talk(app.getMarkup(m.id) || m).filter(isReply).map(n => ({ id: nameFor(m, n), by: n.by || (n.here ? '' : 'No name'), at: n.made || n.at || '', text: n.text, ...(n.edited ? { edited: n.at } : null) }));
      // A review stamp says that somebody looked at this revision: nobody has looked at the new one.
      const signed = app.markups.filter(m => m.rs).length, list = app.markups.filter(m => !m.rs).map(app.asSymbol).filter(Boolean).map(({ oc, cols, talk, ...m }) => { const t = said(m); return t.length ? { ...m, talk: t } : m; });
      skipped = app.markups.length - signed - list.length;
      if (!list.length) { app.ui.busy(null); return app.ui.alert('Nothing to bring over', skipped ? 'The only markups here are stamps or pictures made in Revu, and Redline could not make a picture of them.' : 'The only markups here are review stamps. They are about this revision and stay with it.'); }
      const marked = [...new Set(list.map(m => m.page))].filter(p => p >= 0 && p < doc.pageCount).sort((a, b) => a - b);
      // A count also says what is open on sheets where nothing was counted, and so perhaps nothing is marked.
      const quiet = [...new Set(list.flatMap(m => ((m.alike && m.alike.open) || []).map(o => o.page ?? m.page)))].filter(p => p >= 0 && p < doc.pageCount && !marked.includes(p));
      const [olds, news] = [await namesIn(doc.pdf), await namesIn(pdf)];
      await readNumbers(doc.pdf, olds, pdf, news, [...marked, ...quiet]);
      if (app.doc !== doc) return;
      // What stays behind: locked Revu markups are part of the page.
      const stay = { locked: 0, signed };
      for (let i = 0; i < doc.pageCount; i++) stay.locked += (await app.annotsOf(i, doc.pdf)).filter(a => a && (a.annotationFlags & 128) && !(a.annotationFlags & 34) && !['Link', 'Widget', 'Popup'].includes(a.subtype) && !(a.titleObj && a.titleObj.str === 'AutoCAD SHX Text')).length;
      const rows = matchPages(olds, news, marked).map(r => ({ ...r, n: list.filter(m => m.page === r.page).length }));
      app.ui.busy(null);
      stay.over = hasOwn(twin) ? 0 : oversOf(doc, sum).length;
      const pairs = await askSheets(name, rows, olds, news, skipped, stay);
      if (!pairs || app.doc !== doc) return;

      app.ui.busy('Lining up the sheets…');
      const beside = matchPages(olds, news, quiet).filter(r => r.to >= 0 && !r.guess && !pairs.some(p => p.to === r.to));
      plan = await workOut(doc, pdf, list, [...pairs, ...beside], i => olds[i].no || olds[i].textNo || app.sheets.nameOf(i));
      if (app.doc !== doc) return;
      app.closePdf(pdf);
      pdf = null;
      await putOn(doc, name, bytes, modified, twin, plan, skipped, named);
    } catch (e) {
      console.error(e);
      if (e && /Password|destroyed|Worker was/i.test(`${e.name} ${e.message}`)) return app.ui.toast('The new revision was not opened');
      app.ui.alert('That did not work', plan ? 'The markups could not be brought over. This drawing has not been changed.' : 'The new file may not be a PDF, or it may be damaged. This drawing has not been changed.');
    } finally {
      bringing = false;
      if (pdf) app.closePdf(pdf);
      app.ui.busy(null);
    }
  }

  /** What to call a page: its name, the number read off the sheet, or its place. */
  const called = (names, i) => names[i].name || (names[i].textNo ? `${names[i].textNo} (page ${i + 1})` : `Page ${i + 1}`);
  /** One row for each marked sheet: where its markups go. Gives [{ page, to }], or null if the sheet was closed. */
  function askSheets(file, rows, olds, news, skipped, stay) {
    return new Promise(resolve => {
      let answer = null;
      const go = h('button', { class: 'btn primary', onclick: () => { answer = rows.filter(r => r.to >= 0).map(r => ({ page: r.page, to: r.to })); app.ui.closeSheet(); } });
      const count = () => {
        const n = rows.reduce((t, r) => t + (r.to >= 0 ? r.n : 0), 0);
        go.textContent = n ? `Bring over ${plural(n, 'markup')}` : 'Every sheet is left out';
        go.disabled = !n;
      };
      const line = r => {
        const lost = r.to < 0, no = olds[r.page].no || olds[r.page].textNo;
        const note = h('span', { class: 'carry-guess', hidden: !r.guess, html: icon('warn', 18) });
        note.append(h('span', {}, !lost ? 'A guess. Check this one.' : no ? `${no} was not found in the new file` : 'No match found in the new file'));
        const sel = h('select', { 'aria-label': `Where the markups on ${called(olds, r.page)} go` },
          h('option', { value: '-1' }, 'Leave out'), news.map((p, i) => h('option', { value: i }, p.name ? `${p.name} (page ${i + 1})` : called(news, i))));
        sel.value = String(r.to);
        const row = h('div', { class: 'carry-row' },
          h('div', { class: 'carry-old' }, h('b', {}, called(olds, r.page)), h('span', { class: 'muted' }, plural(r.n, 'markup'))),
          h('div', { class: 'carry-new' }, sel, note));
        const paint = () => { row.classList.toggle('out', r.to < 0); count(); };
        sel.addEventListener('change', () => { r.to = Number(sel.value); note.hidden = true; paint(); });
        paint();
        return row;
      };
      const guesses = rows.filter(r => r.guess).length;
      app.ui.openSheet('Bring markups to a new revision', [
        h('div', { class: 'file-out' }, file),
        h('p', { class: 'muted' }, `${guesses ? 'Check which sheet is which, the ones with a warning first.' : 'Check that each sheet goes to the right one.'} If the plan has moved on the sheet, the markups move with it.`),
        h('div', { class: 'carry-rows' }, rows.map(line)),
        skipped ? h('p', { class: 'muted' }, `${plural(skipped, 'stamp or picture', 'stamps or pictures')} made in Revu could not be read, so ${skipped === 1 ? 'it is' : 'they are'} left out. ${skipped === 1 ? 'It stays' : 'They stay'} on the old drawing.`) : null,
        stay.signed ? h('p', { class: 'muted' }, `${plural(stay.signed, 'review stamp')} not brought over: only on the old drawing.`) : null,
        stay.locked ? h('p', { class: 'muted' }, `${plural(stay.locked, 'locked Revu markup')} not brought over: only on the old drawing.`) : null,
        stay.over ? h('p', { class: 'muted' }, `The ${stay.over > 1 ? 'overlays go' : 'overlay goes'} along too.`) : null,
        h('p', { class: 'muted' }, 'The drawing you have open stays on this device as it is.'),
        h('div', { class: 'row' }, go, h('button', { class: 'btn', onclick: () => app.ui.closeSheet() }, 'Cancel')),
      ].filter(Boolean), { wide: true, onClose: () => resolve(answer) });
      count();
    });
  }

  /** Copies of the markups in their new places. Nothing is changed yet. `nameOf`: what a sheet of the old one is called. */
  async function workOut(doc, pdf, list, pairs, nameOf) {
    const out = [], counted = new Map(), ways = new Map();              // for each old sheet: where a place on it is on the new one
    for (const { page, to } of pairs) {
      const a = await read(doc.pdf, page), b = await read(pdf, to);
      await breath();
      const fit = lineUp(a.words, b.words, a, b), mine = list.filter(m => m.page === page);
      const made = copies(mine);
      made.forEach((m, i) => { if (m.alike) counted.set(m, mine[i]); });
      const units = new Map();                                 // a group moves as one, or it would come apart
      made.forEach((m, i) => {
        const key = m.group || m.id, u = units.get(key);
        if (u) { u.ms.push(m); u.was.push(mine[i].id); } else units.set(key, { ms: [m], was: [mine[i].id] });
      });
      const boxes = (ms, of) => ms.map(m => of(m, app.shapesOf(m).bbox)).reduce(unite);
      for (const u of units.values()) {
        const inTitle = fit.plain && shiftAt(fit.plain.ps, boxes(u.ms, targetOf), a.w, a.h, null).how === 'near', f = inTitle ? fit.plain : fit;
        for (const m of u.ms) { m.page = to; place(m, f, a, app.shapesOf(m).textBox); }
        const box = boxes(u.ms, (m, b) => b), move = shiftAt(f.ps, boxes(u.ms, targetOf), f.W, f.H, f.sheet);
        // A smaller sheet could leave it off the paper, where it cannot be reached.
        const x = box.x + box.w / 2 + move.dx, y = box.y + box.h / 2 + move.dy, inX = clamp(x, 0, b.w) - x, inY = clamp(y, 0, b.h) - y;
        for (const m of u.ms) shift(m, move.dx + inX, move.dy + inY);
        u.box = { ...box, x: box.x + move.dx + inX, y: box.y + move.dy + inY };
        u.rec = {
          page, dx: move.dx, dy: move.dy,
          note: f.sized ? 'size' : inX || inY ? 'off' : move.how === 'none' ? 'lost' : undefined,
          flat: f.turn || f.s !== 1 ? false : undefined,       // turned or resized: the old sheet cannot simply be laid under it
        };
      }
      ways.set(page, ({ x, y, r }, own) => {
        const dot = { type: 'count', pts: [[x, y]] }; place(dot, fit, a);
        const [px, py] = dot.pts[0], move = shiftAt(fit.ps, { x: px, y: py, w: 0, h: 0 }, fit.W, fit.H, fit.sheet);
        if (move.how === 'none' && !own) return null;          // with nothing to go by it would point at an empty spot, on a sheet where nobody expects it
        return { page: to, x: clamp(r2(px + move.dx), 0, b.w), y: clamp(r2(py + move.dy), 0, b.h), ...(r ? { r: r2(r * fit.s) } : null) };
      });
      if (made.length) out.push({ page, to, fit, high: b.h, made, units: [...units.values()] });
    }
    // Only now is it known which sheets come along. A count that stays behind hands on what it says of other sheets, as when its sheet is deleted (pages.js).
    const at = (p, o, own) => (ways.has(p) ? ways.get(p)(o, own) : null);
    for (const [m, was] of counted) m.alike = stillOpen(was.alike, was.page, at, nameOf);
    for (const g of list.filter(m => m.alike && !ways.has(m.page))) {
      const next = [...counted.keys()].find(m => m.label === g.label); if (!next) continue;
      const { open, missed = [] } = stillOpen(g.alike, g.page, at, nameOf), all = [...new Set([...missed, ...(next.alike.missed || [])])];
      next.alike = { ...next.alike, open: [...open, ...next.alike.open], ...(all.length ? { missed: all } : null) };
    }
    return out;
  }

  const spareName = (name, taken) => { const base = name.replace(/\.pdf$/i, ''); for (let i = 1; ; i++) { const n = `${base} (new revision${i > 1 ? ` ${i}` : ''}).pdf`; if (!taken.has(n)) return n; } };

  /** The PDFs that lie over a drawing (overlay.js), without the new revision itself: that one may have been laid over it to see what changed. */
  const oversOf = (d, sum) => ((d.over && d.over.layers) || []).filter(l => l.key !== `over.${sum}`);
  /** Has it overlays of its own, or had it some that were taken off? Then it keeps to that. */
  const hasOwn = d => !!(d && d.over && ((d.over.layers || []).length || (d.over.out || []).length));
  /** What lies over the old revision lies over the new one as well, sheet by sheet; the old one keeps it too. Gives what there is to say about it. */
  async function coverToo(over, layers, bytes, old, plan) {
    const doc = app.doc;
    if (!layers.length || hasOwn(doc)) return '';
    const cur = layers.some(l => l.id === over.cur) ? over.cur : layers[0].id, got = await app.overlay.along(
      { ...over, out: [], mode: 'overlay', filed: false, cur, layers }, () => bytes || store.loadFile(old.id), doc.bytes, { hints: new Map(plan.map(s => [s.page, s.to])), passwords: [old.password, doc.password] });
    if (app.doc !== doc || !got) return '';
    doc.over = got.over;
    app.overlay.renew();
    const { text = '' } = app.overlay.tell(got) || {};
    return text && ` ${text}`;
  }

  /** Open the new revision as a drawing of its own and add the copies, as one step that undo takes back. `named`: what each reply is called there, by markup and reply. */
  async function putOn(old, name, bytes, modified, twin, plan, skipped, named) {
    const was = { id: old.id, name: old.name, scale: JSON.parse(JSON.stringify(old.scale)), stands: app.keeps.standing(old) };
    const over = JSON.parse(JSON.stringify(old.over || null)), layers = over ? oversOf({ over }, app.sumOf(bytes)) : [], oldBytes = old.bytes;
    app.ui.busy('Opening the new revision…');
    if (twin) {
      await app.openStored(twin.id);
      if (!app.doc || app.doc.id !== twin.id) return;
    } else {
      // Revisions usually have the same file name, and some have the same identity inside. Under a name nobody uses yet
      // the app opens it as a new drawing without weighing it up against the old one. It has its own name all the same, from the start.
      const for_now = spareName(name, new Set((await store.listDocs().catch(() => [])).map(d => d.name)));
      await app.openBytes(for_now, bytes, { modified, called: name });
      if (!app.doc || app.doc === old || app.doc.id === old.id || app.doc.name !== name) return;        // it said what was wrong
    }
    // It is up, and its veil went with that. What lies over it can take a while: nobody is to go to another drawing in the middle of this.
    app.ui.busy('Opening the new revision…');
    const doc = app.doc, covers = await coverToo(over, layers, oldBytes, old, plan).finally(() => app.ui.busy(null)), here = new Map(app.markups.map(m => [m.id, m]));
    if (app.doc !== doc) return;
    // An id made from an object number (a.12) means nothing in another file: the markup itself has to be the same.
    const already = (id, u) => {
      const m = here.get(id);
      if (!m || !/^a\.\d+$/.test(id)) return !!m;
      return app.sameMark(m, u.ms[u.was.indexOf(id)]);
    };
    let twice = 0;
    // A revision made from an exported copy has these markups on it already.
    const sets = plan.map(s => ({ ...s, units: s.units.filter(u => { const dup = u.was.every(id => already(id, u)); if (dup) twice += u.ms.length; return !dup; }) }));
    const keep = new Set(sets.flatMap(s => s.units.flatMap(u => u.ms)));
    const added = sets.flatMap(s => s.made.filter(m => keep.has(m)));
    if (!added.length) {
      app.ui.refresh(); app.saveNow();
      return app.ui.toast(`${twice ? 'The new revision already has these markups on it' : 'Nothing was brought over'}${covers && `.${covers}`}`);
    }

    // Pins keep their numbers, unless the new revision has a pin with that number.
    const numbers = new Set(app.markups.filter(m => m.type === 'pin').map(m => m.n));
    let next = Math.max(0, ...numbers, ...added.filter(m => m.type === 'pin').map(m => m.n || 0)) + 1;
    for (const m of added) if (m.type === 'pin') { if (!m.n || numbers.has(m.n)) m.n = next++; numbers.add(m.n); }
    app.pushUndo();                // before the scale: undo takes that back too
    // A scale set by hand on the old sheet goes along. Whatever is set on the new one already stands.
    for (const s of sets) {
      const mpp = was.scale.pages[s.page] ?? was.scale.def;
      if (mpp && !doc.scale.def && !doc.scale.pages[s.to]) doc.scale.pages[s.to] = mpp / s.fit.s;
    }
    // Job, firms, lists and words not sent go along where the new one has nothing of its own. Not the revision: that is what is new.
    const ids = new Map(sets.flatMap(s => s.units.flatMap(u => u.was.map((id, i) => [id, u.ms[i].id])))), { job, trades, drafts } = was.stands;
    delete job.rev;
    for (const t of Object.values(trades)) for (const l of [t.last, t.before, t.saved]) if (l && Array.isArray(l.pins)) l.pins = l.pins.map(([id, ...n]) => [ids.get(id) || id, ...n]);
    // Words not sent (drafts.js) are for a markup, or for one's own reply on it that is being changed.
    const wordsFor = key => { const [what, id, of] = key.split(':'), to = ids.get(id); return of ? to && named.has(`${id}:${of}`) && `${what}:${to}:${named.get(`${id}:${of}`)}` : (to || here.has(id)) && `${what}:${to || id}`; };
    const mine = { ...was.stands, drafts: Object.fromEntries(Object.entries(drafts).map(([k, d]) => [wordsFor(k), d]).filter(([k]) => k)) };
    const { values } = app.keeps.join({}, mine, app.keeps.standing(doc));
    for (const k of app.keeps.all) if (['job', 'trades', 'drafts'].includes(k.key)) k.put(doc, values[k.key]);
    app.emit('job');
    await assets.load(assets.idsOf(added));
    if (app.doc !== doc) return;

    // In the order they are read: sheet by sheet, in bands down the page, left to right.
    const units = sets.flatMap(s => s.units.map(u => ({ ...u, to: s.to, band: Math.floor((u.box.y + u.box.h / 2) / Math.max(1, s.high / 8)) })));
    units.sort((a, b) => a.to - b.to || a.band - b.band || a.box.x - b.box.x);
    const before = doc.carried && doc.carried.ids ? doc.carried : null;
    const c = { from: was.name, fromId: was.id, ids: {}, place: {}, skipped };
    if (before) for (const id of Object.keys(before.ids)) { c.ids[id] = before.ids[id]; c.place[id] = { from: before.fromId, ...(before.place || {})[id], flat: false }; }
    for (const u of units) for (const m of u.ms) { c.ids[m.id] = 'todo'; c.place[m.id] = { ...u.rec, from: was.id }; }

    app.markups.push(...added);
    const mpp0 = new Map(added.map(m => [m.id, m.mpp]));
    app.rescale(added.filter(m => MEASURE_TYPES.has(m.type)));
    for (const m of added) if (m.mpp !== mpp0.get(m.id) && !(Math.abs(m.mpp / mpp0.get(m.id) - 1) < 0.005) && !c.place[m.id].note) c.place[m.id].note = 'scale';
    doc.carried = c;
    app.changed();
    app.saveNow();
    app.ui.toast(`${plural(added.length, 'markup')} brought over${twice ? `, ${twice} already there` : skipped ? `. ${skipped} from Revu left behind` : ''}. ${added.length > 1 ? 'Check each one.' : 'Check its place.'}${covers}`);
    await review();
  }

  // ---- looking at each one ----------------------------------------------------
  let on = false;            // the bar is up
  let now = null;            // id of the first markup of the stop we are at
  let seen = new Set();      // which of the carried markups there were the last time we looked
  let under = false;         // the old revision is laid under the new one
  let old = null;            // its PDF while the bar is up
  let drawn = '';            // the shift the old sheet was last laid with
  let hasOld = false;        // the old drawing is still on this device
  let again = false;         // all are checked and the user is looking through them once more
  let resume = null;         // a drawing that was closed in the middle of checking, until its first page is up
  let bringing = false;      // markups are on their way over

  const carried = () => { const c = app.doc && app.doc.carried; return c && c.ids && typeof c.ids === 'object' ? c : null; };
  /** What there is to look at, in order: [{ ids, from, to }], a group as one stop. `from` and `to` are its numbers in the list. */
  function stops() {
    const c = carried();
    if (!c) return [];
    const there = new Map(app.markups.filter(m => c.ids[m.id]).map(m => [m.id, m])), groups = new Map(), out = [];
    Object.keys(c.ids).forEach((id, i) => {
      const m = there.get(id);
      if (!m) return;
      const g = m.group ? `${m.group} ${m.page}` : null;
      if (g && groups.has(g)) { const s = groups.get(g); s.ids.push(id); s.to = i + 1; return; }
      const s = { ids: [id], from: i + 1, to: i + 1, page: m.page };
      if (g) groups.set(g, s);
      out.push(s);
    });
    return out;
  }
  const isOpen = s => s.ids.some(id => carried().ids[id] !== 'kept');
  const left = () => stops().filter(isOpen).reduce((n, s) => n + s.ids.length, 0);
  const at = (list = stops()) => list.find(s => s.ids.includes(now)) || null;
  const placeOf = id => (carried().place || {})[id] || null;

  /** One step at a time: a second tap waits for the page the first one is still fetching. */
  let line = Promise.resolve();
  const inLine = fn => { line = line.then(fn).catch(e => console.warn('check', e)); return line; };

  const NOTE = {
    size: 'The sheet size changed. Check where this landed.',
    off: 'This was off the new sheet. Move it to its place.',
    scale: 'This sheet has another scale: it now measures something else.',
    lost: 'Could not tell where this belongs. Check its place.',
  };
  function paint() {
    bar.hidden = !on;
    app.el.stage.classList.toggle('checking', on);
    if (!on) { app.el.stage.style.removeProperty('--carrybar'); return; }
    const c = carried(), list = stops(), s = at(list), total = Object.keys(c.ids).length, n = left();
    const from = short(c.from) && short(c.from) !== short(app.doc.name) ? short(c.from) : 'the old revision';
    const b = (name, label, onclick, extra = {}) => h('button', { class: 'tb icon', 'aria-label': label, title: label, html: icon(name), onclick, ...extra });
    bar.textContent = '';
    if (!list.length) again = false;
    bar.classList.toggle('done', !n && !again);
    if (!n && !again) {
      const kept = Object.keys(c.ids).filter(id => c.ids[id] === 'kept' && app.getMarkup(id)).length, gone = total - kept;
      bar.append(h('div', { class: 'carry-say', role: 'status' }, h('b', {}, `All ${total} checked`), h('span', {}, `${kept} kept, ${gone} deleted`)),
        h('div', { class: 'carry-do' },
          list.length ? h('button', { class: 'tb', onclick: () => { again = true; inLine(() => show(stops()[0])); } }, 'Look again') : null,
          h('button', { class: 'tb primary', onclick: stop }, 'Done')));
    } else if (s) {
      const rec = placeOf(s.ids[0]), open = isOpen(s), note = open && rec && NOTE[rec.note];
      const num = s.ids.length > 1 ? `${s.from} to ${s.to}` : `${s.from}`;
      const say = note || (open ? `Not checked yet. ${n} left.` : n ? `Kept. ${n} left.` : 'Kept. All are checked.');
      const sheet = hasOld ? h('button', {
        class: 'tb carry-under', 'aria-pressed': String(under), 'aria-label': 'Old revision underneath', title: 'Lay the old revision under this one',
        html: `${icon('layers')}<span>Old revision</span>`, onclick: () => inLine(underneath),
      }) : null;
      const key = (colour, t) => h('span', { class: 'carry-key' }, h('span', { class: 'sw', style: `--c:${colour}` }), t);
      bar.append(
        h('div', { class: 'carry-step' }, b('prev', 'Previous', () => step(-1)), b('next', 'Next', () => step(1))),
        h('div', { class: 'carry-say', role: 'status' }, h('b', {}, `${num} of ${total} from ${from}`),
          under ? h('span', {}, key('var(--here)', 'new'), key('var(--there)', 'old'), rec && rec.flat === false ? 'Cannot be laid under this sheet' : null) : h('span', { class: note ? 'warn' : null }, say)),
        h('div', { class: 'carry-do' }, sheet,
          h('button', { class: 'tb carry-del', html: `${icon('trash')}<span>Delete</span>`, 'aria-label': 'Delete', onclick: () => remove() }),
          h('button', { class: 'tb primary carry-keep', html: `${icon('check')}<span>Keep</span>`, onclick: () => inLine(keep) })),
        b('close', 'Stop checking for now', stop));
    }
    app.el.stage.style.setProperty('--carrybar', `${bar.offsetHeight}px`);
  }

  /** Go to a stop: its page, itself picked, and enough round it to see where it belongs. */
  async function show(s) {
    const { doc, view } = app, c = carried();
    if (!on || !s || !c) return;
    now = s.ids[0];
    c.at = now;
    if (app.editing) app.commitEdit();
    if (s.page !== doc.pageIndex) {
      await app.goPage(s.page);
      if (app.doc !== doc || !on) return;
      if (s.page !== doc.pageIndex || app.view !== view) return paint();          // gone on already, or the other half is in hand: the bar still says which one is up
    } else if (under && layKey() !== drawn) app.viewer.refresh();
    if (under) drawn = layKey();
    if (app.tool !== 'select') app.setTool('select');
    app.select(now);
    paint();
    const boxes = s.ids.map(app.getMarkup).filter(Boolean).map(m => app.shapesOf(m).bbox);
    if (!boxes.length) return;
    const box = boxes.reduce(unite), st = app.el.stage.getBoundingClientRect(), v = app.viewer;
    const room = 110 * ((doc.pageInfo && doc.pageInfo.k) || 1), free = Math.max(120, st.height - bar.offsetHeight - 24);
    const want = Math.min(st.width / (box.w + 2 * Math.max(room, box.w * 0.15)), free / (box.h + 2 * Math.max(room, box.h * 0.15)));
    const scale = clamp(want, v.fitScale, Math.max(v.fitScale, 4));
    v.setView({ scale, tx: st.width / 2 - (box.x + box.w / 2) * scale, ty: 8 + free / 2 - (box.y + box.h / 2) * scale }, { settle: true });
    app.saveSoon();
  }

  /** Back or on by one, round the ends. Kept ones can be looked at again. */
  const step = dir => inLine(async () => {
    const list = stops();
    if (!on || !list.length) return;
    let i = list.findIndex(s => s.ids.includes(now));
    if (i < 0) i = dir > 0 ? -1 : 0;
    await show(list[(i + dir + list.length) % list.length]);
  });
  /** The next one that has not been looked at, going round; at the end, the line that sums it up. */
  async function onward() {
    const list = stops(), order = Object.keys(carried().ids), here = order.indexOf(now);
    const next = list.filter(isOpen).sort((a, b) => ((a.from - 1 - here + order.length) % order.length) - ((b.from - 1 - here + order.length) % order.length))[0];
    if (next) return show(next);
    again = false;
    app.select(null);
    paint();
  }
  async function keep() {
    const s = at();
    if (!s) return onward();
    for (const id of s.ids) carried().ids[id] = 'kept';
    app.saveNow();
    await onward();
  }
  async function remove() {
    const s = at(), { doc } = app;
    if (!s) return;
    if (app.editing) app.commitEdit();
    const gone = new Set(s.ids);
    // What others answered goes with it: asked, as when it is deleted on the drawing.
    if (app.markups.some(m => gone.has(m.id) && app.repliedTo(m)) && (!(await app.mayDelete(app.markups.filter(m => gone.has(m.id)))) || app.doc !== doc)) return;
    app.pushUndo();
    app.markups = app.markups.filter(m => !gone.has(m.id));
    app.sel = null;
    app.changed();              // `tidy` hears of it and goes on to the next one
    app.saveNow();
  }

  /** Markups changed while the bar is up: go on from one that was deleted, back to one that undo returned. */
  function tidy() {
    if (!carried()) return;
    const there = new Set(app.markups.filter(m => carried().ids[m.id]).map(m => m.id)), had = seen;
    seen = there;
    // Undo took the whole lot back.
    if (!there.size && had.size && app.redoStack.length) {
      stop();
      return app.ui.toast(`Undo took ${had.size === 1 ? 'the markup' : `all ${had.size} markups`} brought over off again. Redo puts ${had.size === 1 ? 'it' : 'them'} back.`);
    }
    if (!on) return;
    const back = [...there].filter(id => !had.has(id));
    if (back.length) return inLine(() => show(stops().find(s => s.ids.includes(back[0]))));
    if (now && !there.has(now)) return inLine(onward);
    paint();
  }
  app.on('change', () => { if (app.doc && app.doc.carried) setTimeout(tidy, 0); });

  /** Tapping another markup that was brought over makes that the one the bar is about. */
  function follow() {
    if (!on || (!left() && !again)) return;
    const ids = app.picked().map(m => m.id);
    if (!ids.length || ids.includes(now)) return;
    const s = stops().find(x => ids.every(id => x.ids.includes(id)));
    if (!s) return;
    now = s.ids[0];
    carried().at = now;
    if (under && layKey() !== drawn) { drawn = layKey(); app.viewer.refresh(); }
    paint();
  }
  app.el.stage.addEventListener('pointerup', e => { if (on && !bar.contains(e.target)) setTimeout(follow, 0); });
  app.on('props', () => { if (on) setTimeout(follow, 0); });
  new ResizeObserver(() => { if (on) app.el.stage.style.setProperty('--carrybar', `${bar.offsetHeight}px`); }).observe(bar);          // also when a half gets narrower beside the other

  /** `stay`: with two sheets side by side this one was only taken in hand again. The bar is there, and the sheet stays as it is: a hand may be on it. */
  async function review(stay = false) {
    if (!app.doc || !stops().length) return;
    const doc = app.doc, c = carried(), list = stops();
    on = true;
    c.open = true;
    seen = new Set(list.flatMap(s => s.ids));
    now = null;
    again = !left();
    hasOld = !!(c.fromId && await store.getDoc(c.fromId).catch(() => null));
    if (app.doc !== doc || !on) return;
    const first = list.find(s => s.ids.includes(c.at) && isOpen(s)) || list.find(isOpen) || list[0];
    if (stay) { now = first.ids[0]; return paint(); }
    await inLine(() => show(first));
  }

  /** Put the bar away. What has been kept so far stays kept. */
  function stop() {
    if (!on) return;
    on = false;
    const c = carried();
    if (c) { c.open = false; app.saveNow(); }
    dropOld();
    paint();
    const n = c ? left() : 0;
    if (n) app.ui.toast(`${n} left to check. Find them under More.`);
  }

  // ---- the old revision underneath --------------------------------------------
  /** Which old sheet goes under this one and how far it has to move: as for the markup being looked at, if it is here. */
  function layFor(page) {
    const c = carried();
    if (!c) return null;
    const list = stops().filter(s => s.page === page), s = list.find(x => x.ids.includes(now)) || list[0], rec = s && placeOf(s.ids[0]);
    return rec && Number.isInteger(rec.page) && rec.flat !== false ? { page: rec.page, dx: rec.dx || 0, dy: rec.dy || 0 } : null;
  }
  const layKey = () => JSON.stringify(layFor(app.doc.pageIndex));

  let where = null;             // the sheet it lies under: with two side by side the other one may be in hand by now
  async function underneath() {
    if (!on) return;
    if (under) { under = false; where.viewer.setCompare(null); return paint(); }
    const doc = app.doc, c = carried();
    if (!old) {
      app.ui.busy('Opening the old revision…');
      try {
        const buf = await store.loadFile(c.fromId);
        if (!buf) { hasOld = false; paint(); return app.ui.toast('The old revision is no longer on this device'); }
        const pdf = await app.loadPdfjs(new Uint8Array(buf));
        if (app.doc !== doc || !on) return app.closePdf(pdf);
        old = pdf;
      } catch (e) {
        console.warn('old revision', e && e.message);
        return app.ui.toast('The old revision would not open');
      } finally { app.ui.busy(null); }
    }
    app.compare.stop();         // one overlay at a time
    under = true;
    drawn = layKey();
    where = app.view;
    where.viewer.setCompare(old, layFor, () => { under = false; paint(); });
    paint();
  }
  function dropOld() {
    if (under) where.viewer.setCompare(null);
    under = false;
    if (old) app.closePdf(old);
    old = null;
  }
  // Ordinary comparing draws in the same place: it takes over from ours.
  const compareStart = app.compare.start;
  app.compare.start = () => { if (under) { dropOld(); paint(); } compareStart(); };

  // ---- opening and closing drawings -------------------------------------------
  app.on('doc', doc => {
    // Another drawing, or this one with its pages changed: the old sheet no longer lies right.
    dropOld();
    resume = null;
    if (on && (!carried() || !stops().length || !seen.size || ![...seen].some(app.getMarkup))) on = false;
    seen = new Set(carried() ? stops().flatMap(s => s.ids) : []);
    if (on) { /* goes on with what is here */ }
    else if (carried() && doc.carried.open && left()) resume = doc;       // it was closed in the middle of checking
    paint();
  });
  app.on('page', () => {
    if (under && app.view !== where) { dropOld(); paint(); }
    if (!resume || resume !== app.doc || bringing) return;
    resume = null;
    const doc = app.doc;
    setTimeout(() => { if (app.doc === doc && !on) review(app.split.on); }, 0);
  });
  app.on('close', () => { dropOld(); on = false; resume = null; paint(); });

  // ---- the More list ----------------------------------------------------------
  app.ui.addMore('revisions', {
    order: 5, icon: 'check', get title() { return `Go on checking (${left()} left)`; }, text: 'Markups brought over from the last revision that you have not looked at yet.',
    when: () => !!app.doc && !on && left() > 0, onclick: () => { app.ui.closeSheet({ soft: true }); review(); },
    menu: 'document', menuTitle: () => (left() ? `Go on checking (${left()} left)` : 'Go on checking'), part: 3, menuOrder: 40,
  });
  app.ui.addMore('revisions', {
    order: 20, icon: 'carry', title: 'Bring markups to a new revision', text: 'Put these markups on a newer PDF of this drawing, then check each one.',
    when: () => !!app.doc, onclick: () => app.carry.start(),
    menu: 'document', part: 3, menuOrder: 30,
  });

  app.carry = { start, review, stop, bring, get active() { return on; }, get left() { return left(); } };
}
