// Text measuring and wrapping with the real Helvetica metrics, so that line breaks on
// screen and in the saved PDF are identical.

export const LINE_HEIGHT = 1.15;   // × font size (same as Revu's default)
export const ASCENT = 0.83;        // first baseline below the top of the line box, × font size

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

  /** Replace anything Helvetica (WinAnsi) cannot show. */
  function clean(s) {
    s = String(s ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
    let out = '';
    for (const ch of s) out += ch === '\n' || widths.has(ch) ? ch : '?';
    return out;
  }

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

  /** Can every letter of this be shown? */
  const covers = s => [...String(s ?? '')].every(ch => ch === '\n' || ch === '\r' || ch === '\t' || widths.has(ch));

  return { clean, width, wrap, hex, covers };
}
