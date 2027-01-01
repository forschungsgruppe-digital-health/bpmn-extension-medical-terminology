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
 * Contrast ratio (WCAG) of each node's text, or that of a pseudo element such
 * as `::placeholder`, to the backgrounds painted below it.
 */
function getContrasts(nodes, pseudoElement) {
  return nodes.evaluateAll((nodes, pseudoElement) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
    const context = canvas.getContext('2d', { willReadFrequently: true });
    // The canvas resolves every colour notation and blends transparent colours.
    const paint = color => {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map(value => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const getAncestors = node => node ? [...getAncestors(node.parentElement), node] : [];

    return nodes.map(node => {
      paint('white');
      const surface = getAncestors(node).map(item => paint(getComputedStyle(item).backgroundColor)).at(-1);
      const text = paint(getComputedStyle(node, pseudoElement).color);
      return (Math.max(text, surface) + 0.05) / (Math.min(text, surface) + 0.05);
    });
  }, pseudoElement);
}

async function expectContrast(nodes, count, pseudoElement) {
  await expect(nodes).toHaveCount(count);
  for (const contrast of await getContrasts(nodes, pseudoElement)) {
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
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
    await expect(panel.locator('.search-suggestion .coding-code')).toHaveText(['DOK', 'ADM', 'PLA']);

    await search.press('ArrowDown');
    await expect(panel.locator('.search-suggestion--active .coding-code')).toHaveText('ADM');
    await search.press('Enter');

    await expect(panel.locator('.selected-coding .coding-code')).toHaveText(['ADM']);
    await expect(panel.locator('.search-suggestion')).toHaveCount(0);
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');
  });

  await test.step('save the annotation with Tab in the empty search field', async () => {
    await search.press('Tab');
    await expect(panel.locator('.annotation-item--saved .annotation-item__coding .coding-code')).toHaveText(['ADM']);
  });

  const comments = page.locator('.djs-shape[data-element-id^="TextAnnotation"]');

  await test.step('show the comment beside the other shapes', async () => {
    await expect(comments).toHaveCount(0);
    await panel.getByRole('checkbox', { name: 'Show terminology as BPMN comments' }).press('Space');

    await expect(comments).toHaveCount(1);
    await expect(comments).toContainText('ADM');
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
      code: 'ADM',
      display: 'Administratives Dokument'
    }]);

    // The comment is a text annotation of BPMN, linked to the task and marked
    // as generated, so that the extension can replace it later.
    const [comment] = exported.textAnnotations;
    expect(exported.textAnnotations).toHaveLength(1);
    expect(comment.content).toContain('ADM');
    expect(exported.associations).toMatchObject([{ sourceRef: TASK, targetRef: comment.id }]);
    expect(exported.markers).toMatchObject([{ parent: comment.id }]);
  });
});

test('follows the WAI-ARIA pattern combobox and keeps the cursor keys usable', async ({ page }) => {
  const { panel } = await openSearch(page, 'ihe-xds-class');
  const search = panel.getByRole('combobox', { name: 'Search' });
  const options = panel.getByRole('listbox', { name: 'Search' }).getByRole('option');
  const getCursor = () => search.evaluate(input => [input.selectionStart, input.selectionEnd]);

  await test.step('announce the list and its active result', async () => {
    await expect(search).toHaveAttribute('aria-expanded', 'false');
    await search.pressSequentially('dok');
    await expect(options).toHaveCount(3);
    await expect(search).toHaveAttribute('aria-expanded', 'true');

    // The list lies over the form: it reaches below the field's own area
    // instead of pushing the rest of the form down.
    const isOverlay = await panel.getByRole('listbox', { name: 'Search' }).evaluate(list =>
      list.getBoundingClientRect().bottom > list.closest('.search-field').getBoundingClientRect().bottom);
    expect(isOverlay).toBe(true);

    await search.press('ArrowDown');
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(search).toHaveAttribute('aria-activedescendant', await options.nth(1).getAttribute('id'));
  });

  await test.step('move the cursor within the text with the right arrow', async () => {
    await search.press('ArrowLeft');
    await search.press('ArrowLeft');
    expect(await getCursor()).toEqual([1, 1]);

    await search.press('ArrowRight');
    await search.press('ArrowRight');
    expect(await getCursor()).toEqual([3, 3]);
    await expect(search).toHaveValue('dok');
  });

  await test.step('take the active result over with the right arrow at the end of the text', async () => {
    await search.press('ArrowRight');
    await expect(search).toHaveValue('Administratives Dokument');
  });
});

