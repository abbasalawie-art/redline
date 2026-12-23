# Redline: the new interface, for the builders

The pictures in this folder are the target; this text says what they cannot show. Where the two differ, the text wins.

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

Put these at the top of `app.css`. Dark follows `prefers-color-scheme` as today. The sheet stays white in dark.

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

It is worked out again on resize, turning and change of the pointer. `?look=pc|pad|phone` overrides it, for trying things out. It gives `app.look` (`{ name, pc, pad, phone, tall }`; `tall` = higher than wide) and `app.emit('look')`. CSS keys on `[data-look=…]`; new rules do not use width queries for the choice of layout. The two present ones in `layers.js:214` and `sheets.js:10` read `app.look.phone` instead (a phone lying down is a phone).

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

`PROPS` in `ui.js` stays the only list of what applies to what; the bar draws the fixed places from it. The places in 3 that do not apply are drawn with class `.prop-off` and `disabled`, **not** `.prop`, because tests and `hands.js` look for `#props .prop`. All present classes inside `#props` stay (9). `app.emit('props', …)` goes on letting modules add fields.

The first field is called Line where the thing also has a fill or a text colour, otherwise Colour (today's rule in `LABELS`).

A click on a field opens today's choices in `#pop` under it. Width, Size and Opacity also change with the wheel over the field and with typing a number.

**iPad** (50 high, 46 px targets): `#btn-undo`, `#btn-redo`, tool + lock, then only the fields that apply, star at the right. With something picked: Copy, Delete and "…" (Line up, Group, Edit) in place of the star. Open and Export are in the tab row. There is no Save button on the iPad: a web page cannot write back to the file there (today `#btn-save` is hidden for the same reason).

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

Files, Sheets, Layers, Symbols, Properties, Measurements, Find, a rule, **Overlay**; Settings at the bottom. PC: 36 x 36, tooltips. iPad: 58 x 54 with names (Measurements is "Measure" there). Each button opens its panel, or closes it if it is open; the open one is tinted. Overlay is a switch: no overlay yet: starts one; otherwise shows or hides all overlays, tinted while they show. The phone has no strip: these are in its menu.

### 4.6 File tabs (`#tabs`)

PC 34 high above the drawing; iPad 48 high as the top row (menu button `#btn-more` 60 wide, tabs, `+`, Export at the right end). A tab: dot while `app.doc.dirty` (the same flag that lights Save today), name, cross (44 wide on touch). The name in the current tab is `#doc-name`. `+` opens the file picker. Too many: the row scrolls sideways and the current one is brought into view. Middle click closes.

- Tabs are kept in `prefs.tabs` (ids) and come back at the next start.
- **Closing a tab asks nothing and loses nothing**: the drawing and its markups stay on the device, under Files. The first time, a short word: "Still under Files, with its markups."
- Several PDFs dropped or picked at once open a tab each. A tool set (`.btx .bpx .redlinekit .json`) goes to Symbols as today.
- Phone: no tabs. A tap on the heading opens Sheets; the menu has Files, with "Open now" above "On this device".

Underneath stays **one `app.doc`**; `tabs.js` swaps what is behind it, as `round5/code/measure/tabs.js` tried: the drawing on screen plus two kept ready on the PC, plus one on touch; older ones are opened again from the store. View, sheet, undo and redo belong to each. Free a page's memory in `viewer.showPage` first (the trial names this as step one).

### 4.7 Status bar (`#status`)

| | PC 30 | iPad 44 | Press |
|---|---|---|---|
| Sheet | `#btn-prev` **E101** Lighting layout 2 of 6 `#btn-next` | the same; upright without the name | `#btn-pages` opens Sheets |
| Zoom | - 97% + `#btn-fit` | 112% `#btn-fit`; upright only fit | the figure: 25 to 800 %, fit page, fit width, actual size |
| Prompt | tool name in 600, then **what comes next** | without the tool name | |
| Snap | "Snap F3" and seven switches, 26 x 24, tinted when on | "Snap on" with the marks that are on; upright without marks | word: on or off. iPad: opens a list with the switch, the seven kinds and Level and upright |
| Scale | Scale 1:50 | the same | opens Measurements |
| Cursor | X 15.10 m Y 7.30 m, from the sheet's bottom left, in sheet scale | | |
| Paper | 841 x 594 mm | | |
| Markups | "Markups", tinted while open | "Markups 8 ^" | opens or closes `#table` |

The **prompt** is `#hint` (same id, same `app.ui.hint()`), moved here on PC and iPad; on the phone it is a dark plate at the top left of the drawing. It says the next step, never the last one: "Click the first point.", "Click the second point. Tab for the next snap, Esc to stop.", "Drag a box, then tap for the note", "Tap each one. Done when finished.", "Slide to the second point, then lift". On touch say tap and lift, on the PC click. Today's `TIPS` and `.tip` texts in `ui.js` are the source; they leave the bar. `#toast` stays on the drawing.

A state worth knowing takes the place of the snap word: "Reading lines…", "A picture, no lines to snap to". Unknown scale: "Scale not set" in `--danger`.

---

## 5. On the drawing

### 5.1 Snaps (`snap.js`, `snap-lines.js` from the trial)

Seven kinds, in this order: Endpoint, Midpoint, Intersection, Centre, Quadrant, Perpendicular, Nearest. On at first: all but Quadrant and Nearest. Marks are the trial's shapes in `--snap`, line 2.6, white line 5 behind; 16 px on the PC, 20 on touch. Name tag 14 px right of and below the cursor, white on `--snap`, 13/600. Reach: mouse 12, Pencil 14, finger 26 px.

- Works for Length, Run, Area, Calibrate, To scale, Line, Arrow, Polyline, Polygon, Box, Ellipse, and for dragging their ends. **Not** for Cloud, Pen, Highlight, Eraser, Text.
- It catches the lines of this drawing and the markups on it, not those of an overlay (the trial reads `app.doc.pdf` only). While an overlay is on, the snap list says so: "Snaps to this drawing, not to the overlay."
- F3 on or off (next match only while the Find bar is open, as the trial does). Tab: next snap near the cursor. Alt held: no snap. F8: Level and upright (`prefs.snap`, today's setting).
- Keep the trial's click, click: a click at one end, the line follows, a click at the other. Dragging still works.
- Drop the trial's floating `#snapbox`, `#snapswitch`, `#snapmore`; the status bar has the switches, filled from `KINDS`. `#snapmenu` becomes the iPad's list in `#pop`. Green `#0a8f3c` becomes `--snap`.

### 5.2 The live reading

For Length, Run, Area, To scale while drawing or dragging an end: a white plate, 28 high (36 on touch), 1.5 px border and figures in the measure's colour, on the middle of the line and 8 px off it: **`□ 3.74 m □`**. The mark at each side is the kind of snap that end stands on, in green; **an end that is not on a snap has no mark**. That is the proof that the size was taken from the drawing. Run: total, ends of the last leg. Area: the area. Figures from `fmtLength` as today.

### 5.3 Magnifier (touch)

Holding the finger still 0.25 s, or starting a drag with a snapping tool, opens it: round, 148 across, 2.6 times, 46 above the finger; beside it near the top of the screen; always 12 px inside the edge. At its lower edge the plate: name of the snap on green, then the reading. While it is open the plate on the line is away. Lift to place. A tap without holding places at once, snapped. Pencil: no magnifier; the tag and the plate as on the PC.

### 5.4 Overlay (`overlay.js`, `overlay-fit.js`, `overlay-pdf.js` from the trial)

**Starting**: Overlay in the strip, or Document > Overlay another PDF. A list: open tabs first, then "On this device", then "Choose a PDF…". It lines itself up, and the bar comes. Up to four.

**The bar** (`#overbar`): PC 44, iPad 60, phone two rows of 48 (in place of the options row while Select is in hand). Left to right:

1. eye (show, hide); colour, 26 square (a click changes it); name over what happened, with a dot: green "Lined up by itself", amber "Lined up by 14 words only. Check it.", red "Could not line this up", grey "Placed by hand", grey "Not on this sheet"
2. Overlay mode: Fade, a slider in the overlay's colour, 0 to 100, first 80. What changed mode: the key, "Only in this drawing" blue, "Only in the overlay" orange
3. segment **Overlay | What changed**
4. Line up: Match points, Drag it, Line up by itself again. By hand, the bar shows the prompt with Undo, Cancel, Done, as in the trial
5. "…": Its own colours or one colour; On top or under; How strong this drawing is; Another page; Add another PDF; Move up; Export with the overlay
6. x takes it off, with "Undo" in the toast

Two or more: chips with colour and short name come before the name, the current one tinted; everything after them belongs to the current one.

**Colours**: `INKS` in the trial becomes `['#ce5400', '#0891b2', '#db2777', '#16a34a']`. This drawing keeps its own colours. `changesOf` in `viewer.js`: same = grey, only here = `#0060be`, only in the overlay = `#ce5400`, instead of blue and red, because red is what the person marks up in. Both must hold as `multiply` on white.

**Compare**: "What changed" replaces the menu line "Compare with another revision". `app.compare` and `#comparebar` stay in the code for `carry.js` and the tests (`layers`, `carry`, `on-top`, `report-more`); only the way in moves.

**Export**: a normal export leaves the overlay out and says so in the Export box ("The overlay is not in the file"), with a further choice there, "With the overlay".

### 5.5 What lies on the drawing

`#btn-fit` floats only on the phone (46, bottom right). `#polybar`, `#carrybar`, `#comparebar`, `#findbar`, `#linkback`, `#layerchip` keep id, content and place, and take the new colours. They sit above `#overbar`, `#table` and the dock without extra work, because those are regions and not laid over the stage.

---

## 6. Panels and boxes

### 6.1 One host, two ways to stand

`openSheet(title, body, { wide, onClose, panel })` stays the one door, and `#sheet` stays its id and place in the page (a child of `body`).

- **`panel: 'sheets'` on PC and iPad**: `#sheet[data-dock=side]`, fixed exactly over an empty grid column: `left: strip; top: under the bars; bottom: status; width: var(--panel-w)`. `#app[data-panel]` opens that column. No veil. `role="complementary"`.
- **no `panel`, or any on the phone**: `data-dock=box`, as today: in the middle over a veil; on the phone from below.
- A box opened while a panel is docked: move the panel's `.sheet-card` into a waiting element **in the same column** (it stays visible under the veil), remember its `onClose` and scroll place, and put it back when the box closes.

**Three guards must change, or an open panel will jam the app** (found by reading):

| Where | Today | Must be |
|---|---|---|
| `keys.js:183` | any open sheet swallows all keys | only a box does. With a panel docked the keys work, unless a field has the cursor |
| `scales.js:543` | an open sheet counts as "hand is busy" | only a box |
| `main.js:968` | the update waits while a sheet is open | only a box |

Give them `app.ui.boxOpen()`.

**Closing.** `closeSheet()` closes whatever is open, as today (its many callers and the tests count on it). Add `closeSheet({ soft: true })`, which leaves a docked panel open, and use it where a pick in a panel should keep the panel: a sheet in Sheets, a match in Find, a symbol or saved tool in Symbols. On the phone soft closes as well. Esc closes a box; it does not close a panel.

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

Boxes stay boxes: Export, Settings, Shortcuts, Back up, Report details, the Markups sheet with its reports, Pin, Signature, Calibrate, Bring markups, Replies, questions. New in Settings: Tools right / left, and the seven snaps with Level and upright (`#set-snap` keeps its id).

### 6.3 The drawing must not jump

- One `ResizeObserver` on `#stage` calls `viewer.resized()` (today only a resize of the window does). In the trial: 0.53 ms a call, 39 calls while a panel was dragged for 40 frames.
- If the whole sheet was in view it is fitted again. If zoomed in, scale stays, and `view.tx`/`ty` change by as much as the stage's left/top edge moved, in the same frame. Without this the drawing moved 280 px in the trial.

### 6.4 Markups table (`#table`, new `table.js`)

Filled from `app.report.gather()`; redrawn on `change` at most once a frame, only the rows in view (the trial: `gather` 2.4 ms for 2,000 markups). Default height on the PC 243 = bar 36, head 25, seven rows of 26; drag its top edge; `prefs.table` keeps open and height. Closed at first.

Bar: Markups and how many | **All sheets / This sheet** | Filter (any word in the row) | Made by (anyone, here, from Revu, each name) | Status | Add legend, Excel, Site report | close.

| Column | Width | From | |
|---|---|---|---|
| Subject | 122 | tool icon, `kindOf(m)` | |
| Sheet | 68 | `app.sheets.short` | |
| Comments | rest | `wordsOf(m)`; count: its name; pin: note and "2 photos" | |
| Measured | 92 | `measureRow`, right-aligned, DIN | |
| Author | 104 | `author(m)` for those from the file (`report.js`), the name in Settings for own ones | |
| Date | 158 | `m.made` | **own markups have none today**: set `made: 'D:YYYYMMDDHHmmSS+hh\'mm\''` where a markup is born (every `id: newId()` in `tools.js`, `kit.js`, `search.js`, `legend.js`). `pdf-export.js:375` already writes it. Older ones: empty |
| Status | 116 | `m.review`, pins `statusOf`; with a sign, never colour alone | a click changes it |
| Colour | 72 | 14 px square | |
| Layer | 112 | `m.oc` | only markups that came from Revu carry one. Read only |

A click picks the markup and goes to it (sheet too); double click zooms to it; a pick on the drawing marks its row and scrolls to it; Shift and Ctrl pick several; a head sorts; Delete deletes; right-click as on the drawing. iPad: rows 44, columns Subject, Sheet, Comments, Measured, Status, first height four rows (not drawn; to be judged when built). Phone: `#btn-list` opens today's Markups sheet.

---

## 7. Right-click and hold

New. `tools.js:702` prevents `contextmenu` today; keep that and open `#menu` instead. PC: right-click. Touch: hold still 0.5 s with Select (with a drawing tool, holding is the magnifier). Moving more than 8 px calls it off. Rows 28 on the PC, 44 on touch. It picks what it is opened on.

| On | Rows |
|---|---|
| A markup | Edit text · Status › · Copy, Cut, Duplicate · Bring forward, Send back, To front, To back · Save as my own tool · Properties · Delete. A count: Add more, Name. A length: Calibrate from this. From Revu and changed: Put it back |
| Several | Line up › · Group, Ungroup · Copy, Cut · Delete |
| The sheet | Paste here · Text, Cloud+, Callout, Pin here · Measure from here (starts Length with its first point here, snapped) · Fit page · Layers, Drawing scale |
| A link | Go there · Copy address |
| A tab | Close, Close the others |
| A sheet in the panel | Turn, Earlier, Later, Pull out, Delete |

---

## 8. Nothing is lost: today's "…" menu and buttons

`app.ui.addMore(group, { order, icon, title, text, onclick, when })` stays, with one new optional field `menu: 'file' | 'edit' | 'view' | 'document' | 'markup' | 'measure' | 'help'`, and `key`. The PC menus and the touch list are built from the **same** entries.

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
| Compare with another revision | Document > What changed (overlay in that mode) | Overlay | menu |
| Bring markups to a new revision | Document | menu | menu |
| *new* Overlay another PDF | strip; Document | strip | menu |
| Text to Word | File | menu | menu |
| Back up or restore | File; Files panel | Files, menu | menu |
| Keyboard shortcuts | Help (F1) | menu | menu |
| Settings | strip, bottom (Ctrl+K); File | strip | menu |

The rest of the PC menus: **File** Open, Save, Save as, Export, Flatten into a copy, Text to Word, Back up or restore, Settings. **Edit** Undo, Redo, Cut, Copy, Paste, Paste in place, Duplicate, Delete, Select all, Line up ›, Group, Ungroup, Order ›. **View** Fit page, Fit width, Actual size, Zoom in, Zoom out | each panel, Markups table | Overlay, Links on this sheet, Snaps ›, Level and upright. **Document** Next, Previous, First, Last sheet | Turn, Blank page, Add a PDF, Pull out, Delete page | Overlay another PDF, What changed, Bring markups, Go on checking. **Markup** the tools of groups 1 to 3 with their keys, Signature, Symbols, Markups table, Add legend, Excel, Site report. **Measure** Length, Run, Area, Count, To scale | Drawing scale, Measure something known, Check every sheet | Snaps ›. **Help** Keyboard shortcuts, version.

Today's top bar: Files -> `#btn-files`: PC the Open button, iPad and phone the Files panel or page. Name -> tab. Page -> status bar (phone: heading). Undo, redo -> bar (phone: heading). List -> status bar (phone: heading). Save, Export -> PC bar, iPad tab row (phone: menu, first two rows).

---

## 9. Ids and classes that must survive

The 26 scripts in `tests/features` find things by these. Keep them, wherever they now stand:

- `#app #topbar #props #rail #stage[data-tool] #layer #base #detail #overlay #fields #found #marks #draft #sel #editor #btn-fit #hint #toast #home #pop #sheet #busy #busy-text #file #file-camera #file-photo #file-kit #file-merge`
- `#btn-files #doc-name #btn-prev #btn-pages #page-label #btn-next #btn-undo #btn-redo #btn-list #btn-more #btn-save #btn-export`
- `#polybar #comparebar #carrybar #linkback #links #landed #findbar #layerpanel #layerchip` and all `.lay-* .carry-* .lnk`
- `#sheet h2 .sheet-head .sheet-body .sheet-card .choice b .rowbtn .seg.wide .btn .btn.primary .page-tile .page-tools .page-list .pages-find .sc-line .leg-row .leg-tick .logo-box .photo-pad .line-in .kit .sym .kit-bar`, `[aria-label="Close"]`
- in `#props`: `.prop .act .act.danger .actions .prop-title .seg .rv .ts-held .leg-title`; `#pop button`, `#pop .chip`; `#leg-title #leg-counts #cal-len #rep-job #set-author #set-finger #set-snap`
- `[data-id] [data-handle] [data-rail] [data-page]`

`#overlay` is the **markup SVG**. The PDF laid over the drawing is `#over`, its bar `#overbar`. Do not mix them up.

**Checks that will have to change, because the place they check has changed** (known from reading; the run will tell the rest):

| Check | Now |
|---|---|
| `sheets.js:61` text of `#page-label` | "E101 Ground floor… 1 of 3" (phone "E101", then "1 of 3") |
| `first-use.js:108-118` file name fading out in the top bar | a tab row that is too full scrolls; `#btn-files` is still clear of `#btn-pages` |
| `layers.js:51` page beside the panel, `:63`, `:158` the chip clear of `#btn-fit` | still true, now by the column |
| those that expect `#sheet` hidden after a pick in Sheets, Find or Symbols | at PC width the panel stays: check `app.ui.boxOpen()` |
| `revu-panel.js:152, 243` at widths under 1000 | unchanged by width, but look at them |

Add to `tests/drive.mjs`: `--ipad` (touch, 1180 x 820) beside `--phone`. Every script then runs four ways: mouse 1180 x 820, mouse 1680 x 950, `--ipad`, `--phone`; and one run of each in `--dark`.

---

## 10. Keyboard

All keys in `keys.js` stay as they are. Changed or new:

| Key | Does |
|---|---|
| F3 | snaps on or off; next match only while the Find bar is open |
| F8 | level and upright on or off |
| Tab | while drawing with snaps: the next snap. Otherwise next markup as today, **but only when nothing in the bars has the focus**: today Tab on a button is taken as well, so the bars cannot be reached by keyboard |
| Alt (held) | no snap while drawing |
| Alt+L, Alt+U | markups table (phone: the sheet) |
| Alt+T, Alt+X, Ctrl+F | Sheets, Symbols, Find panel; again closes it |
| Esc | in this order: menu, box, half-drawn shape, tool, picked markup |

F1 lists them from the same table `DEFS`, new ones included.

---

## 11. Who builds what

The files everybody needs are `index.html`, `app.css`, `ui.js`, `main.js`. So one person goes first and alone.

**Step 1, one builder, alone.** `layout.js`; tokens and aliases; the grid with all regions of 3.2, empty ones included; CSS split into one file per region (`frame.css menus.css bar.css rail.css tabs.css status.css panels.css table.css overlay.css`); `openSheet` with `panel`, waiting column, `boxOpen()`, soft closing, the three guards; `ResizeObserver` and no jump; new icons; `--ipad` for the tests. Today's buttons stand in the new places and work. **All 26 scripts pass before step 2 begins.** It hands over these, fixed from then on:

```
app.look                      { name, pc, pad, phone, tall }         event 'look'
app.ui.openSheet(t, body, { wide, onClose, panel })   closeSheet({ soft })   boxOpen()   togglePanel(name)
app.ui.addMore(group, { order, icon, title, text, onclick, when, menu, key, checked })
app.menu.open(rows, { x, y } | element)    rows: { title, icon, key, onclick, checked, off, sub } | '-'
app.ui.hint(text)             the prompt, wherever it stands
app.table.toggle()            app.overlay.toggleAll()                app.tabs.list / show(id) / close(id)
app.snap.kinds, setKind(k, on), on, toggle(), state   event 'snap'
```

**Step 2, side by side.** Each builder touches only the files in the row, and asks step 1's builder for anything else.

| | Builds | Owns |
|---|---|---|
| A | menu line, `#btn-more` list, right-click and hold, keys | new `menus.js`, `keys.js`, `menus.css`; the `contextmenu` line in `tools.js` (agree with D) |
| B | tool strip, block and dock, All tools, properties bar, prompt texts | `ui.js` from `RAIL` to `PROPS`, `rail.css`, `bar.css` |
| C | markups table, status bar, dates on markups | new `table.js`, `status.js`, `table.css`, `status.css`; one line each where markups are born |
| D | snaps, live reading, magnifier | `snap.js`, `snap-lines.js`, `tools.js`, `editor.js` |
| E | file tabs, then (not at the same time) the overlay | `tabs.js`, `viewer.js`, `store.js`, `files.js`, `compare.js`, `overlay*.js`, `showDoc` in `main.js`, their CSS |
| F | panels at 236 and 300 wide: Files, Sheets, Layers, Symbols, Properties, Measurements, Find | `pages.js`, `sheets.js`, `layers.js`, `kit.js`, `search.js`, `scales.js`, `revu-panel.js`, `panels.css` and their own CSS files |

Take the trials' code as it is and change only what this text says. E does tabs before the overlay because both change `showDoc`, and the overlay must then be kept per drawing (`doc.over`).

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
