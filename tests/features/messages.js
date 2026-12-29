// A message over an open box: on the phone the box goes down to the edge, elsewhere a tall one nearly does, and the message has to stand above the buttons at its foot, not over them. Every
// box with buttons is opened, a short message and one with a button in it are given, and it is measured what they lie over.
//   node tests/make-defects.mjs      once, for the drawings
//   node tests/drive.mjs tests/features/messages.js [--phone | --ipad] [--dark] [--timeout 240]
// The building, the firms, the people and the defects are invented (tests/defects-set.js).
const { put } = await import('/tests/defects-set.js'), { hands } = await import('/tests/hands.js');
const { $, sheet, phone, touch, until, says, btn, press, tapOn, canShare } = hands({ app, T, hand, ok });
const title = () => { const h = sheet.querySelector('.sheet-head h2'); return h ? h.textContent : ''; };
canShare(touch); T.snaps(false);

const box = e => { const { left, right, top, bottom, width, height } = e.getBoundingClientRect(); return { left, right, top, bottom, width, height }; };
const across = (a, b) => a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5, meets = (a, b) => across(a, b) && a.left < b.right - 0.5 && b.left < a.right - 0.5;
/** The buttons that can be seen, as far as they can, the lowest first. */
const buttons = () => {
  const body = sheet.querySelector('.sheet-body'), v = box(body);
  return [...body.querySelectorAll('.btn, .link')].map(e => ({ e, r: box(e) })).filter(({ e, r }) => r.width && r.bottom > v.top + 1 && r.top < v.bottom - 1 && (() => { const t = document.elementFromPoint(r.left + r.width / 2, Math.min(r.bottom - 3, v.bottom - 2)); return !t || e.contains(t) || t.contains(e); })()).map(({ e, r }) => ({ e, r: { ...r, top: Math.max(r.top, v.top), bottom: Math.min(r.bottom, v.bottom) } })).sort((a, b) => b.r.bottom - a.r.bottom);
};
/** What the message lies over: nothing of the lowest row, and no other button. It is on the screen all the same. */
const under = () => {
  const m = box($('toast')), list = buttons(), low = list[0], bad = [];
  if ($('toast').hidden) return ['there is no message'];
  if (m.top < 0 || m.bottom > innerHeight || m.left < 0 || m.right > innerWidth) bad.push(`it is off the screen (${Math.round(m.top)} to ${Math.round(m.bottom)} of ${innerHeight})`);
  for (const { e, r } of list) if (meets(m, r) || (phone && across(low.r, r) && across(m, r))) bad.push(e.textContent.trim() || e.getAttribute('aria-label'));
  return bad;
};
const tell = async (what, frame = true) => {
  const got = [];
  for (const act of [null, { label: 'Undo', go() {} }]) { app.ui.toast('dana@emu.example copied', act); if (frame) await T.wait(40); got.push(...under()); }
  ok(!got.length, `${what}: ${got.length ? `the message lies over ${got.join(', ')}` : 'the message lies over no button'}`);
};
const low = () => { const l = buttons()[0]; return l ? l.r.top : innerHeight; };
const shut = async () => { for (let i = 0; i < 4 && app.ui.boxOpen(); i++) app.ui.closeSheet(); $('toast').hidden = true; await T.wait(60); };

await T.fresh('/tests/defects.pdf', 'Northshore House E101-E102.pdf'); await until(() => app.doc && app.doc.pageCount === 3 && !app.el.layer.classList.contains('turning')); await put(app); await T.wait(200);

// ---- the lists for the trades ----
app.defects.lists(); await until(() => title() === 'Lists for the trades'); await T.wait(60); await tell('Lists for the trades'); await shot(`messages-${app.look.name}-lists`);
await tapOn(sheet.querySelector('.send-firm')); await tell('with the fields of a firm open'); await press('Done');
await press('Excel'); await press('Make 6 lists'); ok(await until(() => title() === '6 lists are ready'), `the lists are made: ${title()}`); await tell('6 lists are ready'); await shot(`messages-${app.look.name}-ready`);
for (const i of [0, 1]) await press('Save', sheet.querySelectorAll('.send-file')[i]);
ok(sheet.querySelectorAll('.send-state .link').length === 2, 'two of them are saved, with a small button beside each'); await tell('lists that are saved'); sheet.querySelector('.sheet-body').scrollTop = 0; await T.wait(40); await tell('and from the top');
{ const body = sheet.querySelector('.sheet-body'); app.ui.toast('dana@emu.example copied'); const bad = []; for (let y = 0; y < body.scrollHeight - body.clientHeight; y += 23) { body.scrollTop = y; await T.wait(20); bad.push(...under().map(b => `${b} at ${y}`)); } ok(!bad.length, `and while they are scrolled ${bad.slice(0, 4).join(', ')}`); }
await shut();

