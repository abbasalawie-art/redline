// What lies on a layer that is switched off comes off the sheets altogether. Nobody sees it, so nobody has looked whether it may go out: a price, a name,
// a remark for one's own people. Whoever gets the file could switch it on again, or find its words with a search.
//   dropHidden(PDFLib, pdf, only) -> how many streams were written anew. What is to be seen stays as it is, to the byte. `only`: { pages, there }, some pages
//                              of the PDF and the numbers of all objects they lead to, if the others do not matter
//   asOnScreen(PDFLib, pdf, set)  first, if layers were switched on or off in Redline: they are then so in this copy as well
//   dropMarks(PDFLib, pdf)  -> the same for what programs write beside what they draw: who drew it, what else it says, where it came from
//   droppingHidden, droppingMarks  the same work, sheet by sheet: `for (const _ of droppingMarks(PDFLib, pdf)) await pause()`. A dense one takes an iPad a second.
const WHITE = new Uint8Array(256), DELIM = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) WHITE[c] = 1;
for (const c of '()<>[]{}/%') DELIM[c.charCodeAt(0)] = 1;
const BUILDS = new Set(['m', 'l', 'c', 'v', 'y', 'h', 're']), PAINTS = new Set(['S', 's', 'f', 'F', 'f*', 'B', 'B*', 'b', 'b*', 'n']), SHOWS = new Set(['Tj', 'TJ', 'Do', 'sh', 'MP', 'DP']);
const latin = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255), text = (b, from, to) => { let s = ''; for (let i = from; i < to; i++) s += String.fromCharCode(b[i]); return s; };

/** The name that begins here, as pdf-lib says it: "/A#20B" is "A B". */
const called = (b, from, to) => text(b, from + 1, to).trim().replace(/#([\da-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));

/**
 * The steps of a content stream: `step(op, start, end, from)` for each, `from` being where its operands begin, one after the other. A picture that lies
 * in the stream itself is one step, "BI". A remark is none, and `remark(start, end)` hears of it.
 */
export function steps(b, step, remark = () => {}) {
  const n = b.length; let i = 0, args = [], depth = 0;
  const regular = c => !WHITE[c] && !DELIM[c];
  while (i < n) {
    const c = b[i], at = i;
    if (WHITE[c]) { i++; continue; }
    if (c === 37) { while (i < n && b[i] !== 10 && b[i] !== 13) i++; if (!depth) remark(at, i); continue; }
    if (c === 40) { let deep = 0; do { const d = b[i++]; if (d === 92) i++; else if (d === 40) deep++; else if (d === 41) deep--; } while (deep && i < n); if (!depth) args.push(at); continue; }
    if (c === 60 && b[i + 1] !== 60) { while (i < n && b[i] !== 62) i++; i++; if (!depth) args.push(at); continue; }
    if (c === 91 || (c === 60 && b[i + 1] === 60)) { if (!depth++) args.push(at); i += c === 91 ? 1 : 2; continue; }
    if (c === 93 || (c === 62 && b[i + 1] === 62)) { depth = Math.max(0, depth - 1); i += c === 93 ? 1 : 2; continue; }
    if (c === 47) { i++; while (i < n && regular(b[i])) i++; if (!depth) args.push(at); continue; }
    if (DELIM[c]) { i++; continue; }
    while (i < n && regular(b[i])) i++;
    if (depth) continue;
    if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) { args.push(at); continue; }
    const op = text(b, at, i);
    if (op === 'true' || op === 'false' || op === 'null') { args.push(at); continue; }
    if (op === 'BI') { i = afterPicture(b, i); step('BI', at, i, [at]); args = []; continue; }
    step(op, at, i, args);
    args = [];
  }
}
/** Where a picture in the stream ends: "EI" with white before and after it, and then something a program would write. */
function afterPicture(b, i) {
  const n = b.length;
  while (i < n && !(b[i] === 73 && b[i + 1] === 68 && WHITE[b[i - 1]] && WHITE[b[i + 2]])) i++;          // ID
  for (i += 3; i < n; i++) if (b[i] === 69 && b[i + 1] === 73 && WHITE[b[i - 1]] && (i + 2 >= n || WHITE[b[i + 2]])) {
    let plain = true;
    for (let k = i + 2; k < Math.min(n, i + 14); k++) if (!WHITE[b[k]] && (b[k] < 32 || b[k] > 126)) plain = false;
    if (plain) return i + 2;
  }
  return n;
}

