// Writes markups into a PDF (as real, editable PDF markups, or flattened into the page)
// and reads Redline's own markups back out of a PDF it saved earlier.
// No DOM in here: it runs the same in the browser and in Node tests.
import { lostLayers } from './ocg.js';
import { buildShapes, rotateQuarter, toMiddle, translate, SUBJECT, textPad, photosOf, statusOf, pinColour, dashPattern, PIN_STATUS, assetIds, madeNow } from './shapes.js';
import { LINE_HEIGHT } from './text.js';
import { nativeParts } from './native-measure.js';
import { readForeign, reader, refOf, refId, geoOf, shownBox } from './foreign.js';
import { keepOriginals, pdfDateOf } from './foreign-write.js';
import { readScales } from './scales.js';
import { takeOff, unmark } from './overlay-pdf.js';
import { inFile } from './overlay-keep.js';
import { countWords } from './counted.js';
import { anyTrades, tradeLine, tradesFor } from './trades.js';
import { markupFrom, symbolFrom } from './info.js';
import { addColumns, dropColumns, columnsIn, allColumns, columnData, pinWords, pinFrom } from './pin-columns.js';

const DATA_KEY = 'RedlineData';     // on the main markup: the full Redline record (JSON)
const PART_KEY = 'RedlinePart';     // on a companion markup (the cloud of a cloud + text)
const ASSETS_KEY = 'RedlineAssets'; // in the catalog: the pictures and symbols the markups use
const PAGE_KEY = 'RedlinePage';     // on a page Redline added (photo pages): the pin it belongs to
const INFO_KEY = 'RedlineInfo';     // in the catalog: what is known of the job beside the markups (JSON, info.js)
const SCALE_KEY = 'RedlineScale';   // the scale set by hand, in metres to a point: on a page its own, in the catalog the one for every page (0: none)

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
/** The PDF as bytes. Packing the objects makes a smaller file, but past this many the time it takes grows out of hand (a minute at 130 000). Form fields are drawn in fillForm. */
export const saveDoc = doc => doc.save({ updateFieldAppearances: false, objectsPerTick: 1500, useObjectStreams: doc.context.indirectObjects.size < 60000 });

/** Every object of the PDF that is led to from these. */
export function reached(PDFLib, pdf, from) {
  const { PDFRef, PDFDict, PDFArray } = PDFLib, ctx = pdf.context, seen = new Set(), todo = [...from];
  while (todo.length) {
    let v = todo.pop();
    if (v instanceof PDFRef) { if (seen.has(v)) continue; seen.add(v); v = ctx.lookup(v); }
    // What pdf-lib could not read is kept as it was written: what it leads to is in its bytes.
    if (v instanceof PDFLib.PDFInvalidObject) for (const [, n, g] of new TextDecoder('latin1').decode(v.data).matchAll(/(\d+)\s+(\d+)\s+R(?![A-Za-z])/g)) todo.push(PDFRef.of(Number(n), Number(g)));
    if (v && v.dict instanceof PDFDict) v = v.dict;
    if (v instanceof PDFArray || v instanceof PDFDict) for (const x of v instanceof PDFDict ? v.values() : v.asArray()) todo.push(x);
  }
  return seen;
}
/** Take out what nothing in the file leads to any more: a sheet that was removed leaves its drawing and its pictures behind. */
export function tidy(PDFLib, pdf) {
  const ctx = pdf.context, seen = reached(PDFLib, pdf, Object.values(ctx.trailerInfo));
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref)) ctx.delete(ref);
}
/** Does this picture have words in it? They stand there as (Hello) Tj, <48656C6C6F> Tj or [(Hel) -20 (lo)] TJ. */
function says(PDFLib, o) {
  if (!(o instanceof PDFLib.PDFRawStream) || o.dict.lookup(PDFLib.PDFName.of('Subtype')) !== PDFLib.PDFName.of('Form')) return false;
  try {
    const t = new TextDecoder('latin1').decode(PDFLib.decodePDFRawStream(o).decode());
    return /T[jJ]/.test(t) && [...t.matchAll(/([(<])([^()<>]*)[)>]/g)].some(([, kind, w]) => (kind === '(' ? /\S/.test(w) : /^[\s0]*[1-9A-Fa-f][\s0-9A-Fa-f]*$/.test(w)));
  } catch { return true; }
}
/**
 * What was said before is often still in a file: a comment that somebody deleted, the picture of a form field with the answer before. Other programs only
 * write behind it what has changed, and pdf-lib reads all of it and writes it out again. So those that nothing leads to go for good, with what only they
 * used. Everything else that is left over stays as it came.
 */
function forgetDeleted(PDFLib, pdf) {
  const { PDFName, PDFDict } = PDFLib, N = PDFName.of, ctx = pdf.context, there = new Set();
  for (const p of pdf.getPages()) { const annots = p.node.Annots(); for (const r of annots ? annots.asArray() : []) there.add(r); }
  const comment = o => o instanceof PDFDict && o.has(N('Rect')) && o.has(N('Subtype')), all = ctx.enumerateIndirectObjects().filter(([ref, o]) => !there.has(ref) && (comment(o) || (o.dict && o.dict.has(N('BBox')))));
  if (!all.length) return;
  const used = reached(PDFLib, pdf, Object.values(ctx.trailerInfo)), gone = all.filter(([ref, o]) => !used.has(ref) && (comment(o) || says(PDFLib, o))).map(([ref]) => ref);
  if (gone.length) for (const ref of reached(PDFLib, pdf, gone)) if (!used.has(ref)) ctx.delete(ref);
}

/**
 * Is a PDF that speaks of a lock really locked? The index its end points to has the last word, as in every viewer. Redline 0.5 left the old
 * index of a locked PDF, which says so, in the unlocked copy it wrote (see loadDoc). In doubt: yes.
 */
