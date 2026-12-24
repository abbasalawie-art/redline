// Pictures as they lie on sheets, all invented, for the tests of the dark drawing: photos, which stay as they are, and scans, logos and plans,
// which go dark. Each is a function of the place in it: u, v from 0 to 1 and x, y in dots of a picture of 260 x 200. Noise as a camera and a
// scanner have it.
const noise = (x, y, much) => (((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1 - 0.5) * 2 * much, line = (v, every, wide) => v % every < wide;
export const site = (u, v, x, y) => { const sky = v < 0.35, wall = u > 0.3 && u < 0.7 && v > 0.2, hole = wall && line(u * 20, 4, 1.5) && line(v * 20, 5, 2), k = noise(x, y, 9); return (hole ? [48, 52, 58] : wall ? [176 - 60 * v, 150 - 50 * u, 128 - 40 * v] : sky ? [170 + 40 * u, 196 + 30 * v, 226] : [120 + 50 * Math.sin(u * 9), 104 + 40 * Math.sin(v * 13 + u * 4), 78 + 20 * v]).map(c => Math.max(0, Math.min(255, Math.round(c + k)))); };
const greyOf = c => { const g = Math.round(c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11); return [g, g, g]; };
const scan = (paper, ink = [40, 40, 44]) => (u, v, x, y) => (x % 23 === 0 || y % 19 === 0 || (x + y) % 57 === 0 || (x > 180 && y > 150 && (x % 3 === 0)) ? ink : paper).map(c => Math.max(0, Math.min(255, Math.round(c + noise(x, y, 6)))));
/** [does it stay as it is, its colour at a place] */
export const PICTURES = {
  'a photo in colour': [true, site], 'a grey photo': [true, (...a) => greyOf(site(...a))],
  'a photo with a white frame': [true, (u, v, x, y) => (x < 14 || x >= 246 || y < 14 || y >= 186 ? [255, 255, 255] : site(u, v, x, y))],
  'a grey photo with a white frame': [true, (u, v, x, y) => (x < 14 || x >= 246 || y < 14 || y >= 186 ? [255, 255, 255] : greyOf(site(u, v, x, y)))],
  'a photo with a white sky': [true, (u, v, x, y) => (v < 0.35 && !(u > 0.3 && u < 0.7 && v > 0.2) ? [255, 255, 255] : site(u, v, x, y))],
  'a photo with slanted corners': [true, (u, v, x, y) => (Math.abs(x - 130) / 130 + Math.abs(y - 100) / 100 > 1.45 ? [255, 255, 255] : site(u, v, x, y))],
  'a photo of a dark plant room': [true, (...a) => site(...a).map(c => Math.round(c * 0.3))],
  // A lamp or a pump out of a catalogue: a round thing with light on it, its cord right across, and else only the wall behind it.
  'a thing before a white wall': [true, (u, v, x, y) => { const s = (u - 0.5) / 0.14, k = noise(x, y, 5); return Math.abs(y - 6 - x * 0.7) < 1.2 && Math.abs(s) >= 1 ? [60, 58, 56] : Math.abs(s) < 1 && v > 0.12 && v < 0.9 ? [150, 120, 96].map((c, i) => Math.max(0, Math.min(255, Math.round(c * (0.35 + 0.9 * Math.sqrt(1 - s * s)) * (1.1 - 0.4 * v) + 24 * Math.sin(v * 17 + i) + k)))) : [255, 255, 255]; }],
  'a scan': [false, scan([255, 255, 255])], 'a scan of grey paper': [false, scan([206, 205, 202])], 'a scan of yellowed paper': [false, scan([238, 226, 198])],
  'a scan with a coloured stamp': [false, (u, v, x, y) => (x > 150 && x < 230 && y > 30 && y < 80 && (x < 154 || x > 226 || y < 34 || y > 76 || (y % 14 < 6 && x % 9 < 5)) ? [214, 48, 60] : scan([250, 249, 246])(u, v, x, y))],
  'a scan with a filled stamp': [false, (u, v, x, y) => (x > 150 && x < 230 && y > 30 && y < 80 ? [70, 110, 200] : scan([250, 249, 246])(u, v, x, y))],
  'a logo': [false, (u, v) => (Math.hypot(u - 0.3, (v - 0.5) * 0.77) < 0.24 ? [210, 32, 44] : u > 0.55 && u < 0.92 && v > 0.3 && v < 0.7 ? [16, 74, 150] : [255, 255, 255])],
  'a logo on a colour': [false, (u, v) => (Math.hypot(u - 0.3, (v - 0.5) * 0.77) < 0.24 ? [255, 214, 0] : [226, 60, 40])],
  'a plan with coloured rooms': [false, (u, v, x, y) => (x % 52 < 2 || y % 40 < 2 ? [30, 30, 30] : [[255, 224, 178], [200, 230, 201], [187, 222, 251], [248, 187, 208], [255, 249, 196], [209, 196, 233], [178, 235, 242]][(Math.floor(x / 52) * 3 + Math.floor(y / 40)) % 7])],
  'a plan that is dark already': [true, (u, v, x, y) => (x % 23 === 0 || y % 19 === 0 ? [225, 232, 240] : [22, 40, 84])],
};
