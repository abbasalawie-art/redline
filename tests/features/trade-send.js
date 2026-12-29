// The lists for the trades on the screen: which trades, as what, who they go to; the files that were made, and what is said to have become of them. A list
// that claims to have been sent when it was only saved is the fault looked for here. What stands in the files is looked at in trade-lists.js.
//   node tests/drive.mjs tests/features/trade-send.js [--phone | --ipad] [--dark] [--timeout 240]
// The building, the firms, the people and the defects are invented (tests/defects-set.js).
const { put, FIRMS, ME, JOB } = await import('/tests/defects-set.js'), { today, dayText, dayOf } = await import('/js/days.js'), { unpack } = await import('/tests/unpack.js'), store = await import('/js/store.js');
const { hands } = await import('/tests/hands.js'), { $, sheet, phone, touch, dark, until, same, seen, says, btn, tapOn, press, type, files, shared, will, canShare } = hands({ app, T, hand, ok });
const tag = `send-${phone ? 'phone' : touch ? 'ipad' : 'pc'}${dark ? '-dark' : ''}`, day = today(), DAY = dayText(day, { year: false });
const pins = () => app.markups.filter(m => m.type === 'pin'), no = n => pins().find(m => m.n === n), title = () => sheet.querySelector('.sheet-head h2').textContent;
const clean = () => { for (const k of ['trades', 'lists', 'jobs', 'me']) app.prefs[k] = null; Object.assign(app.prefs.tools.pin, { trade: '', due: null }); app.savePrefs(); };
const fresh = async (url = '/tests/defects.pdf', name = 'Northshore House E101-E102.pdf') => { app.ui.closeSheet(); app.setTool('select'); clean(); await T.fresh(url, name); await until(() => app.doc && app.doc.name === name && !app.el.layer.classList.contains('turning')); await T.wait(200); };
const row = t => [...sheet.querySelectorAll('.send-one')].find(r => r.querySelector('b').textContent === t), made = t => [...sheet.querySelectorAll('.send-file')].find(r => r.dataset.trade === t), last = t => { const x = app.defects.handed(t).last; return x ? x.pins.map(p => p[1]) : null; };
const ready = async words => ok(await until(() => title() === words, 90000), `"${words}": ${title()}`), pressed = name => { const g = sheet.querySelector(`[role="group"][aria-label="${name}"]`); return g && g.querySelector('[aria-pressed="true"]').textContent; };
canShare(touch);

