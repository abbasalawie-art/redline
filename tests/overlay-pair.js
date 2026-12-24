// Invented drawings that belong over each other, for the tests of the overlay. For Node and for the browser alike.
//   arch(L)                       architect, 2 sheets: ground floor and level 1, A3 at 1:200, stored turned (/Rotate 90), colours of every kind
//   arch(L, { changed: true, move: [22, -14] })   the next issue: the ground floor moved on its sheet, two walls more
//   elec(L)                       electrical, 3 sheets of A1 at 1:100: cover, ground floor lighting, level 1 lighting
//   other(L)                      a sheet of something else altogether: nothing to line up by
//   office(L, { job })            two jobs of one office: frame, stamp and notes to the letter the same, the plans have nothing to do with each other
//   halves(L, { half })           one floor on two sheets, left and right: small sheets in the middle of a long page, all the same around the plan
//   few(L)                        names of rooms and no lines to speak of: the words agree, nothing confirms them
// Over sheet 2 of elec the ground floor of arch lies at s = 2, dx = -150, dy = 10; that of the next issue at dx = -194, dy = -18.
const PT = ratio => 72 / 25.4 * 1000 / ratio;             // points for a metre
const VP = (L, page, box, mpp) => {                        // the scale of a sheet, as Revu and CAD programs store it
  const c = page.doc.context, N = L.PDFName.of, unit = { Type: 'NumberFormat', U: L.PDFHexString.fromText('mm'), C: mpp * 1000, D: 1 };
  page.node.set(N('VP'), c.obj([{ Type: 'Viewport', BBox: box, Measure: { Type: 'Measure', Subtype: 'RL', X: [unit], D: [{ ...unit, C: 1 }], A: [{ ...unit, C: 1 }] } }]));
};
/** The building in metres: walls as lines, rooms with names. */
function building(level, changed = false) {
  const walls = [], rooms = [], cols = [0, 6, 13, 19, 27, 33, 42, 50], rows = [0, 7, 11, 19, 26, 34];
  cols.forEach(x => walls.push([x, 0, x, 34])); rows.forEach(y => walls.push([0, y, 50, y]));
  walls.push([14, 7, 14, 11], [30, 0, 30, 7], [0, 14, 6, 14]);
  if (level) walls.push([22, 19, 22, 26]);
  if (changed) walls.push([8.5, 19, 8.5, 26], [36, 26, 42, 30]);
  const kinds = ['OFFICE', 'STORE', 'MEETING', 'PLANT', 'WC', 'LOBBY', 'COMMS', 'KITCHEN'];
  for (let i = 0; i < cols.length - 1; i++) for (let j = 0; j < rows.length - 1; j++) rooms.push([`${kinds[(i * 3 + j) % 8]} ${level}.${i}${j}`, (cols[i] + cols[i + 1]) / 2, (rows[j] + rows[j + 1]) / 2]);
  return { walls, rooms };
}
/** A small picture in colour, blue to orange, as a PNG that is not packed. */
function logo() {
  const w = 40, h = 24, raw = [];
  for (let y = 0; y < h; y++) { raw.push(0); for (let x = 0; x < w; x++) raw.push(Math.round(255 * x / w), 100 + 60 * (y % 6 < 3), Math.round(255 * (1 - x / w))); }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = ~0; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; }, four = v => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const chunk = (t, d) => { const b = [...t].map(c => c.charCodeAt(0)).concat(d); return [...four(d.length), ...b, ...four(crc(b))]; };
  let a = 1, s = 0; for (const v of raw) { a = (a + v) % 65521; s = (s + a) % 65521; }
  const n = raw.length, zipped = [0x78, 1, 1, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255, ...raw, ...four(((s << 16) | a) >>> 0)];
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...chunk('IHDR', [...four(w), ...four(h), 8, 2, 0, 0, 0]), ...chunk('IDAT', zipped), ...chunk('IEND', [])]);
}

