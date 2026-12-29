// Count a symbol: tap one, and the rest is found, asked about or named as not searched. The sheets are made up (make-symbols.mjs), and how
// many there are of each is in test-symbols.json.
//   node tests/drive.mjs tests/features/find-count.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), { unzip } = await import('/js/office.js'), truth = await (await fetch('/tests/test-symbols.json')).json();
const $ = id => document.getElementById(id), { pc, phone } = app.look, touch = !pc, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `count-${app.look.name}${pc && innerWidth > 1500 ? '-wide' : ''}${innerWidth > innerHeight && phone ? '-lying' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 9000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(60); };
const part = async (what, fn) => { log(`--- ${what}`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } };
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? what : `${what}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`.slice(0, 900));
const panel = () => document.querySelector('.alike'), text = (s, at = panel()) => { const e = at.querySelector(s); return e && e.getClientRects().length ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sum = () => text('.al-sum'), toast = () => ($('toast').hidden ? '' : $('toast').textContent), hint = () => ($('hint').hidden ? '' : $('hint').textContent.trim());
const key = k => panel().querySelector(`[data-k="${k}"]`), foot = () => [...panel().querySelectorAll('.al-end button')].filter(b => b.getClientRects().length).map(b => b.textContent).join(' / '), run = () => app.alike.run;
const press = async k => { const at = () => (typeof k === 'string' ? key(k) : k); let b = at(); if (!b) throw new Error(`no button "${k}"`); b.scrollIntoView({ block: 'center' }); await T.wait(20); b = at() || b; if (pc) await hand.click(b); else await hand.tap(b); await T.wait(60); };
const asks = () => [...panel().querySelectorAll('.al-asks li')].map(li => `${li.querySelector('.al-line > span').textContent} ${li.querySelector('b').textContent}`), lineOf = words => [...panel().querySelectorAll('li')].find(li => li.textContent.includes(words)), inLine = (words, label) => { const li = lineOf(words); return li && [...li.querySelectorAll('button')].find(b => b.textContent === label); };
const marks = c => document.querySelectorAll(`#alike .al.${c}`).length, counts = () => app.markups.filter(m => m.type === 'count'), ticks = () => counts().sort((a, b) => a.page - b.page).map(m => `${m.page + 1}:${m.label} ${m.pts.length}`).join(', ');
const tap = (x, y) => (touch ? T.touch(x, y) : T.tap(x, y)), zoomTo = (p, z = 1.6) => { const r = app.el.stage, left = phone && innerWidth > innerHeight && !$('alikepanel').hidden ? $('alikepanel').offsetWidth : 0; app.viewer.setView({ scale: z, tx: left + Math.min(200, (r.clientWidth - left) * 0.4) - p[0] * z, ty: Math.min(200, r.clientHeight * 0.4) - p[1] * z }); };
const near = ([x, y], list, d = 4) => list.some(p => Math.hypot(p[0] - x, p[1] - y) < d);
const go = async i => { if (app.doc.pageIndex !== i) { await app.goPage(i); await ready(); } };
/** Tap one: what is there is put away first, as "Pick another symbol" does. */
async function pick(page, p, d = [0, 0], settle = true) { app.alike.close(); await go(page); app.alike.start(); zoomTo(p); await T.wait(60); $('toast').hidden = true; tap(p[0] + d[0], p[1] + d[1]); await until(() => app.alike.showing || toast()); await T.wait(settle ? 80 : 0); }
const ringsOn = (page, how) => [...run().items.values()].filter(e => e.page === page && (how === 'yes' ? (run().answers.get(e.it) ?? e.line.state === 'sure') : e.line.state === 'ask' && run().answers.get(e.it) === undefined)).map(e => [e.x, e.y]);
const fresh = async () => { app.ui.closeSheet({ soft: true }); await T.fresh('/tests/test-symbols.pdf'); await ready(); $('toast').hidden = true; };
const type = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
let file = null; const deliver = app.ui.deliver; app.ui.deliver = async (bytes, name) => { file = { bytes: bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : new Uint8Array(bytes), name }; };
/** Every control has a name, is large enough for the hand, and nothing sticks out. */
function tidy(what) {
  const least = pc ? 24 : 44, box = panel().getBoundingClientRect(), said = [];
  for (const b of panel().querySelectorAll('button, input, summary')) { const r = (b.type === 'checkbox' ? b.closest('label') : b).getBoundingClientRect(); if (!r.width) continue; const name = b.textContent.trim() || b.getAttribute('aria-label') || (b.closest('label') || b).textContent.trim(); if (!name) said.push('one without a name'); if (r.height < least - 0.5 || r.width < least - 0.5) said.push(`${name}: ${Math.round(r.width)} × ${Math.round(r.height)}`); if (r.right > box.right + 1 || r.left < box.left - 1) said.push(`${name} sticks out`); if (b.scrollWidth > b.clientWidth + 1 && b.tagName === 'BUTTON') said.push(`${name}: cut off`); }
  const seen = [...panel().querySelectorAll('.al-end')].filter(e => e.getClientRects().length).every(e => { const r = e.getBoundingClientRect(), top = document.elementFromPoint((r.left + r.right) / 2, r.bottom - 16); return e.contains(top); }); if (!seen) said.push('the buttons are out of view');
  ok(!said.length, `${what}: every control has a name and is large enough, and the buttons are in view${said.length ? ` (${said.join('; ')})` : ''}`);
}
await fresh();
const T1 = truth.E101, T2 = truth.E102, T5 = truth.E105, T6 = truth.E106, T7 = truth.E107, T8 = truth.E108;

await part('where it starts', async () => {
  ok(app.alike.ready, 'it is there'); app.setTool('count'); await T.wait(60); if (phone) await press(document.querySelector('#props .more-options'));
  const way = [...document.querySelectorAll('.seg button')].find(b => b.textContent === 'All alike' && b.getClientRects().length); ok(!!way, 'the Count tool has both ways'); await press(way); if (app.ui.boxOpen()) app.ui.closeSheet({ soft: true }); await T.wait(60);
  ok(app.tool === 'alike' && hint() === `${pc ? 'Click' : 'Tap'} one symbol to count all like it, or drag a box round it.`, `"${hint()}"`);
  if (pc) {
    app.setTool('select'); zoomTo(T1.EM1[0]); await T.wait(200); const [x, y] = T.c(...T1.EM1[0]); for (const t of ['pointerdown', 'pointerup']) app.el.stage.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x + 2, clientY: y, pointerId: 7, pointerType: 'mouse', button: 2, buttons: t === 'pointerdown' ? 2 : 0 })); app.el.stage.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x + 2, clientY: y, button: 2 })); await T.wait(80);
    const row = [...document.querySelectorAll('button, [role="menuitem"]')].find(r => /Count all like this/.test(r.textContent) && r.getClientRects().length); ok(!!row, 'and right-click on the sheet has "Count all like this"'); if (row) { row.click(); await until(() => app.alike.showing, 3000); ok(app.alike.showing && run().own === 'EM1' && run().sum.counted === 7, `which counts the one under the pointer (${app.alike.showing ? sum() : toast()})`); }
  }
});

