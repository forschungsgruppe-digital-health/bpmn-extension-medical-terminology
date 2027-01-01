/**
 * Wording and classification of failed terminology searches.
 *
 * A failure is described twice: at the search field, naming the terminology,
 * and, when it concerns the server and not this one request, for the whole
 * application, naming the host. Pure functions; errors are read by shape
 * (`kind`, `host`, `status`), so custom providers can take part.
 */

/**
 * Failures that concern a terminology server as a whole. `warning`: may pass by
 * itself. `error`: needs a change of the configuration. The texts stand in the
 * calls of `translate`, so that the list of translation keys is complete.
 */
const SERVER_PROBLEMS = Object.freeze({
  network: [ 'warning', (translate, host) => translate(
    'Terminology server {host} could not be reached. Check your network connection and the server URL.',
    { host }
  ) ],
  timeout: [ 'warning', (translate, host) => translate(
    'Terminology server {host} did not respond in time. Try again later.',
    { host }
  ) ],
  server: [ 'warning', (translate, host) => translate(
    'Terminology server {host} is currently unavailable. Try again later.',
    { host }
  ) ],
  authorization: [ 'error', (translate, host) => translate(
    'Terminology server {host} denied access. Check the server credentials and permissions.',
    { host }
  ) ],
  redirect: [ 'error', (translate, host) => translate(
    'Terminology server {host} redirected the request. Configure a redirect-free endpoint.',
    { host }
  ) ],
  data: [ 'error', (translate, host) => translate(
    'Terminology server {host} returned invalid terminology data. Check the server compatibility.',
    { host }
  ) ]
});

/**
 * Describe a failed search for the search field.
 *
 * @param {any} error
 * @param {{ displayName?: string } | null | undefined} provider
 * @param {(text: string, replacements?: object) => string} translate
 * @returns {string}
 */
export function getSearchErrorMessage(error, provider, translate) {
  const providerName = provider?.displayName || translate('The selected terminology');

  if (error?.kind === 'authorization') {
    return translate(
      '{providerName} denied access. Check the server credentials and permissions.',
      { providerName }
    );
  }

  // HTTP 4xx refuses this one request, often because the server does not hold
  // the configured value set or release. Retrying helps only after a time limit
  // (408) or too many requests (429).
  const isRefused = error?.kind === 'server'
    && error.status >= 400 && error.status < 500
    && ![ 408, 429 ].includes(error.status);

  if (isRefused) {
    return translate(
      '{providerName} could not answer this request (HTTP {status}). The configured value set or version may not exist on this server.',
      { providerName, status: error.status }
    );
  }

  if (error?.kind === 'server') {
    return translate(
      '{providerName} is currently unavailable (HTTP {status}). Please try again later.',
      { providerName, status: error.status }
    );
  }

  if (error?.kind === 'data') {
    return translate(
      '{providerName} returned invalid terminology data. Check the server compatibility and try again.',
      { providerName }
    );
  }

  if (error?.kind === 'redirect') {
    return translate(
      '{providerName} redirected the search request. Use a redirect-free endpoint or a host-owned same-origin endpoint.',
      { providerName }
    );
  }

  if (error?.kind === 'timeout') {
    return translate(
      '{providerName} did not respond in time. Please try again.',
      { providerName }
    );
  }

  return translate(
    '{providerName} could not be reached. Check your network connection and server URL.',
    { providerName }
  );
}

/**
 * Describe a failed search for the whole application.
 *
 * @param {any} error
 * @param {(text: string, replacements?: object) => string} translate
 * @returns {{ host: string, severity: 'error' | 'warning', message: string, detail?: string } | null}
 *   `null` when the failure says nothing about a server: a cancelled request,
 *   an answer below HTTP 500 such as an unknown value set, or an error without
 *   `kind` and `host`, for example from a local provider.
 */
export function describeServerProblem(error, translate) {
  const problem = Object.hasOwn(SERVER_PROBLEMS, error?.kind) ? SERVER_PROBLEMS[error.kind] : null;
  const host = error?.host;

  if (!problem || typeof host !== 'string' || !host) {
    return null;
  }

  if (error.kind === 'server' && !(error.status >= 500)) {
    return null;
  }

  const [ severity, describe ] = problem;

  return {
    host,
    severity,
    message: describe(translate, host),
    ...(error.status ? { detail: `HTTP ${error.status}` } : {})
  };
}
