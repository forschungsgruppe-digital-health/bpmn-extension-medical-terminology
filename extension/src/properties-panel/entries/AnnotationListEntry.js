import { html } from 'htm/preact';
import { useEffect, useLayoutEffect, useRef, useState } from '@bpmn-io/properties-panel/preact/hooks';
import { TextAreaEntry, TextFieldEntry, useShowEntryEvent } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import {
  getAnnotations,
  getDiagramAnnotations,
  createId,
  getCodingKey,
  isValidId
} from '../../services/AnnotationHelper.js';
import { saveAnnotation, deleteAnnotation } from '../../services/AnnotationModeling.js';
import { getSystemShortName } from '../../services/SystemLabel.js';
import { toXmlText } from '../../services/XmlText.js';
import {
  normalizeConcepts,
  getSearchResultSummary,
  getConceptLabel,
  getAutocompleteSuffix
} from './search-utils.js';
import {
  ANNOTATION_FORM_ENTRY_ID,
  ANNOTATION_ID_ENTRY_ID,
  ANNOTATION_SEARCH_ENTRY_ID,
  MEDICAL_TERMINOLOGY_ENTRY_ID,
  TERMINOLOGY_ERROR_EVENT
} from '../error-contract.js';
import { getSearchErrorMessage } from '../search-errors.js';
import { PropertiesPanelErrorEntry } from './PropertiesPanelErrorEntry.js';
import { DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG } from '../config.js';
import { useTranslate } from '../useTranslate.js';

// Connects the list of terminologies with its label.
const PROVIDER_SELECT_ID = 'bio-properties-panel-annotation-terminology';

// Ids that connect the parts of the search as a WAI-ARIA combobox: the label,
// the text field and the list of results with its options.
const SEARCH_INPUT_ID = `bio-properties-panel-${ANNOTATION_SEARCH_ENTRY_ID}`;
const SEARCH_LABEL_ID = `${SEARCH_INPUT_ID}-label`;
const SEARCH_LIST_ID = `${SEARCH_INPUT_ID}-results`;
const getSearchOptionId = index => `${SEARCH_LIST_ID}-${index}`;

/**
 * Whether a search with this provider may be sent to a terminology server.
 * The FHIR and Snowstorm providers, including FHIR providers the loader
 * registers on demand, report `sourceType: 'api'`. A provider that only falls
 * back to a server, such as an offline package with FHIR fallback
 * (`FallbackProvider`), reports `remoteSearch: true`. Bundled packages report
 * `sourceType: 'package'` and other local providers report neither; they
 * search without delay.
 *
 * @param {{ sourceType?: string, remoteSearch?: boolean } | null | undefined} provider
 * @returns {boolean}
 */
function isServerSearchProvider(provider) {
  return provider?.sourceType === 'api' || provider?.remoteSearch === true;
}

/**
 * The stored content of an annotation as one comparable value: what the form
 * shows of it when editing starts.
 *
 * @param {object} annotation - An `mt:Annotation`.
 * @returns {string}
 */
function getAnnotationContent(annotation) {
  return JSON.stringify([
    annotation.id || '',
    annotation.text || '',
    (annotation.codings || []).map(({ system, code, display, version }) => [
      system || '', code || '', display || '', version || ''
    ])
  ]);
}

/**
 * Whether the form holds something to save: free text or at least one coding.
 * Saving removes characters that XML forbids; text of nothing else is no text.
 *
 * @param {{ text?: string, codings?: object[] }} formData
 * @returns {boolean}
 */
function hasAnnotationContent(formData) {
  return Boolean(toXmlText(formData.text)?.trim()) || (formData.codings || []).length > 0;
}

