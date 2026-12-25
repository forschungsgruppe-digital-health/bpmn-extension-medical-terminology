import { BpmnModdle } from 'bpmn-moddle';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import descriptor from '../../src/moddle/medical-terminology.json';
import {
  addAnnotation,
  createId,
  getAnnotations,
  getCodingKey,
  isValidId
} from '../../src/services/AnnotationHelper.js';
import { anyText, controlText, fc, storedText, xmlText } from '../helpers/property-testing.js';

const moddle = new BpmnModdle({ mt: descriptor });
const { DOMParser } = new JSDOM('').window;

const annotations = (text, identifier = text) => fc.array(fc.record({
  text,
  codings: fc.array(
    fc.record({ system: identifier, code: identifier, display: text, version: identifier }),
    { maxLength: 3 }
  )
}), { minLength: 1, maxLength: 3 });

function createTask(inputs) {
  const task = moddle.create('bpmn:Task', { id: 'Task_1' });
  inputs.forEach(input => addAnnotation(task, moddle, input));
  return task;
}

// addAnnotation leaves an empty text or version out instead of writing `text=""`.
const expected = inputs => inputs.map((input, index) => ({
  id: `mt-ann-${index + 1}`,
  text: storedText(input.text) || undefined,
  codings: input.codings.map(coding => ({
    ...coding,
    display: storedText(coding.display),
    version: coding.version || undefined
  }))
}));

const read = (items, get, codingsOf) => items.map(item => ({
  id: get(item, 'id'),
  text: get(item, 'text'),
  codings: codingsOf(item).map(coding => ({
    system: get(coding, 'system'),
    code: get(coding, 'code'),
    display: get(coding, 'display'),
    version: get(coding, 'version')
  }))
}));

describe('mt: annotations in BPMN XML (property-based)', () => {
  it('survive export and import through bpmn-moddle for any text', async () => {
    await fc.assert(fc.asyncProperty(annotations(anyText), async inputs => {
      const { xml } = await moddle.toXML(createTask(inputs));
      const { rootElement, warnings } = await moddle.fromXML(xml, 'bpmn:Task');

      expect(warnings).toEqual([]);
      expect(read(getAnnotations(rootElement), (item, name) => item[name], item => item.codings || []))
        .toEqual(expected(inputs));
    }));
  });

  // Another tool reads the file with a strict XML parser. Text and display may
  // hold any character: addAnnotation removes what XML 1.0 forbids. The parts of
  // a code are stored as given, so `xmlText` leaves such characters out there.
  it('are read unchanged by a strict XML parser', async () => {
    await fc.assert(fc.asyncProperty(annotations(controlText, xmlText), async inputs => {
      const { xml } = await moddle.toXML(createTask(inputs));
      const document = new DOMParser().parseFromString(xml, 'application/xml');

      expect(read(
        [...document.getElementsByTagName('mt:annotation')],
        (node, name) => node.getAttribute(name) ?? undefined,
        node => [...node.getElementsByTagName('mt:coding')]
      )).toEqual(expected(inputs));
    }));
  });
});

describe('annotation identifiers and keys (property-based)', () => {
  it('mints a valid identifier that is not in use', () => {
    const ids = fc.array(fc.oneof(fc.integer({ min: 0, max: 12 }).map(n => `mt-ann-${n}`), fc.string()));

    fc.assert(fc.property(ids, existing => {
      const id = createId(existing);
      expect(isValidId(id)).toBe(true);
      expect(existing).not.toContain(id);
    }));
  });

  it('gives two codings the same key exactly when system and code are equal', () => {
    // `|` separates the parts and is not a legal URI character.
    const part = fc.string({ unit: fc.constantFrom('a', ' '), maxLength: 3 });
    const coding = fc.record({ system: part, code: fc.oneof(part, part.map(code => `${code}|x`)) });

    fc.assert(fc.property(coding, coding, (first, second) => {
      const comparable = [first, second].every(({ system, code }) => system.trim() && code.trim());
      const equal = first.system.trim() === second.system.trim() && first.code.trim() === second.code.trim();

      expect(getCodingKey(first) !== '' && getCodingKey(first) === getCodingKey(second))
        .toBe(Boolean(comparable && equal));
    }));
  });
});
