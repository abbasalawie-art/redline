// The seven panels: how each opens and closes, what stays when something is picked in it, that it follows the drawing, that
// everything in it can be read at 200, 236 and 300 px, and what is in it. On the phone the same comes up as a sheet from below.
//   node tests/drive.mjs tests/features/panels.js [--size 1680x950 | --ipad | --phone] [--dark]
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], sheet = $('#sheet'), root = document.documentElement;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const ready = () => until(() => app.doc && app.doc.pageInfo && !app.el.layer.classList.contains('loading'));
const phone = app.look.phone, pc = app.look.pc, tag = `panels-${app.look.name}-${innerWidth}${root.dataset.theme === 'dark' ? '-dark' : ''}`;
const part = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); } if (app.ui.boxOpen()) app.ui.closeSheet(); app.menu.close(); app.select(null); };
const key = (k, o = {}) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k.length > 1 ? k : '', bubbles: true, cancelable: true, ...o }));
const type = (el, v) => { el.focus(); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
const seen = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
const NAMES = ['files', 'sheets', 'layers', 'symbols', 'props', 'measure', 'find'];
const host = name => (name === 'layers' ? $('#layerpanel') : name === 'files' && phone ? $('#home') : sheet);
const open = async name => { if (app.ui.panel !== name || !seen(host(name))) { if (app.ui.panel === name) app.ui.dropPanel(name); await app.ui.togglePanel(name); } await until(() => seen(host(name))); await T.wait(60); };
const close = async () => { if (app.ui.boxOpen()) app.ui.closeSheet(); if (app.ui.panel) await app.ui.togglePanel(app.ui.panel); if (!$('#home').hidden) await app.ui.showHome(false); await T.wait(30); };
const width = async w => { app.prefs.panelW = w; app.layout.arrange(); await T.wait(60); };
/** On the phone a pick puts the box away; beside the drawing the panel stays. */
const after = (name, what) => ok(phone ? !app.ui.boxOpen() : app.ui.panel === name && seen(host(name)), `${name}: ${what} ${phone ? 'closes the box' : 'leaves the panel where it is'}`);
const stays = (name, what) => ok(app.ui.panel === name && seen(host(name)), `${name}: ${what} leaves it open`);
const menuRow = t => $$('#menu .menu-row').find(b => t.test(b.textContent));

// ---- a drawing of three sheets with layers, a set of 200 symbols, and markups of every kind ----------------------
app.prefs.author = 'T. Engineer'; app.savePrefs();
await T.fresh('/tests/test-features.pdf', 'Level 1 lighting and power rev C.pdf'); await ready(); await T.wait(300);
await until(() => app.sheets.named);
const first = app.doc.id;
const GROUPS = ['Power', 'Lighting', 'Data', 'Fire', 'Security', 'Switches', 'Mechanical', 'Emergency'], WORDS = ['Single', 'Double', 'Weatherproof', 'Recessed', 'Surface', 'Wall mounted', 'Ceiling', 'Dimmable', 'Intercom', 'Three phase'];
const symbols = Array.from({ length: 200 }, (_, i) => ({ key: `s${i}`, name: `${WORDS[i % 10]} ${GROUPS[i % 8].toLowerCase()} ${i}`, group: GROUPS[i % 8], w: 40, h: 32,
  items: [{ d: i % 3 ? 'M4 4L36 4L36 28L4 28Z' : 'M20 2L32 7L37 16L32 25L20 30L8 25L3 16L8 7Z', s: ['#1d4ed8', '#16a34a', '#111111'][i % 3], w: 1.4 }, { t: 'ABCDEFGH'[i % 8], x: 20, y: 16, z: 10, c: '#111111' }] }));
await app.kit.importFile(new File([JSON.stringify({ redlineKit: 1, name: 'Made up', symbols })], 'Made up.redlinekit')); await close();
const mpp = (0.0254 / 72) * 100, base = (id, t, o) => ({ id, type: t, page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, made: "D:20261224143600+11'00'", ...o });
const marks = () => [
  base('C1', 'cloud', { rect: { x: 200, y: 200, w: 160, h: 90 } }), base('R1', 'rect', { rect: { x: 420, y: 200, w: 90, h: 60 }, says: 'Clear of the duct' }),
  base('P1', 'path', { pts: [[200, 400], [500, 400], [500, 600]], mpp, fontSize: 12 }), base('P2', 'path', { pts: [[250, 450], [450, 450]], mpp, fontSize: 12 }),
  base('D1', 'dim', { p1: { x: 600, y: 300 }, p2: { x: 760, y: 300 }, mpp, fontSize: 12 }), base('A1', 'area', { pts: [[600, 400], [760, 400], [760, 500], [600, 500]], mpp, fontSize: 12, fill: '#e11d2a', fillOpacity: 0.2 }),
  base('K1', 'count', { label: 'Recessed luminaires', size: 1, pts: [[300, 700], [340, 700], [380, 700], [420, 700]] }), base('K2', 'count', { label: 'Exit signs', size: 1, pts: [[300, 740]], page: 1 }),
  base('T1', 'text', { text: 'Check the board schedule', textColor: '#e11d2a', fontSize: 12, fill: null, border: false, box: { ax: 700, ay: 600, align: 'l', w: 200 } })];
app.pushUndo(); app.markups.push(...marks()); app.changed(); await T.wait(100);

// ---- opening and closing ---------------------------------------------------------------------------------------
await part('open and close', async () => {
  for (const name of NAMES) {
    const b = $(`#side [data-panel="${name}"]`) || $$('#side button').find(x => (x.getAttribute('aria-label') || x.title || x.textContent).startsWith((app.ui.panels.find(p => p.name === name) || {}).short));
    if (!phone) {
      ok(seen(b), `the strip has a button for ${name}`);
      b.click(); ok(await until(() => app.ui.panel === name && seen(host(name))) && sheet.dataset.dock === 'side', `${name} opens from the strip, beside the drawing`);
      ok(b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-expanded') === 'true', 'and its button is lit');
      b.click(); await T.wait(60); ok(app.ui.panel === null && !seen(host(name)), `${name} closes from the strip`);
    } else {
      await open(name); const r = (name === 'layers' ? host(name) : name === 'files' ? $('#home') : sheet.querySelector('.sheet-card')).getBoundingClientRect();
      if (name === 'files') ok(seen($('#home')), 'Files is the start page');
      else if (name === 'layers') { const st = app.el.stage.getBoundingClientRect(); ok(!app.ui.boxOpen() && r.top >= st.top + st.height / 2 - 1 && Math.abs(r.bottom - st.bottom) < 2, `Layers stands on the lower half of the drawing (${Math.round(r.top)} to ${Math.round(r.bottom)})`); }
      else ok(app.ui.boxOpen() && sheet.dataset.dock === 'box' && Math.abs(r.bottom - innerHeight) < 2 && r.width === innerWidth, `${name} comes up from below (${Math.round(r.top)} to ${Math.round(r.bottom)})`);
      await close();
    }
  }
});

// ---- nothing cut off, at the narrowest, the usual and a wide panel ------------------------------------------------
/** What cannot be read in here: lines that run out at the side, words with an end missing, and words broken in two. */
function unread(box) {
  const out = [], edge = box.getBoundingClientRect(), scroller = box.querySelector('.sheet-body, .lay-body') || box;
  if (scroller.scrollWidth > scroller.clientWidth + 1) out.push(`it scrolls sideways (${scroller.scrollWidth} in ${scroller.clientWidth})`);
  const walkText = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n = walkText.nextNode(); n; n = walkText.nextNode()) {
    const el = n.parentElement;
    if (!n.data.trim() || !seen(el) || el.closest('.sym-pic, .sc-plan, [aria-hidden="true"], textarea')) continue;
    for (let clip = el; clip && clip !== box; clip = clip.parentElement) {
      const c = getComputedStyle(clip);
      if (c.overflowX !== 'visible' && c.overflowX !== 'auto' && clip.scrollWidth > clip.clientWidth + 1) { out.push(`cut off: "${n.data.trim().slice(0, 40)}" (${clip.className})`); break; }
      if (/auto|scroll/.test(c.overflowY)) break;
      if (c.overflowY === 'hidden' && clip.scrollHeight > clip.clientHeight + 2) { out.push(`cut off below: "${n.data.trim().slice(0, 40)}" (${clip.className})`); break; }
    }
    for (const m of n.data.matchAll(/[A-Za-z0-9]+/g)) {
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const r = [...range.getClientRects()].filter(x => x.width);
      if (r.some(x => x.right > edge.right + 1 || x.left < edge.left - 1)) out.push(`outside: "${m[0]}"`);
      if (m[0].length < 16 && new Set(r.map(x => Math.round(x.top))).size > 1) out.push(`broken in two: "${m[0]}" (${el.className || el.tagName})`);
    }
  }
  return out;
}
/** Buttons too small for the hand: 24 px for a mouse, 40 for a finger. */
const small = box => [...box.querySelectorAll('button')].filter(seen).filter(b => { const r = b.getBoundingClientRect(); return r.height < (pc ? 23.5 : 39.5) || r.width < (pc ? 23.5 : 39.5); }).map(b => `${b.getAttribute('aria-label') || b.textContent.trim().slice(0, 20)} ${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`);
/** Buttons that something else lies over: each corner of a button that is in view has to answer to the button itself. */
const covered = box => { const v = (box.querySelector('.sheet-body, .lay-body') || box).getBoundingClientRect(); return [...box.querySelectorAll('button')].filter(seen).filter(b => { const r = b.getBoundingClientRect(); if (r.top < v.top || r.bottom > v.bottom - 1) return false; const x = r.left + r.width / 2; return [r.top + 1.5, r.bottom - 1.5].some(y => { const e = document.elementFromPoint(x, y); return e && box.contains(e) && !b.contains(e) && !e.contains(b); }); }).map(b => b.getAttribute('aria-label') || b.textContent.trim().slice(0, 24)); };
await part('widths', async () => {
  // A mouse has a scroll bar that takes room; the headless browser draws none, so it is put there.
  const bar = document.createElement('style'); bar.textContent = '#sheet .sheet-body:not(:has(> #layerpanel)), #sheet .lay-body { border-right: 11px solid transparent; }'; if (pc) document.head.append(bar);
  for (const w of phone ? [innerWidth] : [200, 236, 300]) {
    if (!phone) await width(w);
    for (const name of NAMES) {
      for (const ids of name === 'props' ? [[], ['R1'], ['P1', 'P2', 'A1', 'K1'], ['K1'], ['T1'], ['A1']] : [[]]) {
        app.selectMany(ids); await open(name); await T.wait(name === 'measure' ? 350 : 90);
        if (name === 'sheets') { const b = sheet.querySelector('[aria-label="Turn, move, pull out, delete"]'); if (b.getAttribute('aria-expanded') !== 'true') b.click(); }
        if (name === 'find') { type(sheet.querySelector('input[type=search]'), 'room'); await until(() => sheet.querySelector('.rowbtn')); }
        const bad = unread(host(name)); ok(!bad.length, `${name}${ids.length ? ` (${ids.join()})` : ''} at ${w}: every word can be read${bad.length ? `: ${[...new Set(bad)].slice(0, 5).join('; ')} (${bad.length})` : ''}`);
        const tiny = small(host(name)); ok(!tiny.length, `${name} at ${w}: every button is large enough${tiny.length ? `: ${tiny.slice(0, 4).join(', ')}` : ''}`);
        const under = covered(host(name)); ok(!under.length, `${name} at ${w}: nothing lies over a button${under.length ? `: ${under.slice(0, 4).join(', ')}` : ''}`);
        if (phone) await close();
      }
      if (w === 236 || phone) { if (phone) await open(name); await shot(`${tag}-${name}`); if (phone) await close(); }
    }
  }
  bar.remove(); app.selectMany([]); app.search.reset(); if (!phone) await width(app.look.pad ? 300 : 236); await close();
});

// ---- Files -----------------------------------------------------------------------------------------------------
await part('Files', async () => {
  await app.saveNow(); await app.openBytes('Older drawing.pdf', new Uint8Array(await (await fetch('/tests/test-2page.pdf')).arrayBuffer())); await ready(); await app.saveNow();
  const second = app.doc.id, box = () => (phone ? $('#home') : sheet);
  await open('files'); await until(() => box().querySelectorAll('.doc').length === 2);
  const rows = [...box().querySelectorAll('.doc')], row = id => box().querySelector(`.doc[data-doc="${id}"]`);
  ok(rows.length === 2 && box().querySelector('h2, h3') && /Open now/.test(box().textContent), `both drawings are there, as open (${rows.map(r => r.textContent).join(' / ')})`);
  ok(/3 pages/.test(row(first).textContent) && /9 markups/.test(row(first).textContent) && /\d+ kB/.test(row(first).textContent) && /today/.test(row(first).textContent), `pages, markups, size and when (${row(first).querySelector('.doc-meta').textContent})`);
  ok(row(second).getAttribute('aria-current') === 'true' && !row(first).hasAttribute('aria-current'), 'the one in view is marked');
  const panelText = [...box().querySelectorAll('.doc-meta')].map(e => e.textContent).join();
  if (!phone) {
    app.markups.push(base('X1', 'rect', { rect: { x: 10, y: 10, w: 20, h: 20 } })); app.changed();
    ok(await until(() => /1 markup$|1 markup\b/.test(row(second).querySelector('.doc-marks').textContent)), 'a markup more shows at once'); app.markups.pop(); app.changed();
    await app.ui.showHome(true); const home = [...$('#home').querySelectorAll('.doc-meta')].map(e => e.textContent).join(); ok(home === panelText, `the start page says the same (${home})`); await app.ui.showHome(false);
  }
  row(first).querySelector('.doc-open').click(); await until(() => app.doc && app.doc.id === first); await ready();
  ok(app.doc.id === first && $('#home').hidden, 'a press opens it'); if (!phone) stays('files', 'opening a drawing');
  if (app.tabs.close) {
    await app.tabs.close(second); await open('files'); await until(() => /On this device/.test(box().textContent)); ok(/On this device/.test(box().textContent) && row(second), 'one that was put away is under "On this device"');
    const ask = window.confirm; let asked = ''; window.confirm = t => { asked = t; return true; }; if (row(second)) { row(second).querySelector('.doc-del').click(); await until(() => !row(second)); } window.confirm = ask; ok(/Older drawing/.test(asked) && !row(second), 'the bin asks, and takes it off');
  }
  await close();
});

// ---- Sheets ------------------------------------------------------------------------------------------------------
await part('Sheets', async () => {
  await open('sheets'); const tiles = () => $$('#sheet .page-tile');
  ok(tiles().length === 3 && tiles()[0].getAttribute('aria-current') === 'true', 'a row for each sheet, the one in view marked');
  ok(tiles().every(t => t.querySelector('.num').textContent && t.querySelector('.pt-name').textContent) && /8 markups/.test(tiles()[0].textContent) && /1 markup/.test(tiles()[1].textContent), `number, name and markups (${tiles()[0].querySelector('.pt-text').textContent})`);
  ok(await until(() => tiles().every(t => t.querySelector('canvas').width > 50)), 'with their small pictures');
  app.pushUndo(); app.markups.push(base('X2', 'rect', { rect: { x: 10, y: 10, w: 20, h: 20 } })); app.changed(); ok(await until(() => /9 markups/.test(tiles()[0].textContent)), 'the number follows'); app.undo();
  if (!phone) { await app.goPage(1); await ready(); ok(tiles()[1].getAttribute('aria-current') === 'true', 'and so does the sheet in view'); }
  // Tools for a sheet that is not the one in view.
  const t = tiles()[2], r = t.getBoundingClientRect(); t.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 10, button: 2, pointerType: 'mouse' })); await T.wait(40);
  const rows = $$('#menu .menu-row').map(b => b.querySelector('.menu-title').textContent); ok(['Turn', 'Earlier', 'Later', 'Pull out', 'Delete'].every(n => rows.some(x => x.startsWith(n))), `a right-click has the tools for that sheet (${rows.join(', ')})`);
  ok(menuRow(/^Later/).getAttribute('aria-disabled') === 'true' && !menuRow(/^Earlier/).hasAttribute('aria-disabled'), 'the last cannot go later');
  const was = app.doc.pageIndex, size = await app.viewer.pageInfo(2); const old = app.doc.pdf; menuRow(/^Turn/).click(); for (let t = 0; t < 8000 && app.doc.pdf === old; t += 50) await T.wait(50); await T.wait(300); await ready(); const now = await app.viewer.pageInfo(2);
  ok(Math.abs(now.w - size.h) < 1 && app.doc.pageIndex === was, `that sheet is turned, and the one in view stays (${Math.round(size.w)}x${Math.round(size.h)} to ${Math.round(now.w)}x${Math.round(now.h)})`); if (!phone) stays('sheets', 'turning a sheet');
  if (!pc) { // held with a finger
    if (app.ui.panel !== 'sheets') await open('sheets'); await T.wait(200); const e = tiles()[1], b = e.getBoundingClientRect(), x = b.left + 30, y = b.top + 20; T.finger('pointerdown', x, y, e); await T.wait(700); const up = $$('#menu .menu-row').length; T.finger('pointerup', x, y, e); e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y })); ok(up >= 5, `holding a sheet has them too (${up})`); app.menu.close(); }
  if (app.ui.panel !== 'sheets') await open('sheets');
  type(sheet.querySelector('.pages-find input'), 'zzz'); await T.wait(60); ok(/No page matches that/.test(sheet.textContent), 'nothing found is said'); stays('sheets', 'searching'); type(sheet.querySelector('.pages-find input'), ''); await T.wait(40);
  tiles()[0].focus({ focusVisible: true }); key('ArrowDown'); ok(document.activeElement === tiles()[1], 'the arrow keys go through the list');
  tiles()[app.doc.pageIndex ? 0 : 1].click(); await T.wait(80); after('sheets', 'going to a sheet'); await ready(); await app.goPage(0); await ready(); await close();
});

