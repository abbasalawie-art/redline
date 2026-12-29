// A drawing that uses nothing of what is new in 0.8 is kept and exported as 0.7.1 did it, to the byte: every kind of markup on eleven made-up files, stored,
// exported, flattened, turned, opened again from its own PDF. tests/same-07.json has what 0.7.1 made of them, as sums. It was written by this very script:
// run in a copy of 0.7.1, where that file is missing, it saves it to tests/out. Clock, time zone and chance stand still for it.
//   node tests/drive.mjs tests/features/same-as-07.js [--size 1680x950 | --ipad | --phone] [--dark] --timeout 240
const T0 = Date.parse('2026-12-20T01:00:00Z');
window.Date = class Still extends Date { constructor(...a) { if (a.length) super(...a); else super(T0); } static now() { return T0; } getTimezoneOffset() { return 0; } };
for (const k of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds']) Date.prototype[`get${k}`] = function () { return this[`getUTC${k}`](); };
let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647; Math.random = chance; crypto.getRandomValues = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) b[i] = chance() * 256; return a; };
const store = await import('/js/store.js'), until = async (f, ms = 15000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && document.getElementById('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(120); };
/** The same whatever order the keys come in, and without what is undefined. */
const plain = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const got = {}, sum = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-1', typeof b === 'string' ? new TextEncoder().encode(b) : b))].map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16), now = async (name, b) => { got[name] = await sum(b); };
// Where in the drawing one is goes by the window; what is said in the talk of Revu's markups has more to it since 0.8.
const kept = async () => { await app.saveNow(); const { id, view, updated, revu, ...d } = await store.getDoc(app.doc.id); return plain({ ...d, revu: Object.fromEntries(Object.entries(revu || {}).map(([k, { notes, ...e }]) => [k, e])) }); };
const fresh = async (name, bytes, from) => { app.ui.closeSheet(); for (const d of await store.listDocs()) await app.removeStored(d.id); seed = from; await app.openBytes(name, bytes); await ready(); app.ui.closeSheet(); };
if (app.me) app.me.set({ name: 'M. Tester' }); else { app.prefs.author = 'M. Tester'; app.savePrefs(); }          // 0.7.1 had the name in another place

function marks(page, k, n) {
  const b = { page, k, color: '#e11d2a', width: 1.5 * k, opacity: 1, made: T0 }, at = (x, y) => ({ x: x * k, y: y * k }), id = s => `${s}${page}AAAAAAAAAAAAAAA`.slice(0, 16), r = (x, y, w, h) => ({ x: x * k, y: y * k, w: w * k, h: h * k });
  return [
    { ...b, id: id('CLOUD'), type: 'cloud', rect: r(60, 60, 120, 80), radius: 8 * k }, { ...b, id: id('RECT'), type: 'rect', rect: r(200, 60, 90, 60), fill: '#ffff00', fillOpacity: 0.4 }, { ...b, id: id('ELL'), type: 'ellipse', rect: r(310, 60, 90, 60), dash: 'dash' },
    { ...b, id: id('ARROW'), type: 'arrow', p1: at(60, 180), p2: at(180, 230), head: 'open' }, { ...b, id: id('POLY'), type: 'polyline', pts: [[200, 180], [260, 230], [320, 180]].map(p => p.map(v => v * k)) }, { ...b, id: id('PGON'), type: 'polygon', pts: [[340, 180], [400, 230], [340, 230]].map(p => p.map(v => v * k)) },
    { ...b, id: id('PEN'), type: 'pen', strokes: undefined, pts: [[60, 260], [80, 280], [100, 262], [130, 284]].map(p => p.map(v => v * k)) }, { ...b, id: id('HL'), type: 'hl', color: '#ffe600', width: 12 * k, pts: [[160, 270], [280, 270]].map(p => p.map(v => v * k)) },
    { ...b, id: id('TEXT'), type: 'text', at: undefined, box: { x: 60 * k, y: 310 * k, w: 120 * k }, text: 'A few words, 4 Ω', textColor: '#111111', fill: '#ffffff', border: true, fontSize: 10 * k }, { ...b, id: id('CALL'), type: 'callout', tip: at(220, 320), box: { ax: 280 * k, ay: 310 * k, w: 110 * k, h: 30 * k }, text: 'See detail', textColor: '#e11d2a', fill: null, fontSize: 10 * k, pad: 4 * k },
    { ...b, id: id('PINA'), type: 'pin', n: n + 1, p: at(80, 380), size: 1, note: 'Conduit not fixed', photo: null }, { ...b, id: id('PINB'), type: 'pin', n: n + 2, p: at(140, 380), size: 1, note: '', photo: null, status: 'fixed' },
    { ...b, id: id('COUNT'), type: 'count', size: 1, label: 'D1', pts: [[200, 380], [230, 380], [260, 395]].map(p => p.map(v => v * k)) }, { ...b, id: id('DIM'), type: 'dim', p1: at(300, 380), p2: at(400, 380), fontSize: 9 * k, textColor: '#e11d2a' }, { ...b, id: id('AREA'), type: 'area', pts: [[60, 420], [160, 420], [160, 480], [60, 480]].map(p => p.map(v => v * k)), fontSize: 9 * k, textColor: '#e11d2a' },
    { ...b, id: id('RUN'), type: 'path', pts: [[200, 420], [300, 420], [300, 480]].map(p => p.map(v => v * k)), fontSize: 9 * k, textColor: '#e11d2a' },
  ];
}

for (const f of ['test-a1', 'test-2page', 'test-set', 'test-features', 'test-features-b', 'test-form', 'test-a1-secured', 'revu-like']) {
  await fresh(`${f}.pdf`, new Uint8Array(await (await fetch(`/tests/${f}.pdf`)).arrayBuffer()), 7); await now(`${f}, opened`, await kept()); await now(`${f}, its PDF`, await app.buildPdf({}));
  const all = []; for (let p = 0; p < Math.min(3, app.doc.pageCount); p++) all.push(...marks(p, (await app.viewer.pageInfo(p)).k, 100 + 10 * p));
  app.pushUndo(); app.markups.push(...JSON.parse(JSON.stringify(all))); app.changed(); const field = (await app.forms.fieldsOf(0)).find(x => x.type === 'text'); if (field) app.doc.form = { [field.name]: 'Seen on site' };
  await now(`${f}, marked`, await kept()); await now(`${f}, marked, its PDF`, await app.buildPdf({})); await now(`${f}, flattened`, await app.buildPdf({ flatten: true }));
  if (app.doc.pageCount > 1) { await app.goPage(1); await ready(); await app.pagesTool.turn(1); await ready(); await now(`${f}, turned`, await kept()); await now(`${f}, turned, its PDF`, await app.buildPdf({})); }
  await fresh(`${f}.pdf`, await app.buildPdf({}), 11); await now(`${f}, opened again`, await kept()); await now(`${f}, opened again, its PDF`, await app.buildPdf({}));
}
const was = await fetch('/tests/same-07.json').then(r => (r.ok ? r.json() : null));
if (!was) await fetch('/__save?name=same-07.json', { method: 'POST', body: JSON.stringify(got, null, 1) });
ok(!!was && Object.keys(was).length === Object.keys(got).length && Object.keys(got).length > 50, `${Object.keys(got).length} things to compare`);
// Where 0.8 makes something else of it on purpose, the reason stands beside the sums.
for (const [name, s] of Object.entries(was || {})) ok(got[name] === (s.now || s), `${name}: ${s.now ? `changed on purpose. ${s.why}` : 'as 0.7.1 made it'}`);
