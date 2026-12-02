import { describe, expect, it } from 'vitest';
import { DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG, resolveTerminologyPropertiesConfig } from '../../src/properties-panel/config.js';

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

  it('accepts custom namespaced element types in target, include, and exclude lists', () => {
    const config = resolveTerminologyPropertiesConfig({
      targetTypes: ['bpmn:Task', 'custom:ClinicalStep'],
      includeTypes: ['my-ext:Special_Flow', 'vendor.v1:DecisionNode'],
      excludeTypes: ['custom:InternalStep']
    });

    expect(config.targetTypes).toEqual(['bpmn:Task', 'custom:ClinicalStep']);
    expect(config.includeTypes).toEqual(['my-ext:Special_Flow', 'vendor.v1:DecisionNode']);
    expect(config.excludeTypes).toEqual(['custom:InternalStep']);
  });

  it.each(['bpmn:Task', [null], ['Task'], ['bpmn:'], [':Task'], ['123:Task'], ['bpmn:123']])(
    'rejects invalid targetTypes: %j',
    targetTypes => {
      expect(() => resolveTerminologyPropertiesConfig({ targetTypes })).toThrow(TypeError);
    }
  );

  it.each(['bpmn:Task', [null], ['Task'], ['bpmn:'], [':Task'], ['123:Task'], ['bpmn:123']])(
    'rejects invalid includeTypes: %j',
    includeTypes => {
      expect(() => resolveTerminologyPropertiesConfig({ includeTypes })).toThrow(TypeError);
    }
  );

  it.each(['bpmn:Task', [null], ['Task'], ['bpmn:'], [':Task'], ['123:Task'], ['bpmn:123']])(
    'rejects invalid excludeTypes: %j',
    excludeTypes => {
      expect(() => resolveTerminologyPropertiesConfig({ excludeTypes })).toThrow(TypeError);
    }
  );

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
