import {
  ANNOTATION_FORM_ENTRY_ID,
  ANNOTATION_ID_ENTRY_ID,
  ANNOTATION_SEARCH_ENTRY_ID,
  MEDICAL_TERMINOLOGY_ENTRY_ID
} from './error-contract.js';
import { createTranslate } from '../services/Translate.js';
import { describeServerProblem } from './search-errors.js';

/** Source name of all findings of this extension. */
export const TERMINOLOGY_FINDINGS_SOURCE = 'medical-terminology';

// Order of the findings of one form. The first one shows at the group.
const FORM_ENTRY_IDS = Object.freeze([
  ANNOTATION_SEARCH_ENTRY_ID,
  ANNOTATION_FORM_ENTRY_ID,
  ANNOTATION_ID_ENTRY_ID
]);

let instances = 0;

/**
 * Reports the problems of this extension as findings to the service
 * `bpmPlusDiagnostics` of `@forschungsgruppe-digital-health/bpm-plus-diagnostics`.
 *
 * - Problems of the open annotation form belong to an element and to a field.
 *   They are withdrawn together with the form.
 * - A terminology server that does not work belongs to the application. The
 *   finding stays until the server answers again, its provider is unregistered
 *   or somebody dismisses it.
 *
 * The service holds no list of its own. The findings are read back from the
 * store, which several diagrams can share. `formOwner` keeps their form problems
 * apart in the store. The displays of the library look at the element id only, so
 * diagrams with a shared store need different element ids.
 */
export default function TerminologyDiagnostics(bpmPlusDiagnostics, translate, eventBus, injector) {
  this._diagnostics = bpmPlusDiagnostics;
  // A finding without a message is invalid, so a text must never get lost.
  this._translate = createTranslate(translate);
  this._owner = `${++instances}-${Math.random().toString(36).slice(2, 8)}`;

  const registry = injector.get('terminologyRegistry', false);
  const handleUnregistered = ({ id }) => {
    this._update(own => own.flatMap(finding => withoutProvider(finding, id)));
  };
  const isObservable = typeof registry?.on === 'function' && typeof registry?.off === 'function';

  if (isObservable) {
    registry.on('provider:unregistered', handleUnregistered);
  }

  // The panel does not unmount its entries when the diagram is destroyed. A
  // shared store and a registry of the host live on. The braces matter: a
  // returned value would end the event for the other listeners.
  eventBus.on('diagram.destroy', () => {
    if (isObservable) {
      registry.off('provider:unregistered', handleUnregistered);
    }

    this.withdrawFormErrors();
  });
}

TerminologyDiagnostics.$inject = [ 'bpmPlusDiagnostics', 'translate', 'eventBus', 'injector' ];

/**
 * Replace the problems of the annotation form. A diagram has one open form.
 *
 * @param {string} elementId
 * @param {Record<string, string | null | undefined>} messages - Translated
 *   message per entry id. Entries without a message have no problem.
 */
TerminologyDiagnostics.prototype.setFormErrors = function(elementId, messages) {
  const findings = FORM_ENTRY_IDS
    .filter(entryId => typeof messages[entryId] === 'string' && messages[entryId].trim())
    .map(entryId => ({
      key: `${TERMINOLOGY_FINDINGS_SOURCE}:form:${this._owner}:${elementId}:${entryId}`,
      severity: 'error',
      scope: { type: 'element', elementId },
      message: messages[entryId],
      formOwner: this._owner,

      // The panel marks the field and the group, which knows only its own entry.
      report: { propertiesPanel: { entryIds: [ entryId, MEDICAL_TERMINOLOGY_ENTRY_ID ] } }
    }));

  this._update(own => [ ...own.filter(finding => finding.formOwner !== this._owner), ...findings ]);
};

/**
 * Withdraw the problems of the annotation form. This needs no element id, which
 * can change while the form is open.
 */
TerminologyDiagnostics.prototype.withdrawFormErrors = function() {
  this._update(own => own.filter(finding => finding.formOwner !== this._owner));
};