await part('every kind on its own, none mixed up with the one that looks like it', async () => {
  for (const [name, d, own] of [['D1', [2.8, 0], 'D1'], ['D2', [2.8, 0], 'D2'], ['EM1', [1, 1], 'EM1'], ['EX1', [0, 0], 'EX1'], ['EX1 with arrow', [0, 0], 'EX1'], ['1G', [3, -3], '1G'], ['2G', [-3, 3], '2G'], ['single', [0, -3], ''], ['double', [0, 0], '']]) {
    await pick(0, T1[name][0], d); const got = app.alike.showing ? ringsOn(0, 'yes') : [], all = T1[name];
    ok(got.length === all.length && all.every(p => near(p, got, 5)) && run().own === own, `${name}: all ${all.length} and no other (${got.length}${app.alike.showing ? '' : `, ${toast()}`})`);
  }
});

await part('how long it takes', async () => {
  const all = []; for (let k = 0; k < 3; k++) { app.alike.close(); app.setTool('select'); app.alike.start(); zoomTo(T1.D1[7]); await T.wait(300); const t = performance.now(); tap(T1.D1[7][0] + 2.8, T1.D1[7][1]); while (!app.alike.showing && performance.now() - t < 4000) await new Promise(r => setTimeout(r, 2)); all.push(Math.round(performance.now() - t)); }
  ok(Math.min(...all) < 300, `from the tap to the number: ${all.join(', ')} ms`);
});

await part('the panel: the number, what is asked, what only looks like it', async () => {
  await pick(0, T1.D1[7], [2.8, 0]); await T.wait(150);
  { const [x, y] = T.c(...T1.D1[7]), e = document.elementFromPoint(x, y); ok(app.el.stage.contains(e) && !e.closest('#alikepanel'), 'the one that was tapped is still in sight, though the panel stands there now'); }
  app.viewer.fit(); await T.wait(300);
  ok(sum() === '24 counted, 3 to check D1 is written 27 times.', `"${sum()}"`); same(foot(), 'Check 3 / Count 24, leave out 3', 'to go on: check them; beside it count without them');
  ok(panel().querySelector('[role="status"]').textContent === '24 counted, 3 to check. D1 is written 27 times.', 'and it is said aloud'); same(asks(), ['Twice the size. An enlarged view may show the same ones again. 2', 'D1 is written there, but no such symbol is beside it. 1'], 'one line for each kind of doubt');
  same([marks('yes'), marks('ask'), marks('no')], [24, 3, 0], 'marks on the drawing: counted, and to check'); ok(hint() === `${pc ? 'Click' : 'Tap'} a mark to take it out or in. ${pc ? 'Click' : 'Tap'} anywhere else to add one that was missed.` || (phone && innerWidth > innerHeight), `"${hint()}"`);
  ok(key('here').getAttribute('aria-pressed') === 'true' && key('all').textContent === 'All 9 sheets', 'this sheet, or all of them'); ok(/Check the number before you order from it\. It works on drawings plotted from CAD, with the code beside each symbol\./.test(panel().textContent), 'that it has to be checked stands there');
  ok(!/Replace|becomes/.test(text('.al-list-of')) && /E103 has a count of 5 from before\. It was not searched and stays as it is\./.test(text('.al-becomes')), 'the count on a sheet that was not searched is named, and stays');
  { const rows = [...panel().querySelectorAll('li .al-do')], room = d => d.parentNode.clientWidth - parseFloat(getComputedStyle(d).marginLeft), wide = d => { const b = [...d.children]; return Math.ceil(b.reduce((w, e) => w + e.getBoundingClientRect().width, 0) + parseFloat(getComputedStyle(d).columnGap) * (b.length - 1)); }; ok(rows.length > 1 && rows.every(d => new Set([...d.children].map(e => Math.round(e.getBoundingClientRect().top))).size === 1 && wide(d) + (pc ? 11 : 0) <= room(d)), `Check, Yes to all and No to all stand in one row, beside a scroll bar too: ${rows.map(d => `${wide(d)} of ${room(d)}`)}`); }
  tidy('the panel'); await shot(`${tag}-1-sum`);
  ok(/^Not counted: 146 that look like it$/.test(key('others').textContent) && !panel().querySelector('.al-more').open, `"${key('others').textContent}", closed`); await press('others'); await T.wait(80); ok(marks('no') > 9, `open, they are marked as well (${marks('no')})`); ok(!!inLine('The same symbol, marked D2', 'Show') && !!inLine('The same symbol, marked D2', 'Count these too'), 'by kind, with Show and Count these too');
  ok(/In the legend/.test(text('.al-more')), 'the one in the legend is among them'); tidy('with the list open'); await shot(`${tag}-2-others`);
  await press(inLine('The same symbol, marked D2', 'Count these too')); ok(/^33 counted/.test(sum()) && /That makes 33, more than the 27 times D1 is written\. Some may be counted twice\./.test(sum()), `more than are written is said (${sum()})`); ok(getComputedStyle(panel().querySelector('.al-warn')).color !== getComputedStyle(panel()).color, 'in amber'); panel().querySelector('.al-head').scrollIntoView(); await shot(`${tag}-3-over`);
  await press(inLine('The same symbol, marked D2', 'Leave out')); await press('others'); ok(/^24 counted, 3/.test(sum()) && marks('no') === 0, 'and out again');
});

