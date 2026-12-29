// The sheets of a drawing for somebody who is to see nothing of anybody else. Everything here works by what may stay, not by what has to go: a program
// nobody thought of can hang a name on any part of a PDF.
//   bareSheets(app, pages, { others, theirs, breath }) -> the bytes of a PDF with these pages only, in this order, without any pin on them; null once breath() gives false
// What comes off, in this order: the comments of others (unless `theirs`), Redline's own markups (with `others` those that are no pin are drawn into
// the sheet again), what the drawing says of its job, attachments, bookmarks, links that lead nowhere, and what lies on layers that are switched off.
// No DOM in here, and nothing of the app but what is asked of it.
import { exportPdf, loadDoc, saveDoc } from './pdf-export.js';
import { destinations, dropPages, reached, tidy } from './pages.js';
import { reader, refId, refOf } from './foreign.js';
import { asOnScreen, droppingHidden, droppingMarks, hiddenOnes } from './off-layers.js';

const HIDDEN = 2, NO_VIEW = 32;                          // bits of /F
const CATALOG = ['Type', 'Pages', 'Version', 'OCProperties', 'OutputIntents'];
const PAGE = ['Type', 'Parent', 'Resources', 'MediaBox', 'CropBox', 'BleedBox', 'TrimBox', 'ArtBox', 'Rotate', 'Contents', 'Group', 'UserUnit', 'Annots'];
const PAGES = ['Type', 'Parent', 'Kids', 'Count', 'Resources', 'MediaBox', 'CropBox', 'Rotate'];
const FORM = ['Type', 'Subtype', 'FormType', 'BBox', 'Matrix', 'Resources', 'Group', 'OC', 'Length', 'Filter', 'DecodeParms'];
const IMAGE = ['Type', 'Subtype', 'Width', 'Height', 'BitsPerComponent', 'ColorSpace', 'Decode', 'Interpolate', 'ImageMask', 'Mask', 'SMask', 'SMaskInData', 'Matte', 'Intent', 'OC', 'Length', 'Filter', 'DecodeParms'];
const LAYER = ['Type', 'Name', 'Intent', 'Usage'], USAGE = ['View', 'Print', 'Export'], LAYERS = ['BaseState', 'ON', 'OFF', 'Intent', 'AS'];
export const NO_COMMENT = ['Popup', 'FileAttachment', 'Sound', 'Movie', 'Screen', 'RichMedia', '3D'];           // what is no comment, or cannot be drawn: a paper clip without its file is of no use to anybody
export const isClip = m => m.type === 'ext' && m.why === 'an attached file';          // the same, as Redline has it in its own list
const WORDS = ['Registry', 'Ordering', 'CharSet', 'Panose', 'FontFamily', 'OutputCondition', 'OutputConditionIdentifier', 'RegistryName'];          // what is said in a PDF in words and has to be: how letters are found, how it is printed
const NEVER = ['Metadata', 'PieceInfo', 'AF', 'OPI', 'Alternates', 'StructParent', 'StructParents', 'LastModified', 'Measure', 'PtData', 'SourceModified'];         // on whatever they hang

export async function bareSheets(app, used, { others = false, theirs = false, breath = async () => true } = {}) {
  const { PDFLib } = app, doc = app.doc, at = new Map(used.map((p, i) => [p, i])), matrices = {};
  for (const p of used) matrices[at.get(p)] = (await app.viewer.pageInfo(p)).matrix;
  const pdf = await loadDoc(PDFLib, doc.bytes, doc.password), all = pdf.getPages(), refs = e => [e.ref, ...(e.also || [])].filter(Boolean), move = m => ({ ...m, page: at.get(m.page) });
  const wasPin = m => { const e = (doc.revu || {})[m.id]; return !!e && refs(e).some(r => isPin(PDFLib, pdf.context, pdf.context.lookup(refOf(PDFLib, r)))); };
  const shown = app.markups.filter(m => m.type !== 'pin' && !isClip(m) && at.has(m.page) && (app.me.wrote(m) ? others : theirs) && !wasPin(m)), registry = {}, stay = new Set(), known = new Set();
  for (const e of Object.values(doc.revu || {})) for (const r of refs(e)) known.add(r);
  // A comment that was not touched is drawn into the sheet as the program that made it has drawn it: known by what it was when the file was read.
  for (const m of shown) { const e = (doc.revu || {})[m.id]; if (!e || e.own) continue; registry[m.id] = { ...move({ ...e, page: m.page }), was: e.was && { ...e.was, page: e.was.page === m.page ? at.get(m.page) : -1 } }; for (const r of refs(e)) stay.add(r); }

  if (!await breath()) return null;             // each of these steps takes a second or more where a drawing is large
  asOnScreen(PDFLib, pdf, doc.layers);          // what one sees is what goes out, on the sheets as in the pictures
  for (const p of used) takeOff(PDFLib, pdf, all[p], { stay, known, theirs });
  dropPages(PDFLib, pdf, all.map((_, i) => i).filter(i => !at.has(i)));
  tidy(PDFLib, pdf);
  await app.assets.load(app.assets.idsOf(shown));
  const less = await saveDoc(pdf);
  if (!await breath()) return null;
  const out = await exportPdf(PDFLib, less, shown.map(move), { font: app.font, author: '', flatten: true, matrices, assets: app.assets, form: doc.form, photoPages: false, registry });
  if (!await breath()) return null;
  const flat = await loadDoc(PDFLib, out);
  if (!await breath()) return null;
  if (!await clean(PDFLib, flat, breath)) return null;
  return saveDoc(flat);
}

