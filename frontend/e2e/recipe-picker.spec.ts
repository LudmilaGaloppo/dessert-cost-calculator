import { expect, test, type Page } from '@playwright/test';
import type { Recipe } from '@dessert-cost/shared';

const longName = 'Vainilla con chocolate blanco y un corazón de dulce de leche';
const names = ['Almendra', 'Brownie', 'Caramelo', 'Chocolate', 'Coco', 'Limón', 'Naranja', 'Pistacho', longName];
const colors = ['#9a632c', '#be426c', '#d96d28', '#8653b4', undefined, '#a78413', '#d96d28', '#398154', '#4777bd'];

/** Catálogo grande y escrituras simuladas; nunca modifica los datos personales. */
async function setup(page: Page) {
  let recipes: Recipe[] = names.map((name, index) => ({ id: `recipe-${index}`, name, color: colors[index], yieldQuantity: 12, yieldUnit: 'unit', workingHours: 1, gasOvenMinutes: 0, electricMixerMinutes: 0, ingredients: [{ supplyId: 'flour', quantity: 120, unit: 'g' }] }));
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
  await expect(page.getByRole('button', { name: 'Seleccionar receta: Almendra', exact: true })).toBeEnabled();
  return { failFavorite: () => { failNextFavorite = true; }, writes: () => writes, errors };
}

test('muestra tarjetas, prioriza favoritas, conserva la preferencia al recargar y permite quitarla', async ({ page }, testInfo) => {
  const api = await setup(page);
  await expect(page.locator('.recipe-tile')).toHaveCount(6);
  await page.getByRole('button', { name: 'Favoritas 0', exact: true }).click();
  await expect(page.locator('.recipe-picker-empty')).toContainText('Todavía no tenés favoritas');
  await page.getByRole('button', { name: 'Todas 9', exact: true }).click();
  await page.getByRole('button', { name: 'Ver todas las recetas (9)', exact: true }).click();
  await expect(page.locator('.recipe-tile')).toHaveCount(9);
  await page.getByRole('button', { name: `Agregar a favoritas: ${longName}`, exact: true }).click();
  await expect(page.getByRole('button', { name: `Quitar de favoritas: ${longName}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.recipe-tile').first()).toContainText(longName);
  await expect(page.locator('#quote-recipe')).toHaveValue('');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Recetas', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Packaging', exact: true }).click();
  await expect(page.locator('.recipe-tile').first()).toContainText(longName);
  await page.getByRole('button', { name: 'Favoritas 1', exact: true }).click();
  await expect(page.locator('.recipe-tile')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('favoritas.png'), fullPage: true });
  await page.getByRole('button', { name: `Quitar de favoritas: ${longName}`, exact: true }).click();
  await expect(page.locator('.recipe-tile')).toHaveCount(0);
  await expect(page.locator('.recipe-picker-empty')).toContainText('Todavía no tenés favoritas');
  expect(api.writes()).toBe(2);
  expect(api.errors).toEqual([]);
});

test('elige tarjetas con teclado, mantiene visible una receta buscada y conserva el cálculo al marcar favoritas', async ({ page }, testInfo) => {
  const api = await setup(page);
  const search = page.locator('#quote-recipe');
  await search.fill('pistacho');
  await search.press('ArrowDown'); await search.press('Enter');
  await expect(page.getByRole('button', { name: 'Seleccionar receta: Pistacho', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.recipe-tile')).toHaveCount(6);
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
  await page.getByRole('button', { name: 'Agregar a favoritas: Almendra', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Quitar de favoritas: Almendra', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.result-amount')).toHaveText(amount!);
  await expect(chocolate).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('tarjetas-venta.png'), fullPage: true });
  expect(api.errors).toEqual([]);
});

test('un fallo al guardar una favorita conserva la selección y permite reintentar', async ({ page }) => {
  const api = await setup(page);
  await page.getByRole('button', { name: 'Seleccionar receta: Coco', exact: true }).click();
  api.failFavorite();
  await page.getByRole('button', { name: 'Agregar a favoritas: Chocolate', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('No se pudo guardar la favorita');
  const star = page.getByRole('button', { name: 'Agregar a favoritas: Chocolate', exact: true });
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#quote-recipe')).toHaveValue('Coco');
  await star.click();
  await expect(page.getByRole('button', { name: 'Quitar de favoritas: Chocolate', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('#quote-recipe')).toHaveValue('Coco');
  expect(api.errors).toEqual([]);
});
