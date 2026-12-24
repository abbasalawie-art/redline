// Light or dark is the person's choice: the same as the device, light, or dark. It holds from the first picture after a start,
// everything on the screen follows it, and nothing that leaves the app does.
//   node tests/drive.mjs tests/features/theme.js [--phone | --ipad] [--dark]
const $ = id => document.getElementById(id), root = document.documentElement;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const ready = (a = app) => until(() => a.doc && a.doc.pageInfo && !a.el.layer.classList.contains('loading'));
const device = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', other = device === 'dark' ? 'light' : 'dark';
const BAR = { light: 'rgb(238, 242, 240)', dark: 'rgb(28, 36, 34)' }, META = { light: '#dfe6e3', dark: '#141b19' };
const colour = (e, what = 'backgroundColor') => e.ownerDocument.defaultView.getComputedStyle(e)[what];
const button = (name, within = document) => [...within.querySelectorAll('button')].find(b => b.getClientRects().length && [b.textContent.trim(), b.getAttribute('aria-label')].includes(name));
const metas = (d = document) => [...d.querySelectorAll('meta[name="theme-color"]')].map(m => m.content);

// ---- without a choice it is that of the device
ok(app.theme && app.theme.choice === 'auto' && app.theme.dark === (device === 'dark') && root.dataset.theme === device, `the device is ${device}, and so is the app (${root.dataset.theme})`);
ok(metas().join() === META[device], `and the colour round the app (${metas().join()})`);
await T.fresh('/tests/test-features.pdf', 'Set.pdf'); await ready(); await T.wait(200);