/**
 * A stream without the words a mark can carry (/ActualText, /T, whatever a program thought of) and without remarks. The mark itself stays, and so does a
 * layer, which is known by a name and not by what stands here. Null if there is nothing of the kind.
 */
export function unsaid(b) {
  const out = []; let upTo = 0, i = b.indexOf(60);
  while (i >= 0 && b[i + 1] !== 60) i = b.indexOf(60, i + 1);
  if (i < 0 && b.indexOf(37) < 0) return null;                                 // most have neither, and are millions of steps long
  steps(b, (op, at, end, args) => {
    if ((op !== 'BDC' && op !== 'DP') || args.length !== 2 || b[args[1]] !== 60 || /^<<\s*(\/MCID\s+\d+\s*)?>>\s*$/.test(text(b, args[1], at))) return;
    out.push(b.subarray(upTo, args[1]), latin('<<>> ')); upTo = at;
  }, (at, end) => { out.push(b.subarray(upTo, at)); upTo = end; });
  if (!out.length) return null;
  out.push(b.subarray(upTo));
  return joined(out);
}
const joined = list => { const all = new Uint8Array(list.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of list) { all.set(p, i); i += p.length; } return all; };

/** A stream without what lies on the hidden layers, or null if it has nothing of them. `hidden(name)`: is what this name stands for switched off? `uses` hears which forms and pictures are still drawn. */
export function without(b, hidden, uses = () => {}) {
  const out = [], nest = []; let off = 0, upTo = 0, changed = false, path = [], clips = false;          // nest: for every open mark whether its end goes, too
  const piece = (from, to) => { if (to > from) out.push(b.subarray(from, to)); };
  steps(b, (op, at, end, args) => {
    const from = args.length ? args[0] : at;
    if (op === 'BDC' || op === 'BMC') {
      const name = op === 'BDC' && args.length === 2 && text(b, args[0], args[1]).trim() === '/OC' && b[args[1]] === 47 ? called(b, args[1], at) : null;
      if (!off && name && hidden(name)) { piece(upTo, from); changed = true; off = nest.length + 1; path = []; clips = false; }
      nest.push(off > 0);
      return;
    }
    if (op === 'EMC') { nest.pop(); if (off && nest.length < off) { off = 0; upTo = end; } return; }
    if (!off) { if (op === 'Do' && args.length) uses(called(b, args[0], at)); return; }
    // From here on nobody sees it. What it does to the state of things (where, how thick, what colour) may count for what comes after, so only what makes a mark goes.
    if (BUILDS.has(op)) { path.push([from, end]); return; }
    if (op === 'W' || op === 'W*') { clips = true; path.push([from, end]); return; }
    if (PAINTS.has(op)) { if (clips) { for (const [a, z] of path) { piece(a, z); out.push(latin('\n')); } out.push(latin('n\n')); } path = []; clips = false; return; }
    if (SHOWS.has(op) || op === 'BI') return;
    if (op === "'") { out.push(latin('T*\n')); return; }
    if (op === '"') { piece(args[0], args[1]); out.push(latin(' Tw ')); piece(args[1], args[2]); out.push(latin(' Tc T*\n')); return; }
    piece(from, end); out.push(latin('\n'));
  });
  if (!changed) return null;
  if (!off) piece(upTo, b.length);
  return joined(out);
}

/** The layers as they are on the screen: `set` is what was switched there, { 'E-POWER': false }, by name as in app.doc.layers. The drawing is not in anybody's hands yet: this is for a copy of it. */
export function asOnScreen(PDFLib, pdf, set) {
  const { PDFName, PDFDict, PDFArray, PDFString, PDFHexString } = PDFLib, N = PDFName.of, ctx = pdf.context, now = new Map(Object.entries(set || {})), props = now.size ? pdf.catalog.lookup(N('OCProperties')) : null;
  if (!(props instanceof PDFDict)) return;
  let d = props.lookup(N('D')); if (!(d instanceof PDFDict)) { d = ctx.obj({}); props.set(N('D'), d); }
  const on = [], off = [];
  for (const [ref, o] of ctx.enumerateIndirectObjects()) {
    const name = o instanceof PDFDict && o.lookup(N('Type')) === N('OCG') ? o.lookup(N('Name')) : null, to = name instanceof PDFString || name instanceof PDFHexString ? now.get(name.decodeText()) : undefined;
    if (to !== undefined) (to ? on : off).push(ref);
  }
  const all = new Set([...on, ...off]), put = (k, more) => { const v = d.lookup(N(k)); d.set(N(k), ctx.obj([...(v instanceof PDFArray ? v.asArray() : []).filter(r => !all.has(r)), ...more])); };
  if (all.size) { put('ON', on); put('OFF', off); }
}

