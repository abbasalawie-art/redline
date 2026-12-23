// Pictures of the markups Redline has no tool for: stamps, snapshots, photos, rich text boxes and the like.
//
// While such a markup is as it was in the file, the page itself shows it. Once it is moved its original is hidden, and what
// moves is a picture. The picture is made when the markup is picked, so that it is there by the time a drag begins: the
// annotation is copied onto a page of its own the size of its /Rect, and pdf.js draws that page on nothing at all. It is
// the same program that draws the sheet, so the picture matches it, /BBox, /Matrix, /AS and missing appearances included.
//
// A picture's id is made from the drawing, the annotation's number and which way up it was read. So a markup can be given
// its id (m.pic) straight away, and a picture that has gone missing can be made again.
import { loadDoc } from './pdf-export.js';
import { refOf } from './foreign.js';

const MOST_PIXELS = 3e6, LONGEST = 4096;     // for one picture: an iPad has little room for canvases
const SHARPEST = 5;                          // picture pixels to a point
const AT_ONCE = 12;                          // pictures made from one small PDF
const LET_GO = 8000;                         // the drawing is kept taken apart this long after the last picture, for the next one
const PATIENCE = 20000;                      // how long an export waits for pictures
// All that is needed to draw it. Not /P, /Popup, /Parent or /IRT: they would bring the whole drawing along.
const KEYS = ['Type', 'Subtype', 'Rect', 'AS', 'BS', 'Border', 'C', 'IC', 'CA', 'ca', 'BM', 'DA', 'DS', 'RC', 'Contents', 'QuadPoints', 'L', 'LE', 'Vertices', 'InkList', 'BE', 'RD', 'Q', 'Name', 'IT', 'Rotation', 'CL', 'MK'];

const quarter = v => (((Math.round((Number(v) || 0) / 90) * 90) % 360) + 360) % 360;
const near = (a, b) => Math.abs(a - b) < 1;