// ---- Layers --------------------------------------------------------------------------------------------------------
await part('Layers', async () => {
  await open('layers'); const p = $('#layerpanel'), b = t => [...p.querySelectorAll('button')].find(x => x.textContent === t && seen(x)); await until(() => p.querySelector('.lay-one'));
  b('Hide the background').click(); await T.wait(60); stays('layers', 'hiding the background'); ok(app.layers.count > 0, 'and it is hidden');
  p.querySelector('.lay-one').click(); await T.wait(40); stays('layers', 'a switch'); type(p.querySelector('input'), 'LIGHT'); await T.wait(60); stays('layers', 'searching'); type(p.querySelector('input'), '');
  await app.goPage(1); await ready(); stays('layers', 'another sheet'); await app.goPage(0); await ready(); app.layers.reset();
  if (!phone) { const v = app.viewer.view, at = [v.scale, v.tx, v.ty].join(); b('All on').click(); await T.wait(80); ok([v.scale, v.tx, v.ty].join() === at, 'beside the drawing it moves nothing'); app.layers.reset(); }
  await close(); ok(p.hidden, 'and it goes when it is closed');
});

// ---- Symbols -------------------------------------------------------------------------------------------------------
await part('Symbols', async () => {
  const timed = async f => { const t = performance.now(); await f(); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); return Math.round(performance.now() - t); };
  const up = await timed(() => app.kit.open()), all = () => $$('#sheet .sym').filter(seen), named = n => all().find(b => b.title === n);
  const field = sheet.querySelector('.kit-search'), found = await timed(() => type(field, 'recessed')); const n = all().length;
  ok(up < 700 && found < 400, `with 200 symbols it is up in ${up} ms and searches in ${found}`); ok(n === 20 && all().every(b => /Recessed/.test(b.title)), `while one types (${n} of 200)`); stays('symbols', 'searching');
  type(field, 'recessed fire'); ok(all().every(b => /Recessed fire/.test(b.title)) && all().length, `two words narrow it down (${all().length})`); type(field, 'zzz'); ok(/Nothing matches/.test(sheet.textContent) && seen(sheet.querySelector('.kit .empty')), 'nothing found is said'); type(field, '');
  // Markup or Design: one switch, at once, for all of them.
  const colour = () => { const p = named('Double lighting 1').querySelector('.sym-pic').innerHTML; return p.includes('#16a34a') ? 'as drawn' : 'marked up'; }, mode = t => $$('.kit-mode button').find(b => b.textContent === t);
  mode('Design').click(); ok(colour() === 'as drawn' && mode('Design').getAttribute('aria-pressed') === 'true', 'Design: the colours of the legend'); mode('Markup').click(); ok(colour() === 'marked up', 'Markup: the markup colour'); stays('symbols', 'the switch');
  // One press, and it is under the pointer.
  named('Double lighting 1').click(); await T.wait(60); ok(app.tool === 'stamp', 'one press takes a symbol'); after('symbols', 'taking a symbol'); const m = app.markups.length; T.tap(500, 800); await T.wait(60); ok(app.markups.length === m + 1 && app.markups.at(-1).name === 'Double lighting 1', 'and the next one places it'); app.undo();
  await app.kit.open(); await T.wait(40); ok(sheet.querySelector('[data-part="last"] .sym').title === 'Double lighting 1' && sheet.querySelector('.kit-part') === sheet.querySelector('[data-part="last"]'), 'the last used stands first'); ok(sheet.querySelector('[data-part="last"] .sym').getAttribute('aria-pressed') === 'true', 'marked while it is in hand');
  named('Double lighting 1').click(); await T.wait(60); ok(app.tool === 'select', 'the same press again puts it down');
  await app.kit.open(); await T.wait(40); const stamp = named('DEFECT'); stamp.click(); await T.wait(60); ok(app.tool === 'stamp', 'a stamp the same'); app.setTool('select');
  if (!phone) { await app.kit.open(); app.setTool('stamp'); await T.wait(60); ok($$('#sheet .sym[aria-pressed="true"]').length > 0, 'beside the drawing it follows the tool in hand'); app.setTool('select'); await T.wait(60); ok(!$$('#sheet .sym[aria-pressed="true"]').length, 'and says when it is put down');
    const body = sheet.querySelector('.sheet-body'); named('Single power 0').scrollIntoView(); const y = named('Weatherproof data 2'); y.scrollIntoView({ block: 'center' }); const at = y.getBoundingClientRect().top; y.click(); await T.wait(80); ok(Math.abs(y.getBoundingClientRect().top - at) < 2, `a tile does not move from under the pointer when it joins the last used (${Math.round(y.getBoundingClientRect().top - at)} px)`); app.setTool('select'); body.scrollTop = 0; }
  // A tool of one's own.
  const ask = window.prompt; window.prompt = () => 'Red box'; app.kit.addFavourite('rect'); window.prompt = ask; await close(); await app.kit.open(); await T.wait(60); const mine = sheet.querySelector('[data-part="mine"] .sym'); ok(mine && mine.title === 'Red box', 'a saved tool stands under My tools'); if (mine) { mine.click(); await T.wait(40); ok(app.tool === 'rect', 'and one press takes it'); app.setTool('select'); }
  await app.kit.open(); await T.wait(40); type(sheet.querySelector('.kit-search'), 'weatherproof data 2'); key('Enter'); await T.wait(60); ok(app.tool === 'stamp', 'Enter takes the first that was found'); app.setTool('select'); await close();
});

