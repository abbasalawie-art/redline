// What a trade gets, and above all what it does not get: every finished file is taken apart and searched for the others.
//   node tests/make-defects.mjs                               once, for the drawings
//   node tests/drive.mjs tests/features/trade-lists.js [--phone | --ipad] [--timeout 240]
// The building, the firms, the people and the defects are invented (tests/defects-set.js, tests/make-defects.mjs).
const { put, FIRMS, ME, JOB, COUNTED, noteOf } = await import('/tests/defects-set.js'), { unpack, colours } = await import('/tests/unpack.js'), { buildLists } = await import('/js/trade-lists.js'), { dayText, today } = await import('/js/days.js');
const until = async (f, ms = 20000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return true; await T.wait(50); } return false; };
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}${JSON.stringify(a) === JSON.stringify(b) ? '' : `: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`}`);
const pins = () => app.markups.filter(m => m.type === 'pin'), no = n => pins().find(m => m.n === n), TRADES = Object.keys(COUNTED);
const job = { said: [], stopped: false, say(t) { this.said.push(t); }, async breath() { return !this.stopped; } };
const build = async (trades, o) => { job.said = []; return buildLists(app, trades, o, job); };
const keep = l => fetch(`/__save?name=${encodeURIComponent(`lists ${l.name}`)}`, { method: 'POST', body: l.bytes });
// Every trade has pins of a colour of its own, so that one sees in a picture whose they are; what is fixed is green, what others wrote is magenta.
const COLOUR = { Electrical: '#e11d2a', Fire: '#1d4ed8', Mechanical: '#f59e0b', Hydraulic: '#06b6d4', Builder: '#7c3aed', Communications: '#84cc16' }, FIXED = '#16a34a', THEIRS = '#ff00ff', NONE = '#f472b6', HIDDEN = '#ffff00';          // the last is on a layer that is switched off
const open = async (url, more = {}) => {
  app.ui.closeSheet(); await T.fresh(url, 'Northshore House E101-E102.pdf'); await until(() => app.doc && app.doc.pageCount === 3);
  await put(app, more); for (const m of pins()) m.color = COLOUR[m.trade] || NONE; app.changed(); await T.wait(200);
};
const words = s => String(s).toLowerCase().match(/[a-z0-9@.]{5,}/g) || [];
// Words other people left in the drawing, each of them nowhere else.
const LEFT = ['quokkas', 'dimmer', 'wombat', 'numbat', 'bandicoot', 'platypus', 'echidna'], NEVER = ['bilby', 'cassowary', 'brolga', 'lorikeet', 'galah', 'taipan', 'dingo', 'possum', 'jabiru', 'ocelot', 'kestrel', 'goanna', 'kookaburra', 'wallaby', 'sprinklers', '0491', 'colleague', 'magpie'];

app.prefs.trades = null; app.prefs.lists = null;
await open('/tests/defects-theirs.pdf', { photos: false });
const sheetWords = new Set(), clean = await app.loadPdfjs(new Uint8Array(await (await fetch('/tests/defects.pdf')).arrayBuffer()), { ask: false });
for (let i = 1; i <= 3; i++) for (const t of (await (await clean.getPage(i)).getTextContent()).items) words(t.str).forEach(w => sheetWords.add(w));
app.closePdf(clean);
const LIST_WORDS = new Set(words('checked defects missing numbers whole drawing overdue since fixed longer behind their these there which about other those again looked accepted picture place sheet sheets first'));          // the first is what the field in the title block says
/** What no file of this trade may say: every word of the notes, firms, people, addresses and numbers of the others that is not also one of its own or of the drawing. */
function forbidden(trade) {
  const own = new Set([...COUNTED[trade].todo, ...COUNTED[trade].fixed].flatMap(n => words(noteOf(n))).concat(words(Object.values(FIRMS[trade] || {}).join(' ')), words(Object.values({ ...ME, ...JOB }).join(' '))));
  const others = TRADES.filter(t => t !== trade).flatMap(t => [...[...COUNTED[t].todo, ...COUNTED[t].fixed].flatMap(n => words(noteOf(n))), ...words(Object.values(FIRMS[t] || {}).join(' ')), ...(FIRMS[t] ? [FIRMS[t].phone, FIRMS[t].firm.toLowerCase(), FIRMS[t].contact.toLowerCase()] : [])]);
  return [...new Set([...others, ...words(noteOf(29)), t => t].filter(w => typeof w === 'string' && !own.has(w) && !sheetWords.has(w) && !LIST_WORDS.has(w)))];
}
const heard = (text, list) => list.filter(w => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(text));
{ // The search itself finds what is there: the drawing as it came has all of it, and a list has its own words.
  const { text } = await unpack(app, app.doc.bytes);
  same(heard(text, [...LEFT, ...NEVER].filter(w => w !== 'colleague' && w !== 'wallaby')).length, LEFT.length + NEVER.length - 2, 'the drawing has every word that is not to get out, and the search finds it');
  ok(TRADES.every(t => forbidden(t).length > 40), `it looks for ${TRADES.map(t => forbidden(t).length).join(', ')} words of others`);
}

// ---- nothing of the others, in any file ----
for (const o of [{ kind: 'pdf', sheets: 'sheets' }, { kind: 'pdf', sheets: 'pictures' }, { kind: 'pdf', sheets: 'none' }, { kind: 'docx', sheets: 'pictures' }, { kind: 'xlsx', sheets: 'none' }]) {
  const what = `${o.kind}, ${o.sheets}`, got = await build(TRADES, o);
  same([got.failed, got.lists.map(l => l.trade)], [[], TRADES], `${what}: six lists`);
  if (o.kind === 'xlsx') ok(!job.said.some(s => /sheet/.test(s)), 'Excel: no sheet is drawn'); else ok(job.said.includes('Drawing sheet 2 of 2') && job.said.includes('Fire: list 2 of 6'), `${what}: it says how far it is: ${job.said.slice(1, 5).join(', ')}`);
  for (const l of got.lists) {
    await keep({ ...l, name: `${o.sheets} ${l.name}` });
    const c = COUNTED[l.trade], file = await unpack(app, l.bytes), { text, images, names, pages } = file, bad = heard(text, [...forbidden(l.trade), ...LEFT, ...NEVER.filter(w => l.trade !== 'Mechanical' || w !== 'dingo').filter(w => l.trade !== 'Fire' || w !== 'sprinklers')]);
    ok(!bad.length, `${what}, ${l.trade}: nothing of the others in ${file.objects} parts${bad.length ? `: ${bad.join(', ')}` : ''}`);
    ok(!names.some(n => /redline|bsi|pieceinfo|metadata|embeddedfile|outlines|acroform|ocproperties/i.test(n) && !/^OCProperties$/.test(n)) || o.kind !== 'pdf', `${what}, ${l.trade}: no names of what programs keep in a file: ${names.filter(n => /redline|bsi|pieceinfo|metadata|embeddedfile|outlines|acroform/i.test(n)).slice(0, 5)}`);
    ok(c.todo.every(n => text.includes(noteOf(n).split('\n')[0].toLowerCase().split(' ').slice(0, 2).join(' '))) || words(noteOf(c.todo[0])).every(w => text.includes(w)), `${what}, ${l.trade}: its own are in it`);
    for (const v of [ME.phone, ME.email.toLowerCase(), ME.firm.toLowerCase(), JOB.address.toLowerCase(), dayText(today()).toLowerCase()]) if (!text.includes(v)) ok(false, `${what}, ${l.trade}: the head has ${v}`);
    if (FIRMS[l.trade]) ok(text.includes(FIRMS[l.trade].firm.toLowerCase()) && text.includes(FIRMS[l.trade].contact.toLowerCase()), `${what}, ${l.trade}: for whom it is`);
    // In the pictures: its own colour, and none of the others'.
    const seen = {};
    for (const im of images) for (const [k, n] of Object.entries(await colours(im, { ...COLOUR, FIXED, THEIRS, NONE, HIDDEN }))) seen[k] = (seen[k] || 0) + n;
    const alien = Object.entries(seen).filter(([k, n]) => k !== l.trade && n > 25);
    if (o.kind !== 'xlsx') ok(images.length === c.todo.length + (o.sheets === 'pictures' ? c.sheets.length : 0) && seen[l.trade] > 100 && !alien.length, `${what}, ${l.trade}: ${images.length} pictures with its own pins only${alien.length ? `: ${JSON.stringify(alien)}` : ''}`);
    if (o.kind === 'pdf') {
      const n = pages.length, front = o.sheets === 'none' ? n : n - c.sheets.length, first = pages.slice(0, front).map(p => p.text).join(' ');
      ok(pages.every(p => !p.others.length), `${what}, ${l.trade}: nothing lies on the pages but links`);
      ok(first.includes(`${c.todo.length} defects to fix${c.late.length ? `: ${c.late.length} overdue` : ''}${c.rejected.length ? `, ${c.rejected.length} not accepted` : ''}.`), `${what}, ${l.trade}: how many there are is said on top`);
      same([(first.match(/Done:/g) || []).length, (first.match(/Date:/g) || []).length], [c.todo.length, c.todo.length], `${what}, ${l.trade}: a line to sign for each`);
      ok(first.includes('The numbers are those of the whole drawing, so some are missing here.'), `${what}, ${l.trade}: that numbers are missing`);
      // The sheets behind it, drawn as a reader draws them.
      if (o.sheets === 'sheets') {
        const pdf = await app.loadPdfjs(l.bytes.slice(), { ask: false }), on = {};
        try { for (let i = front; i < n; i++) { const { w, h } = pages[i], v = await app.viewer.renderRegion(i, { x: 0, y: 0, w: Math.max(w, h), h: Math.min(w, h) }, 0.6, { background: '#ffffff', source: pdf }); for (const [k, x] of Object.entries(await colours(v, { ...COLOUR, FIXED, THEIRS, NONE, HIDDEN }))) on[k] = (on[k] || 0) + x; v.width = v.height = 1; } } finally { app.closePdf(pdf); }
        const wrong = Object.entries(on).filter(([k, x]) => k !== l.trade && x > 5); ok(on[l.trade] > 40 * c.todo.length && !wrong.length, `${what}, ${l.trade}: on its sheets are its own pins and nobody else's${wrong.length ? `: ${JSON.stringify(wrong)}` : ''}`);
      }
      const to = pages.slice(0, front).reduce((k, p) => k + p.links.length, 0), back = pages.slice(front).reduce((k, p) => k + p.links.length, 0);
      if (o.sheets === 'none') same(to, 0, `${what}, ${l.trade}: no links without sheets`); else ok(to === c.todo.length && back >= c.todo.length, `${what}, ${l.trade}: from each picture to its place and back: ${to}, ${back}`);
    }
  }
}
// ---- what others wrote, and one's own, only when they are asked for ----
{
  const { newId } = await import('/js/tools.js'), k = pins()[0].k, box = (page, x, y) => ({ id: newId(), type: 'rect', page, k, rect: { x, y, w: 60, h: 40 }, color: '#00aa55', width: 6, opacity: 1 });
  app.markups.push(box(0, no(1).p.x + 40, no(1).p.y + 20)); app.changed(); await T.wait(100);
  const GREEN = '#00aa55', see = async l => { const f = await unpack(app, l.bytes), n = { THEIRS: 0, GREEN: 0 }; for (const im of f.images) for (const [c, x] of Object.entries(await colours(im, { THEIRS, GREEN }))) n[c] += x; return { ...f, ...n }; };
  const drawnOn = async l => { const pdf = await app.loadPdfjs(l.bytes.slice(), { ask: false }), out = []; try { for (let i = 3; i <= pdf.numPages; i++) { const v = await app.viewer.renderRegion(i - 1, { x: 0, y: 0, w: 2384, h: 1684 }, 0.5, { background: '#ffffff', source: pdf }); out.push(await colours(v, { THEIRS, GREEN })); } } finally { app.closePdf(pdf); } return out; };
  let [l] = (await build(['Electrical'], { kind: 'pdf', sheets: 'sheets' })).lists, f = await see(l), on = await drawnOn(l);
  same([f.THEIRS, f.GREEN, on.map(x => [x.THEIRS, x.GREEN])], [0, 0, [[0, 0], [0, 0]]], 'as it stands: no comment and no other markup, in the pictures and on the sheets');
  [l] = (await build(['Electrical'], { kind: 'pdf', sheets: 'sheets', others: true })).lists; f = await see(l); on = await drawnOn(l);
  ok(f.GREEN > 100 && on[0].GREEN > 100 && !f.THEIRS && !on[0].THEIRS && !on[1].THEIRS, `"Show my other markups": they are there, and still no comment: ${JSON.stringify([f.GREEN, f.THEIRS, on])}`);
  [l] = (await build(['Electrical'], { kind: 'pdf', sheets: 'sheets', theirs: true })).lists; f = await see(l); on = await drawnOn(l); await keep({ ...l, name: `theirs ${l.name}` });
  same(heard(f.text, [...LEFT, ...NEVER.filter(w => w !== 'wallaby')]), LEFT, '"Show them in the lists": the six comments are there, the locked one too; the hidden one, the replies, the file and the rest are not');
  ok(f.THEIRS > 100 && on[0].THEIRS > 2000 && on[1].THEIRS > 500 && !f.GREEN && !on[0].GREEN, `and they are in the pictures and on the sheets: ${JSON.stringify([f.THEIRS, on])}`);
  ok(!/a\. colleague|b\. builder/.test(f.text), 'without who wrote them');
  const [w] = (await build(['Electrical'], { kind: 'docx', sheets: 'pictures', theirs: true })).lists, wf = await see(w);
  ok(wf.THEIRS > 100, 'in the pictures of the Word document as well'); same(heard(wf.text, [...LEFT, ...NEVER]), [], 'whose words say nothing of them');
  app.markups.pop(); app.changed();
}

