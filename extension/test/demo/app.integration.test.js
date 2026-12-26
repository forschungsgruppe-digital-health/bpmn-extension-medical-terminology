// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useEffect, useRef, useState } from 'preact/hooks';
import { fireEvent, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../helpers/jsdom-canvas-text.js';
import { LICENSE_NOTICE_ACK_KEY } from '../../../demo/src/license-notice.js';
import { LIVE_SEARCH_CONSENT_KEY } from '../../../demo/src/live-search.js';
import { SNOMED_DECLARATION_KEY } from '../../../demo/src/snomed-unlock.js';

const activeRegistryRef = vi.hoisted(() => ({ current: null }));
const activeInjectorRef = vi.hoisted(() => ({ current: null }));

function captureTerminologyRegistry(terminologyRegistry, injector) {
  activeRegistryRef.current = terminologyRegistry;
  activeInjectorRef.current = injector;
  return {};
}
captureTerminologyRegistry.$inject = [ 'terminologyRegistry', 'injector' ];

// Upstream bpmn.io packages use extensionless/directory ESM imports that need a
// bundler; shim only those two peer imports so demo/src/app.js and the entire
// terminology extension run unmocked.
vi.mock('bpmn-js-properties-panel', () => ({
  BpmnPropertiesPanelModule: {
    __init__: [ 'propertiesPanel' ],
    propertiesPanel: [ 'value', { registerProvider() {}, setErrors() {} } ]
  },
  BpmnPropertiesProviderModule: {
    __init__: [ 'testRegistryCapture' ],
    testRegistryCapture: [ 'factory', captureTerminologyRegistry ]
  },
  useService() {
    return undefined;
  }
}));

vi.mock('@bpmn-io/properties-panel/preact/hooks', () => ({
  useEffect,
  useRef,
  useState
}));

// jsdom does not implement CSS.escape or SVG geometry methods used by diagram-js.
globalThis.CSS ??= { escape: (value) => String(value) };
SVGElement.prototype.getBBox ??= function () {
  return {
    x: 0,
    y: 0,
    width: Array.from(this.textContent || '').length * 6.2,
    height: 14
  };
};
function createMatrix(a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) {
  return {
    a, b, c, d, e, f,
    scale(factor) { return createMatrix(this.a * factor, this.b, this.c, this.d * factor, this.e, this.f); },
    translate(tx, ty) { return createMatrix(this.a, this.b, this.c, this.d, this.e + tx, this.f + ty); },
    multiply() { return createMatrix(this.a, this.b, this.c, this.d, this.e, this.f); }
  };
}
SVGSVGElement.prototype.createSVGMatrix ??= () => createMatrix();
SVGSVGElement.prototype.createSVGTransform ??= () => ({
  setMatrix() {},
  setTranslate() {},
  setScale() {},
  setRotate() {},
  matrix: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
});
globalThis.SVGMatrix ??= class SVGMatrix {};
if (!('transform' in SVGElement.prototype)) {
  Object.defineProperty(SVGElement.prototype, 'transform', {
    get() {
      return { baseVal: { consolidate: () => null, numberOfItems: 0, appendItem() {}, clear() {} } };
    }
  });
}

const DEMO_HTML = readFileSync(resolve(import.meta.dirname, '../../../demo/index.html'), 'utf8');
const SAMPLE_BPMN = readFileSync(resolve(import.meta.dirname, '../../../demo/public/sample.bpmn'), 'utf8');

function mountDemoDocument() {
  document.documentElement.innerHTML = DEMO_HTML
    .replace(/^<!DOCTYPE html>/i, '')
    .replace(/<html[^>]*>/i, '')
    .replace(/<\/html>\s*$/i, '');
  document.documentElement.setAttribute('lang', 'en');
  document.documentElement.setAttribute('data-ui-lang', 'en');
}

async function bootDemoApp() {
  vi.resetModules();
  await import('../../../demo/src/app.js');
  await waitFor(() => {
    expect(document.querySelectorAll('#sample-select option').length).toBe(3);
    expect(document.querySelectorAll('#canvas .mt-badge').length).toBeGreaterThan(0);
  }, { timeout: 12000 });
  // Flush the microtask after loadSample('annotated') resolves so setupOptIn() completes.
  await new Promise(resolveTick => setTimeout(resolveTick, 0));
}

beforeEach(() => {
  window.sessionStorage.clear();
  mountDemoDocument();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input);
    if (url.endsWith('/sample.bpmn') || url === './sample.bpmn') {
      return new Response(SAMPLE_BPMN, {
        status: 200,
        headers: { 'content-type': 'application/xml' }
      });
    }
    throw new Error(`Unexpected network request during demo integration test: ${url}`);
  });
});