// ---- Properties ----------------------------------------------------------------------------------------------------
await part('Properties', async () => {
  const look = async ids => { app.selectMany(ids); await open('props'); await T.wait(50); return sheet.querySelector('.props-panel'); }, text = () => sheet.querySelector('.props-panel').innerText, line = n => { const e = $$('#sheet .pp-line').find(x => x.firstChild.textContent === n); return e ? e.lastChild.textContent : null; };
  await look([]); ok(/On this sheet/.test(text()) && /8 markups/.test(text()) && /Recessed luminaires\s*4/.test(text()) && /Run\s*2/.test(text()), 'nothing picked: what there is on this sheet');
  $$('#sheet .pp-kind').find(b => /Run/.test(b.textContent)).click(); await T.wait(60); ok(app.picked().length === 2 && app.picked().every(m => m.type === 'path') && /2 picked/.test(text()), 'a line of it picks all of a kind'); stays('props', 'picking them');
  await look(['P1']); ok(/Run/.test(sheet.querySelector('h3').textContent) && line('Length') === `${(500 * mpp).toFixed(2)} m` && line('Scale') === '1:100', `a run: how long, and at which scale (${line('Length')}, ${line('Scale')})`); ok(line('Author') === 'T. Engineer' && /2026/.test(line('Date')), `who and when (${line('Author')}, ${line('Date')})`);
  await look(['A1']); ok(/m²/.test(line('Area')) && /m$/.test(line('Round')), `an area: ${line('Area')}, round it ${line('Round')}`); await look(['K1']); ok(line('Count') === '4' && /Recessed luminaires/.test(text()), 'a count: how many of what');
  await look(['P1', 'P2', 'A1', 'K1']); ok(/4 picked/.test(text()) && line('2 lengths') === `${(700 * mpp).toFixed(2)} m` && line('Count') === '4', `several: what they come to (${line('2 lengths')})`);
  app.markups.push(base('ZD', 'dim', { p1: { x: 100, y: 800 }, p2: { x: 300, y: 800 }, mpp: null, fontSize: 12 }), base('ZK', 'count', { label: 'Exit signs', size: 1, pts: [[300, 840], [330, 840]] })); app.changed();
  await look(['P1', 'P2', 'ZD', 'K1', 'ZK']); ok(line('3 lengths') === `${(700 * mpp).toFixed(2)} m, 1 without scale` && line('Recessed luminaires') === '4' && line('Exit signs') === '2' && line('Count') === null, `one of them without a scale is said, and what is counted is told apart (${line('3 lengths')}; ${line('Recessed luminaires')}, ${line('Exit signs')})`);
  await look(['ZD']); ok(/No scale is set/.test(text()) && line('Length') === null, 'one alone without a scale has no figure'); app.markups = app.markups.filter(m => m.id !== 'ZD' && m.id !== 'ZK'); app.changed();
  // The comment.
  await look(['C1']); const f = sheet.querySelector('.pp-says'), steps = app.undoStack.length; ok(f && f.value === '' && seen(f), 'a cloud can be given a comment'); type(f, 'Move'); type(f, 'Move the light'); f.blur(); await T.wait(60); ok(app.getMarkup('C1').says === 'Move the light' && app.undoStack.length === steps + 1 && app.report.wordsOf(app.getMarkup('C1')) === 'Move the light', `it is kept, one step back for all that was typed (${app.undoStack.length - steps})`);
  app.undo(); await T.wait(60); app.select('C1'); await T.wait(60); ok(!app.getMarkup('C1').says && sheet.querySelector('.pp-says').value === '', 'and undone'); app.redo(); await T.wait(40); app.select('C1'); await T.wait(60); ok(sheet.querySelector('.pp-says').value === 'Move the light', 'and done again');
  type(sheet.querySelector('.pp-says'), 'Move the light, half'); app.changed(); await T.wait(60); ok(document.activeElement === sheet.querySelector('.pp-says') && sheet.querySelector('.pp-says').value === 'Move the light, half', 'what is being typed is left alone when the panel is drawn anew'); app.select('R1'); await T.wait(60); ok(app.getMarkup('C1').says === 'Move the light, half' && sheet.querySelector('.pp-says').value === 'Clear of the duct', 'and stays with its markup when another is picked');
  // It goes out with the PDF, where Revu reads it: Contents of the annotation.
  { const L = app.PDFLib, N = L.PDFName, out = await L.PDFDocument.load(await app.buildPdf({})), said = [];
    for (const r of out.getPage(0).node.Annots()?.asArray() || []) { const d = out.context.lookup(r), c = d.lookup(N.of('Contents')); if (c && c.decodeText) said.push(`${String(d.get(N.of('Subtype')))} ${c.decodeText()}`); }
    ok(said.some(t => /^\/Polygon Move the light, half$/.test(t)) && said.some(t => /^\/Square Clear of the duct$/.test(t)), `the comments are in the exported PDF (${said.filter(t => /Move|duct/.test(t)).join('; ')})`); }
  // Status.
  await look(['R1']); const st = () => sheet.querySelector('[data-key="review"]'); ok(/None/.test(st().textContent), 'no status yet'); st().click(); await T.wait(40); ok($$('#menu .menu-row').length === 5, 'the five of Revu'); menuRow(/Accepted/).click(); await T.wait(60); ok(/Accepted/.test(st().textContent) && app.statusFor(app.getMarkup('R1')).now === 'Accepted' && /T. Engineer/.test(sheet.querySelector('.pp-by').textContent), 'given, with who gave it'); stays('props', 'a status');
  app.setProp('color', '#1d4ed8'); await T.wait(40); ok(app.getMarkup('R1').color === '#1d4ed8' && sheet.querySelector('.props-panel [data-key="color"] .sw').style.getPropertyValue('--c') === '#1d4ed8', 'the fields of the bar follow'); sheet.querySelector('[data-key="width"]').click(); await T.wait(40); const w = $$('#pop .chip').at(-1), at = w && w.getBoundingClientRect(); ok(w && document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2)?.closest('#pop'), 'their lists open in front of the panel'); if (w) w.click(); await T.wait(40); stays('props', 'a field');
  const it = app.ui.redraw, calls = []; app.ui.redraw = (...a) => { calls.push(a[2]); return it(...a); }; app.ui.refresh(); await T.wait(60); app.ui.redraw = it; ok(calls.some(a => Array.isArray(a) && a[0] === app.doc), 'it is drawn through app.ui.redraw'); await close();
});

