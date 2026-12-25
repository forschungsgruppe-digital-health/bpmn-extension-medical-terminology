// The table "Translation keys" of the documentation is the dictionary, so the
// demo needs no second list of the texts.
import guide from '../../docs-site/src/content/docs/properties-panel.md?raw';

const GERMAN = new Map(
  [ ...guide.split('### Translation keys')[1].split(/\n## /)[0].matchAll(/^\| `([^`]+)` \| (.+) \|$/gm) ]
    .map(([ , key, german ]) => [ key, german ])
);

const TERMINOLOGY_GROUP = '[data-group-id="group-medical-terminology"]';

/**
 * German texts for the terminology group of the properties panel and the `MT`
 * badges, as a host adds them: a `translate` service in place of the one of
 * bpmn-js. A text without a translation, such as those of bpmn-js itself, stays
 * English.
 *
 * @param {() => string} getLanguage - Read for each text, so that the service
 *   follows the DE | EN switch.
 * @returns {{ translate: [ 'value', Function ] }} A bpmn-js module.
 */
export function createPanelTranslateModule(getLanguage) {
  function translate(template, replacements = {}) {
    const text = (getLanguage() === 'de' && GERMAN.get(template)) || template;

    return text.replace(/{([^}]+)}/g, (placeholder, key) =>
      key in replacements ? replacements[key] : placeholder
    );
  }

  return { translate: [ 'value', translate ] };
}

/**
 * Draw the panel and the badges again after the language has changed. An open
 * annotation form keeps its content.
 *
 * @param {import('bpmn-js/lib/Modeler').default} modeler
 */
export function refreshPanelLanguage(modeler) {
  modeler.get('eventBus').fire('propertiesPanel.providersChanged');

  const badges = modeler.get('terminologyBadgeRenderer', false);

  if (badges?.isVisible()) {
    badges.setVisible(false);
    badges.setVisible(true);
  }
}

/**
 * Name the language of the terminology group for screen readers: it is the only
 * translated part of `<main lang="en">`. The panel renders the group anew for
 * each kind of element.
 *
 * @param {Element} panel
 * @param {() => string} getLanguage
 */
export function markPanelLanguage(panel, getLanguage) {
  const mark = () => panel.querySelector(TERMINOLOGY_GROUP)?.setAttribute('lang', getLanguage());

  new MutationObserver(mark).observe(panel, { childList: true, subtree: true, characterData: true });
}
