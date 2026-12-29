// The table of markups under the drawing (#table) and the bar along the bottom (#status): what stands in the columns, sorting
// and filtering, picking here and on the drawing, everything by keyboard, two thousand markups, the Excel file; the zoom, the
// sheet and the cursor in the bar, and that nothing in either is cut off. Every drawing, name and note in here is invented.
//   node tests/drive.mjs tests/features/table.js [--size 1680x950 | --ipad | --phone] [--dark]
const $ = id => document.getElementById(id), root = document.documentElement;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && app.viewer.shown === app.doc.pageIndex && !app.el.layer.classList.contains('loading')); await T.wait(120); };
const painted = () => new Promise(res => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = res; c.port2.postMessage(0); }));
const phone = root.dataset.look === 'phone', pad = root.dataset.look === 'pad', pc = root.dataset.look === 'pc', dark = root.dataset.theme === 'dark', tag = `table-${root.dataset.look}-${innerWidth}${dark ? '-dark' : ''}`;
/** The browser itself does it: what `hand` has no word for, a click with Ctrl or Shift, the right button, the wheel, a slower processor. */
const send = list => new Promise(res => { const key = Math.random().toString(36).slice(2); window.__shots[key] = res; window.__say(JSON.stringify({ send: list, key })); });
const mid = e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const press = async (e, { ctrl = false, shift = false, right = false, count = 1 } = {}) => {
  // A row that is there but cut off is scrolled to first, as anybody would.
  if (e.closest('.tl-row')) { const g = e.closest('[role="grid"]'), a = g.getBoundingClientRect(), b = e.getBoundingClientRect(); if (b.bottom > a.bottom) { g.scrollTop += b.bottom - a.bottom; await T.wait(40); } }
  const at = { ...mid(e), modifiers: (ctrl ? 2 : 0) | (shift ? 8 : 0), button: right ? 'right' : 'left', buttons: right ? 2 : 1 };
  await send([['Input.dispatchMouseEvent', { type: 'mouseMoved', ...mid(e), button: 'none', buttons: 0 }],
    ...Array.from({ length: count }, (_, i) => [['Input.dispatchMouseEvent', { type: 'mousePressed', clickCount: i + 1, ...at }], ['Input.dispatchMouseEvent', { type: 'mouseReleased', clickCount: i + 1, ...at, buttons: 0 }]]).flat()]);
  await T.wait(60);
};
const typed = async text => { for (const c of text) await hand.key(c); };
const table = $('table'), status = $('status');
const seen = e => !!e && e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0;
const button = (name, within = table) => [...within.querySelectorAll('button')].find(b => seen(b) && [b.textContent.trim(), b.getAttribute('aria-label'), b.title].some(t => t && (t === name || t.startsWith(`${name},`))));
const grid = () => table.querySelector('[role="grid"]');
const rows = () => [...table.querySelectorAll('.tl-row')].filter(seen).sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'));
const cell = (row, col) => row.querySelector(`[data-col="${col}"]`);
const says = (row, col) => cell(row, col).textContent.trim();
const column = col => rows().map(r => says(r, col));
const picked = () => rows().filter(r => r.getAttribute('aria-selected') === 'true').map(r => says(r, 'subject'));
const count = () => table.querySelector('.tl-n').textContent.trim();
const menuRow = name => [...$('menu').querySelectorAll('.menu-row')].find(b => b.querySelector('.menu-title').textContent === name);
const show = async markups => { app.select(null); app.markups = markups; app.undoStack.length = 0; app.changed(); await painted(); await painted(); };
const openTable = async () => { if (!app.table.open) app.table.toggle(); await painted(); await painted(); };
const mpp = 0.0254 / 72 * 100;           // 1:100

await T.fresh('/tests/test-features.pdf', 'Level 1 power.pdf'); await ready();
app.prefs.author = 'Engineer';
app.setScale(mpp, false);

const { madeNow } = await import('/js/shapes.js'), at = (day, hour, minute) => madeNow(new Date(2026, 11, day, hour, minute));
// ---- one of every kind -------------------------------------------------------------------------------------------------
const base = { k: 1, color: '#e11d2a', width: 1.5, opacity: 1, fill: null, fillOpacity: 0.25, textColor: '#e11d2a', fontSize: 14, head: 'closed', border: true, made: at(23, 10, 12) };
const mk = (id, page, o) => ({ id, page, ...base, ...o });
const EVERY = () => [
  mk('cloudplus', 0, { type: 'cloudplus', rect: { x: 300, y: 300, w: 200, h: 90 }, text: 'Row clashes with duct.\nMove 300 mm to grid 1.', box: { align: 'l', ax: 320, ay: 430, w: 220 } }),
  mk('callout', 0, { type: 'callout', tip: { x: 900, y: 500 }, text: 'Exit light: arrow to the left', box: { align: 'l', ax: 1000, ay: 420, w: 220 }, made: at(23, 10, 15), review: { state: 'Accepted', by: 'Reviewer', at: '2026-12-23T00:00:00Z' } }),
  mk('count', 0, { type: 'count', label: 'Downlight', size: 1, color: '#16a34a', pts: [[600, 800], [650, 800], [700, 800], [750, 800]] }),
  mk('dim', 0, { type: 'dim', p1: { x: 200, y: 700 }, p2: { x: 224.4882, y: 700 }, mpp, color: '#1d4ed8' }),
  mk('path', 0, { type: 'path', pts: [[200, 900], [300, 900], [300, 1000]], mpp, color: '#1d4ed8' }),
  mk('area', 0, { type: 'area', pts: [[500, 900], [600, 900], [600, 1000], [500, 1000]], mpp, color: '#1d4ed8' }),
  mk('sketch', 0, { type: 'sketch', shape: 'rect', mm: { w: 600, h: 1200 }, mpp, rot: 0, rect: { x: 800, y: 900, w: 17, h: 34 } }),
  mk('line', 1, { type: 'arrow', head: 'none', p1: { x: 100, y: 100 }, p2: { x: 200, y: 100 } }),
  mk('arrow', 1, { type: 'arrow', p1: { x: 100, y: 150 }, p2: { x: 200, y: 150 } }),
  mk('hl', 1, { type: 'hl', pts: [[100, 200], [200, 200]], width: 14, color: '#facc15', review: { state: 'Completed', by: '', at: '' }, by: 'Reviewer' }),
  mk('pen', 1, { type: 'pen', pts: [[100, 300], [200, 310]] }),
  mk('text', 1, { type: 'text', text: 'Bench height', box: { align: 'l', ax: 300, ay: 300, w: 120 } }),
  mk('rect', 1, { type: 'rect', rect: { x: 500, y: 300, w: 60, h: 40 }, subj: 'Panel' }),
  mk('ellipse', 1, { type: 'ellipse', rect: { x: 600, y: 300, w: 60, h: 40 } }),
  mk('polyline', 1, { type: 'polyline', pts: [[100, 400], [200, 420], [240, 400]] }),
  mk('polygon', 1, { type: 'polygon', pts: [[300, 400], [400, 420], [340, 460]] }),
  mk('cloud', 1, { type: 'cloud', rect: { x: 500, y: 400, w: 90, h: 60 } }),
  mk('pin', 2, { type: 'pin', n: 1, size: 1, p: { x: 500, y: 500 }, note: 'Existing outlet behind joinery', photos: ['p1', 'p2'], made: at(22, 13, 40) }),
  mk('fixed', 2, { type: 'pin', n: 12, size: 1, p: { x: 700, y: 500 }, note: '', photos: [], status: 'fixed', made: undefined }),
];

if (phone) {
  await show(EVERY().filter(m => m.type !== 'pin'));
  ok(!seen(status) && !seen(table), 'on the phone there is neither bar nor table');
  $('btn-list').click(); await until(() => app.ui.boxOpen());
  ok(app.ui.boxOpen() && $('sheet').querySelector('h2').textContent === 'Markups' && !app.table.open, 'the button brings up the sheet of markups, as before'); await shot(tag);
  app.ui.closeSheet(); app.table.toggle(); await until(() => app.ui.boxOpen());
  ok(app.ui.boxOpen() && !app.table.open && !seen(table), 'and so does whoever asks for the table'); app.ui.closeSheet();
  ok(/^Markups$/.test($('btn-list').innerText.trim()) || !$('btn-list').innerText.trim(), 'the button has no figure in the heading');
  app.prefs.table = { ...(app.prefs.table || {}), open: true }; app.emit('look'); ok(!seen(table), 'a table left open on a wider screen does not come up here'); app.prefs.table.open = false;
  return;
}

// ---- opening and closing --------------------------------------------------------------------------------------------------
ok(!app.table.open && !seen(table), 'closed at first');
{ let told = 0; app.on('table', () => told++);
  await show(EVERY()); const before = app.el.stage.getBoundingClientRect().height;
  if (pad) await hand.tap($('btn-list')); else await hand.click($('btn-list')); await painted(); await painted();
  ok(app.table.open && seen(table) && told === 1 && $('btn-list').getAttribute('aria-pressed') === 'true', 'the button in the bar opens it, and is lit');
  const r = table.getBoundingClientRect(), stage = app.el.stage.getBoundingClientRect();
  ok(Math.abs(stage.bottom - r.top) < 1 && Math.abs(r.bottom - (root.hasAttribute('data-tall') ? $('rail') : status).getBoundingClientRect().top) < 1 && Math.abs(before - stage.height - r.height) < 1.5, 'between the drawing and the bar; the drawing gives the room');
  ok(pc ? Math.abs(r.height - 243) < 1 : rows().filter(x => { const b = x.getBoundingClientRect(); return b.bottom <= r.bottom + 1; }).length >= 4, pc ? `243 high at first (${r.height})` : 'four rows at first');
  ok(JSON.parse(localStorage.getItem('redline.prefs')).table.open === true, 'that it is open is kept');
  app.table.toggle(); ok(!app.table.open && !seen(table) && $('btn-list').getAttribute('aria-pressed') === 'false' && told === 2, 'and closes it again');
  app.table.toggle(); await painted(); }