// ---- the first time: nobody knows whose lists these are, nor who the firms are ----
await fresh(); await put(app, { photos: true, firms: null, job: null, me: null }); await T.wait(200);
app.defects.open(); await T.wait(200); await press('Lists for the trades'); await T.wait(300);
same(title(), 'Lists for the trades', 'the box');
same([...sheet.querySelectorAll('.send-one b')].map(b => b.textContent), ['Electrical', 'Communications', 'Fire', 'Mechanical', 'Hydraulic', 'Builder'], 'a row for each trade that has something');
ok(says(row('Electrical')).includes('7 to do, 2 overdue') && says(row('Fire')).includes('4 to do, 2 overdue'), `with what there is to do: ${says(row('Electrical'))}`);
ok([...sheet.querySelectorAll('.send-one input[type=checkbox]')].every(i => i.checked), 'all ticked');
ok(says().includes('2 pins have no trade and go to nobody.') && !!btn('Show them'), 'pins without a trade are not passed over in silence');
same([pressed('Kind of file'), pressed('Drawing')], ['PDF', 'Whole sheets'], 'PDF, with the sheets');
const first = () => says(sheet.querySelector('.send > p')); same(first(), 'One file for each trade, with only its own defects. The drawing itself is the same for all.', 'what the lists are');
await press('None'); same(first(), 'One file for each trade, with only its own defects.', 'without the sheets nothing is said of the drawing'); await press('Whole sheets'); await press('Excel'); same(first(), 'One file for each trade, with only its own defects.', 'nor in Excel'); await press('PDF');
{ const g = sheet.querySelector('[role="group"][aria-label="Drawing"]'), r = [...g.children].map(b => b.getBoundingClientRect()); ok(r.every(x => x.top === r[0].top) && [...g.children].every(b => b.scrollWidth <= b.clientWidth) && r.at(-1).right <= innerWidth, `the choices for the drawing stand in one row, none cut off: ${r.map(x => Math.round(x.width))}`); }
ok(!/comments? from others/.test(says()) && !/other markups/.test(says()), 'nothing is asked that this drawing does not have'); ok(/No site or job number yet/.test(says()), 'nor does it know the site');
await shot(`${tag}-1-first`);
// The name is asked in the box itself, and without one no list goes out.
const nameField = () => [...sheet.querySelectorAll('.me-fields input')]; ok(nameField().length >= 3, `the name, the firm and the phone are asked here: ${nameField().map(i => i.labels[0].textContent).join(', ')}`);
await press('Make 6 lists'); await T.wait(200); ok(title() === 'Lists for the trades' && document.activeElement === nameField()[0], 'without a name none is made: the cursor goes there');
type(ME.name, nameField()[0]); type(ME.firm, nameField()[1]); type(ME.phone, nameField()[2]);
// A firm.
await press('Add firm', row('Electrical')); ok(document.activeElement && document.activeElement.id === 'firm-firm', '"Add firm" puts the cursor in Firm');
same([...row('Electrical').querySelectorAll('.send-fields label')].map(l => l.textContent), ['Firm', 'Contact', 'Email', 'Phone'], 'Firm, Contact, Email, Phone');
for (const k of ['firm', 'contact', 'email', 'phone']) type(FIRMS.Electrical[k], $(`firm-${k}`)); await shot(`${tag}-2-firm`); await press('Done', row('Electrical'));
ok(says(row('Electrical')).includes(`${FIRMS.Electrical.firm}, ${FIRMS.Electrical.contact}`), `it is in the row: ${says(row('Electrical'))}`); same([nameField()[0].value, nameField()[2].value], [ME.name, ME.phone], 'what was typed for the name is still there');
await press('Add'); same([...sheet.querySelectorAll('.send-open label')].map(l => l.textContent).filter(t => /Site|number/.test(t)), ['Site', 'Job number'], 'the site and the number');
type(JOB.number, $('send-number')); await press('Done', sheet.querySelector('.send > .send-open')); same(says(sheet.querySelector('.send-job')), `Job ${JOB.number} Change`, 'a number alone says what it is'); await press('Change', sheet.querySelector('.send-job'));
type(JOB.address, $('send-site')); type(JOB.number, $('send-number')); await press('Done', sheet.querySelector('.send > .send-open')); ok(says(sheet.querySelector('.send-job')).includes(`${JOB.address}, ${JOB.number} Change`), `then they stand there: ${says(sheet.querySelector('.send-job'))}`);
// Only two of them.
for (const t of ['Communications', 'Mechanical', 'Hydraulic', 'Builder']) await tapOn(row(t).querySelector('input')); ok(!!btn('Make 2 lists'), 'the button counts');
await press('Make 2 lists'); await until(() => sheet.querySelector('.send-work'), 3000); await shot(`${tag}-3-work`); await ready('2 lists are ready'); await shot(`${tag}-4-ready`);
same([app.me.name, app.me.firm, app.me.phone], [ME.name, ME.firm, ME.phone], 'the name is kept');
ok(says(made('Electrical')).includes('7 to do') && /\d (kB|MB)/.test(says(made('Electrical'))) && says(made('Electrical')).includes(FIRMS.Electrical.email), `how many, the size and the address: ${says(made('Electrical'))}`);
same([...made('Electrical').querySelectorAll('.row button')].map(b => b.textContent), touch ? ['Share', 'Save', 'Copy address'] : ['Save', 'Mail'], touch ? 'Share, Save, Copy address' : 'Save, Mail (Share as well, where the browser can)');
same([last('Electrical'), app.doc.trades && app.doc.trades.Electrical], [null, undefined], 'made is not handed over');

