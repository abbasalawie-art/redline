// Shows one page: a whole-page picture underneath, plus a sharp re-render of just the
// visible area once zooming or panning stops. Markups live in an SVG on top.
import { clamp, sheetFactor } from './geometry.js';
import { GROUND, CHANGED, darken, photosOn, placed } from './dark.js';
import { offStage } from './work.js';
export { CHANGED };

const BASE_MAX_PX = 5e6;      // whole-page picture budget (pixels)
const DETAIL_MAX_PX = 8e6;    // visible-area picture budget
export const MAX_SCALE = 12;
export const FORMS_ON_TOP = 2;       // pdf.js leaves form fields off the picture; Redline draws the answers itself

const invert = ([a, b, c, d, e, f]) => {
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
};

// ---- what changed ----------------------------------------------------------------
const PALE = 20, STRIP = 256, REACH = 2, TILE = 64, WALL = 6;          // from how dark on a point counts as ink (0 to 255); rows at a time; how far round a dot its surroundings go; the thickest line, a wall, in points of the sheet
const taken = hex => [1, 3, 5].map(i => 1 - parseInt(hex.slice(i, i + 2), 16) / 255);          // what the colour takes from the white of the paper
/** How dark each point of a picture is, 0 to 255. In strips: a second copy of a large picture is more than an iPad may have to spare. */
export function inkOf(ctx, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0, j = 0; y < h; y += STRIP) {
    const { data: d } = ctx.getImageData(0, y, w, Math.min(STRIP, h - y));
    for (let i = 0; i < d.length; i += 4, j++) if (d[i] + d[i + 1] + d[i + 2] < 765) out[j] = 255 - ((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8);
  }
  return out;
}
/**
 * Two sheets as one picture: grey for what both have, a colour each for what only one has. `mine` and `other` are from inkOf; `put(rgba, y, rows)`
 * is given the picture strip by strip.
 *
 * What counts is how much darker one of them is, never whether the other has any ink at all: a new board on a grey floor is new. But two sheets hardly
 * ever lie on each other to the dot, and half a dot takes half of a thin line away. So a dot that is darker on one sheet is new only if it still is with
 * the other pushed by a dot, the way its surroundings fit best (`gone`, on softened pictures, where half a dot is a quarter of a line). That is blind to a
 * 10 A that became 16 A: a stroke of a small figure is no more than a dot. So the plain difference counts as well, as far as it is more than the way the
 * two sheets lie explains (`slack`): where their lines are on each other to a hair and as dark, as in most issues of one drawing, that is all of it.
 *
 * `s`: dots a point of the sheet. A wall that is black on one sheet and grey on the other is the same at every size it is looked at, a grey floor is none.
 */
export function changesOf(mine, other, w, h, put, s = 1) { for (const step of changesIn(mine, other, w, h, put, s)) void step; }
/** The same in steps, one for each strip, so that the browser can get on with other things between them. */
function* changesIn(mine, other, w, h, put, s) {
  const H = taken(CHANGED.here), T = taken(CHANGED.there), slack = slackOf(mine, other, w, h), pad = REACH + 2, wide = w + 2 * pad, strong = Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 * (v / 255) ** 0.65));          // a pale line that is new is to be seen as well
  yield;
  // The softened pictures of a strip have a margin of white all round, so that nobody has to ask where the picture ends.
  const room = wide * (Math.min(STRIP, h) + 2 * pad), row = new Uint16Array(w), M = new Uint8Array(room), O = new Uint8Array(room), side = 2 * REACH + 1, dots = side * side, ways = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => y * wide + x));
  const wall = Math.max(2 * REACH, Math.round(WALL * s));
  /** Is what lies on a dot no wider than a wall: across, up and down or aslant? `least`: from how light on it has ended. The edge of the picture is no end. */
  const line = (ink, x, y, least) => {
    const end = (u, v, most) => { for (let k = 1, a = x + u, b = y + v; k <= most && a >= 0 && b >= 0 && a < w && b < h; k++, a += u, b += v) if (ink[b * w + a] <= least) return k; return 0; };
    for (const [u, v] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const k = end(u, v, wall); if (k && end(-u, -v, wall + 1 - k)) return true; }
    return false;
  };
  let last = 0;                           // how far `other` had to be pushed where it last fitted, as steps in the row of dots: it is much the same all over the sheet
  for (let y0 = 0; y0 < h; y0 += STRIP) {
    const rows = Math.min(STRIP, h - y0), d = new Uint8ClampedArray(w * rows * 4).fill(255), from = y0 - pad, to = y0 + rows + pad;
    let soft = false;                     // made only for a strip that needs it
    /** Is what A has here gone from B, however B is pushed? `way`: 1 if A is this drawing, -1 if it is the other one. */
    const gone = (A, B, x, y, way) => {
      if (!soft) { soften(mine, w, h, from, to, row, M, pad); soften(other, w, h, from, to, row, O, pad); soft = true; }
      const j = (y + pad) * wide + x + pad, first = j - REACH * wide - REACH;
      let top = 0, low = 255, best = 0, by = last * way;
      for (let v = 0, k = first; v < side; v++, k += wide - side) for (let u = 0; u < side; u++, k++) { const a = A[k], b = B[k], e = a - B[k + by]; if (a < low) low = a; if (b < low) low = b; best += e < 0 ? -e : e; }
      for (let v = j - wide; v <= j + wide; v += wide) for (let u = v - 1; u <= v + 1; u++) if (A[u] > top) top = A[u];
      const much = Math.max(8, (top - low) * 0.42);
      if (A[j] - B[j + by] <= much && best < (top - low) * dots * 0.12) return false;
      for (const to of ways) {
        let sum = 0;
        for (let v = 0, k = first; v < side && sum < best; v++, k += wide - side) for (let u = 0; u < side; u++, k++) { const e = A[k] - B[k + to]; sum += e < 0 ? -e : e; }
        if (sum < best) { best = sum; by = to; }
      }
      if (A[j] - B[j + by] <= much) { last = by * way; return false; }
      // The same wall may be black and thick on one sheet, thin and grey on the other. So a line of its own that B has here will do; a grey floor is none,
      // nor is the pale hatching that a black fitting lies on.
      let peak = 0, floor = 255;
      for (let v = j + by - wide; v <= j + by + wide; v += wide) for (let u = v - 1; u <= v + 1; u++) if (B[u] > peak) peak = B[u];
      if (peak < top * 0.3) return true;
      for (let v = 0, k = first + by; v < side; v++, k += wide - side) for (let u = 0; u < side; u++, k++) if (B[k] < floor) floor = B[k];
      const least = Math.min(peak - Math.max(16, (top - low) * 0.15), (B[j + by] - peak * 0.6) / 0.4);          // as light it has to be beside it for that
      return least < 0 || (floor > least && !line(way > 0 ? other : mine, x, y + y0, least));
    };
    for (let y = y0, j = y0 * w, i = 0; y < y0 + rows; y++) for (let x = 0; x < w; x++, j++, i += 4) {
      const p = mine[j], q = other[j];
      if (p < PALE && q < PALE) continue;
      const by = p > q ? p - q : q - p, most = p > q ? p : q;
      let part = 0;                       // how much of it is new
      if (by > PALE) { const m = slack(x, y); if (!m || by > PALE + m * span(mine, other, j, w, h)) part = Math.min(1, (2.5 * by) / most); if (part < 1 && (p > q ? gone(M, O, x, y - y0, 1) : gone(O, M, x, y - y0, -1))) part = 1; }
      const grey = most * 0.5 * (1 - part), hue = strong[most] * part, C = p > q ? H : T;
      d[i] = 255 - grey - hue * C[0]; d[i + 1] = 255 - grey - hue * C[1]; d[i + 2] = 255 - grey - hue * C[2];
    }
    put(d, y0, rows);
    yield;
  }
}
/** Rows `from` to `to` of a picture from inkOf, each dot with a little of those beside it (1 2 1 both ways), and `pad` dots of white on both sides. */
function soften(ink, w, h, from, to, row, out, pad) {
  for (let y = from, o = pad; y < to; y++, o += 2 * pad) {
    if (y < 0 || y >= h) { out.fill(0, o - pad, o + w + pad); o += w; continue; }
    const j = y * w, up = y ? j - w : j, down = y < h - 1 ? j + w : j;
    for (let x = 0; x < w; x++) row[x] = ink[up + x] + 2 * ink[j + x] + ink[down + x];
    for (let x = 0; x < w; x++, o++) out[o] = ((x ? row[x - 1] : row[x]) + 2 * row[x] + (x < w - 1 ? row[x + 1] : row[x])) >> 4;
  }
}
/**
 * What part of the darkness round a dot (`span`) the plain difference may be before it says that something is new: (x, y) → 0, the sheets lie on each other
 * to a hair and are as dark, to 1, it says nothing here. Read off the edges that both have in the same place, by squares of TILE dots with those around them,
 * those of upright lines (a push to the side shows on them) apart from those of level ones. A sheet that is out is out everywhere, so 7 of 10 of them say
 * it: what has changed makes edges differ as well, but not so many that run the same way on both, and never more here than on the whole sheet.
 */
