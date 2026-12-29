// Two sheets side by side: the ways in, the headings, the bar between by hand and by key, a window that gets narrow, an iPad that is turned, whose
// finger draws, and the pins that are drawn faint. Every drawing in here is invented.
//   node tests/drive.mjs tests/features/split-ways.js [--size 1680x950 | --ipad | --ipad --size 820x1180 | --phone] [--dark]
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], { wait } = T, bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 30) { if (await f()) return true; await wait(30); } return false; }, said = e => (e ? e.textContent : '').trim(), seen = e => !!e && !e.hidden && e.getBoundingClientRect().width > 0, box = e => e.getBoundingClientRect();
const settled = async () => { await until(() => app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working)); await wait(120); }, press = async e => { if (app.look.pc) await hand.click(e); else await hand.tap(e); await wait(80); };
const rowsOf = async e => { const r = box(e); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 9, clientY: r.top + 9 })); await wait(80); const rows = $$('#menu [role^="menuitem"]'); return { names: rows.map(said), pick: async n => { rows.find(x => said(x).startsWith(n)).click(); await wait(80); } }; };
const pin = (n, page, more = {}) => ({ id: `pin${n}`, type: 'pin', page, n, size: 1, k: 1, p: { x: 400 + n * 60, y: 400 }, opacity: 1, status: 'open', note: '', photos: [], color: '#e11d2a', ...more });
await app.openBytes('Second job.pdf', await bytes('/tests/test-split-c.pdf')); const second = app.doc.id; await app.openBytes('Example job.pdf', await bytes('/tests/test-split.pdf')); const one = app.doc.id; await app.goPage(4); await app.goPage(1); await settled();

if (app.look.phone) {
  ok(!seen($('#btn-split')), 'the phone has no button for it'); await app.split.beside({}); ok(!app.split.on && !$('#sheets'), 'and no other way'); await app.ui.togglePanel('files'); await wait(300);
  const row = $(`.doc[data-doc="${second}"]`); if (row) { const r = await rowsOf(row); ok(!r.names.some(n => /beside|other side/.test(n)), 'Files does not offer it either'); } return window.__errs;
}