function lockedAtEnd(bytes) {
  const text = (from, n) => new TextDecoder('latin1').decode(bytes.subarray(from, from + n));
  const at = Number((/^[^]*startxref\s+(\d+)/.exec(text(Math.max(0, bytes.length - 2048), 2048)) || [])[1]), head = text(at, 40);
  const end = /^\s*xref/.test(head) ? 'startxref' : /^\s*\d+\s+\d+\s+obj/.test(head) ? 'stream' : '';
  for (let n = 4096; end; n *= 8) {
    const s = text(at, n), i = s.indexOf(end);
    if (i >= 0) return /\/Encrypt\b/.test(s.slice(0, i));
    if (at + n >= bytes.length) break;
  }
  return true;
}

/** Does this PDF carry a password, or a lock against changes? The copies Redline writes carry neither. */
export const isLocked = bytes => lockedAtEnd(bytes) && new TextDecoder('latin1').decode(bytes).includes('/Encrypt');

/**
 * Numbers as viewers take them. 1.5e-05 and --0 are against the rules, but some programs write them. pdf-lib gives up on the whole object
 * then, and on everything after it in an object stream: a font, a picture, a sheet.
 */
function readOddNumbers(PDFLib) {
  const parser = Object.getPrototypeOf(PDFLib.PDFObjectParser.prototype), read = parser.parseRawNumber;
  if (parser.oddNumbers) return;
  parser.oddNumbers = true;
  // One object that cannot be read no longer takes those packed after it along. Redline 0.5 left such ones in copies of locked PDFs.
  PDFLib.PDFObjectStreamParser.prototype.parseIntoContext = async function () {
    for (const { objectNumber, offset } of this.parseOffsetsAndObjectNumbers()) {
      const ref = PDFLib.PDFRef.of(objectNumber, 0);
      this.bytes.moveTo(this.firstOffset + offset);
      try { this.context.assign(ref, this.parseObject(ref)); } catch { /* that one is not there, as before */ }
      if (this.shouldWaitForTick()) await new Promise(done => { setTimeout(done, 0); });
    }
  };
  parser.parseRawNumber = function () {
    const b = this.bytes;
    while (b.peek() === 45 && b.peekAhead(1) === 45) b.next();
    const n = read.call(this), e = (b.peek() | 32) === 101 && /^.([-+]?\d+)/.exec(String.fromCharCode(...b.slice(b.offset(), b.offset() + 8)));
    if (!e) return n;
    b.moveTo(b.offset() + e[0].length);
    return n * 10 ** Number(e[1]);
  };
  // The words of a locked file: pdf-lib unlocks them and puts them between brackets just as they come out. A lone bracket or a backslash in
  // them ("1) Move", or the keys of the lock itself, which are any bytes at all) then spoils that object in the copy we write, and with it all
  // that is packed after it: markups, fonts, pictures. As hex they are safe.
  const objects = PDFLib.PDFObjectParser.prototype, words = objects.parseString;
  objects.parseString = function (ref) {
    const s = words.call(this, ref);
    return this.cryptoFactory && ref ? PDFLib.PDFHexString.of(Array.from(s.asString(), c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')) : s;
  };
}

/** Where a page's list of annotations is none, or has something in it that is no annotation, other programs pass over that. pdf-lib would not take the drawing at all. */
function tidyLists({ PDFName, PDFArray, PDFDict, PDFNull }, doc) {
  const key = PDFName.of('Annots'), is = o => !!o && o !== PDFNull;
  try {
    for (const { node } of doc.getPages()) {
      const raw = node.get(key), list = doc.context.lookup(raw);
      if (list instanceof PDFArray) { for (let i = list.size() - 1; i >= 0; i--) { const o = list.lookup(i); if (is(o) && !(o instanceof PDFDict)) list.remove(i); } }
      else if (list instanceof PDFDict) node.set(key, doc.context.obj([raw]));
      else if (is(list)) node.delete(key);
    }
  } catch { /* whoever asks for the pages is told what is wrong with them */ }
  return doc;
}

export async function loadDoc(PDFLib, bytes, password) {
  readOddNumbers(PDFLib);
  try {
    return tidyLists(PDFLib, await PDFLib.PDFDocument.load(bytes, { updateMetadata: false, parseSpeed }));
  } catch (e) {
    if (!/encrypt/i.test(String(e && e.message))) throw e;
    // "Secured" PDFs usually open without a password: unlock with the empty one unless one was given.
    const locked = lockedAtEnd(bytes);
    const doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false, parseSpeed, ...(locked ? { password: password || '' } : { ignoreEncryption: true }) }), ctx = doc.context;
    delete ctx.trailerInfo.Encrypt;
    // The index of a packed file is not locked itself. pdf-lib unlocks it all the same, cannot read what comes out and keeps the object as it
    // was. Written out again it says that the new file is locked, and the next one to read that "unlocks" what is not.
    const { PDFName, PDFInvalidObject } = PDFLib, isIndex = o => (o instanceof PDFInvalidObject ? /\/Type\s*\/XRef\b/.test(new TextDecoder('latin1').decode(o.data)) : !!o.dict && o.dict.get(PDFName.of('Type')) === PDFName.of('XRef'));
    for (const [ref, o] of ctx.enumerateIndirectObjects()) if (isIndex(o)) ctx.delete(ref);
    doc.wasSecured = locked;
    return tidyLists(PDFLib, doc);
  }
}

// Coordinates are kept to a hundredth of a point; those of a measurement finer, since at 1:500 that hundredth is 2 mm.
// The drawing scale (mpp) is a small number that must stay exact.
const rounder = n => (k, v) => (typeof v === 'number' && k !== 'mpp' ? Math.round(v * n) / n : v);
const roundJson = rounder(100), roundFine = rounder(1e5);
const utf8 = s => new TextEncoder().encode(s);

/** The words that go with a symbol or a pin in the file. */
const wordsOf = m => (m.type === 'pin' ? pinWords(m) : (m.rs && m.says) || m.name || m.says || '');           // a review stamp says who and when, not only its title

