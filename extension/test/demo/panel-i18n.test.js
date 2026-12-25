// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createPanelTranslateModule,
  markPanelLanguage,
  refreshPanelLanguage
} from '../../../demo/src/panel-i18n.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('demo properties panel in German', () => {
  it('follows the language of the page and fills the placeholders', () => {
    let language = 'de';
    const [ , translate ] = createPanelTranslateModule(() => language).translate;

    expect(translate('+ Add annotation')).toBe('+ Annotation hinzufügen');
    expect(translate('{count} terminology annotation(s)', { count: 0 })).toBe('0 Terminologie-Annotation(en)');
    expect(translate('Showing {count} of {total} results', { count: 15 })).toBe('15 von {total} Ergebnissen angezeigt');

    language = 'en';
    expect(translate('+ Add annotation')).toBe('+ Add annotation');
    expect(translate('{count} terminology annotation(s)', { count: 2 })).toBe('2 terminology annotation(s)');
  });

  it('leaves the texts of bpmn-js and other tables of the guide untranslated', () => {
    const [ , translate ] = createPanelTranslateModule(() => 'de').translate;

    expect(translate('Append {type}', { type: 'Task' })).toBe('Append Task');
    expect(translate('toggleComments')).toBe('toggleComments');
  });

  it.each([ true, false ])('draws the panel and visible badges again (badges on: %s)', visible => {
    const fire = vi.fn();
    const setVisible = vi.fn();
    const services = { eventBus: { fire }, terminologyBadgeRenderer: { isVisible: () => visible, setVisible } };

    refreshPanelLanguage({ get: name => services[name] });

    expect(fire).toHaveBeenCalledWith('propertiesPanel.providersChanged');
    expect(setVisible.mock.calls).toEqual(visible ? [ [ false ], [ true ] ] : []);
  });

  it('names the language of the terminology group each time the panel is drawn', async () => {
    let language = 'de';
    const draw = () => {
      document.body.innerHTML = '<div data-group-id="group-general"></div><div data-group-id="group-medical-terminology"></div>';
    };
    const getLanguages = () => [ ...document.querySelectorAll('[data-group-id]') ].map(node => node.getAttribute('lang'));
    markPanelLanguage(document.body, () => language);

    draw();
    await vi.waitFor(() => expect(getLanguages()).toEqual([ null, 'de' ]));

    language = 'en';
    draw();
    await vi.waitFor(() => expect(getLanguages()).toEqual([ null, 'en' ]));
  });
});
