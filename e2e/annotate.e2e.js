import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const TASK = 'Task_Staging';
const NAMESPACES = {
  bpmn: 'http://www.omg.org/spec/BPMN/20100524/MODEL',
  mt: 'https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1'
};

let foreignRequests;
let pageErrors;

test.beforeEach(async ({ context, page, baseURL }) => {
  foreignRequests = [];
  pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  // The test uses the bundled terminologies only. A request to any other host
  // than the demo is a fault: it is blocked here and reported at the end.
  await context.route(
    url => /^https?:$/.test(url.protocol) && url.origin !== baseURL,
    route => {
      foreignRequests.push(route.request().url());
      return route.abort();
    }
  );

  await page.goto('/');
  await page.getByRole('button', { name: 'Accept' }).click();
  await page.getByRole('combobox', { name: 'Choose an example' }).selectOption('plain');
  await expect(getShape(page, TASK)).toBeVisible();
});

test.afterEach(() => {
  expect(foreignRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

const getShape = (page, id) => page.locator(`.djs-shape[data-element-id="${id}"]`);

/** Select the task and open the search of a new annotation in the panel. */
async function openSearch(page, providerId) {
  const panel = page.locator('#properties');

  await getShape(page, TASK).click();
  await panel.getByText('Medical terminology', { exact: true }).click();
  await panel.getByRole('button', { name: '+ Add annotation' }).click();
  await panel.locator('select').selectOption(providerId);

  return { panel, search: panel.getByPlaceholder('Enter term') };
}

/** Ids of the shapes that a comment covers in the rendered diagram. */
function getCoveredShapes(comment) {
  return comment.evaluate(node => {
    const getBox = shape => shape.querySelector('.djs-visual').getBoundingClientRect();
    const own = getBox(node);

    return [...document.querySelectorAll('.djs-shape')]
      .filter(shape => shape !== node)
      .filter(shape => {
        const box = getBox(shape);
        return own.left < box.right && box.left < own.right && own.top < box.bottom && box.top < own.bottom;
      })
      .map(shape => shape.dataset.elementId);
  });
}

/**
 * Read the exported XML with the parser of the browser, which rejects what is
 * not well-formed. Every element comes with its attributes, its text and the
 * id of the element that contains it (`parent`).
 */
function readXml(page, xml) {
  return page.evaluate(({ xml, namespaces }) => {
    const document = new DOMParser().parseFromString(xml, 'application/xml');
    const list = (prefix, name) => [...document.getElementsByTagNameNS(namespaces[prefix], name)]
      .map(node => ({
        ...Object.fromEntries([...node.attributes].map(({ name, value }) => [name, value])),
        content: node.textContent,
        parent: node.parentElement.closest('[id]')?.id
      }));

    return {
      parserError: document.querySelector('parsererror')?.textContent,
      annotations: list('mt', 'annotation'),
      codings: list('mt', 'coding'),
      markers: list('mt', 'generatedComment'),
      textAnnotations: list('bpmn', 'textAnnotation'),
      associations: list('bpmn', 'association')
    };
  }, { xml, namespaces: NAMESPACES });
}

test('annotates a task with the keyboard, shows the comment and exports both', async ({ page }) => {
  const { panel, search } = await openSearch(page, 'ihe-xds-class');

  await test.step('search a code and accept the second result with the keyboard', async () => {
    await search.pressSequentially('dok');
    await expect(panel.locator('.search-suggestion .coding-code')).toHaveText(['ADM', 'DOK', 'PLA']);

    await search.press('ArrowDown');
    await expect(panel.locator('.search-suggestion--active .coding-code')).toHaveText('DOK');
    await search.press('Enter');

    await expect(panel.locator('.selected-coding .coding-code')).toHaveText(['DOK']);
    await expect(panel.locator('.search-suggestion')).toHaveCount(0);
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');
  });

  await test.step('save the annotation with Tab in the empty search field', async () => {
    await search.press('Tab');
    await expect(panel.locator('.annotation-item--saved .annotation-item__coding .coding-code')).toHaveText(['DOK']);
  });

  const comments = page.locator('.djs-shape[data-element-id^="TextAnnotation"]');

  await test.step('show the comment beside the other shapes', async () => {
    await expect(comments).toHaveCount(0);
    await panel.getByRole('checkbox', { name: 'Show terminology as BPMN comments' }).press('Space');

    await expect(comments).toHaveCount(1);
    await expect(comments).toContainText('DOK');
    expect(await getCoveredShapes(comments)).toEqual([]);
  });

  await test.step('export the annotation and the comment', async () => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '↓ XML' }).click()
    ]);
    const exported = await readXml(page, await readFile(await download.path(), 'utf8'));

    expect(exported.parserError).toBeUndefined();
    expect(exported.annotations).toMatchObject([{ parent: TASK }]);
    expect(exported.codings).toMatchObject([{
      parent: exported.annotations[0].id,
      system: 'http://ihe-d.de/CodeSystems/IHEXDSclassCode',
      version: expect.stringMatching(/\S/),
      code: 'DOK',
      display: 'Dokumente ohne besondere Form (Notizen)'
    }]);

    // The comment is a text annotation of BPMN, linked to the task and marked
    // as generated, so that the extension can replace it later.
    const [comment] = exported.textAnnotations;
    expect(exported.textAnnotations).toHaveLength(1);
    expect(comment.content).toContain('DOK');
    expect(exported.associations).toMatchObject([{ sourceRef: TASK, targetRef: comment.id }]);
    expect(exported.markers).toMatchObject([{ parent: comment.id }]);
  });
});
