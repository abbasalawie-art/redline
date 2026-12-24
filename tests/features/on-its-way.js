// A tab is pressed and, before that drawing is in view, a key that takes a while: Save, a page turned, added or deleted. Each drawing keeps its
// own pages and markups, and a Save never writes one drawing into the file of another. The files here answer late, as real ones do.
//   node tests/drive.mjs tests/features/on-its-way.js [--size 1680x950 | --ipad]
const { PDFLib } = app, { importPdf } = await import('/js/pdf-export.js'), S = await import('/js/store.js'), names = ['Alpha', 'Bravo', 'Charlie'];
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
if (app.look.phone) { ok(true, 'the phone has no tabs'); return; }
const saves = app.files.canPick;
// Each drawing has sheets of its own size, so that one sees whose pages they are.
const make = async n => { const d = await PDFLib.PDFDocument.create(); for (let i = 0; i < 3; i++) d.addPage([800 + 50 * n, 600]).drawText(`${names[n]} ${i + 1}`, { x: 60, y: 60, size: 20 }); return d.save(); };
const whose = async b => { const d = await PDFLib.PDFDocument.load(b); return [...new Set(d.getPages().map(p => { const s = p.getSize(); return names[(Math.max(s.width, s.height) - 800) / 50]; }))].join('+'); };
const plain = await Promise.all(names.map((_, n) => make(n)));
const file = (name, data) => ({ name, data, writes: 0, async getFile() { if (half) { half(); await T.wait(120); } return new File([this.data], name, { lastModified: 1e12 + this.writes }); }, async queryPermission() { return 'granted'; }, async requestPermission() { return 'granted'; }, async isSameEntry(o) { return o === this; },
  async createWritable() { const all = []; return { write: async b => { all.push(b instanceof Uint8Array ? b.slice() : new Uint8Array(await new Response(b).arrayBuffer())); }, close: async () => { this.data = all[0]; this.writes++; } }; } });
let files = [];
async function anew() {
  for (const t of [...app.tabs.list]) await app.removeStored(t.id);
  files = names.map((n, i) => file(`${n}.pdf`, plain[i].slice()));
  for (const [i, f] of files.entries()) {
    await app.files.openHandle(f); await until(() => app.doc && app.doc.name === f.name); if (app.ui.boxOpen()) app.ui.closeSheet();
    app.markups = [{ id: names[i], type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 100, y: 100, w: 90, h: 60 } }]; app.changed(); await app.saveNow();
  }
}
const confirmed = window.confirm, carry = app.sheets.carryLabels; window.confirm = () => true;
// No luck with the timing: the drawing that comes is held back until the other work is half done, and comes into view in the middle of it.
// What holds it back is a write to the store that goes on, the way that of a large drawing does.
let half = null; const db = await new Promise(res => { indexedDB.open('redline').onsuccess = e => res(e.target.result); });
function hold() { let on = true; const t = db.transaction(['docs', 'files'], 'readwrite'), spin = () => { if (on) t.objectStore('docs').count().onsuccess = spin; }; spin(); half = () => { on = false; }; setTimeout(half, 700); }
app.sheets.carryLabels = async (...a) => { if (half) { half(); await T.wait(120); } return carry(...a); };
const keys = [['Ctrl+Shift+R', 'a page turned'], ['Ctrl+Shift+N', 'a page added'], ['Ctrl+Shift+D', 'a page deleted'], ...(saves ? [['Ctrl+S', 'Save']] : [])];
for (const [key, what] of keys) {
  const wrong = []; let wrote = 0, n = 0;
  for (const gap of [15, 30, 45]) {
    half = null; await anew(); hold(); n++;
    app.tabs.show(app.tabs.list[n % 2].id); await T.wait(gap); hand.key(key);
    await T.wait(150); await app.whenFree(); await app.pagesTool.idle(); await T.wait(400); half(); half = null; await app.files.idle(); await app.whenFree(); await app.saveNow();
    for (const d of await S.listDocs()) { const w = d.name.replace('.pdf', ''), is = await whose(new Uint8Array(await S.loadFile(d.id))); if (is !== w || d.markups.some(m => m.id !== w)) wrong.push(`${gap} ms: ${w} is stored with the pages of ${is}, the markups of ${d.markups.map(m => m.id)}`); }
    for (const [i, f] of files.entries()) if (f.writes) { wrote++; const got = await importPdf(PDFLib, new Uint8Array(f.data)), is = await whose(new Uint8Array(f.data)), of = got.markups.map(m => m.id).join(); if (is !== names[i] || of !== names[i]) wrong.push(`${gap} ms: the file ${names[i]} has the pages of ${is}, the markups of ${of}`); }
    const w = app.doc.name.replace('.pdf', ''); if (app.markups.some(m => m.id !== w)) wrong.push(`${gap} ms: ${w} shows the markups of ${app.markups.map(m => m.id)}`);
  }
  ok(!wrong.length, `${what} while another drawing comes: all three keep their own (${wrong.length ? `${wrong.length} wrong: ${wrong.slice(0, 2).join('; ')}` : `${n} times`})`);
  if (what === 'Save' && app.look.pc) ok(wrote === n, `and Save has saved each time (${wrote} of ${n})`);
}
window.confirm = confirmed; db.close(); app.sheets.carryLabels = carry;
ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