// ---- what the columns say -------------------------------------------------------------------------------------------------
const full = async () => { app.prefs.table.height = 700; app.emit('look'); await painted(); await painted(); };
const usual = async () => { app.prefs.table.height = null; app.emit('look'); await painted(); await painted(); };
await full();
{ const by = Object.fromEntries(app.report.gather().all.map((m, i) => [m.id, i])), at = id => rows().find(r => Number(r.getAttribute('aria-rowindex')) === by[id] + 2);
  const heads = [...table.querySelectorAll('[role="columnheader"]')].map(x => x.textContent.trim());
  ok(heads.join() === (!pc ? 'Subject,Sheet,Comments,Measured,Status' : table.clientWidth < 1100 ? 'Subject,Sheet,Comments,Measured,Author,Date,Status,Colour' : 'Subject,Sheet,Comments,Replies,Measured,Author,Date,Status,Colour'), `the columns of this look, an empty Replies only on the PC and only where there is room for it, no Trade and no Due without a pin that has one, Layer not while no markup has one (${heads})`);
  ok(count() === '19' && rows().length >= 10, `how many there are stands beside the name (${count()})`);
  const is = (id, want) => { const r = at(id); if (!r) return ok(false, `${id} has a row in view`); const got = Object.fromEntries(Object.keys(want).filter(c => cell(r, c)).map(c => [c, says(r, c)])); return ok(Object.keys(got).every(c => got[c] === want[c]), `${id}: ${JSON.stringify(got)}`); };
  is('cloudplus', { subject: 'Cloud+', sheet: 'E101', comments: 'Row clashes with duct. Move 300 mm to grid 1.', measured: '', author: 'Engineer', date: '23 Dec 2026, 10:12 AM', status: '', layer: '' });
  is('callout', { subject: 'Callout', comments: 'Exit light: arrow to the left', date: '23 Dec 2026, 10:15 AM', status: 'Accepted' });
  is('count', { subject: 'Count', comments: 'Downlight', measured: '4' });
  is('dim', { subject: 'Length', comments: '', measured: '864 mm' });
  is('path', { subject: 'Run', measured: app.report.measureRow(app.getMarkup('path'))[1] });
  is('area', { subject: 'Area', measured: app.report.measureRow(app.getMarkup('area'))[1] });
  is('sketch', { subject: 'To scale', comments: '600 × 1200 mm', measured: '0.72 m²' });
  is('line', { subject: 'Line', sheet: app.sheets.short(1) });
  is('hl', { subject: 'Highlight', author: 'Reviewer', status: 'Completed' });
  const grown = async id => { grid().scrollTop = by[id] * 26; await painted(); await painted(); };
  await grown('polygon');
  is('rect', { subject: 'Panel' }); is('text', { subject: 'Text', comments: 'Bench height' });
  for (const id of ['arrow', 'pen', 'ellipse', 'polyline', 'polygon', 'cloud']) if (at(id)) is(id, { subject: app.report.kindOf(app.getMarkup(id)) });
  grid().scrollTop = 1e6; await painted(); await painted();
  is('pin', { subject: 'Pin 1', sheet: app.sheets.short(2), comments: 'Existing outlet behind joinery, 2 photos', date: '22 Dec 2026, 1:40 PM', status: 'Open' });
  is('fixed', { subject: 'Pin 12', comments: '', date: '', status: 'Fixed' });
  ok(!!at('fixed').querySelector('[data-col="status"] svg') && !!at('fixed').querySelector('[data-col="subject"] svg'), 'a status has a sign, a subject the picture of its tool');
  if (pc) { const c = getComputedStyle(at('pin').querySelector('.tl-col')); ok(c.width === '14px' && c.height === '14px' && c.backgroundColor === 'rgb(225, 29, 42)', `the colour as a square of 14 (${c.width}, ${c.backgroundColor})`);
    ok(cell(at('pin'), 'colour').textContent.trim() === 'Red', 'and by name for a reader'); }
  grid().scrollTop = 0; await painted(); await painted(); await usual(); await shot(tag); }

// Nothing out of a markup is ever read as part of the page.
{ const bad = '<img src=x onerror="window.__hit=1"><b>x</b>';
  await show([mk('bad', 0, { type: 'text', text: bad, subj: bad, by: bad, review: { state: bad }, box: { align: 'l', ax: 300, ay: 300, w: 120 } }), mk('badcount', 0, { type: 'count', label: '=1+1', pts: [[10, 10]], color: 'red;background:url(//x)' })]);
  await T.wait(100);
  ok(!table.querySelector('img, b.x, .tl-row b') && !window.__hit && says(rows()[0], 'subject') === bad && says(rows()[0], 'comments') === bad, 'words out of a markup are words, whatever they look like');
  if (pc) { button('Made by anyone').click(); await T.wait(50); ok(!$('menu').querySelector('img') && !!menuRow(bad), 'in the list of names too'); app.menu.close(); } }

// ---- markups out of Revu ------------------------------------------------------------------------------------------------------
{ await T.fresh('/tests/revu-like.pdf'); await ready(); await openTable(); await full(); await until(() => count() !== '0');
  const all = app.report.gather().all; ok(count() === String(all.length) && all.length > 40, `everything of a drawing marked up in Revu is listed (${count()})`);
  ok(column('subject').slice(0, 5).join() === 'Box,Ellipse,Rectangle,Arc,Box', `with the names Revu gave them (${column('subject').slice(0, 5)})`);
  ok(rows().every((r, i) => says(r, 'comments') === app.report.wordsOf(all[i]).replace(/\s+/g, ' ').trim()), 'and their words');
  ok(says(rows()[0], 'status') === 'Accepted' && says(rows()[1], 'status') === 'Closed', 'a status Redline does not give itself is shown as it is');
  if (pc) {
    ok(new Set(column('author')).size === 1 && column('author')[0] === 'Sample Author', 'their author');
    const d = new Date('2026-01-05T09:01:00+11:00'), want = `${d.getDate()} Jan 2026, ${d.getHours() % 12 || 12}:01 ${d.getHours() < 12 ? 'AM' : 'PM'}`; ok(says(rows()[0], 'date') === want, `their date, in the time of this place (${says(rows()[0], 'date')}, ${want})`);
    const i = all.findIndex(m => m.oc); grid().scrollTop = i * 26 - 60; await painted(); await painted(); await until(() => rows().some(r => says(r, 'layer')), 3000);
    const r = rows().find(x => Number(x.getAttribute('aria-rowindex')) === i + 2); ok(r && says(r, 'layer').length > 1 && !/^\d+R/.test(says(r, 'layer')), `the layer Revu put it on, by its name (${r && says(r, 'layer')})`);
  }
  await usual(); await shot(`${tag}-revu`); }

// ---- sorting, filtering ------------------------------------------------------------------------------------------------------------
await T.fresh('/tests/test-features.pdf', 'Level 1 power.pdf'); await ready(); app.setScale(mpp, false); await openTable();
{ await show(EVERY()); await full();
  const head = name => [...table.querySelectorAll('[role="columnheader"]')].find(x => x.textContent.trim() === name), sort = () => [...table.querySelectorAll('[role="columnheader"]')].filter(x => x.getAttribute('aria-sort') !== 'none').map(x => `${x.textContent.trim()} ${x.getAttribute('aria-sort')}`).join();
  ok(sort() === '', 'in the order of the sheets at first'); const start = column('subject').join();
  await press(head('Subject').querySelector('button')); const up = column('subject'); ok(sort() === 'Subject ascending' && up.slice(0, 4).join() === 'Area,Arrow,Callout,Cloud', `a head sorts (${up.slice(0, 5)})`);
  await press(head('Subject').querySelector('button')); const down = column('subject'); ok(sort() === 'Subject descending' && down[0] === 'To scale' && down.indexOf('Pin 12') < down.indexOf('Pin 1'), `and turns round, with 12 after 1 (${down.slice(0, 9)})`);
  await press(head('Subject').querySelector('button')); ok(sort() === '' && column('subject').join() === start, 'a third press: the order of the sheets again');
  await press(head('Measured').querySelector('button')); const m = column('measured'); ok(m.slice(0, 2).join() === `864 mm,${app.report.measureRow(app.getMarkup('path'))[1]}` && m[5] === '', `measured values by their size, lengths, areas, then counts; what has none last (${m.slice(0, 6)})`);
  await press(head('Measured').querySelector('button')); ok(column('measured')[0] === '4' && column('measured')[5] === '', 'last the other way round as well');
  if (pc) { await press(head('Date').querySelector('button')); ok(/^22 Dec/.test(column('date')[0]), `by date, not by its letters (${column('date')[0]})`); await press(head('Date').querySelector('button')); ok(/10:15 AM$/.test(column('date')[0]), 'the latest first'); }
  const back = head(pc ? 'Date' : 'Measured').querySelector('button'); await press(back); ok(sort() === '', 'and back');

  const field = table.querySelector('input[type="search"]'); field.focus(); await typed('duct'); await painted(); await painted();
  ok(rows().length === 1 && count() === '1 of 19', `typing a word leaves the rows with it (${count()})`);
  field.value = ''; await typed('e101 downlight'); await painted(); await painted(); ok(rows().length === 1 && says(rows()[0], 'comments') === 'Downlight', 'several words: rows that have them all, in any column');
  field.value = 'nothing like this'; field.dispatchEvent(new Event('input', { bubbles: true })); await painted(); await painted(); ok(!rows().length && /Nothing matches/.test(table.textContent), 'nothing found is said');
  await shot(`${tag}-none`); await press(button('Show all')); ok(field.value === '' && count() === '19', 'and one press brings all back');

  await press(button('This sheet')); ok(count() === '7 of 19' && button('This sheet').getAttribute('aria-pressed') === 'true', `only this sheet (${count()})`);
  await app.goPage(1); await ready(); ok(count() === '10 of 19', `it goes along to the next sheet (${count()})`); await press(button('All sheets')); await app.goPage(0); await ready();

  app.getMarkup('hl').by = 'Reviewer'; await press(button('Any status')); ok(!!menuRow('Accepted') && !!menuRow('Completed') && !!menuRow('Open') && !!menuRow('Fixed') && !menuRow('Rejected'), 'the list of statuses has those there are');
  await shot(`${tag}-menu`); menuRow('Accepted').click(); await painted(); await painted(); ok(rows().length === 1 && says(rows()[0], 'subject') === 'Callout' && !!button('Accepted'), 'and leaves the rows with it; the button says which');
  await press(button('Accepted')); menuRow('Any status').click(); await painted(); await painted();
  await press(button('Made by anyone')); ok(!!menuRow('Made here') && !!menuRow('From Revu') && !!menuRow('Engineer') && !!menuRow('Reviewer'), 'made by: here, from Revu, or a name');
  menuRow('Reviewer').click(); await painted(); await painted(); ok(rows().length === 1 && says(rows()[0], 'subject') === 'Highlight', 'one name');
  await press(button('Reviewer')); menuRow('Made here').click(); await painted(); await painted(); ok(count() === '19', 'made here'); await press(button('Made here')); menuRow('From Revu').click(); await painted(); await painted(); ok(!rows().length, 'and nothing from Revu here');
  await press(button('Show all')); ok(count() === '19' && !!button('Made by anyone'), 'all again'); }

