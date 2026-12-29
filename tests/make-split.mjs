// Made-up sheets for two side by side: node tests/make-split.mjs → tests/test-split.pdf, tests/test-split-c.pdf
//   test-split.pdf     E001 Legend, E201 Lighting ground floor, E202 Lighting level 1, E301 Power ground floor, E501 Lighting schedule, E601 Details (A3)
//   test-split-c.pdf   the same job a revision later: E201 and E202 only, with a room divided and three lights moved
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as P from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const A1 = [2384, 1684], A3 = [1191, 842];
const grey = P.rgb(0.45, 0.47, 0.5), black = P.rgb(0.08, 0.09, 0.1), blue = P.rgb(0.1, 0.25, 0.6);

async function make(file, sheets, rev) {
  const pdf = await P.PDFDocument.create(), f = await pdf.embedFont(P.StandardFonts.Helvetica), b = await pdf.embedFont(P.StandardFonts.HelveticaBold);
  for (const s of sheets) {
    const [W, H] = s.size || A1, p = pdf.addPage([W, H]), k = W / 2384;
    const line = (x1, y1, x2, y2, t = 1, c = black) => p.drawLine({ start: { x: x1 * k, y: H - y1 * k }, end: { x: x2 * k, y: H - y2 * k }, thickness: t * k, color: c });
    const rect = (x, y, w, h, t = 1, c = black, fill) => p.drawRectangle({ x: x * k, y: H - (y + h) * k, width: w * k, height: h * k, borderWidth: t * k, borderColor: c, color: fill });
    const text = (str, x, y, size = 16, font = f, c = black) => p.drawText(str, { x: x * k, y: H - y * k, size: size * k, font, color: c });
    const ring = (x, y, r, t = 1, c = blue) => p.drawCircle({ x: x * k, y: H - y * k, size: r * k, borderWidth: t * k, borderColor: c });
    rect(40, 40, 2304, 1604, 3);
    rect(2010, 40, 334, 1604, 2);
    text('EXAMPLE JOB', 2030, 1300, 24, b); text('12 Sample Street', 2030, 1335, 18); text(s.title, 2030, 1430, 22, b);
    text(`DRAWING ${s.no}`, 2030, 1560, 34, b); text(`REV ${rev}`, 2030, 1610, 24, b);
    s.draw({ line, rect, text, ring, b, rev });
  }
  // The numbers are page labels, as AutoCAD writes them.
  const nums = sheets.flatMap((s, i) => [i, pdf.context.obj({ P: P.PDFHexString.fromText(`${s.no} - ${s.title}`) })]);
  pdf.catalog.set(P.PDFName.of('PageLabels'), pdf.context.obj({ Nums: nums }));
  pdf.setTitle('Example job'); pdf.setCreationDate(new Date(0)); pdf.setModificationDate(new Date(0));
  fs.writeFileSync(path.join(here, file), await pdf.save());
  console.log(file, sheets.length, 'sheets');
}

