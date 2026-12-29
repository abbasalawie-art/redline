// Everything that stands at the foot of the drawing keeps clear of everything else there: the set check, comparing, markups brought over, the
// reminders of faded pins and hidden layers, long work (also that of the Count panel while another panel stands there), the buttons for a shape
// that is tapped out, a message, and on the phone the buttons in the corners. Each of them was made for itself; here they are there together.
//   node tests/drive.mjs tests/features/bars.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark]
const { hands } = await import('/tests/hands.js'), { $, until, btn, dark } = hands({ app, T, hand, ok }), { makeSet, badSet, goodSet } = await import('/tests/made-set.mjs');
const L = app.PDFLib, tag = `bars-${app.look.name}${innerWidth > 1500 ? '-wide' : ''}${dark ? '-dark' : ''}`, file = async (sheets, name) => new File([await makeSet(L, sheets)], name, { type: 'application/pdf' });
const pin = (n, x, trade) => ({ id: `PIN${n}`, page: 0, type: 'pin', k: 1, n, p: { x, y: 500 }, color: '#e11d2a', size: 1, opacity: 1, note: 'Loose', photo: null, trade }), rect = (id, x) => ({ id, page: 1, type: 'rect', k: 1, color: '#e11d2a', width: 1, opacity: 1, rect: { x, y: 400, w: 50, h: 40 } });
await app.openBytes('Rev B.pdf', await makeSet(L, badSet())); await until(() => app.doc && app.doc.name === 'Rev B.pdf' && $('busy').hidden); app.markups.push(pin(1, 500, 'Electrical'), pin(2, 700, 'Fire'), pin(3, 900, 'Fire'), rect('ONE', 400), rect('TWO', 600)); app.changed();

const { foot } = await import('/tests/foot.js'), { seen, sweep } = foot({ app, T, ok, shot, until, tag });
const step = async () => { app.setcheck.open(); const b = btn(`Check this drawing, ${app.doc.name}`); if (b) b.click(); await until(() => document.querySelector('.set-to') && !document.querySelector('.setcheck .work')); document.querySelector('.set-to').click(); await until(() => seen($('setbar')) && $('sheet').hidden); await T.wait(200); };
const compare = async () => { await app.compare.begin(await file(goodSet(), 'Before.pdf')); await until(() => seen($('comparebar'))); };

await sweep('The drawing alone', []);
await step(); await sweep('The set check', ['setbar']);
await compare(); await sweep('The set check, and comparing', ['setbar', 'comparebar']); app.compare.stop();
$('setbar').querySelector('[aria-label="Close the check"]').click(); await until(() => !seen($('setbar'))); await compare(); await sweep('Comparing', ['comparebar']); app.compare.stop();
{ const dt = new DataTransfer(), input = $('carry-file'); dt.items.add(await file(badSet().slice(0, 8), 'Rev C.pdf')); input.files = dt.files; input.dispatchEvent(new Event('change')); }
await until(() => document.querySelector('.carry-row')); [...$('sheet').querySelectorAll('button')].find(b => /^Bring over/.test(b.textContent)).click(); await until(() => seen($('carrybar'))); await T.wait(300);
await sweep('Markups brought over', ['carrybar']); await step(); await sweep('Markups brought over, and the set check', ['carrybar', 'setbar']);
