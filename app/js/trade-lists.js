// The list of one trade, as a PDF, a Word document or an Excel sheet: only its own defects, only its own pins on the drawing.
//   buildLists(app, trades, { kind, sheets, others, theirs }, job) -> { lists: [{ trade, bytes, name, size, pins, at, mime, title, n }], failed: [trade] }, or null if it was stopped
//     kind    'pdf' | 'docx' | 'xlsx'                sheets  'sheets' (the real ones) | 'pictures' (one of each) | 'none'
//     others  the person's own markups that are no pin go along          theirs  the comments other people made, too
//     of      a list that is to be made once more in another way: what is new on it is what was new then
//     job     of app.work.run: it says how far it is and hears Stop
// What stands on a list is decided in list-content.js, what may be on its sheets in bare-sheets.js. Here it is put on paper.
import { docx, xlsx, DOCX_MIME, XLSX_MIME } from './office.js';
import { exportPdf, loadDoc, saveDoc } from './pdf-export.js';
import { dropPages, tidy } from './pages.js';
import { bareSheets } from './bare-sheets.js';
import { offStage } from './work.js';
import { contentOf, summaryOf, listName } from './list-content.js';
import { canvasBytes } from './assets.js';
import { PIN_STATUS, statusOf, photosOf, pinColour } from './shapes.js';
import { dueOf, daysLate, isTodo, madeAt, ofTrade } from './trades.js';
import { dayOf, dayText, dateText } from './days.js';

export { contentOf };

const firstLine = s => String(s || '').trim().split('\n')[0], restOf = s => String(s || '').trim().split('\n').slice(1).join('\n').trim();
const count = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
const CROP = 320, PX = 820;                               // points of paper across in a picture of the place, and how many dots it gets
const WHOLE = 3000;                                       // dots along the picture of a whole sheet: the lettering of an A1 can just be read
const ROOM = 60;                                          // MB the sheet in view may go on keeping while others are drawn: over that it is read again when it is zoomed
const MOST = { pc: 15e6, touch: 8e6 };                    // dots in one canvas: an iPad draws nothing at all above 16.7 million, and has to share its memory

const GAPS = 'The numbers are those of the whole drawing, so some are missing here.';
const goneWords = c => (c.gone.length ? `No longer on your list: ${c.gone.join(', ')}.` : '');
const dueWords = (m, day) => { const n = daysLate(m, day), d = dueOf(m); return d ? `Due ${dayText(d, { week: true })}${n ? `, ${count(n, 'day')} overdue` : d === day ? ', today' : ''}` : ''; };
const lookedAt = m => (statusOf(m) === 'rejected' ? `Looked at again${m.statusAt ? ` on ${dateText(m.statusAt)}` : ''}: not accepted` : '');
const sheetWords = n => (/^(page|sheet)\b/i.test(n) ? n : `Sheet ${n}`);

/**
 * What a sheet is called on a list. Its name mostly comes out of a bookmark, and in there somebody may have written about somebody: only a name whose
 * words stand on the sheet itself is given away. Without one it is the sheet's number, or which page it is.
 */
async function namesOf(app, pages) {
  const plain = s => String(s).toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), out = new Map();
  for (const p of pages) {
    const { number } = app.sheets.label(p), name = app.sheets.nameOf(p);
    if (name === number || name === `Page ${p + 1}`) { out.set(p, name); continue; }
    const on = await (await app.doc.pdf.getPage(p + 1)).getTextContent().then(t => new Set(plain(t.items.map(i => i.str).join(' ')).split(' ')), () => new Set());
    out.set(p, plain(name.replace(number, ' ')).split(' ').every(w => !w || on.has(w)) ? name : number || `Page ${p + 1}`);
  }
  return p => out.get(p);
}

/**
 * A list for each of these trades. The slow part of a dense drawing is drawing a sheet at all, not how much of it: so each sheet is drawn once for all
 * the trades, and the pictures are cut out of it.
 */