test('takes no name over with the right arrow while the list is closed', async ({ page }) => {
  const { panel, search } = await openSearch(page, 'ihe-xds-class');
  const options = panel.getByRole('listbox', { name: 'Search' }).getByRole('option');
  const completion = panel.locator('.search-input-ghost__completion');
  const getCursor = () => search.evaluate(input => [input.selectionStart, input.selectionEnd]);

  await test.step('show the completion only while the list is open', async () => {
    await search.pressSequentially('dok');
    await expect(options).toHaveCount(3);
    await expect(completion).toHaveText('umente ohne besondere Form (Notizen)');

    await search.press('Escape');
    await expect(options).toHaveCount(0);
    await expect(completion).toHaveText('');
  });

  await test.step('only move the cursor after Escape', async () => {
    await search.press('ArrowRight');
    expect(await getCursor()).toEqual([3, 3]);
    await search.press('ArrowLeft');
    expect(await getCursor()).toEqual([2, 2]);
    await search.press('ArrowRight');
    await search.press('ArrowRight');
    expect(await getCursor()).toEqual([3, 3]);

    await expect(search).toHaveValue('dok');
    await expect(options).toHaveCount(0);
  });

  await test.step('take the active result over when the list is open again', async () => {
    await search.press('ArrowDown');
    await expect(completion).toHaveText('umente ohne besondere Form (Notizen)');
    await search.press('ArrowRight');
    await expect(search).toHaveValue('Dokumente ohne besondere Form (Notizen)');
  });
});

test('adds no result that is not visible', async ({ page }) => {
  const { panel, search } = await openSearch(page, 'ihe-xds-class');
  const options = panel.getByRole('listbox', { name: 'Search' }).getByRole('option');
  const codings = panel.locator('.selected-coding .coding-code');

  await test.step('add nothing with Enter after Escape has closed the list', async () => {
    await search.pressSequentially('dok');
    await expect(options).toHaveCount(3);
    await search.press('ArrowDown');
    await search.press('Escape');
    await search.press('Enter');

    await expect(options).toHaveCount(0);
    await expect(codings).toHaveCount(0);
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('dok');
  });

  await test.step('only move the focus on with Tab', async () => {
    await search.press('Tab');

    await expect(panel.getByRole('button', { name: 'Save annotation' })).toBeFocused();
    await expect(codings).toHaveCount(0);
  });

  await test.step('add the active result when the list is open again', async () => {
    // The list is shown when the field gets the focus back.
    await search.focus();
    await expect(options).toHaveCount(3);
    await search.press('Escape');
    await expect(options).toHaveCount(0);

    await search.press('ArrowDown');
    await expect(panel.locator('.search-suggestion--active .coding-code')).toHaveText('ADM');
    await search.press('Enter');
    await expect(codings).toHaveText(['ADM']);
  });
});

test('moves the focus back with Shift+Tab while the list is open', async ({ page }) => {
  const { panel, search } = await openSearch(page, 'ihe-xds-class');
  const options = panel.getByRole('listbox', { name: 'Search' }).getByRole('option');
  const codings = panel.locator('.selected-coding .coding-code');

  await test.step('add nothing and close the list', async () => {
    await search.pressSequentially('dok');
    await expect(options).toHaveCount(3);
    await search.press('ArrowDown');
    await search.press('Shift+Tab');

    await expect(panel.locator('select')).toBeFocused();
    await expect(options).toHaveCount(0);
    await expect(codings).toHaveCount(0);
    await expect(search).toHaveValue('dok');
  });

  await test.step('add the active result with Tab after the focus has returned', async () => {
    await panel.locator('select').press('Tab');
    await expect(search).toBeFocused();
    await expect(panel.locator('.search-suggestion--active .coding-code')).toHaveText('ADM');

    await search.press('Tab');
    await expect(codings).toHaveText(['ADM']);
    await expect(search).toBeFocused();
  });
});