// ---- the panel, which is a box on the phone, and the box of a pin ----
app.defects.open(); await T.wait(150); if (app.ui.boxOpen()) { await tell('Defects'); await press('Tick several'); await tell('Defects, with some ticked'); await press('Done'); } await shut(); if (app.ui.panel) app.ui.closeSheet();
{ const pin = app.markups.find(m => m.type === 'pin' && m.page === app.doc.pageIndex); app.pins.open(pin); await until(() => app.ui.boxOpen()); await T.wait(80); await tell(`the box of a pin, ${title()}`); await shut(); }

// ---- review stamps ----
app.reviewStamp.open(); await T.wait(200); await tell('Review stamps'); await shot(`messages-${app.look.name}-stamps`); await tapOn(btn('Change the stamp')); await tell(`a stamp that is changed, ${title()}`); await shut();

// ---- the check of a set, before and after ----
app.setcheck.open(); await T.wait(200); await tell('Check a drawing set'); await shot(`messages-${app.look.name}-setcheck`); ok(await until(() => !!sheet.querySelector('.set-do')), 'the drawing is checked'); await T.wait(100); await tell('what the check found'); await shut();

// ---- questions and other boxes ----
app.ui.choose('Two sheets again?', 'Redline stopped while two sheets were open.', ['One sheet', 'Two sheets again']); await T.wait(60); await tell('a question'); await shut();
app.ui.choose('A question with long answers', 'Which one?', ['Put them on my copy of this drawing', 'Open it as a second drawing', 'Leave it as it is']); await T.wait(60); await tell('a question whose answers take more than one row'); await shot(`messages-${app.look.name}-question`); await shut();
app.ui.alert('This PDF cannot be written', 'Redline can show this file but cannot make a list from it.'); await T.wait(60); await tell('a box with one button'); await shut();
for (const [name, open] of [['Settings', () => app.ui.settingsSheet()], ['Drawing scale', () => app.scales.open()], ['Export', () => app.ui.exportSheet()], ['More', () => app.ui.moreSheet()], ['your name', () => app.me.ask({ force: true })], ['Keyboard shortcuts', () => app.keys.help()]]) { open(); await T.wait(200); if (phone && name !== 'your name') ok(app.ui.boxOpen(), `${name} is open`); if (app.ui.boxOpen()) await tell(name); await shut(); }

// ---- the box changes, comes or goes while the message is there ----
app.ui.toast('dana@emu.example copied'); app.reviewStamp.open(); await until(() => app.ui.boxOpen()); await T.wait(80); ok(!under().length, `a box that opens under a message: ${under()}`);
app.ui.closeSheet(); await T.wait(60); { const m = box($('toast')); ok(!$('toast').hidden && m.bottom > innerHeight * 0.75 && m.bottom <= innerHeight, `and when it has gone the message is where it was (${Math.round(m.bottom)} of ${innerHeight})`); }
{ app.ui.choose('A question', 'Which one?', ['Yes', 'No']); await T.wait(60); const row = sheet.querySelector('.row'); row.style.paddingBottom = '60px'; app.ui.toast('dana@emu.example copied'); await T.wait(40); const was = low(); row.style.paddingBottom = '0'; await T.wait(60); ok(low() !== was && !under().length, `its foot is another one now: the message goes with it (${Math.round(was)}, ${Math.round(low())}; ${under()})`); await shut(); }
if (touch) { // The keyboard comes up: the foot stands above it, and so does the message.
  app.defects.lists(); await until(() => title() === 'Lists for the trades'); await tapOn(sheet.querySelector('.send-firm')); app.ui.toast('dana@emu.example copied');
  const room = innerHeight - (phone ? 336 : 420); Object.defineProperty(window.visualViewport, 'height', { get: () => room, configurable: true }); window.visualViewport.dispatchEvent(new Event('resize')); await T.wait(120);
  if (phone) ok(sheet.classList.contains('keyboard') && !under().length && box($('toast')).bottom <= room, `with the keyboard up it is above that, and above the foot (${Math.round(box($('toast')).bottom)} of ${room}; ${under()})`);
  delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event('resize')); await T.wait(60); await shut();
}
// ---- without a box nothing is different ----
app.ui.toast('dana@emu.example copied'); await T.wait(40); ok(!$('toast').style.getPropertyValue('--over-foot') && says($('toast')) === 'dana@emu.example copied', 'over the drawing it stands where it always did');
$('toast').hidden = true;
