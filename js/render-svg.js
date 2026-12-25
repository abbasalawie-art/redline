// Draws shape lists (from shapes.js) as SVG on top of the page.
import { GROUND, dressed, kindOf } from './dark.js';
const NS = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';

export function el(name, attrs = {}) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  return e;
}

const r2 = n => Math.round(n * 100) / 100;
export const pathD = d => d.map(c => (c[0] === 'Z' ? 'Z' : c[0] + c.slice(1).map(r2).join(' '))).join('');

let assets = null;            // set by the app: get(id) → { url }
export function setAssets(a) { assets = a; }

/** One-colour version of a picture: a filter that keeps its shape and swaps the colour. */
function tintFilter(svg, colour) {
  const id = `tint-${colour.replace('#', '')}`;
  if (!svg.querySelector(`#${id}`)) {
    let defs = svg.querySelector('defs');
    if (!defs) { defs = el('defs'); svg.insertBefore(defs, svg.firstChild); }
    const f = el('filter', { id, x: 0, y: 0, width: 1, height: 1, 'color-interpolation-filters': 'sRGB' });
    f.appendChild(el('feFlood', { 'flood-color': colour, result: 'c' }));
    f.appendChild(el('feComposite', { in: 'c', in2: 'SourceAlpha', operator: 'in' }));
    defs.appendChild(f);
  }
  return id;
}
/** A picture of a symbol turned for the dark sheet: black lines light, white the colour of the sheet. `hue`: the colours in it stay what they are. */
function turnFilter(svg, hue) {
  const id = hue ? 'turn-hue' : 'turn';
  if (!svg.querySelector(`#${id}`)) {
    let defs = svg.querySelector('defs');
    if (!defs) { defs = el('defs'); svg.insertBefore(defs, svg.firstChild); }
    // Each part of the new colour is `lift` + (1 - lift) x (1 - the old one); with `hue` the negative is turned half round the wheel on top.
    const wheel = hue ? [[-0.574, 1.43, 0.144], [0.426, 0.43, 0.144], [0.426, 1.43, -0.856]] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]], lift = [1, 3, 5].map(i => parseInt(GROUND.slice(i, i + 2), 16) / 255);
    const rows = wheel.map((r, i) => [...r.map(v => (-v * (1 - lift[i])).toFixed(4)), 0, 1]);
    const f = el('filter', { id, x: 0, y: 0, width: 1, height: 1, 'color-interpolation-filters': 'sRGB' });
    f.appendChild(el('feColorMatrix', { type: 'matrix', values: [...rows.flat(), 0, 0, 0, 1, 0].join(' ') }));
    defs.appendChild(f);
  }
  return id;
}

/**
 * Fill group `g` with the markup's shapes. With `hit`, add fat invisible grab areas.
 * `ghost`: only the grab areas, for a markup that the picture of the page already shows. `dark`: on a dark sheet (dark.js), for whoever draws on
 * the stage; never for what is exported or shown in a list.
 */
