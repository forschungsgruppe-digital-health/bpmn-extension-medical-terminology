import { createHash } from 'node:crypto';

/**
 * Review records for the bundled HL7 preset (tools/generate-hl7-code-systems.mjs).
 *
 * A release of hl7.terminology.r4 can bring content that HL7 does not own. The
 * generator keeps a code system only when
 *
 * 1. its publisher is HL7, or it is recorded in REVIEWED_NON_HL7_CODE_SYSTEMS, and
 * 2. it has no copyright statement or the THO CC0 boilerplate, or it is
 *    recorded in REVIEWED_COPYRIGHT_STATEMENTS.
 *
 * Each record pins what was reviewed, not only the canonical URL: the
 * publisher, the copyright statement (as a hash) and, where the review relied
 * on it, the number of concepts. When a later release changes one of them, the
 * generator stops until the code system has been reviewed again and the record
 * (and extension/THIRD_PARTY_NOTICES.md) updated.
 */

export const HL7_PUBLISHER_PATTERN = /\bHL7\b|Health Level Seven|Health Level 7/i;
export const THO_CC0_BOILERPLATE = /^This material derives from the HL7 Terminology \(?THO\)?\. THO is copyright \S*\s*1989\+ Health Level Seven International and is made available under the CC0 designation\. For more licensing information see: https:\/\/terminology\.hl7\.org\/license(\.html)?\s*$/;

const HL7_PREFIX = 'http://terminology.hl7.org/CodeSystem/';
const CMS_PREFIX = 'https://www.cms.gov/Medicare/';

/**
 * Code systems without an HL7 publisher, by canonical URL.
 *
 * - `publisher`: `CodeSystem.publisher` as reviewed, trimmed; `''` for none.
 * - `concepts`: set where the review relied on the number of concepts
 *   (placeholders without content).
 * - `note`: what the review found.
 */
export const REVIEWED_NON_HL7_CODE_SYSTEMS = Object.freeze({
  [`${HL7_PREFIX}ILRSpeakingSkillScale`]: {
    publisher: 'Interagency Language Roundtable; Defense Language Institute; 2530 Crystal Drive, Suite 1600, Arlington, VA 22202',
    note: 'Interagency Language Roundtable; public domain per CodeSystem.copyright'
  },
  [`${CMS_PREFIX}Coding/place-of-service-codes/Place_of_Service_Code_Set`]: {
    publisher: 'Centers for Medicare & Medicaid Services',
    note: 'CMS place of service codes; no CodeSystem.copyright; publisher CMS, a US federal agency'
  },
  [`${CMS_PREFIX}Medicare-Fee-for-Service-Payment/HospitalAcqCond/Coding`]: {
    publisher: 'Centers for Medicare & Medicaid Services',
    note: 'CMS POA indicator codes; public domain per CodeSystem.copyright'
  },
  [`${HL7_PREFIX}v2-0005`]: {
    publisher: 'The US Centers For Disease Control and Prevention (CDC)',
    note: 'HL7 v2 table 0005 fragment (publisher CDC); CodeSystem.copyright: HL7, public domain'
  },
  [`${HL7_PREFIX}v3-ISO3166-1retired`]: { publisher: 'ISO', concepts: 0, note: 'Retired placeholder without concepts' },
  [`${HL7_PREFIX}v3-ISO3166-2retired`]: { publisher: 'ISO', concepts: 0, note: 'Retired placeholder without concepts' },
  [`${HL7_PREFIX}v3-ISO3166-3retired`]: { publisher: 'ISO', concepts: 0, note: 'Retired placeholder without concepts' },
  [`${HL7_PREFIX}v3-iso4217-HL7`]: {
    publisher: '',
    concepts: 0,
    note: 'HL7 code system without publisher or concepts'
  },
  [`${HL7_PREFIX}deviceassociation-relationship`]: { publisher: '', note: 'HL7 code system without publisher' },
  [`${HL7_PREFIX}deviceassociation-relationship-status`]: { publisher: '', note: 'HL7 code system without publisher' },
  [`${HL7_PREFIX}deviceassociation-status-reason`]: { publisher: '', note: 'HL7 code system without publisher' },
  [`${HL7_PREFIX}nutritionintake-status-reason`]: { publisher: '', note: 'HL7 code system without publisher' }
});

const DICOM_STATEMENT = '542a636c109d761cf4e0715525ded013a4fa09c95940488688bb6fb7e8d5d79f';
const HL7_PUBLIC_DOMAIN_STATEMENT = '177cbc75626da005e26d91a0e10947369ea14c6609083ba7367a98023c069e2f';

/**
 * Copyright statements other than the THO CC0 boilerplate, by canonical URL.
 * Most excerpt other standards; extension/THIRD_PARTY_NOTICES.md names them.
 *
 * - `sha256`: `hashCopyrightStatement(CodeSystem.copyright)` as reviewed.
 * - `note`: what the statement says.
 */
