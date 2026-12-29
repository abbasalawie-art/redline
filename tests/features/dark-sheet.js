// Dark drawing: the sheet itself dark, light lines on a dark ground, whatever the app around it is. Colours are read from the picture of the
// screen; what goes out of the app must be the same to the byte. The drawing is invented.
//   node tests/drive.mjs tests/features/dark-sheet.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), { GROUND, contrast } = await import('/js/dark.js'), P = await import('/tests/overlay-pair.js'), $ = id => document.getElementById(id), L = app.PDFLib, D = app.darkSheet, V = app.viewer;
const { pc, phone } = app.look, night = matchMedia('(prefers-color-scheme: dark)').matches, tag = `dark-${app.look.name}${pc && innerWidth > 1500 ? '-wide' : ''}${night ? '-night' : ''}`;
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && V.shown === app.doc.pageIndex && !!V.ground === D.on); await T.wait(300); };
const press = async e => { if (!e) throw new Error('nothing to press'); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(80); };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = c => `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`, PAPER = rgb(GROUND);
const like = (a, b, t = 12) => !!a && a.every((v, i) => Math.abs(v - b[i]) <= t);
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.ui.closePop(); app.ui.closeSheet({ soft: true }); app.menu.close(); } };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await T.wait(150); };
let shots = 0;
/** What is on the screen now: at(x, y) on the sheet gives the colour there, or of the 3 x 3 points round it the one furthest from the ground. */
const screen = async (name = null) => {
  await shot(name || 'dark-look'); const img = await createImageBitmap(await (await fetch(`/tests/out/${name || 'dark-look'}.png?${++shots}`, { cache: 'no-store' })).blob()), c = document.createElement('canvas'), f = img.width / innerWidth; c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); img.close();
  return (x, y, line = false) => { const [X, Y] = T.c(x, y), n = line ? Math.ceil(1.5 * f) : 0, d = g.getImageData(Math.round(X * f) - n, Math.round(Y * f) - n, 2 * n + 1, 2 * n + 1).data; let best = null, far = -1; for (let i = 0; i < d.length; i += 4) { const p = [d[i], d[i + 1], d[i + 2]], e = Math.abs(p[0] - PAPER[0]) + Math.abs(p[1] - PAPER[1]) + Math.abs(p[2] - PAPER[2]); if (e > far) { far = e; best = p; } } return best; };
};
const zoom = async (x, y, s) => { const st = app.el.stage; V.setView({ scale: s, tx: st.clientWidth / 2 - x * s, ty: st.clientHeight / 2 - y * s }, { settle: true }); await T.wait(250); await until(() => app.el.detail.style.display === 'block'); await T.wait(150); };
const fit = async () => { V.fit(); await T.wait(350); };
/** A point of a canvas of the stage, by the sheet. */
const sheetDot = (x, y) => { const c = app.el.base, k = c.width / V.size.w; return [...c.getContext('2d').getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data].slice(0, 3); };

