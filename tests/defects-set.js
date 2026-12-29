// Thirty made-up defects of six trades for tests/defects.pdf, as two visits left them. Runs in the page:
//   const { put } = await import('/tests/defects-set.js'); await put(app);
// Names, firms and addresses are made up.
const M = 72 / 25.4 * 10, X0 = 170, Y0 = 520, H = 1684;                // see make-defects.mjs
// trade, sheet, metres from the corner of the building, what is wrong, due in days, found days ago, photos, [[days ago, status]]
const SET = [
  ['Electrical', 0, 3, 31, 'Downlight not working\nChecked at the switch, there is power. Probably the driver.', 7, 13, 1],
  ['Electrical', 0, 18.5, 24, 'Power outlet behind the desk is loose', -3, 13, 2],
  ['Electrical', 0, 31, 9.5, 'Distribution board has no circuit schedule\nThe door is to have a typed schedule, not a hand-written one.', -3, 13, 1, [[6, 'fixed'], [6.0, 'rejected']]],
  ['Electrical', 0, 34, 5, 'Cable tray earth bond missing at the joint', 0, 13, 1],
  ['Electrical', 0, 46, 27, 'Kitchen isolator is not labelled', 7, 13, 0, [[6, 'fixed']]],
  ['Electrical', 1, 8, 29, 'Two light fittings are out of line with the ceiling grid', 7, 6, 1],
  ['Electrical', 1, 25, 23, 'Floor box lid does not close', 14, 6, 0],
  ['Electrical', 1, 56, 6, 'Isolator for the exhaust fan is out of reach', 7, 0, 3],
  ['Fire', 0, 21, 17.5, 'Exit sign missing above the stair door', -3, 13, 1],
  ['Fire', 0, 45, 17, 'Smoke detector still has its dust cap on', 0, 13, 1, [[0, 'fixed']]],
  ['Fire', 0, 24, 12, 'Penetration in the comms room wall is not sealed\nThree cables, about 60 mm, on the corridor side.', -3, 13, 2, [[6, 'fixed'], [6.0, 'rejected']]],
  ['Fire', 1, 18, 6, 'Emergency light in the stair fails the discharge test', 7, 6, 0],
  ['Fire', 1, 40, 17.5, 'Speaker is louder than the others in the corridor', 14, 0, 0],
  ['Mechanical', 0, 55, 9, 'Condensate drain drips on the cable tray', -10, 13, 1],
  ['Mechanical', 0, 13, 27, 'Diffuser rattles at high speed', 7, 13, 0, [[6, 'fixed']]],
  ['Mechanical', 0, 40, 6, 'No exhaust in the female WC', 0, 13, 0],
  ['Mechanical', 1, 27, 28, 'Thermostat is on the wrong wall', 7, 6, 1],
  ['Hydraulic', 0, 47, 10.5, 'Basin tap leaks at the base', -3, 13, 1],
  ['Hydraulic', 0, 41.5, 23, 'Hot and cold are crossed at the kitchen sink', 7, 13, 0, [[0, 'fixed']]],
  ['Hydraulic', 1, 39, 4, 'Floor waste grate missing', 7, 6, 0],
  ['Builder', 0, 1.5, 21.5, 'Door scrapes the floor', 7, 13, 0, [[6, 'fixed']]],
  ['Builder', 0, 30, 32, 'Ceiling tile broken beside the diffuser', 7, 13, 1],
  ['Builder', 0, 10, 7, 'Scratches on the lobby wall lining, about 2 m long', 14, 13, 2],
  ['Builder', 1, 12, 19, 'Skirting not finished behind the door', 14, 6, 0],
  ['Builder', 1, 50, 30, 'Paint marks on the window frame', 14, 0, 1],
  ['Communications', 0, 25, 6, 'Rack is not earthed', -3, 13, 1],
  ['Communications', 0, 6, 26, 'Data outlets 1.04 and 1.05 are swapped at the patch panel', 7, 13, 0],
  ['Communications', 1, 23, 9, 'Patch leads not tied back, the door hits them', 14, 6, 1],
  ['', 0, 36, 18, 'Who opens this riser? No key on site.', null, 6, 0],
  ['', 1, 5, 5, '', null, 0, 1],
];
export const FIRMS = {
  Electrical: { firm: 'Emu Electrical', contact: 'Dana Example', email: 'dana@emu.example', phone: '02 5550 0101' },
  Fire: { firm: 'Ibis Sprinklers', contact: 'Robin Sample', email: 'jobs@ibis.example', phone: '02 5550 0102' },
  Mechanical: { firm: 'Dingo Air', contact: 'Alex Muster', email: 'alex@dingo.example', phone: '02 5550 0103' },
  Hydraulic: { firm: 'Heron Pipes', contact: 'Kim Specimen', email: 'kim@heron.example', phone: '02 5550 0104' },
};
/** Who sends them. */
export const ME = { name: 'M. Tester', firm: 'Tester Consulting', phone: '02 5550 0199', email: 'm.tester@tester.example' };
export const JOB = { number: 'NH-104', address: '45 Example Street, Sydney' };
/** What each of the six trades has, counted by hand from the list above: to do, overdue, not accepted, fixed, on which sheets. */
export const COUNTED = {
  Electrical: { todo: [1, 2, 3, 4, 6, 7, 8], late: [2, 3], rejected: [3], fixed: [5], sheets: [0, 1] }, Fire: { todo: [9, 11, 12, 13], late: [9, 11], rejected: [11], fixed: [10], sheets: [0, 1] },
  Mechanical: { todo: [14, 16, 17], late: [14], rejected: [], fixed: [15], sheets: [0, 1] }, Hydraulic: { todo: [18, 20], late: [18], rejected: [], fixed: [19], sheets: [0, 1] },
  Builder: { todo: [22, 23, 24, 25], late: [], rejected: [], fixed: [21], sheets: [0, 1] }, Communications: { todo: [26, 27, 28], late: [26], rejected: [], fixed: [], sheets: [0, 1] },
};
export const noteOf = n => SET[n - 1][4];
/** The beginning of the day so many days ago, and so many minutes into it: whatever the time is when a test runs, a visit is all on one day. */
const ago = (d, minutes = 0) => { const t = new Date(); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - d); return t.getTime() + minutes * 6e4; };

