// Reading a whole title block: number, title, revision with its table, status, scale, size, project. Used by the set check
// (setcheck.js). No two firms draw the same block, so nothing here knows a firm. What does hold is: a caption stands left
// of or above its value, or all of them stand under theirs; a revision table has a row of heads with the revisions stacked on
// one side of it; and on the sheets of one set the same thing stands in the same place, with or without a caption. What it is
// not sure of it leaves empty. DOM-free; everything works on lists of words in view units.
import { codeIn, titleSpot, titleAt, spread } from './titleblock.js';
import { ratiosIn, paperOf } from './scales.js';

// ---- the words, as cells that read left to right ------------------------------
const clean = s => String(s).normalize('NFKC').replace(/%%[A-Z%]/gi, m => (m === '%%%' ? '%' : '')).replace(/\s+/g, ' ').trim();
/** For comparing: capitals, "N°" as NO, "DRAWING-NO" as two words, no colon or stop at the end. */
const caps = s => clean(s).toUpperCase().replace(/N[°ºO0]\.?(?=[\s:]|$)|№/g, 'NO').replace(/^[\s.:>#-]+(?=[A-Z])|[\s.:;_-]+$/g, '').replace(/’/g, "'").replace(/^([A-Z]+)-(?=NO$)/, '$1 ');

const NO = '(?:NO|NUMBER|NUM|NBR|NR|#|ID)S?', DWG = '(?:DRAWING|DRAWINGS|DRG|DWG|DRWG|SHEET|PAGE|PLAN|DOCUMENT|DOC)';
const KINDS = [
  ['number', `${DWG}\\.? ?${NO}|NUMBER IN SET|${DWG} REF(?:ERENCE)?|SHEET|DWG|DRG`],
  ['projno', `(?:PROJECT|JOB|CONTRACT|COMMISSION|FILE|OUR|SITE ID (?:&|AND) JOB|PROJ)\\.? ?(?:${NO}|REF(?:ERENCE)?|CODE)|JOB REF|REFERENCE|CAD REF(?:ERENCE)?|FILE NAME|FILE PATH|REF ${NO}`],
  ['rev', `(?:CURRENT |LATEST |FINAL PLAN )?(?:REV|REVISION|REV'?N|ISSUE|AMENDMENT|AMDT|AMEND)\\.?(?: ?${NO})?|REVISION\\/ISSUE|ISSUE\\/REVISION`],
  ['desc', '(?:REVISION |ISSUE |AMENDMENT )?(?:DESCRIPTION|NOTE|NOTES|DETAILS|REMARKS)|DESCRIPTION OF (?:REVISION|ISSUE|AMENDMENT)|LAST REVISION TITLE|(?:REASON|PURPOSE)(?: FOR| OF)?(?: ISSUE| REVISION)?|COMMENTS?|ISSUED FOR|REVISION TITLE|REVISION DETAILS'],
  ['date', '(?:DATE|DATED|(?:ISSUE|REV|REVISION|AMDT|AMENDMENT|PROJECT|DRAWING|PLOT|PRINT|START|PLOTTED|SHEET|SHEET ISSUE|CURRENT|FINAL PLAN)\\.? DATE|DATE (?:STARTED|OF ISSUE|DD.MM.YY(?:YY)?|ISSUED|CREATED|PRINTED|PLOTTED|DRAWN)|START DATE)'],
  ['title', `${DWG}\\.? ?(?:TITLE|TILE|NAME|CONTENT|DESCRIPTION)S?|DRAWING|DRAWING NAME ?\\/ ?PROJECT|TITLE|CONTENTS|SHEET CONTENTS|SUBJECT`],
  ['scale', '(?:DRAWING |ORIGINAL |SHEET )?SCALES?(?:[ @(/]+(?:AT|ON|ISO|FULL|ORIGINAL|ORIG|SIZE|SHEET|PAPER|A[0-4])\\)?)*'],
  ['size', '(?:SHEET|PAPER|DRG|DWG|DRAWING|PAGE|ORIGINAL|ORIG|ORIGINAL SHEET|PLOT)\\.? ?SIZE|SIZE|ORIGINAL SIZE'],
  ['status', '(?:DRAWING |ISSUE |PROJECT |DOCUMENT |SHEET |REVISION |PRINT )?STATUS|(?:PROJECT |DESIGN )?(?:STAGE|PHASE)|ISSUE TYPE|ISSUE PURPOSE'],
  ['project', '(?:PROJECT|JOB|DEVELOPMENT)(?: (?:NAME|TITLE|DESCRIPTION|DETAILS))?'],
  ['address', '(?:SITE |PROJECT |JOB )?(?:ADDRESS|LOCATION)|SITE|AT'],
  ['by', "BY|MODELLED|DRAWN|DRN|DRAWN BY|DRAFTED|DRAFTSMAN|CHK|CHKD|CHK'D|CHECK|CHECKED|CHECKED BY|APPROVED|APPROVED BY|APPD|APP'D|APP|AUTH|AUTH'D|AUTHORISED|AUTHORISED BY|INITIALS?|INIT|INT|DES|DESIGN|DESIGNED|DESIGNED BY|DESIGNER|VERIFIED|VERIFIED BY|REVIEWED|REVIEWED BY|CO-ORDINATED|COORDINATED|ENGINEER|PROJECT MGR|PROJECT MANAGER|PROJECT LEADER|DP FULL NAME|REG NO|SIGNED|SIGNATURE|NAME"],
  ['other', "CLIENT|CLIENTS|CLIENT (?:DETAILS|NAME)|CONSENT NO|BODY CORPORATE REG NO|OWNER|ARCHITECTS?|CONSULTANTS?|CONTRACTOR|BUILDER|DEVELOPER|NORTH|NORTH POINT|TRUE NORTH|PROJECT NORTH|COPYRIGHT|NOTES?|GENERAL NOTES|LEGEND|KEY PLAN|DISCIPLINE|SERVICE|SERVICES|PRINTED|PLOTTED|DATUM|GRID|LEVEL DATUM|KEYPLAN|LOCATION PLAN|SUPERSEDES|PROJECT DETAILS|STRUCTURAL ENGINEER|CIVIL ENGINEER|COUNCIL|OWNER|LGA|LOT|DP|ZONE|BUILDING|REFERENCE DRAWINGS?|XREFS?|ASSOCIATED X-REFERENCE\\(S\\)"],
];
const WHOLE = KINDS.map(([kind, src]) => [kind, new RegExp(`^(?:${src})$`)]);
// "CONSULTANT ISSUE" and "DESIGN ISSUE" are what an issue is for, not two captions.
const PART = KINDS.filter(([kind]) => ['number', 'projno', 'rev', 'desc', 'date', 'scale', 'size', 'by'].includes(kind)).map(([kind, src]) => [kind, new RegExp(`^(?:${src.replace('|DES|DESIGN|', '|DES|')})(?=[ .:]|$)`)]);

/** What a piece of text is the caption of: 'number', 'rev', 'title'... or null for anything that is not a caption. */
export function captionOf(text) {
  const t = caps(text);
  if (!t || t.length > 44) return null;
  const hit = WHOLE.find(([, re]) => re.test(t));
  return hit ? hit[0] : null;
}
/** "DRAWING NO. REVISION ISSUE" written as one piece of text: the captions in it with where each starts, or null. */
function severalIn(text) {
  const t = clean(text).toUpperCase(), out = [];
  if (t.length > 90 || !/ /.test(t)) return null;
  for (let at = 0; at < t.length;) {
    const rest = t.slice(at), skip = /^[ .:|]+/.exec(rest);
    if (skip) { at += skip[0].length; continue; }
    let best = null;
    for (const [kind, re] of PART) { const m = re.exec(rest); if (m && (!best || m[0].length > best.n)) best = { kind, n: m[0].length }; }
    if (!best) return null;
    out.push({ kind: best.kind, from: at / t.length, to: (at + best.n) / t.length, t: rest.slice(0, best.n) });
    at += best.n;
  }
  return out.length > 1 ? out : null;
}

/**
 * Short text boxes on a page, as words. Many firms type a new revision over the block in a PDF editor and leave it as a mark-up.
 * `annots`: what pdf.js gives for a page, `m`: PDF space to the view.
 */
export function noteItems(annots, m) {
  const out = [], put = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  for (const a of annots || []) {
    const str = a && a.subtype === 'FreeText' && a.contentsObj && String(a.contentsObj.str || '').trim(), r = a && a.rect;
    if (!str || str.length > 60 || /[\r\n]/.test(str) || !Array.isArray(r) || !r.every(Number.isFinite)) continue;
    const [p, q] = [put(r[0], r[1]), put(r[2], r[3])], x = Math.min(p[0], q[0]), w = Math.abs(p[0] - q[0]), y = Math.max(p[1], q[1]), h = Math.abs(p[1] - q[1]);
    if (h > w * 1.2 && str.length > 2) continue;                                                          // turned: rare, and which way is not known
    const size = Math.min((a.defaultAppearanceData && a.defaultAppearanceData.fontSize) || h, h);
    out.push({ str, x: x + size * 0.2, y: y - (h - size) / 2 - size * 0.2, w: Math.max(1, Math.min(w - size * 0.4, str.length * size * 0.62)), size, ang: 0 });
  }
  return out;
}

/**
 * Puts right a font of which only a part of the letters has names. The others come as their place in it, 29 less than the letter: "\x14\x13\x14" is 101, "PRELI0INARY" PRELIMINARY
 * and ")LOOR" FLOOR. A control character shows such a font. A digit in it is a letter if the digits come as such codes; a sign is one if that is so with this
 * sign too, or if it stands in the middle of several words, "S&ALE" and "PROTE&T", or else only where it stands beside a letter and no word has it. Never one
 * that is there as itself.
 */
const CODED = /[\u0003-\u001f]/, DIGITS = /[\u0013-\u001c]/, IN_WORDS = /[-.,/:']/, JOINS = /[-./]/, NEVER_FIRST = /[,:')]/;
function named(items) {
  if (!items.some(it => it.font && CODED.test(it.str))) return items;
  const fonts = new Map();
  for (const it of items) if (it.font) fonts.set(it.font, `${fonts.get(it.font) || ''} ${it.str}`);
  const maps = new Map([...fonts].filter(([, all]) => CODED.test(all)).map(([font, all]) => {
    const map = new Map(), seen = new Set(all), by = (c, n) => String.fromCharCode(c.charCodeAt(0) + n);
    for (const c of seen) {
      const sure = CODED.test(c) || /[\d#]/.test(c) || seen.has(by(c, -29));
      if (CODED.test(c) || (DIGITS.test(all) && c > ' ' && c < 'A' && !seen.has(by(c, 29)))) map.set(c, { to: by(c, 29), sure });
    }
    const words = new Map(), letter = c => (c >= 'A' && c <= 'Z' ? c : map.has(c) && /[A-Z]/.test(map.get(c).to) ? map.get(c).to : '');
    for (let k = 1; k < all.length - 1; k++) { const m = map.get(all[k]), l = letter(all[k - 1]), r = letter(all[k + 1]); if (m && !m.sure && !JOINS.test(all[k]) && r && (l || (NEVER_FIRST.test(all[k]) && /[ \u0003]/.test(all[k - 1])))) words.set(all[k], (words.get(all[k]) || new Set()).add(l + r)); }
    for (const [c, m] of map) if (!m.sure) { if (words.has(c) && words.get(c).size > 2) m.sure = true; else if (IN_WORDS.test(c)) map.delete(c); }
    return [font, { map, letter }];
  }));
  return items.map(it => { const { map, letter } = maps.get(it.font) || {}; return map ? { ...it, str: [...it.str].map((c, k, l) => { const m = map.get(c); return m && (m.sure || letter(l[k - 1]) || letter(l[k + 1])) ? m.to : c; }).join('') } : it; });
}

const MOST = 12000;          // pieces of text looked at on one sheet
/**
 * The words of a page as cells in the direction the title block reads: { W, H, turn, cells: [{ t, x0, x1, y, s, cap, up }] }.
 * `items` and `shx`: [{ str, x, y, w, size, ang }] in view units, (x, y) the start of the baseline.
 */
export function cellsOf({ w, h, items = [], shx = [] }) {
  const ways = [[], [], [], []];
  // SHX text is known by its box only: which way a letter or two read cannot be told from that, so they go with the rest,
  // and what seems to stand on its head is a sheet turned by 180 degrees.
  const long = [0, 0, 0, 0], way = it => ((Math.round((it.ang || 0) / (Math.PI / 2)) % 4) + 4) % 4;
  for (const it of shx) if (String(it.str).trim().length > 2) long[way(it)]++;
  long[0] += long[2]; long[2] = 0;
  const most = long.indexOf(Math.max(...long));
  const put = (it, own) => {
    const quarter = (it.ang || 0) / (Math.PI / 2), t = clean(it.str || '');
    let q = way(it), { x, y, w: len, size } = it;
    if (!t || !Number.isFinite(x + y + len + size) || Math.abs(quarter - Math.round(quarter)) > 0.05) return;
    if (own) {
      const to = q === 2 ? 0 : t.length <= 2 ? most : q;
      if (to !== q) {
        const c = Math.cos(it.ang), n = Math.sin(it.ang), cx = x + c * len / 2 + n * size / 2, cy = y + n * len / 2 - c * size / 2, flat = q % 2 === 0;
        const bw = flat ? len : size, bh = flat ? size : len;                                             // the box as it lies on the page
        [len, size] = to % 2 ? [bh, bw] : [bw, bh];
        [x, y] = to === 0 ? [cx - bw / 2, cy + bh / 2] : to === 1 ? [cx - bw / 2, cy - bh / 2] : [cx + bw / 2, cy + bh / 2];
        q = to;
      }
    }
    const [u, v] = q === 0 ? [x, y] : q === 1 ? [y, w - x] : q === 2 ? [w - x, h - y] : [h - y, x];
    ways[q].push({ t, x0: u, x1: u + Math.max(0, len), y: v, s: Math.max(1, size), own });
  };
  named(items.slice(0, MOST)).forEach(it => put(it, false)); shx.slice(0, MOST).forEach(it => put(it, true));
  const lay = (list, turn) => {
    const [W, H] = turn % 2 ? [h, w] : [w, h];
    return { W, H, turn, cells: join(list.filter(c => c.x0 > -0.02 * W && c.x0 < 1.02 * W && c.y > -0.02 * H && c.y < 1.02 * H)) };
  };
  // The block may be turned against the sheet: it reads the way most captions do.
  const kinds = r => new Set(r.cells.map(c => c.cap).filter(k => k && k !== 'other' && k !== 'by')).size;
  const best = ways.map(covered).map(lay).reduce((a, b) => (kinds(b) > kinds(a) ? b : a));
  // On its side, SHX text is taken to read up the page. If it reads down, the captions find their values only the other way round.
  if (best.turn % 2 === 0 || !best.cells.length || best.cells.some(c => c.cap && !c.own)) return best;
  const back = lay(ways[best.turn].filter(c => c.own).map(c => ({ ...c, x0: best.W - c.x1, x1: best.W - c.x0, y: best.H - c.y + c.s })), (best.turn + 2) % 4);
  const told = r => valuesFound(r.cells.filter(c => c.cap), r.cells.filter(c => !c.cap), r.W);
  return told(back) > told(best) ? back : best;
}
/**
 * Marks what was written over (`hid`). A block changed in a PDF editor has a patch on the old text and the new text on top;
 * both are still in the file, the later one is what one sees.
 */
function covered(list) {
  const S = 60, grid = new Map(), out = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i], mid = (a.x0 + a.x1) / 2, top = a.y - 0.4 * a.s, near = [];
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) near.push(...(grid.get(`${Math.floor(mid / S) + dx},${Math.floor(top / S) + dy}`) || []));
    const over = near.some(b => b.t !== a.t && !a.own && !b.own && b.s < 2.4 * a.s && a.s < 2.4 * b.s && mid > b.x0 && mid < b.x1 && (b.x0 + b.x1) / 2 > a.x0 && (b.x0 + b.x1) / 2 < a.x1 && Math.abs(b.y - 0.4 * b.s - top) < 0.3 * Math.min(a.s, b.s) && !(captionOf(b.t) && !captionOf(a.t)));      // a caption that a long title ran into is no patch
    out.push(over ? { ...a, hid: true } : a);
    if (over) continue;
    const step = Math.max(1, Math.ceil((a.x1 - a.x0) / S));
    for (let k = 0; k <= Math.min(step, 12); k++) { const key = `${Math.floor((a.x0 + (a.x1 - a.x0) * k / step) / S)},${Math.floor(top / S)}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(a); }
  }
  return out.reverse();
}
/** Letters and words that touch become one cell. Cells of a table stay apart: their gap is wider than a space. */
function join(list) {
  list.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const rows = [], out = [];
  for (const c of list) { const r = rows[rows.length - 1]; if (r && c.y - r.y < 0.3 * Math.min(r.s, c.s)) r.list.push(c); else rows.push({ y: c.y, s: c.s, list: [c] }); }
  for (const r of rows) {
    r.list.sort((a, b) => a.x0 - b.x0);
    let last = null;
    for (const c of r.list) {
      const gap = last ? c.x0 - last.x1 : 0, S = last ? Math.min(last.s, c.s) : 0;
      if (last && c.t === last.t && Math.abs(c.x0 - last.x0) < 0.4 * S) continue;                       // printed twice to look bold
      if (last && !c.own && !last.own && !c.hid === !last.hid && gap < 0.31 * S && gap > -0.5 * S && Math.max(last.s, c.s) < 1.35 * S) { last.t += (gap > 0.14 * S ? ' ' : '') + c.t; last.x1 = Math.max(last.x1, c.x1); }
      else { last = { ...c }; out.push(last); }
    }
  }
  const done = [];
  for (const c of out) {
    c.cap = captionOf(c.t);
    const many = c.cap ? null : severalIn(c.t), split = !c.cap && !many && /^([^:]{2,26}):\s*(\S.*)$/.exec(c.t), head = split && captionOf(split[1]);
    const wide = c.x1 - c.x0;
    if (many) for (const p of many) done.push({ ...c, t: p.t, x0: c.x0 + wide * p.from, x1: c.x0 + wide * p.to, cap: p.kind });
    else if (head) {                                                                                      // "SCALE: 1:100"
      const at = c.x0 + wide * (split[1].length + 1) / c.t.length;
      done.push({ ...c, t: split[1], x1: at, cap: head }); done.push({ ...c, t: split[2], x0: at + 0.3 * c.s, cap: null });
    } else done.push(c);
  }
  return done;
}

// ---- small readers ------------------------------------------------------------
const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const full = y => (y < 100 ? 2000 + y : y);
const INROW = /^(\d{1,2})\s?[./\- ]\s?(\d{1,2})\s?[./\- ]\s?(\d{4}|\d{2})$/;
/**
 * A date as yyyymmdd (dd 0 when only the month is given), or null. Day first, as here; the other way only if it must be, or if
 * `monthFirst` says that the dates beside it are written so.
 */
export function dateOf(text, monthFirst = false) {
  const t = clean(text || '').toUpperCase().replace(/(\d)(?:ST|ND|RD|TH)\b/g, '$1');
  let m = INROW.exec(t);
  if (m) { let [d, mo, y] = [+m[1], +m[2], full(+m[3])]; if (d <= 12 && (mo > 12 || monthFirst)) [d, mo] = [mo, d]; return d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y > 1990 && y < 2060 ? y * 10000 + mo * 100 + d : null; }
  m = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(t);
  if (m) return +m[2] <= 12 && +m[3] <= 31 && +m[1] > 1990 ? +m[1] * 10000 + +m[2] * 100 + +m[3] : null;
  m = /^(?:(\d{1,2})[\s./-]*)?([A-Z]{3,9})\.?[\s./',-]*(\d{4}|\d{2})$/.exec(t);
  const mo = m ? MONTHS.indexOf(m[2].slice(0, 3)) + 1 : 0;
  return mo && (m[2].length === 3 || /^(JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPT|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)$/.test(m[2])) ? full(+m[3]) * 10000 + mo * 100 + (+m[1] || 0) : null;
}
/** Do these dates have the month first? Only if one of them can be read no other way, and none can only be read with the day first. */
const monthsFirst = list => { const l = list.map(t => INROW.exec(clean(t || ''))).filter(Boolean); return l.some(m => +m[2] > 12 && +m[1] <= 12) && !l.some(m => +m[1] > 12); };
const GAP = '(?:[X?_-]{1,2}|0{1,2}|DD|MM)', WAITS = new RegExp(`^(?:${GAP}|\\d{1,2})[./ -](?:${GAP}|\\d{1,2}|${MONTHS.join('|')})[./ -](?:[X?_-]{2,4}|YY(?:YY)?|0{2,4}|\\d{4}|\\d{2})$`);
/** A place for a date that nobody has filled in yet: "XX.XX.2026", "00/00/0000", "TBC". */
export const notYet = text => { const t = clean(text || '').toUpperCase(); return /^T\.?B\.?[ACD]\.?$/.test(t) || (WAITS.test(t) && /^(?:[X?_-]|DD|MM)|[./ -](?:[X?_-]|DD|MM)|^0?0[./ -]0?0[./ -]/.test(t) && !dateOf(t)); };
// Two letters are a revision only in the ways they are used for one: AA after Z, PA for the first preliminary. "OF" and "IS" are words.
// And "XX" is where one is to go.
const PAIR = /^[A-Z]{2}$/i, TWO = /^(?:([A-WYZ])\1|A[A-HJ-LO-RU-Z]|[PTC][A-F])$/i;
const REV = /^(?:(?:REV(?:ISION)?|ISSUE)[ .:-]*)?([A-Z]{1,2}|[A-Z]{0,2}\d{1,3}(?:\.\d{1,2})?[A-Z]?)$/i;
/** A revision as it stands: "P1", "C", "02"; "Issue F" gives "F". Null for anything longer. */
export const revOf = text => { const m = REV.exec(clean(text || '').replace(/^[[(<]|[\])>]$/g, '')); return m && !(PAIR.test(m[1]) && !TWO.test(m[1])) ? m[1] : null; };
const NONE = /^(?:N\/?A|NIL|NONE|-|–|--)$/i, DASH = /^[-–]{1,2}$/;
/** For comparing revisions: "02" and "2", "c" and "C" are the same, and so are all the ways to say that there is none yet. */
export const revKey = r => { const t = String(r || '').toUpperCase(); return NONE.test(t) ? '-' : t.replace(/^([A-Z]*)0+(?=\d)/, '$1'); };
export const sameRev = (a, b) => revKey(a) === revKey(b);
/** Is b the revision right after a? "B" and "C", "P1" and "P2". */
export function nextRev(a, b) {
  const p = r => /^([A-Z]*?)(\d+|[A-Z])$/.exec(String(r || '').toUpperCase()), x = p(a), y = p(b);
  if (!x || !y || x[1] !== y[1] || /\d/.test(x[2]) !== /\d/.test(y[2])) return false;
  return /\d/.test(x[2]) ? +y[2] === +x[2] + 1 : y[2].charCodeAt(0) === x[2].charCodeAt(0) + 1;
}

const NUM = /^(?=.*\d)[A-Z0-9]+(?:(?:[._/-]| ?- ?|\. ?| )[A-Z0-9]+){0,8}$/i;
/** Text that may be a sheet number where a caption says so: "ABC-ED-1-01", "101.0", "AR 2.08". */
function numberIn(text) {
  const t = clean(text).replace(/^A[0-4] (?=[A-Z]{1,4}[-. ]?\d)/i, '');          // "A3 AR02.01": the sheet size came along
  if (t.length > 34 || !NUM.test(t) || dateOf(t) || (t.match(/ /g) || []).length > 3 || /^\d+\s*(?:OF|\/)\s*\d+$/i.test(t)) return null;
  if ((t.match(/(?:^| )[A-Z]{4,}(?= |$)/gi) || []).length > 1) return null;                              // "LEVEL 1 POWER PLAN"
  if (t.split(/[^A-Z]+/i).some(p => p.length > 6) || /^(?:0\d|\+?61|1[38]00)[ \d]{7,}$/.test(t)) return null;
  return t.replace(/ ?- ?/g, '-').replace(/\. /g, '.');
}
const NTS = /(^|[^A-Z])N\.?\s?T\.?\s?S\.?(?![A-Z])|\bNOT\s+TO\s+SCALE\b/i, SHOWN = /^(?:AS\s+(?:SHOWN|NOTED|INDICATED|STATED)|INDICATED|SHOWN|NOTED|VARIES|VARIOUS|MULTIPLE)\b/i;
/** The scale in a cell: { text, ratios: [{ ratio, paper }], nts, shown } or null. */
export function scaleIn(text) {
  const t = clean(text), ratios = ratiosIn(t);
  if (ratios.length) return { text: t, ratios };
  if (NTS.test(t)) return { text: t, ratios, nts: true };
  return SHOWN.test(t.replace(/^SCALE\s*/i, '')) ? { text: t, ratios, shown: true } : null;
}
/** Every size a text names: "1:100 @ A1, 1:200 @ A3" is made for two. */
const papersIn = text => [...clean(text || '').matchAll(/(^|[^A-Z0-9])(?:ISO\s?)?A\s?([0-4])(?![0-9A-Z])/gi)].map(m => `A${m[2]}`);
export const paperIn = text => { const m = /(?:^|[^A-Z0-9])(?:ISO\s?)?A\s?([0-4])(?![0-9A-Z])/i.exec(clean(text || '')); return m ? `A${m[1]}` : null; };

const STATUS = [
  ['Not for construction', /\bNOT\s+(?:FOR|TO\s+BE\s+USED\s+FOR)\s+CONSTRUCTION\b/], ['As built', /\bAS[ -]?(?:BUILT|INSTALLED|CONSTRUCTED)\b|\bWORK[- ]AS[- ]EXECUTED\b/],
  ['For construction', /\bFOR\s+CONSTRUCTION\b(?!\s+CERT)|\bCONSTRUCTION\s+ISSUE\b|^CONSTRUCTION$/], ['For tender', /\b(?:FOR\s+)?TENDER(?:\s+ISSUE)?\b/],
  ['Building approval', /\b(?:FOR\s+)?BUILDING\s+APPROVAL\b/], ['Construction certificate', /\bCONSTRUCTION\s+CERTIFICATE\b|\bFOR\s+CC\b|\bC\.?C\.?\s+ISSUE\b/], ['Complying development', /\bCOMPLYING\s+DEVELOPMENT\b|\bFOR\s+C\.?D\.?C\b|\bC\.?D\.?C\.?\s+ISSUE\b/],
  ['Development application', /\bDEVELOPMENT\s+APPLICATION\b|\bFOR\s+DA\b/], ['For approval', /\bFOR\s+(?:DESIGN\s+)?(?:APPROVAL|ACCEPTANCE)\b/],
  ['For review', /\bFOR\s+(?:REVIEW|COMMENT|CO-?ORDINATION)\b/], ['For information', /\b(?:FOR\s+)?INFORMATION(?:\s+ONLY)?$/], ['For pricing', /\bFOR\s+(?:PRICING|QUOTATION|COSTING)\b/],
  ['Preliminary', /\bPRELIM(?:INARY)?\b/], ['Concept', /\bCONCEPT(?:\s+DESIGN)?$/], ['Draft', /^DRAFT(?:\s+(?:ISSUE|ONLY))?$/],
];
/** What an issue is for, in one of a few plain phrases, or null: "ISSUED FOR CONSTRUCTION" → "For construction". */
export function statusIn(text) {
  const t = clean(text || '').toUpperCase();
  if (t.length > 60) return null;
  const hit = STATUS.find(([, re]) => re.test(t));
  return hit ? hit[0] : null;
}

// ---- which caption a value belongs to -------------------------------------------
/** The caption that heads this cell: { cap, kind, d } with d in caption heights, or null. `under`: in this block they stand under their values. */
function headOf(v, capsList, W, under = false) {
  let best = null;
  for (const c of capsList) {
    const s = Math.max(c.s, 0.6 * v.s), dy = under ? c.y - v.y : v.y - c.y, covers = v.x0 < c.x0 && v.x1 > c.x1 && v.s > 1.3 * c.s;
    let d = Infinity;
    if (Math.abs(dy) < 0.75 * Math.max(c.s, v.s) && v.y > c.y - 0.75 * c.s && v.x0 > c.x1 - 0.6 * c.s) {                          // to the right on the line, and not the line above it
      const gap = Math.max(0, v.x0 - c.x1) / c.s;
      if (gap < 26 && !c.next?.some(n => n.x0 < v.x0 - 0.1 * c.s)) d = 0.4 + gap * 0.14 + Math.abs(dy) / s * 0.8;
    }
    const top = under ? c.y - 0.75 * c.s - v.y : v.y - 0.75 * v.s - c.y;                                 // the clear height between the two
    if (top > (covers ? -0.9 : -0.45) * s && dy > 0.5 * c.s && dy < 9 * c.s + 1.2 * v.s) {
      const right = c.edge ?? c.x0 + 0.24 * W, mid = (v.x0 + v.x1) / 2, flush = Math.abs(v.x1 - c.x1) < 1.5 * c.s || (top < 1.2 * s && v.x1 > c.x0 + c.s && v.x0 < c.x1);   // ends where the caption ends, or lies right under it
      if (flush || (v.x0 > c.x0 - 1.6 * c.s - (v.x1 - v.x0) * 0.5 && v.x0 < right && mid > c.x0 - 2.5 * c.s)) {
        const side = Math.min(Math.abs(v.x0 - c.x0), Math.abs(mid - (c.x0 + c.x1) / 2), Math.abs(v.x1 - c.x1)) / c.s;
        d = Math.min(d, 0.5 + Math.max(0, top) / s * 0.55 + side * 0.12);
      }
    }
    if (d < (best ? best.d : 9)) best = { cap: c, kind: c.cap, d };
  }
  return best;
}

// What a value has to look like to be one. A name or a title can be anything, so those captions do not say where their value is.
const LOOKS = { number: t => !!numberIn(t), rev: t => !!revOf(t) || NONE.test(t), date: t => !!dateOf(t) || notYet(t), scale: t => !!scaleIn(t), size: t => t.length < 9 && !!paperIn(t), status: t => !!statusIn(t) };
/** How many kinds of captions have what they ask for beside or below them, or above them if they stand `under` their values. */
const valuesFound = (heads, vals, W, under = false) => new Set(heads.filter(h => LOOKS[h.cap] && vals.some(v => LOOKS[h.cap](v.t) && (headOf(v, [h], W, under) || { d: 9 }).d < 4)).map(h => h.cap)).size;
/** Do the captions of this block stand under their values? They do if more of them have what they ask for above them than below or beside. */
function standsUnder(heads, vals, W) {
  const above = valuesFound(heads, vals, W, true);
  return above >= 2 && above > valuesFound(heads, vals, W);
}

/** Gets a page ready: captions that stand in a title block, and every other cell with the caption that heads it. */
export function digest(page) {
  const { W, H, turn } = page, cells = page.cells.filter(c => !c.hid), lists = listsIn(page.cells), overList = new Set(lists.flatMap(l => l.heads));
  let all = cells.filter(c => c.cap && !overList.has(c));                                                 // DRAWING No., TITLE and REV over a list of drawings are its own
  // Captions stand together. "DRAWING No." in a list of other people's drawings has fewer kinds round it.
  for (const c of all) {
    const near = all.filter(o => (Math.abs(o.x0 - c.x0) < 0.2 * W && Math.abs(o.y - c.y) < 0.16 * H) || (Math.abs(o.y - c.y) < 0.6 * c.s && Math.abs(o.x0 - c.x0) < 0.4 * W));
    c.crowd = new Set(near.map(o => o.cap)).size;
    const row = all.filter(o => o !== c && Math.abs(o.y - c.y) < 0.6 * c.s && o.x0 > c.x1 - 0.2 * c.s).sort((a, b) => a.x0 - b.x0);
    c.next = row; c.edge = row.length ? row[0].x0 - 0.1 * c.s : undefined;
  }
  const usual = (c, wide = 0.2) => { const near = all.filter(o => o !== c && Math.abs(o.x0 - c.x0) < wide * W && Math.abs(o.y - c.y) < 0.16 * H).map(o => o.s).sort((a, b) => a - b); return near.length > 2 ? near[near.length >> 1] : 0; };
  // "LEGEND" and "NOTES" can be the title itself: then they are larger than the captions round them or stand right under one.
  for (const c of all) {
    const u = usual(c);
    if (u && c.s > 1.5 * u && ['other', 'title', 'address', 'project', 'by', 'desc'].includes(c.cap)) c.cap = null;
    else if (u && c.s > 2.5 * u) { c.cap = null; c.logo = true; }                        // the name of a firm that is also a caption
    else if (['other', 'desc'].includes(c.cap) && all.some(o => o.cap === 'title' && Math.abs(o.x0 - c.x0) < 1.5 * o.s && c.y - o.y > 0.6 * o.s && c.y - o.y < 2.6 * Math.max(o.s, c.s))) c.cap = null;
  }
  // "COVER" over "SHEET", "GENERAL" over "NOTES": the second line of a title, which is larger than its caption. "BUILDING" as the last line of the project, larger than those round it.
  for (const c of all) {
    if (!c.cap || !(['desc', 'other', 'address'].includes(c.cap) || /^(?:SHEET|DRAWING|CONTENTS)$/.test(caps(c.t)))) continue;
    const over = cells.find(v => !v.cap && Math.abs(v.s - c.s) < 0.08 * c.s && c.y - v.y > 0.9 * c.s && c.y - v.y < 1.8 * c.s && (Math.abs(v.x0 - c.x0) < 0.6 * c.s || Math.abs(v.x0 + v.x1 - c.x0 - c.x1) < 1.2 * c.s));
    if (over && usual(c, 1) && c.s > 1.25 * usual(c, 1)) c.cap = null;
    else if (over && all.some(o => o.cap === 'title' && o !== c && c.s > 1.15 * o.s && over.x0 > o.x0 - 1.5 * o.s && over.x0 - o.x0 < 0.12 * W && over.y - o.y > 0.6 * o.s && over.y - o.y < 2.6 * c.s)) c.cap = null;
  }
  // "DRAWING  GENERAL NOTES", "Drawing Title: DETAILS": beside the caption of the title, with no other title there and nothing under it that it could be the caption of.
  for (const o of all.filter(o => o.cap === 'title')) {
    const line = cells.filter(c => c !== o && Math.abs(c.y - o.y) < 0.75 * Math.max(o.s, c.s) && c.x0 > o.x1 - 0.6 * o.s && c.x0 - o.x1 < 26 * o.s).sort((a, b) => a.x0 - b.x0)[0], text = (c, of, wide) => !c.cap && wordy(c.t) && c.y - of.y > 0.6 * of.s && c.y - of.y < 3 * Math.max(of.s, c.s) && c.x1 > of.x0 && c.x0 < of.x0 + wide * of.s;
    if (line && ['desc', 'other'].includes(line.cap) && line.s > 0.9 * o.s && !cells.some(c => text(c, o, 12) || text(c, line, 6))) line.cap = null;
    // The same in the middle of a high field: "DRAWING NAME" and far under it DETAILS, larger, before anything else comes.
    const below = line ? null : cells.filter(c => c !== o && c.y - o.y > 0.6 * o.s && c.y - o.y < 9 * o.s && c.x1 > o.x0 && c.x0 < Math.max(o.x1, o.x0 + 14 * o.s)).sort((a, b) => a.y - b.y)[0];
    if (below && ['desc', 'other'].includes(below.cap) && below.s > 1.15 * o.s && !cells.some(c => text(c, below, 6))) below.cap = null;
  }
  // With a "PROJECT NAME" beside it, "PROJECT TITLE" is that of the drawing.
  const named = all.filter(c => /^(?:PROJECT|JOB) NAME$/.test(caps(c.t)));
  if (named.length) for (const c of all) {
    const near = o => o !== c && Math.abs(o.x0 - c.x0) < 0.2 * W && Math.abs(o.y - c.y) < 0.16 * H;
    if (/^(?:PROJECT|JOB) TITLE$/.test(caps(c.t)) && named.some(near) && !all.some(o => o.cap === 'title' && near(o))) c.cap = 'title';
  }
  all = all.filter(c => c.cap);
  // The design record that New South Wales wants on drawings of apartment buildings: a second block with a number, a title and a
  // table of its own. It is read only where the real block gives nothing, as it is often left behind.
  const marks = all.filter(c => /^(?:DP FULL NAME|REG(?:ISTRATION)? NO)$/.test(caps(c.t)));
  if (marks.length) for (const c of all) c.record = marks.some(o => Math.abs(o.x0 - c.x0) < 0.2 * W && Math.abs(o.y - c.y) < 0.1 * H);
  const ofList = new Set([...overList, ...lists.filter(l => l.heads.length).flatMap(l => l.rows.flatMap(r => r.cells))]);          // its REV and DATE are no revision table either
  const tables = tablesIn({ W, H, cells: cells.filter(c => !ofList.has(c)) }, all), inTable = new Set(tables.flatMap(t => t.used));
  const heads = all.filter(c => !inTable.has(c) && c.crowd >= 3);
  const inList = new Set(lists.flatMap(l => l.rows.flatMap(r => r.cells)));                               // a date in the list is not that of the sheet it stands on
  for (const c of overList) c.crowd = 0;
  const vals = cells.filter(c => !c.cap && !c.logo && !inTable.has(c) && !inList.has(c));
  const under = standsUnder(heads, vals, W);
  for (const v of vals) v.head = heads.length ? headOf(v, heads, W, under) : null;
  // Under their values, a title of one line begins as high as one of three does: too far from its caption, but in line with it, larger, and with nothing between the two.
  if (under) for (const cap of heads.filter(c => c.cap === 'title' && !vals.some(v => v.head && v.head.cap === c))) {
    const [v] = vals.filter(v => v.y < cap.y && cap.y - v.y < 18 * cap.s && Math.abs(v.x0 - cap.x0) < 0.6 * cap.s).sort((a, b) => b.y - a.y);
    if (v && !v.head && v.s > 1.5 * cap.s && wordy(v.t)) v.head = { cap, kind: 'title', d: 4 };
  }
  const letters = l => l.reduce((n, c) => n + c.t.length, 0), running = cells.filter(c => !c.cap && c.t.length >= 40 && c.t.split(' ').length > 5 && (c.t.match(/\p{Ll}/gu) || []).length > 0.5 * c.t.length);
  return { W, H, turn, cells, vals, heads, tables, lists, text: running.length > 3 && letters(running) > 0.35 * letters(cells) };      // `text`: a page of sentences
}

// ---- revision tables --------------------------------------------------------------
const spanGap = (a, b) => Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
/** Every revision table on the page: [{ rows: [{ rev, desc, date, by, at }], used: cells, up }], rows from the heads outwards. */
function tablesIn({ W, H, cells }, all) {
  const isMark = c => /^(?:MARK|MK)$/.test(caps(c.t)), isNo = c => /^(?:NO|#|N)$/.test(caps(c.t)) || isMark(c), lines = [], out = [];
  for (const c of cells) {
    if (!c.cap && !isNo(c)) continue;
    const ln = lines.find(l => Math.abs(l.y - c.y) < 0.55 * Math.min(l.s, c.s));
    if (ln) ln.list.push(c); else lines.push({ y: c.y, s: c.s, list: [c] });
  }
  for (const ln of lines) {
    ln.list.sort((a, b) => a.x0 - b.x0);
    // "REV DATE" over a table is two heads, not the date of a revision.
    ln.list = ln.list.flatMap((c, i, l) => {
      const m = c.cap === 'date' && /^(REV|REVISION|ISSUE|AMDT|NO)\.? DATE$/.exec(caps(c.t)), w = c.x1 - c.x0, next = l[i + 1], prev = l[i - 1];
      if (!m || !next || !(next.cap === 'desc' || /^(?:REVISION|AMENDMENT|ISSUE)$/.test(caps(next.t))) || (prev && prev.cap === 'rev' && c.x0 - prev.x1 < 0.13 * W)) return [c];
      return [{ ...c, t: m[1], cap: 'rev', x1: c.x0 + w * 0.42, of: c }, { ...c, t: 'DATE', x0: c.x0 + w * 0.5, of: c }];
    });
    let T = null; const sets = [];
    const start = () => { T = { list: [] }; sets.push(T); };
    ln.list.forEach((c, i) => {
      let k = c.cap || 'rev';
      const long = /^(?:REVISION|AMENDMENT|ISSUE|TITLE|REVISIONS|AMENDMENTS)$/.test(caps(c.t)), far = T && T.list.length && c.x0 - T.list[T.list.length - 1].x1 > 0.13 * W;
      if (!T || far || (T.block && k === 'rev' && c.x0 - T.list[T.list.length - 1].x1 > 0.05 * W)) start();
      if (k === 'title' && T.rev && !T.desc && /TITLE|DESCRIPTION/.test(caps(c.t)) && !/^(?:SHEET|DRAWING|DWG|DRG) TITLE/.test(caps(c.t))) k = 'desc';          // "ISSUE", "SHEET TITLE" are two fields of the block
      const block = ['number', 'projno', 'scale', 'size', 'project', 'address', 'title', 'status'].includes(k) && !(k === 'status' && T.rev);
      if (block && T.rev && (T.date || T.desc)) start();                                                 // the table ends, the block goes on beside it
      if (k === 'rev' && T.rev) {
        const later = ln.list.slice(i + 1), date = later.findIndex(o => o.cap === 'date'), rev = later.findIndex(o => o.cap === 'rev');
        if (!T.desc && long && caps(c.t) !== caps(T.rev.t) && !(T.date && date >= 0 && (rev < 0 || date < rev))) k = 'desc'; else start();
      } else if ((k === 'date' && T.date) || (k === 'desc' && T.desc)) start();
      if (['rev', 'date', 'desc'].includes(k)) T[k] = c;
      T.list.push(c);
      if (block) T.block = true;
    });
    for (const t of sets) {
      if (!t.rev || !(t.date || t.desc) || t.block || (isMark(t.rev) && !t.date)) continue;               // MARK and DESCRIPTION alone: a schedule of doors
      const got = rowsOf(t, ln, cells, W, H);
      if (isNo(t.rev) && !t.date && got.rows.length && !got.rows.some(r => r.date || r.wait)) continue;    // "No" and "DESCRIPTION" without a single date: symbols, or doors
      if (got.rows.length || t.list.length > 2) out.push(got);                                           // two heads and nothing under them are captions: "No. REVISION"
    }
  }
  return out;
}
function rowsOf(t, ln, cells, W, H) {
  const s = ln.s, at = t.list.indexOf(t.rev), before = t.list[at - 1], after = t.list[at + 1];
  const L = before ? before.x1 : t.rev.x0 - 2.5 * s, R = after ? after.x0 : t.rev.x1 + 4 * s;
  const left = t.list[0].x0 - 3 * s, right = Math.max(t.list[t.list.length - 1].x1 + 2 * s, t.date ? t.date.x1 + 6 * s : 0, t.desc ? t.desc.x1 + 12 * s : 0);
  const side = way => {
    const near = cells.filter(c => { const d = (c.y - ln.y) * way; return d > 0.5 * s && d < 0.34 * H && c.x0 > left && c.x0 < right; });
    // The table ends at the next caption under or over its revision column.
    const stop = Math.min(...near.filter(c => c.cap && spanGap(c, { x0: L, x1: R }) === 0 && !/^[A-Z]$/.test(caps(c.t))).map(c => (c.y - ln.y) * way), Infinity);
    const rows = [], used = [];
    for (const c of near) {
      const d = (c.y - ln.y) * way, mid = (c.x0 + c.x1) / 2;
      if (d >= stop - 0.2 * s || c.s > 3 * s) continue;
      const whole = /^(\S{1,4})\s+(\S.*)$/.exec(c.t), alone = revOf(c.t.replace(/^(\d) (\d)$/, '$1$2')) || (DASH.test(c.t) ? '-' : null);           // "1 3" is 13 with room between; "-" is the first issue, if it is dated
      const rev = alone && mid > L - 0.5 * s && mid < R + 0.5 * s && !/^(?:REV|ISSUE)/i.test(c.t) ? alone
        : whole && revOf(whole[1]) && c.x0 > L - 0.5 * s && c.x0 < R && (c.x1 > R + 2 * s) && !/^\d+$/.test(whole[2]) ? whole[1] : null;
      if (rev) rows.push({ rev, y: c.y, d, cell: c, more: alone ? '' : whole[2], s: c.s });
    }
    rows.sort((a, b) => a.d - b.d);
    const clean1 = rows.filter((r, i) => !rows.some((o, j) => j < i && Math.abs(o.y - r.y) < 0.4 * s));   // two in the column on one line: the first
    for (const r of clean1) {
      const line = near.filter(c => c !== r.cell && Math.abs(c.y - r.y) < 0.55 * Math.max(r.s, c.s, s * 0.8) && c.s < (c.own ? 4 : 2) * r.s && !c.cap).sort((a, b) => a.x0 - b.x0);
      used.push(r.cell, ...line);
      const aim = t.date ? (t.date.x0 + t.date.x1) / 2 : 0, off = c => Math.abs((c.x0 + c.x1) / 2 - aim), waits = c => notYet(c.t) && !!t.date && off(c) < 6 * s;
      const dates = line.filter(c => dateOf(c.t)), date = dates.sort((a, b) => off(a) - off(b))[0], wait = date ? null : line.filter(waits).sort((a, b) => off(a) - off(b))[0];
      let more = r.more, inDate = null, inWait = null;
      const tail = /^(.*?)\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})(?:\s+[A-Z/ ]{1,10})?$/.exec(more), open = /^(.*?)\s*(\S{1,2}[./-]\S{1,2}[./-]\S{2,4})$/.exec(more);
      if (!date && tail) { more = tail[1]; inDate = tail[2]; } else if (!date && open && notYet(open[2])) { more = open[1]; inWait = open[2]; }
      const words = line.filter(c => c !== date && c !== wait && !dateOf(c.t) && /[A-Z]{3}|\d%/i.test(c.t));
      // "30.08.2026 TENDER ISSUE" in one piece.
      const front = date || wait || inDate || inWait ? null : words.map(c => ({ c, m: /^(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})\s+(\S.*)$/.exec(c.t) })).find(o => o.m && dateOf(o.m[1]));
      if (front) inDate = front.m[1];
      r.date = date ? date.t : inDate; r.wait = r.date ? '' : wait ? wait.t : inWait || ''; r.desc = [more, ...words.map(c => (front && c === front.c ? front.m[2] : c.t))].filter(Boolean).join(' ').slice(0, 120);
      r.by = line.filter(c => c !== date && c !== wait && !words.includes(c) && /^[A-Z./ ]{1,8}$/i.test(c.t)).map(c => c.t).join(' ');
    }
    // With dates in the column a row without one is not a row. One that waits for its date is: left out, the table would end one revision early.
    // Under a head for dates a text like "45 EXAMPLE ROAD" is no revision 45: there it takes a date to be one, or a cell of its own.
    const dated = clean1.some(r => r.date || r.wait), kept = clean1.filter(r => (dated ? r.date || r.wait : r.desc && r.rev !== '-' && !(t.date && (r.more || PAIR.test(r.rev)))));
    // Rows of one table hang together; the first may be far from the heads, the others follow at a steady step.
    const step = Math.min(...kept.slice(1).map((r, i) => r.d - kept[i].d), Infinity), end = kept.findIndex((r, i) => i && r.d - kept[i - 1].d > Math.max(3.2 * step, 5 * s));
    return { rows: end > 0 ? kept.slice(0, end) : kept, used, way };
  };
  const down = side(1), up = side(-1), good = r => { const n = r.rows.filter(x => x.date || x.wait).length; return (n ? 1000 : 0) + n * 2 + r.rows.length; };      // a cable schedule on the other side has more rows, and no dates
  const best = good(up) > good(down) ? up : down;
  return { list: t.list, rows: best.rows.map(({ rev, desc, date, wait, by, y, cell }) => ({ rev, desc, date: date || null, wait, by, y, x: cell.x0 })), used: [...t.list.map(c => c.of || c), ...best.used], up: best.way < 0, y: ln.y, x: t.rev.x0 };
}
const rank = r => String(r || '').toUpperCase().replace(/\d+/, d => d.padStart(4, '0'));
/** 1 if the rows follow each other name by name, "-", "A", "B", -1 if they do so the other way, 0 if the names do not say. */
export function runOf(rows) {
  const then = (a, b) => nextRev(a.rev, b.rev) || (revKey(a.rev) === '-' && /^(?:A|[A-Z]?0*[01])$/i.test(b.rev)), all = way => rows.every((r, i) => !i || (way > 0 ? then(rows[i - 1], r) : then(r, rows[i - 1])));
  return rows.length < 2 ? 0 : all(1) ? 1 : all(-1) ? -1 : 0;
}
/**
 * The row that counts: the last by name where the names follow each other, else the latest by date. One that waits for its date at that end is later
 * than all. `said`: the revision in the title block. Where neither names nor dates tell which end of the table is the last, the one it is at is. It is
 * also the last where it stands at the end the other rows run to: then its date is typed wrong, and the block is right.
 */
export function lastRow(rows, said = null) {
  if (!rows.length) return null;
  const all = rows.map(r => r.day ?? dateOf(r.date));
  if (rows.some(r => r.wait)) {
    const known = all.filter(Boolean), newestFirst = known.length > 1 && known[0] !== known[known.length - 1] ? known[0] > known[known.length - 1] : rank(rows[0].rev) > rank(rows[rows.length - 1].rev), end = rows[newestFirst ? 0 : rows.length - 1];
    if (end.wait || !known.length) return end;
    rows = rows.filter((r, i) => all[i] || !r.wait);                                                     // an old one that nobody ever filled in
  }
  const days = rows.map(r => r.day ?? dateOf(r.date)), end = rows.length - 1, run = runOf(rows);
  if (run) return rows[run > 0 ? end : 0];                                                               // a date typed wrong does not make B the last after C
  const newest = said && days.every(Boolean) && end > 1 ? [end, 0].find(e => sameRev(rows[e].rev, said) && (e ? days[0] < days[e - 1] : days[end] < days[1])) : undefined;
  if (newest !== undefined) return rows[newest];
  // Two issues on one day: the later one is at the end where the new ones are.
  if (days.every(Boolean)) { const top = Math.max(...days); return rows[days[0] > days[end] ? days.indexOf(top) : days.lastIndexOf(top)]; }
  return rows[said && sameRev(rows[0].rev, said) ? 0 : end];
}

// ---- lists of drawings ------------------------------------------------------------
const LISTED = /\b(?:DRAWING|SHEET|DWG|DRG|DOCUMENT)S?\s+(?:LIST|INDEX|SCHEDULE|REGISTER|TRANSMITTAL)\b|\bLIST\s+OF\s+(?:DRAWINGS|SHEETS)\b|\bDRAWINGS?\s+(?:NO|NUMBER)\b/i;
/**
 * Columns of numbers with words beside them: [{ named: "DRAWING LIST" stands over it, heads: the captions of its columns, rows: [{ number, title, rev, date, cells }] }].
 * A legend or a door schedule looks the same; whether it is a list of the drawings shows only against the set (setcheck.js).
 */
function listsIn(cells) {
  const cols = [], out = [];
  for (const c of cells) {
    if (c.cap || c.t.length > 30 || !/^(?:[A-Z]{1,6}[-._ ]?)?[A-Z0-9]*\d[A-Z0-9.\-_/ ]*$/i.test(c.t)) continue;
    const t = numberIn(c.t);
    if (!t || (/^\d+$/.test(t) && t.length < 2)) continue;
    const col = cols.find(o => Math.abs(o.x - c.x0) < 0.35 * c.s && Math.abs(o.s - c.s) < 0.15 * c.s);
    if (col) col.list.push({ c, t }); else cols.push({ x: c.x0, s: c.s, list: [{ c, t }] });
  }
  for (const col of cols) {
    if (col.list.length < 4) continue;
    col.list.sort((a, b) => a.c.y - b.c.y);
    let run = [col.list[0]];
    const runs = [run];
    for (const r of col.list.slice(1)) { if (r.c.y - run[run.length - 1].c.y > 5 * col.s) runs.push(run = []); run.push(r); }
    for (const r of runs) {
      if (r.length < 4) continue;
      const bottom = r[r.length - 1].c.y, top = r[0].c.y, beside = cells.filter(c => c.x0 > col.x && c.y > top - col.s && c.y < bottom + col.s && c.x0 - col.x < 90 * col.s);
      const heads = cells.filter(c => c.y < top - 0.5 * col.s && c.y > top - 9 * col.s && c.x0 > col.x - 12 * col.s && c.x0 < col.x + 90 * col.s);
      // A list in several columns has the heads over each: those to the left of the numbers, or beyond the next numbers, are of another one.
      const next = Math.min(...heads.filter(c => c.cap === 'number' && c.x0 > col.x + 5 * col.s).map(c => c.x0), Infinity);
      const revHead = heads.filter(c => c.x0 > col.x && c.x0 < next).filter(c => c.cap === 'rev' || /^(?:CURRENT|LATEST) REV/.test(caps(c.t)) || /^REV/.test(caps(c.t))).sort((a, b) => a.x0 - b.x0)[0];
      const rows = r.map(({ c, t }) => {
        const line = beside.filter(o => o !== c && Math.abs(o.y - c.y) < 0.5 * col.s).sort((a, b) => a.x0 - b.x0), words = line.find(o => /\p{L}{3}/u.test(o.t) && !dateOf(o.t) && o.x0 - c.x1 < 40 * col.s);
        const rev = revHead && line.filter(o => revOf(o.t) && o.x1 > revHead.x0 - 2.5 * col.s && o.x0 < revHead.x1 + 2.5 * col.s)[0], date = line.find(o => dateOf(o.t));
        return { number: t, title: words ? words.t : null, rev: rev ? revOf(rev.t) : null, date: date ? date.t : null, cells: [c, words, rev, date].filter(Boolean) };
      });
      // The revision table of a title block may stand beside a list: a date on a few of its lines is from there.
      if (rows.filter(x => x.date).length < 0.5 * rows.length) for (const x of rows) if (x.date) { x.cells = x.cells.filter(o => o.t !== x.date); x.date = null; }
      const once = rows.filter((x, i) => rows.findIndex(o => keyOf(o.number) === keyOf(x.number)) === i);
      if (rows.filter(x => x.title).length < 0.7 * rows.length || once.length < 0.8 * rows.length) continue;
      const over = heads.filter(c => c.cap === 'number' && Math.abs(c.x0 - col.x) < 5 * col.s).sort((a, b) => b.y - a.y)[0];
      out.push({ named: heads.some(c => LISTED.test(c.t) || c.cap === 'number'), heads: over ? heads.filter(c => c.cap && Math.abs(c.y - over.y) < 0.6 * over.s) : [], rows: once });
    }
  }
  return out;
}

// ---- the sheets of a set, together ---------------------------------------------
/**
 * What stands in one place on nearly all of these sheets. A plan used as background brings its own title block, and that is somewhere else on every sheet:
 * without this its title would be read as that of the drawing. `keys`: a Set of words with their places for each page.
 */
function usualIn(keys) {
  const n = new Map(), out = new Set();
  if (keys.length > 3) { for (const k of keys) for (const x of k) n.set(x, (n.get(x) || 0) + 1); for (const [x, m] of n) if (m >= 0.8 * keys.length) out.add(x); }
  return out;
}
/** Sheets with the same title block design: arrays of page indexes. Found by the words that repeat in the same place. */
function designs(pages) {
  const keys = pages.map(p => { const set = new Set(), size = `${Math.round(p.W / 20)}x${Math.round(p.H / 20)}`; for (const c of p.cells) if (c.cap && c.crowd >= 3) set.add(`${caps(c.t)}@${Math.round(c.x0 / p.W * 60)},${Math.round(c.y / p.H * 60)}/${size}`); return set; });
  const groups = [], sizes = new Map();
  keys.forEach((k, i) => { const s = `${Math.round(pages[i].W / 20)}x${Math.round(pages[i].H / 20)}`; if (!sizes.has(s)) sizes.set(s, []); sizes.get(s).push(i); });
  for (const l of sizes.values()) { const usual = usualIn(l.map(i => keys[i])); if (usual.size > 4) for (const i of l) { const own = new Set([...keys[i]].filter(x => usual.has(x))); if (own.size > 4) keys[i] = own; } }
  keys.forEach((k, i) => {
    let best = null, by = 0.55;
    for (const g of groups) { let n = 0; for (const x of k) if (g.keys.has(x)) n++; const same = k.size && g.keys.size ? n / Math.min(k.size, g.keys.size) : k.size === g.keys.size && g.size === `${Math.round(pages[i].W / 20)}x${Math.round(pages[i].H / 20)}` ? 1 : 0; if (same > by) { by = same; best = g; } }
    if (best) best.list.push(i); else groups.push({ keys: k, list: [i], size: `${Math.round(pages[i].W / 20)}x${Math.round(pages[i].H / 20)}` });
  });
  return groups.map(g => g.list);
}
const TOL = 0.006;
const alignedWith = (c, b, p) => Math.abs(c.y / p.H - b.y) < TOL * 1.4 && (Math.abs(c.x0 / p.W - b.x0) < TOL || Math.abs((c.x0 + c.x1) / 2 / p.W - b.xm) < TOL || Math.abs(c.x1 / p.W - b.x1) < TOL);
/** Puts candidates of many sheets that stand in one place together: [{ y, x0, xm, x1, on: Map(page → candidate) }]. */
function spots(lists, pages) {
  const out = [];
  lists.forEach((list, i) => {
    const p = pages[i];
    for (const c of list) {
      let b = out.find(o => alignedWith(c.cell, o, p));
      if (!b) { b = { y: c.cell.y / p.H, x0: c.cell.x0 / p.W, x1: c.cell.x1 / p.W, xm: (c.cell.x0 + c.cell.x1) / 2 / p.W, on: new Map() }; out.push(b); }
      const had = b.on.get(i);
      if (!had || c.score > had.score) b.on.set(i, c);
    }
  });
  return out;
}
const keyOf = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** One field over a design's sheets: the spot that fits best, and what each sheet has there. */
function pick(lists, pages, judge) {
  const all = spots(lists, pages).map(b => ({ ...b, score: judge([...b.on.values()], b) })).filter(b => b.score > 0).sort((a, b) => b.score - a.score);
  // Some blocks say it twice, in the block and in a record table. Where one is left empty the other will do.
  const [top, ...rest] = all, same = c => JSON.stringify(c.t), twins = top ? rest.filter(b => { const both = [...b.on.keys()].filter(i => top.on.has(i)); return both.length > 2 && both.filter(i => same(b.on.get(i)) === same(top.on.get(i))).length > 0.8 * both.length; }) : [];
  return lists.map((list, i) => {
    if (top && top.on.has(i)) return { ...top.on.get(i), sure: top.on.size > 1, spot: top };
    // Not in the usual place: only a value that a caption claims, or its twin, whichever is better vouched for.
    const own = list.filter(c => c.capped || c.near).sort((a, b) => b.score - a.score)[0], twin = twins.find(b => b.on.has(i));
    return twin && !(own && own.score > twin.on.get(i).score) ? { ...twin.on.get(i), sure: true, spot: twin } : own ? { ...own, sure: false } : null;
  });
}

function readDesign(pages, hints) {
  const n = pages.length, avg = (l, f) => l.reduce((t, x) => t + f(x), 0) / Math.max(1, l.length);
  const margin = (c, p) => { const u = c.x0 / p.W, v = c.y / p.H; return u < 0.2 || u > 0.7 || v < 0.1 || v > 0.8; };
  const near = d => Math.max(0, 1 - d / 7), kinds = new Set(pages.flatMap(p => p.heads.map(h => h.cap)));

  // Number: what a caption says, what differs from sheet to sheet, and what the file name or a bookmark says.
  const nums = pages.map((p, i) => {
    const out = [];
    for (const c of p.vals) {
      // "DRAWING" is the caption of the number where "TITLE" has one of its own: "TITLE Level 1 power", "DRAWING E101", "SHEET A1", the size.
      const h = c.head, code1 = !!h && h.kind === 'title' && !h.cap.record && caps(h.cap.t) === 'DRAWING' && !/\s/.test(clean(c.t)) && p.heads.some(o => o !== h.cap && o.cap === 'title' && /TITLE/.test(caps(o.t))) && p.heads.every(o => o.cap !== 'number' || /^(?:SHEET|PAGE)$/.test(caps(o.t))), capped = !!h && (h.kind === 'number' || code1) && h.d < 5;
      if (!capped && !margin(c, p)) continue;
      const said = /^(.*\d\S*)\s*[[(]?\s*REV(?:ISION)?[ .:]*([A-Z]?\d{0,2})\s*[\])]?$/i.exec(c.t);                // "E-101 [Rev 1]"
      let t = numberIn(said ? said[1] : c.t), rev = said ? said[2] || null : null;
      if (!t) continue;
      const two = /^((?:[A-Z]{1,4} )?\S*\d\S*) +([A-Z]|[A-Z]?\d{1,2})$/i.exec(t);                         // "AR02.01 a", "AB 210 B"
      if (two && !/^\d+$/.test(two[1] + two[2])) { t = two[1]; rev = two[2]; }
      // "BK-E01" is a code as well, but so is much on a plan: only where no caption says what the number is.
      const hinted = hints[i].some(x => keyOf(x) === keyOf(t)) ? 1 : 0, loose = !codeIn(t) && !kinds.has('number') && LONGER.test(t), code = codeIn(t) || loose ? 1 : 0;
      if (!capped && !hinted && (!code || n < 3)) continue;                                              // one sheet alone: only what a caption or a name vouches for
      const wrong = h && h.d < 3 && ['projno', 'rev', 'date', 'scale', 'size', 'by', 'address'].includes(h.kind) ? 1 : 0;
      const sheet = capped && /^(?:SHEET|PAGE)/.test(caps(h.cap.t)) ? 0.5 : 1;                            // "SHEET 2 OF 9" often stands beside the drawing number
      out.push({ cell: c, t, rev, capped, hinted, code, loose, score: (capped ? 4 * near(h.d) * sheet : 0) + 3 * hinted + code - 3 * wrong - (h && h.cap.record ? 2 : 0) + Math.min(1, c.s / 24) });
    }
    return out;
  });
  // "12" in one place on every sheet of a form is not what tells them apart; on the last sheet of "SHEET 8 / 8" it stands in the place of the number as well.
  const often = new Map(), here = (c, p) => `${c.t}@${Math.round(c.cell.x0 / p.W * 150)},${Math.round(c.cell.y / p.H * 150)}`;
  nums.forEach((l, i) => { for (const k of new Set(l.filter(c => /^\d+$/.test(c.t)).map(c => here(c, pages[i])))) often.set(k, (often.get(k) || 0) + 1); });
  nums.forEach((l, i) => { nums[i] = l.filter(c => { const k = often.get(here(c, pages[i])); return !(k > 3 && k > 0.5 * n); }); });
  const number = pick(nums, pages, l => {
    const cover = l.length / n, diff = new Set(l.map(c => keyOf(c.t))).size / l.length;
    if (n >= 4 && l.length >= 3 && diff < 0.34) return 0;                                                // the job number
    if (l.every(c => !c.capped && !c.hinted) && (l.length < 3 || cover < 0.4)) return 0;                 // a grid line's name on a few of them
    if (l.every(c => c.loose && !c.hinted) && (cover < 0.8 || diff < 0.9)) return 0;
    return cover * (avg(l, c => c.score) + (n >= 3 && l.length >= 3 ? 4 * (diff - 0.5) : 0));
  });

  const away = (a, b, p) => Math.hypot((a.x0 - b.x0) / p.W, (a.y - b.y) / p.H);
  // A long title can run into the number, and then the two are one piece of text: "LEVEL 3 PLAN - A.120.S1".
  const spot = (number.find(c => c && c.spot) || {}).spot;
  if (spot && spot.on.size > 2) pages.forEach((p, i) => {
    if (number[i]) return;
    const c = p.vals.find(v => Math.abs(v.y / p.H - spot.y) < TOL * 2 && v.x0 / p.W < spot.x0 && v.x1 / p.W > spot.x0 && / /.test(v.t)), m = c && /^(.*?)[\s-]+([A-Z]{1,5}[-.]?\d[A-Z0-9.-]*)$/i.exec(c.t);
    if (m && numberIn(m[2])) { number[i] = { cell: { ...c, x0: spot.x0 * p.W, t: m[2] }, t: numberIn(m[2]), rev: null, sure: true }; c.t = m[1]; }
  });
  // Revision beside its caption.
  const revs = pages.map((p, i) => p.vals.flatMap(c => {
    const h = c.head, r = NONE.test(clean(c.t)) ? '' : revOf(c.t);
    if (r && SAID.test(c.t) && !(h && h.kind === 'rev') && number[i] && away(c, number[i].cell, p) < 0.14) return [{ cell: c, t: r, capped: true, score: 2 }];         // "REV 03": it is its own caption
    if (r === null || !h || h.kind !== 'rev' || h.d > 5 || (number[i] && (number[i].cell === c || away(c, number[i].cell, p) > 0.3))) return [];
    return [{ cell: c, t: r, capped: true, score: near(h.d) * 3 + Math.min(1, c.s / 24) }];
  }));
  const rev = kinds.has('rev') ? pick(revs, pages, l => l.length / n * avg(l, c => c.score)) : revBeside(pages, number);

  const scales = pages.map((p, i) => p.vals.flatMap(c => {
    const h = c.head, s = scaleIn(c.t);
    if (!s) return [];
    if (h && h.kind === 'scale' && h.d <= 6) return [{ cell: c, t: s, capped: true, cap: h.cap.t, score: near(h.d) * 3 }];
    if (/^SCALES?\s+\S/i.test(c.t) && c.t.length < 40 && number[i] && margin(c, p) && (s.ratios.some(r => r.paper) || away(c, number[i].cell, p) < 0.2)) return [{ cell: c, t: s, capped: false, near: true, cap: '', score: 1 }];
    // The captions may be lines and not text. A scale alone in its cell, in the margin and with the paper, is still the sheet's.
    if (s.nts && number[i] && away(c, number[i].cell, p) < 0.14 && /^(?:NOT TO SCALE|N\.?T\.?S)/i.test(c.t)) return [{ cell: c, t: s, capped: false, near: true, cap: '', score: 0.5 }];
    return s.ratios.length && margin(c, p) && /^1 ?: ?\d+ ?[@(] ?A[0-4]\)?$/i.test(c.t) ? [{ cell: c, t: s, capped: false, cap: '', score: 0.4 }] : [];
  }));
  const scale = pick(scales, pages, l => l.length / n * avg(l, c => c.score));
  const sizes = pages.map(p => p.vals.flatMap(c => (c.head && c.head.kind === 'size' && c.head.d < 5 && paperIn(c.t) ? [{ cell: c, t: paperIn(c.t), capped: true, score: near(c.head.d) }] : [])));
  const size = pick(sizes, pages, l => l.length / n * avg(l, c => c.score));
  const dates = pages.map(p => p.vals.flatMap(c => (c.head && c.head.kind === 'date' && c.head.d < 5 && dateOf(c.t) ? [{ cell: c, t: c.t, capped: true, score: near(c.head.d) * (/START/.test(caps(c.head.cap.t)) ? 0.5 : 1) }] : [])));                      // the day the job began only where there is no other
  const date = kinds.has('date') || pages.some(p => p.tables.some(t => t.rows.length)) ? pick(dates, pages, l => l.length / n * avg(l, c => c.score)) : dateInPlace(pages, number);

  const at = pages.map((p, i) => (number[i] ? number[i].cell : rev[i] ? rev[i].cell : null)), spotOf = (c, p) => `${caps(c.t)}@${Math.round(c.x0 / p.W * 150)},${Math.round(c.y / p.H * 150)}`;
  const usual = usualIn(pages.map(p => new Set(p.heads.map(h => spotOf(h, p))))), under = kind => pages.map((p, i) => textUnder(p, kind, at[i], c => usual.has(spotOf(c, p))));
  const title = under('title'), project = under('project'), job = under('projno').map(t => (t && numberIn(t.first.t)) || null);
  const monthFirst = monthsFirst(pages.flatMap((p, i) => [...p.tables.flatMap(t => t.rows.map(r => r.date)), date[i] && date[i].t]));
  return { number, rev, scale, size, date, title, project, job, monthFirst, address: under('address') };
}
const LONGER = /^(?=.*[A-Z])[A-Z0-9]{1,5}(?:[-_/][A-Z0-9]{1,5}){0,6}[-_/][A-Z]{0,3}\d{1,5}[A-Z]?$/i;
const SAID = /^(?:REV(?:ISION)?|ISSUE|AMDT|AMENDMENT)\.?[ .:-]*([A-Z]{0,2}\d{1,3}|[A-Z]{1,2})$/i;
/**
 * The revision of a block that has no caption for it: it says "REV C" itself, or it stands on the line of the number, right behind it
 * and nearly as large, on nearly all of the sheets. One sheet alone cannot tell such a letter from any other.
 */
function revBeside(pages, number) {
  const got = pages.map((p, i) => {
    const at = number[i] && number[i].cell;
    if (!at) return null;
    const own = p.vals.filter(c => c !== at && strip(c, at, p) && Math.abs(c.y - at.y) < 0.14 * p.H);
    const word = own.filter(c => SAID.test(c.t) && revOf(c.t) && Math.hypot((c.x0 - at.x0) / p.W, (c.y - at.y) / p.H) < 0.14).sort((a, b) => Math.hypot(a.x0 - at.x0, a.y - at.y) - Math.hypot(b.x0 - at.x0, b.y - at.y))[0];
    if (word) return { cell: word, t: revOf(word.t), word: true };
    const of = own.find(c => /^(?:\/|OF)/i.test(c.t) && Math.abs(c.y - at.y) < 0.5 * at.s && c.x0 > at.x1), next = own.filter(c => !(of && c.x0 >= of.x0) && (revOf(c.t) || DASH.test(c.t)) && Math.abs(c.y - at.y) < 0.5 * at.s && c.x0 > at.x1 && c.x0 - at.x1 < (c.s > 0.8 * at.s ? 14 : 9) * at.s && c.s > 0.5 * at.s).sort((a, b) => a.x0 - b.x0)[0];
    return next ? { cell: next, t: revOf(next.t) || '' } : null;
  });
  const bare = got.filter(c => c && !c.word), counts = bare.length > 3 && bare.every(c => /^\d+$/.test(c.t)) && new Set(bare.map(c => c.t)).size > 0.6 * bare.length;      // 1, 2, 3, 4: that counts the sheets
  const enough = pages.length > 2 && !counts && bare.length >= 0.8 * number.filter(Boolean).length;
  return got.map(c => (c && (c.word || enough) ? c : null));
}
/** The date of a block without captions: the one place near the number where nearly every sheet has one. Two such places say nothing. */
function dateInPlace(pages, number) {
  const have = number.filter(Boolean).length, none = pages.map(() => null);
  if (have < 3) return none;
  const found = spots(pages.map((p, i) => (number[i] ? p.vals.filter(c => dateOf(c.t) && strip(c, number[i].cell, p)).map(cell => ({ cell, t: cell.t, score: 1 })) : [])), pages).filter(b => b.on.size >= 0.8 * have);
  return found.length === 1 ? pages.map((_, i) => found[0].on.get(i) || null) : none;
}

/** The text a caption heads: { cap, first, cells } or null. `at` is the sheet number's cell: of several such captions the one near it counts. */
function textUnder(p, kind, at, usual) {
  const heads = p.heads.filter(h => h.cap === kind), some = heads.some(usual) && !heads.every(usual);             // the captions of this block, and not those of a background
  const own = p.vals.filter(c => c !== at && c.head && c.head.kind === kind && (!some || usual(c.head.cap)) && c.head.d < 8 && !SMALLPRINT.test(c.t) && c.t.length < 90 && (kind === 'projno' || wordy(c.t)));
  if (!own.length) return null;
  const far = c => (at ? Math.hypot((c.x0 - at.x0) / p.W, (c.y - at.y) / p.H) * 9 : -c.crowd / 3), cost = c => c.head.d + far(c.head.cap) - Math.min(2.5, c.s / c.head.cap.s) * 0.8;
  const first = own.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  // A second line may stick out so far that no caption claims it: it still goes on from the first. And beside a caption or over it, not under it, a title
  // of two lines begins further up, where another field may claim it that has no use for it: a number does not look like "LEVEL 2 LIGHTING".
  const unclaimed = c => !c.head || (c.head.kind === 'projno' ? !numberIn(c.t) : LOOKS[c.head.kind] && !LOOKS[c.head.kind](c.t)), beside = first.head.cap.y > first.y - 0.75 * first.s, over = c => kind === 'title' && beside && unclaimed(c) && wordy(c.t) && first.y - c.y < 1.8 * first.s && Math.abs(c.x0 - first.x0) < 0.4 * first.s && Math.abs(c.s - first.s) < 0.06 * first.s;
  const loose = p.vals.filter(c => c !== first && !SMALLPRINT.test(c.t) && (c.y > first.y ? !c.head && c.y < first.y + 7 * first.s : over(c)));
  return { cap: first.head.cap, first, cells: [...own.filter(c => c.head.cap === first.head.cap), ...loose].sort((a, b) => a.y - b.y || a.x0 - b.x0) };
}
const SMALLPRINT = /DO NOT SCALE|COPYRIGHT|©|\bREPRODUC|\bDIMENSIONS?\b.*\b(?:ON|SHOWN|SITE|CHECKED|VERIFIED)\b|\bVERIFY\b|WWW\.|@\w+\.\w|\bA\.?[BC]\.?N\b/i;
const wordy = t => /\p{L}{2}/u.test(t);
/** Puts the lines of a title together: those that go on from the first one, above and below it, in its size and its column. */
function titleFrom(got, skip) {
  if (!got) return null;
  const fits = c => !skip.has(c) && !statusLike(c.t) && !scaleIn(c.t) && !dateOf(c.t) && !notYet(c.t) && !paperOnly(c.t), cells = got.cells.filter(fits);
  const says = c => wordy(c.t) && !/:$/.test(c.t) && !countsSheets(c.t) && !(got.cap && got.cap.record && RECORDS.test(c.t));
  // "STATE:" under an empty title is the next caption, one that is not known here.
  let seed = cells.includes(got.first) && says(got.first) ? got.first : cells.filter(c => c.head && says(c)).sort((a, b) => a.head.d - b.head.d)[0];
  if (!seed) return null;
  const rows = [{ y: seed.y, list: [seed] }], s = seed.s;
  const like = c => c.s > 0.68 * s && c.s < 1.5 * s && (c.t.length > 1 || /\d/.test(c.t));                 // not the N of a north point
  const along = row => { for (const c of cells) if (!row.list.includes(c) && Math.abs(c.y - row.y) < 0.35 * s && c.s > 0.68 * s && row.list.some(o => (c.x0 - o.x1 < 1.6 * s && c.x0 > o.x0) || (o.x0 - c.x1 < 1.6 * s && c.x0 < o.x0))) row.list.push(c); row.list.sort((a, b) => a.x0 - b.x0); return row; };
  along(rows[0]);
  const box = r => ({ x0: Math.min(...r.list.map(c => c.x0)), x1: Math.max(...r.list.map(c => c.x1)) });
  for (const way of [1, -1]) for (let n = 0; n < 4; n++) {
    const from = way > 0 ? rows[rows.length - 1] : rows[0], b = box(from);
    const next = cells.filter(c => { const d = (c.y - from.y) * way; return like(c) && d > 0.6 * Math.min(s, c.s) && d < 2.5 * Math.max(s, c.s) && !rows.some(r => r.list.includes(c)) && c.x0 < b.x1 + s && c.x1 > b.x0 - s; }).sort((a, c) => Math.abs(a.y - from.y) - Math.abs(c.y - from.y) || a.x0 - c.x0)[0];
    if (!next) break;
    const row = along({ y: next.y, list: [next] });
    if (way > 0) rows.push(row); else rows.unshift(row);
  }
  const t = rows.flatMap(r => r.list.map(c => c.t)).join(' ').replace(/\s+/g, ' ').trim();
  return wordy(t) ? t.slice(0, 140) : null;
}
/** What a design record says of itself: its captions broken over two lines, "NON DECLARED", the initials of whoever signed. */
const RECORDS = /^(?:(?:DP )?FULL\b.*|(?:NON|NOT)?[- ]?DECLARED|REG(?:ISTRATION)?\b.*|[A-Z]{1,3})$/i;
const paperOnly = t => /^A[0-4]$/i.test(clean(t));
/** "SHT 2 OF 7", "SHEET 2", "3 / 12": it counts the sheets and names none. */
export const countsSheets = t => /^(?:(?:SHEETS?|SHT|SH|PAGE|PG|DRAWING|DRG|DWG)\b\.?\s*)?(?:N(?:O|UMBER)\b\.?\s*)?[:.]?\s*\d{1,4}\s*(?:OF|\/)\s*\d{1,4}$|^(?:SHEET|SHT|SH|PAGE|PG)\b\.?\s*(?:N(?:O|UMBER)\b\.?\s*)?[:.]?\s*\d{1,4}[A-Z]?$/i.test(clean(t));
const statusLike = t => !!statusIn(t) && clean(t).split(' ').length <= 5;

/**
 * One page got ready for readBlocks, to be handed over as { w, h, ready, hints } in place of its text. What stands out on the
 * drawing is let go: a plan has thousands of words, and of a set of some hundred sheets they need not all be held.
 */
export function shelve(page) {
  const d = digest(cellsOf(page)), { W, H, heads } = d;
  const edge = c => c.x1 > 0.6 * W || c.y > 0.66 * H || c.x0 < 0.12 * W || c.y < 0.08 * H;
  const keep = c => c.cap || edge(c) || (c.t.length < 60 && /1 ?: ?\d/.test(c.t)) || heads.some(h => Math.abs(h.x0 - c.x0) < 0.25 * W && Math.abs(h.y - c.y) < 0.2 * H);
  return { ...d, cells: d.cells.filter(keep), vals: d.vals.filter(keep) };
}

/**
 * Reads the title blocks of a whole set. `pages`: [{ w, h, items, shx, hints: numbers the file name or bookmarks give, name }].
 * `wrong`: { mark of a design: ['number', 'title', 'rev', 'date'] }, what somebody said is not read rightly from it: that is left empty.
 * Gives per page { number, title, rev, inBlock, date, day, rows, status, scale, size, paper, project, job, group, blank, … } and
 *   from         where each was read: { number, title, rev, date: 'block' | 'table' | null }
 *   design       the same text for all blocks of one design, with nothing in it of what they say; `markOf` makes a short mark of it
 *   blockDay     the date in the block itself, where the revision table has dates too; `letter`: how large the number is written, in parts of the width
 *   none         what the block says where it has no revision, "-" or "n/a": then `inBlock` is '' and `rev` null
 *   printed      the size of paper beside the scale, `papers` every size that is named there or as the size of the sheet
 *   placeholder  what stands where the date of the revision should be: "XX.XX.2026", or ''
 *   prose        a page of a report and no drawing; `framed`: it has the captions of a title block
 */
export function readBlocks(pages, { wrong = {} } = {}) {
  const ready = pages.map(p => p.ready || digest(cellsOf(p))), out = pages.map(() => null);
  designs(ready).forEach((list, group) => {
    const some = list.map(i => ready[i]), got = readDesign(some, list.map(i => pages[i].hints || [])), design = designOf(some, got.number), not = wrong[markOf(design)] || [];
    const byWords = !some.some(p => p.heads.some(c => c.cap === 'title')) ? titlesByPlace(some, got.number) : null;
    list.forEach((i, k) => { out[i] = without({ ...finish(pages[i], some[k], got, k, group, byWords), design }, not); });
  });
  return out;
}
function without(r, not) {
  if (!not.length) return r;
  const from = { ...r.from }, cut = { ...r, from };
  if (not.includes('number')) { cut.number = null; cut.sure = false; from.number = null; }
  if (not.includes('title')) { cut.title = null; from.title = null; }
  if (not.includes('rev')) { cut.rev = null; cut.inBlock = null; cut.rows = []; cut.desc = null; cut.placeholder = ''; from.rev = null; }
  if (not.includes('date')) { cut.date = null; cut.day = null; cut.placeholder = ''; from.date = null; }
  return cut;
}
/**
 * What makes a block the same block: its captions, and where they stand to each other. Those that are on most of its sheets and near the
 * number count; the caption of a schedule on the drawing does not belong to it. A block that moved with the margins of a plotter is the same.
 */
function designOf(some, number) {
  const have = some.filter(p => p.heads.length), on = new Map(), G = 48;
  some.forEach((p, i) => {
    const at = number[i] && number[i].cell, seen = new Set();
    for (const c of p.heads) {
      if (at && !(strip(at, c, p) && Math.abs(c.x0 - at.x0) < 0.5 * p.W && Math.abs(c.y - at.y) < 0.45 * p.H)) continue;
      const t = caps(c.t), k = `${t}@${Math.round(c.x0 / p.W * 24)},${Math.round(c.y / p.H * 24)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      if (!on.has(k)) on.set(k, { t, u: c.x0 / p.W, v: c.y / p.H, n: 0 });
      on.get(k).n++;
    }
  });
  const own = [...on.values()].filter(c => c.n > 0.6 * have.length).sort((a, b) => Math.round((a.v - b.v) * G) || a.u - b.u || (a.t < b.t ? -1 : 1)), first = own[0];
  if (first) return own.map(c => `${c.t}@${Math.round((c.u - first.u) * G)},${Math.round((c.v - first.v) * G)}`).join('|');
  const at = number.map((c, i) => c && [c.cell.x0 / some[i].W, c.cell.y / some[i].H]).filter(Boolean)[0];
  return at ? `no captions|${at.map(x => Math.round(x * G)).join(',')}` : '';
}
/** A short mark of a text: the same for the same text, and nothing can be read out of it. '' for none. */
export function markOf(text) {
  if (!text) return '';
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
}
/** Titles without a caption: what stands in the same place near the number and is different on each sheet. */
function titlesByPlace(some, number) {
  const wordsOf = counts => some.map((p, i) => ({ w: p.W, h: p.H, words: p.cells.filter(c => (!c.cap || (counts && ['other', 'desc'].includes(c.cap))) && (counts || !countsSheets(c.t)) && !(number[i] && number[i].cell === c)).map(c => ({ text: c.t, x: c.x0, y: c.y, size: c.s })) })), words = wordsOf(false);
  const at = number.map((c, i) => c && { u: c.cell.x0 / some[i].W, v: c.cell.y / some[i].H }).filter(Boolean);
  if (at.length < 3) return null;
  const mid = l => l.sort((a, b) => a - b)[l.length >> 1], spot = titleSpot(spread(words.length).map(i => words[i]), { u: mid(at.map(a => a.u)), v: mid(at.map(a => a.v)) });
  return spot ? wordsOf(true).map((w, i) => goesOn(titleAt(w, spot), some[i], spot, number[i])) : titlesInRow(some, number);                     // "SHEET 1" right under a title belongs to it
}
/**
 * The lines right under a title found by its place that are the same on many sheets, "LIGHTING LAYOUT" under "LEVEL 1": titleAt leaves such lines out, as
 * the firm and the job stand on many sheets too. Those are of another size or stand farther off.
 */
