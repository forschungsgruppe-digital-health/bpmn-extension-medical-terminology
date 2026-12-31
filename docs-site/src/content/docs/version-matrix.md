---
title: Version matrix
description: Published packages and the versions declared or resolved by their release tags.
editUrl: false
---

This table lists publicly available release and release-candidate packages from npm or
GitHub Packages, using their Git tags. GitHub Packages may require authentication even for
public packages; private packages and other prereleases are excluded. A release tag without a row
here was not publicly available when the snapshot was taken: either a maintainer had not approved
it on npm yet, or it exists only in a private registry.
A newer version can already be on npm.
`npm view @forschungsgruppe-digital-health/bpmn-extension-medical-terminology dist-tags` shows it.
The registry snapshot is refreshed explicitly after publishing. The table separates
declared compatibility ranges from the exact demo dependencies resolved in each committed
lockfile. The lockfile versions are the repository's exercised integration stack, not an
exhaustive compatibility matrix for every version in the peer ranges.

The CI column reports the Node.js majors configured in `validate.yml`; it does not pin the
runner's exact Node.js or npm patch version.

| Extension version | Source | Namespace URI | Declared peer ranges | Locked demo versions | CI Node |
| --- | --- | --- | --- | --- | --- |
| 1.0.0-rc.5 | terminology-v1.0.0-rc.5<br>npm | `mt: https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1` | bpmn-js >=18.9.1<br>bpmn-js-properties-panel >=5.45.0<br>@bpmn-io/properties-panel >=3.35.1 | bpmn-js 18.33.1<br>bpmn-js-properties-panel 5.65.4<br>@bpmn-io/properties-panel 3.61.0<br>vite 8.4.2 | Node 24 |
| 1.0.0-rc.4 | terminology-v1.0.0-rc.4<br>npm | `mt: https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1` | bpmn-js >=15.0.0<br>bpmn-js-properties-panel >=5.0.0<br>@bpmn-io/properties-panel >=3.0.0 | bpmn-js 18.31.1<br>bpmn-js-properties-panel 5.65.3<br>@bpmn-io/properties-panel 3.59.0<br>vite 6.4.6 | Node 24 |
| 1.0.0-rc.2 | terminology-v1.0.0-rc.2<br>npm | `mt: https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1` | bpmn-js >=15.0.0<br>bpmn-js-properties-panel >=5.0.0<br>@bpmn-io/properties-panel >=3.0.0 | bpmn-js 18.14.0<br>bpmn-js-properties-panel 5.53.0<br>@bpmn-io/properties-panel 3.40.6<br>vite 6.4.3 | Node 24 |
| 1.0.0-rc.1 | terminology-v1.0.0-rc.1<br>npm | `mt: https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1` | bpmn-js >=15.0.0<br>bpmn-js-properties-panel >=5.0.0<br>@bpmn-io/properties-panel >=3.0.0 | bpmn-js 18.14.0<br>bpmn-js-properties-panel 5.53.0<br>@bpmn-io/properties-panel 3.40.6<br>vite 6.4.3 | Node 24 |

For how releases are published and how maintainers refresh this snapshot, see
[Releasing](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/releasing.md#refresh-the-version-matrix).
