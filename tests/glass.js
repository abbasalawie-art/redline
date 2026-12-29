// Real fingers, a Pencil, the keyboard on the glass and a device that is turned, for the tests of iPad and phone. All of it goes through the browser itself.
//   const { touch, swipe, pen, keyboard, turn, tight } = glass({ T });
// (drive.mjs has only a tap of one finger; T.finger and its kin are events a script makes up, which capture nothing and scroll nothing.)
export function glass({ T }) {
  const cdp = (send, atOnce = false) => new Promise(res => { const key = Math.random().toString(36).slice(2); window.__shots[key] = res; window.__say(JSON.stringify({ key, send, atOnce })); });
  const P = at => at.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 9, radiusY: 9, force: 0.5 }));
  /** touch.down([[x, y], …]), touch.move([[x, y], …]), touch.up(): every finger that is on the glass, each time. */
  const touch = { down: at => cdp([['Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: P(at) }]]), move: at => cdp([['Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: P(at) }]]), up: () => cdp([['Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }]]), cancel: () => cdp([['Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }]]) };
  /** One finger from here to there. All of it is sent at once: on a busy PC it would else be a finger that is held still first, which aims. */
  async function swipe(from, to, n = 8) {
    const at = i => [[from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n]];
    await cdp([['Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: P([from]) }], ...Array.from({ length: n }, (_, i) => ['Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: P(at(i + 1)) }]), ['Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }]], true);
  }
  /** The Pencil. */
  const nib = (type, x, y, buttons) => ['Input.dispatchMouseEvent', { type, x, y, buttons, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'pen', force: 0.5 }];
  const pen = {
    down: (x, y) => cdp([nib('mouseMoved', x, y, 0), nib('mousePressed', x, y, 1)]), move: (x, y) => cdp([nib('mouseMoved', x, y, 1)]), up: (x, y) => cdp([nib('mouseReleased', x, y, 0)]),
    line: (from, to, n = 8) => cdp([nib('mouseMoved', ...from, 0), nib('mousePressed', ...from, 1), ...Array.from({ length: n }, (_, i) => nib('mouseMoved', from[0] + ((to[0] - from[0]) * (i + 1)) / n, from[1] + ((to[1] - from[1]) * (i + 1)) / n, 1)), nib('mouseReleased', ...to, 0)], true),
    async tap(x, y) { await pen.down(x, y); await pen.up(x, y); },
  };
  /** The keyboard of an iPad or iPhone, so many pixels high (0: away). It lies over the page: the window keeps its size, and only visualViewport tells. */
  async function keyboard(px) {
    const v = window.visualViewport;
    if (px) Object.defineProperty(v, 'height', { get: () => innerHeight - px, configurable: true }); else delete v.height;
    v.dispatchEvent(new Event('resize')); await T.wait(120);
  }
  /** The device is turned, or another one is taken. */
  const turn = async (width, height) => { await cdp([['Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }]]); await T.wait(400); };
  const there = e => e.getClientRects().length > 0 && !e.disabled && getComputedStyle(e).visibility !== 'hidden' && (!e.checkVisibility || e.checkVisibility());          // the last: not in a list that is folded
  const CONTROLS = 'button, input:not([type=hidden]):not([type=file]), textarea, select, summary, a[href], [role=button], [role=tab], [role=menuitem], [role=option]';
  /** What is wrong with a control where it is now, '' if nothing; null if it cannot be seen at all. */
  function wrong(e, least) {
    if (!there(e)) return null;
    const own = /^(checkbox|radio)$/.test(e.type) && e.closest('label') || e, r = own.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2;
    if (mx < 0 || my < 0 || mx > innerWidth || my > innerHeight) return null;
    const mine = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (own.contains(t) || (!!t.closest('label') && t.closest('label').control === e)); };
    if (!mine(mx, my)) { const t = document.elementFromPoint(mx, my); return `under ${t ? `${t.tagName.toLowerCase()}#${t.id}.${t.getAttribute('class')}` : 'nothing'}`; }
    // As far as it answers from its middle: something that lies beside it may take a part of it.
    const reach = (dx, dy) => { let n = 0; while (n < 60 && mine(mx + dx * (n + 1), my + dy * (n + 1))) n++; return n; }, w = Math.min(r.width, reach(-1, 0) + reach(1, 0) + 1), t = Math.min(r.height, reach(0, -1) + reach(0, 1) + 1);
    return w < least - 1.5 || t < least - 1.5 ? `${Math.round(w)} x ${Math.round(t)}` : '';
  }
  /**
   * What a finger does not get hold of: controls that are lower or narrower than 44 px where one can press them, that something lies over, or that cannot be brought into view. `[]` is good.
   * All that scrolls in `root` is scrolled from its beginning to its end, as a head and a foot that stay may lie over what is there at the moment.
   */
  async function tight(root, least = 44) {
    const best = new Map(), look = () => { for (const e of root.querySelectorAll(CONTROLS)) { if (best.get(e) === '') continue; const w = wrong(e, least); if (w !== null || !best.has(e)) best.set(e, w); } };
    look();
    for (const s of [root, ...root.querySelectorAll('*')]) {
      const how = getComputedStyle(s), down = s.scrollHeight > s.clientHeight + 2 && /auto|scroll/.test(how.overflowY), across = s.scrollWidth > s.clientWidth + 2 && /auto|scroll/.test(how.overflowX);
      if ((!down && !across) || s.tagName === 'TEXTAREA' || !s.clientHeight) continue;
      const was = [s.scrollTop, s.scrollLeft], drawn = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));          // what comes into view is drawn with the next picture only
      if (down) for (let y = 0; y < s.scrollHeight; y += Math.max(20, Math.min(40, s.clientHeight * 0.3))) { s.scrollTop = y; await drawn(); look(); }
      if (across) for (let x = 0; x < s.scrollWidth; x += Math.max(20, s.clientWidth * 0.3)) { s.scrollLeft = x; await drawn(); look(); }
      [s.scrollTop, s.scrollLeft] = was;
    }
    return [...best].filter(([e, w]) => w || (w === null && there(e))).map(([e, w]) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') || (e.closest('label') || e).textContent || e.placeholder || e.type || '').trim().slice(0, 40)}": ${w ?? 'cannot be brought into view'}`);
  }
  return { cdp, touch, swipe, pen, keyboard, turn, tight };
}
