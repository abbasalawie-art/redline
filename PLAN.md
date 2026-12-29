# Redline — site markup app for iPad / iPhone

Working name: **Redline** (rename any time; it is one string in `app/manifest.webmanifest` and `app/index.html`).

A PDF markup app built around a handful of simple tools you can use standing on site with one hand. Not a Revu clone: the ten things you reach for every day, done well, with big touch targets.

---

## 1. The idea

| Principle | What it means in the app |
|---|---|
| Simple tools | Ten tools on one rail. No ribbons, no nested menus. |
| Few taps | Pick tool → drag → type → done. Every tool remembers its last colour and size. |
| Made for site | Big buttons, works with a finger or Apple Pencil, works with no signal. |
| Your files stay yours | PDFs never leave the iPad. No account, no upload, no subscription. |
| Plays nice with Revu | Markups are saved as real PDF markups, so Revu on the PC can open, move, restyle and reply to them. |
| Never lose work | Every change is saved on the iPad straight away. Close the app, come back, carry on. |

## 2. How it runs on iOS (decision)

**Built as an installable web app (PWA).** You open one web address in Safari on the iPad, tap Share → *Add to Home Screen*, and it becomes an app icon that opens full screen and works offline.

Why this route:

- This PC is Windows. A native App Store app needs a Mac with Xcode to build, plus an Apple Developer account (about AUD 149 a year) and App Review.
- A web app can be built, tested and updated from this PC today. Updates reach the iPad the next time the app opens online.
- The same code runs on iPhone, iPad and the PC browser.

What it costs us (known limits of web apps on iOS):

- It cannot appear in the iOS "Open in…" / share menu of other apps. You open PDFs from inside Redline through the Files picker (OneDrive, iCloud, On My iPad all show there).
- Saving goes through the iOS share sheet (Save to Files, Mail, AirDrop, Teams) rather than silently overwriting the original.

**Later, if it earns it:** wrap the same code with Capacitor and ship it through the App Store. That fixes both limits above. Needs an Apple Developer account and a cloud Mac build service. Nothing built now is thrown away.

## 3. Ideas taken from Revu

Looked at how Revu 21 builds its markups on this PC (through the Bluebeam connector, on a scratch test PDF).

| Revu | Redline |
|---|---|
| Cloud = polygon with a "cloudy" border, about 14 pt bump spacing | Same shape and bump proportions, drawn by dragging a box |
| Cloud+ = a cloud grouped with a borderless text note and a straight leader that snaps to the nearest bump | Same: drag the cloud, tap where the note goes, type |
| Callout = text box + leader with a short "knee" stub (about 22 pt) + arrowhead | Same geometry; arrowhead is optional |
| Each markup has line colour, fill colour, text colour, opacity, line width, font size, line-end style | Same set, cut down to chips you can hit with a thumb |
| Tools remember their last properties | Each tool remembers its own colour, width, size |
| Double-click a tool to keep it active | A lock button: off = back to Select after one markup, on = keep drawing |
| Tool Chest: symbols and saved tools | The Symbols tray: legend symbols, your own stickers, stamps, saved tools |
| Markups list with counts | Markups list with symbol counts, and a site report |
| Measurements with a page scale | Length, cable run and area, with a scale per page or per drawing |
| Replies on a markup, stamps, markups columns | Replies that stand in Revu under the markup they answer, review stamps, a pin's trade and date as columns |
| Studio | Left out on purpose |

## 4. Features

### v1 (this build)

Tools:

