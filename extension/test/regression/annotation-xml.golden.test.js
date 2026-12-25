// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getAnnotations } from '../../src/services/AnnotationHelper.js';
import { deleteAnnotation, saveAnnotation } from '../../src/services/AnnotationModeling.js';
import { openModeler } from '../helpers/headless-modeler.js';

/**
 * Golden-file tests of the exported BPMN XML: a real bpmn-js modeler imports a
 * synthetic fixture, the modeling services of the properties panel change an
 * annotation, and the export is compared with a reviewed file in ./golden.
 *
 * A diff means that diagrams saved by users change. If that is intended (for
 * example after a bpmn-js update), review it and update the files with
 * `npx vitest run test/regression/annotation-xml.golden.test.js -u`.
 *
 * Generated comments are switched off here (the default) and not covered.
 */

const EXAMPLES = resolve(import.meta.dirname, '../../../examples/valid');
const readExample = name => readFileSync(resolve(EXAMPLES, name), 'utf8');

// Everything outside bpmn:extensionElements: BPMN semantics and BPMN-DI.
const withoutExtensions = xml => xml.replace(/\s*<(\w+):extensionElements>[\s\S]*?<\/\1:extensionElements>/g, '');

const annotationIds = xml => [...xml.matchAll(/<mt:annotation id="([^"]+)"/g)].map(match => match[1]);

let session;

async function open(xml) {
  session = await openModeler(xml);
  expect(session.warnings).toEqual([]);
  return session;
}

afterEach(() => session?.destroy());

const SYNTHETIC_ANNOTATION = {
  id: 'mt-ann-2',
  text: 'Synthetic note with "quotes", <tags> & Umlauten: äöüß\nsecond line',
  codings: [
    { system: 'https://example.invalid/CodeSystem/synthetic', code: 'SYN-1', display: 'Synthetic concept', version: '1.0' },
    { system: 'https://example.invalid/CodeSystem/synthetic', code: 'SYN-2', display: 'Synthetic concept without version' }
  ]
};

describe('exported BPMN XML with mt: annotations', () => {
  it('writes annotations of a task, a gateway and a data object into a larger diagram', async () => {
    const { element, moddle, modeling, exportXml } = await open(readExample('lung-cancer-staging.bpmn'));

    ['DataObj_MRI', 'Task_Staging', 'Gateway_Split'].forEach((id, index) => {
      saveAnnotation(element(id), moddle, modeling, { ...SYNTHETIC_ANNOTATION, id: `mt-ann-${index + 1}` });
    });
    const exported = await exportXml();
    await expect(exported).toMatchFileSnapshot('./golden/process-annotated.bpmn');

    session.destroy();
    expect(await (await open(exported)).exportXml()).toBe(exported);
  });

  it('writes, edits and removes an annotation of an element without extensions', async () => {
    const { element, moddle, modeling, commandStack, exportXml } = await open(readExample('minimal-valid.bpmn'));
    const start = element('Start_1');
    const original = await exportXml();

    const annotation = saveAnnotation(start, moddle, modeling, SYNTHETIC_ANNOTATION);
    const added = await exportXml();
    await expect(added).toMatchFileSnapshot('./golden/minimal-added.bpmn');

    saveAnnotation(start, moddle, modeling, {
      id: 'mt-ann-2',
      text: '',
      codings: [
        SYNTHETIC_ANNOTATION.codings[1],
        { system: 'https://example.invalid/CodeSystem/other', code: 'SYN-3', display: 'Synthetic replacement', version: '2' }
      ]
    }, annotation);
    const edited = await exportXml();
    await expect(edited).toMatchFileSnapshot('./golden/minimal-edited.bpmn');

    deleteAnnotation(start, modeling, annotation);
    const removed = await exportXml();
    await expect(removed).toMatchFileSnapshot('./golden/minimal-removed.bpmn');
    expect(removed).toBe(original);

    // Undo walks back through the same files to the untouched diagram.
    commandStack.undo();
    expect(await exportXml()).toBe(edited);
    commandStack.undo();
    expect(await exportXml()).toBe(added);
    commandStack.undo();
    expect(await exportXml()).toBe(original);
  });

  it('changes only mt: data of the edited element, never BPMN semantics or BPMN-DI', async () => {
    const { element, moddle, modeling, exportXml } = await open(readExample('lung-cancer-staging-annotated.bpmn'));
    const original = await exportXml();
    const staging = element('Task_Staging');
    const dataObject = element('DataObj_MRI');

    saveAnnotation(element('StartEvent_1'), moddle, modeling, { ...SYNTHETIC_ANNOTATION, id: 'mt-ann-10' });
    saveAnnotation(staging, moddle, modeling, { ...SYNTHETIC_ANNOTATION, id: 'mt-ann-3' }, getAnnotations(staging.businessObject)[0]);
    saveAnnotation(element('Gateway_Split'), moddle, modeling, { ...SYNTHETIC_ANNOTATION, id: 'mt-ann-11' });
    deleteAnnotation(dataObject, modeling, getAnnotations(dataObject.businessObject)[0]);

    // No golden file of this example: its codes come from licensed terminologies
    // and an export loses the notices that the example carries as a comment.
    const changed = await exportXml();
    expect(withoutExtensions(changed)).toBe(withoutExtensions(original));
    expect(annotationIds(changed)).toEqual([
      'mt-ann-10',
      ...annotationIds(original)
        .filter(id => id !== 'mt-ann-1')
        .flatMap(id => id === 'mt-ann-4' ? [id, 'mt-ann-11'] : [id])
    ]);
  });

  it('reads the same annotations from the export as from the model', async () => {
    const { element, moddle, modeling, exportXml } = await open(readExample('minimal-valid.bpmn'));
    saveAnnotation(element('Start_1'), moddle, modeling, SYNTHETIC_ANNOTATION);
    const exported = await exportXml();
    session.destroy();

    const [annotation] = getAnnotations((await open(exported)).element('Start_1').businessObject);
    expect(annotation).toMatchObject({ id: SYNTHETIC_ANNOTATION.id, text: SYNTHETIC_ANNOTATION.text });
    expect(annotation.codings).toMatchObject(SYNTHETIC_ANNOTATION.codings);
  });
});