export async function buildLists(app, trades, { kind = 'pdf', sheets = 'sheets', others = false, theirs = false, of: again = null } = {}, job) {
  const at = again ? again.at : Date.now(), day = dayOf(at), lists = [], failed = [];
  const jobs = trades.map(trade => { const last = again ? again.last : (ofTrade(app.doc.trades, trade) || {}).last || null; return { trade, last, firm: ofTrade(app.job.firms(), trade) || {}, c: contentOf(app.markups, trade, last, day), pics: new Map(), whole: [] }; });
  const used = [...new Set(jobs.flatMap(j => j.c.todo.map(m => m.page)))].sort((a, b) => a - b), draws = kind !== 'xlsx' && used.length > 0, of = (draws ? used.length : 0) + trades.length;
  const nameOf = await namesOf(app, new Set(jobs.flatMap(j => [...j.c.todo, ...j.c.fixed]).map(m => m.page)));
  let bare = null;
  if (draws) {
    job.say('Taking the sheets out of the drawing', 0, of);
    if (!await job.breath()) return null;
    app.viewer.spare(ROOM);
    bare = await bareSheets(app, used, { others, theirs, breath: () => job.breath() });
    if (!bare) return null;
    if (!await pictures(app, jobs, bare, used, { whole: kind === 'docx' ? sheets !== 'none' : sheets === 'pictures' }, job, of)) return null;
  }
  for (const [i, j] of jobs.entries()) {
    job.say(`${j.trade}: list ${i + 1} of ${trades.length}`, of - trades.length + i, of);
    if (!await job.breath()) return null;
    try { lists.push(await oneList(app, j, { kind, sheets, bare, used, at, day, nameOf })); } catch (e) { console.error(e); failed.push(j.trade); }
    j.pics.clear(); j.whole = [];
  }
  return job.stopped ? null : { lists, failed };
}

async function oneList(app, j, { kind, sheets, bare, used, at, day, nameOf }) {
  const { trade, firm, c, last } = j, { me, doc } = app, now = app.job.now, r = app.prefs.report, title = `${trade} defects`, drawing = doc.name.replace(/\.pdf$/i, '');
  const head = [['Site', now.address], ['Job', now.number], ['Drawing', drawing], ['For', [firm.firm, firm.contact].filter(Boolean).join(', ')], ['From', [me.name, me.firm, me.phone, me.email].filter(Boolean).join(', ')], ['Date', dayText(day)]].filter(([, v]) => v);
  const o = { app, j, c, last, title, head, day, used, bare, sheets, nameOf, foot: [title, now.address || now.number, dayText(day)].filter(Boolean).join('  ·  '), logo: r.logo ? { bytes: Uint8Array.from(atob(r.logo.split(',')[1]), ch => ch.charCodeAt(0)), mime: 'image/png', w: r.logoW || 300, h: r.logoH || 100 } : null };
  if (kind !== 'xlsx') {
    await app.assets.load(c.todo.flatMap(photosOf));
    for (const m of c.todo) for (const id of photosOf(m)) { const a = app.assets.get(id); if (a) j.pics.get(m.id).push(await smaller(a)); }
  }
  const [bytes, mime] = kind === 'xlsx' ? [excel(o), XLSX_MIME] : kind === 'docx' ? [word(o), DOCX_MIME] : [await pdfList(o), 'application/pdf'];
  return { trade, bytes, name: listName({ job: now.number, trade, day, drawing, kind }), size: bytes.length, pins: c.todo.map(m => [m.id, m.n]), at, last, mime, title, n: c.todo.length };
}

// ---- pictures --------------------------------------------------------------------------------------
async function jpegOf(canvas, q) {
  const { width: w, height: h } = canvas;
  try { return { bytes: await canvasBytes(canvas, 'image/jpeg', q), mime: 'image/jpeg', w, h }; } finally { canvas.width = canvas.height = 1; }
}
/** A pin as it is drawn and nothing else: what it says, who said it and what layer it lies on stay behind. */
const bald = ({ id, type, p, n, k, size, color, opacity, status }, page) => ({ id, type, p, n, k, size, color, opacity, status, page });

/**
 * The picture of each place, and with `whole` of each sheet: into `pics` (pin -> [picture]) and `whole` of each job. The bare sheet lies under it, drawn
 * once for everybody; the pins of a trade are on clear pages of its own, of the same size, so that nobody sees the pins of others. One sheet after the other, and
 * each is let go before the next is read. False if it was stopped.
 */