| # | Tool | Gesture | Options |
|---|---|---|---|
| 1 | Select | Tap a markup to select. Drag to move. Drag handles to resize. Drag empty space to pan. | — |
| 2 | **Cloud** | Drag a box. | Line colour, fill, width, opacity |
| 3 | **Cloud + leader + text** | Drag the cloud, tap where the note goes, type. | Line colour, fill, text colour, text size, width, opacity |
| 4 | **Leader + text (callout)** | Drag from the thing you are pointing at to where the text goes, type. | Arrowhead: filled / open / dot / none. Line colour, fill, text colour, text size, width, box border on/off |
| 5 | Text | Tap, type. | Text colour, text size, fill, border on/off |
| 6 | Arrow / line | Drag. | Arrowhead: filled / open / dot / none. Colour, width |
| 7 | Pen | Draw. | Colour, width |
| 8 | Highlighter | Draw. | Colour, width |
| 9 | Rectangle | Drag. | Line colour, fill, width, opacity |
| 10 | Ellipse | Drag. | Line colour, fill, width, opacity |

Options:

- **Colours for everything:** line, fill and text colour are separate. Twelve swatches plus "none" for fill.
- **Text sizes:** Auto, 8, 10, 12, 14, 18, 24, 36, 48, 72 pt. *Auto* picks a size that is readable for the sheet (12 pt on A4/A3, 18 on A2, 24 on A1, 36 on A0).
- **Line widths:** 1, 2, 3, 4, 6, 10 pt.
- **Opacity:** 100, 75, 50, 25 %.
- **Arrowheads:** filled, open, dot, none.

Viewer:

- Pinch to zoom, two fingers to pan, at any time and in any tool.
- Sharp at any zoom (re-renders the visible area after you stop moving).
- Page buttons and a page grid for multi-sheet sets.
- Apple Pencil: once a Pencil touches the screen, the Pencil draws and a finger pans.
- Rotated sheets handled (landscape drawings stored as rotated portrait pages).

Editing:

- Undo / redo.
- Select → move, resize, restyle, edit text, duplicate, delete.

Files:

- Open PDFs from the Files picker.
- A "Recent" shelf: the last documents stay on the iPad with their markups, ready offline.
- Autosave after every change.
- Export through the iOS share sheet:
  - **Editable** — real PDF markups. Revu, Acrobat and this app can all still edit them.
  - **Flattened** — burnt into the page so nobody can move them.
- Re-opening an exported file in Redline brings its markups back as editable.

### v2 (built 24 Nov 2026)