// ---- answers, trades and days ------------------------------------------------------------------------------------------------------------
{ const { dayOf, addDays, dayText } = await import('/js/days.js'), day = n => addDays(dayOf(), n), heads = () => [...table.querySelectorAll('[role="columnheader"]')].map(x => x.textContent.trim()), of = id => rows().find(r => Number(r.getAttribute('aria-rowindex')) === list().indexOf(id) + 2);
  const head = name => [...table.querySelectorAll('[role="columnheader"]')].find(x => x.textContent.trim() === name);
  let order = []; const list = () => order, note = (by, text, id) => ({ id: id.repeat(16), by, at: '2026-12-24T02:00:00.000Z', text });
  const two = async f => { if (f) await f(); await painted(); await painted(); }, rep = id => cell(of(id), 'replies').querySelector('.tl-rep'), signs = id => { const [wait, , pen] = rep(id).children; return `${seen(wait) ? 'waits' : ''}${seen(pen) ? ' unsent' : ''}`; };
  ok(!heads().includes('Trade') && !heads().includes('Due') && !seen(table.querySelector('.tl-tr')) && rows().map(r => cell(r, 'replies')).filter(Boolean).every(c => !c.textContent.trim() && !seen(c.querySelector('.tl-wait')) && !seen(c.querySelector('.tl-pen'))) && (pc || !heads().includes('Replies')), 'without answers, trades and dates: at most an empty column Replies, and nothing else is new');
  await press(head('Subject'), { right: true }); ok(!!menuRow('Replies') && !menuRow('Trade') && !menuRow('Due'), 'nor are they offered'); app.menu.close();
  const pin = (id, n, o) => mk(id, 0, { type: 'pin', n, size: 1, p: { x: 400 + 40 * n, y: 560 }, note: `Outlet ${n}`, photos: [], ...o });
  await show([mk('asked', 0, { type: 'callout', tip: { x: 900, y: 500 }, text: 'Why so low here?', box: { align: 'l', ax: 1000, ay: 420, w: 220 }, by: 'A. Colleague' }), mk('answered', 0, { type: 'callout', tip: { x: 900, y: 600 }, text: 'Move it to grid 2', box: { align: 'l', ax: 1000, ay: 600, w: 220 }, by: 'A. Colleague', talk: [note('Engineer', 'Moved', 'A')] }),
    mk('again', 0, { type: 'rect', rect: { x: 500, y: 300, w: 60, h: 40 }, talk: [note('Engineer', 'Is this right?', 'B'), note('A. Colleague', 'It is not', 'C')] }), pin('late', 1, { trade: 'Electrical', due: day(-6) }), pin('one', 2, { trade: 'Fire', due: day(-1) }), pin('soon', 3, { trade: 'Electrical', due: day(7) }), pin('done', 4, { trade: 'electrical', due: day(-9), status: 'fixed', statusAt: Date.now() }), pin('bare', 5, {})]);
  order = app.report.gather().all.map(m => m.id); await two(() => app.drafts.set('reply:asked', 'Because of the'));
  ok(heads().join() === (pc ? 'Subject,Sheet,Comments,Replies,Measured,Trade,Due,Author,Date,Status,Colour' : 'Subject,Sheet,Comments,Replies,Measured,Due,Status'), `with a pin that has them there are Trade and Due, in their order (${heads()})`);
  ok(signs('asked') === 'waits unsent' && signs('answered') === '' && says(of('answered'), 'replies') === '1' && signs('again') === 'waits' && says(of('again'), 'replies') === '2' && signs('bare') === '', `how many answers, a sign where it is one's turn, a pencil for words not sent (${['asked', 'answered', 'again'].map(id => `${id}: ${says(of(id), 'replies')} ${signs(id)}`)})`);
  ok(rep('asked').getAttribute('aria-label') === 'Replies, To answer, A reply is not finished' && rep('again').getAttribute('aria-label') === 'Replies, 2, To answer' && rep('again').title === 'To answer', `and in words (${rep('asked').getAttribute('aria-label')})`);
  const due = id => { const c = cell(of(id), 'due'), t = c.querySelector('.tl-t'); return `${c.textContent}${t.classList.contains('tl-late') ? ' !' : ''}`; }, inYear = dayText(day(7), { year: false });
  ok(due('late') === '6 days late !' && due('one') === '1 day late !' && due('soon') === inYear && due('done') === dayText(day(-9), { year: false }) && due('bare') === '', `when it is due, or how late it is; one that is fixed is not late (${['late', 'one', 'soon', 'done'].map(due)})`);
  ok(getComputedStyle(cell(of('late'), 'due').querySelector('.tl-t')).color !== getComputedStyle(cell(of('soon'), 'due').querySelector('.tl-t')).color, 'late is in red'); await shot(`${tag}-trades`);
  // There is one list more in the bar than there was. Where it gets narrow the bar gives way elsewhere, and the three still say what they are.
  if (!phone) { const box = $('app'), was = box.style.width, cut = [], bar = table.querySelector('.tl-bar'); for (const w of pc ? [1680, 1280, 1230, 1180, 1100, 1024, 980, 930, 900, 760] : [1366, 1280, 1230, 1180, 1100, 1024, 820, 744]) { box.style.width = `${w}px`; await painted(); await painted(); await T.wait(40); for (const e of bar.querySelectorAll('.tl-who .tl-t, .tl-st .tl-t, .tl-tr .tl-t')) if (e.scrollWidth > e.clientWidth) cut.push(`${w}: ${e.textContent}`); if (bar.scrollWidth > bar.clientWidth) cut.push(`${w}: the bar is ${bar.scrollWidth} wide`); }
    box.style.width = was; await painted(); await painted(); ok(!cut.length, `the three lists say all of what they are, at every width ${cut}`); }
  // An iPad held upright with a panel open: the status is in sight. What is not measured takes no room from it, nor do the lists lose their words.
  if (pad) { const box = $('app'), was = [box.style.width, box.style.height, app.ui.panel], fine = () => { const g = grid().getBoundingClientRect(), s = head('Status').getBoundingClientRect(), cut = [...table.querySelectorAll('.tl-who .tl-t, .tl-st .tl-t, .tl-tr .tl-t')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent); return `${s.right <= g.right + 0.6 ? '' : `Status goes to ${Math.round(s.right)} of ${Math.round(g.right)} `}${cut}`; };
    box.style.width = '820px'; box.style.height = '1180px'; await T.wait(80); if (app.ui.panel !== 'sheets') await app.ui.togglePanel('sheets'); await T.wait(150); await two(); await T.wait(60);
    ok(table.clientWidth < 500 && !fine() && !heads().includes('Measured') && heads().includes('Due'), `820 x 1180 with a panel: Status is in sight, Measured is not there as nothing is measured (${table.clientWidth}: ${heads()}) ${fine()}`); await shot(`${tag}-trades-panel`);
    const many = app.markups; await two(() => { app.markups = [...many, mk('long', 0, { type: 'dim', p1: { x: 300, y: 700 }, p2: { x: 500, y: 700 }, mpp: 0.01, fontSize: 10 })]; app.changed(); }); ok(heads().includes('Measured'), 'with a length on a sheet it is there'); await two(() => { app.markups = many; app.changed(); });
    if (app.ui.panel !== was[2]) await app.ui.togglePanel(was[2] || 'sheets'); [box.style.width, box.style.height] = was; await T.wait(120); await two(); }
  const names = () => rows().map(r => says(r, 'comments'));
  await press(head('Due').querySelector('button')); ok(names().slice(0, 4).join() === 'Outlet 4,Outlet 1,Outlet 2,Outlet 3', `sorted by the day (${names()})`); await press(head('Due').querySelector('button')); await press(head('Due').querySelector('button'));
  await press(head('Replies').querySelector('button')); ok(names().slice(0, 3).join() === 'Why so low here?,,Move it to grid 2', `sorted by answers: those that wait come first (${names()})`); await press(head('Replies').querySelector('button')); await press(head('Replies').querySelector('button'));
  await press(button('All trades')); const n = t => menuRow(t) && menuRow(t).querySelector('.menu-key').textContent; ok(n('All trades') === '5' && n('Electrical') === '3' && n('Fire') === '1' && n('No trade') === '1' && n('Overdue') === '2' && !menuRow('Painter') && [...$('menu').querySelectorAll('.menu-key')].every(seen), `the button for the trades: each with its number, those there are none of not (${[...$('menu').querySelectorAll('.menu-row')].map(b => b.innerText.replace(/\s+/g, ' ').trim())})`); await shot(`${tag}-trade-menu`);
  await two(() => menuRow('Electrical').click()); ok(count() === '3 of 8' && names().join() === 'Outlet 1,Outlet 3,Outlet 4' && !!button('Electrical') && !app.away(app.getMarkup('one')), `only theirs, in the table alone (${names()})`);
  await press(button('Electrical')); await two(() => menuRow('Overdue').click()); ok(names().join() === 'Outlet 1,Outlet 2', `what is late (${names()})`); await press(button('Overdue')); await two(() => menuRow('No trade').click()); ok(names().join() === 'Outlet 5', `without a trade (${names()})`);
  await press(button('Any status')); ok(!!menuRow('To answer'), 'the list of statuses has "To answer"'); await two(() => menuRow('To answer').click()); ok(count() === '0 of 8' && !!button('Show all'), 'both filters hold'); await press(button('Show all')); ok(count() === '8' && !!button('All trades') && !!button('Any status'), 'Show all takes off all of them');
  await press(button('Any status')); await two(() => menuRow('To answer').click()); ok(names().join() === 'Why so low here?,' && !!button('To answer'), `what waits for an answer (${names()})`); await two(() => { app.getMarkup('asked').talk = [note('Engineer', 'It is not', 'D')]; app.changed(); }); ok(count() === '1 of 8', 'answered: gone from the list'); await press(button('To answer')); await two(() => menuRow('Any status').click());
  // The Replies cell leads to the answers, once there is something it could open.
  { const { open, ready: had } = app.replies; let on = null; app.replies.open = m => { on = m.id; }; app.replies.ready = false; await press(rep('again')); ok(on === null && app.sel === 'again', 'while there is no panel it is a cell like any other'); if (pc) { const i = rows().indexOf(rep('again').closest('.tl-row')); await hand.key('Down'); await painted(); ok(document.activeElement === grid() && app.sel !== 'again' && rows()[i + 1].getAttribute('aria-selected') === 'true', `and the keys go on from its row (${app.sel})`); } app.replies.ready = true; app.select(null); await press(rep('answered')); ok(on === 'answered' && app.sel === 'answered', 'a click opens the answers, at that markup'); app.replies.open = open; app.replies.ready = had; app.select(null); }
  // The last trade is taken off: its filter goes with it.
  await press(button('All trades')); await two(() => menuRow('Fire').click()); await two(() => { for (const m of app.markups) { delete m.trade; delete m.due; } app.changed(); }); ok(count() === '8' && !heads().includes('Trade') && !seen(table.querySelector('.tl-tr')), `no trades any more: neither columns nor filter (${count()})`);
  app.drafts.drop('reply:asked'); await show(EVERY()); }