await part('one by one', async () => {
  const was = { ...app.viewer.view }; await press('check'); await T.wait(400); ok(sum().startsWith('1 of 3') && !!document.querySelector('#alike .now') && text('.al-ask-text') === 'Twice the size. An enlarged view may show the same ones again.', `"${sum()}: ${text('.al-ask-text')}"`);
  same([...panel().querySelectorAll('.al-one button')].map(b => b.textContent), ['No', 'Yes, count it', 'Back', 'Skip', 'Done'], 'the answers'); ok(app.viewer.view.scale > was.scale * 1.5, 'near enough to see it'); tidy('one by one');
  const middle = () => { const e = app.alike.walk.list[app.alike.walk.i], [x, y] = T.c(e.x, e.y), r = app.el.stage.getBoundingClientRect(), b = panel().closest('#alikepanel'), left = b && innerWidth > innerHeight ? b.getBoundingClientRect().right : r.left, low = b && innerWidth < innerHeight ? b.getBoundingClientRect().top : r.bottom; return Math.abs(x - (left + r.right) / 2) < 3 && Math.abs(y - (r.top + low) / 2) < 3; }; ok(middle(), 'in the middle of what is left of the drawing'); const inView = () => { const e = app.alike.walk.list[app.alike.walk.i], [x, y] = T.c(e.x, e.y); return app.el.stage.contains(document.elementFromPoint(x, y)); }; ok(inView(), 'and nothing lies on it'); await shot(`${tag}-4-check`);
  if (pc) { for (const k of ['n', 'n', 'Backspace', 'n', 'y']) { await hand.key(k); await T.wait(150); } } else { await press('no'); await press('no'); ok(sum().startsWith('3 of 3') && inView(), 'the third'); await press('back'); ok(sum().startsWith('2 of 3') && key('no').getAttribute('aria-pressed') === 'true', 'back: what was said is there'); await press('no'); await press('yes'); }
  await T.wait(400); ok(!app.alike.walk && sum() === '25 counted D1 is written 27 times.' && foot() === 'Count 25', `no, no, yes: ${sum()} ${foot()}`); ok(Math.abs(app.viewer.view.scale - was.scale) < 0.01 && Math.abs(app.viewer.view.tx - was.tx) < 2, 'and back where the person was looking'); ok(text('.al-asks h3') === 'Checked', 'nothing is left to check, and what was said can be changed');
  if (pc) { await press(inLine('Twice the size', 'Check again')); await T.wait(200); await hand.key('Escape'); await T.wait(200); ok(app.alike.showing && !app.alike.walk, 'Esc ends the check, not the search'); }
});

await part('by hand', async () => {
  const p = T1.D1[7]; zoomTo(p); await T.wait(80); tap(...p); await T.wait(80); ok(/^24 counted/.test(sum()), 'a tap on a mark takes it out'); tap(...p); await T.wait(80); ok(/^25 counted/.test(sum()), 'and in again');
  tap(p[0] + 31, p[1] + 30); await T.wait(80); ok(/^26 counted/.test(sum()) && [...run().items.values()].some(e => e.line.kind === 'hand'), 'a tap elsewhere adds one that was missed'); tap(p[0] + 31, p[1] + 30); await T.wait(80); ok(/^25 counted/.test(sum()), 'and a tap on that takes it away');
  // a name of one's own, and one that another count has
  await pick(0, p, [2.8, 0]); const name = panel().querySelector('.al-name input'); type(name, ' d1 '); await T.wait(40); ok(/E103 has a count of 5 from before/.test(text('.al-becomes')), 'the same name, however it is written, is the same count'); type(name, 'Downlight'); await T.wait(40); ok(!text('.al-oldbox') && name.value === 'Downlight', 'another name is another count'); await press('check'); await press('done'); await T.wait(200); ok(name.value === 'Downlight' && run().name === 'Downlight', 'and it stays while the places are checked');
  // the lone code: tapped beside it, that is the answer to its question and not one light more
  await pick(0, p, [2.8, 0]); const lone = [...run().items.values()].find(e => e.line.kind === 'loose'); zoomTo([lone.x, lone.y]); await T.wait(80); const before = run().sum; tap(lone.x - 16, lone.y - 12); await T.wait(80); ok(run().sum.counted === before.counted + 1 && run().sum.toCheck === before.toCheck - 1 && !run().sum.over, 'a tap beside a code that has no symbol answers its question'); tap(lone.x - 16, lone.y - 12); await T.wait(60); ok(run().sum.counted === before.counted, 'and a second one takes it back');
  await go(1); zoomTo([600, 400]); await T.wait(80); $('toast').hidden = true; tap(600, 400); await T.wait(80); ok(/Only E101 \(page 1\) was searched\. Choose “All 9 sheets” to go on here\./.test(toast()) && /^24 counted/.test(sum()), `on a sheet that was not searched it says so: "${toast()}"`); { const t = $('toast').getBoundingClientRect(), k = panel().closest('section, #sheet').getBoundingClientRect(); ok(t.width > 40 && (t.bottom <= k.top || t.left >= k.right || k.left >= t.right || t.top >= k.bottom) && t.right <= innerWidth, 'beside the panel, not under it'); await shot(`${tag}-18-said`); } await go(0);
});

await part('the sum in each case', async () => {
  await pick(0, T1.EM1[0], [1, 1]); same([sum(), foot()], ['7 counted EM1 is written 7 times.', 'Count 7'], 'nothing to check'); await shot(`${tag}-5-agree`);
  await pick(3, truth.E104['D1.1'][0], [3.6, 0]); same([sum(), foot(), run().sum.counted], ['12 counted D1.1 is written 12 times. (3 more in the legend and in notes)', 'Count 12', 12], 'the legend, a schedule and a note are not the plan'); await shot(`${tag}-19-notes`);
  await pick(0, T1.single[0], [0, -3]); same([sum().replace(/^\d+/, 'N').replace(/, \d+ to check/, ''), run().state, key('make').textContent.slice(0, 5)], ['N counted There is no code beside this symbol: types that are drawn alike are counted together.', undefined, 'Count'], 'no code beside it'); ok(panel().querySelector('.al-name input').value === '', 'and no name is made up'); await shot(`${tag}-6-nocode`);
  await pick(6, T7.P1[0]); await until(() => run()); ok(sum() === 'This symbol is too small to tell apart from dots and dashes. Count it one by one.' && !/\d/.test(sum()) && foot() === 'Count one by one' && marks('ask') + marks('yes') === 0, `too small: no number (${sum()} ${foot()})`); await shot(`${tag}-7-small`); if (key('single')) { await press('single'); ok(app.tool === 'count' && !app.alike.showing, 'and on with the ticks'); }
  // few, and another one that finds them all
  const bad = T8['D5 badly drawn'] || T8['D5 odd'] || Object.values(T8).at(-1); await pick(7, bad[0], [3, 0]); const s = run().sum; ok(s.state === 'few' && /drawn like the one you picked, but D5 is written \d+ times\./.test(sum()) && foot() === `Start from another D5 / Count ${s.counted}, leave out ${s.toCheck}`, `few: ${sum()} ${foot()}`); await shot(`${tag}-8-few`);
  await press('another'); await until(() => run() && run().note, 6000); ok(new RegExp(`^Started from another D5: 16 found\\.$`).test(text('.al-notes')) && run().sum.counted === 16, `"${text('.al-notes')}" ${sum()} ${foot()}`); await shot(`${tag}-9-another`);
});

await part('a code far from its symbol, with another type between', async () => {
  await pick(4, T5.D1[4], [2.8, 0]); const s = run().sum; ok(s.written === 40 && s.counted + s.toCheck === 40 && !lineOf('without D1'), `40 are written: ${s.counted} counted, ${s.toCheck} to check`);
  for (const l of [...panel().querySelectorAll('.al-asks li')].map((_, i) => i)) { const li = panel().querySelectorAll('.al-asks li')[l]; await press([...li.querySelectorAll('button')].find(b => /^Yes( to all)?$/.test(b.textContent))); } ok(run().sum.counted === 40 && !run().sum.over, `all yes: ${sum()}`);
});

