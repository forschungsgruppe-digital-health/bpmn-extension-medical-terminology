// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DOCS_PARENT_URL,
  LICENSE_NOTICE_ACK_KEY,
  REPO_MAINPAGE_URL,
  setupLicenseNotice
} from '../../../demo/src/license-notice.js';
import { inertBackground } from '../../../demo/src/modal.js';
import { visibleText } from './visible-text.js';

const DEMO_HTML_PATH = resolve(import.meta.dirname, '../../../demo/index.html');
const DEMO_HTML = readFileSync(DEMO_HTML_PATH, 'utf8');

function loadDemoDocument() {
  document.documentElement.innerHTML = DEMO_HTML;
}

describe('demo license notice dialog', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    loadDemoDocument();
  });

  it('shows Reject and Accept buttons on first run and blocks dismissal until accepted', () => {
    const navigate = vi.fn();

    setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate });

    const overlay = document.getElementById('license-overlay');
    const rejectButton = document.getElementById('btn-license-reject');
    const acceptButton = document.getElementById('btn-license-accept');
    const closeButton = document.getElementById('btn-license-close');

    expect(overlay.classList.contains('license-overlay--hidden')).toBe(false);
    expect(rejectButton.hidden).toBe(false);
    expect(visibleText(rejectButton)).toBe('Reject');
    expect(visibleText(acceptButton)).toBe('Accept');
    expect(visibleText(rejectButton, 'de')).toBe('Ablehnen');
    expect(visibleText(acceptButton, 'de')).toBe('Akzeptieren');
    expect(closeButton.hidden).toBe(true);

    overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(overlay.classList.contains('license-overlay--hidden')).toBe(false);
  });

  it('navigates to the repository main page when Reject is clicked', () => {
    const navigate = vi.fn();

    setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate });

    document.getElementById('btn-license-reject').click();

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(REPO_MAINPAGE_URL);
    expect(window.sessionStorage.getItem(LICENSE_NOTICE_ACK_KEY)).toBeNull();
  });

  it('navigates back to the documentation root when Reject is clicked under /demo/', () => {
    const navigate = vi.fn();

    setupLicenseNotice({
      doc: document,
      storage: window.sessionStorage,
      navigate,
      location: { pathname: '/bpmn-extension-medical-terminology/demo/' }
    });

    document.getElementById('btn-license-reject').click();

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(DOCS_PARENT_URL);
    expect(window.sessionStorage.getItem(LICENSE_NOTICE_ACK_KEY)).toBeNull();
  });

  it('hides the dialog and unlocks the demo when Accept is clicked', () => {
    const navigate = vi.fn();

    setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate });

    document.getElementById('btn-license-accept').click();

    const overlay = document.getElementById('license-overlay');
    expect(overlay.classList.contains('license-overlay--hidden')).toBe(true);
    expect(window.sessionStorage.getItem(LICENSE_NOTICE_ACK_KEY)).toBe('true');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('starts hidden on subsequent loads in the same session and allows reopening and closing', () => {
    window.sessionStorage.setItem(LICENSE_NOTICE_ACK_KEY, 'true');

    setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate: vi.fn() });

    const overlay = document.getElementById('license-overlay');
    const rejectButton = document.getElementById('btn-license-reject');
    const acceptButton = document.getElementById('btn-license-accept');
    const closeButton = document.getElementById('btn-license-close');

    expect(overlay.classList.contains('license-overlay--hidden')).toBe(true);

    document.getElementById('btn-license-notice').click();

    expect(overlay.classList.contains('license-overlay--hidden')).toBe(false);
    expect(rejectButton.hidden).toBe(true);
    expect(closeButton.hidden).toBe(false);
    expect(visibleText(acceptButton)).toBe('Close');
    expect(visibleText(acceptButton, 'de')).toBe('Schließen');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(overlay.classList.contains('license-overlay--hidden')).toBe(true);
  });

  describe('as a modal dialog', () => {
    const $ = id => document.getElementById(id);
    const inertIds = () => [ ...document.body.children ]
      .filter(node => node.hasAttribute('inert'))
      .map(node => node.id || node.localName);
    const pressEscape = () => document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );

    it('makes the page behind the first-run dialog inert until it is accepted', () => {
      setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate: vi.fn() });

      expect(inertIds()).toEqual(expect.arrayContaining([ 'header', 'aside', 'main', 'xml-overlay', 'footer' ]));
      // The dialog itself, and the consent dialogs its links open on top of
      // it, stay usable.
      expect(inertIds()).not.toContain('license-overlay');
      expect(inertIds()).not.toContain('live-search-overlay');
      expect(inertIds()).not.toContain('snomed-unlock-overlay');
      expect(document.activeElement).toBe($('btn-license-accept'));

      $('btn-license-accept').click();

      expect(inertIds()).toEqual([]);
      expect(document.activeElement).toBe($('btn-license-notice'));
    });

    it('gives focus back to the control that opened it', () => {
      window.sessionStorage.setItem(LICENSE_NOTICE_ACK_KEY, 'true');
      setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate: vi.fn() });

      // An acknowledged visit only hides the dialog and leaves focus alone.
      expect(inertIds()).toEqual([]);
      expect(document.activeElement).toBe(document.body);

      for (const [ openerId, close ] of [
        [ 'btn-footer-license', () => $('btn-license-accept').click() ],
        [ 'btn-license-notice', () => $('btn-license-close').click() ],
        [ 'btn-footer-license', pressEscape ]
      ]) {
        $(openerId).focus();
        $(openerId).click();

        expect(document.activeElement).toBe($('btn-license-accept'));
        expect(inertIds()).toContain('footer');

        close();

        expect($('license-overlay').classList.contains('license-overlay--hidden')).toBe(true);
        expect(inertIds()).toEqual([]);
        expect(document.activeElement).toBe($(openerId));
      }
    });

    it('keeps its opener and background when it is opened again while open', () => {
      window.sessionStorage.setItem(LICENSE_NOTICE_ACK_KEY, 'true');
      setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate: vi.fn() });

      $('btn-footer-license').focus();
      $('btn-footer-license').click();
      // A scripted click still reaches an inert control.
      $('btn-license-notice').click();
      pressEscape();

      expect(inertIds()).toEqual([]);
      expect(document.activeElement).toBe($('btn-footer-license'));
    });

    it('becomes inert itself while a consent dialog is open on top of it', () => {
      setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate: vi.fn() });

      // What the live-search and SNOMED CT dialogs do when they open.
      const restore = inertBackground(document, $('live-search-overlay'));

      expect(inertIds()).toContain('license-overlay');
      expect(inertIds()).toContain('snomed-unlock-overlay');
      expect(inertIds()).not.toContain('live-search-overlay');

      restore();

      expect(inertIds()).not.toContain('license-overlay');
      expect(inertIds()).not.toContain('snomed-unlock-overlay');
      expect(inertIds()).toContain('main');

      $('btn-license-accept').click();
      expect(inertIds()).toEqual([]);
    });
  });

  it('labels the button with plain English text on a page without bilingual labels', () => {
    document.body.innerHTML = `
      <div id="license-overlay"><button id="btn-license-accept" type="button">Accept</button></div>
      <button id="btn-license-notice" type="button">Notice</button>`;

    setupLicenseNotice({ doc: document, storage: window.sessionStorage, navigate: vi.fn() });

    const acceptButton = document.getElementById('btn-license-accept');
    expect(acceptButton.textContent).toBe('Accept');

    acceptButton.click();
    document.getElementById('btn-license-notice').click();
    expect(acceptButton.textContent).toBe('Close');
  });
});
