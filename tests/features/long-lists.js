// The Defects panel with 300 pins: what is out of sight is not laid out, and nothing shifts for it.
//   node tests/drive.mjs tests/features/long-lists.js [--ipad]
const bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()), near = (a, b) => Math.abs(a - b) < 1;
await app.openBytes('Example job.pdf', await bytes('/tests/test-set.pdf')); await T.wait(600); app.ui.closeSheet();
app.markups = Array.from({ length: 300 }, (_, k) => ({ id: `ll${k}`, type: 'pin', page: k % 8, n: k + 1, p: { x: 60 + (k % 20) * 30, y: 60 + (k % 15) * 40 }, color: '#d92d20', size: 1, opacity: 1, note: k % 5 ? `Defect ${k} is to be put right, and this is longer than a line of the panel` : '', status: k % 4 ? 'open' : 'fixed', trade: k % 7 ? 'Electrical' : undefined, due: k % 3 ? '2026-12-20' : undefined }));
app.changed(); app.defects.open(); await T.wait(300);
const lines = () => [...document.querySelectorAll('.df-line')], laidOut = () => lines().filter(e => e.firstChild.checkVisibility({ contentVisibilityAuto: true })).length;
const body = document.querySelector('#sheet .sheet-body'), at = id => document.querySelector(`[data-pin="${id}"]`).getBoundingClientRect().top;

ok(lines().length === 200 && laidOut() > 3 && laidOut() < 80, `of ${lines().length} lines ${laidOut()} are laid out, the others wait until they are scrolled to`);
const high = body.scrollHeight, one = document.createElement('style'); one.textContent = '.df-line { content-visibility: visible !important; }';
document.head.append(one); await T.wait(60); ok(near(body.scrollHeight, high), `the room kept for them is the room they take (${high}, laid out ${body.scrollHeight})`); one.remove(); await T.wait(60);

// In the middle of the list: a change draws it anew, and the line under the finger stays where it is.
const pin = lines()[120].querySelector('[data-pin]').dataset.pin; body.scrollTop = lines()[116].offsetTop - lines()[0].offsetTop; await T.wait(120);
const was = at(pin), fix = document.querySelector(`[data-key="fix-${pin}"]`), before = app.getMarkup(pin).status || 'open'; fix.click(); await T.wait(200);
ok((app.getMarkup(pin).status || 'open') !== before && near(at(pin), was), `fixed in the middle of the list, the line stays in its place (${was.toFixed(0)}, ${at(pin).toFixed(0)})`);
document.querySelector('[data-key="ticking"]').click(); await T.wait(200); ok(near(at(pin), was), `Tick several: it stays as well (${at(pin).toFixed(0)})`);
document.querySelector('[data-key="ticking"]').click(); await T.wait(100);
// The keys go on to lines that were not laid out.
const rows = [...document.querySelectorAll('.df-row')]; rows[0].focus(); for (let k = 0; k < 40; k++) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); await T.wait(100);
const now = document.activeElement.getBoundingClientRect(), box = body.getBoundingClientRect(); ok(document.activeElement === rows[40] && now.top >= box.top - 1 && now.bottom <= box.bottom + 1, 'forty times Down: the forty-first line has the cursor and is in sight');