export function initExtPics(app) {
  const { PDFLib, assets } = app;
  const jobs = new Map();         // picture id → { ref, turn, promise, done }: asked for and not made yet
  const bad = new Set();          // pictures that could not be made: not tried again until the drawing is opened again
  let parsed = null;              // the drawing taken apart by pdf-lib: { bytes, load }
  let timer = 0, running = false;
  const turns = new Map();        // page → how the PDF turns it: 0, 90, 180 or 270

  const mark = () => `${assets.hashId('x', String(app.doc.id))}.`;
  /** What a picture is of, if it is one of this drawing's: { ref: '123R', turn: 90 }. */
  const readId = pic => {
    if (typeof pic !== 'string' || !pic.startsWith(mark())) return null;
    const [ref, turn] = pic.slice(mark().length).split('.');
    return { ref, turn: quarter(turn) };
  };
  const letGo = () => { clearTimeout(timer); parsed = null; };

  const turnIn = m => (Math.abs(m[0]) > Math.abs(m[1]) ? (m[0] > 0 ? 0 : 180) : m[1] > 0 ? 90 : 270);
  const learn = async page => {
    const doc = app.doc, info = await app.viewer.pageInfo(page);
    if (app.doc === doc) turns.set(page, turnIn(info.matrix));
  };

  // ---- asking for pictures --------------------------------------------------

  /** See to it that these markups have their picture. Returns at once; they are drawn again when it is there. */
  function want(list) {
    if (!app.doc) return;
    let more = false;
    for (const m of list) {
      if (!m || m.type !== 'ext' || (m.pic && assets.get(m.pic))) continue;
      const e = app.revu.entryOf(m);
      // Redline turns a markup with its page (m.rot). The picture is of how it was before that.
      if (e && e.ref && turns.has(m.page)) m.pic = `${mark()}${e.ref}.${quarter(turns.get(m.page) - (m.rot || 0))}`;
      const what = readId(m.pic);
      if (what && assets.get(m.pic) && m.page === app.doc.pageIndex) app.renderOne(m);          // made earlier: before the page was turned and turned back, say
      if (!what || assets.get(m.pic) || bad.has(m.pic) || jobs.has(m.pic)) continue;
      let done;
      const promise = new Promise(res => { done = res; });
      jobs.set(m.pic, { ...what, promise, done });
      more = true;
    }
    if (more) run();
  }

  function finish(pic, asset) {
    const job = jobs.get(pic);
    jobs.delete(pic);
    if (!asset) bad.add(pic);
    else if (app.doc) {
      for (const m of app.markups) if (m.pic === pic && m.page === app.doc.pageIndex) app.renderOne(m);
      app.saveSoon();                      // the markups now say which picture is theirs; not a change to the drawing
    }
    if (job) job.done(asset || null);
  }

  async function run() {
    if (running) return;
    running = true;
    clearTimeout(timer);
    try {
      while (jobs.size && app.doc) {
        const doc = app.doc, batch = [...jobs].slice(0, AT_ONCE);
        try { await make(doc, batch); } catch (e) { console.warn('no picture of a markup', e && e.message); }
        if (app.doc === doc) for (const [pic] of batch) if (jobs.has(pic)) finish(pic, null);
      }
    } finally {
      running = false;
      clearTimeout(timer);
      timer = setTimeout(letGo, LET_GO);
    }
  }

  // ---- making them ------------------------------------------------------------

  function open(doc) {
    if (!parsed || parsed.bytes !== doc.bytes) parsed = { bytes: doc.bytes, load: loadDoc(PDFLib, doc.bytes, doc.password) };
    return parsed.load;
  }

  async function make(doc, batch) {
    await assets.load(batch.map(([pic]) => pic));                 // it may be on the device already
    const here = () => app.doc === doc;
    const todo = batch.filter(([pic]) => { const a = assets.get(pic); if (a && here()) finish(pic, a); return !a; });
    if (!todo.length || !here()) return;
    const src = await open(doc), out = await PDFLib.PDFDocument.create({ updateMetadata: false });
    if (!here()) return;
    const pages = [];
    let copier = PDFLib.PDFObjectCopier.for(src.context, out.context);
    for (const [pic, { ref, turn }] of todo) {
      try { lift(src, out, copier, ref, turn); pages.push(pic); } catch (e) {
        console.warn('no picture of a markup', e && e.message);
        copier = PDFLib.PDFObjectCopier.for(src.context, out.context);       // the old one takes what it broke off for copied
      }
    }
    if (!pages.length) return;
    const pdf = await app.loadPdfjs(await out.save());
    try {
      for (let i = 0; i < pages.length && here(); i++) {
        try {
          const a = await draw(pdf, i + 1, pages[i]);
          if (here()) finish(pages[i], a);
        } catch (e) { console.warn('no picture of a markup', e && e.message); }
      }
    } finally { app.closePdf(pdf); }
  }

  /** Copy one annotation, and those that belong to it, onto a new page exactly as large as it is. */
  function lift(src, out, copier, id, turn) {
    const { PDFName, PDFDict, PDFArray, PDFNumber } = PDFLib, N = PDFName.of, ctx = src.context;
    const [key, entry] = Object.entries(app.doc.revu || {}).find(([, e]) => e.ref === id) || [];
    const read = name => {
      const ref = refOf(PDFLib, name), d = ref && ctx.lookup(ref), r = d instanceof PDFDict ? ctx.lookup(d.get(N('Rect'))) : null;
      if (!(r instanceof PDFArray) || r.size() !== 4) return null;
      const v = r.asArray().map(n => { const x = ctx.lookup(n); return x instanceof PDFNumber ? x.asNumber() : NaN; });
      if (!v.every(Number.isFinite)) return null;
      return { ref, d, box: [Math.min(v[0], v[2]), Math.min(v[1], v[3]), Math.max(v[0], v[2]), Math.max(v[1], v[3])] };
    };
    const main = read(id);
    if (!main) throw new Error('the annotation is not there');
    let list = [main], box = main.box;
    // A box with its cloud: both, if the markup is as large as the two together.
    const m = (key && app.getMarkup(key)) || (entry && entry.was) || null, rest = ((entry && entry.also) || []).map(read).filter(Boolean);
    if (rest.length) {
      const all = [main, ...rest].map(a => a.box);
      const both = [Math.min(...all.map(b => b[0])), Math.min(...all.map(b => b[1])), Math.max(...all.map(b => b[2])), Math.max(...all.map(b => b[3]))];
      const w = both[2] - both[0], h = both[3] - both[1], r = m && m.rect;
      if (r && ((near(r.w, w) && near(r.h, h)) || (near(r.w, h) && near(r.h, w)))) { list = [main, ...rest]; box = both; }
    }
    const w = box[2] - box[0], h = box[3] - box[1];
    if (!(w > 0.1 && h > 0.1 && w < 20000 && h < 20000)) throw new Error('no size');
    if (list.length > 1) {
      // In the order they lie on the sheet.
      const sheet = src.getPages()[entry.page], annots = sheet && sheet.node.Annots(), at = new Map((annots ? annots.asArray() : []).map((r, i) => [String(r), i]));
      list.sort((a, b) => (at.get(String(a.ref)) || 0) - (at.get(String(b.ref)) || 0));
    }

    const copies = list.map(({ d }) => {
      const some = PDFDict.withContext(ctx), ap = ctx.lookup(d.get(N('AP')));
      for (const k of KEYS) { const v = d.get(N(k)); if (v !== undefined) some.set(N(k), v); }
      some.set(N('F'), PDFNumber.of(4));
      if (ap instanceof PDFDict && ap.get(N('N'))) { const ap2 = PDFDict.withContext(ctx); ap2.set(N('N'), ap.get(N('N'))); some.set(N('AP'), ap2); }
      return out.context.register(copier.copy(some));
    });
    const page = out.addPage([w, h]);
    page.node.set(N('MediaBox'), out.context.obj(box));
    page.node.set(N('Annots'), out.context.obj(copies));
    page.setRotation(PDFLib.degrees(turn));
  }

  async function draw(pdf, n, id) {
    const page = await pdf.getPage(n), size = page.getViewport({ scale: 1 });
    const s = Math.min(SHARPEST, Math.sqrt(MOST_PIXELS / (size.width * size.height)), LONGEST / Math.max(size.width, size.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(size.width * s)); canvas.height = Math.max(1, Math.round(size.height * s));
    try {
      const ctx = canvas.getContext('2d');
      // A whole number of pixels each way, so the edges of the picture are the edges of the markup.
      const transform = [canvas.width / (size.width * s), 0, 0, canvas.height / (size.height * s), 0, 0];
      await page.render({ canvas, canvasContext: ctx, viewport: page.getViewport({ scale: s }), transform, background: 'rgba(0,0,0,0)' }).promise;
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let blank = true;
      for (let i = 3; i < px.length && blank; i += 4) if (px[i]) blank = false;
      if (blank) throw new Error('nothing was drawn');           // the outline that says where it is beats something nobody can see
      return await assets.put({ id, kind: 'img', mime: 'image/png', w: canvas.width, h: canvas.height, bytes: await assets.canvasBytes(canvas, 'image/png'), alpha: true });
    } finally { canvas.width = canvas.height = 0; }
  }

  // ---- when ---------------------------------------------------------------------

  const forget = () => { for (const job of jobs.values()) job.done(null); jobs.clear(); bad.clear(); turns.clear(); letGo(); };
  /** Drawn here (moved, or lying over something of ours), but without its picture. Undo brings back markups from before they had one. */
  const missing = m => m.type === 'ext' && !(m.pic && assets.get(m.pic)) && (!app.revu.isGhost(m) || app.revu.isLifted(m));
  const catchUp = () => { if (app.doc) want(app.markups.filter(missing)); };
  app.on('props', ({ m }) => { if (m) want([m]); });
  app.on('change', catchUp);
  app.on('page', () => { if (app.doc.pageInfo) turns.set(app.doc.pageIndex, turnIn(app.doc.pageInfo.matrix)); catchUp(); });
  app.on('doc', forget);
  app.on('close', forget);

  /** Settles once these markups have their pictures, or it is clear that they will not get one. */
  async function ready(list) {
    list = list.filter(m => m && m.type === 'ext');
    await Promise.all([...new Set(list.map(m => m.page))].filter(p => !turns.has(p)).map(p => learn(p).catch(() => {})));
    want(list);
    const waits = list.map(m => jobs.get(m.pic)).filter(Boolean).map(j => j.promise);
    if (!waits.length) return;
    let t;
    await Promise.race([Promise.all(waits), new Promise(res => { t = setTimeout(res, PATIENCE); })]);
    clearTimeout(t);
  }
  /** The picture of a markup by its id: an asset { id, kind, mime, w, h, bytes, url }, or null if there is none to be had. */
  async function pictureOf(id) {
    const m = app.getMarkup(id);
    if (!m || m.type !== 'ext') return null;
    await ready([m]);
    return (m.pic && assets.get(m.pic)) || null;
  }

  app.extPics = { want, ready, pictureOf };
}
