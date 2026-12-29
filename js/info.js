// What a saved PDF says of its job beside the markups, so that the next device knows it: { job, trades }. exportPdf is handed it (`info`) and
// writes it as /RedlineInfo into the catalog, importPdf gives it back.
//   job     { number, address, rev }
//   trades  { Electrical: { firm: its name, last, before, saved } }        last, before, saved: what was handed over to them, { at, pins: [[id, number], …] }
//
// Only from a drawing with a trade or a date on some pin, and only in the editable copy of the whole of it. Of a firm it is the name and nothing
// else: who is asked for there, the e-mail and the phone number are nobody's business who is sent the drawing. No DOM in here.
import { HANDED, anyTrades, cleanTrade, onceEach } from './trades.js';

const words = (v, most = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, most) : '');
const filled = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
const MOST = 100, PINS = 5000;
const jobOf = j => filled({ number: words(j && j.number), address: words(j && j.address), rev: words(j && j.rev, 40) });
/** A list that was handed over: when, and which pins were on it. */
function listOf(l) {
  const at = l && typeof l === 'object' ? (typeof l.at === 'string' ? Date.parse(l.at) : Number(l.at)) : 0;
  if (!(at > 0) || !Array.isArray(l.pins)) return null;
  return { at, pins: l.pins.filter(p => Array.isArray(p) && words(p[0], 80)).slice(0, PINS).map(([id, n]) => [words(id, 80), Math.max(0, Math.round(Number(n)) || 0)]) };
}
/** `trades` of a drawing or of a file, with nothing else in it than what is meant to be there; `firms` { trade: { firm } } are the names. */
function tradesOf(trades, firms) {
  // The list may stand under "fire" and the firm under "Fire", which is one trade.
  const of = (all, pick) => onceEach(Object.fromEntries(Object.entries(all || {}).slice(0, MOST).map(([t, x]) => [cleanTrade(t), filled(pick(x || {}))]).filter(([t, x]) => t && !(t in Object.prototype) && Object.keys(x).length)));
  const lists = of(trades, x => Object.fromEntries(HANDED.map(k => [k, listOf(x[k])]))), names = onceEach(of(firms, x => ({ firm: words(x.firm) })), lists);
  return Object.fromEntries([...new Set([...Object.keys(lists), ...Object.keys(names)])].map(t => [t, { ...names[t], ...lists[t] }]));
}

/** For the file: { doc, markups, firms: app.job.firms() }. Null for a drawing with nothing of the kind on it: that is written as before there was any. */
export const infoOf = ({ doc, markups, firms }) => (anyTrades(markups) ? { job: jobOf(doc.job), trades: tradesOf(doc.trades, firms) } : null);
/** Out of a file, which anybody may have written: always { job, trades }, with only what can be used. */
export function infoFrom(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}, trades = o.trades && typeof o.trades === 'object' && !Array.isArray(o.trades) ? o.trades : {};
  return { job: jobOf(o.job), trades: tradesOf(trades, trades) };
}

