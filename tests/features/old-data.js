// What a person has on the device from version 0.6 opens in this one just as it was: preferences, the tray, a drawing with
// every kind of markup, a scale by hand and layers off, and one with markups out of Revu. tests/old-06.json was written by
// version 0.6.1 itself; here it goes straight into the store and the app is started on it. Then both drawings are exported,
// and the files have to be byte for byte the ones 0.6.1 made of them. Every drawing, name and picture in it is invented.
//   node tests/drive.mjs tests/features/old-data.js [--phone | --ipad]
const old = await (await fetch('/tests/old-06.json')).json();
const until = async (f, ms = 12000) => { for (let t = 0; t < ms; t += 30) { if (await f()) return true; await T.wait(30); } return false; };
/** The same whatever order the keys come in, and without what is undefined. */
const plain = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** What differs, for the message: the first markup that is not what it was. */
const differs = (now, was) => { const i = was.findIndex((m, k) => plain(m) !== plain(now[k])); return now.length !== was.length ? `${now.length} instead of ${was.length}` : i < 0 ? 'nothing' : `${plain(now[i])} was ${plain(was[i])}`.slice(0, 500); };

// ---- into the store, past the app ------------------------------------------------------------------
const db = await new Promise((res, rej) => { const r = indexedDB.open('redline'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const bytesOf = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const pdfs = new Map();
for (const { id, file } of old.docs) pdfs.set(id, await (await fetch(file)).arrayBuffer());
await new Promise((res, rej) => {
  const t = db.transaction(['docs', 'files', 'assets', 'library'], 'readwrite');
  for (const { file, ...d } of old.docs) { t.objectStore('docs').put(d); t.objectStore('files').put(pdfs.get(d.id), d.id); }
  for (const a of old.assets) t.objectStore('assets').put(a.bytes ? { ...a, bytes: bytesOf(a.bytes) } : a);
  for (const e of old.library) t.objectStore('library').put(e);
  t.oncomplete = res; t.onerror = () => rej(t.error);
});
db.close();
localStorage.setItem('redline.prefs', JSON.stringify(old.prefs));

// ---- a start of the app on it -----------------------------------------------------------------------
let frame = null;
const A = () => frame.contentWindow.redline, D = () => frame.contentDocument;
const ready = () => until(() => A() && A().doc && A().doc.pageInfo && !A().el.layer.classList.contains('loading') && D().getElementById('busy').hidden);
async function start() {
  if (frame) frame.remove();
  frame = document.createElement('iframe');
  frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`;
  frame.src = '/'; document.body.append(frame);
  await ready(); await T.wait(400);
}
await start();
const [office, power] = [old.docs.find(d => /office/.test(d.name)), old.docs.find(d => /power/.test(d.name))];
ok(A().doc && A().doc.name === power.name && A().doc.pageCount === 3, `the drawing used last opens by itself (${A().doc && A().doc.name})`);
ok(plain(A().markups) === plain(power.markups), `its ${power.markups.length} markups are what they were: ${differs(A().markups, power.markups)} differs`);
ok(plain(A().doc.scale) === plain(power.scale) && plain(A().doc.vps) === plain(power.vps), `so are its scales (${plain(A().doc.scale)})`);
ok(plain(A().doc.layers) === plain(power.layers) && A().layers.count > 0, `the layers that were off are off (${A().layers.count})`);
ok(plain(A().doc.job) === plain(power.job) && A().doc.dirty === true, 'job number and address, and that it was not saved to a file yet');
const drawn = new Set([...D().querySelectorAll('#marks [data-id]')].map(g => g.dataset.id)), here = power.markups.filter(m => m.page === 0);
ok(here.length > 15 && here.every(m => drawn.has(m.id)), `every markup of the page is drawn (${drawn.size})`);
await shot('old-data');

// ---- preferences and tray
const p = A().prefs;
ok(p.author === old.prefs.author && p.fingerDraws === true && p.pagesView === 'list' && p.snap === true, `name and settings (${p.author})`);
ok(plain(p.signature) === plain(old.prefs.signature) && plain(p.stamps) === plain(old.prefs.stamps) && plain(p.favourites) === plain(old.prefs.favourites) && plain(p.report) === plain(old.prefs.report), 'signature, stamps, saved styles and report details');
const lost = Object.entries(old.prefs.tools).flatMap(([t, v]) => Object.keys(v).filter(k => plain((p.tools[t] || {})[k]) !== plain(v[k])).map(k => `${t}.${k}`));
ok(!lost.length && A().newStyle('cloud').color === '#7c3aed', `every tool as it was left (${lost.join(', ') || 'none different'})`);
await A().kit.ready;
const tray = list => list.map(e => `${e.group}/${e.name}`).sort().join(', ');
ok(tray(A().kit.entries().filter(e => !e.builtIn)) === tray(old.library), `the tray: ${tray(A().kit.entries().filter(e => !e.builtIn))}`);

// ---- the same files as before ------------------------------------------------------------------------
// Dates go into an export, and a name by chance for a status: here the clock stands still, at Greenwich, and so does chance.
const W = frame.contentWindow, Real = W.Date, chance = W.Math.random;
class Still extends Real {
  constructor(...a) { if (a.length) super(...a); else super(Real.UTC(2026, 9, 14, 9, 30, 0)); }
  getTimezoneOffset() { return 0; }
}
for (const part of ['FullYear', 'Month', 'Date', 'Hours', 'Minutes', 'Seconds']) Still.prototype[`get${part}`] = Real.prototype[`getUTC${part}`];
W.Date = Still; W.Math.random = () => 0.5;
const sum = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
// Made with version 0.6.1. They change only if what is written into a PDF changes: then look at the file, and say why.
const WAS = {
  power: { editable: '8a2c074fe1beb038', flattened: '537e8dab44da849f' },
  office: { editable: '0e7de885c197d89b', flattened: 'ea1f2074d90bc1f0' },
};
async function files(which) {
  for (const [kind, how] of [['editable', {}], ['flattened', { flatten: true }]]) {
    const b = await A().buildPdf(how), got = await sum(b);
    ok(got === WAS[which][kind], `${which}, ${kind}: ${b.length} bytes, ${got === WAS[which][kind] ? 'the same' : `${got} instead of ${WAS[which][kind]}`}`);
  }
}
await files('power');
await A().openStored(office.id); await ready(); await T.wait(300);
ok(plain(A().markups) === plain(office.markups), `the one with markups out of Revu: ${differs(A().markups, office.markups)} differs`);
ok(plain(A().doc.revu) === plain(office.revu), 'and what is known about them');
await files('office');
W.Date = Real; W.Math.random = chance;

// ---- gone on with: what is new has its date, what is old stays as it is
await A().openStored(power.id); await ready();
const m = JSON.parse(JSON.stringify(power.markups.find(x => x.type === 'rect')));
A().select(m.id); A().copySelected(); A().paste(false);
const added = A().markups[A().markups.length - 1];
ok((await A().saveNow()) === true, 'it is written down');
await start();
ok(A().doc.id === power.id && A().markups.length === power.markups.length + 1, `after another start it is there with what was added (${A().markups.length})`);
ok(plain(A().markups.slice(0, -1)) === plain(power.markups) && A().markups.at(-1).id === added.id, 'and the old ones are untouched');
ok(/^D:\d{14}[+-]\d\d'\d\d'$/.test(A().markups.at(-1).made || '') && !A().markups.slice(0, -1).some(x => x.made), `only the new one says when it was made (${A().markups.at(-1).made})`);
frame.remove();