// ---- saved is not sent ----
await press('Save', made('Electrical')); await T.wait(80);
ok(files.length === 1 && files[0].name === `NH-104 Electrical defects ${dayText(day)} - Northshore House E101-E102.pdf`, `the name of the file: ${files[0] && files[0].name}`);
ok(says(made('Electrical')).includes('Saved, not sent yet') && last('Electrical') === null, 'Save: "Saved, not sent yet", and the day of the last list is as it was'); await shot(`${tag}-5-saved`);
will.keep = false; await press('Save', made('Fire')); ok(!/Saved/.test(says(made('Fire'))), 'the box of the system was closed without saving: nothing is said'); will.keep = true;
await tapOn(btn('Electrical: Mark as sent')); ok(says(made('Electrical')).includes(`Sent ${DAY}`) && !!btn('Electrical: Mark as not sent') && last('Electrical').length === 7, `"Mark as sent": ${says(made('Electrical'))}`);
await tapOn(btn('Electrical: Mark as not sent')); ok(!/Sent/.test(says(made('Electrical'))) && last('Electrical') === null, `"Mark as not sent" puts it back: ${says(made('Electrical'))}`);
if (touch) {
  will.share = 'AbortError'; await press('Share: Fire'); ok(last('Fire') === null && !/Sent/.test(says(made('Fire'))), 'the share sheet was put away: not sent');
  will.share = 'NotAllowedError'; await press('Share: Fire'); ok(last('Fire') === null && says($('toast')).includes('Sharing did not work. Save the file instead.'), 'sharing that fails is said, and is not sent');
  // Two taps, as a thumb in a glove makes them: the second one falls on the share sheet that is just coming up.
  $('toast').textContent = ''; will.share = 'waits'; { const b = btn('Share: Fire'); b.click(); b.click(); } await T.wait(100); ok(!/did not work/.test(says($('toast'))) && last('Fire') === null, `a double tap: the share sheet is open, and nobody says that it did not work: "${says($('toast'))}"`);
  will.close('AbortError'); await T.wait(50); ok(last('Fire') === null, 'put away: not sent, whatever was tapped');
  will.share = 'goes'; await press('Share: Fire'); ok(last('Fire').length === 4 && says(made('Fire')).includes(`Sent ${DAY}`), `sharing that went through moves it: ${says(made('Fire'))}`); same(shared.at(-1).length, 1, 'one file');
  await tapOn(btn('Fire: Mark as not sent')); same(last('Fire'), null, '"Mark as not sent" puts it back'); await tapOn(btn('Fire: Mark as sent') || btn('Mark as sent', $('toast'))); await T.wait(60);
  let copied = ''; Object.defineProperty(navigator.clipboard, 'writeText', { value: async t => { copied = t; }, configurable: true }); await press('Copy address: Electrical'); same(copied, FIRMS.Electrical.email, 'the address is copied');
  ok(!btn('Copy address: Fire'), 'where there is none, there is no button for it');
  ok(says().includes('Shared together, both go to the same person.') && !!btn('Share both together'), 'sharing them together says who gets them'); await press('Share both together'); same([shared.at(-1).length, last('Electrical') && last('Electrical').length, last('Fire') && last('Fire').length], [2, 7, 4], 'and marks both');
} else {
  await press('Mail: Electrical'); await T.wait(100); const mail = new TextDecoder().decode(files.at(-1).bytes), body = new TextDecoder().decode(Uint8Array.from(atob(/base64\r\n\r\n([\s\S]*?)\r\n--/.exec(mail)[1].replace(/\s/g, '')), c => c.charCodeAt(0)));
  ok(/\.eml$/.test(files.at(-1).name) && mail.includes(`To: ${FIRMS.Electrical.email}`) && mail.includes('X-Unsent: 1') && mail.includes('attachment; filename="NH-104 Electrical'), 'a mail with the list in it, addressed');
  { const { mailText } = await import('/js/send-lists.js'), of = title => /list of (.*?):/.exec(mailText({ title, n: 1, at: Date.now() }, {}).body)[1]; same(['Fire', 'HVAC', 'BMS and controls', 'Smoke doors'].map(t => of(`${t} defects`)), ['fire defects', 'HVAC defects', 'BMS and controls defects', 'smoke doors defects'], 'a trade that is written in capitals keeps them');
    const hi = contact => mailText({ title: 'Fire defects', n: 1, at: Date.now() }, { firm: { contact } }).body.split('\n')[0]; same(['Dana Example', 'Dana', 'A. Colleague', 'J.R. Sample', 'B Builder', 'Mr Muster', 'Dr. Specimen', ''].map(hi), ['Hi Dana,', 'Hi Dana,', 'Hi A. Colleague,', 'Hi J.R. Sample,', 'Hi B Builder,', 'Hi Mr Muster,', 'Hi Dr. Specimen,', 'Hello,'], 'who is written with an initial or a title is not greeted with that alone'); }
  ok(body.includes('Hi Dana,') && body.includes('electrical defects at 45 Example Street, Sydney: 7 defects to fix.') && body.includes(ME.phone) && !/Fire|Ibis/.test(mail.slice(0, 1200) + body), `what it says: ${body.replace(/\s+/g, ' ')}`);
  ok(says(made('Electrical')).includes('Saved, not sent yet') && last('Electrical') === null, 'a mail is a draft: not marked as sent');
  // A folder that is made up.
  const dir = { name: 'Lists', kept: new Map(), async getFileHandle(n, { create } = {}) { if (!this.kept.has(n)) { if (!create) throw new DOMException('no', 'NotFoundError'); this.kept.set(n, null); } return { createWritable: async () => ({ write: async b => { this.kept.set(n, b.length); }, close: async () => {} }) }; } };
  const picker = window.showDirectoryPicker; window.showDirectoryPicker = async () => { throw new DOMException('closed', 'AbortError'); }; await press('Save all in a folder'); same(dir.kept.size, 0, 'the box for the folder put away: nothing');
  { const put = dir.kept.size; $('toast').hidden = true; window.showDirectoryPicker = async () => { throw new DOMException('not allowed', 'SecurityError'); }; await press('Save all in a folder'); await T.wait(60); ok(!$('toast').hidden && dir.kept.size === put, `a folder that the browser does not give: it is said, and what to do (${$('toast').hidden ? 'nothing' : says($('toast'))})`); ok(!says(made('Fire')).includes('Saved'), 'and nothing counts as saved'); $('toast').hidden = true; }
  window.showDirectoryPicker = async () => dir; await press('Save all in a folder'); await T.wait(150); same([[...dir.kept.keys()].map(n => n.replace(/ defects.*/, '')), says($('toast'))], [['NH-104 Electrical', 'NH-104 Fire'], '2 files are in Lists'], 'all in one folder'); ok(says(made('Fire')).includes('Saved, not sent yet') && last('Fire') === null, 'which is not sent either');
  await press('Save all in a folder'); await T.wait(150); same(dir.kept.size, 4, 'a second time: the first ones are not written over'); window.showDirectoryPicker = picker;
  await tapOn(btn('Electrical: Mark as sent')); await tapOn(btn('Fire: Mark as sent'));
}
same([last('Electrical'), last('Fire')], [[1, 2, 3, 4, 6, 7, 8], [9, 11, 12, 13]], 'what is kept of a list: which pins were on it');
await shot(`${tag}-6-sent`); app.ui.closeSheet();

