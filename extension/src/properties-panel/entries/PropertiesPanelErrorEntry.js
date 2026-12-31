import { html } from 'htm/preact';
import { useError, useShowEntryEvent } from '@bpmn-io/properties-panel';

/**
 * Error-aware wrapper for custom controls that cannot use one of the standard
 * properties-panel field entries.
 *
 * The panel context supplies the error. `localError` keeps the message visible
 * when the host shows no findings in the panel.
 */
export function PropertiesPanelErrorEntry({
  children,
  className = '',
  id,
  localError,
  suppressErrors = []
}) {
  const globalError = useError(id);
  const error = globalError && !suppressErrors.includes(globalError)
    ? globalError
    : localError;

  if (!children && !error) {
    return null;
  }

  return html`
    <div
      class=${`${className} bio-properties-panel-entry ${error ? 'has-error' : ''}`.trim()}
      data-entry-id=${id}
    >
      ${children}
      ${error && (children
        ? html`<div class="bio-properties-panel-error" role="alert">${error}</div>`
        : html`<${FocusableError} id=${id} error=${error} />`)}
    </div>
  `;
}

/** A message without a control. `propertiesPanel.showEntry` leads to the text. */
function FocusableError({ id, error }) {
  const ref = useShowEntryEvent(id);

  return html`<div ref=${ref} class="bio-properties-panel-error" role="alert" tabIndex="-1">${error}</div>`;
}
