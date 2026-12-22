import BpmnModeler from 'bpmn-js/lib/Modeler.js';
import TerminologyBadgeModule from '../../src/diagram/index.js';
import TerminologyModdleDescriptor from '../../src/moddle/medical-terminology.json' with { type: 'json' };

const NAMESPACES = `xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  xmlns:mt="https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1"`;

/** jsdom implements neither CSS.escape nor SVG layout, both used by diagram-js. */
export function installSvgStubs() {
  globalThis.CSS ??= { escape: (value) => String(value) };
  SVGElement.prototype.getBBox ??= function() {
    return { x: 0, y: 0, width: Array.from(this.textContent || '').length * 6.2, height: 14 };
  };
  SVGSVGElement.prototype.createSVGMatrix ??= () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
  SVGSVGElement.prototype.createSVGTransform ??= () => ({
    setMatrix() {}, setTranslate() {}, setScale() {}, setRotate() {},
    matrix: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
  });
  globalThis.SVGMatrix ??= class SVGMatrix {};
  if (!('transform' in SVGElement.prototype)) {
    Object.defineProperty(SVGElement.prototype, 'transform', {
      get() {
        return { baseVal: { consolidate: () => null, numberOfItems: 0, appendItem() {}, clear() {} } };
      }
    });
  }
}

/** Create a modeler with the badge and comment module, without a properties panel. */
export async function createDiagramModeler(xml) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const modeler = new BpmnModeler({
    container,
    additionalModules: [ TerminologyBadgeModule ],
    moddleExtensions: { mt: TerminologyModdleDescriptor }
  });
  await modeler.importXML(xml);
  return modeler;
}

/**
 * Build a synthetic diagram from pools, or from one process without pools.
 *
 * Bounds are `[ x, y, width, height ]`. Everything with a `note` is annotated.
 * - pool: `{ id, bounds, note, vertical, lanes, nodes, flows }`
 * - lane: `{ id, bounds, note, nodes: [ id ], lanes }`
 * - node: `{ id, bounds, note, type, name, label: bounds, host, content }`
 * - flow: `{ id, from, to, waypoints: [ [ x, y ] ], note }`
 */
export function buildDiagram({ pools, process, messageFlows = [] }) {
  const shapes = [];
  const edges = [];

  const semantics = element => element.note
    ? `<bpmn:extensionElements><mt:annotations><mt:annotation id="${element.id}_annotation" text="${element.note}">
        <mt:coding system="http://example.org/synthetic" code="${element.id}" display="Synthetic term" />
      </mt:annotation></mt:annotations></bpmn:extensionElements>`
    : '';
  const bounds = ([ x, y, width, height ]) =>
    `<dc:Bounds x="${x}" y="${y}" width="${width}" height="${height}" />`;
  const shape = (element, attributes = '') => shapes.push(
    `<bpmndi:BPMNShape id="${element.id}_di" bpmnElement="${element.id}" ${attributes}>${bounds(element.bounds)}${
      element.label ? `<bpmndi:BPMNLabel>${bounds(element.label)}</bpmndi:BPMNLabel>` : ''
    }</bpmndi:BPMNShape>`
  );
  const edge = ({ id, waypoints }) => edges.push(
    `<bpmndi:BPMNEdge id="${id}_di" bpmnElement="${id}">${
      waypoints.map(([ x, y ]) => `<di:waypoint x="${x}" y="${y}" />`).join('')
    }</bpmndi:BPMNEdge>`
  );
  const laneSet = (lanes, tag, id, orientation) => {
    if (!lanes?.length) {
      return '';
    }
    return `<bpmn:${tag} id="${id}">${lanes.map(lane => {
      shape(lane, orientation);
      return `<bpmn:lane id="${lane.id}">${semantics(lane)}${
        (lane.nodes || []).map(node => `<bpmn:flowNodeRef>${node}</bpmn:flowNodeRef>`).join('')
      }${laneSet(lane.lanes, 'childLaneSet', `${lane.id}_lanes`, orientation)}</bpmn:lane>`;
    }).join('')}</bpmn:${tag}>`;
  };
  const flowElements = ({ nodes = [], flows = [] }) => [
    ...nodes.map(node => {
      const type = node.type || 'task';
      shape(node, type === 'subProcess' ? 'isExpanded="true"' : '');
      return `<bpmn:${type} id="${node.id}" ${node.name ? `name="${node.name}"` : ''} ${
        node.host ? `attachedToRef="${node.host}"` : ''
      }>${semantics(node)}${node.content ? flowElements(node.content) : ''}</bpmn:${type}>`;
    }),
    ...flows.map(flow => {
      edge(flow);
      return `<bpmn:sequenceFlow id="${flow.id}" sourceRef="${flow.from}" targetRef="${flow.to}">${
        semantics(flow)
      }</bpmn:sequenceFlow>`;
    })
  ].join('');

  let body;
  let plane = 'Process';
  if (pools) {
    plane = 'Collaboration';
    const processes = pools.map(pool => {
      const orientation = `isHorizontal="${!pool.vertical}"`;
      shape(pool, orientation);
      return `<bpmn:process id="${pool.id}_process">${
        laneSet(pool.lanes, 'laneSet', `${pool.id}_lanes`, orientation)
      }${flowElements(pool)}</bpmn:process>`;
    });
    const participants = pools.map(pool =>
      `<bpmn:participant id="${pool.id}" processRef="${pool.id}_process">${semantics(pool)}</bpmn:participant>`);
    const messages = messageFlows.map(flow => {
      edge(flow);
      return `<bpmn:messageFlow id="${flow.id}" sourceRef="${flow.from}" targetRef="${flow.to}">${
        semantics(flow)
      }</bpmn:messageFlow>`;
    });
    body = `<bpmn:collaboration id="Collaboration">${participants.join('')}${messages.join('')}</bpmn:collaboration>${processes.join('')}`;
  } else {
    body = `<bpmn:process id="Process">${flowElements(process)}</bpmn:process>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions ${NAMESPACES} id="Synthetic_Definitions">${body}
  <bpmndi:BPMNDiagram id="Diagram"><bpmndi:BPMNPlane id="Plane" bpmnElement="${plane}">
    ${[ ...shapes, ...edges ].join('\n    ')}
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`;
}