/**
 * Form fields can be on a page without being on the PDF's list of its fields: copying a page from another PDF does not put them there. An
 * answer cannot be written into those, so they go on the list. On pages that are `added`, a field whose name is in use here (or is one of
 * `used`) gets a number after it: fields of one name share one answer. Gives the fields that were put on the list.
 */
export function listFields(PDFLib, pdf, added = [], used = []) {
  const { PDFName, PDFDict, PDFArray, PDFRef, PDFHexString } = PDFLib, N = PDFName.of, ctx = pdf.context, tops = new Map();
  const nameOf = d => { const t = d instanceof PDFDict ? d.lookup(N('T')) : null; return t && t.decodeText ? t.decodeText() : null; };
  const form = pdf.catalog.lookup(N('AcroForm')), had = form instanceof PDFDict ? form.lookup(N('Fields')) : null, on = new Set(had instanceof PDFArray ? had.asArray() : []);
  for (const p of pdf.getPages()) {
    const annots = p.node.Annots();
    for (const a of annots ? annots.asArray() : []) {
      const w = ctx.lookup(a);
      if (!(w instanceof PDFDict) || w.lookup(N('Subtype')) !== N('Widget')) continue;
      let ref = a, d = w;
      for (let n = 0, up; n < 30 && !on.has(ref) && (up = d.get(N('Parent'))) instanceof PDFRef && ctx.lookup(up) instanceof PDFDict; n++) { ref = up; d = ctx.lookup(up); }
      // A signature that was given is for the file it was given in: here it would only be reported as broken.
      if (!(ref instanceof PDFRef) || on.has(ref) || nameOf(d) === null || (d.lookup(N('FT')) === N('Sig') && d.has(N('V')))) continue;
      w.set(N('P'), p.ref);
      tops.set(ref, { d, isNew: added.includes(p) });
    }
  }
  // One that pdf-lib cannot read (no type, a box that is not in the file any more) stays off the list: it would stop every export at it.
  for (const ref of tops.keys()) try { for (const [f] of PDFLib.PDFAcroForm.fromDict(ctx.obj({ Fields: [ref] })).getAllFields()) if (f.getWidgets) f.getWidgets(); } catch { tops.delete(ref); }
  if (!tops.size) return [];
  const { Fields } = pdf.catalog.getOrCreateAcroForm().normalizedEntries(), taken = new Set([...[...on].map(r => nameOf(ctx.lookup(r))), ...used]);
  for (const [ref, { d, isNew }] of tops) {
    const own = nameOf(d);
    let name = own;
    for (let n = 2; isNew && taken.has(name); n++) name = `${own} ${n}`;
    if (name !== own) d.set(N('T'), PDFHexString.fromText(name));
    taken.add(name);
    Fields.push(ref);
  }
  return [...tops.values()].map(t => t.d);
}

/** Is there a comment on this page? A link is none, nor is the lettering of AutoCAD (see search.js), and a form field is only drawn when somebody typed into the form. */
const commented = ({ PDFName, PDFDict, PDFString, PDFHexString }) => page => {
  const annots = page.node.Annots(), lettering = d => { const t = d.lookup(PDFName.of('T')); return (t instanceof PDFString || t instanceof PDFHexString) && t.decodeText() === 'AutoCAD SHX Text'; };
  return !!annots && annots.asArray().some((_, i) => { const d = annots.lookup(i), sub = d instanceof PDFDict && d.lookup(PDFName.of('Subtype')); return !!sub && sub !== PDFName.of('Link') && sub !== PDFName.of('Widget') && !lettering(d); });
};

/** What is hidden in a form is out of it before it is made part of the pages: pdf-lib draws every field, also one that nobody was meant to see. */
function bareForm(PDFLib, doc, fields) {
  const { PDFName, PDFDict, PDFNumber } = PDFLib, N = PDFName.of, unseen = d => { const F = d.lookup(N('F')), n = F instanceof PDFNumber ? F.asNumber() : 0; return !!(n & 2) || (n & 36) === 32; };
  for (const f of fields) for (let w = f.acroField.getWidgets(), i = w.length - 1; i >= 0; i--) if (unseen(w[i].dict)) f.acroField.removeWidget(i);
  for (const p of doc.getPages()) {
    const annots = p.node.Annots();
    for (let i = annots ? annots.size() - 1 : -1; i >= 0; i--) { const d = annots.lookup(i); if (d instanceof PDFDict && d.lookup(N('Subtype')) === N('Widget') && unseen(d)) annots.remove(i); }
  }
}