await part('ten pairs that touch', async () => {
  await pick(5, T6.T8[0], [-2.8, 0]); const l = asks(); ok(l.length === 1 && l[0] === 'Two touch here. Count one or two? 10', `one line, asked once (${l})`); await shot(`${tag}-10-touch`); await press('check'); await T.wait(300);
  same([...panel().querySelectorAll('.al-one button')].map(b => b.textContent), ['No', 'One', 'Two', 'Back', 'Skip', 'Done'], `"${text('.al-ask-text')}"`); ok(/The same for all 10/.test(text('.al-one')) && key('same').checked, 'the same for all 10, if it is not taken off'); tidy('one or two'); await shot(`${tag}-11-pairs`);
  if (pc) await hand.key('2'); else await press('two'); await T.wait(400); ok(!app.alike.walk && run().sum.counted === 20, `two: ${sum()}`); await press(inLine('Two touch here', 'One each')); ok(run().sum.counted === 10 && marks('yes') === 10, `one each: ${sum()}`);
  await press('make'); await T.wait(200); ok(/6:T8 10/.test(ticks()) && T6.T8.length === 20, `ten ticks, each between the two (${ticks()})`); app.undo(); await T.wait(80);
});

await part('the whole drawing, and a count that is there already', async () => {
  await fresh(); const hand5 = counts()[0]; ok(ticks() === '3:D1 5', 'five were counted by hand on the scan'); await pick(0, T1.D1[7], [2.8, 0]); await press('make'); await T.wait(200); ok(ticks() === '1:D1 24, 3:D1 5', `counted on E101 (${ticks()})`); ok(app.tool === 'alike' && !app.alike.showing && !$('alike').childElementCount, 'the marks are gone and the tool is still in the hand'); ok(/^24 counted as D1, 3 not checked$/.test(toast()), `"${toast()}"`);
  // one taken out and one more by hand: what is there is not what will be there
  const c = counts().find(m => m.page === 0); app.pushUndo(); c.pts.splice(0, 2); app.changed(); await pick(0, T1.D1[7], [2.8, 0]); ok(/Replace the count “D1” that is there/.test(text('.al-old')) && key('replace').checked && text('.al-becomes').startsWith('E101 (page 1): 22 becomes 24'), `the old count: ${text('.al-oldbox')}`);
  const seen = new Set(); const eye = setInterval(() => { const t = text('.al-work'); if (t) seen.add((t.match(/Searching sheet \d of 9…/) || [''])[0]); }, 5); await press('all'); await until(() => run().all && !run().busy, 20000); clearInterval(eye); await T.wait(80);
  ok([...seen].some(t => /Searching sheet \d of 9…/.test(t)), `it said how far it was (${[...seen].join(' ')})`); ok(run().sum.state === 'apart' && /^D1 is written 118 times\. 78 have their symbol beside them\.$/.test(sum()) && /^Check \d+ \/ Count 78, leave out \d+$/.test(foot()), `far apart, and so no number: ${sum()} ${foot()}`);
  const by = text('.al-sheets'); ok(/E103 not searched: a scan/.test(by) && /E102 15/.test(by) && /E104 0/.test(by) && !/E103 0/.test(by), `by sheet: ${by}`); ok(/E101 is there twice, on pages 1 and 8\. Both are in this number\. If they show the same lights, count only one of them\./.test(text('.al-by')), 'two sheets with one number are named'); panel().querySelector('.al-by').scrollIntoView({ block: 'center' }); await shot(`${tag}-12-all`);
  const old = text('.al-becomes'); ok(/E101 \(page 1\): 22 becomes 24/.test(old) && /E102: 0 becomes 15/.test(old) && /E103 has a count of 5 from before\. It was not searched and stays as it is\./.test(old), `the old ones: ${old}`); panel().querySelector('.al-oldbox').scrollIntoView({ block: 'center' }); await shot(`${tag}-13-old`); await press('replace'); ok(text('.al-both') === 'Both stay: D1 will be 22 and 78', `without the tick: "${text('.al-both')}"`); await press('replace'); tidy('all sheets');
  const steps = app.undoStack.length, was = ticks(); await press('make'); await T.wait(300); ok(ticks() === '1:D1 24, 2:D1 15, 3:D1 5, 5:D1 39', `one count for each sheet, and the five are there (${ticks()})`); ok(counts().find(m => m.page === 2).id === hand5.id, 'untouched'); ok(/^78 counted as D1 on 3 sheets, \d+ not checked$/.test(toast()), `"${toast()}"`); ok(new Set(counts().map(m => m.color)).size === 1, 'one kind, one colour');
  app.undo(); await T.wait(100); ok(ticks() === was && app.undoStack.length === steps, `undo takes all of it back in one step (${ticks()})`); app.redo(); await T.wait(100); ok(/5:D1 39/.test(ticks()), 'and redo brings it again');
  await pick(0, T1.EM1[0], [1, 1]); await press('make'); await T.wait(100); ok(new Set(counts().map(m => m.color)).size === 2, 'the next kind has a colour of its own');
});

await part('none left on a sheet that was searched is said in amber', async () => {
  await go(3); const m = { ...counts()[0], id: 'old-four', page: 3, pts: [[200, 200], [230, 200], [260, 200], [290, 200], [320, 200]], alike: undefined }; app.markups.push(m); app.changed(); await pick(0, T1.D1[7], [2.8, 0]); await press('all'); await until(() => run().all && !run().busy, 20000); await T.wait(60);
  const li = [...panel().querySelectorAll('.al-becomes li')].find(l => /E104: 5 becomes 0/.test(l.textContent)); ok(li && li.classList.contains('al-warn'), 'E104: 5 becomes 0'); app.alike.close(); app.markups = app.markups.filter(x => x.id !== 'old-four'); app.changed();
});

