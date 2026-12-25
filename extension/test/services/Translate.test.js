import { describe, expect, it, vi } from 'vitest';
import { createTranslate, formatTemplate } from '../../src/services/Translate.js';

describe('formatTemplate', () => {
  it('fills every occurrence of a placeholder', () => {
    expect(formatTemplate('{a} and {b}, again {a}', { a: 1, b: 'two' })).toBe('1 and two, again 1');
  });

  it('keeps a placeholder without a replacement', () => {
    expect(formatTemplate('{known} {unknown} {empty}', { known: 0, empty: null })).toBe('0 {unknown} {empty}');
    expect(formatTemplate('{a}')).toBe('{a}');
  });
});

describe('createTranslate', () => {
  it('returns what the host returns and passes the replacements on', () => {
    const host = vi.fn(() => 'Übersetzt');
    const translate = createTranslate(host);

    expect(translate('Key {a}', { a: 1 })).toBe('Übersetzt');
    expect(host).toHaveBeenCalledWith('Key {a}', { a: 1 });
  });

  it.each([ undefined, null, '', '   ', 42, {} ])(
    'falls back to the filled English text when the host returns %j',
    (value) => {
      expect(createTranslate(() => value)('Showing {count} results', { count: 3 }))
        .toBe('Showing 3 results');
    }
  );

  it.each([ undefined, null, 'not a function' ])('is English without a host service (%j)', (host) => {
    expect(createTranslate(host)('Edit annotation {id}', { id: 'a-1' })).toBe('Edit annotation a-1');
  });
});