// ---- a second list, after pins went elsewhere ----
{
  const [first] = (await build(['Electrical'], { kind: 'pdf', sheets: 'none' })).lists;
  same(first.pins.map(([, n]) => n), COUNTED.Electrical.todo, 'what is remembered of a list is which pins were on it');
  // As if it had been sent on 18 Dec, when 6, 7 and 8 were not there yet, and 5 still was to do.
  const at = new Date(`${new Date().getFullYear()}-12-18T10:00`).getTime() - (Date.now() < new Date(`${new Date().getFullYear()}-12-18T10:00`).getTime() ? 365 * 864e5 : 0), last = { at, pins: [1, 2, 3, 4, 5].map(n => [no(n).id, n]) }, day = dayText((await import('/js/days.js')).dayOf(at));
  app.defects.handedOver('Electrical', last);
  let [l] = (await build(['Electrical'], { kind: 'pdf', sheets: 'none' })).lists, t = (await unpack(app, l.bytes)).pages.map(p => p.text).join(' ');
  ok(t.includes(`7 defects to fix: 2 overdue, 1 not accepted, 3 new since the list of ${day}.`), `counted by hand: 2 overdue, 1 not accepted, 3 new: ${/\d+ defects[^.]*\./.exec(t)}`);
  same((t.match(/New on this list/g) || []).length, 3, 'the three are marked');
  ok(t.includes(`Fixed since the list of ${day}`) && t.includes('Kitchen isolator is not labelled'), 'what was fixed since, with what it was');
  ok(!t.includes('No longer on your list'), 'nothing is said of pins that went when none did');
  ok(/3 days overdue/.test(t) && /Looked at again on .{8,12}: not accepted/.test(t), 'days overdue, and what was looked at again');
  app.defects.change([no(1)], { trade: 'Fire' }); app.markups.splice(app.markups.indexOf(no(2)), 1); app.changed();
  for (const kind of ['pdf', 'docx', 'xlsx']) {
    const [x] = (await build(['Electrical'], { kind, sheets: 'none' })).lists, f = await unpack(app, x.bytes);
    ok(f.text.includes('no longer on your list: 1, 2.') && !heard(f.text, ['downlight', 'outlet', 'ibis', 'sprinklers']).length, `${kind}: "No longer on your list: 1, 2.", and not where they went or what they were`);
    ok(f.text.includes('5 defects to fix: 1 overdue, 1 not accepted, 3 new since the list of'), `${kind}: and they are not counted`);
  }
  // All of its numbers in a row: then nothing is missing, and nothing is said.
  for (const m of pins()) if (m.trade === 'Electrical') m.trade = 'Lift'; app.markups.filter(m => m.trade === 'Lift' && m.status !== 'fixed').forEach((m, i) => { m.n = i + 1; }); app.changed();
  [l] = (await build(['Lift'], { kind: 'pdf', sheets: 'none' })).lists; t = (await unpack(app, l.bytes)).pages.map(p => p.text).join(' ');
  ok(!t.includes('The numbers are those of the whole drawing'), 'numbers without gaps: nothing is said of them');
}