test('reaches the buttons of the form with Tab and keeps a draft when the element changes', async ({ page }) => {
  const panel = page.locator('#properties');
  const save = panel.getByRole('button', { name: 'Save annotation' });
  const text = panel.getByRole('textbox', { name: 'Free text' });

  await getShape(page, TASK).click();
  await panel.getByText('Medical terminology', { exact: true }).click();
  await panel.getByRole('button', { name: '+ Add annotation' }).click();

  await test.step('from the untouched terminology list, with and without content', async () => {
    await panel.locator('select').press('Tab');
    await expect(save).toBeFocused();
    await expect(panel.getByRole('alert')).toHaveCount(0);

    await text.fill('Synthetic draft');
    await panel.locator('select').press('Tab');
    await expect(save).toBeFocused();
    await save.press('Tab');
    await expect(panel.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await expect(text).toHaveValue('Synthetic draft');
  });

  await test.step('keep the draft when the name of the element changes', async () => {
    await panel.getByText('General', { exact: true }).click();
    await panel.getByRole('textbox', { name: 'Name' }).fill('Synthetic name');
    await expect(getShape(page, TASK)).toContainText('Synthetic name');
    await expect(text).toHaveValue('Synthetic draft');
  });

  await test.step('from the empty search field of an empty form', async () => {
    await text.fill('');
    await panel.locator('select').selectOption('ihe-xds-class');
    await expect(panel.getByRole('status')).toHaveText('');
    await panel.getByPlaceholder('Enter term').press('Tab');
    await expect(save).toBeFocused();
    await expect(panel.getByRole('alert')).toHaveCount(0);
  });
});

test('shows the code system labels, the codes and the save button with a contrast of at least 4.5:1', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Choose an example' }).selectOption('annotated');
  const { panel, search } = await openSearch(page, 'kdl');

  await test.step('in the saved annotation', async () => {
    await expectContrast(panel.locator('.annotation-item--saved .coding-system'), 2);
    // Its ID and two codes.
    await expectContrast(panel.locator('.annotation-item--saved .coding-code'), 3);
  });

  await test.step('in the results, with an active one', async () => {
    await search.pressSequentially('Entlassungsbericht');
    await expect(panel.locator('.search-suggestion--active')).toHaveCount(1);
    await expectContrast(panel.locator('.search-suggestion .coding-system'), 3);
    await expectContrast(panel.locator('.search-suggestion .coding-code'), 3);
  });

  await test.step('in the form', async () => {
    await search.press('Enter');
    await expectContrast(panel.locator('.selected-coding .coding-system'), 1);
    await expectContrast(panel.locator('.selected-coding .coding-code'), 1);

    const save = panel.getByRole('button', { name: 'Save annotation' });
    await expectContrast(save, 1);
    await save.hover();
    await expectContrast(save, 1);
  });
});

test('shows the placeholders of the form with a contrast of at least 4.5:1', async ({ page }) => {
  const { panel, search } = await openSearch(page, 'kdl');
  const fields = [
    panel.getByRole('textbox', { name: 'ID', exact: true }).last(),
    panel.getByRole('textbox', { name: 'Free text' }),
    search
  ];

  for (const field of fields) {
    await expect(field).toHaveAttribute('placeholder', /\S/);
    await field.blur();
    await expectContrast(field, 1, '::placeholder');
    await field.focus();
    await expectContrast(field, 1, '::placeholder');
  }
});

test('puts the focus into the form when the keyboard opens it and back when it closes', async ({ page }) => {
  const panel = page.locator('#properties');
  const add = panel.getByRole('button', { name: '+ Add annotation' });
  const edit = panel.getByRole('button', { name: 'Edit annotation' });
  const id = panel.getByRole('textbox', { name: 'ID', exact: true }).last();

  await getShape(page, TASK).click();
  await panel.getByText('Medical terminology', { exact: true }).click();

  await test.step('Add annotation, and Escape', async () => {
    for (const key of ['Enter', 'Space']) {
      await add.press(key);
      await expect(id).toBeFocused();
      await expect(id).toHaveValue('');
      await id.press('Escape');
      await expect(add).toBeFocused();
    }
  });

  await test.step('save', async () => {
    await add.press('Enter');
    // Typed at once: no key press may get lost.
    await page.keyboard.type('synthetic-1');
    await page.keyboard.press('Tab');
    await page.keyboard.type('Synthetic text');
    await panel.getByRole('button', { name: 'Save annotation' }).press('Enter');
    await expect(add).toBeFocused();
  });

  await test.step('Edit, and Cancel', async () => {
    await edit.press('Enter');
    await expect(id).toBeFocused();
    await expect(id).toHaveValue('synthetic-1');
    await panel.getByRole('button', { name: 'Cancel' }).press('Enter');
    await expect(add).toBeFocused();
  });
});

