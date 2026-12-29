// The Replies panel: the conversation on a markup, one's own words changed and taken back, whose turn it is and the way to the next one, what was
// typed and not sent, and the way through the PDF and back. The file was answered in Redline and in Revu 21; every name and word in it is invented.
//   node tests/drive.mjs tests/features/replies.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), $ = id => document.getElementById(id), $$ = s => [...document.querySelectorAll(s)], L = app.PDFLib, N = L.PDFName, S = L.PDFString;
const { pc, phone } = app.look, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `replies-${app.look.name}${app.look.tall && !phone ? '-tall' : ''}${pc && innerWidth > 1500 ? '-wide' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(80); };
const rp = () => document.querySelector('.rp'), seen = e => !!e && e.getClientRects().length > 0, words = (at = rp()) => (seen(at) ? at.innerText.replace(/\s+/g, ' ').trim() : '');
const press = async e => { if (!e) throw new Error('nothing there to press'); e.scrollIntoView({ block: 'nearest' }); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(90); };
const button = (text, at = rp()) => [...at.querySelectorAll('button')].find(b => seen(b) && [b.textContent.trim(), b.getAttribute('aria-label')].includes(text));
const type = async (e, text) => { e.focus(); e.value = text; e.dispatchEvent(new Event('input', { bubbles: true })); await T.wait(40); };
const get = id => app.getMarkup(id), notes = () => [...rp().querySelectorAll('.rv-note')], said = () => [...rp().querySelectorAll('.rv-note .rv-text')].map(e => e.textContent), toast = () => ($('toast').hidden ? '' : $('toast').innerText.replace(/\s+/g, ' ').trim());
const close = async () => { app.ui.closeSheet(); app.ui.closePop(); app.menu.close(); app.select(null); $('toast').hidden = true; await T.wait(60); };
const part = async (what, fn) => { log(`--- ${what}`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (app.editing) app.commitEdit(); await close(); } };
const openPdf = async (name, bytes) => { await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name); await ready(); };
const wipe = async name => { for (const d of await store.listDocs()) await app.removeStored(d.id); app.ui.closeSheet(); for (const k of ['me', 'jobs']) delete app.prefs[k]; app.savePrefs(); if (name) app.me.set({ name }); };
const file = new Uint8Array(await (await fetch('/tests/revu-reply.pdf')).arrayBuffer()), CALL = 'CALLOUTCLOSEDXXX', LOCK = 'SQUARELOCKEDXXXX', small = [];
const annots = d => d.getPages().flatMap((p, i) => { const a = p.node.Annots(); return a ? a.asArray().map(r => ({ page: p, i, r, d: d.context.lookup(r) })) : []; });
const named = (d, id) => annots(d).find(a => { const n = a.d.lookup(N.of('NM')); return n && n.decodeText && n.decodeText() === id; });
/** The file with something more said in it, as Revu writes it: [the markup, by whom, the words, the day of December]. */
const withMore = async (list, bytes = file) => {
  const d = await L.PDFDocument.load(bytes);
  for (const [to, by, text, day] of list) { const a = named(d, to), at = S.of(`D:202612${String(day).padStart(2, '0')}120000+11'00'`); a.page.node.addAnnot(d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Text', Name: 'Note', F: 30, C: [1, 1, 0], IRT: a.r, T: S.of(by), Contents: S.of(text), Subj: S.of('Re: Markup'), CreationDate: at, M: at, NM: S.of(`MORE${day}${text.length}`), Rect: [10, 10, 28, 30], P: a.page.ref }))); }
  return d.save({ useObjectStreams: false });
};
const measure = () => { const least = pc ? 24 : 44; for (const e of rp().querySelectorAll('button, input, textarea, select')) { const r = e.getBoundingClientRect(); if (r.width && (r.height < least - 0.5 || r.width < least - 0.5)) small.push(`${e.id || e.textContent.trim() || e.getAttribute('aria-label')} ${Math.round(r.width)} x ${Math.round(r.height)}`); } const s = rp().closest('.sheet-body'); if (s.scrollWidth > s.clientWidth + 1) small.push(`runs off the side: ${words().slice(0, 40)}`); };
app.prefs.tabClosed = true;
ok(app.replies.ready === true, 'the panel is there');

await part('The name is asked for once, where it is needed', async () => {
  await wipe(); await openPdf('answered.pdf', file); await app.replies.open(get(CALL)); await until(rp);
  const name = () => rp().querySelector('#me-name'); ok(name() && $('rp-text') && !words().includes('As '), 'no name yet: it is asked for above the box to answer in'); ok(/Asked once\. Others see it in Revu/.test(words()), 'and why');
  ok(!!button('A. Colleague') && !!button('Sample Author'), 'names in the drawing are offered'); ok(!notes().some(n => n.querySelector('button')), 'without a name nothing is one\'s own'); measure(); await shot(`${tag}-first`);
  ok(button('Reply').disabled, 'nothing typed: nothing to send'); await type($('rp-text'), 'Cable is 4 x 16 mm².'); await press(button('Reply'));
  ok(!get(CALL).talk && document.activeElement === name() && $('rp-text').value === 'Cable is 4 x 16 mm².', 'without a name nothing is written, the cursor goes there, and the words stay');
  await type(name(), 'M. Tester'); const steps = app.undoStack.length; await press(button('Reply'));
  ok(app.me.name === 'M. Tester' && !name() && said().at(-1) === 'Cable is 4 x 16 mm².' && $('rp-text').value === '', 'written; the name is kept and not asked for again'); ok(app.undoStack.length === steps + 1 && !app.drafts.list().length, 'one step of Undo, and nothing is left unsent');
  ok(/^M\. Tester \(you\) \d+ \w{3} \d{4}, \d+:\d\d [AP]M Cable is 4 x 16 mm²\. Change Delete$/.test(words(notes().at(-1))), `by whom and when: ${words(notes().at(-1))}`); ok(app.revu.isGhost(get(CALL)), 'the markup itself is the original still');
  ok(/As M\. Tester Change/.test(words()) && /Your reply goes into the PDF when you save it\. Send them that PDF so that they see it\./.test(words()), 'under whose name, and how others get to see it'); await shot(`${tag}-sent`);
  { const s = $('rp-status'), l = s.labels[0], t = l && l.firstElementChild.getBoundingClientRect(), b = s.getBoundingClientRect(); ok(l && l.firstElementChild.textContent === 'Status' && t.right <= b.left && t.top >= b.top && t.bottom <= b.bottom, 'the list of statuses says what it is, in front of it'); }
  ok(/^\d+ to answer Next one/.test(words()) && /Callout Sample Author, 5 Jan 2026, 9:18 AM Confirm the cable size here/.test(words()), 'on top how many are left; then what it is about');
  // Another name, on the spot.
  await press(button('Change your name')); ok(name() && name().value === 'M. Tester', 'Change brings the field back'); measure(); await type(name(), 'M. Testers'); await press(button('Cancel')); ok(app.me.name === 'M. Tester' && !name(), 'Cancel leaves the name');
  await press(button('Change your name')); await type(name(), 'B. Builder'); await press(button('Done')); ok(app.me.name === 'B. Builder' && /As B\. Builder/.test(words()), 'Done takes the other one'); app.me.set({ name: 'M. Tester' });
});

await part('What was said, by whom, to whom', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); await app.replies.open(get(CALL)); await until(rp);
  ok(said().length === 4 && [...rp().querySelectorAll('.rv-note .rv-state')].map(e => e.textContent).join() === 'Completed', `four replies, and the status between them (${said().length})`);
  ok(words(notes()[4]).includes('to M. Tester: Reply 1, changed: the cable is 4 x 25 mm²') && !notes().slice(0, 4).some(n => /^\S.* to M/.test(words(n)) && n.querySelector('.rp-to')), 'an answer to an answer says to whose');
  ok(!notes().some(n => /, changed/.test(words(n.querySelector('.rv-who')))), 'nothing that came out of Revu is called changed');
  ok(notes().filter(n => n.querySelector('button')).length === 1 && words(notes()[0]).startsWith('M. Tester (you)'), 'Change and Delete stand only under one\'s own'); measure(); await shot(`${tag}-talk`); rp().closest('.sheet-body').scrollTop = 0; await shot(`${tag}-talk-top`);
  // The panel follows the pick.
  app.select('STAMPTURNEDXXXXX'); await T.wait(80); ok(/Stamp Sample Author/.test(words()) && !said().length, 'it follows what is picked'); app.select(CALL); await T.wait(80); ok(said().length === 4, 'and back');
});

await part('Changing one\'s own, taking it back', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); await app.replies.open(get(CALL)); await until(rp); const first = said()[0];
  await press(button('Change', notes()[0])); const box = $('rp-change'); ok(box && box.value === first && document.activeElement === box, 'its words, to be changed where they stand'); measure();
  await hand.key('x'); await T.wait(120); ok($('rp-change') === box && document.activeElement === box && box.value === `${first}x`, 'and the box stays the same one from the first letter on: an iPad would put its keyboard away'); await type(box, 'See E501 rev B.'); await shot(`${tag}-change`);
  app.select('STAMPTURNEDXXXXX'); await T.wait(80); app.select(CALL); await T.wait(80); ok($('rp-change') && $('rp-change').value === 'See E501 rev B.' && app.drafts.list().length === 1, 'gone to another markup and back: they are there still, and count as words that are not sent');
  const steps = app.undoStack.length; await press(button('Save')); ok(said()[0] === 'See E501 rev B.' && /, changed$/.test(notes()[0].querySelector('.rv-who span').textContent) && app.undoStack.length === steps + 1, 'saved, and it says changed'); ok(said().length === 4, 'the rest is as it was');
  app.undo(); app.select(CALL); await T.wait(80); ok(said()[0] === first, 'Undo'); app.redo(); app.select(CALL); await T.wait(80); ok(said()[0] === 'See E501 rev B.', 'Redo');
  await press(button('Change', notes()[0])); await type($('rp-change'), 'Not this'); await press(button('Cancel')); ok(said()[0] === 'See E501 rev B.' && !$('rp-change'), 'Cancel'); app.select(null); await T.wait(60); app.select(CALL); await T.wait(80); ok(!$('rp-change'), 'and it stays closed');
  await press(button('Delete', notes()[0])); ok(said().length === 3 && toast() === 'Reply deleted. Undo brings it back.', `deleted: "${toast()}"`); app.undo(); app.select(CALL); await T.wait(80); ok(said().length === 4 && said()[0] === 'See E501 rev B.', 'and Undo brings it back');
  // One written here says so as well, once others may have read it: not when a slip of the pen is put right at once.
  app.replies.say(get(CALL), 'Is it so?'); await T.wait(80); const own = () => notes().at(-1), tells = () => own().querySelector('.rv-who span').textContent; await press(button('Change', own())); await type($('rp-change'), 'It is so.'); await press(button('Save')); ok(said().at(-1) === 'It is so.' && !/changed/.test(tells()), 'put right at once: nothing to tell');
  { const D = Date, off = 3 * 36e5; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } }; try { await press(button('Change', own())); await type($('rp-change'), 'It is not so.'); await press(button('Save')); } finally { window.Date = D; } } ok(said().at(-1) === 'It is not so.' && /, changed$/.test(tells()), `changed three hours later: ${tells()}`); app.undo(); app.undo(); app.undo(); app.select(CALL); await T.wait(80);
  // Two of one's own, both being changed: the cursor goes to the one that was asked for, and stays with it.
  app.replies.say(get(CALL), 'And the second.'); await T.wait(80); await press(button('Change', notes()[0])); await type($('rp-change'), 'The first, half do'); const two = notes().at(-1); await press(button('Change', two)); const low = () => notes().at(-1).querySelector('textarea'); ok(low() && document.activeElement === low(), 'one is half changed, and Change under another: the cursor is in that one');
  await type(low(), 'And the second, changed.'); app.setStatus(get(CALL), 'Accepted'); await T.wait(120); const b2 = [...rp().querySelectorAll('.rv-note textarea')]; ok(b2.length === 2 && document.activeElement === b2[1] && b2[0].value === 'The first, half do' && b2[1].value === 'And the second, changed.', 'and stays there when something else changes'); await press(button('Save', b2[1].closest('.rv-note'))); ok(said().includes('And the second, changed.') && $('rp-change').value === 'The first, half do', 'each is saved by itself'); await press(button('Cancel')); app.undo(); app.undo(); app.undo(); app.select(CALL); await T.wait(80);
  // Nobody changes the words of somebody else, not even by a way round the buttons.
  app.me.set({ name: 'A. Colleague' }); await T.wait(80); ok(notes().filter(n => n.querySelector('button')).map(n => words(n.querySelector('b'))).join() === 'A. Colleague (you)', 'under another name another one is one\'s own');
  await press(button('Change', notes()[1])); const open = $('rp-change'); await type(open, 'Words put into a mouth'); app.me.set({ name: 'M. Tester' }); app.me.also = []; await T.wait(120); ok(!$('rp-change') || !notes()[1].contains($('rp-change')), 'the name changed while the box was open: it is shut'); ok(said()[1] === 'Reply 2, by somebody else: agreed.', 'and nothing was changed');
});

await part('With the keys alone', async () => {
  if (!pc) return;                                   // on the glass there is no Tab, and a cursor in the box would bring up the keyboard
  await wipe('M. Tester'); await openPdf('keys.pdf', file); await hand.key('Alt+N'); await until(() => rp() && $('rp-text')); const id = app.sel, on = () => document.activeElement, own = t => notes().at(-1).contains(on()) && on().textContent === t;
  await hand.key('Shift+F10'); await until(() => /Reply/.test(on().textContent)); await hand.key('Enter'); await until(() => on() === $('rp-text')); ok(app.sel === id, 'the markup Alt+N went to, its menu, Reply: the cursor is in the box');
  for (const k of 'ok') await hand.key(k); await hand.key('Tab'); await hand.key('Enter'); await T.wait(90); ok(said().at(-1) === 'ok' && on() === $('rp-text'), 'sent with the button: the cursor is back in the box, Tab does not lead away to another markup');
  await hand.key('Shift+Tab'); await hand.key('Shift+Tab'); ok(own('Change'), 'back to what was said'); await hand.key('Enter'); await hand.key('s'); await hand.key('Tab'); await hand.key('Enter'); await T.wait(90); ok(said().at(-1) === 'oks' && own('Change'), 'changed and saved: the cursor stays with that reply');
  await hand.key('Enter'); await hand.key('Tab'); await hand.key('Tab'); await hand.key('Enter'); await T.wait(90); ok(own('Change'), 'and after Cancel'); await hand.key('Tab'); await hand.key('Enter'); await T.wait(90); ok(on() === $('rp-text') && app.sel === id && !(get(id).talk || []).length, 'deleted: in the box again, and the same markup is picked');
  button('Change your name').focus(); await hand.key('Enter'); await hand.key('Enter'); await T.wait(90); ok(on() === $('rp-text') && app.me.name === 'M. Tester', 'after the name as well');
});

await part('With the keyboard on the glass', async () => {
  if (!phone) return;
  // The keyboard takes half of the phone: 245 px are left for the panel. What is typed and the button that goes with it are seen together.
  await wipe('M. Tester'); await openPdf('glass.pdf', file); await app.replies.open(get(CALL)); await until(() => rp() && $('rp-text')); await T.wait(300); const card = rp().closest('.sheet-card'), body = rp().closest('.sheet-body');
  const both = (e, b) => { const r = body.getBoundingClientRect(), t = Math.max(r.top, rp().querySelector('.rp-top').getBoundingClientRect().bottom), p = e.getBoundingClientRect(), q = b.getBoundingClientRect(); return p.top >= t - 1 && q.bottom <= r.bottom + 1 ? '' : `${Math.round(p.top)} to ${Math.round(q.bottom)} in ${Math.round(t)} to ${Math.round(r.bottom)}`; };
  try {
    await press($('rp-text')); card.style.maxHeight = '245px'; dispatchEvent(new Event('resize')); await T.wait(80); ok(!both($('rp-text'), button('Reply')), `the box and Reply, once the keyboard is up ${both($('rp-text'), button('Reply'))}`);
    await type($('rp-text'), 'Agreed.\n'.repeat(9)); ok(!both($('rp-text'), button('Reply')) && $('rp-text').scrollHeight > $('rp-text').clientHeight, `also with many lines, which scroll in the box ${both($('rp-text'), button('Reply'))}`); await shot(`${tag}-glass`); await press(button('Reply'));
    await press(button('Change', notes().at(-1))); await type($('rp-change'), 'Agreed.\n'.repeat(8)); ok(!both($('rp-change'), button('Save')), `the same where a reply is changed ${both($('rp-change'), button('Save'))}`); await press(button('Cancel'));
  } finally { card.style.maxHeight = ''; dispatchEvent(new Event('resize')); }
});

await part('One\'s own under another spelling', async () => {
  await wipe('M. Tester'); await openPdf('spelt.pdf', await withMore([['TEXTBOXPLAINXXXX', 'Tester, M', 'Sent on Monday, is it right?', 23]])); const id = 'TEXTBOXPLAINXXXX', m = get(id);
  if (!m) return ok(false, `the markup ${id} is not there`);
  ok(app.replies.waits(m), 'the last words are of a Tester, M: for M. Tester it is his turn'); const left = app.replies.waiting().length; await app.replies.open(); await until(rp);
  ok(/^Is “Tester, M” you\? Yes No/.test(words()), `asked on top of the overview: ${words().slice(0, 90)}`); measure(); await shot(`${tag}-you`); await press(button('Yes'));
  ok(app.me.also.join('|') === 'Tester, M' && !app.replies.waits(get(id)) && app.replies.waiting().length === left - 1 && !/Is “/.test(words()), 'Yes: his own words, his turn no longer, and not asked again');
  await app.replies.open(get(id)); await T.wait(120); ok(notes().length === 1 && !!button('Change', notes()[0]) && /\(you\)/.test(words(notes()[0])), 'he can change them'); await press(button('Change', notes()[0])); await type($('rp-change'), 'Sent on Tuesday.'); await press(button('Save')); ok(said().join() === 'Sent on Tuesday.', 'and does');
});

await part('Words that are not sent', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); const id = app.doc.id; await app.replies.open(get(CALL)); await until(rp); const box = $('rp-text'); if (pc) ok(document.activeElement === box, 'on a PC the cursor is in the box'); else ok(document.activeElement !== box, 'on the glass no keyboard comes up by itself');
  if (pc) { for (const k of 'agreed') await hand.key(k); await T.wait(60); ok(box.value === 'agreed' && app.drafts.get(`reply:${CALL}`) === 'agreed', 'typed with the keys: kept at every letter'); }
  await type(box, 'Agreed, changed to 25 mm²'); box.setSelectionRange(3, 3);
  app.setStatus(get(CALL), 'Accepted'); app.me.set({ firm: 'Example Engineers' }); app.changed(); await T.wait(120); ok($('rp-text') === box && document.activeElement === box && box.selectionStart === 3, 'whatever else changes, the box, the cursor and the words stay under the hand');
  app.select('STAMPTURNEDXXXXX'); await T.wait(100); ok($('rp-text').value === '', 'another markup has a box of its own'); await type($('rp-text'), 'For the stamp'); await app.goPage(1); await T.wait(500); app.select(CALL); await T.wait(100); ok($('rp-text').value === 'Agreed, changed to 25 mm²', 'another markup, another sheet: they are there');
  await openPdf('other.pdf', await (async () => { const d = await L.PDFDocument.create(); d.addPage([842, 595]); return d.save(); })()); await app.openStored(id); await ready(); ok(app.drafts.list().length === 2, 'another tab'); if (!pc) app.replies.open(); await app.replies.open(); await until(rp); await T.wait(100);
  ok(/^2 replies not finished Show the first/.test(words()), `the overview says so: ${words().slice(0, 60)}`); app.drafts.set('reply:STAMPTURNEDXXXXX', ''); await T.wait(100); ok(/^1 reply not finished Show it/.test(words()), 'and with one'); measure(); await shot(`${tag}-unsent`);
  await press(button('Show it')); await T.wait(700); ok(app.sel === CALL && $('rp-text').value === 'Agreed, changed to 25 mm²', 'Show it: there they are');
  await app.saveNow(); const frame = document.createElement('iframe'); frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; frame.src = '/'; document.body.append(frame); const A = () => frame.contentWindow && frame.contentWindow.redline; await until(() => A() && A().drafts && A().doc && A().doc.name === 'answered.pdf' && A().doc.pageInfo, 15000); A().replies.open(A().getMarkup(CALL)); await T.wait(900);
  ok(frame.contentDocument.getElementById('rp-text') && frame.contentDocument.getElementById('rp-text').value === 'Agreed, changed to 25 mm²', 'after a restart'); frame.remove(); await T.wait(60);
  // Export asks, and sends them itself.
  await close(); app.ui.exportSheet(); await until(() => !$('sheet').hidden && [...$('sheet').querySelectorAll('.choice')].length); await press([...$('sheet').querySelectorAll('.choice')].find(b => /^Editable/.test(b.textContent))); await until(() => /not finished/.test($('sheet').querySelector('h2').textContent)); ok(/1 reply is not finished/.test(words($('sheet'))) && /“Agreed, changed to 25 mm²”/.test(words($('sheet'))), 'Export asks first');
  await press(button('Show it', $('sheet'))); await until(() => seen($('rp-text'))); ok(app.sel === CALL && $('rp-text').value === 'Agreed, changed to 25 mm²', 'Show it brings the panel'); app.ui.closeSheet();
  app.ui.exportSheet(); await until(() => !$('sheet').hidden && [...$('sheet').querySelectorAll('.choice')].length); await press([...$('sheet').querySelectorAll('.choice')].find(b => /^Editable/.test(b.textContent))); await until(() => !!button('Add it and go on', $('sheet'))); await press(button('Add it and go on', $('sheet'))); await until(() => $('sheet').querySelector('h2').textContent === 'Ready'); ok(get(CALL).talk.length === 1 && get(CALL).talk[0].text === 'Agreed, changed to 25 mm²' && !app.drafts.list().length, 'or sends it, and goes on');
  await close(); await app.replies.open(get(CALL)); await until(rp); ok($('rp-text').value === '', 'the box is empty then');
  if (pc) { await type($('rp-text'), 'Sent with the keys'); await hand.key('Ctrl+Enter'); await T.wait(80); ok(said().at(-1) === 'Sent with the keys', 'Ctrl+Enter sends'); await type($('rp-text'), 'One line'); $('rp-text').setSelectionRange(8, 8); await hand.key('Enter'); await T.wait(60); ok($('rp-text').value.startsWith('One line\n') && said().at(-1) === 'Sent with the keys', 'Enter alone is a new line'); }
});

await part('A change that was typed and not saved', async () => {
  const LINE = 'The cable is 4 x 35 mm².', kept = () => $('rp-change') && $('rp-change').value, head = () => $('sheet').querySelector('h2').textContent;
  const half = async () => { await app.replies.open(get(CALL)); await until(rp); await press(button('Change', notes()[0])); await type($('rp-change'), LINE); await close(); };
  const editable = async () => { app.ui.exportSheet(); await until(() => $$('#sheet .choice').length); await press($$('#sheet .choice').find(b => /^Editable/.test(b.textContent))); await until(() => /not finished|^Ready$/.test(head())); };
  await wipe('M. Tester'); await openPdf('answered.pdf', file); await half(); const now = () => app.replies.talk(get(CALL))[0].text, was = now();
  await app.replies.open(); await until(rp); await T.wait(80); ok(/^1 reply not finished Show it/.test(words()), `the overview says so: ${words().slice(0, 40)}`);
  if (button('Show it')) await press(button('Show it')); await T.wait(400); ok(kept() === LINE && (!pc || document.activeElement === $('rp-change')), 'Show it brings the box it stands in'); await close();
  await editable(); ok(/1 reply is not finished/.test(words($('sheet'))) && words($('sheet')).includes(`“${LINE}”`), `Export asks first: ${words($('sheet')).slice(0, 90)}`);
  if (button('Leave it out', $('sheet'))) await press(button('Leave it out', $('sheet'))); await until(() => head() === 'Ready'); ok(now() === was && app.drafts.list().length === 1, 'left out: the reply is as it was, and the words are kept'); await close(); await editable(); ok(head() === 'Ready', 'the same words are asked about once'); await close();
  await app.replies.open(get(CALL)); await until(rp); await type($('rp-change'), 'The cable is 4 x 50 mm².'); await close(); await editable(); if (button('Add it and go on', $('sheet'))) await press(button('Add it and go on', $('sheet'))); await until(() => head() === 'Ready');
  ok(now() === 'The cable is 4 x 50 mm².' && get(CALL).talk.length === 1 && !get(CALL).talk[0].id && !app.drafts.list().length, 'or sent: the reply itself is changed, and there is none beside it'); await close();
  // Somebody else sits down at the device: what was half changed is not theirs to send.
  await half(); app.me.set({ name: 'B. Builder' }); app.prefs.me = {}; await T.wait(80); ok(!app.drafts.list().length, 'for somebody else there is nothing to send'); await editable(); ok(head() === 'Ready' && now() === 'The cable is 4 x 50 mm².', 'and nothing is asked'); await close(); app.me.set({ name: 'M. Tester' }); ok(app.drafts.list().length === 1, 'the words are kept for whoever typed them');
});

await part('A change that was typed, and a newer copy of the PDF', async () => {
  const LINE = 'The cable is 4 x 35 mm².', MINE = 'UDMDOEXADVRLIHVU';
  const anew = async fn => { const d = await L.PDFDocument.load(file); d.setTitle(`newer ${Math.random()}`); fn(d); return d.save({ useObjectStreams: false }); };
  /** The reply under another number, as after a program that writes the whole file anew. */
  const numbers = d => { const a = named(d, MINE), l = a.page.node.Annots(), c = d.context.register(a.d); l.set(l.asArray().indexOf(a.r), c); for (const x of annots(d)) if (x.d.get(N.of('IRT')) === a.r) x.d.set(N.of('IRT'), c); };
  const taken = d => { const a = named(d, MINE), l = a.page.node.Annots(); l.remove(l.asArray().indexOf(a.r)); for (const x of annots(d)) if (x.d.get(N.of('IRT')) === a.r) x.d.set(N.of('IRT'), a.d.get(N.of('IRT'))); };
  const cases = [['the same markups', () => {}, 1], ['other numbers', numbers, 1], ['its words changed in Revu', d => { numbers(d); named(d, MINE).d.set(N.of('Contents'), S.of('As typed in Revu')); }, 1], ['the reply is gone', taken, 2]];
  for (const [what, fn, stays] of cases) {
    await wipe('M. Tester'); await openPdf('answered.pdf', file); await app.replies.open(get(CALL)); await until(rp); await press(button('Change', notes()[0])); await type($('rp-change'), LINE); await close();
    await app.saveNow(); await app.openBytes('answered.pdf', await anew(fn), { modified: Date.now() + 1000 }); await ready(); const there = (await store.listDocs()).length, said = toast();
    if (stays === 2) { ok(there === 2 && !Object.keys(app.doc.drafts || {}).length && /The older one stays as well/.test(said), `${what}: the older copy stays, with the words (${there}): ${said}`); await close(); continue; }
    await app.replies.open(get(CALL)); await until(rp); const e = $('rp-change'); ok(there === 1 && !!e && e.value === LINE && e.closest('.rv-note') === notes()[0], `${what}: the words are under the same reply of the newer copy (${there}, ${e && e.value})`); await close();
  }
});

await part('Whose turn, and the way to the next', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); const n = app.replies.waiting().length; await app.replies.open(); await until(rp); await T.wait(80);
  ok(n === 9 && !!button('To answer 9') && /Provide a second outlet/.test(words()) && !/Next one/.test(words()), `nothing is picked: those that wait, ${n}`); ok(new RegExp(`${pc ? 'Click' : 'Tap'} a markup on the drawing to read what was said about it, or to reply\\.`).test(words()), 'and what else can be done'); measure(); await shot(`${tag}-overview`);
  await press(button('With replies 4')); ok(button('With replies 4').getAttribute('aria-pressed') === 'true' && rp().querySelectorAll('.rp-row').length === 4 && /R\. Viewer: Typed in Revu 21: an answer to Reply 1\./.test(words()), `those with replies: ${rp().querySelectorAll('.rp-row').length}`); measure(); await shot(`${tag}-with`);
  await press(rp().querySelector('.rp-row')); await T.wait(500); ok(app.sel && app.replies.count(get(app.sel)) > 0 && said().length > 0, 'a row brings the markup and what was said about it');
  // From the top of the first sheet to the end.
  await close(); await app.goPage(0); await T.wait(400); const was = []; await app.replies.next(); await until(rp); for (let i = 0; i < n; i++) { was.push(app.sel); ok(app.replies.waits(get(app.sel)) && app.doc.pageIndex === get(app.sel).page, `${i + 1}: ${app.report.wordsOf(get(app.sel)).replace(/\s+/g, ' ').slice(0, 30)}`); if (i < n - 1) await app.replies.next(); }
  const at = was.map(id => { const b = app.shapesOf(get(id)).bbox; return [get(id).page, b.y, b.x]; }); ok(new Set(was).size === n && at.every((a, i) => !i || a[0] > at[i - 1][0] || (a[0] === at[i - 1][0] && a[1] >= at[i - 1][1])), 'each once, sheet by sheet and from the top'); await shot(`${tag}-next`);
  await app.replies.next(); ok(app.sel === was[0], 'after the last comes the first that still waits');
  app.setStatus(get(was[0]), 'Accepted'); ok(app.replies.waiting().length === n - 1, 'a status is an answer'); for (const id of was.slice(1, -1)) app.replies.say(get(id), 'Done.'); await T.wait(80); ok(app.replies.waiting().length === 1 && /^1 to answer/.test(words()), 'so is a reply');
  await press(rp().querySelector('#rp-next')); await T.wait(600); ok(app.sel === was.at(-1), 'to the last one'); await press(rp().querySelector('#rp-next')); ok(toast() === 'This is the last one to answer', `and from there: "${toast()}"`);
  await type($('rp-text'), 'Level is 3.2'); await press(button('Reply')); ok(/^Nothing left to answer/.test(words()), 'answered: nothing left'); $('toast').hidden = true; await app.replies.next(); ok(toast() === 'Nothing left to answer', 'said as well when it is asked for'); await shot(`${tag}-nothing-left`);
});

if (pc) await part('Alt+N, also while words are being typed', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); await hand.key('Alt+N'); await until(rp); await T.wait(300); const a = app.sel; ok(a && app.replies.waits(get(a)), 'to the first'); await type($('rp-text'), 'Half a word'); await hand.key('Alt+N'); await T.wait(400);
  ok(app.sel !== a && app.replies.waits(get(app.sel)) && app.drafts.get(`reply:${a}`) === 'Half a word' && $('rp-text').value === '', 'to the next, and what was typed is kept'); const two = []; for (let i = 0; i < 3; i++) hand.key('Alt+N'); await T.wait(1500); two.push(app.sel); ok(app.replies.waits(get(two[0])) && app.ui.panel === 'replies', 'pressed quickly, it keeps up');
});

await part('Locked in Revu', async () => {
  await wipe('M. Tester'); const locked = await withMore([[LOCK, 'A. Colleague', 'Keep this one where it is', 20], [LOCK, 'M. Tester', 'Will do', 21]]); await openPdf('locked.pdf', locked); ok(!get(LOCK) && app.doc.lockedTalk.length === 1, 'a locked markup is part of the page');
  await app.replies.open(); await until(rp); await press(button('With replies 5')); const row = [...rp().querySelectorAll('.rp-row')].find(b => b.querySelector('.rp-lock')); ok(row && /Box M\. Tester: Will do/.test(words(row)) && row.querySelector('[aria-label="Locked"]'), `it stands among those with replies, with a lock: ${words(row)}`); await shot(`${tag}-locked-row`);
  await press(row); await T.wait(600); ok(said().join('|') === 'Keep this one where it is|Will do' && !$('rp-text') && !notes().some(x => x.querySelector('button')), 'what was said can be read, and that is all'); ok(/Locked in Revu: you cannot reply to it here\. Unlock it in Revu, or put a callout beside it\./.test(words()), 'and why');
  const ring = document.querySelector('#lockedring rect'), r = ring.getBoundingClientRect(), l = app.doc.lockedTalk[0].rect, p = T.c(l.x, l.y); ok(Math.abs(r.left - p[0]) < 12 && Math.abs(r.top - p[1]) < 12, 'a line round it says which one'); measure(); await shot(`${tag}-locked`);
  await press(button('Back')); ok(!!button('With replies 5') && !document.querySelector('#lockedring rect'), 'and back to the list'); await press([...rp().querySelectorAll('.rp-row')].find(b => b.querySelector('.rp-lock'))); await T.wait(300); app.select(CALL); await T.wait(100); ok(said().length === 4 && !document.querySelector('#lockedring rect'), 'a pick goes before it');
});

await part('Every way to it', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); const there = async what => { const good = await until(() => seen(rp()) && app.sel === CALL && said().length === 4, 2500); ok(good, what); app.ui.closeSheet(); app.ui.closePop(); app.menu.close(); await T.wait(80); };
  const bar = text => $$('#props button').find(b => seen(b) && (b.textContent.trim().startsWith(text) || (b.getAttribute('aria-label') || '').startsWith(text)));
  app.select(CALL); await T.wait(120);
  if (phone) { await press(bar('Status')); await there('phone: the status button opens it'); }
  else if (app.look.pad && app.look.tall) { await press(bar('Status')); await T.wait(120); await shot(`${tag}-status`); await press(button('4 replies', $('pop'))); await there('iPad upright: Status, then the small list'); }
  else { await press(bar('4 replies')); await there('the bar: 4 replies'); app.select('STAMPTURNEDXXXXX'); await T.wait(120); ok(!!bar('Reply'), 'and Reply on one nobody said anything about'); }
  app.select(CALL); await T.wait(80); const b = app.shapesOf(get(CALL)).bbox, [x, y] = T.c(b.x + b.w * 0.6, b.y + 12); if (pc) document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 })); else await T.hold(b.x + b.w * 0.6, b.y + 12, 700); await T.wait(200);
  const row = $$('[role="menuitem"]').find(e => seen(e) && e.textContent.trim().startsWith('Reply')); if (row) { await press(row); await there('right-click or hold, Reply'); } else ok(false, 'no Reply in the list of a markup');
  if (!phone) { const strip = $$('#side button').find(e => (e.getAttribute('aria-label') || e.title || e.textContent).trim().startsWith('Replies')); app.select(CALL); await press(strip); await there('the strip'); app.table.toggle(true); await until(() => document.querySelector('.tl-rep')); await T.wait(200); app.select(CALL); await T.wait(300); const cell = $$('.tl-rep').find(e => seen(e) && /4/.test(e.textContent)); if (cell) { await press(cell); await there('the cell in the table'); } else log('the table has no column for replies at this width'); app.table.toggle(false); }
  app.report.open(); await until(() => document.querySelector('#sheet .rp-next')); await press(document.querySelector('#sheet .rp-next button')); await until(() => seen(rp()), 3000); ok(seen(rp()) && app.replies.waits(get(app.sel)), 'the list of markups: Next one');
});

if (phone) await part('On the phone the markup is seen above the panel', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file);
  for (const id of ['STAMPTURNEDXXXXX', CALL, 'TEXTBOXPLAINXXXX', 'SQUAREFILLEDXXXX']) { if (!get(id)) { log('not there', id); continue; } await close(); app.viewer.fit(); await app.replies.open(get(id)); await T.wait(600); const b = app.shapesOf(get(id)).bbox, y = T.c(b.x + b.w / 2, b.y + b.h / 2)[1], card = document.querySelector('.sheet-card').getBoundingClientRect(); ok(y > 50 && y < card.top - 10, `${id}: at ${Math.round(y)}, the panel begins at ${Math.round(card.top)}`); }
  app.pushUndo(); get(CALL).box.ax += 20; app.changed(); await app.replies.open(get(CALL)); await T.wait(300); ok(!!button('Put it back as it was in the file'), 'one that was changed can be put back from here'); measure(); await shot(`${tag}-changed`); await press(button('Put it back as it was in the file')); ok(app.revu.isGhost(get(CALL)) && !button('Put it back as it was in the file'), 'and is');
});

await part('A status from the panel', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); await app.replies.open(get('SQUAREFILLEDXXXX')); await until(rp); const list = $('rp-status'); ok([...list.options].map(o => o.textContent).join() === 'No status,Accepted,Rejected,Cancelled,Completed', `the five: ${[...list.options].map(o => o.textContent)}`);
  list.value = 'Rejected'; list.dispatchEvent(new Event('change', { bubbles: true })); await T.wait(80); ok(get('SQUAREFILLEDXXXX').review.state === 'Rejected' && notes().at(-1).textContent.includes('Rejected') && /M\. Tester \(you\)/.test(words(notes().at(-1))), `set, and told in the conversation: ${words(notes().at(-1))}`);
  app.markups.push({ id: 'PINAAAAAAAAAAAAA', page: 0, type: 'pin', k: 1, n: 1, p: { x: 40, y: 560 }, color: '#2563eb', note: 'Paint is chipped' }); app.changed(); await app.replies.open(get('PINAAAAAAAAAAAAA')); await T.wait(120); ok([...$('rp-status').options].map(o => o.textContent).join() === 'Open,Fixed,Not accepted', 'a pin has its own'); await type($('rp-text'), 'Ordered.'); await press(button('Reply')); ok(get('PINAAAAAAAAAAAAA').talk[0].text === 'Ordered.' && said().join() === 'Ordered.', 'and can be answered');
});

await part('Export: what a flattened copy leaves out', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); app.replies.say(get(CALL), 'Fine.'); const n = app.markups.reduce((t, m) => t + app.replies.count(m), 0); app.ui.exportSheet(); await until(() => $$('#sheet .choice').length); const flat = $$('#sheet .choice').find(b => /^Flattened/.test(b.textContent)), edit = $$('#sheet .choice').find(b => /^Editable/.test(b.textContent)); ok(new RegExp(`${n} replies are not in a flattened copy\\.`).test(flat.textContent) && n > 1, `${n} replies are not in a flattened copy.`); ok(!/copy/.test(edit.textContent), 'nothing to say about an editable one');
});

await part('Through the PDF, from one to the other and back', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); await app.replies.open(get('TEXTBOXPLAINXXXX')); await until(rp); await type($('rp-text'), 'Done on level 1.\nSee E102.'); await press(button('Reply')); await close();
  await openPdf('round-1.pdf', await app.buildPdf({})); const id = 'TEXTBOXPLAINXXXX'; await app.replies.open(get(id)); await until(rp); ok(said().join() === 'Done on level 1.\nSee E102.' && !get(id).talk && !!button('Change', notes()[0]), 'opened again: it is in the PDF, and still one\'s own');
  await press(button('Change', notes()[0])); await type($('rp-change'), 'Done on level 2.'); await press(button('Save')); await close(); await openPdf('round-2.pdf', await app.buildPdf({})); await app.replies.open(get(id)); await until(rp); ok(said().join() === 'Done on level 2.', 'changed there');
  app.me.set({ name: 'A. Colleague' }); await T.wait(100); ok(!notes()[0].querySelector('button') && app.replies.waits(get(id)), 'for a colleague it is something to answer, not to change'); await type($('rp-text'), 'Level 1 as well?'); await press(button('Reply')); await close();
  await openPdf('round-3.pdf', await app.buildPdf({})); app.me.set({ name: 'M. Tester' }); await app.replies.open(get(id)); await until(rp); ok(said().join('|') === 'Done on level 2.|Level 1 as well?' && app.replies.waits(get(id)), 'and back: the turn of the first'); await press(button('Delete', notes()[0])); await close(); await openPdf('round-4.pdf', await app.buildPdf({})); await app.replies.open(get(id)); await until(rp); ok(said().join('|') === 'Level 1 as well?', 'what was taken back is gone from the PDF');
});

await part('A drawing kept since before 0.8, and its PDF opened again', async () => {
  const locked = await withMore([[LOCK, 'A. Colleague', 'Keep this one where it is', 20]]), other = await (async () => { const d = await L.PDFDocument.create(); d.addPage([842, 595]); return d.save(); })(), OURS = 'OURSCLOUD';
  for (const [what, away] of [['in view', false], ['behind another one', true], ['only stored', 'closed'], ['one of several files', 'closed']]) {
    await wipe('M. Tester'); await openPdf('kept.pdf', locked); const id = app.doc.id;
    for (const e of Object.values(app.doc.revu)) if (e.notes) e.notes = e.notes.map(({ ref, made, to, ...n }) => n);          // as 0.7.1 kept them
    app.doc.lockedTalk = null; await app.saveNow(true); if (away) await openPdf('other.pdf', other); if (away === 'closed') await app.tabs.close(id, { quiet: true });
    if (what === 'one of several files') { await app.openBytes('kept.pdf', new Uint8Array(locked), { behind: true, handle: { name: 'kept.pdf' }, modified: Date.now() }); await app.tabs.show(id); await T.wait(300); } else await openPdf('kept.pdf', locked);
    ok(app.doc.id === id && (await store.listDocs()).length === (away ? 2 : 1), `${what}: it is the drawing that was here`);
    for (const [m, n, text] of [[CALL, 4, 'Reply 1, changed'], [OURS, 1, 'Reply 4']]) { await app.replies.open(get(m)); await until(rp); await T.wait(80); const mine = notes().filter(x => x.querySelector('button')); ok(said().length === n && mine.length === 1 && words(mine[0]).includes(text), `${what}: one's own reply on ${m} can be changed now (${said().length}, ${mine.length})`); }
    ok((app.doc.lockedTalk || []).length === 1, `${what}: what was said about the locked one is there too`); await app.saveNow(); const kept = await store.getDoc(id); ok(kept.revu[CALL].notes.every(n => n.ref), `${what}: and it is stored so`); await close();
  }
});

