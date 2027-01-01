# Changelog

## [1.0.0-rc.6](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v1.0.0-rc.5...terminology-v1.0.0-rc.6) (2027-01-01)


### Features

* keep foreign extension data and save files with a foreign mt URI ([#261](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/261)) ([6447845](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/64478456c33e99b73bc78c6356eb3214dd4c05f4))


### Bug Fixes

* **deps:** update bpm-plus-diagnostics to 0.1.0-rc.4 ([#199](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/199)) ([6447845](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/64478456c33e99b73bc78c6356eb3214dd4c05f4))
* repair drafts, Tab keys, IDs and styles of the annotation form ([#260](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/260)) ([6447845](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/64478456c33e99b73bc78c6356eb3214dd4c05f4))


### Performance

* drop the unused HTML text from the bundled HL7 code systems ([#264](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/264)) ([6447845](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/64478456c33e99b73bc78c6356eb3214dd4c05f4))


### Miscellaneous

* release 1.0.0-rc.6 ([6447845](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/64478456c33e99b73bc78c6356eb3214dd4c05f4))

## [1.0.0-rc.5](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v1.0.0-rc.4...terminology-v1.0.0-rc.5) (2026-12-26)


### ⚠ BREAKING CHANGES

* **extension:** needs bpmn-js 18.9.1, bpmn-js-properties-panel 5.45.0 and @bpmn-io/properties-panel 3.35.1 or later. The panel adapter of bpm-plus-diagnostics takes over propertiesPanel.setErrors and propertiesPanel.setDiagnostics of every sender in the editor; its panel mode 'consumer' turns this off. A message sent with these events is dropped when another element is selected. With npm engine-strict the installation needs Node.js 22.12 or later.

### Features

* **extension:** annotate custom element types of the host and tolerate elements without a business object ([#156](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/156)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* **extension:** draw the MT badge on annotated sequence flows and other connections ([#155](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/155)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* **extension:** make every text of the terminology interface translatable ([#154](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/154)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* **extension:** report problems as findings of bpm-plus-diagnostics ([#132](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/132)) ([916d66e](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/916d66e2d47d011960f7e02b8013b1954dbbfd8c))


### Bug Fixes

* add no result with Enter or Tab while the result list is not shown ([#173](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/173)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* honour SearchOptions.language in the bundled providers ([#164](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/164)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* ignore non-numeric SNOMED CT codes with Snowstorm and read package versions in linear time ([#165](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/165)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* leave the right arrow to the cursor while the result list is closed ([#176](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/176)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* make the suggestion list a WAI-ARIA combobox ([#171](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/171)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* move the focus back with Shift+Tab while the result list is open ([#177](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/177)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* raise the contrast of the annotation panel and show the line breaks of the free text ([#180](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/180)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* react in the result list only to the main mouse button and the plain right arrow ([#179](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/179)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* remove characters that XML forbids from annotation text and display ([#163](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/163)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* remove the empty mt:annotations element after the last annotation is deleted ([#166](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/166)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* show an exact code or name first in the search of the bundled terminologies ([#178](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/178)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))
* show the code of a SNOMED CT concept without a name with Snowstorm ([#174](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/174)) ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))


### Miscellaneous

* release 1.0.0-rc.5 ([157aafc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/157aafcbb4a4a9656c0d72628925c38042901436))

## [1.0.0-rc.4](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v1.0.0-rc.3...terminology-v1.0.0-rc.4) (2026-12-24)


### Bug Fixes

* **extension:** accept the plain browser fetch as fetchFn ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** apply the shared fetchFn to every configured provider ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** describe the generated comment service in the TypeScript types ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** keep inactive codes invalid with a fallback provider ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** keep the code system and the release of each FHIR search result ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** keep the comment switch in line with the diagram after errors ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** keep user edits next to generated comments ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** place generated comments in lanes and restore the layout ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** report inactive FHIR codes as not valid ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))
* **extension:** resolve RC3 test findings for types, gateways, moddle matching, focus, and docs ([ac5e8a8](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/ac5e8a887c3866ecbbedb1d2a261814d60731b11))


### Miscellaneous

* release 1.0.0-rc.4 ([b7c4512](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b7c4512b32ed946a8853f6517f99862448dc3801))

## [1.0.0-rc.3](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.12.0...terminology-v1.0.0-rc.3) (2026-12-10)


### Bug Fixes

* **extension:** align package README installation command for npm [@rc](https://github.com/rc) ([a1c0712](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/a1c0712aff78b58e54a96227e57819573a755b7d))

## [0.12.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.11.0...terminology-v0.12.0) (2026-12-10)


### ⚠ BREAKING CHANGES

* the dynamic loader of the default configuration does not load SNOMED CT; configure snomedConfig.edition to search SNOMED CT. snomedConfig.edition must be a string.
* Snowstorm SNOMED CT needs an explicit branch (snomedConfig.branch, e.g. MAIN/SNOMEDCT-DE); the default provider no longer falls back to MAIN and stays disabled without one. The LOINC default now filters search results with codePattern (set codePattern: null to restore all codes), and server searches are throttled by default (serverSearchMinLength: 1 and serverSearchDebounceMs: 0 restore immediate search).
* The package no longer ships a default terminology server. Set serverConfig.fhirBaseUrl to a server you are licensed to use, and snomedConfig.edition for SNOMED CT over FHIR. Default FHIR providers no longer pin ICD-10-GM 2020, OPS 2021 or ATC 2025.0.0, and the ATC default system changes from http://www.whocc.no/atc to

### Features

* **diagram:** render generated terminology comments on annotated sequence flows ([6b0b3b8](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/6b0b3b8228a472d32b65280e71dd47094088fe7f))
* licence-safe terminology defaults, tx.fhir.de support and consent-gated demo search ([84b4684](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/84b4684de7b5c479ad503cb8ab0e15d7566776cf))
* require a Snowstorm branch, throttle server search and complete licence notices ([a2c40c9](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/a2c40c92fa9229cab585ebb04869814bb594ec3c))


### Bug Fixes

* close the SNOMED CT loader gap and apply the full PR review ([9fbeb32](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/9fbeb323b497de7915b79033b3799eca9fc719ae))
* **diagram:** skip connections and labels when syncing generated comments ([434844f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/434844f133f0ab6c8f20eda7dea99d95eb33efd3))
* **docs:** align API reference, uniqueness checks, links, and demo navigation ([d9111e1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/d9111e1beaa5d8a70819c3ea7056d41c4007efea))
* **docs:** align API reference, uniqueness checks, links, and demo navigation ([345aa9d](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/345aa9d2eacfa6d02bf53e9039180f56d96224b8))
* **properties-panel:** allow reusing terminology codes across elements and streamline docs ([23b7245](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/23b7245865335c1e0e7c319a3cf2e84cb579786c))
* resolve pre-release bugs, TypeScript types, phantom deps, docs, and 0.12.0 release config ([f22315c](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/f22315cb7c2c04dae543fa382b0dd767371d717d))

## [0.11.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v1.0.0-rc.2...terminology-v0.11.0) (2026-11-25)


### Features

* add global MT badge visibility toggle ([#81](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/81)) ([4b007bf](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/4b007bfa903f0cd8e3e4b30ff7517466403cd7f8))
* add global MT badge visibility toggle ([#81](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/81)) ([d6e30dd](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/d6e30dd6750bc80841b21f930e03c8ac51b0afe5))
* annotate sequence flows by default ([6f6d857](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/6f6d8579cab4b3c2527f4b5b08d378f839d824e3))
* promote dev for terminology 0.11.0 release ([65f5359](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/65f535932ed4b9f943041e33536c231d7cd576b8))

## [1.0.0-rc.2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.10.0...terminology-v1.0.0-rc.2) (2026-10-28)

Release candidate based on 0.10.0; no functional changes.

## [0.10.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v1.0.0-rc.1...terminology-v0.10.0) (2026-10-28)


### Features

* add global 'Show as comment' switch for annotation badges ([#17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/17)) ([a93cf98](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/a93cf98bbea4a1f694fb6362b16491804a58a5d4))
* add opt-in MT+n annotation badge renderer ([#17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/17)) ([f2865a7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/f2865a7cafde0256d60c7d9c34a36cf4ce9c5972))
* refine comment block and switch ([#17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/17)) ([358bbe0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/358bbe061be19385c10a9302db9ca9bf1fdf3f1c))
* show code system names in comments, move switch to General group ([#17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/17)) ([da76ea9](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/da76ea931ef237f2911a8dd4bc5684ce13db14a3))
* support additive annotation target filters ([e81b95f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/e81b95f4b4b3a6f855223ffdc6622480cf2de65e))


### Bug Fixes

* resolve comment switch via injector.get ([987365c](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/987365c77253339c6b7cfc896c7710f57c7d493f))

## [1.0.0-rc.1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v1.0.0-rc.1...terminology-v1.0.0-rc.1) (2026-10-05)


### ⚠ BREAKING CHANGES

* **terminology:** publish renamed extension package ([#18](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/18))
* **terminology:** consumers must install and import the renamed terminology package.

### Features

* **terminology:** add package metadata and restore examples ([3b8b5b4](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/3b8b5b4fbcfc7e7864af6206f4799102798f90e6))
* **terminology:** prepare first public release ([e6bcdca](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/e6bcdca76c81d91c87e33bc4295057b0c606e928))
* **terminology:** prepare first public release ([a30ab77](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/a30ab77dd3ae23f1ee3724b8d6c4d0d11ad1a511))
* **terminology:** publish renamed extension package ([0fde219](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/0fde219ae0f24a109ce78042f81538d162aef7dc))
* **terminology:** publish renamed extension package ([#18](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/18)) ([84f8bae](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/84f8bae461649b0427844a98659591fc9aba5cb4))
* **terminology:** split terminology package into standalone repository ([55fc9cb](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/55fc9cb3e7658badb13e29c5e8b5d87cdf74f42c))


### Bug Fixes

* **demo:** proxy Snowstorm requests to avoid CORS ([0e8471a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/0e8471aea36c7e32473174bb5a00ef069a43e98e))
* filter technical terminology dependencies ([20aca2a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/20aca2a159f98e99e0c20a9ef0dbf3b93e78bd57))
* keep release metadata and lockfile versions consistent ([5c02f0f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/5c02f0f544375c0022aee8c6b25daa71b19f0f98))
* synchronize release versions and enforce metadata consistency ([2c9c092](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/2c9c092d5a35db8ee27d666e753970dff086dcd2))
* **terminology:** configure Vite Snowstorm proxy ([6f63690](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/6f6369048fd00164dca4cdb7e2dee997360fdac8))
* **terminology:** configure Vite Snowstorm proxy ([7dd1d66](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/7dd1d666265f79cb4083ba3efae6a66e219ca54e))
* **terminology:** document Simplifier FHIR dependencies ([161df60](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/161df60a2f5ff7c56fd0a345630a744349bbd601))
* **terminology:** document Simplifier FHIR dependencies ([e51616f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/e51616f9448812373707e0e3138d59e77e43b40e))
* **terminology:** flag unavailable coding versions ([74f7459](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/74f7459047b3b25ece04833c125d45ba47b7ac90))
* **terminology:** harden provider configuration ([4e51653](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/4e516535ce939f8f787b1e58f6ab1370bc8e5e43))
* **terminology:** harden provider configuration ([cc3739b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/cc3739befad511313d5401f4f6f025f4a732a1d1))
* **terminology:** harden provider discovery ([a32ce45](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/a32ce4599472e8bda7cfd24b0505f48241f91e5e))
* **terminology:** preserve parallel package versions ([064c6eb](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/064c6ebfe36e265b044e539d49816e3316fe9161))
* **terminology:** publish with Node 24 ([b9407d1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b9407d1a64312f8ebc307edc1a9b7b2f7c9af34e))
* **terminology:** publish with Node 24 ([2910919](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/2910919bf983f28291bf59100385ec899c469b02))
* **terminology:** remove bundled Vite proxy ([3419b33](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/3419b33c76815c58a091225e197f75581bd4099a))
* **terminology:** restrict package discovery and normalize labels ([02c8f7b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/02c8f7b9811a68faade0b356684430f79a09e055))
* **terminology:** support package dependency and KDL variants ([a4d34a5](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/a4d34a526f1788382283498a9eb36e07f3a80e4d))

## [0.1.9](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.8...terminology-v0.1.9) (2026-09-14)


### Bug Fixes

* **terminology:** harden provider discovery ([a32ce45](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/a32ce4599472e8bda7cfd24b0505f48241f91e5e))
* **terminology:** support package dependency and KDL variants ([a4d34a5](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/a4d34a526f1788382283498a9eb36e07f3a80e4d))

## [0.1.8](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.7...terminology-v0.1.8) (2026-09-10)


### Bug Fixes

* filter technical terminology dependencies ([20aca2a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/20aca2a159f98e99e0c20a9ef0dbf3b93e78bd57))
* **terminology:** restrict package discovery and normalize labels ([02c8f7b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/02c8f7b9811a68faade0b356684430f79a09e055))

## [0.1.7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.6...terminology-v0.1.7) (2026-09-10)


### Bug Fixes

* **terminology:** flag unavailable coding versions ([74f7459](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/74f7459047b3b25ece04833c125d45ba47b7ac90))
* **terminology:** remove bundled Vite proxy ([3419b33](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/3419b33c76815c58a091225e197f75581bd4099a))

## [0.1.6](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.5...terminology-v0.1.6) (2026-09-10)


### Bug Fixes

* **terminology:** preserve parallel package versions ([064c6eb](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/064c6ebfe36e265b044e539d49816e3316fe9161))

## [0.1.5](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.4...terminology-v0.1.5) (2026-09-09)


### Bug Fixes

* **terminology:** configure Vite Snowstorm proxy ([6f63690](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/6f6369048fd00164dca4cdb7e2dee997360fdac8))
* **terminology:** configure Vite Snowstorm proxy ([7dd1d66](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/7dd1d666265f79cb4083ba3efae6a66e219ca54e))

## [0.1.4](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.3...terminology-v0.1.4) (2026-09-09)


### Bug Fixes

* **terminology:** harden provider configuration ([4e51653](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/4e516535ce939f8f787b1e58f6ab1370bc8e5e43))
* **terminology:** harden provider configuration ([cc3739b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/cc3739befad511313d5401f4f6f025f4a732a1d1))

## [0.1.3](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.2...terminology-v0.1.3) (2026-09-09)


### Features

* **terminology:** publish renamed extension package ([0fde219](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/0fde219ae0f24a109ce78042f81538d162aef7dc))
* **terminology:** publish renamed extension package ([#18](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues/18)) ([84f8bae](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/84f8bae461649b0427844a98659591fc9aba5cb4))

## [0.1.2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.1...terminology-v0.1.2) (2026-09-01)


### Bug Fixes

* **terminology:** document Simplifier FHIR dependencies ([161df60](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/161df60a2f5ff7c56fd0a345630a744349bbd601))
* **terminology:** document Simplifier FHIR dependencies ([e51616f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/e51616f9448812373707e0e3138d59e77e43b40e))

## [0.1.1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.0...terminology-v0.1.1) (2026-09-01)


### Bug Fixes

* **terminology:** publish with Node 24 ([b9407d1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/b9407d1a64312f8ebc307edc1a9b7b2f7c9af34e))
* **terminology:** publish with Node 24 ([2910919](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/2910919bf983f28291bf59100385ec899c469b02))

## [0.1.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/compare/terminology-v0.1.0...terminology-v0.1.0) (2026-08-28)


### Features

* **terminology:** prepare first public release ([e6bcdca](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/commit/e6bcdca76c81d91c87e33bc4295057b0c606e928))