test('shows the line breaks of the free text in the saved annotation', async ({ page }) => {
  const { panel } = await openSearch(page, 'kdl');
  const text = 'Synthetic text\nsecond line\n\nfourth line';

  await panel.getByRole('textbox', { name: 'Free text' }).fill(text);
  await panel.getByRole('button', { name: 'Save annotation' }).click();

  const saved = panel.locator('.annotation-item__text');
  expect(await saved.evaluate(node => node.innerText)).toBe(text);
  // No line is cut off.
  expect(await saved.evaluate(node => node.scrollHeight - node.clientHeight)).toBe(0);
});

test('lists an error of the form in the language of the page and leads back to its field', async ({ page }) => {
  const { panel } = await openSearch(page, 'ihe-xds-class');
  const list = page.locator('#findings');
  const marker = page.locator('#canvas .bpd-marker').getByRole('button');

  await test.step('show the error at the field, at the task and in the list', async () => {
    await panel.getByRole('textbox', { name: 'ID', exact: true }).last().fill('not valid');

    await expect(panel.locator('.bio-properties-panel-error')).toHaveText([/^ID may only contain/]);
    await expect(marker).toHaveAttribute('aria-label', '1 error');
    await expect(list.locator('tbody tr')).toHaveText([/Error: ID may only contain/]);
  });

  await test.step('switch to German', async () => {
    await page.getByRole('button', { name: 'Deutsch', exact: true }).click();

    await expect(list).toHaveAttribute('lang', 'de');
    await expect(list.getByRole('columnheader')).toHaveText(['Meldung', 'Element', 'Quelle']);
    await expect(list.locator('tbody tr')).toHaveText([/Fehler: Die ID darf nur/]);
    await expect(marker).toHaveAttribute('aria-label', '1 Fehler');
  });

  await test.step('open the field from the list, and correct it', async () => {
    const id = panel.getByRole('textbox', { name: 'ID', exact: true }).last();

    await list.locator('tbody').getByRole('button').first().click();
    await expect(id).toBeFocused();
    await id.fill('valid-id');

    await expect(list.locator('tbody tr')).toHaveCount(0);
    await expect(marker).toHaveCount(0);
  });
});

test('keeps every entry of the palette within reach in a low window', async ({ page }) => {
  // The page of a notebook with a screen of 1366 x 768.
  await page.setViewportSize({ width: 1366, height: 650 });
  await expect(page.locator('#findings')).toBeVisible();

  const getCovered = () => page.locator('.djs-palette .entry').evaluateAll(entries => entries
    .filter(entry => {
      const { x, y, width, height } = entry.getBoundingClientRect();
      return !entry.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    })
    .map(entry => entry.dataset.action));

  await expect(page.locator('.djs-palette .entry')).not.toHaveCount(0);
  await expect.poll(getCovered).toEqual([]);
});

test('shows the terminology group in the language of the page and keeps an open form', async ({ page }) => {
  const { panel, search } = await openSearch(page, 'ihe-xds-class');
  const group = panel.locator('[data-group-id="group-medical-terminology"]');
  const badge = getShape(page, TASK).locator('.mt-badge');
  const switchTo = name => page.getByRole('button', { name, exact: true }).click();

  await test.step('switch to German while the form is open', async () => {
    await panel.getByRole('textbox', { name: 'Free text' }).fill('Synthetic text');
    await search.pressSequentially('dok');
    await expect(group).toHaveAttribute('lang', 'en');
    await switchTo('Deutsch');

    await expect(group).toHaveAttribute('lang', 'de');
    await expect(group.getByText('Medizinische Terminologie', { exact: true })).toBeVisible();
    await expect(group.getByRole('textbox', { name: 'Freitext' })).toHaveValue('Synthetic text');
    await expect(group.getByRole('combobox', { name: 'Terminologie' })).toHaveValue('ihe-xds-class');
    await expect(group.getByRole('combobox', { name: 'Suche' })).toHaveValue('dok');
    await expect(group).toContainText('3 von 3 Ergebnissen angezeigt');
  });

  await test.step('save, and switch back to English', async () => {
    await group.getByRole('button', { name: 'Annotation speichern' }).click();
    await expect(group.getByRole('button', { name: '+ Annotation hinzufügen' })).toBeVisible();
    await expect(badge).toHaveAttribute('aria-label', '1 Terminologie-Annotation(en)');

    await switchTo('English');
    await expect(group).toHaveAttribute('lang', 'en');
    await expect(group.getByRole('button', { name: '+ Add annotation' })).toBeVisible();
    await expect(group).not.toContainText('Bearbeiten');
    await expect(badge).toHaveAttribute('aria-label', '1 terminology annotation(s)');
  });
});
