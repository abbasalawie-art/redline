// Everything that leaves Redline, from one drawing that has everything on it: pins of six trades with firms, replies by three people, some typed and not sent,
// one taken back, stamps by two, a count with places nobody looked at, a photo with its place and time in it, an overlay, layers that are off, a form, and what
// other people left in the PDF. Every file is taken apart and searched, by what may be in it and what may not.
//   node tests/drive.mjs tests/features/ways-out.js [--phone | --ipad] [--timeout 200]
// Names, firms, sites and words are invented; each of the odd words stands for one thing and is nowhere else.
const { put, FIRMS, ME, JOB, photo } = await import('/tests/defects-set.js'), { unpack, colours } = await import('/tests/unpack.js'), { arch } = await import('/tests/overlay-pair.js'), { buildLists } = await import('/js/trade-lists.js'), { unzip } = await import('/js/office.js'), { newId } = await import('/js/tools.js'), L = app.PDFLib;
const until = async (f, ms = 20000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return true; await T.wait(50); } return false; };
const box = document.getElementById('sheet'), says = () => (box.hidden ? '' : box.innerText.replace(/\s+/g, ' ').trim()), btn = t => [...box.querySelectorAll('button')].find(b => b.getClientRects().length && (b.textContent.trim() === t || (b.querySelector('b') && b.querySelector('b').textContent === t)));
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}${JSON.stringify(a) === JSON.stringify(b) ? '' : `: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`}`);
const pins = () => app.markups.filter(m => m.type === 'pin'), no = n => pins().find(m => m.n === n);

// Never, in no file: what was not sent, taken back, written over or removed; what a photo knows; whom one can ring; and where this ran.
const UNSAID = ['xerus', 'yakking', 'vervet', 'saola'], PHOTO = ['gpslat', 'echopark', 'axolotl', '2026:12:01'], RING = ['5550 0101', '5550 0102', '5550 0103', '@emu', '@ibis', '@dingo', 'dana example'], HERE = ['appdata', 'c:\\', 'c:/', 'localhost', '127.0.0.1', 'redline-test', 'file://'];
const NEVER = [...UNSAID, ...PHOTO, ...HERE], MINE = [ME.phone, 'm.tester@'], SAID = ['zebra', 'tarsier', 'uakari'], THEIRS = ['quokkas', 'cassowary', 'brolga', 'galah', 'echidna'], HIDDEN = ['bilby', 'goanna'];
const found = (text, list) => list.filter(w => text.includes(w));
let files = [], keepsAs = 0; const { deliver } = app.ui;
app.ui.deliver = async (bytes, name, mime, note) => { const b = new Uint8Array(bytes instanceof Blob ? await bytes.arrayBuffer() : bytes.slice()); await fetch(`/__save?name=${encodeURIComponent(`out ${++keepsAs} ${name}`)}`, { method: 'POST', body: b }); files.push({ bytes: b, name, mime, note }); };
const none = (what, text, list) => { const bad = found(text, list); ok(!bad.length, `${what}: nothing in it that is nobody's business${bad.length ? `: ${bad.join(', ')}` : ''}`); };
const all = (what, text, list) => { const not = list.filter(w => !text.includes(w)); ok(!not.length, `${what}: what belongs in it is there${not.length ? `, but not ${not.join(', ')}` : ''}`); };
/** What `go` hands out. The question about replies that are not sent is answered with `answer`; whether it came is noted. */
let asked = false;
async function made(go, answer = 'Leave them out') {
  files = []; asked = false; for (const k of Object.keys(app.doc.drafts || {})) delete app.doc.drafts[k].asked;
  go(); await until(() => files.length || btn(answer), 60000); if (!files.length) { asked = true; btn(answer).click(); await until(() => files.length, 60000); }
  const f = files[0]; return f ? { ...f, ...await unpack(app, f.bytes) } : { text: '', name: '', names: [], bytes: new Uint8Array(0) };
}

