// Drawing set check: reads every title block of the open drawing, or of many PDFs, and says what does not add up.
//   app.setcheck.open()              the box: the last result, or the open drawing if it is a set, else it asks for the PDFs
//   app.setcheck.read(files, name)   reads PDFs: [{ name, getFile() → File, handle, once }]. `once`: what getFile gives is what was there when it was chosen
//   app.setcheck.go(row, finding)    shows that sheet, with a finding its title block and the bar at the foot of the drawing
//   app.setcheck.now                 what was read last: { rows, check, read, copies, source, at, … }, or null. It is gone with Redline
// What it knows is in blockread.js (one title block), setrules.js (the set) and setlist.js (the Excel file), all without a DOM. The worst it
// can do is to say "Nothing found" over a set it could not read, so what was read and what was not stands above everything else.
import { icon } from './icons.js';
import { readScales, shxItems } from './scales.js';
import { readSheets, calm } from './sheets.js';
import { ago, today } from './days.js';
import { getDoc } from './store.js';
import { noteItems, shelve, markOf } from './blockread.js';
import { readSet, checkSet, withoutCopies, listed, dayIn, revIn, whatWasRead, byLevel, saidFirst, saidRead, saidRevs, saidList } from './setrules.js';
import { setSheets, scaleText, usualOf, OF_THE_SET } from './setlist.js';
import { xlsx, XLSX_MIME } from './office.js';

