// The rule terminology/no-unrecognized-extension-elements, with bpmnlint's own
// RuleTester. Every diagram must import without a warning, so that no case
// passes or fails only because bpmn-moddle dropped the data.
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it } from 'vitest';
import descriptor from '../../src/moddle/medical-terminology.json';

const require = createRequire(import.meta.url);
const { verify } = require('bpmnlint/lib/testers/rule-tester');
const { createModdle } = require('bpmnlint/lib/testers/helper');
const rule = require('../../lint/bpmnlint-plugin-terminology/rules/no-unrecognized-extension-elements.js');
const { PREFIX, NAMESPACE_URI, NAMESPACE_BASE, FORMER_NAMESPACE_BASE } = require(
  '../../lint/bpmnlint-plugin-terminology/lib/namespace.js'
);

// The RuleTester expects the test functions as globals.
Object.assign(globalThis, { beforeEach, describe, it });

const OTHER_VERSION = `${NAMESPACE_BASE}v2`;
const CURRENT = `xmlns:mt="${NAMESPACE_URI}"`;

// The rule knows the namespace only from lib/namespace.js.
describe('lib/namespace.js of the lint plugin', () => {
  it('has the prefix and the URI of the moddle descriptor', () => {
    expect({ prefix: PREFIX, uri: NAMESPACE_URI }).toEqual({ prefix: descriptor.prefix, uri: descriptor.uri });
  });

  it('has the URI without its version as the base', () => {
    expect(NAMESPACE_BASE).toBe(descriptor.uri.replace(/[^/]+$/, ''));
  });
});

/** A task with the given extension elements; `mt` is bound as `namespaces` says. */
const task = (extensionElements, namespaces = CURRENT, attributes = '') => diagram(
  `<bpmn:task id="Task_1" ${attributes}>
    <bpmn:extensionElements>${extensionElements}</bpmn:extensionElements>
  </bpmn:task>`,
  namespaces
);

