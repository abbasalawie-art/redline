// While a page is being turned or added, and while a Save is being written, keys do not change the drawing: what they did was lost, or was
// said to be in the file when it was not. Two turns pressed one right after the other leave each markup where it is drawn.
//   node tests/drive.mjs tests/features/while-busy.js [--size 1680x950 | --ipad | --phone]
const $ = id => document.getElementById(id), until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading')); await T.wait(60); };
const L = app.PDFLib, made = async (word, n = 3) => { const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); for (let i = 0; i < n; i++) d.addPage([842, 595]).drawText(`${word} ${i + 1}`, { x: 60, y: 500, size: 40, font: f }); return d.save(); };
const words = async () => { const pdf = await app.pdfjs.getDocument({ data: app.doc.bytes.slice() }).promise, out = []; for (let i = 1; i <= pdf.numPages; i++) out.push((await (await pdf.getPage(i)).getTextContent()).items.map(x => x.str).join('')); pdf.loadingTask.destroy(); return out; };
const box = async (x, y) => { app.setTool('rect'); T.drag(x, y, x + 100, y + 60); await T.wait(60); app.setTool('select'); return app.markups.at(-1); };
const at = () => app.markups.map(m => (m.rect ? `${Math.round(m.rect.x)} ${Math.round(m.rect.y)} on ${m.page + 1}` : m.type)).join('; ');

// ---- the pages ----
await T.fresh('/tests/test-2page.pdf');
await app.openBytes('E101.pdf', await made('Power')); await ready(); await box(100, 100);
await hand.key('Ctrl+Shift+R'); await hand.key('Ctrl+Shift+R'); await T.wait(300); await until(() => $('busy').hidden); await ready();
const rot = (await app.doc.pdf.getPage(1)).rotate, want = { 90: '435 100 on 1', 180: '642 435 on 1' }[rot];
ok(want && at() === want, `turned twice in one go: the page stands at ${rot}, the box where it was drawn (${at()}; ${want})`);

await app.openBytes('E102.pdf', await made('Light')); await ready(); const one = await box(100, 100); app.select(one.id);
app.pagesTool.blank(); const during = !$('busy').hidden; await hand.key('Ctrl+D'); const n = app.markups.length; await until(() => $('busy').hidden); await ready();
ok(during && n === 1 && app.markups.length === n, `Ctrl+D while a page is being added does nothing, and nothing goes missing afterwards (${n}, then ${app.markups.length})`);
await app.goPage(0); await ready(); app.select(app.markups[0].id); await hand.key('Ctrl+D'); await T.wait(60); ok(app.markups.length === 2, 'and works again when it is there');
app.pagesTool.blank(); app.pagesTool.blank(); await T.wait(300); await until(() => $('busy').hidden); await ready();
ok(app.doc.pageCount === 5 && (await words()).filter(Boolean).join() === 'Light 1,Light 2,Light 3' && app.markups.length === 2 && app.markups.every(m => m.page === 0), `asked for twice at once: one page more, the markups on their sheet (${app.doc.pageCount}, ${await words()}, ${at()})`);

// ---- another drawing comes while pages are being changed ----
await app.openBytes('E103.pdf', await made('Data')); await ready(); await box(300, 300); const data = app.doc.id;
await app.tabs.show(app.tabs.list.find(t => t.name === 'E102.pdf').id); await ready();
app.pagesTool.blank(); await app.openStored(data, { stay: true }); await T.wait(300); await until(() => $('busy').hidden); await ready();
const other = async (name, count, marks) => { await app.tabs.show(app.tabs.list.find(t => t.name === name).id); await ready(); return app.doc.pageCount === count && app.markups.length === marks; };
ok(app.doc.name === 'E103.pdf' && app.doc.pageCount === 3 && at() === '300 300 on 1' && (await words()).join() === 'Data 1,Data 2,Data 3', `it has its own pages and its own box (${app.doc.name}, ${await words()}, ${at()})`);
ok(await other('E102.pdf', 6, 2) && (await words()).filter(Boolean).join() === 'Light 1,Light 2,Light 3', `and the first has the new page (${app.doc.pageCount}, ${await words()}, ${at()})`);