// ---- photos: a trade gets its own, and nothing the camera wrote into them ----
{
  await open('/tests/defects.pdf');
  const got = await build(['Electrical', 'Fire'], { kind: 'pdf', sheets: 'sheets' });
  for (const l of got.lists) {
    await keep({ ...l, name: `photos ${l.name}` });
    const f = await unpack(app, l.bytes), n = pins().filter(m => m.trade === l.trade && m.status !== 'fixed').reduce((k, m) => k + (m.photos || []).length, 0);
    same(f.images.length, COUNTED[l.trade].todo.length + n, `${l.trade}: a picture of each place and its ${n} photos`);
    ok(l.size < 6e6, `${l.trade}: ${(l.size / 1e6).toFixed(1)} MB`);
  }
}

// ---- the way it goes on site: saved, and opened again from the file, which has every pin with its words, its photos, the trades and the firms in it ----
{
  await open('/tests/defects-theirs.pdf'); app.doc.trades = { ...(app.doc.trades || {}), Fire: { last: { at: Date.now() - 9 * 864e5, pins: [[no(9).id, 9]] } } }; no(9).talk = [{ id: 'ABCDEFGHABCDEFGH', by: 'A. Colleague', at: '2026-12-20T01:00:00.000Z', text: 'Jabiru says no' }]; app.changed(); await T.wait(100);
  const saved = await app.buildPdf(), was = await unpack(app, saved); ok(was.text.includes('exit sign') && was.text.includes('jabiru') && was.text.includes(FIRMS.Fire.firm.toLowerCase()) && was.names.includes('RedlineInfo'), 'the saved drawing has all of it');
  app.ui.closeSheet(); app.prefs.jobs = null; await T.fresh('/tests/test-2page.pdf'); await app.openBytes('Opened again.pdf', saved); await until(() => app.doc && app.doc.name === 'Opened again.pdf' && pins().length === 30); app.job.set({ ...JOB }); for (const [t, f] of Object.entries(FIRMS)) app.job.setFirm(t, f); await T.wait(100);
  same([app.doc.pageCount, pins().length, no(9).trade], [3, 30, 'Fire'], 'opened again it is the same drawing');
  for (const o of [{ kind: 'pdf', sheets: 'sheets' }, { kind: 'docx', sheets: 'pictures' }]) for (const l of (o.kind === 'docx' && pins().forEach(m => { m.photos = []; }), await build(TRADES, o)).lists) {          // the second time without photos: they have the colours of the pins in them
    await keep({ ...l, name: `again ${l.name}` }); const f = await unpack(app, l.bytes), bad = heard(f.text, [...forbidden(l.trade), ...LEFT, ...NEVER.filter(w => (l.trade !== 'Mechanical' || w !== 'dingo') && (l.trade !== 'Fire' || w !== 'sprinklers'))]), seen = {};
    for (const im of f.images) for (const [k, n] of Object.entries(await colours(im, { ...COLOUR, FIXED, THEIRS, HIDDEN }))) seen[k] = (seen[k] || 0) + n;
    const alien = Object.entries(seen).filter(([k, n]) => k !== l.trade && n > 25), n = pins().filter(m => m.trade === l.trade && m.status !== 'fixed').reduce((k, m) => k + (m.photos || []).length, 0);
    ok(!bad.length && !f.names.some(x => /redline|bsi/i.test(x)) && f.images.length === COUNTED[l.trade].todo.length + n + (o.sheets === 'pictures' ? COUNTED[l.trade].sheets.length : 0), `${o.kind}, ${l.trade}, from the file: nothing of the others${bad.length ? `: ${bad.join(', ')}` : ''}, ${f.images.length} pictures with its ${n} photos`);
    if (!n) ok(!alien.length && seen[l.trade] > 100, `${o.kind}, ${l.trade}: and no pin of theirs in them${alien.length ? `: ${JSON.stringify(alien)}` : ''}`);
  }
}

