// Makes tests/test-symbols.pdf, a made-up lighting and power plan for "Count a symbol":
//   E101  downlights D1 and D2 (the same ring), emergency lights EM1, exit signs EX1 with and without an arrow, switches
//         1G and 2G, single and double outlets turned and mirrored, cables through everything, a legend, three D1 on a
//         layer that is off, two D1 in a view at twice the size, one D1 nobody drew the ring of
//   E102  the same kinds once more, other numbers
//   E103  E102 as a scan: one picture, no lines. On it a Count "D1" with 5 ticks, made by hand
//   E104  two types drawn alike, D1.1 and D1.2, with heights such as 2.4 beside some; both of them once more in a legend of
//         two rows and in a schedule, D1.1 also in a note
//   E105  D1 whose codes stand 14 to 22 points away and are drawn after all the rings, so that the order of drawing says
//         nothing: rows so close that the neighbour's code is nearer than the own one, 6 on leaders, 8 D2 among them
//   E106  T8, a square with a line across: 10 times two of them edge to edge, one code beside the two
//   E107  P1, two strokes of 2 points, on a sheet with double dashed lines made of the same strokes
//   E108  has the number E101 as well. 18 D5, two of them drawn with the inner ring out of the middle
//   E109  flats: D1 as three rings in one another, drawn as short lines there and back, some of them in four pieces that do
//         not quite meet; cables from light to light and on to switches made of squares, whose codes 1G, 2G+F and 1G/2W
//         stand nearer to a light than its own code does; a grey line of the plan from a light to the code of the next
// What is on them is in tests/test-symbols.json, and there too how far each code stands from its symbol where that is hard.
//                                                       node tests/make-symbols.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf } from '../app/js/pdf-export.js';
const { PDFDocument, StandardFonts, PDFName, PDFString } = L;

const here = path.dirname(fileURLToPath(import.meta.url)), W = 1684, H = 1191;
const f = v => String(Math.round(v * 8.3333) / 8.3333).slice(0, 9);           // the grid of a 600 dots an inch plot
const cent = v => String(Math.round(v * 100) / 100);
const hex = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');

/** One sheet as strokes: { c colour, w width, d: [[kind, …]] } and words. */
class Plan {
  strokes = []; words = []; truth = {};
  line(pts, c = '#000000', w = 0.7, layer = '', fine = false) { this.strokes.push({ pts, c, w, layer, fine }); }
  ring(x, y, r, c, w = 0.7, layer = '') { this.strokes.push({ ring: [x, y, r], c, w, layer }); }
  word(x, y, s, size = 7, layer = '') { this.words.push({ x, y, s, size, layer, after: this.strokes.length }); }
  add(kind, x, y) { (this.truth[kind] ||= []).push([Math.round(x), Math.round(y)]); }
}
const turn = (x, y, a, flip = 1) => (u, v) => [x + Math.cos(a) * u * flip - Math.sin(a) * v, y + Math.sin(a) * u * flip + Math.cos(a) * v];