export function drawMarkup(g, shapes, { hit = true, ghost = false, dark = false } = {}) {
  g.textContent = '';
  const hits = [];
  for (const part of shapes.parts) {
    for (const it of dark ? dressed(part) : part.items) {
      if (it.t === 'path') {
        const d = pathD(it.d);
        const p = el('path', {
          d, fill: it.fill || 'none', stroke: it.stroke || 'none',
          'stroke-width': it.stroke ? r2(it.w) : null,
          'stroke-linejoin': it.join, 'stroke-linecap': it.cap,
          'stroke-opacity': it.stroke && it.opacity < 1 ? it.opacity : null,
          'fill-opacity': it.fill && it.opacity < 1 ? it.opacity : null,
          'fill-rule': it.eo ? 'evenodd' : null,
          'stroke-dasharray': it.stroke && it.dash ? it.dash.map(r2).join(' ') : null,
        });
        if (it.blend) p.style.mixBlendMode = it.blend;
        if (!ghost) g.appendChild(p);
        if (hit && !part.hit && it.role !== 'label') hits.push(el('path', { d, class: it.fill ? 'hit hit-fill' : 'hit', 'data-role': it.role || 'body' }));
      } else if (ghost) {
        continue;
      } else if (it.t === 'image') {
        const a = assets && assets.get(it.asset);
        const im = el('image', {
          x: r2(it.x), y: r2(it.y), width: r2(it.w), height: r2(it.h), preserveAspectRatio: 'none',
          opacity: it.opacity < 1 ? it.opacity : null,
          transform: it.rot ? `rotate(${it.rot} ${r2(it.x + it.w / 2)} ${r2(it.y + it.h / 2)})` : null,
        });
        if (it.blend) im.style.mixBlendMode = it.blend;
        if (a && a.url) { im.setAttribute('href', a.url); im.setAttributeNS(XLINK, 'xlink:href', a.url); }
        if (it.tint && g.ownerSVGElement) im.setAttribute('filter', `url(#${tintFilter(g.ownerSVGElement, it.tint)})`);
        else if (dark && a && g.ownerSVGElement) {
          const turn = kind => { if (kind !== 'own') im.setAttribute('filter', `url(#${turnFilter(im.ownerSVGElement || g.ownerSVGElement, kind === 'mixed')})`); }, kind = kindOf(a, k => im.isConnected && turn(k));
          if (kind) turn(kind);
        }
        g.appendChild(im);
      } else {
        const t = el('text', {
          class: 'mk-text', 'font-size': r2(it.size), 'font-weight': it.bold ? 'bold' : null, fill: it.color, 'fill-opacity': it.opacity < 1 ? it.opacity : null,
          transform: it.rot ? `rotate(${it.rot} ${r2(it.cx)} ${r2(it.cy)})` : null,
        });
        t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
        for (const ln of it.lines) {
          const s = el('tspan', { x: r2(ln.x), y: r2(ln.y) });
          s.textContent = ln.s;
          t.appendChild(s);
        }
        g.appendChild(t);
      }
    }
    if (hit && part.hit) hits.push(el('path', { d: pathD(part.hit), class: 'hit hit-fill hit-thin', 'data-role': 'body' }));
    if (hit && part.textBox) {
      const b = part.textBox;
      hits.push(el('rect', { x: r2(b.x), y: r2(b.y), width: r2(b.w), height: r2(b.h), class: 'hit hit-fill', 'data-role': 'box' }));
    }
  }
  for (const h of hits) g.appendChild(h);
}

/** Several markups picked at once: a thin outline round each one and a dashed box round the lot. No handles. */
export function drawPicked(g, boxes, px) {
  g.textContent = '';
  const pad = 3 * px, out = 9 * px;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) {
    g.appendChild(el('rect', { x: r2(b.x - pad), y: r2(b.y - pad), width: r2(b.w + 2 * pad), height: r2(b.h + 2 * pad), class: 'sel-box sel-one', 'stroke-width': r2(px) }));
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
  }
  if (!boxes.length) return;
  g.appendChild(el('rect', {
    x: r2(x0 - out), y: r2(y0 - out), width: r2(x1 - x0 + 2 * out), height: r2(y1 - y0 + 2 * out),
    class: 'sel-box', 'stroke-width': r2(1.5 * px), 'stroke-dasharray': `${r2(5 * px)} ${r2(4 * px)}`,
  }));
}

/**
 * Selection outline and drag handles. `px` = page units per screen pixel. `fine`: it is a mouse, which hits what it aims at, so a handle takes
 * little more than itself: a press beside the end of a length is the start of the next one. A finger needs the wide ring.
 */