// ---- a markup out of a file ------------------------------------------------------------------------
// What stands in a PDF or a backup was mostly written by Redline, but anybody can write there. The rest of the program takes a markup at its word: a
// place that is no place would stop it from drawing the whole sheet. A cloud round a box a kilometre wide has more bumps than there is room for.
const num = v => typeof v === 'number' && Math.abs(v) <= 1e6, more0 = v => num(v) && v > 0, str = v => typeof v === 'string', flag = v => typeof v === 'boolean', whole = v => !!v && typeof v === 'object' && !Array.isArray(v);
const colour = v => str(v) && /^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(v), spot = v => whole(v) && num(v.x) && num(v.y), size = v => whole(v) && num(v.w) && num(v.h), each = (v, is) => Array.isArray(v) && v.every(is), row = v => each(v, p => Array.isArray(p) && num(p[0]) && num(p[1])) && v.length > 0, strs = v => each(v, str), either = (...is) => v => is.some(f => f(v));
/** Every value of a record of its own is a word, a number or a yes: nothing in there is drawn. */
const said = v => whole(v) && Object.values(v).every(either(str, num, flag, x => x === null || Number.isFinite(x)));
const HAS = {
  k: more0, page: num, opacity: num, fillOpacity: num, width: num, size: num, rot: num, n: num, bump: num, boxWidth: num, drop: num, pad: num, off: num, nw: num, nh: num, mpp: num, statusAt: Number.isFinite, fontSize: either(num, str), made: either(str, Number.isFinite), tag: either(flag, str),
  color: colour, fill: colour, textColor: colour, tint: colour, boxColor: colour, boxFill: colour, p: spot, p1: spot, p2: spot, tip: spot, at: spot, mm: size, paper: size, rect: v => spot(v) && size(v), box: v => whole(v) && num(v.ax) && num(v.ay) && (v.w == null || num(v.w)) && (v.h == null || num(v.h)),
  pts: row, lead: v => row(v) && v.length > 1, more: v => each(v, row), strokes: v => each(v, row), hist: v => each(v, Array.isArray), review: v => said(v) && [v.state, v.by, v.at].every(x => x == null || str(x)), rs: said, talk: v => each(v, t => whole(t) && ['id', 'by', 'text', 'ref'].every(x => t[x] == null || str(t[x]))), rows: v => each(v, r => whole(r) && (r.sym == null || str(r.sym)) && (r.tint == null || colour(r.tint))),
  alike: v => whole(v) && (v.open == null || each(v.open, spot)) && (v.missed == null || strs(v.missed)), names: whole, show: whole, hide: strs, foot: strs, photos: strs, cols: strs,
};
for (const f of ['id', 'type', 'label', 'text', 'name', 'note', 'subj', 'by', 'dash', 'head', 'shape', 'title', 'scope', 'status', 'due', 'trade', 'oc', 'group', 'sym', 'says', 'talign', 'valign', 'why', 'photo', 'pic']) HAS[f] = str;
const KINDS = { cloud: 1, cloudplus: ['rect', 'box', 'textColor'], callout: ['tip', 'box', 'textColor'], text: ['box', 'textColor'], arrow: ['p1', 'p2'], dim: ['p1', 'p2'], pen: ['pts'], hl: ['pts'], polyline: ['pts'], polygon: ['pts'], path: ['pts'], area: ['pts'], count: ['pts'], rect: ['rect'], ellipse: ['rect'], stamp: ['rect', 'sym'], sketch: ['rect', 'mm'], sig: ['rect', 'strokes'], ext: ['rect'], pin: ['p'], legend: ['at'] };
/**
 * The same markup if everything in it is what it should be, else null: then it stays what it is in the file, or is left out. `later`: one of a kind that is
 * not known here is let through as well. A backup may come from a newer Redline, and what it made is not to be lost by going through this one.
 */
