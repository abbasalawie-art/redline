// Writes markups into a PDF (as real, editable PDF markups, or flattened into the page)
// and reads Redline's own markups back out of a PDF it saved earlier.
// No DOM in here: it runs the same in the browser and in Node tests.
import { lostLayers } from './ocg.js';
import { buildShapes, SUBJECT, textPad, photosOf, statusOf, pinColour, dashPattern, PIN_STATUS, assetIds } from './shapes.js';
import { LINE_HEIGHT } from './text.js';
import { nativeParts } from './native-measure.js';
import { readForeign, refOf } from './foreign.js';
import { keepOriginals, pdfDateOf } from './foreign-write.js';
import { readScales } from './scales.js';

const DATA_KEY = 'RedlineData';     // on the main markup: the full Redline record (JSON)
const PART_KEY = 'RedlinePart';     // on a companion markup (the cloud of a cloud + text)
const ASSETS_KEY = 'RedlineAssets'; // in the catalog: the pictures and symbols the markups use
const PAGE_KEY = 'RedlinePage';     // on a page Redline added (photo pages)

const LE_NAME = { none: 'None', closed: 'ClosedArrow', open: 'OpenArrow', dot: 'Circle' };

const num = v => { const r = Math.round(v * 100) / 100; return r === 0 ? '0' : String(r); };
const num4 = v => { const r = Math.round(v * 10000) / 10000; return r === 0 ? '0' : String(r); };
const r2 = v => Math.round(v * 100) / 100;
// Rounded up a hair, so readers that truncate when converting back to 0-255 (Revu does) get the same colour.
const rgb = h => [1, 3, 5].map(i => Math.min(1, Math.ceil((parseInt(h.slice(i, i + 2), 16) / 255) * 1e5) / 1e5));
const rgbOps = h => rgb(h).join(' ');

/** Matrix that takes page view coordinates (top-left origin, y down, rotation applied) to PDF space. */
export function viewToPdfMatrix(rotation, box) {
  const { x, y, width: w, height: h } = box;
  switch (((rotation % 360) + 360) % 360) {
    case 90: return [0, 1, 1, 0, x, y];
    case 180: return [-1, 0, 0, 1, x + w, y];
    case 270: return [0, -1, -1, 0, x + w, y + h];
    default: return [1, 0, 0, -1, x, y + h];
  }
}

const tp = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
/** Two matrices as one: mul(A, B) applies B first, then A. */
const mul = (A, B) => [
  A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5],
];

function pdfRect(M, r) {
  const a = tp(M, r.x, r.y), b = tp(M, r.x + r.w, r.y + r.h);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map(r2);
}