/** One of Redline's pins. Changed in another program it comes back as a comment, and may still be of another trade: whose it is, nobody can tell from it. */
function isPin(PDFLib, ctx, d) {
  if (!(d instanceof PDFLib.PDFDict)) return false;
  const r = reader(PDFLib, ctx, d);
  if (r.name('Subtype') === 'Stamp' && r.name('Name') === 'Pin') return true;
  try { return JSON.parse(r.text('RedlineData')).m.type === 'pin'; } catch { return false; }
}

/** Whatever lies on a sheet and is neither part of it nor asked for. A field of a form that is hidden stays hidden: later on they are all drawn into the sheet. */
function takeOff(PDFLib, pdf, page, { stay, known, theirs }) {
  const { PDFName, PDFDict, PDFRef } = PDFLib, ctx = pdf.context, annots = page.node.Annots(), isOff = hiddenOnes(PDFLib, pdf), OC = PDFName.of('OC');
  for (let i = annots ? annots.size() - 1 : -1; i >= 0; i--) {
    const ref = annots.get(i), d = ctx.lookup(ref), id = ref instanceof PDFRef ? refId(ref) : '', r = d instanceof PDFDict ? reader(PDFLib, ctx, d) : null, kind = r && r.name('Subtype'), hidden = !!r && (!!(r.num('F', 0) & (HIDDEN | NO_VIEW)) || (!!isOff && d.has(OC) && isOff(d.get(OC))));
    if (kind === 'Link') continue;
    if (kind === 'Widget') { if (hidden) d.set(PDFName.of('AP'), ctx.obj({ N: ctx.register(ctx.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1] })) })); continue; }
    // Locked ones, and those Redline cannot read, are comments like the others. What AutoCAD hangs over its lettering is none, and a reply is never shown.
    const said = r && !hidden && !NO_COMMENT.includes(kind) && !(r.ref('IRT') && r.name('RT') !== 'Group') && r.text('T') !== 'AutoCAD SHX Text' && !isPin(PDFLib, ctx, d);
    if (id && (stay.has(id) || (theirs && said && !known.has(id)))) continue;
    annots.remove(i);
  }
}

/** False if it was stopped. */
async function clean(PDFLib, pdf, breath) {
  const { PDFName, PDFDict, PDFArray, PDFRef, PDFNumber, PDFNull, PDFStream, PDFRawStream, PDFString, PDFHexString } = PDFLib, N = PDFName.of, ctx = pdf.context, pages = pdf.getPages();
  const only = (d, keys) => { for (const k of d.keys()) if (!keys.includes(k.decodeText())) d.delete(k); };
  // What was filled in on the sheet is part of it.
  try { pdf.getForm().flatten({ updateFieldAppearances: false }); } catch (e) { console.warn('the form fields are left out', e && e.message); }

  // Links: only those between these sheets, and of each no more than where it is and where it leads.
  const { goes, rawOf } = destinations(PDFLib, pdf), here = new Set(pages.map(p => String(p.ref))), plain = v => v instanceof PDFNumber || v instanceof PDFName || v === PDFNull;
  const links = pages.map(p => {
    const list = p.node.Annots(), out = [];
    for (let i = 0; list && i < list.size(); i++) {
      const d = list.lookup(i), rect = d instanceof PDFDict && d.lookup(N('Subtype')) === N('Link') ? d.lookup(N('Rect')) : null, raw = rect && rawOf(d), to = raw && goes(raw);
      if (rect instanceof PDFArray && to && here.has(String(to.ref)) && to.how.every(plain)) out.push(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect.asArray().map(v => ctx.lookup(v)), Border: [0, 0, 0], F: 4, Dest: [to.ref, ...to.how] }));
    }
    return out;
  });
  pages.forEach((p, i) => { p.node.delete(N('Annots')); if (links[i].length) p.node.set(N('Annots'), ctx.obj(links[i].map(d => ctx.register(d)))); });

  only(pdf.catalog, CATALOG);
  ctx.trailerInfo.Info = ctx.register(ctx.obj({})); delete ctx.trailerInfo.ID;
  if (!await layers(PDFLib, pdf, only, breath)) return false;
  for (const _ of droppingMarks(PDFLib, pdf)) if (!await breath()) return false;
  tidy(PDFLib, pdf);
  const isWords = v => v instanceof PDFString || v instanceof PDFHexString, isLayer = d => d instanceof PDFDict && [N('OCG'), N('OCMD')].includes(d.lookup(N('Type')));
  const each = v => {
    if (v instanceof PDFStream) v = v.dict;
    if (v instanceof PDFArray) { for (const x of v.asArray()) if (!(x instanceof PDFRef)) each(x); return; }
    if (!(v instanceof PDFDict)) return;
    const type = v.lookup(N('Type')), kind = v.lookup(N('Subtype')), names = v.lookup(N('Properties'));
    if (kind === N('Form')) only(v, FORM); else if (kind === N('Image')) only(v, IMAGE); else if (type === N('Page')) only(v, PAGE); else if (type === N('Pages')) only(v, PAGES);
    for (const k of NEVER) v.delete(N(k));
    if (!isLayer(v)) for (const [k, x] of v.entries()) if (isWords(ctx.lookup(x)) && !WORDS.includes(k.decodeText())) v.delete(k);
    if (names instanceof PDFDict) for (const k of names.keys()) if (!isLayer(names.lookup(k))) names.set(k, ctx.obj({}));          // what a mark goes by, if it is no layer
    for (const x of v.values()) if (!(x instanceof PDFRef)) each(x);
  };
  for (const [ref, o] of ctx.enumerateIndirectObjects()) { each(o); if (o instanceof PDFRawStream) { const pic = plainPicture(PDFLib, o); if (pic) ctx.assign(ref, pic); } }
  tidy(PDFLib, pdf);
  return true;
}

