// Invented plans of any number, for measuring how well one drawing is lined up on another. For Node and for the browser alike.
//
//   plan(seed, { kind, w, h })           a building in metres: 'double' walls, 'single' lines, or a regular 'grid'
//   sheet(L, b, { as, m, size, ... })    it on a sheet of paper, A1 at 1:100, as a PDF: `as` the electrical drawing, the architect's, or bare walls
//   scan(L, pdfjs, bytes)                the same sheet as a scanner would give it: a picture, no lines (browser only)
//   CASES                                how the architect's sheet lies on its own paper, m = from the electrical sheet to it: `back(m)` is where it belongs
//   corners(b), segments(b, m)           corners of the building on the electrical sheet, and its lines as numbers
export const MM = 72 / 25.4, METRE = MM * 10, A1 = [2384, 1684];
const at = (x, y) => [190 + x * METRE, 170 + y * METRE];                     // metres to points of the electrical sheet, y down
export const go = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const back = m => { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
/** How far the corners of a sheet are from where they belong, in millimetres on the paper. `m`: where it lies, `t`: where it belongs. */
export const out = (m, t, [w, h]) => Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => { const a = go(m, x, y), b = go(t, x, y); return Math.hypot(a[0] - b[0], a[1] - b[1]); })) / MM;
export const dice = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const turned = (deg, s, dx, dy, cx = 1100, cy = 800) => { const a = deg * Math.PI / 180, c = Math.cos(a) * s, q = Math.sin(a) * s; return [c, q, -q, c, cx - c * cx + q * cy + dx, cy - q * cx - c * cy + dy]; };

export const CASES = {
  same: { m: [1, 0, 0, 1, 37.31, -21.87], size: A1 },                        // moved on its sheet
  shrunk: { m: [0.97, 0, 0, 0.97, 41.2, 18.6], size: A1 },                   // printed to fit
  askew: { m: turned(1.5, 1, 6, -4), size: A1 },                             // not straight on the glass
  turned: { m: [0, 1, -1, 0, A1[1] + 3.7, -8.4], size: [A1[1], A1[0]] },     // on its side
};

export function plan(seed, { kind = 'double', w = 52, h = 36, part = 0.22 } = {}) {
  const r = dice(seed), xs = [0], ys = [0], pick = l => l[Math.floor(r() * l.length)], bay = pick([2.7, 3, 3.6, 4.2, 5.4, 6, 8.1]), thick = kind === 'single' ? 0 : pick([0.09, 0.1, 0.11, 0.15, 0.2]);
  while (xs.at(-1) < w - 4) xs.push(xs.at(-1) + (kind === 'grid' ? bay : Math.round((2.6 + r() * 4) * 100) / 100));
  while (ys.at(-1) < h - 4) ys.push(ys.at(-1) + (kind === 'grid' ? bay : Math.round((2.4 + r() * 4) * 100) / 100));
  const walls = [], rooms = [], X = xs.length - 1, Y = ys.length - 1, outer = thick && 0.2;
  for (let i = 0; i <= X; i++) for (let j = 0; j < Y; j++) if (!(i % X) || r() > part) walls.push([xs[i], ys[j], xs[i], ys[j + 1], i % X ? thick : outer]);
  for (let j = 0; j <= Y; j++) for (let i = 0; i < X; i++) if (!(j % Y) || r() > part) walls.push([xs[i], ys[j], xs[i + 1], ys[j], j % Y ? thick : outer]);
  for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) rooms.push([`${pick(['OFFICE', 'STORE', 'MEETING', 'PLANT', 'LOBBY', 'COMMS', 'KITCHEN', 'LAB'])} ${j}.${String(i).padStart(2, '0')}`, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2]);
  return { xs, ys, walls, rooms, outer, seed };
}
/** The next issue of it: every fifth wall is elsewhere. */
export const revised = b => { const r = dice(b.seed + 99); return { ...b, walls: b.walls.map(w => { if (r() > 0.2) return w; const d = w[0] === w[2] ? [0.8, 0] : [0, 0.8]; return [w[0] + d[0], w[1] + d[1], w[2] + d[0], w[3] + d[1], w[4]]; }) }; };
/** The outer corners: top left, bottom right, top right, bottom left. */
export const corners = b => { const o = b.outer / 2, [x0, y0, x1, y1] = [-o, -o, b.xs.at(-1) + o, b.ys.at(-1) + o]; return [at(x0, y0), at(x1, y1), at(x1, y0), at(x0, y1)]; };

/** The two sides of each wall, meeting at the corners of the building, in metres. */
function sides({ walls }) {
  const l = [];
  for (const [x0, y0, x1, y1, t] of walls) {
    const e = t / 2;
    if (!t) l.push([x0, y0, x1, y1]);
    else if (x0 === x1) l.push([x0 - e, y0 - e, x0 - e, y1 + e], [x0 + e, y0 + e, x0 + e, y1 - e]);
    else l.push([x0 - e, y0 - e, x1 + e, y0 - e], [x0 + e, y0 + e, x1 - e, y0 + e]);
  }
  return l;
}
export const segments = (b, m = [1, 0, 0, 1, 0, 0]) => Float64Array.from(sides(b).flatMap(([x0, y0, x1, y1]) => [...go(m, ...at(x0, y0)), ...go(m, ...at(x1, y1))]));

/**
 * `as`: 'elec' with fittings and wiring over grey walls, 'arch' with doors, furniture, a hatch and grid lines, 'bare' the walls alone, without a word.
 * `m` takes points of the electrical sheet to this one. `again` draws it that many times over, each time a hair beside: a dense drawing.
 */
