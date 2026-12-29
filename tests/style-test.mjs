// The style sheets, and what they cost while somebody draws: `:has()` about something the drawing stands in is worked out again at every change
// anywhere within it, at every step of a drag and every figure in the bar at the foot, and takes the styles of all bars with it.
//   node tests/style-test.mjs [-v]
import fs from 'node:fs';
const css = new URL('../app/css/', import.meta.url), AROUND = /(^|[\s>+~(,])(html|body|:root|#app)((?:\[[^\]]*\]|\.[\w-]+|:not\([^()]*(?:\([^()]*\))?[^()]*\))*):has\(/;
/** What may stay: it was there in 0.7.1, or it only asks for the few children of the body, which the drawing is not among. */
const KNOWN = [':root:has(#stage.aiming) #props .tip.strong'], fine = s => KNOWN.includes(s) || s.includes('body:has(> ');
/** Whom a rule is tried on is decided by the last part of it: by a name, a class or a tag only on those, by `*` or a list in :is() on every part of the page at every change. In 0.7.1 there were 58. */
const MOST = 66;
const parts = (s, at) => { const r = []; let deep = 0, now = ''; for (const c of s) { if ('(['.includes(c)) deep++; if (')]'.includes(c)) deep--; if (!deep && at.includes(c)) { r.push(now); now = ''; } else now += c; } return [...r, now].map(x => x.trim()).filter(Boolean); };
const bare = s => { let deep = 0, r = ''; for (const c of s) { if (c === '(') deep++; if (!deep) r += c; if (c === ')') deep--; } return r.replace(/::?[\w-]+/g, ''); };
const anyone = s => /^\**$/.test(bare(parts(s, ' >+~').pop() || ''));
let n = 0, wide = []; const bad = [];
for (const f of fs.readdirSync(css).filter(f => f.endsWith('.css'))) {
  const text = fs.readFileSync(new URL(f, css), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, rule] of text.matchAll(/([^{}]+)\{/g)) { const s = rule.trim().replace(/\s+/g, ' '); n++; if (!/^(@|from$|to$|\d)/.test(s)) wide.push(...parts(s, ',').filter(anyone).map(x => `${f}: ${x}`)); if (AROUND.test(s) && !fine(s)) bad.push(`${f}: ${s}`); }
}
for (const b of bad) console.log('FAIL  asks what the whole page holds, at every change of a drawing:', b);
if (process.argv.includes('-v')) console.log(wide.join('\n'));
if (wide.length > MOST) { bad.push('many'); console.log(`FAIL  ${wide.length} rules are tried on every part of the page (-v names them), at most ${MOST}`); }
console.log(`${n} rules, ${wide.length} of them for anything, ${bad.length ? `${bad.length} FAILED` : 'all good'}`); process.exit(bad.length ? 1 : 0);
