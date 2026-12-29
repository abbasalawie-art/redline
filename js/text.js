// Text measuring and wrapping with the real Helvetica metrics, so that line breaks on
// screen and in the saved PDF are identical.

export const LINE_HEIGHT = 1.15;   // × font size (same as Revu's default)
export const ASCENT = 0.83;        // first baseline below the top of the line box, × font size

// What Helvetica in a PDF has no letter for is written out, so that a note goes on saying the same: "≤ 0.8 Ω" must never become "? 0.8 ?".
const WRITTEN = {
  '≤': '<=', '⩽': '<=', '≥': '>=', '⩾': '>=', '≠': '!=', '≈': '~', '∼': '~', '−': '-', '‐': '-', '‑': '-', '‒': '-', '―': '—', '⁄': '/', '∕': '/', '′': "'", '″': '"',
  '→': '->', '←': '<-', '↔': '<->', '⇒': '=>', '↑': 'up', '↓': 'down', '√': 'sqrt', '∅': 'Ø', '⌀': 'Ø', '●': '•', '▪': '•', '∙': '·', '⋅': '·',
  'Ω': 'ohm', 'μ': 'µ', 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'Δ': 'delta', '∆': 'delta', 'δ': 'delta', 'η': 'eta', 'θ': 'theta', 'λ': 'lambda', 'π': 'pi', 'ρ': 'rho', 'σ': 'sigma', 'Σ': 'sum', '∑': 'sum', 'τ': 'tau', 'φ': 'phi', 'ϕ': 'phi', 'Φ': 'phi', 'ω': 'omega',
  '⁰': '^0', '⁴': '^4', '⁵': '^5', '⁶': '^6', '⁷': '^7', '⁸': '^8', '⁹': '^9', '⁻': '^-',
};

export function makeFont(PDFLib) {
  const emb = PDFLib.StandardFontEmbedder.for(PDFLib.StandardFonts.Helvetica);
  const widthsOf = e => {
    const map = new Map();
    for (const cp of e.encoding.supportedCodePoints) {
      const ch = String.fromCodePoint(cp);
      try { map.set(ch, e.widthOfTextAtSize(ch, 1000)); } catch { /* not encodable */ }
    }
    return map;
  };
  const widths = widthsOf(emb), boldWidths = widthsOf(PDFLib.StandardFontEmbedder.for(PDFLib.StandardFonts.HelveticaBold));

  /** One letter as Helvetica (WinAnsi) can show it: itself, written out, or without its accent. A question mark if there is nothing for it. */
  function write(ch) {
    if (ch === '\n' || widths.has(ch)) return ch;
    if (ch in WRITTEN) return WRITTEN[ch];
    if (/[\p{M}\p{Cf}]/u.test(ch)) return '';                      // an accent by itself, a mark nobody sees
    const parts = ch.normalize('NFKD');
    if (parts === ch || parts.includes('\u0338')) return '?';       // struck through it means the opposite
    return (parts.includes('⁄') ? ' ' : '') + [...parts].map(write).join('');
  }
  const tidy = s => String(s ?? '').replace(/\r\n?|[\v\u2028\u2029]/g, '\n').replace(/\t/g, '    ').normalize('NFC');
  /** Replace anything Helvetica (WinAnsi) cannot show. */
  const clean = s => [...tidy(s)].map(write).join('');
  /** The letters of this that `clean` can only put a question mark for, each once. */
  const lost = s => [...new Set(tidy(s))].filter(ch => ch !== '?' && write(ch).includes('?')).join(' ');

  /** Width without kerning: this is how PDF viewers lay out a plain text string. */
  function width(s, size, bold = false) {
    const map = bold ? boldWidths : widths;
    let w = 0;
    for (const ch of s) w += map.get(ch) ?? 556;
    return (w * size) / 1000;
  }

  function breakWord(word, size, maxW, lines, bold) {
    let piece = '';
    for (const ch of word) {
      if (piece !== '' && width(piece + ch, size, bold) > maxW) { lines.push(piece); piece = ''; }
      piece += ch;
    }
    return piece;
  }

  /** Greedy word wrap. Returns an array of lines (always at least one). */
  function wrap(text, size, maxW, bold = false) {
    const lines = [];
    for (const para of clean(text).split('\n')) {
      let cur = null;                                   // null = line not started yet
      for (const word of para.split(' ')) {
        const cand = cur === null ? word : cur + ' ' + word;
        if (width(cand, size, bold) <= maxW) { cur = cand; continue; }
        if (cur) lines.push(cur);
        cur = width(word, size, bold) <= maxW ? word : breakWord(word, size, maxW, lines, bold);
      }
      lines.push(cur ?? '');
    }
    return lines;
  }

  /** PDF hex string for a line of text. */
  function hex(s) { return String(emb.encodeText(clean(s))); }

  return { clean, lost, width, wrap, hex };
}
