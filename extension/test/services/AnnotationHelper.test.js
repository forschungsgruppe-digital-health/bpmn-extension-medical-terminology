import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getAnnotations,
  getDiagramAnnotations,
  addAnnotation,
  createId,
  getUsedIds,
  getCodingKey,
  getUsedCodingKeys,
  isValidId,
  removeAnnotation,
  getAnnotationsContainer,
  ensureAnnotationsContainer,
  ensureExtensionElements
} from '../../src/services/AnnotationHelper.js';

/**
 * Minimal mock for bpmn-moddle's create() method.
 */
function createMockModdle() {
  return {
    create(type, props = {}) {
      return { $type: type, ...props };
    }
  };
}

function createBusinessObject(extensionElements = undefined) {
  return { extensionElements };
}

describe('AnnotationHelper', () => {
  let moddle;

  beforeEach(() => {
    moddle = createMockModdle();
  });

  // ─── getAnnotationsContainer ──────────────────────────────

  describe('getAnnotationsContainer()', () => {
    it('should return undefined if no extensionElements', () => {
      const bo = createBusinessObject();
      expect(getAnnotationsContainer(bo)).toBeUndefined();
    });

    it('should return undefined if no mt:Annotations', () => {
      const bo = createBusinessObject({
        values: [{ $type: 'other:Container' }]
      });
      expect(getAnnotationsContainer(bo)).toBeUndefined();
    });

    it('should find and return mt:Annotations', () => {
      const container = { $type: 'mt:Annotations', values: [] };
      const bo = createBusinessObject({ values: [container] });
      expect(getAnnotationsContainer(bo)).toBe(container);
    });
  });

  // ─── getAnnotations ───────────────────────────────────────

  describe('getAnnotations()', () => {
    it('should return empty array if no container', () => {
      expect(getAnnotations(createBusinessObject())).toEqual([]);
    });

    it('should return annotations from container', () => {
      const annotation1 = { $type: 'mt:Annotation', id: 'mt-ann-1' };
      const annotation2 = { $type: 'mt:Annotation', id: 'mt-ann-2' };
      const container = { $type: 'mt:Annotations', values: [annotation1, annotation2] };
      const bo = createBusinessObject({ values: [container] });

      const result = getAnnotations(bo);
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('mt-ann-1');
    });
  });

  describe('an element without a business object', () => {
    it.each([ undefined, null ])('has no container and no annotations (%s)', (missing) => {
      expect(getAnnotationsContainer(missing)).toBeUndefined();
      expect(getAnnotations(missing)).toEqual([]);
    });

    it('has none either when its business object is a plain object', () => {
      expect(getAnnotations({ type: 'custom:PlainWidget' })).toEqual([]);
    });
  });

  describe('ID helpers', () => {
    it('should collect used IDs', () => {
      const bo = createBusinessObject({
        values: [{
          $type: 'mt:Annotations',
          values: [
            { $type: 'mt:Annotation', id: 'mt-ann-1' },
            { $type: 'mt:Annotation', id: 'mt-ann-2' },
            { $type: 'mt:Annotation' }
          ]
        }]
      });

      expect(getUsedIds(bo)).toEqual(['mt-ann-1', 'mt-ann-2']);
    });

    it('should generate the next unique ID', () => {
      expect(createId(['mt-ann-1', 'mt-ann-2'])).toBe('mt-ann-3');
    });

    it('should validate ID format', () => {
      expect(isValidId('mt-ann-1')).toBe(true);
      expect(isValidId('mt-ann_1')).toBe(true);
      expect(isValidId('-mt-ann-')).toBe(true);
      expect(isValidId('mt-ann 1')).toBe(false);
    });
  });

  describe('coding helpers', () => {
    it('should collect used coding keys', () => {
      const bo = createBusinessObject({
        values: [{
          $type: 'mt:Annotations',
          values: [
            {
              $type: 'mt:Annotation',
              id: 'mt-ann-1',
              codings: [
                { system: 'http://snomed.info/sct', code: '123' },
                { system: 'http://loinc.org', code: '456' }
              ]
            },
            {
              $type: 'mt:Annotation',
              id: 'mt-ann-2',
              codings: [
                { system: 'http://snomed.info/sct', code: '123' }
              ]
            }
          ]
        }]
      });

      expect(getCodingKey({ system: 'http://snomed.info/sct', code: '123' })).toBe('http://snomed.info/sct|123');
      expect(getUsedCodingKeys(bo)).toEqual([
        'http://snomed.info/sct|123',
        'http://loinc.org|456',
        'http://snomed.info/sct|123'
      ]);
    });
  });

  // ─── ensureExtensionElements ──────────────────────────────

  describe('ensureExtensionElements()', () => {
    it('should create extensionElements if not present', () => {
      const bo = createBusinessObject();
      const ext = ensureExtensionElements(bo, moddle);
      expect(ext.$type).toBe('bpmn:ExtensionElements');
      expect(ext.values).toEqual([]);
      expect(bo.extensionElements).toBe(ext);
    });

    it('should return existing extensionElements', () => {
      const existing = { $type: 'bpmn:ExtensionElements', values: [{ $type: 'mt:Annotations' }] };
      const bo = createBusinessObject(existing);
      const ext = ensureExtensionElements(bo, moddle);
      expect(ext).toBe(existing);
    });
  });

  // ─── ensureAnnotationsContainer ───────────────────────────

  describe('ensureAnnotationsContainer()', () => {
    it('should create extensionElements and Annotations container if none exist', () => {
      const bo = createBusinessObject();
      const container = ensureAnnotationsContainer(bo, moddle);
      expect(container.$type).toBe('mt:Annotations');
      expect(container.values).toEqual([]);
      expect(bo.extensionElements.values).toContain(container);
    });

    it('should return existing Annotations container', () => {
      const existingContainer = { $type: 'mt:Annotations', values: [] };
      const bo = createBusinessObject({ values: [existingContainer] });
      const container = ensureAnnotationsContainer(bo, moddle);
      expect(container).toBe(existingContainer);
    });
  });

  // ─── addAnnotation ────────────────────────────────────────

  describe('addAnnotation()', () => {
    it('should add a basic annotation', () => {
      const bo = createBusinessObject();
      const annotation = addAnnotation(bo, moddle, {
        text: 'CT-Thorax mit Kontrastmittel'
      });

      expect(annotation.$type).toBe('mt:Annotation');
      expect(annotation.id).toBe('mt-ann-1');
      expect(annotation.text).toBe('CT-Thorax mit Kontrastmittel');
      expect(getAnnotations(bo)).toHaveLength(1);
    });

    it('should default the ID to mt-ann-1', () => {
      const bo = createBusinessObject();
      const annotation = addAnnotation(bo, moddle, {});
      expect(annotation.id).toBe('mt-ann-1');
    });

    it('should keep a manually provided ID', () => {
      const bo = createBusinessObject();
      const annotation = addAnnotation(bo, moddle, {
        id: 'thorax-report-type'
      });

      expect(annotation.id).toBe('thorax-report-type');
    });

    it('should add codings', () => {
      const bo = createBusinessObject();
      const annotation = addAnnotation(bo, moddle, {
        codings: [
          { system: 'http://snomed.info/sct', version: '2024', code: '169069000', display: 'CT of chest' },
          { system: 'http://fhir.de/CodeSystem/bfarm/ops', code: '3-222', display: 'CT Thorax' }
        ]
      });

      expect(annotation.codings).toHaveLength(2);
      expect(annotation.codings[0].$type).toBe('mt:Coding');
      expect(annotation.codings[0].code).toBe('169069000');
      expect(annotation.codings[0].system).toBe('http://snomed.info/sct');
      expect(annotation.codings[0].version).toBe('2024');
      expect(annotation.codings[1].code).toBe('3-222');
    });


    it('should add multiple annotations to the same element', () => {
      const bo = createBusinessObject();
      addAnnotation(bo, moddle, { text: 'First' });
      addAnnotation(bo, moddle, { text: 'Second' });

      const annotations = getAnnotations(bo);
      expect(annotations).toHaveLength(2);
      expect(annotations[0].id).toBe('mt-ann-1');
      expect(annotations[1].id).toBe('mt-ann-2');
    });

    it('should set $parent references correctly', () => {
      const bo = createBusinessObject();
      const annotation = addAnnotation(bo, moddle, {
        codings: [{ system: 'http://snomed.info/sct', code: '123' }]
      });

      expect(annotation.$parent.$type).toBe('mt:Annotations');
      expect(annotation.codings[0].$parent).toBe(annotation);
    });

    it('should mint diagram-unique IDs across sibling elements linked by $parent', () => {
      const task1 = { $type: 'bpmn:Task', id: 'Task_1' };
      const task2 = { $type: 'bpmn:Task', id: 'Task_2' };
      const process = { $type: 'bpmn:Process', flowElements: [task1, task2] };
      task1.$parent = process;
      task2.$parent = process;

      const first = addAnnotation(task1, moddle, { text: 'First task' });
      const second = addAnnotation(task2, moddle, { text: 'Second task' });

      expect(first.id).toBe('mt-ann-1');
      expect(second.id).toBe('mt-ann-2');
    });

    it('reads the annotations of the whole model, also of elements without a shape', () => {
      const task = { $type: 'bpmn:Task', id: 'Task_1' };
      const dataObject = { $type: 'bpmn:DataObject', id: 'DataObject_1' };
      const reference = { $type: 'bpmn:DataObjectReference', id: 'DataObjectReference_1', dataObjectRef: dataObject };
      const process = { $type: 'bpmn:Process', flowElements: [task, reference, dataObject] };
      const detached = { $type: 'bpmn:Task', id: 'Task_Detached' };
      [task, dataObject, reference].forEach(element => { element.$parent = process; });

      const onTask = addAnnotation(task, moddle, { text: 'Task' });
      const onDataObject = addAnnotation(dataObject, moddle, { text: 'Data object' });
      const onDetached = addAnnotation(detached, moddle, { text: 'Detached' });

      expect(getDiagramAnnotations(reference)).toEqual([onTask, onDataObject]);
      expect(getDiagramAnnotations(detached)).toEqual([onDetached]);
      expect(getDiagramAnnotations(undefined)).toEqual([]);
      expect(onDataObject.id).toBe('mt-ann-2');
      expect(addAnnotation(reference, moddle, { text: 'Reference' }).id).toBe('mt-ann-3');
    });

    it('removes characters that XML forbids from text and display', () => {
      const annotation = addAnnotation(createBusinessObject(), moddle, {
        text: 'one\u000B two\u0000\uFFFF\tthree\r\nfour\rfive\nsix 😀\uD83D',
        codings: [{ system: 'https://example.invalid/cs', code: 'TEST', display: 'Synthetic\u000C\tcode\uFFFE' }]
      });

      expect(annotation.text).toBe('one two three\nfour\nfive\nsix 😀');
      expect(annotation.codings[0].display).toBe('Synthetic code');
    });

    it('leaves the text out when only forbidden characters were given', () => {
      const annotation = addAnnotation(createBusinessObject(), moddle, { text: '\u0001\u001F' });
      expect(annotation).not.toHaveProperty('text');
    });
  });

  // ─── removeAnnotation ─────────────────────────────────────

  describe('removeAnnotation()', () => {
    it('should remove annotation at given index', () => {
      const bo = createBusinessObject();
      addAnnotation(bo, moddle, { text: 'First' });
      addAnnotation(bo, moddle, { text: 'Second' });
      addAnnotation(bo, moddle, { text: 'Third' });

      removeAnnotation(bo, 1);
      const annotations = getAnnotations(bo);
      expect(annotations).toHaveLength(2);
      expect(annotations[0].text).toBe('First');
      expect(annotations[1].text).toBe('Third');
    });

    it('should handle out-of-bounds index gracefully', () => {
      const bo = createBusinessObject();
      addAnnotation(bo, moddle, { text: 'Only' });
      removeAnnotation(bo, 5); // out of bounds
      expect(getAnnotations(bo)).toHaveLength(1);
    });

    it('should handle negative index gracefully', () => {
      const bo = createBusinessObject();
      addAnnotation(bo, moddle, { text: 'Only' });
      removeAnnotation(bo, -1);
      expect(getAnnotations(bo)).toHaveLength(1);
    });

    it('should handle missing container gracefully', () => {
      const bo = createBusinessObject();
      expect(() => removeAnnotation(bo, 0)).not.toThrow();
    });

    it('removes the containers with the last annotation', () => {
      const bo = createBusinessObject();
      addAnnotation(bo, moddle, { text: 'First' });
      addAnnotation(bo, moddle, { text: 'Second' });

      removeAnnotation(bo, 0);
      expect(getAnnotationsContainer(bo).values).toHaveLength(1);
      removeAnnotation(bo, 0);
      expect(bo).not.toHaveProperty('extensionElements');

      expect(addAnnotation(bo, moddle, { text: 'Third' }).id).toBe('mt-ann-1');
      expect(getAnnotations(bo)).toHaveLength(1);
    });

    it('keeps other extension elements when the last annotation goes', () => {
      const foreign = { $type: 'test:metadata' };
      const bo = createBusinessObject({ $type: 'bpmn:ExtensionElements', values: [foreign] });
      addAnnotation(bo, moddle, { text: 'Only' });

      removeAnnotation(bo, 0);
      expect(bo.extensionElements.values).toEqual([foreign]);
    });

    it('keeps a container that carries foreign attributes', () => {
      const bo = createBusinessObject();
      addAnnotation(bo, moddle, { text: 'Only' });
      const container = getAnnotationsContainer(bo);
      container.$attrs = { 'xmlns:test': 'https://example.invalid/test', 'test:flag': 'keep' };

      removeAnnotation(bo, 0);
      expect(getAnnotationsContainer(bo)).toBe(container);
      expect(container.values).toEqual([]);
    });

  });
});