export async function sheet(L, b, { as = 'elec', m = [1, 0, 0, 1, 0, 0], size = A1, frame = as !== 'bare', name = '', again = 0 } = {}) {
  const pdf = await L.PDFDocument.create(), page = pdf.addPage(size), font = await pdf.embedFont(L.StandardFonts.Helvetica), H = size[1], s = Math.hypot(m[0], m[1]), r = dice(7), say = [];
  const p = (x, y) => { const [u, v] = go(m, ...at(x, y)); return `${u.toFixed(3)} ${(H - v).toFixed(3)}`; }, path = (...q) => { for (let i = 0; i < q.length; i += 2) say.push(p(q[i], q[i + 1]), i ? 'l' : 'm'); };
  const pen = (w, colour = [0, 0, 0], dash = '[] 0') => say.push(`${(w * s).toFixed(3)} w ${colour.join(' ')} RG ${dash} d`), done = () => say.push('S');
  const { rooms, xs, ys } = b;
  pen(as === 'bare' ? 1 : 0.5, as === 'elec' ? [0.55, 0.55, 0.55] : [0, 0, 0]); for (const q of sides(b)) path(...q); done();
  if (as !== 'bare') {
    pen(0.25); for (const [, x, y] of rooms) { const q = []; for (let i = 0; i <= 8; i++) q.push(x - 1 + 0.9 * Math.sin(i * Math.PI / 16), y - 1 + 0.9 * Math.cos(i * Math.PI / 16)); path(...q); path(x - 1, y - 1, x - 1, y - 0.1); } done();
  }
  if (as === 'arch') {
    pen(0.18, [0.3, 0.3, 0.3]); for (const [, x, y] of rooms) for (let i = 0; i < 3; i++) { const u = x + r() * 1.6 - 0.8, v = y + r() * 1.2 - 0.6; path(u, v, u + 0.7, v, u + 0.7, v + 0.45, u, v + 0.45, u, v); } done();
    pen(0.1, [0.6, 0.6, 0.6]); for (let i = 0; i < 26; i++) path(xs[1] + i * 0.1, ys[1], xs[1] + i * 0.1, ys[2]); done();
    pen(0.18, [0, 0.4, 0.7], '[12 3 2 3] 0'); for (let i = 0; i < xs.length; i += 2) path(xs[i] + 0.33, -2.5, xs[i] + 0.33, ys.at(-1) + 2); done();
  }
  if (as === 'elec') {
    pen(0.7); for (const [, x, y] of rooms) for (const e of [-0.6, 0.6]) { const q = []; for (let i = 0; i <= 16; i++) q.push(x + e + 0.12 * Math.cos(i * Math.PI / 8), y + 0.7 + 0.12 * Math.sin(i * Math.PI / 8)); path(...q); } done();
    pen(0.5, [0.8, 0, 0], '[6 4] 0'); for (let i = 1; i < rooms.length; i++) if (Math.abs(rooms[i][1] - rooms[i - 1][1]) < 8) path(rooms[i - 1][1], rooms[i - 1][2] + 0.7, rooms[i][1], rooms[i][2] + 0.7); done();
  }
  for (let k = 0; k < again; k++) { pen(0.05, [0.8, 0.8, 0.8]); for (const [, x, y] of rooms) for (let i = 0; i < 12; i++) { const u = x + r() * 2 - 1, v = y + r() * 2 - 1; path(u, v, u + 0.2, v + 0.03 * i, u + 0.1, v + 0.2, u, v); } done(); }
  const ops = pdf.context.stream(`q\n${say.join(' ')}\nQ`); page.node.addContentStream(pdf.context.register(ops));
  if (as !== 'bare') for (const [t, x, y] of rooms) { const [u, v] = go(m, ...at(x - 0.8, y)); page.drawText(t, { x: u, y: H - v, size: 6 * s, font, rotate: L.degrees(-Math.atan2(m[1], m[0]) * 180 / Math.PI) }); }
  if (frame) {
    // The frame and the title block of an office: the same on every sheet of it.
    const [w, h] = size, line = (x0, y0, x1, y1) => page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 1.2 });
    page.drawRectangle({ x: 30, y: 30, width: w - 60, height: h - 60, borderWidth: 1.2, borderColor: L.rgb(0, 0, 0) }); line(w - 360, 30, w - 360, h - 30);
    for (let i = 1; i < 10; i++) line(w - 360, 30 + 40 * i, w - 30, 30 + 40 * i);
    page.drawText(name || (as === 'elec' ? 'E-201' : 'A-101'), { x: w - 350, y: 42, size: 20, font });
  }
  return pdf.save();
}

export async function scan(L, pdfjs, bytes, dpi = 150) {
  const task = pdfjs.getDocument({ data: bytes.slice() }), page = await (await task.promise).getPage(1), k = dpi / 72, vp = page.getViewport({ scale: k }), c = document.createElement('canvas');
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  await page.render({ canvas: c, viewport: vp, background: '#fff' }).promise;
  const jpg = await new Promise(done => c.toBlob(async b => done(new Uint8Array(await b.arrayBuffer())), 'image/jpeg', 0.8)), pdf = await L.PDFDocument.create(), w = vp.width / k, h = vp.height / k;
  c.width = c.height = 0; await task.destroy();
  pdf.addPage([w, h]).drawImage(await pdf.embedJpg(jpg), { x: 0, y: 0, width: w, height: h });
  return pdf.save();
}