export const REVIEWED_COPYRIGHT_STATEMENTS = Object.freeze({
  [`${HL7_PREFIX}audit-event-type`]: { sha256: DICOM_STATEMENT, note: 'DICOM PS3.16 excerpt' },
  [`${HL7_PREFIX}dicom-audit-lifecycle`]: { sha256: DICOM_STATEMENT, note: 'DICOM PS3.16 excerpt' },
  [`${HL7_PREFIX}iso-21089-lifecycle`]: {
    sha256: 'cdc82cc3c5771a8a9ba463d9c37fd9542ceeb8e879dc04c4f94a88df3c8b71fa',
    note: 'ISO TS 21089-2017 excerpt'
  },
  [`${HL7_PREFIX}contractsignertypecodes`]: {
    sha256: '2121ed4f752507d9778c6c4edb60a5307cb9fbee229a44a1482a60171cb6c20e',
    note: 'Example set based on ASTM E1762-95'
  },
  [`${HL7_PREFIX}endpoint-connection-type`]: {
    sha256: '6198fd44d1efd08a1e3a26f53b9bf673f886268d1f389bd474f0de11d8e4dff8',
    note: 'THO boilerplate plus some IHE content'
  },
  [`${HL7_PREFIX}time-period-ranges`]: {
    sha256: '050022e079ec1f63326e8abd0495cfdf15af4e5d6474202d6f771302fe5fb59e',
    note: 'Adapted from IHE content, CC BY 4.0'
  },
  [`${HL7_PREFIX}ILRSpeakingSkillScale`]: {
    sha256: 'a30f34fd473035f2483797535b2a8bdee77f66227be2b8c481e90751323fc25a',
    note: 'Public domain'
  },
  [`${CMS_PREFIX}Medicare-Fee-for-Service-Payment/HospitalAcqCond/Coding`]: {
    sha256: 'd6c01c7c2fe586baf9802ae24c5f627e744bb30873e1d2268ea17e550d1f8b97',
    note: 'Public domain'
  },
  [`${HL7_PREFIX}v2-0005`]: { sha256: HL7_PUBLIC_DOMAIN_STATEMENT, note: 'HL7, public domain' },
  [`${HL7_PREFIX}v2-tables`]: { sha256: HL7_PUBLIC_DOMAIN_STATEMENT, note: 'HL7, public domain' }
});

function hasOwn(record, key) {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function trimmed(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * SHA-256 of a copyright statement with runs of whitespace collapsed, so a
 * change of line breaks alone is no change of the statement.
 *
 * @param {unknown} statement
 * @returns {string}
 */
export function hashCopyrightStatement(statement) {
  return createHash('sha256')
    .update(trimmed(statement).replace(/\s+/g, ' '))
    .digest('hex');
}

/**
 * Number of concepts of a code system, nested concepts included.
 *
 * @param {Array<{ concept?: unknown[] }>} [concepts]
 * @returns {number}
 */
export function countConcepts(concepts) {
  return Array.isArray(concepts)
    ? concepts.reduce((sum, concept) => sum + 1 + countConcepts(concept?.concept), 0)
    : 0;
}

/**
 * Why a code system must not be bundled without a (new) review, or `null`.
 *
 * @param {{ url?: string, publisher?: string, copyright?: string, concept?: unknown[] }} codeSystem
 * @returns {string | null}
 */
export function getUnreviewedReason(codeSystem) {
  const publisher = trimmed(codeSystem.publisher);
  const copyright = trimmed(codeSystem.copyright);

  if (!HL7_PUBLISHER_PATTERN.test(publisher)) {
    if (!hasOwn(REVIEWED_NON_HL7_CODE_SYSTEMS, codeSystem.url)) {
      return `publisher "${publisher || 'none'}"`;
    }

    const review = REVIEWED_NON_HL7_CODE_SYSTEMS[codeSystem.url];

    if (review.publisher !== publisher) {
      return `publisher "${publisher || 'none'}", reviewed as "${review.publisher || 'none'}"`;
    }

    if (review.concepts !== undefined && countConcepts(codeSystem.concept) !== review.concepts) {
      return `${countConcepts(codeSystem.concept)} concepts, reviewed with ${review.concepts}`;
    }
  }

  if (hasOwn(REVIEWED_COPYRIGHT_STATEMENTS, codeSystem.url)) {
    // Also when the statement is gone: the review rested on it.
    return REVIEWED_COPYRIGHT_STATEMENTS[codeSystem.url].sha256 === hashCopyrightStatement(copyright)
      ? null
      : 'a copyright statement that changed since its review';
  }

  if (copyright && !THO_CC0_BOILERPLATE.test(copyright)) {
    return 'a copyright statement other than the THO CC0 boilerplate';
  }

  return null;
}
