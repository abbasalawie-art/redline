// Count a symbol on a very large sheet: 900,000 drawing steps, 400 lights among them. How long it takes from the tap to the number, and that the
// app is never held up for long meanwhile. The sheet is made here; it takes a lot of memory, so nothing else should run beside it.
//   node tests/drive.mjs tests/heavy/find-count-large.js --size 1680x950
const L = app.PDFLib, until = async (f, ms = 60000) => { for (let t = performance.now(); performance.now() - t < ms;) { if (f()) return true; await T.wait(20); } return false; }, near = (p, l) => l.some(q => Math.hypot(p[0] - q.x, p[1] - q.y) < 1);
const LINES = 300000, W = 2384, H = 1684, out = [], lights = [];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, f = v => v.toFixed(2);
// Lines as in a plan: short ones, most of them level or upright, in several colours, each stroked by itself.
for (let i = 0; i < LINES; i++) { if (i % 50 === 0) out.push(`${[0, 0.3, 0.6][(i / 50) % 3]} G`); const x = rnd() * W, y = rnd() * H, l = 2 + rnd() * 18, u = rnd(), [dx, dy] = u < 0.45 ? [l, 0] : u < 0.9 ? [0, l] : [l * (rnd() - 0.5), l * (rnd() - 0.5)]; out.push(`q ${f(x)} ${f(y)} m ${f(x + dx)} ${f(y + dy)} l S Q`); }
// The light: a ring with a cross in it, D1 beside it.
const ring = (x, y, r) => { const k = r * 0.5523; return `${f(x + r)} ${f(y)} m ${f(x + r)} ${f(y + k)} ${f(x + k)} ${f(y + r)} ${f(x)} ${f(y + r)} c ${f(x - k)} ${f(y + r)} ${f(x - r)} ${f(y + k)} ${f(x - r)} ${f(y)} c ${f(x - r)} ${f(y - k)} ${f(x - k)} ${f(y - r)} ${f(x)} ${f(y - r)} c ${f(x + k)} ${f(y - r)} ${f(x + r)} ${f(y - k)} ${f(x + r)} ${f(y)} c S`; };
for (let i = 0; i < 400; i++) { const x = 60 + (i % 25) * 92 + (i % 7), y = 60 + Math.floor(i / 25) * 98 + (i % 5); lights.push([x, H - y]); out.push(`0 0 1 RG ${ring(x, y, 5)} ${f(x - 3.5)} ${f(y - 3.5)} m ${f(x + 3.5)} ${f(y + 3.5)} l S ${f(x - 3.5)} ${f(y + 3.5)} m ${f(x + 3.5)} ${f(y - 3.5)} l S BT /F1 5 Tf ${f(x + 7)} ${f(y - 6)} Td (D1) Tj ET`); }
const d = await L.PDFDocument.create(), font = await d.embedFont(L.StandardFonts.Helvetica), page = d.addPage([W, H]); page.node.setFontDictionary(L.PDFName.of('F1'), font.ref);
page.node.set(L.PDFName.of('Contents'), d.context.register(d.context.flateStream(out.join('\n')))); out.length = 0;
await T.fresh('/tests/test-2page.pdf'); await app.openBytes('Large.pdf', new Uint8Array(await d.save())); await until(() => app.doc && app.doc.name === 'Large.pdf' && !app.el.layer.classList.contains('loading') && document.getElementById('busy').hidden); await T.wait(1500);

const steps = (await (await app.doc.pdf.getPage(1)).getOperatorList({ annotationMode: 0 })).fnArray.length; ok(steps >= 900000, `${steps.toLocaleString('en')} drawing steps`);
app.alike.start(); const p = lights[211]; app.viewer.setView({ scale: 2, tx: 300 - p[0] * 2, ty: 300 - p[1] * 2 }); await T.wait(2500);
let worst = 0, last = performance.now(), on = true; const c = new MessageChannel(); c.port1.onmessage = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (on) c.port2.postMessage(0); }; c.port2.postMessage(0);
const said = new Set(), t0 = performance.now(); T.tap(p[0] + 5, p[1]); while (!app.alike.showing && performance.now() - t0 < 60000) { const b = document.getElementById('busy'); if (!b.hidden) said.add(b.textContent.trim()); await new Promise(r => setTimeout(r, 10)); } const ms = performance.now() - t0; await T.wait(50); on = false;
const got = app.alike.showing ? [...app.alike.run.items.values()].filter(e => e.line.state === 'sure') : [];
const asked = app.alike.showing ? [...app.alike.run.items.values()].filter(e => e.line.state === 'ask') : [];
// Among so many lines some end on a light: that one looks as if it had something more in it, and is asked about.
ok(got.length > 380 && got.every(e => lights.some(q => near(q, [e]))) && lights.every(q => near(q, [...got, ...asked])), `${got.length} counted, all of them lights, and the other ${400 - got.length} are asked about (${asked.length}: ${app.alike.run.lines.filter(l => l.state === 'ask').map(l => l.kind)})`); ok(ms < 2000, `from the tap to the number: ${Math.round(ms)} ms`); ok(worst < 200, `the longest halt: ${Math.round(worst)} ms`); ok([...said].some(t => /Searching this sheet…/.test(t)), `meanwhile it says "${[...said].join('", "')}"`);