// ---- a drawing with a lock against changes: the list has none, as every file Redline writes, and opens without a password ----
{
  const { newId } = await import('/js/tools.js');
  app.ui.closeSheet(); await T.fresh('/tests/test-a1-secured.pdf', 'Secured.pdf'); await until(() => app.doc && app.doc.name === 'Secured.pdf'); const { k, w, h } = await app.viewer.pageInfo(0);
  app.markups.push(...[['Electrical', 'Isolator missing', 0.3], ['Fire', 'Quokkas ate the head', 0.6]].map(([trade, note, x], i) => ({ id: newId(), type: 'pin', page: 0, k, p: { x: w * x, y: h * x }, n: i + 1, note, color: COLOUR[trade], size: 1, opacity: 1, photos: [], trade }))); app.changed(); await T.wait(100);
  const [l] = (await build(['Electrical'], { kind: 'pdf', sheets: 'sheets' })).lists; await keep({ ...l, name: `secured ${l.name}` });
  const raw = new TextDecoder('latin1').decode(l.bytes), pdf = await app.PDFLib.PDFDocument.load(l.bytes), shown = await app.loadPdfjs(l.bytes.slice(), { ask: false }), said = (await (await shown.getPage(shown.numPages)).getTextContent()).items.map(t => t.str).join(' '); app.closePdf(shown);
  ok(!raw.includes('/Encrypt') && pdf.getPageCount() === 2 && said.length > 20, `one page and the sheet, readable without a password: "${said.slice(0, 40)}"`);
  const f = await unpack(app, l.bytes); same([f.text.includes('isolator missing'), f.text.includes('quokkas'), f.images.length], [true, false, 1], 'its own defect, and not the other one');
}