/**
 * Report a failed search. Only a failure that concerns a server as a whole
 * becomes a finding: one per host for an outage (`warning`) and one per host and
 * kind for a configuration problem (`error`).
 *
 * @param {any} error
 * @param {string} providerId
 */
TerminologyDiagnostics.prototype.reportSearchFailure = function(error, providerId) {
  const problem = describeServerProblem(error, this._translate);

  if (!problem) {
    // For example an unknown value set: the search failed, the server answered.
    if (error?.kind === 'server' && error.status < 500) {
      this._update(own => own.filter(finding => !isOutageOf(finding, error.host)));
    }

    return;
  }

  const { host, severity } = problem;
  const isOutage = severity === 'warning';
  const key = `${TERMINOLOGY_FINDINGS_SOURCE}:server:${host}:${isOutage ? 'outage' : error.kind}`;
  const store = this._diagnostics.getStore();

  this._update(own => {
    const known = own.find(finding => finding.key === key);
    const others = own.filter(finding => finding !== known);

    return [
      // A server that denies access or answers wrongly is reachable, and its
      // latest answer replaces the earlier one to this provider.
      ...(isOutage ? others : withdrawFrom(others, providerId, finding => finding.host === host)),
      {
        ...problem,
        key,
        scope: { type: 'application' },
        checkedAt: Date.now(),
        providerIds: [ ...new Set([ ...(known?.providerIds || []), providerId ]) ],
        action: {
          label: this._translate('Dismiss'),

          // Writes to the store itself. In a shared store the finding outlives
          // this diagram, whose service accepts nothing after its end.
          onClick: () => {
            store.set(
              TERMINOLOGY_FINDINGS_SOURCE,
              store.getBySource(TERMINOLOGY_FINDINGS_SOURCE).filter(finding => finding.key !== key)
            );
          }
        }
      }
    ];
  });
};

/**
 * A search was answered. Withdraw what the answer disproves on that server: the
 * outage, and the configuration problems of this provider.
 *
 * @param {{ id: string, sourceType?: string, sourceLabel?: string }} provider
 * @param {{ answeredByServer?: string | false } | null | undefined} [result]
 */
TerminologyDiagnostics.prototype.reportSearchSuccess = function(provider, result) {
  const { id, sourceType, sourceLabel } = provider;
  const server = result?.answeredByServer;

  if (server === false) {
    return;
  }

  this._update(own => withdrawFrom(own, id, finding => server
    ? finding.host === server
    : finding.providerIds.includes(id) || (sourceType === 'api' && finding.host === sourceLabel)));
};

/**
 * Exchange the findings of this extension.
 *
 * The store takes the findings before it calls its listeners. An exception of a
 * listener of the host must not get further: it would stop the effects of the
 * form or the destruction of the diagram.
 */
TerminologyDiagnostics.prototype._update = function(change) {
  try {
    this._diagnostics.set(
      TERMINOLOGY_FINDINGS_SOURCE,
      change(this._diagnostics.getBySource(TERMINOLOGY_FINDINGS_SOURCE))
    );
  } catch (error) {
    console.error('[terminology] Reporting findings failed.', error);
  }
};

/**
 * Withdraw server problems. An outage goes as a whole. A configuration problem
 * can concern one provider only and goes with the last provider that has it.
 */
function withdrawFrom(findings, providerId, isConcerned) {
  return findings.flatMap(finding => {
    if (!finding.providerIds || !isConcerned(finding)) {
      return [ finding ];
    }

    return finding.severity === 'warning' ? [] : withoutProvider(finding, providerId);
  });
}

function isOutageOf(finding, host) {
  return Boolean(host) && finding.host === host && finding.severity === 'warning';
}

function withoutProvider(finding, providerId) {
  if (!finding.providerIds?.includes(providerId)) {
    return [ finding ];
  }

  const providerIds = finding.providerIds.filter(id => id !== providerId);

  return providerIds.length ? [ { ...finding, providerIds } ] : [];
}