export function markupFrom(m, { later = false } = {}) {
  if (!whole(m) || !m.id || !str(m.id) || m.id.length > 200) return null;
  const known = str(m.type) && Object.hasOwn(KINDS, m.type);
  if (!known && !(later && (m.type == null || (/^[a-z]{1,40}$/.test(m.type) && !(m.type in {}))))) return null;
  for (const [f, v] of Object.entries(m)) if (v != null && Object.hasOwn(HAS, f) && !HAS[f](v)) return null;
  if (!known) return m;
  if ((m.type === 'polyline' || m.type === 'path') && m.pts && m.pts.length < 2) return null;          // a line of one point: the sheet would not be drawn
  const needs = m.type === 'cloud' ? [m.pts ? 'pts' : 'rect'] : KINDS[m.type];
  return [...needs, ...(m.type === 'rect' || m.type === 'ellipse' ? [] : ['k']), ...(m.type === 'stamp' || m.type === 'ext' ? [] : ['color'])].every(f => m[f] != null) ? m : null;
}
/** A drawn symbol, { w, h, items } as assets.js keeps it: the same if every line and word of it can be drawn, else null. */
export function symbolFrom(a) {
  const maybe = is => v => v == null || is(v), ink = maybe(v => str(v) && /^[#\w(),.% -]{0,40}$/.test(v)), spots = l => whole(l) && str(l.s) && num(l.x) && num(l.y);
  const word = it => num(it.size) && maybe(num)(it.rot) && (it.lines ? each(it.lines, spots) : spots(it)), line = it => each(it.d, c => Array.isArray(c) && str(c[0]) && c[0].length === 1 && c.slice(1).every(num));
  const drawn = it => whole(it) && (it.t === 'text' ? word(it) : line(it)) && [it.stroke, it.fill, it.color].every(ink) && maybe(num)(it.w) && maybe(num)(it.opacity) && maybe(v => each(v, num))(it.dash);
  return whole(a) && more0(a.w) && more0(a.h) && each(a.items, drawn) ? a : null;
}
/** What stands in a backup beside the markups of a drawing: only what can be used of it. A colour goes into a style as it is, and so might an address on the web. */
export function besideFrom(d) {
  const maybe = is => v => v == null || is(v), over = d.over, layer = l => whole(l) && ['id', 'key', 'name'].every(k => str(l[k])) && maybe(colour)(l.color) && maybe(num)(l.fade) && maybe(Array.isArray)(l.mpps) && maybe(v => whole(v) && Object.values(v).every(whole))(l.pages) && [l.next, l.was].every(maybe(whole));
  const view = v => whole(v) && each(v.box, num) && v.box.length === 4 && num(v.mpp), without = (o, keys, is) => Object.fromEntries(Object.entries(o).filter(([k, v]) => !keys.includes(k) || v == null || is(v))), given = l => whole(l) && Number.isFinite(l.at) && each(l.pins, Array.isArray);
  const of = (o, one) => (whole(o) ? Object.fromEntries(Object.entries(o).filter(([, x]) => whole(x)).map(([k, x]) => [k, one(x)])) : undefined);
  return {
    over: whole(over) && Array.isArray(over.layers) ? { ...over, layers: over.layers.filter(layer), ...(over.out && !strs(over.out) ? { out: undefined } : null) } : undefined,
    drafts: whole(d.drafts) ? Object.fromEntries(Object.entries(d.drafts).filter(([, w]) => whole(w) && str(w.text))) : undefined,
    vps: each(d.vps, maybe(v => each(v, view))) ? d.vps : undefined,          // read from the PDF again
    trades: of(d.trades, x => without(x, HANDED, given)),
    revu: of(d.revu, x => without(x, ['notes', 'also', 'replies'], Array.isArray)),
  };
}
/** The note at a page with overlays (overlay-keep.js): how they lie. In the place of one that lies nowhere is null; null for all of it if it is no note. */
export function layFrom(n) {
  const maybe = is => v => v == null || is(v), number = v => typeof v === 'number' && Number.isFinite(v), count = v => Number.isInteger(v) && v >= 0 && v < 1e5;
  const lies = at => whole(at) && count(at.page) && ['w', 'h', 'W', 'H', 's'].every(k => more0(at[k])) && num(at.dx) && num(at.dy) && [0, 90, 180, 270].includes(at.turn) && Object.values(at).every(maybe(either(number, str, flag)));
  const layer = l => whole(l) && ['id', 'key', 'name'].every(k => str(l[k])) && maybe(count)(l.n) && maybe(colour)(l.color) && maybe(num)(l.fade) && maybe(num)(l.mpp) && maybe(more0)(l.unit) && maybe(v => num(v) && v % 90 === 0)(l.rot) && lies(l.at);
  if (!whole(n) || n.v !== 1 || !Array.isArray(n.layers)) return null;
  return { ...n, layers: n.layers.map(l => (layer(l) ? l : null)), at: number(n.at) ? n.at : 0, pale: num(n.pale) ? n.pale : 1, view: each(n.view, num) && n.view.length === 6 ? n.view : null, sum: str(n.sum) ? n.sum : '', added: count(n.added) ? n.added : 0 };
}
/**
 * The settings in a backup, with only what is what it should be: the others are kept as they are and used at every start. A logo is a picture that is in there;
 * an address on the web would be asked for from everybody's machine each time a report is made.
 */
export function settingsFrom(p) {
  const all = whole(p) ? p : {}, list = (v, is) => (Array.isArray(v) ? v.filter(is) : []), r = whole(all.report) ? all.report : {}, sign = all.signature, style = v => whole(v) && Object.entries(v).every(([f, x]) => x == null || !Object.hasOwn(HAS, f) || HAS[f](x));
  return {
    ...all, author: str(all.author) ? words(all.author) : '', signature: whole(sign) && more0(sign.aspect) && each(sign.strokes, row) ? sign : null, stamps: list(all.stamps, str), jobs: list(all.jobs, whole), setBlocks: list(all.setBlocks, whole), trades: Array.isArray(all.trades) ? list(all.trades, str) : null,
    favourites: list(all.favourites, f => whole(f) && str(f.id) && str(f.tool) && str(f.name) && style(f.style)), reviewStamps: list(all.reviewStamps, s => whole(s) && str(s.id) && str(s.title) && colour(s.color) && (s.note == null || str(s.note))),
    me: whole(all.me) ? { ...all.me, also: list(all.me.also, str), not: list(all.me.not, str), phone: words(all.me.phone), email: words(all.me.email) } : null, setFine: whole(all.setFine) ? all.setFine : {},
    report: { ...Object.fromEntries(Object.entries(r).filter(([k, v]) => k !== 'logo' && either(str, num, flag)(v))), logo: str(r.logo) && /^data:image\/(png|jpeg|webp);base64,/.test(r.logo) ? r.logo : null },
  };
}