// ---- a drawing whose page tree turns its pages, and one with sheets in four ways round ----
{
  const { PDFDocument, PDFName, PDFNumber } = app.PDFLib, src = await PDFDocument.load(new Uint8Array(await (await fetch('/tests/defects.pdf')).arrayBuffer()));
  src.catalog.Pages().set(PDFName.of('Rotate'), PDFNumber.of(90)); src.catalog.Pages().set(PDFName.of('CropBox'), src.context.obj([0, 0, 2000, 1600]));
  for (const p of src.getPages()) { p.node.delete(PDFName.of('Rotate')); p.node.delete(PDFName.of('CropBox')); }
  app.ui.closeSheet(); await T.fresh('/tests/defects.pdf'); await app.openBytes('Turned.pdf', await src.save()); await until(() => app.doc && app.doc.name === 'Turned.pdf'); await put(app, { photos: false });
  for (const m of pins()) { m.color = COLOUR[m.trade] || NONE; m.p = { x: 300 + m.n * 30, y: 500 + (m.n % 7) * 60 }; } app.changed();
  const [l] = (await build(['Electrical'], { kind: 'pdf', sheets: 'sheets' })).lists, f = await unpack(app, l.bytes); await keep({ ...l, name: `turned ${l.name}` });
  same(f.pages.map(p => [Math.round(p.w), Math.round(p.h)]), [[595, 842], [595, 842], [1600, 2000], [1600, 2000]], 'the pages of the list stand upright, and the sheets are turned as they were');
  const pdf = await app.loadPdfjs(l.bytes.slice(), { ask: false }), link = f.pages[2].links[0], v = (await pdf.getPage(3)).getViewport({ scale: 1 }), [x0, y0] = v.convertToViewportPoint(link.rect[0], link.rect[1]), [x1, y1] = v.convertToViewportPoint(link.rect[2], link.rect[3]), at = [(x0 + x1) / 2, (y0 + y1) / 2];
  ok(pins().some(m => m.trade === 'Electrical' && Math.hypot(m.p.x - at[0], m.p.y - at[1]) < 2), `the link back lies on its pin: ${at.map(Math.round)}`);
  const c = await app.viewer.renderRegion(2, { x: at[0] - 20, y: at[1] - 20, w: 40, h: 40 }, 2, { background: '#ffffff', source: pdf }), n = await colours(c, { own: COLOUR.Electrical }); app.closePdf(pdf);
  ok(n.own > 100, `and the pin is there: ${n.own} dots`);
}

