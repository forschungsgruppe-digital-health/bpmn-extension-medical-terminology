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
 * itself. `error`: needs a change of the configuration.
 */
const SERVER_PROBLEMS = Object.freeze({
  network: [ 'warning', 'Terminology server {host} could not be reached. Check your network connection and the server URL.' ],
  timeout: [ 'warning', 'Terminology server {host} did not respond in time. Try again later.' ],
  server: [ 'warning', 'Terminology server {host} is currently unavailable. Try again later.' ],
  authorization: [ 'error', 'Terminology server {host} denied access. Check the server credentials and permissions.' ],
  redirect: [ 'error', 'Terminology server {host} redirected the request. Configure a redirect-free endpoint.' ],
  data: [ 'error', 'Terminology server {host} returned invalid terminology data. Check the server compatibility.' ]
});

/**
 * Translate a text of a finding. A finding without a message is invalid, and a
 * host catalogue can answer an unknown text with nothing.
 *
 * @param {(text: string, replacements?: object) => string} translate
 * @param {string} text
 * @param {Record<string, string>} [replacements]
 * @returns {string}
 */
export function translateOrFallback(translate, text, replacements = {}) {
  const translated = translate(text, replacements);

  return typeof translated === 'string' && translated.trim()
    ? translated
    : text.replace(/{([^}]+)}/g, (placeholder, name) => replacements[name] ?? placeholder);
}

/**
 * Describe a failed search for the search field.
 *
 * @param {any} error
 * @param {{ displayName?: string } | null | undefined} provider
 * @param {(text: string, replacements?: object) => string} translate
 * @returns {string}
 */
export function getSearchErrorMessage(error, provider, translate) {
  const providerName = provider?.displayName || 'The selected terminology';

  if (error?.kind === 'authorization') {
    return translate(
      '{providerName} denied access. Check the server credentials and permissions.',
      { providerName }
    );
  }

  // HTTP 400 and 404 point to the configuration (a value set or release the
  // server does not hold), not to an outage, so retrying would not help.
  if (error?.kind === 'server' && (error.status === 400 || error.status === 404)) {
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

  const [ severity, message ] = problem;

  return {
    host,
    severity,
    message: translateOrFallback(translate, message, { host }),
    ...(error.status ? { detail: `HTTP ${error.status}` } : {})
  };
}