// ---- a press counts, also when the panel is drawn anew under it ----------------------------------------------------------
if (pc) await part('a press in a panel', async () => {
  const nameOf = b => b.getAttribute('aria-label') || b.textContent.trim(), when = (type, fn) => window.addEventListener(type, () => setTimeout(fn, 5), { capture: true, once: true }), slow = b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return hand.drag(x, y, x, y, 30); };
  app.select('R1'); await open('props'); await T.wait(80); const says = sheet.querySelector('.pp-says'), state = () => app.statusFor(app.getMarkup('R1')).now, was = state();
  await hand.click(says); await hand.key('b'); await slow(sheet.querySelector('[data-key="review"]')); await T.wait(60); ok(app.menu.isOpen && $$('#menu .menu-row').length === 5, 'a comment typed, then a slow press on Status: its choices are there'); if (app.menu.isOpen) await hand.click(menuRow(/Rejected/)); await T.wait(60); ok(was !== 'Rejected' && state() === 'Rejected' && /Rejected/.test(sheet.querySelector('[data-key="review"]').textContent), 'and one of them is taken');
  await hand.click(says); await hand.key('c'); await slow(sheet.querySelector('.props-panel [data-key="width"]')); await T.wait(60); ok(!$('#pop').hidden && !!$('#pop .chip'), 'and on Width'); app.ui.closePop();
  const st = () => sheet.querySelector('[data-key="review"]'); await hand.click(says); await hand.key('d'); await hand.click(st()); await T.wait(80); const up = app.menu.isOpen; await hand.click(st()); await T.wait(80); ok(up && !app.menu.isOpen, 'Status pressed a second time puts its list away again'); app.menu.close();
  await hand.click(says); await hand.key('e'); await hand.key('Tab'); await hand.key('Space'); await T.wait(80); const by = app.menu.isOpen; await hand.key('Esc'); await T.wait(60); ok(by && document.activeElement === st(), 'with Tab and Space from the comment as well, and Esc brings the cursor back to it');
  await open('sheets'); await until(() => sheet.querySelector('.page-tile')); await T.wait(100); const turn = () => [...sheet.querySelectorAll('.page-tools button')].find(b => seen(b) && !b.disabled); if (!turn()) await hand.click([...sheet.querySelectorAll('.sheet-head button')].find(b => /^Turn/.test(nameOf(b)))); await T.wait(60);
  const tool = turn(); let hit = 0; tool.addEventListener('click', e => { hit++; e.stopImmediatePropagation(); }, true); when('pointerdown', () => app.emit('page', app.doc.pageIndex)); await slow(tool); await T.wait(60); ok(hit === 1 && !tool.isConnected, `in Sheets, while the page comes up: ${nameOf(tool)} is pressed, and only then drawn anew`);
  await hand.click([...sheet.querySelectorAll('.sheet-head button')].find(b => nameOf(b) === 'Add pages')); await T.wait(60); const row = menuRow(/Blank page/), told = row && row.querySelector('.menu-key'); ok(!!row && !told && !app.keys.say('Ctrl+Shift+N'), `Blank page promises no key that belongs to the browser (${told ? told.textContent : 'none'})`);
  await open('files'); const others = () => [...sheet.querySelectorAll('.files-panel button')].filter(seen); await until(() => others().length > 1); await T.wait(80);
  const back = others().at(-1); let went = 0; back.addEventListener('click', e => { went++; e.stopImmediatePropagation(); }, true); when('pointerdown', () => { const { dirty } = app.doc; app.doc.dirty = !dirty; app.emit('tabs'); app.doc.dirty = dirty; }); const r0 = back.getBoundingClientRect(); await hand.drag(r0.left + 20, r0.top + r0.height / 2, r0.left + 20, r0.top + r0.height / 2, 30); await T.wait(80); ok(went === 1, `in Files, while the list is read again: ${nameOf(back)} is pressed (${went})`); await open('props');
  // The rest of the window keeps its buttons.
  app.menu.close(); const all = () => $$('.menu-words button, #tabs button, #topbar button, #status button, #side button, #rail button').filter(seen); app.select('R1'); await T.wait(60); const before = new Set(all()); app.setProp('width', 3); app.touch(); await T.wait(700); const other = all().filter(b => !before.has(b)); ok(before.size > 40 && !other.length, `a change and what follows it leave the buttons of menus, tabs, tools and bottom line (${before.size}${other.length ? `, but not ${other.map(nameOf)}` : ''})`);
});

