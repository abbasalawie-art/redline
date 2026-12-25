# Redline: the new interface, for the builders

The pictures in this folder are the target; this text says what they cannot show. Where the two differ, the text wins. Files, owners, interfaces and events are in the plan (11).

| File | Shows |
|---|---|
| `pc.png` | PC 1680 x 950, light. Length in hand, second end on a snap, Sheets panel and markups table open |
| `pc-dark.png` | the same, dark |
| `ipad.png` (2x) | iPad 1180 x 820, Cloud+ in hand, an overlay on |
| `ipad-changed.png` | the same with "What changed" |
| `ipad-portrait.png` | iPad 820 x 1180 |
| `phone.png` | phone 390 x 844, second point under the magnifier |
| `phone-tools.png`, `phone-overlay.png` | phone: All tools open; overlay bar |
| `parts/` | the generators. `common.py` holds the tokens, the new icons and the tool order; `pc.css`, `ipad.css`, `phone.css` hold every size. Copy from them, do not measure the pictures |

Words: **PC** = mouse or trackpad. **iPad** = touch, wider than 720 px. **Phone** = 720 px wide or less, or 500 px high or less.
"The trials" = `scratchpad/round5/snap`, `round5/overlay`, `round5/code`. "Today" = version 0.6.0.

---

## 1. Four rules that settle most questions

1. **Only the tool in the hand is solid** (`--hand`). Anything open or switched on is tinted (`--lit`). Nothing else in the frame is coloured; colour belongs to the markups, the snap marks (green) and the overlay (orange).
2. **Things keep their place.** On the PC the properties never move: what does not apply is greyed, not removed.
3. **Panels push the drawing, they never cover it** (PC and iPad). Opening one must not make the drawing jump (6.3).
4. **No cards, no shadows**, except menus, small pop-ups and the magnifier, which really lie on top. Regions meet at 1 px lines.

Do not promise what is not there: no split view, no typed command line, no layer picker for own markups, no reply writing.

---

## 2. Tokens

Put these at the top of `app.css`. **Light or dark is the person's choice**: Same as this device (as today, and what everybody starts with), Light, Dark. The dark values therefore hang on `:root[data-theme="dark"]`, not on a media query, everywhere in the CSS (also `--carry-warn`, `--rv-good` and what other files have), with `color-scheme: light` or `dark` to match, so that fields and scroll bars go along. The sheet stays white in dark unless Dark drawing is on (5.6), and nothing that is exported, printed, cut out as a symbol or put into a report depends on it.

Where it is chosen: PC menu View, row "Dark mode" with a check mark; the same line in `#btn-more` for iPad and phone; and in Settings a row "Appearance" with the three choices as a segment. The menu row turns to the other one of light and dark and keeps it; "Same as this device" is only in Settings. It changes at once, without a reload and without redrawing the sheet, and is there before the first picture at the next start: no flash of the other colours.

| Token | Light | Dark | For |
|---|---|---|---|
| `--bench` | #a9b5b0 | #0c1110 | behind the sheet |
| `--bar` | #eef2f0 | #1c2422 | menus, bars, strips, status |
| `--bar-2` | #dfe6e3 | #141b19 | behind tabs, table heads, segment grounds |
| `--paper` | #ffffff | #232d2a | panels, table, fields, menus, boxes |
| `--ink` | #14201c | #edf3f0 | text and icons |
| `--ink-2` | #465650 | #a9b8b2 | labels, quiet text |
| `--off` | #92a09a | #61706a | does not apply now |
| `--rule` / `--rule-2` | #c6d0cb / #e3e9e6 | #36423e / #2d3834 | lines between regions / between rows |
| `--hand` / `--hand-ink` | #0d5847 / #ffffff | #5cc4a6 / #06231b | tool in hand, main button of a box, focus ring |
| `--lit` / `--lit-ink` | #cfe3dc / #0a4437 | #24453b / #b9ecdc | open, on, current row |
| `--snap` | #00823a | #00823a | snap marks and their name tag |
| `--danger` | #b3261e | #ff8a80 | delete |
| `--lay` | #ce5400 | #ce5400 | first overlay |

