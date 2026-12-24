import { formatTemplate } from '../../services/Translate.js';

export function normalizeConcepts(result) {
  const concepts = result?.concepts || result?.items || [];
  return Array.isArray(concepts) ? concepts : [];
}

/**
 * @param {{ displayedCount?: number, total?: number, offset?: number }} [page]
 * @param {(template: string, replacements?: Record<string, unknown>) => string} [translate]
 *   The host's translate service; English without it.
 * @returns {string}
 */
export function getSearchResultSummary({ displayedCount, total, offset = 0 } = {}, translate = formatTemplate) {
  if (!Number.isSafeInteger(displayedCount) || displayedCount <= 0) {
    return '';
  }

  const normalizedOffset = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
  const hasReliableTotal = Number.isSafeInteger(total)
    && total >= normalizedOffset + displayedCount;

  if (!hasReliableTotal) {
    return translate('Showing {count} results', { count: displayedCount });
  }

  if (normalizedOffset > 0) {
    return translate('Showing results {from}-{to} of {total}', {
      from: normalizedOffset + 1,
      to: normalizedOffset + displayedCount,
      total
    });
  }

  return translate('Showing {count} of {total} results', { count: displayedCount, total });
}

export function getConceptLabel(concept) {
  return concept?.display || concept?.code || '';
}

export function getAutocompleteSuffix(term, concept) {
  const label = getConceptLabel(concept);

  if (!term || !label || label.length <= term.length) {
    return '';
  }

  if (!label.toLowerCase().startsWith(term.toLowerCase())) {
    return '';
  }

  return label.slice(term.length);
}
