// Everything a finished file says, for the checks that something is NOT in it. Runs in the page:
//   const { unpack } = await import('/tests/unpack.js'); const { text, pages, images, names, objects } = await unpack(app, bytes);
//     text     all words of all objects, unpacked streams, strings and names, in small letters; of a PDF also what pdf.js reads on each page
//     pages    of a PDF: { text, links, w, h } of each page as pdf.js sees them            images   the pictures in it as Blobs, with their names
// A PDF is read with pdf-lib, object by object, whether or not anything leads to it, and every stream is unpacked.
const latin = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return s; };
async function inflate(bytes) {
  const got = [], r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  try { for (;;) { const { done, value } = await r.read(); if (done) break; got.push(value); } } catch { /* what came before the damage counts */ }
  return new Uint8Array(await new Blob(got).arrayBuffer());
}
/** The words in a stream of a page: letters stand there as <48656C6C6F> or (Hello), and may be cut up between two of them. */
const drawn = s => s.replace(/<([0-9A-Fa-f\s]+)>/g, (_, x) => { x = x.replace(/\s/g, ''); let out = ''; for (let i = 0; i + 1 < x.length; i += 2) out += String.fromCharCode(parseInt(x.slice(i, i + 2), 16)); return `${out} ${out.replace(/\0/g, '')}`; });

export async function unpack(app, bytes) {
  const out = [], images = [], names = [];
  if (bytes[0] === 0x50) {                                   // a zip: Word or Excel
    const { unzip } = await import('/js/office.js'), dec = new TextDecoder();
    for (const [name, data] of unzip(bytes)) { names.push(name); if (/\.(xml|rels)$/.test(name)) out.push(dec.decode(data)); else { out.push(latin(data)); images.push(new Blob([data], { type: name.endsWith('png') ? 'image/png' : 'image/jpeg' })); } }
    out.push(...names);
    return { text: out.join('\n').toLowerCase(), images, names, pages: [], objects: names.length };
  }
  const { PDFDocument, PDFName, PDFDict, PDFArray, PDFString, PDFHexString, PDFRawStream, PDFStream } = app.PDFLib, N = PDFName.of;
  const pdf = await PDFDocument.load(bytes.slice(), { updateMetadata: false }), all = pdf.context.enumerateIndirectObjects();
  const walk = v => {
    if (v instanceof PDFName) names.push(v.decodeText()); else if (v instanceof PDFString || v instanceof PDFHexString) out.push(v.decodeText());
    else if (v instanceof PDFArray) v.asArray().forEach(walk); else if (v instanceof PDFDict) for (const [k, x] of v.entries()) { walk(k); walk(x); }
  };
  for (const [, o] of [...all, ...Object.values(pdf.context.trailerInfo).map(v => [0, v])]) {
    if (!(o instanceof PDFStream)) { walk(o); if (o && o.data instanceof Uint8Array) out.push(latin(o.data)); continue; }
    walk(o.dict);
    const raw = o instanceof PDFRawStream ? o.contents : o.getContents(), filter = String(o.dict.lookup(N('Filter')) || '');
    if (/DCTDecode/.test(filter)) images.push(new Blob([raw], { type: 'image/jpeg' }));
    const plain = /FlateDecode/.test(filter) ? latin(await inflate(raw)) : latin(raw);
    out.push(plain, drawn(plain));
  }
  out.push(latin(bytes), ...names);
  const pages = [], js = await app.loadPdfjs(bytes.slice(), { ask: false });
  try {
    for (let i = 1; i <= js.numPages; i++) {
      const p = await js.getPage(i), { items } = await p.getTextContent(), v = p.getViewport({ scale: 1 });
      pages.push({ text: items.map(t => t.str + (t.hasEOL ? '\n' : '')).join(' ').replace(/\s+/g, ' '), links: (await p.getAnnotations()).filter(a => a.subtype === 'Link'), others: (await p.getAnnotations({ intent: 'any' })).filter(a => a.subtype !== 'Link'), w: v.width, h: v.height });
    }
    out.push(...pages.map(p => p.text), JSON.stringify(await js.getMetadata().then(m => m.info)), JSON.stringify(await js.getAttachments()), JSON.stringify(await js.getOutline()));
  } finally { app.closePdf(js); }
  return { text: out.join('\n').toLowerCase(), images, names, pages, objects: all.length };
}

/** How many dots of these colours are in a picture: { name: '#rrggbb' } -> { name: number }. */
export async function colours(what, wanted, near = 26) {
  const canvas = what instanceof Blob ? null : what, bmp = canvas ? null : await createImageBitmap(what), c = canvas || document.createElement('canvas');
  if (bmp) { c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0); bmp.close(); }
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, list = Object.entries(wanted).map(([k, v]) => [k, parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]), n = Object.fromEntries(list.map(([k]) => [k, 0]));
  for (let i = 0; i < d.length; i += 4) for (const [k, r, g, b] of list) if (Math.abs(d[i] - r) < near && Math.abs(d[i + 1] - g) < near && Math.abs(d[i + 2] - b) < near) n[k]++;
  return n;
}