function slackOf(mine, other, w, h) {
  const tw = Math.ceil(w / TILE), th = Math.ceil(h / TILE), all = new Uint32Array(64), near = new Uint32Array(64), each = new Uint32Array(tw * th * 64), out = new Float32Array(tw * th);
  for (let y = 1; y < h - 1; y++) for (let x = 1, j = y * w + 1, t = Math.floor(y / TILE) * tw * 64; x < w - 1; x++, j++) {
    const p = mine[j], q = other[j];
    if (p < PALE && q < PALE) continue;
    const u = mine[j + 1] - mine[j - 1], v = mine[j + w] - mine[j - w], a = other[j + 1] - other[j - 1], b = other[j + w] - other[j - w];
    if (Math.abs(u) + Math.abs(v) < 40 || Math.abs(a) + Math.abs(b) < 40 || u * a + v * b < 0.95 * Math.sqrt((u * u + v * v) * (a * a + b * b))) continue;
    const k = Math.floor((Math.abs(p - q) * 31) / span(mine, other, j, w, h)) + (Math.abs(u) + Math.abs(a) < Math.abs(v) + Math.abs(b) ? 32 : 0);
    all[k]++; each[t + Math.floor(x / TILE) * 64 + k]++;
  }
  /** By how much 7 of 10 differ at most, of upright lines (`o` 0) or level ones (32), 0 to 31. -1: too few to tell. */
  const most = (n, o) => { let sum = 0, k = o; for (let i = o; i < o + 32; i++) sum += n[i]; if (sum < 24) return -1; for (let s = n[o]; s < sum * 0.7; s += n[++k]); return k - o; }, whole = [most(all, 0), most(all, 32)];
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    near.fill(0);
    for (let v = Math.max(0, ty - 2); v <= Math.min(th - 1, ty + 2); v++) for (let u = Math.max(0, tx - 2); u <= Math.min(tw - 1, tx + 2); u++) for (let k = 0, t = (v * tw + u) * 64; k < 64; k++) near[k] += each[t + k];
    const by = Math.max(...whole.map((all, o) => { const n = most(near, o * 32); return n < 0 ? all : Math.min(n, all); })) / 31;
    out[ty * tw + tx] = by < 0 ? 1 : by && Math.min(1, 0.1 + by * 1.5 + by * by * 2);
  }
  return (x, y) => out[Math.floor(y / TILE) * tw + Math.floor(x / TILE)];
}
/** From the lightest to the darkest of a dot and the four beside it, on both sheets. */
function span(a, b, j, w, h) {
  const x = j % w; let lo = 255, hi = 0;
  for (const k of [j, x ? j - 1 : j, x < w - 1 ? j + 1 : j, j < w ? j : j - w, j < w * (h - 1) ? j + w : j]) { const p = a[k], q = b[k]; if (p < lo) lo = p; if (q < lo) lo = q; if (p > hi) hi = p; if (q > hi) hi = q; }
  return Math.max(1, hi - lo);
}

// Pictures of drawings that are put aside, whichever half they were in: `small` are those whose PDF is closed (shrink).
const left = new Set(), small = [];
const infos = new WeakMap();       // PDF → page index → { w, h, k, matrix, ref }
/** Frame → what a scroll of it is to the viewer that stands in it now. Each frame listens once: it stays when a second sheet goes, and would keep every viewer that ever stood in it. */
const standsIn = new WeakMap();
const weights = new WeakMap();     // page → about how many MB it weighed when it was last looked at: known also when its steps are gone

