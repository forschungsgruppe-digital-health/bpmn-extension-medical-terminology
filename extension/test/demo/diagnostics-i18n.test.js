import {
  COUNT_TEMPLATES,
  SEVERITY_NAMES,
  TEXTS
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import { describe, expect, it } from 'vitest';
import { GERMAN } from '../../../demo/src/diagnostics-i18n.js';

const placeholders = text => [ ...text.matchAll(/{([^}]+)}/g) ].map(([ , name ]) => name).sort();

describe('German texts of the findings list and the markers', () => {
  it('cover exactly the texts of the library', () => {
    const texts = [ TEXTS, SEVERITY_NAMES, COUNT_TEMPLATES ].flatMap(group => Object.values(group).flat());

    expect([ ...GERMAN.keys() ].sort()).toEqual([ ...new Set(texts) ].sort());
  });

  it('keep the placeholders', () => {
    for (const [ english, german ] of GERMAN) {
      expect(placeholders(german), english).toEqual(placeholders(english));
    }
  });
});