// ---- totals ------------------------------------------------------------------------------------------------------------------------
{ const sum = () => [...table.querySelectorAll('.tl-sum')].filter(seen).map(e => e.textContent.trim()).join(); const long = app.report.measureRow(app.getMarkup('path'))[1], both = ((24.4882 + 200) * mpp).toFixed(2);
  ok(sum().includes(`Length ${both} m`) && /Area [\d.]+ m²/.test(sum()) && /Downlight 4/.test(sum()) && !/scale/.test(sum()), `what is listed is added up (${sum()}; the run alone ${long})`);
  app.selectMany(['dim', 'count']); await painted(); await painted(); ok(/2 picked/.test(sum()) && /864 mm/.test(sum()) && /4/.test(sum()) && !/Area/.test(sum()), `and what is picked, if it is several (${sum()})`); app.select(null); await painted();
  // One without a scale is not in the sum, and that is said; things of two names are never one figure.
  const all = EVERY(); await show([...all, mk('lost', 0, { type: 'dim', p1: { x: 200, y: 740 }, p2: { x: 400, y: 740 }, mpp: null }), mk('power', 0, { type: 'count', label: 'Power outlet', size: 1, pts: [[600, 850], [650, 850], [700, 850]] })]);
  ok(sum().includes(`Length ${both} m, 1 without scale`) && /Downlight 4 +Power outlet 3$/.test(sum()) && !/\b7(?!\.)/.test(sum()), `a length without a scale is not in it, and is said to be missing; each thing counted has its own figure (${sum()})`); await shot(`${tag}-totals`);
  app.selectMany(['lost', 'count']); await painted(); await painted(); ok(/2 picked/.test(sum()) && /Length no scale/.test(sum()) && says(rows().find(r => r.getAttribute('aria-selected') === 'true' && says(r, 'subject') === 'Length'), 'measured') === 'no scale', `nothing with a scale: no figure at all (${sum()})`); app.select(null); await show(EVERY()); }

// ---- picking -----------------------------------------------------------------------------------------------------------------------
{ await usual(); grid().scrollTop = 0; await painted(); await painted(); const row = name => rows().find(r => says(r, 'subject') === name);
  app.setTool('rect'); await press(row('Callout')); ok(app.sel === 'callout' && app.tool === 'select' && picked().join() === 'Callout', 'a click picks the markup, and puts the tool in hand down');
  const v = { ...app.viewer.view }; await press(row('Count')); ok(app.sel === 'count' && app.viewer.view.scale === v.scale && app.viewer.view.tx === v.tx, 'what is in view already does not move');
  app.viewer.zoomAt(5, 0, 0); await T.wait(80); const scale = app.viewer.view.scale; await press(row('Callout')); await T.wait(80);
  const inView = id => { const b = app.shapesOf(app.getMarkup(id)).bbox, w = app.viewer.view, r = app.el.stage.getBoundingClientRect(); return b.x * w.scale + w.tx > -1 && b.y * w.scale + w.ty > -1 && b.x * w.scale + w.tx < r.width && b.y * w.scale + w.ty < r.height; };
  ok(app.viewer.view.scale === scale && inView('callout'), 'what is not comes into view, at the same zoom'); app.viewer.fit(); await T.wait(60);
  if (pc) { await press(row('Count'), { ctrl: true }); ok(picked().join() === 'Callout,Count' && app.picked().length === 2, 'Ctrl adds one'); await press(row('Callout'), { ctrl: true }); ok(picked().join() === 'Count', 'and takes it out');
    await press(row('Area'), { shift: true }); ok(picked().join() === 'Callout,Count,Length,Run,Area' || picked().join() === 'Count,Length,Run,Area', `Shift picks up to there (${picked()})`); }
  await press(row('Callout')); await T.wait(500); await press(row('Callout'), { count: 2 }); await T.wait(120); ok(app.viewer.view.scale > app.viewer.fitScale * 2 && inView('callout'), 'a double click zooms to it'); app.viewer.fit(); await T.wait(80);
  // Another sheet.
  grid().scrollTop = 1e6; await painted(); await painted(); await press(row('Pin 1')); await until(() => app.doc.pageIndex === 2); await ready(); ok(app.doc.pageIndex === 2 && app.sel === 'pin' && picked().join() === 'Pin 1', 'a click goes to the sheet too'); await shot(`${tag}-pin`);
  await app.goPage(0); await ready(); await T.wait(450); await press(row('Pin 12'), { count: 2 }); await until(() => app.doc.pageIndex === 2); await ready(); await T.wait(150); ok(app.sel === 'fixed' && app.viewer.view.scale > app.viewer.fitScale * 2, 'a double click on another sheet as well'); app.viewer.fit(); await T.wait(80);
  // The other way: from the drawing.
  await app.goPage(0); await ready(); ok(!picked().length, 'another sheet: nothing is picked'); app.setTool('select'); grid().scrollTop = 1e6; await painted(); await painted(); T.tap(650, 800); await painted(); await painted();
  ok(app.sel === 'count' && picked().join() === 'Count', `a pick on the drawing marks its row, and scrolls to it (${app.sel}, ${picked()})`);
  app.markups[2].group = app.markups[3].group = 'g'; app.changed(); app.select('dim'); await painted(); ok(picked().join() === 'Count,Length', 'a group is marked as one'); app.select(null); await painted(); ok(!picked().length, 'and let go'); }