// ---- the invented drawing: lines, fills, a photo in two bands, a scan ----
const picture = async (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return new Uint8Array(await (await new Promise(go => c.toBlob(go, 'image/png'))).arrayBuffer()); };
const photoAt = (x, y) => [60 + Math.round(x * 120), 90 + Math.round(y * 90), 150 - Math.round(x * 80)];          // by where in the photo, 0 to 1
async function made({ pages = 2 } = {}) {
  const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica), W = 1191, H = 842, c = h => { const [r, g, b] = rgb(h); return L.rgb(r / 255, g / 255, b / 255); };
  const band = async (from, to) => d.embedPng(await picture(360, 120, (g, w, h) => { for (let x = 0; x < w; x += 4) for (let y = 0; y < h; y += 4) { g.fillStyle = `rgb(${photoAt((x + 2) / w, from + (to - from) * (y + 2) / h)})`; g.fillRect(x, y, 4, 4); } }));
  const scan = await d.embedPng(await picture(600, 400, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; for (let x = 20; x < w; x += 100) g.fillRect(x, 0, 8, h); }));
  for (let i = 0; i < pages; i++) {
    const p = d.addPage([W, H]), box = (x, y, w, h, o) => p.drawRectangle({ x, y: H - y - h, width: w, height: h, ...o });
    box(40, 100, 560, 5, { color: c('#000000') }); box(40, 120, 560, 5, { color: c('#ff0000') }); box(40, 140, 560, 5, { color: c('#0000ff') }); box(40, 160, 560, 5, { color: c('#808080') });
    box(40, 200, 120, 70, { color: c('#ffff00') }); box(180, 200, 120, 70, { color: c('#cccccc') }); p.drawText('ROOM 1.04', { x: 60, y: H - 240, size: 14, font: f });
    p.drawText(`SHEET E10${i + 1}`, { x: 60, y: 60, size: 24, font: f });
    if (!i) { p.drawImage(await band(0, 0.5), { x: 700, y: H - 100 - 120, width: 360, height: 120 }); p.drawImage(await band(0.5, 1), { x: 700, y: H - 220 - 120, width: 360, height: 120 }); p.drawImage(scan, { x: 700, y: H - 420 - 240, width: 360, height: 240 }); }
  }
  return d.save();
}
const BYTES = await made(), id = () => Array.from({ length: 16 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
const base = (type, o) => ({ id: id(), page: 0, type, k: 1, made: 1, color: '#000000', width: 4, opacity: 1, ...o }), rect = (x, y, w, h) => ({ x, y, w, h });
await app.assets.put({ id: 'tTURN', kind: 'vec', w: 24, h: 16, items: [{ t: 'path', d: [['M', 1, 1], ['L', 23, 1], ['L', 23, 15], ['L', 1, 15], ['Z']], stroke: '#000000', fill: '#ffffff', w: 2 }, { t: 'path', d: [['M', 10, 6], ['L', 14, 6], ['L', 14, 10], ['L', 10, 10], ['Z']], fill: '#000000', w: 1 }] });
const ink = document.createElement('canvas'); ink.width = 96; ink.height = 64; { const g = ink.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 96, 12); g.fillRect(0, 52, 96, 12); g.fillRect(0, 0, 12, 64); g.fillRect(84, 0, 12, 64); }
const cut = await app.assets.fromCanvas(ink);
const stamp = (sym, x, y, w, h, tint = null) => base('stamp', { sym, name: 'Symbol', nw: w, nh: h, rect: rect(x, y, w, h), rot: 0, tint });
const MARKS = [
  base('rect', { rect: rect(60, 320, 80, 50), color: '#000000' }), base('rect', { rect: rect(180, 320, 80, 50), color: '#dc2626' }),
  base('rect', { rect: rect(300, 320, 80, 50), color: '#dc2626', fill: '#fde047', fillOpacity: 1 }),
  base('text', { text: 'Seen on site', textColor: '#111111', color: '#111111', fill: '#fde047', border: true, width: 2, fontSize: 20, box: { ax: 420, ay: 345, align: 'l', w: 150 } }),
  base('text', { text: 'Seen on site', textColor: '#111111', color: '#111111', fill: '#ffffff', border: false, width: 1, fontSize: 20, box: { ax: 420, ay: 405, align: 'l', w: 150 } }),
  base('hl', { color: '#facc15', width: 14, opacity: 0.45, pts: [[60, 420], [160, 420], [260, 420]] }),
  stamp('tTURN', 60, 460, 60, 40), stamp(cut.id, 160, 460, 60, 40), stamp(cut.id, 260, 460, 60, 40, '#16a34a'),
];

T.snaps(false); await D.choose(false); await wipe();
await app.openBytes('Invented.pdf', BYTES); await ready();
const fixed = async f => { const now = Date.now, D0 = window.Date, rnd = Math.random; let n = 1; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; window.Date = class extends D0 { constructor(...a) { super(...(a.length ? a : [1.7e12])); } static now() { return 1.7e12; } }; try { return await f(); } finally { window.Date = D0; Date.now = now; Math.random = rnd; } };
const sum = b => { let x = 0x811c9dc5; for (const v of b) x = Math.imul(x ^ v, 16777619); return `${b.length}.${x >>> 0}`; };
const out = async () => fixed(async () => {
  const r = {}; r.pdf = sum(await app.buildPdf()); r.flat = sum(await app.buildPdf({ flatten: true }));
  const cv = await V.renderRegion(0, rect(30, 90, 300, 200), 2); r.cut = sum(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data);
  const { deliver } = app.ui, prompt = window.prompt; let file = null; app.ui.deliver = async b => { file = b; }; await app.report.build('pdf'); app.ui.deliver = deliver; r.report = file ? sum(new Uint8Array(await (file instanceof Blob ? file : new Blob([file])).arrayBuffer())) : 'none';
  window.prompt = () => 'Cut'; await app.kit.snip(rect(30, 90, 300, 100)); window.prompt = prompt; const e = app.kit.entries().at(-1), a = e && app.assets.get(e.asset); r.sticker = a ? sum(a.bytes) : 'none'; app.setTool('select');
  await app.saveNow(); const kept = await store.getDoc(app.doc.id); r.stored = JSON.stringify([kept.markups, kept.scale, kept.over || null]).length + sum(new Uint8Array(await store.loadFile(app.doc.id)));
  return r;
});

const before = {};
await part('off at first', async () => {
  app.markups.push(...structuredClone(MARKS), base('pin', { n: 1, p: { x: 330, y: 230 }, color: '#dc2626', size: 1, note: 'Seen', photo: null })); app.changed(); app.renderAll(); await T.wait(200);
  const at = await screen(`${tag}-white`); ok(!D.on && !document.documentElement.dataset.sheet && like(at(620, 60), [255, 255, 255], 0) && like(at(300, 102), [0, 0, 0], 40), 'off at first: white paper, black lines');
  Object.assign(before, await out()); const again = await out(); ok(JSON.stringify(before) === JSON.stringify(again) && !Object.values(before).includes('none'), `what goes out is the same twice, so it can be compared (${JSON.stringify(before)})`);
});

await part('the switch', async () => {
  const entry = app.ui.moreEntries && app.ui.moreEntries('view').find(e => /Dark drawing/.test(typeof e.title === 'function' ? e.title() : e.title)); ok(entry && entry.menu === 'view' && entry.checked() === false, 'a line in the menu View, with a check mark');
  if ($('btn-more') && $('btn-more').getClientRects().length) $('btn-more').click(); else app.ui.moreSheet(); await T.wait(100);
  const line = [...$('sheet').querySelectorAll('.choice')].find(b => /^Dark drawing/.test(b.textContent.trim())); ok(!!line && line.getAttribute('aria-pressed') === 'false', 'a line in More, not pressed'); line.scrollIntoView({ block: 'center' }); await T.wait(60); await press(line); await until(() => document.documentElement.dataset.sheet === 'dark'); await ready();
  ok(D.on && app.prefs.darkSheet === true, 'it is on, and kept'); ok(document.documentElement.dataset.theme === (night ? 'dark' : 'light'), 'the app around it stays as it is');
});

await part('the sheet', async () => {
  const at = await screen(`${tag}-sheet`); ok(like(at(620, 60), PAPER, 2) && like(at(300, 102, true), [255, 255, 255], 30), `paper is the ground, a black line white (${at(620, 60)}; ${at(300, 102, true)})`);
  ok(like(at(300, 122, true), [255, 71, 71], 30) && like(at(300, 142, true), [188, 188, 255], 30), `red stays red, blue is a light blue (${at(300, 122, true)}; ${at(300, 142, true)})`);
  ok(like(at(150, 210), [140, 140, 0], 6) && like(at(290, 210), [73, 76, 81], 6), 'fills are dark, and still tell apart'); const st = app.el.stage.getBoundingClientRect(); ok(getComputedStyle(app.el.stage).backgroundColor === `rgb(${PAPER.join(', ')})` && st.width > 0, 'the stage behind it too');
  const photo = (x, y) => at(700 + 360 * x, 100 + 240 * y); ok([[0.1, 0.1], [0.5, 0.48], [0.5, 0.52], [0.9, 0.9]].every(([x, y]) => like(photo(x, y), photoAt(x, y), 10)), `the photo keeps its colours (${photo(0.5, 0.52)}, wanted ${photoAt(0.5, 0.52)})`);
  ok(like(at(760, 500), PAPER, 4) && like(at(700 + 0.6 * 24, 500), [255, 255, 255], 12), `the scan goes dark (${at(760, 500)}; ${at(700 + 0.6 * 24, 500)})`);
  await zoom(300, 130, 4); const close = await screen(`${tag}-close`); ok(like(close(300, 110), PAPER, 2) && like(close(300, 102.5), [255, 255, 255], 2) && like(close(300, 122.5), [255, 71, 71], 5), 'zoomed in it is the same');
  await zoom(880, 220, 4); const near = await screen(); ok(like(near(880, 214), photoAt(0.5, 0.475), 8) && like(near(890, 226), photoAt(190 / 360, 0.525), 8), 'zoomed in the photo is a photo'); await zoom(720, 500, 4); const scan = await screen(); ok(like(scan(740, 500), PAPER, 4) && like(scan(714.4, 500), [255, 255, 255], 8), 'zoomed in the scan is dark'); await fit();
});

await part('markups', async () => {
  const at = await screen(), all = [...app.el.marks.children]; ok(all.length === MARKS.length + 1, 'all are drawn');
  ok(like(at(60, 345, true), [255, 255, 255], 30), `a black box is white (${at(60, 345, true)})`); ok(like(at(180, 345, true), rgb('#dc2626'), 30), `red is the red that was picked (${at(180, 345, true)})`);
  ok(like(at(340, 345), rgb('#fde047'), 6), 'a yellow fill stays yellow'); const word = all[3].querySelector('text').getAttribute('fill'), fill = all[3].querySelector('path').getAttribute('fill'); ok(word === '#111111' && fill === '#fde047', `a yellow note keeps its black words (${word} on ${fill})`);
  const w2 = all[4].querySelector('text').getAttribute('fill'), f2 = all[4].querySelector('path').getAttribute('fill'); ok(f2 === GROUND && contrast(w2, GROUND) > 13, `a white cover is the ground, its words are light (${w2} on ${f2})`);
  const hl = at(110, 420), hp = all[5].querySelector('path'); ok(hl[0] > 100 && hl[1] > 90 && hl[2] < 90 && getComputedStyle(hp).mixBlendMode === 'screen', `the highlighter shines (${hl})`);
  ok(like(at(61.5, 480, true), [255, 255, 255], 40) && like(at(80, 470), PAPER, 4) && like(at(90, 480), [255, 255, 255], 10), `a symbol in Design: white lines on the ground (${at(61.5, 480, true)}; ${at(80, 470)}; ${at(90, 480)})`);
  ok(like(at(163, 480), [255, 255, 255], 12) && like(at(190, 480), PAPER, 4), `one that is a picture too (${at(163, 480)})`); ok(at(263, 480)[1] > at(263, 480)[0] + 60, `a picture in a colour keeps it (${at(263, 480)})`);
  const stored = app.markups.map(m => m.color).join(); ok(stored.startsWith('#000000,#dc2626'), 'what is stored has its true colour');
  // Drawing one, and typing in one.
  app.setTool('rect'); const { color } = app.prefs.tools.rect; app.setProp('color', '#000000'); await T.wait(40); T.drag(...T.c(440, 470), ...T.c(680, 700)); await T.wait(60); const one = app.markups.at(-1); ok(one.color === '#000000' && app.el.marks.lastElementChild.querySelector('path').getAttribute('stroke') === '#ffffff', `a box drawn in black is seen in white, and stored in black (${one.type} ${one.color}, ${app.markups.length}, ${(app.el.marks.lastElementChild.querySelector('path') || { outerHTML: '' }).outerHTML.slice(0, 200)})`); app.setTool('select'); app.undo(); app.prefs.tools.rect.color = color;
  const m = app.markups[4]; app.startEdit(m); await T.wait(80); ok(contrast(hex(getComputedStyle($('editor')).color.match(/\d+/g).map(Number)), GROUND) > 13, 'words can be seen while they are typed'); app.commitEdit(); app.select(null);
  // A message of the light app is dark too: its box or a line round it stands out from the sheet.
  app.ui.toast('A message'); const box = getComputedStyle($('toast')), ring = box.boxShadow.match(/rgba?\([^)]*\)/), part = c => { const [r, g, b, a = 1] = c.match(/[\d.]+/g).map(Number); return hex([r, g, b].map((v, i) => Math.round(v * a + [30, 34, 40][i] * (1 - a)))); }; ok(contrast(part(box.backgroundColor), GROUND) > 3 || (ring && contrast(part(ring[0]), GROUND) > 2), `a message stands out from the dark sheet (${box.backgroundColor}, ${ring && ring[0]})`); $('toast').hidden = true;
});

