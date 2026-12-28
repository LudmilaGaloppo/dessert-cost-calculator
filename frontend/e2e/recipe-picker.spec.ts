import { expect, test, type Page } from '@playwright/test';
import type { Recipe } from '@dessert-cost/shared';

const longName = 'Vainilla con chocolate blanco y un corazón de dulce de leche';
const names = ['Almendra', 'Brownie', 'Caramelo', 'Chocolate', 'Coco', 'Limón', 'Naranja', 'Pistacho', longName, ...Array.from({ length: 71 }, (_, index) => `Receta ${String(index + 1).padStart(3, '0')}`)];
const colors = ['#9a632c', '#be426c', '#d96d28', '#8653b4', undefined, '#a78413', '#d96d28', '#398154', '#4777bd'];

/** Catálogo grande y escrituras simuladas; nunca modifica los datos personales. */
async function setup(page: Page, favoriteCount = 6) {
  let recipes: Recipe[] = names.map((name, index) => ({ id: `recipe-${index}`, name, color: colors[index % colors.length], isFavorite: index < favoriteCount, yieldQuantity: 12, yieldUnit: 'unit', workingHours: 1, gasOvenMinutes: 0, electricMixerMinutes: 0, ingredients: [{ supplyId: 'flour', quantity: 120, unit: 'g' }] }));
  let failNextFavorite = false;
  let writes = 0;
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/recipes') return route.fulfill({ json: { recipes } });
    if (path.endsWith('/favorite') && request.method() === 'PATCH') {
      writes++;
      if (failNextFavorite) { failNextFavorite = false; return route.fulfill({ status: 503, json: { message: 'No se pudo guardar la favorita. Volvé a intentar.' } }); }
      const id = path.split('/')[3];
      const recipe = { ...recipes.find((item) => item.id === id)!, isFavorite: request.postDataJSON().isFavorite as boolean };
      recipes = recipes.map((item) => item.id === id ? recipe : item);
      return route.fulfill({ json: { recipe } });
    }
    if (path === '/api/supplies') return route.fulfill({ json: { supplies: [{ id: 'flour', name: 'Harina', purchaseQuantity: 1, purchaseUnit: 'kg', purchasePrice: 1000 }] } });
    if (path === '/api/packaging') return route.fulfill({ json: { packaging: [{ id: 'bag', name: 'Bolsa individual', kind: 'individual', purchaseQuantity: 100, purchasePrice: 1000, capacity: 1, capacityUnit: 'unit', stickersPerPackage: 0 }] } });
    if (path === '/api/settings/costs') return route.fulfill({ json: { settings: { hourlyRate: 1200, gasDailyAverage: 0, electricityDailyAverage: 0 } } });
    if (path === '/api/settings/stickers') return route.fulfill({ json: { stickers: { name: 'Logo', purchaseQuantity: 10, purchasePrice: 50 } } });
    return route.fulfill({ status: 404, json: { message: 'Ruta no simulada.' } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Packaging', exact: true }).click();
  await expect(page.locator('#quote-recipe')).toBeEnabled();
  return { failFavorite: () => { failNextFavorite = true; }, writes: () => writes, errors };
}

test('con 80 recetas limita las tarjetas a cuatro y conserva favoritas fuera del acceso rápido', async ({ page }, testInfo) => {
  const api = await setup(page);
  const search = page.locator('#quote-recipe');
  const summary = page.getByRole('group', { name: 'Receta elegida', exact: true });
  await expect(page.locator('.recipe-tile')).toHaveCount(4);
  await expect(page.locator('.recipe-picker-search-heading')).toContainText('80 guardadas');
  await expect(page.getByRole('button', { name: /Solo favoritas/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Ver todas las recetas/ })).toHaveCount(0);
  await search.fill(longName);
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option', { name: longName, exact: true })).toBeVisible();
  await search.press('ArrowDown'); await search.press('Enter');
  await expect(summary).toContainText(longName);
  await summary.getByRole('button', { name: `Agregar a favoritas: ${longName}`, exact: true }).click();
  await expect(summary.getByRole('button', { name: `Quitar de favoritas: ${longName}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-slot="combobox-content"]')).toHaveCount(0);
  await expect(page.locator('.recipe-tile')).toHaveCount(4);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Recetas', exact: true }).click();
  await page.getByRole('button', { name: 'Descartar cambios', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'El costo de cada tanda.' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Packaging', exact: true }).click();
  await expect(search).toBeEnabled();
  await search.fill(longName);
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option').locator('.searchable-option-favorite')).toHaveCount(1);
  await search.press('ArrowDown'); await search.press('Enter');
  await expect(summary.getByRole('button', { name: `Quitar de favoritas: ${longName}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('[data-slot="combobox-content"]')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('catalogo-80-recetas.png'), fullPage: true });
  await summary.getByRole('button', { name: `Quitar de favoritas: ${longName}`, exact: true }).click();
  await expect(summary.getByRole('button', { name: `Agregar a favoritas: ${longName}`, exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(search).toHaveValue(longName);
  await expect(page.locator('.recipe-tile')).toHaveCount(4);
  expect(api.writes()).toBe(2);
  expect(api.errors).toEqual([]);
});

test('busca en todo el catálogo y mantiene la selección y el cálculo al cambiar una estrella', async ({ page }, testInfo) => {
  const api = await setup(page);
  const search = page.locator('#quote-recipe');
  await search.fill('pistacho');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option', { name: 'Pistacho', exact: true })).toBeVisible();
  await search.press('ArrowDown');
  await expect(search).toHaveAttribute('aria-activedescendant', /.+/);
  await search.press('Enter');
  const summary = page.getByRole('group', { name: 'Receta elegida', exact: true });
  await expect(summary).toContainText('Pistacho');
  await expect(search).toHaveValue('Pistacho');
  await page.locator('.searchable-select').filter({ has: search }).getByRole('button', { name: 'Mostrar opciones' }).click();
  await expect(page.getByRole('option')).toHaveCount(80);
  await expect(page.locator('[role="option"] .searchable-option-favorite')).toHaveCount(6);
  await search.press('Escape');
  await expect(page.locator('[data-slot="combobox-content"]')).toHaveCount(0);
  await expect(search).toHaveValue('Pistacho');
  await expect(page.locator('.recipe-tile')).toHaveCount(4);
  const chocolate = page.getByRole('button', { name: 'Seleccionar receta: Chocolate', exact: true });
  await chocolate.focus(); await chocolate.press('Space');
  await expect(chocolate).toHaveAttribute('aria-pressed', 'true');
  await expect(search).toHaveValue('Chocolate');
  await expect(page.locator('.recipe-card-choice[aria-pressed="true"]')).toHaveCount(1);
  const packaging = page.locator('#quote-packaging');
  await packaging.fill('Bolsa'); await packaging.press('ArrowDown'); await packaging.press('Enter');
  await page.getByLabel('3. Cantidad de cookies', { exact: true }).fill('6');
  await page.getByRole('button', { name: 'Calcular costo de la venta', exact: true }).click();
  await expect(page.locator('.result-description')).toContainText('6 cookies de Chocolate');
  const amount = await page.locator('.result-amount').textContent();
  await summary.getByRole('button', { name: 'Quitar de favoritas: Chocolate', exact: true }).click();
  await expect(summary.getByRole('button', { name: 'Agregar a favoritas: Chocolate', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.result-amount')).toHaveText(amount!);
  await expect(search).toHaveValue('Chocolate');
  await expect(summary).toContainText('Chocolate');
  await expect(page.locator('.recipe-tile')).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('venta-compacta.png'), fullPage: true });
  expect(api.errors).toEqual([]);
});

test('un fallo al guardar una favorita conserva la selección y permite reintentar', async ({ page }) => {
  const api = await setup(page, 0);
  await expect(page.locator('.recipe-tile')).toHaveCount(0);
  await expect(page.locator('.recipe-picker-empty')).toContainText('Elegí una receta en el buscador');
  const search = page.locator('#quote-recipe');
  await search.fill('coco');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option', { name: 'Coco', exact: true })).toBeVisible();
  await search.press('ArrowDown'); await search.press('Enter');
  const summary = page.getByRole('group', { name: 'Receta elegida', exact: true });
  api.failFavorite();
  await summary.getByRole('button', { name: 'Agregar a favoritas: Coco', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('No se pudo guardar la favorita');
  const star = summary.getByRole('button', { name: 'Agregar a favoritas: Coco', exact: true });
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#quote-recipe')).toHaveValue('Coco');
  await star.click();
  await expect(summary.getByRole('button', { name: 'Quitar de favoritas: Coco', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.recipe-tile')).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('#quote-recipe')).toHaveValue('Coco');
  expect(api.errors).toEqual([]);
});

test('aunque las 80 recetas sean favoritas la página mantiene cuatro tarjetas y una lista desplazable', async ({ page }) => {
  const api = await setup(page, 80);
  await expect(page.locator('.recipe-tile')).toHaveCount(4);
  const search = page.locator('#quote-recipe');
  await page.locator('.searchable-select').filter({ has: search }).getByRole('button', { name: 'Mostrar opciones' }).click();
  await expect(page.getByRole('option')).toHaveCount(80);
  const list = page.getByRole('listbox');
  expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight && element.clientHeight <= 320)).toBe(true);
  await search.press('Escape');
  await expect(page.locator('[data-slot="combobox-content"]')).toHaveCount(0);
  await search.fill('Receta 071');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option', { name: 'Receta 071', exact: true })).toBeVisible();
  await search.press('ArrowDown'); await search.press('Enter');
  await expect(page.getByRole('group', { name: 'Receta elegida', exact: true })).toContainText('Receta 071');
  await expect(page.locator('.recipe-tile')).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(api.errors).toEqual([]);
});
