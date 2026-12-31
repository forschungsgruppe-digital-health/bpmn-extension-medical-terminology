import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const require = createRequire(import.meta.url);

// The style sheets an application loads after the Quick Start of the README:
// those of bpmn-js and of the properties panel, then the one of the package.
// The demo adds styles of its own, which would hide a fault of the package's.
const QUICK_START_STYLES = [
  'bpmn-js/dist/assets/diagram-js.css',
  'bpmn-js/dist/assets/bpmn-js.css',
  'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css',
  '@bpmn-io/properties-panel/dist/assets/properties-panel.css',
  '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/properties-panel.css'
].map(file => require.resolve(file));

// The width of the properties panel in the examples of bpmn-js.
const PANEL_WIDTH = 300;

/**
 * Search in the demo, then show the panel as it was rendered there on an empty
 * page with the style sheets of the Quick Start only.
 */
async function renderWithPackageStyles(page, context, { providerId, term, completion }) {
  const panel = page.locator('#properties');

  await page.locator('.djs-shape[data-element-id="Task_Staging"]').click();
  await panel.getByText('Medical terminology', { exact: true }).click();
  await panel.getByRole('button', { name: '+ Add annotation' }).click();
  await panel.locator('select').selectOption(providerId);
  await panel.getByPlaceholder('Enter term').pressSequentially(term);
  await expect(panel.locator('.search-input-ghost__completion')).toHaveText(completion);
  const markup = await panel.evaluate(node => node.innerHTML);

  const plain = await context.newPage();
  await plain.setContent(`<!doctype html><html><body><div id="properties" style="width: ${PANEL_WIDTH}px"></div></body></html>`);
  for (const path of QUICK_START_STYLES) {
    await plain.addStyleTag({ path });
  }
  await plain.locator('#properties').evaluate((node, html) => { node.innerHTML = html; }, markup);
  // The markup carries no values of form fields.
  await plain.locator('.search-input-field').fill(term);

  return plain;
}

/** Edges and painting of the search field, the box around it and the completion. */
function measure(plain) {
  return plain.locator('.search-input-field').evaluate(field => {
    const getEdges = node => {
      const { left, right } = node.getBoundingClientRect();
      return { left: Math.round(left), right: Math.round(right) };
    };
    const style = getComputedStyle(field);
    const completion = document.querySelector('.search-input-ghost__completion');

    return {
      panel: getEdges(document.querySelector('#properties')),
      shell: getEdges(field.closest('.search-input-shell')),
      field: getEdges(field),
      completion: getEdges(completion),
      background: style.backgroundColor,
      border: style.borderTopWidth,
      completionColor: getComputedStyle(completion).color,
      textColor: style.color
    };
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Accept' }).click();
  await page.getByRole('combobox', { name: 'Choose an example' }).selectOption('plain');
});

for (const search of [
  { providerId: 'ihe-xds-class', term: 'dok', completion: 'umente ohne besondere Form (Notizen)' },
  // One of the longest names: wider than the panel.
  { providerId: 'kdl', term: 'Schriftverkehr Unfall', completion: 'versicherungsträger und Leistungserbringer' }
]) {
  test(`keeps the search field in its box and shows the completion with the package styles only (${search.providerId})`, async ({ page, context }) => {
    const plain = await renderWithPackageStyles(page, context, search);
    const { panel, shell, field, completion, background, border, completionColor, textColor } = await measure(plain);

    // The box stays in the panel and the field in the box.
    expect(shell.left).toBeGreaterThanOrEqual(panel.left);
    expect(shell.right).toBeLessThanOrEqual(panel.right);
    expect(field.left).toBeGreaterThanOrEqual(shell.left);
    expect(field.right).toBeLessThanOrEqual(shell.right);

    // One border, that of the box, and nothing painted over the completion,
    // which starts inside the box and is told apart from the typed text.
    expect(border).toBe('0px');
    expect(background).toBe('rgba(0, 0, 0, 0)');
    expect(completion.left).toBeGreaterThan(shell.left);
    expect(completion.left).toBeLessThan(shell.right);
    expect(completionColor).not.toBe(textColor);
  });
}
