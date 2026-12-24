// Which look the app takes, and what stands where in it. The three looks are three grids of one page (css/frame.css): the
// same buttons, with the same listeners, are moved from one slot to another; nothing is built twice.
//   app.look = { name: 'pc' | 'pad' | 'phone', pc, pad, phone, tall }        event 'look'
//   app.layout.arrange()    after a setting changed that moves something (the width of the panel, the side of the tools)
const NARROW = 720, LOW = 500;        // up to this wide or this high it is a phone

// slot (data-slot in index.html) → what stands in it, in order. What a look has no room for goes to `away`.
const PLACES = {
  pc: {
    'bar-first': ['btn-files', 'btn-save', 'btn-export'], 'bar-undo': ['btn-undo', 'btn-redo'], tab: ['doc-name'],
    'status-sheet': ['btn-prev', 'btn-pages', 'btn-next'], 'status-fit': ['btn-fit'], 'status-prompt': ['hint'], 'status-markups': ['btn-list'],
    away: ['btn-more'],
  },
  pad: {
    'side-files': ['btn-files'], 'tabs-first': ['btn-more'], tab: ['doc-name'], 'tabs-last': ['btn-export'], 'bar-undo': ['btn-undo', 'btn-redo'],
    'status-sheet': ['btn-prev', 'btn-pages', 'btn-next'], 'status-fit': ['btn-fit'], 'status-prompt': ['hint'], 'status-markups': ['btn-list'],
    away: ['btn-save'],
  },
  phone: {
    'bar-first': ['btn-more', 'btn-pages'], heading: ['doc-name'], 'bar-undo': ['btn-undo', 'btn-redo', 'btn-list'],
    'stage-sheets': ['btn-prev', 'btn-next'], 'stage-fit': ['btn-fit'], 'stage-prompt': ['hint'],
    away: ['btn-files', 'btn-save', 'btn-export'],
  },
};

const PANEL_W = 236, PANEL_LEAST = 200, PANEL_MOST = 420;       // the docked panel on the PC
// The 24 tools of the PC stand in one row down the side while the window is high enough for them: 32 each, or 28; below that
// they stand two abreast.
const RAIL_FULL = 829, RAIL_CLOSE = 733, PC_BARS = 32 + 44 + 30;

export function initLayout(app) {
  const root = document.documentElement, box = document.getElementById('app'), { stage } = app.el;
  const coarse = window.matchMedia('(pointer: coarse)');
  const asked = new URLSearchParams(location.search).get('look'), fixed = Object.hasOwn(PLACES, asked || '') ? asked : null;       // for testing: ?look=phone
  let size = null;           // of #app, when the look was worked out last

  /** A field to type in has the cursor: on an iPad the keyboard then takes half of the height. */
  const typing = () => { const e = document.activeElement; return !!e && e.matches('textarea, select, [contenteditable], input:not([type="checkbox"], [type="radio"], [type="button"], [type="file"], [type="range"])'); };

  function lookFor(w, h) {
    if (fixed) return fixed;
    if (w <= NARROW) return 'phone';
    let low = h <= LOW;
    // Less height while somebody types says nothing about the device. Turned round meanwhile, its own size does.
    if (low && size && typing()) low = w === size.w ? app.look.phone : Math.min(screen.width, screen.height) <= LOW;
    return low ? 'phone' : coarse.matches ? 'pad' : 'pc';
  }

  function place() {
    const held = document.activeElement;
    for (const [slot, ids] of Object.entries(PLACES[app.look.name])) {
      const at = document.querySelector(`[data-slot="${slot}"]`);
      for (const id of ids) at.append(document.getElementById(id));
    }
    // An element that is moved loses the focus: whoever goes through the bars with the Tab key would start again.
    if (held && held !== document.activeElement && held.isConnected && held !== document.body) held.focus({ preventScroll: true });
  }

  /** Work out the look. True if it is another one than before. */
  function decide() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return false;
    const name = lookFor(w, h), tall = h > w, was = app.look;
    size = { w, h };
    if (was && was.name === name && was.tall === tall) return false;
    app.look = { name, pc: name === 'pc', pad: name === 'pad', phone: name === 'phone', tall };
    root.dataset.look = name;
    root.toggleAttribute('data-tall', tall);
    if (!was || was.name !== name) place();
    return true;
  }

  /** Everything the size and the settings decide, apart from the look. */
  function settle() {
    const { pc, pad } = app.look, h = box.clientHeight - PC_BARS;
    const w = Number(app.prefs.panelW) || PANEL_W;
    if (pc) root.style.setProperty('--panel-w', `${Math.round(Math.max(PANEL_LEAST, Math.min(PANEL_MOST, w)))}px`); else root.style.removeProperty('--panel-w');
    root.dataset.rail = !pc || h >= RAIL_FULL ? 'one' : h >= RAIL_CLOSE ? 'close' : 'two';
    root.dataset.tools = pad && app.prefs.toolSide === 'left' ? 'left' : 'right';
  }

  // The drawing stays where it is on the screen while the room for it changes (viewer.resized). It has to hear of a move
  // that leaves the size as it was, too, and no observer tells of that.
  let spot = null;
  function stageMoved(always) {
    const r = stage.getBoundingClientRect(), was = spot || r;
    spot = { left: r.left, top: r.top, w: r.width, h: r.height };
    const dx = r.left - was.left, dy = r.top - was.top;
    if (always || dx || dy) app.viewer.resized({ dx, dy });
  }

  function arrange() {
    const other = decide();
    settle();
    if (other) app.emit('look');
    stageMoved(false);
  }

  decide();
  settle();
  // After layout and before the picture is painted, so the old arrangement is never seen in the new size.
  new ResizeObserver(entries => {
    if (entries.some(e => e.target === box)) { const other = decide(); settle(); if (other) app.emit('look'); }
    stageMoved(true);
  }).observe(box);
  new ResizeObserver(() => stageMoved(true)).observe(stage);
  coarse.addEventListener('change', arrange);
  // On the phone the properties come up with a tool and go with it. The drawing makes room at once, so that whoever draws
  // straight away, and a script, starts on the page as it is going to stand. What follows in the same breath (a tool put
  // down and a markup picked) can bring back the size the observer saw last, of which it says nothing: so look once more.
  app.on('tool', () => {
    if (!app.look.phone) return;
    stageMoved(true);
    requestAnimationFrame(() => { const r = stage.getBoundingClientRect(); if (r.width !== spot.w || r.height !== spot.h) stageMoved(true); });
  });
  // The keyboard goes down after the field has been left, not with it. (The end of a note is told by 'state' too: a window
  // that is not in front hears nothing of the cursor.)
  const left = () => { if (size && box.clientHeight <= LOW && !app.look.phone) setTimeout(() => { if (!typing()) arrange(); }, 250); };
  document.addEventListener('focusout', left);
  app.on('state', left);

  app.layout = { arrange, PANEL_LEAST, PANEL_MOST };
}