/** A picture in the drawing without what the camera or the scanner wrote into it: where it was taken, when, by whom, a small picture of its own. Not one dot of it changes. Null if it is as it should be. */
function plainPicture(PDFLib, o) {
  const { PDFName, PDFArray, PDFRawStream, decodePDFRawStream } = PDFLib, N = PDFName.of, f = o.dict.lookup(N('Filter')), all = f instanceof PDFArray ? f.asArray() : f ? [f] : [], last = all.at(-1);
  const bare = last === N('DCTDecode') || last === N('DCT') ? plainJpeg : last === N('JPXDecode') ? plainJpx : null;
  if (!bare) return null;
  try {
    const d = o.dict.clone(), p = d.lookup(N('DecodeParms')), parms = p instanceof PDFArray ? p.asArray() : [];
    if (all.length < 2) { const b = bare(o.contents); return b && PDFRawStream.of(d, b); }
    // Packed once more on top of it, as some programs do: unpacked first.
    const outer = o.dict.clone(); outer.set(N('Filter'), o.dict.context.obj(all.slice(0, -1)));
    if (parms.length) outer.set(N('DecodeParms'), o.dict.context.obj(parms.slice(0, -1)));
    const b = bare(decodePDFRawStream(PDFRawStream.of(outer, o.contents)).decode());
    if (!b) return null;
    d.set(N('Filter'), last); if (parms.length && parms.at(-1)) d.set(N('DecodeParms'), parms.at(-1)); else d.delete(N('DecodeParms'));
    return PDFRawStream.of(d, b);
  } catch (e) { console.warn('a picture is left as it is', e && e.message); return null; }
}
const joined = list => { const all = new Uint8Array(list.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of list) { all.set(p, i); i += p.length; } return all; };
const begins = (b, i, s) => { for (let k = 0; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) return false; return true; };
/** A JPEG with nothing in it but what draws it, and nothing behind its end. Null if there was nothing else, or if it is not written as it should be. */
export function plainJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const out = [b.subarray(0, 2)]; let i = 2, cut = false;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) i++;                                              // some programs fill up with these
    const id = b[i + 1], end = i + 2 + (b[i + 2] << 8 | b[i + 3]);
    if (id === 0xd9) { out.push(b.subarray(i, i + 2)); return cut || i + 2 < b.length ? joined(out) : null; }
    if (!(end <= b.length)) return null;
    const app = id >= 0xe0 && id <= 0xef, keep = !app ? id !== 0xfe : (id === 0xe0 && begins(b, i + 4, 'JFIF\0') && end === i + 18) || (id === 0xe2 && begins(b, i + 4, 'ICC_PROFILE\0')) || (id === 0xee && begins(b, i + 4, 'Adobe'));          // how its colours are to be read
    if (keep) out.push(b.subarray(i, end)); else cut = true;
    i = end;
    if (id !== 0xda) continue;
    const from = i;                                                             // the picture itself, up to the next mark
    for (;;) { i = b.indexOf(0xff, i); if (i < 0) return cut ? joined([...out, b.subarray(from)]) : null; const c = b[i + 1]; if (c === 0 || (c >= 0xd0 && c <= 0xd7)) i += 2; else if (c === 0xff) i++; else break; }
    out.push(b.subarray(from, i));
  }
  return cut ? joined(out) : null;
}
/** The same for JPEG 2000: a row of boxes, of which only some are the picture. */
export function plainJpx(b) {
  if (!begins(b, 4, 'jP  ')) return hushed(b, true);                                  // no boxes, only the picture
  const out = [], v = new DataView(b.buffer, b.byteOffset, b.byteLength); let i = 0, cut = false;
  while (i + 8 <= b.length) {
    const n = v.getUint32(i), long = n === 1 ? v.getUint32(i + 8) * 2 ** 32 + v.getUint32(i + 12) : n, end = n ? i + long : b.length;
    if (end < i + 8 || end > b.length) return null;
    if (['jP  ', 'ftyp', 'rreq', 'jp2h', 'jpch', 'jplh', 'jp2c'].some(k => begins(b, i + 4, k))) {
      const at = i + (long === n ? 8 : 16), quiet = begins(b, i + 4, 'jp2c') ? hushed(b.subarray(at, end)) : null;
      if (quiet) { out.push(b.subarray(i, at), quiet); cut = true; } else out.push(b.subarray(i, end));
    } else cut = true;
    i = end;
  }
  return cut || i < b.length ? joined(out) : null;
}