await part('Drawings from before, and strange words', async () => {
  await wipe('M. Tester'); await openPdf('answered.pdf', file); const e = app.revu.entryOf(get(CALL)), keep = e.notes; e.notes = keep.map(({ ref, made, ...n }) => n); app.changed(); await app.replies.open(get(CALL)); await until(rp); ok(said().length === 4 && !notes().some(n => n.querySelector('button')), 'kept on the device since before 0.8: read, not changed');
  e.notes = [...keep, { ref: 'x1', by: 'C. <b>Reviewer</b>', at: '2026-12-25T03:15:00.000Z', text: '<img src=x onerror="window.__hit=1">\nSecond line' }, { ref: 'x2', by: '', at: 'not a date', text: 'Undated' }, null, 7, { by: 5, at: {}, text: ['x'] }, { ref: 'x3', by: 'M. Tester', at: '2026-12-25T04:15:00.000Z', text: 'So long that it was cut', cut: true }]; app.changed(); await T.wait(120);
  ok(!rp().querySelector('img, b b') && !window.__hit && said().includes('Undated'), 'words out of the PDF stay words'); ok(!notes().at(-1).querySelector('button'), 'one that was too long to be read whole can be read as far as that, not changed'); measure(); e.notes = keep;
});

ok(!small.length, `everything is large enough to hit, and nothing runs off the side (${[...new Set(small)].slice(0, 6).join('; ')})`);
await wipe();