export function AnnotationListEntry(props) {
  const {
    element,
    id = MEDICAL_TERMINOLOGY_ENTRY_ID
  } = props;
  const moddle = useService('moddle');
  const modeling = useService('modeling');
  const translate = useTranslate();
  const eventBus = useService('eventBus', false);
  const elementRegistry = useService('elementRegistry', false);
  const terminologyRegistry = useService('terminologyRegistry', false);
  const terminologyDiagnostics = useService('terminologyDiagnostics');
  const propertiesConfig = useService('terminologyPropertiesConfig', false);
  const serverSearchDebounceMs = propertiesConfig?.serverSearchDebounceMs
    ?? DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG.serverSearchDebounceMs;
  const serverSearchMinLength = propertiesConfig?.serverSearchMinLength
    ?? DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG.serverSearchMinLength;

  const [editingAnnotation, setEditingAnnotation] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState(createEmptyForm());
  const [refreshToken, setRefresh] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchResultTotal, setSearchResultTotal] = useState(undefined);
  const [searchResultOffset, setSearchResultOffset] = useState(0);
  // Items of the page the provider hid (`filteredOut`); `undefined` when the
  // provider applied no filter, `0` when it filtered but hid nothing.
  const [searchResultFilteredOut, setSearchResultFilteredOut] = useState(undefined);
  const [activeSearchResultIndex, setActiveSearchResultIndex] = useState(-1);
  const [selectedProviderId, setSelectedProviderId] = useState('');
  const [formError, setFormError] = useState('');
  // The ID a save attempt was refused for. Its error is announced while the
  // field still holds that ID.
  const [refusedId, setRefusedId] = useState(null);
  const searchRequestSequence = useRef(0);
  const searchAbortController = useRef(null);
  const searchDebounceTimeout = useRef(null);
  const searchBlurTimeout = useRef(null);
  const searchSuggestionItemRefs = useRef([]);
  const searchInputRef = useRef(null);
  const entryContainerRef = useRef(null);
  const addButtonRef = useRef(null);
  const formBusinessObject = useRef(null);
  // The annotation being edited and its content when editing started. The
  // listener of `elements.changed` reads it; it would see an old state value.
  const editedAnnotation = useRef(null);
  const pendingFocusRestore = useRef(false);
  const pendingFormFocus = useRef(false);

  const bo = element.businessObject;
  const annotations = getAnnotations(bo);

  function createEmptyForm() {
    return {
      id: '',
      text: '',
      codings: []
    };
  }

  function isCodingVersionOutdated(coding) {
    return Boolean(
      coding?.system
      && coding?.version
      && typeof terminologyRegistry?.isCodeSystemVersionOutdated === 'function'
      && terminologyRegistry.isCodeSystemVersionOutdated(coding.system, coding.version)
    );
  }

  function getRegisteredProviders() {
    return terminologyRegistry ? terminologyRegistry.listProviders() : [];
  }

  function getSearchableProviders() {
    return getRegisteredProviders()
      .filter(provider => provider.capabilities?.search !== false)
      .sort((first, second) => {
        const firstLabel = getProviderOptionLabel(first) || first.id || '';
        const secondLabel = getProviderOptionLabel(second) || second.id || '';
        const labelOrder = firstLabel.localeCompare(secondLabel, undefined, {
          numeric: true,
          sensitivity: 'base'
        });

        return labelOrder || (first.id || '').localeCompare(second.id || '', undefined, {
          numeric: true,
          sensitivity: 'base'
        });
      });
  }

  function getProviderOptionLabel(provider) {
    if (provider.sourceType === 'package') {
      const label = provider.sourceName || provider.displayName || provider.id;

      return provider.sourceLabel
        ? `${label} (${provider.sourceLabel})`
        : label;
    }

    if (provider.sourceType === 'api') {
      const label = provider.sourceName || provider.displayName || provider.id;

      return provider.sourceLabel
        ? `${label} (${provider.systemUri}, ${provider.sourceLabel})`
        : `${label} (${provider.systemUri})`;
    }

    return provider.displayName || provider.id;
  }

  function getProviderGroups(providers) {
    const groups = {
      api: [],
      package: []
    };

    for (const provider of providers) {
      groups[provider.sourceType === 'package' ? 'package' : 'api'].push(provider);
    }

    return groups;
  }

  function getSelectedProvider() {
    return getSearchableProviders().find(provider => provider.id === selectedProviderId) || null;
  }

  function getOtherAnnotations() {
    // The whole model, not only what the diagram shows: a `bpmn:DataObject`,
    // for example, has no shape and is missing from the element registry.
    const annotations = new Set(getDiagramAnnotations(bo));

    // Elements of the registry that the model of this element does not reach.
    elementRegistry?.forEach?.(({ businessObject }) => {
      if (businessObject) {
        getAnnotations(businessObject).forEach(annotation => annotations.add(annotation));
      }
    });
    annotations.delete(editingAnnotation);

    return [...annotations];
  }

  function getExistingIds() {
    return getOtherAnnotations().map(annotation => annotation.id).filter(Boolean);
  }

  function getExistingCodingKeys() {
    return getAnnotations(bo)
      .filter(annotation => annotation !== editingAnnotation)
      .flatMap(annotation => (annotation.codings || []).map(getCodingKey).filter(Boolean));
  }

  function getResolvedId(currentFormData) {
    const trimmedId = (currentFormData.id || '').trim();

    if (trimmedId) {
      return trimmedId;
    }

    return createId(getExistingIds());
  }

  function validateId(value) {
    const resolvedId = (value || '').trim();

    if (!resolvedId) {
      return;
    }

    if (!isValidId(resolvedId)) {
      return translate('ID may only contain letters, numbers, dots, underscores, and hyphens.');
    }

    if (getExistingIds().includes(resolvedId)) {
      return translate('ID must be unique across the diagram.');
    }
  }

  async function runSearch(term, providerId) {
    const normalizedTerm = term.trim();
    searchAbortController.current?.abort();
    const abortController = new AbortController();
    searchAbortController.current = abortController;
    const requestId = ++searchRequestSequence.current;

    setSearchError('');
    setFormError('');
    setSearchResults([]);
    setSearchResultTotal(undefined);
    setSearchResultOffset(0);
    setSearchResultFilteredOut(undefined);
    setActiveSearchResultIndex(-1);

    if (!normalizedTerm) {
      setSearchBusy(false);
      return;
    }

    if (!terminologyRegistry) {
      setSearchBusy(false);
      setSearchError(translate('No terminology registry configured (demo without live provider).'));
      return;
    }

    if (!providerId) {
      setSearchBusy(false);
      setSearchError(translate('Please select a terminology first.'));
      return;
    }

    setSearchBusy(true);

    try {
      const searchOptions = { limit: 15, offset: 0, signal: abortController.signal };
      const result = await terminologyRegistry.search(normalizedTerm, providerId, searchOptions);

      if (requestId !== searchRequestSequence.current) {
        return;
      }

      const concepts = normalizeConcepts(result);
      setSearchResults(concepts);
      setSearchResultTotal(result?.total);
      setSearchResultOffset(searchOptions.offset);
      setSearchResultFilteredOut(
        Number.isSafeInteger(result?.filteredOut) ? Math.max(result.filteredOut, 0) : undefined
      );
      setActiveSearchResultIndex(concepts.length > 0 ? 0 : -1);
      const provider = getSearchableProviders().find(candidate => candidate.id === providerId);
      terminologyDiagnostics.reportSearchSuccess({ ...provider, id: providerId }, result);
    } catch (error) {
      if (requestId !== searchRequestSequence.current) {
        return;
      }
      // Before the event: a listener of the host that throws ends this block.
      setSearchError(getSearchErrorMessage(error, getSelectedProvider(), translate));
      // A provider that was unregistered while it searched cannot end a finding.
      if (getRegisteredProviders().some(provider => provider.id === providerId)) {
        terminologyDiagnostics.reportSearchFailure(error, providerId);
      }
      eventBus?.fire(TERMINOLOGY_ERROR_EVENT, {
        element,
        error,
        operation: 'search',
        providerId
      });
    } finally {
      if (requestId === searchRequestSequence.current) {
        setSearchBusy(false);
        if (searchAbortController.current === abortController) {
          searchAbortController.current = null;
        }
      }
    }
  }

  function cancelScheduledSearch() {
    if (searchDebounceTimeout.current) {
      clearTimeout(searchDebounceTimeout.current);
      searchDebounceTimeout.current = null;
    }
  }

  /**
   * Drop the scheduled and the running search and their results, as
   * `runSearch` does before it starts a request.
   */
  function discardSearch() {
    cancelScheduledSearch();
    searchAbortController.current?.abort();
    searchAbortController.current = null;
    searchRequestSequence.current += 1;
    setSearchError('');
    setFormError('');
    setSearchResults([]);
    setSearchResultTotal(undefined);
    setSearchResultOffset(0);
    setSearchResultFilteredOut(undefined);
    setActiveSearchResultIndex(-1);
  }

  /**
   * Start a search, throttled for providers that query a terminology server:
   * a term shorter than `serverSearchMinLength` sends nothing, and a typed
   * term is sent `serverSearchDebounceMs` after the last keystroke, so only
   * the last one reaches the server. Local providers search at once.
   *
   * @param {string} term
   * @param {string} providerId
   * @param {{ immediate?: boolean }} [options] - `immediate` skips the delay
   *   (not the minimum length) for a single deliberate action, such as
   *   accepting a suggestion.
   */
  function requestSearch(term, providerId, options = {}) {
    const provider = getSearchableProviders().find(candidate => candidate.id === providerId);
    const normalizedTerm = term.trim();

    if (!isServerSearchProvider(provider) || !normalizedTerm) {
      cancelScheduledSearch();
      void runSearch(term, providerId);
      return;
    }

    if (normalizedTerm.length < serverSearchMinLength) {
      discardSearch();
      setSearchBusy(false);
      return;
    }

    if (options.immediate || serverSearchDebounceMs <= 0) {
      cancelScheduledSearch();
      void runSearch(term, providerId);
      return;
    }

    // Results of the previous term go at once, so Enter or Tab cannot add one
    // of them while the next search waits.
    discardSearch();
    setSearchBusy(true);
    searchDebounceTimeout.current = setTimeout(() => {
      searchDebounceTimeout.current = null;
      void runSearch(term, providerId);
    }, serverSearchDebounceMs);
  }

  function resetSearchState() {
    cancelScheduledSearch();
    searchAbortController.current?.abort();
    searchAbortController.current = null;
    if (searchBlurTimeout.current) {
      clearTimeout(searchBlurTimeout.current);
      searchBlurTimeout.current = null;
    }

    setSearchTerm('');
    setSearchResults([]);
    setSearchResultTotal(undefined);
    setSearchResultOffset(0);
    setSearchResultFilteredOut(undefined);
    setActiveSearchResultIndex(-1);
    setSearchError('');
    setSearchBusy(false);
    setSearchFocused(false);
  }

  function resetFormState() {
    searchRequestSequence.current += 1;
    editedAnnotation.current = null;
    setEditingAnnotation(null);
    setFormData(createEmptyForm());
    setSelectedProviderId('');
    resetSearchState();
    setFormError('');
  }

  function schedulePanelFocusRestore() {
    pendingFocusRestore.current = true;
  }

  function openForm() {
    pendingFormFocus.current = true;
    setShowForm(true);
  }

  function closeForm(options = {}) {
    if (options.restoreFocus) {
      schedulePanelFocusRestore();
    }
    resetFormState();
    setShowForm(false);
  }

  function createCodingFromConcept(c) {
    const selectedProvider = getSelectedProvider();
    const system = c.system || selectedProvider?.systemUri || '';
    // The provider's version says nothing about the code system of another hit.
    const providerVersion = system === selectedProvider?.systemUri
      ? selectedProvider?.version
      : undefined;

    return {
      system,
      version: c.version || providerVersion || undefined,
      code: c.code || '',
      display: c.display || ''
    };
  }

  function addCodingToForm(coding, options = {}) {
    const { refocus = false } = options;

    if (!coding.system || !coding.code) {
      return;
    }

    const alreadyExists = formData.codings.some(existing =>
      existing.system === coding.system &&
      existing.code === coding.code
    );

    const nextCodings = alreadyExists ? formData.codings : [ ...formData.codings, coding ];
    const nextFormData = {
      ...formData,
      codings: nextCodings
    };

    searchRequestSequence.current += 1;
    setFormData(nextFormData);
    resetSearchState();
    setFormError('');

    if (refocus) {
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }

  function applySearchResult(c, options = {}) {
    addCodingToForm(createCodingFromConcept(c), options);
  }

  /**
   * Save the form, if it can be saved.
   *
   * @returns {boolean} Whether the annotation was saved and the form closed.
   */
  function handleSave(nextFormData = formData) {
    // Require free text or at least one coding when creating or editing.
    if (!hasAnnotationContent(nextFormData)) {
      if (searchError) {
        return false;
      }

      if (searchTerm.trim()) {
        setFormError(translate('Please select a coding from the search results or provide free text before saving.'));
        return false;
      }

      setFormError(translate('Please provide free text or at least one coding before saving.'));
      return false;
    }

    const id = getResolvedId(nextFormData);

    const idError = validateId(id);

    if (idError) {
      setRefusedId(id);
      return false;
    }

    const existingCodingKeys = getExistingCodingKeys();
    const duplicateCodingKey = (nextFormData.codings || [])
      .map(getCodingKey)
      .find((key) => key && existingCodingKeys.includes(key));

    if (duplicateCodingKey) {
      setFormError(translate('A terminology code with the same system and code is already used on this element.'));
      return false;
    }

    setFormError('');

    if (editingAnnotation && !getAnnotations(bo).includes(editingAnnotation)) {
      setFormError(translate('This annotation no longer exists. Cancel and reopen the form.'));
      return false;
    }

    saveAnnotation(element, moddle, modeling, {
      id,
      text: nextFormData.text || undefined,
      codings: nextFormData.codings
    }, editingAnnotation);
    closeForm({ restoreFocus: true });
    setRefresh(n => n + 1);
    return true;
  }

  function handleEdit(annotation) {
    resetFormState();
    editedAnnotation.current = { annotation, content: getAnnotationContent(annotation) };
    setEditingAnnotation(annotation);
    setFormData({
      id: annotation.id || '',
      text: annotation.text || '',
      codings: (annotation.codings || []).map(({ system, code, display, version }) => ({
        system, code, display, version
      }))
    });
    openForm();
  }

  function handleRemove(annotation) {
    schedulePanelFocusRestore();
    deleteAnnotation(element, modeling, annotation);
    if (annotation === editingAnnotation) closeForm();
    setRefresh(n => n + 1);
  }

  function handlePreset(e) {
    const providerId = e.target.value;
    searchRequestSequence.current += 1;
    setSelectedProviderId(providerId);
    resetSearchState();
    setFormError('');
  }

  function handleSearchInput(e) {
    const value = e.target.value;

    if (searchBlurTimeout.current) {
      clearTimeout(searchBlurTimeout.current);
      searchBlurTimeout.current = null;
    }

    setSearchFocused(true);
    setSearchTerm(value);
    requestSearch(value, selectedProviderId);
  }

  function handleSearchFocus() {
    if (searchBlurTimeout.current) {
      clearTimeout(searchBlurTimeout.current);
      searchBlurTimeout.current = null;
    }

    setSearchFocused(true);
  }

  function handleSearchBlur() {
    if (searchBlurTimeout.current) {
      clearTimeout(searchBlurTimeout.current);
    }

    searchBlurTimeout.current = setTimeout(() => {
      setSearchFocused(false);
      searchBlurTimeout.current = null;
    }, 120);
  }

  function acceptSearchSuggestion(result) {
    const label = getConceptLabel(result);

    if (!label) {
      return;
    }

    searchRequestSequence.current += 1;
    setSearchTerm(label);
    setSearchFocused(true);
    setActiveSearchResultIndex(-1);

    requestAnimationFrame(() => {
      if (searchInputRef.current) {
        const caretPosition = label.length;
        searchInputRef.current.focus();
        searchInputRef.current.setSelectionRange(caretPosition, caretPosition);
      }
    });

    requestSearch(label, selectedProviderId, { immediate: true });
  }

  function handleSearchKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setSearchFocused(false);
      return;
    }

    if (!searchResults.length) {
      // Tab in the empty field submits a form that has something to save. In
      // every other case, and when saving fails, it moves the focus on, so
      // the buttons stay in reach of the keyboard.
      const submits = e.key === 'Tab' && !e.shiftKey && !searchTerm.trim() &&
        hasAnnotationContent(formData);

      if (submits && handleSave()) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    // There are results, but the list is closed, for example with Escape.
    if (!showSearchSuggestions) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        // Open it again on the same result.
        e.preventDefault();
        e.stopPropagation();
        setSearchFocused(true);
      }

      // Never accept a result that is not visible: Enter adds nothing, Tab
      // moves the focus on and the right arrow moves the cursor.
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setActiveSearchResultIndex(current => Math.min(current + 1, searchResults.length - 1));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setActiveSearchResultIndex(current => Math.max(current - 1, 0));
      return;
    }

    if (e.key === 'ArrowRight') {
      // Only the plain key at the end of the text, where the completion is
      // shown. Anywhere else, and with a modifier key, it moves the cursor or
      // the selection, as in every text field.
      const { selectionStart, value } = searchInputRef.current;
      const hasModifier = e.shiftKey || e.altKey || e.ctrlKey || e.metaKey;

      if (hasModifier || selectionStart !== value.length) {
        return;
      }

      const selectedIndex = activeSearchResultIndex >= 0 ? activeSearchResultIndex : 0;
      const selectedResult = searchResults[selectedIndex] || activeSearchResult;

      if (selectedResult) {
        e.preventDefault();
        e.stopPropagation();
        acceptSearchSuggestion(selectedResult);
      }
      return;
    }

    // Shift+Tab moves the focus back, as everywhere in the form.
    if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
      const selectedIndex = activeSearchResultIndex >= 0 ? activeSearchResultIndex : 0;
      const selectedResult = searchResults[selectedIndex] || activeSearchResult;

      if (selectedResult) {
        e.preventDefault();
        e.stopPropagation();
        applySearchResult(selectedResult, {
          refocus: true
        });
      }
    }
  }

  function handleFormKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeForm({ restoreFocus: true });
    }
  }

  function handleRemoveCoding(index) {
    setFormData(current => ({
      ...current,
      codings: current.codings.filter((_, codingIndex) => codingIndex !== index)
    }));
    setFormError('');
  }

  function updateField(field, value) {
    setFormData(current => ({ ...current, [field]: value }));
    if (field === 'text' && value && value.trim()) {
      setFormError('');
    }
  }

  useEffect(() => {
    pendingFocusRestore.current = false;
    closeForm();
  }, [bo]);

  // A search scheduled or running while typing must not reach the server, or
  // report an error, after the panel is gone. A host that delays requests
  // itself (`serverSearchDebounceMs: 0` with a throttling `fetchFn`) can drop
  // one only through the abort signal. The cleanup touches refs only.
  useEffect(() => () => {
    cancelScheduledSearch();
    searchAbortController.current?.abort();
    searchAbortController.current = null;
    searchRequestSequence.current += 1;
  }, []);

  useEffect(() => {
    if (!eventBus) return;
    const handleChanged = ({ elements }) => {
      if (!elements.includes(element)) {
        return;
      }

      // A draft survives changes of the element that leave the annotation it
      // edits alone, such as a new name. It is discarded when that annotation
      // was removed or changed elsewhere, for example by undo.
      const edited = editedAnnotation.current;
      const editedIsStale = edited && (
        !getAnnotations(element.businessObject).includes(edited.annotation) ||
        getAnnotationContent(edited.annotation) !== edited.content
      );

      if (editedIsStale) {
        closeForm();
      }
      setRefresh(current => current + 1);
    };
    eventBus.on('elements.changed', handleChanged);
    return () => eventBus.off('elements.changed', handleChanged);
  }, [eventBus, element]);

  useEffect(() => {
    if (!terminologyRegistry || typeof terminologyRegistry.on !== 'function' || typeof terminologyRegistry.off !== 'function') {
      return undefined;
    }

    const rerender = () => setRefresh(current => current + 1);

    terminologyRegistry.on('provider:registered', rerender);
    terminologyRegistry.on('provider:unregistered', rerender);

    return () => {
      terminologyRegistry.off('provider:registered', rerender);
      terminologyRegistry.off('provider:unregistered', rerender);
    };
  }, [terminologyRegistry]);

  useEffect(() => {
    if (!selectedProviderId) {
      return;
    }

    if (getSearchableProviders().some(provider => provider.id === selectedProviderId)) {
      return;
    }

    searchRequestSequence.current += 1;
    setSelectedProviderId('');
    resetSearchState();
  }, [refreshToken, selectedProviderId, terminologyRegistry]);

  const [searchFocused, setSearchFocused] = useState(false);
  const searchableProviders = getSearchableProviders();
  const providerGroups = getProviderGroups(searchableProviders);
  const hasSearchableProviders = searchableProviders.length > 0;
  // A provider can be unregistered while it is selected. The render that
  // follows still holds its id, and a <select> given a value without a
  // matching option shows nothing at all; fall back to the placeholder.
  const selectedProviderValue = searchableProviders.some(provider => provider.id === selectedProviderId)
    ? selectedProviderId
    : '';
  const activeSearchResult = searchResults[activeSearchResultIndex >= 0 ? activeSearchResultIndex : 0] || null;
  const showSearchSuggestions = searchFocused && searchResults.length > 0;
  const searchCompletion = showSearchSuggestions
    ? getAutocompleteSuffix(searchTerm, activeSearchResult)
    : '';
  // When the provider filters its results (`filteredOut`, e.g. LOINC Parts
  // under the default `codePattern`), the server's total counts hidden items
  // too, including those on pages never requested, and would overstate the
  // matches, so the summary leaves it out even if this page lost nothing.
  const searchResultSummary = getSearchResultSummary({
    displayedCount: searchResults.length,
    total: searchResultFilteredOut === undefined ? searchResultTotal : undefined,
    offset: searchResultOffset
  }, translate);
  const selectedProvider = getSelectedProvider();
  const normalizedSearchTerm = searchTerm.trim();
  const searchTermTooShort = isServerSearchProvider(selectedProvider) &&
    normalizedSearchTerm.length > 0 &&
    normalizedSearchTerm.length < serverSearchMinLength;
  const showNoSearchResults = Boolean(normalizedSearchTerm) &&
    !searchTermTooShort &&
    !searchBusy &&
    !searchError &&
    searchResults.length === 0;
  // The server found matches, but the provider hid all of them on this page,
  // and more matches may follow than this page held. When the page already
  // held the whole expansion, more words cannot surface a visible code.
  const searchMayHaveMoreMatches = !Number.isSafeInteger(searchResultTotal) ||
    searchResultTotal > searchResultOffset + (searchResultFilteredOut || 0) + searchResults.length;
  const showAllSearchResultsHidden = showNoSearchResults &&
    searchResultFilteredOut > 0 &&
    searchMayHaveMoreMatches;
  // Two sentences, two keys: the first depends on the form's mode.
  const searchUsageHint = [
    editingAnnotation
      ? translate('Select search results to add codings to this annotation.')
      : translate('Press Tab or Enter to add an annotation (multiple entries allowed).'),
    translate('To submit, press Tab in the empty search field.')
  ].join(' ');
  // Both read the annotations of the whole model, so only for an open form.
  const resolvedId = showForm ? getResolvedId(formData) : '';
  const idError = showForm ? validateId(resolvedId) : undefined;
  // The panel keeps this component when the selection changes. Until the form
  // is reset, its errors belong to the element before.
  const isFormOfElement = formBusinessObject.current === bo;
  // The ID field shows its error without a role, so a refused save would be
  // silent for a screen reader.
  const announcedIdError = showForm && refusedId === resolvedId ? idError : undefined;
  const formErrors = {
    [ANNOTATION_SEARCH_ENTRY_ID]: isFormOfElement ? searchError : '',
    [ANNOTATION_FORM_ENTRY_ID]: isFormOfElement ? formError : '',
    [ANNOTATION_ID_ENTRY_ID]: isFormOfElement ? idError : ''
  };

  useEffect(() => {
    formBusinessObject.current = bo;
  }, [bo]);

  useEffect(() => {
    if (!showForm) {
      setRefusedId(null);
    }
  }, [showForm]);

  useEffect(() => {
    terminologyDiagnostics.setFormErrors(element.id, formErrors);
  }, [terminologyDiagnostics, element.id, ...Object.values(formErrors)]);

  // The errors live in this form and are withdrawn together with it.
  useEffect(() => () => {
    terminologyDiagnostics.withdrawFormErrors();
  }, [terminologyDiagnostics]);

  useEffect(() => {
    if (!showSearchSuggestions || activeSearchResultIndex < 0) {
      return;
    }

    const activeItem = searchSuggestionItemRefs.current[activeSearchResultIndex];

    if (activeItem) {
      activeItem.scrollIntoView({
        block: 'nearest'
      });
    }
  }, [activeSearchResultIndex, showSearchSuggestions]);

  // Opening and closing the form removes the button that had the focus. Layout
  // effects move the focus on before the next key press arrives.
  useLayoutEffect(() => {
    if (!pendingFormFocus.current) {
      return;
    }

    pendingFormFocus.current = false;
    entryContainerRef.current?.querySelector('.annotation-form input')?.focus();
  });

  useLayoutEffect(() => {
    if (!pendingFocusRestore.current) {
      return;
    }

    pendingFocusRestore.current = false;

    const focusTarget = addButtonRef.current || entryContainerRef.current;
    focusTarget?.focus({ preventScroll: true });
  }, [showForm, refreshToken]);

  return html`
    <div
      ref=${entryContainerRef}
      class="medical-terminology"
      data-entry-id=${id}
      tabIndex="-1"
    >

      <!-- Existing annotations list -->
      ${annotations.length > 0 && html`
        <div class="annotation-list">
          ${annotations.map((ann) => html`
            <div class="annotation-item annotation-item--saved">
              <div class="annotation-item__header">
                ${ann.id && html`<code class="coding-code">${ann.id}</code>`}
                <button
                  type="button"
                  class="annotation-item__edit"
                  aria-label=${ann.id
                    ? translate('Edit annotation {id}', { id: ann.id })
                    : translate('Edit annotation')}
                  onClick=${() => handleEdit(ann)}
                >${translate('Edit')}</button>
                <button
                  type="button"
                  class="annotation-item__remove"
                  title=${translate('Remove')}
                  aria-label=${ann.id
                    ? translate('Remove annotation {id}', { id: ann.id })
                    : translate('Remove annotation')}
                  onClick=${() => handleRemove(ann)}
                >×</button>
              </div>
              ${ann.text && html`
                <div class="annotation-item__text">${ann.text}</div>
              `}
              ${(ann.codings || []).map((c) => html`
                <div class="annotation-item__coding ${isCodingVersionOutdated(c) ? 'annotation-item__coding--outdated' : ''}">
                  <${CodingDetails}
                    coding=${c}
                    registry=${terminologyRegistry}
                    translate=${translate}
                    outdated=${isCodingVersionOutdated(c)}
                  />
                </div>
              `)}
            </div>
          `)}
        </div>
      `}

      ${annotations.length === 0 && !showForm && html`
        <div class="annotation-empty">${translate('No annotations yet.')}</div>
      `}

      <!-- Add button -->
      ${!showForm && html`
        <button
          ref=${addButtonRef}
          type="button"
          class="annotation-add-btn"
          onClick=${openForm}
        >
          ${translate('+ Add annotation')}
        </button>
      `}

      <!-- Annotation form -->
      ${showForm && html`
        <div class="annotation-form" onKeyDown=${handleFormKeyDown}>
          ${editingAnnotation && html`<div class="form-hint">${translate('Edit annotation')}</div>`}
          <${TextFieldEntry}
            element=${bo}
            id=${ANNOTATION_ID_ENTRY_ID}
            label=${translate('ID')}
            placeholder=${resolvedId}
            debounce=${(fn) => fn}
            getValue=${() => formData.id}
            setValue=${(value) => updateField('id', value)}
            validate=${validateId}
          />

          <${TextAreaEntry}
            element=${bo}
            id="annotation-text"
            label=${translate('Free text')}
            placeholder=${translate('Description in natural language...')}
            debounce=${(fn) => fn}
            rows=${2}
            getValue=${() => formData.text}
            setValue=${(value) => updateField('text', value)}
          />

          <fieldset class="form-fieldset">
            <legend>${translate('Coding (optional)')}</legend>
            ${!hasSearchableProviders ? html`
             <div class="form-row">
               <div class="form-hint">
                 ${translate('No terminology systems are available right now.')}
               </div>
             </div>
            ` : html`
             <div class="form-row">
               <label for=${PROVIDER_SELECT_ID} class="bio-properties-panel-label">${translate('Terminology')}</label>
               <select
                 id=${PROVIDER_SELECT_ID}
                 class="bio-properties-panel-input"
                 value=${selectedProviderValue}
                 onChange=${handlePreset}
               >
                 <option value="">${translate('– select –')}</option>
                 ${providerGroups.api.length > 0 && html`
                   <optgroup label=${translate('Terminology servers (API)')}>
                     ${providerGroups.api.map(provider =>
                       html`<option value=${provider.id}>${getProviderOptionLabel(provider)}</option>`
                     )}
                   </optgroup>
                 `}
                 ${providerGroups.package.length > 0 && html`
                   <optgroup label=${translate('Installed terminology packages')}>
                     ${providerGroups.package.map(provider =>
                       html`<option value=${provider.id}>${getProviderOptionLabel(provider)}</option>`
                     )}
                   </optgroup>
                 `}
               </select>
             </div>
            `}
            ${formData.codings.length > 0 && html`
             <div class="form-row">
               <label class="bio-properties-panel-label">${translate('Selected codings')}</label>
               <div class="selected-codings">
                  ${formData.codings.map((coding, index) => html`
                    <div class="selected-coding ${isCodingVersionOutdated(coding) ? 'selected-coding--outdated' : ''}">
                      <div class="selected-coding__content">
                        <${CodingDetails}
                          coding=${coding}
                          registry=${terminologyRegistry}
                          translate=${translate}
                          outdated=${isCodingVersionOutdated(coding)}
                        />
                      </div>
                      <button
                        type="button"
                        class="selected-coding__remove"
                        title=${translate('Remove coding')}
                        aria-label=${translate('Remove coding {code}', { code: coding.code })}
                        onClick=${() => handleRemoveCoding(index)}
                      >×</button>
                    </div>
                  `)}
                </div>
              </div>
            `}
            ${selectedProviderId && html`
              <${PropertiesPanelErrorEntry}
                id=${ANNOTATION_SEARCH_ENTRY_ID}
                className="form-row"
                localError=${searchError}
              >
               <label id=${SEARCH_LABEL_ID} for=${SEARCH_INPUT_ID} class="bio-properties-panel-label">${searchBusy
                 ? translate('Search (searching...)')
                 : translate('Search')}</label>
                <div class="search-field">
                  <div class="search-input-shell bio-properties-panel-input ${searchFocused ? 'search-input-shell--focused' : ''}">
                    <div class="search-input-ghost" aria-hidden="true">
                      <span class="search-input-ghost__typed">${searchTerm}</span><span class="search-input-ghost__completion">${searchCompletion}</span>
                    </div>
                    <${SearchInput}
                      inputRef=${searchInputRef}
                      id=${SEARCH_INPUT_ID}
                      class="search-input-field"
                      type="text"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded=${showSearchSuggestions ? 'true' : 'false'}
                      aria-controls=${showSearchSuggestions ? SEARCH_LIST_ID : undefined}
                      aria-activedescendant=${showSearchSuggestions && activeSearchResultIndex >= 0
                        ? getSearchOptionId(activeSearchResultIndex)
                        : undefined}
                      placeholder=${translate('Enter term')}
                      value=${searchTerm}
                      onInput=${handleSearchInput}
                      onKeyDownCapture=${handleSearchKeyDown}
                      onFocus=${handleSearchFocus}
                      onBlur=${handleSearchBlur}
                      autocomplete="off"
                    />
                  </div>
                  ${showSearchSuggestions && html`
                    <div
                      id=${SEARCH_LIST_ID}
                      class="search-suggestions"
                      role="listbox"
                      aria-labelledby=${SEARCH_LABEL_ID}
                    >
                      ${searchResults.map((c, index) => html`
                        <div
                          id=${getSearchOptionId(index)}
                          role="option"
                          aria-selected=${index === activeSearchResultIndex ? 'true' : 'false'}
                          class="search-suggestion ${index === activeSearchResultIndex ? 'search-suggestion--active' : ''}"
                          ref=${(node) => {
                            searchSuggestionItemRefs.current[index] = node;
                          }}
                          onMouseMove=${() => setActiveSearchResultIndex(index)}
                          onMouseDown=${(event) => {
                            event.preventDefault();
                            // Only the main button adds the result; on macOS,
                            // Ctrl with it opens the context menu.
                            if (event.button !== 0 || event.ctrlKey) return;
                            if (searchBlurTimeout.current) {
                              clearTimeout(searchBlurTimeout.current);
                              searchBlurTimeout.current = null;
                            }
                            applySearchResult(c);
                          }}
                        >
                          <div class="search-suggestion__label">${getConceptLabel(c)}</div>
                          <div class="search-suggestion__meta">
                            <span class="coding-system">${getSystemShortName(c.system || getSelectedProvider()?.systemUri, terminologyRegistry)}</span>
                            <code class="coding-code">${c.code}</code>
                          </div>
                        </div>
                      `)}
                    </div>
                  `}
                </div>
              <//>
              <div class="search-messages">
                <!-- A live region has to exist before its first message. -->
                <div class="search-status" role="status">
                  ${searchResultSummary && html`
                    <div class="form-hint">${searchResultSummary}</div>
                  `}
                  ${searchTermTooShort && html`
                    <div class="form-hint">${translate(
                      'Enter at least {minLength} characters to search {providerName}.',
                      {
                        minLength: serverSearchMinLength,
                        providerName: selectedProvider.displayName || selectedProvider.id
                      }
                    )}</div>
                  `}
                  ${showAllSearchResultsHidden && html`
                    <div class="form-hint">${translate(
                      'The server found matches, but {providerName} hides every code on the first page of results. Add more words to narrow the search.',
                      {
                        providerName: selectedProvider?.displayName || selectedProvider?.id || selectedProviderId
                      }
                    )}</div>
                  `}
                  ${showNoSearchResults && !showAllSearchResultsHidden && html`
                    <div class="form-hint">${translate('No matching terminology concepts found.')}</div>
                  `}
                </div>
                <!-- Outside the live region: it never changes while the search is shown. -->
                <div class="form-row">
                  <div class="form-hint">
                    ${searchUsageHint}
                  </div>
                </div>
              </div>
            `}
          </fieldset>

          <${PropertiesPanelErrorEntry}
            id=${ANNOTATION_FORM_ENTRY_ID}
            localError=${formError}
          />
          <${PropertiesPanelErrorEntry}
            id=${id}
            suppressErrors=${Object.values(formErrors)}
          />
          ${announcedIdError && html`
            <div class="annotation-form-announcement" role="alert">${announcedIdError}</div>
          `}

          <div class="form-row">
            <button
              type="button"
              class="annotation-submit-btn bio-properties-panel-button"
              onClick=${() => handleSave()}
            >${editingAnnotation ? translate('Save changes') : translate('Save annotation')}</button>
            <button
              type="button"
              class="annotation-cancel-btn bio-properties-panel-button"
              onClick=${() => closeForm({ restoreFocus: true })}
            >${translate('Cancel')}</button>
          </div>
        </div>
      `}
    </div>
  `;
}

/**
 * The search field. It is not a standard panel entry, so it reacts to
 * `propertiesPanel.showEntry` itself, only while it is shown.
 */
function SearchInput({ inputRef, ...props }) {
  const showEntryRef = useShowEntryEvent(ANNOTATION_SEARCH_ENTRY_ID);

  return html`
    <input
      ...${props}
      ref=${(node) => {
        inputRef.current = node;
        showEntryRef.current = node;
      }}
    />
  `;
}

function CodingDetails({ coding, registry, outdated, translate }) {
  const unavailableMessage = outdated
    ? translate('Version unavailable: "{system} {version}" is not installed.', {
      system: getSystemShortName(coding.system, registry),
      version: coding.version
    })
    : '';

  return html`
    <div
      class="coding-details"
      title=${unavailableMessage || undefined}
      tabIndex=${outdated ? 0 : undefined}
    >
      <span class="coding-system">${getSystemShortName(coding.system, registry)}</span>
      <code class="coding-code">${coding.code}</code>
      ${coding.display && html`<span class="coding-display">${coding.display}</span>`}
      ${outdated && html`
        <span class="coding-version-warning" role="img" aria-label=${translate('Version unavailable')}>⚠</span>
      `}
    </div>
  `;
}