function pdfDate(d) {
  const p = (n, l = 2) => String(n).padStart(l, '0');
  const off = -d.getTimezoneOffset(), s = off < 0 ? '-' : '+', a = Math.abs(off);
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${s}${p(Math.floor(a / 60))}'${p(a % 60)}'`;
}

/** Content-stream operators for a list of shape items (drawn in view coordinates). */
function content(items, font, gsName, picName) {
  let s = '';
  for (const it of items) {
    if (it.t === 'image') {
      const name = picName(it);
      if (!name) continue;
      // The picture's unit square (y up) onto its rectangle on the page (y down), then turned about its centre.
      const a = (it.rot * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), cx = it.x + it.w / 2, cy = it.y + it.h / 2;
      const R = [cs, sn, -sn, cs, cx - cx * cs + cy * sn, cy - cx * sn - cy * cs];
      const gs = it.opacity < 1 || it.blend ? `/${gsName(it.opacity, it.blend || null)} gs\n` : '';
      s += `q\n${gs}${mul(R, [it.w, 0, 0, -it.h, it.x, it.y + it.h]).map(num4).join(' ')} cm\n/${name} Do\nQ\n`;
      continue;
    }
    s += 'q\n';
    if (it.opacity < 1 || it.blend) s += `/${gsName(it.opacity, it.blend)} gs\n`;
    if (it.t === 'path') {
      if (it.stroke) s += `${rgbOps(it.stroke)} RG ${num(it.w)} w ${{ round: 1, square: 2 }[it.cap] || 0} J ${{ round: 1, bevel: 2 }[it.join] || 0} j\n`;
      if (it.stroke && it.dash) s += `[${it.dash.map(num).join(' ')}] 0 d\n`;
      if (it.fill) s += `${rgbOps(it.fill)} rg\n`;
      for (const c of it.d) {
        if (c[0] === 'M') s += `${num(c[1])} ${num(c[2])} m\n`;
        else if (c[0] === 'L') s += `${num(c[1])} ${num(c[2])} l\n`;
        else if (c[0] === 'C') s += `${num(c[1])} ${num(c[2])} ${num(c[3])} ${num(c[4])} ${num(c[5])} ${num(c[6])} c\n`;
        else s += 'h\n';
      }
      const eo = it.eo ? '*' : '';
      s += it.fill && it.stroke ? `B${eo}\n` : it.fill ? `f${eo}\n` : 'S\n';
    } else {
      s += `BT\n/${it.bold ? 'HelvB' : 'Helv'} ${num(it.size)} Tf\n${rgbOps(it.color)} rg\n`;
      let R = null;
      if (it.rot) {
        const a = (it.rot * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
        R = [cs, sn, -sn, cs, it.cx - it.cx * cs + it.cy * sn, it.cy - it.cx * sn - it.cy * cs];
      }
      for (const ln of it.lines) {
        if (!ln.s) continue;
        const tm = R ? mul(R, [1, 0, 0, -1, ln.x, ln.y]).map(num4).join(' ') : `1 0 0 -1 ${num(ln.x)} ${num(ln.y)}`;
        s += `${tm} Tm\n${font.hex(ln.s)} Tj\n`;
      }
      s += 'ET\n';
    }
    s += 'Q\n';
  }
  return s;
}

// pdf-lib stops for the screen after every 100 objects read and 50 written. On a set with 100 000 objects those pauses are
// most of the time it takes: 20 seconds instead of 2.
const parseSpeed = 1500;
/** The PDF as bytes. Packing the objects makes a smaller file, but past this many the time it takes grows out of hand (a minute at 130 000). */
export const saveDoc = doc => doc.save({ objectsPerTick: 1500, useObjectStreams: doc.context.indirectObjects.size < 60000 });

export async function loadDoc(PDFLib, bytes, password) {
  try {
    return await PDFLib.PDFDocument.load(bytes, { updateMetadata: false, parseSpeed });
  } catch (e) {
    if (!/encrypt/i.test(String(e && e.message))) throw e;
    // "Secured" PDFs usually open without a password: unlock with the empty one unless one was given.
    const doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false, parseSpeed, password: password || '' });
    delete doc.context.trailerInfo.Encrypt;
    doc.wasSecured = true;
    return doc;
  }
}

// Coordinates are kept to a hundredth of a point; those of a measurement finer, since at 1:500 that hundredth is 2 mm.
// The drawing scale (mpp) is a small number that must stay exact.
const rounder = n => (k, v) => (typeof v === 'number' && k !== 'mpp' ? Math.round(v * n) / n : v);
const roundJson = rounder(100), roundFine = rounder(1e5);
const utf8 = s => new TextEncoder().encode(s);

/** Write the form answers into the PDF's own fields. */
function fillForm(PDFLib, doc, values, font, flatten) {
  let form;
  try { form = doc.getForm(); } catch { return; }
  for (const [name, v] of Object.entries(values || {})) {
    try {
      const f = form.getField(name);
      if (f instanceof PDFLib.PDFTextField) {
        const text = v == null || v === '' ? '' : font.clean(String(v));
        if (text && f.isMultiline()) {
          // Left to itself the lettering grows to fill the box. Keep it at a reading size, smaller only if it must be to fit.
          const w = f.acroField.getWidgets()[0], r = w && w.getRectangle();
          if (r) {
            let size = 12;
            while (size > 6 && font.wrap(text, size, Math.max(size, r.width - 6)).length * size * 1.2 + 6 > r.height) size -= 0.5;
            f.setFontSize(size);
          }
        }
        f.setText(text || undefined);
      }
      else if (f instanceof PDFLib.PDFCheckBox) { if (v) f.check(); else f.uncheck(); }
      else if (f instanceof PDFLib.PDFRadioGroup) { if (v) f.select(String(v)); else f.clear(); }
      else if (f instanceof PDFLib.PDFDropdown || f instanceof PDFLib.PDFOptionList) { if (v) f.select(String(v)); else f.clear(); }
    } catch (e) { console.warn('form field not written:', name, e && e.message); }
  }
  if (flatten) { try { form.flatten(); } catch (e) { console.warn('form not flattened', e && e.message); } }
}

/**
 * opts: { font, author, flatten, matrices, password, assets, form, photoPages, title, docId }
 *   font        from text.js makeFont()
 *   matrices    optional per-page view→PDF matrices (from the viewer); worked out from the page if absent
 *   assets      get(id) → { id, kind: 'vec' | 'img', w, h, items | bytes + mime, alpha }
 *   form        { fieldName: value } answers typed into the PDF's form fields
 *   photoPages  add a page at the back for each pin's photo (default true)
 *   registry    the markups the PDF came with (app.doc.revu, see foreign.js): what is in it but not in `markups` was deleted
 *   docId       the drawing's identity (hex); written as the PDF's ID if the file has none, so later saves stay recognisable
 */
export async function exportPdf(PDFLib, baseBytes, markups, opts = {}) {
  const { PDFString, PDFHexString, PDFName } = PDFLib;
  const { font, author = 'Redline', flatten = false, matrices = null, password, assets = null, form = null, photoPages = true, title = '', docId = null, registry = null } = opts;
  const doc = await loadDoc(PDFLib, baseBytes, password);
  const ctx = doc.context;
  if (docId && /^[0-9a-f]{8,}$/i.test(docId) && !ctx.trailerInfo.ID) ctx.trailerInfo.ID = ctx.obj([PDFHexString.of(docId), PDFHexString.of(docId)]);
  const pages = doc.getPages();
  const helv = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' }));
  let helvBold = null;              // only in files that use it
  const gsRefs = new Map();
  const leads = new Map();          // group id → the markup that stands for the group
  const date = pdfDate(new Date());
  const asset = id => (assets && id ? assets.get(id) : null) || null;

  if (form && Object.keys(form).length) fillForm(PDFLib, doc, form, font, flatten);

  // Markups the drawing came with: what was not touched stays as it is, the rest is moved, replaced or taken out.
  const matrixOf = i => (matrices && matrices[i]) || viewToPdfMatrix(pages[i].getRotation().angle, pages[i].getCropBox());
  const theirs = registry && Object.keys(registry).length || markups.some(m => m.review)
    ? keepOriginals(PDFLib, doc, registry, markups.filter(m => pages[m.page]), { author, date, matrixOf, flat: flatten }) : null;
  if (theirs) for (const [g, ref] of theirs.leads) leads.set(g, ref);

  // Pictures next: embedding is the one step that has to wait. What stays in the file has its own in there already.
  const pics = new Map();           // asset id → { ref, mask }
  const tints = new Map();          // "id|#colour" → ref
  const used = new Map();           // asset id → asset (everything the markups lean on)
  for (const m of markups) {
    if (!pages[m.page] || (theirs && theirs.plan.get(m.id) === 'keep')) continue;
    for (const id of assetIds(m)) {
      const a = asset(id);
      if (a) used.set(id, a);
    }
  }
  const embedPic = async a => {
    if (pics.has(a.id)) return pics.get(a.id);
    const img = a.mime === 'image/jpeg' ? await doc.embedJpg(a.bytes) : await doc.embedPng(a.bytes);
    await img.embed();
    const dict = ctx.lookup(img.ref).dict;
    const rec = { ref: img.ref, mask: dict.get(PDFName.of('SMask')) || null, img };
    pics.set(a.id, rec);
    return rec;
  };
  for (const m of markups) {
    if (m.type === 'pin') continue;                 // photos go on pages of their own, further down
    for (const id of assetIds(m)) {
      const a = used.get(id);
      if (a && a.kind === 'img') { try { await embedPic(a); } catch (e) { console.warn('picture not embedded', e && e.message); } }
    }
  }

  if (flatten) (theirs || keepOriginals(PDFLib, doc, null, [], { author, date, matrixOf, flat: true })).flatten();
  const shared = new Map(), share = (key, make) => { if (!shared.has(key)) shared.set(key, ctx.register(make())); return shared.get(key); };

  for (const m of markups) {
    const page = pages[m.page];
    if (!page) continue;
    const plan = theirs && theirs.plan.get(m.id);
    if (plan === 'keep') { if (!flatten) theirs.finish(m, refOf(PDFLib, registry[m.id].ref), page, false); continue; }
    const M = matrixOf(m.page);
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const shapes = buildShapes(m, font, assets);
    // Measurements and counts are written the way Revu writes its own; everything else part by part.
    const parts = (!flatten && nativeParts(m, shapes, { font })) || shapes.parts;
    const mainIdx = parts.some(p => p.main) ? parts.findIndex(p => p.main) : parts.length - 1;
    const refs = parts.map((p, i) => (plan && i === mainIdx ? plan.ref : ctx.nextRef()));
    const colour = m.type === 'pin' ? pinColour(m) : m.color || m.tint || '#000000';
    // Grouped markups: the first one stands for the group and the rest point at it. Revu then moves them as one.
    let lead = null;
    if (m.group) { if (leads.has(m.group)) lead = leads.get(m.group); else leads.set(m.group, refs[mainIdx]); }
    if (lead === refs[mainIdx]) lead = null;
    // Revu takes any count that points at another markup for more ticks of that one. It can stand for a group, not join one.
    if (m.type === 'count' && parts[mainIdx].kind === 'native') lead = null;
    const nm = i => (i === mainIdx ? m.id : `${m.id}-${i}`);
    const made = /^D:[\d+\-'Zz]{4,30}$/.test(m.made || '') ? m.made : date;

    parts.forEach((part, pi) => {
      const lw = m.width || 0;
      const grown = (r, by) => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });
      // The note of a Cloud+ has a line and a fill of its own.
      const note = part.note || m, bw = part.kind === 'freetext' && note.border ? note.width : 0;
      // Square, Circle and a text box without a leader: the markup's rectangle is the outer edge of the line.
      const box = part.kind === 'rect' || part.kind === 'ellipse' ? grown(part.rect, lw / 2)
        : part.kind === 'freetext' && !part.leader ? grown(part.textBox, bw / 2) : part.bbox;
      const rect = pdfRect(M, box);

      const gs = {}, xo = {};
      const body = content(part.items, font, (opacity, blend) => {
        const key = `${opacity}|${blend || ''}`;
        if (!gsRefs.has(key)) {
          const d = { Type: 'ExtGState', CA: opacity, ca: opacity };
          if (blend) d.BM = 'Multiply';
          gsRefs.set(key, { name: `GS${gsRefs.size}`, ref: ctx.register(ctx.obj(d)) });
        }
        const g = gsRefs.get(key);
        gs[g.name] = g.ref;
        return g.name;
      }, it => {
        const pic = pics.get(it.asset);
        if (!pic) return null;
        let ref = pic.ref;
        if (it.tint && pic.mask) {
          // One colour, cut to the picture's own shape: a single pixel wearing the picture's transparency.
          const key = `${it.asset}|${it.tint}`;
          if (!tints.has(key)) {
            tints.set(key, ctx.register(ctx.stream(Uint8Array.from(rgb(it.tint).map(v => Math.round(v * 255))), {
              Type: 'XObject', Subtype: 'Image', Width: 1, Height: 1, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, SMask: pic.mask,
            })));
          }
          ref = tints.get(key);
        }
        const name = `Im${ref.objectNumber}`;
        xo[name] = ref;
        return name;
      });
      const resources = { Font: { Helv: helv } };
      if (part.items.some(it => it.t === 'text' && it.bold)) {
        helvBold = helvBold || ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica-Bold', Encoding: 'WinAnsiEncoding' }));
        resources.Font.HelvB = helvBold;
      }
      if (Object.keys(gs).length) resources.ExtGState = gs;
      if (Object.keys(xo).length) resources.XObject = xo;
      const ap = ctx.register(ctx.flateStream(`q\n${M.map(num4).join(' ')} cm\n${body}Q\n`, {
        Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: rect, Resources: resources,
      }));

      if (flatten) {
        page.node.normalize();
        const name = page.node.newXObject('Rl', ap);
        page.pushOperators(PDFLib.pushGraphicsState(), PDFLib.drawObject(name), PDFLib.popGraphicsState());
        return;
      }

      const isMain = pi === mainIdx;
      const d = {
        Type: 'Annot', Rect: rect, P: page.ref, F: 4,
        NM: PDFString.of(nm(pi)),
        T: PDFHexString.fromText(m.by || author),
        M: PDFString.of(date), CreationDate: PDFString.of(made),
        C: rgb(colour), AP: { N: ap },
      };
      if (m.opacity < 1) d.CA = m.opacity;
      // A dashed line says so in its border style, with the pattern exactly as Revu writes it: that is what makes
      // Revu show the line type and keep it when the markup is edited there.
      const pattern = dashPattern(m);
      const bs = pattern ? { W: lw, S: 'D', D: pattern } : { W: lw, S: 'S' };
      const verts = pts => pts.flatMap(p => tp(M, p[0], p[1])).map(r2);
      let subject = SUBJECT[m.type];
      // How strongly a fill covers what is under it. Revu takes this figure as it is, whatever the strength of the line.
      const strength = r2((m.opacity ?? 1) * (m.fillOpacity ?? 1));
      if (m.mult && part.kind !== 'freetext') d.BM = 'Multiply';

      if (part.kind === 'native') {
        // Revu's own kind of measurement: native-measure.js knows its keys.
        const keys = part.keys({
          PDFLib, ctx, P: (x, y) => tp(M, x, y).map(r2), rotation, rgb, index: pi, count: parts.length, share,
          nm: i => (plan && i === mainIdx && plan.old.has('NM') ? textOfObj(plan.old.get('NM')) : nm(i)),
        });
        if (keys.Subj) subject = null;
        Object.assign(d, keys);
        for (const k of Object.keys(d)) if (d[k] === undefined || d[k] === null) delete d[k];
        if (!isMain) { d.IRT = refs[mainIdx]; d.RT = 'Group'; }
      } else if (part.kind === 'cloud') {
        d.Subtype = 'Polygon';
        d.Vertices = part.poly.flatMap(p => tp(M, p.x, p.y)).map(r2);
        d.BS = bs; d.BE = { S: 'C', I: m.bump ?? 2 }; d.IT = 'PolygonCloud';
        if (m.fill) { d.IC = rgb(m.fill); d.FillOpacity = strength; }
        // The cloud of a Cloud+ hangs on its note; /ITEx on both is what makes them one tool in Revu.
        if (!isMain) { subject = 'Cloud'; d.ITEx = 'PolyText'; d.IRT = refs[mainIdx]; d.RT = 'Group'; }
      } else if (part.kind === 'rect' || part.kind === 'ellipse') {
        d.Subtype = part.kind === 'rect' ? 'Square' : 'Circle';
        d.BS = bs;
        if (m.fill) { d.IC = rgb(m.fill); d.FillOpacity = strength; }
      } else if (part.kind === 'line') {
        d.Subtype = 'Line';
        d.L = [...tp(M, part.p1.x, part.p1.y), ...tp(M, part.p2.x, part.p2.y)].map(r2);
        d.LE = ['None', LE_NAME[part.head]];
        d.BS = bs;
        if (part.head === 'closed' || part.head === 'dot') d.IC = rgb(colour);
        if (part.measure) d.Contents = PDFHexString.fromText(part.measure);
        else if (part.head !== 'none') d.IT = 'LineArrow'; else subject = 'Line';
      } else if (part.kind === 'polyline' || part.kind === 'polygon') {
        d.Subtype = part.kind === 'polygon' ? 'Polygon' : 'PolyLine';
        d.Vertices = verts(part.pts);
        d.BS = bs;
        if (part.measure) d.Contents = PDFHexString.fromText(part.measure);
        if (part.kind === 'polygon' && part.measure) { d.IC = rgb(m.fill || colour); d.FillOpacity = r2((m.opacity ?? 1) * (m.fillOpacity ?? 0.15)); }
        else if (part.kind === 'polygon' && m.fill) { d.IC = rgb(m.fill); d.FillOpacity = strength; }
        if (part.kind === 'polyline' && part.head && part.head !== 'none') {
          d.LE = ['None', LE_NAME[part.head]];
          if (part.head === 'closed' || part.head === 'dot') d.IC = rgb(colour);
        }
      } else if (part.kind === 'ink') {
        d.Subtype = 'Ink';
        d.InkList = part.strokes.map(verts);
        d.BS = bs;
        if (part.highlight) d.BM = 'Multiply';
      } else if (part.kind === 'stamp' || part.kind === 'pin' || part.kind === 'count' || part.kind === 'legend') {
        d.Subtype = 'Stamp';
        d.Name = part.kind === 'pin' ? 'Pin' : part.kind === 'count' ? 'Count' : part.kind === 'legend' ? 'Legend' : 'Symbol';
        const state = part.kind === 'pin' && statusOf(m) !== 'open' ? ` (${PIN_STATUS[statusOf(m)].label})` : '';
        const note = part.kind === 'pin' ? `${m.n}${state}${m.note ? `: ${m.note}` : ''}` : part.kind === 'count' ? part.total : part.kind === 'legend' ? part.text : (m.name || '');
        if (note) d.Contents = PDFHexString.fromText(note);
        if (part.kind === 'stamp' && m.name) subject = m.name;
        if (part.kind === 'count' && m.label) subject = m.label;
      } else if (part.kind === 'freetext') {
        const tbRect = pdfRect(M, grown(part.textBox, bw / 2));
        d.Subtype = 'FreeText';
        d.Contents = PDFHexString.fromText(font.clean(m.text || ''));
        // Revu and Acrobat read the line colour from DA and the text colour from DS.
        d.DA = PDFString.of(`${rgbOps(note.color)} rg /Helv ${num(m.fontSize)} Tf`);
        // Revu puts its words at line width + margin + 1 from the edge of the box.
        const margin = Math.max(0, textPad(m) - bw / 2 - 1);
        const style = `font:${m.bold ? 'bold ' : ''}Helvetica ${num(m.fontSize)}pt; text-align:${m.talign || 'left'}; ${m.valign === 'middle' ? 'text-valign:middle; ' : ''}margin:${num(margin)}pt; line-height:${num(m.fontSize * LINE_HEIGHT)}pt; color:${m.textColor.toUpperCase()}`;
        d.DS = PDFString.of(style);
        // Revu takes the text colour from the rich-text version of the note.
        const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const paras = font.clean(m.text || '').split('\n').map(t => `<p>${esc(t)}</p>`).join('');
        d.RC = PDFHexString.fromText(`<?xml version="1.0"?><body xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/" xfa:contentType="text/html" xfa:APIVersion="BluebeamPDFRevu:2018" xfa:spec="2.2.0" style="${style}" xmlns="http://www.w3.org/1999/xhtml">${paras}</body>`);
        d.Q = m.talign === 'center' ? 1 : m.talign === 'right' ? 2 : 0;
        d.BS = { W: bw, S: 'S' };
        delete d.CA;                                  // text and lines are always solid in Revu: only the fill can be see-through
        if (part.leader) d.RD = [tbRect[0] - rect[0], tbRect[1] - rect[1], rect[2] - tbRect[2], rect[3] - tbRect[3]].map(v => Math.max(0, r2(v)));
        if (rotation) d.Rotate = rotation;
        delete d.C;                                   // on FreeText, C is the box fill
        if (note.fill) { d.C = rgb(note.fill); d.FillOpacity = part.note ? 1 : strength; }
        if (part.note) d.ITEx = 'PolyText';
        if (part.callout && part.leader) {
          d.IT = 'FreeTextCallout';
          d.CL = part.leader.flatMap(p => tp(M, p.x, p.y)).map(r2);
          if (part.head !== 'none' || !part.note) d.LE = LE_NAME[part.head];
        } else if (!m.border && !note.fill) {
          d.IT = 'FreeTextTypeWriter';
        }
      }
      if (m.says && isMain && !d.Contents) d.Contents = PDFHexString.fromText(m.says);
      if (m.subj && isMain) subject = m.subj;
      if (subject) d.Subj = PDFHexString.fromText(subject);
      if (isMain && lead) { d.IRT = lead; d.RT = 'Group'; }
      if (isMain && m.cols) d.BSIColumnData = m.cols.map(t => PDFHexString.fromText(String(t || '')));
      const oc = m.oc ? refOf(PDFLib, m.oc) : null, layer = oc && ctx.lookup(oc);
      if (layer instanceof PDFLib.PDFDict && /^\/OC(G|MD)$/.test(String(layer.get(PDFName.of('Type'))))) d.OC = oc;
      if (isMain) {
        const record = { v: 1, m, fp: { d: date, r: rect, n: parts.length } };
        d[DATA_KEY] = PDFHexString.fromText(JSON.stringify(record, m.mpp ? roundFine : roundJson));
      } else {
        d[PART_KEY] = PDFString.of(m.id);
      }
      const dict = ctx.obj(d);
      if (plan && isMain) {
        // Under its old number, in its old place among the others: replies, groups and pop-ups go on pointing at it.
        for (const [k, v] of plan.old) dict.set(PDFName.of(k), v);
        ctx.assign(refs[pi], dict);
        return;
      }
      ctx.assign(refs[pi], dict);
      const annots = plan && page.node.Annots();
      const at = annots ? annots.indexOf(plan.ref) : -1;
      if (at >= 0) annots.insert(pi < mainIdx ? at : at + (pi - mainIdx), refs[pi]); else page.node.addAnnot(refs[pi]);
    });
    if (theirs && !flatten) theirs.finish(m, refs[mainIdx], page, true);
  }

  // A page at the back for each pin's photo, with its number and note.
  const photos = [];
  for (const m of markups.filter(x => x.type === 'pin' && pages[x.page]).sort((a, b) => a.n - b.n)) {
    const ids = photosOf(m).filter(id => used.get(id));
    ids.forEach((id, i) => photos.push({ m, id, part: ids.length > 1 ? ` (${i + 1} of ${ids.length})` : '' }));
  }
  if (photoPages && photos.length) {
    const cap = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    const ink = PDFLib.rgb(0.08, 0.09, 0.11), grey = PDFLib.rgb(0.37, 0.42, 0.48);
    for (const { m, id, part } of photos) {
      let pic;
      try { pic = await embedPic(used.get(id)); } catch (e) { console.warn('photo not embedded', e && e.message); continue; }
      const a = used.get(id), wide = a.w >= a.h;
      const [W, H] = wide ? [841.89, 595.28] : [595.28, 841.89], mg = 36;
      const pg = doc.addPage([W, H]);
      pg.node.set(PDFName.of(PAGE_KEY), PDFLib.PDFBool.True);
      let y = H - mg - 16;
      const head = `Photo ${m.n}${part}`, state = statusOf(m) !== 'open' ? `  ·  ${PIN_STATUS[statusOf(m)].label}` : '';
      pg.drawText(font.clean(head), { x: mg, y, size: 18, font: cap, color: ink });
      pg.drawText(font.clean(`${title ? `${title}  ·  ` : ''}page ${m.page + 1}${state}`), { x: mg + cap.widthOfTextAtSize(head, 18) + 14, y, size: 11, font: cap, color: grey });
      y -= 8;
      for (const ln of font.wrap(m.note || '', 12, W - 2 * mg).slice(0, 6)) { if (!ln) continue; y -= 15; pg.drawText(ln, { x: mg, y, size: 12, font: cap, color: ink }); }
      y -= 12;
      const s = Math.min((W - 2 * mg) / a.w, (y - mg) / a.h);
      pg.drawImage(pic.img, { x: (W - a.w * s) / 2, y: y - a.h * s, width: a.w * s, height: a.h * s });
    }
  }

  // Keep what the markups lean on inside the file, so another device can open it and carry on.
  if (!flatten && used.size) {
    const dict = {};
    for (const [id, a] of used) {
      if (a.kind === 'vec') dict[id] = ctx.register(ctx.flateStream(utf8(JSON.stringify({ w: a.w, h: a.h, items: a.items }, roundJson)), { Kind: 'vec' }));
      else if (a.mime === 'image/jpeg' && pics.has(id)) dict[id] = pics.get(id).ref;       // the embedded photo is the JPEG file itself
      else dict[id] = ctx.register(ctx.stream(a.bytes, { Kind: a.mime === 'image/jpeg' ? 'jpg' : 'png', W: a.w, H: a.h }));
    }
    doc.catalog.set(PDFName.of(ASSETS_KEY), ctx.obj(dict));
  }
  return saveDoc(doc);
}