// ---- by keyboard -------------------------------------------------------------------------------------------------------------------
{ await show(EVERY()); app.viewer.fit(); grid().scrollTop = 0; await painted();
  app.table.toggle(); document.activeElement.blur(); await hand.key('Alt+L'); await painted(); await painted(); ok(app.table.open && document.activeElement === grid(), 'Alt+L opens it, and the keys are in it');
  const now = () => picked().join(); await hand.key('Home'); await painted(); ok(now() === 'Cloud+', `Home: the first row (${now()})`); await hand.key('Down'); await hand.key('Down'); await painted(); ok(now() === 'Count', `and on (${now()})`); await hand.key('Up'); await painted(); ok(now() === 'Callout', 'Up');
  await hand.key('Shift+Down'); await hand.key('Shift+Down'); await painted(); ok(now() === 'Callout,Count,Length', `Shift picks along (${now()})`); await hand.key('Shift+Up'); await painted(); ok(now() === 'Callout,Count', 'and back');
  await hand.key('Ctrl+Down'); await hand.key('Ctrl+Down'); await painted(); ok(now() === 'Callout,Count', 'Ctrl goes on without picking'); await hand.key('Ctrl+Space'); await painted(); ok(now() === 'Callout,Count,Run', `the space bar adds the row (${now()})`);
  const mark = $(grid().getAttribute('aria-activedescendant')); ok(mark && says(mark, 'subject') === 'Run', 'a reader is told which row it is');
  await hand.key('End'); await painted(); await painted(); await until(() => app.sel === 'fixed'); ok(now() === 'Pin 12' && app.sel === 'fixed', `End: the last (${now()})`); await until(() => app.doc.pageIndex === 2, 3000); await ready(); ok(app.doc.pageIndex === 2 && app.sel === 'fixed', 'after a moment its sheet comes up');
  await hand.key('Home'); await painted(); await painted(); ok(now() === 'Cloud+' && grid().scrollTop === 0, `Home: the first (${now()})`); await until(() => app.doc.pageIndex === 0, 3000); await ready();
  await hand.key('PageDown'); await painted(); await painted(); ok(app.doc.pageIndex === 0 && now() !== 'Cloud+', `PageDown goes on in the table, not in the drawing (${now()})`);
  await hand.key('Home'); await painted(); await hand.key('Down'); await hand.key('Enter'); await ready(); await T.wait(100); ok(app.sel === 'callout' && app.viewer.view.scale > app.viewer.fitScale * 2, 'Enter goes to the markup'); app.viewer.fit(); await T.wait(60);
  await hand.key('Ctrl+A'); await painted(); ok(app.picked().length === 19, 'Ctrl+A picks all that are listed');
  await hand.key('Home'); await hand.key('Down'); await painted(); const before = app.markups.length; await hand.key('Delete'); await painted(); await painted(); ok(app.markups.length === before - 1 && !app.getMarkup('callout') && document.activeElement === grid(), 'Delete deletes it, and the keys stay in the table');
  await hand.key('Down'); await painted(); ok(now() === 'Count', `the next Down goes on from there (${now()})`); app.undo(); await painted(); await painted(); ok(!!app.getMarkup('callout') && count() === '19', 'one step back brings it back');
  await hand.key('Tab'); const head = document.activeElement; ok(head.closest('[role="columnheader"]') && head.textContent.trim() === 'Subject', 'Tab goes on to the heads'); await hand.key('Enter'); await painted(); ok(head.closest('[role="columnheader"]').getAttribute('aria-sort') === 'ascending', 'Enter sorts');
  await hand.key('Right'); ok(document.activeElement.textContent.trim() === 'Sheet', 'and the arrows go from one to the next'); await hand.key('Left'); await hand.key('Enter'); await hand.key('Enter'); await painted();
  const field = table.querySelector('input[type="search"]'); field.focus(); await typed('run'); await painted(); await painted(); await hand.key('Down'); await painted(); ok(document.activeElement === grid() && now() === 'Run', 'Down from the field goes to the first row found'); field.focus(); await hand.key('Esc'); await painted(); await painted(); ok(field.value === '' && count() === '19', 'Esc empties the field');
  // The status of a row without a mouse.
  grid().focus(); await hand.key('Home'); await hand.key('Alt+Down'); await T.wait(60); ok(!!menuRow('Accepted'), 'Alt+Down: the list of statuses'); await hand.key('Down'); await hand.key('Down'); await hand.key('Enter'); await painted(); await painted(); ok(app.getMarkup('cloudplus').review && says(rows()[0], 'status') === app.getMarkup('cloudplus').review.state && document.activeElement === grid(), `and it is set (${says(rows()[0], 'status')})`); app.undo();
  await hand.key('Esc'); await hand.key('Esc'); await T.wait(30); ok(app.table.open && !table.contains(document.activeElement), 'Esc lets go of what is picked, then of the table'); app.setTool('select');
  await hand.key('Alt+L'); ok(!app.table.open, 'Alt+L closes it'); app.table.toggle(); await painted(); }

// ---- status, right-click, delete with the mouse ----------------------------------------------------------------------------------------
{ await show(EVERY()); grid().scrollTop = 0; await painted(); await painted(); const row = name => rows().find(r => says(r, 'subject') === name), st = name => cell(row(name), 'status').querySelector('button');
  if (pad) await hand.tap(st('Callout')); else await press(st('Callout')); await T.wait(60); ok(!!menuRow('Rejected') && menuRow('Accepted').getAttribute('aria-checked') === 'true', 'pressing the status of a row lists what it can be, with what it is ticked'); await shot(`${tag}-status`);
  menuRow('Rejected').click(); await painted(); await painted(); ok(app.getMarkup('callout').review.state === 'Rejected' && says(row('Callout'), 'status') === 'Rejected' && app.undoStack.length === 1, 'and changes it, in one step'); app.undo(); await painted();
  grid().scrollTop = 1e6; await painted(); await painted(); await press(st('Pin 1')); ok(!!menuRow('Fixed') && !menuRow('Accepted'), 'a pin has its own'); menuRow('Fixed').click(); await painted(); await painted(); ok(app.getMarkup('pin').status === 'fixed' && says(row('Pin 1'), 'status') === 'Fixed', 'Fixed, there and in the row'); app.undo(); await painted(); await painted();
  grid().scrollTop = 0; await painted(); await painted(); app.selectMany(['callout', 'count']); await painted(); await press(st('Count')); menuRow('Completed').click(); await painted(); ok(['callout', 'count'].every(id => app.getMarkup(id).review.state === 'Completed') && app.undoStack.length === 1, 'several picked: all of them get it, in one step'); app.undo(); app.select(null); await painted();
  await press(row('Length'), { right: true }); await T.wait(60); ok(app.sel === 'dim' && !$('menu').hidden && $('menu').querySelectorAll('.menu-row').length === app.menu.markupRows().filter(r => r && r !== '-').length, 'a right-click picks the row and has the list of a markup'); await shot(`${tag}-right`); app.menu.close();
  app.selectMany(['dim', 'path']); await painted(); await press(row('Run'), { right: true }); await T.wait(60); ok(app.picked().length === 2 && !$('menu').hidden, 'on one of several it leaves them picked'); app.menu.close(); app.select(null);
  if (pad) { const r = mid(row('Count')); await send([['Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [r] }]]); await T.wait(700); await send([['Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }]]); await T.wait(60); ok(app.sel === 'count' && !$('menu').hidden, 'holding a finger on a row does the same'); app.menu.close(); app.select(null); }
  if (!pc) { // A finger that rests on a row does the same (above); one that moves goes through the rows.
    const finger = (type, e, dy = 0) => ['Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: e.x, y: e.y + dy }] }];
    grid().scrollTop = 0; await T.wait(80); const on = mid(row('Callout'));
    await send([finger('touchStart', on)]); for (let i = 1; i <= 8; i++) await send([finger('touchMove', on, -12 * i)]); await send([finger('touchEnd', on)]); await T.wait(400); ok(grid().scrollTop > 40 && !app.sel && $('menu').hidden, `and one that moves scrolls (${Math.round(grid().scrollTop)})`); grid().scrollTop = 0; await T.wait(80); }
  if (pc) { await press(table.querySelector('[role="columnheader"]'), { right: true }); await T.wait(60); ok(!!menuRow('Colour') && menuRow('Colour').getAttribute('aria-checked') === 'true' && menuRow('Layer').getAttribute('aria-checked') === 'false', 'on a head: which columns there are'); menuRow('Colour').click(); await painted(); await painted(); ok(!table.querySelector('[data-col="colour"]') && JSON.parse(localStorage.getItem('redline.prefs')).table.cols.colour === false, 'one taken out, and that is kept');
    await press(table.querySelector('[role="columnheader"]'), { right: true }); await T.wait(60); menuRow('Colour').click(); await painted(); await painted(); ok(!!table.querySelector('[data-col="colour"]'), 'and put back');
    const layer = () => !!table.querySelector('.tl-h[data-col="layer"]'), flip = async () => { await press(table.querySelector('[role="columnheader"]'), { right: true }); await T.wait(60); menuRow('Layer').click(); await painted(); await painted(); };
    await flip(); ok(layer(), 'Layer comes when it is asked for, with nothing in it as well'); await flip(); ok(!layer(), 'and goes again'); delete app.prefs.table.cols.layer; app.savePrefs();
    app.getMarkup('rect').oc = '12R'; app.changed(); await painted(); await painted(); ok(layer(), 'by itself it comes with the first markup that has one'); delete app.getMarkup('rect').oc; app.changed(); await painted(); await painted(); ok(!layer(), 'and goes with the last'); } }

// ---- dates of new markups ----------------------------------------------------------------------------------------------------------------
{ await show([]); ok(/No markups/.test(table.textContent) && count() === '0', 'without markups it says so'); app.setTool('rect'); T.drag(300, 300, 420, 380); await painted(); await painted(); const m = app.markups[0]; ok(m && /^D:\d{14}/.test(m.made) && rows().length === 1, `a new markup is there at once, with its time (${m && m.made})`);
  if (pc) { const d = new Date(), month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]; ok(says(rows()[0], 'date').startsWith(`${d.getDate()} ${month} ${d.getFullYear()}, `), `in the row (${says(rows()[0], 'date')})`); }
  app.setTool('select'); app.select(m.id); app.duplicateSelected(); await painted(); await painted(); ok(app.markups.length === 2 && /^D:/.test(app.markups[1].made), 'a copy too'); }

