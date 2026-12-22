import { TERMINOLOGY_ERROR_EVENT } from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

/** Source name of the findings below, shown in the findings list. */
export const TERMINOLOGY_SOURCE = 'medical-terminology';

// `warning`: may pass by itself. `error`: needs a change of the configuration.
const PROBLEMS = Object.freeze({
  network: [ 'warning', 'could not be reached. Check your network connection and the server URL.' ],
  timeout: [ 'warning', 'did not respond in time. Try again later.' ],
  server: [ 'warning', 'is currently unavailable. Try again later.' ],
  authorization: [ 'error', 'denied access. Check the server credentials and permissions.' ],
  redirect: [ 'error', 'redirected the request. Configure a redirect-free endpoint.' ],
  data: [ 'error', 'returned invalid terminology data. Check the server compatibility.' ]
});

/**
 * Describe a failed terminology request as a finding for the whole
 * application. The message at the search field stays with the extension.
 *
 * @param {{ error?: any, providerId?: string }} event - Payload of
 *   `medicalTerminology.error`.
 * @param {number} checkedAt - Time of the failure in milliseconds.
 * @returns {object | null} `null` when the failure concerns this request only:
 *   a cancelled one, or an answer below HTTP 500 such as an unknown value set.
 */
export function toTerminologyFinding({ error, providerId }, checkedAt) {
  const kind = error?.kind ?? 'network';
  const problem = PROBLEMS[kind];

  if (!problem || (kind === 'server' && !(error.status >= 500))) {
    return null;
  }

  const [ severity, text ] = problem;
  const host = error?.host || providerId || 'unknown';

  return {
    // Names the cause: ten failed searches on one server are one finding.
    key: `${kind}:${host}`,
    severity,
    scope: { type: 'application' },
    message: `Terminology server ${host} ${text}`,
    checkedAt,
    ...(error?.status ? { detail: `HTTP ${error.status}` } : {})
  };
}

function TerminologyFindings(eventBus, bpmPlusDiagnostics) {
  eventBus.on(TERMINOLOGY_ERROR_EVENT, event => {
    const finding = toTerminologyFinding(event, Date.now());

    if (!finding) {
      return;
    }

    const others = () => bpmPlusDiagnostics.getBySource(TERMINOLOGY_SOURCE)
      .filter(({ key }) => key !== finding.key);

    // The extension reports failures only, so nothing says that the server
    // answers again. The row stays until someone dismisses it.
    finding.action = {
      label: 'Dismiss',
      onClick: () => bpmPlusDiagnostics.set(TERMINOLOGY_SOURCE, others())
    };

    bpmPlusDiagnostics.set(TERMINOLOGY_SOURCE, [ ...others(), finding ]);
  });
}

TerminologyFindings.$inject = [ 'eventBus', 'bpmPlusDiagnostics' ];

/** bpmn-js module: `medicalTerminology.error` becomes a finding. */
export default {
  __init__: [ 'demoTerminologyFindings' ],
  demoTerminologyFindings: [ 'type', TerminologyFindings ]
};