// ---- Properties of markups out of Revu --------------------------------------------------------------------------------
await part('Properties, from Revu', async () => {
  const back = app.doc.id; await app.saveNow(); const L = app.PDFLib, N = L.PDFName, S = L.PDFString, pdf = await L.PDFDocument.create(), page = pdf.addPage([842, 595]), ctx = pdf.context, reg = o => ctx.register(ctx.obj(o));
  const oc = ctx.register(ctx.obj({ Type: 'OCG', Name: S.of('E-MARKUPS') })); pdf.catalog.set(N.of('OCProperties'), ctx.obj({ OCGs: [oc], D: { Order: [oc], ON: [oc] } }));
  const red = '1 0 0 RG 2 w 1 1 98 48 re S', put = o => { const r = reg({ Type: 'Annot', F: 4, T: S.of('A. Colleague'), M: S.of("D:20261201090000+11'00'"), CreationDate: S.of("D:20261201090000+11'00'"), ...o }); page.node.addAnnot(r); return r; };
  const box = put({ Subtype: 'Square', NM: S.of('SQ'), Subj: S.of('Rectangle'), Contents: S.of('Relocate this board'), C: [1, 0, 0], BS: { W: 2, S: 'S' }, Rect: [100, 300, 200, 350], OC: oc, AP: { N: ctx.register(ctx.stream(red, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 50], Resources: {} })) } });
  put({ Subtype: 'Text', NM: S.of('RE1'), IRT: box, Contents: S.of('Agreed, by Friday'), Rect: [100, 300, 120, 320], T: S.of('B. Contractor'), F: 30 }); put({ Subtype: 'Text', NM: S.of('RE2'), IRT: box, StateModel: S.of('Review'), State: S.of('Accepted'), Contents: S.of('Accepted'), Rect: [100, 300, 120, 320], F: 30 });
  await app.openBytes('From Revu.pdf', await pdf.save()); await ready(); await T.wait(300); const m = app.markups.find(x => x.type === 'rect'); ok(!!m, 'the box out of Revu is read'); if (!m) return;
  app.select(m.id); await open('props'); await until(() => /E-MARKUPS/.test(sheet.textContent), 3000); const t = sheet.querySelector('.props-panel').innerText, says = () => sheet.querySelector('.pp-says').value;
  ok(says() === 'Relocate this board' && /A\. Colleague/.test(t) && /2026/.test(t), 'its comment, who and when'); ok(/Layer\s*E-MARKUPS/.test(t), 'its layer'); ok(/Accepted/.test(sheet.querySelector('[data-key="review"]').textContent), 'its status'); ok(/Replies/.test(t) && /B\. Contractor/.test(t) && /Agreed, by Friday/.test(t), 'the reply on it');
  ok(!/Put it back/.test(t), 'nothing to put back yet'); type(sheet.querySelector('.pp-says'), 'Relocate this board to the riser'); sheet.querySelector('.pp-says').blur(); await T.wait(80); const b = $$('#sheet button').find(x => /Put it back/.test(x.textContent)); ok(!!b, 'changed: it can be put back'); if (b) b.click(); await T.wait(80); ok(says() === 'Relocate this board' && app.revu.isGhost(app.getMarkup(m.id)), 'and is as it came');
  await shot(`${tag}-props-revu`); await close(); await app.openStored(back); await ready();
});