// ---- the drawing ----------------------------------------------------------------------------------------
/** A photo as a phone makes it: where, when and with what is written in front of it. */
async function phonePhoto() {
  const b = new Uint8Array(await (await photo(3, 'Loose cover')).arrayBuffer()), said = new TextEncoder().encode('Exif\0\0MM\0*GPSLatitude 33.8 S, Echopark camera, 2026:12:01 09:15:00'), head = new Uint8Array(4 + said.length);
  head.set([0xff, 0xe1, (said.length + 2) >> 8, (said.length + 2) & 255]); head.set(said, 4);
  return new File([b.slice(0, 2), head, b.slice(2)], 'IMG_4711 Axolotl Street.jpg', { type: 'image/jpeg' });
}
const as = (name, fn) => { app.me.set({ ...ME, name }); fn(); app.me.set(ME); };
{
  for (const k of ['trades', 'lists', 'jobs', 'me']) app.prefs[k] = null;
  await T.fresh('/tests/defects-theirs.pdf', 'Northshore House E101-E102.pdf'); await until(() => app.doc && app.doc.pageCount === 3); await put(app, { photos: false });
  const pic = await app.assets.fromFile(await phonePhoto(), { max: 1200 }); no(1).photos = [pic.id]; no(9).photos = [pic.id];
  const talk = () => app.getMarkup(no(1).id).talk, one = no(1).id;
  for (const t of ['Zebra crossing first', 'Vervet was the old wording', 'Yakking is taken back']) app.replies.say(no(1), t);
  app.replies.reword(one, talk()[1].id, 'Tarsier is the new wording');
  for (const who of ['A. Colleague', 'B. Builder']) as(who, () => { app.replies.say(no(1), `Uakari by ${who}`); app.replies.say(no(9), `Uakari by ${who} on nine`); });
  app.replies.open(app.getMarkup(one)); await until(() => /Yakking/.test(document.body.innerText));
  const note = [...document.querySelectorAll('[aria-label="Delete this reply"]')].map(b => b.closest('.rv-note, li, article') || b.parentElement.parentElement).find(e => /Yakking/.test(e.textContent)); if (note) note.querySelector('[aria-label="Delete this reply"]').click();
  ok(await until(() => !talk().some(t => /Yakking/.test(t.text)), 3000) && talk().length === 4, 'a reply is taken back'); app.ui.closeSheet();
  app.drafts.set(`reply:${one}`, 'Xerus is typed and not sent'); app.drafts.set(`change:${one}:${talk()[0].id}`, 'Xerus is a change not sent');
  const gone = { ...structuredClone(no(2)), id: newId(), n: 31, note: 'Saola is a pin that was removed', photos: [] }; app.markups.push(gone); app.changed(); await T.wait(30); app.pushUndo(); app.markups = app.markups.filter(m => m.id !== gone.id); app.changed();
  const k = (await app.viewer.pageInfo(0)).k, stamp = (id, x) => { const e = app.reviewStamp.entry(id); app.assets.put(e.make); app.markups.push({ id: newId(), page: 0, type: 'stamp', k, sym: e.asset, name: e.name, nw: e.w * k, nh: e.h * k, rect: { x, y: 60, w: e.w * k, h: e.h * k }, tint: null, rot: 0, opacity: 1, says: e.more.says, rs: e.more.rs, by: app.me.name, made: new Date().toISOString() }); };
  stamp('review:reviewed', 300); as('A. Colleague', () => stamp('review:approved-for-construction', 700));
  app.markups.push({ id: newId(), page: 0, type: 'count', k, label: 'Downlight count', color: '#1d4ed8', size: 1, opacity: 1, pts: [[900, 300], [950, 300]], alike: { by: 'redline', code: 'D1', written: 3, n: 2, open: [{ x: 1000, y: 300, kind: 'looks', page: 0 }], missed: ['E102 (a scan)'], at: new Date().toISOString() } });
  app.doc.form = { checked: 'Checked today by Kookaburra' }; app.changed();
  await app.overlay.add('Ocelot tender 48 200 dollars.pdf', await arch(L)); await until(() => app.overlay.layers().length || box.querySelector('.page-grid button'), 20000);
  if (!app.overlay.layers().length) box.querySelector('.page-grid button').click(); await until(() => app.overlay.layers().length && !app.overlay.layers()[0].busy); await app.overlay.idle(); app.ui.closeSheet(); await app.saveNow();
  ok(app.overlay.layers().length === 1 && pins().length === 30 && app.drafts.list().length === 2 && app.markups.filter(m => m.type === 'stamp').length === 2, 'everything is on the drawing');
}

