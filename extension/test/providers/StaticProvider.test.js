import { describe, it, expect } from 'vitest';
import {
  createHl7TerminologyR4PackageProvider,
  createIheXdsClassCodeProvider,
  createIheXdsTypeCodeProvider,
  createKdlProvider
} from '../../src/providers/presets/index.js';
import { StaticProvider } from '../../src/providers/StaticProvider.js';

const SAMPLE_CONCEPTS = [
  { code: 'A1', display: 'Alpha One', system: 'http://example.com/cs' },
  { code: 'A2', display: 'Alpha Two', system: 'http://example.com/cs' },
  { code: 'B1', display: 'Beta One', system: 'http://example.com/cs' },
  { code: 'B2', display: 'Beta Two', system: 'http://example.com/cs' },
  { code: 'G1', display: 'Gamma One', system: 'http://example.com/cs' }
];

function createProvider(concepts = SAMPLE_CONCEPTS) {
  return new StaticProvider('test-static', 'Test Static', 'http://example.com/cs', concepts);
}

describe('StaticProvider', () => {

  // ─── Identity ──────────────────────────────────────────────

  it('should return correct id, displayName, and systemUri', () => {
    const provider = createProvider();
    expect(provider.id).toBe('test-static');
    expect(provider.displayName).toBe('Test Static');
    expect(provider.systemUri).toBe('http://example.com/cs');
  });

  it('should declare search, lookup, and validate capabilities', () => {
    const provider = createProvider();
    expect(provider.capabilities).toEqual({
      search: true,
      lookup: true,
      hierarchy: false,
      validate: true
    });
  });

  // ─── search() ──────────────────────────────────────────────

  describe('search()', () => {
    it('should find concepts by display text (case-insensitive)', async () => {
      const result = await createProvider().search('alpha');
      expect(result.concepts).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.concepts[0].code).toBe('A1');
      expect(result.concepts[1].code).toBe('A2');
    });

    it('should find concepts by code (case-insensitive)', async () => {
      const result = await createProvider().search('b1');
      expect(result.concepts).toHaveLength(1);
      expect(result.concepts[0].code).toBe('B1');
    });

    it('should return empty result for no match', async () => {
      const result = await createProvider().search('nonexistent');
      expect(result.concepts).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should respect limit option', async () => {
      const result = await createProvider().search('', { limit: 2 });
      expect(result.concepts).toHaveLength(2);
      expect(result.total).toBe(5); // total matches, not limited
    });

    it('should respect offset option', async () => {
      const result = await createProvider().search('', { offset: 3, limit: 10 });
      expect(result.concepts).toHaveLength(2);
      expect(result.concepts[0].code).toBe('B2');
    });

    it('should default limit to 20 and offset to 0', async () => {
      const result = await createProvider().search('');
      expect(result.concepts).toHaveLength(5);
    });

    it('should match partial strings', async () => {
      const result = await createProvider().search('one');
      expect(result.concepts).toHaveLength(3); // Alpha One, Beta One, Gamma One
    });

    it('should tolerate concepts without a display property', async () => {
      const provider = new StaticProvider('no-display', 'No Display', 'http://example.com/cs', [
        { code: 'ND-1', system: 'http://example.com/cs' }
      ]);

      const result = await provider.search('nd-1');
      expect(result.concepts).toHaveLength(1);
      expect(result.concepts[0].code).toBe('ND-1');
    });

    it('should search through the beginning and end of a large concept array', async () => {
      const concepts = Array.from({ length: 5000 }, (_, index) => ({
        code: `CODE-${index}`,
        display: `Concept ${index}`,
        system: 'http://example.com/cs'
      }));
      concepts.unshift({
        code: 'FIRST-CODE',
        display: 'First concept',
        system: 'http://example.com/cs'
      });
      concepts.push({
        code: 'LAST-CODE',
        display: 'Final concept',
        system: 'http://example.com/cs'
      });

      const provider = createProvider(concepts);
      const firstResult = await provider.search('FIRST-CODE');
      const lastResult = await provider.search('LAST-CODE');

      expect(firstResult.total).toBe(1);
      expect(firstResult.concepts).toEqual([
        expect.objectContaining({ code: 'FIRST-CODE' })
      ]);
      expect(lastResult.total).toBe(1);
      expect(lastResult.concepts).toEqual([
        expect.objectContaining({ code: 'LAST-CODE' })
      ]);
    });
  });

  describe('order of the search results', () => {
    const MIXED_CONCEPTS = [
      { code: 'X1', display: 'Not a report' },
      { code: 'REPORTS', display: 'Several documents' },
      { code: 'X2', display: 'Report of a nurse' },
      { code: 'X3', display: 'REPORT' },
      { code: 'X4', display: 'Final report' },
      { code: 'Report', display: 'Written document' },
      { code: 'X5', display: 'report' }
    ];
    const RANKED_CODES = ['Report', 'X3', 'X5', 'REPORTS', 'X2', 'X1', 'X4'];
    const getCodes = ({ concepts }) => concepts.map(({ code }) => code);

    it('puts the exact code first, then the exact name, then what starts with the term', async () => {
      const provider = createProvider(MIXED_CONCEPTS);

      for (const term of ['report', 'REPORT', 'Report']) {
        expect(getCodes(await provider.search(term))).toEqual(RANKED_CODES);
      }
    });

    it('applies limit and offset to the ordered matches and keeps the total', async () => {
      const provider = createProvider(MIXED_CONCEPTS);
      const first = await provider.search('report', { limit: 3 });
      const second = await provider.search('report', { limit: 3, offset: 3 });

      expect(getCodes(first)).toEqual(RANKED_CODES.slice(0, 3));
      expect(getCodes(second)).toEqual(RANKED_CODES.slice(3, 6));
      expect([first.total, second.total]).toEqual([7, 7]);
    });

    it('keeps the order of the list for an empty term', async () => {
      const provider = createProvider([{ code: 'B', display: 'Beta' }, { code: 'A' }]);
      expect(getCodes(await provider.search(''))).toEqual(['B', 'A']);
    });

    // The HL7 provider holds many code systems in one list: an exact match of
    // one system comes before the partial matches of all others.
    it.each([
      ['FOR', createIheXdsClassCodeProvider, { code: 'FOR', display: 'Forschung' }],
      ['MEDI', createIheXdsTypeCodeProvider, { code: 'MEDI' }],
      ['Entlassungsbericht', createKdlProvider, { code: 'AD010115', display: 'Entlassungsbericht' }],
      ['male', createHl7TerminologyR4PackageProvider, { code: 'M', display: 'Male' }],
      ['OBS', createHl7TerminologyR4PackageProvider, { code: 'OBS', display: 'Observation' }]
    ])('finds "%s" first in the bundled terminology', async (term, createBundledProvider, expected) => {
      const { concepts } = await createBundledProvider().search(term, { limit: 15 });
      expect(concepts[0]).toMatchObject(expected);
    });
  });

  // ─── lookup() ──────────────────────────────────────────────

  describe('lookup()', () => {
    it('should find an existing concept by exact code', async () => {
      const concept = await createProvider().lookup('A1');
      expect(concept).not.toBeNull();
      expect(concept.code).toBe('A1');
      expect(concept.display).toBe('Alpha One');
    });

    it('should return null for unknown code', async () => {
      const concept = await createProvider().lookup('MISSING');
      expect(concept).toBeNull();
    });

    it('should be case-sensitive for code matching', async () => {
      const concept = await createProvider().lookup('a1');
      expect(concept).toBeNull(); // codes are exact match
    });
  });

  // ─── validate() ────────────────────────────────────────────

  describe('validate()', () => {
    it('should return valid=true for existing code', async () => {
      const result = await createProvider().validate('A1');
      expect(result.valid).toBe(true);
      expect(result.message).toBeUndefined();
    });

    it('should return valid=false with message for missing code', async () => {
      const result = await createProvider().validate('MISSING');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('MISSING');
      expect(result.message).toContain('test-static');
    });
  });

  // ─── getAll() ──────────────────────────────────────────────

  describe('getAll()', () => {
    it('should return a copy of all concepts', () => {
      const provider = createProvider();
      const all = provider.getAll();
      expect(all).toHaveLength(5);
      // Should be a copy, not the same array
      expect(all).not.toBe(SAMPLE_CONCEPTS);
    });
  });

  it('preserves per-concept versions without inferring one for unversioned concepts', async () => {
    const provider = new StaticProvider(
      'mixed-static',
      'Mixed Static',
      'http://example.com/package',
      [
        { code: 'V1', display: 'Versioned', system: 'http://example.com/v1', version: '1.0.0' },
        { code: 'U1', display: 'Unversioned', system: 'http://example.com/v2' }
      ]
    );

    expect(provider.version).toBeUndefined();
    const result = await provider.search('');

    expect(result.concepts[0].version).toBe('1.0.0');
    expect(result.concepts[1]).not.toHaveProperty('version');
  });

  it('uses an explicitly configured provider version for unversioned concepts', async () => {
    const provider = new StaticProvider(
      'configured-static',
      'Configured Static',
      'http://example.com/cs',
      [{ code: 'C1', display: 'Configured', system: 'http://example.com/cs' }],
      '2.0.0'
    );

    await expect(provider.lookup('C1')).resolves.toMatchObject({
      code: 'C1',
      version: '2.0.0'
    });
  });

  it('fills systemUri into concepts that omit system across search, lookup, and getAll', async () => {
    const provider = new StaticProvider(
      'custom-demo',
      'Eigener Katalog',
      'https://example.org/cs/demo',
      [
        { code: 'DEMO-1', display: 'Beispielbegriff' },
        { code: 'DEMO-2', display: 'Explicit system', system: 'https://example.org/cs/other' }
      ],
      '1.0.0'
    );

    const searchResult = await provider.search('DEMO');
    expect(searchResult.concepts).toEqual([
      {
        code: 'DEMO-1',
        display: 'Beispielbegriff',
        system: 'https://example.org/cs/demo',
        version: '1.0.0'
      },
      {
        code: 'DEMO-2',
        display: 'Explicit system',
        system: 'https://example.org/cs/other',
        version: '1.0.0'
      }
    ]);

    await expect(provider.lookup('DEMO-1')).resolves.toEqual({
      code: 'DEMO-1',
      display: 'Beispielbegriff',
      system: 'https://example.org/cs/demo',
      version: '1.0.0'
    });

    expect(provider.getAll()[0]).toEqual({
      code: 'DEMO-1',
      display: 'Beispielbegriff',
      system: 'https://example.org/cs/demo',
      version: '1.0.0'
    });
  });
});