await part('stopped half-way, and another tab meanwhile', async () => {
  await fresh(); await pick(0, T1.D1[7], [2.8, 0]); const before = [sum(), foot(), ticks()]; await press('others'); await press(inLine('The same symbol, marked D2', 'Count these too')); const answered = sum();
  key('all').click(); await until(() => run().busy > 1, 3000); app.work.stop(); await until(() => !run().busy); await T.wait(60); ok(!run().all && sum() === answered && key('here').getAttribute('aria-pressed') === 'true' && ticks() === before[2] && !text('.al-work') && !text('.al-sheets'), `stopped: as it was (${sum()})`);
  key('all').click(); await until(() => run().busy > 1 || !run().busy, 3000); if (run().busy) key('here').click(); await until(() => !run().busy); await T.wait(60); ok(!run().all && sum() === answered, '"This sheet" stops it too');
  // another drawing comes up while it searches
  const first = app.doc; key('all').click(); await until(() => run().busy > 1, 3000); await app.openBytes('Other.pdf', new Uint8Array(await (await fetch('/tests/test-2page.pdf')).arrayBuffer())); await until(() => app.doc && app.doc.name === 'Other.pdf'); await ready();
  ok(!app.alike.showing && !$('alike').childElementCount && app.ui.panel !== 'alike' && $('alikepanel').hidden, 'another drawing: the panel and the marks are put away'); ok(await until(() => !app.work.on, 2000), 'and the search ends as soon as the sheet it was reading has been read'); ok(!document.querySelector('#props [data-act="alike"]'), 'and nothing of it is offered there');
  await app.openStored(first.id); await until(() => app.doc && app.doc.id === first.id); await ready(); await until(() => app.alike.showing, 3000); await until(() => !run().busy, 20000); await T.wait(80);
  ok(app.alike.showing && run().all && run().sheets.size === 9 && run().answers.size === 9, `back: it went on by itself, and the answers are there (${run() ? `${run().sheets.size} sheets, ${run().answers.size} answers` : 'nothing'})`); ok(app.tool === 'alike', 'with its tool');
});

await part('a button is being pressed when one more sheet has been searched, or the names of the sheets have come', async () => {
  const hold = (type, b) => { const r = b.getBoundingClientRect(), at = [r.left + r.width / 2, r.top + r.height / 2]; if (pc) T.ev(type, ...at, b); else T.finger(type, ...at, b); };
  await fresh(); await pick(0, T1.D1[7], [2.8, 0]); let b = key('all'); hold('pointerdown', b); app.emit('sheets'); ok(b.isConnected, 'the names of the sheets come: the button under the finger stays'); hold('pointerup', b); b.click(); await until(() => run().busy > 1, 3000); ok(run().all, 'and does what it says');
  b = [...panel().querySelectorAll('[data-k^="yes "]')].find(x => x.textContent === 'Yes to all'); const n = run().busy; hold('pointerdown', b); await until(() => run().busy > n + 1 || !run().busy, 20000);
  ok(b.isConnected, 'the next sheet is searched: so does this one'); hold('pointerup', b); const { counted } = run().sum; b.click(); await T.wait(60); ok(run().sum.counted > counted, `and it is heard (${counted}, then ${run().sum.counted})`);
  await until(() => !run().busy, 20000); await T.wait(80); ok(foot().includes(`Count ${run().sum.counted}`) && /E109/.test(text('.al-sheets')), `and what was found since stands there when the finger is off it (${foot()})`); app.alike.close();
});
await part('its tab is closed, or its pages are changed, while all sheets are searched', async () => {
  for (const [what, fn] of [['closed', () => app.tabs.close(app.doc.id)], ['a sheet turned', () => app.pagesTool.turn(1)]]) {
    await fresh(); await pick(0, T1.D1[7], [2.8, 0]); key('all').click(); await until(() => run().busy > 1, 3000); const n = run().busy; await fn(); await until(() => !app.work.on, 4000); if (app.doc) await ready();
    ok(n > 1 && !app.work.on && !run() && !app.alike.showing && $('alikepanel').hidden && app.ui.panel !== 'alike', `${what} on sheet ${n}: the search is over, and the next long job can begin (${app.work.on})`);
  }
  await fresh(); await pick(0, T1.D1[7], [2.8, 0]); key('all').click(); await until(() => run().busy > 1, 3000); const p = T1.D1[7], q = T1.D1[8]; zoomTo(p); await T.wait(30); tap(p[0] + 31, p[1] + 30); tap(...q); await until(() => run().all && !run().busy, 20000);
  ok(run().sheets.size === 9 && run().by.get(0) === 24 && [...run().items.values()].filter(e => e.line.kind === 'hand').length === 1, `one more and one less while it searched: they hold (${run().by.get(0)})`); app.alike.close();
});

