// The XML namespace of the extension. PREFIX and NAMESPACE_URI are copies of
// `prefix` and `uri` in extension/src/moddle/medical-terminology.json, because the
// data has to be found also when the descriptor is not registered. A test fails if
// they differ.
module.exports = {
  PREFIX: 'mt',
  NAMESPACE_URI: 'https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1',

  // The URI without its version: every version of the format starts like this.
  NAMESPACE_BASE: 'https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/',

  // The releases 0.1.0 to 0.1.9 used the version v1 of this one, with the prefix "term".
  FORMER_NAMESPACE_BASE: 'https://clinical-bpmn.org/terminology/'
};
