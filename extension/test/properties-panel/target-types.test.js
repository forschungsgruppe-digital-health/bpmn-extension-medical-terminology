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

const CUSTOM_EXTENSION_DESCRIPTOR = {
  name: 'CustomProcess',
  uri: 'https://example.org/ns/cp',
  prefix: 'cp',
  types: [
    {
      name: 'QualityIndicator',
      superClass: ['bpmn:DataObjectReference']
    },
    {
      name: 'QualityAspect',
      superClass: ['bpmn:DataObjectReference']
    }
  ]
};

const moddle = new BpmnModdle({ cp: CUSTOM_EXTENSION_DESCRIPTOR });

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

  it.each([
    'bpmn:ExclusiveGateway',
    'bpmn:ParallelGateway',
    'bpmn:InclusiveGateway',
    'bpmn:EventBasedGateway',
    'bpmn:ComplexGateway'
  ])('enables standard gateway %s by default', gatewayType => {
    expect(groupsFor(gatewayType)[0].entries).toHaveLength(3);
  });

  it('does not implicitly match foreign Moddle subclasses of default BPMN types', () => {
    expect(groupsFor('bpmn:DataObjectReference')[0].entries).toHaveLength(3);
    expect(groupsFor('cp:QualityIndicator')[0].entries).toHaveLength(2);
    expect(groupsFor('cp:QualityAspect')[0].entries).toHaveLength(2);
  });

  it('allows explicitly including and excluding foreign Moddle types', () => {
    expect(groupsFor('cp:QualityIndicator', {
      includeTypes: ['cp:QualityIndicator']
    })[0].entries).toHaveLength(3);

    expect(groupsFor('cp:QualityIndicator', {
      targetTypes: ['cp:QualityIndicator', 'cp:QualityAspect'],
      excludeTypes: ['cp:QualityIndicator']
    })[0].entries).toHaveLength(2);

    expect(groupsFor('cp:QualityAspect', {
      targetTypes: ['cp:QualityIndicator', 'cp:QualityAspect'],
      excludeTypes: ['cp:QualityIndicator']
    })[0].entries).toHaveLength(3);
  });

  describe('custom element types of the host', () => {
    const customModdle = new BpmnModdle({
      custom: {
        name: 'CustomClinical',
        uri: 'https://example.org/ns/custom-clinical',
        prefix: 'custom',
        types: [
          { name: 'ClinicalNode', superClass: ['bpmn:FlowNode'] },
          { name: 'SpecializedClinicalNode', superClass: ['custom:ClinicalNode'] },
          { name: 'CareLink', superClass: ['bpmn:SequenceFlow'] },
          { name: 'Setting', superClass: ['Element'] }
        ]
      }
    });

    function entriesFor(element, config) {
      const provider = new TerminologyPropertiesProvider(
        { registerProvider() {} }, text => text, config
      );

      return provider.getGroups(element)([])[0].entries;
    }

    const node = type => ({ type, businessObject: customModdle.create(type) });

    it('enables a custom shape and a custom connection type', () => {
      const config = { includeTypes: ['custom:ClinicalNode', 'custom:CareLink'] };

      expect(entriesFor(node('custom:ClinicalNode'), config)).toHaveLength(3);
      expect(entriesFor(node('custom:CareLink'), config)).toHaveLength(3);
      expect(entriesFor(node('custom:ClinicalNode'))).toHaveLength(2);
    });

    it('follows the inheritance among the custom types, for including and excluding', () => {
      expect(entriesFor(node('custom:SpecializedClinicalNode'), {
        includeTypes: ['custom:ClinicalNode']
      })).toHaveLength(3);

      const config = {
        includeTypes: ['custom:ClinicalNode'],
        excludeTypes: ['custom:SpecializedClinicalNode']
      };
      expect(entriesFor(node('custom:ClinicalNode'), config)).toHaveLength(3);
      expect(entriesFor(node('custom:SpecializedClinicalNode'), config)).toHaveLength(2);

      expect(entriesFor(node('custom:SpecializedClinicalNode'), {
        targetTypes: ['custom:SpecializedClinicalNode'],
        excludeTypes: ['custom:ClinicalNode']
      })).toHaveLength(2);
    });

    it('matches the type of the diagram element when it differs from the type of its business object', () => {
      // An element factory of the host may draw a BPMN task as an element of its own type.
      const widget = { type: 'custom:CanvasWidget', businessObject: moddle.create('bpmn:Task') };

      expect(entriesFor(widget, { targetTypes: ['custom:CanvasWidget'] })).toHaveLength(3);
      expect(entriesFor(widget, { excludeTypes: ['custom:CanvasWidget'] })).toHaveLength(2);
      expect(entriesFor(widget, { targetTypes: ['custom:OtherWidget'] })).toHaveLength(2);
    });

    it.each([
      [ 'no business object', { type: 'custom:CanvasWidget' } ],
      [ 'a business object that is no moddle element', { type: 'custom:CanvasWidget', businessObject: { type: 'custom:CanvasWidget' } } ],
      [ 'a moddle type without extension elements', { type: 'custom:Setting', businessObject: customModdle.create('custom:Setting') } ]
    ])('offers no editor for an element with %s, which cannot store mt: data', (_, element) => {
      const entries = entriesFor(element, { includeTypes: ['custom:CanvasWidget', 'custom:Setting'] });

      expect(entries.map(entry => entry.id)).toEqual([ 'show-badges', 'show-as-comment' ]);
    });

    it('reports whether a custom element is annotated', () => {
      const element = node('custom:ClinicalNode');
      const [ , , entry ] = entriesFor(element, { includeTypes: ['custom:ClinicalNode'] });

      expect(entry.isEdited()).toBeFalsy();
    });
  });
});