function diagram(flowElements, namespaces = CURRENT, di = '') {
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
                  xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
                  ${namespaces}
                  id="Definitions_1" targetNamespace="https://example.invalid/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">${flowElements}</bpmn:process>
  ${di}
</bpmn:definitions>`;
}

async function parse(xml, extensions) {
  const result = await createModdle(xml, extensions);
  expect(result.warnings).toEqual([]);
  return result;
}

const registered = xml => parse(xml, { mt: descriptor });
const unregistered = xml => parse(xml);

const VALUES_0 = ['extensionElements', 'values', 0];
const report = (name, problem, { id = 'Task_1', path = VALUES_0 } = {}) => ({
  id,
  message: `${name} at ${path.join('.')} cannot be read: ${problem}`,
  path
});
const otherNamespace = uri => `its namespace is "${uri}", but the extension reads only "${NAMESPACE_URI}"`;
const NOT_REGISTERED = 'the mt moddle descriptor is not registered (moddleExtensions)';

verify('no-unrecognized-extension-elements', rule, {
  valid: [
    {
      name: 'annotations in the current namespace',
      moddleElement: registered(task('<mt:annotations><mt:annotation id="mt-ann-1" text="x" /></mt:annotations>'))
    },
    {
      name: 'annotations in the current namespace under another prefix',
      moddleElement: registered(task(
        '<term:annotations><term:annotation id="mt-ann-1" text="x" /></term:annotations>',
        `xmlns:term="${NAMESPACE_URI}"`
      ))
    },
    {
      name: 'an element without extension elements',
      moddleElement: registered(diagram('<bpmn:task id="Task_1" />'))
    },
    {
      name: 'data of another tool',
      moddleElement: registered(task('<camunda:properties><camunda:property name="a" /></camunda:properties>'))
    },
    {
      name: 'data of another tool, descriptor not registered',
      moddleElement: unregistered(task('<camunda:properties><camunda:property name="a" /></camunda:properties>'))
    },
    {
      name: 'a URI that only starts like the current one',
      moddleElement: registered(task(
        '<x:annotations />',
        `${CURRENT} xmlns:x="${NAMESPACE_BASE.replace(/\/$/, '-tools/')}v1"`
      ))
    },
    {
      name: 'a URI that only starts like the former one',
      moddleElement: registered(task(
        '<x:annotations />',
        `${CURRENT} xmlns:x="${FORMER_NAMESPACE_BASE.replace(/\/$/, '-tools/')}v1"`
      ))
    },
    {
      name: 'another namespace of this project next to the annotations',
      moddleElement: registered(task(
        '<mt:annotations /><prov:provenance />',
        `${CURRENT} xmlns:prov="${NAMESPACE_BASE.replace(/terminology\/$/, 'provenance/')}v1"`
      ))
    },
    {
      name: 'the former prefix "term" in the namespace of another tool',
      moddleElement: registered(task('<term:annotations />', `${CURRENT} xmlns:term="https://example.invalid/term"`))
    },
    {
      name: 'another registered prefix bound to a foreign URI',
      moddleElement: registered(task('<dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">x</dc:title>'))
    }
  ],

  invalid: [
    {
      name: 'data of the releases 0.1.0 to 0.1.9',
      moddleElement: registered(task(
        '<term:annotations><term:annotation id="term-ann-1" text="x" /></term:annotations>',
        'xmlns:term="https://clinical-bpmn.org/terminology/v1"'
      )),
      report: {
        id: 'Task_1',
        message: 'term:annotations at extensionElements.values.0 cannot be read: ' +
          'its namespace is "https://clinical-bpmn.org/terminology/v1" (used until release 0.1.9), ' +
          `but the extension reads only "${NAMESPACE_URI}"`,
        path: VALUES_0
      }
    },
    {
      name: 'another version of the format under a prefix of its own',
      moddleElement: registered(task(
        '<mt2:annotations><mt2:annotation id="mt-ann-1" text="x" /></mt2:annotations>',
        `${CURRENT} xmlns:mt2="${OTHER_VERSION}"`
      )),
      report: report('mt2:annotations', otherNamespace(OTHER_VERSION))
    },
    {
      name: 'another version of the format as the default namespace',
      moddleElement: registered(task(`<annotations xmlns="${OTHER_VERSION}" />`)),
      report: report('ns0:annotations', otherNamespace(OTHER_VERSION))
    },
    {
      name: 'another version of the format under the prefix "mt"',
      moddleElement: registered(task('<mt:annotations />', `xmlns:mt="${OTHER_VERSION}"`)),
      report: report('mt:annotations', otherNamespace(OTHER_VERSION))
    },
    {
      name: 'the prefix "mt" bound to another URI on the element itself',
      moddleElement: registered(task(`<mt:annotations xmlns:mt="${OTHER_VERSION}" />`)),
      report: report('mt:annotations', otherNamespace(OTHER_VERSION))
    },
    {
      name: 'the prefix "mt" bound to another URI on the BPMN element',
      moddleElement: registered(task('<mt:annotations />', CURRENT, `xmlns:mt="${OTHER_VERSION}"`)),
      report: report('mt:annotations', otherNamespace(OTHER_VERSION))
    },
    {
      name: 'the prefix "mt" bound to an unrelated URI',
      moddleElement: registered(task('<mt:annotations />', 'xmlns:mt="https://example.invalid/mt"')),
      report: report('mt:annotations', otherNamespace('https://example.invalid/mt'))
    },
    {
      name: 'the current namespace, descriptor not registered',
      moddleElement: unregistered(task('<mt:annotations />')),
      report: report('mt:annotations', NOT_REGISTERED)
    },
    {
      name: 'each element that cannot be read, and no other',
      moddleElement: registered(task(
        '<mt:annotations /><mt2:annotations /><camunda:properties /><mt2:annotations />',
        `${CURRENT} xmlns:mt2="${OTHER_VERSION}"`
      )),
      report: [1, 3].map(index => report('mt2:annotations', otherNamespace(OTHER_VERSION), {
        path: ['extensionElements', 'values', index]
      }))
    },
    {
      name: 'an element with an id of its own, under the id of the BPMN element',
      moddleElement: unregistered(task('<mt:annotation id="mt-ann-1" />')),
      report: report('mt:annotation', NOT_REGISTERED)
    },
    {
      name: 'an element below a lane set without an id, under the id of the process',
      moddleElement: unregistered(diagram(
        '<bpmn:laneSet><bpmn:extensionElements><mt:annotations /></bpmn:extensionElements></bpmn:laneSet>'
      )),
      report: report('mt:annotations', NOT_REGISTERED, {
        id: 'Process_1',
        path: ['laneSets', 0, ...VALUES_0]
      })
    },
    {
      name: 'an element in the extension of a shape',
      moddleElement: unregistered(diagram('<bpmn:task id="Task_1" />', CURRENT, `
  <bpmndi:BPMNDiagram id="Diagram_1">
    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Process_1">
      <bpmndi:BPMNShape id="Task_1_di" bpmnElement="Task_1">
        <di:extension><mt:annotations /></di:extension>
        <dc:Bounds x="0" y="0" width="100" height="80" />
      </bpmndi:BPMNShape>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>`)),
      report: report('mt:annotations', NOT_REGISTERED, { id: 'Task_1_di', path: ['extension', 'values', 0] })
    }
  ]
});
