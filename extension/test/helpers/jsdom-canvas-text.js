// diagram-js >= 15.12 measures label text with canvas measureText() instead of
// SVG getBBox(). jsdom has no canvas without the native `canvas` package, so
// getContext() logs "Not implemented" and returns null, and every text line
// measures 0 px high. Import this module for its side effect in jsdom tests
// that render a bpmn-js modeler. Its metrics mirror the getBBox() stubs in
// those tests: 6.2 px per character, 14 px per line.
const textMeasureContext = {
  font: '',
  letterSpacing: '0px',
  measureText: (text) => ({
    width: Array.from(text).length * 6.2,
    fontBoundingBoxAscent: 11,
    fontBoundingBoxDescent: 3
  })
};

HTMLCanvasElement.prototype.getContext = function(type) {
  return type === '2d' ? textMeasureContext : null;
};