// ---- Measurements ---------------------------------------------------------------------------------------------------
await part('Measurements', async () => {
  await open('measure'); const rows = () => $$('#sheet .ms-row').map(b => `${b.querySelector('.ms-name').firstChild.textContent} ${b.querySelector('.num').textContent}`);
  ok(rows().includes(`Runs ${(700 * mpp).toFixed(2)} m`) && rows().some(r => /^Lengths/.test(r)) && rows().some(r => /^Areas.*m²/.test(r)) && rows().includes('Recessed luminaires 4') && !rows().some(r => /Exit signs/.test(r)), `the totals of this sheet (${rows().join('; ')})`);
  ok(sheet.querySelector('.sc-now') && sheet.querySelector('.ms-sums').getBoundingClientRect().top < sheet.querySelector('.sc-now').getBoundingClientRect().top && ['1:50', '1:100'].every(n => $$('#sheet .chip').some(b => b.textContent === n)) && /Another scale/.test(sheet.textContent) && ['Use on this page', 'Use on every page', 'Measure something known', 'Check every sheet'].every(n => $$('#sheet .btn').some(b => b.textContent.trim() === n)), 'above the drawing scale and all that belongs to it');
  if (!phone) { app.pushUndo(); app.markups.push(base('P3', 'path', { pts: [[100, 100], [200, 100]], mpp, fontSize: 12 })); app.changed(); ok(await until(() => rows().includes(`Runs ${(800 * mpp).toFixed(2)} m`)), 'one more run is in the total at once'); app.undo(); ok(await until(() => rows().includes(`Runs ${(700 * mpp).toFixed(2)} m`)), 'and out again');
    await app.goPage(1); await ready(); ok(await until(() => rows().join() === 'Exit signs 1'), `another sheet has its own (${rows().join('; ')})`); await app.goPage(2); await ready(); ok(await until(() => /Nothing measured or counted yet/.test(sheet.textContent)), 'or says that there is nothing'); await app.goPage(0); await ready(); await until(() => rows().length > 3); }
  const input = $('#scale-custom'); type(input, '75'); await T.wait(40); stays('measure', 'typing a scale'); $$('#sheet .chip').find(b => b.textContent === '1:50').click(); await T.wait(40); stays('measure', 'a ratio');
  $$('#sheet .ms-row').find(b => /^Runs/.test(b.textContent)).click(); await T.wait(60); ok(app.picked().length === 2, 'a line of the totals picks what is in it'); after('measure', 'picking them'); await close();
});