async function pictures(app, jobs, bare, used, { whole }, job, of) {
  const { PDFLib } = app, open = [], info = new Map();
  for (const p of used) info.set(p, await app.viewer.pageInfo(p));
  const load = async bytes => { const pdf = await app.loadPdfjs(bytes, { ask: false }); open.push(pdf); return pdf; };
  try {
    const drawing = await load(bare.slice());
    // One PDF with all of them, a page for each sheet of each trade: every PDF that is open has a worker of its own, and six of those are a lot for an iPad.
    const doc = await PDFLib.PDFDocument.create(), pins = [];
    for (const j of jobs) { j.at = new Map(); for (const m of j.c.todo) { if (!j.at.has(m.page)) { j.at.set(m.page, doc.getPageCount()); doc.addPage([info.get(m.page).w, info.get(m.page).h]); } pins.push(bald(m, j.at.get(m.page))); } }
    const clear = await load(await exportPdf(PDFLib, await doc.save(), pins, { font: app.font, author: '', flatten: true, photoPages: false }));
    for (const [i, p] of used.entries()) {
      job.say(`Drawing sheet ${i + 1} of ${used.length}`, i, of);
      if (!await job.breath()) return false;
      const { w, h, k } = info.get(p), s = Math.min(PX / Math.min(w, CROP * k), Math.sqrt((app.look.pc ? MOST.pc : MOST.touch) / (w * h)));
      const sheet = await drawSheet(app, drawing, i, w, h, s, job.signal);
      /** A part of the sheet with the pins of one trade over it. */
      const cut = async (j, r, px, q) => {
        const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
        canvas.width = Math.round(r.w * px); canvas.height = Math.round(r.h * px);
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, canvas.width, canvas.height); g.imageSmoothingQuality = 'high';
        g.drawImage(sheet, r.x * s, r.y * s, r.w * s, r.h * s, 0, 0, canvas.width, canvas.height);
        const over = await app.viewer.renderRegion(j.at.get(p), r, px, { source: clear, keep: true });
        g.drawImage(over, 0, 0); over.width = over.height = 1;
        return jpegOf(canvas, q);
      };
      const cw = Math.min(w, CROP * k), ch = Math.min(h, cw * 0.62), into = (v, most) => Math.max(0, Math.min(most, v));
      try {
        for (const j of jobs) {
          for (const m of j.c.todo) if (m.page === p) j.pics.set(m.id, [await cut(j, { x: into(m.p.x - cw / 2, w - cw), y: into(m.p.y - ch / 2, h - ch), w: cw, h: ch }, s, 0.82)]);
          if (whole && j.at.has(p)) j.whole.push({ page: p, img: await cut(j, { x: 0, y: 0, w, h }, Math.min(s, WHOLE / Math.max(w, h)), 0.78) });
          if (!await job.breath()) return false;
        }
      } finally { sheet.width = sheet.height = 1; }
    }
    return true;
  } finally { for (const pdf of open) app.closePdf(pdf); }
}
/**
 * A whole sheet, drawn once and never again. For the next time pdf.js keeps every line as the browser wants it, most of what a dense sheet weighs, and what
 * is let go afterwards is only free when the browser clears up: four such sheets one after the other fill the memory as if all of them were kept.
 */
async function drawSheet(app, pdf, i, w, h, s, signal) {
  const page = await pdf.getPage(i + 1), canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * s)); canvas.height = Math.max(1, Math.round(h * s));
  const task = page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: page.getViewport({ scale: s }), background: '#ffffff', ...app.viewer.options(pdf) });
  try { for (const { operatorList } of page._intentStates.values()) if (operatorList) operatorList.pathCache = { get() {}, set() {} }; } catch { /* another pdf.js: it keeps them */ }
  try { await offStage(page, task, signal); } finally { app.viewer.letGo(page); }
  return canvas;
}
/** A photo as large as it is ever looked at in a list: a phone's own size makes a mail too large to send. Drawn anew, so that nothing the camera wrote into it goes along. */
async function smaller(a, most = 1280) {
  const s = Math.min(1, most / Math.max(a.w, a.h)), bmp = await createImageBitmap(new Blob([a.bytes], { type: a.mime })), canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  canvas.width = Math.max(1, Math.round(a.w * s)); canvas.height = Math.max(1, Math.round(a.h * s));
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return jpegOf(canvas, 0.82);
}