| Feature | What it does |
|---|---|
| **Symbols tray** | Legend symbols as stickers, in groups. Tap to place, keeps placing. Turn, resize, recolour. Loaded from a symbol set file made from the legend (`tools/make-kit.py`), kept on the device. |
| **Markup / Design switch** | Markup places symbols in the markup colour so they stand apart from the drawing; Design places them as they are on the legend. One switch, in the tray and in the options bar; a placed symbol can be switched afterwards. A group the legend already draws in the markup colour (dry fire, red) marks up in a second colour (pink). |
| **PC as well as iPad** | The same app in Chrome or Edge, installable. On a PC it opens a PDF from its folder (and from *Open with*), and Ctrl+S saves the markups back into that same file. Each device recognises a drawing it already has and works out which copy is newer. |
| **Revu's keyboard shortcuts** | The same keys as Revu for every tool and command Redline shares with it. F1 lists them. |
| **Pin status** | Open, Fixed, Not accepted, with its own colour and date. The list filters by it and the report groups by it. |
| **Several photos, drawn on** | Any number of photos on a pin, and a pad to draw on a photo before it is kept. |
| **Report details** | Logo, title, job number, address, author and company at the top of the site report. |
| **Count tool** | Tap each item on the drawing; ticks and a running total. Counts sit beside symbol counts in the list and the report. |
| **Symbols in a row, and snap** | Drag to place N symbols evenly along a line. Lines click to level and upright; symbols and pins click into line with each other. |
| **Compare revisions** | Another PDF laid over the open one: same in grey, added in blue, removed in red. |
| **Backup and restore** | Everything on the device in one zip file, and back again without deleting anything. |
| **Line, Polyline, Polygon** | A plain line of its own, a line through any number of points (with an arrowhead if wanted) and a many-sided shape, beside Arrow and Shape. |
| **Line types** | Dotted, short dash, dashed, dash dot, centre line and long short on lines and shapes: Revu's own six dashed styles, written so Revu names them. |
| **Lasso and several at once** | Loop round markups to pick them (Shift+click, Shift+drag and Ctrl+A on a PC). Move, recolour, copy or delete them together. |
| **Line up and group** | Align left, centre, right, top, middle, bottom; space evenly; group so they move as one (Revu sees the group). |
| **Eraser** | Rubs out parts of pen and highlighter strokes. |
| **Your own stickers** | Drag a box around anything on any PDF: it becomes a sticker. Or bring in a picture. |
| **Stamps** | Words in a box (DEFECT, NOT INSTALLED, RELOCATE and so on), plus your own. |
| **Saved tools** | The star keeps a tool with its colours and sizes for one-tap reuse. |
| **Pins and site photos** | Numbered marker with a note and a photo from the camera or library. Photos become pages at the back of the export. |
| **Markups list** | Every pin, measurement and note, tap to jump. Symbol counts per page and per drawing. |
| **Site report** | Word, PDF or Excel: each pin with its note, where it is on the drawing and its photo; symbol counts; measurements; notes. |
| **Measure** | Length, cable run, area. Scale from the sheet (1:100 and so on) or calibrated from a known length. |
| **Forms and signing** | Fill text, tick, choice and drop-down fields. Saved signature placed with a tap. |
| **Page tools** | Turn, move, blank page, add a PDF, pull pages out, delete. |
| **Cloud shapes** | Box, corners (polygon) or freehand. |
| **Find text** | Search every page, step through matches. |
| **Retype** | Cover a line of text with a white patch carrying the same words, ready to change. Or cover any area and type on top. |
| **Text to Word** | The words of a PDF as a plain Word file. |

### v3 (built 22 Dec 2026)

Ten things found by comparing Redline with Revu 21 and with what real drawing sets carry inside them.

| Feature | What it does |
|---|---|
| **Scale from the PDF** | Uses the scale CAD writes into the PDF, view by view, and warns when the title block says something else. |
| **CAD text in Find** | Finds lettering AutoCAD draws as lines, through the hidden text it adds. |
| **Layers** | The drawing's own layers on and off; one tap hides the background. |
| **Sheet names and links** | Pages by sheet number and title; links between sheets work, with a way back. |
| **Sketch to scale** | Boxes and ovals of a true size in millimetres. |
| **Edit Revu's markups** | Pick, move, change, delete, list and give a status to markups made in Revu. Untouched ones stay as they are in the file. |
| **Revu's own measurements** | Lengths, runs, areas, sketches and counts are Revu measurements when exported, and Revu's are read back. |
| **Revu tool sets** | `.btx` and `.bpx` files in the Symbols tray. |
| **Legend with counts** | A table on the sheet of what is placed, always up to date. |
| **Carry markups over** | Puts the markups on the next revision, moved with the plan, and steps through them. |

### 0.7.0 and 0.7.1 (24 and 25 Dec 2026)

The interface of `docs/design-0.7`: menus, properties bar, panels beside the drawing, tabs, the markups table, snaps on the lines of the drawing, light or dark, and a Windows program with a setup (`desktop/`). 0.7.1 adds the two parts of that design it was without: laying other PDFs over the drawing, and the dark drawing.

### 0.8.0 (built 25 and 26 Dec 2026, released 30 Dec 2026)

Five of the six things approved on 24 Dec 2026. The design is `docs/design-0.8/SPEC.md`; what each does not do is in the README beside what it does.