// ---- Find -----------------------------------------------------------------------------------------------------------------
await part('Find', async () => {
  await open('find'); const rows = () => $$('#sheet .rowbtn'), field = sheet.querySelector('input[type=search]'), said = () => sheet.querySelector('.fi-status').textContent, bar = $('#findbar');
  type(field, 'room'); ok(await until(() => rows().length > 0), 'it looks while one types'); stays('find', 'typing');
  const heads = $$('#sheet .fi-sheet h3 .num').map(e => e.textContent); ok(heads.length > 1 && new Set(heads).size === heads.length && $$('#sheet .fi-sheet').reduce((n, s) => n + Number(s.querySelector('.fi-n').textContent), 0) === rows().length, `the matches by sheet (${heads.join(', ')}; ${said()})`);
  ok(rows().every(r => /^room$/i.test(r.querySelector('mark').textContent)), 'each with the word marked'); ok($$('#found .found, .found').length === Number(sheet.querySelector('.fi-n').textContent), `all of this sheet marked on the drawing (${$$('.found').length})`);
  const top = rows().slice(0, Number(sheet.querySelector('.fi-n').textContent)); ok(top.length > 0, 'from top to bottom');
  if (!phone) {
    field.blur(); key('F3'); await until(() => sheet.querySelector('.rowbtn[aria-current]')); const one = rows().findIndex(r => r.hasAttribute('aria-current')); key('F3'); await until(() => rows().findIndex(r => r.hasAttribute('aria-current')) !== one); const two = rows().findIndex(r => r.hasAttribute('aria-current')); ok(one === 0 && two === 1 && $$('.found.now').length === 1, `F3 goes on, and the list says where (${one}, ${two})`); key('F3', { shiftKey: true }); await T.wait(200); ok(rows()[0].hasAttribute('aria-current'), 'Shift+F3 goes back');
    const last = rows().at(-1); last.click(); await until(() => last.hasAttribute('aria-current')); await ready(); ok(app.doc.pageIndex === 2 || app.doc.pageIndex > 0, `a press goes to it (sheet ${app.doc.pageIndex + 1})`); after('find', 'going to a match'); field.focus(); key('Enter'); await T.wait(200); field.focus(); key('Enter'); await until(() => rows()[0].hasAttribute('aria-current')); ok(rows()[0].hasAttribute('aria-current'), 'Enter twice goes on as well, round to the first');
  } else { rows()[0].click(); await T.wait(300); after('find', 'going to a match'); ok($$('.found.now').length === 1 && !bar.hidden, 'it is marked, with the bar to go on'); await app.search.open(); await T.wait(80); ok(rows().length > 0 && rows()[0].hasAttribute('aria-current'), 'the matches are still there'); }
  type(sheet.querySelector('input[type=search]'), 'qqqq'); await until(() => /Nothing found/.test(said())); ok(!rows().length && bar.hidden && !$$('.found').length, `nothing found: ${said().slice(0, 40)}`); type(sheet.querySelector('input[type=search]'), ''); await until(() => /Finds/.test(said())); ok(/Finds/.test(said()), 'and an empty field starts over'); await app.goPage(0); await ready(); await close();
});