const textOfObj = v => { try { return v.decodeText(); } catch { return ''; } };

/**
 * Pull Redline's own markups out of a PDF so they can be edited again, and read everybody else's.
 * Returns { baseBytes, markups, assets, writable, secured, error }:
 *   baseBytes  the PDF without those markups and without the photo pages Redline added
 *   assets     pictures and symbols the markups use: [{ id, kind, w, h, items | bytes + mime, alpha }]
 *   foreign    { markups, registry } made elsewhere: read, but left in the file (see foreign.js)
 *   vps        the scales written into the drawing, page by page (see scales.js)
 *   lost       layers in the file that its list of layers leaves out (see ocg.js)
 *   writable   false if the file cannot be written to (viewing still works)
 *   secured    true if the author locked the PDF against changes (the export will be an unlocked copy)
 */
export async function importPdf(PDFLib, bytes, password) {
  const { PDFName, PDFDict, PDFString, PDFHexString, PDFRef, PDFRawStream, PDFArray } = PDFLib;
  let doc;
  try {
    doc = await loadDoc(PDFLib, bytes, password);
  } catch (e) {
    return { baseBytes: bytes, markups: [], assets: [], writable: false, error: String((e && e.message) || e) };
  }
  const ctx = doc.context;
  const pages = doc.getPages();
  const found = [], ids = new Set(), owner = new Map();
  const textOf = (d, key) => {
    const v = d.lookupMaybe(PDFName.of(key), PDFString, PDFHexString);
    return v ? v.decodeText() : null;
  };
  const kept = pages.filter(p => !p.node.get(PDFName.of(PAGE_KEY)));     // page numbers as they will be once our photo pages go

  // A markup can be several annotations: a cloud and its note, each tick of a count. All of them must be as they were written,
  // and no tick may have been added.
  const written = new Map(), added = new Set();
  for (const page of pages) {
    const annots = page.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) {
      const d = annots.lookupMaybe(i, PDFDict);
      if (!d) continue;
      const part = textOf(d, PART_KEY);
      if (part) { if (!d.has(PDFName.of('StateModel'))) written.set(part, [...(written.get(part) || []), textOf(d, 'M')]); }
      else if (d.get(PDFName.of('IT')) === PDFName.of('PolygonCount') && !d.has(PDFName.of(DATA_KEY)) && d.get(PDFName.of('IRT')) instanceof PDFRef) added.add(d.get(PDFName.of('IRT')).toString());
    }
  }
  const whole = (id, fp, ref) => { const list = written.get(id) || []; return list.every(t => t === fp.d) && (!fp.n || list.length === fp.n - 1) && !added.has(String(ref)); };

  pages.forEach(page => {
    const annots = page.node.Annots();
    if (!annots) return;
    for (let i = 0; i < annots.size(); i++) {
      const d = annots.lookupMaybe(i, PDFDict);
      if (!d) continue;
      const part = textOf(d, PART_KEY);
      if (part) { owner.set(d, part); continue; }
      const raw = textOf(d, DATA_KEY);
      if (!raw) continue;
      try {
        const rec = JSON.parse(raw);
        // Only take it back if nothing else has touched it since we wrote it.
        const rect = d.lookup(PDFName.of('Rect')).asArray().map(n => n.asNumber());
        const same = textOf(d, 'M') === rec.fp.d && rect.every((v, k) => Math.abs(v - rec.fp.r[k]) < 0.5);
        const pageIdx = kept.indexOf(page);
        if (!same || !rec.m || !rec.m.id || pageIdx < 0 || !whole(rec.m.id, rec.fp, annots.get(i))) continue;
        found.push({ ...rec.m, page: pageIdx });
        ids.add(rec.m.id);
        owner.set(d, rec.m.id);
      } catch { /* not ours, or damaged: leave it alone */ }
    }
  });
  const secured = !!doc.wasSecured;
  const store = doc.catalog.lookupMaybe(PDFName.of(ASSETS_KEY), PDFDict);
  const extra = pages.length - kept.length;
  // Before anything is taken out: a reply made in Revu to one of Redline's markups is found through that markup.
  const ours = new Map([...owner].filter(([, id]) => ids.has(id)));
  let foreign = { markups: [], registry: {} };
  try { foreign = readForeign(PDFLib, doc, kept, { ours, taken: ids }); } catch (e) { console.warn('the markups in this PDF could not be read', e && e.message); }
  for (const m of found) {
    const e = foreign.registry[m.id], last = e && e.review;
    if (last && m.type !== 'pin' && !(m.review && m.review.at >= last.at)) { if (last.state === 'None') delete m.review; else m.review = last; }
    if (e) delete e.review;
  }
  const scales = () => { try { return readScales(PDFLib, doc); } catch (e) { console.warn('scales not read', e && e.message); return null; } };
  let lost = null;
  try { lost = lostLayers(PDFLib, doc); } catch (e) { console.warn('layers not looked for', e && e.message); }
  if (!found.length && !store && !extra) return { baseBytes: bytes, markups: [], assets: [], foreign, vps: scales(), lost, writable: true, secured };

  const doomed = new Set();         // objects only Redline's markups used
  const doom = ref => { if (ref instanceof PDFRef) doomed.add(ref); };
  const doomResources = res => {
    if (!(res instanceof PDFDict)) return;
    for (const key of ['Font', 'ExtGState', 'XObject']) {
      const sub = res.lookupMaybe(PDFName.of(key), PDFDict);
      if (!sub) continue;
      for (const [, ref] of sub.entries()) {
        doom(ref);
        const o = ref instanceof PDFRef ? ctx.lookup(ref) : null;
        if (o && o.dict) doom(o.dict.get(PDFName.of('SMask')));
      }
    }
  };

  // The pictures and symbols first, while their streams are still there.
  const assets = [];
  if (store) {
    for (const [name, ref] of store.entries()) {
      try {
        const s = ctx.lookup(ref);
        if (!(s instanceof PDFRawStream)) continue;
        const id = name.decodeText(), d = s.dict;
        const kind = d.lookupMaybe(PDFName.of('Kind'), PDFName);
        const n = key => { const v = d.get(PDFName.of(key)); return v && v.asNumber ? v.asNumber() : 0; };
        if (kind && kind.decodeText() === 'vec') {
          const j = JSON.parse(new TextDecoder().decode(PDFLib.decodePDFRawStream(s).decode()));
          assets.push({ id, kind: 'vec', w: j.w, h: j.h, items: j.items });
        } else if (kind) {
          const png = kind.decodeText() === 'png';
          assets.push({ id, kind: 'img', mime: png ? 'image/png' : 'image/jpeg', w: n('W'), h: n('H'), bytes: s.contents.slice(), alpha: png });
        } else {
          assets.push({ id, kind: 'img', mime: 'image/jpeg', w: n('Width'), h: n('Height'), bytes: s.contents.slice(), alpha: false });
        }
        doom(ref);
      } catch (e) { console.warn('could not read a stored picture', e && e.message); }
    }
    doc.catalog.delete(PDFName.of(ASSETS_KEY));
  }

  const scaled = new Set();         // the scales measurements were written with; several may share one
  const scaleOf = d => { const r = d instanceof PDFDict ? d.get(PDFName.of('Measure')) : null; return r instanceof PDFRef ? r : null; };
  for (const page of pages) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (let i = annots.size() - 1; i >= 0; i--) {
      const d = annots.lookupMaybe(i, PDFDict);
      const up = d && d.get(PDFName.of('Subtype')) === PDFName.of('Popup') && ctx.lookup(d.get(PDFName.of('Parent')));
      if (!d || !(ours.has(d) || (up && ours.has(up)))) continue;
      const ref = annots.get(i);
      const ap = d.lookupMaybe(PDFName.of('AP'), PDFDict);
      const n = ap && ap.get(PDFName.of('N'));
      if (n instanceof PDFRef) {
        const s = ctx.lookup(n);
        if (s && s.dict) doomResources(s.dict.lookup(PDFName.of('Resources')));
        doom(n);
      }
      if (scaleOf(d)) scaled.add(scaleOf(d));
      annots.remove(i);
      doom(ref);
    }
  }
  for (const page of pages) {
    const annots = page.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) scaled.delete(scaleOf(annots.lookupMaybe(i, PDFDict)));
  }
  for (const ref of scaled) doom(ref);

  // Photo pages Redline added at the back.
  for (let i = pages.length - 1; i >= 0; i--) {
    const node = pages[i].node;
    if (!node.get(PDFName.of(PAGE_KEY))) continue;
    doomResources(node.lookupMaybe(PDFName.of('Resources'), PDFDict));
    const c = node.get(PDFName.of('Contents'));
    if (c instanceof PDFRef) { const o = ctx.lookup(c); if (o instanceof PDFArray) for (let k = 0; k < o.size(); k++) doom(o.get(k)); doom(c); }
    else if (c instanceof PDFArray) for (let k = 0; k < c.size(); k++) doom(c.get(k));
    doc.removePage(i);
    doom(pages[i].ref);
  }
  for (const ref of doomed) ctx.delete(ref);

  const vps = scales();
  return { baseBytes: await saveDoc(doc), markups: found, assets, foreign, vps, lost, writable: true, secured };
}