// ---- the ways in ----
{
  const btn = $('#btn-split'); ok(seen(btn) && btn.getAttribute('aria-label') === (app.look.tall ? 'Two sheets' : 'Two sheets side by side') && btn.getAttribute('aria-pressed') !== 'true', 'the button is after the + of the tabs'); await press(btn); await until(() => app.split.on); await settled();
  ok(app.split.on && app.doc.pageIndex === 4 && app.split.other.page === 1 && app.split.act === 1, 'it brings up the sheet that was looked at before, as the second one, and in hand'); ok(btn.getAttribute('aria-pressed') === 'true' && getComputedStyle(btn).backgroundColor !== 'rgba(0, 0, 0, 0)', 'and is tinted now');
  await press(btn); ok(!app.split.on && app.doc.pageIndex === 4 && btn.getAttribute('aria-pressed') !== 'true' && !$('#sheets'), 'pressed again there is one sheet, the one in hand');
  await app.openStored(second); await app.openStored(one); await app.goPage(1); await settled(); await app.ui.togglePanel('files'); await until(() => $(`.files-panel .doc[data-doc="${second}"]`)); const r = await rowsOf($(`.files-panel .doc[data-doc="${second}"]`)); ok(r.names.includes('Open on the other side'), `a drawing in Files: ${r.names}`);
  await r.pick('Open on the other side'); await until(() => app.split.on && app.doc.id === second); await settled(); ok(app.split.on && app.split.other.doc.id === one && app.split.other.page === 1, 'that puts it beside the one in view'); if (app.ui.panel === 'files') await app.ui.togglePanel('files'); app.split.end(); await wait(100); await app.openStored(one); await settled();
}
// ---- the headings ----
{
  await app.split.beside({ page: 4 }); await settled(); const head = i => $(`.half-head[data-half="${i}"]`), names = i => [...head(i).querySelectorAll('button')].map(b => b.getAttribute('aria-label')), ink = e => getComputedStyle(e).backgroundColor;
  ok(said(head(0)).replace(/\s+/g, ' ') === 'E201Lighting plan ground floor2 of 6' && said(head(1)).replace(/\s+/g, ' ') === 'E501Lighting schedule5 of 6', `number, name and which of how many: ${said(head(0))} | ${said(head(1))}`);
  ok(names(0).slice(1).join() === 'Move together,Swap sides,Close this side' && names(1).slice(1).join() === 'Close this side', `the first has ${names(0).slice(1)}, the second ${names(1).slice(1)}`); ok(ink(head(1)) !== ink(head(0)), 'the one in hand is tinted');
  const low = $$('.half-head button').map(b => box(b)).filter(b => Math.min(b.width, b.height) < (app.look.pc ? 24 : 44)); ok(!low.length, `each of them is large enough to hit (${low.map(b => [b.width, b.height])})`);
  await press(head(0).querySelector('.half-name')); await wait(200); ok(app.split.act === 0 && app.ui.panel === 'sheets', 'the name in a heading takes that half and opens the list of sheets'); await shot(`ways-choose-${app.look.name}`); if (app.ui.panel === 'sheets') await app.ui.togglePanel('sheets');
  const link = () => head(0).querySelector('.half-link'), r = await rowsOf(link()); ok(r.names.join() === 'Move together: same place on both sheets,Move together: keep them as they are now', `the link offers ${r.names.join(' | ')}`); { const high = $$('#menu .menu-title').map(e => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].map(x => Math.round(x.top))).size; }); ok(high.every(n => n === 1), `each on one line (${high})`); } await r.pick('Move together: keep them as they are now'); ok(app.split.together === 'stand' && link().getAttribute('aria-pressed') === 'true', 'as they stand now'); await press(link()); ok(!app.split.together && link().getAttribute('aria-pressed') === 'false', 'and pressed it is off');
}
// ---- the bar between ----
{
  const bar = $('#split-bar'), part = () => { const a = box($('.half-head[data-half="0"]')), s = box($('#other')), t = box(app.el.stage), all = app.look.tall ? s.height + t.height : s.width + t.width; return (app.look.tall ? (app.split.act ? s.height : t.height) : a.width) / all; }; bar.focus();
  ok(document.activeElement === bar && bar.getAttribute('aria-valuenow') === '50', `it can be reached by key and says how it stands (${bar.getAttribute('aria-label')}, ${bar.getAttribute('aria-valuenow')})`); for (let i = 0; i < 3; i++) await hand.key('ArrowRight'); ok(Math.abs(part() - 0.56) < 0.02, `an arrow key moves it (${part().toFixed(3)})`);
  for (let i = 0; i < 40; i++) bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); ok(Math.abs(part() - 0.8) < 0.02, `never more than 80 % (${part().toFixed(3)})`); for (let i = 0; i < 60; i++) bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); ok(Math.abs(part() - 0.2) < 0.02, `and never less than 20 % (${part().toFixed(3)})`); await shot(`ways-narrow-${app.look.name}`);
  bar.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); ok(Math.abs(part() - 0.5) < 0.01, 'a double click makes them alike'); bar.blur();
}
// ---- two names in little room: what is there is whole or says so, and nothing lies over another ----
{
  await app.split.beside({ id: second }); await settled();
  const bar = $('#split-bar'), key = (k, n) => { for (let i = 0; i < n; i++) bar.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }, bad = [];
  let least = 9e9;
  key('ArrowLeft', 40);
  for (let i = 0; i <= 30; i++) {
    for (const h of $$('.half-head')) {
      const k = box(h), l = box(h.querySelector('.half-name')), b = [...h.querySelectorAll('.tb')].map(box).filter(x => x.width);
      const items = [...h.querySelectorAll('.half-name .tab-dot, .half-own, .half-common, .half-name .num, .half-title, .half-name .q')].map(e => ({ e, r: box(e) })).filter(({ r }) => r.width > 0 && r.top < k.bottom - 4);
      least = Math.min(least, k.width);
      items.forEach(({ e, r }, j) => {
        const next = items[j + 1], cut = e.scrollWidth > e.clientWidth + 1;
        const over = r.right > l.right + 1 || (next && r.right > next.r.left + 1) || b.some(x => x.left < r.right - 1);
        if (over || (cut && r.width < 24) || (cut && e.matches('.half-own:not(.all), .num, .q'))) bad.push(`${Math.round(k.width)} px: ${e.className} ${Math.round(r.width)}`);
      });
      if (!items.some(({ e }) => e.matches('.half-own, .num'))) bad.push(`${Math.round(k.width)} px: neither file nor number`);
    }
    key('ArrowRight', 1);
  }
  ok(!bad.length, `headings down to ${Math.round(least)} px (${bad.slice(0, 4).join(' | ')})`);
  key('Enter', 1); app.split.end(); await app.openStored(one); await app.goPage(1); await settled(); await app.split.beside({ page: 4 }); await settled(); app.split.take(0);
}
// ---- the size of the app ----
{
  const root = $('#app'), was = root.style.cssText, page = app.doc.pageIndex, other = app.split.other.page; root.style.width = '420px'; await until(() => app.look.phone); await wait(200);
  ok(app.look.phone && !app.split.on && app.doc.pageIndex === page && !$('#sheets') && !seen($('#btn-split')), 'as narrow as a phone there is one sheet, the one in hand'); root.style.cssText = was; await until(() => app.split.on); await settled(); ok(app.split.on && app.doc.pageIndex === page && app.split.other.page === other && app.split.act === 0, 'wide again both are there, as they were');
  const tall = app.look.tall, w = root.offsetWidth, h = root.offsetHeight; if (!tall) root.style.width = `${h - 40}px`; else root.style.height = `${w - 40}px`; await until(() => app.look.tall !== tall); await settled(); const a = box($('.half-head[data-half="0"]')), b = box($('.half-head[data-half="1"]'));
  ok(!app.look.phone && app.split.on && (app.look.tall ? b.top > a.bottom && Math.abs(a.left - b.left) < 2 : b.left > a.right && Math.abs(a.top - b.top) < 2), `turned they are ${app.look.tall ? 'one above the other' : 'side by side'}`);
  { const btn = $('#btn-split'), line = app.ui.moreEntries().find(e => e.icon === 'split').title, name = app.look.tall ? 'Two sheets' : 'Two sheets side by side'; app.keys.help(); const key = [...document.querySelectorAll('.keys td')].map(said).filter(t => /^Two sheets/.test(t)); app.ui.closeSheet(); ok(btn.getAttribute('aria-label') === name && btn.title === `${name}   Ctrl+2` && line === name && key.join() === name, `and are called so everywhere: ${[btn.getAttribute('aria-label'), btn.title, line, key].join(' | ')}`); } await shot(`ways-turned-${app.look.name}`); root.style.cssText = was; await until(() => app.look.tall === tall); await until(() => app.split.on); await settled();
}
// ---- whose finger draws ----
{
  const at = (e, x, y) => { const r = box(e); return [r.left + r.width * x, r.top + r.height * y]; }, finger = (type, x, y, id, e = document.elementFromPoint(x, y)) => T.finger(type, x, y, e, id), glass = () => $('.glass'), n = () => app.markups.length, was = [app.penSeen, app.prefs.fingerDraws]; T.snaps(false);
  app.penSeen = false; app.setTool('line'); { const a = app.split.act, k = n(), [x, y] = at(glass(), 0.4, 0.5); finger('pointerdown', x, y, 31); for (let i = 1; i < 6; i++) finger('pointermove', x + i * 12, y + i * 4, 31, app.el.stage); finger('pointerup', x + 60, y + 20, 31, app.el.stage); await wait(80); ok(app.split.act !== a && n() === k + 1 && app.markups.at(-1).page === app.doc.pageIndex, 'before a Pencil was seen a finger draws in the other half as the mouse does'); }
  app.penSeen = true; app.prefs.fingerDraws = true; { const a = app.split.act, k = n(), [x, y] = at(glass(), 0.4, 0.4); app.setTool('line'); finger('pointerdown', x, y, 32); for (let i = 1; i < 6; i++) finger('pointermove', x + i * 12, y + i * 4, 32, app.el.stage); finger('pointerup', x + 60, y + 20, 32, app.el.stage); await wait(80); ok(app.split.act !== a && n() === k + 1, 'with "Finger draws" as well'); }
  // One on each half: the first one draws, the second one changes nothing.
  { const a = app.split.act, k = n(), [x, y] = at(app.el.stage, 0.3, 0.3), [p, q] = at(glass(), 0.6, 0.6), page = app.doc.pageIndex, view = { ...app.split.other.viewer.view }; app.setTool('line'); finger('pointerdown', x, y, 33); finger('pointermove', x + 30, y + 10, 33, app.el.stage); finger('pointerdown', p, q, 34); finger('pointermove', p + 40, q + 10, 34, glass()); finger('pointermove', x + 60, y + 20, 33, app.el.stage); finger('pointerup', p + 40, q + 10, 34, glass()); finger('pointerup', x + 60, y + 20, 33, app.el.stage); await wait(80);
    ok(app.split.act === a && n() === k + 1 && app.markups.at(-1).page === page && app.split.other.viewer.view.tx === view.tx, 'a finger on each half: only the first one draws, on its own sheet'); }
  [app.penSeen, app.prefs.fingerDraws] = was; app.setTool('select'); app.markups = []; app.changed();
}
// ---- not while something is being made ----
{
  const a = app.split.act; app.ui.busy('Building PDF…'); await hand.key('Ctrl+1'); ok(app.split.act === a && !app.split.take(1 - a), 'while an export is being made the half stays'); app.ui.busy(null); ok(app.split.take(1 - a) && app.split.act === 1 - a, 'after it, it does not');
}
// ---- pins that are drawn faint ----
{
  const faint = () => [$$('#stage .marks g.away, #marks g.away').filter((e, i, l) => l.indexOf(e) === i).length, $$('#other .still .marks g.away').length], pages = [app.doc.pageIndex, app.split.other.page]; app.markups = [pin(1, pages[0]), pin(2, pages[0]), pin(3, pages[1]), pin(4, pages[1])]; app.changed(); await wait(200);
  const late = m => m.id === 'pin1' || m.id === 'pin3'; app.setAway(m => !late(m), 'Overdue: 2 of 4'); await wait(200); const f = faint(); ok(f.join() === '1,1', `the pins that are not asked for are faint on both sides (${f})`); await shot(`ways-faint-${app.look.name}`);
  app.split.take(1 - app.split.act); await wait(150); ok(faint().join() === '1,1' && seen($('#pinchip')), 'also with the other half in hand'); app.setAway(null); await wait(150); ok(faint().join() === '0,0', 'and all of them are back on both');
  app.setAway(m => !late(m), 'Overdue: 2 of 4'); await app.split.beside({ id: second }); await settled(); ok(app.doc.id === second && !seen($('#pinchip')), 'a half with another drawing takes that off'); app.split.take(1 - app.split.act); await wait(200); ok(app.doc.id === one && faint().join() === '0,0' && !seen($('#pinchip')), 'and the first one has all of its pins again');
}
// ---- without anything to go by ----
{
  const made = async (n, w) => { const d = await app.PDFLib.PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([w, 600]).drawLine({ start: { x: 40 + i * 30, y: 40 }, end: { x: 500, y: 500 } }); return new Uint8Array(await d.save()); };
  app.split.end(); await app.openBytes('Sketches.pdf', await made(5, 800)); const a = app.doc.id; await settled();
  await app.split.beside({}); await settled(); ok(app.split.on && app.split.other.page === 0 && app.doc.pageIndex === 1, 'with no sheet looked at before it is the next one that comes beside'); app.split.end(); await app.goPage(0); await settled();
  await app.openBytes('Photos.pdf', await made(6, 640)); await app.goPage(2); await settled(); await app.split.beside({ id: a }); await settled(); app.split.keepTogether('same'); await app.goPage(1); await settled(); await wait(100);
  ok(app.doc.id === a && app.doc.pageIndex === 1 && app.split.other.page === 3, `sheets without a number: the other drawing goes as many on (${app.split.other.page + 1})`); app.split.keepTogether(false); app.split.end(); await app.openStored(one); await app.goPage(1); await settled();
}
// ---- the menu of the PC ----
if (app.look.pc) {
  const rows = async () => { $$('#menus button').find(b => said(b) === 'Edit').click(); await wait(120); const l = $$('#menu [role^="menuitem"]'), r = l.find(x => said(x).startsWith('Copy to the other side')); return { l: l.length, r, off: r && (r.disabled || r.getAttribute('aria-disabled') === 'true') }; }, shut = async () => { await hand.key('Escape'); await wait(80); };
  app.markups = [{ id: 'e1', type: 'rect', page: 1, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 300, y: 300, w: 90, h: 60 } }]; app.changed(); let m = await rows(); ok(m.l > 3 && !m.r, 'with one sheet Edit has nothing about another side'); await shut();
  await app.split.beside({ page: 4 }); await settled(); m = await rows(); ok(m.r && m.off, 'with two there is Copy to the other side, for when something is picked'); await shut(); app.split.take(0); app.select('e1'); m = await rows(); ok(m.r && !m.off, 'and then it can be used'); m.r.click(); await wait(150);
  ok(app.split.act === 1 && app.doc.pageIndex === 4 && app.markups.length === 2 && app.markups[1].page === 4 && app.sel === app.markups[1].id && app.markups[1].rect.x === 300, 'it is there, at the same place, and picked');
}
app.split.end(); ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
return window.__errs;
