import { describe, expect, it, vi } from 'vitest';
import { BpmnModdle } from 'bpmn-moddle';

vi.mock('../../src/properties-panel/entries/AnnotationListEntry.js', () => ({
  AnnotationListEntry: () => null
}));

vi.mock('../../src/properties-panel/entries/ShowAsCommentEntry.js', () => ({
  ShowAsCommentEntry: () => null,
  SHOW_AS_COMMENT_ENTRY_ID: 'show-as-comment'
}));

vi.mock('../../src/properties-panel/entries/ShowBadgesEntry.js', () => ({
  ShowBadgesEntry: () => null,
  SHOW_BADGES_ENTRY_ID: 'show-badges'
}));

import TerminologyPropertiesProvider from '../../src/properties-panel/TerminologyPropertiesProvider.js';

const moddle = new BpmnModdle();

function groupsFor(type, config) {
  const provider = new TerminologyPropertiesProvider(
    { registerProvider() {} }, text => text, config
  );
  return provider.getGroups({ businessObject: moddle.create(type) })([]);
}

describe('annotation target types', () => {
  it('always shows the terminology group and only enables annotation editing for target types', () => {
    const taskGroup = groupsFor('bpmn:Task')[0];
    const participantGroup = groupsFor('bpmn:Participant')[0];

    expect(taskGroup.entries.map(entry => entry.id)).toEqual([
      'show-badges',
      'show-as-comment',
      'medical-terminology'
    ]);
    expect(participantGroup.entries.map(entry => entry.id)).toEqual([
      'show-badges',
      'show-as-comment'
    ]);
  });

  it('enables a new type and excludes the previous defaults', () => {
    const config = { targetTypes: ['bpmn:Participant'] };
    expect(groupsFor('bpmn:Participant', config)[0].entries).toHaveLength(3);
    expect(groupsFor('bpmn:Task', config)[0].entries).toHaveLength(2);
  });

  it('matches BPMN inheritance', () => {
    expect(groupsFor('bpmn:UserTask', { targetTypes: ['bpmn:Task'] })[0].entries).toHaveLength(3);
  });

  it('enables sequence flows by default', () => {
    expect(groupsFor('bpmn:SequenceFlow')[0].entries).toHaveLength(3);
  });

  it('adds included types to the defaults', () => {
    expect(groupsFor('bpmn:Task', { includeTypes: ['bpmn:Participant'] })[0].entries).toHaveLength(3);
    expect(groupsFor('bpmn:Participant', { includeTypes: ['bpmn:Participant'] })[0].entries).toHaveLength(3);
  });

  it('excludes a type from included defaults, including inherited matches', () => {
    const config = { excludeTypes: ['bpmn:UserTask'] };
    expect(groupsFor('bpmn:Task', config)[0].entries).toHaveLength(3);
    expect(groupsFor('bpmn:UserTask', config)[0].entries).toHaveLength(2);
    expect(groupsFor('bpmn:ServiceTask', config)[0].entries).toHaveLength(3);
  });

  it('applies exclusions after custom target and include types', () => {
    const config = {
      targetTypes: ['bpmn:Task'],
      includeTypes: ['bpmn:Participant'],
      excludeTypes: ['bpmn:Task']
    };
    expect(groupsFor('bpmn:UserTask', config)[0].entries).toHaveLength(2);
    expect(groupsFor('bpmn:Participant', config)).toHaveLength(1);
  });

  it('supports disabling all types or the entire panel', () => {
    expect(groupsFor('bpmn:Task', { targetTypes: [] })[0].entries).toHaveLength(2);
    expect(groupsFor('bpmn:Task', { showAnnotations: false })[0].entries).toHaveLength(2);
  });

  it('supports custom moddle element types and inheritance via includeTypes and excludeTypes', () => {
    const customModdle = new BpmnModdle({
      custom: {
        name: 'CustomClinical',
        uri: 'https://example.org/ns/custom',
        prefix: 'custom',
        types: [
          { name: 'ClinicalNode', superClass: ['bpmn:FlowNode'] },
          { name: 'SpecializedClinicalNode', superClass: ['custom:ClinicalNode'] }
        ]
      }
    });
    const provider = new TerminologyPropertiesProvider(
      { registerProvider() {} },
      text => text,
      {
        includeTypes: ['custom:ClinicalNode'],
        excludeTypes: ['custom:SpecializedClinicalNode']
      }
    );

    const baseNodeGroups = provider.getGroups({
      businessObject: customModdle.create('custom:ClinicalNode')
    })([]);
    const subNodeGroups = provider.getGroups({
      businessObject: customModdle.create('custom:SpecializedClinicalNode')
    })([]);

    expect(baseNodeGroups[0].entries).toHaveLength(3);
    expect(subNodeGroups[0].entries).toHaveLength(2);
  });

  it('matches custom diagram elements without moddle $instanceOf', () => {
    const provider = new TerminologyPropertiesProvider(
      { registerProvider() {} },
      text => text,
      { includeTypes: ['custom:CanvasWidget'] }
    );

    const groups = provider.getGroups({ type: 'custom:CanvasWidget' })([]);
    expect(groups[0].entries).toHaveLength(3);
    expect(groups[0].entries[2].isEdited()).toBeFalsy();
  });

});