// ---- the same rows the next time ----
app.defects.change([no(9)], { status: 'fixed' }); app.defects.open(); await T.wait(150); await press('Lists for the trades'); await T.wait(200);
ok(says(row('Electrical')).includes(`last list ${DAY}`) && says(row('Electrical')).includes(`Sent ${DAY}`) && !!btn('Electrical: Mark as not sent'), `the state stands in the box the next time: ${says(row('Electrical'))}`); ok(/3 to do, 1 overdue, last list .*1 fixed since/.test(says(row('Fire'))), `and what came since: ${says(row('Fire'))}`); await shot(`${tag}-7-again`);
{ const left = q => { const r = document.createRange(); r.selectNodeContents(row('Electrical').closest('.send-one').querySelector(q)); return Math.round(r.getBoundingClientRect().left); }; same(left('.send-state span'), left('.send-what b'), 'its words stand under the name of the trade'); }
ok(!sheet.querySelector('.me-fields'), 'the name is known: it is not asked again');
await tapOn(btn('Fire: Mark as not sent')); ok(!/last list/.test(says(row('Fire'))), 'it can be taken back here too'); await tapOn(btn('Fire: Mark as sent') || btn('Mark as sent', $('toast'))); await T.wait(60); ok(/last list/.test(says(row('Fire'))), 'and made good');
await press('Show them'); await T.wait(200); same([title(), sheet.querySelectorAll('.df-row').length, says($('pinchip')).includes('No trade, to do: 2 of 30')], ['Defects', 2, true], '"Show them" goes to the pins without a trade'); app.defects.show(null);
await press('Lists for the trades'); await T.wait(200); await press('Word'); same([pressed('Drawing'), [...sheet.querySelectorAll('[aria-label="Drawing"] button')].map(b => b.textContent)], ['Pictures of the sheets', ['Pictures of the sheets', 'None']], 'Word cannot take a sheet as it is'); await press('Excel'); ok(says().includes('Excel has no pictures in it.') && !sheet.querySelector('[aria-label="Drawing"]'), 'and Excel no picture'); await press('Word');
for (const t of ['Electrical', 'Communications', 'Mechanical', 'Hydraulic', 'Builder']) await tapOn(row(t).querySelector('input')); await press('Make 1 list'); await ready('The list is ready'); await press(touch ? 'Save: Fire' : 'Save', made('Fire')); { const f = await unpack(app, files.at(-1).bytes); ok(/\.docx$/.test(files.at(-1).name) && f.text.includes('fixed since the list of') && f.text.includes('exit sign missing'), 'the next list says what was fixed since the last one'); }
app.ui.closeSheet(); app.defects.open(); await T.wait(150); await press('Lists for the trades'); same(pressed('Kind of file'), 'Word', 'kept as chosen'); await press('PDF'); same(pressed('Drawing'), 'Whole sheets', 'and the sheets of a PDF are as they were chosen'); await press('None');
// More than two of them, and nothing to make one of.
if (touch) { await press('Excel'); await press('Make 6 lists'); await ready('6 lists are ready'); ok(!!btn('Share all 6 together'), 'six are not both'); app.ui.closeSheet(); app.defects.open(); await T.wait(150); await press('Lists for the trades'); await press('PDF'); }
app.ui.closeSheet();
{ const was = app.markups, kept = app.doc.trades, open = async ms => { app.ui.closeSheet(); app.markups = ms; app.doc.trades = null; app.changed(); app.defects.open(); await T.wait(100); await press('Lists for the trades'); return says(sheet.querySelectorAll('.send > p')[1]); };
  const none = await open(was.filter(m => m.type === 'pin').map(({ trade, ...m }) => m)); same(none, `There is nothing to send yet. Give your pins a trade: ${touch ? 'tap' : 'click'} a pin, or use Tick several in Defects.`, 'no pin has a trade: how to give it one');
  const all = await open(was.map(m => (m.type === 'pin' ? { ...m, status: 'fixed' } : m))); same(all, 'There is nothing to send. Every pin with a trade is fixed.', 'all are fixed: nobody is told to give them a trade');
  app.ui.closeSheet(); app.markups = was; app.doc.trades = kept; app.changed(); }

