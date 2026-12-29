// Run in the page before anything of Redline (drive.mjs --safari): takes away what this Chrome has and Safari on iPadOS 17.4 has not: older ones do not run
// pdf.js, now or in 0.7.1.
// What is asked for then is missing, as it is on the iPad. What Safari has, but does in another way, is not in here: see features/safari.js.
(() => {
  const off = (o, ...names) => { for (const n of names) if (o) try { delete o[n]; if (n in o) Object.defineProperty(o, n, { value: undefined, configurable: true, writable: true }); } catch { /* it stays */ } };
  const of = name => (window[name] || {}).prototype;
  off(window, 'showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker', 'requestIdleCallback', 'cancelIdleCallback', 'scheduler', 'launchQueue', 'documentPictureInPicture', 'navigation', 'queryLocalFonts', 'EyeDropper',
    'BarcodeDetector', 'URLPattern', 'CloseWatcher', 'ImageDecoder', 'Iterator', 'Float16Array', 'cookieStore', 'chrome', 'webkitRequestFileSystem', 'getScreenDetails', 'Observable');
  off(Navigator.prototype, 'userAgentData', 'connection', 'deviceMemory', 'keyboard', 'getBattery', 'vibrate', 'windowControlsOverlay', 'virtualKeyboard', 'scheduling', 'ink', 'devicePosture');
  off(Promise, 'try'); off(Map.prototype, 'getOrInsert', 'getOrInsertComputed'); off(Math, 'f16round', 'sumPrecise'); off(RegExp, 'escape'); off(Error, 'isError');
  off(Uint8Array, 'fromBase64', 'fromHex'); off(Uint8Array.prototype, 'toBase64', 'toHex', 'setFromBase64', 'setFromHex');
  off(Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]())), 'map', 'filter', 'take', 'drop', 'flatMap', 'reduce', 'toArray', 'forEach', 'some', 'every', 'find');
  off(of('Element'), 'getHTML', 'setHTML', 'setHTMLUnsafe', 'moveBefore', 'ariaNotify', 'startViewTransition'); off(of('Document'), 'startViewTransition', 'caretPositionFromPoint');
  off(of('PointerEvent'), 'getCoalescedEvents', 'getPredictedEvents'); off(of('Blob'), 'bytes'); off(of('Response'), 'bytes'); off(of('URL')?.constructor, 'parse');
  off(of('ReadableStream'), 'values', Symbol.asyncIterator); off(of('DataTransferItem'), 'getAsFileSystemHandle'); off(of('CanvasRenderingContext2D'), 'filter', 'letterSpacing', 'wordSpacing', 'fontKerning', 'textRendering');
  off(of('Performance'), 'memory', 'measureUserAgentSpecificMemory'); off(of('IDBObjectStore'), 'getAllRecords'); off(of('HTMLDialogElement'), 'requestClose');
})();