/** A floor of a made-up building: grid, walls, rooms, and what is in them. */
const floor = (rooms, what) => ({ line, rect, text, ring, b, rev }) => {
  for (let i = 0; i < 7; i++) { const x = 220 + i * 260; line(x, 110, x, 1560, 0.6, grey); ring(x, 95, 18, 1, grey); text(String(i + 1), x - 5, 101, 18, b, grey); }
  for (let i = 0; i < 5; i++) { const y = 220 + i * 300; line(110, y, 1900, y, 0.6, grey); ring(95, y, 18, 1, grey); text('ABCDE'[i], 89, y + 6, 18, b, grey); }
  rect(220, 220, 1560, 1200, 9);
  for (const [x, y, w, h, name] of rooms) { rect(x, y, w, h, 5); text(name, x + 16, y + 34, 20, b); line(x + 30, y + h, x + 90, y + h, 7, P.rgb(1, 1, 1)); line(x + 30, y + h, x + 76, y + h - 46, 1.4); }
  let n = 0;
  for (const [x, y, w, h] of rooms) for (let cx = x + 110; cx < x + w - 50; cx += 150) for (let cy = y + 100; cy < y + h - 40; cy += 130) {
    n++;
    const dx = rev === 'C' && n % 7 === 0 ? 34 : 0;
    if (what === 'light') { rect(cx - 36 + dx, cy - 13, 72, 26, 1.4, blue); line(cx - 36 + dx, cy - 13, cx + 36 + dx, cy + 13, 0.8, blue); text(`A${(n % 3) + 1}`, cx - 8 + dx, cy + 32, 13, undefined, blue); }
    else { ring(cx, cy, 11); line(cx - 11, cy - 16, cx + 11, cy - 16, 1.4, blue); text('GPO', cx + 16, cy + 5, 12, undefined, blue); }
  }
};
const GROUND = [[220, 220, 520, 600, 'OFFICE 1'], [740, 220, 520, 400, 'MEETING'], [1260, 220, 520, 600, 'OFFICE 2'], [220, 820, 780, 600, 'WAREHOUSE'], [1000, 820, 260, 600, 'STAIR'], [1260, 820, 520, 600, 'PLANT']];
const LEVEL1 = [[220, 220, 780, 600, 'OPEN OFFICE'], [1000, 220, 260, 400, 'KITCHEN'], [1260, 220, 520, 600, 'BOARD ROOM'], [220, 820, 520, 600, 'STORE'], [740, 820, 260, 600, 'WC'], [1000, 820, 260, 600, 'STAIR'], [1260, 820, 520, 600, 'OPEN OFFICE 2']];
const LATER = GROUND.flatMap(r => (r[4] === 'WAREHOUSE' ? [[220, 820, 390, 600, 'WAREHOUSE'], [610, 820, 390, 600, 'DISPATCH']] : [r]));
const legend = ({ rect, text, line, b }) => { text('LEGEND', 140, 160, 40, b); ['Recessed panel', 'Batten', 'Downlight', 'Exit sign', 'Socket outlet', 'Switch'].forEach((t, i) => { rect(140, 220 + i * 90, 72, 26, 1.4, blue); line(140, 220 + i * 90, 212, 246 + i * 90, 0.8, blue); text(t, 250, 242 + i * 90, 24); }); };
const schedule = ({ line, rect, text, b }) => {
  text('LIGHTING SCHEDULE', 120, 140, 40, b);
  const cols = [120, 260, 900, 1180, 1420, 1660, 1950], head = ['TYPE', 'DESCRIPTION', 'LAMP', 'WATTS', 'LUMENS', 'MOUNTING'];
  const rows = [['A1', '1200 x 300 recessed panel', 'LED 4000K', '32', '3800', 'Recessed'], ['A2', '1200 x 300 panel with emergency pack', 'LED 4000K', '34', '3800', 'Recessed'], ['A3', '600 x 600 recessed panel', 'LED 4000K', '36', '4200', 'Recessed'],
    ['B1', '1500 weatherproof batten', 'LED 4000K', '48', '6200', 'Surface'], ['B2', '1500 batten with sensor', 'LED 4000K', '50', '6200', 'Suspended'], ['D1', '90 mm downlight', 'LED 3000K', '9', '900', 'Recessed'], ['D2', '90 mm downlight, IP65', 'LED 3000K', '9', '880', 'Recessed'],
    ['E1', 'Exit sign, wall', 'LED', '3', '-', 'Wall'], ['E2', 'Emergency spitfire', 'LED', '3', '260', 'Recessed'], ['H1', 'High bay 200 W', 'LED 5000K', '200', '26000', 'Suspended']];
  rect(120, 180, 1830, 70, 2.4, black, P.rgb(0.88, 0.9, 0.92));
  rows.forEach((_, i) => rect(120, 250 + i * 88, 1830, 88, 1.2));
  for (const x of cols) line(x, 180, x, 250 + rows.length * 88, 1.2);
  head.forEach((t, i) => text(t, cols[i] + 14, 226, 26, b));
  rows.forEach((r, j) => r.forEach((t, i) => text(t, cols[i] + 14, 304 + j * 88, 28, i ? undefined : b)));
};
const details = ({ rect, text, line, b }) => { text('DETAILS', 140, 160, 40, b); for (let i = 0; i < 6; i++) { const x = 140 + (i % 3) * 600, y = 240 + Math.floor(i / 3) * 640; rect(x, y, 520, 480, 3); text(`Detail ${i + 1}`, x + 14, y + 520, 24, b); line(x + 60, y + 420, x + 460, y + 60, 3); line(x + 60, y + 60, x + 460, y + 60, 3); } };

await make('test-split.pdf', [
  { no: 'E001', title: 'Legend and notes', draw: legend },
  { no: 'E201', title: 'Lighting plan ground floor', draw: floor(GROUND, 'light') },
  { no: 'E202', title: 'Lighting plan level 1', draw: floor(LEVEL1, 'light') },
  { no: 'E301', title: 'Power plan ground floor', draw: floor(GROUND, 'power') },
  { no: 'E501', title: 'Lighting schedule', draw: schedule },
  { no: 'E601', title: 'Details', draw: details, size: A3 },
], 'B');
await make('test-split-c.pdf', [
  { no: 'E201', title: 'Lighting plan ground floor', draw: floor(LATER, 'light') },
  { no: 'E202', title: 'Lighting plan level 1', draw: floor(LEVEL1, 'light') },
], 'C');