afterEach(() => {
  activeRegistryRef.current = null;
  activeInjectorRef.current = null;
  vi.doUnmock('../../../demo/src/demo-config.js');
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  document.body.innerHTML = '';
});

describe('demo/src/app.js runtime integration', () => {
  it('bootstraps offline by default, wires licence dialog, i18n, sample switching, MT badges, and XML licence notices', async () => {
    await bootDemoApp();

    expect(console.error).not.toHaveBeenCalled();

    // Fail-closed: no opt-in buttons when VITE_OPT_IN_FHIR_BASE_URL is unset.
    expect(document.getElementById('btn-live-search-open').hidden).toBe(true);
    expect(document.getElementById('btn-snomed-open').hidden).toBe(true);

    // First-run licence dialog is open and blocks Escape until accepted.
    const licenseOverlay = document.getElementById('license-overlay');
    expect(licenseOverlay.classList.contains('license-overlay--hidden')).toBe(false);
    expect(document.getElementById('btn-license-close').hidden).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(licenseOverlay.classList.contains('license-overlay--hidden')).toBe(false);

    fireEvent.click(document.getElementById('btn-license-accept'));
    expect(licenseOverlay.classList.contains('license-overlay--hidden')).toBe(true);
    expect(window.sessionStorage.getItem(LICENSE_NOTICE_ACK_KEY)).toBe('true');

    // Language switch updates sample dropdown labels while <main> stays English.
    const sampleSelect = document.getElementById('sample-select');
    fireEvent.click(document.querySelector('[data-lang-switch="de"]'));
    expect(document.documentElement.getAttribute('lang')).toBe('de');
    expect(document.querySelector('main').getAttribute('lang')).toBe('en');
    expect(sampleSelect.options[0].textContent).toContain('Lungenkrebs');

    // Annotated sample renders MT badges and exports XML with publisher copyright notices.
    expect(document.querySelectorAll('#canvas .mt-badge').length).toBeGreaterThan(0);

    fireEvent.click(document.getElementById('btn-xml-toggle'));
    await waitFor(() => {
      const xml = document.getElementById('xml-content').textContent;
      expect(xml).toContain('<mt:annotations>');
      expect(xml).toContain('SNOMED');
      expect(xml).toContain('LOINC');
      expect(xml).toContain('BfArM');
    });
    expect(document.getElementById('xml-overlay').classList.contains('xml-overlay--hidden')).toBe(false);
    fireEvent.click(document.getElementById('btn-xml-close'));
    expect(document.getElementById('xml-overlay').classList.contains('xml-overlay--hidden')).toBe(true);

    // Switching to plain sample clears MT badges and omits terminology copyright comments.
    fireEvent.change(sampleSelect, { target: { value: 'plain' } });
    await waitFor(() => {
      expect(document.querySelectorAll('#canvas .mt-badge')).toHaveLength(0);
    });
    fireEvent.click(document.getElementById('btn-xml-toggle'));
    await waitFor(() => {
      const xml = document.getElementById('xml-content').textContent;
      expect(xml).toMatch(/<bpmn2?:process/);
      expect(xml).not.toContain('<mt:annotations>');
      expect(xml).not.toContain('SNOMED CT');
    });
    fireEvent.click(document.getElementById('btn-xml-close'));

    // Switching to demo sample fetches ./sample.bpmn and imports cleanly.
    fireEvent.change(sampleSelect, { target: { value: 'demo' } });
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith('./sample.bpmn');
    });
    expect(console.error).not.toHaveBeenCalled();
  }, 20000);

  it('wires two-stage opt-in live search and SNOMED CT self-declaration through app.js without eager server calls', async () => {
    vi.stubEnv('VITE_OPT_IN_FHIR_BASE_URL', 'https://tx.fhir.de/fhir');
    vi.stubEnv('VITE_OPT_IN_SNOMED_EDITION', '11000274103');

    await bootDemoApp();

    // Before consent: live-search button is offered, SNOMED button stays hidden, zero server calls,
    // and the live modeler's terminologyRegistry contains only offline defaults.
    expect(document.getElementById('btn-live-search-open').hidden).toBe(false);
    expect(document.getElementById('btn-snomed-open').hidden).toBe(true);
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(activeRegistryRef.current).not.toBeNull();
    const listProviderIds = () => activeRegistryRef.current.listProviders().map(provider => provider.id);
    expect(listProviderIds()).toEqual([
      'hl7-terminology-r4-package',
      'ihe-xds-class',
      'ihe-xds-type',
      'kdl'
    ]);

    // Accepting licence notice does not switch on live search.
    fireEvent.click(document.getElementById('btn-license-accept'));
    expect(window.sessionStorage.getItem(LIVE_SEARCH_CONSENT_KEY)).toBeNull();
    expect(document.getElementById('btn-snomed-open').hidden).toBe(true);

    // Stage 1: enable live search -> FHIR providers are registered in the live modeler registry.
    fireEvent.click(document.getElementById('btn-live-search-open'));
    fireEvent.click(document.getElementById('btn-live-search-enable'));
    await waitFor(() => {
      expect(document.getElementById('btn-live-search-off').hidden).toBe(false);
      expect(document.getElementById('btn-snomed-open').hidden).toBe(false);
    });
    expect(listProviderIds()).toEqual(expect.arrayContaining([ 'loinc', 'icd-10-gm', 'ops', 'atc' ]));
    expect(listProviderIds()).not.toContain('snomed-ct');
    expect(JSON.parse(window.sessionStorage.getItem(LIVE_SEARCH_CONSENT_KEY))).toMatchObject({
      granted: true,
      host: 'tx.fhir.de'
    });

    // Stage 2: unlock SNOMED CT only after all 3 statements are checked.
    fireEvent.click(document.getElementById('btn-snomed-open'));
    const unlockBtn = document.getElementById('btn-snomed-unlock');
    expect(unlockBtn.disabled).toBe(true);
    for (const box of document.querySelectorAll('[data-snomed-statement]')) {
      fireEvent.click(box);
    }
    expect(unlockBtn.disabled).toBe(false);
    fireEvent.click(unlockBtn);
    await waitFor(() => {
      expect(document.getElementById('btn-snomed-lock').hidden).toBe(false);
    });
    expect(listProviderIds()).toContain('snomed-ct');
    expect(JSON.parse(window.sessionStorage.getItem(SNOMED_DECLARATION_KEY))).toMatchObject({
      declared: true,
      host: 'tx.fhir.de',
      edition: '11000274103'
    });

    // Locking SNOMED CT removes only snomed-ct while keeping FHIR live search active.
    fireEvent.click(document.getElementById('btn-snomed-lock'));
    await waitFor(() => {
      expect(document.getElementById('btn-snomed-open').hidden).toBe(false);
      expect(document.getElementById('btn-snomed-lock').hidden).toBe(true);
    });
    expect(listProviderIds()).not.toContain('snomed-ct');
    expect(listProviderIds()).toEqual(expect.arrayContaining([ 'loinc', 'icd-10-gm', 'ops', 'atc' ]));
    expect(window.sessionStorage.getItem(SNOMED_DECLARATION_KEY)).toBeNull();

    // Re-unlock SNOMED CT, then turn off live search -> clears both states and unregisters all server providers.
    fireEvent.click(document.getElementById('btn-snomed-open'));
    for (const box of document.querySelectorAll('[data-snomed-statement]')) {
      fireEvent.click(box);
    }
    fireEvent.click(document.getElementById('btn-snomed-unlock'));
    await waitFor(() => {
      expect(listProviderIds()).toContain('snomed-ct');
    });

    fireEvent.click(document.getElementById('btn-live-search-off'));
    await waitFor(() => {
      expect(document.getElementById('btn-live-search-open').hidden).toBe(false);
      expect(document.getElementById('btn-snomed-open').hidden).toBe(true);
      expect(document.getElementById('btn-snomed-lock').hidden).toBe(true);
    });
    expect(listProviderIds()).toEqual([
      'hl7-terminology-r4-package',
      'ihe-xds-class',
      'ihe-xds-type',
      'kdl'
    ]);
    expect(window.sessionStorage.getItem(LIVE_SEARCH_CONSENT_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(SNOMED_DECLARATION_KEY)).toBeNull();
  });

  it('stays fail-closed for unknown opt-in hosts and lets VITE_FHIR_BASE_URL override opt-in', async () => {
    vi.stubEnv('VITE_OPT_IN_FHIR_BASE_URL', 'https://terminology.example.org/fhir');
    await bootDemoApp();
    expect(document.getElementById('btn-live-search-open').hidden).toBe(true);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('terminology.example.org'));

    vi.unstubAllEnvs();
    mountDemoDocument();
    vi.stubEnv('VITE_FHIR_BASE_URL', 'https://tx.fhir.de/fhir');
    vi.stubEnv('VITE_OPT_IN_FHIR_BASE_URL', 'https://tx.fhir.de/fhir');
    await bootDemoApp();

    expect(document.getElementById('btn-live-search-open').hidden).toBe(true);
    expect(document.querySelector('.demo-notice__text[data-server-mode="configured"]').hidden).toBe(false);
  });

  it('shows form errors and terminology failures as findings below the canvas', async () => {
    await bootDemoApp();
    expect(console.error).not.toHaveBeenCalled();

    const findings = document.getElementById('findings');
    const rows = () => [ ...findings.querySelectorAll('tbody tr') ].map(row => row.textContent);
    expect(findings.hidden).toBe(false);
    expect(findings.closest('[lang]').getAttribute('lang')).toBe('en');
    expect(rows()).toEqual([]);

    const reporter = activeInjectorRef.current.get('terminologyDiagnostics');

    // An error of the annotation form: marker at the element and row.
    reporter.setFormErrors('Task_Staging', { 'annotation-id': 'Synthetic ID error' });
    expect(rows()).toEqual([ expect.stringMatching(/Synthetic ID error.*Perform TNM Staging/) ]);
    expect(document.querySelectorAll('#canvas .bpd-marker--error')).toHaveLength(1);
    reporter.withdrawFormErrors();
    expect(rows()).toEqual([]);
    expect(document.querySelectorAll('#canvas .bpd-marker')).toHaveLength(0);

    // A terminology server that fails: a row for the application until a search works.
    const failure = Object.assign(new Error('Synthetic failure'), { kind: 'network', host: 'tx.example.test' });
    reporter.reportSearchFailure(failure, 'loinc');
    expect(rows()).toHaveLength(1);
    reporter.reportSearchSuccess({ id: 'loinc' });
    expect(rows()).toEqual([]);

    // Dismissible as well.
    reporter.reportSearchFailure(failure, 'loinc');
    expect(rows()).toEqual([ expect.stringMatching(/tx\.example\.test could not be reached.*Application.*checked at/) ]);
    fireEvent.click(findings.querySelector('.bpd-list__action'));
    expect(rows()).toEqual([]);

    // The page lowers the list while it is collapsed.
    const toggle = findings.querySelector('.bpd-list__toggle');
    fireEvent.click(toggle);
    expect(findings.classList.contains('app-findings--collapsed')).toBe(true);
    fireEvent.click(toggle);
    expect(findings.classList.contains('app-findings--collapsed')).toBe(false);
  });

  it('shows the findings in the language of the page and leaves the words of bpmn-js alone', async () => {
    await bootDemoApp();

    const findings = document.getElementById('findings');
    const text = selector => findings.querySelector(selector).textContent;
    const headings = () => [ ...findings.querySelectorAll('thead th') ].map(node => node.textContent);
    const markerLabel = () => document.querySelector('#canvas .bpd-marker button').getAttribute('aria-label');
    const switchTo = language => fireEvent.click(document.querySelector(`[data-lang-switch="${language}"]`));

    activeInjectorRef.current.get('terminologyDiagnostics')
      .setFormErrors('Task_Staging', { 'annotation-id': 'Synthetic ID error' });
    fireEvent.click(findings.querySelector('.bpd-list__toggle'));

    switchTo('de');
    expect(findings.getAttribute('lang')).toBe('de');
    expect(findings.querySelectorAll('table')).toHaveLength(1);
    expect(text('.bpd-list__title')).toBe('Befunde');
    expect(headings()).toEqual([ 'Meldung', 'Element', 'Quelle' ]);
    expect(text('tbody')).toContain('Fehler: Synthetic ID error');
    expect(markerLabel()).toBe('1 Fehler');

    // The new list keeps the state of the old one.
    expect(findings.querySelector('.bpd-list__toggle').getAttribute('aria-expanded')).toBe('false');
    expect(findings.classList.contains('app-findings--collapsed')).toBe(true);

    // The properties panel of bpmn-js asks for the message and the error of BPMN.
    const translate = activeInjectorRef.current.get('translate');
    expect([ translate('Message'), translate('Error') ]).toEqual([ 'Message', 'Error' ]);

    switchTo('en');
    expect(findings.getAttribute('lang')).toBe('en');
    expect(headings()).toEqual([ 'Message', 'Element', 'Source' ]);
    expect(markerLabel()).toBe('1 error');
  });

  it('runs without the findings display when showDiagnostics is off', async () => {
    vi.doMock('../../../demo/src/demo-config.js', async importOriginal => {
      const { DEMO_FEATURES } = await importOriginal();
      return { DEMO_FEATURES: { ...DEMO_FEATURES, showDiagnostics: false } };
    });
    await bootDemoApp();

    expect(console.error).not.toHaveBeenCalled();
    expect(document.getElementById('findings').hidden).toBe(true);
    expect(document.getElementById('findings').childElementCount).toBe(0);
    expect(activeInjectorRef.current.get('bpmPlusDiagnosticsMarkers', false)).toBeFalsy();
    fireEvent.click(document.querySelector('[data-lang-switch="de"]'));
    expect(document.documentElement.getAttribute('lang')).toBe('de');
  });
});
