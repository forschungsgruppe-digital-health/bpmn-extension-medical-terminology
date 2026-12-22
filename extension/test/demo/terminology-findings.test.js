import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import { useEffect, useRef, useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import TerminologyFindingsModule, {
  TERMINOLOGY_SOURCE,
  toTerminologyFinding
} from '../../../demo/src/terminology-findings.js';
import { TERMINOLOGY_ERROR_EVENT } from '../../src/index.js';
import { TerminologyRequestError } from '../../src/core/TerminologyRequestError.js';

// The package entry point reaches two upstream bpmn.io packages that load in a
// bundler only; same shims as in app.integration.test.js.
vi.mock('bpmn-js-properties-panel', () => ({ useService: () => undefined }));
vi.mock('@bpmn-io/properties-panel/preact/hooks', () => ({ useEffect, useRef, useState }));

const requestError = (kind, status, host = 'tx.example.test') =>
  new TerminologyRequestError('Synthetic failure', { kind, host, status });

function startProducer() {
  const store = createDiagnosticsStore();
  const listeners = {};
  const [ , Producer ] = TerminologyFindingsModule.demoTerminologyFindings;

  new Producer({ on: (name, listener) => { listeners[name] = listener; } }, store);

  return { store, fail: event => listeners[TERMINOLOGY_ERROR_EVENT](event) };
}

describe('terminology findings of the demo', () => {
  it.each([
    [ 'network', undefined, 'warning', 'could not be reached' ],
    [ 'timeout', undefined, 'warning', 'did not respond in time' ],
    [ 'server', 503, 'warning', 'is currently unavailable' ],
    [ 'authorization', 401, 'error', 'denied access' ],
    [ 'redirect', 302, 'error', 'redirected the request' ],
    [ 'data', undefined, 'error', 'returned invalid terminology data' ]
  ])('reports a "%s" failure for the whole application', (kind, status, severity, text) => {
    const finding = toTerminologyFinding({ error: requestError(kind, status), providerId: 'loinc' }, 1000);

    expect(finding).toMatchObject({
      key: `${kind}:tx.example.test`,
      severity,
      scope: { type: 'application' },
      checkedAt: 1000
    });
    expect(finding.message).toContain(`Terminology server tx.example.test ${text}`);
    expect(finding.detail).toBe(status ? `HTTP ${status}` : undefined);
  });

  it('leaves failures of a single request to the message at the search field', () => {
    expect(toTerminologyFinding({ error: requestError('aborted') }, 1000)).toBeNull();
    expect(toTerminologyFinding({ error: requestError('server', 404) }, 1000)).toBeNull();
  });

  it('names the provider when the error carries no host', () => {
    expect(toTerminologyFinding({ error: new Error('Synthetic failure'), providerId: 'loinc' }, 1000).key)
      .toBe('network:loinc');
  });

  it('keeps one finding per cause until it is dismissed', () => {
    const { store, fail } = startProducer();
    const keys = () => store.getBySource(TERMINOLOGY_SOURCE).map(finding => finding.key).sort();

    fail({ error: requestError('network') });
    fail({ error: requestError('network') });
    fail({ error: requestError('aborted') });
    expect(keys()).toEqual([ 'network:tx.example.test' ]);

    fail({ error: requestError('network', undefined, 'other.example.test') });
    expect(keys()).toEqual([ 'network:other.example.test', 'network:tx.example.test' ]);

    const { action } = store.getBySource(TERMINOLOGY_SOURCE).find(({ key }) => key === 'network:tx.example.test');
    expect(action.label).toBe('Dismiss');
    action.onClick();
    expect(keys()).toEqual([ 'network:other.example.test' ]);
  });
});