// ---- two thousand ------------------------------------------------------------------------------------------------------------------------
{ const many = Array.from({ length: 2000 }, (_, i) => mk(`n${i}`, i % 3, i % 4 ? { type: 'rect', rect: { x: 60 + (i % 90) * 22, y: 60 + Math.floor(i / 90) * 50, w: 16, h: 12 }, says: `Item ${i}` } : { type: 'dim', p1: { x: 60 + (i % 90) * 22, y: 1200 }, p2: { x: 90 + (i % 90) * 22, y: 1200 + i / 20 }, mpp }));
  app.table.toggle(); await show(many); await T.wait(300);
  const timed = async () => { const t = performance.now(); app.table.toggle(); const own = performance.now() - t; await painted(); const all = performance.now() - t; await T.wait(150); app.table.toggle(); await T.wait(150); return [own, all]; };
  // The fastest of five: the others say what else this computer was doing.
  const best = list => list.sort((a, b) => a[1] - b[1])[0], runs = []; for (let i = 0; i < 5; i++) runs.push(await timed()); const [own, all] = best(runs);
  ok(all < 100, `2,000 markups open in ${Math.round(all)} ms, ${Math.round(own)} of them its own`);
  await send([['Emulation.setCPUThrottlingRate', { rate: 4 }]]); const slow = []; for (let i = 0; i < 5; i++) slow.push(await timed()); const s = best(slow); log(`with the processor 4 times slower: ${Math.round(s[1])} ms, ${Math.round(s[0])} of them its own`); ok(s[0] < 100, 'its own part stays under 100 ms there too');
  app.table.toggle(); await painted(); await painted(); const built = table.querySelectorAll('.tl-row').length; ok(count() === '2000' && built < 60, `only the rows in view are built (${built})`);
  // How long a picture takes hangs on what else this computer does; what the rows cost does not so much. That is what is tested, and again the quickest of five.
  const g = grid(), up = (a, b) => a - b, goes = []; for (let n = 0; n < 5; n++) { const gaps = [], cost = []; let last = performance.now(); for (let i = 1; i <= 60; i++) { const t0 = performance.now(); g.scrollTop = i * 137; g.dispatchEvent(new Event('scroll')); cost.push(performance.now() - t0); await new Promise(requestAnimationFrame); const t = performance.now(); gaps.push(t - last); last = t; } goes.push({ gaps: gaps.sort(up), cost: cost.sort(up) }); }
  const { gaps, cost } = goes.sort((a, b) => a.cost[30] - b.cost[30])[0], r = g.getBoundingClientRect(), empty = () => { const e = document.elementFromPoint(r.left + 40, r.bottom - 12); return !(e && e.closest('.tl-row')); };
  ok(cost[30] < 8 && !empty(), `slowed 4 times the rows take ${cost[30].toFixed(1)} ms of a picture while it scrolls, nine of ten under ${cost[54].toFixed(1)}; a picture every ${Math.round(gaps[30])} ms, nine of ten under ${Math.round(gaps[54])}`); await send([['Emulation.setCPUThrottlingRate', { rate: 1 }]]);
  g.scrollTop = 1e7; await painted(); await painted(); ok(rows().at(-1).getAttribute('aria-rowindex') === '2001', 'down to the last'); ok(table.querySelectorAll('.tl-row').length < 60, 'still only those in view');
  const t0 = performance.now(); await press([...table.querySelectorAll('[role="columnheader"] button')].find(b => b.textContent.trim() === 'Comments')); await painted(); log(`sorting 2,000: ${Math.round(performance.now() - t0 - 60)} ms`);
  g.scrollTop = 0; await painted(); await painted(); ok(column('comments').slice(0, 3).join() === 'Item 1,Item 2,Item 3', `numbers in words count as numbers (${column('comments').slice(0, 3)})`); app.select('n1500'); await painted(); await painted(); ok(picked().length === 1, 'a pick far down is scrolled to'); await shot(`${tag}-many`);
  for (let i = 0; i < 2; i++) await press([...table.querySelectorAll('[role="columnheader"] button')].find(b => b.textContent.trim() === 'Comments')); app.select(null); }

// ---- its height, and the drawing beside it -------------------------------------------------------------------------------------------------
{ await show(EVERY()); app.viewer.fit(); app.viewer.zoomAt(5, 300, 200); await T.wait(150); const at = () => { const [x, y] = T.c(400, 400); return [x, y]; }, start = at(), high = () => table.getBoundingClientRect().height;
  const bar = table.querySelector('.tl-bar').getBoundingClientRect(), edge = table.querySelector('[role="separator"]').getBoundingClientRect(), was = high();
  if (pc) await hand.drag(edge.left + 200, edge.top + edge.height / 2, edge.left + 200, edge.top + edge.height / 2 - 100); else await send([['Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bar.left + 30, y: bar.top + 20 }] }], ...[20, 60, 100].map(d => ['Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bar.left + 30, y: bar.top + 20 - d }] }]), ['Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }]]);
  await painted(); await painted(); ok(Math.abs(high() - was - 100) <= 2, `dragging its edge makes it higher (${was} to ${high()})`); const moved = at(); ok(Math.hypot(moved[0] - start[0], moved[1] - start[1]) < 0.01, `the drawing does not move (${moved.map((v, i) => (v - start[i]).toFixed(2))})`);
  ok(Math.abs(JSON.parse(localStorage.getItem('redline.prefs')).table.height - high()) < 1, 'the height is kept');
  app.table.toggle(); await painted(); const closed = at(); app.table.toggle(); await painted(); const open = at(); ok([closed, open].every(p => Math.hypot(p[0] - start[0], p[1] - start[1]) < 0.01), 'nor when it closes and opens');
  const sep = table.querySelector('[role="separator"]'), h0 = high(); sep.focus(); await hand.key('Down'); await painted(); ok(high() < h0 && sep.getAttribute('aria-valuenow') === String(Math.round(high())), 'with the arrow keys as well');
  if (pc) await hand.drag(edge.left + 200, sep.getBoundingClientRect().top + 3, edge.left + 200, 10); else { sep.focus(); for (let i = 0; i < 40; i++) await hand.key('Up'); } await painted(); ok(app.el.stage.getBoundingClientRect().height >= 150, `it cannot push the drawing out (${app.el.stage.getBoundingClientRect().height} left)`);
  sep.focus(); for (let i = 0; i < 40; i++) await hand.key('Down'); await painted(); ok(rows().length >= 2 && high() > 80, `nor vanish (${high()})`);
  app.prefs.table.height = null; app.emit('look'); await painted(); app.viewer.fit(); }

// Started again with it open and higher: it is there as it was. In a frame, with the drawing of this one.
{ app.prefs.table = { ...app.prefs.table, open: true, height: 300 }; app.savePrefs(); await app.saveNow(); const f = document.createElement('iframe'); f.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; f.src = '/'; document.body.append(f);
  await until(() => f.contentWindow.redline && f.contentWindow.redline.doc && f.contentWindow.redline.doc.pageInfo, 15000); await T.wait(300); const t = f.contentDocument.getElementById('table');
  ok(f.contentWindow.redline.table.open && Math.round(t.getBoundingClientRect().height) === 300 && t.querySelectorAll('.tl-row').length > 3, `the next start has it open, ${Math.round(t.getBoundingClientRect().height)} high`); f.remove(); app.prefs.table.height = null; app.savePrefs(); app.emit('look'); await painted(); }

// ---- Excel ---------------------------------------------------------------------------------------------------------------------------------
{ const nasty = EVERY(); nasty.push(mk('formula', 1, { type: 'text', text: '=HYPERLINK("http://x","y")', subj: '+1', by: '@SUM(1)', box: { align: 'l', ax: 300, ay: 600, w: 120 } })); for (const m of nasty) if (m.type === 'pin') m.photos = []; await show(nasty);
  const deliver = app.ui.deliver, got = []; app.ui.deliver = (bytes, name) => got.push({ bytes, name });
  const words = b => new TextDecoder().decode(b), sheetXml = () => { const s = words(got.at(-1).bytes), i = s.indexOf('sheet5.xml<?xml'); return s.slice(i, s.indexOf('</worksheet>', i)); };
  const cells = xml => [...xml.matchAll(/<row [^>]*>([^]*?)<\/row>/g)].map(r => Object.fromEntries([...r[1].matchAll(/<c r="([A-Z]+)\d+"[^>]*>(?:<v>([^<]*)<\/v>|<is><t[^>]*>([^<]*)<\/t><\/is>)<\/c>/g)].map(c => [c[1], c[2] !== undefined ? Number(c[2]) : c[3]])));
  await press(button('Excel')); await until(() => got.length, 8000); const xml = sheetXml(), all = cells(xml), titles = Object.values(all[0]);
  ok(['Page', 'Markup', 'Words', 'Author', 'Status', 'Measured', 'Unit', 'Date', 'Colour', 'Layer'].every(t => titles.includes(t)) && all.length === 21, `Excel has every markup with the columns of the table (${titles}; ${all.length - 1} rows)`);
  const col = t => Object.keys(all[0]).find(k => all[0][k] === t), dim = all.find(r => r[col('Markup')] === 'Length'), cnt = all.find(r => r[col('Markup')] === 'Count'); ok(dim[col('Measured')] === 0.864 && dim[col('Unit')] === 'm' && dim[col('Date')] === '2026-12-23 10:12' && dim[col('Colour')] === 'Blue' && cnt[col('Measured')] === 4, `a length is a number, in metres (${JSON.stringify(dim)})`);
  const whole = words(got.at(-1).bytes); ok(!/<f[ >]/.test(whole), 'there is no formula in it'); const row = xml.slice(0, xml.indexOf('=HYPERLINK')).lastIndexOf('<c '), c = xml.slice(row, xml.indexOf('>', row) + 1); ok(/t="inlineStr"/.test(c) && / s="2"/.test(c) && /quotePrefix="1"/.test(whole), `words that look like one are words, and stay so when the cell is edited (${c})`);
  const field = table.querySelector('input[type="search"]'); field.value = 'downlight'; field.dispatchEvent(new Event('input', { bubbles: true })); await painted(); await painted(); await press(button('Excel')); await T.wait(60); ok(!!menuRow('The 1 listed') && !!menuRow('All 20 markups'), 'with a filter on it asks which'); menuRow('The 1 listed').click(); await until(() => got.length === 2); ok(cells(sheetXml()).length === 2, 'and has only those'); field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true })); await painted(); await painted();
  app.ui.deliver = deliver; app.ui.closeSheet(); await press(button('Site report')); await T.wait(60); ok(!!menuRow('Word') && !!menuRow('PDF') && !!menuRow('Report details'), 'the site report in Word or as a PDF, and what goes at its top'); app.menu.close();
  const add = app.legend.add; let legend = 0; app.legend.add = () => { legend++; }; await press(button('Add legend')); ok(legend === 1, 'Add legend adds one'); app.legend.add = add; }