/** The remarks in the picture itself, before the first tile and in the head of each, made blank, and what is behind its end. Their room stays: the lengths and the places written in there are still right. */
function hushed(b, alone = false) {
  if (b[0] !== 0xff || b[1] !== 0x4f) return null;
  const c = b.slice(), two = i => (c[i] << 8) | c[i + 1]; let i = 2, tile = 0, said = false;
  const blank = (from, to, v) => { for (let k = from; k < to; k++) if (c[k] !== v) { c[k] = v; said = true; } };
  while (i + 4 <= c.length && c[i] === 0xff) {
    if (c[i + 1] === 0xd9) { if (alone && i + 2 < c.length) return c.subarray(0, i + 2); blank(i + 2, c.length, 0); break; }
    if (c[i + 1] === 0x93) { if (!tile || tile < i) break; i = tile; continue; }                    // the dots of the tile: on to the next one
    const end = i + 2 + two(i + 2);
    if (end < i + 4 || end > c.length) break;
    if (c[i + 1] === 0x90) { const n = two(i + 6) * 65536 + two(i + 8); tile = n ? i + n : 0; }      // none written: it is the last one, up to the end
    if (c[i + 1] === 0x64) blank(i + 6, end, 32);
    i = end;
  }
  return said ? c : null;
}

/** What is switched off is gone, and nobody is told what the other layers were called: Layer 1, Layer 2. */
async function layers(PDFLib, pdf, only, breath) {
  try { for (const _ of droppingHidden(PDFLib, pdf)) if (!await breath()) return false; } catch (e) { console.warn('hidden layers stay, and stay hidden', e && e.message); }
  const { PDFName, PDFDict, PDFArray, PDFHexString } = PDFLib, N = PDFName.of, ctx = pdf.context, props = pdf.catalog.lookup(N('OCProperties'));
  pdf.catalog.delete(N('OCProperties'));
  const list = props instanceof PDFDict ? props.lookup(N('OCGs')) : null, conf = props instanceof PDFDict ? props.lookup(N('D')) : null;
  if (!(list instanceof PDFArray)) return true;
  const there = reached(PDFLib, pdf, [pdf.catalog.get(N('Pages'))]), used = list.asArray().filter(r => there.has(r) && ctx.lookup(r) instanceof PDFDict);          // those of the sheets that stay
  if (!used.length) return true;
  used.forEach((r, i) => {
    const d = ctx.lookup(r), usage = d.lookup(N('Usage'));
    only(d, LAYER); d.set(N('Name'), PDFHexString.fromText(`Layer ${i + 1}`));
    if (usage instanceof PDFDict) only(usage, USAGE);
  });
  const d = conf instanceof PDFDict ? conf : ctx.obj({}), sift = o => { for (const k of ['ON', 'OFF', 'OCGs']) { const v = o.lookup(N(k)); if (v instanceof PDFArray) o.set(N(k), ctx.obj(v.asArray().filter(r => used.includes(r)))); } };
  only(d, LAYERS); sift(d);
  const as = d.lookup(N('AS'));
  if (as instanceof PDFArray) for (const x of as.asArray()) { const e = ctx.lookup(x); if (e instanceof PDFDict) sift(e); }
  pdf.catalog.set(N('OCProperties'), ctx.obj({ OCGs: used, D: d }));
  return true;
}