// ---- Esc: in the empty field of a panel it closes it, anywhere else it does not --------------------------------------------
await part('Esc', async () => {
  if (phone) return;
  for (const [name, find] of [['sheets', '.pages-find input'], ['layers', 'input'], ['symbols', '.kit-search'], ['find', 'input[type=search]']]) {
    await open(name); const f = host(name).querySelector(find); type(f, 'zz'); key('Escape'); await T.wait(40);
    ok(app.ui.panel === name, `${name}: Esc with a word in the field leaves the panel`); f.value = ''; type(f, ''); await T.wait(40); f.focus(); key('Escape'); await T.wait(60); ok(app.ui.panel === null, `${name}: in the empty field it closes it`);
  }
  await open('props'); document.activeElement.blur(); app.setTool('rect'); key('Escape'); await T.wait(40); ok(app.ui.panel === 'props' && app.tool === 'select', 'on the drawing it puts the tool down and closes no panel');
  app.select('C1'); await T.wait(60); const says = sheet.querySelector('.pp-says'); type(says, 'Not this one'); key('Escape'); await T.wait(40); ok(app.ui.panel === 'props' && document.activeElement !== says && app.picked().length === 1, 'in the comment it leaves the field: the panel and the pick stay'); app.undo(); await close();
});

// ---- another drawing, and a new start ----------------------------------------------------------------------------------------
await part('another drawing', async () => {
  if (phone) return; await app.saveNow(); const bytes = new Uint8Array(await (await fetch('/tests/test-2page.pdf')).arrayBuffer());
  const checks = { files: () => /Second set/.test(sheet.querySelector('.doc[aria-current]')?.textContent || ''), sheets: () => $$('#sheet .page-tile').length === 2, layers: () => /came without layers/.test($('#layerpanel').innerText), symbols: () => $$('#sheet .sym').length > 200, props: () => /No markups on this sheet/.test(sheet.textContent), measure: () => /Nothing measured/.test(sheet.textContent), find: () => !$$('#sheet .rowbtn').length };
  for (const name of NAMES) { await app.openStored(first); await ready(); await open(name); await app.openBytes('Second set.pdf', bytes); await ready(); ok(await until(checks[name], 4000) && app.ui.panel === name, `${name} shows the drawing that has come up`); }
  await app.openStored(first); await ready(); await close();
});
await part('a new start', async () => {
  if (phone) return; if (pc) await width(264); await app.ui.togglePanel('measure'); app.savePrefs(); await app.saveNow(); await T.wait(300);
  const f = document.createElement('iframe'); f.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;z-index:99;border:0`; f.src = '/'; document.body.append(f);
  const A = () => f.contentWindow && f.contentWindow.redline; await until(() => A() && A().ui && A().doc && A().doc.pageInfo, 15000); await until(() => A().ui.panel === 'measure', 5000); const s = f.contentDocument.getElementById('sheet');
  ok(A().ui.panel === 'measure' && s.dataset.dock === 'side', `the same panel is open after a restart (${A().ui.panel})`); if (pc) ok(Math.abs(s.getBoundingClientRect().width - 264) < 2, `and as wide (${s.getBoundingClientRect().width})`); f.remove(); app.prefs.panelW = 236; await close(); app.savePrefs();
});
ok(!window.__errs.length, `no errors on the way ${window.__errs.join('; ')}`);