// ---- Excel --------------------------------------------------------------------------------------------
/** Rows to sort and to fill in; who it is for and what it says stand on a sheet of their own, so that the first one is nothing but the list. */
function excel({ c, last, title, head, day, nameOf }) {
  const on = at => (at ? { day: dayOf(at) } : ''), row = m => [m.n, nameOf(m.page), m.note || '', PIN_STATUS[statusOf(m)].label, c.fresh.includes(m) ? 'New' : '', dueOf(m) ? { day: dueOf(m) } : '', daysLate(m, day) || '', on(madeAt(m)), !isTodo(m) ? on(m.statusAt) : '', '', ''];
  const says = [summaryOf(c, last), c.gaps && GAPS, goneWords(c)].filter(Boolean);
  return xlsx([
    { name: title.slice(0, 31), filter: true, print: true, widths: [6, 30, 60, 14, 10, 13, 13, 13, 13, 18, 13], rows: [['No.', 'Sheet', 'Defect', 'Status', 'New', 'Due', 'Days overdue', 'Found', 'Fixed on', 'Done', 'Date'], ...[...c.todo, ...c.fixed].map(row)] },
    { name: 'About this list', plain: true, wrap: true, widths: [12, 90], rows: [...head, ...says.map(s => ['', s])] },
  ]);
}

// ---- Word -----------------------------------------------------------------------------------------------
function word({ app, j, c, last, title, head, day, logo, nameOf }) {
  const wide = 17, photos = m => { const list = j.pics.get(m.id).slice(1); return list.length ? { imgs: list, width: list.length > 1 ? 3.3 : 5.2 } : null; };
  const cell = m => [
    { p: firstLine(m.note) || 'No note', bold: true }, restOf(m.note) ? { p: restOf(m.note) } : null,
    { p: sheetWords(nameOf(m.page)), muted: true }, c.fresh.includes(m) ? { p: 'New on this list' } : null, dueWords(m, day) ? { p: dueWords(m, day), bold: daysLate(m, day) > 0, red: daysLate(m, day) > 0 } : null, lookedAt(m) ? { p: lookedAt(m), red: true } : null,
    photos(m), { p: 'Done: ________________  Date: __________' },
  ].filter(Boolean);
  return docx([
    ...(logo ? [{ img: logo, width: Math.min(5, (1.8 * logo.w) / logo.h) }] : []),
    { h: title, level: 0 }, { table: head.map(([k, v]) => [{ p: k, muted: true }, v]), widths: [3, wide - 3] }, { p: summaryOf(c, last), bold: true }, ...(c.gaps ? [{ p: GAPS, muted: true }] : []),
    ...(c.todo.length ? [{ table: [['No.', 'Where', 'What'], ...c.todo.map(m => [{ p: String(m.n), bold: true, size: 13 }, { img: j.pics.get(m.id)[0], width: 7.6 }, cell(m)])], header: true, whole: true, widths: [1.4, 8.1, wide - 9.5] }] : []),
    ...(c.fixed.length ? [{ h: `Fixed since the list of ${dateText(last.at)}`, level: 1 }, { table: [['No.', 'What', 'Sheet', 'Fixed'], ...c.fixed.map(m => [String(m.n), firstLine(m.note) || 'No note', nameOf(m.page), m.statusAt ? dateText(m.statusAt) : ''])], header: true, widths: [1.4, 9, 4, 3] }] : []),
    ...(c.gone.length ? [{ p: goneWords(c) }] : []),
    ...j.whole.flatMap(w => [{ pageBreak: true }, { h: nameOf(w.page), level: 1 }, { img: w.img, width: w.img.w >= w.img.h ? wide : Math.min(wide, (22 * w.img.w) / w.img.h) }]),
  ], { title, author: app.me.name || 'Redline' });
}