/**
 * `hooks.options(pdf)` gives extra settings for drawing a page of that PDF (layers off, single annotations hidden);
 * `hooks.drawn(what, area)` hears what is on the stage: 'page' { page } as soon as another sheet is up, 'base' the whole of it
 * and 'detail' the sharp part in view, both { page, s: pixels a point, x0, y0, x1, y1 }, and 'none' when that part has gone;
 * `hooks.prepare(pdf, pageIndex)` is waited for just before a page is drawn; `hooks.hasFields(pdf, pageIndex)` says
 * whether there are form fields on it.
 *
 * With two sheets side by side (split.js) there are two viewers, and these say how they get on. `hooks.shared(page)`: does the other one show this very
 * page? `hooks.reading(viewer, mb)` hears that its page is about to be read, and how heavy it was the last time, so that room can be made for it first (a promise if that takes a moment). `hooks.wait(viewer)`: is it the other one's turn to be
 * drawn? `hooks.again(viewer)`: the steps of its page are gone; is it to be read again for a sharper picture? 'yes', 'need' (only if the picture it has
 * will not do) or 'no', and then `hooks.coarse(is)` hears whether that picture is coarser than it is looked at. `hooks.place(size)` gives where a sheet that has just been turned to is to stand (null: all of it in view),
 * `hooks.rereads(is)` hears that it is being read again for a sharper picture, which takes seconds where a sheet is dense, and `hooks.calm()` that nothing is
 * being drawn any more.
 */