On the sheet itself, always the same: markup red `#e11d2a`, measures `#1d4ed8`, counts `#16a34a`, highlight `#facc15` (today's defaults, unchanged); What changed: same `grey`, only here `#0060be`, only in the overlay `#ce5400`.

**Old names become aliases**, so that CSS nobody touches keeps working:
`--bg: var(--bar); --panel: var(--paper); --muted: var(--ink-2); --line: var(--rule); --stage: var(--bench); --accent: var(--hand); --on-bg: var(--lit); --on-ink: var(--lit-ink); --soft: var(--rule-2); --shadow: 0 6px 20px rgba(10,20,16,.22)`. (`--ink` and `--danger` keep name and meaning. This is why the new pair is called `--lit`, not `--on`.) Also set the two `theme-color` metas in `index.html` and the manifest to `--bar-2`.

**Type.** `--ui: "Segoe UI Variable Text","Segoe UI",-apple-system,system-ui,sans-serif`. `--num: "DIN Alternate","Bahnschrift","Segoe UI",sans-serif`, weight 600, `position:relative; top:.08em`. The DIN face is only for **sheet numbers and measured values**. Everything else is `--ui`, with `font-variant-numeric: tabular-nums` for figures. No font file is shipped.

| | PC | iPad | Phone |
|---|---|---|---|
| Text / line | 13/18 | 15/20 | 15/20 |
| Title of a panel, tool name | 14, 600 | 16, 600 | 17, 600 |
| Second line, labels under icons | 12 | 13; 11 under icons | 13; 11.5 in the dock, 12 in All tools |
| Sheet number | 15 status, 16 panel | 18 | 19 |
| Live reading | 18 | 21 | 21 |
| Icons (line 1.7) | 20 in bars, 14 to 17 inside text | 23 | 24 |
| Smallest target | 24 x 24 | 44 x 44 | 44 x 44 |
| Corners | 4, 5 | 6, 7 | 7; 12 for the sheet from below |

Text fields on touch are 16 px, so that iOS does not zoom in. Spacing comes from 4: 4, 8, 12, 16. Focus: `outline: 2px solid var(--hand); outline-offset: 1px` on `:focus-visible`. Motion: 120 ms for panels and menus, none with `prefers-reduced-motion`.

New icons (paths in `parts/common.py`, to go into `icons.js`): `menu caret up down minus overlay props eyeoff points swap order filter table help grid open` and the snap marks `s-end s-mid s-int s-cen s-qua s-per s-near`. Leave `split` out.

---

## 3. The frame

### 3.1 One switch for the layout

New `app/js/layout.js`, the only place that decides. It sets `document.documentElement.dataset.look`:

- `phone` if width <= 720 or height <= 500
- else `pad` if `matchMedia('(pointer: coarse)')`
- else `pc`

The size is that of `#app`, not of the window. It is worked out again on resize, turning and change of the pointer. While a text field has the cursor the look is not worked out again because of the height; it is when the field is left. `?look=pc|pad|phone` overrides it, for trying things out. It gives `app.look` (`{ name, pc, pad, phone, tall }`; `tall` = higher than wide) and `app.emit('look')`. CSS keys on `[data-look=…]`; new rules do not use width queries for the choice of layout. In step 1 every width query that chooses a layout becomes `[data-look=phone]`: `app.css` 389, 392, 454, 517, 521, 551, 626, 630, `revu-panel.css` 43 and 47, `toolsets.css` 8, and `layers.js:214`, `sheets.js:10` read `app.look.phone`. (389 is the other way round: it is for every look but the phone.) Queries for hover, colour scheme and motion stay. A phone lying down is a phone.

**The PC look must work at 1180 x 820**: that is the size, with a mouse, that the tests run at.

### 3.2 Regions

`#app` is one grid. All regions exist in `index.html` from the start; what a look does not use is `display:none`.

```
PC                                                 iPad lying                       iPad upright          phone
menus   32  #menus                                 tabs    48  #btn-more #tabs …    tabs    48            heading 50  #topbar
bar     44  #topbar + #props                       bar     50  #topbar + #props     bar     50            stage       #stage
side 44 | panel 236 | centre | rail 44             side 60 | [panel 300] | centre   side 60 | centre      options 52  #props / #overbar 96
             centre: tabs 34  #tabs                         | rail 118              rail 110 (2 x 12)     dock    62  #rail
                     stage    #stage               centre: stage, #overbar 60,      status 44             safe area
                     overbar 44 #overbar                   #table                   safe area
                     table 243  #table             status 44, safe area
status  30  #status
```

| Id | What | New? |
|---|---|---|
| `#menus` | PC menu line; `role="menubar"` | new |
| `#topbar` | today's header; now holds the fixed buttons | kept |
| `#props` | the properties, **one element only**, moved from the footer into the bar's grid row | kept |
| `#side` | left strip | new |
| `#tabs` | file tabs | new |
| `#stage` and all inside | the drawing | kept, untouched |
| `#over` | the PDFs laid over the drawing, inside `#layer` below `#overlay` | new |
| `#overbar` | overlay control (from the overlay trial) | new |
| `#table` | markups table | new |
| `#rail` | tools: strip, block or dock | kept |
| `#status` | status bar | new |
| `#sheet` | panels at the side **and** boxes (6) | kept |
| `#menu` | the one pop-up list used by the menu line, right-click and hold | new |

Safe areas: `env(safe-area-inset-*)` as today, on `#app`. The iPad and phone heights above do not include them.

### 3.3 Folding

PC, by width of the window (natural widths measured on `pc.html`: properties bar 1,476 px, status bar 1,080 px plus the prompt):

| Width | Properties bar | Status bar | Table bar |
|---|---|---|---|
| >= 1490 | everything, fixed places | everything | words |
| 1360 to 1489 | places that do not apply are not drawn | everything | words |
| 1280 to 1359 | also: words Colour, Fill, Arrow, Text go (the tooltip stays) | everything | words |
| < 1280 | also: line up, group, copy, delete only when something is picked | no paper size; < 1100 no sheet name; < 1000 no X Y | Legend, Excel, Site report as icons when the table is < 1010 wide |

PC, by height of the body: the 24 tools need 829 px at 32 each. Below that they are 28 high (733 px); below that the strip goes two abreast (80 px wide). At 1180 x 820, and on a 1536 x 864 laptop screen, it is two abreast.

iPad: fields that do not fit go, last one first, behind a button at the end of the bar (icon `props`, "More options"), which opens them in `#pop`. Worked out by measuring (`scrollWidth > clientWidth`), not by a fixed width. In the status bar go, in this order: snap marks, sheet name, zoom figure.

---

## 4. The bars

### 4.1 PC menus (`#menus`)

Mark (18 px in a 44 px cell), then **File Edit View Document Markup Measure Help**, 26 high, padding 10. At right `#find-top`, 264 x 24, "Find in this drawing", Ctrl+F: a button that looks like a field; it calls `app.search.open()`, which opens the Find panel with the cursor in its field.

Click opens; while one is open, moving over another opens that. Arrow keys, Enter, Esc. A menu row is 28 high (icon 16, words, key at right in `--ink-2`), rules between groups, a check mark for what is on, greyed when it cannot be used. **Every row that has a key shows it.** The browser keeps Ctrl+W, Ctrl+T and Ctrl+N for itself: do not print those.

### 4.2 Properties bar

Left to right on the PC (44 high, fields 28 high):

1. `#btn-files` (Open), `#btn-save`, `#btn-export` | `#btn-undo`, `#btn-redo`
2. Tool in hand or thing picked: icon, name (14, 600), lock ("Keep this tool in the hand"; today's lock button). The block is 146 wide, whatever the name, so that nothing after it moves
3. **Colour, Width, Style, Arrow** | **Fill, Opacity** | **Text** (colour), **Size, Bold, Align**
4. The tool's own fields, in the space that is left: Shape (cloud, sketch), Fill opacity, Border, Scale (measuring tools), Counting + New count (count), Row, Turn, Mark colour (symbols), True size, Show size (sketch), Status (pin and any picked markup)
5. At the right end: star (save as my own tool), Line up, Group, Copy, Delete. Grey until something is picked; Line up and Group need two

Nothing of 0.6 goes. With a markup picked, today's own actions (Edit, Note, Name, Add more, Calibrate, Check scale, Status, Read / History, Put it back, and what modules add on 'props') stay `.prop.act` in `.actions`, before Copy, with today's words as text or accessible name. Group reads Ungroup when what is picked is one group. The symbol in hand with its colour, New signature, the held tool-set tool (`.ts-held`) and My settings stand in place 4. The measured value of what is picked stands right after its name. What does not fit goes behind "More options", never away. On the phone all of these, the lock and the star are under "More options"; its short row (below) shows the first few as well.

On the phone, where the buttons for what is picked stand over the end of the row, the measured value and the number of a count are always read whole: the name of the kind is only for a reader there, and a long name is cut before its number.

`PROPS` (today in `ui.js`, from step 1 in `props.js`) stays the only list of what applies to what; the bar draws the fixed places from it. The places in 3 that do not apply are drawn with class `.prop-off` and `disabled`, **not** `.prop`, because tests and `hands.js` look for `#props .prop`. All present classes inside `#props` stay (9). `app.emit('props', …)` goes on letting modules add fields.

The first field is called Line where the thing also has a fill or a text colour, otherwise Colour (today's rule in `LABELS`).

A click on a field opens today's choices in `#pop` under it. Width, Size and Opacity also change with the wheel over the field and with typing a number.

**iPad** (50 high, 46 px targets): `#btn-undo`, `#btn-redo`, tool + lock, then only the fields that apply, star at the right. With something picked: Copy, Delete and "…" (Line up, Group, Edit) in place of the star. `+` (Open) and Export are in the tab row; `#btn-files` is the Files button of the strip. There is no Save button on the iPad: a web page cannot write back to the file there (today `#btn-save` is hidden for the same reason).

**Phone**: `#props` is hidden while Select is in hand and nothing is picked. Otherwise 52 high: relatives as words (4.4), then snap (measuring and line tools only), colour, "More options". That button opens the rest **inside `#props`**, which then wraps upward to at most half the screen; the same button closes it. Picked: Edit, Status, Copy, Delete, colour, More.

### 4.3 The tools, in this order everywhere

The order is that of the person's own Revu strip.

| Group | Tools (key) |
|---|---|
| 1 | Select (V), Lasso (Shift+O) |
| 2 | Text (T), Highlight (H), Pen (P), Eraser (Shift+E), Cloud (C), Cloud+ (K), Callout (Q), Symbols (S), Image (I), Snapshot (G) |
| 3 | Line (L), Arrow (A), Polyline (Shift+N), Box (R), Ellipse (E), Polygon (Shift+P) |
| 4 | Run (Alt+Shift+Q), Area (Alt+Shift+A), Length (Alt+Shift+L), Count (Alt+Shift+C), To scale, Pin (N) |

`#rail` keeps `.tool` buttons with `data-rail`; each tool now has its own button (today some share one). The tooltip on the PC gives name, key, and Revu's name where it differs: "Run, Polylength in Revu   Alt+Shift+Q". Nothing is lost:

| Has no button of its own | Where |
|---|---|
| Retype | Text in hand: "New text / Retype" in the bar; key W stays Typewriter (text with no box) |
| Signature | Symbols panel, first row; key X; Markup menu |
| Stamps, saved tools, tool sets | Symbols panel; keys 1 to 9 |
| New sticker | Snapshot (G) and "New sticker" in the Symbols panel: the same tool `snip` |

- PC strip: 44 wide, buttons 36 x 32, no words, 14 px between groups with a line in the middle.
- iPad lying: 118 wide, two abreast, 50 high, icon 23 over the name (11). Left-handed: Settings > "Tools: right / left" (`prefs.toolSide`) swaps `#rail` and `#side`.
- iPad upright: two rows of 12 under the drawing.
- Pressing the tool in hand again puts it down (today's rule for the keys).

### 4.4 Phone dock

Six places of 55 high: five own tools and **All tools** (`grid`, always last). First time: Select, Cloud+, Callout, Length, Pin (`prefs.dock`, tool ids). All tools comes up from below over a dimmed drawing, 6 x 4 in the order of 4.3; a tap takes the tool and closes it; **holding one** (0.5 s) offers "Put it in the row in place of …" with the four that can go (Select stays). A tool in hand that is not in the row stands in the last own place while it is in hand.

Relatives, as words in the options row, so that one step reaches them without All tools: Length Run Area Count · Cloud Cloud+ Callout Text · Line Arrow Polyline · Box Ellipse Polygon · Pen Highlight Eraser · Select Lasso (only when something is picked).

Lying down (height <= 500): the dock is a column at the right, 62 wide, six places; the options row lies at the bottom of the drawing.

### 4.5 Left strip (`#side`)

Files, Sheets, Layers, Symbols, Properties, Measurements, Find, a rule, **Overlay**; Settings at the bottom. PC: 36 x 36, tooltips. iPad: 58 x 54 with names (Measurements is "Measure" there; the names the code uses are in the plan). Each button opens its panel, or closes it if it is open; the open one is tinted. Overlay is a switch: no overlay yet: starts one; otherwise shows or hides all overlays, tinted while they show. The phone has no strip: these are in its menu.

### 4.6 File tabs (`#tabs`)

PC 34 high above the drawing; iPad 48 high as the top row (menu button `#btn-more` 60 wide, tabs, `+`, Export at the right end). A tab: dot while `app.doc.dirty` (the same flag that lights Save today), name, cross (44 wide on touch). The name in the current tab is `#doc-name`. `+` opens the file picker. Too many: the row scrolls sideways and the current one is brought into view. Middle click closes. When the current tab is closed, the one to its right shows, else the one to its left, else the start page (`#home`).

- Tabs are kept in `prefs.tabs` (ids) and come back at the next start; `prefs.tabsSince` has the time each was opened.
- Two that are open under the same file name say when each was opened ("opened 14:05", to the second if that is the same minute): on the tab, in its tooltip, in the list behind `#btn-tabs` and under Files. Nobody else has it.
- The dot says where the changes are missing. From a file: "Changes that are not in the file yet". Never had one: "Changes that are not in a PDF yet". A PDF that cannot be written to: "This PDF cannot be changed: the markups are only in Redline". Under Files a closed drawing has it as well. Undo or Redo back to what is in the file takes it away.
- **Closing a tab asks nothing and loses nothing**: the drawing and its markups stay on the device, under Files. The first time, a short word: "Still under Files, with its markups." If it came from a file that does not have the last changes, it is said every time, with a button: "Still under Files. Its PDF does not have the last markups yet." **Save**. Several closed one after another, or with "Close the others", are in one message. Save brings the drawing into view, saves it by all the rules of an ordinary Save and puts everything back as it was; if it could not be saved, it stays in view with what was said about it.
- **Closing the Windows program** while files of open tabs lack the last changes asks once, in one box that names them: "Save before closing?", **Save all** (one: **Save**), **Close without saving**, **Go back**. Redline has the markups either way. One that cannot be saved keeps the window open, with that drawing and the reason in view. Drawings that never had a file are not asked about. Windows shutting down, a setup and `--quit` ask nothing. The program says that it can wait for the answer (`ask`, in `desktop/Window.cs`); 0.7.0 does not say so, and closes as it always did. Closing the window of a browser asks nothing.
- Several PDFs dropped or picked at once open a tab each. A tool set (`.btx .bpx .redlinekit .json`) goes to Symbols as today.
- Phone: no tabs. A tap on the heading opens Sheets; the menu has Files, with "Open now" above "On this device".

Underneath stays **one `app.doc`**; `tabs.js` swaps what is behind it, as `round5/code/measure/patch-proto.py` tried: the drawing on screen plus two kept ready on the PC, plus one on touch; older ones are opened again from the store. View, sheet, undo and redo belong to each. The memory of a page is freed since 0.6.1.

### 4.7 Status bar (`#status`)

| | PC 30 | iPad 44 | Press |
|---|---|---|---|
| Sheet | `#btn-prev` **E101** Lighting layout 2 of 6 `#btn-next` | the same; upright without the name | `#btn-pages` opens Sheets |
| Zoom | - 97% + `#btn-fit` | 112% `#btn-fit`; upright only fit | the figure: 25 to 800 %, fit page, fit width, actual size. 100 % is `viewer.actualSize()`: `Math.round(view.scale * 75)` % |
| Prompt | tool name in 600, then **what comes next** | without the tool name | |
| Snap | "Snap F3" and seven switches, 26 x 24, tinted when on | "Snap on" with the marks that are on; upright without marks | word: on or off. iPad: opens a list with the switch, the seven kinds and Level and upright |
| Scale | Scale 1:50 | the same | opens Measurements |
| Cursor | X 15.10 m Y 7.30 m, from the sheet's bottom left, in sheet scale | | |
| Paper | 841 x 594 mm | | |
| Markups | "Markups", tinted while open | "Markups 8 ^" | opens or closes `#table` |

The **prompt** is `#hint` (same id, same `app.ui.hint()`), moved here on PC and iPad; on the phone it is a dark plate at the top left of the drawing. It says the next step, never the last one: "Click the first point.", "Click the second point. Tab for the next snap, Esc to stop.", "Drag a box, then tap for the note", "Tap each one. Done when finished.", "Slide to the second point, then lift". On touch say tap and lift, on the PC click. Today's `TIPS` and `.tip` texts in `ui.js` are the source; they leave the bar. `#toast` stays on the drawing.

`app.ui.hint(text)` shows a next step. `app.ui.hint(null)` goes back to the first prompt of the tool in hand; `#hint` is hidden only without a drawing, and on the phone also while Select is in hand and nothing was said. `#hint` holds the prompt alone; the tool name is an element beside it.

A state worth knowing takes the place of the snap word: "Reading lines…", "A picture, no lines to snap to", and for `failed`: "The lines of this sheet could not be read". Unknown scale: "Scale not set" in `--danger`.

---

## 5. On the drawing

### 5.1 Snaps (`snap.js`, `snap-lines.js` from the trial)

Seven kinds, in this order: Endpoint, Midpoint, Intersection, Centre, Quadrant, Perpendicular, Nearest. On at first: all but Quadrant and Nearest. Marks are the trial's shapes in `--snap`, line 2.6, white line 5 behind; 16 px on the PC, 20 on touch. Name tag 14 px right of and below the cursor, white on `--snap`, 13/600. Reach: mouse 12, Pencil 14, finger 26 px.

- Works for Length, Run, Area, Calibrate, To scale, Line, Arrow, Polyline, Polygon, Box, Ellipse, and for dragging their ends. **Not** for Cloud, Pen, Highlight, Eraser, Text.
- It catches the lines of this drawing and the markups on it, not those of an overlay (the trial reads `app.doc.pdf` only). While an overlay is on, the snap list says so: "Snaps to this drawing, not to the overlay." The one exception is Match points (5.4): there the first point of a pair is caught on the lines of the overlay, where they lie at that moment, and the second on this drawing. No drawing tool has to have been in hand before
- Single strokes in a row are one line with dashes, or things that stand in a row (battens, tray, piers): the PDF does not say which. One line: all under 8 pt; long and short in turn as CAD's dash dot lines have them; or even strokes up to 40 pt when the sheet proves the pattern (lines with that dash and gap end within a dash at three places). Everything else stays as drawn, each stroke with its two ends and its middle: an end too many is better than one that is not offered.
- Six or more parallel lines, evenly apart, that go on across are a hatch, and give way to other lines close by. The two sides of a wall, drawn piece after piece, only go to and fro: they are no hatch.
- A circle plotted as short lines is a circle. A figure whose corners turn by more than 17 degrees and stand out by more than 0.2 pt (a column with twelve sides) has its corners and middles, and its centre.
- F3 on or off (next match only while there are matches to go through: the Find bar is on the drawing, or the Find panel lists some). Tab: next snap near the cursor. Alt held: no snap. F8: Level and upright (`prefs.snap`, today's setting).
- Keep the trial's click, click: a click at one end, the line follows, a click at the other. Dragging still works.
- Drop the trial's floating `#snapbox`, `#snapswitch`, `#snapmore`; the status bar has the switches, filled from `app.snap.kinds`. `#snapmenu` becomes the iPad's list in `#pop`. Green `#0a8f3c` becomes `--snap`.

### 5.2 The live reading

For Length, Run, Area, To scale while drawing or dragging an end: a white plate, 28 high (36 on touch), 1.5 px border and figures in the measure's colour, on the middle of the line and 8 px off it: **`□ 3.74 m □`**. The mark at each side is the kind of snap that end stands on, in green; **an end that is not on a snap has no mark**. That is the proof that the size was taken from the drawing. Run: total, ends of the last leg. Area: the area. Figures from `fmtLength` as today.

While the plate or the magnifier shows, the draft (or the markup whose end is dragged) is drawn without its own figure. It comes back when the finger or the button is lifted.

### 5.3 Magnifier (touch)

Holding the finger still 0.25 s, or starting a drag with a snapping tool, opens it: round, 148 across, 2.6 times, 46 above the finger; beside it near the top of the screen; always 12 px inside the edge. At its lower edge the plate: name of the snap on green, then the reading. While it is open the plate on the line is away. Lift to place. A tap without holding places at once, snapped. It opens in Match points too; the drawing that is not aimed at is paler in it. An overlay is shown in it as it lies, turned and cut as on the sheet. Pencil: no magnifier; the tag and the plate as on the PC.

### 5.4 Overlay (`overlay.js`, `overlay-keep.js`, `overlay-fit.js`, `overlay-pdf.js`)

**Starting**: Overlay in the strip, or Document > Overlay another PDF. A list: open tabs first, then "On this device", then "Choose a PDF…". It lines itself up, and the bar comes. Up to four.

**The bar** (`#overbar`): PC 44, iPad 60, phone two rows of 48 (in place of the options row while Select is in hand). Left to right:

1. eye (show, hide); colour, 26 square (a click changes it); name over what happened, with a dot: green "Lined up by itself", amber "Lined up by 14 words only. Check it.", red "Could not line this up", grey "Not lined up yet" (it was stopped), green "Matched by hand" (the lines meet: no corner of the sheet is out by more than half a millimetre on paper), amber "Placed by hand. The lines do not meet." (phone: "By hand. The lines do not meet."), grey "Placed by hand" (too few lines to tell, or a regular grid or the rows of a schedule, which fit as well a bay or a row further on, or placed before 0.7.1), grey "Not on this sheet"; amber "This sheet has changed. Line it up again." (on a phone the first sentence, the button beside it says the rest); amber "This sheet may have changed. Check its place." (Redline 0.7.0 or older, still open in another window, has taken out, added or turned sheets of a drawing with an overlay: it knows nothing of overlays, so the place may be on the wrong sheet); amber "It is another PDF now. Check its place." (Choose the PDF again was given another one: it lies where the last one lay, and what was said of that one's fit is no longer said); grey "The sheet it was on has gone"
2. Overlay mode: Fade, a slider in the overlay's colour, 0 to 100, first 80. What changed mode: the key, "Only in this drawing" blue, "Only in the overlay" orange. Until the sheet is in these colours "Comparing…" stands in its place
3. segment **Overlay | What changed**
4. Line up: Match points, Drag it, Line up by itself again. By hand, the bar shows the prompt with Undo, Cancel, Done, as in the trial. With the mouse it says "Click", elsewhere "Tap". While it lines up by itself the button stays in use: it takes over by hand, or stops it (Stop, or Esc)
   - After each pair the lines close by settle the place, also with a small error in size or turn, and the bar says how good it is: "Matched: the lines meet", or "The lines do not meet yet. Zoom in and match once more." with Match points still in hand. Green is said only when it is so to half a millimetre on paper at the far corners. A scan has no lines to read; there the pictures are compared
   - A point that caught nothing says so and has a dashed mark
   - Dragged, it clicks in when the lines close by meet. The arrow keys place it to a hair and never click in; the words follow
5. "…": Its own colours or one colour; On top or under; How strong this drawing is; Another page; Add another PDF; Move up; Export with the overlay
6. x takes it off, with "Undo" in the toast. Undo and Redo do the same as long as the drawing is open

**When it is green by itself** (`overlay-fit.js`): the walls lie on each other, without the strips of the sheet for the title block, the legend and the notes. Of a sheet plotted in the middle of a much larger page that is the drawn sheet, not the page. And both the level walls and the upright ones do: two halves of one floor share their rows, wherever along the house they are laid. If only the frame, the notes or one of the two meet, it is amber. The words by hand ask the same: "The lines do not meet" is not said of a place that would be green by itself, and "Matched" not of two halves.

Two or more: chips with colour and short name come before the name, the current one tinted; everything after them belongs to the current one.

**Colours**: `INKS` in the trial becomes `['#ce5400', '#0891b2', '#db2777', '#16a34a']`. This drawing keeps its own colours. `changesOf` in `viewer.js`: same = grey, only here = `#0060be`, only in the overlay = `#ce5400`, instead of blue and red, because red is what the person marks up in. Both must hold as `multiply` on white.

**What counts as changed** (`changesOf`): a dot is new when it is darker than on the other sheet, on any ground: a black board on a grey floor as much as on white paper. Two rules, and either is enough. (1) After the other sheet is pushed by up to one dot to where the surroundings fit best, it is still clearly lighter, and has no line of its own there (a pale hatch line under something black is none). So two issues out by half a dot, or a wall drawn thick on one and thin and grey on the other, stay grey. A line is what is no wider than a wall, 6 points of the sheet (200 mm at 1:100), at every zoom; anything wider is a floor. (2) The plain difference counts, less what the way the two sheets lie explains. That is read off the edges that both have in the same place: nothing where they lie on each other to a hair, more the further they are out or the heavier the lines of one are. Edges that differ because something has changed there are not taken for a sheet that lies badly. This is what shows a figure that became another, and a fitting on a hatched ceiling. Over both: a wall that is only paler or thinner on one of the sheets is no change, whatever the two rules say. That is a line, level or upright, 24 points long or more, in the same place on both, with the same difference all along. If the line goes on past the dark part on both sheets, something was laid on it, a fitting on a ceiling grid, and that is new. A wall aslant has only the two rules, and is coloured where the rest of the two sheets lies exactly. How dark is compared, not the colour: a line that only changed its colour may stay grey.

**Thin lines**: an overlay is as strong as the drawing's own lines at every zoom, at rest and while it moves. Each one has up to three pictures (`overlay-draw.js`): the whole page once and for good (`base`, up to 4 million dots, for lining up and the magnifier), the whole page in the dots of the screen as it is in view (`fine`), and the sharp part when zoomed in (`detail`). Only the last two are shown when they are there; `base` alone, made smaller by the browser, has thin lines of a tenth of their strength. Two dense sheets still share the room of `memory.js`.

**Compare**: The line "Compare with another revision" stays in `#btn-more` with its title and starts the overlay in What changed mode. In the PC menu Document the same entry is called "What changed". `app.compare` and `#comparebar` stay in the code for `carry.js` and the tests (`layers`, `carry`, `on-top`, `report-more`); only the way in is new.

**Undo**: laying one on, taking one off and a new place (by hand, by itself again, another page) are steps, in one row with the markups. Fade, colour, order, hidden, on top or under and the strength of this drawing are not: they are how it is looked at, and one that comes back has them as they were. None of it makes the drawing "changed". The PDF of one that was taken off stays until the drawing is closed.

**When the drawing gets other pages** (`overlay-keep.js`): a newer copy is opened, "Open the file" beside a copy with unsaved work, markups are brought to a new revision, a backup comes in. What each sheet draws is compared. The same: the overlay stays where it was, also on a sheet that was moved, turned or cropped. Changed: it stays in its place with the words above, and the toast says "Page 2 has changed: line up the overlay there again." with Show. Gone: it stays in the list. A backup and the drawing here keep the overlays of both, and of one that both have the newer. The PDF of an overlay is only cleared away when no drawing on the device, no open window and no step of Undo needs it.

**In the file.** Save keeps the overlays that a file came with. One that cannot be put in again (there was no room for it when the file was opened, its PDF is no longer on this device, nobody gives its password) is not taken out unasked: Save says so and offers *Save as a new file*, *Save without the overlay*, *Cancel*. Where the window of Windows comes next (Save as, a new file in place of one that somebody has changed, no link to the file) it is asked before that, with *Choose where to save* and *Cancel*, and not again after it: a file that is chosen there is emptied at once, also when it is the one the drawing came from. The drawing remembers which ones its file has (`overIn`). Opening the file once more, with nothing unsaved on the drawing, fetches them. If the PDF cannot be put together at all, Save says that, and not that another program has the file open.

**Left half-way**: another tab or sheet while a PDF is opened, a page is chosen or it is being lined up: it goes on by itself on that sheet of that drawing when it is in view again. After the browser has ended the app in the middle of it, only on Show.

**Export**: a normal export leaves the overlay out and says so in the Export box ("The overlay is not in the file"), with a further choice there, "With the overlay": behind each sheet that has one a page more, the overlay in a layer of its own. Opened in Redline again those pages are off and the overlay is an overlay, from its own PDF where the device has it, else from what is in the file; what somebody has written on such a page goes to the sheet. Save puts the overlay back into a file that came with it, and into no other; also while it is being lined up once more: then it goes in where it lies. With the overlay on sheets where it is not lined up, or was placed by hand and the lines do not meet, the export names those sheets.

### 5.5 What lies on the drawing

On the phone `#btn-fit` floats (46, bottom right), and so do `#btn-prev` and `#btn-next` (46 each, a pair, bottom left; not when there is one sheet; not drawn in the pictures). `#polybar`, `#carrybar`, `#comparebar`, `#findbar`, `#linkback`, `#layerchip` keep id, content and place, and take the new colours. They sit above `#overbar`, `#table` and the dock without extra work, because those are regions and not laid over the stage. A message (`#toast`) stands above all of them that are at the bottom, never behind or over a button: `--polybar`, `--message` and `--chip` in `app.css`.

A press on the drawing takes the cursor from whatever had it, a button of the bars or the field of a docked panel: the next key is for the drawing. On the phone a markup is picked without the sheet moving under the finger.

### 5.6 Dark drawing (`dark.js`)

Asked for on 24 December: the sheet itself dark, light lines on a dark ground as in AutoCAD. It is a switch of its own, **Dark drawing**, apart from light or dark of the app (section 2): PC menu View, `#btn-more` on iPad and phone, and Settings under "Appearance". Off at first. Kept on the device as `prefs.darkSheet`; a restored backup leaves it as it is. It is only a way of looking: exports, prints, reports, cut stickers and saved files are the same with it on or off.

**The sheet.** Tried on real sheets: a plain negative washes red out to pink, and turning lightness (r + 255 - max - min) keeps red red but turns black words white on boxes that stay bright yellow. Built is a table of colours that goes by contrast, the measure of whether something can be read: what stood out from white paper stands out as much from the dark ground `#1e2228`.

By contrast alone, though, yellow, cyan and lime all but vanished in the first try (`map()` in `trials/dark-map.mjs`): on white their colour makes them seen, not their contrast, and that is lost on a dark ground. On 262 real sheets 1 of 100 dots of ink went under a contrast of 2, on the worst 30. So since 0.7.1 the rule is `table()` in `dark.js`:

- a dot of the sheet is ink on paper: how much of it (1 less its smallest part) and which ink. The pale edge of a thin line, a pale fill and the line itself are the same ink, more or less thick, and stay so on the ground. Nothing jumps between neighbouring colours
- the contrast an ink has on white (1 to 21) sets the contrast it gets on the ground (1 to 16), the middle lifted a little (`.3 · sin`), because light on dark looks weaker than dark on light
- a strong ink gets at least 4.5, even one as light as the paper (`SHINE`); the darker ones of the same hue close up above it, in their order. Not more than 4.5: the black words of the paper are white here and have to be read on a fill of it (`MOST`)
- half a dot of a coloured line is laid a little thicker than half, so that 0.25 pt at whole-page view holds 3
- hue is kept, and so is how far an ink is from grey, as far as so light a colour can be: the dull blue wires of a lighting plan stay blue beside the grey plan under them (94,103,175 is 146,155,236, not 158,160,175)
- pale fills are the thin ink and stay quiet; greys lean to the ground; nothing gets less contrast than the first rule gave it

| On white | #ffffff | #000000 | #ff0000 | #0000ff | #ffff00 | #00ffff | #00ff00 | #cccccc | #808080 | #009900 | #ffffcc |
|---|---|---|---|---|---|---|---|---|---|---|---|
| On dark | 30,34,40 | 255,255,255 | 255,71,71 | 188,188,255 | 140,140,0 | 0,151,151 | 0,158,0 | 73,76,81 | 141,143,146 | 21,172,21 | 61,64,29 |
| Contrast to the ground | 1 | 16 | 4.7 | 9.0 | 4.5 | 4.5 | 4.5 | 1.9 | 4.9 | 5.3 | 1.5 |
| Black words on it, by the table | 16 | | 3.4 | 1.8 | 3.6 | 3.6 | 3.6 | 8.6 | 3.2 | 3.0 | 10.8 |

Black words on any fill they can be read on (5.25 or more on paper) keep 3 or more. Lost ink on the real sheets: 0.02 of 100 dots, on the worst sheet 1.2 (pale pinks, as weak on white). Strong colours, red and middle grey are about equally light here: side by side they are told apart by their hue, as on a CAD screen.

**Words on a strong fill.** By the table alone the red words of a yellow note or the blue ones of a cyan one came out as light as the note and were gone (1.1 to 2). So what lies on a strong light fill keeps its own colour and only gets darker with the fill, as if less light fell on it (`onFills`): red words on yellow 2.8, blue ones 4 and more, black ones 5.9. On every such fill, salmon, peach, pink and brown too, black is black (3 or more, nearly always over 4) and any other ink stands out as it does on paper, or 3 to 1 if that is more: where dimming alone does not do that (red on salmon) it is darker still. Not reached: a magenta or orange line on yellow, cyan or lime (about 1, only its hue tells it apart), red on light green or peach (1.8 to 1.9), black words of 6 pt at 100 % on a mid-dark fill (2.4 to 2.7; zoomed in 3). Black is not washed over with the colour that the table adds to a fill. It is found in the finished picture: the flat fills first, then dot by dot the ink that has a fill on both sides, across or up and down, not more than 64 dots apart (`REACH`). So the frame of a note goes with the paper, a line or a word that goes on over the edge is seen on both, and what is in view or not makes no difference. With the paper go also: a line or a wall that leads from one fill to the next, what crosses a mere line in a strong colour, and what is lighter than the fill, such as the edges of white words. Something solid on a fill and more than 64 dots wide and high takes the colour of the table; it can be read in either.

64 steps for each of the three parts in one `Uint32Array` (262,144 entries, made in about 80 ms when first needed). Laid over the finished picture in strips of 256 rows with a pause for the browser between strips: under 150 ms for 8 million pixels on the PC (about 40 on a sheet without strong fills, 50 to 140 on real sheets with them), no strip over 50. It is the last step of `renderInto`, after What changed has been mixed, on the hidden canvas, so that no white sheet flashes up. The stage behind the sheet and the sheet while it loads take the ground colour too.

**Lines keep their strength** (white and dark). The browser smears a picture that lies between the dots of the screen or was drawn for another size, and a thin line loses half of itself. So the sheet lies on whole dots at rest and while pushed along, the sharp part is cut on whole dots, and the whole sheet is drawn anew when the room for it changes and it is in view as a whole.

**Photos stay photos.** `page.render({ recordImages: true })`, asked for a dark sheet only (it makes a full sheet a third to a half slower to draw, so a white one that is made dark for the first time is drawn once more), says where the pictures on a page are (`page.imageCoordinates`: for each picture three corners as x, y in parts of the canvas from 0 to 1, y down; tried with this pdf.js. The page remembers them from its first full drawing until `cleanup()`, so they are read after the whole-sheet picture, not after a sharp one). Pieces that lie edge to edge and go equally far count as one (drivers cut photos into bands); what only overlaps or touches is judged by itself, so a photo on a plan as large as the sheet stays and the plan goes dark. One that covers at least 0.4 % of the sheet is judged by what is in it (`isPhoto`), on the whole-sheet picture. Paper is the one light tone that much of the picture has: white, or the grey or yellow of a scan. A drawing is thin lines on it, so next to nearly every dot there is paper: it goes dark. In a photo there is none next to a third of the dots or more, and these have many tones; a thing before a plain wall takes less room, but has more tones than the ink of any drawing. A logo and a plan with coloured rooms have flat fills of a few tones: they go dark, in their hues. What is dark already stays. White round a photo is not of it: a white frame goes dark with the sheet, and one that lies askew, on the page or in its own white box, keeps its shape (`pts`, its corners). It is settled once per sheet from the whole-sheet picture and used for the sharp one as well, so that nothing changes colour when zooming.

**Markups** keep their own colour if it can be seen. For every part of a markup the ground is its own fill if that is solid (opacity .6 or more) and not white, else the dark sheet. If its contrast to that ground is under 3 to 1, the colour comes from the table instead. So red stays the red that was picked, black lines and words turn white, a yellow note with black words stays as it is, and a white fill (Retype, cover) becomes the dark ground. The picker, the options and what is stored still have the true colour. The highlighter and the marks of Find are laid on with `screen` instead of `multiply`. Symbols in Design go through the brightness-turning filter (an SVG filter as `tintFilter` has it); photos and coloured symbols do not.

**Overlay.** Its canvas goes through the same table on pure black, with the same step for words on a strong fill, and is laid on with `screen` instead of `multiply`. One in a single colour is laid a little thicker on dark (`THICK` in `overlay-draw.js`): light lines of half a dot look thinner than dark ones. The two colours of What changed go through the table with the sheet. Both can be read (4 or more on white, 5 or more on dark) and stay apart, from each other and from the grey of what is the same, for people who see no red, no green or no blue (`tests/dark-test.mjs`); the keys name them by their colour and in words.

**Small pictures** in Sheets go dark with the sheet, so that `copySmall` can go on using what is there. The magnifier shows what is on the stage. Turning the switch goes over the picture that is there at once (to dark) and draws the sheet anew behind it; kept pictures are dropped. It does not read the sheet again.

---

## 6. Panels and boxes

### 6.1 One host, two ways to stand

`openSheet(title, body, { wide, onClose, panel })` stays the one door, and `#sheet` stays its id and place in the page (a child of `body`).

- **`panel: 'sheets'` on PC and iPad**: `#sheet[data-dock=side]`, fixed exactly over an empty grid column: `left: strip; top: under the bars; bottom: status; width: var(--panel-w)`. `#app[data-panel]` opens that column. No veil. `role="complementary"`.
- **no `panel`, or any on the phone**: `data-dock=box`, as today: in the middle over a veil; on the phone from below. Except Layers: on the phone it stays today's `#layerpanel` on the lower half of the drawing, without a veil, and a switch never closes it.
- A box opened while a panel is docked: move the panel's `.sheet-card` into a waiting element **in the same column** (it stays visible under the veil), remember its `onClose` and scroll place, and put it back when the box closes.

**Three guards must change, or an open panel will jam the app** (found by reading):

| Where | Today | Must be |
|---|---|---|
| `keys.js:183` | any open sheet swallows all keys | only a box does. With a panel docked the keys work, unless a field has the cursor |
| `scales.js:543` | an open sheet counts as "hand is busy" | only a box |
| `main.js:968` | the update waits while a sheet is open | only a box |

Give them `app.ui.boxOpen()`.

**Closing.** `closeSheet()` closes the box if one is open and gives the panel back. Only when no box is open does it close the docked panel. It never closes both. `closeSheet({ soft: true })` closes a box and never a docked panel; on the phone everything is a box, except Layers (above). `showDoc`, `openBytes` and every pick in a panel use soft. `openSheet` without `panel` never closes a docked panel; with `panel` it takes the place of the one that is open.

**The focus.** A box that opens takes it, so that Tab begins in the box; all that lies behind it, the docked panel under it included, is `inert` until it closes, and then the focus goes back to where it was. The message on the drawing is not, and neither is what the box was opened beside (`beside`: the row of tools on the phone). The start page does the same when it lies over a drawing; on the PC the menus above it stay. A small list takes the focus only when it was opened with a key. A bar that is drawn anew keeps the focus on the same button.

`prefs.panel` is written only when the person opens or closes a panel (strip, key, menu row, x), never when code closes one. Esc in the empty field of a docked panel closes that panel; anywhere else Esc closes no panel.

Turning the device or another look does not rebuild an open panel or box: what was typed in it stays. A panel under a box comes back after it, also when the look has changed meanwhile.

Code of a panel keeps its own elements in variables and does not look them up through `#sheet`, and asks `app.ui.panel === name`, not `!sheet.hidden`, because the panel is parked elsewhere while a box is open.

### 6.2 What is in each panel

Panel 236 wide on the PC (drag its edge, 200 to 420, `prefs.panelW`), 300 on the iPad. Heading 34 / 48: name, its actions, x. A find field under it where there is a list. Which panel is open is kept (`prefs.panel`); **at first none is**, so that the drawing has the room.

| Panel | Content, from today's code |
|---|---|
| Files | "Open now", "On this device" (name, pages, markups, when; a bin with a question), Open a PDF, Back up or restore. `#home` stays as the full page when no drawing is open and on the phone |
| Sheets | `pagesSheet()`: find field; rows with thumbnail 96 x 68, number, name, count; grid or list (`prefs.pagesView`). `+`: Add a PDF, Blank page. "…": Turn, Earlier, Later, Pull out, Delete (`app.pagesTool.toolbar`; the buttons keep their words, tests press them) |
| Layers | the Layers panel of today, all of it, now docked: Hide the background, Only the background, All on, Back to how it was, find, On this page / Whole drawing. `#layerpanel` keeps its id and its content |
| Symbols | the tray: search, Markup / Design, My tools, signature, stamps, groups; New sticker, Picture, Symbol set, Add legend, Edit |
| Properties | **what the bar has no room for**: comment, name and date, status, replies and history, layer, measured values (length, area, round, count), Put it back. Nothing picked: the count of what is on this sheet |
| Measurements | the Drawing scale box of today: facts, 1:n chips, other scale, this page / every page, Measure something known, Check every sheet. Above it the totals on this sheet: runs, areas, counts by name |
| Find | the word, the matches; `#findbar` steps |

Boxes stay boxes: Export, Settings, Shortcuts, Back up, Report details, the Markups sheet with its reports, Pin, Signature, Calibrate, Bring markups, Replies, questions. Calibrate has mm and m beside its figure (`.seg`, the one last used is chosen, one that is typed counts before it), says under the field what scale it comes to, and asks before it takes one outside 1:1 to 1:5000. New in Settings: Tools right / left, and the seven snaps with Level and upright (`#set-snap` keeps its id).

### 6.3 The drawing must not jump

- One `ResizeObserver` on `#stage` calls `viewer.resized()` (today only a resize of the window does). In the trial: 0.53 ms a call, 39 calls while a panel was dragged for 40 frames.
- If the whole sheet was in view it is fitted again. If zoomed in, scale stays, and `view.tx`/`ty` change by as much as the stage's left/top edge moved, in the same frame. Without this the drawing moved 280 px in the trial.

### 6.4 Markups table (`#table`, new `table.js`)

Filled from `app.report.gather()`; redrawn on `change` at most once a frame, only the rows in view (the trial: `gather` 2.4 ms for 2,000 markups). Default height on the PC 243 = bar 36, head 25, seven rows of 26; drag its top edge; `prefs.table` keeps open and height. Closed at first.

Bar: Markups and how many | **All sheets / This sheet** | Filter (any word in the row) | Made by (anyone, here, from Revu, each name) | Status | Add legend, Excel, Site report | close.

| Column | Width | From | |
|---|---|---|---|
| Subject | 122 | tool icon, `app.report.kindOf(m)` | |
| Sheet | 68 | `app.sheets.short` | |
| Comments | rest | `app.report.wordsOf(m)`; count: its name; pin: note and "2 photos" | |
| Measured | 92 | `app.report.measureRow`, right-aligned, DIN | |
| Author | 104 | `app.report.authorOf(m)`, which already gives the name in Settings for own markups | |
| Date | 158 | `m.made` | **own markups have none today**: step 1 sets it wherever a markup is born, a copy included, with `madeNow()` from `shapes.js`, which gives `D:YYYYMMDDHHmmSS+hh'mm'`. `pdf-export.js:375` already writes it. Older ones: empty |
| Status | 116 | `app.statusFor(m)`, for pins and markups alike; with a sign, never colour alone | a click changes it (`app.setStatus`) |
| Colour | 72 | 14 px square | |
| Layer | 112 | `m.oc` | only markups that came from Revu carry one. Read only |

A click picks the markup and goes to it (sheet too); double click zooms to it; a pick on the drawing marks its row and scrolls to it; Shift and Ctrl pick several; a head sorts; Delete deletes; right-click as on the drawing. iPad: rows 44, columns Subject, Sheet, Comments, Measured, Status, first height four rows (not drawn; to be judged when built). Phone: `#btn-list` opens today's Markups sheet.

---

## 7. Right-click and hold

New. `tools.js:702` prevents `contextmenu` today; that stays. `menu.js` has listeners of its own on `#stage` and opens `#menu`. PC: right-click. Touch: hold still 0.5 s with Select (with a drawing tool, holding is the magnifier). Moving more than 8 px calls it off. Rows 28 on the PC, 44 on touch. It picks what it is opened on.

| On | Rows |
|---|---|
| A markup | Edit text · Status › · Copy, Cut, Duplicate · Bring forward, Send back, To front, To back · Save as my own tool · Properties · Delete. A count: Add more, Name. A length: Calibrate from this. From Revu and changed: Put it back |
| Several | Line up › · Group, Ungroup · Copy, Cut · Delete |
| The sheet | Paste here · Text, Cloud+, Callout, Pin here · Measure from here (starts Length with its first point here, snapped) · Fit page · Layers, Drawing scale |
| A link | Go there · Copy address |
| A tab | Close, Close the others |
| A sheet in the panel | Turn, Earlier, Later, Pull out, Delete: for that sheet, not only for the one in view |
| A row of the markups table | picks it, then the rows of a markup |

Cloud+ here takes the tool and shows its prompt; the cloud itself has to be drawn.

---

## 8. Nothing is lost: today's "…" menu and buttons

`app.ui.addMore` stays and gets new fields (they are in the plan). One entry can be both the line in `#btn-more` and a row in a PC menu: 'file', 'edit', 'view', 'document', 'markup', 'measure' or 'help'. There it can have another name and do another thing, as the table shows. The PC menus and the touch list are built from the **same** entries; what only the PC menus have (Undo, Copy, Zoom in) stays out of `#btn-more`.

**`#btn-more` keeps opening `#sheet` with `.choice` rows and the very same titles**, in every look (tests press it, also at 1180 with a mouse, where the button itself is not shown). On touch it is the menu button.

| Today | PC | iPad | Phone |
|---|---|---|---|
| Markups and report | Markup > Markups table (Alt+L); Site report | status bar; menu | heading button |
| Legend with counts | Markup > Add legend; table bar | table bar, Symbols, menu | menu, Symbols |
| Find text | field at the top; strip (Ctrl+F) | strip | menu |
| Layers | strip; View > Layers | strip | menu |
| Show links on this page (only if there are any) | View > Links on this sheet | menu | menu |
| Drawing scale | status bar; strip; Measure > Drawing scale | status bar, strip | menu; "More options" of a measuring tool |
| Go on checking (n left) (only if so) | Document | menu | menu |
| Compare with another revision | Document > What changed (overlay in that mode) | Overlay; menu | menu |
| Bring markups to a new revision | Document | menu | menu |
| *new* Overlay another PDF | strip; Document | strip | menu |
| Text to Word | File | menu | menu |
| Back up or restore | File; Files panel | Files, menu | menu |
| Keyboard shortcuts | Help (F1) | menu | menu |
| *new* Dark mode | View, with a check mark; Settings | menu; Settings | menu; Settings |
| *new* Dark drawing (5.6) | View, with a check mark; Settings | menu; Settings | menu; Settings |
| Settings | strip, bottom (Ctrl+K); File | strip | menu |

The rest of the PC menus: **File** Open, Save, Save as, Export, Flatten into a copy, Text to Word, Back up or restore, Settings. **Edit** Undo, Redo, Cut, Copy, Paste, Paste in place, Duplicate, Delete, Select all, Line up ›, Group, Ungroup, Order ›. **View** Fit page, Fit width, Actual size, Zoom in, Zoom out | each panel, Markups table | Overlay, Links on this sheet, Snaps ›, Level and upright. **Document** Next, Previous, First, Last sheet | Turn, Blank page, Add a PDF, Pull out, Delete page | Overlay another PDF, What changed, Bring markups, Go on checking. **Markup** the tools of groups 1 to 3 with their keys, Signature, Symbols, Markups table, Add legend, Excel, Site report. **Measure** Length, Run, Area, Count, To scale | Drawing scale, Measure something known, Check every sheet | Snaps ›. **Help** Keyboard shortcuts, version.

Today's top bar: Files -> `#btn-files`: PC the Open button, iPad the Files button of the strip, phone the menu. Name -> tab. Page -> status bar (phone: heading). Undo, redo -> bar (phone: heading). List -> status bar (phone: heading). Save -> PC bar (not on the iPad, 4.2). Export -> PC bar, iPad tab row. On the phone Files, Save and Export are the first rows of the menu.

---

## 9. Ids and classes that must survive

The 27 scripts in `tests/features` find things by these. Keep them, wherever they now stand:

- `#app #topbar #props #rail #stage[data-tool] #layer #base #detail #overlay #fields #found #marks #draft #sel #editor #btn-fit #hint #toast #home #pop #sheet #busy #busy-text #file #file-camera #file-photo #file-kit #file-merge`
- `#btn-files #doc-name #btn-prev #btn-pages #page-label #btn-next #btn-undo #btn-redo #btn-list #btn-more #btn-save #btn-export`
- `#polybar #comparebar #carrybar #linkback #links #landed #findbar #layerpanel #layerchip` and all `.lay-* .carry-* .lnk`
- `#sheet h2 .sheet-head .sheet-body .sheet-card .choice b .rowbtn .seg.wide .btn .btn.primary .page-tile .page-tools .page-list .pages-find .sc-line .leg-row .leg-tick .logo-box .photo-pad .line-in .kit .sym .kit-bar`, `[aria-label="Close"]`
- in `#props`: `.prop .act .act.danger .actions .prop-title .seg .rv .ts-held .leg-title`; `#pop button`, `#pop .chip`; `#leg-title #leg-counts #cal-len #rep-job #set-author #set-finger #set-snap`
  - Fields stay direct children of `#props`. Groups are made with an empty `<i class="prop-rule">` between them, not with wrappers. The first child is always the block with tool or name and lock (`.prop-title`), in every look.
  - The star keeps the text "Save", hidden from the eye only.
  - `app.emit('props', { m, type, props, actions, act })` keeps its five fields and is emitted before `.actions` is put in. For several picked, and for Select with nothing picked, nothing is emitted, as today.
- `[data-id] [data-handle] [data-rail] [data-page]`

`#overlay` is the **markup SVG**. The PDF laid over the drawing is `#over`, its bar `#overbar`. Do not mix them up.

**Checks that will have to change, because the place they check has changed** (known from reading; the run will tell the rest). Who may change which script is in the plan:

| Check | Now |
|---|---|
| `sheets.js:61` text of `#page-label` | "E101 Ground floor… 1 of 3" (phone "E101", then "1 of 3") |
| `first-use.js:119` the sheet named beside `#btn-files` at 390 | at that width there is no `#btn-files`: the button for the sheets is clear of the menu and Undo there, and of Files at 740 |
| `first-use.js:104-118` narrow `#app`; the file name fading out in the top bar | in `layout.js` the size is that of `#app`, not of the window, read by the same `ResizeObserver`; the check of the file name goes to `tabs.js`: a tab row that is too full scrolls. `#btn-files` is still clear of `#btn-pages` |
| `layers.js:43` the More list has gone | check that no `.choice` is left and `app.ui.boxOpen()` is false |
| `layers.js` keeps `#layerpanel` (PC and iPad; the phone: 6.1) | the element is made once, is given to `openSheet` as its body, and in `onClose` is hidden and put back under `#app`, never thrown away |
| `layers.js:51` page beside the panel, `:63`, `:158` the chip clear of `#btn-fit` | still true, now by the column |
| those that expect `#sheet` hidden after a pick in Sheets, Find or Symbols | at PC width the panel stays: check `app.ui.boxOpen()` |
| `safety.js` a photo only Undo knows | close the tab before expecting it to be swept (task 6) |
| `revu-panel.js:152, 243` at widths under 1000 | the look decides now, not the width (3.1); at the four sizes of the tests that is the same, but look at them |

Add to `tests/drive.mjs`: `--ipad` (touch, 1180 x 820) beside `--phone`. Every script then runs four ways: mouse 1180 x 820, mouse 1680 x 950, `--ipad`, `--phone`; and one run of each in `--dark`.

---

## 10. Keyboard

All keys in `keys.js` stay as they are. Changed or new:

| Key | Does |
|---|---|
| F3 | snaps on or off; next match only while there are matches to go through (5.1) |
| F8 | level and upright on or off |
| Tab | while drawing with snaps: the next snap. Otherwise next markup as today, **but only when nothing in the bars has the focus**: today Tab on a button is taken as well, so the bars cannot be reached by keyboard |
| Enter | presses the button that has the focus, as the space bar does. With a shape half drawn it ends the shape, as today |
| Alt (held) | no snap while drawing |
| Shift (held) | the line being drawn goes level, upright or at 45 degrees; nothing is snapped to |
| Alt+L, Alt+U | markups table (phone: the sheet) |
| Alt+T, Alt+X, Ctrl+F | Sheets, Symbols, Find panel; again closes it. Ctrl+F with Find open and the cursor elsewhere puts the cursor in its field, with the old word marked; only from there does it close it |
| Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+W | next drawing, the one before, close the drawing; in a browser tab these stay with the browser |
| Backspace | half-way through a shape: its last point, or with the lasso the last stretch of the loop; held down it goes on, and stops when the shape is gone. Otherwise Delete. In a text it is a letter |
| Esc | in this order, one step at a press: menu or pop-up, box, overlay being placed by hand, what is held down and being dragged (it goes back), half-drawn shape, tool, picked markup, overlay being lined up by itself |
| With the cursor in a field of a docked panel | Ctrl+F, Alt+T, Alt+X, F3, F8, F1, Ctrl+S, Ctrl+Shift+S, Ctrl+E, Ctrl+P, Ctrl+O, Ctrl+K, Alt+L, Alt+U and the tab keys still work, and what is being typed is taken in first; Esc empties the field, then closes the panel. All other keys belong to the field |

F1 lists them from the same table `DEFS`, new ones included.

---

## 11. Who builds what

The files everybody needs are `index.html`, `app.css`, `ui.js`, `main.js`. So one person goes first and alone.

**Step 1, one builder, alone.** `layout.js`; tokens and aliases; the grid with all regions of 3.2, empty ones included; CSS split into one file per region (`frame.css menus.css bar.css rail.css side.css tabs.css status.css panels.css table.css overlay.css snap.css`); `openSheet` with `panel`, waiting column, `boxOpen()`, soft closing, the three guards; `ResizeObserver` and no jump; new icons; `--ipad` for the tests. Today's buttons stand in the new places and work. **The 27 scripts all pass before step 2 begins.**

Files, owners, interfaces and events are in the plan, `docs/superpowers/plans/2026-12-24-redline-0.7.md`. For these the plan wins over this text.

**Step 2, side by side.** Take the new files of the trials as they are and change what this text says. Their changes to existing files are examples: write them anew into today's code, and only into files of your task. `viewer.room` and `viewer.letGo` of 0.6.1 stay. File tabs are built before the overlay, by the same builder, because both change `showDoc`, and the overlay must then be kept per drawing (`doc.over`).

**Step 3, one builder.** Join, all scripts in all four ways, `tools/build-sw.mjs` for the new files (offline), pictures of every look beside the ones here, then a try on the real iPad.

### Done means
- Every line of the table in 8 opened once in each look; no button without a name; no target under 44 px on touch or 24 on the PC; nothing cut off at 1680, 1536, 1280, 1180, 1024 x 768, 744 x 1133 and 390.
- Opening and closing each panel while zoomed in moves the drawing by 0 px.
- With a panel docked: V, C, Ctrl+Z, Delete, F3 all work.
- A length between two wall corners in a test drawing: the plate has both marks, and the figure equals the true size.
- An old drawing with markups opens, looks the same, and exports the same bytes for the markups that were not touched.

---

## 12. What is measured, what is read, what is guessed

**Measured on these pages** (headless Chrome, `parts/probe.py`, `parts/widths.py`): smallest button 24 px on the PC, 44 px on iPad and phone; no bar overflows, no cell is cut, no neighbours overlap; natural widths in 3.3; the drawing gets 1356 x 566 of 1680 x 950 with panel **and** table open, 1002 x 574 on the iPad with the overlay bar, 390 x 603 on the phone. Contrast: text on bars 14.8, quiet text 6.9, white on the tool in hand 8.4, white on the snap tag 4.9, length blue on white 6.7, overlay orange 4.3 (3.2 at fade 80; lines, not text), greyed fields 2.4 on purpose.

**Measured by the trials, not by me**: the figures in 6.3 and 6.4; switching to a drawing kept ready: drawn after about 35 ms, a large one 177; opened again from the store 286 and 844.

**Read in the code**: ids, classes, guards, line numbers, what markups carry. Line numbers are those of version 0.6.0.

**Not tried by anybody**: the whole design on a real iPad or iPhone; "DIN Alternate" on iOS (from memory; if it is missing the system face steps in and nothing breaks); how Safari reports the pointer when a trackpad is attached; 0.25 and 0.5 s for holding; the table on the iPad; the phone lying down. The pages are drawings of the interface, not working code.

## 13. Settled here, easy to change

| Question | Built as | To change it |
|---|---|---|
| Names of tools where Revu differs (Run, Box, Pin) | today's names, Revu's name in the tooltip | `TOOL_NAME`, `DEFS`, tests that name them |
| Overlay in a normal export | left out, said so, a further choice in the box | the Export box |
| Colours of What changed | blue here, orange in the overlay | two numbers in `changesOf`, and the key |
| Side of the tools on the iPad | right, as in the person's Revu | the setting |
| First five in the phone's row | Select, Cloud+, Callout, Length, Pin | hold in All tools |
