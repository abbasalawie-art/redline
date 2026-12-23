// Forms on pages that were added from another PDF: the answers are in the file, each copy of a form keeps its own, what is on a page that
// was taken out is not in the file any more, and a field that is not in order does not stop the rest. Everything in here is invented.
//   node tests/drive.mjs tests/features/forms.js [--phone] [--dark]
const L = app.PDFLib, N = L.PDFName.of, S = s => L.PDFString.of(s), $ = id => document.getElementById(id);
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 30) { if (await f()) return true; await T.wait(30); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && !app.el.layer.classList.contains('loading')); await T.wait(250); };
const get = async f => new Uint8Array(await (await fetch(f)).arrayBuffer()), open = async (name, bytes) => { if (app.doc) await app.removeStored(app.doc.id); await app.openBytes(name, bytes); await ready(); };
const add = async bytes => { const n = app.doc.pageCount, dt = new DataTransfer(), input = $('file-merge'); dt.items.add(new File([bytes], 'Checklist.pdf', { type: 'application/pdf' })); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); await until(() => app.doc.pageCount > n); await ready(); app.ui.closeSheet(); };
const go = async page => { await app.goPage(page); await ready(); };
/** Answer every kind of field on the page: words in the text fields, the given choice in the others. */
const answer = async (page, words, choice) => {
  await go(page); const fs = await app.forms.fieldsOf(page), tap = async i => { await app.forms.tap(`${page}:${i}`); await T.wait(90); };
  for (const [i, f] of fs.entries()) if (f.type === 'text') { await tap(i); $('sheet').querySelector('input, textarea').value = words; app.ui.closeSheet(); }
  if (choice === undefined) return;
  await tap(fs.findIndex(f => f.type === 'radio') + choice); if (choice) await tap(fs.findIndex(f => f.type === 'check'));
  await tap(fs.findIndex(f => f.type === 'choice')); $('sheet').querySelectorAll('.choice')[choice].click(); await T.wait(60);
};
const shown = async page => (await app.forms.fieldsOf(page)).map(f => `${f.type}${f.type === 'radio' ? f.on : ''} ${JSON.stringify(f.name in app.doc.form ? app.doc.form[f.name] : f.initial)}`).join(', ');
const words = async (bytes, pages) => { const pdf = await app.loadPdfjs(bytes), out = []; for (const p of pages) out.push((await (await pdf.getPage(p + 1)).getTextContent()).items.map(x => x.str).join(' ')); app.closePdf(pdf); return out; };
/** Everything a file has in it, on a page or not. */
const inside = async bytes => { let t = ''; for (const [, o] of (await L.PDFDocument.load(bytes)).context.enumerateIndirectObjects()) { t += String(o); if (o instanceof L.PDFRawStream) try { t += new TextDecoder('latin1').decode(L.decodePDFRawStream(o).decode()); } catch { /* a picture */ } } return t.toUpperCase(); };
const holds = (t, s) => { const hex = [...s].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')); return [s, hex.join(''), `00${hex.join('00')}`].some(x => t.includes(x.toUpperCase())); };
const drawing = await get('/tests/test-2page.pdf'), form = await get('/tests/test-form.pdf'), WORDS = ['First', 'Second', 'Third'];

// ---- two of the same checklist, added to a drawing and to the form itself --------------------------
for (const [what, bytes] of [['a drawing', drawing], ['a form', form]]) {
  await open('Drawing.pdf', bytes); const n = app.doc.pageCount; await add(form); await add(form);
  const pages = [...(what === 'a form' ? [0] : []), n, n + 1]; for (const [i, p] of pages.entries()) await answer(p, WORDS[i], i);
  const was = []; for (const p of pages) was.push(await shown(p));
  ok(new Set(was).size === pages.length, `${pages.length} checklists in ${what} each have their own answers (${was[0]})`);
  const out = await app.buildPdf({}), flat = await words(await app.buildPdf({ flatten: true }), pages); await open('Sent on.pdf', out);
  const now = []; for (const p of pages) now.push(await shown(p));
  ok(JSON.stringify(now) === JSON.stringify(was), `they are in the file that is sent on (${now.at(-1)})`);
  ok(flat.every((t, i) => t.includes(WORDS[i])), 'and in one that cannot be changed');
}
// ---- a drawing that got its checklists from an earlier version: on the pages, not on the list of fields ----
{ const pdf = await L.PDFDocument.load(drawing), src = await L.PDFDocument.load(form); for (let i = 0; i < 2; i++) pdf.addPage((await pdf.copyPages(src, [0]))[0]);
  await open('Earlier.pdf', await pdf.save()); await answer(2, 'Typed before', 1); const was = [await shown(2), await shown(3)]; await add(form); await answer(4, 'New one', 2); const third = await shown(4);
  await open('Sent on.pdf', await app.buildPdf({})); ok(JSON.stringify([await shown(2), await shown(3), await shown(4)]) === JSON.stringify([...was, third]), `one added by an earlier version has its answers in the file too, and a new one does not share them (${await shown(2)})`); }
// ---- pages taken out ---------------------------------------------------------------------------------
window.confirm = () => true;
await open('Drawing.pdf', drawing); await add(form); await answer(2, 'Not for others', 0);
const pull = async pages => { window.prompt = () => pages; const n = T.saved.length; app.pagesTool.extract(); await until(() => T.saved.length > n); return get(`/tests/out/${encodeURIComponent(T.saved.at(-1).name)}`); };
{ const t = await inside(await pull('1')), all = await inside(await app.buildPdf({})); ok(holds(all, 'Client services') && holds(all, 'Not for others') && !holds(t, 'Client services') && !holds(t, 'Not for others'), 'a page pulled out has nothing of the checklist with it'); }
await go(2); app.pagesTool.remove(); await until(() => app.doc.pageCount === 2); await ready();
{ const t = await inside(await app.buildPdf({})); ok(!holds(t, 'Client services') && !holds(t, 'Not for others'), 'a checklist that was deleted is out of the file'); }
await add(form); ok(!(await shown(2)).includes('Not for others'), `and does not come back with its answers when it is added again (${await shown(2)})`);
// ---- a form made elsewhere: fields on two pages, lettering set for the form as a whole, a place to sign --------
const odd = await L.PDFDocument.create(), ctx = odd.context, leaf = [odd.addPage([595, 842]), odd.addPage([595, 842])], annots = [[], []];
const box = (p, rect, o) => { const r = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Widget', Rect: rect, F: 4, P: leaf[p].ref, ...o })); annots[p].push(r); return r; };
const job = ctx.nextRef(), site = ctx.nextRef();
ctx.assign(job, ctx.obj({ FT: 'Tx', T: S('Job'), Kids: [box(0, [50, 700, 250, 720], { Parent: job }), box(1, [50, 700, 250, 720], { Parent: job })] }));
ctx.assign(site, ctx.obj({ T: S('Site'), Kids: [box(0, [50, 640, 250, 660], { Parent: site, FT: 'Tx', T: S('Street') }), box(1, [50, 580, 250, 660], { Parent: site, FT: 'Tx', T: S('Notes'), Ff: 4096 })] }));
const look = ctx.register(ctx.stream('0 0 1 rg 0 0 200 40 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 40] })), signed = box(1, [50, 500, 250, 540], { FT: 'Sig', T: S('Signed'), V: ctx.register(ctx.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite' })), AP: { N: look } });
leaf.forEach((p, i) => p.node.set(N('Annots'), ctx.obj(annots[i])));
odd.catalog.set(N('AcroForm'), ctx.register(ctx.obj({ Fields: [job, site, signed], DA: S('/Helv 0 Tf 0 g'), DR: { Font: { Helv: ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' })) } } })));
const other = new Uint8Array(await odd.save()), listed = async bytes => (await L.PDFDocument.load(bytes)).getForm().getFields().map(f => `${f.getName()}: ${f instanceof L.PDFTextField ? f.getText() : ''}`).join(', ');
await open('Odd.pdf', other); await answer(1, 'Several lines'); { const t = await listed(await app.buildPdf({})); ok(/Notes: Several lines/.test(t) && /Job: Several lines/.test(t), `an answer of several lines is written where the lettering is set for the form as a whole (${t})`); }
{ await answer(0, 'Only on the first'); await answer(1, 'On the second'); const t = await inside(await pull('2')); ok(holds(t, 'On the second') && !holds(t, 'Only on the first'), 'pulling out its second page leaves the answers of the first behind'); }
await open('Drawing.pdf', drawing); await add(other); await add(other); await answer(2, 'One'); await answer(3, 'Two'); await answer(5, 'Three');
{ const t = await listed(await app.buildPdf({})); ok(t === 'Job: Two, Site.Street: One, Site.Notes: Two, Job 2: Three, Site 2.Street: undefined, Site 2.Notes: Three', `added twice: a field that is on two pages has one answer in each copy, and a given signature is not a field here (${t})`); }
await go(2); app.pagesTool.remove(); await until(() => app.doc.pageCount === 5); await ready();
{ const t = await listed(await app.buildPdf({})), flat = await words(await app.buildPdf({ flatten: true }), [2, 3, 4]); ok(t.startsWith('Job: Two, Site.Notes: Two, Job 2: Three') && !/Site\.Street/.test(t) && /Two Two/.test(flat[0]) && /Three/.test(flat[1]) && /Three Three/.test(flat[2]), `the first page of one deleted: what is on its second page stays (${t}) (${flat})`); }
// ---- one question with its buttons on three pages ------------------------------------------------------
const make = async (n, fill) => {
  const pdf = await L.PDFDocument.create(), c = pdf.context, sheets = Array.from({ length: n }, () => pdf.addPage([595, 842])), lists = sheets.map(() => []);
  const put = (p, y, o) => { const r = c.register(c.obj({ Type: 'Annot', Subtype: 'Widget', Rect: [50, y, 250, y + 20], F: 4, P: sheets[p].ref, ...o })); lists[p].push(r); return r; };
  const Fields = fill(c, put, lists); sheets.forEach((p, i) => p.node.set(N('Annots'), c.obj(lists[i])));
  pdf.catalog.set(N('AcroForm'), c.register(c.obj({ Fields, DA: S('/Helv 0 Tf 0 g') }))); return new Uint8Array(await pdf.save());
};
const text = (name, more) => ({ T: S(name), FT: 'Tx', DA: S('/Helv 10 Tf 0 g'), ...more });
/** Which pages have a button that is on, and what the file says the answer is. */
const marked = async bytes => { const d = await L.PDFDocument.load(bytes), f = d.getForm().getFields()[0]; return `${d.getPages().map(p => p.node.Annots().asArray().map(r => d.context.lookup(r).get(N('AS'))).some(x => x && x !== N('Off')) ? 'on' : 'off')} ${f ? f.getSelected() : 'no question'}`; };
const press = async page => { await go(page); await app.forms.tap(`${page}:0`); await T.wait(60); }, drop = async page => { const n = app.doc.pageCount; await go(page); app.pagesTool.remove(); await until(() => app.doc.pageCount < n); await ready(); };
{ const pdf = await L.PDFDocument.create(), often = pdf.getForm().createRadioGroup('Visits'); for (const x of ['Monthly', 'Quarterly', 'Yearly']) { const p = pdf.addPage([595, 842]); p.drawText(`Sheet ${x}`, { x: 80, y: 700 }); often.addOptionToPage(x, p, { x: 50, y: 700, width: 20, height: 20 }); }
  const plan = new Uint8Array(await pdf.save()); await open('Plan.pdf', plan); await press(1); const pulled = await marked(await pull('2-3')); await drop(0); const out = await app.buildPdf({}), now = await marked(out);
  ok(now === 'on,off Quarterly' && pulled === now && (await shown(0)).endsWith('"Quarterly"'), `the page of one of its buttons deleted, or left behind: the answer is still the one that was given (${now}, ${pulled})`);
  ok(!holds(await inside(out), 'Sheet Monthly'), 'and that page itself is not in the file');
  await drop(0); await press(0); ok(await marked(await app.buildPdf({})) === 'on Yearly', 'the last one can still be chosen'); }
{ const ways = ['Red', 'Green', 'Blue'], look = (c, n) => ({ N: { [n]: c.register(c.stream('2 2 12 12 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 16, 16] })), Off: c.register(c.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 16, 16] })) } });
  await open('Colours.pdf', await make(4, (c, put) => { const r = c.nextRef(); c.assign(r, c.obj({ T: S('Paintwork'), FT: 'Btn', Ff: 32768, V: N('Blue'), Kids: ways.map((n, p) => put(p, 700, { Parent: r, AS: N(n === 'Blue' ? n : 'Off'), AP: look(c, n) })) })); put(3, 700, { Subtype: 'Text' }); return [r]; }));
  await press(0); await drop(0); const t = await marked(await app.buildPdf({})); ok(t === 'off,off,off Red', `an answer that went with its page does not bring the earlier one back (${t})`);
  await drop(0); await drop(0); const all = await inside(await app.buildPdf({})); ok(!holds(all, 'Paintwork'), 'when all its pages are out the question is out of the file'); }
// ---- a sheet that shares its fields with a copy of it --------------------------------------------------
await open('Copied.pdf', await make(3, (c, put, lists) => { const f = c.nextRef(), k = put(0, 660, { Parent: f }), g = put(0, 700, text('Alone')); c.assign(f, c.obj(text('Group', { Kids: [k] }))); lists[1].push(k, g); return [g, f]; }));
await drop(0); { const t = await listed(app.doc.bytes); await answer(0, 'Both'); const pdf = await app.loadPdfjs(await app.buildPdf({})), a = await (await pdf.getPage(1)).getAnnotations(); app.closePdf(pdf);
  ok(t === 'Alone: undefined, Group: undefined' && a.length === 2 && a.every(x => x.fieldValue === 'Both' && x.hasAppearance), `one of the two deleted: the other can still be filled in (${a.map(x => `${x.fieldName} ${x.fieldValue} ${x.hasAppearance}`)})`); }
// ---- a form with a field that is not in order, added to one that is ------------------------------------
for (const [what, fill] of Object.entries({
  'a box that is not in the file any more': (c, put) => { const f = c.nextRef(); c.assign(f, c.obj(text('Odd', { V: S('x'), Kids: [put(0, 700, { Parent: f }), L.PDFRef.of(900)] }))); return [f]; },
  'more words than its cells': (c, put) => [put(0, 700, text('Odd', { V: S('123456'), MaxLen: 4, Ff: 1 << 24 }))],
  'no place on the page': (c, put) => [put(0, 700, text('Odd', { Rect: undefined }))],
  'no type': (c, put) => { const f = c.nextRef(); c.assign(f, c.obj({ T: S('Odd'), Kids: [put(0, 700, text('In order', { Parent: f })), put(0, 660, { T: S('Untyped'), Parent: f })] })); return [f]; },
})) {
  await open('Form.pdf', form); await add(await make(1, (c, put) => [...fill(c, put), put(0, 500, text('Last'))])); await answer(0, 'Here'); await go(1); { const i = (await app.forms.fieldsOf(1)).findIndex(f => f.name === 'Last'); await app.forms.tap(`1:${i}`); $('sheet').querySelector('input').value = 'There'; app.ui.closeSheet(); }
  const t = await app.buildPdf({}).then(listed, e => `not saved: ${String(e.message).slice(0, 80)}`), flat = /box/.test(what) ? await app.buildPdf({ flatten: true }).then(b => words(b, [0, 1]), () => ['', '']) : ['Here', 'There'];
  ok(/address: Here/.test(t) && /Last: There/.test(t) && flat[0].includes('Here') && flat[1].includes('There'), `a field with ${what} on an added page: the drawing is saved, with the other answers (${t})`);
}
await app.removeStored(app.doc.id);
