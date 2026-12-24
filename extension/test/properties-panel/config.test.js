import { describe, expect, it } from 'vitest';
import { DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG, resolveTerminologyPropertiesConfig } from '../../src/properties-panel/config.js';

// Not an array, not a string, no prefix, no name, or a part that is no XML name.
const INVALID_TYPE_LISTS = [
  'bpmn:Task', [null], ['Task'], ['bpmn:'], [':Task'], ['123:Task'], ['bpmn:123'],
  ['a:b:c'], ['bpmn: Task'], ['-ext:Task'], ['custom:.Step']
];

describe('terminology properties configuration', () => {
  it('showAnnotations: false preserves the disabled annotation setting', () => {
    expect(resolveTerminologyPropertiesConfig({ showAnnotations: false }))
      .toMatchObject({ showAnnotations: false });
  });

  it('enables showBadges by default and preserves showBadges: false', () => {
    expect(DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG.showBadges).toBe(true);
    expect(resolveTerminologyPropertiesConfig()).toMatchObject({ showBadges: true });
    expect(resolveTerminologyPropertiesConfig({ showBadges: false }))
      .toMatchObject({ showBadges: false });
  });
  it('keeps the existing element types by default', () => {
    expect(resolveTerminologyPropertiesConfig().targetTypes)
      .toEqual(DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG.targetTypes);
  });

  it('replaces defaults with a custom list and preserves an empty list', () => {
    expect(resolveTerminologyPropertiesConfig({ targetTypes: ['bpmn:Participant'] }).targetTypes)
      .toEqual(['bpmn:Participant']);
    expect(resolveTerminologyPropertiesConfig({ targetTypes: [] }).targetTypes).toEqual([]);
  });

  it('defaults include and exclude lists to empty arrays', () => {
    expect(resolveTerminologyPropertiesConfig()).toMatchObject({
      includeTypes: [],
      excludeTypes: []
    });
  });

  it('copies include and exclude lists without changing the defaults', () => {
    const config = resolveTerminologyPropertiesConfig({
      includeTypes: ['bpmn:Participant'],
      excludeTypes: ['bpmn:UserTask']
    });

    expect(config.targetTypes).toEqual(DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG.targetTypes);
    expect(config.includeTypes).toEqual(['bpmn:Participant']);
    expect(config.excludeTypes).toEqual(['bpmn:UserTask']);
  });

  it.each(INVALID_TYPE_LISTS)('rejects invalid targetTypes: %j', targetTypes => {
    expect(() => resolveTerminologyPropertiesConfig({ targetTypes })).toThrow(TypeError);
  });

  it.each(INVALID_TYPE_LISTS)('rejects invalid includeTypes: %j', includeTypes => {
    expect(() => resolveTerminologyPropertiesConfig({ includeTypes })).toThrow(TypeError);
  });

  it.each(INVALID_TYPE_LISTS)('rejects invalid excludeTypes: %j', excludeTypes => {
    expect(() => resolveTerminologyPropertiesConfig({ excludeTypes })).toThrow(TypeError);
  });

  it('accepts qualified Moddle type names from non-bpmn namespaces', () => {
    const config = resolveTerminologyPropertiesConfig({
      targetTypes: ['bpmn:Task', 'cp:QualityIndicator'],
      includeTypes: ['custom-ns:ClinicalNote'],
      excludeTypes: ['cp:QualityAspect']
    });

    expect(config.targetTypes).toEqual(['bpmn:Task', 'cp:QualityIndicator']);
    expect(config.includeTypes).toEqual(['custom-ns:ClinicalNote']);
    expect(config.excludeTypes).toEqual(['cp:QualityAspect']);
  });

  it('accepts the names of custom element types: letters, digits, dots, underscores and hyphens', () => {
    const config = resolveTerminologyPropertiesConfig({
      targetTypes: ['bpmn:Task', 'custom:ClinicalStep'],
      includeTypes: ['my-ext:Special_Flow', 'vendor.v1:Decision.Node', '_internal:_Step-2'],
      excludeTypes: ['custom:InternalStep']
    });

    expect(config.targetTypes).toEqual(['bpmn:Task', 'custom:ClinicalStep']);
    expect(config.includeTypes).toEqual(['my-ext:Special_Flow', 'vendor.v1:Decision.Node', '_internal:_Step-2']);
    expect(config.excludeTypes).toEqual(['custom:InternalStep']);
  });

  it('names the expected form when a type list is rejected', () => {
    expect(() => resolveTerminologyPropertiesConfig({ includeTypes: ['ClinicalStep'] }))
      .toThrow('includeTypes must be an array of qualified Moddle type names (for example bpmn:Task or custom:Element).');
  });

  it('throttles server searches by default: 300 ms and three characters', () => {
    expect(DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG).toMatchObject({
      serverSearchDebounceMs: 300,
      serverSearchMinLength: 3
    });
    expect(resolveTerminologyPropertiesConfig()).toMatchObject({
      serverSearchDebounceMs: 300,
      serverSearchMinLength: 3
    });
  });

  it('accepts other server search throttling values, including no delay', () => {
    expect(resolveTerminologyPropertiesConfig({
      serverSearchDebounceMs: 0,
      serverSearchMinLength: 1
    })).toMatchObject({
      serverSearchDebounceMs: 0,
      serverSearchMinLength: 1
    });
  });

  it.each([-1, 1.5, '300', Number.NaN])('rejects an invalid serverSearchDebounceMs: %j', serverSearchDebounceMs => {
    expect(() => resolveTerminologyPropertiesConfig({ serverSearchDebounceMs })).toThrow(TypeError);
  });

  it.each([0, -1, 2.5, '3'])('rejects an invalid serverSearchMinLength: %j', serverSearchMinLength => {
    expect(() => resolveTerminologyPropertiesConfig({ serverSearchMinLength })).toThrow(TypeError);
  });
});
