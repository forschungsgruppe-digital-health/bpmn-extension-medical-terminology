import { describe, expect, it } from 'vitest';
import {
  normalizeConcepts,
  getSearchResultSummary,
  getConceptLabel,
  getAutocompleteSuffix
} from '../../src/properties-panel/entries/search-utils.js';

describe('search-utils', () => {
  it('should normalize concepts from concepts and items arrays', () => {
    expect(normalizeConcepts({ concepts: [ { code: 'a' } ] })).toEqual([ { code: 'a' } ]);
    expect(normalizeConcepts({ items: [ { code: 'b' } ] })).toEqual([ { code: 'b' } ]);
    expect(normalizeConcepts({ concepts: 'invalid' })).toEqual([]);
  });

  it('formats a reliable total without inventing one', () => {
    expect(getSearchResultSummary({
      displayedCount: 5,
      total: 42
    })).toBe('Showing 5 of 42 results');

    expect(getSearchResultSummary({
      displayedCount: 5,
      total: 42,
      offset: 5
    })).toBe('Showing results 6-10 of 42');

    expect(getSearchResultSummary({
      displayedCount: 5
    })).toBe('Showing 5 results');

    expect(getSearchResultSummary({
      displayedCount: 5,
      total: 3
    })).toBe('Showing 5 results');
  });

  it('does not show a count for an empty result', () => {
    expect(getSearchResultSummary({ displayedCount: 0, total: 0 })).toBe('');
  });

  it('should prefer display over code for labels', () => {
    expect(getConceptLabel({ display: 'Appendectomy', code: '80146002' })).toBe('Appendectomy');
    expect(getConceptLabel({ code: '80146002' })).toBe('80146002');
    expect(getConceptLabel(null)).toBe('');
  });

  it('should return a case-preserving suffix for matching prefixes', () => {
    expect(getAutocompleteSuffix('app', { display: 'Appendectomy' })).toBe('endectomy');
    expect(getAutocompleteSuffix('APP', { display: 'Appendectomy' })).toBe('endectomy');
  });

  it('should only autocomplete prefix matches', () => {
    expect(getAutocompleteSuffix('pend', { display: 'Appendectomy' })).toBe('');
    expect(getAutocompleteSuffix('Appendectomy', { display: 'Appendectomy' })).toBe('');
    expect(getAutocompleteSuffix('', { display: 'Appendectomy' })).toBe('');
  });
});

describe('getSearchResultSummary with a translate service', () => {
  const translate = (template, replacements) => `${template} ${JSON.stringify(replacements)}`;

  it('passes the counts as placeholders', () => {
    expect(getSearchResultSummary({ displayedCount: 2 }, translate))
      .toBe('Showing {count} results {"count":2}');
    expect(getSearchResultSummary({ displayedCount: 2, total: 42 }, translate))
      .toBe('Showing {count} of {total} results {"count":2,"total":42}');
    expect(getSearchResultSummary({ displayedCount: 2, total: 42, offset: 15 }, translate))
      .toBe('Showing results {from}-{to} of {total} {"from":16,"to":17,"total":42}');
  });
});