await part('another tool, while a large sheet is read', async () => {
  await fresh(); const { pdf } = app.doc, real = pdf.getPage.bind(pdf), p = T1.D1[7], tapIt = () => tap(p[0] + 2.8, p[1]);
  pdf.getPage = async n => { const q = await real(n); return new Proxy(q, { get: (o, k) => (k === '_intentStates' ? undefined : k === 'getOperatorList' ? async a => { await T.wait(700); return o.getOperatorList(a); } : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }); };
  for (const [when, wait0] of [['at once', 80], ['while it says that it reads', 400]]) {
    app.alike.start(); zoomTo(p); await T.wait(60); tapIt(); await T.wait(wait0); if (wait0 > 250) ok($('busy-text').textContent === 'Reading the lines of this sheet…' && !$('busy').hidden, 'it says that it reads'); app.setTool('select'); await T.wait(1300);
    ok($('busy').hidden && !app.alike.showing && !run(), `${when}: nothing comes up, and nothing stays over the drawing`); app.ui.busy(null);
  }
  pdf.getPage = real;
});

await part('another panel in its place', async () => {
  await pick(0, T1.D1[7], [2.8, 0]); await press('others'); await press(inLine('The same symbol, marked D2', 'Count these too')); const had = sum(); app.ui.togglePanel('layers'); await T.wait(200); ok(!app.alike.showing && !$('alike').childElementCount, 'the layers instead'); await shot(`${tag}-14-away`);
  app.setTool('count'); await T.wait(100); const find = () => [...document.querySelectorAll('button')].find(b => b.getClientRects().length && /Go on counting D1/.test(`${b.textContent} ${b.getAttribute('aria-label')} ${b.title}`)); if (!find() && phone) { const more = document.querySelector('#props .more-options'); if (more) more.click(); await T.wait(80); }
  ok(!!find(), 'the bar of the Count tool has "Go on counting D1"'); if (find()) { find().click(); await T.wait(200); } ok(app.alike.showing && sum() === had && app.tool === 'alike', `and there it is again: ${sum()}`);
  // Layers put on or off: the number was found with those that were on
  app.emit('layers'); await T.wait(60); ok(/Layers were switched on or off since/.test(text('.al-notes')), 'layers switched since: that is said'); app.alike.close(); ok(!run(), 'and closed it is over');
});

await part('what is still open goes with the count', async () => {
  await fresh(); await pick(0, T1.D1[7], [2.8, 0]); await press('all'); await until(() => run().all && !run().busy, 20000); await press('make'); await T.wait(200); const open = counts().reduce((n, m) => n + (m.alike ? m.alike.open.length : 0), 0), a = counts().find(m => m.page === 0).alike;
  ok(open === 42 && counts().filter(m => m.alike && m.alike.missed).length === 1 && a.by === 'redline' && a.code === 'D1' && a.written === 27 && a.n === 24, `${open} places, and what was not searched on the first (${JSON.stringify({ ...a, open: a.open.length })})`);
  same(a.missed, ['E103 (a scan)'], 'with the reason'); await until(async () => { const d = await store.getDoc(app.doc.id); return d && (d.markups || []).some(m => m.alike); }, 6000);
  await app.saveNow(); const id = app.doc.id; await app.openBytes('Other.pdf', new Uint8Array(await (await fetch('/tests/test-2page.pdf')).arrayBuffer())); await until(() => app.doc && app.doc.name === 'Other.pdf'); await ready(); if (app.tabs.close) await app.tabs.close(id); await app.openStored(id); await until(() => app.doc && app.doc.id === id); await ready(); ok(counts().find(m => m.page === 0).alike.open.length === a.open.length, 'closed and opened again: still there');
  { const n = app.markups.length; app.legend.add(); await T.wait(120); const l = app.markups.slice(n).find(m => m.type === 'legend'); same(l && l.foot, ['D1: 3 not checked.'], 'the legend of the sheet says under its table what is open on it'); if (l) { l.scope = 'all'; app.changed(); app.legend.sync(); await T.wait(60); same(l.foot, ['D1: 42 not checked. E103 not searched.'], 'and that of the whole drawing all of it'); } if (l) { app.select(null); app.ui.closeSheet({ soft: true }); app.markups = app.markups.filter(m => m !== l); app.changed(); } }
  file = null; app.report.build('xlsx'); await until(() => file); app.ui.closeSheet({ soft: true }); const all = unzip(file.bytes), dec = b => new TextDecoder().decode(b), cells = [...all].filter(([n]) => /worksheets/.test(n)).map(([, b]) => dec(b).replace(/<[^>]+>/g, ' ')).join(' '); ok(/Found by Redline and by hand, 42 not checked, not searched: E103 \(a scan\)/.test(cells.replace(/\s+/g, ' ')), 'the Excel list says it');
  for (const kind of ['docx', 'pdf']) { file = null; app.report.build(kind); await until(() => file); app.ui.closeSheet({ soft: true }); let t = ''; if (kind === 'docx') t = dec(unzip(file.bytes).get('word/document.xml')).replace(/<[^>]+>/g, ''); else { const d = await app.loadPdfjs(file.bytes); for (let i = 1; i <= d.numPages; i++) t += ` ${(await (await d.getPage(i)).getTextContent()).items.map(x => x.str).join(' ')}`; app.closePdf(d); } ok(/42 not checked, not searched: E103 \(a scan\)/.test(t.replace(/\s+/g, ' ')), `the ${kind} report too`); }
  const bytes = await app.buildPdf(); await fetch(`/__save?name=${tag}.pdf`, { method: 'POST', body: bytes }); const d = await app.loadPdfjs(bytes), says = (await (await d.getPage(1)).getAnnotations()).map(x => (x.contentsObj && x.contentsObj.str) || '').filter(t => /Found by Redline/.test(t)); app.closePdf(d); ok(says.some(t => /^D1: 24\. Found by Redline, 41 not checked, E103 not searched\.$/.test(t)), `and the PDF, to whoever opens it in Revu (${says.slice(0, 2)})`);
});

await part('"Check the 3 left", picked later', async () => {
  await fresh(); await pick(0, T1.D1[7], [2.8, 0]); await press('make'); await T.wait(200); const m = counts().find(x => x.page === 0); await go(0); app.setTool('select'); app.select(m.id); await T.wait(150); const was = { ...app.viewer.view }; const find = () => [...document.querySelectorAll('button')].find(b => b.getClientRects().length && /Check the 3 left/.test(`${b.textContent} ${b.getAttribute('aria-label')} ${b.title}`)); if (!find() && phone) { const more = document.querySelector('#props .more-options, #props [aria-label="More"]'); if (more) more.click(); await T.wait(80); }
  ok(!!find(), 'the bar of the picked count has it'); await shot(`${tag}-15-left`); if (!find()) return; find().click(); await until(() => app.alike.walk); await T.wait(300); ok(sum().startsWith('1 of 3') && text('.al-ask-text') === 'Twice the size. An enlarged view may show the same ones again.', `the same questions: "${sum()}: ${text('.al-ask-text')}"`); same([marks('ask'), document.querySelectorAll('#alike .now').length], [3, 1], 'three are marked, and one of them is the one that is asked about'); tidy('the ones left'); await shot(`${tag}-16-left`);
  { const [x, y] = T.c(app.alike.walk.list[0].x, app.alike.walk.list[0].y), r = app.el.stage.getBoundingClientRect(), b = panel().closest('#alikepanel'), left = b && innerWidth > innerHeight ? b.getBoundingClientRect().right : r.left; ok(Math.abs(x - (left + r.right) / 2) < 3, `in the middle, though the panel has only just come (${Math.round(x - left)} of ${Math.round(r.right - left)})`); }
  { app.ui.toast('24 counted as D1, 3 not checked'); await T.wait(60); const says = $('hint'), t = $('toast').getBoundingClientRect(), h = says.getBoundingClientRect(), seen = h.height && getComputedStyle(says).visibility !== 'hidden'; ok(says.textContent === 'Is the marked one to be counted? Answer in the panel.' && (!seen || h.bottom <= t.top || h.top >= t.bottom), `a short message, and nothing of the prompt looks out from under it (${seen ? `${Math.round(h.top)} to ${Math.round(h.bottom)}` : 'put by'}, ${Math.round(t.top)} to ${Math.round(t.bottom)})`); await shot(`${tag}-16-said`); $('toast').hidden = true; if (h.height) ok(getComputedStyle(says).visibility === 'visible', 'then the prompt is back'); }
  const steps = app.undoStack.length; await press('yes'); await T.wait(150); const now = () => app.getMarkup(m.id); ok(now().pts.length === 25 && now().alike.open.length === 2, 'yes: a tick more, at once'); await press('no'); await T.wait(150); ok(now().pts.length === 25 && now().alike.open.length === 1, 'no: one place less');
  await press('back'); ok(key('no').getAttribute('aria-pressed') === 'true', 'back: what was said is there'); await press('yes'); await T.wait(100); ok(now().pts.length === 26, 'and can be changed'); await press('done'); await T.wait(300); ok(!app.alike.showing && /26 counted, 1 not checked/.test(toast()), `"${toast()}"`); ok(Math.abs(app.viewer.view.tx - was.tx) < 2 && Math.abs(app.viewer.view.scale - was.scale) < 0.01, 'and back where the person was looking');
  ok(app.undoStack.length === steps + 1, 'one step of undo for all of it'); app.undo(); await T.wait(100); ok(now().pts.length === 24 && now().alike.open.length === 3, 'undo: as before, and the three are open again');
  app.select(m.id); app.alike.resume(now()); await until(() => app.alike.walk); await press('yes'); await T.wait(100); app.undo(); await T.wait(150); ok(app.alike.walk && now().pts.length === 24, 'undo in the middle of it'); await press('back'); ok(key('yes') && key('yes').getAttribute('aria-pressed') === 'false', 'and the place is open again in the panel'); app.alike.close();
});

await part('a count that was partly made by hand', async () => {
  await fresh(); await pick(0, T1.D1[7], [2.8, 0]); const lone = [...run().items.values()].find(e => e.line.kind === 'loose'), beside = [Math.round(lone.box[0] - 7), Math.round(lone.y)]; await press('make'); await T.wait(200);
  const m = counts().find(x => x.page === 0), far = [[1500, 600], [1530, 600], [1560, 600]], own = { color: '#16a34a', size: 1.5, opacity: 0.6, cols: ['', '45.00'] }; app.pushUndo(); Object.assign(m, own); m.pts.push(...far, beside); app.changed(); await pick(0, T1.D1[7], [2.8, 0]);
  ok(run().sum.counted === 24 && run().sum.toCheck === 6 && asks().includes('Counted before, but not found now. 3'), `three ticks where nothing is found are asked about, the one beside a lone code is not asked twice (${sum()}; ${asks()})`); await shot(`${tag}-20-before`);
  const name = panel().querySelector('.al-name input'); type(name, 'Downlight'); await T.wait(40); ok(run().sum.toCheck === 3 && !lineOf('Counted before'), 'under another name it is another count: nothing of the old one is asked'); type(name, 'D1'); await T.wait(40);
  await press('replace'); await T.wait(40); ok(run().sum.toCheck === 3 && !lineOf('Counted before'), 'nor if both stay'); await press('replace'); await T.wait(40);
  await press(inLine('Counted before', 'Yes to all')); await press(inLine('D1 is written there', 'Yes')); ok(run().sum.counted === 28 && /That makes 28, more than the 27 times D1 is written/.test(sum()), `yes: ${sum()}`); await press('make'); await T.wait(200);
  const now = counts().find(x => x.page === 0); ok(now.pts.length === 28 && far.every(p => near(p, now.pts, 0.1)) && near(beside, now.pts, 0.1), 'they stand where they stood'); same(Object.fromEntries(Object.keys(own).map(k => [k, now[k]])), own, 'the new one looks like the old one, and what stands in its columns is there'); app.undo(); await T.wait(100);
  // left out, they go on being asked about: with the count, and the next time
  await pick(0, T1.D1[7], [2.8, 0]); await press('make'); await T.wait(200); const left = counts().find(x => x.page === 0); same([left.pts.length, left.alike.open.filter(o => o.kind === 'old').length], [24, 3], 'left out: with the count as places that are open');
  await pick(0, T1.D1[7], [2.8, 0]); ok(asks().includes('Counted before, but not found now. 3'), 'and asked again the next time'); app.alike.close();
});

await part('places on several sheets, and a tick made by hand since', async () => {
  const m = counts().find(x => x.page === 0), at = m.pts[0], open = m.alike.open; m.alike = { ...m.alike, open: [0, 1, 4].map(page => ({ x: 700, y: 300, kind: 'loose', page, r: 5 })) }; app.changed();
  await go(0); app.setTool('select'); app.alike.resume(m); await until(() => app.alike.walk); await press('no'); await T.wait(150); const now = () => app.getMarkup(m.id); same(now().alike.open.map(o => o.page), [1, 4], 'the same place on three storeys: no closes one of them');
  app.undo(); await T.wait(150); same([now().alike.open.length, app.alike.walk && app.alike.walk.list.filter(e => e.said !== undefined).length], [3, 0], 'undo opens that one again'); app.alike.close();
  m.alike = { ...now().alike, open: [{ x: at[0] + 1, y: at[1] + 1, kind: 'untag', page: 0, r: 5 }] }; app.getMarkup(m.id).alike = m.alike; app.changed(); const n = now().pts.length; app.alike.resume(now()); await until(() => app.alike.walk); await press('yes'); await T.wait(200);
  same([now().pts.length, now().alike.open.length], [n, 0], 'yes, where there is a tick already: one light, one tick');
});

await part('a sheet is turned that has open places on the count of another one', async () => {
  const m = counts().find(x => x.page === 0), { h } = app.doc.pageInfo; m.alike = { ...m.alike, open: [0, 1, 4].map(page => ({ x: 700, y: 300, kind: 'loose', page, r: 5 })) }; app.changed(); const open = () => app.getMarkup(m.id).alike.open.map(o => [o.page, Math.round(o.x), Math.round(o.y)]);
  await go(0); await app.pagesTool.turn(1); await ready(); same(open(), [[0, Math.round(h - 300), 700], [1, 700, 300], [4, 700, 300]], 'its own sheet turned: only the place on that one goes along');
  await go(1); const { h: h1 } = app.doc.pageInfo; await app.pagesTool.turn(1); await ready(); same(open(), [[0, Math.round(h - 300), 700], [1, Math.round(h1 - 300), 700], [4, 700, 300]], 'another sheet turned: the place on it goes along, though the count is on the first one');
});

await part('the first sheet goes, and its count had what is open on others', async () => {
  await fresh(); await pick(0, T1.D1[7], [2.8, 0]); await press('all'); await until(() => run().all && !run().busy, 20000); await press('make'); await T.wait(200); const by = () => counts().filter(m => m.alike).sort((a, b) => a.page - b.page).map(m => [m.page, m.alike.open.map(o => o.page).sort().join(''), (m.alike.missed || []).join()]), was = by();
  // some of its sheets as a drawing of their own: the places are on the sheets as they are numbered there
  const some = async pages => { const asks = window.prompt; window.prompt = () => pages; file = null; app.pagesTool.extract(); await until(() => file); window.prompt = asks; app.ui.closeSheet({ soft: true }); return file.bytes; }, three = await some('5, 1, 8'), two = await some('8, 5');
  await go(0); const ask = window.confirm; window.confirm = () => true; app.pagesTool.remove(); await until(() => app.doc.pageCount === 8); await ready(); window.confirm = ask;
  same([was[0][1].length, by()], [41, [[0, '66' + '7'.repeat(36), 'E103 (a scan)'], [3, '3', '']]], 'only the places of the sheet that is gone are gone; the rest, and what was not searched, is on the next count');
  await app.openBytes('Three.pdf', three); await until(() => app.doc && app.doc.name === 'Three.pdf'); await ready(); const order = [...(await Promise.all([0, 1, 2].map(async i => app.sheets.label(i).number)))]; same([order, by()], [['E101', 'E105', 'E101'], [[0, '00022', 'E103 (a scan)'], [1, '1', '']]], 'pages 1, 5 and 8 on their own: what is open on them, by their new numbers');
  await app.openBytes('Two.pdf', two); await until(() => app.doc && app.doc.name === 'Two.pdf'); await ready(); same(by(), [[0, '011', 'E103 (a scan)']], 'pages 5 and 8: what is open on 8 is on the count of 5');
});

await part('what was added by hand stays when another one is tried', async () => {
  const bad = T8['D5 badly drawn'] || T8['D5 odd'] || Object.values(T8).at(-1); await fresh(); await pick(7, bad[0], [3, 0]); const was = sum(); zoomTo([1500, 700]); await T.wait(80); tap(1500, 700); await T.wait(80);
  ok(sum() === was && run().sum.counted === 3, `it is counted with the two, but it is not drawn like them (${sum()} ${run().sum.counted})`); await press('another'); await until(() => run() && run().note, 6000); ok(run().sum.counted === 17 && [...run().items.values()].filter(e => e.line.kind === 'hand').length === 1, `${sum()} ${foot()}`); app.alike.close();
});

await part('a box, and what is no symbol', async () => {
  await pick(0, T1.D1[0], [2.8, 0]); app.alike.close(); app.alike.start(); zoomTo(T1.EM1[1]); await T.wait(80); const box = async (a, b) => { if (touch) await T.slide([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b]); else T.drag(...a, ...b); }, [x, y] = T1.EM1[1];
  await box([x - 7, y - 7], [x + 7, y + 7]); await until(() => app.alike.showing); ok(app.alike.showing && run().sum.counted === 7, `a box round one finds the same ones (${app.alike.showing ? sum() : toast()})`);
  const empty = async (what, fn, want) => { app.alike.close(); app.alike.start(); $('toast').hidden = true; await fn(); await until(() => toast(), 4000); ok(!app.alike.showing && toast() === want, `${what}: "${toast()}"`); }, word = pc ? 'Click' : 'Tap';
  await empty('empty paper', async () => { zoomTo([1500, 600]); await T.wait(60); tap(1500, 600); }, `No lines there. ${word} the symbol itself, or drag a box round it.`); await empty('a box on empty paper', async () => { await box([1490, 590], [1530, 630]); }, 'No lines in that box.');
  const [a, b] = T1.D1; await empty('a cable', async () => { zoomTo(a); await T.wait(60); tap((a[0] + b[0]) / 2, a[1]); }, `That is a single line. ${word} the symbol itself, or drag a box round it.`);
  // A sheet with millions of steps is not read at all
  app.alike.close(); app.alike.start(); await go(1); const { pdf } = app.doc, real = pdf.getPage.bind(pdf); pdf.getPage = async n => { const p = await real(n); return new Proxy(p, { get: (o, k) => (k === 'getOperatorList' ? async () => ({ fnArray: { length: 3.6e6 }, argsArray: [] }) : k === '_intentStates' ? null : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }); };
  zoomTo(T2.D1[0]); await T.wait(60); tap(T2.D1[0][0] + 2.8, T2.D1[0][1]); await until(() => !$('sheet').hidden && /Too many lines/.test($('sheet').textContent)); ok(/Too many lines to search/.test($('sheet').textContent) && /This sheet has millions of lines\. Count it one by one\./.test($('sheet').textContent), 'too many lines: it says so, and there is no number'); delete pdf.getPage; app.ui.closeSheet({ soft: true });
});

await part('a sheet that lies on its side', async () => {
  const d = await app.PDFLib.PDFDocument.load(await (await fetch('/tests/test-symbols.pdf')).arrayBuffer()), H = d.getPage(0).getHeight(); d.getPage(0).setRotation(app.PDFLib.degrees(90)); await app.openBytes('Turned.pdf', new Uint8Array(await d.save())); await until(() => app.doc && app.doc.name === 'Turned.pdf'); await ready();
  const at = T1.D1.map(([x, y]) => [H - y, x]); await pick(0, at[7], [2.8, 0]); ok(app.alike.showing && run().sum.counted === 24 && at.every(p => near(p, ringsOn(0, 'yes'), 1)), `the same 24, in their places (${app.alike.showing ? sum() : toast()})`); await press('make'); await T.wait(150); ok(at.every(p => near(p, counts().find(m => m.page === 0).pts, 1)), 'and so are the ticks'); await fresh();
});

await part('a scan', async () => {
  await go(2); app.alike.close(); app.alike.start(); const e = T2.EM1[1]; zoomTo(e); await T.wait(150); $('toast').hidden = true; tap(...e); await until(() => /picture/.test(toast())); ok(toast() === 'This sheet is a picture, not lines. Drag a box round one symbol: Redline looks for places that look like it, and you check each one.', `"${toast()}"`);
  const a = [e[0] - 7, e[1] - 4], b = [e[0] + 7, e[1] + 10]; if (touch) await T.slide([a, e, b]); else T.drag(...a, ...b); await until(() => app.alike.showing, 20000); await T.wait(150); const looks = app.alike.showing ? [...run().items.values()] : [];
  ok(looks.length >= T2.EM1.length && T2.EM1.every(p => near(p, looks.map(q => [q.x, q.y]), 8)), `places that look alike (${looks.length}), all ${T2.EM1.length} among them`); ok(app.alike.showing && run().sum.counted === 1 && run().sum.toCheck === looks.length - 1 && /check each one/.test(panel().textContent), `none of them counted unseen (${app.alike.showing && sum()})`); ok(!inLine('Looks alike', 'Yes to all') && !inLine('Looks alike', 'Yes'), 'nor all at once'); await shot(`${tag}-17-scan`); app.alike.close();
});

await part('a box on a scan with nothing in it', async () => {
  await go(2); const e = T2.EM1[1], box = async (a, b, z) => { app.alike.close(); app.alike.start(); zoomTo([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], z); await T.wait(150); $('toast').hidden = true; if (touch) await T.slide([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b]); else T.drag(...a, ...b); await until(() => app.alike.showing || toast(), 20000); };
  await box([1500, 600], [1540, 640], 2); ok(!app.alike.showing && toast() === 'No lines in that box.', `empty paper: "${toast()}"${app.alike.showing ? sum() : ''}`);
  await box([e[0] - 1, e[1] - 1], [e[0] + 1, e[1] + 1], 14); ok(!app.alike.showing && toast() === 'Drag the box a little wider, so that more of the symbol is in it.', `a very small box: "${toast()}"${app.alike.showing ? sum() : ''}`);
});

await part('Esc, one thing after the other', async () => {
  await pick(0, T1.D1[7], [2.8, 0]); await press('check'); const esc = async () => { await hand.key('Escape'); await T.wait(120); }; await esc(); ok(app.alike.showing && !app.alike.walk, 'first the check'); await esc(); ok(!app.alike.showing && app.tool === 'alike', 'then the search'); await esc(); ok(app.tool === 'select', 'then the tool');
});
app.ui.deliver = deliver;
