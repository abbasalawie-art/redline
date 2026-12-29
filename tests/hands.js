// What the tests of the defects press and read, with the real hand of drive.mjs: every press is counted, and is made where the thing can be seen.
//   const { $, sheet, until, same, says, btn, tapOn, press, type, taps, shared, files, canShare } = hands({ app, T, hand, ok });
export function hands({ app, T, hand, ok }) {
  const $ = id => document.getElementById(id), sheet = $('sheet'), look = document.documentElement.dataset.look || document.body.dataset.look, touch = matchMedia('(pointer: coarse)').matches, dark = document.documentElement.dataset.theme === 'dark';
  const until = async (f, ms = 20000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return true; await T.wait(50); } return false; };
  const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}${JSON.stringify(a) === JSON.stringify(b) ? '' : `: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`}`);
  const seen = e => !!e && e.getClientRects().length > 0, says = (root = sheet) => root.innerText.replace(/\s+/g, ' ').trim();
  const btn = (label, root = sheet) => [...root.querySelectorAll('button')].find(b => seen(b) && [b.textContent.trim(), b.getAttribute('aria-label')].includes(label));
  const taps = { n: 0 };
  async function tapOn(e) {
    taps.n++;
    const r = e.getBoundingClientRect(), box = [sheet, $('pop')].find(b => b.contains(e)), foot = sheet.contains(e) && !e.closest('.box-foot, .df-foot, .send-work') && sheet.querySelector('.box-foot, .df-foot, .send-work');
    const head = sheet.contains(e) && !e.closest('.sheet-head') && sheet.querySelector('.sheet-head');
    if (box && (r.top < (head ? head.getBoundingClientRect().bottom : 0) || r.bottom > innerHeight || (foot && seen(foot) && r.bottom > foot.getBoundingClientRect().top))) { e.scrollIntoView({ block: 'center' }); await T.wait(30); }
    const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, there = document.elementFromPoint(x, y);
    if (!there || !(e.contains(there) || there.contains(e))) ok(false, `nothing lies over "${e.textContent.trim() || e.getAttribute('aria-label')}": ${there && there.outerHTML.slice(0, 80)}`);
    await (touch ? hand.tap(x, y) : hand.click(x, y));
    await T.wait(60);
  }
  const press = async (label, root = sheet) => { const b = btn(label, root); if (b) await tapOn(b); else ok(false, `there is a button "${label}": ${says(root).slice(0, 200)}`); };
  /** Into the field that has the cursor, as if it were typed. */
  const type = (t, e = document.activeElement) => { e.focus(); e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  // What the app saves, instead of a download; and a share sheet that does what the test wants of it.
  const files = [], shared = [], will = { keep: true, share: 'goes' };
  app.ui.saveFile = async f => { if (!will.keep) return false; files.push(f); await fetch(`/__save?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f.bytes }); return true; };
  const canShare = yes => {
    Object.defineProperty(navigator, 'canShare', { value: () => yes, configurable: true });
    // As a browser has it: while one share sheet is open there is no second one. 'waits': it stays open until will.close() is called, with the name of an error or without.
    let open = false; const close = () => { open = false; };
    Object.defineProperty(navigator, 'share', { value: async ({ files: fs }) => { if (open) throw Object.assign(new Error('open'), { name: 'InvalidStateError' }); if (will.share === 'waits') { open = true; await new Promise((res, no) => { will.close = name => { close(); if (name) no(Object.assign(new Error(name), { name })); else res(); }; }); } else if (will.share !== 'goes') throw Object.assign(new Error(will.share), { name: will.share }); shared.push(fs.map(f => f.name)); }, configurable: true });
  };
  return { $, sheet, look, phone: look === 'phone', touch, dark, until, same, seen, says, btn, taps, tapOn, press, type, files, shared, will, canShare };
}