| Feature | What it does |
|---|---|
| **Count a symbol** | Tap one symbol and the others drawn like it are found, on the sheet or in the whole drawing, and compared with the code written beside them. The sure ones are counted, the doubtful ones asked about, sheets that were not searched are named. The result is an ordinary count. |
| **Drawing set check** | Reads the title blocks of a set, of several PDFs or of a folder, and lists what does not agree: numbers used twice or missing, revisions, dates, titles, project, scale. With the title blocks in question as pictures and a list for Excel. |
| **Replies and review stamps** | Read and answer what was said about a markup, and go from one that waits to the next. Stamps with name, firm, date and signature, on one sheet or at a clear place on every sheet. |
| **Defects** | A pin has a trade and a due date and takes both from the one before. A panel with what is to do, overdue, new and fixed since the last visit. A list for each trade, as PDF, Word or Excel, with nothing of the other trades in it, and a note of what was sent. |
| **Two sheets side by side** | Two sheets of one drawing, or of two, on the PC and the iPad. Each is moved by itself, or both together. |

What several of them share: your name and firm asked once, with the other spellings of it; jobs with number, site, revision and the firms on it, kept on the device; dates written one way; words typed and not finished are kept; long work can be stopped; after a crash nothing heavy starts by itself.

### Still to come

- **OneDrive (0.8.1): parked.** Open a drawing from your own OneDrive on the iPad and save it back there, without going through the Files app. Designed in SPEC 8, with a trial that worked against a made-up OneDrive. It needs two things first: an hour with a try page on the real iPad, which shows which way of saving Safari allows, and a registration of the app with Microsoft. Until then a drawing goes by the Files app and Export, as in the README.
- What the tries on a real iPad and in Revu bring up (section 7, *Not tried yet*).

### Later

- Characters outside standard Latin, and text that turns. Both need an embedded font.
- Stickers cut on the iPad as line work rather than pictures.
- App Store build (see section 2).

## 5. Screen layout

One page with three looks. `layout.js` takes the look from the size of the app and from what points at it (mouse or finger); `?look=pc`, `pad` or `phone` in the address sets it by hand.

- **PC:** menus; under them Open, Save, Export, Undo, Redo and the properties of the tool in hand; the panels as a strip at the left, the tools as a strip at the right; the status bar with the sheets, the zoom, the prompt, the scale and the markups.
- **iPad:** the drawing's tab, Export and More; Undo, Redo and the properties; the panels with their names at the left; the tools with their names at the right, or along the bottom when the iPad stands upright; the status bar.
- **iPhone:** More, the sheet, Undo, Redo and the markups at the top; five tools and *All tools* at the bottom, with the properties above them while a tool is in hand or a markup is picked.

The tools stand in the order of a Revu strip: Select, Lasso · Text, Highlight, Pen, Eraser, Cloud, Cloud+, Callout, Symbols, Image, Snapshot · Line, Arrow, Polyline, Box, Ellipse, Polygon · Run, Area, Length, Count, To scale, Pin.

A panel (Files, Sheets, Layers, Symbols, Properties, Measurements, Defects, Find, Replies) stands beside the drawing on the PC and the iPad and stays there; the check of a count takes the same place while it runs. A question or a list stands in a box over the drawing. On the PC and the iPad two sheets can stand beside each other, one above the other on an upright iPad: one of them is in hand, and everything around the drawing belongs to it. On the iPhone all of them are boxes, except Layers.

What a finger presses is at least 44 px. Light, dark or the same as the device is chosen in Settings.

## 6. How it is built

No build step: plain HTML, CSS and JavaScript modules. Two libraries, both bundled in the app so it works offline:

- **PDF.js** (Mozilla) draws the pages.
- **pdf-lib** (cantoo fork) writes the markups into the PDF.