const DRAW = {
  D1(p, x, y, { tag = 'D1', k = 1, layer = '', ring = true } = {}) { if (ring) p.ring(x, y, 3.6 * k, '#1d6fb8', 0.85, layer); if (tag) p.word(x + 5 * k, y + 9 * k, tag, 6.5 * k, layer); },
  D2(p, x, y) { DRAW.D1(p, x, y, { tag: 'D2' }); },
  EM1(p, x, y, { a = 0 } = {}) { const t = turn(x, y, a), r = 5, q = r * Math.SQRT1_2; p.ring(x, y, r, '#0f8a3c'); p.line([t(-q, -q), t(q, q)], '#0f8a3c'); p.line([t(-q, q), t(q, -q)], '#0f8a3c'); p.word(x + 7, y + 10, 'EM1', 6.5); },
  EX1(p, x, y, { arrow = false, a = 0 } = {}) { const t = turn(x, y, a); p.line([t(-9, -4), t(9, -4), t(9, 4), t(-9, 4), t(-9, -4)], '#0f8a3c'); p.line([t(-3, -2.5), t(0, 0), t(-3, 2.5)], '#0f8a3c'); p.line([t(0, 0), t(3.5, -2)], '#0f8a3c'); if (arrow) { p.line([t(4, 1.5), t(8, 1.5)], '#0f8a3c'); p.line([t(6.5, 0.2), t(8, 1.5), t(6.5, 2.8)], '#0f8a3c'); } p.word(x + 11, y + 12, 'EX1', 6.5); },
  switch(p, x, y, { gang = 1, a = 0, flip = 1 } = {}) { const t = turn(x, y, a, flip); p.ring(x, y, 1.9, '#000000'); p.line([t(1.4, -1.4), t(5.5, -5.5), t(7.6, -3.4)]); if (gang === 2) p.line([t(4, -4), t(6.1, -1.9)]); p.word(x + 9, y + 3, `${gang}G`, 6.5); },
  outlet(p, x, y, { double = false, a = 0, flip = 1 } = {}) {
    const t = turn(x, y, a, flip), arc = []; for (let i = 0; i <= 12; i++) arc.push(t(-5 * Math.cos(Math.PI * i / 12), -5 * Math.sin(Math.PI * i / 12)));
    p.line([t(-5, 0), t(5, 0)], '#c98a00'); p.line(arc, '#c98a00'); p.line([t(0, -5), t(0, -9.5)], '#c98a00'); if (double) p.line([t(3, -3), t(6, -6)], '#c98a00');
  },
};
function rooms(p, seed) {
  const grey = '#808080';
  for (const [x, y, w, h] of [[90, 90, 420, 330], [510, 90, 380, 330], [90, 420, 420, 300], [510, 420, 380, 300], [890, 90, 330, 630]]) p.line([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], grey, 1.4);
  // Desks back to back with their chairs: grey rings as large as a downlight
  for (let i = 0; i < 34; i++) {
    const x = 118 + (i % 9) * 122 + (seed * 13) % 40, y = 112 + Math.floor(i / 9) * 158;
    for (const d of [0, 32]) p.line([[x + d, y], [x + d + 32, y], [x + d + 32, y + 32], [x + d, y + 32], [x + d, y]], '#bababa', 0.35);
    p.line([[x, y + 16], [x + 64, y + 16]], '#bababa', 0.35);
    for (const [u, v] of [[16, -7], [48, -7], [16, 39], [48, 39]]) p.ring(x + u, y + v, 3.6, '#bababa', 0.35);
  }
}
function sheet1() {
  const p = new Plan(); rooms(p, 1);
  const d1 = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) d1.push([140 + c * 62, 140 + r * 74]);
  for (let i = 1; i < d1.length; i++) if (i % 6) p.line([[d1[i - 1][0] + 3.6, d1[i - 1][1]], [d1[i][0] - 3.6, d1[i][1]]], '#000000', 0.5);
  for (const [x, y] of d1) { DRAW.D1(p, x, y); p.add('D1', x, y); }
  for (let i = 0; i < 9; i++) { const x = 560 + (i % 3) * 110, y = 150 + Math.floor(i / 3) * 90; DRAW.D2(p, x, y); p.add('D2', x, y); }
  for (let i = 0; i < 7; i++) { const x = 170 + i * 150, y = i % 2 ? 460 : 395; DRAW.EM1(p, x, y, { a: i * 0.3 }); p.add('EM1', x, y); }
  for (let i = 0; i < 5; i++) { const x = 130 + i * 90, y = 690, arrow = i > 2; DRAW.EX1(p, x, y, { arrow, a: i === 1 ? Math.PI / 2 : 0 }); p.add(arrow ? 'EX1 with arrow' : 'EX1', x, y); }
  for (let i = 0; i < 6; i++) { const x = 560 + (i % 3) * 100, y = 520 + Math.floor(i / 3) * 70, gang = i % 3 === 2 ? 2 : 1; DRAW.switch(p, x, y, { gang, a: i * Math.PI / 2, flip: i > 3 ? -1 : 1 }); p.add(`${gang}G`, x, y); }
  for (let i = 0; i < 22; i++) { const x = 920 + (i % 5) * 58, y = 130 + Math.floor(i / 5) * 105, double = i % 4 === 1; DRAW.outlet(p, x, y, { double, a: [0, Math.PI / 2, Math.PI, 0.5236][i % 4 === 1 ? i % 3 : i % 4], flip: i % 7 === 3 ? -1 : 1 }); p.add(double ? 'double' : 'single', x, y); }
  for (const [x, y] of [[300, 520], [360, 560], [420, 600]]) DRAW.D1(p, x, y, { layer: 'OFF' });
  p.word(700, 690, 'D1', 6.5);                                                         // a word, and nobody drew the light
  p.line([[960, 790], [1220, 790], [1220, 1000], [960, 1000], [960, 790]], '#000000', 1); p.word(970, 1016, 'ENLARGED WC, 1:50', 9);
  for (const x of [1030, 1140]) { DRAW.D1(p, x, 890, { k: 2 }); p.add('D1 at twice the size', x, 890); }
  const row = (y, draw, text) => { draw(1300, y); p.word(1330, y + 3, text, 9); };
  p.word(1290, 130, 'LEGEND', 12);
  row(170, (x, y) => DRAW.D1(p, x, y, { tag: '' }), 'RECESSED DOWNLIGHT'); row(200, (x, y) => { DRAW.EM1(p, x, y); p.words.pop(); }, 'EMERGENCY DOWNLIGHT'); row(230, (x, y) => { DRAW.EX1(p, x, y); p.words.pop(); }, 'EXIT SIGN'); row(260, (x, y) => { DRAW.switch(p, x, y); p.words.pop(); }, 'ONE GANG SWITCH'); row(290, (x, y) => DRAW.outlet(p, x, y), 'SINGLE OUTLET'); row(320, (x, y) => DRAW.outlet(p, x, y, { double: true }), 'DOUBLE OUTLET');
  return p;
}
function sheet2() {
  const p = new Plan(); rooms(p, 5);
  for (let i = 0; i < 15; i++) { const x = 150 + (i % 5) * 70, y = 150 + Math.floor(i / 5) * 80; DRAW.D1(p, x, y); p.add('D1', x, y); }
  for (let i = 0; i < 4; i++) { const x = 570 + i * 80, y = 200; DRAW.EM1(p, x, y); p.add('EM1', x, y); }
  for (let i = 0; i < 9; i++) { const x = 930 + (i % 3) * 90, y = 160 + Math.floor(i / 3) * 120, double = i > 5; DRAW.outlet(p, x, y, { double, a: i * Math.PI / 2 }); p.add(double ? 'double' : 'single', x, y); }
  return p;
}
/** Two types with the same ring, told apart by the code alone; a height beside some, written like the end of such a code. */
function sheet4() {
  const p = new Plan(); rooms(p, 2);
  for (let i = 0; i < 21; i++) {
    const x = 150 + (i % 7) * 96, y = 150 + Math.floor(i / 7) * 86, tag = [0, 2, 3, 5].includes(i % 7) ? 'D1.1' : 'D1.2';
    p.ring(x, y, 3.6, '#1d6fb8', 0.85); if (i % 3 === 0) p.word(x - 5, y - 7, i % 2 ? '2.4' : '2.7', 5); p.word(x + 5, y + 9, tag, 6.5);
    p.add(tag, x, y);
  }
  p.word(1290, 130, 'LEGEND', 12);
  for (const [i, tag, text] of [[0, 'D1.1', 'RECESSED DOWNLIGHT 9 W'], [1, 'D1.2', 'RECESSED DOWNLIGHT 13 W']]) { p.ring(1300, 160 + i * 26, 3.6, '#1d6fb8', 0.85); p.word(1310, 163 + i * 26, tag, 6.5); p.word(1345, 163 + i * 26, text, 7); }
  p.word(1290, 300, 'SCHEDULE', 12);
  for (const [i, tag] of ['D1.1', 'D1.2', 'P4', 'W2', 'EM3'].entries()) { p.word(1294, 330 + i * 16, tag, 6.5); p.word(1420, 330 + i * 16, `${9 + i} W, 2700 K`, 6.5); }
  p.word(1290, 480, 'ALL D1.1 ON CIRCUIT 4, SWITCHED IN PAIRS', 7);
  return p;
}
/** Codes a little away from their rings, put there by hand and drawn later than all of them. */
function sheet5() {
  const p = new Plan(), codes = [], R = 3.6; rooms(p, 3);
  const put = (x, y, tag, u, v) => { p.ring(x, y, R, '#1d6fb8', 0.85); p.add(tag, x, y); codes.push([x + u, y + v, tag]); };        // u, v: where the word begins, on its line
  const D2 = new Set([3, 8, 13, 19, 23, 27, 30, 37]); let n = 0;
  const tag = () => (D2.has(n++) ? 'D2' : 'D1');
  for (let i = 0; i < 16; i++) put(140 + (i % 8) * 88, 150 + Math.floor(i / 8) * 90, tag(), R + 12, -R - 8);                      // 14 points away, room enough
  for (const [y, k] of [[330, 8], [395, 9]]) for (let i = 0; i < k; i++) put(150 + i * 30, y, tag(), R + 12, -R - 8);              // the same place, but the next ring is only 8 points from it
  for (const [x, y, u, v] of [[560, 330, R + 18, 3], [660, 330, -R - 22, 3], [760, 335, -3, R + 21], [600, 420, -4, -R - 17], [700, 430, R + 11, R + 16], [800, 430, -R - 19, -R - 9]]) put(x, y, tag(), u, v);
  // On leaders of one, two and three pieces, some with an arrow head
  const lead = (x, y, pts, u, v, head) => {
    const e = pts[0], a = Math.atan2(e[1] - y, e[0] - x), at = t => [x + Math.cos(a + t[1]) * (R + t[0]), y + Math.sin(a + t[1]) * (R + t[0])];
    p.line([at([0.2, 0]), ...pts], '#000000', 0.5); if (head) p.line([at([3.2, 0.2]), at([0.2, 0]), at([3.2, -0.2])], '#000000', 0.5);
    put(x, y, tag(), u, v);
  };
  lead(180, 480, [[212, 462]], 34, -16, true); lead(300, 480, [[322, 500], [338, 500]], 40, 22); lead(420, 480, [[420, 512]], -4, 40, true);
  lead(540, 480, [[520, 460], [505, 460]], -45, -18); lead(660, 480, [[672, 470], [690, 470], [700, 462]], 42, -15, true); lead(780, 480, [[752, 498]], -38, 21);
  put(930, 200, tag(), R + 14, 4); put(1040, 330, tag(), -4, R + 22); put(1120, 480, tag(), R + 11, -R - 12);
  // The codes come last, in an order of their own
  codes.map((c, i) => [(i * 29) % codes.length, c]).sort((a, b) => a[0] - b[0]).forEach(([, c]) => p.word(c[0], c[1], c[2], 6.5));
  return p;
}
/** Two lights edge to edge, and one code: one fitting of two parts, or two fittings? The drawing does not say. */
function sheet6() {
  const p = new Plan(); rooms(p, 4);
  for (let i = 0; i < 10; i++) {
    const x = 150 + (i % 5) * 130, y = 160 + Math.floor(i / 5) * 110;
    for (const u of [0, 9]) { p.line([[x + u, y], [x + u + 9, y], [x + u + 9, y + 9], [x + u, y + 9], [x + u, y]], '#8a2be2'); p.line([[x + u, y + 9], [x + u + 9, y]], '#8a2be2'); p.add('T8', x + u + 4.5, y + 4.5); }
    p.word(x + 21, y + 12, 'T8', 6.5);
  }
  return p;
}
/** A symbol as small as the dashes of a dashed line. */
function sheet7() {
  const p = new Plan(); rooms(p, 6);
  for (let i = 0; i < 12; i++) { const x = 150 + (i % 6) * 60, y = 150 + Math.floor(i / 6) * 60; p.line([[x, y], [x + 2, y]]); p.line([[x, y + 1.2], [x + 2, y + 1.2]]); p.word(x + 5, y + 8, 'P1', 6.5); p.add('P1', x + 1, y + 0.6); }
  for (let j = 0; j < 9; j++) for (let i = 0; i < 180; i++) for (const d of [0, 1.2]) p.line([[120 + i * 4.2, 280 + j * 44 + d], [122 + i * 4.2, 280 + j * 44 + d]]);
  return p;
}
/** One type, and two of them not drawn quite like the others: whoever taps one of these finds only two. */
function sheet8() {
  const p = new Plan(); rooms(p, 7);
  for (let i = 0; i < 18; i++) { const x = 150 + (i % 6) * 70, y = 150 + Math.floor(i / 6) * 90, off = i === 4 || i === 11 ? 1.3 : 0; p.ring(x, y, 3.6, '#1d6fb8', 0.85); p.ring(x + off, y, 2.9, '#1d6fb8', 0.85); p.word(x + 5, y + 9, 'D5', 6.5); p.add(off ? 'D5 out of the middle' : 'D5', x, y); }
  return p;
}
/** Flats as they come from some offices: nothing hangs together but what the eye puts together. */
function sheet9() {
  const p = new Plan(), G = '#139b48', codes = [], lights = []; rooms(p, 8);
  // A ring as a plotter writes it: 24 short lines, there and back; or four pieces with a gap of half a grid step between them
  const at = (x, y, r, k) => [x + r * Math.cos(k * Math.PI / 12), y + r * Math.sin(k * Math.PI / 12)], arc = (x, y, r, a, b, w) => { const pts = []; for (let k = a; a < b ? k <= b : k >= b; k += a < b ? 1 : -1) pts.push(at(x, y, r, k)); p.line(pts, G, w, '', true); };
  const light = (x, y, broken, u, v) => {
    if (broken) { arc(x, y, 1.98, 12, 9, 0.3); p.line([at(x + 0.03, y + 0.04, 1.98, 9), ...[8, 7, 6, 5, 4, 3, 2, 1, 0].map(k => at(x, y, 1.98, k))], G, 0.3, '', true); arc(x, y, 1.98, 0, -9, 0.3); p.line([at(x - 0.03, y - 0.04, 1.98, -9), at(x, y, 1.98, -10), at(x, y, 1.98, -11), at(x, y, 1.98, -12)], G, 0.3, '', true); }
    arc(x, y, 1.98, 12, 0, 0.3); arc(x, y, 1.98, 0, -12, 0.3); arc(x, y, 1.7, 12, 24, 0.3); arc(x, y, 1.7, 0, 12, 0.3); p.ring(x, y, 2.83, G, 0.5);
    p.add('D1', x, y); codes.push([x + u, y + v, 'D1']); lights.push([x, y]);
  };
  const gang = (x, y, tag, u, v) => { const q = [[-2.8, -2.8, 2.8, -2.8], [2.8, -2.8, 2.8, 2.8], [2.8, 2.8, -2.8, 2.8], [-2.8, 2.8, -2.8, -2.8], [-2.8, 0, 2.8, 0], [0, -2.8, 0, 2.8]]; for (const [a, b, c, d] of q) p.line([[x + a, y + b], [x + c, y + d]], G, 0.3); p.line([[x - 1, y + 2.8], [x - 1, y + 4.2], [x + 1, y + 4.2], [x + 1, y + 2.8]], G, 0.3); p.add('switch', x, y); codes.push([x + u, y + v, tag]); };
  const steps9 = [[10, -5], [-4, -14], [10, 9], [-4, 18]];
  for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) { const x = 150 + k * 128 + (i % 2) * 40, y = 140 + i * 88, [u, v] = steps9[(i + 2 * k) % 4]; light(x, y, (i * 6 + k) % 5 === 2, u, v); }
  // Cables: from light to light, and from the last of each row round a corner to its switch
  for (let i = 0; i < 6; i++) { const row = lights.slice(i * 6, i * 6 + 6), [x, y] = row[5]; for (let k = 1; k < 6; k++) p.line([row[k - 1], row[k]], '#0080ff', 0.3); p.line([[x, y], [x, y + 26], [x + 24, y + 26], [x + 24, y + 13]], '#0080ff', 0.3); gang(x + 24, y + 10, ['1G', '2G+F', '1G/2W'][i % 3], -14, 4); }
  p.line([lights[8], [lights[8][0], lights[14][1] - 14]], '#808080', 0.5);                          // a wall that begins under a light and ends at a code
  codes.map((c, i) => [(i * 11) % codes.length, c]).sort((a, b) => a[0] - b[0]).forEach(([, c]) => p.word(c[0], c[1], c[2], 7.5));
  return p;
}
const circle = ([x, y, r]) => { const k = 0.5523 * r, Y = v => H - v; return `${f(x + r)} ${f(Y(y))} m ${f(x + r)} ${f(Y(y + k))} ${f(x + k)} ${f(Y(y + r))} ${f(x)} ${f(Y(y + r))} c ${f(x - k)} ${f(Y(y + r))} ${f(x - r)} ${f(Y(y + k))} ${f(x - r)} ${f(Y(y))} c ${f(x - r)} ${f(Y(y - k))} ${f(x - k)} ${f(Y(y - r))} ${f(x)} ${f(Y(y - r))} c ${f(x + k)} ${f(Y(y - r))} ${f(x + r)} ${f(Y(y - k))} ${f(x + r)} ${f(Y(y))} c h S`; };
function steps(p, name) {
  const out = ['1 J 1 j'];
  const say = w => `${w.layer ? '/OC /MCoff BDC ' : ''}BT /F1 ${w.size} Tf 0 0 0 rg 1 0 0 1 ${f(w.x)} ${f(H - w.y)} Tm (${w.s}) Tj ET${w.layer ? ' EMC' : ''}`;
  let i = 0;
  for (const s of p.strokes) {
    for (const w of p.words.filter(w => w.after === i)) out.push(say(w));
    out.push(`${s.layer ? '/OC /MCoff BDC ' : ''}${hex(s.c)} RG ${s.w} w ${s.ring ? circle(s.ring) : `${s.pts.map(([x, y], k) => `${(s.fine ? cent : f)(x)} ${(s.fine ? cent : f)(H - y)} ${k ? 'l' : 'm'}`).join(' ')} S`}${s.layer ? ' EMC' : ''}`);
    i++;
  }
  for (const w of p.words.filter(w => w.after >= i)) out.push(say(w));
  out.push(say({ x: 1400, y: 1130, s: name, size: 30 }));
  return out.join('\n');
}
/** The same sheet as a scanner sees it: grey dots, a little crooked, a little dirty. */
function scan(p, z = 2.0833) {
  const w = Math.round(W * z), h = Math.round(H * z), px = new Uint8Array(w * h).fill(250), a = 0.004, dot = (x, y, r, v) => { const X = (x + a * y) * z, Y = (y - a * x + 4) * z, R = Math.max(0.7, r * z / 2); for (let j = Math.floor(Y - R); j <= Y + R; j++) for (let i = Math.floor(X - R); i <= X + R; i++) if (i >= 0 && j >= 0 && i < w && j < h && Math.hypot(i - X, j - Y) <= R) px[j * w + i] = Math.min(px[j * w + i], v); };
  const grey = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return Math.round(0.3 * r + 0.59 * g + 0.11 * b); };
  for (const s of p.strokes) { const v = grey(s.c), pts = s.ring ? Array.from({ length: 41 }, (_, i) => [s.ring[0] + s.ring[2] * Math.cos(i * Math.PI / 20), s.ring[1] + s.ring[2] * Math.sin(i * Math.PI / 20)]) : s.pts; for (let i = 1; i < pts.length; i++) { const [x, y] = pts[i - 1], [u, q] = pts[i], n = Math.ceil(Math.hypot(u - x, q - y) * 3); for (let k = 0; k <= n; k++) dot(x + (u - x) * k / n, y + (q - y) * k / n, s.w, v); } }
  let seed = 7; for (let i = 0; i < px.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; px[i] = Math.max(0, Math.min(255, px[i] + (seed >> 16) % 15 - 7)); }
  const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const raw = Buffer.alloc((w + 1) * h); for (let y = 0; y < h; y++) raw.set(px.subarray(y * w, y * w + w), y * (w + 1) + 1);
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const doc = await PDFDocument.create({ updateMetadata: false }), font = await doc.embedFont(StandardFonts.Helvetica), cx = doc.context;
const off = cx.register(cx.obj({ Type: 'OCG', Name: PDFString.of('E-LITE-DEMO') }));
doc.catalog.set(PDFName.of('OCProperties'), cx.obj({ OCGs: [off], D: { Order: [off], OFF: [off] } }));
const plans = [['E101', sheet1()], ['E102', sheet2()], ['E103', null], ['E104', sheet4()], ['E105', sheet5()], ['E106', sheet6()], ['E107', sheet7()], ['E108', sheet8()], ['E109', sheet9()]], said = n => (n === 'E108' ? 'E101' : n);
for (const [name, p] of plans) {
  const page = doc.addPage([W, H]);
  if (!p) { page.drawImage(await doc.embedPng(scan(plans[1][1])), { x: 0, y: 0, width: W, height: H }); continue; }
  page.node.set(PDFName.of('Resources'), cx.obj({ Font: { F1: font.ref }, Properties: { MCoff: off } }));
  page.node.set(PDFName.of('Contents'), cx.register(cx.flateStream(steps(p, said(name)))));
}
doc.catalog.set(PDFName.of('PageLabels'), cx.obj({ Nums: plans.flatMap(([n], i) => [i, cx.obj({ P: PDFString.of(said(n)) })]) }));
const day = new Date(Date.UTC(2026, 0, 5)); doc.setTitle('A made-up lighting plan'); doc.setProducer('tests/make-symbols.mjs'); doc.setCreationDate(day); doc.setModificationDate(day);
// The count somebody made by hand on the scan: as a file of Redline's own has it
const hand = { id: 'handmade-d1', page: 2, k: 1.4, type: 'count', color: '#16a34a', size: 1, opacity: 1, label: 'D1', pts: plans[1][1].truth.D1.slice(0, 5).map(([x, y]) => [x, y + 4]) };
fs.writeFileSync(path.join(here, 'test-symbols.pdf'), await exportPdf(L, await doc.save(), [hand], { font: makeFont(L), author: 'M. Tester', title: 'A made-up lighting plan' }));
const real = plans.filter(([, p]) => p);
fs.writeFileSync(path.join(here, 'test-symbols.json'), `${JSON.stringify(Object.fromEntries(real.map(([n, p]) => [n, p.truth])), null, 1).replace(/\n\s+(-?\d+,?)/g, ' $1').replace(/\n\s+\]/g, ' ]')}\n`);
console.log(Object.fromEntries(real.map(([n, p]) => [n, Object.fromEntries(Object.entries(p.truth).map(([k, v]) => [k, v.length]))])));