// ---- what programs and phones leave inside a drawing itself: in its pictures, on its objects and in the marks around what is drawn ----
{
  const L = app.PDFLib, N = L.PDFName.of, latin = s => Uint8Array.from(s, c => c.charCodeAt(0)), join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const seg = (id, s) => join(Uint8Array.of(0xff, id, (s.length + 2) >> 8, (s.length + 2) & 255), latin(s)), c = document.createElement('canvas'); c.width = 64; c.height = 48; { const g = c.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, 64, 48); }
  const jpg = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg'))).arrayBuffer()), phone = join(jpg.subarray(0, 2), seg(0xe1, 'Exif\0\0II*\0 zebraplace 2026:12:01 10:11:12'), seg(0xe1, 'http://ns.adobe.com/xap/1.0/\0<x>zebraxmp</x>'), seg(0xed, 'Photoshop 3.0\0zebraiptc'), seg(0xfe, 'zebraremark'), jpg.subarray(2), latin('zebrabehind'));
  const src = await L.PDFDocument.load(new Uint8Array(await (await fetch('/tests/defects.pdf')).arrayBuffer())), ctx = src.context, one = src.getPages()[0], im = { Type: 'XObject', Subtype: 'Image', Width: 64, Height: 48, BitsPerComponent: 8, ColorSpace: 'DeviceRGB' };
  const a = ctx.register(ctx.stream(phone, { ...im, Filter: 'DCTDecode', BSITitle: L.PDFString.of('zebratitle'), Name: 'zebraname' })), packed = new Uint8Array(await new Response(new Blob([phone]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), b = ctx.register(ctx.stream(packed, { ...im, Filter: ['FlateDecode', 'DCTDecode'] }));
  one.node.normalize(); one.node.setXObject(N('Zeb1'), a); one.node.setXObject(N('Zeb2'), b);
  one.node.Resources().set(N('Properties'), ctx.obj({ MC9: { Title: L.PDFString.of('zebraprop'), Kind: 'zebrakind' } })); one.node.Resources().set(N('ExtGState'), ctx.obj({ G9: { Type: 'ExtGState', ca: 1, Who: L.PDFString.of('zebrastate') } }));
  one.node.addContentStream(ctx.register(ctx.flateStream('/Span <</ActualText (zebraactual) /E (zebraexpand)>> BDC q 64 0 0 48 1700 900 cm /Zeb1 Do Q EMC % zebraline\nq 64 0 0 48 1800 900 cm /Zeb2 Do Q /Note /MC9 BDC /G9 gs 0 0 1 rg 1700 800 10 10 re f EMC /BBMarkup <</T (zebraauthor) /Sub <</X [(zebradeep)]>>>> DP /P <</MCID 7>> BDC 1720 800 10 10 re f EMC')));
  app.ui.closeSheet(); await T.fresh('/tests/defects.pdf'); await app.openBytes('Zebra.pdf', await src.save()); await until(() => app.doc && app.doc.name === 'Zebra.pdf'); await put(app, { photos: false });
  // Another PDF laid over it, which is on the screen the whole time.
  const over = await L.PDFDocument.create(), p = over.addPage([2384, 1684]), font = await over.embedFont('Helvetica'); for (let i = 0; i < 9; i++) { p.drawText('zebraover', { x: 60 + i * 260, y: 700, size: 30, font }); p.drawLine({ start: { x: i * 260, y: 0 }, end: { x: i * 260, y: 1684 }, thickness: 40 }); }
  const url = URL.createObjectURL(new Blob([await over.save()], { type: 'application/pdf' })); app.overlay.start(); await T.wait(100); await T.choose('over-file', url, 'Zebra over.pdf', 'application/pdf'); await until(() => app.overlay.layers().length === 1 && app.overlay.on && app.overlay.placeOf(app.overlay.layers()[0])); await app.overlay.idle(); app.ui.closeSheet(); URL.revokeObjectURL(url);
  const hidden = t => [...new Set(t.match(/zebra[a-z]+/g) || [])].filter(w => w !== 'zebra').sort(), from = hidden((await unpack(app, app.doc.bytes)).text), [l] = (await build(['Electrical'], { kind: 'pdf', sheets: 'sheets' })).lists, f = await unpack(app, l.bytes); await keep({ ...l, name: `zebra ${l.name}` });
  same(from.length, 15, 'a drawing with words in all the places nobody looks at'); same(hidden(f.text), [], 'the list has none of them: where and when a picture was taken, who drew what, what a program noted');
  const pdf = await app.loadPdfjs(l.bytes.slice(), { ask: false }), at = await app.viewer.pageInfo(0), v = await app.viewer.renderRegion(2, { x: 0, y: 0, w: at.w, h: at.h }, 0.5, { background: '#ffffff', source: pdf }), n = await colours(v, { THEIRS, blue: '#0000ff', over: app.overlay.layers()[0].color }); let laid = n.over; for (const i of f.images) laid += (await colours(i, { over: app.overlay.layers()[0].color })).over; app.closePdf(pdf);
  ok(n.THEIRS > 1300 && n.blue > 30, `and the sheet looks as it did, both pictures on it: ${JSON.stringify(n)}`); ok(app.overlay.on && laid < 300, `without what is laid over it on the screen: ${laid} dots of its colour`);
}

// ---- a pin somebody changed in another program comes back as a comment. It is still a pin, and of another trade ----
{
  await open('/tests/defects.pdf', { photos: false }); no(28).note = 'Ibis in the plant room';
  const L = app.PDFLib, N = L.PDFName.of, pdf = await L.PDFDocument.load(await app.buildPdf({}), { updateMetadata: false }); let n = 0;
  for (const p of pdf.getPages()) for (let i = 0, list = p.node.Annots(); list && i < list.size(); i++) {
    const d = list.lookup(i), t = d.get(N('Contents')) ? d.lookup(N('Contents')).decodeText() : '', k = ['Exit sign', 'Emergency', 'Speaker'].findIndex(w => t.includes(w)); if (k < 0) continue;
    n++; d.set(N('M'), L.PDFString.of("D:20270104030000+11'00'")); d.set(N('CA'), pdf.context.obj(0.9)); if (k) d.set(N('Subj'), L.PDFString.of('Changed')); if (k > 1) d.set(N('F'), pdf.context.obj(132));          // the last is locked: it does not come back at all
  }
  app.ui.closeSheet(); await T.fresh('/tests/test-2page.pdf'); await app.openBytes('Changed.pdf', await pdf.save()); await until(() => app.doc && app.doc.name === 'Changed.pdf' && pins().length > 20); await T.wait(100);
  same([n, pins().length, app.markups.filter(m => m.type === 'ext').length], [3, 27, 2], 'three pins of others changed there: two are markups now, the locked one is part of the drawing');
  for (const o of [{ kind: 'pdf', sheets: 'sheets' }, { kind: 'docx', sheets: 'pictures' }]) for (const more of [{ others: true }, { theirs: true }, { others: true, theirs: true }]) {
    const [l] = (await build(['Electrical'], { ...o, ...more })).lists, f = await unpack(app, l.bytes), seen = {}, add = c => { for (const [k, x] of Object.entries(c)) seen[k] = (seen[k] || 0) + x; };
    for (const im of f.images) add(await colours(im, COLOUR));
    if (o.kind === 'pdf') { const js = await app.loadPdfjs(l.bytes.slice(), { ask: false }); for (let i = js.numPages - 2; i < js.numPages; i++) { const v = await app.viewer.renderRegion(i, { x: 0, y: 0, w: 2384, h: 1684 }, 0.5, { background: '#ffffff', source: js }); add(await colours(v, COLOUR)); v.width = v.height = 1; } app.closePdf(js); }
    ok(seen.Electrical > 100 && !Object.entries(seen).some(([k, x]) => k !== 'Electrical' && x > 25), `${o.kind}, ${Object.keys(more).join(' and ')}: on no list of another trade: ${JSON.stringify(seen)}`);
  }
}
return { said: job.said };