```
iPad app/
  PLAN.md               this file
  README.md             how to run it and put it on the iPad
  app/                  ← everything that gets hosted
    index.html
    manifest.webmanifest
    sw.js               offline cache
    css/app.css         colours, type and sizes; the drawing and what floats on it; what stands inside panels and boxes
    css/frame.css       the grid of each look, the panel beside the drawing, boxes, the start page
    css/                one file for each region: menus, bar, tabs, side, rail, status, table, overlay, panels, snap;
                        toolsets and revu-panel for what stands in them; one each for find-count, setcheck, replies, review-stamp,
                        defects and split
    js/
      main.js           start-up, shared state, undo, opening and saving
      ui.js             puts the parts around the drawing together; boxes and panels, small pop-ups, messages, the prompt, the lines of More
      tooldefs.js       every tool: name, order, icon, key, prompt; the colours
      rail.js           the tools: the strip, the block with names, the phone's row and All tools
      props.js          the properties of the tool in hand or of the markup picked
      layout.js         which look the app takes, and what stands where in it
      side.js           the strip with a button for each panel
      theme.js, theme-early.js   light, dark or the same as the device; the early one before anything is drawn
      dialogs.js        More, Export, a finished file, Settings
      home.js           the start page with the drawings on the device, and the same list as a panel
      pagessheet.js     the Pages sheet
      menu.js           the pop-up menu: right-click, holding a finger, its keys
      menus.js, table.js, status.js, tabs.js
                        the menus of the PC, the markups table, the status bar, the tabs
      propspanel.js, panel-parts.js   the Properties panel; what the panels have in common
      snap.js, snap-lines.js    catching the lines of the drawing
      windows.js        a drawing is open in one window of the browser at a time
      desktop.js        the app's side of the Windows program
      overlay.js        other PDFs over the drawing: the bar, what is kept, export
      overlay-fit.js, overlay-meet.js, overlay-hand.js   lined up by itself; whether the lines meet; by hand
      overlay-draw.js, overlay-pdf.js   its pictures; its page in an exported PDF, and reading that back
      overlay-keep.js   a newer copy, a backup, what may be cleared away
      dark.js           the dark drawing
      viewer.js         page rendering, zoom, pan
      tools.js          what each tool does with a drag or tap
      editor.js         typing into a text box
      shapes.js         turns a markup into lines, curves, text and pictures (one source for screen and PDF)
      geometry.js       cloud bumps, arrowheads, leaders, polygons
      text.js           text measuring and wrapping (Helvetica metrics)
      render-svg.js     draws shapes on screen
      pdf-export.js     writes shapes into the PDF as markups or flattened; fills forms; reads everything back
      assets.js         pictures and symbol drawings that markups point at
      kit.js            the Symbols tray: symbol sets, stickers, stamps, saved tools, signature
      pins.js           pins: note and photo
      forms.js          form fields over the page
      pages.js          page tools
      search.js         find text, retype, text to Word
      report.js         markups list, symbol counts, site report
      office.js         writes Word and Excel files
      backup.js         backup and restore of everything on the device
      compare.js        compare two revisions
      carry.js          markups over to a new revision, and the check that follows
      scales.js         scales in the PDF and in the title block
      layers.js         the drawing's layers
      sheets.js, titleblock.js, links.js   sheet names, from the PDF or off the title blocks; links between sheets
      ocg.js            layers a joined PDF forgot to list
      legend.js, legend-shape.js   the legend table and how it is drawn
      foreign.js        reads markups made in Revu
      foreign-write.js  leaves, moves or replaces them on export
      native-measure.js Revu's own measurements and counts, written and read
      revu.js           which markups are still as they were in the file, and hiding the originals of the others
      revu-panel.js     status, and the way to the replies
      ext-pics.js       pictures of the markups Redline has no tool for
      toolsets.js       Revu tool sets
      files.js          PC: open a PDF from its folder, save back into it
      keys.js           keyboard shortcuts (Revu's); what Esc steps back from
      find-count.js     count a symbol: the panel, the check of the doubtful ones, one count for each sheet
      alike.js, alike-pair.js, alike-picture.js, strokes.js
                        what a sheet is drawn with; where the same strokes come again; which code belongs to which; scans
      counted.js        what a count says of the places nobody looked at
      setcheck.js       drawing set check: the box, the bar on the drawing, the folder
      blockread.js, setrules.js, setlist.js
                        a whole title block; what does not agree in a set; the Excel file
      replies.js, talk.js       the Replies panel; what was said about a markup, by whom
      review-stamp.js, stampspot.js     review stamps; a clear place on one sheet and on a whole set
      defects.js, trades.js     defects by trade on the screen; what counts as overdue, new or fixed
      send-lists.js, trade-lists.js, list-content.js
                        the lists for the trades: handed over, written as a file, what stands in them
      bare-sheets.js, off-layers.js     the sheets a trade gets, without what is not for it
      pin-columns.js    trade, due date and status of a pin as columns of Revu
      split.js          two sheets side by side
      me.js, jobs.js, days.js   your name and firm; jobs and their firms; dates
      drafts.js, keeps.js, info.js
                        words not finished; what belongs to a drawing besides its markups; what a PDF says of its job
      work.js, alive.js, passing.js
                        long work and Stop; after a crash; drawings that are only looked at in passing
      fading.js, deleting.js    pins that are drawn faint; deleting what others have answered
      store.js          documents, pictures, the tray and settings on the device
      icons.js
    icons/
    vendor/pdfjs, vendor/pdf-lib
  tools/serve.mjs       tiny local web server for testing on this PC
  tools/make-kit.py     cuts a legend sheet into a symbol set
  tests/                export tests (run with Node, checked in Revu)
  kits/                 symbol sets (private, not in git)
```