export async function arch(L, { move = [0, 0], changed = false, scales = false, note = null } = {}) {
  const { PDFDocument, StandardFonts, rgb, cmyk, grayscale, degrees } = L, pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica);
  const png = await pdf.embedPng(logo()), W = 842, H = 1191;        // stored upright, shown turned
  for (const level of [0, 1]) {
    const p = pdf.addPage([W, H]); p.setRotation(degrees(90));
    const b = building(level, changed && !level), k = PT(200), ox = 180 + (level ? 0 : move[0]), oy = 170 + (level ? 0 : move[1]);
    // Shown (x right, y up on a 1191 x 842 sheet) as it is stored: it is turned clockwise by 90 on the way to the screen.
    const at = (x, y) => ({ x: W - y, y: x }), pl = (x, y) => at(ox + x * k, oy + y * k), turn = degrees(90);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });                       // a white ground, as many CAD programs draw
    for (let i = 0; i < 60; i++) p.drawLine({ start: pl(0, i * 0.12), end: pl(6, i * 0.12), thickness: 0.2, color: grayscale(0.7) });      // a hatch
    p.drawRectangle({ ...pl(33, 18.9), x: pl(33, 18.9).x - 7.8 * k, width: 7.8 * k, height: 9 * k, color: rgb(1, 0.97, 0.8) });           // a pale room
    for (const [x0, y0, x1, y1] of b.walls) p.drawLine({ start: pl(x0, y0), end: pl(x1, y1), thickness: 1.4, color: rgb(0, 0, 0) });
    for (const [i, [t, x, y]] of b.rooms.entries()) {
      const c = pl(x, y); p.drawRectangle({ x: c.x - 5, y: c.y - 22, width: 9, height: 44, color: rgb(1, 1, 1) });                         // a mask behind the name
      p.drawText(t, { x: c.x + 2, y: c.y - f.widthOfTextAtSize(t, 5.5) / 2, size: 5.5, font: f, rotate: turn, color: [rgb(0, 0, 0), rgb(0, 0.6, 0.8), cmyk(0, 0.1, 1, 0), rgb(0.8, 0, 0)][i % 4] });
    }
    for (let i = 0; i < 6; i++) p.drawCircle({ ...pl(3 + i * 8, 9), size: 6, borderWidth: 0.8, borderColor: rgb(0, 0.5, 0.1) });
    p.drawImage(png, { x: at(1040, 60).x - 50, y: at(1040, 60).y, width: 50, height: 90 });
    const t = (x, y, s, z) => p.drawText(s, { ...at(x, y), size: z, font: f, rotate: turn });
    t(900, 120, 'EXAMPLE ARCHITECTS', 9); t(900, 100, `LEVEL ${level} PLAN`, 9); t(900, 80, '1:200 @ A3', 8); t(900, 50, `A10${level}`, 16); t(900, 36, changed ? 'REVISION B' : 'REVISION A', 7);
    p.drawRectangle({ x: 15, y: 15, width: W - 30, height: H - 30, borderWidth: 1, borderColor: rgb(0, 0, 0) });
    if (scales) VP(L, p, [0, 0, W, H], 1 / PT(200));
    if (note && !level) t(300, 500, note, 30);
  }
  return pdf.save();
}
export async function elec(L, { scales = false } = {}) {
  const { PDFDocument, StandardFonts, rgb, grayscale } = L, pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), W = 2384, H = 1684, k = PT(100);
  const cover = pdf.addPage([W, H]); cover.drawText('EXAMPLE APARTMENTS', { x: 300, y: 1000, size: 60, font: f }); cover.drawText('E000 COVER SHEET', { x: 300, y: 900, size: 30, font: f });
  for (const level of [0, 1]) {
    const p = pdf.addPage([W, H]), b = building(level), ox = 210, oy = 330, on = (x, y) => ({ x: ox + x * k, y: oy + y * k });
    for (const [x0, y0, x1, y1] of b.walls) p.drawLine({ start: on(x0, y0), end: on(x1, y1), thickness: 1, color: grayscale(0.55) });
    for (const [t, x, y] of b.rooms) p.drawText(t, { ...on(x, y), x: on(x, y).x - f.widthOfTextAtSize(t, 11) / 2, size: 11, font: f, color: grayscale(0.4) });
    for (let i = 0; i < 90; i++) { const c = on(1.5 + (i % 15) * 3.3, 2 + Math.floor(i / 15) * 6); p.drawCircle({ ...c, size: 9, borderWidth: 1.6, borderColor: rgb(0.05, 0.05, 0.05) }); if (i % 15 < 14) p.drawLine({ start: { x: c.x + 9, y: c.y }, end: { x: c.x + 3.3 * k - 9, y: c.y }, thickness: 1.2, dashArray: [8, 5], color: rgb(0.8, 0, 0) }); }
    const t = (x, y, s, z) => p.drawText(s, { x, y, size: z, font: f });
    t(1950, 220, 'EXAMPLE ELECTRICAL', 18); t(1950, 185, `LEVEL ${level} LIGHTING`, 16); t(1950, 150, '1:100 @ A1', 13); t(1950, 90, `E10${level + 1}`, 30);
    p.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderWidth: 2, borderColor: rgb(0, 0, 0) });
    if (scales) VP(L, p, [0, 0, W, H], 1 / PT(100));
  }
  return pdf.save();
}
export async function other(L) {
  const { PDFDocument, StandardFonts, rgb } = L, pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), p = pdf.addPage([842, 1191]);
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) { let x = 80 + rnd() * 600, y = 120 + rnd() * 950; for (let j = 0; j < 14; j++) { const a = x + rnd() * 90 - 45, b = y + rnd() * 90 - 45; p.drawLine({ start: { x, y }, end: { x: a, y: b }, thickness: 1.2, color: rgb(0, 0, 0) }); x = a; y = b; } }
  ['SURVEY', 'CONTOURS', 'BENCH MARK', 'TREE', 'KERB', 'DATUM'].forEach((t, i) => p.drawText(t, { x: 100 + rnd() * 500, y: 150 + i * 150, size: 14, font: f }));
  return pdf.save();
}
export async function office(L, { job = 1 } = {}) {
  const { PDFDocument, StandardFonts, rgb } = L, pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), W = 2384, H = 1684, p = pdf.addPage([W, H]), ink = rgb(0, 0, 0);
  const box = (x, y, width, height, borderWidth = 1.5) => p.drawRectangle({ x, y, width, height, borderWidth, borderColor: ink }), t = (x, y, s, size) => p.drawText(s, { x, y, size, font: f });
  box(30, 30, W - 60, H - 60, 3); box(1980, 30, 374, H - 60, 3); for (let i = 1; i < 9; i++) box(1980, 30 + i * 60, 374, 60); box(40, 1480, 420, 170); for (let i = 0; i < 5; i++) box(40, 1480 + i * 34, 420, 34);
  const say = 'ALL WORK TO COMPLY WITH THE WIRING RULES AND WITH THE BUILDING CODE CONFIRM EVERY MOUNTING HEIGHT ON SITE BEFORE ORDERING SEAL ALL PENETRATIONS AND LABEL EACH CIRCUIT AT BOTH ENDS'.split(' ');
  for (let i = 0; i < 40; i++) t(2000, 1560 - i * 22, `${i + 1} ${[0, 1, 2, 3].map(j => say[(i * 5 + j * 7) % say.length]).join(' ')}`, 10);
  t(60, 1615, 'CONSTRUCTION ISSUE', 22); t(2000, 300, 'EXAMPLE OFFICE PTY LTD', 20); t(2000, 120, `JOB ${job}`, 26);
  let seed = 40 + job * 911; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, x0 = 200 + rnd() * 200, y0 = 200 + rnd() * 150;
  const cols = [0], rows = [0]; while (cols.at(-1) < 1250) cols.push(cols.at(-1) + 90 + rnd() * 170); while (rows.at(-1) < 880) rows.push(rows.at(-1) + 80 + rnd() * 150);
  for (const x of cols) p.drawLine({ start: { x: x0 + x, y: y0 }, end: { x: x0 + x, y: y0 + rows.at(-1) }, thickness: 3, color: ink }); for (const y of rows) p.drawLine({ start: { x: x0, y: y0 + y }, end: { x: x0 + cols.at(-1), y: y0 + y }, thickness: 3, color: ink });
  return pdf.save();
}
/**
 * A long floor cut in two, `half` 0 or 1. Each half is an A0 sheet in the middle of a page twice as long, as some offices plot them. Frame, title block, legend and
 * notes are the same to the letter, and so are the rows of the grid, which go through the whole house. The plan itself is another one: metre 45 of the
 * floor is where the second begins, so there its left edge lies 1620 points further right.
 */