await part('what others lay on the sheet', async () => {
  app.search.show && app.search.show('ROOM'); await T.wait(50); const mark = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); mark.setAttribute('class', 'found'); for (const [k, v] of Object.entries({ x: 40, y: 560, width: 120, height: 40 })) mark.setAttribute(k, v); app.el.found.append(mark);
  const at = await screen(), c = at(100, 580); mark.remove(); ok(c[0] > 100 && c[1] > 80 && c[2] < 90, `a mark of Find shines (${c})`);
});

await part('what goes out', async () => { const now = await out(); for (const k of Object.keys(before)) ok(now[k] === before[k], `${k}: to the byte as without it (${now[k]})`); });

await part('the small pictures', async () => {
  await fit(); app.ui.togglePanel ? app.ui.togglePanel('sheets') : app.pagesSheet(); const tiles = () => [...document.querySelectorAll('.page-tile[data-page] canvas')], drawn = () => tiles().length > 1 && tiles().every(c => c.width > 20);
  ok(await until(drawn), 'the list of the sheets'); await T.wait(400); const px = (c, x, y) => [...c.getContext('2d').getImageData(Math.round(x / 1191 * c.width), Math.round(y / 842 * c.height), 1, 1).data].slice(0, 3);
  ok(tiles().slice(0, 2).every(c => like(px(c, 650, 40), PAPER, 4)), `they are dark (${tiles().map(c => px(c, 650, 40)).join(' / ')})`); ok(like(px(tiles()[0], 880, 160), photoAt(0.5, 0.25), 14), 'the photo in it is not'); await shot(`${tag}-small`);
  if (tiles()[0].isConnected) { await D.choose(false); ok(await until(() => tiles().slice(0, 2).every(c => like(px(c, 650, 40), [255, 255, 255], 2)), 4000), 'switched off, they are white'); await D.choose(true); ok(await until(() => tiles().slice(0, 2).every(c => like(px(c, 650, 40), PAPER, 4)), 4000), 'and dark again'); }
  if (app.ui.panel) app.ui.togglePanel(app.ui.panel); await ready();
});