/** Something like a photo off a phone: a wall, a floor, a thing on the wall, and grain, so that it weighs what a photo weighs. */
export async function photo(seed, words) {
  const c = document.createElement('canvas'), W = 2016, HH = 1512; c.width = W; c.height = HH;
  const g = c.getContext('2d'); let s = seed * 7919 + 13;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), hue = [38, 205, 90, 25, 210, 160][seed % 6];
  const wall = g.createLinearGradient(0, 0, W, HH); wall.addColorStop(0, `hsl(${hue} 14% 82%)`); wall.addColorStop(1, `hsl(${hue} 12% 58%)`);
  g.fillStyle = wall; g.fillRect(0, 0, W, HH);
  g.fillStyle = `hsl(${hue} 9% 36%)`; g.fillRect(0, HH * 0.8, W, HH * 0.2); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, HH * 0.785, W, HH * 0.02);
  g.filter = 'blur(22px)'; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(W * 0.35, HH * 0.3, W * 0.34, HH * 0.38); g.filter = 'none';
  g.fillStyle = '#e9ecef'; g.fillRect(W * 0.33, HH * 0.26, W * 0.34, HH * 0.38); g.strokeStyle = '#8b9299'; g.lineWidth = 8; g.strokeRect(W * 0.33, HH * 0.26, W * 0.34, HH * 0.38);
  if (seed % 3 === 0) { for (let i = 0; i < 12; i++) { g.fillStyle = i % 5 === 2 ? '#c2410c' : '#1f2937'; g.fillRect(W * (0.36 + (i % 6) * 0.047), HH * (0.31 + Math.floor(i / 6) * 0.15), 62, 130); } }
  else if (seed % 3 === 1) { g.fillStyle = '#334155'; for (const x of [0.42, 0.55]) { g.beginPath(); g.arc(W * x, HH * 0.45, 92, 0, 7); g.fill(); } g.strokeStyle = '#111827'; g.lineWidth = 26; g.beginPath(); g.moveTo(W * 0.55, HH * 0.45); g.bezierCurveTo(W * 0.6, HH * 0.9, W * 0.8, HH * 0.6, W, HH * 0.95); g.stroke(); }
  else { g.strokeStyle = '#111827'; g.lineWidth = 14; g.beginPath(); g.moveTo(W * 0.38, HH * 0.33); for (let i = 0; i < 14; i++) g.lineTo(W * (0.38 + rnd() * 0.25), HH * (0.3 + rnd() * 0.3)); g.stroke(); }
  const px = g.getImageData(0, 0, W, HH), d = px.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(px, 0, 0);
  g.strokeStyle = '#e11d2a'; g.lineWidth = 16; g.beginPath(); g.ellipse(W * 0.52, HH * 0.46, 300, 230, 0, 0, 7); g.stroke();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  return new File([blob], `${words}.jpg`, { type: 'image/jpeg' });
}

/** Put the thirty on the drawing. `firms`, `job`, `me`: kept as the app keeps them. */
export async function put(app, { photos = true, trades = true, firms = true, job = true, me = true } = {}) {
  const { setPinStatus } = await import('/js/trades.js'), { addDays, today } = await import('/js/days.js'), { madeNow } = await import('/js/shapes.js'), { newId } = await import('/js/tools.js'), { k } = await app.viewer.pageInfo(0);
  const stock = photos ? await Promise.all([0, 1, 2, 3, 4, 5].map(async i => (await app.assets.fromFile(await photo(i, `site ${i}`), { max: 2000 })).id)) : [];
  let shot = 0;
  if (me) app.me.set(ME);
  if (job) app.job.set(JOB);
  if (firms) for (const [t, f] of Object.entries(FIRMS)) app.job.setFirm(t, f);
  SET.forEach(([trade, page, x, y, note, due, found, pics, hist], i) => {
    const m = { id: newId(), made: madeNow(new Date(ago(found) + i * 1000)), page, type: 'pin', k, n: i + 1, p: { x: X0 + x * M, y: H - (Y0 + y * M) }, color: '#e11d2a', size: 1, opacity: 1, note, photo: null };
    if (photos && pics) m.photos = Array.from({ length: pics }, () => stock[shot++ % stock.length]);
    if (trades && trade) m.trade = trade;
    if (trades && due !== null) m.due = addDays(today(), due);
    for (const [j, [d, st]] of (hist || []).entries()) setPinStatus(m, st, ago(d, j + 1));
    app.markups.push(m);
  });
  app.changed();
}
