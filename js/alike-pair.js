// Which code belongs to which symbol, over the whole sheet at once. A light with its neighbour's code is a wrong number on
// an order, so nothing here is guessed in silence: a pair is sure, or it is a question.
//
// The order, from the strongest sign to the weakest. What is matched is out of the next steps:
//   1  drawn together: the word was drawn right after its symbol (or right before it, whichever is the custom of this sheet)
//   2  a leader runs from the one to the other
//   3  the usual place: on most plans the codes stand at one and the same place beside their symbols
//   4  the rest, one to one, so that as few as possible are left over and the way between them is short
//   5  what is still left and stands not too far apart: one question
// Knows nothing of the app. `alike.js` finds the symbols, this file reads the words.

import { SEG, ARC, RING, FILL, TEXT, PIC } from './strokes.js';

const N = 8;
export const REACH = 24;              // how far a code may stand from its symbol, edge to edge, in points
export const AWAY = 60;               // and how far when both are left over: always a question
const CLOSE = 10;                     // so near a word needs no other sign that it is meant: a drawing with no usual place at all
const CLEAR = 1.5;                    // the second best has to be so many times as far, or it is a question

export const isGrey = c => { const v = /^#(..)(..)(..)$/.exec(c || ''); if (!v) return false; const [r, g, b] = v.slice(1).map(x => parseInt(x, 16)), hi = Math.max(r, g, b), lo = Math.min(r, g, b); return hi - lo < 26 && lo > 85; };
export const gap = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
export const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
export const inside = (a, b, s = 0) => a[0] >= b[0] - s && a[1] >= b[1] - s && a[2] <= b[2] + s && a[3] <= b[3] + s;
/** Does a point of the sheet lie in the symbol's own outline, which is turned as the symbol is? */
export const within = (sym, T, x, y, s = 0) => { const u = x - T.tx, v = y - T.ty, a = T.c * u + T.s * v, b = T.f * (-T.s * u + T.c * v), [x0, y0, x1, y1] = sym.box; return a > x0 - s && b > y0 - s && a < x1 + s && b < y1 + s; };

// ---- words -----------------------------------------------------------------

const TAGLIKE = /^(?=.{1,14}$)[A-Za-z0-9][A-Za-z0-9+\-/.*]{0,7}( [A-Za-z0-9][A-Za-z0-9+\-/.*]{0,5}){0,2}$/;
// Longer ones have a number in them, or they are words: DL-LED-01, L01_A. And several in a line: "D1 C3 S1 K2", "D1 DB01-L12", a light with its circuit, switch and sensor.
const LONGER = /^(?=.{2,16}$)(?=.*\p{L})(?=.*\d)[\p{L}\d][\p{L}\d+\-/.*_&×]*$/u, several = l => l.length > 1 && l.length < 6 && l.some(x => LONGER.test(x)) && l.every(x => LONGER.test(x) || /^(?:\d{1,3}|[A-Za-z])$/.test(x));
// Heights and areas are written beside symbols too (900AFFL, 2.4, 12.5 sq m); they are not what the symbol is called. D1.2 is.
const NOTE = /AFF?L|^[+@]?\d{3,}|^\d*\.\d+|^sq$|^m[m2]?$|^\(?typ\.?\)?$/i;
/** A type code: letters, then a number. D1, EM1, D1.2, WL-2A, B1ES, and A-D4 with its building before it. Not a room (BED 2) and not a thing (OVEN). */
export const CODEY = /^(?:[A-Z]{1,3}[-.])?[A-Z]{1,4}[-.]?\d{1,3}([.\-/]\d{1,2})?[A-Za-z]{0,2}$/;
// First they are taken away, then what is left is looked at: "WL2 300AFFL" is a WL2.
const codeOf = t => { const w = t.trim().split(/\s+/), left = w.filter(x => !NOTE.test(x) && /[A-Za-z0-9]/.test(x)).join(' '); const bare = /[A-Za-z]/.test(left) ? left.replace(/['’#]$/, '') : left; return TAGLIKE.test(bare) || LONGER.test(bare) || several(bare.split(' ')) ? left : ''; };
/** A word without what is only put round it, after it or between two of them: (D1), <D1>, "D1", D1:, D1=C4 */
const plain = word => word.replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[()[\]<>{}"“”=|~]/g, ' ').replace(/^[\s\-–]+|[\s\-–.,;:]+$/g, '').replace(/\s+/g, ' ');
const tokens = s => s.split(/[\s,;:()=]+/).filter(Boolean);
/** Is this word our code? "D1 C4" says D1 as well. */
export const says = (text, own) => text === own || own.split(' ').every(w => text.split(' ').includes(w));
/** What a symbol is marked with, in one line. */
const named = words => [...new Set(words.map(t => t.text))].join(' ');
/** The number of a circuit, a switch or a panel: "D1 C4", "D1 a", "4/L2 D1". An E or an N alone says emergency, existing or new. */
const counts = (x, letters) => /\d/.test(x) || (/^[A-Za-z]$/.test(x) && letters.has(x) && (!/[EN]/.test(x) || (letters.has('D') && letters.has('C'))));
/** Words that are nothing without their number: TYPE 1 and TYPE 2 are two types. */
const GENERAL = /^(ty|typ|type|fitting|light|lum|luminaire|item|ref|no|nr|mark|code|kind)\.?$/i;
/**
 * Beside the picked one stands `text`; beside all of them stand the texts `said`. Which part of it is the type? The word that comes back
 * with ever another number beside it. A type and a circuit can look alike (D1, C4): then it is the one in the legend, or the one that most
 * of them have; if that does not tell them apart the whole is taken, and what shares a word with it is asked.
 * Turned round it is the circuit: L1 beside D1, D2 and D3 comes back with ever another word as well, and so does WP. A word without a number
 * is no type if a code stands beside it, or if its number is written in one with it (DL 1, DL 2); of two codes the type is the one in the
 * larger letters or the one that is read first, and never the one that is not in the legend while the other is.
 * `marks`: [{ text, words }], what stands beside each. Gives [type, circuits]: `circuits` are the lone letters that count as a number,
 * null if there is nothing of the kind.
 */
export function typeOf(text, marks, lines) {
  const said = marks.map(t => t.text), runs = [], inList = w => lines.some(l => !l.head && (l.code === w || l.text.split(/[\s,;:=]+/)[0] === w));
  const first = (w, { text: t, words }) => {
    const has = o => o.text.split(' ').includes(w), a = words.find(has), b = words.filter(o => !has(o)).sort((p, q) => q.h - p.h)[0];
    return !b ? t.split(' ')[0] === w : a.h > 1.1 * b.h || (a.h > 0.9 * b.h && (a.y < b.y - 0.5 * a.h || (a.y < b.y + 0.5 * a.h && a.x < b.x)));
  };
  for (const w of new Set(text.split(' '))) {
    const mine = marks.filter(t => t.text !== w && t.text.split(' ').includes(w)), rest = mine.map(t => t.text.split(' ').filter(x => x !== w)).filter(t => t.length), others = [...new Set(rest.flat())], kinds = new Set(rest.map(t => t.join(' '))), alone = others.filter(x => /^[A-Za-z]$/.test(x)), letters = alone.length > 2 ? new Set(alone) : new Set(), codes = others.filter(x => CODEY.test(x));
    if (!/[A-Za-z]{2}|\d/.test(w) || !/[A-Za-z]/.test(w) || GENERAL.test(w) || kinds.size < 3 || rest.filter(t => t.every(x => counts(x, letters))).length <= 0.7 * rest.length) continue;
    const numbered = kinds.size > 3 && kinds.size > 0.6 * mine.length;            // ever another one at each of them: DB with U1, U2 … is a DB
    if (/\d/.test(w) ? !inList(w) && codes.some(inList) : !numbered && (codes.length || mine.some(t => t.words.some(o => o.text !== w && o.text.split(' ').includes(w))))) continue;
    runs.push({ w, letters, n: rest.length, sure: numbered || !codes.length || inList(w) || mine.filter(t => first(w, t)).length > 0.6 * mine.length });
  }
  const many = said.filter(t => t.includes(' ')).length, listed = runs.filter(r => inList(r.w));
  const one = runs.length < 2 ? (runs[0]?.sure ? runs[0] : null) : listed.length === 1 ? listed[0] : runs.filter(r => r.n > 0.6 * many).length === 1 ? runs.find(r => r.n > 0.6 * many) : null;
  return one ? [one.w, one.letters] : [text, null];
}
/** Is this what ours are marked with, whatever circuit they are on? */
const isOurs = (tag, own, circuits) => tag === own || (!!circuits && !!own && says(tag, own) && tag.split(' ').every(x => own.split(' ').includes(x) || counts(x, circuits)));

/** Words that can be a code beside a symbol (D1, EM1, WP), from the text of the sheet and from the notes AutoCAD leaves for lettering drawn as lines. */
export function tagsOf(P, notes = []) {
  const out = [], at = new Map();
  const put = (word, t) => {
    const text = codeOf(plain(word)); if (!text) return;
    // A block or a whole plan that is drawn twice over has its codes twice as well, and that is one code.
    const r = 0.3 * t.h + 0.3, u = Math.floor(t.x / 6), v = Math.floor(t.y / 6), key = (i, j) => `${text}|${t.grey}|${i}|${j}`;
    for (let i = u - 1; i <= u + 1; i++) for (let j = v - 1; j <= v + 1; j++) for (const o of at.get(key(i, j)) || []) if (Math.abs(o.x - t.x) < r && Math.abs(o.y - t.y) < r && Math.abs(o.h - t.h) < 0.1 * t.h + 0.1) { if (t.i >= 0) (o.also ||= []).push(t.i); return; }
    const one = { text, ...t }, k = key(u, v); out.push(one); if (at.has(k)) at.get(k).push(one); else at.set(k, [one]);
  };
  for (let i = 0; i < P.n; i++) if (P.kind[i] === TEXT) { const k = i * N, a = P.at, st = P.styles[P.style[i]]; put(P.words[P.word[i]], { x: a[k + 4], y: a[k + 5], box: P.box(i), h: a[k + 7], color: st.color, layer: st.layer, grey: isGrey(st.color), i }); }
  for (const w of notes) put(w.text, { x: w.x + w.w / 2, y: w.y + w.h / 2, box: [w.x, w.y, w.x + w.w, w.y + w.h], h: Math.min(w.w, w.h), color: '', layer: '', grey: false, i: -1 });
  return out;
}
/** What stands above a legend. "REFER TO LEGEND" is a note. */
const HEADING = /^(?!(?:see|refer|as|to|in|per)\b)(?:[A-Z&/]+ ){0,3}(?:LEGENDS?|SYMBOLS?|SCHEDULE)\s*:?$|^LEGENDS?\b.{0,24}$|^KEY\s*:?$/i;
/**
 * Lines of words long enough to say what something is, for finding a legend and for telling a note from a code: { x, x1, y, h, look, text }.
 * `from`, `code`: where the row begins, if codes stand in front of the words, and the first of them. `head`: the heading of a legend.
 * `word`: a single word (DOWNLIGHT). A room is called KITCHEN too, so it makes a row only under a heading or in a list with codes.
 */
export function linesOf(P, notes = []) {
  const out = [], codes = new Near(tagsOf(P, notes));
  const put = (text, box, look, tall) => {
    const l = { x: box[0], x1: box[2], y: (box[1] + box[3]) / 2, h: box[3] - box[1], look, text, from: box[0], code: '', head: HEADING.test(text), word: /^[A-Za-z][A-Za-z\-/]{3,}$/.test(text) };
    if (!l.head && !l.word && !(text.length >= 9 && /[A-Za-z]{3}.*\s/.test(text) && box[2] - box[0] > (box[3] - box[1]) * 2)) return;
    for (let k = 0; k < 3 && !l.head; k++) {                                                          // D1 | 12 | RECESSED DOWNLIGHT
      const wide = 6 * tall + 20, t = codes.at(l.from, l.y, wide + 40).filter(o => Math.abs(o.y - l.y) < 0.6 * Math.max(o.h, tall) && o.box[2] <= l.from + 0.5 && l.from - o.box[2] < wide).sort((a, b) => b.box[2] - a.box[2])[0];
      if (!t) break;
      l.from = t.box[0]; l.code = t.text;
    }
    out.push(l);
  };
  for (let i = 0; i < P.n; i++) if (P.kind[i] === TEXT) put(P.words[P.word[i]].trim(), P.box(i), P.style[i], P.at[i * N + 7]);
  for (const w of notes) put(w.text.trim(), [w.x, w.y, w.x + w.w, w.y + w.h], -1, w.h);
  return out;
}
/**
 * Does this stand in a legend? A line of words right beside it, in a list of such lines: written alike, starting at the same x, one under the
 * other. 2: yes, there is a heading, or three rows and no code twice. 1: perhaps, two rows are not many, and three lines close together may be
 * a note beside a light. Whoever takes a light of the legend for one of the plan has one too many, the other way round one is missing: so it is asked.
 */
export function inLegend(box, size, lines, sheet = null, word = false, twins = []) {
  const x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2, reach = 5 * size + 20, wide = Math.max(12, box[2] - box[0]); let best = 0;
  for (const l of lines) {
    if (l.head || l.x < box[2] || l.from > box[2] + reach || Math.abs(l.y - y) > Math.max(size * 0.8, l.h)) continue;
    const list = lines.filter(m => !m.head && m.look === l.look && Math.abs(m.x - l.x) < Math.max(1, 0.15 * l.h) && Math.abs(m.h - l.h) < l.h * 0.15).sort((a, b) => a.y - b.y), at = list.indexOf(l), step = 5 * l.h + 2 * size;
    let a = at, b = at; while (a > 0 && list[a].y - list[a - 1].y < step) a--; while (b < list.length - 1 && list[b + 1].y - list[b].y < step) b++;
    const run = list.slice(a, b + 1), left = Math.min(box[0], ...run.map(m => m.from)) - step, right = Math.max(...run.map(m => m.x1)) + step, top = run[0].y;
    const above = lines.filter(m => m.head && m.y < top && m.x < right && m.x1 > left && m.y > top - 3 * step);
    if (above.some(m => m.y > top - step - 2 * m.h)) return 2;
    if (above.length) best = 1;                                                               // some way under a heading
    // What follows closely is the second line of the same row, unless codes stand before them in a column, each another one. A code that
    // only happens to stand before the name of a room does not make a row of it.
    const codes = run.filter(m => m.code), column = m => m.code && codes.some(o => o.code !== m.code && Math.abs(o.from - m.from) < 0.5 * m.h);
    const rows = run.filter((m, i) => !i || m.y - run[i - 1].y > (column(m) ? 0.5 : 1.8) * m.h).length;
    // A legend has a code once, or EX1 with and without an arrow; lights beside the names of rooms have the same one again and again. And what stands
    // far from the column the others are in is something beside a table.
    const own = codes.length < 2 || new Set(codes.map(m => m.code)).size > 0.6 * codes.length, astray = codes.length > 2 && l.code && !codes.some(m => m !== l && Math.abs(m.from - l.from) < 3 * l.h);
    if (l.word && !(codes.length >= 3 && l.code)) continue;
    // Rows far apart, as tall as the symbols of another kind of thing want them: in a list only if each has a code of its own.
    if (l.code && rows < 3) { const far = list.filter(m => m.code && Math.abs(m.from - l.from) < 0.5 * l.h && Math.abs(m.y - l.y) < 9 * step), kinds = new Set(far.map(m => m.code)); if (kinds.size >= 3 && kinds.size === far.length) best = Math.max(best, 1); }
    // In a legend something is drawn in the other rows as well, or a code stands there; a row can be a paragraph with its symbol beside the middle. Beside a
    // note of three lines, or a block of notes with a light here and there, hardly anything is: so it is asked.
    const blocks = []; run.forEach((m, i) => (!i || m.y - run[i - 1].y > 1.8 * m.h ? blocks.push([m]) : blocks.at(-1).push(m)));
    const others = blocks.filter(q => y < q[0].y - 1.2 * l.h || y > q.at(-1).y + 1.2 * l.h), notes = !!sheet && codes.length < 0.5 * rows && others.filter(q => q.some(m => m.code || drawnAt(sheet, x, m.y, wide / 2, m.h))).length < 0.6 * others.length;
    best = Math.max(best, rows >= 3 && own && !astray && !notes ? 2 : rows >= 2 || run.at(-1).y - top > 2 * l.h ? 1 : 0);
  }
  return best < 2 && sheet ? Math.max(best, inColumn(sheet, box, size, lines, word, twins)) : best;
}
/** Is anything drawn there that is no word, and no line that only passes by? */
function drawnAt(sheet, x, y, w, h) {
  const { P } = sheet; let is = false;
  sheet.each(x - w, y - h, x + w, y + h, i => { const b = P.box(i); return is = P.kind[i] !== TEXT && !isGrey(P.styles[P.style[i]].color) && b[2] - b[0] < 6 * w && b[3] - b[1] < 6 * w && b[0] < x + w && b[2] > x - w && b[1] < y + h && b[3] > y - h; });
  return is;
}
/**
 * The words can stand a long way from the symbol, or before it: a column for the symbols that is as wide as the longest batten, a schedule
 * with a drawing of the light in its last column. Then the other rows tell: each of them has something drawn at the same x as this one.
 * Without a heading and without codes it may as well be a list of notes at the edge of a plan: 1, perhaps, and not if the same symbol comes
 * again in that column (`twins`).
 * `word`: it is a code that is asked about. The others have a word there, and the symbol may stand between the code and the words.
 */
function inColumn(sheet, box, size, lines, word, twins) {
  let best = 0; const { P } = sheet, x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2, wide = Math.max(12, box[2] - box[0]);
  const drawn = (x0, y0, x1, y1, what) => { let on = false; sheet.each(x0, y0, x1, y1, i => { const b = P.box(i); return on = P.kind[i] !== PIC && (what === 'all' || (P.kind[i] === TEXT) === (what === 'words')) && Math.max(b[2] - b[0], b[3] - b[1]) < 60 && !isGrey(P.styles[P.style[i]].color); }); return on; };
  for (const l of lines) {
    const after = l.x >= box[2] - 0.5, off = after ? l.x - box[2] : box[0] - l.x1; if (l.head || off < -0.5 || off > (after ? 200 : 300) || Math.abs(l.y - y) > Math.max(size * 0.8, l.h)) continue;
    const list = lines.filter(m => !m.head && m.look === l.look && Math.abs(m.x - l.x) < Math.max(1, 0.15 * l.h) && Math.abs(m.h - l.h) < l.h * 0.15).sort((a, b) => a.y - b.y), at = list.indexOf(l), step = Math.max(60, 5 * l.h + 2 * size);
    let a = at, b = at; while (a > 0 && list[a].y - list[a - 1].y < step) a--; while (b < list.length - 1 && list[b + 1].y - list[b].y < step) b++;
    const run = list.slice(a, b + 1), top = run[0].y, left = Math.min(box[0], ...run.map(m => m.from)) - 30, right = Math.max(box[2], ...run.map(m => m.x1)) + 30, up = Math.min(...lines.filter(m => m.head && m.y < top && m.x < right && m.x1 > left).map(m => top - m.y - 2 * m.h)), head = up < 60;
    const sure = head || new Set(run.filter(m => m.code).map(m => m.code)).size > 2; if (best && !sure || !sure && run.filter(m => !m.word).length < 3) continue;
    if (!sure && twins.some(t => Math.abs(t.x - x) < wide / 2 && Math.abs(t.y - y) > l.h && t.y > run[0].y - l.h && t.y < run.at(-1).y + l.h)) continue;
    // From the symbol to the words there is nothing but words: on a plan beside a list of notes there would be walls and other lights.
    const [u, v] = after ? [box[2] + 1.5, l.from - 1] : [l.x1 + 1, box[0] - 1.5]; if (!word && v > u && drawn(u, y - 0.4 * l.h, v, y + 0.4 * l.h, 'lines')) continue;
    const rows = []; for (const m of run) { const has = m === l || drawn(x - wide / 2, m.y - Math.max(l.h, size) * 0.7, x + wide / 2, m.y + Math.max(l.h, size) * 0.7, word ? 'words' : 'all'); if (rows.length && m.y - rows.at(-1).y < 1.8 * m.h) { rows.at(-1).has ||= has; rows.at(-1).y = m.y; } else rows.push({ y: m.y, has }); }
    const n = rows.filter(q => q.has).length; if (n >= (up < 5 * l.h + 2 * size ? 1 : head ? 2 : 3) && n >= 0.6 * rows.length) { best = sure ? 2 : 1; if (sure) break; }
  }
  return best;
}
/** Picked in the legend: the code that stands in its row, or ''. */
export function codeInRow(box, size, lines, tags) {
  const y = (box[1] + box[3]) / 2, off = m => Math.min(...[[m.from, m.x], [m.x, m.x1]].map(([a, b]) => Math.max(0, a - box[2], box[0] - b)));
  const l = lines.filter(m => off(m) < 300 && Math.abs(m.y - y) <= Math.max(size * 0.8, m.h)).sort((a, b) => !a.code - !b.code || off(a) - off(b))[0]; if (!l) return '';
  if (CODEY.test(l.code)) return l.code;
  // In a column of its own, between the symbol and the words or before both
  const left = Math.min(box[0], l.x) - 200, t = tags.filter(o => CODEY.test(o.text) && Math.abs(o.y - y) < 0.7 * Math.max(o.h, l.h) && o.x > left && o.x < l.x).sort((a, b) => gap(a.box, box) - gap(b.box, box))[0];
  if (t) return t.text;
  // At the corner of the symbol, as on the plan: the same block stands in the legend, and its code is higher than the words of the row. There EM is a code
  // too; in line with the words it is a short word for the thing, and is written on no plan.
  const code = o => CODEY.test(o.text) || (/^[A-Z]{1,3}$/.test(o.text) && Math.abs(o.y - l.y) > 0.5 * l.h), c = tags.filter(o => code(o) && (o.box[0] > box[2] - 0.5 || o.box[2] < box[0] + 0.5) && Math.abs(o.y - y) < size / 2 + o.h && gap(o.box, box) < Math.max(CLOSE, size * 1.2)).sort((a, b) => gap(a.box, box) - gap(b.box, box))[0];
  return c ? c.text : '';
}
/** Codes in a table: one under the other at the same x, row by row, and each of them another one. On a plan the same code comes again. */
function inTable(t, tags) {
  const col = tags.filter(o => Math.abs(o.box[0] - t.box[0]) < 0.2 * t.h + 0.3 && Math.abs(o.h - t.h) < 0.1 * t.h && CODEY.test(o.text)).sort((a, b) => a.y - b.y), at = col.indexOf(t);
  if (at < 0) return false;
  const run = [t], next = (i, j) => Math.abs(col[i].y - col[j].y) < 3.5 * t.h;
  for (let i = at; i > 0 && next(i, i - 1); i--) run.push(col[i - 1]);
  for (let i = at; i < col.length - 1 && next(i, i + 1); i++) run.push(col[i + 1]);
  return run.length >= 4 && new Set(run.map(o => o.text)).size === run.length;
}

/**
 * Our code in a list, told by what else stands in its rows: codes one under the other, of three kinds at least, and beside nearly each of them words
 * that all begin at one x. A legend has nearly every code once, and its rows may be as tall as the lights that are drawn in them. A schedule that goes
 * room by room has them again and again: there the rows are close together, closer than two lights can hang. On a plan the lights of one row are
 * mostly alike; the rooms beside them have names at the same x only if they are the same rooms, with the same lights; and a list of notes that happens
 * to stand there has rows of its own, more of them than there are lights. A legend that was put together by hand is not so tidy: then it has to be long.
 * `lit`: one of our lights is drawn beside the code. 2: it is a list. 1: perhaps, the rows say different things, but not what a light is: names of rooms.
 */
function inList(t, tags, sheet, lines, lit) { return Math.max(...TIDY.map(how => isList(t, tags, sheet, lines, how, lit))); }
// How far the codes stand from one line and from one another, how far the words, up and down and to the side: in heights of a letter. And how many rows, of how many kinds. Three rows are only a question, and only where one of ours is drawn beside the code.
const TIDY = [{ off: 1, far: 9, beside: 2, astray: 0.15, rows: 4, kinds: 3 }, { off: 3, far: 16, beside: 2.6, astray: 0.5, rows: 8, kinds: 6 }, { off: 1, far: 14, beside: 2, astray: 0.15, rows: 3, kinds: 3, perhaps: true }], CLOSELY = { far: 3.5, rows: 6, kinds: 3 };
// What a row of a legend says: what it is, how it is fixed, where more is written.
const THING = /light|\bled\b|lumin|lamp|batten|pendant|spot|strip|bollard|exit|emergency|sensor|detector|switch|dimmer|outlet|socket|\bgpo\b|point|speaker|camera|panel|\bunit\b|fan\b|sounder|call point|bell|mount|recess|surface|ceiling|refer|schedule|fitting|fixture/i;
function isList(t, tags, sheet, lines, how, lit) {
  if (how.perhaps && !lit) return 0;
  const { P } = sheet, h = t.h, alike = o => Math.abs(o.h - h) < 0.12 * h && o.grey === t.grey && CODEY.test(o.text);
  const col = tags.filter(o => (Math.abs(o.box[0] - t.box[0]) < how.off * h || Math.abs(o.x - t.x) < how.off * h) && alike(o)).sort((a, b) => a.y - b.y), at = col.indexOf(t); if (at < 0) return 0;
  const kinds = l => new Set(l.map(o => o.text)).size, apart = l => l.filter((o, i) => !i || o.y - l[i - 1].y > 0.8 * h), run = far => { let a = at, b = at; while (a > 0 && col[a].y - col[a - 1].y < far * h) a--; while (b < col.length - 1 && col[b + 1].y - col[b].y < far * h) b++; return col.slice(a, b + 1); };
  // A row that is no plain code (P1(down)) leaves a gap in a column whose rows follow each other closely: it does not end there.
  const once = run(how.far), tight = once.slice(1).filter((o, i) => o.y - once[i].y < CLOSELY.far * h).length >= 0.8 * (once.length - 1), again = tight ? once : run(CLOSELY.far), long = (l, need) => apart(l).length >= need.rows && kinds(l) >= need.kinds, rows = long(once, how) && kinds(once) > 0.6 * apart(once).length ? apart(once) : how.rows < CLOSELY.rows && !how.perhaps && long(again, CLOSELY) ? apart(again) : null;
  if (!rows) return 0;
  // The words of the rows by where they begin. What says how high a light hangs stands beside lights, and a code is no word.
  const top = rows[0].y - 2 * h, end = rows.at(-1).y + 2 * h, left = Math.min(...rows.map(o => o.box[0])), right = Math.max(...rows.map(o => o.box[2])), words = [];
  const put = (text, b, pale) => { if (/[A-Za-z]{3}/.test(text) && !NOTE.test(text) && !CODEY.test(text.trim())) words.push({ text, pale, x: b[0], x1: b[2], y: (b[1] + b[3]) / 2, h: b[3] - b[1] }); };
  sheet.each(left - 300, top, right + 300, end, i => { if (P.kind[i] === TEXT) put(P.words[P.word[i]], P.box(i), isGrey(P.styles[P.style[i]].color)); return false; });
  for (const l of lines) if (l.look === -1 && l.y > top && l.y < end && l.x1 > left - 300 && l.x < right + 300) put(l.text, [l.x, l.y - l.h / 2, l.x1, l.y + l.h / 2]);
  let best = 0; const seen = new Set(), pitch = (rows.at(-1).y - rows[0].y) / (rows.length - 1);
  for (const w of words) {
    const k = Math.round(w.x); if (seen.has(k)) continue; seen.add(k);
    // One row of words is what follows closely upon each other; each goes to one code.
    const blocks = []; for (const o of words.filter(o => Math.abs(o.x - w.x) < Math.max(1, how.astray * w.h)).sort((a, b) => a.y - b.y)) { const l = blocks.at(-1); if (l && o.y - l.at(-1).y < Math.min(1.8 * o.h, 0.7 * pitch)) l.push(o); else blocks.push([o]); }
    if (blocks.length > 1.5 * rows.length) continue;
    const taken = new Set(), texts = []; let n = 0;
    for (const o of rows) { const b = blocks.find(l => !taken.has(l) && l.some(q => Math.abs(q.y - o.y) < how.beside * h && (q.x > o.box[2] - 0.5 || q.x1 < o.box[0] + 0.5))); if (b) { taken.add(b); n++; texts.push(b.map(q => q.text).join(' ')); } }
    if (n < Math.min(4, how.rows) || n < 0.8 * rows.length) continue;
    // DALI or WET AREA beside each light of a row says how it is driven or where it hangs: in a list the rows say different things. And where one of ours
    // is drawn beside the code, they have to say what it is.
    const other = new Set(texts).size, long = texts.filter(s => s.length > 8).length, plain = texts.filter(s => s.length > 5 && THING.test(s)).length;
    if (lit ? plain > 0.5 * n && (other > 0.6 * n || (other > 1 && long > 0.5 * n)) : (rows.length >= CLOSELY.rows && pitch < CLOSELY.far * h) || other > 2 || (other > 1 && long > 0.5 * n)) return how.perhaps ? 1 : 2;
    if (lit && !how.perhaps && other > 0.6 * n && (t.grey || !w.pale)) best = 1;                              // the rooms of the plan beneath are written in grey
  }
  return best;
}
/** "TYPE D1", and right under it what that is: what a light is called in full, once beside the plan. Not if the others are marked like that too. */
const inFull = (t, ours, lines) => GENERAL.test(t.text.split(' ')[0]) && ours.filter(o => GENERAL.test(o.text.split(' ')[0])).length < 0.4 * ours.length && lines.some(l => (Math.abs(l.x - t.box[0]) < 0.5 * t.h || Math.abs(l.x1 - t.box[2]) < 0.5 * t.h) && l.y - t.y > 0.8 * t.h && l.y - t.y < 3 * t.h && Math.abs(l.h - t.h) < 0.4 * t.h);

// ---- small helpers ---------------------------------------------------------

const median = l => { const s = l.slice().sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0; };
/** Words by where they stand, to ask what is near without going through all of them. */
class Near {
  constructor(list, cell = 40) { this.cell = cell; this.m = new Map(); for (const t of list) { const k = this.key(t.x, t.y); if (!this.m.has(k)) this.m.set(k, []); this.m.get(k).push(t); } }
  key(x, y) { return Math.floor(x / this.cell) * 100003 + Math.floor(y / this.cell); }
  /** Everything whose middle is within r of the point. */
  at(x, y, r) {
    const out = [], c = this.cell;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((y - r) / c); j <= Math.floor((y + r) / c); j++) for (const t of this.m.get(i * 100003 + j) || []) if (Math.abs(t.x - x) <= r && Math.abs(t.y - y) <= r) out.push(t);
    return out;
  }
}
/** How far a point is from the strokes of a symbol where it is drawn. */
function toInk(P, h, x, y) {
  const a = P.at; let d = Infinity;
  for (const i of h.got) {
    if (i < 0 || P.kind[i] === TEXT) continue;
    const k = i * N;
    if (P.kind[i] === RING) d = Math.min(d, Math.abs(Math.hypot(x - a[k], y - a[k + 1]) - a[k + 7]));
    else if (P.kind[i] === FILL) d = Math.min(d, gap([x, y, x, y], P.box(i)));
    else for (const [x1, y1, x2, y2] of P.kind[i] === ARC ? [[a[k], a[k + 1], a[k + 4], a[k + 5]], [a[k + 4], a[k + 5], a[k + 2], a[k + 3]]] : [[a[k], a[k + 1], a[k + 2], a[k + 3]]]) {
      const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l)) : 0;
      d = Math.min(d, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
    }
  }
  return d;
}

// ---- the whole sheet -------------------------------------------------------

/**
 * Which word is whose code.
 *   sym      the symbol; sym.tag is its code if that is known: 'D1', '' for "it has none", null for "not known yet"
 *   hits     from locate() in alike.js: { x, y, box, T, got, more, kind, grey, legend }
 *   tags     from tagsOf()
 *   lines    from linesOf()
 *   answers  Map: hit or word → what the person said
 *   skip     words that belong elsewhere already (an enlarged view)
 * Gives { pairs: [{ hit, tag, sure, why, rival }], alone: hits, codes: tags, written, elsewhere, again(answers, skip) }.
 *   why      'drawn' | 'leader' | 'place' | 'near': how they were matched; a question says 'rival' (another type's code is
 *            nearer) or 'away' (they belong together by place, but not without doubt)
 *   pairs    those with our code; without a known code, all
 *   alone    symbols with no word at all, or with the word of another type (hit.tag)
 *   codes    our code with no symbol; without a known code, all codes with no symbol
 *   again    the same once more, now that the person has said something. It needs the lines of the sheet no longer.
 * Each hit has its word in `tag`, and in `words` the pieces of it.
 */
export function pairUp(sheet, sym, hits, tags, { lines = [], answers = null, skip = null } = {}) {
  const g = signs(sheet, sym, hits, tags, lines), again = (said, not) => ({ ...match(g, said, not), again });
  return again(answers, skip);
}

/** A code, or one with its circuit in the same line: D1 C2, D1 a, 4/L2 D1. */
const codey = text => { const w = text.split(' '); return w.some(x => CODEY.test(x)) && w.every(x => CODEY.test(x) || LONGER.test(x) || /^(?:\d{1,3}|[A-Za-z])$/.test(x)); };
/** Reading a word as a code, when ours is `own`. Out here and not in signs(): what is made in there holds on to the lines of the sheet, and a set of eighteen has no room for that. */
const reader = own => { const mine = t => !!own && says(t.text, own); return { mine, code: t => mine(t) || codey(t.text), label: t => (mine(t) ? own : t.text) }; };

/** What the lines of the sheet say, read once: pairs that were drawn together, leaders, whose word is certainly somebody else's. */
function signs(sheet, sym, hits, tags, lines) {
  const { P } = sheet, own = sym.tag ?? null, size = sym.size, near = Math.max(CLOSE, size * 1.2), grey = sym.parts.every(p => isGrey(p.color)), letters = sym.parts.some(p => p.kind === TEXT), fits = t => t.grey === grey || (!!sym.pale && CODEY.test(t.text));      // `pale`: on this drawing the codes are grey
  const { mine, code, label } = reader(own);
  // Our code in a list, and the light beside it there: it can be drawn as large as on the plan, right before its code, and is none of it all the same.
  const drawnBy = t => hits.filter(q => !q.grey && gap(q.box, t.box) < near && Math.abs(q.y - t.y) < 3 * t.h + size).sort((a, b) => gap(a.box, t.box) - gap(b.box, t.box))[0], lists = new Set();
  if (own) for (const t of tags) if (fits(t) && mine(t)) { const h = drawnBy(t), is = inList(t, tags, sheet, lines, !!h); if (is === 2) lists.add(t); if (h && is === 2) { h.legend = true; h.shape = h.kind = 'legend'; } else if (h && is && h.shape === 'same') h.shape = h.kind = 'row'; }
  const H = hits.filter(h => !h.grey && !h.legend && h.kind !== 'size'), used = new Set(), pair = new Map();

  // 1. Drawn together
  const byPiece = new Map(tags.filter(t => t.i >= 0 && fits(t) && !lists.has(t)).flatMap(t => [t.i, ...(t.also || [])].map(i => [i, t])));
  const inIt = h => [...new Set((h.inner || []).map(i => byPiece.get(i)).filter(t => t && !used.has(t)))], put = (h, words) => { pair.set(h, { words, why: 'drawn' }); for (const t of words) used.add(t); };
  if (own) for (const h of H) { const words = inIt(h); if (words.some(mine)) put(h, words); }
  const run = (h, dir) => {
    const words = [], ids = h.got.filter(i => i >= 0), from = dir > 0 ? Math.max(...ids) : Math.min(...ids);
    for (let i = from + dir, k = 0; k < 5 && i >= 0 && i < P.n; i += dir, k++) {
      const t = byPiece.get(i);
      if (!t) { if (P.kind[i] === TEXT && !NOTE.test(P.words[P.word[i]].trim())) break; if (P.kind[i] === TEXT || P.kind[i] === PIC || h.more.includes(i)) continue; break; }
      if (gap(h.box, t.box) > near * 1.6 || within(sym, h.T, t.x, t.y, -0.5)) break;
      if (words.includes(t)) continue;                                                          // drawn twice over
      if (words.some(o => o.text === t.text)) break;                                             // the same code again is that of the next one
      words.push(t);
    }
    return dir > 0 ? words : words.reverse();
  };
  const both = [1, -1].map(dir => ({ dir, list: H.map(h => run(h, dir)) }));
  for (const b of both) { const l = b.list.map((w, i) => [w, H[i]]).filter(([w]) => w.length); b.n = l.length; b.far = l.length ? l.reduce((t, [w, h]) => t + gap(h.box, w[0].box), 0) / l.length : Infinity; }
  // Rows of symbol, code, symbol, code can be read both ways: the custom of the sheet is what fits more of them, then what is nearer.
  if (both[1].n > both[0].n || (both[1].n === both[0].n && both[1].far < both[0].far)) both.reverse();
  both.forEach((b, second) => {
    // One of them alone, on a sheet where all the codes were drawn after all the symbols, is chance.
    const list = H.map((h, i) => [h, b.list[i]]).filter(([h, w]) => w.length && !pair.has(h) && !w.some(t => used.has(t)));
    if (list.length < 3 && list.length < H.length / 2) return;
    for (const [h, words] of list) {
      if (words.some(t => used.has(t))) continue;
      if (second) {              // the other way round: only if the stroke on the far side of the word is not nearer to it
        const t = b.dir < 0 ? words[0] : words.at(-1); let j = t.i + b.dir; while (j >= 0 && j < P.n && (P.kind[j] === TEXT || P.kind[j] === PIC)) j += b.dir;
        if (j >= 0 && j < P.n && gap(P.box(j), t.box) < gap(h.box, t.box)) continue;
      }
      put(h, words);
    }
  });
  // A code can stand in its symbol, too. Unless ours is right beside it: then the one inside is that of a neighbour.
  for (const h of H) if (h.inner && !pair.has(h)) { const words = inIt(h); if (words.length && !(own && tags.some(t => mine(t) && !used.has(t) && gap(h.box, t.box) < near))) put(h, words); }

  // Two lights first, then their two codes: what was drawn after the second one is the code of the first. If that one has none, and each of the two has a code
  // right beside it, much nearer than what the drawing order says, then that is theirs.
  const apart = [...pair].flatMap(([h, p]) => p.words.map(t => [h, p, t, Math.min(near, 0.4 * gap(h.box, t.box))])).filter(l => l[3] > 1);
  if (apart.length) {
    const lone = new Near(H.filter(h => !pair.has(h))), rest = new Near(tags.filter(t => fits(t) && !used.has(t) && !lists.has(t) && code(t)));
    for (const [h, p, t, d] of apart) {
      const o = lone.at(t.x, t.y, size + near + 24).find(o => !pair.has(o) && gap(o.box, t.box) < d), w = o && (p.words.find(w => w !== t && gap(h.box, w.box) < d) || (p.words.length === 1 && rest.at(h.x, h.y, size + near + 24).find(w => !used.has(w) && gap(h.box, w.box) < d)));
      if (w) { used.add(w); pair.set(o, { words: [t], why: 'near' }); pair.set(h, { words: p.words.length > 1 ? p.words.filter(x => x !== t) : [w], why: 'near' }); }
    }
  }

  // The hand the codes are written in: from the pairs there are, or from what stands next to most of them.
  const styleOf = t => `${t.color}|${t.layer}|${Math.round(t.h * 2)}`, tally = new Map(), vote = t => { const s = styleOf(t); if (!tally.has(s)) tally.set(s, { n: 0, h: t.h }); tally.get(s).n++; };
  const all = tags.filter(t => fits(t) && !used.has(t)), bare = H.filter(h => !pair.has(h));
  for (const { words } of pair.values()) words.forEach(vote);
  if (!tally.size) {
    const grid = new Near(all), r = size + near + 20;
    for (const h of bare) { let b = null, d = near; for (const t of grid.at(h.x, h.y, r)) { const g = gap(h.box, t.box); if (g < d) { d = g; b = t; } } if (b) vote(b); }
    if (Math.max(0, ...[...tally.values()].map(v => v.n)) < Math.max(2, bare.length * 0.15)) tally.clear();
  }
  for (const t of all) if (mine(t)) vote(t);
  const [hand = '', { h: handH = 0 } = {}] = [...tally].sort((a, b) => b[1].n - a[1].n)[0] || [];
  // Our code in a legend, a table or a note is not a light on the plan. A single letter is said of many things: only written as the others are.
  let elsewhere = 0;
  const listed = new Set();
  const inRow = t => hits.some(h => h.legend && (gap(h.box, t.box) < Math.max(CLOSE, size * 1.2) || Math.abs(h.y - t.y) < Math.max(size * 0.6, t.h) && Math.abs(h.x - t.x) < 200)) && !H.some(h => gap(h.box, t.box) < Math.max(REACH, size * 1.2));       // the row of the legend whose symbol was found, or right beside that symbol
  if (own) for (const t of all) if (mine(t) && (lists.has(t) || inLegend(t.box, size, lines, sheet, true) === 2 || inTable(t, tags) || inRow(t) || (own.length < 2 && styleOf(t) !== hand))) { listed.add(t); elsewhere++; }
  if (own) for (const l of lines) if (!l.word) elsewhere += tokens(l.text).filter(w => w === own).length;
  // Could this be somebody's code? From further off only what looks like one: a room or an oven has its own place. Lettering
  // drawn as lines comes from notes without a style: there the look says nothing.
  const typed = !!own && CODEY.test(own.split(' ')[0]), kin = t => !handH || Math.abs(t.h - handH) < 0.3 * handH, ring = new Near(H);
  const within1 = t => ring.at(t.x, t.y, size).some(h => within(sym, h.T, t.x, t.y, -0.5));
  const words = all.filter(t => !listed.has(t) && !within1(t) && (mine(t) || styleOf(t) === hand || t.i < 0 || (code(t) && kin(t))));
  // The code of something else: right after the strokes of that, or with a ring or a fill that is not ours close to it
  const ours = new Set(H.flatMap(h => [...h.got, ...h.more])), facts = new Map();
  for (const t of words) facts.set(t, { taken: t.i >= 0 && belongs(P, t, ours, both[0].dir), other: nextTo(sheet, t.box, ours) });
  const lead = own === '' ? [] : leaders(P, bare, words, H);
  return { every: new Near(all.filter(t => !listed.has(t) && CODEY.test(t.text))), own, circuits: sym.circuits || null, size, near, wide: own === '' ? near : Math.max(REACH, size * 1.2), letters, letter: handH || 6, hits, H, pair, lead, words, full: new Set(own ? words.filter(t => mine(t) && inFull(t, tags.filter(mine), lines)) : []), facts, grid: new Near(words), typed, mine, code, label, elsewhere };
}

/** From the signs to the pairs, with what the person has said so far. */
function match(g, answers, skip) {
  const { own, size, hits, H, grid, mine, code } = g, said = x => (answers ? answers.get(x) : undefined), used = new Set(skip || []), done = new Set(), drawn = [], out = new Map();
  const take = (h, words, why, sure = true, rival = '') => { for (const t of words) used.add(t); done.add(h); out.set(h, { words, why, sure, rival }); if (why === 'drawn') drawn.push([h, words[0]]); };
  const free = t => !used.has(t), open = () => H.filter(h => !done.has(h));
  // "No" where another type's code was nearer: our code goes back and is looked at again. Every other answer leaves the pair as it was asked.
  const barred = (h, t) => h.barred && mine(t);
  for (const h of H) h.barred = said(h) === false && !!h.asked && h.asked.why === 'rival';
  for (const h of H) if (h.asked && said(h) !== undefined && !h.barred && h.asked.words.every(free)) take(h, h.asked.words, h.asked.why, h.asked.sure, h.asked.rival);

  for (const [h, p] of g.pair) if (!done.has(h) && p.words.every(free)) take(h, p.words, p.why);
  if (!g.letters || drawn.length) {
    // If these have type codes, then a word that is none (FAN, 2G+F) is not what one of them is called, however near it stands.
    const bare = open(), first = h => grid.at(h.x, h.y, size + g.wide + 20).filter(t => free(t) && gap(h.box, t.box) < g.wide).sort((a, b) => gap(h.box, a.box) - gap(h.box, b.box))[0];
    // That is what the nearest word of most of them says: beside the switches stands 1G, though a D1 is never far.
    const next = own === null ? bare.map(first).filter(Boolean) : [], typed = g.typed || (next.length >= 3 && next.filter(code).length > 0.5 * next.length);
    // 2. Leaders. A cable to a switch ends beside a word too.
    // And a line of the furniture can run from a light to the word of its neighbour, or to the tag of a door: no leader, if the light has a code right beside it,
    // much nearer, and either the neighbour is as near to that word, or nobody and nothing else is near the code.
    const beside = (h, t, line = true) => {
      const far = gap(h.box, t.box), d = Math.min(g.near, (line ? 0.4 : 0.5) * far), room = size + g.near + 20, its = grid.at(h.x, h.y, room).filter(o => o !== t && free(o) && code(o) && gap(h.box, o.box) < d);
      if (!its.length) return false;
      const others = H.filter(o => o !== h && !done.has(o) && Math.abs(o.x - h.x) < room + far && Math.abs(o.y - h.y) < room + far), { facts } = g;
      // A word at the usual place, not far off, has to be somebody else's before that is said.
      const loose = w => (line || far >= g.near ? facts.get(w).other > gap(h.box, w.box) : facts.get(w).other > 0.6 * g.near && facts.get(t).other < far);
      return others.some(o => gap(o.box, t.box) < d) || its.some(w => !facts.get(w).taken && loose(w) && !others.some(o => gap(o.box, w.box) < g.near));
    };
    // Nor is a cable one that comes to a light past the word which stands beside another light just where they all have theirs, if this one has another code beside it.
    let at; const yard = () => (at === undefined ? (at = usual(open(), drawn, g, free)) : at);
    const theirs = (h, t) => code(t) && grid.at(h.x, h.y, size + g.near + 20).some(o => o !== t && free(o) && code(o) && gap(h.box, o.box) < g.near) && !!yard() && at.firm && at.off(h, t) > 2 * at.tol && H.some(o => o !== h && !done.has(o) && at.off(o, t) < at.tol);
    for (const [h, t] of g.lead) if (!done.has(h) && free(t) && !barred(h, t) && (!typed || code(t)) && !beside(h, t) && !theirs(h, t)) take(h, [t], 'leader');
    // 3. The usual place. Lights one under the other in even steps have the code of the next one at one place too: not theirs, if they have one right beside them.
    const spot = usual(open(), drawn, g, free);
    if (spot && spot.firm) {
      const list = [];
      for (const h of open()) { const [x, y] = spot.of(h); for (const t of grid.at(x, y, 40)) if (free(t) && !g.facts.get(t).taken && code(t) && !barred(h, t)) { const d = spot.off(h, t); if (d < spot.tol && !beside(h, t, false) && !strange(h, t, g)) list.push([d, h, t]); } }
      list.sort((a, b) => a[0] - b[0]);
      for (const [, h, t] of list) if (!done.has(h) && free(t)) take(h, [t], 'place');
    }
    // 4. The rest, one to one
    rest({ ...g, H: open(), typed, free, barred, spot, take });
    // 5. A symbol and our code, both left over, not too far apart: one question
    if (own) {
      const list = [];
      for (const h of open()) if (h.kind !== 'less') for (const t of grid.at(h.x, h.y, size + AWAY + 20)) if (free(t) && mine(t) && !barred(h, t)) { const d = gap(h.box, t.box); if (d < AWAY) list.push([d, h, t]); }
      list.sort((a, b) => a[0] - b[0]);
      for (const [, h, t] of list) if (!done.has(h) && free(t)) take(h, [t], 'away', false);
    }
  }

  // 6. Two words beside each of them, at the same place every time: a circuit over the code, a WP under it. One of them alone would be the wrong name.
  if (own === null || own.includes(' ') || g.circuits) for (const [h, t] of seconds([...out].filter(([h, p]) => p.sure && p.words.length === 1 && said(h) === undefined), g, free)) { const p = out.get(h); used.add(t); p.words = [...p.words, t].sort((a, b) => (Math.abs(a.y - b.y) > 0.5 * Math.min(a.h, b.h) ? a.y - b.y : a.x - b.x)); }

  // 7. The one that was tapped has none, and a code stands nearer to it than to the light that got it: then it is that of the tapped one. The number stays the same, but its name is not lost.
  const home = open().find(h => h.home);
  if (home && said(home) === undefined) {
    const [h, p] = [...out].filter(([h, p]) => p.words.length === 1 && code(p.words[0]) && said(h) === undefined && gap(home.box, p.words[0].box) < Math.min(g.near, 0.75 * gap(h.box, p.words[0].box))).sort((a, b) => gap(home.box, a[1].words[0].box) - gap(home.box, b[1].words[0].box))[0] || [];
    if (h) { out.delete(h); out.set(home, p); }
  }

  const pairs = [], alone = [], codes = [];
  for (const h of hits) {
    if (h.kind === 'size') continue;
    const p = out.get(h);
    h.tag = p ? named(p.words) : ''; h.words = p ? p.words : null;
    const ours = !!p && (own === null || (!!own && isOurs(h.tag, own, g.circuits)));
    if (ours) h.asked = p; else if (!h.barred) h.asked = null;                           // so that an answer finds the pair it was given for
    if (ours) pairs.push({ hit: h, tag: { text: h.tag, words: p.words, x: p.words[0].x, y: p.words[0].y, box: p.words.map(t => t.box).reduce(join) }, sure: p.sure, why: p.why, rival: p.rival });
    else alone.push(h);
  }
  // A code that was asked about with a symbol, and the person said no: that place has been looked at. It is written there, and that is all.
  const seen = new Set(H.filter(h => h.barred).flatMap(h => h.asked.words)); let shut = 0, full = 0;
  if (own) for (const t of g.words) if (mine(t) && free(t)) { if (seen.has(t)) shut++; else if (g.full.has(t)) full++; else codes.push(t); }
  if (own === null) codes.push(...g.words.filter(t => free(t) && code(t) && !g.facts.get(t).taken));
  const extra = alone.filter(h => h.words && h.words.some(mine)).length;                 // "D1 C4": our code, and something more
  return { pairs, alone, codes, written: own ? pairs.length + codes.length + shut + extra + (skip ? skip.size : 0) : 0, elsewhere: g.elsewhere + full };
}

/** A second code that stands free at one and the same place beside most of those that have one: [[hit, word]]. Not one that has a symbol of its own much nearer. */
function seconds(list, { every, facts, size, near, letter }, free) {
  if (list.length < 3) return [];
  const tol = Math.max(1, 0.6 * letter), some = []; let best = [];
  for (const [h, p] of list) for (const t of every.at(h.x, h.y, size + near + 24)) { const d = Math.min(gap(h.box, t.box), gap(p.words[0].box, t.box)); if (free(t) && !p.words.includes(t) && d < near && !(facts.get(t)?.other < 0.5 * d)) some.push([h, t]); }
  for (const end of [t => t.box[0], t => t.x, t => t.box[2]]) for (const [h0, t0] of some.slice(0, 60)) {
    const u = end(t0) - h0.x, v = t0.y - h0.y, got = new Map(); for (const [h, t] of some) if (!got.has(h) && Math.hypot(end(t) - h.x - u, t.y - h.y - v) < tol) got.set(h, t);
    if (got.size > best.length) best = [...got];
  }
  // Another one at each of them is a number or a room, no type: DB with UNIT 1, UNIT 2 … over it is a DB.
  const kinds = new Set(best.map(b => b[1].text)).size; if (kinds > 0.6 * best.length && (kinds > 3 || !best.some(([h]) => /\d/.test(list.find(q => q[0] === h)[1].words[0].text)))) return [];
  return best.length >= Math.max(3, 0.6 * list.length) && new Set(best.map(b => b[1])).size === best.length ? best : [];
}
/** Was this word drawn right after (before) the strokes of something that is not one of ours? Then it is the code of that. */
function belongs(P, t, ours, dir) {
  let j = t.i - dir; for (let k = 0; k < 4 && j >= 0 && j < P.n && (P.kind[j] === TEXT || P.kind[j] === PIC); k++) j -= dir;
  if (j < 0 || j >= P.n || ours.has(j) || P.kind[j] === TEXT || isGrey(P.styles[P.style[j]].color) || gap(P.box(j), t.box) > 16) return false;
  // A lone line is a cable or a leader. A shape is a ring, a fill, or three strokes of one look that hang together.
  if (P.kind[j] === RING || P.kind[j] === FILL) return P.at[j * N + 7] < 40;
  let n = 1; for (let k = j - dir, last = j; n < 3 && k >= 0 && k < P.n && P.style[k] === P.style[j] && !ours.has(k) && gap(P.box(k), P.box(last)) < 1.3; last = k, k -= dir) n++;
  const b = P.box(j); return n >= 3 && Math.max(b[2] - b[0], b[3] - b[1]) < 40;
}

// ---- 2: leaders ------------------------------------------------------------

/**
 * Lines of up to three pieces from the edge of a symbol to a word: [[hit, word]], the surest first. A cable ends at the edge
 * of a symbol too, but its other end is at the next symbol and not at a word.
 */
function leaders(P, hits, words, all) {
  if (!hits.length || !words.length) return [];
  const { at, kind, n } = P, cell = 8, cols = Math.ceil(P.W / cell) + 3, rows = Math.ceil(P.H / cell) + 3, cellOf = (x, y) => (Math.max(0, Math.min(rows - 1, Math.floor(y / cell) + 1))) * cols + Math.max(0, Math.min(cols - 1, Math.floor(x / cell) + 1));
  // Where a leader could begin: cells around the free symbols. One pass over the sheet then finds the lines that end there.
  const spot = new Map(), room = 9, own = new Set(all.flatMap(h => h.got));
  for (const h of hits) for (let y = h.box[1] - room; y <= h.box[3] + room + cell; y += cell) for (let x = h.box[0] - room; x <= h.box[2] + room + cell; x += cell) { const c = cellOf(x, y); if (!spot.has(c)) spot.set(c, []); if (!spot.get(c).includes(h)) spot.get(c).push(h); }
  const flag = new Uint8Array(cols * rows); for (const c of spot.keys()) flag[c] = 1;
  const grid = new Near(words), out = [], seen = new Set();
  /** Is there an arrow head between the end of the line and the symbol? */
  const head = (h, x, y, seg) => { for (let i = Math.max(0, seg - 8); i < Math.min(n, seg + 9); i++) { if (i === seg || own.has(i) || (kind[i] !== FILL && kind[i] !== SEG)) continue; const b = P.box(i); if (Math.max(b[2] - b[0], b[3] - b[1]) < 9 && gap([x, y, x, y], b) < 1 && gap(b, h.box) < 2) return true; } return false; };
  // A line of the plan beneath, in grey, that begins at a light and ends at a word does so by chance.
  const plan = isGrey(hits[0].color ?? P.styles[P.style[hits[0].got.find(i => i >= 0)]]?.color) ? null : P.styles.map(st => isGrey(st.color));
  for (let i = 0; i < n; i++) {
    if (kind[i] !== SEG || at[i * N + 6] < 3 || own.has(i) || plan?.[P.style[i]]) continue;
    for (const e of [0, 2]) {
      const x = at[i * N + e], y = at[i * N + e + 1], c = cellOf(x, y);
      if (!flag[c]) continue;
      for (const h of spot.get(c)) {
        const g = gap([x, y, x, y], h.box); if (g > room) continue;
        const d = toInk(P, h, x, y); if (d > 2 && !(d < room && head(h, x, y, i))) continue;
        // From the other end on: the next piece of the same line begins there
        let ex = at[i * N + 2 - e], ey = at[i * N + 3 - e], j = i, long = at[i * N + 6], dir = 0;
        for (let k = 0; k < 3; k++) {
          const t = long < 160 && toInk(P, h, ex, ey) > 3 && word(ex, ey);
          if (t && !all.some(o => o !== h && Math.abs(o.x - ex) < o.box[2] - o.box[0] + 4 && Math.abs(o.y - ey) < o.box[3] - o.box[1] + 4 && toInk(P, o, ex, ey) < 2)) { const key = `${i} ${t.x} ${t.y}`; if (!seen.has(key)) { seen.add(key); out.push([d, h, t]); } break; }
          let next = -1, turn = 0;
          for (const s of dir ? [dir] : [1, -1]) { const q = j + s; if (q < 0 || q >= n || kind[q] !== SEG || P.style[q] !== P.style[i]) continue; for (const u of [0, 2]) if (Math.hypot(at[q * N + u] - ex, at[q * N + u + 1] - ey) < 0.35) { next = q; turn = u; dir = s; } if (next >= 0) break; }
          if (next < 0) break;
          j = next; ex = at[j * N + 2 - turn]; ey = at[j * N + 3 - turn]; long += at[j * N + 6];
        }
      }
    }
  }
  function word(x, y) { let b = null, d = Infinity; for (const t of grid.at(x, y, 40)) { const g = gap([x, y, x, y], t.box); if (g < 0.6 * t.h && g < d) { d = g; b = t; } } return b; }
  return out.sort((a, b) => a[0] - b[0]).map(o => o.slice(1));
}

// ---- 3: the usual place ----------------------------------------------------

/**
 * Where the codes of this sheet stand beside their symbols, if there is such a place: from the pairs that were drawn together,
 * or else from what comes back most often. Measured to the left end, the middle and the right end of the word, on the sheet
 * and along the symbol: what is written at the left of a symbol ends at one place, what is turned with it goes round with it.
 * Gives { of(hit) → [x, y], off(hit, word) → how far from it, tol, firm }, or null.
 */
function usual(open, drawn, { grid, facts, size, near, letter, code }, free) {
  const tol = Math.max(1, 0.6 * letter), turned = (h, u, v) => { const T = h.T; return [T.c * u + T.s * v, T.f * (-T.s * u + T.c * v)]; }, back = (h, a, b) => { const T = h.T; return [T.c * a - T.f * T.s * b, T.s * a + T.f * T.c * b]; };
  const end = [t => t.box[0], t => (t.box[0] + t.box[2]) / 2, t => t.box[2]], ways = [];
  for (let e = 0; e < 3; e++) for (const go of [false, true]) if (!go || e === 1) ways.push({ e, go, step: (h, t) => { const u = end[e](t) - h.x, v = (t.box[1] + t.box[3]) / 2 - h.y; return go ? turned(h, u, v) : [u, v]; } });
  const make = (w, u, v, firm) => ({ firm, tol, of: h => { const [a, b] = w.go ? back(h, u, v) : [u, v]; return [h.x + a, h.y + b]; }, off: (h, t) => { const [a, b] = w.step(h, t); return Math.hypot(a - u, b - v); } });
  if (drawn.length >= 3) {
    let best = null;
    for (const w of ways) { const s = drawn.map(([h, t]) => w.step(h, t)), u = median(s.map(p => p[0])), v = median(s.map(p => p[1])), n = s.filter(p => Math.hypot(p[0] - u, p[1] - v) < tol).length; if (!best || n > best.n) best = { n, w, u, v }; }
    return best.n >= Math.max(3, drawn.length * 0.35) ? make(best.w, best.u, best.v, true) : null;
  }
  if (open.length < 3) return null;
  let best = null, runner = 0;
  for (const w of ways) {
    const steps = [];
    for (const h of open) for (const t of grid.at(h.x, h.y, size + AWAY)) if (free(t) && !facts.get(t).taken && code(t) && !strange(h, t, { near, facts })) { const [u, v] = w.step(h, t); steps.push([u, v, h, t]); }
    const bins = new Map(), key = (u, v) => Math.floor(u / tol) * 10007 + Math.floor(v / tol);
    for (const s of steps) { const k = key(s[0], s[1]); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(s); }
    const around = (u, v, r = tol) => { const l = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const s of bins.get(key(u + i * tol, v + j * tol)) || []) if (Math.hypot(s[0] - u, s[1] - v) < r) l.push(s); return l; };
    const votes = l => Math.min(new Set(l.map(s => s[2])).size, new Set(l.map(s => s[3])).size), peaks = [];
    for (const l of [...bins.values()].sort((a, b) => b.length - a.length).slice(0, 24)) {
      let u = median(l.map(s => s[0])), v = median(l.map(s => s[1])), a = around(u, v); if (!a.length) continue;
      u = a.reduce((t, s) => t + s[0], 0) / a.length; v = a.reduce((t, s) => t + s[1], 0) / a.length; a = around(u, v);
      peaks.push({ n: votes(a), u, v, w, words: new Set(a.map(s => s[3])) });
    }
    peaks.sort((a, b) => b.n - a.n || Math.hypot(a.u, a.v) - Math.hypot(b.u, b.v));
    const p = peaks[0]; if (!p || (best && p.n <= best.n)) continue;
    // In a row of symbols each code stands between two of them. The other reading is the same words, one symbol further on.
    const other = peaks.find(q => Math.hypot(q.u - p.u, q.v - p.v) > 2 * tol && [...q.words].filter(t => p.words.has(t)).length > q.words.size / 2);
    best = p; runner = other ? other.n : 0;
  }
  return best && best.n >= Math.max(3, open.length * 0.35) ? make(best.w, best.u, best.v, runner <= 0.8 * best.n) : null;
}

// ---- 4: the rest, one to one -----------------------------------------------

/**
 * Taking the nearest first is not enough: in a row of lights whose codes stand between them it gives each the code of its
 * neighbour, and the first light and the last code are left over. So all of them are laid out together, and what is left over
 * costs more than a longer way.
 */
function rest({ own, H, grid, facts, size, near, wide, typed, free, barred, label, mine, code, spot, take, letter }) {
  const cost = (h, t) => {
    const g = gap(h.box, t.box); if (g > (code(t) ? wide : near) || (!mine(t) && facts.get(t).other < g)) return Infinity;          // a word of another type that stands nearer to another symbol is the code of that
    return g + (spot ? 0.5 * Math.min(REACH, spot.off(h, t)) : 0) + (facts.get(t).taken ? REACH / 2 : 0) + (h.kind === 'less' || h.kind === 'more' ? letter / 2 : 0);
  };
  const ways = new Map(), to = new Map();           // hit → [[cost, word]], word → [[cost, hit]]
  for (const h of H) for (const t of grid.at(h.x, h.y, size + wide + 24)) {
    if (!free(t) || barred(h, t) || (typed && !code(t)) || (facts.get(t).taken && !mine(t))) continue;
    const c = cost(h, t); if (c === Infinity) continue;
    if (!ways.has(h)) ways.set(h, []); ways.get(h).push([c, t]);
    if (!to.has(t)) to.set(t, []); to.get(t).push([c, h]);
  }
  for (const l of [...ways.values(), ...to.values()]) l.sort((a, b) => a[0] - b[0]);
  const closed = new Set(), wayOf = (h, t) => ways.get(h).find(w => w[1] === t)[0], limit = c => Math.max(CLEAR * c, c + letter / 2);
  const settle = (h, t, why, sure = true) => { closed.add(h); closed.add(t); take(h, [t], why, sure); };

  // The code of the light below can nearly touch this one, whose own stands a little further off. Ours, with nobody else near it, is its code if what stands
  // nearer has another symbol beside it: then each has its own, and the other way round our code would have none. While the name is not known, any code is ours; a word that is none (1G) is the name of something else.
  for (const [t, l] of to) if ((own === null ? code(t) : mine(t)) && !facts.get(t).taken) {
    const [, h] = l[0], g = gap(h.box, t.box), clear = l.every(([, o]) => o === h || gap(o.box, t.box) > Math.max(near, 2 * g));
    const rivals = ways.get(h).filter(([, o]) => o !== t && label(o) !== label(t));
    if (g < near && clear && facts.get(t).other > Math.max(1.4 * g, 0.6 * near) && rivals.length && rivals.every(([, o]) => (facts.get(o).other < near || to.get(o).some(([, k]) => k !== h && gap(k.box, o.box) < 0.8 * gap(h.box, o.box))) && (own !== null || code(o))) && !closed.has(h) && !closed.has(t)) settle(h, t, 'near');
  }
  // Beyond all doubt: each is the other's nearest, and the next one is far off.
  for (let again = true; again;) {
    again = false;
    for (const [h, l] of ways) {
      if (closed.has(h)) continue;
      const w = l.filter(x => !closed.has(x[1])); if (!w.length) continue;
      const [c, t] = w[0], back = to.get(t).filter(x => !closed.has(x[1])), next = Math.min(w[1] ? w[1][0] : Infinity, back[0][1] === h ? (back[1] ? back[1][0] : Infinity) : 0);
      if (c <= near && next >= Math.max(2.5 * c, c + letter)) { settle(h, t, 'near'); again = true; }
    }
  }
  const left = [...ways.keys()].filter(h => !closed.has(h)).sort((a, b) => ways.get(a)[0][0] - ways.get(b)[0][0]);
  // The types these symbols come in: what is somebody's nearest word and has nobody nearer itself. A code of another kind of
  // thing that is left over is as it should be; one of these is not.
  const kinds = new Set();
  for (const h of left) { const t = ways.get(h)[0][1]; if (to.get(t)[0][1] === h) kinds.add(label(t)); }
  const alone = h => (h.kind === 'less' ? REACH : 4 * REACH), loose = t => (mine(t) || kinds.has(label(t)) ? 2 * REACH : 0);
  const has = new Map(), whose = new Map();          // hit → word, word → hit
  for (const h0 of left) {
    // The cheapest chain of changes that gives this one a word
    const D = new Map([[h0, 0]]), via = new Map(), queue = [h0]; let best = alone(h0), end = null;
    for (let k = 0; k < queue.length && k < 20000; k++) {
      const h = queue[k], d = D.get(h);
      if (h !== h0 && d + alone(h) < best - 1e-9) { best = d + alone(h); end = { h, t: null }; }
      for (const [c, t] of ways.get(h)) {
        if (closed.has(t) || has.get(h) === t) continue;
        const o = whose.get(t);
        if (!o) { if (d + c - loose(t) < best - 1e-9) { best = d + c - loose(t); end = { h, t }; } continue; }
        const e = d + c - wayOf(o, t);
        if (e < (D.has(o) ? D.get(o) : Infinity) - 1e-9 && o !== h0) { D.set(o, e); via.set(o, [h, t]); queue.push(o); }
      }
    }
    if (!end) continue;
    let { h, t } = end; if (!t) has.delete(h);
    for (;;) { const was = t; if (h !== h0 && !was) { const v = via.get(h); h = v[0]; t = v[1]; continue; } has.set(h, was); whose.set(was, h); if (h === h0) break; const v = via.get(h); h = v[0]; t = v[1]; }
  }

  // Sure is only what comes out the same however the doubtful ones around it are read: another symbol of the same type is no
  // rival, for the number stays the same. Each one that is settled may settle its neighbours.
  const wait = new Map(has);
  for (let again = true; again;) {
    again = false;
    for (const [h, t] of wait) {
      const c = wayOf(h, t), lim = limit(c), mineT = label(t);
      const word = ways.get(h).some(([d, o]) => o !== t && d < lim && !closed.has(o) && label(o) !== mineT);
      const other = to.get(t).some(([d, o]) => o !== h && d < lim && !closed.has(o) && !(has.get(o) && label(has.get(o)) === mineT));
      if (word || other || facts.get(t).taken || strange(h, t, { near, facts })) continue;
      settle(h, t, 'near'); wait.delete(h); again = true;
    }
  }
  for (const [h, t] of wait) {
    const c = wayOf(h, t), r = ways.get(h).find(([d, o]) => o !== t && d < c && label(o) !== label(t) && !closed.has(o));
    take(h, [t], r ? 'rival' : 'away', false, r ? label(r[1]) : '');
  }
}
/** From further off: a ring or a fill that is not one of ours stands much nearer to the word. It may be the code of that. */
function strange(h, t, { near, facts }) { const g = gap(h.box, t.box); return g > near && facts.get(t).other < g / 2; }
/** How near to a word is a symbol that is not one of ours? A ring, a fill, or a few strokes of one look that hang together. */
function nextTo(sheet, b, ours) {
  const { P } = sheet, r = REACH / 2; let d = Infinity;
  sheet.each(b[0] - r - 6, b[1] - r - 6, b[2] + r + 6, b[3] + r + 6, i => { if (P.kind[i] < TEXT && !ours.has(i) && !isGrey(P.styles[P.style[i]].color)) { const g = gap(P.box(i), b); if (g < d && shape(P, i, ours)) d = g; } return false; });
  return d;
}
/** Is this piece a symbol or a part of one? A cable, a leader and an arrow head are not. */
function shape(P, i, ours) {
  if (P.kind[i] === RING || P.kind[i] === FILL) return P.at[i * N + 7] > 0.8 && P.at[i * N + 7] < 12;
  let box = P.box(i), n = 1, runs = 0;
  if (P.at[i * N + 6] > 30) return false;
  for (const dir of [-1, 1]) for (let j = i + dir, last = i, k = 0; k < 10 && j >= 0 && j < P.n && P.style[j] === P.style[i] && P.kind[j] < TEXT && !ours.has(j) && gap(P.box(j), P.box(last)) < 1.3; last = j, j += dir, k++) { box = join(box, P.box(j)); n++; }
  // Two strokes are an arrow head or a tick, a chain of long ones a cable
  runs = Math.max(box[2] - box[0], box[3] - box[1]);
  return n >= 3 && runs > 2 && runs < 32;
}

// ---- symbols that touch ----------------------------------------------------

/** Do the strokes of two symbols meet? */
function meet(P, a, b) {
  const A = a.got.filter(i => i >= 0 && P.kind[i] !== TEXT), B = b.got.filter(i => i >= 0 && P.kind[i] !== TEXT), near = 0.5, at = P.at;
  const points = i => { const k = i * N; if (P.kind[i] === RING) { const l = []; for (let q = 0; q < 24; q++) l.push([at[k] + at[k + 7] * Math.cos(q * Math.PI / 12), at[k + 1] + at[k + 7] * Math.sin(q * Math.PI / 12)]); return l; } const l = [[at[k], at[k + 1]], [at[k + 2], at[k + 3]], [at[k + 4], at[k + 5]]]; if (P.kind[i] === SEG) for (const t of [0.25, 0.75]) l.push([at[k] + (at[k + 2] - at[k]) * t, at[k + 1] + (at[k + 3] - at[k + 1]) * t]); return l; };
  for (const [X, h] of [[A, b], [B, a]]) for (const i of X) { if (gap(P.box(i), h.box) > near) continue; for (const [x, y] of points(i)) if (toInk(P, h, x, y) < near) return true; }
  // One within the other counts as well
  return Math.hypot(a.x - b.x, a.y - b.y) < 0.5 * Math.min(a.box[2] - a.box[0], a.box[3] - a.box[1]);
}
/** Places of the same shape that touch or overlap: [[hit, hit]]. Are they one fitting or two? */
export function touching(hits, sym, P) {
  const whole = hits.filter(h => h.kind !== 'less' && h.kind !== 'size' && !h.grey && !h.legend), grid = new Near(whole), out = [], r = 2 * sym.size + 1;
  for (const a of whole) for (const b of grid.at(a.x, a.y, r)) if ((a.x < b.x || (a.x === b.x && a.y < b.y)) && gap(a.box, b.box) < 0.5 && meet(P, a, b)) out.push([a, b]);
  return out;
}