Key design choice: **one drawing recipe for screen and file.** `shapes.js` turns each markup into a short list of paths and text lines. The screen draws that list as SVG; the exporter writes the same list into the PDF. What you see is what gets saved.

### Markup data (per markup)

```
id, page, type, color, fill, textColor, width, opacity, fontSize, head, border,
rect | p1,p2 | pts | tip + box | p, text, k (sheet-size factor)
symbols: sym (which picture or drawing), name, rot, tint     measurements: mpp (metres per point)
pins: n, note, photos, status, trade, due     replies written here: talk     review stamps: rs     counts found by Redline: alike
```

Coordinates are in page points as displayed (top-left origin), converted to PDF space on export, including rotated pages.

### What goes in the PDF

| Redline | PDF markup | Revu sees |
|---|---|---|
| Cloud | Polygon, cloudy border effect | Cloud |
| Cloud + text | Polygon (cloudy) + FreeText callout, grouped | Cloud+ (target) or cloud + callout |
| Callout | FreeText with callout line and line ending | Callout |
| Text | FreeText | Text Box |
| Arrow, Line | Line, with or without a line ending | Arrow / Line |
| Polyline, Polygon | PolyLine (with a line ending if it has a head), Polygon | Polyline / Polygon |
| Pen, Highlighter | Ink | Pen / Highlight |
| Rectangle, Ellipse | Square, Circle | Rectangle / Ellipse |
| Symbol, sticker, stamp | Stamp, subject = the symbol's name | Stamp (counts by subject) |
| Legend | Stamp, comment = its lines | Stamp |
| Pin | Stamp, comment = number, trade and date, note; columns Trade, Due and Pin status in `/BSIColumnData` once a pin has a trade or a date | Stamp (the columns have not been seen in Revu yet) |
| Reply | Text, hidden, `/IRT` = the markup or the reply it answers | A reply under that markup |
| Review stamp | Stamp, subject = what it says, comment = all its words; lines and letters, no picture | Stamp |
| Length, Run, Area | Line, PolyLine, Polygon with `/Measure` | Length / Polylength / Area measurement |
| Sketch to scale | Polygon with `/Measure` | Sketch to scale |
| Count | One Polygon for each tick, grouped. If Redline found them and places are open, the comment says so | Count |
| Signature | Ink | Pen |