await part('turned on and off', async () => {
  // Back and forth quickly, and while the sheet is still being drawn.
  for (const on of [false, true, false, true, false]) { D.choose(on); await T.wait(on ? 15 : 0); } await ready(); await T.wait(500); ok(!V.ground && like(sheetDot(620, 60), [255, 255, 255], 0) && !document.documentElement.dataset.sheet, 'five times in a row: it ends white');
  await D.choose(true); await ready(); ok(like(sheetDot(620, 60), PAPER, 0) && like(sheetDot(880, 160), photoAt(0.5, 0.25), 10), 'and dark again, the photo with its colours');
  for (const wait of [0, 10, 40, 90]) { app.goPage(1); await T.wait(wait); D.choose(false); await ready(); await T.wait(200); const w = sheetDot(620, 60); app.goPage(0); await T.wait(wait); D.choose(true); await ready(); await T.wait(200); ok(like(w, [255, 255, 255], 0) && like(sheetDot(620, 60), PAPER, 0) && like(sheetDot(300, 102), [255, 255, 255], 30), `switched ${wait} ms after turning to a sheet it ends right`); }
  await app.goPage(1); await ready(); await app.goPage(0); await T.wait(30); ok(like(sheetDot(620, 60), PAPER, 0), 'turning back shows no white sheet'); await ready();
  // Zoomed in, the sharp part as well.
  await zoom(300, 130, 4); await D.choose(false); await ready(); await until(() => app.el.detail.style.display === 'block'); const at = await screen(); ok(like(at(300, 110), [255, 255, 255], 0) && like(at(300, 102.5), [0, 0, 0], 4), 'zoomed in, off'); await D.choose(true); await ready(); const on = await screen(); ok(like(on(300, 110), PAPER, 1) && like(on(300, 102.5), [255, 255, 255], 2), 'zoomed in, on'); await fit();
});

