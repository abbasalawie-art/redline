// Layers a PDF forgot to list.
//
// Programs that join or split PDFs often copy the sheets with their layers but not the list of layers at the front of
// the file. The marks in the drawing are still there, so the layers can be switched all the same once their names are
// known. pdf.js only knows the listed ones and shows everything else, so the settings object it asks is given a coat.

const refId = r => `${r.objectNumber}R${r.generationNumber || ''}`;
const MOST = 20000;

/** The layers in a pdf-lib document that its own list leaves out: [[name, ['726R', …]], …], or null if there are none. */
export function lostLayers(PDFLib, doc) {
  const { PDFName, PDFDict, PDFArray, PDFRef, PDFString, PDFHexString } = PDFLib, ctx = doc.context, N = PDFName.of, OCG = N('OCG');
  const listed = new Set(), props = doc.catalog.lookup(N('OCProperties')), list = props instanceof PDFDict ? props.lookup(N('OCGs')) : null;
  if (list instanceof PDFArray) for (const r of list.asArray()) if (r instanceof PDFRef) listed.add(refId(r));
  const by = new Map();
  let n = 0;
  for (const [ref, o] of ctx.enumerateIndirectObjects()) {
    if (!(o instanceof PDFDict) || o.get(N('Type')) !== OCG || listed.has(refId(ref))) continue;
    if (++n > MOST) break;
    let name = '';
    try { const s = o.lookup(N('Name')); if (s instanceof PDFString || s instanceof PDFHexString) name = s.decodeText().replace(/\u0000/g, '').slice(0, 300); } catch { /* a layer without a name */ }
    if (!by.has(name)) by.set(name, []);
    by.get(name).push(refId(ref));
  }
  return by.size ? [...by] : null;
}

/** pdf.js's layer settings with the lost layers added. Answers everything pdf.js and layers.js ask of the real one. */
export class FullConfig {
  constructor(oc, lost) {
    this.oc = oc;
    this.more = new Map();
    for (const [name, ids] of lost || []) for (const id of ids) if (!oc.getGroup(id)) this.more.set(id, { name, visible: true });
    this.renderingIntent = oc.renderingIntent;
    this.name = oc.name; this.creator = oc.creator;
  }
  getGroup(id) { return this.more.get(id) || this.oc.getGroup(id); }
  setVisibility(id, on = true, siblings = true) { const g = this.more.get(id); if (g) g.visible = !!on; else this.oc.setVisibility(id, on, siblings); }
  on(id) { const g = this.getGroup(id); return g ? g.visible : true; }
  isVisible(what) {
    if (!what) return true;
    if (what.type === 'OCG') return this.on(what.id);
    if (what.type !== 'OCMD') return true;
    if (what.expression) return this.rule(what.expression, 0);
    const ids = what.ids || [];
    switch (what.policy) {
      case 'AllOn': return ids.every(id => this.on(id));
      case 'AnyOff': return !ids.length || ids.some(id => !this.on(id));
      case 'AllOff': return ids.every(id => !this.on(id));
      default: return !ids.length || ids.some(id => this.on(id));
    }
  }
  rule(list, deep) {
    if (!Array.isArray(list) || list.length < 2 || deep > 20) return true;
    const [how, ...of] = list, one = x => (Array.isArray(x) ? this.rule(x, deep + 1) : this.on(x));
    return how === 'And' ? of.every(one) : how === 'Or' ? of.some(one) : how === 'Not' ? !one(of[0]) : true;
  }
  getHash() { let off = ''; for (const [id, g] of this.more) if (!g.visible) off += id; return `${this.oc.getHash()}${off}`; }
  get hasInitialVisibility() { return this.oc.hasInitialVisibility && [...this.more.values()].every(g => g.visible); }
  getOrder() { return [...(this.oc.getOrder() || []), ...this.more.keys()]; }
  * [Symbol.iterator]() { yield* this.oc; yield* this.more; }
  get serializable() { return this.oc.serializable; }
}
