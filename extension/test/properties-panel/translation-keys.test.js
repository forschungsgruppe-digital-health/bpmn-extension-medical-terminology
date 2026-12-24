import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const extensionRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const guide = join(extensionRoot, '..', 'docs-site', 'src', 'content', 'docs', 'properties-panel.md');
const UI_DIRECTORIES = [ 'src/properties-panel', 'src/diagram' ];

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      return sourceFiles(path);
    }

    return entry.name.endsWith('.js') ? [ path ] : [];
  });
}

/** Keys of every `translate('...')` and `this._translate('...')` call. */
function keysInSource() {
  const keys = new Set();

  for (const directory of UI_DIRECTORIES) {
    for (const file of sourceFiles(join(extensionRoot, directory))) {
      const source = readFileSync(file, 'utf8');

      for (const [ , key ] of source.matchAll(/[tT]ranslate\(\s*'((?:[^'\\]|\\.)*)'/g)) {
        keys.add(key.replace(/\\'/g, '\''));
      }
    }
  }

  return keys;
}

function documentedRows() {
  const section = readFileSync(guide, 'utf8').split('### Translation keys')[1].split(/\n## /)[0];

  return [ ...section.matchAll(/^\| `([^`]+)` \| (.+) \|$/gm) ].map(([ , key, german ]) => ({ key, german }));
}

const placeholders = text => [ ...text.matchAll(/{([^}]+)}/g) ].map(([ , name ]) => name).sort();

describe('translation keys', () => {
  it('finds the keys of the interface in the source', () => {
    expect(keysInSource().size).toBeGreaterThan(40);
    expect(keysInSource()).toContain('{count} terminology annotation(s)');
    expect(keysInSource()).toContain('Showing {count} of {total} results');
  });

  it('documents exactly the keys the interface uses', () => {
    expect(documentedRows().map(row => row.key).sort()).toEqual([ ...keysInSource() ].sort());
  });

  it('keeps the placeholders of each key in its German translation', () => {
    for (const { key, german } of documentedRows()) {
      expect(placeholders(german), key).toEqual(placeholders(key));
    }
  });

  it('passes only literal keys to translate, so that the list above is complete', () => {
    const calls = {
      'src/properties-panel': /\btranslate\(\s*([^\s)])/g,
      'src/diagram': /this\._translate\(\s*([^\s)])/g
    };

    for (const [ directory, pattern ] of Object.entries(calls)) {
      for (const file of sourceFiles(join(extensionRoot, directory))) {
        const firstCharacters = [ ...readFileSync(file, 'utf8').matchAll(pattern) ].map(([ , first ]) => first);

        expect(firstCharacters.filter(first => first !== '\''), file).toEqual([]);
      }
    }
  });
});