// ---- away and back ----
{
  await T.wait(900); await app.saveNow(); const bytes = await app.buildPdf({}), was = JSON.parse(JSON.stringify(pins())).sort((a, b) => a.n - b.n), kept = JSON.parse(JSON.stringify(app.doc.trades)), id = app.doc.id, facts = m => [m.n, m.trade, m.due, m.status, m.hist];
  const stored = (await store.listDocs()).find(d => d.id === id); same(stored && stored.trades, kept, 'what was sent is stored with the drawing');
  await app.removeStored(id); await app.openBytes('Back.pdf', bytes); await until(() => app.doc.name === 'Back.pdf' && pins().length === 30); await T.wait(300);
  same(pins().sort((a, b) => a.n - b.n).map(facts), was.map(facts), 'on another device: every trade, date and status, and what it was before'); const order = t => Object.entries(t).map(([k, v]) => [k, v.last, v.saved]); same(order(app.doc.trades), order(kept), 'and what was on the last lists');
  same([app.job.now.number, app.job.now.address, (app.job.firms().Electrical || {}).contact], [JOB.number, JOB.address, FIRMS.Electrical.contact], 'the job and its firms');
  ok(!new TextDecoder('latin1').decode(await app.buildPdf({ flatten: true })).includes('RedlineInfo'), 'a flattened copy, which goes to others, says nothing of them');
}

