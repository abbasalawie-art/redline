// Makes the two made-up drawing sets the feature checks run on:  node tests/make-features.mjs
//   tests/test-features.pdf     three A1 sheets: scaled views, layers, CAD (SHX) text, bookmarks, page labels, links
//   tests/test-features-b.pdf   the "next revision": sheets in another order, one more sheet, the plan moved on E101
// Everything in them is invented.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const { PDFDocument, PDFName, PDFString, PDFHexString, StandardFonts, rgb } = L;
const W = 2384, H = 1684, MM_PER_PT = 25.4 / 72;
const N = s => PDFName.of(s);

/**
 * views: [{ box: [x0, y0, x1, y1] (PDF space), ratio, unit: 'mm' | 'm' }]
 * Each view shows a grid of labelled rooms; `move` shifts what is drawn inside the views but not the title block.
 */
async function make(sheets, out) {
  const pdf = await PDFDocument.create();
  const ctx = pdf.context;
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const layer = (name, on = true) => ({ name, on, ref: ctx.register(ctx.obj({ Type: 'OCG', Name: PDFString.of(name) })) });
  const layers = {
    walls: layer('XREF-GROUND$0$A-WALL'), rooms: layer('XREF-GROUND$0$A-ROOM-NAMES'), grid: layer('XREF-GRID|S-GRID'),
    light: layer('E-LIGHTING'), power: layer('E-POWER'), notes: layer('E-NOTES', false), title: layer('0'),
  };
  const pages = [];
  for (const s of sheets) {
    const page = pdf.addPage([W, H]);
    pages.push(page);
    if (s.rotate) page.setRotation(L.degrees(s.rotate));
    page.node.normalize();
    const props = {};
    for (const [k, l] of Object.entries(layers)) props[k] = l.ref;
    const res = page.node.Resources();
    res.set(N('Properties'), ctx.obj(props));
    const on = (k, fn) => { page.pushOperators(L.PDFOperator.of('BDC', [N('OC'), N(k)])); fn(); page.pushOperators(L.PDFOperator.of('EMC')); };
    const [mx, my] = s.move || [0, 0];

    on('title', () => {
      page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderWidth: 3, borderColor: rgb(0, 0, 0) });
      page.drawRectangle({ x: W - 430, y: 30, width: 400, height: 260, borderWidth: 2, borderColor: rgb(0, 0, 0) });
      const t = (x, y, str, size, f = font) => page.drawText(str, { x, y, size, font: f });
      t(W - 415, 240, 'EXAMPLE APARTMENTS', 20, bold);
      t(W - 415, 205, s.title, 16);
      t(W - 415, 165, 'SCALE', 9); t(W - 370, 165, s.printed || 'NTS', 13);
      t(W - 415, 125, 'DRAWING No.', 9); t(W - 340, 118, s.number, 26, bold);
      t(W - 415, 80, `REVISION ${s.rev || 'A'}`, 13);
    });
    const annots = [];
    const shx = (x, y, w, h, str) => annots.push({
      Type: 'Annot', Subtype: 'Square', Rect: [x, y, x + w, y + h], Contents: PDFHexString.fromText(str), T: PDFString.of('AutoCAD SHX Text'), F: 2, CA: 0, BS: { W: 0 }, C: [1, 1, 0],
    });
    for (const v of s.views) {
      const [x0, y0, x1, y1] = v.box, cell = (x1 - x0) / 5;
      on('grid', () => { for (let i = 0; i <= 5; i++) page.drawLine({ start: { x: x0 + i * cell + mx, y: y0 + my }, end: { x: x0 + i * cell + mx, y: y1 + my }, thickness: 0.4, color: rgb(0.6, 0.6, 0.6) }); });
      on('walls', () => { for (let i = 0; i < 5; i++) page.drawRectangle({ x: x0 + i * cell + 12 + mx, y: y0 + 60 + my, width: cell - 24, height: (y1 - y0) * 0.6, borderWidth: 2.5, borderColor: rgb(0.35, 0.35, 0.35) }); });
      on('rooms', () => { for (let i = 0; i < 5; i++) page.drawText(`${v.room || 'UNIT'} ${s.number.slice(1)}-${i + 1}`, { x: x0 + i * cell + 30 + mx, y: y0 + (y1 - y0) * 0.35 + my, size: 12, font, color: rgb(0.3, 0.3, 0.3) }); });
      on('light', () => { for (let i = 0; i < 5; i++) page.drawCircle({ x: x0 + (i + 0.5) * cell + mx, y: y0 + (y1 - y0) * 0.55 + my, size: 9, borderWidth: 1.2, borderColor: rgb(0, 0.3, 0.85) }); });
      on('power', () => { for (let i = 0; i < 5; i++) page.drawRectangle({ x: x0 + i * cell + 20 + mx, y: y0 + 75 + my, width: 10, height: 10, color: rgb(0.85, 0.1, 0.1) }); });
      on('notes', () => page.drawText('HIDDEN NOTE LAYER', { x: x0 + 40 + mx, y: y1 - 40 + my, size: 14, font, color: rgb(0.6, 0, 0.6) }));
      page.drawText(v.label || `VIEW 1:${v.ratio}`, { x: x0 + 10, y: y0 - 22, size: 13, font: bold });
      shx(x0 + 40 + mx, y0 + (y1 - y0) * 0.45 + my, 96, 12, `COMMS ROOM ${s.number.slice(1)}`);
      shx(x0 + cell * 2 + 16 + mx, y0 + 90 + my, 12, 110, 'RISER CUPBOARD');
    }
    if (s.printed) shx(W - 370, 150, 60, 10, `PLOT ${s.printed}`);

    // The scale of each view, the way AutoCAD writes it: the sheet itself first (paper space), then the views.
    const nf = (c, u) => ({ Type: 'NumberFormat', U: PDFString.of(u), C: c, D: 100 });
    const vp = (box, ratio, unit) => {
      const c = ratio * MM_PER_PT * (unit === 'm' ? 0.001 : 1);
      return { Type: 'Viewport', BBox: box, Measure: { Type: 'Measure', Subtype: 'RL', R: PDFString.of(' '), X: [nf(c, ' ')], D: [nf(1, ' ')], A: [nf(1, ' ')] } };
    };
    if (s.views.some(v => v.ratio)) page.node.set(N('VP'), ctx.obj([vp([0, 0, W, H], 1, 'mm'), ...s.views.filter(v => v.ratio && !v.noScale).map(v => vp(v.box, v.ratio, v.unit || 'mm'))]));
    page.shx = annots;
  }

  // Links.
  const at = no => pages[sheets.findIndex(s => s.number === no)];
  const link = (page, rect, extra) => page.shx.push({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], ...extra });
  sheets.forEach((s, i) => {
    const p = pages[i];
    if (s.number === 'E101' && at('E102')) {
      link(p, [100, 40, 300, 60], { A: { S: 'GoTo', D: [at('E102').ref, N('Fit')] } });
      link(p, [320, 40, 520, 60], { Dest: PDFString.of('riser') });
      link(p, [540, 40, 740, 60], { A: { S: 'URI', URI: PDFString.of('https://example.com/spec?item=E101') } });
      link(p, [760, 40, 960, 60], { A: { S: 'GoToR', F: PDFString.of('E900 - DETAILS.pdf'), D: [0, N('Fit')] } });
      link(p, [980, 40, 1180, 60], { A: { S: 'Named', N: N('NextPage') } });
      link(p, [1200, 40, 1400, 60], { A: { S: 'URI', URI: PDFString.of('javascript:alert(1)') } });
      ['SEE E102', 'SEE RISER DETAIL', 'WEB: SPEC', 'SEE E900 (OTHER FILE)', 'NEXT SHEET', 'BAD LINK'].forEach((t, k) => p.drawText(t, { x: 104 + k * 220, y: 45, size: 12, font, color: rgb(0, 0, 0.8) }));
    }
  });
  if (at('E201')) pdf.catalog.set(N('Names'), ctx.obj({ Dests: { Names: [PDFString.of('riser'), [at('E201').ref, N('XYZ'), 600, 900, 2]] } }));
  pages.forEach(p => { if (p.shx.length) p.node.set(N('Annots'), ctx.obj(p.shx.map(a => ctx.register(ctx.obj(a))))); });

  // Bookmarks, with the clutter AutoCAD puts around them, and page labels.
  const root = ctx.nextRef(), group = ctx.nextRef(), items = sheets.map(() => ctx.nextRef()), subs = sheets.map(() => ctx.nextRef());
  sheets.forEach((s, i) => {
    ctx.assign(items[i], ctx.obj({ Title: PDFHexString.fromText(`${s.number} - ${s.title}`), Parent: group, ...(i ? { Prev: items[i - 1] } : {}), ...(i < sheets.length - 1 ? { Next: items[i + 1] } : {}), Dest: [pages[i].ref, N('Fit')], First: subs[i], Last: subs[i], Count: -1 }));
    ctx.assign(subs[i], ctx.obj({ Title: PDFString.of('Layout1'), Parent: items[i], Dest: [pages[i].ref, N('Fit')] }));
  });
  ctx.assign(group, ctx.obj({ Title: PDFString.of('Sheets and Views'), Parent: root, First: items[0], Last: items[items.length - 1], Count: sheets.length }));
  ctx.assign(root, ctx.obj({ Type: 'Outlines', First: group, Last: group, Count: 1 }));
  pdf.catalog.set(N('Outlines'), root);
  pdf.catalog.set(N('PageLabels'), ctx.obj({ Nums: sheets.flatMap((s, i) => [i, { P: PDFString.of(s.number) }]) }));

  const all = Object.values(layers);
  pdf.catalog.set(N('OCProperties'), ctx.obj({ OCGs: all.map(l => l.ref), D: { Order: all.map(l => l.ref), ON: all.filter(l => l.on).map(l => l.ref), OFF: all.filter(l => !l.on).map(l => l.ref) } }));
  fs.writeFileSync(path.join(here, out), await pdf.save());
  console.log(out, sheets.length, 'sheets');
}

const E101 = { number: 'E101', title: 'GROUND FLOOR - LIGHTING', printed: '1:100 @ A1', views: [{ box: [80, 420, 1500, 1600], ratio: 100 }, { box: [1560, 900, 2300, 1600], ratio: 20, room: 'DETAIL', label: 'DETAIL A 1:20' }] };
const E102 = { number: 'E102', title: 'GROUND FLOOR - POWER', printed: '1:100 @ A1', views: [{ box: [80, 200, 1900, 1600], ratio: 50, label: 'GROUND FLOOR PLAN' }] };       // printed 1:100, plotted 1:50
const E201 = { number: 'E201', title: 'RISER DETAILS', printed: '1:200 @ A1', rotate: 90, views: [{ box: [80, 420, 1900, 1600], ratio: 200, unit: 'm' }] };
const E300 = { number: 'E300', title: 'SCHEMATIC', views: [{ box: [80, 420, 1900, 1600], room: 'BOARD', label: 'SINGLE LINE' }] };
await make([E101, E102, E201], 'test-features.pdf');
await make([E300, E102, { ...E101, rev: 'B', move: [43, -27] }, { ...E201, rev: 'B' }], 'test-features-b.pdf');