export async function halves(L, { half = 0 } = {}) {
  const { PDFDocument, StandardFonts, rgb, grayscale } = L, pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), p = pdf.addPage([7152, 3370]), ink = rgb(0, 0, 0);
  const X = 1892, Y = 490, box = (x, y, width, height, borderWidth = 1.5) => p.drawRectangle({ x: X + x, y: Y + y, width, height, borderWidth, borderColor: ink }), t = (x, y, s, size) => p.drawText(s, { x: X + x, y: Y + y, size, font: f }), line = (x0, y0, x1, y1, thickness, color = ink) => p.drawLine({ start: { x: X + x0, y: Y + y0 }, end: { x: X + x1, y: Y + y1 }, thickness, color });
  box(24, 24, 3320, 2336, 3); line(24, 190, 3344, 190, 3); for (const x of [420, 640, 780, 1180, 1520, 2220, 2530, 2890]) line(x, 24, x, 190, 2); for (let i = 1; i < 6; i++) { line(24, 24 + i * 27, 420, 24 + i * 27, 1); line(2890, 24 + i * 27, 3344, 24 + i * 27, 1); }
  box(30, 2150, 490, 170); for (let i = 1; i < 6; i++) line(30, 2150 + i * 28, 520, 2150 + i * 28, 1); box(2940, 300, 320, 520);
  const say = 'ALL WORK TO COMPLY WITH THE CODE CONFIRM EVERY HEIGHT ON SITE BEFORE ORDERING SEAL ALL PENETRATIONS AND LABEL EACH DUCT AT BOTH ENDS'.split(' ');
  for (let i = 0; i < 18; i++) { t(3010, 790 - i * 27, [0, 1, 2, 3].map(j => say[(i * 5 + j * 7) % say.length]).join(' '), 9); line(2955, 793 - i * 27, 2995, 793 - i * 27, 4, grayscale(0.5)); }
  for (let i = 0; i < 14; i++) t(60, 1700 - i * 22, [0, 1, 2, 3, 4].map(j => say[(i * 3 + j * 11) % say.length]).join(' '), 9);
  t(2900, 150, 'EXAMPLE LONG HOUSE', 18); t(2900, 118, 'GROUND FLOOR', 14); t(2900, 60, `M20${5 + half}`, 26); t(40, 210, 'FOR APPROVAL', 20);
  let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, k = 36, x0 = half ? 700 : 900, from = half ? 45 : 0, rows = [0, 6, 13, 19, 24, 33, 40, 46, 54], P = (x, y) => [x0 + (x - from) * k, 280 + y * k];
  const part = (a, b, c, d, w, color) => { const [l, r] = [Math.max(a, from), Math.min(c, from + 55)]; if (a === c ? a >= from && a <= from + 55 : r > l) line(...P(a === c ? a : l, b), ...P(a === c ? a : r, d), w, color); };
  for (const y of rows) line(600, 280 + y * k, 2900, 280 + y * k, 0.7, grayscale(0.6));          // the grid
  for (let i = 0; i < rows.length - 1; i++) { let x = 0; while (x < 100) { const next = Math.min(100, x + 3 + rnd() * 9); part(next, rows[i], next, rows[i + 1], 3); const y = rows[i] + 1 + rnd() * (rows[i + 1] - rows[i] - 2); if (rnd() < 0.5) part(x, y, next, y, 2); if (rnd() < 0.6) part(x, rows[i], next, rows[i], 3); x = next; } }
  part(0, 0, 100, 0, 5); part(0, 54, 100, 54, 5); part(0, 0, 0, 54, 5); part(100, 0, 100, 54, 5);
  return pdf.save();
}
/** `over`: as it is laid over the other one, moved by 60, 25 on its sheet. */
export async function few(L, { over = false } = {}) {
  const { PDFDocument, StandardFonts, rgb } = L, pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), p = pdf.addPage([1191, 842]), at = over ? [60, 25] : [0, 0];
  for (const [i, [t, x, y]] of building(3).rooms.entries()) if (i % 2) p.drawText(t, { x: 150 + x * 13 + at[0], y: 160 + y * 13 + at[1], size: over ? 7 : 8, font: f, color: rgb(0, 0, 0) });
  // Curves all over the one, none on the other: a picture of the two says nothing.
  let seed = over ? 77 : 991; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) p.drawCircle({ x: 120 + rnd() * 900, y: 120 + rnd() * 600, size: 8 + rnd() * 30, borderWidth: 0.8, borderColor: rgb(0, 0, 0) });
  return pdf.save();
}