/** Write the form answers into the PDF's own fields. */
function fillForm(PDFLib, doc, values, font, flatten) {
  let form, fields;
  try { listFields(PDFLib, doc); } catch (e) { console.warn('form fields not looked for', e && e.message); }
  try { form = doc.getForm(); } catch { return; }
  fields = form.getFields();
  const answers = new Map(Object.entries(values || {}));
  for (const f of fields) {
    let name = '';
    try {
      name = f.getName();
      if (!answers.has(name)) continue;
      const v = answers.get(name);
      if (f instanceof PDFLib.PDFTextField) {
        const text = v == null || v === '' ? '' : font.clean(String(v));
        if (text && f.isMultiline()) {
          // Left to itself the lettering grows to fill the box. Keep it at a reading size, smaller only if it must be to fit.
          const w = f.acroField.getWidgets()[0], r = w && w.getRectangle();
          if (r) {
            let size = 12;
            while (size > 6 && font.wrap(text, size, Math.max(size, r.width - 6)).length * size * 1.2 + 6 > r.height) size -= 0.5;
            if (!f.acroField.getDefaultAppearance()) f.acroField.setDefaultAppearance('/Helv 0 Tf 0 g');        // its lettering is set for the whole form, or for a group of fields
            f.setFontSize(size);
          }
        }
        f.setText(text || undefined);
        f.acroField.dict.delete(PDFLib.PDFName.of('RV'));          // the answer before, with its lettering: Acrobat would go on showing that one
      }
      else if (f instanceof PDFLib.PDFCheckBox) { if (v) f.check(); else f.uncheck(); }
      else if (f instanceof PDFLib.PDFRadioGroup) { if (v) f.select(String(v)); else f.clear(); }
      else if (f instanceof PDFLib.PDFDropdown || f instanceof PDFLib.PDFOptionList) { if (v) f.select(String(v)); else f.clear(); }
    } catch (e) { console.warn('form field not written:', name, e && e.message); }
  }
  // Field by field, not all at once in save(): pdf-lib stops at one that is not in order, and then nothing could be saved.
  const undrawn = [];
  for (const f of fields) {
    try { if (f.needsAppearancesUpdate()) f.defaultUpdateAppearances(form.getDefaultFont()); }
    catch (e) { console.warn('form field not drawn:', e && e.message); undrawn.push(f); }
  }
  if (!flatten) return;
  try { bareForm(PDFLib, doc, fields); } catch (e) { console.warn('hidden form fields not looked for', e && e.message); }
  try {
    for (const f of undrawn) form.acroForm.removeField(f.acroField);          // nothing of it can go on the page: its box stays as it is
    form.flatten({ updateFieldAppearances: false });
  } catch (e) { console.warn('form not flattened', e && e.message); }
}

/** A markup of Redline's that was changed in another program is that program's now, for good. Redline's own record of it still holds what it said before, where nobody sees it. */
function dropStale(PDFLib, page) {
  const { PDFName, PDFDict, PDFString, PDFHexString } = PDFLib, key = PDFName.of(DATA_KEY), annots = page.node.Annots();
  for (let i = 0; annots && i < annots.size(); i++) try {
    const d = annots.lookupMaybe(i, PDFDict), raw = d && d.lookupMaybe(key, PDFString, PDFHexString), at = raw && d.lookupMaybe(PDFName.of('M'), PDFString, PDFHexString);
    if (raw && (at ? at.decodeText() : '') !== JSON.parse(raw.decodeText()).fp.d) d.delete(key);
  } catch { /* no record of Redline's */ }
}

/**
 * opts: { font, author, flatten, matrices, password, assets, form, photoPages, title, docId, info }
 *   font        from text.js makeFont()
 *   matrices    optional per-page view→PDF matrices (from the viewer); worked out from the page if absent
 *   assets      get(id) → { id, kind: 'vec' | 'img', w, h, items | bytes + mime, alpha }
 *   form        { fieldName: value } answers typed into the PDF's form fields
 *   photoPages  add a page at the back for each pin's photo (default true)
 *   registry    the markups the PDF came with (app.doc.revu, see foreign.js): what is in it but not in `markups` was deleted
 *   trades      the person's list of trades, for Revu to choose from in the column of the pins
 *   docId       the drawing's identity (hex); written as the PDF's ID if the file has none, so later saves stay recognisable
 *   info        { job: { number, address, rev }, trades: { Electrical: { firm: its name, last, before, saved } } } or null: what goes along so that the next
 *               device knows it, in the editable copy of the whole drawing only. Never a contact, an e-mail or a phone number: whoever hands it in sees to that
 */
