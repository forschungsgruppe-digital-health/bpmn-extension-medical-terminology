const { PREFIX, NAMESPACE_URI, NAMESPACE_BASE, FORMER_NAMESPACE_BASE } = require('../lib/namespace');
const { locate, pathInParent } = require('../lib/locate');

/**
 * Report terminology data that the extension cannot read.
 *
 * bpmn-moddle reads an element of an unknown namespace as a generic element,
 * without a warning. The properties panel and the other rules look for `mt:`
 * types, so they never see it.
 *
 * bpmnlint does not look inside generic elements: terminology data within an
 * element of another tool is not reported.
 */
module.exports = function () {
  function check(node, reporter) {
    const parent = node.$parent;

    if (!node.$descriptor.isGeneric || !parent) {
      return;
    }

    const namespace = namespaceOf(node);

    if (!namespace || !isTerminology(namespace)) {
      return;
    }

    // An `id` attribute of the generic element itself is not the id of a BPMN element.
    const { id, path } = locate(parent);
    const position = path.concat(pathInParent(parent, node) || []);
    const name = `${namespace.prefix}:${node.$descriptor.ns.localName}`;

    reporter.report(
      id,
      `${name} at ${position.join('.')} cannot be read: ${reason(namespace)}`,
      position
    );
  }

  return { check };
};

function isTerminology({ prefix, uri }) {
  return prefix === PREFIX || uri.startsWith(NAMESPACE_BASE) || uri.startsWith(FORMER_NAMESPACE_BASE);
}

function reason({ uri }) {
  if (uri === NAMESPACE_URI) {
    return `the ${PREFIX} moddle descriptor is not registered (moddleExtensions)`;
  }

  const origin = uri.startsWith(FORMER_NAMESPACE_BASE) ? ' (used until release 0.1.9)' : '';

  return `its namespace is "${uri}"${origin}, but the extension reads only "${NAMESPACE_URI}"`;
}

/**
 * The prefix and the namespace URI of a generic element, or null if unknown.
 *
 * If the file binds a registered prefix such as `mt` to another URI,
 * bpmn-moddle renames it to `ns0` and does not keep the URI. Only the nearest
 * `xmlns:mt` declaration then tells that this is `mt` data. If the file rebinds
 * a second registered prefix, its elements cannot be told apart from `mt` data
 * and are reported, too.
 */
function namespaceOf(node) {
  const { prefix, uri } = node.$descriptor.ns;

  if (typeof uri === 'string') {
    return { prefix, uri };
  }

  const declared = declaredNamespace(node, PREFIX);

  return declared === undefined || declared === NAMESPACE_URI ? null : { prefix: PREFIX, uri: declared };
}

// The URI of the nearest `xmlns:<prefix>` declaration. A typed element keeps it
// in `$attrs`, a generic one as a property of its own.
function declaredNamespace(node, prefix) {
  const key = `xmlns:${prefix}`;

  for (let element = node; element; element = element.$parent) {
    const attrs = element.$descriptor?.isGeneric ? element : element.$attrs;

    if (typeof attrs?.[key] === 'string') {
      return attrs[key];
    }
  }

  return undefined;
}