/** Which layers the drawing opens with switched off, as a question to ask of whatever `/OC` says: a layer, or a rule about several. Null if none is off. */
export function hiddenOnes(PDFLib, pdf) {
  const { PDFName, PDFDict, PDFArray, PDFRef } = PDFLib, N = PDFName.of, ctx = pdf.context, props = pdf.catalog.lookup(N('OCProperties')), d = props instanceof PDFDict ? props.lookup(N('D')) : null;
  if (!(d instanceof PDFDict)) return null;
  const refs = (o, k) => { const v = o.lookup(N(k)); return v instanceof PDFArray ? v.asArray().filter(r => r instanceof PDFRef) : []; }, off = new Set(d.lookup(N('BaseState')) === N('OFF') ? refs(props, 'OCGs') : []);
  for (const r of refs(d, 'ON')) off.delete(r);
  for (const r of refs(d, 'OFF')) off.add(r);
  if (!off.size) return null;
  let steps = 0;          // a rule can be made to stand in itself, many times over: after so many steps it is no rule, and what it is about shows
  const rule = (v, deep = 0) => {
    if (++steps > 20000) return true;
    if (v instanceof PDFRef && !(ctx.lookup(v) instanceof PDFArray)) return !off.has(v);
    const [how, ...of] = (v instanceof PDFRef ? ctx.lookup(v) : v).asArray(), is = deep < 20 && how instanceof PDFName ? how.decodeText() : '';
    return is === 'And' ? of.every(x => rule(x, deep + 1)) : is === 'Or' ? of.some(x => rule(x, deep + 1)) : is === 'Not' ? !rule(of[0], deep + 1) : true;
  };
  return v => {
    if (v instanceof PDFRef && off.has(v)) return true;
    const o = v instanceof PDFRef ? ctx.lookup(v) : v;
    if (!(o instanceof PDFDict) || o.lookup(N('Type')) !== N('OCMD')) return false;
    const e = o.lookup(N('VE')), one = o.get(N('OCGs')), many = one && ctx.lookup(one) instanceof PDFArray ? ctx.lookup(one).asArray().filter(r => r instanceof PDFRef) : one instanceof PDFRef ? [one] : [], p = o.lookup(N('P')), how = p instanceof PDFName ? p.decodeText() : '';
    if (e instanceof PDFArray && e.size() > 1) { steps = 0; return !rule(e); }
    if (!many.length) return false;
    return !(how === 'AllOn' ? many.every(r => !off.has(r)) : how === 'AnyOff' ? many.some(r => off.has(r)) : how === 'AllOff' ? many.every(r => off.has(r)) : many.some(r => !off.has(r)));
  };
}

const toEnd = work => { for (;;) { const { done, value } = work.next(); if (done) return value; } };
export const dropHidden = (...of) => toEnd(droppingHidden(...of)), dropMarks = (...of) => toEnd(droppingMarks(...of));

