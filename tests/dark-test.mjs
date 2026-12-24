// The dark drawing without the screen: the colours of the table, what can still be told apart, where photos are, and how a markup is
// drawn on the dark sheet. Usage: node tests/dark-test.mjs
import assert from 'node:assert/strict';
import { GROUND, table, darken, onDark, turned, contrast, photosOn, dressed } from '../app/js/dark.js';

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

await test('the eight colours of the design', () => {
  const want = { '#ffffff': [30, 34, 40], '#000000': [255, 255, 255], '#ff0000': [255, 71, 71], '#0000ff': [188, 188, 255], '#ffff00': [42, 42, 0], '#cccccc': [71, 73, 76], '#808080': [139, 139, 140], '#009900': [0, 158, 0] };
  for (const [c, to] of Object.entries(want)) look(rgb(c)).forEach((v, i) => assert.ok(Math.abs(v - to[i]) <= 4, `${c}: ${look(rgb(c))}, not ${to}`));
  assert.deepEqual(look([255, 255, 255]), rgb(GROUND), 'paper is the ground to the letter');
});

await test('what could be told apart still can', () => {
  let seed = 7, pairs = 0, least = 99, strong = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) % 256;
  while (pairs < 5000) {
    const a = [rnd(), rnd(), rnd()], b = [rnd(), rnd(), rnd()], c = contrast(hex(a), hex(b));
    if (c < 4.5) continue;
    pairs++;
    const d = contrast(hex(look(a)), hex(look(b)));
    least = Math.min(least, d); if (c >= 7) strong = Math.min(strong, d);
  }
  assert.ok(least >= 2.9, `4.5 and more: the least is ${least}`); assert.ok(strong >= 4.5, `7 and more: the least is ${strong}`);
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