// ---- nothing in the styles asks the device itself
const sheets = await Promise.all([...document.styleSheets].filter(s => s.href).map(async s => [s.href.split('/').pop(), await (await fetch(s.href)).text()]));
ok(sheets.length > 5 && !sheets.some(([, t]) => /prefers-color-scheme/.test(t.replace(/\/\*[\s\S]*?\*\//g, ''))), `no rule asks the device (${sheets.filter(([, t]) => /prefers-color-scheme/.test(t)).map(s => s[0]).join() || `${sheets.length} files read`})`);

// ---- chosen in Settings and in the menu, and both show the same
const line = async () => { $('btn-more').click(); await T.wait(60); const b = [...$('sheet').querySelectorAll('.choice')].find(x => x.querySelector('b').textContent === 'Dark mode'); return b; };
const settings = async () => { await app.ui.settingsSheet(); await until(() => $('set-theme')); return [...$('set-theme').querySelectorAll('button')]; };
const pressed = list => list.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent).join();
const wrong = theme => {
  const out = [], want = BAR[theme], dark = theme === 'dark', lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return (r * 0.3 + g * 0.6 + b * 0.1) / 255; };
  const clear = c => /rgba\(.*, 0\)|transparent/.test(c);
  for (const id of ['menus', 'topbar', 'props', 'side', 'rail', 'status']) { const e = $(id); if (e.getClientRects().length && colour(e) !== want) out.push(`${id} ${colour(e)}`); }
  // Whatever else is to be seen: a ground that is light in the dark (or the other way round), or words that cannot be read on it.
  for (const e of document.querySelectorAll('#app *, #sheet *, #home *, #pop *')) {
    if (e.closest('#layer, svg, .sw, canvas, #busy, #hint, #toast') || !e.getClientRects().length || e.matches('img')) continue;
    const c = colour(e); if (!clear(c) && c.startsWith('rgb(') && !e.closest('[aria-pressed="true"], [aria-checked="true"], .primary, .page-tile, .sym-pic, .prop.sym-now, .big, .pin-dot, .tab-dot, .sym-x, .wline, .lay-switch') && (lum(c) > 0.5) === dark) out.push(`${e.id || e.className || e.tagName} is ${c}`);
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) continue;
    let g = e; while (g && clear(colour(g))) g = g.parentElement;
    const a = lum(colour(e, 'color')), b = g ? lum(colour(g)) : dark ? 0 : 1; if (Math.abs(a - b) < 0.22 && !e.closest(':disabled, .prop-off')) out.push(`"${e.textContent.trim().slice(0, 20)}" cannot be read (${colour(e, 'color')} on ${g && colour(g)})`);
  }
  return [...new Set(out)];
};
{ let s = await settings(); ok(s.map(b => b.textContent).join('|') === 'Same as this device|Light|Dark' && pressed(s) === 'Same as this device', `Settings offers ${s.map(b => b.textContent).join(', ')}; "${pressed(s)}" is on`);
  s.find(b => b.textContent === (other === 'dark' ? 'Dark' : 'Light')).click(); await T.wait(60);
  ok(app.theme.choice === other && root.dataset.theme === other && colour($('topbar')) === BAR[other] && metas().join() === META[other], `the device is ${device}, the choice ${other}: ${root.dataset.theme}, ${colour($('topbar'))}`);
  s = [...$('set-theme').querySelectorAll('button')]; ok(pressed(s) === (other === 'dark' ? 'Dark' : 'Light') && JSON.parse(localStorage['redline.prefs']).theme === other, 'it is lit in Settings, and written down'); app.ui.closeSheet();
  const l = await line(); ok(!!l && l.getAttribute('aria-pressed') === String(other === 'dark'), `the menu has a line Dark mode, ${other === 'dark' ? 'ticked' : 'not ticked'}`);
  const said = []; app.on('theme', () => said.push(app.theme.dark)); l.click(); await T.wait(60);
  ok(app.theme.choice === device && root.dataset.theme === device && said.join() === String(device === 'dark') && $('sheet').hidden, 'and turns it over'); s = await settings(); ok(pressed(s) === (device === 'dark' ? 'Dark' : 'Light'), 'which Settings shows'); app.ui.closeSheet();
  ok(app.ui.moreEntries().find(e => e.title === 'Dark mode').menu === 'view' && app.ui.moreEntries().find(e => e.title === 'Dark mode').checked() === (device === 'dark'), 'on the PC it is in the View menu, with a tick'); }

// ---- every part of the screen in both, with things open ------------------------------------------------------
app.setTool('rect'); T.drag(600, 700, 800, 800); app.setTool('select');
for (const theme of [other, device]) {
  app.theme.choose(theme); await T.wait(60);
  const bad = []; const look = (where) => bad.push(...wrong(theme).map(x => `${where}: ${x}`));
  look('at rest'); app.select(app.markups[0].id); await T.wait(60); look('picked'); $('props').querySelector('.prop[data-key="color"]')?.click(); await T.wait(60); look('a list of choices'); app.ui.closePop(); app.select(null);
  app.setTool('callout'); await T.wait(260); look('a tool'); app.setTool('select'); await T.wait(260);
  for (const name of app.ui.panels.map(p => p.name)) { await app.ui.togglePanel(name); await until(() => app.ui.panel === name, 1500); await T.wait(120); look(name); if (app.ui.panel) await app.ui.togglePanel(name); }
  for (const [name, open] of [['Export', () => app.ui.exportSheet()], ['Settings', () => app.ui.settingsSheet()], ['More', () => $('btn-more').click()], ['Shortcuts', () => app.keys.help()], ['Report', () => app.report.open()], ['Back up', () => app.backup.open()]]) { await open(); await until(() => app.ui.boxOpen(), 1500); await T.wait(80); look(name); app.ui.closeSheet(); }
  await app.ui.showHome(true); await T.wait(80); look('the start page'); await shot(`theme-${theme}-home-${innerWidth}`); await app.ui.showHome(false);
  ok(!bad.length, `${theme}: every region, box, field and the start page follow${bad.length ? ` except ${bad.slice(0, 8).join('; ')} (${bad.length})` : ''}`);
}

// ---- what leaves the app is the same in both -----------------------------------------------------------------
{ const Real = window.Date, chance = Math.random, sum = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b instanceof Blob ? await b.arrayBuffer() : b))].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join('');
  class Still extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.UTC(2026, 11, 24, 9, 0, 0)); } }
  const pixels = async () => { const c = await app.viewer.renderRegion(0, { x: 500, y: 600, w: 400, h: 300 }, 1); return sum(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); };
  const base = () => { const c = $('base'); return sum(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); };
  const pdf = async how => { window.Date = Still; Math.random = () => 0.5; try { return await sum(await app.buildPdf(how)); } finally { window.Date = Real; Math.random = chance; } };
  const paper = () => ['.mk-text', '#marks [data-id] path', '#marks [data-id] rect'].map(s => { const e = document.querySelector(`#marks ${s.replace('#marks ', '')}`); return e ? colour(e, 'stroke') + colour(e, 'fill') : ''; }).join() + colour($('layer'));
  const all = {};
  for (const theme of ['light', 'dark']) { app.theme.choose(theme); app.viewer.fit(); await T.wait(700); all[theme] = { sheet: await base(), sticker: await pixels(), pdf: await pdf({}), flat: await pdf({ flatten: true }), marks: paper() }; }
  const off = Object.keys(all.light).filter(k => all.light[k] !== all.dark[k]);
  ok(!off.length, `the sheet, a cut-out for a sticker or a report, the markups and both kinds of PDF are the same in both${off.length ? `, but not: ${off.join()}` : ''}`); }