await part('drawings side by side', async () => {
  await app.openBytes('Second.pdf', await made({ pages: 1 })); await ready(); ok(like(sheetDot(620, 60), PAPER, 0), 'the next drawing is dark as well'); const [a, b] = app.tabs.list; app.tabs.show(a.id); await until(() => app.doc && app.doc.name === 'Invented.pdf'); await ready(); ok(like(sheetDot(620, 60), PAPER, 0), 'back at the first it is dark');
  await D.choose(false); await ready(); app.tabs.show(b.id); const seen = []; for (let i = 0; i < 25; i++) { await T.wait(20); if (app.doc && app.doc.name === 'Second.pdf' && app.el.base.width > 1 && !app.el.layer.classList.contains('loading')) seen.push(sheetDot(620, 60)[0]); const still = document.querySelector('.stage-still canvas'); if (still && still.width > 1) seen.push(still.getContext('2d').getImageData(5, 5, 1, 1).data[0]); } ok(seen.length && seen.every(v => v === 255), `the one that waited does not come back dark (${[...new Set(seen)]})`);
  await D.choose(true); await ready(); app.tabs.show(a.id); await until(() => app.doc && app.doc.name === 'Invented.pdf'); await ready();
  const frame = document.createElement('iframe'); frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; frame.src = '/'; await app.saveNow(); document.body.append(frame); const A = () => frame.contentWindow && frame.contentWindow.redline;
  await until(() => A() && A().darkSheet && A().ui && !A().booting, 15000); await T.wait(400); const there = A(); await there.openStored(app.doc.id); await until(() => there.viewer.ground && there.viewer.shown === 0 && !there.el.layer.classList.contains('loading')); await T.wait(200); ok(there.darkSheet.on && frame.contentDocument.documentElement.dataset.sheet === 'dark' && like([...there.el.base.getContext('2d').getImageData(20, 20, 1, 1).data].slice(0, 3), PAPER, 0), 'after a restart it is still dark'); frame.remove();
});

