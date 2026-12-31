const TERMINOLOGY_PREFIX = 'mt';

// Prefixes moddle-xml knows without a package.
const BUILT_IN_PREFIXES = {
  xml: 'http://www.w3.org/XML/1998/namespace',
  xsi: 'http://www.w3.org/2001/XMLSchema-instance'
};

/**
 * Keeps a diagram storable that binds the prefix `mt` to a foreign namespace,
 * such as a later version of the format.
 *
 * moddle-xml reads such elements under a generated prefix (`ns0`) and does not
 * keep the namespace URI, so `saveXML()` fails. On `import.parse.complete` this
 * service declares the generated prefix on `bpmn:Definitions` and adds an
 * import warning. It cannot help when `xmlns:mt` is declared on an inner
 * element. When the file declares the generated prefix itself for another
 * namespace, it only warns that the data cannot be kept unchanged.
 *
 * @param {import('diagram-js/lib/core/EventBus.js').default} eventBus
 * @param {import('bpmn-js/lib/model/Types.js').Moddle} moddle
 */
export default function ForeignNamespaceGuard(eventBus, moddle) {
  eventBus.on('import.parse.complete', ({ definitions, warnings }) => {
    const terminology = moddle.getPackage(TERMINOLOGY_PREFIX);
    const attrs = definitions?.$attrs;
    const foreignUri = attrs?.[`xmlns:${TERMINOLOGY_PREFIX}`];

    if (!terminology || !foreignUri || foreignUri === terminology.uri) {
      return;
    }

    const alias = getGeneratedPrefix(attrs, moddle.getPackages(), TERMINOLOGY_PREFIX);

    const declared = alias && attrs[`xmlns:${alias}`];
    const kept = Boolean(alias) && (!declared || declared === foreignUri);

    if (alias && !declared) {
      attrs[`xmlns:${alias}`] = foreignUri;
    }

    // The file declares the generated prefix itself, after `mt` and for another
    // namespace: the data would be written in that namespace.
    warnings?.push({
      message: `The prefix "${TERMINOLOGY_PREFIX}" is bound to the namespace "${foreignUri}", `
        + `not to "${terminology.uri}". `
        + (kept
          ? 'Its data is kept on save, but it is not shown and cannot be edited.'
          : `Its data cannot be kept unchanged on save, because the file declares the prefix "${alias}" `
            + 'for another namespace. Do not save this diagram here.')
    });
  });
}

ForeignNamespaceGuard.$inject = [ 'eventBus', 'moddle' ];

/**
 * Find the prefix that the XML parser of moddle-xml (saxen) generated for a
 * prefix of a registered package that the root element binds to another
 * namespace. Follows the parser: the namespace declarations are read in
 * document order, and each collision takes the next free `ns<n>`.
 *
 * @internal
 * @param {Record<string, string>} attrs - `$attrs` of the root element.
 * @param {Array<{ prefix: string, uri: string }>} packages - Registered packages.
 * @param {string} prefix - The prefix to look up.
 * @returns {string | undefined} The generated prefix, if the parser made one.
 */
export function getGeneratedPrefix(attrs, packages, prefix) {
  const uriByPrefix = new Map(Object.entries(BUILT_IN_PREFIXES));
  const prefixByUri = new Map();
  let count = 0;

  for (const { prefix: known, uri } of packages) {
    uriByPrefix.set(known, uri);
  }
  for (const [ known, uri ] of uriByPrefix) {
    prefixByUri.set(uri, known);
  }

  const taken = new Set(uriByPrefix.keys());

  for (const [ name, uri ] of Object.entries(attrs)) {
    const declared = name === 'xmlns' ? name : name.startsWith('xmlns:') ? name.slice(6) : null;

    if (declared === null) {
      continue;
    }

    let alias = prefixByUri.get(uri);

    if (!alias) {
      alias = declared;

      if (declared === 'xmlns' || (uriByPrefix.has(declared) && uriByPrefix.get(declared) !== uri)) {
        do {
          alias = `ns${count++}`;
        } while (taken.has(alias));
      }
      prefixByUri.set(uri, alias);
    }

    if (declared === prefix) {
      return alias === declared ? undefined : alias;
    }

    taken.add(declared);
    uriByPrefix.set(declared, uri);
  }

  return undefined;
}