export function drawSelection(g, shapes, px, { editing = false, fine = false } = {}) {
  g.textContent = '';
  if (!shapes) return;
  const b = shapes.bbox, pad = 4 * px;
  g.appendChild(el('rect', {
    x: r2(b.x - pad), y: r2(b.y - pad), width: r2(b.w + 2 * pad), height: r2(b.h + 2 * pad),
    class: 'sel-box', 'stroke-width': r2(1.5 * px), 'stroke-dasharray': `${r2(5 * px)} ${r2(4 * px)}`,
  }));
  if (editing) return;
  // When the shape is small on screen, keep only the corner handles so they do not pile up.
  const at = id => shapes.handles.find(x => x.id === id);
  const nw = at('nw'), se = at('se'), rot = at('rot');
  const span = nw && se ? Math.hypot(se.x - nw.x, se.y - nw.y) / px : Infinity;
  const narrow = nw && se && !rot && (se.x - nw.x) / px < 80, short = nw && se && !rot && (se.y - nw.y) / px < 80;
  // Then the handles also stand clear of it, or they would cover it and a finger on its middle would stretch it instead of moving it. For a mouse
  // half of that does, so they stay on the corners of all but the smallest.
  const clear = (fine ? 13 : 26) * px, outX = narrow && short ? Math.max(0, clear - (se.x - nw.x) / 2) : 0, outY = narrow && short ? Math.max(0, clear - (se.y - nw.y) / 2) : 0;
  const p1 = at('p1'), p2 = at('p2'), run = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.y - p1.y) : 0, outP = p1 && p2 ? Math.max(0, (fine ? 16 : 32) * px - run / 2) : 0;
  for (const h0 of shapes.handles) {
    if ((narrow && (h0.id === 'n' || h0.id === 's')) || (short && (h0.id === 'w' || h0.id === 'e'))) continue;
    // A small symbol keeps two corners and the turn handle, so there is still room to grab it and move it.
    if (rot && span < 70 && (h0.id === 'nw' || h0.id === 'sw' || h0.id === 'ne')) continue;
    const off = h0.id === 'bl' ? -12 * px : h0.id === 'br' ? 12 * px : 0;
    const h = { ...h0, x: h0.x + off };
    if (outX || outY) { h.x += h.id.includes('w') ? -outX : outX; h.y += h.id.includes('n') ? -outY : outY; }
    if (outP && (h.id === 'p1' || h.id === 'p2')) {
      const s = h.id === 'p1' ? -outP : outP;
      h.x += run ? ((p2.x - p1.x) / run) * s : s; h.y += run ? ((p2.y - p1.y) / run) * s : 0;
    }
    if (rot && h.id !== 'rot') {
      // A symbol's corner handles stand just clear of it, so a small symbol can still be grabbed by its middle.
      const mx = (nw.x + se.x) / 2, my = (nw.y + se.y) / 2, len = Math.hypot(h0.x - mx, h0.y - my) || 1;
      h.x = h0.x + ((h0.x - mx) / len) * 13 * px; h.y = h0.y + ((h0.y - my) / len) * 13 * px;
    }
    if (h.id === 'rot') {
      // Keep the turn handle a steady finger's distance off the symbol, whatever the zoom.
      const mid = { x: (nw.x + se.x) / 2, y: (nw.y + se.y) / 2 };
      const len = Math.hypot(h0.x - mid.x, h0.y - mid.y) || 1, edge = len - 16 * (shapes.k || 1);
      const far = Math.max(len, edge + 30 * px);
      h.x = mid.x + ((h0.x - mid.x) / len) * far; h.y = mid.y + ((h0.y - mid.y) / len) * far;
      const ex = mid.x + ((h0.x - mid.x) / len) * edge, ey = mid.y + ((h0.y - mid.y) / len) * edge;
      g.appendChild(el('line', { x1: r2(ex), y1: r2(ey), x2: r2(h.x), y2: r2(h.y), class: 'sel-box', 'stroke-width': r2(1.5 * px) }));
    }
    // The point it moves, which is not always where it is shown or where the finger lands: a drag allows for that, so nothing jumps.
    const hg = el('g', { 'data-handle': h.id, 'data-x': h0.x, 'data-y': h0.y });
    hg.appendChild(el('circle', { cx: r2(h.x), cy: r2(h.y), r: r2((fine ? 10 : rot ? 13 : 20) * px), class: 'handle-hit' }));
    hg.appendChild(el('circle', { cx: r2(h.x), cy: r2(h.y), r: r2(7 * px), class: h.id === 'rot' ? 'handle turn' : 'handle', 'stroke-width': r2(2 * px) }));
    g.appendChild(hg);
  }
}