export async function exportPdf(PDFLib, baseBytes, markups, opts = {}) {
  const { PDFString, PDFHexString, PDFName } = PDFLib;
  const { font, author = 'Redline', flatten = false, matrices = null, password, assets = null, form = null, photoPages = true, title = '', docId = null, registry = null, info = null } = opts;
  const doc = await loadDoc(PDFLib, baseBytes, password);
  const ctx = doc.context;
  if (docId && /^[0-9a-f]{8,}$/i.test(docId) && !ctx.trailerInfo.ID) ctx.trailerInfo.ID = ctx.obj([PDFHexString.of(docId), PDFHexString.of(docId)]);
  const pages = doc.getPages();
  for (const p of pages) { p.node.delete(PDFName.of(PAGE_KEY)); unmark(PDFLib, p); }       // a photo page or one with an overlay that is still in here is a page like any other
  for (const p of pages) dropStale(PDFLib, p);
  const helv = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' }));
  let helvBold = null;              // only in files that use it
  const gsRefs = new Map();
  const leads = new Map();          // group id → the markup that stands for the group
  const date = madeNow();
  const asset = id => (assets && id ? assets.get(id) : null) || null;

  // Is anything in it about to be drawn onto its pages, or hidden on them? If not, a flattened copy has everything the drawing came with, untouched.
  const answers = !!form && Object.keys(form).length > 0, clears = flatten && (answers || pages.some(commented(PDFLib)));
  if (answers) fillForm(PDFLib, doc, form, font, flatten);

  // Markups the drawing came with: what was not touched stays as it is, the rest is moved, replaced or taken out.
  const matrixOf = i => (matrices && matrices[i]) || viewToPdfMatrix(pages[i].getRotation().angle, pages[i].getCropBox());
  const theirs = registry && Object.keys(registry).length || markups.some(m => m.review || m.talk)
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

  // Flattened, everything is drawn in the order it lies in. What is not in the list (locked ones, say) keeps its place, as in an editable copy.
  const burn = flatten ? theirs || keepOriginals(PDFLib, doc, null, [], { author, date, matrixOf, flat: true }) : null;
  const refsOfTheirs = m => { const e = registry && registry[m.id]; return e && !e.own ? [e.ref, ...(e.also || [])] : []; };
  let todo = markups;
  if (burn) {
    const of = new Map(markups.flatMap(m => refsOfTheirs(m).map(id => [id, m]))), met = new Set(), left = new Map(pages.map(p => [p, []]));
    for (const m of markups) if (pages[m.page]) left.get(pages[m.page]).push(m);
    todo = [...burn.all].flatMap(([id, { page }]) => {
      const m = of.get(id);
      if (!m) return [id];
      return met.has(m) ? [] : (met.add(m), left.get(page).splice(0, 1));
    }).concat(...left.values());
  }
  const rank = new Map(), heads = new Set();       // annotation → its place in the list; the main one of each markup
  const place = (main, all) => { const n = heads.size; heads.add(main); for (const r of all) rank.set(r, n); };
  // Trade, date and status in columns of their own: only in a drawing that has any, so that others are written as they always were.
  const columns = !flatten && anyTrades(markups) ? addColumns(PDFLib, doc, tradesFor(opts.trades, markups), markups) : null;
  const shared = new Map(), share = (key, make) => { if (!shared.has(key)) shared.set(key, ctx.register(make())); return shared.get(key); };

  for (const m of todo) {
    if (typeof m === 'string') { burn.flatten([m]); continue; }
    const page = pages[m.page];
    if (!page) continue;
    const plan = theirs && theirs.plan.get(m.id);
    if (plan === 'keep') {
      const mine = refsOfTheirs(m);
      if (flatten) burn.flatten(mine); else { place(mine[0], mine); theirs.finish(m, refOf(PDFLib, mine[0]), page, false); }
      continue;
    }
    const M = matrixOf(m.page);
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const shapes = buildShapes(m, font, assets);
    // Measurements and counts are written the way Revu writes its own; everything else part by part.
    const parts = (!flatten && nativeParts(m, shapes, { font })) || shapes.parts;
    if (!parts.length) continue;          // of a kind that is not known here, out of the backup of a later Redline: it stays on this device
    const mainIdx = parts.some(p => p.main) ? parts.findIndex(p => p.main) : parts.length - 1;
    const refs = parts.map((p, i) => (plan && i === mainIdx ? plan.ref : ctx.nextRef()));
    if (!flatten) place(refId(refs[mainIdx]), refs.map(refId));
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
        const note = part.kind === 'count' ? countWords(m) || part.total : part.kind === 'legend' ? part.text : wordsOf(m);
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
      const cols = columns && m.type === 'pin' ? columnData(m, columns) : m.cols;
      if (isMain && cols) d.BSIColumnData = cols.map(t => PDFHexString.fromText(String(t || '')));
      const oc = m.oc ? refOf(PDFLib, m.oc) : null, layer = oc && ctx.lookup(oc);
      if (layer instanceof PDFLib.PDFDict && /^\/OC(G|MD)$/.test(String(layer.get(PDFName.of('Type'))))) d.OC = oc;
      if (isMain) {
        // What was said about it goes into the file as replies of their own (foreign-write.js). They are the only copy from then on, so that what is done to them in Revu counts.
        const { talk, ...bare } = m, kept = talk ? bare : m;
        const record = { v: 1, m: plan && m.mpp ? { ...kept, ownScale: true } : kept, fp: { d: date, r: rect, n: parts.length, v: M.map(v => Math.round(v * 1e4) / 1e4) } };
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

  // What lies over what: as in the list. The rest (links, replies, locked ones) stay where they are.
  if (!flatten) for (const page of pages) {
    const annots = page.node.Annots(), slots = [];
    for (let i = 0; annots && i < annots.size(); i++) { const ref = annots.get(i), id = ref instanceof PDFLib.PDFRef ? refId(ref) : ''; if (rank.has(id)) slots.push({ i, ref, n: rank.get(id), main: heads.has(id) }); }
    if (slots.filter(s => s.main).every((s, k, a) => !k || a[k - 1].n < s.n)) continue;
    slots.slice().sort((a, b) => a.n - b.n).forEach((s, k) => annots.set(slots[k].i, s.ref));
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
      // Some drawings turn or crop every page that does not say otherwise: this one says so.
      const box = pg.getCropBox();
      if (pg.getRotation().angle) pg.setRotation(PDFLib.degrees(0));
      if (box.x || box.y || Math.abs(box.width - W) > 0.01 || Math.abs(box.height - H) > 0.01) pg.setCropBox(0, 0, W, H);
      if (!flatten) pg.node.set(PDFName.of(PAGE_KEY), PDFHexString.fromText(m.id));
      let y = H - mg - 16;
      const head = `Photo ${m.n}${part}`, state = `${statusOf(m) !== 'open' ? `  ·  ${PIN_STATUS[statusOf(m)].label}` : ''}${tradeLine(m) ? `  ·  ${tradeLine(m)}` : ''}`;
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
  if (!columns) dropColumns(PDFLib, doc);
  if (info && !flatten) doc.catalog.set(PDFName.of(INFO_KEY), PDFHexString.fromText(JSON.stringify(info))); else if (doc.catalog.has(PDFName.of(INFO_KEY))) doc.catalog.delete(PDFName.of(INFO_KEY));
  if (opts.scale) {
    const set = (d, v) => { if (v == null) d.delete(PDFName.of(SCALE_KEY)); else d.set(PDFName.of(SCALE_KEY), PDFLib.PDFNumber.of(v)); };
    pages.forEach((p, i) => set(p.node, opts.scale.pages[i]));
    set(doc.catalog, opts.scale.def || 0);
  }
  if (clears) tidy(PDFLib, doc); else forgetDeleted(PDFLib, doc);          // what is no longer to be seen is not in it either: the file of a drawn comment, what another program took out and left behind
  return saveDoc(doc);
}

/** The scales set by hand, as they were when Redline wrote the file: { def, pages }, or null if it does not say. */
function scaleIn(PDFLib, doc, pages) {
  const N = PDFLib.PDFName.of(SCALE_KEY), read = d => { const v = d.lookup(N), n = v && v.asNumber ? v.asNumber() : NaN; return n >= 0 && n < 1000 ? n : null; };
  try {
    const def = read(doc.catalog), out = { def: def || null, pages: {} };
    pages.forEach((p, i) => { const v = read(p.node); if (v != null) out.pages[i] = v; });
    return def == null && !Object.keys(out.pages).length ? null : out;
  } catch { return null; }
}

/** What Redline wrote down of the job, as it stands there; null if the file does not say. Whoever takes it asks infoFrom (info.js) what of it can be used. */
function infoIn(PDFLib, doc) {
  try { const v = doc.catalog.lookup(PDFLib.PDFName.of(INFO_KEY)), o = v ? JSON.parse(v.decodeText()) : null; return o && typeof o === 'object' ? o : null; } catch { return null; }
}

const textOfObj = v => { try { return v.decodeText(); } catch { return ''; } };

/**
 * Pull Redline's own markups out of a PDF so they can be edited again, and read everybody else's.
 * `have` = the pictures and symbols this device has, by id. A symbol whose drawing is neither there nor in the file (its sheet was put
 * into another PDF, say) stays the markup in the file, which still shows it.
 * Returns { baseBytes, markups, assets, writable, secured, error }:
 *   baseBytes  the PDF without those markups and without the photo pages Redline added
 *   assets     pictures and symbols the markups use: [{ id, kind, w, h, items | bytes + mime, alpha }]
 *   by         the name each of those markups has in the file, by id: another person may have made it in Redline (app.me.credit)
 *   foreign    { markups, registry } made elsewhere: read, but left in the file (see foreign.js)
 *   lockedTalk what was said about markups that are locked (see foreign.js)
 *   vps        the scales written into the drawing, page by page (see scales.js)
 *   scale      the scales set by hand in Redline, { def, pages }, or null if the file does not say
 *   info       what Redline wrote down of the job, { job, trades }, or null if the file does not say (info.js)
 *   lost       layers in the file that its list of layers leaves out (see ocg.js)
 *   over       the overlays in it, if Redline wrote it with those: { over, files, changed } (see overlay-keep.js), else null
 *   writable   false if the file cannot be written to (viewing still works)
 *   secured    true if the author locked the PDF against changes (the export will be an unlocked copy)
 */
export async function importPdf(PDFLib, bytes, password, have = null) {
  const { PDFName, PDFDict, PDFString, PDFHexString, PDFRef, PDFRawStream, PDFArray } = PDFLib;
  let doc;
  try {
    doc = await loadDoc(PDFLib, bytes, password);
  } catch (e) {
    return { baseBytes: bytes, markups: [], assets: [], writable: false, error: String((e && e.message) || e) };
  }
  const ctx = doc.context;
  let off = false, laid = null;     // sheets with an overlay that Redline put in are out again, and what lay on them is known
  try { laid = await inFile(PDFLib, doc); } catch (e) { console.warn('the overlay in this PDF could not be read', e && e.message); laid = { stay: new Set(doc.getPages()), over: () => null }; }          // then its pages stay in: nothing is lost
  try { off = takeOff(PDFLib, doc, laid ? laid.stay : undefined); } catch (e) { console.warn('the pages with an overlay stay in', e && e.message); }
  const pages = doc.getPages();
  const found = [], ids = new Set(), by = new Map(), owner = new Map(), store = doc.catalog.lookupMaybe(PDFName.of(ASSETS_KEY), PDFDict);
  const known = m => assetIds(m).every(id => (store && store.has(PDFName.of(id))) || (have && have.has(id)));
  let pins = 0;                     // pins with photos, whatever became of them
  const textOf = (d, key) => {
    const v = d.lookupMaybe(PDFName.of(key), PDFString, PDFHexString);
    return v ? v.decodeText() : null;
  };

  // A markup can be several annotations: a cloud and its note, each tick of a count. All of them must be as they were written,
  // and no tick may have been added.
  // Sheet by sheet: a sheet that was copied in another program has its own of each.
  const written = new Map(), added = new Set(), on = (page, id) => `${page.ref} ${id}`;
  for (const page of pages) {
    const annots = page.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) {
      const d = annots.lookupMaybe(i, PDFDict);
      if (!d) continue;
      const part = textOf(d, PART_KEY);
      if (part) written.set(on(page, part), [...(written.get(on(page, part)) || []), { d, at: textOf(d, 'M'), status: d.has(PDFName.of('StateModel')) }]);
      else if (d.get(PDFName.of('IT')) === PDFName.of('PolygonCount') && !d.has(PDFName.of(DATA_KEY)) && d.get(PDFName.of('IRT')) instanceof PDFRef) added.add(d.get(PDFName.of('IRT')).toString());
    }
  }
  // Did Revu leave everything about a symbol but its place as Redline wrote it? If not (a comment, a column, a layer, a lock, a turn), it stays the way it is in the file.
  // A pin in a file with our columns is still the pin when only its comment or what stands in the columns is another: that is what they are there for.
  const plain = t => t.replace(/\r\n?/g, '\n').trim(), columns = columnsIn(PDFLib, doc), ownColumns = allColumns(columns);
  const asWritten = (d, m) => {
    const a = reader(PDFLib, ctx, d), cols = a.texts('BSIColumnData'), oc = a.ref('OC'), pin = m.type === 'pin' && ownColumns;
    return Math.abs(a.num('CA', 1) - (m.opacity ?? 1)) < 0.01 && !(a.num('Rotation', 0) % 360) && !(a.num('F', 0) & 162) && !a.bool('Locked')
      && (pin || plain(a.text('Contents')) === plain(wordsOf(m))) && plain(a.text('Subj')) === plain(m.subj || (m.type === 'stamp' && m.name) || SUBJECT[m.type])
      && (oc ? refId(oc) : '') === (m.oc || '') && (pin || String(cols && cols.some(Boolean) ? cols : '') === String(m.cols || ''));
  };
  const partsOf = (page, id) => written.get(on(page, id)) || [];
  const whole = (page, id, fp, ref) => { const list = partsOf(page, id).filter(p => !p.status); return list.every(p => p.at === fp.d) && (!fp.n || list.length === fp.n - 1) && !added.has(String(ref)); };
  /** The page may have been turned or cropped in another program since the record was written: what is in it goes along. `was` = the page's matrix then. */
  const follow = (m, page, was, d) => {
    const { V, rotation } = geoOf(page.getRotation().angle, shownBox(page)), at = V([was[4], was[5]]);
    const from = [0, 90, 180, 270].find(t => viewToPdfMatrix(t, { x: 0, y: 0, width: 0, height: 0 }).slice(0, 4).every((v, k) => Math.abs(v - was[k]) < 1e-3));
    if (from === undefined || (from === rotation && Math.hypot(...at) < 0.02)) return;
    // Where the middle of its box was, in the page as it was then.
    const a = reader(PDFLib, ctx, d), R = a.nums('Rect'), e = (m.box && a.nums('RD')) || [0, 0, 0, 0], x = (R[0] + e[0] + R[2] - e[2]) / 2 - was[4], y = (R[1] + e[1] + R[3] - e[3]) / 2 - was[5];
    const mid = toMiddle(m, { x: was[0] * x + was[1] * y, y: was[2] * x + was[3] * y, w: 0, h: 0 });
    for (let q = from; q % 360 !== rotation; q += 90) rotateQuarter(m, 0, 0, mid);
    translate(m, at[0], at[1]);
  };
  const groupOn = new Map(), groups = new Set();       // sheet and group → its name now, and all of those: no name is on two sheets

  pages.forEach(page => {
    const annots = page.node.Annots();
    if (!annots) return;
    for (let i = 0; i < annots.size(); i++) {
      const d = annots.lookupMaybe(i, PDFDict);
      if (!d) continue;
      const raw = textOf(d, DATA_KEY);
      if (!raw) continue;
      try {
        const rec = JSON.parse(raw);
        if (!markupFrom(rec.m)) continue;          // whoever wrote it, Redline did not: it stays the annotation it is
        // With files or actions Revu hung on it, it stays the markup in the file: they have no place in a record.
        const hung = d.has(PDFName.of('Attachments')) || d.has(PDFName.of('BSIActions'));
        // Only take it back if nothing else has touched it since we wrote it.
        const rect = d.lookup(PDFName.of('Rect')).asArray().map(n => n.asNumber());
        const same = !hung && textOf(d, 'M') === rec.fp.d && rect.every((v, k) => Math.abs(v - rec.fp.r[k]) < 0.5);
        const pageIdx = pages.indexOf(page), R0 = rec.fp.r, pin = rec.m && rec.m.type === 'pin';
        if (pin && photosOf(rec.m).length) pins++;
        // A symbol or a pin somebody only moved in Revu is still what it was: it goes on being counted, and has its photos.
        const slid = !same && !hung && rec.m && (rec.m.type === 'stamp' || pin) && rec.fp.n === 1 && Math.abs(rect[2] - rect[0] - R0[2] + R0[0]) < 0.05 && Math.abs(rect[3] - rect[1] - R0[3] + R0[1]) < 0.05 && asWritten(d, rec.m);
        if (!(same || slid) || !rec.m || !rec.m.id || (have && !pin && !known(rec.m)) || !whole(page, rec.m.id, rec.fp, annots.get(i))) continue;
        const seen = slid && pin && ownColumns ? reader(PDFLib, ctx, d) : null, edited = seen ? pinFrom(rec.m, { cols: seen.texts('BSIColumnData'), words: seen.text('Contents'), at: columns, when: seen.text('M') }) : rec.m;
        if (!edited) continue;
        const m = { ...edited, page: pageIdx };
        if (rec.fp.v) follow(m, page, rec.fp.v, d);
        if (slid) { const { V } = geoOf(page.getRotation().angle, { x: 0, y: 0, width: 0, height: 0 }), p = V([0, 0]), q = V([rect[0] - R0[0], rect[1] - R0[1]]); translate(m, q[0] - p[0], q[1] - p[1]); }
        if (ids.has(m.id)) {                          // the sheet was copied in another program: the copy's markups are markups of their own
          let n = 2; while (ids.has(`${rec.m.id}.${n}`)) n++;
          m.id = `${rec.m.id}.${n}`;
        }
        if (m.group) {
          const key = on(page, m.group);
          if (!groupOn.has(key)) { let g = m.group; for (let n = pageIdx; groups.has(g); n++) g = `${m.group}.${n}`; groupOn.set(key, g); groups.add(g); }
          m.group = groupOn.get(key);
        }
        found.push(m);
        ids.add(m.id);
        const name = textOf(d, 'T');
        if (name) by.set(m.id, name);
        owner.set(d, m.id);
        for (const p of partsOf(page, rec.m.id)) owner.set(p.d, m.id);      // only now: the parts of one that was changed on a copied sheet stay in the file with it
      } catch { /* not ours, or damaged: leave it alone */ }
    }
  });
  const secured = !!doc.wasSecured;
  // A photo page goes if its pin is back with its photos: it is put in again on export. If the pin was changed, flattened or deleted
  // elsewhere, that page may be the only place its photo is left, so it stays, as a page like any other; and so does one somebody
  // has put markups on. Files from before do not say whose page it is, but the photo on it is the stored one: they go if the pins that
  // are back have that photo as many times. Where even that cannot be seen, every pin has to be back.
  const back = new Map(found.filter(m => m.type === 'pin' && photosOf(m).length && known(m)).map(m => [m.id, photosOf(m)]));
  const stored = new Map(store ? store.entries().map(([name, ref]) => [String(ref), name.decodeText()]) : []);
  const photoPages = pages.filter(p => p.node.get(PDFName.of(PAGE_KEY))).map(p => {
    const v = p.node.lookup(PDFName.of(PAGE_KEY)), named = v instanceof PDFHexString || v instanceof PDFString, a = p.node.Annots(), res = p.node.Resources(), pics = !named && res && res.lookupMaybe(PDFName.of('XObject'), PDFDict);
    const seen = pics ? pics.values().map(ref => stored.get(String(ref))).filter(Boolean) : [];
    return { p, marked: !!(a && a.size()), pin: named ? v.decodeText() : null, photo: seen.length === 1 ? seen[0] : null };
  });
  const again = [...back.values()].flat(), shown = photoPages.map(x => x.photo), times = (list, id) => list.filter(x => x === id).length;
  for (const { p, marked, pin, photo } of photoPages) {
    if (marked || !(pin !== null ? back.has(pin) : photo ? times(again, photo) >= times(shown, photo) : pins && back.size === pins)) p.node.delete(PDFName.of(PAGE_KEY));
  }
  const kept = pages.filter(p => !p.node.get(PDFName.of(PAGE_KEY)));     // page numbers as they will be once our photo pages go
  for (const m of found) m.page = kept.indexOf(pages[m.page]);
  const extra = pages.length - kept.length;
  // Before anything is taken out: a reply made in Revu to one of Redline's markups is found through that markup.
  const ours = new Map([...owner].filter(([, id]) => ids.has(id)));
  let foreign = { markups: [], registry: {} };
  const place = new Map(), order = new Map();      // what lies over what: annotation → how many lie under it, and the same for each markup
  for (const page of kept) {
    const annots = page.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) {
      const ref = annots.get(i), n = place.size, id = ours.get(annots.lookupMaybe(i, PDFDict));
      place.set(ref instanceof PDFRef ? refId(ref) : n, n);
      if (id && !order.has(id)) order.set(id, n);
    }
  }
  try { foreign = readForeign(PDFLib, doc, kept, { ours, taken: ids }); } catch (e) { console.warn('the markups in this PDF could not be read', e && e.message); }
  // A count cannot point at the rest of its group in the file (see exportPdf): it goes where they went.
  const joined = foreign.joined || new Map(), went = new Map(found.filter(m => m.group && joined.has(m.id)).map(m => [`${m.page} ${m.group}`, joined.get(m.id)]));
  for (const m of found) {
    const g = joined.get(m.id) || (m.type === 'count' && went.get(`${m.page} ${m.group}`));
    if (g) m.group = g;
    const e = foreign.registry[m.id], last = e && e.review;
    if (last && m.type !== 'pin' && !(m.review && m.review.at >= last.at)) { if (last.state === 'None') delete m.review; else m.review = last; }
    if (e) delete e.review;
  }
  delete foreign.joined;
  const { lockedTalk = [] } = foreign;
  delete foreign.lockedTalk;
  for (const [id, e] of Object.entries(foreign.registry)) if (!e.own) order.set(id, place.get(e.ref));
  foreign.order = order;
  const scales = () => { try { return readScales(PDFLib, doc); } catch (e) { console.warn('scales not read', e && e.message); return null; } };
  const scale = scaleIn(PDFLib, doc, kept), info = infoIn(PDFLib, doc);
  let lost = null;
  try { lost = lostLayers(PDFLib, doc); } catch (e) { console.warn('layers not looked for', e && e.message); }
  const over = off && laid ? laid.over(p => kept.indexOf(p)) : null;
  if (!found.length && !store && !extra && !off && !info) return { baseBytes: bytes, markups: [], by, assets: [], foreign, lockedTalk, vps: scales(), scale, info, lost, writable: true, secured };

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
          if (symbolFrom(j)) assets.push({ id, kind: 'vec', w: j.w, h: j.h, items: j.items });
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

  // What is grouped with one of Redline's points at another member that stays, or at nothing.
  const RT = PDFName.of('RT'), IRT = PDFName.of('IRT'), GROUP = PDFName.of('Group'), up = d => (d.get(RT) === GROUP && d.get(IRT) instanceof PDFRef ? d.get(IRT) : null);
  for (const page of pages) {
    const annots = page.node.Annots(), heads = new Map();
    for (let i = 0; annots && i < annots.size(); i++) {
      const d = annots.lookupMaybe(i, PDFDict), first = d && !ours.has(d) && up(d);
      if (!first || !ours.has(ctx.lookup(first))) continue;
      let to = first;
      for (let n = 0, next; n < 50 && ours.has(ctx.lookup(to)) && (next = up(ctx.lookup(to))); n++) to = next;
      if (ours.has(ctx.lookup(to))) { if (!heads.has(String(to))) heads.set(String(to), annots.get(i)); to = heads.get(String(to)); }
      if (to === annots.get(i)) for (const k of ['IRT', 'RT', 'GroupNesting']) d.delete(PDFName.of(k)); else d.set(IRT, to);
    }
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
  // What stays keeps what it uses: a symbol, note or highlight somebody moved in Revu shares its picture, font or strength with ours.
  const seen = new Set(), spare = o => {
    for (const todo = [o]; todo.length;) {
      let v = todo.pop();
      if (v instanceof PDFRef) { if (seen.has(v)) continue; seen.add(v); doomed.delete(v); v = ctx.lookup(v); }
      if (v && v.dict instanceof PDFDict) v = v.dict;
      if (v instanceof PDFArray) todo.push(...v.asArray());
      else if (v instanceof PDFDict) for (const [k, x] of v.entries()) if (k !== PDFName.of('Parent') && k !== PDFName.of('P')) todo.push(x);
    }
  };
  for (const page of doc.getPages()) {
    spare(page.node.Resources());
    const annots = page.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) { const d = annots.lookupMaybe(i, PDFDict); if (d) spare(d.get(PDFName.of('AP'))); }
  }
  for (const ref of doomed) ctx.delete(ref);
  doc.catalog.delete(PDFName.of(INFO_KEY));

  const vps = scales();
  return { baseBytes: await saveDoc(doc), markups: found, by, assets, foreign, lockedTalk, vps, scale, info, lost, over, writable: true, secured };
}
