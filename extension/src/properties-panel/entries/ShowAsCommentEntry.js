import { html } from 'htm/preact';
import { useEffect, useState } from '@bpmn-io/properties-panel/preact/hooks';
import { ToggleSwitchEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { TERMINOLOGY_ERROR_EVENT } from '../error-contract.js';
import { useTranslate } from '../useTranslate.js';

export const SHOW_AS_COMMENT_ENTRY_ID = 'medical-terminology-show-as-comment';

/**
 * Global switch that creates or removes BPMN TextAnnotations for terminology
 * data. Renders nothing when the optional diagram module is not installed.
 */
export function ShowAsCommentEntry(props) {
  const { element, id = SHOW_AS_COMMENT_ENTRY_ID } = props;
  const translate = useTranslate();
  const eventBus = useService('eventBus', false);
  const visibility = useService('terminologyCommentVisibility', false);
  const [ , setRefresh ] = useState(0);
  const [ failures, setFailures ] = useState(0);

  useEffect(() => {
    if (!eventBus) {
      return undefined;
    }
    const refresh = () => setRefresh((value) => value + 1);
    eventBus.on('terminology.comments.changed', refresh);
    return () => eventBus.off('terminology.comments.changed', refresh);
  }, [ eventBus ]);

  if (!visibility) {
    return null;
  }

  const setVisible = (value) => {
    try {
      visibility.setVisible(value);
    } catch (error) {
      console.error('Failed to toggle generated terminology comments.', error);
      eventBus?.fire(TERMINOLOGY_ERROR_EVENT, { element, error, operation: 'toggleComments' });
      setFailures((count) => count + 1);
    }
  };

  // The switch keeps its own value while the service state is unchanged. After
  // a failure it is created anew, so that it shows the actual state again.
  return html`<${ToggleSwitchEntry}
    key=${failures}
    id=${id}
    element=${element}
    label=${translate('Show terminology as BPMN comments')}
    inline=${true}
    getValue=${() => visibility.isVisible()}
    setValue=${setVisible}
  />`;
}