// ---- firms typed in one drawing are in the next of that job ----
{
    await T.fresh('/tests/defects.pdf', 'Second.pdf'); await put(app, { photos: false, firms: null, job: null, me: ME }); app.job.set(JOB); app.job.setFirm('Hydraulic', FIRMS.Hydraulic);
  const jobs = JSON.parse(JSON.stringify(app.prefs.jobs)); await T.fresh('/tests/defects.pdf', 'Third.pdf'); app.prefs.jobs = jobs; app.savePrefs(); await put(app, { photos: false, firms: null, job: null, me: ME }); app.emit('job');
  app.defects.open(); await T.wait(150); await press('Lists for the trades'); ok(/Add firm/.test(says(row('Hydraulic'))), 'a drawing of which the job is not known has no firms');
  await press(btn('Add') ? 'Add' : 'Change'); await T.wait(80); ok(says(sheet.querySelector('.job-chips')).includes(JOB.number), `the recent jobs: ${says(sheet.querySelector('.job-chips'))}`); await shot(`${tag}-8-job`); await tapOn(sheet.querySelector('.job-chips button')); await T.wait(100);
  ok(says(row('Hydraulic')).includes(FIRMS.Hydraulic.firm), `chosen: its firms are there: ${says(row('Hydraulic'))}`); app.ui.closeSheet();
}

// ---- comments by others, and one's own other markups ----
{
  await fresh('/tests/defects-theirs.pdf', 'Theirs.pdf'); await until(() => app.markups.length); await put(app, { photos: false }); await T.wait(200); app.defects.open(); await T.wait(150); await press('Lists for the trades'); await until(() => says().includes('This drawing has 6 comments from others.'), 5000);
  ok(says().includes('This drawing has 6 comments from others.'), `counted, the locked one too: ${(/This drawing has [^.]*\./.exec(says()) || [])[0]}`); same([$('send-theirs').checked, !!$('send-others')], [false, false], 'and they stay out, unless one asks for them');
  { const cut = [...sheet.querySelectorAll('.send-firm')].filter(b => { const r = document.createRange(); r.selectNodeContents(b); return r.getBoundingClientRect().left < b.getBoundingClientRect().left + 4; }); ok(!cut.length, `a firm that is too long for its button begins with its first letter: ${cut.map(b => b.textContent).join(' | ')}`); }
  await tapOn($('send-theirs')); same(app.prefs.lists.theirs, true, 'asked for'); await shot(`${tag}-9-theirs`); app.ui.closeSheet(); await app.openBytes('Next.pdf', new Uint8Array(await (await fetch('/tests/defects.pdf')).arrayBuffer())); same(app.prefs.lists.theirs, false, 'for this drawing alone: in the next one they stay out again');
}