// ==== the bar at the bottom ==================================================================================================================
const val = q => { const e = status.querySelector(q); return e && seen(e) ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
{ await show(EVERY()); await app.goPage(0); await ready(); app.viewer.fit(); await T.wait(60);
  if (root.hasAttribute('data-tall')) ok(!val('.st-zoom') && seen($('btn-fit')), 'upright there is no figure, only the button that shows all of it'); else ok(val('.st-zoom') === `${Math.round(app.viewer.view.scale * 75)}%`, `the zoom, 100% being the true size (${val('.st-zoom')})`);
  if (pc) { const z = app.viewer.view.scale; await hand.click(status.querySelector('.st-in')); ok(app.viewer.view.scale > z, 'plus'); await hand.click(status.querySelector('.st-out')); ok(Math.abs(app.viewer.view.scale - z) < 1e-9, 'minus');
    await hand.click(status.querySelector('.st-zoom')); await T.wait(80); const field = $('pop').querySelector('input'); ok(!$('pop').hidden && document.activeElement === field && field.selectionEnd > field.selectionStart, 'the figure: a list, and a field ready to type in'); await shot(`${tag}-zoom`);
    await typed('150'); await hand.key('Enter'); await T.wait(60); ok(val('.st-zoom') === '150%' && $('pop').hidden, `150 typed (${val('.st-zoom')})`);
    const mid0 = app.viewer.toPage(innerWidth / 2, 300); await hand.click(status.querySelector('.st-zoom')); await T.wait(60); const four = [...$('pop').querySelectorAll('button')].find(b => b.textContent.trim() === '400%'); await hand.click(four); await T.wait(60); ok(val('.st-zoom') === '400%' && $('pop').hidden, 'or picked from the list'); void mid0;
    await hand.click(status.querySelector('.st-zoom')); await T.wait(60); await typed('abc'); await hand.key('Enter'); await T.wait(60); ok(val('.st-zoom') === '400%', 'something that is no number changes nothing'); await hand.key('Esc'); await T.wait(40); ok($('pop').hidden, 'Esc puts the list away');
  } else { if (seen(status.querySelector('.st-zoom'))) { await hand.tap(status.querySelector('.st-zoom')); await T.wait(80); ok(!$('pop').hidden && document.activeElement !== $('pop').querySelector('input') && [...$('pop').querySelectorAll('button')].every(b => b.getBoundingClientRect().height >= 44), 'the figure: the list, for a finger, without the keyboard coming up'); await shot(`${tag}-zoom`); await hand.tap([...$('pop').querySelectorAll('button')].find(b => b.textContent.trim() === '200%')); await T.wait(80); ok(val('.st-zoom') === '200%', 'a figure of it'); } }
  const one = status.querySelector('.st-zoom'); if (seen(one)) { one.click(); await T.wait(60); [...$('pop').querySelectorAll('button')].find(b => /^Fit page/.test(b.textContent.trim())).click(); await T.wait(60); ok(Math.abs(app.viewer.view.scale - app.viewer.fitScale) < 1e-9, 'fit page is in it too'); } }

if (pc) { // The sheet by its number.
  const q = $('page-label').querySelector('.q'); await hand.click(q); await T.wait(60); const field = status.querySelector('input'); ok(!!field && document.activeElement === field && !app.ui.panel, 'a click on "1 of 3" is a field for the number of a sheet'); await shot(`${tag}-sheet`);
  await typed('3'); await hand.key('Enter'); await until(() => app.doc.pageIndex === 2); await ready(); ok(app.doc.pageIndex === 2 && !status.querySelector('input'), '3 is the third sheet');
  $('btn-pages').focus(); await hand.key('e'); await T.wait(40); await typed('101'); await hand.key('Enter'); await until(() => app.doc.pageIndex === 0); await ready(); ok(app.doc.pageIndex === 0, 'typing on the button is enough, and the number of the sheet does too');
  await hand.click($('page-label').querySelector('.q')); await T.wait(40); await typed('99'); await hand.key('Enter'); await T.wait(60); ok(app.doc.pageIndex === 0 && /No sheet/.test($('toast').textContent) && !!status.querySelector('input'), 'one there is not is said, and can be typed again'); await hand.key('Esc'); await T.wait(40); ok(!status.querySelector('input') && document.activeElement === $('btn-pages'), 'Esc leaves it');
  await hand.click($('btn-pages').querySelector('.sheet .num') || $('btn-pages')); await until(() => app.ui.panel === 'sheets'); ok(app.ui.panel === 'sheets', 'the name still opens Sheets'); await app.ui.togglePanel('sheets'); await T.wait(100); }

// ---- the scale, the paper, the cursor ----------------------------------------------------------------------------------------------------------
{ ok(val('.st-scale') === 'Scale 1:100', `the scale (${val('.st-scale')})`); await press(status.querySelector('.st-scale button')); await until(() => app.ui.panel === 'measure'); ok(app.ui.panel === 'measure', 'opens Measurements'); await app.ui.togglePanel('measure'); await T.wait(150); }
if (pc) {
  const { PDFDocument, degrees } = app.PDFLib, to = async (x, y) => { const [cx, cy] = T.c(x, y); await send([['Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy, button: 'none', buttons: 0 }]]); await painted(); await painted(); };
  await app.goPage(0); await ready(); const wide = innerWidth >= 1280, xy = innerWidth >= 1000;
  // A tool with a short first step: a long one has the place of the paper.
  app.setTool('pen'); await painted(); if (wide) ok(val('.st-paper') === '841 × 594 mm', `the paper (${val('.st-paper')})`); else ok(!val('.st-paper'), 'no size of the paper in a narrow window');
  if (xy) for (const quarters of [0, 1, 2, 3]) {
    // 1:50, a point 100 mm from the left and 40 mm from the bottom of the sheet as it is seen: 5.00 m and 2.00 m.
    const pdf = await PDFDocument.create(), page = pdf.addPage([842, 595]); page.setRotation(degrees(90 * quarters)); app.table.open && app.table.toggle(); await app.openBytes(`turned ${quarters}.pdf`, await pdf.save()); await ready(); app.setScale(0.0254 / 72 * 50, false); app.setTool('pen'); await T.wait(60);
    const h = quarters % 2 ? 842 : 595, mm = 72 / 25.4; await to(100 * mm, h - 40 * mm); const got = [val('.st-x'), val('.st-y')];
    ok(got.join() === 'X 5.00 m,Y 2.00 m' || got.map(s => parseFloat(s.slice(2))).every((v, i) => Math.abs(v - [5, 2][i]) <= 0.011 * Math.max(1, 1 / app.viewer.view.scale)), `turned by ${quarters * 90}: where the cursor is, from the bottom left, in metres (${got})`);
    if (quarters === 1) { const [zx, zy] = T.c(150 * mm, h - 200 * mm), at = app.el.stage.getBoundingClientRect(); app.viewer.zoomAt(3, zx - at.left, zy - at.top); await T.wait(50); await to(150 * mm, h - 200 * mm); ok(Math.abs(parseFloat(val('.st-x').slice(2)) - 7.5) < 0.02 && Math.abs(parseFloat(val('.st-y').slice(2)) - 10) < 0.02, `zoomed in as well (${val('.st-x')}, ${val('.st-y')})`); if (wide) ok(val('.st-paper') === '210 × 297 mm', `the paper as it is seen (${val('.st-paper')})`); }
  }
  await T.fresh('/tests/test-2page.pdf'); await ready(); app.setTool('pen'); await T.wait(200); if (xy) { await to(100, 100); ok(app.scaleOf(0) || / mm$/.test(val('.st-x')), `without a scale millimetres of paper (${val('.st-x')})`); }
  if (!app.scaleOf(0)) { const e = document.createElement('i'); e.style.color = 'var(--danger)'; status.append(e); const want = getComputedStyle(e).color; e.remove(); ok(val('.st-scale') === 'Scale not set' && getComputedStyle(status.querySelector('.st-scale .st-none')).color === want, 'an unknown scale is said, in the colour of trouble'); }
}

// ---- snaps ----------------------------------------------------------------------------------------------------------------------------------------
{ T.snaps(true); await T.wait(60); const word = status.querySelector('.st-word'), marks = () => [...status.querySelectorAll('.st-mark')].filter(seen);
  if (pc) { ok(/^Snap ?F3$/.test(val('.st-word')) && word.getAttribute('aria-pressed') === 'true' && marks().length === 7 && marks().filter(b => b.getAttribute('aria-pressed') === 'true').length === app.snap.kinds.filter(k => k.on).length, `Snap F3 and the seven kinds (${val('.st-word')}, ${marks().length})`);
    const near = marks()[6], was = app.snap.kinds[6].on; await hand.click(near); await T.wait(40); ok(app.snap.kinds[6].on === !was && status.querySelectorAll('.st-mark')[6].getAttribute('aria-pressed') === String(!was) && near.title.startsWith('Nearest'), 'a kind on and off'); app.snap.setKind('near', was);
    await hand.click(word); await T.wait(40); ok(!app.snap.on && word.getAttribute('aria-pressed') === 'false' && marks().every(b => b.disabled), 'the word: all of them off'); await hand.click(word);
  } else { const tall = root.hasAttribute('data-tall'); ok(val('.st-word') === 'Snap on' && (tall ? !marks().length : true), `Snap on (${val('.st-word')})`); await hand.tap(word); await T.wait(80); const list = [...$('pop').querySelectorAll('[aria-pressed], input')]; ok(!$('pop').hidden && list.length === 9 && list.every(b => (b.closest('button') || b).getBoundingClientRect().height >= 44), `a list: the switch, the seven kinds, level and upright (${list.length})`); await shot(`${tag}-snap`);
    const b = [...$('pop').querySelectorAll('button')], find = t => b.find(x => x.textContent.trim().startsWith(t)); await hand.tap(find('Nearest')); await T.wait(40); ok(app.snap.kinds[6].on && !$('pop').hidden, 'it stays while one chooses'); app.snap.setKind('near', false); const l = app.snap.level; await hand.tap([...$('pop').querySelectorAll('button')].find(x => /^Level/.test(x.textContent.trim()))); await T.wait(40); ok(app.snap.level === !l, 'level and upright'); app.snap.level = l; await hand.tap([...$('pop').querySelectorAll('button')].find(x => /^Snap/.test(x.textContent.trim()))); await T.wait(40); ok(!app.snap.on && val('.st-word') === 'Snap off', `the switch (${val('.st-word')})`); app.ui.closePop(); T.snaps(true); }
  { const own = Object.getOwnPropertyDescriptor(app.overlay, 'on'); Object.defineProperty(app.overlay, 'on', { configurable: true, get: () => true }); app.emit('overlay'); if (pc) { await press(status.querySelector('.st-word'), { right: true }); await T.wait(60); ok(!!menuRow('Snaps to this drawing, not to the overlay') && !!menuRow('Endpoint'), 'a right-click has the kinds by name, and says what it snaps to while another drawing lies over this one'); app.menu.close(); } else { await hand.tap(status.querySelector('.st-word')); await T.wait(80); ok($('pop').innerText.includes('Snaps to this drawing, not to the overlay.'), 'while another drawing lies over this one the list says which it snaps to'); app.ui.closePop(); } if (own) Object.defineProperty(app.overlay, 'on', own); else delete app.overlay.on; app.emit('overlay'); }
  // What a sheet can say of itself. (The lines themselves are not read yet: the state is put in by hand.)
  const own = Object.getOwnPropertyDescriptor(app.snap, 'state'); let state = 'none'; Object.defineProperty(app.snap, 'state', { configurable: true, get: () => state });
  for (const [s, text] of [['none', 'A picture, no lines to snap to'], ['failed', 'The lines of this sheet could not be read'], ['reading', 'Reading lines…']]) { state = s; app.emit('snap'); await until(() => val('.st-word') === text, 1500); ok(val('.st-word') === text, `instead of the word: ${text}`); if (s === 'none') await shot(`${tag}-nolines`); }
  Object.defineProperty(app.snap, 'state', own); app.emit('snap'); T.snaps(false); }

// ---- everything fits --------------------------------------------------------------------------------------------------------------------------------
{ await T.fresh('/tests/test-features.pdf', 'Level 1 power.pdf'); await ready(); await until(() => /E101/.test($('page-label').textContent), 6000); app.setScale(mpp, false); await show(EVERY()); T.snaps(true); app.setTool('dim'); app.ui.hint('Click the second point. Tab for the next snap, Esc to stop.');
  if (!pc) ok(/8|19/.test($('btn-list').textContent) && val('.st-list') === 'Markups 19', `the button says how many there are (${val('.st-list')})`);
  const box = $('app'), least = pc ? 24 : 44, sizes = pc ? [[1680], [1536], [1280], [1180], [1024], [900], [760]] : [[1180, 820], [1024, 768], [820, 1180], [744, 1133]], told = [];
  for (const [w, h] of sizes) for (const panel of [false, true]) {
    if (w > innerWidth && pc) { box.style.width = `${w}px`; } else box.style.width = `${w}px`; if (h) box.style.height = `${h}px`; await T.wait(80); if (!!app.ui.panel !== panel) { await app.ui.togglePanel('sheets'); await T.wait(150); } if (!app.table.open) app.table.toggle(); await painted(); await painted(); await T.wait(60);
    const out = [], s = status.getBoundingClientRect(); if (status.scrollWidth > status.clientWidth) out.push(`the bar is ${status.scrollWidth} wide`);
    const check = (region, name) => { const r = region.getBoundingClientRect(), all = [...region.querySelectorAll('button, input')].filter(b => seen(b) && !b.closest('.tl-scroll')); for (const [i, b] of all.entries()) { const x = b.getBoundingClientRect(), n = b.id || b.getAttribute('aria-label') || b.textContent.trim(); if (x.left < r.left - 0.6 || x.right > r.right + 0.6) out.push(`${n} sticks out of the ${name}`); if (x.width < least - 0.5 || x.height < least - 0.5) out.push(`${n} is ${Math.round(x.width)} x ${Math.round(x.height)}`); if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1 && !b.closest('.tl-who, .tl-st, #btn-pages') && b.id !== 'btn-pages') out.push(`${n} is cut (${b.scrollWidth} in ${b.clientWidth})`); if (b.tagName === 'BUTTON' && !(b.getAttribute('aria-label') || b.textContent.trim())) out.push('a button without a name'); for (const c of all.slice(i + 1)) { const y = c.getBoundingClientRect(); if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 0.6 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 0.6) out.push(`${n} lies over ${c.id || c.getAttribute('aria-label') || c.textContent.trim()}`); } } };
    check(status, 'bar'); check(table, 'table'); const heads = [...table.querySelectorAll('.tl-head button')].map(b => b.getBoundingClientRect()); if (heads.some(b => b.height < (pc ? 24 : 44) || b.width < 24)) out.push(`a head is ${heads.map(b => `${Math.round(b.width)}x${Math.round(b.height)}`)}`);
    const parts = [...status.querySelectorAll('.st')].filter(seen).map(e => e.getBoundingClientRect()); if (parts.some((p, i) => i && p.left < parts[i - 1].right - 0.6)) out.push('parts of the bar lie over one another'); if (s.height !== (pc ? 30 : 44)) out.push(`the bar is ${s.height} high`);
    const cells = rows().length ? [...rows()[0].children].map(c => c.getBoundingClientRect()) : [], hc = [...table.querySelectorAll('[role="columnheader"]')].map(c => c.getBoundingClientRect()); if (cells.length !== hc.length || cells.some((c, i) => Math.abs(c.left - hc[i].left) > 0.6 || Math.abs(c.width - hc[i].width) > 0.6)) out.push('heads and cells are not in line');
    const g = grid(), whole = c => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect().right <= c.getBoundingClientRect().right - parseFloat(getComputedStyle(c).paddingRight) + 0.05; }, inside = () => ['measured', 'status'].every(c => { const h = table.querySelector(`.tl-h[data-col="${c}"]`).getBoundingClientRect(), b = g.getBoundingClientRect(); return h.left >= b.left && h.right <= b.right + 0.6; });
    // Which sheets are listed is always said. Where there is one button for it, it says so itself, and a press changes that.
    const lit = b => !!b && b.getAttribute('aria-pressed') === 'true', two = !!button('All sheets') && !!button('This sheet'); if (!lit(button('All sheets')) || lit(button('This sheet')) || count() !== '19') out.push(`all sheets are listed, and the bar says "${table.querySelector('.tl-bar').innerText.replace(/\s+/g, ' ')}"`);
    if (!inside() && w >= (pad ? 820 : 1024)) out.push('Measured or Status is out of sight'); if (pc && w >= 1280 && !whole(cell(rows()[0], 'comments'))) out.push(`the comment is cut, in ${Math.round(cell(rows()[0], 'comments').getBoundingClientRect().width)}`);
    if (!two) { const press1 = async b => { b.focus(); await press(b); await painted(); await painted(); }; await press1(button('All sheets')); const some = count(), says1 = lit(button('This sheet')) && !button('All sheets'), kept = document.activeElement === button('This sheet'), sheet = !!table.querySelector('.tl-h[data-col="sheet"]'), seen1 = inside(); if (panel) await shot(`${tag}-at-${w}-panel-this`); await press1(button('This sheet')); if (some !== '7 of 19' || !says1 || !kept || sheet || (pad && w >= 820 && !seen1) || count() !== '19' || !table.querySelector('.tl-h[data-col="sheet"]') || !lit(button('All sheets'))) out.push(`the one button does not say what it does (${JSON.stringify({ some, says1, kept, sheet, seen1, count: count() })})`); }
    const line = [...table.querySelectorAll('.tl-act, .tl-close')].map(b => b.getBoundingClientRect().top); if (Math.max(...line) - Math.min(...line) > 1) out.push('the buttons of the bar are not in one line');
    ok(!out.length, `${w}${h ? ` x ${h}` : ''}${panel ? ' with a panel' : ''}: nothing is cut off ${out.slice(0, 6).join('; ')}`); if (w <= innerWidth) await shot(`${tag}-at-${w}${panel ? '-panel' : ''}`); told.push(`${w}: ${[...status.querySelectorAll('.st-mark, .sheet-name, .st-zoom, .st-paper, .st-x')].filter(seen).map(e => e.className.split(' ').find(c => /^(st-|sheet)/.test(c))).filter((c, i, a) => a.indexOf(c) === i)}`); }
  log(told.join(' | ')); if (app.ui.panel) await app.ui.togglePanel(app.ui.panel); box.style.width = box.style.height = ''; await T.wait(150); app.setTool('select'); }

app.prefs.author = ''; app.prefs.table = undefined; app.savePrefs();
