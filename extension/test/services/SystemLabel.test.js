import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSystemShortName } from '../../src/services/SystemLabel.js';
import { TerminologyRegistry } from '../../src/core/TerminologyRegistry.js';
import { createDefaultTerminologyConfig } from '../../src/config/terminology-config.js';
import { getGeneratedCommentText } from '../../src/diagram/generated-comment.js';

const WELL_KNOWN = [
  [ 'http://snomed.info/sct', 'SNOMED CT' ],
  [ 'http://loinc.org', 'LOINC' ],
  [ 'http://fhir.de/CodeSystem/bfarm/icd-10-gm', 'ICD-10-GM' ],
  [ 'http://fhir.de/CodeSystem/bfarm/ops', 'OPS' ],
  [ 'http://fhir.de/CodeSystem/bfarm/atc', 'ATC' ]
];

describe('getSystemShortName', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prefers the display name of the registered provider', () => {
    const registry = new TerminologyRegistry();

    registry.register({
      id: 'local-loinc',
      displayName: 'LOINC (local)',
      systemUri: 'http://loinc.org',
      capabilities: { search: true }
    });

    expect(getSystemShortName('http://loinc.org', registry)).toBe('LOINC (local)');
  });

  it.each(WELL_KNOWN)('names %s without a registered provider', (systemUri, name) => {
    expect(getSystemShortName(systemUri, new TerminologyRegistry())).toBe(name);
    expect(getSystemShortName(systemUri)).toBe(name);
  });

  it('uses the same names as the default server providers', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const config = createDefaultTerminologyConfig({
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      snomedConfig: { edition: '11000274103' },
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      loaderConfig: false
    });
    const serverProviders = [ ...config.providers, ...config.fhirProviders ]
      .map(provider => [ provider.systemUri, provider.displayName ]);

    expect(serverProviders).toEqual(WELL_KNOWN);
  });

  it('keeps the name "ATC" for WHO ATC codings of earlier versions', () => {
    // Earlier versions registered WHO ATC as the default `atc` provider and
    // wrote "ATC: …" into generated comments; the name must not change.
    expect(getSystemShortName('http://www.whocc.no/atc', new TerminologyRegistry())).toBe('ATC');
    expect(getSystemShortName('http://www.whocc.no/atc')).toBe('ATC');
  });

  it('falls back to the last URI segment for any other code system', () => {
    expect(getSystemShortName('https://example.invalid/CodeSystem/local-codes')).toBe('local-codes');
    expect(getSystemShortName('toString')).toBe('toString');
    expect(getSystemShortName('')).toBe('');
    expect(getSystemShortName(undefined)).toBe('');
  });

  it('gives generated comments the same system names with and without a server', () => {
    const annotations = [{
      codings: [
        { system: 'http://snomed.info/sct', code: 'SYN-1', display: 'Synthetic concept' },
        { system: 'http://fhir.de/CodeSystem/bfarm/ops', code: 'SYN-2', display: 'Synthetic procedure' }
      ]
    }];
    const withoutServer = new TerminologyRegistry();
    const withServer = new TerminologyRegistry();

    withServer.register({ id: 'snomed-ct', displayName: 'SNOMED CT', systemUri: 'http://snomed.info/sct' });
    withServer.register({ id: 'ops', displayName: 'OPS', systemUri: 'http://fhir.de/CodeSystem/bfarm/ops' });

    // Stands in for the diagram's text renderer: one line stays one line.
    const textRenderer = {
      getDefaultStyle: () => ({}),
      createText: line => ({ querySelectorAll: () => [{ textContent: line }] })
    };
    const text = getGeneratedCommentText(annotations, withoutServer, textRenderer);

    expect(text).toContain('SNOMED CT: SYN-1 – Synthetic concept');
    expect(text).toContain('OPS: SYN-2 – Synthetic procedure');
    expect(text).toBe(getGeneratedCommentText(annotations, withServer, textRenderer));
  });
});