export function* droppingHidden(PDFLib, pdf, only = null) {
  const { PDFName, PDFDict, PDFArray, PDFRawStream, PDFStream, decodePDFRawStream } = PDFLib, N = PDFName.of, ctx = pdf.context, isOff = hiddenOnes(PDFLib, pdf);
  if (!isOff) return 0;
  const read = s => (s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getUnencodedContents ? s.getUnencodedContents() : new Uint8Array(0)), dictOf = (o, k) => { const v = o && o.lookup(N(k)); return v instanceof PDFDict ? v : null; };
  // Forms and pictures that lie on such a layer as a whole.
  for (const [ref, o] of ctx.enumerateIndirectObjects()) if (o instanceof PDFStream && o.dict.has(N('OC')) && isOff(o.dict.get(N('OC')))) ctx.assign(ref, ctx.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1], Resources: {} }));
  // Everything that is drawn by steps, with the list of names it goes by.
  const drawn = [];
  for (const p of only ? only.pages : pdf.getPages()) {
    const c = p.node.lookup(N('Contents')), list = c instanceof PDFArray ? c.asArray().map(r => ctx.lookup(r)).filter(s => s instanceof PDFStream) : c instanceof PDFStream ? [c] : [];
    drawn.push({ res: p.node.Resources(), list, put: bytes => p.node.set(N('Contents'), ctx.register(ctx.flateStream(bytes))) });
  }
  for (const [ref, o] of ctx.enumerateIndirectObjects()) if ((!only || only.there.has(ref)) && o instanceof PDFStream && (o.dict.lookup(N('Subtype')) === N('Form') || o.dict.has(N('PatternType')))) {
    drawn.push({ res: dictOf(o.dict, 'Resources'), list: [o], put: bytes => { const d = Object.fromEntries(o.dict.entries().filter(([k]) => !['Length', 'Filter', 'DecodeParms'].includes(k.decodeText())).map(([k, v]) => [k.decodeText(), v])); ctx.assign(ref, ctx.flateStream(bytes, d)); } });
  }
  // A form without a list of its own goes by that of whoever draws it: for it a name stands for what it stands for on every sheet, and no name may go.
  let n = 0; const used = new Map(), touched = new Set(), unread = new Set(), namesOf = res => dictOf(res, 'Properties'), offIn = names => (names ? names.keys().filter(k => isOff(names.get(k))).map(k => k.decodeText()) : []);
  const lists = drawn.map(d => namesOf(d.res)).filter(Boolean), loose = drawn.some(d => !d.res) ? new Set() : null, anyOff = new Set(loose ? lists.flatMap(offIn) : []);
  if (loose) for (const names of lists) for (const k of names.keys()) if (!isOff(names.get(k))) anyOff.delete(k.decodeText());
  for (const { res, list, put } of drawn) {
    const off = res ? new Set(offIn(namesOf(res))) : anyOff, forms = dictOf(res, 'XObject');          // `used`: the names of forms and pictures that are still drawn, by the list they are in
    if (!off.size && !forms && res) continue;
    yield;
    try {
      const seen = !res ? loose : forms && (used.get(forms) || used.set(forms, new Set()).get(forms)), parts = list.map(read), b = new Uint8Array(parts.reduce((k, p) => k + p.length + 1, 0)); let i = 0;
      for (const p of parts) { b.set(p, i); i += p.length; b[i++] = 10; }
      const left = without(b, name => off.has(name), name => { if (seen) seen.add(name); });
      if (left) { put(left); n++; if (forms) touched.add(forms); }
    } catch { unread.add(res && namesOf(res)); if (forms) unread.add(forms); }          // it stays as it is, with the names it goes by: without them what is off would be seen
  }
  // What only the hidden part drew is still in the lists of names, and with it in the file.
  for (const forms of touched) if (!unread.has(forms)) for (const k of forms.keys()) if (!used.get(forms).has(k.decodeText()) && !(loose && loose.has(k.decodeText()))) forms.delete(k);
  if (!loose) for (const names of lists) if (!unread.has(names)) for (const k of names.keys()) if (isOff(names.get(k))) names.delete(k);
  return n;
}

/** The marks in everything that is drawn by steps, one stream after the other: a dense sheet is large when it is unpacked. */
export function* droppingMarks(PDFLib, pdf) {
  const { PDFName, PDFArray, PDFRef, PDFRawStream, decodePDFRawStream } = PDFLib, N = PDFName.of, ctx = pdf.context, drawn = new Set(); let n = 0;
  for (const p of pdf.getPages()) { const c = p.node.get(N('Contents')), o = ctx.lookup(c); for (const r of o instanceof PDFArray ? o.asArray() : [c]) if (r instanceof PDFRef) drawn.add(r); }
  for (const [ref, o] of ctx.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || !(drawn.has(ref) || o.dict.lookup(N('Subtype')) === N('Form') || o.dict.has(N('PatternType')))) continue;
    yield;
    try {
      const left = unsaid(decodePDFRawStream(o).decode()); if (!left) continue;
      ctx.assign(ref, ctx.flateStream(left, Object.fromEntries(o.dict.entries().map(([k, v]) => [k.decodeText(), v]).filter(([k]) => !['Length', 'Filter', 'DecodeParms'].includes(k))))); n++;
    } catch { /* it cannot be read, by nobody else either */ }
  }
  return n;
}