export function createViewer(els, onView, hooks = {}) {
  const { layer, base, detail } = els, PATH = hooks.PATH ?? 91;         // pdf.js's number for "draw this path"
  let { stage, svg } = els;               // the frame the sheet stands in, and what is drawn on it: others when the other half is taken in hand (standIn)
  const view = { scale: 1, tx: 0, ty: 0 };
  let pdf = null, page = null, W = 1, H = 1, baseScale = 1, fitScale = 1;
  let gen = 0, turn = 0, done = false;    // `gen` counts what is drawn, `turn` the sheets asked for; `done`: the picture shows the sheet as it is now
  let coming = false;                     // a sheet has been asked for and is not there yet
  let baseTask = null, detailTask = null, overTask = null, settleTimer = 0;
  let sharp = 0;                          // counts the sharp pictures asked for
  let drawnPart = null;                   // { s, x0, y0, x1, y1 } of the sharp picture that is there
  let pageIdx = 0, other = null;          // `other`: { pdf, map, taken } a second PDF laid over this one, to show what changed
  // Dark drawing (dark.js): the last thing done to a picture before it is shown. Kept pictures are always the way the sheet is shown now.
  let dark = false, baseDark = false;      // `baseDark`: what is on the stage at this moment
  let looks = 0, mixing = false;           // counts the switches; `mixing`: the whole sheet is going dark just now
  let baseRun = Promise.resolve(), sharpening = false;
  const photos = new WeakMap();            // page → where its photos are: settled once, from the picture of the whole sheet
  let noting = false;                       // the sheet is being drawn with a note of where its pictures are: a third slower where there is much on it, so only for a dark one
  const options = src => (hooks.options ? hooks.options(src) : {});
  const drawn = (what, area) => { if (hooks.drawn) hooks.drawn(what, area); };
  // pdf.js keeps the drawing steps and pictures of every page it has drawn until it is told to let go of them: a few
  // hundred MB for a dense sheet, so leafing through a set filled the memory of an iPad. Kept are the page in view and
  // the two before it, so that turning back is quick, as long as those are light. All others are let go at once. Of the
  // last few sheets the finished picture is kept as well (10 to 20 MB each): it shows at once while the sheet is drawn anew.
  const near = [];            // the pages drawn here, the one in view last
  const whole = new WeakSet();          // those that have been drawn to the end, so that what they weigh is known
  let theirs = null;          // the page of the other PDF, when comparing
  const pictures = [];        // { page, scale, canvas }, the oldest first
  const room = { pages: 2, mb: 250, pictures: 3, ...(hooks.room || {}) };      // besides the page in view
  // Of a drawing that is put aside for another (leave) the finished picture of its sheet is kept, so that it is there at once when it comes
  // back. On an iPad that is one of the `pictures`; on a PC there is room for it, and for the steps of that sheet too if they are light.
  const touch = window.matchMedia('(pointer: coarse)').matches, LIGHT = 120, SMALL = 8;
  let back = null;            // how the drawing that is coming back was left

  /** About how many megabytes pdf.js holds of a page (measured on 118 sheets). If a later pdf.js keeps them elsewhere, nothing but the page in view stays. */
  function weight(p) {
    if (!whole.has(p)) return Infinity;         // left before it was finished: its pictures may still be on their way
    const mb = heavy(p);
    if (mb) weights.set(p, mb);
    return mb;
  }
  /** The same for a page of any PDF that has been drawn to its end. */
  function heavy(p) {
    try {
      let mb = 0;
      for (const s of p._intentStates.values()) for (const f of s.operatorList ? s.operatorList.fnArray : []) mb += f === PATH ? 0.0021 : 0.0002;
      for (const [, o] of p.objs) if (o && o.width && o.height) mb += (o.width * o.height * 4) / 1e6;
      return mb;
    } catch { return Infinity; }
  }
  /**
   * pdf.js reads a page again, and keeps both, when it is to be drawn in another way (form fields on the picture) or
   * after other markups of the PDF were hidden. Only what the stage would use now is worth keeping.
   */
  function trim(p) {
    try {
      const now = p._transport.getRenderingIntent('display', { annotationMode: FORMS_ON_TOP, ...options(pdf) }.annotationMode).cacheKey;
      for (const [key, s] of p._intentStates) if (key !== now && s.operatorList && s.operatorList.lastChunk && !(s.renderTasks && s.renderTasks.size)) p._intentStates.delete(key);
    } catch { /* another pdf.js, or its PDF is closed */ }
  }
  /** A page has been drawn for something else than the stage (a small picture, a report): forget the steps that were for that. */
  function letGo(p) {
    if (!p || p === theirs) return;
    if (near.includes(p)) return trim(p);
    whole.delete(p);
    if (hooks.shared && hooks.shared(p)) return;          // the other half has it in view
    try { p.cleanup(); } catch { /* its PDF is closed */ }          // still being drawn: pdf.js does it when that is over
  }
  /** Something is drawn beside this sheet, for which there is no room with what is kept of it: over `most` MB that goes, and is read again when the sheet is zoomed. */
  function spare(most) {
    if (!page || heavy(page) <= most) return false;
    try { if (page.cleanup()) baseTask = detailTask = null; } catch { return false; }          // still being drawn: when that is over. A task that is done holds on to the steps as well
    return true;
  }
  /**
   * Other markups of the PDF are hidden than before: what is kept of its pages shows, or was read for, how it was.
   * The page in view keeps its steps until it is drawn again: the Layers list reads them.
   */
  function outdated() {
    forgetPictures();
    for (const old of near.splice(0)) if (old !== page) letGo(old);
    if (page) near.push(page);
  }
  /** Keep the picture of the page in view before another takes its place. */
  function keepPicture() {
    if (!page || other || !done || baseDark !== dark) return;
    const canvas = document.createElement('canvas');
    canvas.width = base.width; canvas.height = base.height;
    canvas.getContext('2d').drawImage(base, 0, 0);
    forgetPicture(page);
    pictures.push({ page, scale: baseScale, canvas });
    fewer();
  }
  function fewer() { while (pictures.length && pictures.length + (touch ? left.size : 0) > room.pictures) drop(pictures.shift().canvas); }
  function forgetPicture(p) {
    const k = pictures.findIndex(x => x.page === p);
    if (k >= 0) drop(pictures.splice(k, 1)[0].canvas);
  }
  const forgetPictures = () => { for (const x of pictures.splice(0)) drop(x.canvas); };
  /** Draw page `p` small into `canvas` from the picture that is there already. False if there is none. */
  function copySmall(p, canvas) {
    const from = other ? null : p === page && done && baseDark === dark ? base : (pictures.find(x => x.page === p) || {}).canvas;
    if (!from) return false;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, canvas.width, canvas.height);
    return true;
  }
  function nowIn(p) {
    const k = near.indexOf(p);
    if (k >= 0) near.splice(k, 1);
    near.push(p);
    let mb = 0, keep = 1;
    for (; keep < near.length && keep <= room.pages; keep++) { mb += weight(near[near.length - 1 - keep]); if (mb > room.mb) break; }
    for (const old of near.splice(0, near.length - keep)) letGo(old);
  }
  /** Hand the memory of a canvas back now: Safari counts canvases against a limit of its own and is slow to clear them away. */
  const drop = canvas => { canvas.width = canvas.height = 0; };
  function hideDetail() {
    sharp++;                  // one that is on its way must not come back afterwards
    try { detailTask && detailTask.cancel(); } catch { /* fine */ }
    const was = detail.style.display === 'block';
    detail.style.display = 'none';
    detail.width = detail.height = 1;
    if (was) drawn('none');
  }

  const stageSize = () => ({ w: stage.clientWidth, h: stage.clientHeight });
  // While a note is typed the browser may scroll the stage to keep the caret in sight. Every tap is worked out from the
  // view alone, so that scroll becomes a move of the view: otherwise all that is drawn next lands beside the pointer.
  function hear(frame) {
    if (!standsIn.has(frame)) frame.addEventListener('scroll', () => standsIn.get(frame)());
    standsIn.set(frame, () => {
      const x = frame.scrollLeft, y = frame.scrollTop;
      if (frame !== stage || (!x && !y)) return;
      frame.scrollLeft = frame.scrollTop = 0;
      setView({ tx: view.tx - x, ty: view.ty - y }, { settle: true });
    });
  }
  hear(stage);
  /** The sheet stands in this frame now, with this drawing of the markups on it. The frame is where the one before was: the view stays as it is. */
  function standIn(frame, marks) {
    stage = frame; svg = marks;
    hear(frame);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.setProperty('--hit', `${28 / view.scale}px`);
    measure();
  }
  const dpr = () => Math.min(window.devicePixelRatio || 1, 3);

  // The pictures have a dot for every dot of the screen. Laid between those, each would be smeared over two, and a thin line lost half of its
  // strength: so at rest, and while it is pushed along, the sheet lies on whole dots. The view itself keeps where it is to the letter.
  let edge = { x: 0, y: 0 }, laid = 0;          // where the stage begins on the screen; the scale the sheet lay at the last time
  const ratio = () => window.devicePixelRatio || 1, onDot = (v, from) => Math.round((from + v) * ratio()) / ratio() - from;
  function measure() { const r = stage.getBoundingClientRect(); edge = { x: r.left, y: r.top }; }
  /** `rest`: it stays at this scale. */
  function apply(rest = false) {
    const whole = rest || view.scale === laid, x = whole ? onDot(view.tx, edge.x) : view.tx, y = whole ? onDot(view.ty, edge.y) : view.ty;
    laid = view.scale;
    layer.style.width = `${W * view.scale}px`;
    layer.style.height = `${H * view.scale}px`;
    layer.style.transform = `translate(${x}px, ${y}px)`;
    svg.style.setProperty('--hit', `${28 / view.scale}px`);
    onView(view);
  }

  /** The middle of the stage stays on the page. `was`: where the view is now, which is allowed too if the scale is the same. */
  function limit(was = null) {
    const s = stageSize();
    view.scale = clamp(view.scale, fitScale * 0.5, Math.max(MAX_SCALE, fitScale * 4));
    const same = was && was.scale === view.scale, within = (v, lo, hi, old) => (same ? clamp(v, Math.min(lo, old), Math.max(hi, old)) : clamp(v, lo, hi));
    view.tx = within(view.tx, s.w / 2 - W * view.scale, s.w / 2, same && was.tx);
    view.ty = within(view.ty, s.h / 2 - H * view.scale, s.h / 2, same && was.ty);
  }

  /** Nothing of the sheet would be left in view. */
  function outside() { const s = stageSize(); return view.tx > s.w - 40 || view.ty > s.h - 40 || view.tx + W * view.scale < 40 || view.ty + H * view.scale < 40; }

  function setView(v, { settle: doSettle = false } = {}) {
    const was = { ...view };
    Object.assign(view, v);
    limit(was);
    apply(doSettle);
    if (doSettle) settle();
  }

  function computeFit() {
    measure();
    const s = stageSize(), m = 12;
    fitScale = Math.max(0.02, Math.min((s.w - 2 * m) / W, (s.h - 2 * m) / H));
  }

  function fit() {
    const s = stageSize();
    computeFit();
    setView({ scale: fitScale, tx: (s.w - W * fitScale) / 2, ty: (s.h - H * fitScale) / 2 }, { settle: true });
  }

  /** The page as wide as the screen, keeping the part that is in view near the top. */
  function fitWidth() {
    const s = stageSize(), scale = Math.max(0.02, (s.w - 24) / W);
    const top = Math.max(0, -view.ty / view.scale);
    setView({ scale, tx: 12, ty: Math.min(12, s.h / 2 - 1) - top * scale }, { settle: true });
  }

  /** One point on the page = 1/72 inch on the screen, as near as a browser can say. */
  function actualSize() {
    const s = stageSize(), scale = 96 / 72;
    const cx = (s.w / 2 - view.tx) / view.scale, cy = (s.h / 2 - view.ty) / view.scale;
    setView({ scale, tx: s.w / 2 - cx * scale, ty: s.h / 2 - cy * scale }, { settle: true });
  }

  /** Zoom by `factor`, keeping the stage point (sx, sy) fixed. */
  function zoomAt(factor, sx, sy) {
    const px = (sx - view.tx) / view.scale, py = (sy - view.ty) / view.scale;
    const scale = clamp(view.scale * factor, fitScale * 0.5, Math.max(MAX_SCALE, fitScale * 4));
    setView({ scale, tx: sx - px * scale, ty: sy - py * scale }, { settle: true });
  }

  function toPage(clientX, clientY) {
    const r = stage.getBoundingClientRect();
    return { x: (clientX - r.left - view.tx) / view.scale, y: (clientY - r.top - view.ty) / view.scale };
  }
  const toStage = (x, y) => ({ x: x * view.scale + view.tx, y: y * view.scale + view.ty });

  /** Of a page of this PDF, or of `src`: whoever has waited for something names the PDF, as another drawing may be here by then. */
  async function pageInfo(index, src = pdf) {
    if (!infos.has(src)) infos.set(src, new Map());
    const info = infos.get(src);
    if (info.has(index)) return info.get(index);
    const p = await src.getPage(index + 1);
    const vp = p.getViewport({ scale: 1 });
    const rec = { w: vp.width, h: vp.height, k: sheetFactor(vp.width, vp.height), matrix: invert(vp.transform), ref: p.ref };
    info.set(index, rec);
    return rec;
  }

  function cancelTasks() {
    for (const t of [baseTask, detailTask, overTask]) { try { t && t.cancel(); } catch { /* already done */ } }
    baseTask = detailTask = overTask = null;
    clearTimeout(settleTimer);
  }

  let working = 0;            // pictures being drawn just now
  /** `at` = { scale, offsetX, offsetY } of the picture wanted, the same for both PDFs when comparing. */
  async function renderInto(...how) {
    working++;
    try { return await render(...how); } finally { working--; if (!working && hooks.calm) hooks.calm(); }          // done, or broken off
  }
  async function render(canvas, at, which) {
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: !!other || dark });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const my = gen, p = page;
    if (hooks.prepare) await hooks.prepare(pdf, pageIdx);
    if (my !== gen || p !== page) return;
    const first = hooks.reading && hooks.reading(me, weights.get(p) ?? Infinity);
    if (first) { await first; if (my !== gen || p !== page) return; }
    const task = page.render({ canvas, canvasContext: ctx, viewport: page.getViewport(at), annotationMode: FORMS_ON_TOP, recordImages: which === 'base' && dark && !photos.has(p), ...options(pdf) });
    if (which === 'base') noting = dark;
    if (which === 'base') baseTask = task; else detailTask = task;
    // One that is done holds every step of its page: kept here it would keep them all, whatever is let go of elsewhere.
    try { await task.promise; } finally { if (baseTask === task) baseTask = null; if (detailTask === task) detailTask = null; }
    if (my !== gen) return;
    if (which === 'base' && dark) findPhotos(p, canvas);
    if (other) await overlay(ctx, canvas, at, which);
    if (!dark || my !== gen) return;
    const now = looks;
    if (which === 'base') mixing = true;
    try { await darken(canvas, { keep: photosIn(p, at), late: () => my !== gen || now !== looks }); } finally { if (which === 'base' && my === gen) mixing = false; }
  }
  function findPhotos(p, canvas) { if (!photos.has(p) && p.imageCoordinates) photos.set(p, photosOn(p, canvas)); }
  /** Its photos as places in a picture of the page. What changed is no longer a photo. */
  const photosIn = (p, at) => (other ? [] : (photos.get(p) || []).map(r => placed(r, at.scale, at.offsetX, at.offsetY)));

  /**
   * The sheet dark, or white again. Settled when it is so on the stage. To dark the table is laid over the pictures that are there: nothing is
   * drawn or read again, if it is known where its photos are. The first time it is not, and there is no way back from dark: then the sheet is drawn
   * anew, out of the steps that pdf.js still has.
   */
  async function setDark(on) {
    if (dark === !!on) return;
    dark = !!on;
    const mine = ++looks, late = () => mine !== looks;
    forgetPictures();
    for (const at of [...left, ...small]) dropLeft(at);
    if (!page) { baseDark = dark; return; }
    // One that is still being drawn goes on: it is made dark, or not, at the very end. Unless it is at that already, or does not note where its photos are.
    if (!done && (mixing || (dark && !noting && !photos.has(page)))) refresh();
    const my = gen;
    if (dark && done && (photos.has(page) || page.imageCoordinates || other)) {
      if (!other) findPhotos(page, base);
      const again = sharpening, seen = detail.style.display === 'block' && drawnPart;
      if (again) { sharp++; sharpening = false; try { detailTask && detailTask.cancel(); } catch { /* fine */ } }
      const still = sharp, sheet = await darkCopy(base, { scale: baseScale }, late), part = seen && sheet ? await darkCopy(detail, { scale: seen.s, offsetX: -seen.x0 * seen.s, offsetY: -seen.y0 * seen.s }, late) : null;
      if (sheet && !late() && my === gen) {
        base.getContext('2d').drawImage(sheet, 0, 0);
        baseDark = true;
        if (part && still === sharp) detail.getContext('2d').drawImage(part, 0, 0); else if (seen && still === sharp) hideDetail();
        if (again) settle(0);
      }
      for (const c of [sheet, part]) if (c) drop(c);
      return;
    }
    if (done) refresh();
    if (dark && base.width > 1 && !layer.classList.contains('loading') && !baseDark) {          // an earlier picture that is up until the sheet is drawn
      const now = gen, rough = await darkCopy(base, { scale: baseScale }, late);
      if (rough && !late() && now === gen && !done) { base.getContext('2d').drawImage(rough, 0, 0); baseDark = true; hideDetail(); }
      if (rough) drop(rough);
      return;
    }
    // White again: until it is drawn the dark sheet stays for a moment, so that nothing flickers; if it takes longer it is shown as being drawn.
    const now = gen;
    await Promise.race([baseRun, new Promise(go => setTimeout(go, 180))]);
    if (!late() && now === gen && !done && baseDark !== dark) { hideDetail(); layer.classList.add('loading'); }
  }
  async function darkCopy(from, at, late) {
    const c = document.createElement('canvas'), my = gen;
    c.width = from.width; c.height = from.height;
    c.getContext('2d', { alpha: false, willReadFrequently: true }).drawImage(from, 0, 0);
    if (await darken(c, { keep: photosIn(page, at), late: () => late() || my !== gen })) return c;
    drop(c);
    return null;
  }

  /** Comparing: draw the other PDF's page the same way and mix the two (changesOf). */
  async function overlay(ctx, canvas, at, which) {
    const cmp = other, my = gen, { width: w, height: h } = canvas;
    // Which of its pages goes over this one, and how far its drawing has to move to line up.
    const to = cmp.map ? cmp.map(pageIdx) : { page: cmp.pdf.numPages === 1 ? 0 : pageIdx };
    if (!to || to.page < 0 || to.page >= cmp.pdf.numPages) return;
    const op = await cmp.pdf.getPage(to.page + 1);
    if (other !== cmp) return;
    if (op !== theirs) { const was = theirs; theirs = op; letGo(was); }
    let how = null;                       // `m`: its page as displayed laid on this one, for a sheet that is turned or of another size
    if (to.m) { const [a, b, c, d, e, f] = to.m, k = at.scale; how = [a * k, b * k, c * k, d * k, e * k + (at.offsetX || 0), f * k + (at.offsetY || 0)]; }
    else if (to.dx || to.dy) at = { ...at, offsetX: (at.offsetX || 0) + (to.dx || 0) * at.scale, offsetY: (at.offsetY || 0) + (to.dy || 0) * at.scale };
    const off = document.createElement('canvas');
    off.width = w; off.height = h;
    const octx = off.getContext('2d', { alpha: false, willReadFrequently: true });
    octx.fillStyle = '#fff';
    octx.fillRect(0, 0, w, h);
    let there;
    try {
      const part = which === 'detail' && { x0: -(at.offsetX || 0) / at.scale, y0: -(at.offsetY || 0) / at.scale, x1: (w - (at.offsetX || 0)) / at.scale, y1: (h - (at.offsetY || 0)) / at.scale };
      overTask = op.render({ canvas: off, canvasContext: octx, viewport: op.getViewport(how ? { scale: 1 } : at), ...(how ? { transform: how } : {}), ...options(cmp.pdf), ...(to.more ? to.more(op, part) : {}) });
      try { await overTask.promise; } finally { if (my === gen) overTask = null; }
      if (other !== cmp) return;
      there = inkOf(octx, w, h);
      if (to.done) to.done(op);
    } catch (e) {
      if (!to.failed || other !== cmp || (e && e.name === 'RenderingCancelledException')) throw e;
      return to.failed(e);                 // this drawing can be seen all the same
    } finally { drop(off); }
    let since = performance.now();
    for (const step of changesIn(inkOf(ctx, w, h), there, w, h, (d, y, rows) => ctx.putImageData(new ImageData(d, w, rows), 0, y), at.scale)) {
      if (performance.now() - since < 40) continue;
      await new Promise(go => setTimeout(go));
      if (other !== cmp || my !== gen) return;
      since = performance.now();
    }
  }

  /**
   * Draw the page again as it stands now. What is on screen stays until the new picture is ready. `anew`: other markups of the PDF are hidden than before;
   * 'too' if the other half shows this very page, and has thrown away how it was already.
   */
  function refresh({ anew = false } = {}) {
    if (!page) return;
    gen++;
    done = false;
    cancelTasks();
    if (anew) {
      outdated();
      if (anew !== 'too') try { page.cleanup(); } catch { /* closed */ }          // it is read again now: not both at a time
    } else forgetPictures();         // a layer may have been switched: they show how it was
    photos.delete(page);             // the photo may be on that layer: where they are is looked at anew
    page.imageCoordinates = null;
    baseRun = renderBase().catch(err => console.warn('page render', err));
  }

  /**
   * Lay another PDF over this one (or pass null to stop), and redraw. `map(pageIndex)` can say which of its pages
   * belongs there and by how many points to shift it: { page, dx, dy }, or with a matrix { page, m }, or null for none. `more(page, part)`
   * may add settings for drawing that page (all of it, or a part), `done(page)` hears that it is drawn, `failed(error)` that it could not be. Only one can lie there: when
   * somebody else lays another, `taken()` says so to the one before.
   */
  function setCompare(pdfOrNull, map = null, taken = null) {
    if (pdfOrNull) forgetPictures();
    const before = other;
    other = pdfOrNull ? { pdf: pdfOrNull, map, taken } : null;
    if (before && other && before.taken && before.taken !== taken) before.taken();
    const was = theirs;
    theirs = null;
    letGo(was);
    refresh();
  }

  /** How many pixels a point the picture of the whole page has. */
  function baseSize() {
    const s = Math.max(fitScale, 0.1) * dpr();
    return W * s * H * s > BASE_MAX_PX ? Math.sqrt(BASE_MAX_PX / (W * H)) : s;
  }
  async function renderBase() {
    const my = gen, s = baseSize();
    mixing = false;
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(W * s));
    off.height = Math.max(1, Math.round(H * s));
    try {
      await renderInto(off, { scale: s }, 'base');
      if (my !== gen) return;
      if (baseDark !== dark) hideDetail();
      baseDark = dark;
      baseScale = s;
      base.width = off.width; base.height = off.height;
      base.getContext('2d').drawImage(off, 0, 0);
      whole.add(page);
      done = true;
      trim(page);
    } catch (e) {
      if (e && e.name === 'RenderingCancelledException') return;
      throw e;
    } finally { drop(off); }
    layer.classList.remove('loading');
    drawn('base', { page: pageIdx, s, x0: 0, y0: 0, x1: W, y1: H });
    settle(0);
  }

  async function renderDetail() {
    const my = gen;
    if (!page) return;
    const d = dpr(), mine = ++sharp, want = view.scale * d;
    measure(); apply(true);
    // Made smaller by the browser, a picture loses its thin lines. So with the whole sheet in view in a room of another size than it was
    // drawn for it is drawn anew, and at any other scale the part in view is. Unless the steps of drawing it had to go: it would be read again.
    const by = want / baseScale, fitted = Math.abs(view.scale / fitScale - 1) < 1e-4, steps = heavy(page) > 0;
    if (hooks.coarse) hooks.coarse(false);
    if (hooks.rereads) hooks.rereads(false);
    if (fitted && done && steps && Math.abs(baseSize() / baseScale - 1) > 0.002) return anew();
    if (Math.abs(by - 1) < 0.002 || (by <= 1.08 && (fitted || !steps))) return hideDetail();
    if (hooks.wait && hooks.wait(me)) return settle(120);          // the half in hand is drawn first
    const s0 = stageSize();
    const padX = (s0.w / view.scale) * 0.2, padY = (s0.h / view.scale) * 0.2;
    const down = v => Math.floor(v * want + 1e-6) / want, up = v => Math.ceil(v * want - 1e-6) / want;          // from one whole dot to another
    const x0 = down(clamp(-view.tx / view.scale - padX, 0, W)), x1 = up(clamp((s0.w - view.tx) / view.scale + padX, 0, W));
    const y0 = down(clamp(-view.ty / view.scale - padY, 0, H)), y1 = up(clamp((s0.h - view.ty) / view.scale + padY, 0, H));
    if (x1 - x0 < 1 || y1 - y0 < 1) return;
    const read = steps || !hooks.again ? 'yes' : hooks.again(me);
    if (read !== 'yes') {
      const p = detail.style.display === 'block' && drawnPart;
      if (p && p.s > want * 0.9 && p.x0 <= x0 + padX && p.x1 >= x1 - padX && p.y0 <= y0 + padY && p.y1 >= y1 - padY) return;          // sharp enough as it is
      if (read === 'no') return hooks.coarse(true);
    }
    let s = want;
    const px = (x1 - x0) * s * (y1 - y0) * s;
    if (px > DETAIL_MAX_PX) s *= Math.sqrt(DETAIL_MAX_PX / px);
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round((x1 - x0) * s));
    off.height = Math.max(1, Math.round((y1 - y0) * s));
    try { detailTask && detailTask.cancel(); } catch { /* fine */ }
    sharpening = true;
    if (!steps && hooks.rereads) hooks.rereads(true);
    try {
      await renderInto(off, { scale: s, offsetX: -x0 * s, offsetY: -y0 * s }, 'detail');
      if (my !== gen || mine !== sharp) return;
      detail.width = off.width; detail.height = off.height;
      detail.getContext('2d').drawImage(off, 0, 0);
    } catch (e) {
      if (e && e.name === 'RenderingCancelledException') return;
      throw e;
    } finally { drop(off); if (mine === sharp) { sharpening = false; if (hooks.rereads) hooks.rereads(false); } }
    whole.add(page);
    trim(page);
    Object.assign(detail.style, {
      display: 'block',
      left: `${(x0 / W) * 100}%`, top: `${(y0 / H) * 100}%`,
      width: `${((x1 - x0) / W) * 100}%`, height: `${((y1 - y0) / H) * 100}%`,
    });
    drawnPart = { s, x0, y0, x1, y1 };
    drawn('detail', { page: pageIdx, s, x0, y0, x1, y1 });
  }

  /** The same sheet in another size. What is on screen stays until it is there. */
  function anew() {
    gen++;
    done = false;
    cancelTasks();
    baseRun = renderBase().catch(err => console.warn('page render', err));
  }

  /** Call when the view has stopped moving: sharpens the visible area. */
  function settle(delay = 160) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => { renderDetail().catch(err => console.warn('detail render', err)); }, delay);
  }

  /** Null if another one was asked for before it was there. */
  async function showPage(index) {
    const my = ++turn;
    coming = true;
    try { return await turnTo(index, my); } finally { if (my === turn) coming = false; }
  }
  async function turnTo(index, my) {
    const src = pdf, late = () => my !== turn || pdf !== src;       // turned on in the meantime: that sheet is the one to show
    gen++;
    cancelTasks();
    const p = await src.getPage(index + 1);
    if (late()) return null;
    const rec = await pageInfo(index, src);
    if (late()) return null;
    gen++;                    // the sheet before may have been drawn again while this one was fetched
    cancelTasks();
    keepPicture();
    page = p;
    done = false;
    pageIdx = index;
    nowIn(page);
    const then = back && back.page === index ? back : null;
    W = rec.w; H = rec.h;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    hideDetail();
    drawn('page', { page: index });
    const was = other ? null : (then && then.picture) || pictures.find(x => x.page === page);
    layer.classList.toggle('loading', !was);
    if (was) {
      base.width = was.canvas.width; base.height = was.canvas.height;
      base.getContext('2d').drawImage(was.canvas, 0, 0);
      baseScale = was.scale;
    } else base.width = base.height = 1;
    baseDark = dark;
    const to = then ? null : hooks.place && hooks.place({ w: W, h: H }, me);
    if (then) asLeft(then); else if (to) { computeFit(); setView(to, { settle: true }); } else fit();
    uncover();
    if (then && was && was === then.picture && !was.rough && Math.abs(baseSize() / baseScale - 1) < 1e-3) {
      // It was finished, and would come out just the same: only the part in view is still to be made sharp.
      done = true;
      drawn('base', { page: pageIdx, s: baseScale, x0: 0, y0: 0, x1: W, y1: H });
      settle(0);
    } else baseRun = renderBase().catch(err => console.warn('page render', err));
    dropLeft(back);
    back = null;
    return rec;
  }

  // ---- a drawing that is put aside for another, and comes back ----
  /** The drawing in view is about to give way to another: where one was looking, and the finished picture of the sheet. For setDocument when it is back. */
  function leave() {
    if (!page) return null;
    const r = stage.getBoundingClientRect(), { w, h } = stageSize(), at = { page: pageIdx, W, H, scale: view.scale, tx: view.tx, ty: view.ty, w, h, left: r.left, top: r.top, fit: Math.abs(view.scale - fitScale) < 1e-6, picture: null };
    if (!other && baseDark === dark && (done || base.width > 1)) {          // one that is not finished yet will do until it is drawn
      const canvas = document.createElement('canvas');
      canvas.width = base.width; canvas.height = base.height;
      canvas.getContext('2d').drawImage(base, 0, 0);
      at.picture = { scale: baseScale, canvas, rough: !done, full: baseSize() };
      left.add(at);
      if (done && !touch && weight(page) <= LIGHT) near.splice(near.indexOf(page), 1);          // setDocument lets go of what is in `near`
    }
    return at;
  }
  /** It does not come back. */
  function dropLeft(at) {
    if (at && at.picture) { drop(at.picture.canvas); at.picture = null; }
    left.delete(at);
    if (small.includes(at)) small.splice(small.indexOf(at), 1);
  }
  /**
   * Its PDF is closed, and is read again when it comes back. Until then a small picture of the sheet is kept, a quarter of the memory. Not a
   * packed one: the browser keeps every picture it unpacks for a long time (700 MB of them after a few dozen changes, in Chrome).
   */
  function shrink(at) {
    const p = at && at.picture;
    if (!p || small.includes(at)) return;
    const less = Math.min(1, p.full / 2 / p.scale), canvas = document.createElement('canvas');          // 1: it was left before its sheet was drawn anew, and is small still
    canvas.width = Math.max(1, Math.round(p.canvas.width * less)); canvas.height = Math.max(1, Math.round(p.canvas.height * less));
    canvas.getContext('2d').drawImage(p.canvas, 0, 0, canvas.width, canvas.height);
    dropLeft(at);
    at.picture = { scale: p.scale * less, canvas, rough: true };
    small.push(at);
    while (small.length > SMALL) dropLeft(small[0]);
  }
  const cover = document.createElement('div');
  cover.className = 'stage-still';
  /** While its PDF is being read the picture lies over the stage, where the sheet is going to be. It serves as the first picture of the sheet, too. */
  function coverWith(at) {
    if (!at || !at.picture) return;
    const r = stage.getBoundingClientRect(), { w, h } = stageSize(), m = 12, s = at.fit ? Math.min((w - 2 * m) / at.W, (h - 2 * m) / at.H) : at.scale, { canvas } = at.picture;
    canvas.style.cssText = `width:${at.W * s}px;height:${at.H * s}px;left:${at.fit ? (w - at.W * s) / 2 : at.tx + at.left - r.left}px;top:${at.fit ? (h - at.H * s) / 2 : at.ty + at.top - r.top}px`;
    cover.replaceChildren(canvas);
    stage.append(cover);
  }
  const uncover = () => { cover.replaceChildren(); cover.remove(); };
  /** Where it was looked at: in the same place on the screen, as if it had been there all the time while the room for it changed (resized). */
  function asLeft(at) {
    const r = stage.getBoundingClientRect(), { w, h } = stageSize();
    computeFit();
    if (at.fit && (w !== at.w || h !== at.h)) return fit();
    Object.assign(view, { scale: at.scale, tx: at.tx + at.left - r.left, ty: at.ty + at.top - r.top });
    if (outside()) limit();
    apply(true);
    settle();
  }

  /**
   * A picture of part of a page: r in page units, `pxPerPt` pixels per point.
   * Without `background` the paper is left see-through (for stickers). `keep`: another one of the same page comes next. `signal`: see offStage() in work.js.
   */
  async function renderRegion(index, r, pxPerPt, { background = 'rgba(0,0,0,0)', source = pdf, keep = false, signal = null } = {}) {
    const p = await source.getPage(index + 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(r.w * pxPerPt));
    canvas.height = Math.max(1, Math.round(r.h * pxPerPt));
    const viewport = p.getViewport({ scale: pxPerPt, offsetX: -r.x * pxPerPt, offsetY: -r.y * pxPerPt });
    if (hooks.prepare) await hooks.prepare(source, index);
    // Asked for the way the stage has it, pdf.js need not read the sheet again: one symbol after another out of a dense legend.
    const same = source === pdf && hooks.hasFields && !(await hooks.hasFields(source, index)) ? { annotationMode: FORMS_ON_TOP } : {};
    try {
      await offStage(p, p.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background, ...same, ...options(source) }), signal);
    } finally { if (!keep) letGo(p); }
    return canvas;
  }

  /** `at`: what leave() gave when this drawing was put aside. */
  function setDocument(doc, at = null) {
    gen++;
    turn++; coming = false;
    done = false;
    cancelTasks();
    pdf = doc; page = null;
    if (back !== at) dropLeft(back);
    back = at;
    forgetPictures();
    for (const old of near.splice(0)) letGo(old);
    if (!pdf) { hideDetail(); drop(base); }
  }

  /**
   * This is the half that is not in hand: only what is in view is kept of it. Its picture stays, sharp as it is; the steps it was drawn with too, if
   * there is room for them (`steps`). False if it is being drawn just now: then it has to be asked again when that is done.
   */
  function rest(steps) {
    forgetPictures();
    if (!page) return true;
    if (working) return false;
    for (const old of near.splice(0)) if (old !== page) letGo(old);
    if (!steps && heavy(page)) { weight(page); letGo(page); }
    near.push(page);
    return true;
  }

  /**
   * The room for the drawing has changed, and its top left corner has moved by dx, dy on the screen. A sheet that was all in
   * view is fitted into the new room. Zoomed in, the drawing stays where it is on the screen: only what is uncovered changes.
   * `keep`: a finger is on the sheet, so it is not fitted now but the next time the room changes.
   */
  let kept = null;           // the fitted view that was kept, with the room it was kept in
  function resized({ dx = 0, dy = 0, keep = false } = {}) {
    if (!page) return;
    const now = stageSize(), same = !!kept && kept.scale === view.scale && kept.tx === view.tx && kept.ty === view.ty;
    const wasFit = same || Math.abs(view.scale - fitScale) < 1e-6;
    computeFit();
    if (wasFit && !dx && !dy && (keep || (same && now.w === kept.w && now.h === kept.h))) { kept = { ...view, w: now.w, h: now.h }; return; }
    kept = null;
    if (wasFit) return fit();
    view.tx -= dx; view.ty -= dy;
    if (outside()) limit();
    apply(true);
    settle();
  }

  const me = {
    view, setView, fit, fitWidth, actualSize, zoomAt, setCompare, refresh, options, toPage, toStage, settle, showPage, setDocument, leave, dropLeft, shrink, coverWith, uncover, pageInfo, resized, renderRegion, letGo, spare, outdated, copySmall, room, weight: heavy, setDark, standIn, rest,
    /** The sheet as it is on the stage now: the colour of its paper if it is dark, else null. */
    get ground() { return baseDark ? GROUND : null; },
    /** Where the photos of a page are, if it has been looked at: see photosOn in dark.js. */
    photosOf: p => photos.get(p),
    get comparing() { return !!other; },
    get size() { return { w: W, h: H }; },
    get shown() { return page ? pageIdx : -1; },          // while a turn is on its way still the sheet before
    get fitScale() { return fitScale; },
    get pdf() { return pdf; },
    get page() { return page; },
    /** A sheet is on its way: what is on the stage is still the one before, and nothing may be drawn on it. */
    get turning() { return coming; },
    get working() { return working > 0; },
    /** About how many megabytes pdf.js holds of the page in view. Infinity while it is read. */
    get weighs() { return !page ? 0 : whole.has(page) ? weight(page) : working ? Infinity : heavy(page); },
    /** The same as it was when it was last known, also when all of that has been let go of. Infinity if it never was. */
    get known() { return page ? weights.get(page) ?? Infinity : 0; },
    get frame() { return stageSize(); },
  };
  return me;
}
