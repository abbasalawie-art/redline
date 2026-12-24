// The dark drawing without the screen: the colours of the table, what can still be told apart, where photos are, and how a markup is
// drawn on the dark sheet. Usage: node tests/dark-test.mjs
import assert from 'node:assert/strict';
import { GROUND, CHANGED, table, darken, onDark, turned, contrast, photosOn, placed, dressed } from '../app/js/dark.js';
import { PICTURES, site } from './pictures.js';

let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok   ', name); };
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = c => `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
const look = (c, t = table()) => { const v = t[((c[2] >> 2) << 12) | ((c[1] >> 2) << 6) | (c[0] >> 2)]; return [v & 255, (v >> 8) & 255, (v >> 16) & 255]; };
/** The little of a canvas that darken and photosOn ask for. */
const canvasOf = (width, height, at) => {
  const px = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) px.set([...at(x, y), 255], (y * width + x) * 4);
  const ctx = {
    getImageData(x, y, w, h) { const data = new Uint8ClampedArray(w * h * 4); for (let r = 0; r < h; r++) data.set(px.subarray(((y + r) * width + x) * 4, ((y + r) * width + x + w) * 4), r * w * 4); return { data, width: w, height: h }; },
    putImageData(img, x, y) { for (let r = 0; r < img.height; r++) px.set(img.data.subarray(r * img.width * 4, (r + 1) * img.width * 4), ((y + r) * width + x) * 4); },
  };
  return { width, height, getContext: () => ctx, dot: (x, y) => [...px.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)] };
};

/** A colour by how it is seen: light, and two for the hue. The distance of two is how far they look apart; a black dot and a white one are 1. */
const lab = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b); return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]; };
const apart = (a, b) => { const x = lab(a), y = lab(b); return Math.hypot(...x.map((v, i) => v - y[i])); };
const hueOf = c => { const [, a, b] = lab(c); return Math.atan2(b, a) * 180 / Math.PI; }, turnOf = (a, b) => Math.abs((hueOf(a) - hueOf(b) + 540) % 360 - 180);
const on = c => contrast(hex(look(c)), GROUND), onWhite = c => contrast(hex(c), '#ffffff'), mix = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f)), PAPER = [255, 255, 255];
const STRONG = ['#ff0000', '#ffff00', '#00ffff', '#00ff00', '#ff00ff', '#0000ff', '#ffa500', '#ff7f00', '#facc15', '#33dd00', '#99ff00', '#7fff00', '#00ff7f', '#00a5ff', '#009900', '#00cccc', '#cccc00', '#808000', '#008080'];

await test('the colours of the design', () => {
  const want = { '#ffffff': [30, 34, 40], '#000000': [255, 255, 255], '#ff0000': [255, 71, 71], '#0000ff': [188, 188, 255], '#ffff00': [140, 140, 0], '#00ffff': [0, 151, 151], '#00ff00': [0, 158, 0], '#ffa500': [189, 121, 0], '#cccccc': [73, 76, 81], '#808080': [141, 143, 146], '#009900': [21, 172, 22] };
  for (const [c, to] of Object.entries(want)) look(rgb(c)).forEach((v, i) => assert.ok(Math.abs(v - to[i]) <= 4, `${c}: ${look(rgb(c))}, not ${to}`));
  assert.deepEqual(look([255, 255, 255]), rgb(GROUND), 'paper is the ground to the letter');
});

await test('every line that is seen on white is seen on the dark ground', () => {
  // Every strong colour, whatever its light, and half a dot of it: a line of one dot that lies across two.
  for (const c of STRONG) { assert.ok(on(rgb(c)) >= 4.1, `${c}: ${on(rgb(c))}`); const half = mix(PAPER, rgb(c), 0.5); assert.ok(on(half) >= 2.7, `half a dot of ${c}: ${on(half)}`); }
  // No colour at all has less than on white, up to what the ground gives: white on it is 16 to 1, black on white is 21.
  let least = 9, of = null, most = 9;
  for (let r = 0; r < 256; r += 5) for (let g = 0; g < 256; g += 5) for (let b = 0; b < 256; b += 5) { const c = [r, g, b], w = onWhite(c), d = on(c); if (w <= 9 && d / w < least) { least = d / w; of = c; } if (w > 9) most = Math.min(most, d); }
  assert.ok(least >= 0.985, `${of}: ${least} of its contrast on white`); assert.ok(most >= 8.9, `the dark colours: ${most}`);
});

await test('words on a fill, and pale fills behind the lines', () => {
  let least = 99, of = null;
  for (let r = 0; r < 256; r += 5) for (let g = 0; g < 256; g += 5) for (let b = 0; b < 256; b += 5) { const c = [r, g, b], p = contrast('#000000', hex(c)); if (p < 5.2) continue; const d = contrast(hex(look([0, 0, 0])), hex(look(c))); if (d < least) { least = d; of = c; } }
  assert.ok(least >= 2.95, `black words on ${of}: ${least}`);
  for (const c of ['#ffff00', '#00ffff', '#00ff00', '#ffa500', '#99ff00']) assert.ok(contrast('#ffffff', hex(look(rgb(c)))) >= 3.3, c);
  const pale = ['#ffffcc', '#ccffff', '#ccffcc', '#ffcccc', '#ccccff', '#ffe5cc', '#ffccff', '#eeeeee', '#dddddd'].map(rgb);
  for (const c of pale) assert.ok(on(c) < 1.85, `${hex(c)} is loud: ${on(c)}`);
  for (const [i, a] of pale.entries()) for (const b of pale.slice(0, i)) assert.ok(apart(look(a), look(b)) >= 0.03 && apart(look(a), look(b)) >= apart(a, b) * 0.5, `${hex(a)} and ${hex(b)}: ${apart(look(a), look(b))}, on paper ${apart(a, b)}`);
});

await test('red stays red, and the darker shade of a colour is another one', () => {
  for (const c of STRONG) assert.ok(turnOf(rgb(c), look(rgb(c))) < (c === '#0000ff' ? 21 : 13), `${c}: ${turnOf(rgb(c), look(rgb(c)))} degrees`);          // blue made light looks a little violet, as it always does
  for (const [i, a] of STRONG.entries()) for (const b of STRONG.slice(0, i)) if (apart(rgb(a), rgb(b)) > 0.15) assert.ok(apart(look(rgb(a)), look(rgb(b))) >= 0.018, `${a} and ${b}: ${apart(look(rgb(a)), look(rgb(b)))}`);
  for (const c of ['#ffff00', '#00ffff', '#00ff00', '#ff00ff']) { let was = 0; for (const f of [0, 0.2, 0.4, 0.6, 0.8]) { const now = on(mix(rgb(c), [0, 0, 0], f)); assert.ok(now > was, `${c}, ${f} darker: ${now} after ${was}`); was = now; } }
});

await test('no jumps: from paper to ink, and from one colour to the next', () => {
  for (const c of [...STRONG, '#000000', '#404040', '#800000', '#000080', '#c08040']) {
    let was = look(PAPER), light = 1;
    for (let i = 1; i <= 64; i++) { const p = mix(PAPER, rgb(c), i / 64), q = look(p), l = on(p); assert.ok(apart(q, was) < 0.06, `${c} at ${i}: ${apart(q, was)}`); assert.ok(l > light * 0.97, `${c} at ${i} falls back: ${l} after ${light}`); was = q; light = Math.max(light, l); }
  }
  let most = 0, where = null; const step = 255 / 63;
  for (let r = 0; r < 63; r++) for (let g = 0; g < 63; g++) for (let b = 0; b < 63; b += 2) { const c = [r, g, b].map(v => Math.round(v * step)), q = look(c); for (const k of [0, 1, 2]) { const o = [...c]; o[k] = Math.round((o[k] / step + 1) * step); const d = apart(q, look(o)); if (d > most) { most = d; where = c; } } }
  assert.ok(most < 0.07, `beside ${where}: ${most}`);
});

await test('what could be told apart still can', () => {
  let seed = 7, pairs = 0, near = 9, least = 99, strong = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) % 256;
  while (pairs < 5000) {
    const a = [rnd(), rnd(), rnd()], b = [rnd(), rnd(), rnd()], c = contrast(hex(a), hex(b));
    if (c < 4.5) continue;
    pairs++;
    near = Math.min(near, apart(look(a), look(b)));
    // A strong light colour under words in colour: one of the two has to give way, and it is not the lines (docs/design-0.7/SPEC.md, 5.6).
    if ([a, b].some(q => on(q) > 1.3 * onWhite(q))) continue;
    const d = contrast(hex(look(a)), hex(look(b)));
    least = Math.min(least, d); if (c >= 7) strong = Math.min(strong, d);
  }
  assert.ok(near >= 0.07, `two of them look the same: ${near}`); assert.ok(least >= 2.7, `4.5 and more: the least is ${least}`); assert.ok(strong >= 4.4, `7 and more: the least is ${strong}`);
});

await test('eight million dots in less than 150 ms', async () => {
  // Lines on paper, as a dense sheet is: every fifth dot is ink, of one of the pens and more or less of it.
  const w = 4000, h = 2000, px = new Uint32Array(w * h).fill(0xffffffff), inks = STRONG.flatMap(c => [0.2, 0.4, 0.6, 0.8, 1, 1].map(f => { const [r, g, b] = mix(PAPER, rgb(c), f); return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; })); for (let i = 0; i < px.length; i += 5) px[i] = inks[(i * 7919) % inks.length];
  const c = { width: w, height: h, getContext: () => ({ getImageData: (x, y, bw, bh) => ({ data: new Uint8ClampedArray(px.slice(y * w, (y + bh) * w).buffer), width: bw, height: bh }), putImageData() {} }) };
  // The quickest of six; of more, up to ten seconds, while something else keeps the computer busy.
  const quickest = async () => { let best = 1e9; const from = performance.now(); for (let i = 0; i < 6 || (best >= 150 && performance.now() - from < 10000); i++) { const t0 = performance.now(); await darken(c); best = Math.min(best, performance.now() - t0); } return best; };
  table(); let best = await quickest();
  assert.ok(best < 150, `${best} ms`); console.log(`      ${best.toFixed(0)} ms`);
  // The same with yellow and cyan notes over a third of it, full of words.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x % 300 < 170 && y % 200 < 120) px[y * w + x] = x % 300 > 8 && x % 300 < 160 && y % 12 > 3 && (x * 7 + (y >> 1) * 3) % 8 < 3 ? 0xff0000ff : x % 600 < 300 ? 0xff00ffff : 0xffffff00;
  best = await quickest();
  console.log(`      ${best.toFixed(0)} ms with notes`); assert.ok(best < 300, `${best} ms with notes`);
});

// A yellow note with a black frame, 40..240 x 40..140, and in it words of a colour, black ones and the half dots of thin ones; a red line comes in from the paper.
const note = (fill, word) => (x, y) => {
  if (x < 40 || x >= 240 || y < 40 || y >= 140) return x >= 240 && x < 300 && (y === 90 || y === 91) ? word : [255, 255, 255];
  if (x < 42 || x >= 238 || y < 42 || y >= 138) return [0, 0, 0];
  if (x >= 200 && (y === 90 || y === 91)) return word;
  const letter = (left, top) => { const u = x - left, v = y - top; return u >= 0 && u < 40 && v >= 0 && v < 20 && (u % 10 < 3 || (v < 3 && u % 10 < 7)); };
  return letter(60, 50) ? word : letter(60, 80) ? [0, 0, 0] : letter(60, 110) ? mix(fill, [0, 0, 0], 0.35) : x === 105 && y > 50 && y < 130 ? mix(fill, word, 0.5) : fill;
};
await test('black words, thin black lines and coloured words on every fill of the table', async () => {
  // All the fills that black words can be read on, on paper; and the salmons, pinks and browns that brochures and phasing plans are full of.
  const fills = ['#fa8072', '#ffa07a', '#ffbe8c', '#ffcc99', '#ffb478', '#ff69b4', '#ff99cc', '#ff80c0', '#ff9696', '#e082e6', '#c896ff', '#d2b464', '#cd853f', '#b48250', '#aaaa3c', '#50b4ff', '#87ceeb', '#7896dc'].map(rgb), least = {};
  for (let r = 15; r < 256; r += 40) for (let g = 15; g < 256; g += 40) for (let b = 15; b < 256; b += 40) if (contrast('#000000', hex([r, g, b])) >= 5.25) fills.push([r, g, b]);
  const inks = { black: [0, 0, 0], red: [255, 0, 0], blue: [0, 0, 255], green: [0, 110, 0] };
  for (const F of fills) {
    const words = Object.values(inks), c = canvasOf(200, 130, (x, y) => { if (x < 20 || x >= 180 || y < 10 || y >= 120) return [255, 255, 255]; const k = Math.floor((y - 15) / 20), I = words[k]; return I && (y - 15) % 20 < 12 && x >= 40 && x < 150 && (x % 10 < 3 || (y % 6 < 2 && x % 10 < 7)) ? (x < 100 ? I : mix(F, I, 0.5)) : F; });
    await darken(c); const f = hex(c.dot(30, 60)), on = (x, y) => contrast(hex(c.dot(x, y)), f), was = I => contrast(hex(I), hex(F)), strong = Math.max(...c.dot(51, 21)) < 60;          // the words on it are dark: a paler fill, or one that comes out lighter than it was, has light ones out of the table
    words.forEach((I, k) => { const y = 15 + k * 20 + 6, name = Object.keys(inks)[k]; for (const [part, x, ink] of [[name, 51, I], [`thin ${name}`, 121, mix(F, I, 0.5)]]) { if (was(ink) < 1.3 || (k && !strong)) continue; const of = k || strong ? part : `${part}, light words`, v = on(x, y) / Math.min(3, was(ink)); if (!least[of] || v < least[of][0]) least[of] = [v, hex(F), on(x, y), was(ink)]; } });
  }
  for (const [k, no] of [['black', 3], ['black, light words', 3], ['thin black', 2.6], ['thin black, light words', 1.75]]) assert.ok(least[k][2] >= no, `${k} on ${least[k][1]}: ${least[k][2]}, on paper ${least[k][3]}`);
  for (const k of ['red', 'blue', 'green', 'thin red', 'thin blue', 'thin green']) assert.ok(least[k][0] >= 0.93, `${k} on ${least[k][1]}: ${least[k][2]}, on paper ${least[k][3]}`);
  if (process.argv.includes('-v')) console.log(least);
});
await test('a dull blue or violet stays one', () => {
  const away = c => Math.hypot(...lab(c).slice(1));          // how far from grey
  for (const c of ['#5e67af', '#785aaa', '#3c5aa0', '#4682b4', '#708090', '#af5e5e', '#825a3c', '#5e9664', '#467e7e', '#a0aadc', '#aeb3d7']) { const v = away(look(rgb(c))) / away(rgb(c)); assert.ok(v >= 0.8 && v < 1.7, `${c}: ${look(rgb(c))}, ${v} of its colour`); assert.ok(turnOf(rgb(c), look(rgb(c))) < 21, `${c}: another hue, ${look(rgb(c))}`); }
  assert.ok(apart(look([94, 103, 175]), look([128, 128, 128])) >= 0.1, 'the wires of a lighting plan beside the grey plan under them'); assert.ok(away(look([128, 128, 128])) < 0.012, 'grey stays grey');
});
await test('words on a strong fill keep their own colour, and can be read', async () => {
  for (const [name, fill, word, least] of [['red on yellow', '#ffff00', '#ff0000', 2.6], ['blue on yellow', '#ffff00', '#0000ff', 3.5], ['blue on cyan', '#00ffff', '#0000ff', 3.5], ['red on cyan', '#00ffff', '#ff0000', 2.4], ['red on orange', '#ffc000', '#ff0000', 2], ['grey on yellow', '#ffff00', '#707070', 2.6], ['red on a highlight', '#fff200', '#c00000', 3], ['blue on a pale note', '#ffff80', '#0000ff', 2.6]]) {
    const F = rgb(fill), I = rgb(word), at = note(F, I), c = canvasOf(320, 200, at); await darken(c); const f = hex(c.dot(150, 60)), k = (x, y) => contrast(hex(c.dot(x, y)), f);
    assert.deepEqual(c.dot(150, 60), look(F), `${name}: the fill as the table has it`);
    assert.ok(k(61, 55) >= least, `${name}: ${k(61, 55)}`); { const d = c.dot(61, 55), n = I.indexOf(Math.max(...I)); assert.ok(name.startsWith('grey') || d.every((v, i) => i === n || v * 3 < d[n]), `${name}: still that colour, ${d}`); }
    assert.ok(k(61, 85) >= (fill === '#ffff80' ? 3 : 4.5), `black on ${fill}: ${k(61, 85)}`); assert.ok(k(61, 115) > 1.5, `thin black words on ${fill}: ${k(61, 115)}`); assert.ok(k(105, 100) > 1.2, `half a dot of ${name}: ${k(105, 100)}`);
    for (const [x, y] of [[40, 90], [41, 90], [100, 41], [239, 60]]) assert.deepEqual(c.dot(x, y), [255, 255, 255], `the frame at ${x}, ${y}`);
    // A line that goes on over the edge is seen on both sides of it, its own colour on the fill.
    for (const x of [250, 290]) assert.deepEqual(c.dot(x, 90), look(I), `the line beyond the edge, at ${x}`); for (const x of [205, 230]) assert.deepEqual(c.dot(x, 90), c.dot(61, 55), `and before it, at ${x}`); assert.deepEqual(c.dot(10, 10), rgb(GROUND));
  }
  // Words close to the frame, the note at any height: a small note 100 x 36, five dots of yellow round one line of letters.
  for (let dy = 0; dy < 16; dy++) {
    const c = canvasOf(300, 200, (x, y) => { const u = x - 90, v = y - 60 - dy; if (u < 0 || u >= 100 || v < 0 || v >= 22) return [255, 255, 255]; if (!u || !v || u === 99 || v === 21) return [0, 0, 255]; return v > 5 && v < 15 && u > 5 && u < 94 && (u % 9 < 2 || (v < 8 && u % 9 < 7)) ? [0, 0, 255] : [0, 255, 255]; }); await darken(c);
    const d = [96, 99, 135, 180].map(x => c.dot(x, 67 + dy)).filter(q => q[1] < 60); assert.ok(d.length >= 3 && d.every(q => q[0] < 40 && q[2] > 100), `${dy} lower: ${[96, 99, 135, 180].map(x => c.dot(x, 67 + dy)).join(' | ')}`); assert.ok(c.dot(90, 70 + dy)[0] > 150, 'the frame');
  }
  // Over the seam of two strips, and at the rim of the picture, where the note goes on out of sight.
  const F = [255, 255, 0], I = [255, 0, 0], c = canvasOf(300, 600, (x, y) => (x < 200 && y > 200 && y < 330 ? (y > 240 && y < 300 && x % 20 < 5 ? I : F) : [255, 255, 255])); await darken(c);
  for (const [x, y] of [[21, 250], [21, 256], [22, 290], [1, 270]]) { const d = c.dot(x, y); assert.ok(d[0] < 190 && d[1] < 30, `${x}, ${y}: ${d}`); }
  // Words under a highlighter that ends in the middle of one, all their letters in touch: dark on it, light beside it. And a table: rules through the words.
  const pen = canvasOf(300, 80, (x, y) => { const fill = x > 50 && x < 200 ? [255, 234, 50] : [255, 255, 255]; return y > 30 && y < 40 && x > 20 && x < 260 && (y < 32 || x % 6 < 2) ? [20, 20, 20] : fill; }); await darken(pen); const bar = look([255, 234, 50]);
  for (const x of [60, 90, 150, 186]) { const d = pen.dot(x, 35); assert.deepEqual(pen.dot(x + 3, 35), bar); assert.ok(contrast(hex(d), hex(bar)) > 4 && Math.max(...d) < 40, `under the highlighter at ${x}: ${d}`); } for (const x of [30, 48, 210, 252]) assert.ok(Math.min(...pen.dot(x, 35)) > 220, `beside it at ${x}`);
  // A highlighter no higher than the words, which run into one another along their bars, with a line close under them; upright and turned.
  const tight = (x, y) => { const u = x % 7; return x >= 60 && x < 200 && y >= 40 && y < 47 && (u < 2 || y === 43 || y === 44) ? [10, 10, 10] : x >= 60 && x < 200 && (y === 47 || y === 48) ? [128, 128, 128] : x > 40 && x < 220 && y >= 40 && y < 47 ? [255, 255, 0] : [255, 255, 255]; };
  for (const [turned, at] of [[false, tight], [true, (x, y) => tight(y, x)]]) { const c = canvasOf(260, 260, at), d = (x, y) => (turned ? c.dot(y, x) : c.dot(x, y)); await darken(c); for (const x of [84, 100, 119, 120, 150]) for (const y of [43, 44]) assert.ok(Math.max(...d(x, y)) < 60, `the bar of small letters at ${x}, ${y}: ${d(x, y)}`); assert.ok(Math.min(...d(100, 48)) > 120, 'the line under them'); }
  // Two letters that run into one another, wider together than high, in a highlighter just as high: the fill shows through them, so they are no wall.
  const pairs = canvasOf(300, 100, (x, y) => { const u = (x - 60) % 14; return y < 40 || y > 46 || x < 40 || x > 260 ? [255, 255, 255] : x >= 60 && x < 200 && (y > 44 ? u < 9 : [0, 1, 4, 7, 8].includes(u)) ? [10, 10, 10] : [255, 255, 0]; }); await darken(pairs); for (const [x, y] of [[92, 45], [92, 41], [90, 46], [96, 45]]) assert.ok(Math.max(...pairs.dot(x, y)) < 60, `letters in touch at ${x}, ${y}: ${pairs.dot(x, y)}`);
  const cell = canvasOf(300, 120, (x, y) => (x === 20 || x === 280 || y === 10 || y === 110 ? [110, 110, 110] : y % 25 === 0 && x > 20 && x < 280 ? [180, 150, 40] : x > 100 && x < 160 && y > 45 && y < 56 && x % 5 < 2 ? [0, 0, 0] : x > 20 && x < 280 && y > 10 && y < 110 ? [255, 192, 0] : [255, 255, 255])); await darken(cell); assert.deepEqual(cell.dot(20, 60), look([110, 110, 110]), 'the rule round it');
  for (const [x, y] of [[105, 48], [105, 52], [150, 54]]) assert.ok(Math.max(...cell.dot(x, y)) < 60, `a word with a rule through it, ${x}, ${y}: ${cell.dot(x, y)}`);
  // Where two lines cross on a fill there is no light dot, and they are seen beyond it.
  const cross = canvasOf(300, 200, (x, y) => ((x > 148 && x < 152) || (y > 98 && y < 101) ? [0, 0, 0] : x > 50 && x < 250 && y > 40 && y < 160 ? [0, 255, 255] : [255, 255, 255])); await darken(cross); for (const [x, y] of [[150, 100], [149, 99], [150, 60], [80, 100]]) assert.ok(Math.max(...cross.dot(x, y)) < 30, `crossing lines at ${x}, ${y}: ${cross.dot(x, y)}`); assert.deepEqual(cross.dot(150, 20), [255, 255, 255]);
  // Over a line in a strong colour, four dots wide, a black one goes on without a gap.
  const pipes = canvasOf(300, 200, (x, y) => (x === 150 || y === 101 ? [0, 0, 0] : (y > 58 && y < 63) || (x > 78 && x < 83) ? [0, 255, 255] : x > 200 && y > 120 ? [0, 255, 255] : [255, 255, 255])); await darken(pipes); for (const [x, y] of [[150, 59], [150, 61], [79, 101], [81, 101], [150, 30]]) assert.deepEqual(pipes.dot(x, y), [255, 255, 255], `a black line over a cyan one at ${x}, ${y}`);
  // A line from one fill to the next lies on the paper between them, however short the gap; so does the frame of a low cell between two high ones. Both ways round.
  for (const gap of [3, 8, 20, 40, 60]) for (const turned of [false, true]) for (const through of [false, true]) {
    const at = (x, y) => { const far = x < 100 || x >= 100 + gap; return (y === 60 || y === 61) && (through || !far) ? [0, 0, 0] : far && y > 40 && y < 90 ? [0, 255, 255] : [255, 255, 255]; }, c = canvasOf(260, 260, turned ? (x, y) => at(y, x) : at), d = (x, y) => (turned ? c.dot(y, x) : c.dot(x, y)); await darken(c);
    for (let x = 100; x < 100 + gap; x++) assert.deepEqual(d(x, 60), [255, 255, 255], `a line over a gap of ${gap}, at ${x}${turned ? ', upright' : ''}`); if (through) assert.ok(Math.max(...d(80, 60)) < 30, 'and on the fill before it');
  }
  for (const turned of [false, true]) { const at = (x, y) => (x > 99 && x < 140 && y === 60 ? [0, 0, 0] : x > 60 && x < 180 && y > (x > 99 && x < 140 ? 60 : 30) && y < 90 ? [0, 255, 255] : [255, 255, 255]), c = canvasOf(260, 260, turned ? (x, y) => at(y, x) : at); await darken(c); assert.deepEqual(turned ? c.dot(60, 120) : c.dot(120, 60), [255, 255, 255], 'the frame of a low cell'); }
  // A wall seen close by, between two ducts that stand nearer to one another than it is thick.
  const wall = canvasOf(300, 200, (x, y) => ((x > 60 && x < 100) || (x > 130 && x < 170) ? [0, 255, 255] : y > 80 && y < 122 ? [0, 0, 0] : [255, 255, 255])); await darken(wall); assert.deepEqual(wall.dot(115, 100), [255, 255, 255], 'the wall between the ducts');
  // A solid arrow on a note is of one colour from the point to the end.
  const arrow = canvasOf(200, 200, (x, y) => (y > 60 && y < 122 && Math.abs(x - 90) * 2 < y - 60 ? [0, 0, 0] : x > 20 && x < 170 && y > 20 && y < 170 ? [255, 255, 0] : [255, 255, 255])); await darken(arrow); for (const [x, y] of [[90, 64], [90, 90], [90, 120], [62, 120], [118, 120]]) assert.ok(Math.max(...arrow.dot(x, y)) < 30, `the arrow at ${x}, ${y}: ${arrow.dot(x, y)}`);
  // Seen closer nothing changes colour: the same with only a part of it in view.
  const all = note(F, I), whole = canvasOf(320, 200, all), part = canvasOf(150, 90, (x, y) => all(x + 60, y + 45)); await darken(whole); await darken(part); for (let y = 0; y < 90; y++) for (let x = 0; x < 150; x++) assert.deepEqual(part.dot(x, y), whole.dot(x + 60, y + 45), `${x}, ${y} in view`);
  // A line under the note that lets a hair of it through does not tie its words to the frame.
  const thin = canvasOf(320, 200, (x, y) => { const v = note(F, I)(x, y); return String(v) === String(F) && y > 55 && y < 60 ? [250, 250, 4] : v; }); await darken(thin); assert.ok(thin.dot(61, 57)[0] < 190, `${thin.dot(61, 57)}`);
  // Letters as Windows draws them, their edges in colours: some of those dots are nearly white.
  const edged = canvasOf(320, 200, (x, y) => { const pale = [255, 255, 128]; if (x < 40 || x >= 240 || y < 40 || y >= 140) return [255, 255, 255]; return x > 60 && x < 200 && y > 60 && y < 75 ? [[206, 219, 222], [90, 138, 185], [0, 0, 255], [255, 219, 222], pale, [180, 140, 230]][(x + y) % 6] : pale; }); await darken(edged);
  for (let x = 70; x < 90; x++) for (let y = 62; y < 70; y++) if ((x + y) % 6 === 2) assert.ok(edged.dot(x, y)[0] < 40 && edged.dot(x, y)[2] < 190, `${x}, ${y}: ${edged.dot(x, y)}`);
  // A grey room seen close by, a note in it and no paper in sight: the room is as grey as from far.
  const room = canvasOf(300, 200, (x, y) => (x > 100 && x < 180 && y > 80 && y < 130 ? F : [180, 180, 180])); await darken(room); assert.deepEqual(room.dot(20, 20), look([180, 180, 180]));
});

await test('what lies on paper, on a pale fill or beside a strong one stays as the table has it', async () => {
  const at = (x, y) => (x > 20 && x < 120 && y > 20 && y < 80 ? (x % 9 < 2 && y > 30 && y < 70 ? [200, 0, 0] : [255, 255, 200]) : x > 160 && x < 260 && y > 20 && y < 80 ? (x > 200 && x < 215 ? [255, 255, 255] : x > 190 && x < 225 ? [0, 0, 160] : [0, 255, 255]) : y > 100 && y < 104 ? [0, 255, 255] : x === 50 ? [0, 0, 0] : [255, 255, 255]), c = canvasOf(300, 140, at); await darken(c);
  for (let y = 0; y < 140; y++) for (let x = 0; x < 300; x++) assert.deepEqual(c.dot(x, y), look(at(x, y)), `${x}, ${y}`);
});

await test('what is lighter than the fill goes with the paper: white words on cyan, the pale dots between half dots of red', async () => {
  for (const [fill, light] of [['#00ffff', '#ffffff'], ['#ff7f7f', '#ffffff'], ['#00ffff', '#c0ffff'], ['#ffff00', '#ffffff']]) {
    const F = rgb(fill), W = rgb(light), at = (x, y) => (x > 20 && x < 120 && y > 20 && y < 80 ? (x % 12 === 5 ? W : x % 12 === 4 || x % 12 === 6 ? mix(F, W, 0.5) : F) : [255, 255, 255]), c = canvasOf(140, 100, at); await darken(c);
    for (let x = 30; x < 110; x++) assert.deepEqual(c.dot(x, 50), look(at(x, 50)), `${light} on ${fill}, at ${x}`);
  }
});

await test('the colour of a markup: its own if it can be seen', () => {
  assert.equal(onDark('#dc2626'), '#dc2626'); assert.equal(onDark('#000000'), '#ffffff'); assert.equal(onDark('#000000', '#ffff00'), '#000000');
  assert.equal(onDark('#facc15'), '#facc15'); assert.ok(contrast(onDark('#1e3a8a'), GROUND) >= 3, 'dark blue is lighter'); assert.equal(onDark('#FFF'), '#ffffff');
  assert.equal(onDark('#eab308', '#ffff00'), '#eab308', 'what cannot be read on its own fill on paper either stays as it is');
});

await test('one table for each ground, made once and quickly', () => {
  const t0 = performance.now(); table('#123456'); assert.ok(performance.now() - t0 < 150, `${performance.now() - t0} ms`);
  assert.equal(table(), table(GROUND)); assert.notEqual(table('#000000'), table()); assert.equal(table().length, 64 ** 3);
  assert.deepEqual(look([255, 255, 255], table('#000000')), [0, 0, 0]); assert.deepEqual(turned('#ffffff'), GROUND);
});

await test('a whole picture, in strips; a photo is left out; late stops it', async () => {
  const at = (x, y) => (x >= 10 && x < 30 && y >= 250 && y < 270 ? [200, 30, 90] : x === 50 ? [0, 0, 0] : [255, 255, 255]), c = canvasOf(80, 600, at);
  assert.equal(await darken(c, { keep: [{ x: 10, y: 250, w: 20, h: 20 }] }), true);
  assert.deepEqual(c.dot(5, 5), rgb(GROUND)); assert.deepEqual(c.dot(5, 599), rgb(GROUND)); assert.deepEqual(c.dot(50, 300), [255, 255, 255]);
  for (const [x, y] of [[10, 250], [29, 269], [15, 256], [15, 255]]) assert.deepEqual(c.dot(x, y), [200, 30, 90], `the photo at ${x}, ${y}`);
  assert.deepEqual(c.dot(9, 255), rgb(GROUND)); assert.deepEqual(c.dot(30, 256), rgb(GROUND));
  const d = canvasOf(8, 600, () => [255, 255, 255]); let asked = 0; assert.equal(await darken(d, { late: () => ++asked > 1 }), false); assert.deepEqual(d.dot(1, 599), [255, 255, 255]);
  const e = canvasOf(20, 20, () => [0, 0, 0]); await darken(e, { keep: [{ x: -5.5, y: 3.2, w: 10, h: 4 }, { x: 15, y: 15, w: 90, h: 90 }] }); assert.deepEqual(e.dot(0, 4), [0, 0, 0]); assert.deepEqual(e.dot(19, 19), [0, 0, 0]); assert.deepEqual(e.dot(10, 10), [255, 255, 255]);
});

await test('photos: bands that touch are one, a scan is none, a small one is none', () => {
  // Three corners each, in parts of the canvas: a photo in two bands, a scan, a logo.
  const box = (x0, y0, x1, y1) => [x0, y1, x0, y0, x1, y1], list = Float32Array.from([box(0.1, 0.1, 0.4, 0.2), box(0.1, 0.2, 0.4, 0.3), box(0.5, 0.5, 0.9, 0.9), box(0.92, 0.02, 0.98, 0.06)].flat());
  const page = { imageCoordinates: list, getViewport: () => ({ width: 1000, height: 800 }) };
  const c = canvasOf(500, 400, (x, y) => (x >= 50 && x < 200 && y >= 40 && y < 120 ? [90, 120, (x * 7) % 200] : x >= 250 && x < 450 && y >= 200 && y < 360 ? (x % 10 ? [255, 255, 255] : [0, 0, 0]) : x > 460 && y < 24 ? [200, 0, 0] : [255, 255, 255]));
  const got = photosOn(page, c); assert.equal(got.length, 1, JSON.stringify(got)); const { x, y, w, h } = got[0];
  assert.ok(Math.abs(x - 100) < 3 && Math.abs(y - 80) < 3 && Math.abs(w - 300) < 5 && Math.abs(h - 160) < 5, JSON.stringify(got));
  assert.deepEqual(photosOn({ getViewport: page.getViewport }, c), [], 'a page without pictures');
});

const sheetWith = (draw, coords) => { const c = canvasOf(500, 400, draw); return [{ imageCoordinates: Float32Array.from(coords), getViewport: () => ({ width: 1000, height: 800 }) }, c]; };

await test('what is a photo is judged by what is in it', async () => {
  const wrong = [];
  for (const [name, [keep, at]] of Object.entries(PICTURES)) {
    const [page, c] = sheetWith((x, y) => (x >= 100 && x < 360 && y >= 80 && y < 280 ? at((x - 100) / 260, (y - 80) / 200, x - 100, y - 80) : [255, 255, 255]), [0.2, 0.7, 0.2, 0.2, 0.72, 0.7]), got = photosOn(page, c);
    if (!!got.length !== keep) { wrong.push(`${name}: ${got.length ? 'kept' : 'turned dark'}`); continue; }
    if (!keep) continue;
    const before = [230, 200], was = c.dot(...before); await darken(c, { keep: got.map(p => placed(p, 0.5)) }); if (String(c.dot(...before)) !== String(was)) wrong.push(`${name}: its middle is another colour`);
    if (/frame|slanted/.test(name)) for (const [x, y] of [[103, 83], [356, 276]]) if (String(c.dot(x, y)) !== String(rgb(GROUND))) wrong.push(`${name}: white is left at ${x}, ${y}: ${c.dot(x, y)}`);
  }
  assert.deepEqual(wrong, []);
});

await test('pictures on one another and beside one another are judged one by one', () => {
  const [, plan] = PICTURES['a scan'], corners = (x0, y0, x1, y1) => [x0, y1, x0, y0, x1, y1], put = (x, y, [x0, y0, x1, y1], at) => at((x - x0) / (x1 - x0), (y - y0) / (y1 - y0), x - x0, y - y0), on = (x, y, b) => x >= b[0] && x < b[2] && y >= b[1] && y < b[3];
  // A photo on a plan as large as the sheet, each a picture of its own.
  const A = [300, 40, 460, 160], [page, c] = sheetWith((x, y) => (on(x, y, A) ? put(x, y, A, site) : plan(x / 500, y / 400, x, y)), [...corners(0, 0, 1, 1), ...corners(0.6, 0.1, 0.92, 0.4)]), got = photosOn(page, c);
  assert.equal(got.length, 1, JSON.stringify(got)); assert.ok(Math.abs(got[0].x - 600) < 3 && Math.abs(got[0].w - 320) < 5, JSON.stringify(got));
  // Three that touch and do not make up a box: two photos, and a plan at the corner.
  const P = [50, 40, 200, 160], Q = [50, 160, 200, 280], S = [200, 160, 350, 280], [three, d] = sheetWith((x, y) => (on(x, y, P) ? put(x, y, P, site) : on(x, y, Q) ? put(x, y, Q, plan) : on(x, y, S) ? put(x, y, S, site) : [255, 255, 255]), [P, Q, S].flatMap(b => corners(b[0] / 500, b[1] / 400, b[2] / 500, b[3] / 400))), of = photosOn(three, d);
  assert.deepEqual(of.map(r => [Math.round(r.x / 100), Math.round(r.y / 80)]).sort(), [[1, 1], [4, 4]], JSON.stringify(of));
});

await test('a photo laid askew keeps its shape, and the lines beside it go dark', async () => {
  // Turned by 20 degrees about its middle, 250 x 160 dots: the corners in turn, three of them noted.
  const a = 20 * Math.PI / 180, cx = 250, cy = 200, put = (u, v) => [cx + u * Math.cos(a) - v * Math.sin(a), cy + u * Math.sin(a) + v * Math.cos(a)], [p, q, r] = [put(-125, 80), put(-125, -80), put(125, 80)];
  const inside = (x, y) => { const u = (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a), v = -(x - cx) * Math.sin(a) + (y - cy) * Math.cos(a); return Math.abs(u) < 125 && Math.abs(v) < 80 ? [(u + 125) / 250, (v + 80) / 160] : null; };
  const [page, c] = sheetWith((x, y) => { const at = inside(x + 0.5, y + 0.5); return at ? site(...at, x, y) : x % 12 === 0 ? [0, 0, 0] : [255, 255, 255]; }, [p, q, r].flatMap(([x, y]) => [x / 500, y / 400])), got = photosOn(page, c);
  assert.equal(got.length, 1); assert.ok(got[0].pts && got[0].pts.length === 4, 'with its corners');
  const mid = c.dot(250, 200), edge = c.dot(...put(-110, 0).map(Math.round)); await darken(c, { keep: got.map(k => placed(k, 0.5)) });
  assert.deepEqual(c.dot(250, 200), mid); assert.deepEqual(c.dot(...put(-110, 0).map(Math.round)), edge); let bright = 0;
  for (let y = 0; y < 400; y++) for (let x = 0; x < 500; x++) if (!inside(x + 0.5, y + 0.5) && x % 12 && Math.min(...c.dot(x, y)) > 240) bright++;
  assert.ok(bright < 60, `${bright} dots beside it are still white`); assert.deepEqual(c.dot(108, 90), [255, 255, 255], 'a line in the corner of its box is light now');
});

await test('What changed: the two colours for every kind of eye, on white and on dark', () => {
  // How they look to somebody without red, without green, without blue (Machado, Oliveira and Fernandes, 2009).
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, enc = v => Math.round(255 * (v <= 0.0031308 ? Math.max(0, v) * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
  const EYES = { everybody: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'no red': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], 'no green': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], 'no blue': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]] };
  const as = (c, m) => { const l = c.map(lin); return m.map(r => enc(r[0] * l[0] + r[1] * l[1] + r[2] * l[2])); }, here = rgb(CHANGED.here), there = rgb(CHANGED.there), same = [128, 128, 128];
  for (const [on, ground, by] of [['white', '#ffffff', c => c], ['dark', GROUND, c => look(c)]]) {
    for (const c of [here, there]) { assert.ok(contrast(hex(by(c)), ground) >= 4, `${hex(c)} on ${on}: ${contrast(hex(by(c)), ground)}`); assert.ok(contrast(hex(by(mix(PAPER, c, 0.5))), ground) >= (on === 'dark' ? 3 : 2), `half a dot of ${hex(c)} on ${on}`); }
    for (const [who, m] of Object.entries(EYES)) for (const part of [1, 0.5]) { const [h, t, s] = [here, there, same].map(c => as(by(mix(PAPER, c, part)), m)); assert.ok(apart(h, t) > 0.24 * (part < 1 ? 0.58 : 1), `${who}, on ${on}: ${apart(h, t)}`); assert.ok(Math.min(apart(h, s), apart(t, s)) > 0.11 * (part < 1 ? 0.7 : 1), `${who}, on ${on}, from what is the same: ${apart(h, s)}, ${apart(t, s)}`); }
  }
});

await test('a markup on the dark sheet', () => {
  const P = (d, o) => ({ t: 'path', d, stroke: null, fill: null, w: 1, opacity: 1, blend: null, ...o }), box = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']], T = (color, x, y) => ({ t: 'text', lines: [{ s: 'Ab', x, y }], size: 10, color, opacity: 1 });
  const [red, black] = dressed({ items: [P(box(0, 0, 9, 9), { stroke: '#dc2626' }), P(box(0, 0, 9, 9), { stroke: '#000000' })] }); assert.equal(red.stroke, '#dc2626'); assert.equal(black.stroke, '#ffffff');
  const note = dressed({ items: [P(box(0, 0, 90, 40), { fill: '#fde047' }), P(box(0, 0, 90, 40), { stroke: '#111111' }), T('#111111', 5, 20)] }); assert.deepEqual([note[0].fill, note[1].stroke, note[2].color], ['#fde047', '#111111', '#111111'], 'a yellow note with black words');
  const cover = dressed({ items: [P(box(0, 0, 90, 40), { fill: '#ffffff', stroke: '#ffffff' }), T('#111111', 5, 20)] }); assert.equal(cover[0].fill, GROUND); assert.equal(cover[0].stroke, GROUND); assert.ok(contrast(cover[1].color, GROUND) > 13, 'words on a white cover');
  const pin = dressed({ items: [P(box(0, 0, 30, 30), { fill: '#dc2626', stroke: '#ffffff' }), T('#ffffff', 5, 20)] }); assert.deepEqual([pin[0].fill, pin[1].color], ['#dc2626', '#ffffff'], 'the number in a pin');
  const pale = dressed({ items: [P(box(0, 0, 90, 40), { fill: '#fde047', opacity: 0.25 }), T('#111111', 5, 20)] }); assert.ok(contrast(pale[1].color, GROUND) > 10, 'a thin wash of colour is no ground');
  const symbol = dressed({ items: [P(box(0, 0, 4, 4), { fill: '#000000' }), P([['M', 0, 0], ['L', 50, 50]], { stroke: '#000000' })] }); assert.deepEqual([symbol[0].fill, symbol[1].stroke], ['#ffffff', '#ffffff'], 'a black dot is no ground for the line beside it');
  const hl = dressed({ items: [P([['M', 0, 0], ['L', 50, 0]], { stroke: '#facc15', opacity: 0.45, blend: 'multiply' })] }); assert.equal(hl[0].blend, 'screen'); assert.equal(hl[0].stroke, '#facc15');
  const src = P(box(0, 0, 9, 9), { stroke: '#000000' }); dressed({ items: [src] }); assert.equal(src.stroke, '#000000', 'the markup itself is not touched');
});
console.log(`${n} checks, all good`);