function goesOn(title, p, spot, number) {
  if (!title) return title;
  const fits = c => !c.cap && !(number && number.cell === c) && wordy(c.t) && c.t.length < 60 && !statusLike(c.t) && !scaleIn(c.t) && !dateOf(c.t) && !numberIn(c.t) && !SMALLPRINT.test(c.t);
  let last = p.vals.filter(c => c.t.length > 2 && title.endsWith(c.t)).sort((a, b) => Math.hypot(a.x0 / p.W - spot.u, a.y / p.H - spot.v) - Math.hypot(b.x0 / p.W - spot.u, b.y / p.H - spot.v))[0], out = title;
  for (let n = 0; last && n < 2; n++) {
    const from = last, off = c => Math.min(Math.abs(c.x0 - from.x0), Math.abs((c.x0 + c.x1 - from.x0 - from.x1) / 2)) / from.s;
    last = p.vals.find(c => fits(c) && c.y - from.y > 0.8 * from.s && c.y - from.y < 1.8 * from.s && Math.abs(c.s - from.s) < 0.06 * from.s && off(c) < 0.3);
    if (last) out += ` ${last.t}`;
  }
  return out.slice(0, 140);
}
/** The same in a block that lies along the foot of the sheet, where the title can be far from the number: words on its line, others on nearly every sheet. */
function titlesInRow(some, number) {
  const have = number.filter(Boolean).length, own = some.map((p, i) => (number[i] ? p.vals.filter(c => c !== number[i].cell && Math.abs(c.y - number[i].cell.y) < 0.02 * p.H && c.t.length > 4 && /\p{L}{3}/u.test(c.t) && !numberIn(c.t) && !statusLike(c.t) && !scaleIn(c.t) && !dateOf(c.t) && !countsSheets(c.t) && !SMALLPRINT.test(c.t)).map(cell => ({ cell, t: cell.t, score: 1 })) : []));
  const best = spots(own, some).map(b => ({ b, n: new Set([...b.on.values()].map(c => keyOf(c.t))).size })).filter(({ b, n }) => b.on.size >= 0.8 * have && n > 0.6 * b.on.size).sort((a, b) => b.n - a.n)[0];
  return best ? some.map((p, i) => { const first = (best.b.on.get(i) || {}).cell; return first ? titleFrom({ first, cells: p.vals.filter(c => Math.abs(c.y - first.y) < 6 * first.s) }, new Set([number[i].cell])) : null; }) : null;
}
function finish(page, p, got, k, group, byWords) {
  // An upright A4 page without a title block is a page of a report, and so is one of sentences up to A3, or a lying A4. Its page number is no sheet number.
  const framed = new Set(p.heads.map(h => h.cap)).size > 3, upright = page.h > 1.2 * page.w, prose = !framed && ((upright && page.w < 640) || (p.text && (upright ? page.w < 900 : page.w < 900 && page.h < 640)));
  const number = prose ? null : got.number[k], used = new Set([number, got.rev[k], got.scale[k], got.date[k]].filter(Boolean).map(c => c.cell));
  // The revision table that belongs to this block: the one that ends with the revision in the block, else the fullest.
  // "n/a" there says as much as a letter would: it has none. A patch with "n/a" may cover the old letter, which is still in the text.
  let rev = got.rev[k] ? got.rev[k].t : number && number.rev ? number.rev : null;
  const tables = p.tables.filter(t => t.rows.length).map(t => { const rows = t.rows.map(r => ({ ...r, day: dateOf(r.date, got.monthFirst) })); return { ...t, rows, last: lastRow(rows, rev) }; });
  const home = t => (number && strip(t.list[0], number.cell, p) ? 1 : 0);                                 // not the table of a drawing used as background
  const own = t => (t.list.some(c => c.record) ? 0 : 1);
  const inTime = t => (t.rows.some(r => r.date || r.wait) ? 1 : 0);                                      // a list of abbreviations has "No." and "DESCRIPTION" over it as well
  tables.sort((a, b) => home(b) - home(a) || inTime(b) - inTime(a) || own(b) - own(a) || (rev ? sameRev(b.last.rev, rev) - sameRev(a.last.rev, rev) : 0) || b.rows.length - a.rows.length);
  const table = tables[0] || null, last = table && table.last;
  const shown = (rev === '' ? null : rev || (last && last.rev)) || null, dated = !!table && table.rows.some(r => r.date || r.wait), mine = dated && (shown || rev === '') ? lastRow(table.rows.filter(r => sameRev(r.rev, shown || '-'))) : null;
  // The date is that of the revision shown. What the block says of a date counts where no table has dates, or where the table ends before it:
  // it is often the day the job began, and a date of another revision is worse than none.
  const said = got.date[k], sayday = said && dateOf(said.t, got.monthFirst), after = said && (!dated || (!mine && sayday >= last.day && !sameRev(last.rev, shown)));
  const date = mine ? (mine.date ? { t: mine.date, day: mine.day, from: 'table' } : null) : said && (after || rev === '') ? { t: said.t, day: sayday, from: 'block' } : null;
  const s = got.scale[k], blockPaper = s && (s.t.ratios.find(r => r.paper) || {}).paper, field = s && s.cell.head && s.cell.head.kind === 'scale' ? p.vals.filter(c => c.head && c.head.cap === s.cell.head.cap && c.head.d < 6) : s ? [s.cell] : [];
  const status = statusOf(p, number && number.cell), titled = titleFrom(got.title[k], used) || (byWords && byWords[k]) || null;
  return {
    number: number ? number.t : null, sure: !!(number && (number.hinted || number.capped || number.sure)), title: titled,
    rev: shown, inBlock: rev, none: rev === '' ? clean(got.rev[k].cell.t) : '', date: date ? date.t : null, day: date ? date.day : null, desc: (rev === '' ? mine && mine.desc : last && last.desc) || null, placeholder: (last && last.wait) || (mine && mine.wait) || '',
    from: { number: number ? 'block' : null, title: titled ? 'block' : null, rev: shown ? (rev ? 'block' : 'table') : null, date: date ? date.from : null },
    said: [...new Set(p.cells.filter(c => !(s && c === s.cell) && /1 ?: ?\d/.test(c.t) && c.t.length < 60).flatMap(c => ratiosIn(c.t).map(x => x.ratio)))],
    rows: table ? table.rows.map(({ rev: r, desc, date: d, day, wait, by }) => ({ rev: r, desc, date: d, day, wait, by })) : [],
    status, scale: s ? s.t : null, printed: blockPaper || (s && paperIn(s.cap)) || (s && paperIn(s.t.text)) || (got.size[k] && got.size[k].t) || null,
    papers: [...new Set([...field.flatMap(c => papersIn(c.t)), ...(s ? papersIn(s.cap) : []), ...(got.size[k] ? [got.size[k].t] : [])])],
    blockDay: dated && sayday && sayday % 100 ? sayday : null, letter: number ? number.cell.s / p.W : 0, prose, paper: paperOf(page.w, page.h), project: titleFrom(got.project[k], used), address: titleFrom(got.address[k], used), job: got.job[k] || null, group,
    at: number ? place(number.cell, p) : null, framed, area: number ? areaOf(p, number.cell, table, [titled && lineOf(p, titled, number.cell), got.rev[k] && got.rev[k].cell, date && date.from === 'block' && said.cell]) : null, blank: p.cells.length < 5, heads: p.heads.length, lists: p.lists.map(l => ({ named: l.named, rows: l.rows.map(({ cells, ...r }) => r) })),
  };
}
/** Where a cell is on the page as it is seen: { x, y } in parts of it, to show the title block when a flag is opened. */
function place(c, { W, H, turn }) { const u = c.x0 / W, v = c.y / H; return turn === 1 ? { x: 1 - v, y: u } : turn === 2 ? { x: 1 - u, y: 1 - v } : turn === 3 ? { x: v, y: 1 - u } : { x: u, y: v }; }
/** The line a title begins with: the one nearest the number, as the same words often stand under the plan too. */
function lineOf(p, title, at) {
  const far = c => Math.hypot((c.x0 - at.x0) / p.W, (c.y - at.y) / p.H);
  return p.vals.filter(c => c.t.length > 2 && title.startsWith(c.t)).sort((a, b) => far(a) - far(b))[0];
}
/** The part of the page with the title block, for a picture of it: { x, y, w, h } in parts of the page as it is seen. `read`: cells something was read from. */
function areaOf(p, at, table, read) {
  const { W, H } = p, near = (c, up = 0.3) => strip(c, at, p) && Math.abs(c.x0 - at.x0) < 0.45 * W && Math.abs(c.y - at.y) < up * H;
  // Of the table only its last rows and its headings, or an old one with thirty rows would make everything small.
  // What was read is in it, however far along the foot of the sheet: the picture is there to judge that.
  const all = [at, ...read.filter(c => c && strip(c, at, p) && Math.abs(c.y - at.y) < 0.4 * H), ...p.heads.filter(c => near(c)), ...p.vals.filter(c => c.head && c.head.d < 6 && near(c)), ...(table ? table.used.filter(c => near(c, 0.4)) : [])];
  const pad = 0.012 * W, x0 = Math.min(...all.map(c => c.x0)) - pad, x1 = Math.max(...all.map(c => c.x1)) + pad, y0 = Math.min(...all.map(c => c.y - c.s)) - pad, y1 = Math.max(...all.map(c => c.y)) + pad;
  const a = place({ x0, y: y0 }, p), b = place({ x0: x1, y: y1 }, p), cut = v => Math.max(0, Math.min(1, v));
  const x = cut(Math.min(a.x, b.x)), y = cut(Math.min(a.y, b.y));
  return { x, y, w: cut(Math.max(a.x, b.x)) - x, h: cut(Math.max(a.y, b.y)) - y };
}
/** Two cells of one title block: side by side in a strip along an edge, or one over the other in a corner. */
const strip = (a, b, p) => Math.abs(a.x0 - b.x0) < 0.25 * p.W || Math.abs(a.y - b.y) < 0.14 * p.H;
/** The status: under its caption or the largest such words, of what stands in the block of the number `at`; never a line of the table. */
function statusOf(p, at) {
  const by = p.heads.length ? p.heads.map(h => h.s).sort((a, b) => a - b)[p.heads.length >> 1] : 8;
  const cost = c => (at ? 6 * Math.hypot((c.x0 - at.x0) / p.W, (c.y - at.y) / p.H) : 0) - (c.head && c.head.kind === 'status' && c.head.d < 6 ? 2 : 0) - Math.min(1.5, 0.4 * c.s / by);
  const found = p.vals.filter(c => statusIn(c.t) && clean(c.t).split(' ').length <= 6 && (!at || strip(c, at, p)) && ((c.head && c.head.kind === 'status' && c.head.d < 6) || p.heads.some(h => Math.abs(h.x0 - c.x0) < 0.25 * p.W && Math.abs(h.y - c.y) < 0.12 * p.H)));
  if (!found.length) return null;
  const c = found.reduce((a, b) => (cost(b) < cost(a) ? b : a)), over = p.vals.find(o => /\bNOT(?: TO BE USED)? FOR$/i.test(o.t) && o.y < c.y && c.y - o.y < 2 * c.s && o.x0 < c.x1 && o.x1 > c.x0);
  return statusIn(over ? `${over.t} ${c.t}` : c.t);                                                       // "NOT FOR" on the line above "CONSTRUCTION"
}