// ---- PDF ---------------------------------------------------------------------------------------------------
/** The sheets of one trade as they are, with its pins on them. */
async function sheetsOf(app, { c, bare, used }) {
  const { PDFLib } = app, on = new Set(c.todo.map(m => used.indexOf(m.page))), matrices = {};
  for (const i of on) matrices[i] = (await app.viewer.pageInfo(used[i])).matrix;
  const pdf = await loadDoc(PDFLib, await exportPdf(PDFLib, bare, c.todo.map(m => bald(m, used.indexOf(m.page))), { font: app.font, author: '', flatten: true, matrices, photoPages: false }));
  const pages = pdf.getPages(), out = new Map([...on].sort((a, b) => a - b).map(i => [used[i], pages[i]]));
  dropPages(PDFLib, pdf, used.map((_, i) => i).filter(i => !on.has(i)));
  return { pdf, out };
}

async function pdfList({ app, j, c, last, title, head, day, logo, used, bare, sheets, foot, nameOf }) {
  const { PDFLib, font } = app, { PDFName: { of: N } } = PDFLib, { pics } = j;
  const real = sheets === 'sheets' && c.todo.length ? await sheetsOf(app, { c, bare, used }) : null, pdf = real ? real.pdf : await PDFLib.PDFDocument.create();
  const reg = await pdf.embedFont(PDFLib.StandardFonts.Helvetica), bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 42, FOOT = 46, rgb = PDFLib.rgb, ink = rgb(0.08, 0.09, 0.11), grey = rgb(0.36, 0.4, 0.45), line = rgb(0.8, 0.82, 0.85), red = rgb(0.7, 0.12, 0.09);
  const cache = new Map();
  const embed = async im => { if (!cache.has(im)) cache.set(im, await (im.mime === 'image/png' ? pdf.embedPng(im.bytes) : pdf.embedJpg(im.bytes))); return cache.get(im); };
  // Where a place of the drawing is on the page that shows its sheet: page -> { page, at(x, y), k }.
  const sheetOf = new Map();
  for (const [p, page] of real ? real.out : []) { const info = await app.viewer.pageInfo(p); sheetOf.set(p, { page, at: (x, y) => toPdf(info.matrix, x, y), k: info.k }); }
  for (const { page: p, img } of sheets === 'pictures' ? j.whole : []) {
    const info = await app.viewer.pageInfo(p), f = 1190.55 / Math.max(info.w, info.h), page = pdf.addPage([info.w * f, info.h * f]);
    page.drawImage(await embed(img), { x: 0, y: 0, width: info.w * f, height: info.h * f });
    sheetOf.set(p, { page, at: (x, y) => ({ x: x * f, y: (info.h - y) * f }), k: info.k * f });
  }

  const pages = [];
  let page = null, y = 0;
  // Upright, whatever the drawing hands down to every page in it: 7 of 330 real ones turn them.
  const turn = () => { page = pdf.insertPage(pages.length, [W, H]); page.setRotation(PDFLib.degrees(0)); page.setCropBox(0, 0, W, H); pages.push(page); y = H - M; };
  const room = need => { if (y - need < FOOT) turn(); };
  const wrap = (f, text, size, width) => {
    const out = [];
    for (const para of font.clean(String(text ?? '')).split('\n')) {
      let cur = '';
      for (let wd of para.split(' ')) {
        // One word wider than the column (a web address, a part number): cut where it has to be.
        while (f.widthOfTextAtSize(wd, size) > width) { if (cur) { out.push(cur); cur = ''; } let n = wd.length - 1; while (n > 1 && f.widthOfTextAtSize(wd.slice(0, n), size) > width) n--; out.push(wd.slice(0, n)); wd = wd.slice(n); }
        const cand = cur ? `${cur} ${wd}` : wd;
        if (f.widthOfTextAtSize(cand, size) <= width || !cur) cur = cand; else { out.push(cur); cur = wd; }
      }
      out.push(cur);
    }
    return out;
  };
  /** Lines of text from `top` down; gives where they end. */
  const write = (lines, x, top, size, f, color) => { for (const ln of lines) { top -= size * 1.28; if (ln) page.drawText(ln, { x, y: top + size * 0.25, size, font: f, color }); } return top; };
  /** A sentence over the whole width, which goes on over the page if it has to. */
  const say = (text, size, f, color, gap) => { for (const ln of wrap(f, text, size, W - 2 * M)) { room(size * 1.28); y = write([ln], M, y, size, f, color); } y -= gap; };
  const rule = (from = M, to = W - M, at = y) => page.drawLine({ start: { x: from, y: at }, end: { x: to, y: at }, thickness: 0.6, color: line });
  const link = (from, rect, dest) => from.node.addAnnot(pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], F: 4, Dest: dest })));

  // The top of the first page.
  turn();
  let right = W - M;
  if (logo) { const s = Math.min(46 / logo.h, 150 / logo.w); right -= logo.w * s + 14; page.drawImage(await embed(logo), { x: W - M - logo.w * s, y: H - M - logo.h * s, width: logo.w * s, height: logo.h * s }); }
  y = write(wrap(bold, title, 22, right - M), M, y + 4, 22, bold, ink) - 6;
  if (logo) y = Math.min(y, H - M - 52);
  for (const [k, v] of head) { const lines = wrap(reg, v, 10.5, W - 2 * M - 60); write([k], M, y, 10.5, reg, grey); y = write(lines, M + 60, y, 10.5, reg, ink); }
  y -= 8;
  say(summaryOf(c, last), 11.5, bold, ink, 4);
  if (c.gaps) say(GAPS, 9.5, reg, grey, 2);
  if (sheetOf.size) say(`The ${sheetOf.size === 1 ? 'sheet is' : `${sheetOf.size} sheets are`} behind this list, with these pins only. Each picture is a link to its place on the sheet.`, 9.5, reg, grey, 2);
  y -= 6;

  const LW = 232, GAP = 14, RX = M + LW + GAP, RW = W - M - RX, half = (RW - 8) / 2, SIGN = 26;
  const shown = (im, w, most) => { const s = Math.min(w / im.w, most / im.h); return { w: im.w * s, h: im.h * s }; };
  for (const m of c.todo) {
    const [crop, ...photos] = pics.get(m.id), cs = shown(crop, LW, 180), late = daysLate(m, day);
    const noteLines = wrap(bold, firstLine(m.note) || 'No note', 11.5, RW - 24), rest = restOf(m.note) ? wrap(reg, restOf(m.note), 10, RW) : [];
    const facts = [[sheetWords(nameOf(m.page)), grey, reg], [c.fresh.includes(m) ? 'New on this list' : '', ink, reg], [dueWords(m, day), late ? red : ink, late ? bold : reg], [lookedAt(m), red, reg]].filter(f => f[0]).map(([t, col, f]) => [wrap(f, t, 9.5, RW), col, f]);
    const rows = [];
    for (let i = 0; i < photos.length; i += 2) rows.push(photos.slice(i, i + 2).map(p => [p, shown(p, half, 108)]));
    const textH = Math.max(20, noteLines.length * 11.5 * 1.28) + rest.length * 12.8 + facts.reduce((t, f) => t + f[0].length * 9.5 * 1.28, 0) + 8;
    const first = rows[0] ? Math.max(...rows[0].map(p => p[1].h)) : 0, need = Math.min(340, Math.max(cs.h, textH + first + SIGN) + 9);        // one with a very long note begins where there is room and goes on over the page
    room(need);
    rule(); y -= 9;
    const top = y, on = page, no = String(m.n), ns = no.length > 2 ? 8 : 10;
    page.drawImage(await embed(crop), { x: M, y: top - cs.h, width: cs.w, height: cs.h });
    page.drawRectangle({ x: M, y: top - cs.h, width: cs.w, height: cs.h, borderColor: line, borderWidth: 0.6 });
    page.drawCircle({ x: RX + 9, y: top - 8.5, size: 9, color: rgbOf(PDFLib, pinColour(m)) });
    page.drawText(no, { x: RX + 9 - bold.widthOfTextAtSize(no, ns) / 2, y: top - 8.5 - ns * 0.35, size: ns, font: bold, color: rgb(1, 1, 1) });
    let low = top - cs.h, ry = Math.min(write(noteLines, RX + 24, top, 11.5, bold, ink), top - 20);
    const over = () => { turn(); low = y; return write([`${no}, continued`], RX, y, 9.5, bold, grey) - 4; };
    for (const [t, size, f, cl] of [[rest, 10, reg, ink], ...facts.map(([t, cl, f]) => [t, 9.5, f, cl])]) for (const ln of t) { if (ry - size * 1.28 < FOOT) ry = over(); ry = write([ln], RX, ry, size, f, cl); }
    ry -= 6;
    for (const row of rows) {
      const rh = Math.max(...row.map(p => p[1].h));
      if (ry - rh < FOOT) ry = over();
      let px = RX;
      for (const [im, s] of row) { page.drawImage(await embed(im), { x: px, y: ry - s.h, width: s.w, height: s.h }); px += s.w + 8; }
      ry -= rh + 8;
    }
    // Where the one who mended it signs for it, in line with the foot of the picture if there is room.
    if (ry - SIGN < FOOT) ry = over();
    ry = Math.min(ry - SIGN + 6, Math.max(low + 3, FOOT));
    let sx = RX;
    for (const [t, w] of [['Done:', RW * 0.62], ['Date:', RW * 0.38]]) { const tw = reg.widthOfTextAtSize(t, 9.5) + 5; page.drawText(t, { x: sx, y: ry, size: 9.5, font: reg, color: ink }); page.drawLine({ start: { x: sx + tw, y: ry - 2 }, end: { x: sx + w - 8, y: ry - 2 }, thickness: 0.6, color: grey }); sx += w; }
    ry -= 4;
    const there = sheetOf.get(m.page);
    if (there) {
      const at = there.at(m.p.x, m.p.y), z = 260 * there.k, rr = 10 * there.k * (m.size || 1);
      link(on, [M, top - cs.h, M + cs.w, top], [there.page.ref, N('FitR'), at.x - z, at.y - z * 0.7, at.x + z, at.y + z * 0.7]);
      link(there.page, [at.x - rr, at.y - rr, at.x + rr, at.y + rr], [on.ref, N('XYZ'), 0, Math.min(H, top + 20), 0]);
    }
    y = Math.min(low, ry) - 11;
  }

  if (c.fixed.length) {
    room(60);
    rule();
    y = write([`Fixed since the list of ${dateText(last.at)}`], M, y - 10, 12, bold, ink) - 4;
    for (const m of c.fixed) {
      const lines = wrap(reg, firstLine(m.note) || 'No note', 10, 300);
      room(lines.length * 13 + 4);
      write([String(m.n)], M, y, 10, bold, ink); write(wrap(reg, nameOf(m.page), 10, 105).slice(0, 1), W - M - 182, y, 10, reg, grey);
      write([m.statusAt ? dateText(m.statusAt) : ''], W - M - 66, y, 10, reg, grey);
      y = write(lines, M + 28, y, 10, reg, ink) - 3;
    }
    y -= 6;
  }
  if (c.gone.length) { room(40); rule(); y -= 10; say(goneWords(c), 10, reg, ink, 0); }

  pages.forEach((p, i) => {
    const n = `${i + 1} of ${pages.length}`;
    p.drawText(wrap(reg, foot, 8.5, W - 2 * M - 60)[0], { x: M, y: 26, size: 8.5, font: reg, color: grey });
    p.drawText(n, { x: W - M - reg.widthOfTextAtSize(n, 8.5), y: 26, size: 8.5, font: reg, color: grey });
  });
  pdf.setTitle(title); pdf.setAuthor(app.me.name || app.me.firm || 'Redline'); pdf.setCreator('Redline'); pdf.setProducer('Redline'); pdf.setCreationDate(new Date()); pdf.setModificationDate(new Date());
  if (real) tidy(PDFLib, pdf);               // the sheets of the other trades went from the list of pages: now they go from the file
  return saveDoc(pdf);
}
const toPdf = ([a, b, c, d, e, f], x, y) => ({ x: a * x + c * y + e, y: b * x + d * y + f });
function rgbOf(PDFLib, hex) { const n = parseInt(hex.slice(1), 16); return PDFLib.rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }
