// Dark drawing: the sheet itself dark, light lines on a dark ground. It is only a way of looking: what is exported, printed, cut out or
// saved knows nothing of it. Apart from light or dark of the app (theme.js); kept on this device as prefs.darkSheet.
//
// What stood out from white paper stands out as much from the dark ground: the contrast a colour has on white sets the contrast it gets
// here, and its hue is kept. The viewer lays a table of colours made this way over the finished picture of the sheet; markups keep
// their own colour as long as it can be seen, and photos stay photos.
//   app.darkSheet.on    choose(on)    flip()    event 'look'
export const GROUND = '#1e2228';
/** What only this drawing has, and what only the one laid over it has, on white paper. Neither is red: that is what markups are drawn in. */
export const CHANGED = { here: '#0060be', there: '#ce5400' };

const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, enc = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], bright = c => lum(c.map(lin));
const isHex = c => typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);
const long = c => (c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c).toLowerCase();
const rgbOf = c => { const l = long(c); return [1, 3, 5].map(i => parseInt(l.slice(i, i + 2), 16)); };
const hexOf = c => `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
/** How well one colour can be read on another, 1 to 21. */
export const contrast = (a, b) => { const x = bright(rgbOf(a)), y = bright(rgbOf(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const tables = new Map();
const at = (r, g, b) => ((b >> 2) << 12) | ((g >> 2) << 6) | (r >> 2);
/**
 * For every colour, in 64 steps for each part, the one it gets on this ground, as a canvas stores it. Made once. The rule: `u` is how far a
 * colour stands out from white paper (0 white, 1 black), `want` how bright it has to be to stand out as far from the ground, the middle a
 * little more, since light on dark looks weaker. Greys lean to the ground; a colour keeps its hue, and a pale one is made stronger.
 */
export function table(ground = GROUND) {
  if (tables.has(ground)) return tables.get(ground);
  const t = new Uint32Array(64 ** 3), [G0, G1, G2] = rgbOf(ground).map(lin), Lg = lum([G0, G1, G2]), most = Math.log(1.05 / (Lg + 0.05)), l21 = Math.log(21);
  const L = Float64Array.from({ length: 64 }, (_, i) => lin(i * 255 / 63)), fine = 1 << 14, E = Uint8Array.from({ length: fine + 1 }, (_, i) => enc(i / fine)), out = v => E[v <= 0 ? 0 : v >= 1 ? fine : (v * fine + 0.5) | 0];
  for (let b = 0, i = 0; b < 64; b++) for (let g = 0; g < 64; g++) for (let r = 0; r < 64; r++, i++) {
    const x = L[r], y = L[g], z = L[b], u = Math.log(1.05 / (0.2126 * x + 0.7152 * y + 0.0722 * z + 0.05)) / l21, want = (Lg + 0.05) * Math.exp(most * u + 0.3 * Math.sin(Math.PI * u)) - 0.05;
    const k = (want - Lg) / (1 - Lg);
    let p = G0 + k * (1 - G0), q = G1 + k * (1 - G1), s = G2 + k * (1 - G2);
    const top = r > g ? (r > b ? r : b) : g > b ? g : b, low = (r < g ? (r < b ? r : b) : g < b ? g : b) / (top || 1), strong = top ? 1 - low * low * low : 0;
    if (strong) {
      const peak = L[top], hx = x / peak, hy = y / peak, hz = z / peak, Lh = 0.2126 * hx + 0.7152 * hy + 0.0722 * hz, down = want <= Lh ? want / Lh : 1, up = want <= Lh ? 0 : (want - Lh) / (1 - Lh);
      p = (hx * down + up * (1 - hx)) * strong + p * (1 - strong); q = (hy * down + up * (1 - hy)) * strong + q * (1 - strong); s = (hz * down + up * (1 - hz)) * strong + s * (1 - strong);
    }
    t[i] = ((255 << 24) | (out(s) << 16) | (out(q) << 8) | out(p)) >>> 0;
  }
  tables.set(ground, t);
  return t;
}
/** A colour out of the table, whatever its contrast. */
export function turned(colour, ground = GROUND) {
  if (!isHex(colour)) return colour;
  const v = table(ground)[at(...rgbOf(colour))];
  return hexOf([v & 255, (v >> 8) & 255, (v >> 16) & 255]);
}
/** The colour of a markup on this ground: its own if it can be seen there, else the one out of the table. */
export function onDark(colour, ground = GROUND) {
  if (!isHex(colour)) return colour;
  if (contrast(colour, ground) >= 3 || bright(rgbOf(ground)) > 0.18) return long(colour);          // on a light fill it is as easy or hard to read as it is on paper
  return turned(colour, ground);
}

const breath = () => new Promise(go => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); go(); }; c.port2.postMessage(0); });
/** Lay the table over a picture, strip by strip with a pause between. `keep`: places that stay as they are, in pixels. False if it was given up because `late()` said so. */
export async function darken(canvas, { ground = GROUND, keep = [], late } = {}) {
  const { width: w, height: h } = canvas, ctx = canvas.getContext('2d'), t = table(ground);
  const stay = keep.map(k => { const x0 = Math.max(0, Math.round(k.x)), y0 = Math.max(0, Math.round(k.y)); return { x0, y0, x1: Math.min(w, Math.round(k.x + k.w)), y1: Math.min(h, Math.round(k.y + k.h)) }; }).filter(k => k.x1 > k.x0 && k.y1 > k.y0);
  for (let y = 0; y < h; y += 256) {
    if (y) await breath();
    if (late && late()) return false;
    const rows = Math.min(256, h - y), img = ctx.getImageData(0, y, w, rows), px = new Uint32Array(img.data.buffer);
    const saved = stay.filter(k => k.y0 < y + rows && k.y1 > y).map(k => { const top = Math.max(k.y0, y), n = Math.min(k.y1, y + rows) - top, cut = new Uint32Array((k.x1 - k.x0) * n); for (let r = 0; r < n; r++) cut.set(px.subarray((top - y + r) * w + k.x0, (top - y + r) * w + k.x1), r * (k.x1 - k.x0)); return { ...k, top, n, cut }; });
    let last = 0, to = 0;
    for (let i = 0; i < px.length; i++) {
      const p = px[i];
      if (p !== last) { last = p; to = t[((p >>> 6) & 0x3f000) | ((p >>> 4) & 0xfc0) | ((p >>> 2) & 63)]; }          // most of a sheet is long runs of paper
      px[i] = to;
    }
    for (const { x0, x1, top, n, cut } of saved) for (let r = 0; r < n; r++) px.set(cut.subarray(r * (x1 - x0), (r + 1) * (x1 - x0)), (top - y + r) * w + x0);
    ctx.putImageData(img, 0, y);
  }
  return true;
}

/**
 * Where the photos on a page are, in points of the page: pictures that touch count as one (drivers cut photos into bands), and one is a
 * photo if it covers 1.5 % of the sheet or more and hardly any of it is paper white. A scan or a plan put in as a picture is mostly white
 * and goes dark with the rest. `canvas`: the whole sheet as drawn, before any of this. pdf.js has noted where the pictures are.
 */
export function photosOn(page, canvas) {
  const list = page.imageCoordinates, { width: w, height: h } = canvas, { width: W, height: H } = page.getViewport({ scale: 1 });
  if (!list || !list.length) return [];
  const boxes = [], hair = 1 / 4096;          // they are noted that coarsely: rather a hair less than a rim of white round a photo
  for (let i = 0; i + 5 < list.length; i += 6) {
    const [ax, ay, bx, by, cx, cy] = list.subarray(i, i + 6), dx = bx + cx - ax, dy = by + cy - ay, xs = [ax, bx, cx, dx], ys = [ay, by, cy, dy];
    const b = { x0: Math.max(0, Math.min(...xs)), y0: Math.max(0, Math.min(...ys)), x1: Math.min(1, Math.max(...xs)), y1: Math.min(1, Math.max(...ys)) };
    if (b.x1 > b.x0 && b.y1 > b.y0) boxes.push(b);
  }
  boxes.sort((a, b) => a.x0 - b.x0);
  const of = boxes.map((_, i) => i), root = i => { while (of[i] !== i) i = of[i] = of[of[i]]; return i; }, near = 0.002;
  if (boxes.length < 6000) for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length && boxes[j].x0 <= boxes[i].x1 + near; j++) if (boxes[j].y0 <= boxes[i].y1 + near && boxes[j].y1 >= boxes[i].y0 - near) of[root(j)] = root(i);
  const groups = new Map();
  boxes.forEach((b, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(b); });
  const out = [], area = b => (b.x1 - b.x0) * (b.y1 - b.y0);
  for (const g of groups.values()) {
    const all = { x0: Math.min(...g.map(b => b.x0)), y0: Math.min(...g.map(b => b.y0)), x1: Math.max(...g.map(b => b.x1)), y1: Math.max(...g.map(b => b.y1)) }, sum = g.reduce((s, b) => s + area(b), 0);
    if (Math.min(sum, area(all)) < 0.015) continue;
    const parts = sum > area(all) * 0.95 ? [all] : g;          // bands of one photo make one box; pictures that only touch at a corner do not
    let seen = 0, white = 0;
    for (const b of parts) {
      const x = Math.floor(b.x0 * w), y = Math.floor(b.y0 * h), bw = Math.min(w - x, Math.max(1, Math.round((b.x1 - b.x0) * w))), bh = Math.min(h - y, Math.max(1, Math.round((b.y1 - b.y0) * h)));
      const px = new Uint32Array(canvas.getContext('2d').getImageData(x, y, bw, bh).data.buffer), step = Math.max(1, Math.floor(px.length / 60000)) | 1;
      for (let i = 0; i < px.length; i += step) { seen++; const p = px[i]; if ((p & 255) > 249 && ((p >> 8) & 255) > 249 && ((p >> 16) & 255) > 249) white++; }
    }
    if (white < seen * 0.15) for (const b of parts) out.push({ x: (b.x0 + hair) * W, y: (b.y0 + hair) * H, w: (b.x1 - b.x0 - 2 * hair) * W, h: (b.y1 - b.y0 - 2 * hair) * H });
  }
  return out;
}

const white = c => isHex(c) && rgbOf(c).every(v => v >= 250);
function boxOf(it) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of it.d) for (let i = 1; i + 1 < c.length; i += 2) { x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]); }
  return { x0, y0, x1, y1 };
}
const within = (a, b) => a.x0 >= b.x0 - 0.5 && a.y0 >= b.y0 - 0.5 && a.x1 <= b.x1 + 0.5 && a.y1 <= b.y1 + 0.5;
/**
 * The items of one part of a markup in the colours for a dark sheet. What lies on a solid fill of its own is judged against that, all else
 * against the sheet. White that covers, or stands round something to part it from the lines below, becomes the ground.
 */
export function dressed(part, ground = GROUND) {
  const fills = [];
  const under = b => { for (let i = fills.length - 1; i >= 0; i--) if (within(b, fills[i].box)) return fills[i].colour; return ground; };
  return part.items.map(it => {
    const blend = it.blend === 'multiply' ? 'screen' : it.blend;
    if (it.t === 'text') { const l = it.lines[0]; return { ...it, color: onDark(it.color, l ? under({ x0: l.x, x1: l.x, y0: l.y, y1: l.y }) : ground) }; }
    if (it.t !== 'path') return { ...it, blend, tint: it.tint && onDark(it.tint, ground) };
    const box = it.fill || fills.length ? boxOf(it) : null, below = box ? under(box) : ground;
    const fill = it.fill && (white(it.fill) ? ground : onDark(it.fill, below)), stroke = it.stroke && (white(it.stroke) ? (it.fill && !white(it.fill) ? it.stroke : ground) : onDark(it.stroke, below));
    if (it.fill && it.opacity >= 0.6) fills.push({ box, colour: fill });
    return { ...it, blend, fill, stroke };
  });
}

// ---- symbols that are pictures ----
const kinds = new Map();         // asset id → what it is, or the promise of it
/** 'ink': lines without colour, to be turned light; 'mixed': in colour, with black in it; 'own': stays as it is, a photo or in colour. */
export function kindOf(a, then) {
  if (!a || a.kind !== 'img' || !a.alpha) return 'own';
  const k = kinds.get(a.id);
  if (typeof k === 'string') return k;
  const p = k || judge(a).catch(() => 'own').then(is => { kinds.set(a.id, is); return is; });
  if (!k) kinds.set(a.id, p);
  if (then) p.then(then);
  return null;
}
async function judge(a) {
  const pic = await createImageBitmap(new Blob([a.bytes], { type: a.mime })), f = Math.min(1, 200 / Math.max(pic.width, pic.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(pic.width * f)); c.height = Math.max(1, Math.round(pic.height * f));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(pic, 0, 0, c.width, c.height); pic.close();
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  c.width = c.height = 0;
  let ink = 0, colour = 0, black = 0, middle = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 90) continue;
    const hi = Math.max(data[i], data[i + 1], data[i + 2]), lo = Math.min(data[i], data[i + 1], data[i + 2]);
    ink++;
    if (hi - lo > 36) colour++; else if (hi < 90) black++; else if (hi < 225) middle++;
  }
  if (!ink) return 'own';
  const full = ink > data.length / 4 * 0.9;
  if (colour < ink * 0.03) return full && middle > ink * 0.5 ? 'own' : 'ink';          // a photo without colour is all middle greys
  return !full && black > ink * 0.08 ? 'mixed' : 'own';
}

// ---- the switch ----
export function initDark(app) {
  const { h } = app.ui, root = document.documentElement;
  let on = !!app.prefs.darkSheet, turn = 0;
  const paint = () => { if (on) root.dataset.sheet = 'dark'; else delete root.dataset.sheet; root.style.setProperty('--ground', GROUND); for (const [k, c] of Object.entries(CHANGED)) root.style.setProperty(`--${k}`, on ? turned(c) : c); };          // --here, --there: for the keys to What changed

  async function choose(want) {
    if (!!want === on) return;
    on = !!want;
    app.prefs.darkSheet = on;
    app.savePrefs();
    const mine = ++turn;
    await app.viewer.setDark(on);          // the sheet first, so that all of it turns at one moment
    if (mine !== turn) return;
    paint();
    if (app.doc) app.renderAll();
    if (app.editing) app.editorReposition();
    app.emit('look');
    smallAgain();
  }

  /** A small picture of a page has just been drawn into `canvas`: dark like the sheet. */
  async function small(canvas, page) {
    if (!on) return;
    const { width: W } = page.getViewport({ scale: 1 }), k = canvas.width / W;
    await darken(canvas, { keep: photosOn(page, canvas).map(p => ({ x: p.x * k, y: p.y * k, w: p.w * k, h: p.h * k })) });
  }
  /** The list of the sheets is open: its small pictures once more. */
  async function smallAgain() {
    const mine = turn, d = app.doc;
    for (const canvas of document.querySelectorAll('.page-tile[data-page] canvas')) {
      const i = Number(canvas.closest('.page-tile').dataset.page);
      if (canvas.width < 20 || !d) continue;          // not drawn yet: it comes as the sheet is now
      try {
        const page = await d.pdf.getPage(i + 1);
        if (mine !== turn || app.doc !== d) return;
        if (!(await app.hasFields(d.pdf, i)) && app.viewer.copySmall(page, canvas)) continue;
        const c = h('canvas', { width: canvas.width, height: canvas.height });
        await app.revu.prepare(d.pdf, i);
        await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: page.getViewport({ scale: c.width / page.getViewport({ scale: 1 }).width }), recordImages: true, ...app.viewer.options(d.pdf) }).promise;
        await small(c, page);
        if (mine === turn) canvas.getContext('2d').drawImage(c, 0, 0);
        c.width = c.height = 0;
        app.viewer.letGo(page);
      } catch { /* closed in the meantime */ }
    }
  }

  app.darkSheet = {
    get on() { return on; },
    choose, small,
    flip: () => choose(!on),
    /** The colour the words of a text markup are drawn in, for the field they are typed in. */
    words(m) { const own = m.textColor || m.color; if (!on) return own; for (const p of app.shapesOf(m).parts) { const t = dressed(p).find(it => it.t === 'text'); if (t) return t.color; } return onDark(own); },
  };
  paint();
  app.viewer.setDark(on);

  app.ui.addSetting({ order: 6, build() {
    const box = h('input', { type: 'checkbox', id: 'set-dark-sheet', checked: on });
    box.addEventListener('change', () => choose(box.checked));
    return h('label', { class: 'switch', for: 'set-dark-sheet' }, box, h('span', {}, 'Dark drawing: light lines on a dark sheet. What you export or print stays white paper.'));
  } });
  app.ui.addMore('files', {
    order: 36, icon: 'dark', title: 'Dark drawing', text: () => `${on ? 'On' : 'Off'}. Light lines on a dark sheet. What you export or print stays white paper.`,
    onclick: () => { app.ui.closeSheet({ soft: true }); choose(!on); }, toggle: true, checked: () => on,
    menu: 'view', part: 4, menuOrder: 20, onmenu: () => choose(!on),
  });
}