// ---- the drawing itself ----------------------------------------------------------------------------------
{ // An editable copy carries pins, replies and trades on purpose, and the drawing as it came. Nobody's telephone number is in it.
  const { text } = await unpack(app, await app.buildPdf({}));
  all('an editable copy', text, [...SAID, ...THEIRS, 'emu electrical', 'nh-104', 'downlight not working', 'checked today by kookaburra']); none('an editable copy', text, [...NEVER, ...RING, ...MINE, 'ocelot tender']);
  const flat = await unpack(app, await app.buildPdf({ flatten: true, photoPages: false }));
  all('a flattened copy', flat.text, ['quokkas', 'echidna', 'checked today by kookaburra']); none('a flattened copy', flat.text, [...NEVER, ...RING, ...MINE, ...SAID, 'cassowary', 'brolga', 'galah', ...HIDDEN, 'emu electrical', 'downlight not working', 'ocelot tender']);
  const over = await unpack(app, (await app.overlay.build()).bytes), names = [...over.names].join(' ');
  all('with the overlay', over.text, ['northshore house', 'zebra']); none('with the overlay', over.text, [...NEVER, ...RING, ...MINE]); ok(/redlineover/i.test(names) || over.text.includes('ocelot tender'), 'and the overlay is in it');
}

// ---- the report, the table, the words ---------------------------------------------------------------------
app.prefs.report = { ...app.prefs.report, company: ME.firm };
for (const kind of ['docx', 'pdf', 'xlsx']) {
  const f = await made(() => app.report.build(kind));
  ok(asked && f.name === `Northshore House E101-E102 (report).${kind}`, `report as ${kind}: it asks about what is not sent, and is called ${f.name}`);
  all(`report as ${kind}`, f.text, ['downlight not working', 'zebra', 'tarsier', 'uakari', ME.firm.toLowerCase()]); none(`report as ${kind}`, f.text, [...NEVER, ...RING, 'm.tester@', 'ocelot tender', ...HIDDEN]);
}
{ const f = await made(() => app.report.build('xlsx', { keep: m => m.type === 'count' })); all('only the counts as Excel', f.text, ['downlight count']); none('only the counts as Excel', f.text, [...NEVER, ...RING, ...SAID, 'downlight not working']); }

// ---- sheets that are pulled out ------------------------------------------------------------------------------
{ // Whoever sends one sheet sends that sheet: not the pins, replies and firms of the rest of the set. A file that hangs on the whole drawing goes along, and that is said.
  const prompt = window.prompt; window.prompt = () => '2';
  const f = await made(() => app.pagesTool.extract());
  ok(!asked && (await L.PDFDocument.load(f.bytes)).getPageCount() === 1 && /attached to the drawing is in it too: /.test(f.note), `one sheet is pulled out: ${f.note}`);
  all('a sheet pulled out', f.text, ['platypus', 'level 1']); none('a sheet pulled out', f.text, [...NEVER, ...RING, ...MINE, ...SAID, ...HIDDEN, 'quokkas', 'cassowary', 'downlight not working', 'emu electrical', 'kookaburra']);
  window.prompt = () => '1'; const g = await made(() => app.pagesTool.extract()); window.prompt = prompt; ok(asked && g.text.includes('zebra') && !g.text.includes('xerus'), 'the sheet with replies that are not sent: it asks about them, as Export does');
}

