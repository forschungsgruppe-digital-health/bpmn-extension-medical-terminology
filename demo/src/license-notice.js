import { inertBackground, restoreFocus } from './modal.js';

export const LICENSE_NOTICE_ACK_KEY = 'fdh-demo-license-notice-ack-v4';
export const REPO_MAINPAGE_URL =
  'https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology';
export const DOCS_PARENT_URL = '../';

export function resolveRejectTargetUrl(location = globalThis.location, fallbackUrl = REPO_MAINPAGE_URL) {
  const pathname = location?.pathname || '';
  return /\/demo\/(?:index\.html)?$/.test(pathname) ? DOCS_PARENT_URL : fallbackUrl;
}

function resolveDefaultStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function isLicenseNoticeAcknowledged(storage = resolveDefaultStorage()) {
  try {
    return storage?.getItem(LICENSE_NOTICE_ACK_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markLicenseNoticeAcknowledged(storage = resolveDefaultStorage()) {
  try {
    storage?.setItem(LICENSE_NOTICE_ACK_KEY, 'true');
  } catch {
    // Ignore storage errors in restricted browser contexts.
  }
}

export function setupLicenseNotice({
  doc = document,
  storage = resolveDefaultStorage(),
  navigate = (url) => window.location.assign(url),
  repoUrl,
  location = doc?.defaultView?.location ?? globalThis.location
} = {}) {
  const rejectTargetUrl = repoUrl ?? resolveRejectTargetUrl(location);
  const overlay = doc.getElementById('license-overlay');
  const acceptButton = doc.getElementById('btn-license-accept');
  const rejectButton = doc.getElementById('btn-license-reject');
  const closeButton = doc.getElementById('btn-license-close');
  const bannerButton = doc.getElementById('btn-license-notice');
  const footerButton = doc.getElementById('btn-footer-license');

  if (!overlay || !acceptButton) {
    return;
  }

  let acknowledged = isLicenseNoticeAcknowledged(storage);
  // Set while the dialog is open: undoes the inert background.
  let restoreBackground = null;
  let lastFocus = null;

  // The page labels the button in both languages (`[data-accept-label]`
  // variants "accept" and "close"); without them, plain English text.
  function setAcceptLabel(variant) {
    const labels = [ ...acceptButton.querySelectorAll('[data-accept-label]') ];

    if (!labels.length) {
      acceptButton.textContent = variant === 'accept' ? 'Accept' : 'Close';
      return;
    }

    for (const label of labels) {
      label.hidden = label.getAttribute('data-accept-label') !== variant;
    }
  }

  function openDialog({ requireAck = false } = {}) {
    // Already open: keep the opener and the background this dialog made inert.
    if (restoreBackground) {
      return;
    }

    lastFocus = doc.activeElement;
    // The consent dialogs open on top of this one (its "details and consent"
    // links), so their overlays must stay usable. Once open, they make this
    // dialog inert in turn.
    restoreBackground = inertBackground(
      doc,
      overlay,
      node => node.classList.contains('license-overlay')
    );
    overlay.classList.remove('license-overlay--hidden');
    if (closeButton) {
      closeButton.hidden = requireAck;
    }
    if (rejectButton) {
      rejectButton.hidden = !requireAck;
    }
    setAcceptLabel(requireAck ? 'accept' : 'close');
    acceptButton.focus();
  }

  function closeDialog({ acknowledge = false } = {}) {
    if (acknowledge) {
      acknowledged = true;
      markLicenseNoticeAcknowledged(storage);
    }
    overlay.classList.add('license-overlay--hidden');

    // Not open: the page starts with the dialog shown, and an acknowledged
    // visit only hides it. Focus stays where it is.
    if (!restoreBackground) {
      return;
    }

    restoreBackground();
    restoreBackground = null;
    restoreFocus(doc, lastFocus, [ 'btn-license-notice' ]);
    lastFocus = null;
  }

  acceptButton.addEventListener('click', () => {
    closeDialog({ acknowledge: true });
  });

  if (rejectButton) {
    rejectButton.addEventListener('click', () => {
      navigate(rejectTargetUrl);
    });
  }

  if (closeButton) {
    closeButton.addEventListener('click', () => {
      if (acknowledged) {
        closeDialog();
      }
    });
  }

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay && acknowledged) {
      closeDialog();
    }
  });

  doc.addEventListener('keydown', (event) => {
    if (
      event.key === 'Escape' &&
      acknowledged &&
      !overlay.classList.contains('license-overlay--hidden')
    ) {
      closeDialog();
    }
  });

  const reopen = () => openDialog({ requireAck: !acknowledged });
  if (bannerButton) {
    bannerButton.addEventListener('click', reopen);
  }
  if (footerButton) {
    footerButton.addEventListener('click', reopen);
  }

  if (!acknowledged) {
    openDialog({ requireAck: true });
  } else {
    closeDialog();
  }
}