// ---- after another start, and while the device changes its mind -------------------------------------------------
// In a frame, with a device that can be told to be light or dark before the app begins.
let frame = null, dev = null;
async function start(dark, look = '') {
  if (frame) frame.remove();
  const html = (await (await fetch('/index.html')).text()).replace('<head>', `<head><base href="/"><script>(() => {
    const real = window.matchMedia.bind(window), heard = [], q = { matches: ${dark}, media: '(prefers-color-scheme: dark)', addEventListener: (t, f) => heard.push(f), removeEventListener() {}, addListener: f => heard.push(f) };
    window.matchMedia = m => (/prefers-color-scheme/.test(m) ? (/light/.test(m) ? { ...q, matches: !q.matches } : q) : real(m));
    window.device = d => { q.matches = d; for (const f of heard) f({ matches: d }); };
    // What the page is before anything of the app has run.
    new MutationObserver((_, o) => { if (document.body) { o.disconnect(); window.firstTheme = document.documentElement.dataset.theme; } }).observe(document.documentElement, { childList: true, subtree: true });
  })()</script>`);
  frame = document.createElement('iframe'); frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`;
  frame.srcdoc = html; document.body.append(frame); dev = frame.contentWindow;
}
/** The colour of a picture of the screen near its top left corner, the first picture that has something in it. */
async function firstPicture(name) {
  for (let i = 0; i < 40; i++) {
    await shot(name); if (!frame.contentWindow.performance.getEntriesByType('paint').length) continue;
    await shot(name);
    const img = new Image(); img.src = `/tests/out/${name}.png?${Math.random()}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const [r, g, b] = x.getImageData(Math.round(img.width / 2), 3, 1, 1).data; return { dark: (r + g + b) / 3 < 100, rgb: `${r},${g},${b}` };
  }
  return { dark: null, rgb: 'nothing painted' };
}
const inner = () => frame.contentWindow.redline;
for (const [choice, dark, want] of [['dark', false, true], ['light', true, false], ['auto', true, true], ['auto', false, false]]) {
  app.theme.choose(choice); app.savePrefs();
  await start(dark); const p = await firstPicture('theme-first');
  await until(() => inner() && inner().theme && frame.contentWindow.firstTheme !== undefined);
  ok(p.dark === want && frame.contentWindow.firstTheme === (want ? 'dark' : 'light') && inner().theme.dark === want && inner().theme.choice === choice, `started again, the choice ${choice} on a ${dark ? 'dark' : 'light'} device: ${want ? 'dark' : 'light'} from the first picture (${p.rgb})`);
}
await until(() => inner().doc); await T.wait(200);
{ const d = () => frame.contentDocument.documentElement.dataset.theme, meta = () => metas(frame.contentDocument).join();
  dev.device(true); await T.wait(60); ok(d() === 'dark' && inner().theme.dark && meta() === META.dark, 'left to the device, it follows while the app is open'); dev.device(false); await T.wait(60); ok(d() === 'light' && meta() === META.light, 'both ways');
  inner().theme.choose('dark'); dev.device(true); dev.device(false); await T.wait(60); ok(d() === 'dark', 'once chosen it does not');
  // Turning it over while it is left to the device goes to the other of light and dark.
  inner().theme.choose('auto'); inner().theme.flip(); ok(inner().theme.choice === 'dark' && d() === 'dark', 'Dark mode in the menu, left to a light device: dark'); }
frame.remove();

// ---- what is written down may be missing or make no sense
for (const bad of ['', '{"theme":"purple"}', '{"theme":5}', 'no json']) { localStorage.setItem('redline.prefs', bad); await start(true); await until(() => frame.contentWindow.firstTheme !== undefined); ok(frame.contentWindow.firstTheme === 'dark', `with ${bad || 'nothing'} written down it goes by the device`); frame.remove(); }
app.theme.choose('auto'); app.savePrefs(); ok(root.dataset.theme === device, 'back to the device');
