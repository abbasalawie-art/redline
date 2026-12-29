// What was typed or taken is kept however its sheet is closed: an answer in a PDF form, a photo for a pin. Only Cancel drops a
// photo, and only looking at an answer changes nothing. That goes for another drawing being opened meanwhile (dropped on the window, or
// "Open with" on a PC) as well. Every drawing, name and picture in here is invented.
//   node tests/drive.mjs tests/features/closing.js [--phone] [--dark]
const { photosOf } = await import('/js/shapes.js'), $ = id => document.getElementById(id);
const phone = innerWidth < 720, tag = `closing${phone ? '-phone' : ''}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 30) { if (await f()) return true; await T.wait(30); } return false; };
const sheet = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' ').trim());
const button = label => [...$('sheet').querySelectorAll('button')].find(b => [b.textContent.trim(), b.getAttribute('aria-label')].includes(label));
const press = async label => { const b = button(label); if (!b) return ok(false, `there is a button "${label}"; the sheet says: ${sheet().slice(0, 200)}`); b.click(); await T.wait(60); };
const key = async k => { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true })); await T.wait(60); };
const type = (el, v) => { el.focus(); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && !app.el.layer.classList.contains('loading')); await T.wait(300); };
/** Every way to leave a sheet. */
const LEAVE = { Esc: () => key('Escape'), 'the cross': () => press('Close'), 'a tap beside it': async () => { $('sheet').click(); await T.wait(60); }, 'another sheet in its place': async () => { app.ui.settingsSheet(); await T.wait(60); app.ui.closeSheet(); } };

// ---- Settings, on a slow device --------------------------------------------------------------------
{ const s = navigator.storage, own = Object.getOwnPropertyDescriptor(s, 'estimate'), est = s.estimate.bind(s); Object.defineProperty(s, 'estimate', { configurable: true, value: async () => { await T.wait(400); return est(); } });
  const done = app.ui.settingsSheet(); ok(/^Settings/.test(sheet()), 'Settings is there at once, how much is stored or not'); app.ui.closeSheet(); app.ui.openSheet('Something else', []); await done; await T.wait(100); ok(/^Something else/.test(sheet()), `and does not come up later over what was opened meanwhile (${sheet().slice(0, 40)})`); app.ui.closeSheet();
  await app.ui.settingsSheet(); ok(/Redline [\d.]+\. \d+\.\d MB used on this device\. PDFs, photos and markups stay on this device\./.test(sheet()), 'how much is stored follows'); app.ui.closeSheet();
  if (own) Object.defineProperty(s, 'estimate', own); else delete s.estimate; }

// ---- answers in a PDF form -------------------------------------------------------------------------
await T.fresh('/tests/test-form.pdf', 'Checklist.pdf'); await ready();
const fields = await app.forms.fieldsOf(0), n = name => fields.findIndex(f => f.name === name), form = () => app.doc.form;
const tap = async name => { await app.forms.tap(`0:${n(name)}`); await until(() => !$('sheet').hidden, 300); await T.wait(80); return $('sheet').querySelector('input, textarea'); };
const clean = () => { app.doc.form = {}; app.doc.dirty = false; };
const ways = { ...LEAVE, Enter: () => key('Enter'), Done: () => press('Done') };
for (const [how, leave] of Object.entries(ways)) {
  clean(); type(await tap('site.address'), '1 Example Street'); await leave();
  ok(!sheet() && form()['site.address'] === '1 Example Street' && app.doc.dirty, `an answer is kept: ${how} (${JSON.stringify(form())})`);
  app.ui.closeSheet();
}
clean(); type(await tap('comments'), 'Two lines\nof words'); await LEAVE.Esc();
ok(form().comments === 'Two lines\nof words', `so is one of several lines (${JSON.stringify(form())})`); app.ui.closeSheet();
for (const [how, leave] of Object.entries(ways)) {
  clean(); await tap('site.address'); await leave();
  ok(!sheet() && !app.doc.dirty && !Object.keys(form()).length, `an answer only looked at is no change: ${how}`); app.ui.closeSheet();
}
// Lines in a PDF end with a return, those in a text box with a new line: only looked at is no change here either.
clean(); fields[n('comments')].initial = 'Line one\rLine two'; await tap('comments'); await LEAVE['the cross'](); await tap('comments'); await press('Done');
ok(!app.doc.dirty && !('comments' in form()), `nor is a long one whose lines end the way they do in a PDF (${JSON.stringify(form())})`); app.ui.closeSheet(); fields[n('comments')].initial = '';
// The other kinds, and Undo of something drawn in between.
clean(); await tap('data.points'); await app.forms.tap(`0:${fields.findIndex(f => f.name === 'emergency.exits' && f.on === fields.filter(x => x.name === 'emergency.exits')[1].on)}`);
await tap('switch.range'); await press('Clipsal Iconic'); await tap('switch.range'); await LEAVE.Esc();
type(await tap('site.address'), '2 Example Street'); await LEAVE.Esc();
app.setTool('rect'); T.drag(300, 700, 400, 760); app.setTool('select'); type(await tap('comments'), 'After the box'); await LEAVE.Esc();
const all = JSON.stringify(form()); app.undo(); await T.wait(60);
ok(!app.markups.length && JSON.stringify(form()) === all && Object.keys(form()).length === 5 && form()['switch.range'] === 'Clipsal Iconic' && form()['data.points'] === true, `a tick, a choice, a list and words: all five are there, also after Undo of a box (${all})`);
await app.saveNow(); const id = app.doc.id; await app.openStored(id); await ready();
ok(JSON.stringify(app.doc.form) === all, 'and when the drawing is opened again');
await shot(`${tag}-form`);

// ---- photos for a pin ------------------------------------------------------------------------------
const picture = async (w = 800, hh = 600) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'); g.fillStyle = '#8aa1b4'; g.fillRect(0, 0, w, hh); return new File([await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))], 'photo.jpg', { type: 'image/jpeg' }); };
const photo = await picture(), give = () => { const dt = new DataTransfer(); dt.items.add(photo); $('file-camera').files = dt.files; $('file-camera').dispatchEvent(new Event('change', { bubbles: true })); };
const drawing = async () => { await until(() => button('Keep photo')); await T.wait(40); };
const stroke = () => {
  const c = $('sheet').querySelector('canvas.photo-pad'), r = c.getBoundingClientRect(), ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: r.left + r.width * x, clientY: r.top + r.height * y, pointerId: 5, pointerType: 'pen', button: 0, buttons: 1 }));
  ev('pointerdown', 0.2, 0.3); for (const x of [0.3, 0.5, 0.7]) ev('pointermove', x, 0.5); ev('pointerup', 0.7, 0.5);
};
const now = m => photosOf(app.getMarkup(m.id)), newPin = async () => { const k = app.markups.length; app.setTool('pin'); T.tap(300 + 60 * (k % 8), 300 + 60 * Math.floor(k / 8)); await until(() => /^Pin/.test(sheet())); const m = app.markups.at(-1); type($('sheet').querySelector('textarea'), 'Tray sags'); return m; };
/** Has a stored photo red strokes on it? */
const red = async pid => { const a = app.assets.get(pid), b = await createImageBitmap(new Blob([a.bytes])), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 90) return true; return false; };
await T.fresh('/tests/test-2page.pdf', 'Site photos.pdf'); await ready();
for (const [how, leave] of Object.entries({ ...LEAVE, 'Keep photo': () => press('Keep photo') })) for (const drawn of [true, false]) {
  const m = await newPin(); give(); await drawing(); if (drawn) stroke();
  await leave(); await until(() => now(m).length, 1200); await T.wait(60);
  const got = now(m); app.ui.closeSheet();
  ok(got.length === 1 && await red(got[0]) === drawn && app.getMarkup(m.id).note === 'Tray sags', `a photo${drawn ? ' with something drawn on it' : ''} is kept once, with the note: ${how} (${got.length})`);
}
{ const m = await newPin(); give(); await drawing(); stroke(); await press('Cancel'); await LEAVE['the cross'](); await T.wait(300);
  ok(!now(m).length && app.getMarkup(m.id).note === 'Tray sags', `Cancel drops it, and closing afterwards does not bring it back (${now(m).length})`); }
{ const m = await newPin(); give(); await LEAVE.Esc(); const shut = !sheet(); await until(() => now(m).length, 2000);
  ok(shut && now(m).length === 1, `a photo still coming in when the sheet is closed is kept (${now(m).length})`);
  const next = await newPin(); await LEAVE.Esc(); await T.wait(200);
  ok(!now(next).length && now(m).length === 1, `and the next pin does not get it (${now(next).length})`); }
{ const m = await newPin(); give(); await drawing(); await press('Keep photo'); await until(() => now(m).length === 1); give(); await drawing(); stroke(); await LEAVE.Esc(); await LEAVE.Esc(); await until(() => now(m).length > 1, 1200); await T.wait(150);
  ok(now(m).length === 2 && new Set(now(m)).size === 2, `a second photo is added to the first, once (${now(m).length})`);
  const [one, two] = now(m); app.pins.open(app.getMarkup(m.id)); await until(() => button('Draw on it')); await press('Draw on it'); await drawing(); stroke(); await LEAVE['a tap beside it'](); await until(() => now(m)[0] !== one, 1200);
  ok(now(m).length === 2 && now(m)[0] !== one && now(m)[1] === two && await red(now(m)[0]), 'something drawn on it later takes its place, and is kept as well');
  app.undo(); await T.wait(60); ok(now(m)[0] === one && now(m).length === 2, 'Undo gives back the photo as it was'); app.undo(); await T.wait(60); const less = now(m).length; app.redo(); await T.wait(60);
  ok(less === 1 && now(m).length === 2, `one more takes the second one off, Redo puts it back (${less}, ${now(m).length})`); }
const photos = app.markups.reduce((k, m) => k + photosOf(m).length, 0); await app.saveNow(); await app.openStored(app.doc.id); await ready();
ok(app.markups.reduce((k, m) => k + photosOf(m).filter(p => app.assets.get(p)).length, 0) === photos && photos > 10, `opened again, all ${photos} photos are there`);
app.pins.open(app.markups.at(-1)); await until(() => /^Pin/.test(sheet())); await T.wait(200); await shot(`${tag}-pin`); app.ui.closeSheet();

// ---- another drawing opened meanwhile --------------------------------------------------------------
const store = await import('/js/store.js'), bytesOf = async f => new Uint8Array(await (await fetch(f)).arrayBuffer()), OTHER = await bytesOf('/tests/test-features.pdf');
const drop = async (name, bytes) => { const was = app.doc, dt = new DataTransfer(); dt.items.add(new File([bytes], name, { type: 'application/pdf' })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); await until(() => app.doc !== was); await ready(); };
/** Back to the drawing that was open; gives what the other one had by then. */
const back = async name => { const got = `${app.doc.name} ${app.markups.length} ${JSON.stringify(app.doc.form)}`, d = (await store.listDocs()).find(x => x.name === name); await app.removeStored(app.doc.id); await app.openStored(d.id); await ready(); return got; };
await T.fresh('/tests/test-2page.pdf', 'Site photos.pdf'); await ready();
for (const how of ['still coming in', 'on screen', 'drawn on']) {
  const m = await newPin(); give(); if (how !== 'still coming in') await drawing(); if (how === 'drawn on') stroke();
  await drop('Other.pdf', OTHER); const got = await back('Site photos.pdf'), x = app.getMarkup(m.id), p = photosOf(x);
  ok(x.note === 'Tray sags' && p.length === 1 && !!app.assets.get(p[0]) && await red(p[0]) === (how === 'drawn on') && got === 'Other.pdf 0 {}', `another drawing opened with a photo ${how}: the pin has its note and the photo, the other drawing nothing (${x.note}, ${p.length}, ${got})`);
}
await T.fresh('/tests/test-form.pdf', 'Checklist.pdf'); await ready(); type(await tap('site.address'), '3 Example Street'); await drop('Other.pdf', OTHER); const got = await back('Checklist.pdf');
ok(form()['site.address'] === '3 Example Street' && got === 'Other.pdf 0 {}', `and with an answer half typed (${JSON.stringify(form())}, ${got})`);
type(await tap('site.address'), '4 Example Street'); await drop('Checklist.pdf', await bytesOf('/tests/test-form.pdf'));
ok(form()['site.address'] === '4 Example Street', `also when it is the same file again (${JSON.stringify(form())})`);
await app.removeStored(app.doc.id);

// ---- "Draw on it" pressed again before the photo has come up ---------------------------------------
// Opening a drawing waits for every photo that is being drawn on: one that never ends would keep all of them shut.
await T.fresh('/tests/test-2page.pdf', 'Site photos.pdf'); await ready();
for (const [how, which] of [['twice on one photo', [0, 0]], ['on one photo and then the other', [0, 1]], ['on the other and then the first', [1, 0]]]) {
  const m = await newPin(); for (const k of [1, 2]) { give(); await drawing(); await press('Keep photo'); await until(() => now(m).length === k); await T.wait(60); }
  const was = now(m), all = [...$('sheet').querySelectorAll('button')].filter(b => b.textContent.trim() === 'Draw on it'); for (const i of which) all[i].click();
  await drawing(); stroke(); await press('Keep photo'); await until(() => now(m).some((p, i) => p !== was[i]), 2000); await T.wait(60); await LEAVE['the cross']();
  const p = now(m), last = which[1], opened = await Promise.race([app.openBytes('Other.pdf', OTHER).then(() => true), T.wait(5000).then(() => false)]);
  ok(p.length === 2 && await red(p[last]) && p[1 - last] === was[1 - last], `"Draw on it" ${how}: what is drawn is on the last one pressed, the other photo is as it was (${p.length})`);
  if (!ok(opened, 'and another drawing can be opened after it')) return;
  await ready(); await back('Site photos.pdf');
}