const VIEWS_UP_TO = 12e6;          // bytes: reading the views of CAD takes a second pass over the file, too long for a big one
const SETS_KEPT = 40, BLOCKS_KEPT = 60;         // so many sets keep what was marked as fine, so many title blocks what was said of them
const SHEETS_SHOWN = 6;            // buttons for so many sheets of one finding, the rest behind "+ 12"
const PICTURES = 3;                // title blocks side by side, and cards at a time
const FIELDS = [['number', 'Number'], ['title', 'Title'], ['rev', 'Revision'], ['date', 'Date']];
const n = (k, one, more = `${one}s`) => `${k} ${k === 1 ? one : more}`;
const small = t => (t ? t.charAt(0) + t.slice(1).toLowerCase() : '');
const bare = name => name.replace(/\.pdf$/i, '');
const MAY_BE = one => `${one ? 'It' : 'They'} may be damaged or need a password.`, IN_USE = one => `Another program may be writing ${one ? 'it, or it has' : 'them, or they have'} changed since ${one ? 'it was' : 'they were'} chosen.`;
const svg = d => `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
/** Beside a value that did not come out of the title block. */
const SIGNS = { bookmark: ['From the bookmark', svg('M4.500 2.500h7v11L8 10.500l-3.500 3z')], file: ['From the file name', svg('M3.500 1.500h6l3 3v10h-9zM9.500 1.500v3h3')] };

export function initSetCheck(app) {
  const { h, toast, openSheet, closeSheet, redraw } = app.ui, stage = app.el.stage;
  let now = null;                  // what was read last
  let box = null;                  // the inside of the box while it is open
  let away = false;                // the box goes, but the check goes on: to a sheet, or to the finished Excel file
  let job = null;                  // the reading that is under way

  // ---- reading ------------------------------------------------------------------
  /** The words of one page, ready for the rules. `pdf` may be the open drawing or one opened only for this. */
  async function readPage(pdf, i) {
    const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 }), t = vp.transform;
    const [text, annots] = [await page.getTextContent(), await app.annotsOf(i, pdf)];
    const items = text.items.filter(it => it.str && it.str.trim()).map(it => {
      const a = it.transform, m = [t[0] * a[0] + t[2] * a[1], t[1] * a[0] + t[3] * a[1], t[0] * a[2] + t[2] * a[3], t[1] * a[2] + t[3] * a[3]];
      return { str: it.str, font: it.fontName, x: t[0] * a[4] + t[2] * a[5] + t[4], y: t[1] * a[4] + t[3] * a[5] + t[5], w: it.width, size: Math.hypot(m[2], m[3]), ang: Math.atan2(m[1], m[0]) };
    });
    return { w: vp.width, h: vp.height, ready: shelve({ w: vp.width, h: vp.height, items: [...items, ...noteItems(annots, t)], shx: shxItems(annots, t) }) };
  }
  /** All pages of one PDF. `tell(page, of)` before each. Null if the reading was called off. A page that cannot be read is still a sheet of the set. */
  async function readPdf(pdf, { file, src, vps }, wanted, tell = () => {}) {
    const names = await readSheets(pdf, wanted).catch(() => null), single = pdf.numPages === 1, out = [];
    for (let i = 0; i < pdf.numPages; i++) {
      tell(i + 1, pdf.numPages);
      if (!await job.breath() || !wanted()) return null;
      const p = await readPage(pdf, i).catch(e => { console.warn('page not read', e && e.message); return { w: 1000, h: 700, lost: true, ready: shelve({ w: 1000, h: 700, items: [], shx: [] }) }; });
      if (!wanted()) return null;
      out.push({ ...p, file, src, single, page: i, vps: vps && vps[i], book: names && { code: names.codes[i], name: names.names[i] } });
    }
    return out;
  }
  /** One reading, in the box and in turn with whatever else takes long. Stop, or closing the box, leaves the result from before. `of`: the drawing it is about, if that is an open one. */
  async function reading(read, of = null) {
    const slot = h('div', { class: 'set-work' }), was = app.doc;
    let got = null;
    if (leaving) await leaving;
    try {
      got = await app.work.run('Reading the drawing set', async j => { job = j; put(slot); app.ui.guard(); live.textContent = ''; return read(() => job === j && !j.stopped); }, { into: slot, of });
      if (got && !got.problem) judge(got);
    } catch (e) { console.error(e); got = { problem: 'The sheets could not be read.' }; } finally { job = null; }
    if (got && got.problem) return ask(got.problem);
    if (got) { show(); if (box) { app.ui.guard(); live.textContent = [...box.querySelectorAll('.set-sum')].map(p => p.textContent).join('. '); } return; }          // said once, for whoever does not see that it is done
    if (box && of && app.doc === was && app.doc.pdf !== of) return readOpen();          // pages were turned, added or taken out meanwhile
    if (box && now) show(); else if (box) closeSheet();
  }

  function readOpen() {
    const doc = app.doc, pdf = doc && doc.pdf;
    if (!doc) return ask();
    return reading(async wanted => {
      const was = stateOf(doc), pages = await readPdf(pdf, { file: doc.name, src: 0, vps: doc.vps }, () => wanted() && app.doc === doc && doc.pdf === pdf, (i, of) => job.say(`Reading sheet ${i} of ${of}`, i - 1, of));
      return pages && { pages, failed: [], busy: [], gone: [], large: [], unseen: [], newer: await newerFile(doc), files: null, doc: doc.id, source: bare(doc.name), was, at: Date.now() };
    }, pdf);
  }
  /** The pages as they are: they change when some are turned, added or taken out, not when the drawing is saved with its markups. */
  const sums = new WeakMap(), stateOf = ({ id, bytes }) => { if (!sums.has(bytes)) sums.set(bytes, app.sumOf(bytes)); return `${id} ${sums.get(bytes)}`; };

  /**
   * Was the file of an open drawing written anew by something else since it was opened here? What is read then is the drawing from before, and nobody who has
   * just plotted it would think so. Only where the browser gives the file without asking the person.
   */
  async function newerFile(doc) {
    const file = doc.handle;
    if (!file || !doc.fileTime) return false;
    try {
      if (!await app.files.answers(file) || (file.queryPermission && await file.queryPermission() !== 'granted')) return false;
      const there = await file.getFile();
      return there.lastModified !== doc.fileTime && (doc.srcSum ? app.sumOf(new Uint8Array(await there.arrayBuffer())) !== doc.srcSum : there.size !== doc.srcSize);
    } catch { return false; }                                                        // moved or renamed: what is open is all there is
  }

  /**
   * One PDF after the other: of each only the words near its title block are kept, so that hundreds of them fit. `unseen`: folders that were left alone,
   * `dir`: the folder they are all from, which is looked through again before they are read again.
   */
  function readFiles(files, source, { unseen = [], dir = null } = {}) {
    files = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const readEach = async (worker, wanted) => {
      const pages = [], failed = [], busy = [], gone = [], large = [], prints = new Set();
      for (let src = 0; src < files.length; src++) {
        job.say(`Reading ${files[src].name}, ${src + 1} of ${files.length}`, src, files.length);
        let pdf = null;
        try {
          const bytes = new Uint8Array(await (await files[src].getFile()).arrayBuffer());
          prints.add(app.sumOf(bytes));
          pdf = await app.loadPdfjs(bytes, { ask: false, worker });
          const got = await readPdf(pdf, { file: files[src].name, src, vps: await viewsIn(bytes) }, wanted);
          if (got) pages.push(...got);
          if (bytes.length > VIEWS_UP_TO) large.push(files[src].name);
        } catch (e) { console.warn('PDF not read', e && e.message); (e && e.name === 'NotFoundError' ? gone : e && e.name === 'NotReadableError' ? busy : failed).push(files[src].name); }
        finally { if (pdf) app.closePdf(pdf); }
        if (!wanted()) return null;
      }
      const one = files.length === 1;
      if (!pages.length) return { problem: failed.length ? `${one ? 'This PDF could not' : 'None of these PDFs could'} be read. ${MAY_BE(one)}` : busy.length ? `${one ? 'This PDF' : 'These PDFs'} could not be read just now. ${IN_USE(one)}` : gone.length ? `${one ? 'This PDF is' : 'These PDFs are'} no longer there.` : 'There is no PDF there.' };
      return { pages, failed, busy, gone, large, unseen, files, dir, prints, opened: new Set(), source, at: Date.now() };
    };
    // One thread of pdf.js for all of them: to start one takes ten times as long as to read a sheet.
    return reading(wanted => { const worker = new app.pdfjs.PDFWorker(); worker.promise.catch(() => {}); return readEach(worker, wanted).finally(() => worker.destroy()); });
  }
  async function viewsIn(bytes) {
    if (bytes.length > VIEWS_UP_TO) return null;
    try { return readScales(app.PDFLib, await app.PDFLib.PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true })); } catch { return null; }
  }
  /** The rules, over what was read, which then is what the box shows. Done again when somebody says that something is not read right from a title block. */
  function judge(set = now) {
    const wrong = Object.fromEntries(blocks().filter(b => !b.ok).map(b => [b.mark, b.wrong || []])), { rows, copies } = withoutCopies(readSet(set.pages, { wrong }));
    for (const r of rows) r.mark = r.design ? markOf(r.design) : null;
    const u = usualOf(rows), key = (u.job || u.project || set.source).toUpperCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 60);
    // A name of digits only would always stand first among the names of an object, and be taken for the oldest.
    Object.assign(set, { rows, copies, check: checkSet(rows, copies, [...set.failed, ...set.busy]), read: whatWasRead(rows, set.failed.length + set.busy.length, set.gone.length), key: /^\d+$/.test(key) ? `#${key}` : key });
    now = set;
    stepBar(null);                                                                 // it was about a finding of the reading before
  }

  // ---- choosing the PDFs ----------------------------------------------------------
  const many = h('input', { type: 'file', id: 'file-set', accept: 'application/pdf,.pdf', multiple: true, hidden: true });
  document.body.append(many);
  many.addEventListener('change', () => {
    const files = [...many.files].filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
    many.value = '';
    if (files.length) read(files.map(f => ({ name: f.name, getFile: async () => f, once: true })), namesOf(files));
  });
  const namesOf = files => (files.length === 1 ? bare(files[0].name) : `${files.length} PDFs`);
  /** On a PC the browser gives the files themselves, so that they can be read again once the drawings are mended; elsewhere what they were when they were chosen. */
  async function pickPdfs() {
    if (!app.files.canPick) return many.click();
    let files;
    try { files = await window.showOpenFilePicker({ types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }], multiple: true }); } catch (e) { if (e && e.name === 'AbortError') return; return many.click(); }
    if (files.length) return read(files.map(f => ({ name: f.name, handle: f, getFile: () => f.getFile() })), namesOf(files));
  }
  const canFolder = typeof window.showDirectoryPicker === 'function', PUT_ASIDE = /supers|archive|\bold\b/i;
  /** The PDFs in a folder. Only if there are none are the folders inside it looked into, without what was put aside as superseded. What was left alone is said. */
  async function pickFolder() {
    let dir;
    try { dir = await window.showDirectoryPicker(); } catch (e) { if (e && e.name === 'AbortError') return; return ask('The browser was not allowed to read that folder.'); }
    return readFolder(dir);
  }
  async function readFolder(dir) {
    const found = [], inside = [], unseen = [];
    const walk = async (d, list, deep) => {
      const dirs = [];
      for await (const e of d.values()) if (e.kind === 'directory') dirs.push(e); else if (/\.pdf$/i.test(e.name)) list.push({ name: e.name, handle: e, getFile: () => e.getFile() });
      for (const e of dirs) if (deep && !found.length && !PUT_ASIDE.test(e.name)) await walk(e, inside, deep - 1).catch(x => { console.warn('folder not read', x && x.message); unseen.push(e.name); }); else unseen.push(e.name);
    };
    try { await walk(dir, found, 3); } catch (e) { console.warn('folder not read', e && e.message); return ask(`${dir.name} could not be read.`); }
    if (!found.length && !inside.length) return ask(`There is no PDF in ${dir.name}.`);
    return readFiles(found.length ? found : inside, dir.name, { unseen, dir });
  }
  const read = (files, source) => readFiles(files, source);
  const chosenOnce = () => !!now.files && now.files.some(f => f.once);
  /** The same sheets once more, as they are now: a folder may have others by now, and what was chosen on an iPad is a copy, which never changes. */
  async function readAgain() {
    if (now.dir) return readFolder(now.dir);
    if (chosenOnce()) return pickPdfs();
    if (now.files) return read(now.files, now.source);
    if (!await bringBack()) return;
    return readOpen();
  }

  /** The drawing as it was plotted since, beside the one that is open, or in its place where nothing was marked up in that. */
  async function openNewer() {
    const file = app.doc.handle;
    leaveFor(() => closeSheet({ soft: true }));
    await app.files.openHandle(file).catch(e => { console.warn('not opened', e && e.message); toast(`${now.source} could not be opened`); });
    if (app.doc && !belongs(app.doc)) return readOpen();
    show();
  }

  // ---- what was said before: which findings are fine, which title blocks are read right -----------
  // Kept in the preferences by project, not by file: the next issue of the set comes as another PDF, and what was fine still is.
  const fineNow = () => (now && app.prefs.setFine && app.prefs.setFine[now.key]) || [], isFine = id => fineNow().includes(id);
  function setFine(id, on) {
    const all = { ...(app.prefs.setFine || {}) }, list = fineNow().filter(x => x !== id);
    delete all[now.key];
    if (on) list.push(id);
    if (list.length) all[now.key] = list;                                         // put in last: the oldest go first
    app.prefs.setFine = Object.fromEntries(Object.entries(all).slice(-SETS_KEPT));
    app.savePrefs();
  }
  const blocks = () => app.prefs.setBlocks || [];
  /** Keep the answer about one design of title block, for all sets, or with `null` forget it. */
  function answer(mark, wrong) {
    const rest = blocks().filter(b => b.mark !== mark);
    app.prefs.setBlocks = (wrong ? [{ mark, ok: !wrong.length, wrong, at: new Date().toISOString() }, ...rest] : rest).slice(0, BLOCKS_KEPT);
    app.savePrefs();
    if (!wrong || wrong.length) judge();
    show({ stay: true });
  }

  // ---- the box ------------------------------------------------------------------
  const live = h('p', { class: 'unseen', role: 'status' });
  function ensure() {
    if (box) return;
    live.textContent = '';
    box = h('div', { class: 'setcheck' });
    openSheet('Check a drawing set', [live, box], { wide: true, onClose: () => {
      box = null;
      if (away) return;
      if (job) app.work.stop(); else over();
    } });
  }
  /** The person is through with it: what was only looked at goes, and the drawing from before is in view again. */
  let leaving = null;          // that drawing closes any box as it comes: whoever opens the check again so soon waits for it
  const over = () => { if (now && now.files) { const it = leaving = app.dropPassing().catch(e => console.warn('not put away', e && e.message)).finally(() => { if (leaving === it) leaving = null; }); } };
  /** Close the box on the way to something else that belongs to the check. */
  const leaveFor = go => { away = true; try { return go(); } finally { away = false; } };
  const put = (...kids) => { ensure(); const body = box.parentElement; box.replaceChildren(...kids.flat().filter(Boolean)); if (body) body.scrollTop = 0; };
  /** Is the drawing in view one of those that were checked? Not by its name: E101.pdf is in every issue. */
  const belongs = doc => (now.files ? now.opened.has(doc.id) || now.prints.has(doc.srcSum) : doc.id === now.doc);
  function ask(problem = null) {
    put(problem ? h('p', { class: 'set-problem', role: 'alert' }, problem) : null,
      h('p', {}, 'Reads the title blocks and shows what does not agree: numbers used twice or missing, revisions that differ. You can save the result as an Excel file.'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: pickPdfs }, 'Choose PDFs'),
        canFolder ? h('button', { class: 'btn', onclick: pickFolder }, 'Choose a folder') : null, app.doc ? h('button', { class: 'btn', onclick: readOpen }, 'Check the open drawing') : null));
  }

  // ---- what was found ----------------------------------------------------------------
  const nameOf = i => { const r = now.rows[i]; return r.number || (r.single ? bare(r.file) : `Page ${r.page + 1}`); };
  const whereOf = i => { const r = now.rows[i]; return r.single ? r.file : `${now.files ? `${r.file}, ` : ''}page ${r.page + 1}`; };
  /** What is left to look at, in the order of the list. */
  const openFlags = () => Object.values(byLevel(now.check.flags.filter(f => !isFine(f.id)))).flat();
  const sign = (i, k) => { const s = now.rows[i][k] && SIGNS[now.rows[i].from[k]]; return s ? h('span', { class: 'set-sign', role: 'img', 'aria-label': s[0], title: s[0], html: s[1] }) : null; };

  function show({ stay = false } = {}) {
    const flags = openFlags(), fine = now.check.flags.filter(f => isFine(f.id)), sheets = now.rows.map((_, i) => i).filter(i => !now.rows[i].prose), first = saidFirst(flags, now.read, fine.length);
    const { wrong, look, unread } = byLevel(flags), under = (head, l) => (l.length ? [h('h3', {}, head), flagList(l)] : null), other = app.doc && !belongs(app.doc) ? app.doc : null, top = stay && box ? box.parentElement.scrollTop : 0, newer = now.newer && !other && !!app.doc;
    ensure();
    redraw(box, () => put(
      h('p', { class: 'muted set-of' }, `${now.source}, checked ${ago(now.at)}`),
      newer ? h('p', { class: 'set-sum' }, older()) : null,
      first ? h('p', { class: 'set-sum' }, first) : null,
      h('p', { class: first ? 'set-read' : 'set-sum' }, saidRead(now.read)),
      saidRevs(now.rows, now.check) ? h('p', { class: 'set-read' }, saidRevs(now.rows, now.check)) : null,
      sheets.length && first ? h('p', { class: 'set-read' }, saidList(now.rows, now.check.list)) : null,
      h('div', { class: 'row set-do' },
        other ? h('button', { class: 'btn primary', 'aria-label': `Check this drawing, ${other.name}`, onclick: readOpen }, h('span', {}, 'Check this drawing'), h('span', { class: 'q' }, other.name)) : null,
        newer ? h('button', { class: 'btn primary', onclick: openNewer }, 'Open the new one') : null,
        sheets.length ? h('button', { class: other || newer ? 'btn' : 'btn primary', html: `${icon('download', 20)}<span>Excel file</span>`, onclick: excel }) : null,
        h('button', { class: 'btn', onclick: readAgain }, chosenOnce() ? 'Choose them again' : 'Read again'), chosenOnce() ? null : h('button', { class: 'btn', onclick: pickPdfs }, 'Choose other PDFs'),
        canFolder ? h('button', { class: 'btn', onclick: pickFolder }, 'Choose a folder') : null),
      // What has to be mended before the issue comes first, before the question about a new title block as well: that takes half a screen.
      under('Wrong or missing', wrong), cards(), under('Worth a look', look), under('Could not be read', unread),
      fine.length ? h('details', { class: 'set-fine' }, h('summary', {}, `Marked as fine: ${fine.length}`), flagList(fine)) : null,
      h('div', { class: 'set-notes' }, notesOf(sheets).map(t => h('p', { class: 'muted' }, t)), leftOut(), h('p', { class: 'muted' }, LAST)),
      sheets.length ? [h('h3', {}, 'Sheets'), app.look.pc ? tableOf(sheets, flags) : listOf(sheets, flags)] : null));
    if (top) box.parentElement.scrollTop = top;
  }
  const older = () => `${now.rows[0].file} has changed since it was opened here. This is still the one from before.`;
  const LAST = 'This helps before you issue. It does not replace your own check. It reads drawings plotted from CAD, not scans.';
  /** [2, 3, 4, 9] → "pages 3 to 5 and 10" */
  function pagesIn(list) {
    const runs = [];
    for (const p of [...list].sort((a, b) => a - b)) { const last = runs[runs.length - 1]; if (last && last[1] === p - 1) last[1] = p; else runs.push([p, p]); }
    return `${list.length === 1 ? 'page' : 'pages'} ${listed(runs.map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1} to ${b + 1}`)), 6)}`;
  }
  /** What the person has to know to trust the result: what was left out and what could not be read. */
  function notesOf(sheets) {
    const out = [], reports = [...new Set(now.rows.filter(r => r.prose).map(r => r.file))].filter(f => !now.rows.some(r => !r.prose && r.file === f)), without = sheets.filter(i => !now.rows[i].rev && now.rows[i].inBlock !== '').length, twins = new Map();
    for (const c of now.copies) out.push(`${c.file} holds the same ${c.count === 1 ? 'sheet' : `${c.count} sheets`} again, so ${c.only.length ? `only ${listed(c.only, 6)} ${c.only.length === 1 ? 'was' : 'were'} checked in it` : 'it was not checked'}.`);
    if (now.failed.length) out.push(`Could not be read: ${listed(now.failed, 6)}. ${MAY_BE(now.failed.length === 1)}`);
    if (now.busy.length) out.push(`Could not be read just now: ${listed(now.busy, 6)}. ${IN_USE(now.busy.length === 1)}`);
    if (now.gone.length) out.push(`No longer there: ${listed(now.gone, 6)}. If ${now.gone.length === 1 ? 'it has another name' : 'they have other names'} now, choose the PDFs once more.`);
    const large = now.large.filter(f => now.rows.some(r => r.file === f && r.scale && r.scale.ratios.length)), alone = large.length === 1;
    if (large.length) out.push(`The scale was not checked in ${listed(large, 6)}, as ${alone ? 'it is' : 'they are'} larger than ${VIEWS_UP_TO / 1e6} MB. Open ${alone ? 'that PDF and check it' : 'them and check each'} by itself.`);
    // Whole PDFs by their names, and pages between the drawings: a sheet that was taken for a page of a report would be missed otherwise.
    const odd = new Map();
    for (const r of now.rows) if (r.prose && !reports.includes(r.file)) odd.set(r.file, [...(odd.get(r.file) || []), r.page]);
    const left = [...(now.files ? reports : []), ...[...odd].map(([file, list]) => `${pagesIn(list)}${now.files ? ` of ${file}` : ''}`)];
    if (left.length) out.push(`Not drawings, left out: ${listed(left, 6)}.`);
    if (now.unseen.length) out.push(`Folders that were not looked into: ${listed(now.unseen, 6)}.`);
    if (without && without < sheets.length) out.push(`${n(without, 'sheet')} without a revision that could be read.`);
    for (const { number, files } of now.check.twins) { const k = listed(files, 4); if (!twins.has(k)) twins.set(k, { of: files.length, numbers: [] }); twins.get(k).numbers.push(number); }
    for (const [files, { of, numbers }] of twins) out.push(`In ${of === 2 ? 'two' : of} files, the same ${numbers.length === 1 ? 'sheet' : `${numbers.length} sheets`}: ${listed(numbers, 12)} in ${files}.`);
    return out;
  }
  const flagList = list => h('ul', { class: 'set-flags' }, list.map(f => {
    const fine = isFine(f.id), pics = h('div', { class: 'set-pics', hidden: true }), row = h('li', { 'data-level': f.level });
    const eye = h('button', { class: 'btn slim', 'aria-expanded': 'false', 'aria-label': `Title block: ${f.text}`, onclick: () => { pics.hidden = !pics.hidden; eye.setAttribute('aria-expanded', String(!pics.hidden)); if (!pics.childElementCount) pictures(f, pics); } }, 'Title block');
    const chip = i => h('button', { class: 'set-to', title: whereOf(i), 'aria-label': `Go to ${nameOf(i)}, ${whereOf(i)}`, onclick: () => go(i, f) }, h('span', { class: 'num' }, nameOf(i)), sameName(f, i) ? h('span', { class: 'q' }, now.rows[i].single ? now.rows[i].file : `p. ${now.rows[i].page + 1}`) : null);
    const chips = h('div', { class: 'set-tos' }, f.sheets.slice(0, SHEETS_SHOWN).map(chip));
    if (f.sheets.length > SHEETS_SHOWN) { const rest = f.sheets.slice(SHEETS_SHOWN), more = h('button', { class: 'set-to more', 'aria-label': `Show ${n(rest.length, 'more sheet')}`, onclick: () => { const all = rest.map(chip); more.replaceWith(...all); all[0].focus({ preventScroll: true }); } }, `+ ${rest.length}`); chips.append(more); }
    row.append(h('div', { class: 'set-what' }, h('b', {}, f.text), h('span', {}, f.why)), chips,
      h('div', { class: 'set-act' }, !OF_THE_SET.has(f.kind) && f.sheets.some(i => now.rows[i].at) ? eye : null,
        h('button', { class: 'btn slim', 'aria-label': `${fine ? 'Look at it again' : 'Mark as fine'}: ${f.text}`, onclick: () => tick(f, !fine) }, fine ? 'Look at it again' : 'Mark as fine')), pics);
    return row;
  }));
  /** Marked as fine, or no longer: the list stays where it is, and the keyboard goes on from the next one. */
  function tick(f, on) {
    const buttons = () => [...box.querySelectorAll('.set-act .btn:last-child')], at = buttons().indexOf(document.activeElement);
    setFine(f.id, on); show({ stay: true });
    const left = buttons();
    if (at >= 0 && left.length) left[Math.min(at, left.length - 1)].focus({ preventScroll: true });
  }
  const sameName = (f, i) => f.sheets.some(j => j !== i && nameOf(j) === nameOf(i));

  // ---- a title block that was not seen before ------------------------------------------
  const outOfBlock = (r, k) => (r[k] && (r.from[k] === 'block' || r.from[k] === 'table') ? (k === 'title' ? calm(r.title) : k === 'date' ? dayIn(r) : r[k]) : '');
  /** The designs nobody has said anything about yet: [{ mark, i: the sheet that shows it best }], those of most sheets first. */
  function unasked() {
    const known = new Set(blocks().map(b => b.mark)), by = new Map();
    now.rows.forEach((r, i) => {
      if (r.prose || !r.mark || !r.at || known.has(r.mark)) return;
      const got = FIELDS.filter(([k]) => outOfBlock(r, k)).length;
      if (got < (outOfBlock(r, 'number') ? 2 : 3)) return;                        // a table in a report is no title block
      const d = by.get(r.mark) || { mark: r.mark, i, got: 0, count: 0 };
      d.count++; if (got > d.got || (got === d.got && now.check.list && now.check.list.pages.includes(d.i))) { d.got = got; d.i = i; }          // rather a plan than the cover
      by.set(r.mark, d);
    });
    return [...by.values()].sort((a, b) => b.count - a.count).slice(0, PICTURES);
  }
  function cards() { const list = unasked(); return list.length ? h('div', { class: 'set-cards' }, list.map(d => card(d, list.length > 1 ? 180 : 240))) : null; }
  /** One of them, its picture so high at most. One alone may be larger: it has to be read. */
  function card({ mark, i }, high) {
    const r = now.rows[i], pic = h('div', { class: 'set-pic' }), side = h('div', { class: 'set-ask' }), said = FIELDS.map(([k, label]) => [k, label, outOfBlock(r, k)]), get = l => l.map(([, label, v], x) => h('span', { class: 'set-got' }, `${x ? ' · ' : ''}${label} `, h('b', {}, v || 'none')));
    const question = () => side.replaceChildren(h('h3', {}, 'Did Redline read this title block correctly?'), h('p', {}, get(said)),
      h('div', { class: 'row' }, h('button', { class: 'btn primary slim', 'aria-label': `Yes: ${nameOf(i)}`, onclick: () => answer(mark, []) }, 'Yes'), h('button', { class: 'btn slim', 'aria-label': `Something is wrong: ${nameOf(i)}`, onclick: () => { which(); side.querySelector('input').focus(); } }, 'Something is wrong')));
    const which = () => {
      const ticks = said.filter(x => x[2]).map(([k, label, v]) => [k, h('input', { type: 'checkbox', onchange: () => { done.disabled = !ticks.some(t => t[1].checked); } }), label, v]);
      const done = h('button', { class: 'btn primary slim', disabled: true, onclick: () => answer(mark, ticks.filter(t => t[1].checked).map(t => t[0])) }, 'Leave out');
      side.replaceChildren(h('h3', {}, 'Something is wrong'), h('p', { class: 'muted' }, 'Tick what was read wrong. Redline will not read it from this kind of title block again.'), h('div', { class: 'set-ticks' }, ticks.map(([, input, label, v]) => h('label', {}, input, h('span', {}, `${label} `, h('b', {}, v))))),
        h('div', { class: 'row' }, done, h('button', { class: 'btn slim', onclick: () => { question(); side.querySelector('.btn').focus(); } }, 'Back')));
    };
    question();
    drawn(now, i, app.look.phone ? 320 : 380, high, box ? box.clientWidth - 28 : 0).then(c => { if (c) pic.append(c); else pic.remove(); });
    return h('div', { class: 'set-card' }, pic, side);
  }
  /** What is left out of a title block because somebody said so: said here, as nobody would think of it a year later, and to be taken back. */
  const leftOut = () => blocks().filter(b => !b.ok && now.rows.some(r => r.mark === b.mark)).map(b => h('p', { class: 'muted set-left' },
    `Not read from the title block of ${nameOf(now.rows.findIndex(r => r.mark === b.mark))}, as you said: ${listed(FIELDS.filter(([k]) => (b.wrong || []).includes(k)).map(f => f[1].toLowerCase()))}.`, ' ', h('button', { class: 'link', onclick: () => answer(b.mark, null) }, 'Read it again')));

  // ---- pictures of title blocks -----------------------------------------------------------
  /** The title block of a sheet, drawn into this much room; one that lies along the foot of the sheet may take `full`, or nobody could read it. Null if it cannot be. */
  async function drawn(set, i, wide, high, full = 0) {
    const r = set.rows[i], name = `Title block of ${nameOf(i)}`;
    let pdf = null;
    try {
      pdf = await pdfOf(set, r);
      const info = (await pdf.getPage(r.page + 1)).getViewport({ scale: 1 }), area = blockAt(r, info.width, info.height), zoom = Math.min((area.w > 3 * area.h ? Math.max(wide, full) : wide) / area.w, high / area.h);
      const c = await app.viewer.renderRegion(r.page, area, Math.min(4, zoom * Math.min(2, devicePixelRatio || 1)), { source: pdf, background: '#fff' });
      c.style.width = `${Math.round(area.w * zoom)}px`; c.setAttribute('role', 'img'); c.setAttribute('aria-label', name);
      return c;
    } catch (e) { console.warn('title block not drawn', e && e.message); return null; }
    finally { if (pdf && !app.drawings().some(o => o.doc.pdf === pdf)) app.closePdf(pdf); }
  }
  /** The title blocks of a finding, side by side: enough to judge most of them without opening the sheet. */
  async function pictures(f, into) {
    const set = now, out = [];
    into.append(h('p', { class: 'muted' }, 'Reading…'));
    for (const i of f.sheets.filter(i => set.rows[i].at).slice(0, PICTURES)) {
      const say = `${nameOf(i)}, ${whereOf(i)}`, c = await drawn(set, i, app.look.phone ? 340 : 480, 420, into.clientWidth);
      if (now !== set) return;
      if (c) out.push(h('figure', {}, c, h('figcaption', { class: 'muted' }, say)));
    }
    into.replaceChildren(...(out.length ? out : [h('p', { class: 'muted' }, 'It cannot be shown. The file may have been moved or changed since.')]));
  }
  async function pdfOf(set, r) {
    if (set.files) return app.loadPdfjs(new Uint8Array(await (await set.files[r.src].getFile()).arrayBuffer()), { ask: false });
    const o = app.drawings().find(o => o.doc.id === set.doc);
    if (!o || !o.doc.pdf) throw new Error('the drawing is no longer open');
    return o.doc.pdf;
  }
  /** Where the title block is, in points. */
  function blockAt(r, W, H) {
    const a = r.area || { x: 0.7, y: 0.7, w: 0.3, h: 0.3 }, w = Math.min(W, Math.max(a.w, 0.16) * W), hh = Math.min(H, Math.max(a.h, 0.14) * H);
    return { x: Math.max(0, Math.min(W - w, (a.x + a.w / 2) * W - w / 2)), y: Math.max(0, Math.min(H - hh, (a.y + a.h / 2) * H - hh / 2)), w, h: hh };
  }

  // ---- all sheets ----------------------------------------------------------------
  const bad = (i, flags) => flags.filter(f => !OF_THE_SET.has(f.kind) && f.sheets.includes(i));
  const warned = size => h('span', { class: 'set-mark', role: 'img', 'aria-label': 'To look at', html: icon('warn', size) });
  function tableOf(sheets, flags) {
    const files = !!now.files, head = ['', 'Sheet', 'Title', 'Rev', 'Date', 'Status', 'Scale', 'Size', files ? 'File' : 'Page'];
    return h('div', { class: 'set-table' }, h('table', { 'data-files': files, 'aria-label': 'Sheets' }, h('thead', {}, h('tr', {}, head.map(t => h('th', { scope: 'col' }, t || h('span', { class: 'unseen' }, 'To look at'))))),
      h('tbody', {}, sheets.map(i => {
        const r = now.rows[i], b = bad(i, flags), title = r.title ? calm(r.title) : '';
        return h('tr', { class: b.length ? 'bad' : null, onclick: () => go(i, b[0]) },
          h('td', b.length ? { title: b.map(f => f.text).join('\n') } : {}, b.length ? warned(15) : null),
          h('td', {}, h('button', { class: 'num', 'aria-label': `Go to ${nameOf(i)}`, onclick: e => { e.stopPropagation(); go(i, b[0]); } }, nameOf(i)), sign(i, 'number')), h('td', { title }, title, sign(i, 'title')), h('td', {}, revIn(r), sign(i, 'rev')), h('td', {}, dayIn(r)), h('td', {}, small(r.status)), h('td', {}, scaleText(r)), h('td', {}, r.paper),
          h('td', files ? { title: r.file } : {}, files ? r.file : r.page + 1));
      }))));
  }
  const listOf = (sheets, flags) => h('div', { class: 'set-list' }, sheets.map(i => {
    const r = now.rows[i], b = bad(i, flags), more = [revIn(r) && ['Rev ', revIn(r), sign(i, 'rev')], dayIn(r) && [dayIn(r)], scaleText(r) && [scaleText(r)], r.status && [small(r.status)]].filter(Boolean);
    return h('button', { class: b.length ? 'bad' : null, onclick: () => go(i, b[0]) }, h('span', { class: 'set-name' }, h('b', { class: 'num' }, nameOf(i)), sign(i, 'number'), ' ', r.title ? calm(r.title) : '', sign(i, 'title')),
      h('span', { class: 'set-more' }, more.length ? more.flatMap((x, k) => (k ? [' · ', ...x] : x)) : r.number || (now.files && !r.single) ? whereOf(i) : r.paper), b.length ? warned(20) : null);
  }));

  function excel() {
    const sheets = now.rows.map((_, i) => i).filter(i => !now.rows[i].prose);
    const bytes = xlsx(setSheets(now.rows, now.check, { read: now.read, fine: isFine, source: now.source, notes: [...(now.newer ? [older()] : []), ...notesOf(sheets), LAST], day: today() }));
    leaveFor(() => app.ui.deliver(bytes, `${now.source.replace(/[\\/:*?"<>|]/g, ' ')} - drawing set check.xlsx`, XLSX_MIME, 'One row for each sheet, a summary, and which revision is dated when.'));
  }

  // ---- on the drawing ---------------------------------------------------------------
  const strip = h('div', { id: 'setbar', class: 'stage-ui', hidden: true, role: 'group', 'aria-label': 'Check a drawing set' });
  stage.append(strip);
  let going = false, trips = 0;
  /** The drawing that was checked, in view. False, and said, if it is not to be had any more. */
  async function bringBack() {
    const id = now.doc, here = () => !!app.doc && app.doc.id === id;
    if (here()) return true;
    if (!app.drawings().some(o => o.doc.id === id) && !await getDoc(id).catch(() => null)) { toast(`${now.source} is no longer on this device`); return false; }
    await app.openStored(id).catch(e => console.warn('not opened', e && e.message));                      // if it does not open, the app says why
    return here();
  }
  const changed = r => `${r.file} has changed since it was checked`;
  /** Shows sheet `i`; with a finding its title block, and the bar that goes on to the next. */
  async function go(i, flag = null) {
    const set = now, r = set.rows[i], trip = ++trips, held = document.activeElement, keyed = !!held && held.matches(':focus-visible') && ((box && box.contains(held)) || strip.contains(held));                              // of two taps the later one counts
    going = true; leaveFor(() => closeSheet({ soft: true }));
    try {
      if (set.files) {
        const it = set.files[r.src], file = await it.getFile().catch(() => null);
        if (!file) return void toast(`${r.file} is no longer there`);
        if (!(app.doc && set.shown === r.src && app.doc.id === set.shownId)) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          await app.openBytes(it.name, bytes, { handle: it.handle || null, modified: file.lastModified, passing: true });
          if (!app.doc || !app.sameFile(bytes)) return;                            // the person was asked something and said no
          app.sawFile(it.handle || null, bytes, file.lastModified);
          // Plotted anew since: what is said of it may be mended by now. Not where Redline itself wrote the markups into it.
          if (!set.prints.has(app.sumOf(bytes)) && !set.opened.has(app.doc.id)) toast(changed(r), { label: 'Read again', go: readAgain });
          set.shown = r.src; set.shownId = app.doc.id; set.opened.add(app.doc.id);
        }
      } else {
        if (!await bringBack()) return;
        if (stateOf(app.doc) !== set.was) return void readOpen();                  // its pages are no longer those that were read
      }
      if (trip !== trips) return;
      if (app.ui.showHome) await app.ui.showHome(false);
      await app.goPage(r.page);
      if (trip !== trips || set !== now) return;
      stepBar(flag, i);
      if (keyed && flag && !strip.contains(document.activeElement)) (strip.querySelector('[data-key="next"]') || strip.querySelector('[data-key="list"]')).focus({ preventScroll: true });          // whoever came with the keys goes on with them
      if (flag && r.at && !OF_THE_SET.has(flag.kind)) lookAt(r); else app.viewer.fit();
    } catch (e) {
      console.warn('sheet not shown', e && e.message);
      // A PDF that was chosen one by one and written anew since: the browser no longer gives it.
      if (e && e.name === 'NotReadableError') toast(changed(r), { label: chosenOnce() ? 'Choose them again' : 'Read again', go: readAgain }); else toast(`${r.file} could not be opened`);
    } finally { if (trip === trips) going = false; }
  }
  function lookAt(r) {
    const { w: W, h: H } = app.viewer.size, a = blockAt(r, W, H), most = 0.46 * W;
    if (app.look.phone && a.w > most) { a.x = Math.min(a.x + a.w - most, Math.max(a.x, r.at.x * W - 0.6 * most)); a.w = most; }          // the end with the number: all of a long strip would be too small there
    const s = stage.getBoundingClientRect(), under = s.bottom - strip.getBoundingClientRect().top, scale = Math.min((s.width - 24) / a.w, (s.height - 24 - under) / a.h);
    app.viewer.setView({ scale, tx: s.width / 2 - (a.x + a.w / 2) * scale, ty: (s.height - under) / 2 - (a.y + a.h / 2) * scale }, { settle: true });
  }
  const tall = () => { if (!strip.hidden) stage.style.setProperty('--setbar', `${strip.offsetHeight}px`); };
  new ResizeObserver(tall).observe(strip);          // a half gets narrower beside the other
  let about = null;                                                                // the drawing the bar is about
  const barThere = is => { strip.hidden = !is; stage.classList.toggle('stepping', is); tall(); };
  function stepBar(flag, i) {
    about = flag ? app.doc.id : null;
    barThere(!!flag);
    if (!flag) return;
    const flags = openFlags(), at = flags.findIndex(f => f.id === flag.id), next = flags[(at + 1) % flags.length], k = flag.sheets.indexOf(i), other = flag.sheets[(k + 1) % flag.sheets.length];
    redraw(strip, () => strip.replaceChildren(
      h('div', { class: 'set-say', role: 'status' }, h('b', {}, flag.text), h('span', {}, flag.why)),
      h('div', { class: 'set-act' },
        flag.sheets.length > 1 ? h('button', { class: 'btn slim', 'data-key': 'other', onclick: () => go(other, flag) }, `Next sheet (${(k + 1) % flag.sheets.length + 1} of ${flag.sheets.length})`) : '',
        h('button', { class: 'btn slim', 'data-key': 'fine', 'aria-label': 'Mark as fine', onclick: () => { setFine(flag.id, true); if (next && next.id !== flag.id) go(next.sheets[0], next); else { stepBar(null); show(); } } }, app.look.phone ? 'Fine' : 'Mark as fine'),
        next && next.id !== flag.id ? h('button', { class: 'btn slim', 'data-key': 'next', 'aria-label': 'Next thing to look at', onclick: () => go(next.sheets[0], next) }, 'Next') : '',
        h('button', { class: 'btn slim', 'data-key': 'list', 'aria-label': 'Back to the list', onclick: () => show() }, app.look.phone ? 'List' : 'Back to the list')),
      h('button', { class: 'tb icon', 'aria-label': 'Close the check', html: icon('close'), onclick: () => stepBar(null) })));
    tall();
  }
  // With two drawings side by side the bar belongs to one of them: it waits while the other one is in hand.
  app.on('doc', () => { if (going || !about) return; if (app.doc.id === about) barThere(true); else if (app.split.holds(about)) barThere(false); else stepBar(null); });
  app.on('split', () => { if (!going && about && strip.hidden && app.doc && app.doc.id !== about && !app.split.holds(about)) stepBar(null); });          // that half was closed
  app.on('close', () => stepBar(null));
  app.keys.onEsc(70, () => { if (strip.hidden) return false; stepBar(null); return true; });          // after the tool and what is picked

  // ---- the way in ---------------------------------------------------------------------
  // From the start page nobody means the drawing that lies under it.
  function open() {
    if (leaving) return void leaving.then(open);
    const doc = app.doc;
    if (now && !now.files && doc && doc.id === now.doc && stateOf(doc) !== now.was) return void readOpen();
    if (now) return show();
    if (doc && doc.pageCount > 1 && document.getElementById('home').hidden) return void readOpen();
    ask();
  }
  app.setcheck = { ready: true, open, read, go, get now() { return now; } };
}
