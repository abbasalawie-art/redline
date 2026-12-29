// A small made-up set of drawings, tests/test-set.pdf: eight A3 sheets with a frame, a title block down the right-hand side and
// a different amount of drawing on each, so that some corners are free on all of them and some are not.
import fs from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
const W = 1190.55, H = 841.89, ink = rgb(0.1, 0.1, 0.12), thin = rgb(0.45, 0.45, 0.5);
const names = ['COVER SHEET', 'SITE PLAN', 'GROUND FLOOR POWER', 'GROUND FLOOR LIGHTING', 'LEVEL 1 POWER', 'LEVEL 1 LIGHTING', 'SCHEMATIC', 'DETAILS'];
names.forEach((name, i) => {
  const p = doc.addPage([W, H]);
  const line = (x1, y1, x2, y2, w = 0.8, c = ink) => p.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: w, color: c });
  const box = (x, y, w, h, t = 0.8, c = ink) => p.drawRectangle({ x, y, width: w, height: h, borderWidth: t, borderColor: c });
  const text = (s, x, y, size = 8, f = font) => p.drawText(s, { x, y, size, font: f, color: ink });
  box(20, 20, W - 40, H - 40, 1.6);
  const bx = W - 150;
  line(bx, 20, bx, H - 20, 1.2);
  text('EXAMPLE ENGINEERS', bx + 10, H - 48, 11, bold); text('1 Sample Street, Sampletown', bx + 10, H - 62, 7);
  [['PROJECT', 'SAMPLE BUILDING'], ['DRAWING', name], ['SCALE', '1:100 at A3'], ['JOB', 'EX1001']].forEach(([a, b], n) => { const y = 250 - n * 42; line(bx, y + 26, W - 20, y + 26, 0.6); text(a, bx + 10, y + 15, 5.5); text(b, bx + 10, y, 8.5, bold); });
  line(bx, 82, W - 20, 82, 0.6); text('SHEET', bx + 10, 70, 5.5); text(`E10${i}`, bx + 10, 38, 22, bold);
  // The drawing: rooms in the middle, notes at the left on some, one sheet that is full up to its corners.
  const full = i === 6, x0 = full ? 40 : 230, y0 = full ? 40 : 170, x1 = full ? bx - 20 : 960, y1 = full ? H - 40 : 640, nx = 4 + (i % 3), ny = 3;
  if (i) for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
    const w = (x1 - x0) / nx, h = (y1 - y0) / ny, x = x0 + a * w, y = y0 + b * h;
    box(x, y, w, h, 1.4); text(`ROOM ${a + 1}.${b + 1}`, x + 8, y + h - 16, 7);
    for (let k = 0; k < 4; k++) p.drawCircle({ x: x + w * (0.25 + 0.5 * (k % 2)), y: y + h * (0.3 + 0.4 * (k >> 1)), size: 4, borderWidth: 0.7, borderColor: thin });
  } else { text('SAMPLE BUILDING', 300, 480, 40, bold); text('ELECTRICAL SERVICES', 300, 440, 22); }
  if (i === 2 || i === 4) { text('NOTES', 40, H - 50, 9, bold); for (let n = 0; n < 7; n++) text(`${n + 1}. A made-up note that only takes up room on this sheet.`, 40, H - 66 - n * 12, 7); }
  if (i === 3) { p.drawCircle({ x: 90, y: 90, size: 34, borderWidth: 1.2, borderColor: ink }); line(90, 60, 90, 120, 1.2); text('N', 86, 128, 10, bold); }
});
doc.setTitle('A made-up set of drawings'); doc.setProducer('tests/make-set.mjs'); doc.setCreationDate(new Date(Date.UTC(2026, 0, 5))); doc.setModificationDate(new Date(Date.UTC(2026, 0, 5)));
fs.writeFileSync(new URL('./test-set.pdf', import.meta.url), await doc.save());