await part('Settings', async () => {
  app.ui.settingsSheet(); await T.wait(100); const box = $('set-dark-sheet'); ok(box && box.checked && box.closest('label').textContent.trim().length > 10, 'a switch in Settings, on'); const all = [...$('sheet').querySelectorAll('#set-theme, #set-dark-sheet, #set-author')].map(e => e.id).join(); ok(all === 'set-author,set-theme,set-dark-sheet', 'right under Appearance'); await shot(`${tag}-settings`);
  await press(box.closest('label')); await ready(); ok(!D.on && !box.checked && app.prefs.darkSheet === false, 'pressed: off'); await press(box.closest('label')); await ready(); ok(D.on, 'pressed again: on'); app.ui.closeSheet();
});

await part('a backup', async () => { let zip = null; const { deliver, alert } = app.ui; app.ui.deliver = async b => { zip = b; }; app.ui.alert = () => {}; await app.backup.make(); app.ui.deliver = deliver; await D.choose(false); await app.backup.restore(new File([zip], 'b.zip')); ok(!D.on && !app.prefs.darkSheet, 'a restored backup leaves it as it is'); app.ui.alert = alert; app.ui.closeSheet({ soft: true }); await D.choose(true); await ready(); });

await part('an overlay, and what changed', async () => {
  const elec = await P.elec(L), arch = await P.arch(L), ov = app.overlay, k = 72 / 25.4 * 10, room = (x, y) => [210 + x * k, 1684 - 330 - y * k]; await app.openBytes('Lighting.pdf', elec); await app.goPage(1); await ready(); await ov.add('Architect.pdf', arch); await ov.idle(); await ready();
  const at0 = ov.placeOf(ov.layers()[0]); ok(at0.sure === 2, `lined up on a dark sheet (${JSON.stringify(ov.matrixOf(ov.layers()[0]).map(v => +v.toFixed(2)))})`); ok(Math.abs(at0.dx + 150) < 1 && Math.abs(at0.dy - 10) < 1, 'and right');
  // The frame of the architect's sheet is only in the overlay, that of the lighting only here.
  const mine = [30, 800], theirs = [2202, 900]; await zoom(...mine, 2.5); await T.wait(400); let at = await screen(); const own = at(...mine, true); await zoom(...theirs, 2.5); await until(() => ov.pics.canvases(ov.layers()[0]).sharp); await T.wait(200); at = await screen(); const over = at(...theirs, true);
  ok(own.every(v => v > 200) && over[0] > 170 && over[2] < 100 && over[0] > over[1] + 60, `a line of this sheet is white (${own}), one of the overlay orange (${over})`); await fit(); await T.wait(400); await shot(`${tag}-overlay`);
  ov.layers()[0].color = null; ov.pics.recolour(ov.layers()[0]); await until(() => ov.pics.ready(ov.layers()[0])); await T.wait(700); await zoom(...theirs, 2.5); await until(() => ov.pics.canvases(ov.layers()[0]).sharp); await T.wait(200); at = await screen(); const black = at(...theirs, true); ok(black.every(v => v > 170), `in its own colours black is white (${black})`); await fit();
  await D.choose(false); await ready(); await T.wait(700); await zoom(...theirs, 2.5); await until(() => ov.pics.canvases(ov.layers()[0]).sharp); await T.wait(300); at = await screen(); const light = at(theirs[0] - 25, theirs[1]), line = at(...theirs, true); ok(like(light, [255, 255, 255], 0), `switched off the overlay lies on white (${light}; ${line})`); await D.choose(true); await ready();
  await fit(); await ov.start({ mode: 'changes' }); await until(() => V.comparing); await ready(); await T.wait(600); await zoom(...mine, 2.5); await T.wait(600); at = await screen(); const blue = at(...mine, true); await zoom(...theirs, 2.5); await T.wait(600); at = await screen(); const orange = at(...theirs, true); ok(blue[2] > blue[0] + 60 && orange[0] > orange[2] + 90, `what changed: blue ${blue} and orange ${orange}`); ok(like(at(theirs[0] - 25, theirs[1]), PAPER, 6), 'on the dark ground');
  await fit(); await T.wait(500); await shot(`${tag}-changed`); ov.remove(ov.layers()[0]); await until(() => !V.comparing); await ready();
});

await part('memory', async () => {
  await app.goPage(0); app.tabs.show(app.tabs.list[0].id); await until(() => app.doc && app.doc.name === 'Invented.pdf'); await ready(); const real = document.createElement.bind(document), side = []; document.createElement = (t, ...a) => { const x = real(t, ...a); if (t === 'canvas') side.push(new WeakRef(x)); return x; };
  const px = () => side.map(r => r.deref()).filter(Boolean).reduce((s, c) => s + c.width * c.height * 4, 0) / 1e6; for (let i = 0; i < 20; i++) { await D.choose(!D.on); await ready(); } await T.wait(300); document.createElement = real; ok(D.on && px() < 40, `after 20 switches ${px().toFixed(1)} MB of pictures made on the side are left`);
  const page = await app.doc.pdf.getPage(1); ok([...page._intentStates.values()].filter(s => s.operatorList).length <= 1, 'pdf.js keeps the sheet once');
});
await D.choose(false); await wipe();