// ---- Save ----
if (app.files.canPick) {
  let mid = null; const disk = { name: 'E104.pdf', data: await made('Fire', 2), kind: 'file', time: 1000 };
  Object.assign(disk, { queryPermission: async () => 'granted', getFile: async () => new File([disk.data], disk.name, { lastModified: disk.time }), createWritable: async () => ({ write: async b => { if (mid) await mid(); disk.data = b; }, close: async () => { disk.time++; } }) });
  const inFile = async () => (await (await import('/js/pdf-export.js')).importPdf(L, new Uint8Array(disk.data).slice())).markups.length;
  await app.files.openHandle(disk); await ready(); app.select((await box(100, 100)).id);
  mid = async () => { await hand.key('Ctrl+D'); }; await hand.key('Ctrl+S'); await until(() => !$('busy').hidden); await app.files.idle(); await T.wait(60);
  ok(app.markups.length === 1 && await inFile() === 1 && !app.doc.dirty, `Ctrl+D while a Save is written does nothing (${app.markups.length} here, ${await inFile()} in the file)`);
  mid = async () => { app.duplicateSelected(); }; app.select(app.markups[0].id); app.touch(); await app.files.save(); await T.wait(60);
  ok(app.markups.length === 2 && await inFile() === 1 && app.doc.dirty, `whatever does change it meanwhile still counts as not saved (${app.markups.length} here, ${await inFile()} in the file, ${app.doc.dirty ? 'changes' : 'no changes'})`);
}
// ---- Export ----
// It counts as saved once it has been handed over: the drawing it was made of, as it was then. The window that asks where it goes can stay up for long.
{
  const real = app.desktop, more = () => { app.pushUndo(); app.markups.push({ ...app.markups[0], id: `more${app.markups.length}` }); app.changed(); }; let given = null; app.desktop = { ...(real || {}), save: (f, done) => { given = done; } };
  const out = async () => { given = null; app.ui.exportSheet(); [...$('sheet').querySelectorAll('.choice')].find(b => /Editable markups/.test(b.textContent)).click(); await until(() => given && $('busy').hidden); };
  await app.openBytes('E105.pdf', await made('Risers', 2)); await ready(); await box(100, 100); const risers = app.doc.id;
  await out(); given(); ok(!app.doc.dirty, 'an editable copy handed over: the drawing counts as saved');
  await box(300, 100); await out(); more(); given(); ok(app.doc.dirty, 'changed since it was made, it does not');
  await out(); await app.openBytes('E106.pdf', await made('Boards', 1)); await ready(); await box(100, 100); given(); ok(app.doc.name === 'E106.pdf' && app.doc.dirty, `nor does another drawing that has come into view meanwhile (${app.doc.name}, ${app.doc.dirty ? 'changes' : 'no changes'})`);
  await app.openStored(risers); await ready(); ok(app.doc.dirty, 'and the first is saved when it says so itself'); app.desktop = real; app.ui.closeSheet();
}

// ---- the page goes ----
// A reload, or the tab of the browser closed, a moment after a stroke: it is on the device all the same.
const frame = document.createElement('iframe'); frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; frame.src = '/'; document.body.append(frame);
const F = () => frame.contentWindow.redline, up = async () => { await until(() => F() && F().started && F().ui); await F().started; await until(() => F().doc && F().doc.pageInfo); await T.wait(300); };
await app.saveNow(); await up(); const marks = F().markups.length, id = F().doc.id;
F().paste(true); F().copySelected(); if (F().markups.length === marks) { F().selectAll(); F().copySelected(); F().paste(true); }
const drawn = F().markups.length, gone = F(); frame.contentWindow.location.reload(); await until(() => F() && F() !== gone); await up();
ok(drawn > marks && F().doc.id === id && F().markups.length === drawn, `reloaded at once after a change: it is there (${marks}, ${drawn}, then ${F().markups.length})`); frame.remove();
ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
