# Redline for Windows

A small program that shows the app of this repository in a window of its own, with real files, its own icon and a setup. It is the same app from the same address as on the iPad: it works offline and updates itself. A copy of the app lies beside the program for a first start without a connection.

## Build

On Windows 10 or 11, 64 bit. The compiler is part of Windows; nothing is downloaded or installed. The first time, `build.ps1` says which files of Microsoft's WebView2 package belong in `desktop/lib` and where they come from.

```powershell
node tools/build-sw.mjs                                                          # after any change in app/
powershell -NoProfile -ExecutionPolicy Bypass -File desktop/build-setup.ps1      # the program and its setup
```

This makes `desktop/out/Redline/` (start `Redline.exe` there) and `desktop/out/Redline Setup.exe`, the one file to pass on. `build.ps1` makes the program only.

`-Kit <set.redlinekit>` puts a symbol set in. That setup is private: company symbols are never published.

The version is the one in `app/js/main.js`. The setup is not signed, so Windows may warn before it starts: "More info", then "Run anyway".

## Test

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests/desktop-test.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File tests/setup-test.ps1 -Program desktop\out\Redline
```

About eight and three minutes; they need Node. Both work in a folder and a registry key of their own, with windows outside the visible screen, and clear up behind them. Your own Redline, your drawings and the live site are not touched. `-Only <name>` runs one part. `-Pictures <folder>` keeps pictures of the program. What is said at the top of each script about `-Drawings` and `-Far` is for saving after a restart.

## What goes where on a PC

Everything is for the person who runs the setup. It never asks for an administrator.

| | |
|---|---|
| `%LOCALAPPDATA%\Programs\Redline` | The program. An update replaces it as a whole, or not at all. |
| `%LOCALAPPDATA%\Redline` | The drawings kept in Redline, settings, `window.txt` (place of the window, folders used last) and `redline.log` (at most 1 MB, no names of files). |
| Start menu, desktop | A shortcut each. The one on the desktop can be left out. |
| `HKEY_CURRENT_USER\Software` | The entry in Installed apps, and Redline under "Open with" for PDFs. What opens PDFs stays as it was. |

PDFs stay where they are: Save writes into the file that was opened. Drawings in Chrome, Edge and this program are kept apart; Back up and Restore bring them over.

To remove it: Installed apps, Redline. It asks whether the drawings go too. For a setup without a window (`/quiet`) see the top of `desktop/Setup.cs`.