// ---- the lists for the trades --------------------------------------------------------------------------------
const list = async (o, t = 'Electrical') => { const r = await buildLists(app, [t], { others: false, theirs: false, ...o }, { stopped: false, say() {}, async breath() { return true; } }), l = r.lists[0]; return { ...l, ...await unpack(app, l.bytes) }; };
for (const o of [{ kind: 'pdf', sheets: 'sheets' }, { kind: 'pdf', sheets: 'sheets', others: true, theirs: true }, { kind: 'docx', sheets: 'pictures' }, { kind: 'xlsx' }]) {
  const { text } = await list(o), what = `the list as ${o.kind}${o.others ? ' with all markups' : ''}`;
  all(what, text, ['downlight not working', 'emu electrical', ME.phone]); none(what, text, [...NEVER, ...HIDDEN, ...SAID, 'ocelot', '5550 0102', '@ibis', 'exit sign missing', 'magpie', '48 200', 'kestrel']);
}
{ // A layer that is switched on or off in Redline is so on the sheets of a list too: there it is as one sees it on the screen, and as it is in the pictures.
  const TEAL = '#009999', YELLOW = '#ffff00', on = async f => { const pdf = await app.loadPdfjs(f.bytes.slice(), { ask: false }), n = [0, 0], last = pdf.numPages - 1; for (let i = last; i <= pdf.numPages; i++) { const p = await pdf.getPage(i), vp = p.getViewport({ scale: 0.6 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await p.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise; const count = await colours(c, { TEAL, YELLOW }); n[0] += count.TEAL; n[1] += count.YELLOW; } app.closePdf(pdf); return n; };
  const was = await on(await list({ kind: 'pdf', sheets: 'sheets' })); ok(was[0] > 100 && !was[1], `as the drawing has them: ${was}`);
  app.doc.layers = { 'E-FIRE-Ibis Sprinklers': false, 'Prices Dingo Air': true }; const f = await list({ kind: 'pdf', sheets: 'sheets' }), now = await on(f); ok(!now[0] && now[1] > 100 && f.text.includes('magpie'), `one switched off and one switched on: ${now}`);
  app.doc.layers = null;
}

// ---- a backup -------------------------------------------------------------------------------------------------
{ // It is for oneself and has everything, what is not sent as well. What a photo knew of its place is not in it, nor where the drawing lay on this computer.
  files = []; await app.backup.make(); await until(() => files.length); const z = unzip(files[0].bytes), text = [...z].map(([n, b]) => `${n} ${new TextDecoder('latin1').decode(b)}`).join(' ').toLowerCase();
  all('a backup', text, ['xerus', '@emu', ME.phone]); none('a backup', text, [...PHOTO, ...HERE, 'yakking', 'saola', 'vervet']);
}
// ---- an overlay with layers and comments of its own ------------------------------------------------------------------
{ // What its PDF does not show is not in the file, unless it was switched on here: then one sees it, and so does whoever gets the file.
  await T.fresh('/tests/test-features.pdf', 'Plan.pdf'); await until(() => app.doc && app.doc.name === 'Plan.pdf'); await app.overlay.add('Theirs.pdf', new Uint8Array(await (await fetch('/tests/defects-theirs.pdf')).arrayBuffer()));
  await until(() => app.overlay.layers().length || box.querySelector('.page-grid button'), 20000); if (!app.overlay.layers().length) box.querySelector('.page-grid button').click(); await until(() => app.overlay.layers().length && !app.overlay.layers()[0].busy); await app.overlay.idle(); app.ui.closeSheet();
  const file = async () => (await unpack(app, (await app.overlay.build()).bytes)).text, one = await file(); app.doc.layers = { 'Prices Dingo Air': true }; const two = await file(); app.doc.layers = null;
  ok(one.includes('quokkas') && !found(one, ['magpie', ...HIDDEN, 'cassowary', 'taipan', '48 200']).length, `an overlay goes into the file as it lies on the sheet: ${found(one, ['magpie', ...HIDDEN, 'cassowary', 'taipan', '48 200']).join(', ') || 'nothing that is not seen'}`); ok(two.includes('magpie'), 'and with the layer that was switched on here');
}
app.ui.deliver = deliver; for (const k of ['trades', 'lists', 'jobs', 'me']) app.prefs[k] = null; app.savePrefs();
