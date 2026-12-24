import BpmnModeler from 'bpmn-js/lib/Modeler.js';
import descriptor from '../../src/moddle/medical-terminology.json';
import { createDefaultTerminologyModule } from '../../src/config/terminology-config.js';

// SVG and CSS functions that diagram-js calls and jsdom does not implement.
globalThis.SVGMatrix ??= class SVGMatrix {};
globalThis.CSS ??= { escape: value => String(value) };
SVGElement.prototype.getBBox ??= () => ({ x: 0, y: 0, width: 0, height: 0 });
SVGSVGElement.prototype.createSVGMatrix ??= () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
SVGSVGElement.prototype.createSVGTransform ??= () => ({ setMatrix() {}, setTranslate() {}, setScale() {}, setRotate() {} });
if (!('transform' in SVGElement.prototype)) {
  Object.defineProperty(SVGElement.prototype, 'transform', {
    get: () => ({ baseVal: { consolidate: () => null, numberOfItems: 0, appendItem() {}, clear() {} } })
  });
}

/**
 * Import a diagram into a real bpmn-js modeler with the terminology module.
 * Requires `// @vitest-environment jsdom`.
 */
export async function openModeler(xml) {
  const container = document.createElement('div');
  document.body.append(container);

  const modeler = new BpmnModeler({
    container,
    additionalModules: [createDefaultTerminologyModule()],
    moddleExtensions: { mt: descriptor }
  });
  const { warnings } = await modeler.importXML(xml);

  return {
    modeler,
    warnings: warnings.map(warning => warning.message),
    moddle: modeler.get('moddle'),
    modeling: modeler.get('modeling'),
    commandStack: modeler.get('commandStack'),
    element: id => modeler.get('elementRegistry').get(id),
    exportXml: async () => (await modeler.saveXML({ format: true })).xml,
    destroy() {
      modeler.destroy();
      container.remove();
    }
  };
}
