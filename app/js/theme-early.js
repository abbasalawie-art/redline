// Light or dark, settled before anything is drawn. A plain script in the head, above the styles: a module runs after the
// first picture, and somebody who chose dark at night would get a white flash at every start. theme.js does the rest, with
// the same rule and the same two colours.
(() => {
  let choice = 'auto';
  try { choice = (JSON.parse(localStorage.getItem('redline.prefs')) || {}).theme; } catch { /* nothing kept yet, or nothing that can be read */ }
  const dark = choice === 'dark' || (choice !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#141b19' : '#dfe6e3';
})();