// ---- stopped, and too large for a mail ----
{
  // Noise, which cannot be made smaller: eleven million bytes on the first sheet.
  const { PDFDocument, PDFName } = app.PDFLib, src = await PDFDocument.load(new Uint8Array(await (await fetch('/tests/defects.pdf')).arrayBuffer())), side = 1920, noise = new Uint8Array(side * side * 3); let s = 7; for (let i = 0; i < noise.length; i++) { s = (s * 16807) % 2147483647; noise[i] = s >> 8; }
  const page = src.getPage(0), im = src.context.register(src.context.stream(noise, { Type: 'XObject', Subtype: 'Image', Width: side, Height: side, BitsPerComponent: 8, ColorSpace: 'DeviceRGB' }));
  page.node.setXObject(PDFName.of('Noise'), im); page.pushOperators(app.PDFLib.pushGraphicsState(), app.PDFLib.concatTransformationMatrix(60, 0, 0, 60, 1990, 700), app.PDFLib.drawObject('Noise'), app.PDFLib.popGraphicsState());
  app.ui.closeSheet(); clean(); await app.openBytes('Large.pdf', await src.save()); await until(() => app.doc.name === 'Large.pdf'); await put(app, { photos: false }); await T.wait(200);
  app.defects.open(); await T.wait(150); await press('Lists for the trades'); await press('Make 6 lists'); await until(() => /Drawing sheet \d of \d/.test(says(sheet.querySelector('.send-work') || sheet)) && btn('Stop'), 20000); await tapOn(btn('Stop')); ok(await until(() => !!btn('Make 6 lists'), 20000), 'stopped: the box is as it was'); same([title(), sheet.querySelectorAll('.send-one input:checked').length], ['Lists for the trades', 6], 'with the same ticks'); ok(!app.work.on, 'and nothing is at work any more');
  for (const t of ['Communications', 'Mechanical', 'Hydraulic', 'Builder']) await tapOn(row(t).querySelector('input')); await press('Make 2 lists'); await ready('2 lists are ready');
  ok(/1\d\.\d MB, large for mail\. Make it smaller/.test(says(made('Electrical'))), `it says so: ${says(made('Electrical'))}`); await shot(`${tag}-10-large`);
  await tapOn(btn('Make it smaller', made('Electrical'))); await until(() => /With pictures of the sheets/.test(says(made('Electrical') || sheet)), 40000); ok(/\d kB|[1-9]\.\d MB/.test(says(made('Electrical'))) && !/large for mail/.test(says(made('Electrical'))) && /large for mail/.test(says(made('Fire'))), `that one only: ${says(made('Electrical'))}`);
  await press('Save', made('Electrical')); ok(files.at(-1).bytes.length < 5e6, 'the small one is what is saved'); await press('Back to full quality', made('Electrical')); ok(/large for mail/.test(says(made('Electrical'))), 'and back'); await press('Save', made('Electrical')); ok(files.at(-1).bytes.length > 10e6, 'to the large one');
}
// ---- an answer that is not sent is asked about before lists are made, as before every file that goes out ----
{
  app.ui.closeSheet(); app.drafts.set(`reply:${no(1).id}`, 'Agreed, changed today'); app.defects.lists(); await T.wait(200); await press('Excel'); await press('Make 6 lists'); await until(() => title() === '1 reply is not finished', 5000); same(title(), '1 reply is not finished', 'it asks first');
  await press('Show it'); await T.wait(200); ok(!sheet.querySelector('.send-file'), 'Show it: no list is made'); app.ui.closeSheet(); app.defects.lists(); await T.wait(200); await press('Make 6 lists'); await until(() => btn('Leave it out'), 5000); await press('Leave it out'); await ready('6 lists are ready'); app.drafts.set(`reply:${no(1).id}`, '');
}
app.ui.closeSheet(); app.defects.show(null); clean();