A dashed line is written with `/BS << /S /D /D [...] >>` using exactly one of Revu's six patterns (`[2 2]`, `[3 3]`, `[4 4]`, `[4 3 2 3]`, `[4 3 16 3]`, `[8 4 4 4]`): any other pattern and Revu calls the line solid. Grouped markups point at the first of the group with `/IRT` and `/RT /Group`.

Pictures and symbol drawings that the markups use are kept inside the exported PDF as well, so the file opens on another device with everything editable. Photo pages added at export are taken off again when the file is re-opened, if their pin is still Redline's. A scale set by hand is kept on the page and in the catalog (`RedlineScale`, metres for each point; 0 = none). Once a pin has a trade or a due date the catalog also has the job, the site, the revision and the names of the firms (`RedlineInfo`), never a contact, an e-mail address or a phone number. All fields are listed in SPEC 9.3.

Every markup carries its own drawn appearance, so it looks the same in iOS Files preview, Mail, Acrobat and Revu.

## 7. Build stages

- [x] 0. Study Revu, write this plan
- [x] 1. App shell, open a PDF, render, zoom and pan
- [x] 2. Markup engine: shapes, select, move, resize, undo
- [x] 3. Tools: cloud, cloud + text, callout, text, arrow, pen, highlighter, rectangle, ellipse
- [x] 4. Options bar: colours, widths, text sizes, arrowheads, opacity; per-tool memory
- [x] 5. Export (editable and flattened), re-import, share sheet
- [x] 6. Recent shelf, autosave, offline install
- [x] 7. Test: browser on this PC, exported files opened in Revu
- [x] 8. Put it on a web address: <https://abbasalawie-art.github.io/redline/> (GitHub Pages)
- [ ] 9. Install it on the iPad (Safari → Share → Add to Home Screen), test with Pencil, fix what feels wrong
- [x] 10. Toolkit: symbols tray, stickers, stamps, saved tools, pins and photos, list and counts, site report, measuring, forms and signing, page tools, find, retype, text to Word
- [x] 11. Symbol set cut from the company legend (157 symbols, kept in `kits/`, outside git)

### Where it stands (30 Dec 2026)

Work on Redline stops with 0.8.0, as its owner asked. Saving to OneDrive (0.8.1) and the ideas for 0.8.2 are not begun.

Stages 0 to 8, the toolkit (10, 11), version 3, 0.7 and 0.8.0 (section 4) are built. The app is live at <https://abbasalawie-art.github.io/redline/>. What of it has not been tried on the real things is under *Not tried yet*.

Version 0.8.0 was checked in three ways:

- **Each part by somebody who had not built it**, in a copy of the project, with the task to break it. What they proved wrong was mended, and most of it has a test of its own now.
- **On real drawings, where numbers matter.** Counting: 18 sheets by whoever built it, and 18 others by whoever checked it, who tried every code on them. What was counted was held against the codes that are written there. The set check: 2,357 real sheets were read, and 87 of them, nearly each of another design, were compared by eye with their title blocks. The numbers that came of it are in the README and in SPEC 11.
- **By the scripts in `tests/`**, on the looks of the PC, the iPad and the phone. Drawings, backups and exports of 0.6.1 and 0.7.1 are opened too, and must come out as they did.

In Revu 21.11 the replies and the review stamps of the trial were seen on 24 Dec 2026: the replies stand under the markup they answer, a reply typed there is read here, the stamps can be moved and made larger in one piece.

#### Not tried yet

On a real iPad and iPhone, nothing of 0.8.0:

- two very dense sheets side by side for some minutes: does Safari close the page?
- Pencil and fingers on both halves, and the keyboard while the iPad stands upright
- counting: a box drawn with a finger, and how near a fingertip has to be
- a new pin with the keyboard up: note, camera, calendar and *Done* in reach
- the share sheet with one list and with six, and the memory six lists take
- 30 PDFs chosen for the set check, and files that are still in the cloud
- a stamp on every sheet of a long A1 set

In Revu:

- the columns Trade, Due and Pin status: do they show, and does a change come back?
- a review stamp and a changed or deleted reply out of the version as it is built now; Print and Flatten there

On the PC:

- the Windows program: choosing a folder for the set check, saving the Excel list
- the lists for the trades opened in Word and Excel, and the prepared mail in Outlook, the classic one and the new one
- a folder with files that are only in the cloud, and a PDF with a password in a set

#### Earlier versions

Version 3 (0.6.0) was checked in three ways:

- **Against Revu 21**, with invented files: what Revu writes is read field by field, and what Redline writes opens in Revu as Revu's own markups, measurements and counts. A real 14-sheet set was opened on this PC as well: its scale is read, and both kinds of export work.
- **By independent reviewers**, each with a copy of the project and an area of their own, in several rounds. What they proved wrong was fixed, and most of it has a test of its own now (`safety`, `hands`, `reading`, `first-use` and others in `tests/`).
- **By the scripts in `tests/`**, at tablet size, phone size and in dark mode.

Not checked, because it needs the device or a person: a real iPad or iPhone (camera, photo picker, Files app, Pencil, how it feels under a finger), and the Windows dialogs (Open, Save as, the permission question, *Open with* from Explorer).

Where things live:

- **The website** is the `app` folder, on the `gh-pages` branch of the GitHub repository `abbasalawie-art/redline`. `node tools/publish.mjs` refreshes the offline list and uploads it.
- **Everything else** (this plan, tools, tests) is on the `main` branch of the same repository, pushed with plain `git push`.
- The repository is public, which free GitHub Pages requires. It holds the program only: no drawings and no personal details.

Checked and working:

- All ten tools, every option, undo and redo, move, resize, edit text, copy, delete, tool lock.
- Pinch zoom, finger pan, Pencil-draws-finger-pans and palm rejection, using simulated touch and Pencil input.
- Normal and 90°-rotated pages; an A1 sheet stays sharp when zoomed in.
- Exported files opened in Revu 21 and read back: type, subject, author, note text, line / fill / text colours, fill opacity, line width, font size, arrowhead and highlighter blend all come through exactly.
- Flattened export, re-opening an exported file with markups editable again, author-locked ("secured") PDFs.
- Phone-width layout, dark mode, files list, pages grid.

Not checked, because it needs the device:

- The iOS keyboard while typing a note, the iOS share sheet, a real Apple Pencil, installing to the home screen and running offline, and speed on a heavy real drawing set.

Things that turned out differently from the plan:

- **Cloud+ in Revu** arrives as a cloud and a callout grouped together (they move as one and both are editable), not as Revu's own single "Cloud+" object. Revu's private format for that could not be read from here.
- **Fill opacity** was added for clouds, boxes and ellipses (25 % by default) because a solid fill hides the drawing underneath.
- **Line widths** scale with the sheet like text does: "2" is 2 pt on A4/A3 and 4 pt on A1, so markups look the same weight at fit-to-screen on any sheet.
- **Author-locked PDFs:** Redline shows a notice, then lets you mark up; the exported copy is not locked.

## 8. How it gets tested

1. Local web server on this PC, driven in the built-in browser: open a test PDF, draw each markup, change options, undo.
2. Export a PDF and inspect it: render it to an image and check each markup.
3. Open the exported PDF in Revu and read the markups back through the Bluebeam connector: types, colours, text, sizes.
4. Rotated-page test (90° sheet).
5. On the iPad: touch, Pencil, keyboard, share sheet, offline. **This can only be done on the device.**

## 9. Open questions

- The symbol set was cut from `legend.pdf` plotted on 10 Nov 2026; the legend DWG was edited after that. Re-run `tools/make-kit.py` on a fresh plot if symbols changed.
- Name and icon. "Redline" is a working name. The name is also in the web address, so changing it later means installing again from the new address.
- OneDrive: when the hour on the real iPad and the registration with Microsoft can be done (section 4, *Still to come*).
