import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import { setup } from '../helpers/terminology-diagnostics.js';
import { describe, expect, it, vi } from 'vitest';
import { TerminologyRegistry } from '../../src/core/TerminologyRegistry.js';
import { TerminologyRequestError } from '../../src/core/TerminologyRequestError.js';
import { FallbackProvider } from '../../src/providers/FallbackProvider.js';
import { StaticProvider } from '../../src/providers/StaticProvider.js';
import { TERMINOLOGY_FINDINGS_SOURCE } from '../../src/properties-panel/TerminologyDiagnostics.js';
import { formatTemplate } from '../../src/services/Translate.js';

const requestError = (kind, status, host = 'tx.example.test') =>
  new TerminologyRequestError('Synthetic failure', { kind, host, status });

const messages = store => store.getBySource(TERMINOLOGY_FINDINGS_SOURCE).map(finding => finding.message);

describe('TerminologyDiagnostics', () => {
  it('reports form problems at the element, at the field and at the group', () => {
    const { store, diagnostics } = setup();

    diagnostics.setFormErrors('Task_1', { 'annotation-id': 'Synthetic ID error', 'annotation-search': '' });

    expect(store.getAll()).toEqual([ {
      source: 'medical-terminology',
      key: expect.stringMatching(/^medical-terminology:form:.+:Task_1:annotation-id$/),
      formOwner: expect.any(String),
      severity: 'error',
      scope: { type: 'element', elementId: 'Task_1' },
      message: 'Synthetic ID error',
      report: { propertiesPanel: { entryIds: [ 'annotation-id', 'medical-terminology' ] } }
    } ]);
  });

  it('holds the problems of one open form and leaves other findings alone', () => {
    const { store, diagnostics } = setup();

    store.set('other-source', [
      { key: 'other', severity: 'info', scope: { type: 'element', elementId: 'Task_1' }, message: 'Synthetic other' }
    ]);
    diagnostics.setFormErrors('Task_1', { 'annotation-form': 'Synthetic one' });
    diagnostics.setFormErrors('Task_2', { 'annotation-form': 'Synthetic two' });
    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    expect(messages(store)).toEqual([ 'Synthetic two', expect.stringContaining('tx.example.test') ]);

    diagnostics.withdrawFormErrors();
    expect(messages(store)).toEqual([ expect.stringContaining('tx.example.test') ]);
    expect(store.getBySource('other-source')).toHaveLength(1);
  });

  it('announces nothing while the form problems stay the same', () => {
    const { store, diagnostics } = setup();
    const listener = vi.fn();
    store.subscribe(listener);

    diagnostics.setFormErrors('Task_1', { 'annotation-form': 'Synthetic' });
    diagnostics.setFormErrors('Task_1', { 'annotation-form': 'Synthetic' });

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it.each([
    [ 'network', undefined, 'warning', 'could not be reached' ],
    [ 'timeout', undefined, 'warning', 'did not respond in time' ],
    [ 'server', 503, 'warning', 'is currently unavailable' ],
    [ 'authorization', 401, 'error', 'denied access' ],
    [ 'redirect', 302, 'error', 'redirected the request' ],
    [ 'data', undefined, 'error', 'returned invalid terminology data' ]
  ])('reports a "%s" failure for the whole application', (kind, status, severity, text) => {
    const { store, diagnostics } = setup();

    diagnostics.reportSearchFailure(requestError(kind, status), 'loinc');

    const [ finding ] = store.getAll();
    expect(finding).toMatchObject({
      key: `medical-terminology:server:tx.example.test:${severity === 'warning' ? 'outage' : kind}`,
      severity,
      scope: { type: 'application' },
      checkedAt: expect.any(Number)
    });
    expect(finding.message).toContain(`Terminology server tx.example.test ${text}`);
    expect(finding.detail).toBe(status ? `HTTP ${status}` : undefined);
  });

  it.each([
    [ 'a cancelled request', requestError('aborted') ],
    [ 'an unknown value set', requestError('server', 404) ],
    [ 'a server error without status', requestError('server') ],
    [ 'an unknown kind', requestError('toString') ],
    [ 'an error of a local provider', new TypeError('Synthetic failure') ],
    [ 'an error without host', { kind: 'network' } ],
    [ 'a missing error', undefined ]
  ])('leaves %s to the message at the search field', (_, error) => {
    const { store, diagnostics } = setup();

    diagnostics.reportSearchFailure(error, 'loinc');

    expect(store.getAll()).toEqual([]);
  });

  it('keeps one finding per server, with its latest problem', () => {
    const { store, diagnostics } = setup();
    const notified = [];
    store.subscribe(({ notify }) => notified.push(...notify));

    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.reportSearchFailure(requestError('server', 503), 'loinc');
    diagnostics.reportSearchFailure(requestError('network', undefined, 'other.example.test'), 'atc');

    expect(messages(store)).toEqual([
      expect.stringContaining('tx.example.test is currently unavailable'),
      expect.stringContaining('other.example.test could not be reached')
    ]);
    expect(notified).toHaveLength(2);
  });

  const api = (id, host = 'tx.example.test') => ({ id, sourceType: 'api', sourceLabel: host });

  it('withdraws an outage once any terminology on that server works again', () => {
    const { store, diagnostics } = setup();

    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.reportSearchSuccess({ id: 'kdl', sourceType: 'package', sourceLabel: 'tx.example.test' });
    diagnostics.reportSearchSuccess(api('ops', 'other.example.test'));
    expect(store.getAll()).toHaveLength(1);

    diagnostics.reportSearchSuccess(api('atc'));
    expect(store.getAll()).toEqual([]);
  });

  it('withdraws an outage when a provider that names no server works again', () => {
    const { store, diagnostics } = setup();

    diagnostics.reportSearchFailure(requestError('timeout'), 'custom');
    diagnostics.reportSearchSuccess({ id: 'custom' });

    expect(store.getAll()).toEqual([]);
  });

  it('keeps a configuration problem until every provider that had it works', () => {
    const { store, diagnostics } = setup();

    diagnostics.reportSearchFailure(requestError('authorization', 401), 'loinc');
    diagnostics.reportSearchFailure(requestError('authorization', 401), 'atc');
    diagnostics.reportSearchSuccess(api('ops'));
    diagnostics.reportSearchSuccess(api('loinc'));
    expect(store.getAll()).toEqual([ expect.objectContaining({ providerIds: [ 'atc' ] }) ]);

    diagnostics.reportSearchSuccess(api('atc'));
    expect(store.getAll()).toEqual([]);
  });

  it('keeps an outage and a configuration problem of one server apart', () => {
    const { store, diagnostics } = setup();
    const problems = () => store.getAll().map(({ severity, providerIds }) => [ severity, providerIds ]);

    // Denied access is an answer, so the outage is over.
    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.reportSearchFailure(requestError('authorization', 401), 'atc');
    expect(problems()).toEqual([ [ 'error', [ 'atc' ] ] ]);

    // An outage says nothing about the access of another provider.
    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.reportSearchSuccess(api('loinc'));
    expect(problems()).toEqual([ [ 'error', [ 'atc' ] ] ]);

    // A rejected request is an answer too, but does not solve denied access.
    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.reportSearchFailure(requestError('server', 404), 'atc');
    expect(problems()).toEqual([ [ 'error', [ 'atc' ] ] ]);

    // The latest answer counts.
    diagnostics.reportSearchFailure(requestError('data'), 'atc');
    expect(messages(store)).toEqual([ expect.stringContaining('invalid terminology data') ]);
  });

  it.each([ { sourceType: 'api', sourceLabel: 'tx.example.test' }, { remoteSearch: true } ])(
    'learns nothing about the server from concepts of an offline package (fallback %j)', async server => {
    const { store, diagnostics } = setup();
    const provider = new FallbackProvider({
      id: 'loinc',
      primaryProvider: new StaticProvider('loinc-package', 'LOINC', 'http://loinc.org', [
        { code: 'SYN-1', display: 'Synthetic local' }
      ]),
      fallbackProvider: { id: 'loinc-server', systemUri: 'http://loinc.org', ...server, search: async () => ({ concepts: [] }) }
    });

    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.reportSearchSuccess(provider, await provider.search('Synthetic local'));
    expect(store.getAll()).toHaveLength(1);

    // This term reaches the server, which finds nothing, but answers. It ends an
    // outage that another terminology reported, if the server is known.
    diagnostics.reportSearchSuccess(provider, await provider.search('unknown'));
    expect(store.getAll()).toEqual([]);
    diagnostics.reportSearchFailure(requestError('network'), 'atc');
    diagnostics.reportSearchFailure(requestError('network', undefined, 'other.example.test'), 'loinc');
    diagnostics.reportSearchSuccess(provider, await provider.search('unknown'));
    expect(messages(store)).toEqual([
      expect.stringContaining(server.sourceLabel ? 'other.example.test' : 'tx.example.test')
    ]);
  });

  it('survives a listener of the host that throws, also at the end of the diagram', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const registry = new TerminologyRegistry();
    const { store, diagnostics, eventBus } = setup({ registry });
    eventBus.on('bpmPlusDiagnostics.changed', () => { throw new Error('Synthetic listener failure'); });

    diagnostics.setFormErrors('Task_1', { 'annotation-form': 'Synthetic' });
    expect(messages(store)).toEqual([ 'Synthetic' ]);
    expect(() => eventBus.fire('diagram.destroy')).not.toThrow();

    expect(store.getAll()).toEqual([]);
    expect(registry._listeners.get('provider:unregistered').size).toBe(0);
    vi.restoreAllMocks();
  });

  it('withdraws a server problem with the last provider that had it', () => {
    const registry = new TerminologyRegistry();
    const { store, diagnostics } = setup({ registry });

    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.reportSearchFailure(requestError('network'), 'atc');
    registry.unregister('loinc');
    expect(store.getAll()).toHaveLength(1);

    registry.unregister('atc');
    expect(store.getAll()).toEqual([]);
  });

  it.each([ '', '  ', undefined ])('uses the English text when the host translates to %j', translation => {
    const { store, diagnostics } = setup({ translate: () => translation });

    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.setFormErrors('Task_1', { 'annotation-form': translation });

    expect(store.getAll()).toEqual([ expect.objectContaining({
      message: 'Terminology server tx.example.test could not be reached. Check your network connection and the server URL.',
      action: expect.objectContaining({ label: 'Dismiss' })
    }) ]);
  });

  it('reports a server problem in the language of the host', () => {
    const german = {
      'Terminology server {host} did not respond in time. Try again later.':
        'Terminologieserver {host} hat nicht rechtzeitig geantwortet. Später erneut versuchen.',
      Dismiss: 'Ausblenden'
    };
    const { store, diagnostics } = setup({
      translate: (template, replacements) => formatTemplate(german[template] || template, replacements)
    });

    diagnostics.reportSearchFailure(requestError('timeout'), 'loinc');

    expect(store.getAll()).toEqual([ expect.objectContaining({
      message: 'Terminologieserver tx.example.test hat nicht rechtzeitig geantwortet. Später erneut versuchen.',
      action: expect.objectContaining({ label: 'Ausblenden' })
    }) ]);
  });

  describe('a store that two diagrams share', () => {
    it('keeps the form problems of the two apart', () => {
      const store = createDiagnosticsStore();
      const first = setup({ store });
      const second = setup({ store });

      first.diagnostics.setFormErrors('Task_1', { 'annotation-form': 'Synthetic first' });
      second.diagnostics.setFormErrors('Task_1', {});
      expect(messages(store)).toEqual([ 'Synthetic first' ]);

      second.diagnostics.setFormErrors('Task_1', { 'annotation-form': 'Synthetic second' });
      expect(store.getAll()).toHaveLength(2);
      first.diagnostics.withdrawFormErrors();
      expect(messages(store)).toEqual([ 'Synthetic second' ]);
    });

    it('takes its form problems along when a diagram is destroyed and leaves "Dismiss" working', () => {
      const store = createDiagnosticsStore();
      const registry = new TerminologyRegistry();
      const { diagnostics, eventBus } = setup({ store, registry });
      const last = vi.fn();
      eventBus.on('diagram.destroy', 500, last);

      diagnostics.setFormErrors('Task_1', { 'annotation-form': 'Synthetic' });
      diagnostics.reportSearchFailure(requestError('network'), 'loinc');
      eventBus.fire('diagram.destroy');

      expect(last).toHaveBeenCalled();
      expect(messages(store)).toEqual([ expect.stringContaining('tx.example.test') ]);
      store.getAll()[0].action.onClick();
      expect(store.getAll()).toEqual([]);
      expect(registry._listeners.get('provider:unregistered').size).toBe(0);
    });
  });

  it('lets the user dismiss a server problem', () => {
    const { store, diagnostics } = setup();

    diagnostics.reportSearchFailure(requestError('network'), 'loinc');
    diagnostics.reportSearchFailure(requestError('network', undefined, 'other.example.test'), 'atc');
    expect(store.getAll()[0].action.label).toBe('Dismiss');
    store.getAll()[0].action.onClick();

    expect(messages(store)).toEqual([ expect.stringContaining('other.example.test') ]);
  });
});
