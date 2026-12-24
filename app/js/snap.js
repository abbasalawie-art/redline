// Object snaps: a point being placed catches the ends, middles and crossings of the lines in the PDF. Not built yet. What is
// kept already is the choice: which kinds are on, whether any are, and level and upright.
//   app.snap.kinds: [{ id, name, icon, on }]    setKind(id, on)    on    toggle(on?)    level    state    next()    event 'snap'
// The keys F3, F8 and Tab are rows of keys.js, which call toggle(), level and next(). The setting is added here.
// `state` is 'off' (switched off), 'reading', 'on' (ready, or nothing asked yet), 'none' (no lines on this sheet) or 'failed'.

// In the order they are shown. `bit` is the kind's place in prefs.osnap.kinds.
const KINDS = [
  { id: 'end', name: 'Endpoint', icon: 's-end', bit: 1 }, { id: 'mid', name: 'Midpoint', icon: 's-mid', bit: 2 }, { id: 'int', name: 'Intersection', icon: 's-int', bit: 4 },
  { id: 'cen', name: 'Centre', icon: 's-cen', bit: 8 }, { id: 'qua', name: 'Quadrant', icon: 's-qua', bit: 16 }, { id: 'per', name: 'Perpendicular', icon: 's-per', bit: 32 },
  { id: 'near', name: 'Nearest', icon: 's-near', bit: 64 },
];
const USUAL = 1 | 2 | 4 | 8 | 32;       // Quadrant and Nearest catch too much to be on from the start

export function initSnap(app) {
  const pref = app.prefs.osnap = { on: true, kinds: USUAL, ...(app.prefs.osnap || {}) };
  const changed = () => { app.savePrefs(); app.emit('snap'); };
  app.snap = {
    get kinds() { return KINDS.map(({ id, name, icon, bit }) => ({ id, name, icon, on: !!(pref.kinds & bit) })); },
    setKind(id, on) {
      const k = KINDS.find(x => x.id === id);
      if (!k) throw new Error(`There is no snap called "${id}"`);
      const kinds = on ? pref.kinds | k.bit : pref.kinds & ~k.bit;
      if (kinds !== pref.kinds) { pref.kinds = kinds; changed(); }
    },
    get on() { return pref.on; },
    toggle(on = !pref.on) { if (!!on !== pref.on) { pref.on = !!on; changed(); } },
    /** Level and upright: a line that is nearly so is made exactly so. */
    get level() { return app.prefs.snap !== false; },
    set level(on) { if (!!on !== (app.prefs.snap !== false)) { app.prefs.snap = !!on; changed(); } },
    get state() { return pref.on ? 'on' : 'off'; },
    /** The next snap near the cursor, while a point is being placed. False if there is none: then Tab is for the markups. */
    next() { return false; },
  };

  const { h } = app.ui;
  app.ui.addSetting({ order: 30, build() {
    const level = h('input', { type: 'checkbox', id: 'set-snap', checked: app.snap.level });
    level.addEventListener('change', () => { app.snap.level = level.checked; });
    return h('label', { class: 'switch', for: 'set-snap' }, level, h('span', {}, 'Snap: lines click to level and upright, symbols click into line with each other'));
  } });
}
