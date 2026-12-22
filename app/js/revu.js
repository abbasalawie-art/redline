// Markups made in Revu (or any other PDF program), editable here.
export function initRevu(app) {
  app.revu = {
    isGhost: m => false,                  // true: the picture of the page already shows it
    renderOptions: pdf => ({}),
    prepare: async (pdf, i) => {},
  };
}
