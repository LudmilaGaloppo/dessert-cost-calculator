import { expect, test, type Page } from '@playwright/test';
import type { SoldOrder, SoldOrderInput } from '@dessert-cost/shared';

test.use({ timezoneId: 'America/Argentina/Buenos_Aires' });
const pesos = (value: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(value);

async function setup(page: Page, seed: SoldOrder[] = [], options: { emptyPackaging?: boolean; missingStickers?: boolean } = {}) {
  let orders = structuredClone(seed);
  let sequence = 0;
  let failWrite = false;
  let failRead = false;
  let hourlyRate: number | null = 1200;
  const errors: string[] = [];
  const writes: { method: string; path: string }[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-05T15:00:00Z'));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/orders' && request.method() === 'GET') {
      if (failRead) { failRead = false; return route.fulfill({ status: 503, json: { message: 'No se pudieron cargar los pedidos. Reintentá.' } }); }
      return route.fulfill({ json: { orders } });
    }
    if (path.startsWith('/api/orders')) {
      writes.push({ method: request.method(), path });
      if (failWrite) { failWrite = false; return route.fulfill({ status: 503, json: { message: 'No se pudo guardar el pedido. Reintentá.' } }); }
      const id = path.split('/')[3];
      if (request.method() === 'DELETE') { orders = orders.filter((order) => order.id !== id); return route.fulfill({ status: 204 }); }
      const order = { ...request.postDataJSON() as SoldOrderInput, id: id ?? `new-${++sequence}` };
      orders = [...orders.filter((item) => item.id !== order.id), order];
      return route.fulfill({ json: { order } });
    }
    if (path === '/api/supplies') return route.fulfill({ json: { supplies: [{ id: 'flour', name: 'Harina', purchaseQuantity: 1, purchaseUnit: 'kg', purchasePrice: 1000 }] } });
    if (path === '/api/recipes') return route.fulfill({ json: { recipes: [
      { id: 'cookies', name: 'Cookies', yieldQuantity: 12, yieldUnit: 'unit', workingHours: 1, gasOvenMinutes: 0, electricMixerMinutes: 0, ingredients: [{ supplyId: 'flour', quantity: 120, unit: 'g' }] },
      ...['Triple choco', 'Chips', 'Pistacho'].map((name, index) => ({ id: `flavor-${index}`, name, yieldQuantity: 12, yieldUnit: 'unit', workingHours: 1, gasOvenMinutes: 0, electricMixerMinutes: 0, ingredients: [{ supplyId: 'flour', quantity: 120 * (index + 1), unit: 'g' }] })),
    ] } });
    if (path === '/api/packaging') return route.fulfill({ json: { packaging: options.emptyPackaging ? [] : [
      { id: 'bag', name: 'Bolsa', kind: 'individual', purchaseQuantity: 100, purchasePrice: 1000, capacity: 1, capacityUnit: 'unit', stickersPerPackage: 0 },
      { id: 'box5', name: 'Caja de 5', kind: 'box', purchaseQuantity: 1, purchasePrice: 100, capacity: 5, capacityUnit: 'unit', stickersPerPackage: 1 },
      { id: 'box8', name: 'Caja de 8', kind: 'box', purchaseQuantity: 1, purchasePrice: 200, capacity: 8, capacityUnit: 'unit', stickersPerPackage: 2 },
    ] } });
    if (path === '/api/settings/costs') return route.fulfill({ json: { settings: { hourlyRate, gasDailyAverage: 0, electricityDailyAverage: 0 } } });
    if (path === '/api/settings/stickers') return route.fulfill({ json: { stickers: options.missingStickers ? { name: null, purchaseQuantity: null, purchasePrice: null } : { name: 'Logo', purchaseQuantity: 10, purchasePrice: 50 } } });
    return route.fulfill({ status: 404, json: { message: 'Ruta no simulada.' } });
  });
  await page.goto('/');
  return { read: () => structuredClone(orders), writes: () => structuredClone(writes), failWrite: () => { failWrite = true; }, failRead: () => { failRead = true; }, rate: (value: number | null) => { hourlyRate = value; }, errors };
}

async function openProfits(page: Page) {
  await page.getByRole('button', { name: 'Ganancias', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Actualizar', exact: true })).toBeEnabled();
}

const seed: SoldOrder[] = [
  { id: 'a', name: 'Pedido Ana', soldOn: '2026-11-30', revenue: 10000, expenses: 4000, laborCost: 2000 },
  { id: 'b', name: 'Pedido Bea', soldOn: '2026-12-01', revenue: 8000, expenses: 3000, laborCost: 1000 },
  { id: 'c', name: 'Pedido Cami', soldOn: '2026-12-07', revenue: 1000, expenses: 1500, laborCost: 0 },
];

test('consulta por pedido, día, semana y mes y filtra fechas inclusivas en escritorio y móvil', async ({ page }, testInfo) => {
  const api = await setup(page, seed);
  await openProfits(page);
  await expect(page.locator('.profit-group')).toHaveCount(3);
  await expect(page.getByLabel('Totales del período')).toContainText(pesos(10500));
  await expect(page.getByRole('article', { name: 'Pedido Cami', exact: true })).toContainText('Pérdida');
  await page.getByRole('button', { name: 'Por día', exact: true }).click();
  await expect(page.locator('.profit-group')).toHaveCount(3);
  await page.getByRole('button', { name: 'Por semana', exact: true }).click();
  await expect(page.locator('.profit-group')).toHaveCount(2);
  await expect(page.locator('.profit-group').last()).toContainText(pesos(11000));
  await page.locator('.profit-group').last().locator('.profit-group-summary').click();
  await page.locator('.profit-group').last().locator('.profit-order-details > summary').click();
  await expect(page.locator('.profit-group').last().locator('.profit-order-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Por mes', exact: true }).click();
  await expect(page.locator('.profit-group')).toHaveCount(2);
  await expect(page.locator('.profit-group').first()).toContainText('diciembre de 2026');
  await expect(page.locator('.profit-group').first()).toContainText(pesos(4500));
  await page.getByLabel('Desde', { exact: true }).fill('2026-12-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-12-06');
  await expect(page.getByLabel('Totales del período')).toContainText('1 pedido vendido');
  await expect(page.getByLabel('Totales del período')).toContainText(pesos(5000));
  await page.getByLabel('Desde', { exact: true }).fill('2026-12-07');
  await expect(page.getByRole('alert')).toContainText('Revisá las fechas');
  await expect(page.getByLabel('Totales del período')).toHaveCount(0);
  await page.getByRole('button', { name: 'Todo el historial', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('ganancias.png'), fullPage: true });
  expect(api.errors).toEqual([]);
});

test('registra una venta, la recupera tras recargar, edita y elimina actualizando las ganancias', async ({ page }) => {
  const api = await setup(page);
  await openProfits(page);
  await expect(page.getByRole('form', { name: 'Registrar pedido vendido', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Nuevo pedido', exact: true }).click();
  await quote(page);
  await page.getByRole('button', { name: 'Agregar como pedido vendido', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByLabel('Pedido o cliente', { exact: true }).fill('Caja de Ana');
  await expect(form.getByLabel('Fecha de venta', { exact: true })).toHaveValue('2026-12-05');
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('');
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Completá');
  await expect(form.locator('input')).toHaveCount(3);
  await expect(form.getByLabel('Costos calculados de la venta')).toContainText(pesos(120));
  await expect(form.getByLabel('Costos calculados de la venta')).toContainText(pesos(600));
  await form.getByLabel('Total cobrado (ARS)', { exact: true }).fill('5000,50');
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Caja de Ana', exact: true })).toContainText(pesos(4880.5));
  expect(api.read()[0]).toMatchObject({ expenses: 120, laborCost: 600 });
  await page.reload(); await openProfits(page);
  await page.getByRole('article', { name: 'Caja de Ana', exact: true }).locator('.profit-group-summary').click();
  await page.getByRole('button', { name: 'Editar pedido: Caja de Ana', exact: true }).click();
  await form.getByLabel('Total cobrado (ARS)', { exact: true }).fill('4500,50');
  await form.getByLabel('Fecha de venta', { exact: true }).fill('2026-11-30');
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  const article = page.getByRole('article', { name: 'Caja de Ana', exact: true });
  await expect(article).toContainText(pesos(3780.5));
  expect(api.read()[0]).toMatchObject({ expenses: 120, laborCost: 600 });
  await page.getByRole('button', { name: 'Eliminar pedido: Caja de Ana', exact: true }).click();
  await page.getByRole('button', { name: 'Conservar pedido', exact: true }).click();
  await expect(article).toBeVisible();
  await page.getByRole('button', { name: 'Eliminar pedido: Caja de Ana', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar pedido', exact: true }).click();
  await expect(article).toHaveCount(0);
  await expect(page.getByLabel('Totales del período')).toContainText('0 pedidos vendidos');
  expect(api.read()).toEqual([]);
  expect(api.errors).toEqual([]);
});

test('conserva el borrador ante errores, reintenta la lectura y protege los cambios al navegar', async ({ page }) => {
  const api = await setup(page);
  api.failRead();
  await openProfits(page);
  await expect(page.getByRole('alert')).toContainText('Reintentá');
  await expect(page.getByLabel('Totales del período')).toHaveCount(0);
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await page.getByRole('button', { name: 'Nuevo pedido', exact: true }).click();
  await quote(page);
  await page.getByRole('button', { name: 'Agregar como pedido vendido', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByLabel('Pedido o cliente', { exact: true }).fill('Conservar borrador');
  await form.getByLabel('Total cobrado (ARS)', { exact: true }).fill('1000');
  api.failWrite();
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Reintentá');
  await expect(form.getByLabel('Pedido o cliente', { exact: true })).toHaveValue('Conservar borrador');
  await page.getByRole('button', { name: 'Recetas', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir editando', exact: true }).click();
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Conservar borrador', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Recetas', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(api.errors).toEqual([]);
});

async function quote(page: Page, salePrice?: number, recipeName = 'Cookies', quantity = 6, presentation = 'Bolsa') {
  await page.getByRole('button', { name: 'Packaging', exact: true }).click();
  for (const [id, query] of [['quote-recipe', recipeName], ['quote-packaging', presentation]]) {
    const input = page.locator('#' + id);
    await input.fill(query);
    await expect(page.getByRole('option', { name: query, exact: true })).toBeVisible();
    await input.press('ArrowDown'); await input.press('Enter');
  }
  await page.getByLabel('3. Cantidad de cookies', { exact: true }).fill(String(quantity));
  await page.getByRole('button', { name: 'Calcular costo de la venta', exact: true }).click();
  if (salePrice !== undefined) {
    await page.getByLabel('Precio manual por toda la cotización (ARS)', { exact: true }).fill(String(salePrice));
    await page.getByRole('button', { name: 'Calcular ganancia', exact: true }).click();
  }
}

test('registra una venta sin packaging con catálogo vacío y conserva presentación y costos al editar', async ({ page }, testInfo) => {
  const api = await setup(page, [], { emptyPackaging: true, missingStickers: true });
  const presentation = 'Sin packaging / recipiente prestado';
  await quote(page, 2000, 'Cookies', 6, presentation);
  await expect(page.locator('#no-packaging-help')).toBeVisible();
  await expect(page.locator('.result-card .result-amount')).toHaveText(pesos(660));
  await expect(page.locator('.result-card .result-breakdown')).toContainText('0 envase(s)');
  await expect(page.locator('.result-card .result-breakdown')).toContainText('0 sticker(s)');
  await expect(page.getByText('El costo es parcial.', { exact: false })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('venta-sin-packaging.png'), fullPage: true });
  await page.getByRole('button', { name: 'Registrar venta al precio manual', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await expect(form.getByLabel('Composición del pedido')).toContainText(presentation);
  await form.getByLabel('Pedido o cliente', { exact: true }).fill('Venta a un amigo');
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0]).toMatchObject({ name: 'Venta a un amigo', revenue: 2000, expenses: 60, laborCost: 600 });
  expect(api.read()[0].items).toEqual([{ recipeName: 'Cookies', packagingName: presentation, quantity: 6, expenses: 60, laborCost: 600, evaluatedPrice: 2000 }]);
  api.rate(9999);
  await page.reload(); await openProfits(page);
  const article = page.getByRole('article', { name: 'Venta a un amigo', exact: true });
  await article.locator('.profit-group-summary').click();
  await expect(article.getByLabel('Composición del pedido')).toContainText(presentation);
  await expect(page.getByLabel('Totales del período')).toContainText(pesos(1940));
  await page.getByRole('button', { name: 'Editar pedido: Venta a un amigo', exact: true }).click();
  await form.getByLabel('Total cobrado (ARS)', { exact: true }).fill('2500');
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  expect(api.read()[0]).toMatchObject({ revenue: 2500, expenses: 60, laborCost: 600 });
  expect(api.read()[0].items?.[0].packagingName).toBe(presentation);
  expect(api.errors).toEqual([]);
});

test('al alternar packaging recalcula envases y sigue exigiendo costos de producción completos', async ({ page }) => {
  const api = await setup(page);
  await quote(page, undefined, 'Cookies', 6, 'Sin packaging / recipiente prestado');
  await expect(page.locator('.result-card .result-amount')).toHaveText(pesos(660));
  const packaging = page.locator('#quote-packaging');
  await packaging.fill('Bolsa'); await packaging.press('ArrowDown'); await packaging.press('Enter');
  await expect(page.locator('.result-card .result-amount')).toHaveCount(0);
  await expect(page.locator('#no-packaging-help')).toHaveCount(0);
  await page.getByRole('button', { name: 'Calcular costo de la venta', exact: true }).click();
  await expect(page.locator('.result-card .result-amount')).toHaveText(pesos(720));
  await packaging.fill('tupper');
  await expect(page.getByRole('option')).toHaveCount(1);
  await packaging.press('ArrowDown'); await packaging.press('Enter');
  await page.getByRole('button', { name: 'Calcular costo de la venta', exact: true }).click();
  await expect(page.locator('.result-card .result-amount')).toHaveText(pesos(660));
  api.rate(null);
  await page.getByRole('button', { name: 'Calcular costo de la venta', exact: true }).click();
  await expect(page.locator('.result-card .pending-cost')).toContainText('valor de la hora');
  await expect(page.getByRole('button', { name: 'Agregar como pedido vendido', exact: true })).toBeDisabled();
  expect(api.errors).toEqual([]);
});

test('lleva una cotización completa al registro vendido y conserva los costos ante cambios de tarifa', async ({ page }) => {
  const api = await setup(page);
  await quote(page, 2000);
  await page.getByRole('button', { name: 'Registrar venta al precio manual', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await expect(form.getByLabel('Costos calculados de la venta')).toContainText(pesos(120));
  await expect(form.getByLabel('Costos calculados de la venta')).toContainText(pesos(600));
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('2000');
  await expect(form.locator('input')).toHaveCount(3);
  // El traspaso ya trae información que debe protegerse aunque no se haya editado.
  await page.getByRole('button', { name: 'Insumos', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir editando', exact: true }).click();
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect(page.getByLabel('Totales del período')).toContainText(pesos(1880));
  await expect(page.getByLabel('Totales del período')).toContainText(pesos(1280));
  api.rate(9999);
  await page.reload(); await openProfits(page);
  await expect(page.getByLabel('Totales del período')).toContainText(pesos(1280));
  expect(api.read()).toHaveLength(1);
  expect(api.errors).toEqual([]);
});

test('una cotización parcial no permite registrarse como venta con costos completos', async ({ page }) => {
  const api = await setup(page);
  api.rate(null);
  await quote(page, 2000);
  await expect(page.getByRole('button', { name: 'Agregar como pedido vendido', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Registrar venta al precio manual', exact: true })).toBeDisabled();
  expect(api.read()).toEqual([]);
  expect(api.errors).toEqual([]);
});

test('registra el precio sugerido con trabajo cero sin pedir costos manuales', async ({ page }, testInfo) => {
  const api = await setup(page);
  api.rate(0);
  await quote(page);
  await page.getByLabel('Porcentaje (%)', { exact: true }).fill('50');
  await page.getByRole('button', { name: 'Sugerir precio', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar venta al precio sugerido', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('180');
  await expect(form.locator('input')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('pedido-desde-calculo.png'), fullPage: true });
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0]).toMatchObject({ revenue: 180, expenses: 120, laborCost: 0 });
  expect(api.errors).toEqual([]);
});

test('reúne triple choco, chips y pistacho en un único pedido y conserva cliente, fecha y cobro', async ({ page }, testInfo) => {
  const api = await setup(page);
  await quote(page, undefined, 'Triple choco', 5);
  await page.getByRole('button', { name: 'Agregar como pedido vendido', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByLabel('Pedido o cliente', { exact: true }).fill('Pedido mixto de Ana');
  await form.getByLabel('Fecha de venta', { exact: true }).fill('2026-12-03');
  await form.getByLabel('Total cobrado (ARS)', { exact: true }).fill('12000,50');
  for (const [recipeName, quantity] of [['Chips', 8], ['Pistacho', 3]] as const) {
    await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
    await expect(page.getByLabel('Pedido en preparación')).toContainText('Pedido mixto de Ana');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await quote(page, undefined, recipeName, quantity);
    await page.getByRole('button', { name: 'Agregar al pedido en preparación', exact: true }).click();
    await expect(form.getByLabel('Pedido o cliente', { exact: true })).toHaveValue('Pedido mixto de Ana');
    await expect(form.getByLabel('Fecha de venta', { exact: true })).toHaveValue('2026-12-03');
    await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('12000,50');
  }
  await expect(form.getByLabel('Composición del pedido').locator('li')).toHaveCount(3);
  await expect(form.getByLabel('Costos calculados de la venta')).toContainText(pesos(2060));
  await expect(form.getByLabel('Costos calculados de la venta')).toContainText(pesos(460));
  expect(api.read()).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('pedido-mixto.png'), fullPage: true });
  api.failWrite();
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Reintentá');
  await expect(form.getByLabel('Composición del pedido').locator('li')).toHaveCount(3);
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0]).toMatchObject({ name: 'Pedido mixto de Ana', soldOn: '2026-12-03', revenue: 12000.5, expenses: 460, laborCost: 1600 });
  expect(api.read()[0].items?.map(({ quantity }) => quantity)).toEqual([5, 8, 3]);
  api.rate(9999);
  await page.reload(); await openProfits(page);
  await expect(page.getByLabel('Totales del período')).toContainText('1 pedido vendido');
  await expect(page.getByLabel('Totales del período')).toContainText(pesos(11540.5));
  const article = page.getByRole('article', { name: 'Pedido mixto de Ana', exact: true });
  await article.locator('.profit-group-summary').click();
  await expect(article.getByLabel('Composición del pedido').locator('li')).toHaveCount(3);
  await expect(article).toContainText('8 cookies · Chips');
  await expect(article).toContainText(pesos(9940.5));
  expect(api.errors).toEqual([]);
});

test('vuelve al pedido sin perderlo, descarta cálculos no agregados y quita una línea antes de guardar', async ({ page }) => {
  const api = await setup(page);
  await quote(page, 1000, 'Triple choco', 5);
  await page.getByRole('button', { name: 'Registrar venta al precio manual', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await page.getByRole('button', { name: 'Volver al pedido', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('1000');
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, 2000, 'Chips', 8);
  await page.getByRole('button', { name: 'Volver al pedido', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir editando', exact: true }).click();
  await expect(page.getByLabel('Pedido en preparación')).toBeVisible();
  await page.getByRole('button', { name: 'Volver al pedido', exact: true }).click();
  await page.getByRole('button', { name: 'Descartar cambios', exact: true }).click();
  await expect(form.getByLabel('Composición del pedido').locator('li')).toHaveCount(1);
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('1000');
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, 2000, 'Chips', 8);
  await page.getByRole('button', { name: 'Agregar al pedido al precio manual', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('3000');
  await expect(form.getByLabel('Composición del pedido').locator('li')).toHaveCount(2);
  await form.getByRole('button', { name: 'Quitar cálculo 2: Chips', exact: true }).click();
  await expect(form.getByLabel('Composición del pedido').locator('li')).toHaveCount(1);
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('1000');
  await expect(form.getByRole('button', { name: 'Quitar cálculo 1: Triple choco', exact: true })).toBeDisabled();
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0].items).toHaveLength(1);
  expect(api.read()[0]).toMatchObject({ revenue: 1000, expenses: 100, laborCost: 500 });
  expect(api.errors).toEqual([]);
});

test('marca un ítem como regalo sin cobrar su precio y conserva el regalo y sus costos en el historial', async ({ page }, testInfo) => {
  const api = await setup(page);
  await quote(page, 2000);
  await page.getByRole('button', { name: 'Registrar venta al precio manual', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByLabel('Pedido o cliente', { exact: true }).fill('Ana con regalo');
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, 500, 'Pistacho', 1);
  await page.getByRole('button', { name: 'Agregar al pedido al precio manual', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('2500');
  const giftButton = form.getByRole('button', { name: 'Regalo para el cálculo 2: Pistacho', exact: true });
  await giftButton.click();
  await expect(giftButton).toHaveAttribute('aria-pressed', 'true');
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('2000');
  await expect(form.getByLabel('Composición del pedido').locator('li').last()).toContainText('Regalo · Sin cargo');
  await expect(form.getByLabel('Costos calculados de la venta')).toContainText(pesos(860));
  await giftButton.click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('2500');
  await giftButton.click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('pedido-con-regalo.png'), fullPage: true });
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0]).toMatchObject({ revenue: 2000, expenses: 160, laborCost: 700 });
  expect(api.read()[0].items?.[1].isGift).toBe(true);
  await page.reload(); await openProfits(page);
  const article = page.getByRole('article', { name: 'Ana con regalo', exact: true });
  await article.locator('.profit-group-summary').click();
  await expect(article).toContainText('Regalo · Sin cargo');
  await expect(article).toContainText(pesos(1840));
  await expect(article).toContainText(pesos(1140));
  await page.getByRole('button', { name: 'Editar pedido: Ana con regalo', exact: true }).click();
  await expect(form.getByLabel('Composición del pedido')).toContainText('Regalo · Sin cargo');
  await form.getByLabel('Pedido o cliente', { exact: true }).fill('Ana con regalo editado');
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect.poll(() => api.read()[0].name).toBe('Ana con regalo editado');
  expect(api.read()[0].items?.[1].isGift).toBe(true);
  expect(api.errors).toEqual([]);
});

test('permite regalar todo el pedido con cobro cero y conservarlo al agregar productos de venta', async ({ page }) => {
  const api = await setup(page);
  await quote(page);
  await page.getByRole('button', { name: 'Agregar como pedido vendido', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByRole('button', { name: 'Regalo para el cálculo 1: Cookies', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('0');
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveAttribute('readonly', '');
  await expect(form).toContainText('Todo el pedido es un regalo');
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, 1000, 'Chips', 2);
  await page.getByRole('button', { name: 'Agregar al pedido al precio manual', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('1000');
  await form.getByRole('button', { name: 'Regalo para el cálculo 2: Chips', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('0');
  api.failWrite();
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Reintentá');
  await expect(form.locator('.order-gift-badge')).toHaveCount(2);
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0]).toMatchObject({ revenue: 0, expenses: 180, laborCost: 800 });
  expect(api.read()[0].items?.every((item) => item.isGift)).toBe(true);
  expect(api.errors).toEqual([]);
});

test('aclara que un cobro manual de un pedido mixto con regalos debe revisarse', async ({ page }) => {
  const api = await setup(page);
  await quote(page, 2000);
  await page.getByRole('button', { name: 'Registrar venta al precio manual', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, undefined, 'Pistacho', 1);
  await page.getByRole('button', { name: 'Agregar al pedido en preparación', exact: true }).click();
  await form.getByLabel('Total cobrado (ARS)', { exact: true }).fill('1800,50');
  await form.getByRole('button', { name: 'Regalo para el cálculo 2: Pistacho', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('1800,50');
  await expect(form).toContainText('Si ingresaste un total manual, revisá que corresponda únicamente a los productos que cobrás.');
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0].revenue).toBe(1800.5);
  expect(api.read()[0].items?.[1].isGift).toBe(true);
  expect(api.errors).toEqual([]);
});

test('los pedidos empiezan compactos y se expanden de forma independiente con clic o teclado', async ({ page }, testInfo) => {
  const api = await setup(page, seed);
  await openProfits(page);
  const cards = page.locator('.profit-group');
  await expect(cards).toHaveCount(3);
  await expect(page.locator('.profit-group-details[open]')).toHaveCount(0);
  await expect(cards.first().locator('.profit-group-summary')).toContainText('Pedido Cami');
  await expect(cards.first().locator('.profit-group-summary')).toContainText(pesos(-500));
  await expect(cards.first().locator('.result-breakdown')).toBeHidden();
  for (const card of await cards.all()) expect((await card.boundingBox())?.height).toBeLessThan(180);
  await page.screenshot({ path: testInfo.outputPath('pedidos-colapsados.png'), fullPage: true });
  const firstSummary = cards.first().locator('.profit-group-summary');
  await firstSummary.focus(); await firstSummary.press('Enter');
  await expect(cards.first().locator('.result-breakdown')).toBeVisible();
  await expect(cards.first().getByRole('button', { name: 'Editar pedido: Pedido Cami', exact: true })).toBeVisible();
  await cards.nth(1).locator('.profit-group-summary').click();
  await expect(page.locator('.profit-group-details[open]')).toHaveCount(2);
  await firstSummary.focus(); await firstSummary.press('Space');
  await expect(cards.first().locator('.result-breakdown')).toBeHidden();
  await expect(cards.nth(1).locator('.result-breakdown')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(api.errors).toEqual([]);
});

const includedPresentation = 'Incluido en otro packaging del pedido';

test('tres de pistacho y dos de chips comparten una sola caja y sus stickers', async ({ page }, testInfo) => {
  const api = await setup(page);
  await quote(page, 1500, 'Pistacho', 3, 'Caja de 5');
  await page.getByRole('button', { name: 'Registrar venta al precio manual', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByLabel('Pedido o cliente', { exact: true }).fill('Ana · caja mixta');
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, 500, 'Chips', 2, includedPresentation);
  await expect(page.getByRole('combobox', { name: 'Packaging del pedido', exact: true })).toHaveValue('0');
  await expect(page.locator('.result-card')).toContainText(pesos(240));
  await expect(page.locator('.result-card')).toContainText('El envase y los stickers ya están contabilizados en ese ítem.');
  await expect(page.locator('.result-card')).toContainText('0 envase(s)');
  await expect(page.locator('.result-card')).toContainText('0 sticker(s)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('calculo-packaging-incluido.png'), fullPage: true });
  await page.getByRole('button', { name: 'Agregar al pedido al precio manual', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('2000');
  await expect(form.getByLabel('Composición del pedido')).toContainText('Incluido en Caja de 5 de Pistacho (sin envase adicional)');
  await expect(form.getByLabel('Composición del pedido')).toContainText('5 / 5 cookies');
  await expect(form.getByLabel('Costos calculados de la venta')).toContainText(pesos(735));
  await expect(form.getByRole('button', { name: 'Quitar cálculo 1: Pistacho', exact: true })).toBeDisabled();
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0]).toMatchObject({ revenue: 2000, expenses: 235, laborCost: 500 });
  expect(api.read()[0].items?.[0]).toMatchObject({ packagingCapacity: 5, expenses: 195 });
  expect(api.read()[0].items?.[1]).toMatchObject({ packagingIncludedIn: 0, expenses: 40 });
  await page.reload(); await openProfits(page);
  const article = page.getByRole('article', { name: 'Ana · caja mixta', exact: true });
  await article.locator('.profit-group-summary').click();
  await expect(article).toContainText('Incluido en Caja de 5 de Pistacho');
  await expect(article).toContainText('5 / 5 cookies');
  await expect(article).toContainText(pesos(1265));
  expect(api.errors).toEqual([]);
});

test('no permite exceder la capacidad total y admite elegir un envase propio como alternativa', async ({ page }) => {
  const api = await setup(page);
  await quote(page, undefined, 'Pistacho', 3, 'Caja de 5');
  await page.getByRole('button', { name: 'Agregar como pedido vendido', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, undefined, 'Chips', 3, includedPresentation);
  await expect(page.getByRole('alert')).toContainText('tiene 2 lugar(es) libre(s)');
  await expect(page.getByRole('button', { name: 'Agregar al pedido en preparación', exact: true })).toHaveCount(0);
  await page.getByLabel('3. Cantidad de cookies', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Calcular costo de la venta', exact: true }).click();
  await page.getByRole('button', { name: 'Agregar al pedido en preparación', exact: true }).click();
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, undefined, 'Cookies', 1, includedPresentation);
  await expect(page.getByRole('alert')).toContainText('tiene 0 lugar(es) libre(s)');
  const picker = page.locator('#quote-packaging');
  await picker.fill('Bolsa');
  await expect(page.getByRole('option', { name: 'Bolsa', exact: true })).toBeVisible();
  await picker.press('ArrowDown'); await picker.press('Enter');
  await expect(picker).toHaveValue('Bolsa');
  await page.getByRole('button', { name: 'Calcular costo de la venta', exact: true }).click();
  await page.getByRole('button', { name: 'Agregar al pedido en preparación', exact: true }).click();
  await expect(form.getByLabel('Composición del pedido').locator('li')).toHaveCount(3);
  expect(api.read()).toEqual([]);
  expect(api.errors).toEqual([]);
});

test('al quitar otro ítem se mantiene la caja compartida y los regalos no liberan capacidad', async ({ page }) => {
  const api = await setup(page);
  await quote(page, undefined, 'Cookies', 1);
  await page.getByRole('button', { name: 'Agregar como pedido vendido', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, undefined, 'Pistacho', 3, 'Caja de 5');
  await page.getByRole('button', { name: 'Agregar al pedido en preparación', exact: true }).click();
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await quote(page, undefined, 'Chips', 2, includedPresentation);
  await expect(page.getByRole('combobox', { name: 'Packaging del pedido', exact: true })).toHaveValue('1');
  await page.getByRole('button', { name: 'Agregar al pedido en preparación', exact: true }).click();
  await form.getByRole('button', { name: 'Quitar cálculo 1: Cookies', exact: true }).click();
  await form.getByRole('button', { name: 'Regalo para el cálculo 2: Chips', exact: true }).click();
  await expect(form.getByLabel('Composición del pedido')).toContainText('5 / 5 cookies');
  await expect(form.getByRole('button', { name: 'Quitar cálculo 1: Pistacho', exact: true })).toBeDisabled();
  await form.getByLabel('Total cobrado (ARS)', { exact: true }).fill('1500');
  await form.getByRole('button', { name: 'Guardar pedido vendido', exact: true }).click();
  await expect.poll(() => api.read()).toHaveLength(1);
  expect(api.read()[0].items?.[0]).toMatchObject({ recipeName: 'Pistacho', packagingCapacity: 5 });
  expect(api.read()[0].items?.[1]).toMatchObject({ recipeName: 'Chips', packagingIncludedIn: 0, isGift: true });
  expect(api.read()[0]).toMatchObject({ expenses: 235, laborCost: 500 });
  expect(api.errors).toEqual([]);
});

const editableOrder: SoldOrder = {
  id: 'saved-ana', name: 'Ana registrada', soldOn: '2026-11-30', revenue: 2000, expenses: 280, laborCost: 210,
  items: [
    { recipeName: 'Pistacho', packagingName: 'Caja de 8', quantity: 3, expenses: 250, laborCost: 150, packagingCapacity: 8, evaluatedPrice: 1500 },
    { recipeName: 'Cookies', packagingName: 'Bolsa', quantity: 2, expenses: 30, laborCost: 60, evaluatedPrice: 500 },
  ],
};

test('edita productos de una venta guardada sin duplicarla, conserva costos antiguos y recalcula regalos', async ({ page }, testInfo) => {
  const api = await setup(page, [editableOrder]);
  api.rate(9999);
  await openProfits(page);
  const article = page.getByRole('article', { name: 'Ana registrada', exact: true });
  await article.locator('.profit-group-summary').click();
  await article.getByRole('button', { name: 'Editar pedido: Ana registrada', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await expect(form.getByRole('heading', { name: 'Editar pedido vendido', exact: true })).toBeVisible();
  await expect(form.getByRole('button', { name: 'Quitar cálculo 2: Cookies', exact: true })).toBeEnabled();
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await expect(page.getByLabel('Pedido en preparación')).toContainText('Estás editando un pedido guardado');
  await quote(page, 3000, 'Chips', 2, includedPresentation);
  await page.getByRole('button', { name: 'Agregar al pedido al precio manual', exact: true }).click();
  await expect(form.getByRole('heading', { name: 'Editar pedido vendido', exact: true })).toBeVisible();
  await expect(form.getByLabel('Pedido o cliente', { exact: true })).toHaveValue('Ana registrada');
  await expect(form.getByLabel('Fecha de venta', { exact: true })).toHaveValue('2026-11-30');
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('5000');
  await form.getByRole('button', { name: 'Quitar cálculo 2: Cookies', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('4500');
  await expect(form.getByRole('button', { name: 'Quitar cálculo 1: Pistacho', exact: true })).toBeDisabled();
  await form.getByRole('button', { name: 'Regalo para el cálculo 2: Chips', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('1500');
  expect(api.read()).toEqual([editableOrder]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('editar-productos-pedido.png'), fullPage: true });
  api.failWrite();
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Reintentá');
  await expect(form.getByLabel('Composición del pedido').locator('li')).toHaveCount(2);
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect.poll(() => api.read()[0].items?.[1].isGift).toBe(true);
  expect(api.read()).toHaveLength(1);
  expect(api.read()[0]).toMatchObject({ id: editableOrder.id, name: editableOrder.name, soldOn: editableOrder.soldOn, revenue: 1500, expenses: 290, laborCost: 1816.5 });
  expect(api.read()[0].items?.[0]).toEqual(editableOrder.items?.[0]);
  expect(api.read()[0].items?.[1]).toMatchObject({ recipeName: 'Chips', packagingIncludedIn: 0, evaluatedPrice: 3000, laborCost: 1666.5 });
  expect(api.writes().every((write) => write.method === 'PUT' && write.path === '/api/orders/saved-ana')).toBe(true);
  await page.reload(); await openProfits(page);
  await article.locator('.profit-group-summary').click();
  await expect(article).toContainText(pesos(-606.5));
  await article.getByRole('button', { name: 'Editar pedido: Ana registrada', exact: true }).click();
  await form.getByRole('button', { name: 'Regalo para el cálculo 2: Chips', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('4500');
  await form.getByRole('button', { name: 'Quitar cálculo 2: Chips', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('1500');
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect.poll(() => api.read()[0].items?.length).toBe(1);
  expect(api.read()[0]).toMatchObject({ id: editableOrder.id, expenses: 250, laborCost: 150 });
  expect(api.read()).toHaveLength(1);
  expect(api.errors).toEqual([]);
});

test('protege los cambios de contenido y volver de la calculadora mantiene la edición del mismo pedido', async ({ page }) => {
  const api = await setup(page, [editableOrder]);
  await openProfits(page);
  const article = page.getByRole('article', { name: 'Ana registrada', exact: true });
  await article.locator('.profit-group-summary').click();
  await article.getByRole('button', { name: 'Editar pedido: Ana registrada', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByRole('button', { name: 'Regalo para el cálculo 2: Cookies', exact: true }).click();
  await form.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir editando', exact: true }).click();
  await expect(form.getByRole('button', { name: 'Regalo para el cálculo 2: Cookies', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await form.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('button', { name: 'Descartar cambios', exact: true }).click();
  expect(api.read()).toEqual([editableOrder]);
  expect(api.writes()).toEqual([]);
  await article.getByRole('button', { name: 'Editar pedido: Ana registrada', exact: true }).click();
  await expect(form.getByRole('button', { name: 'Regalo para el cálculo 2: Cookies', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await form.getByRole('button', { name: 'Agregar otro sabor', exact: true }).click();
  await page.getByRole('button', { name: 'Volver al pedido', exact: true }).click();
  await expect(form.getByRole('heading', { name: 'Editar pedido vendido', exact: true })).toBeVisible();
  await expect(form.getByRole('button', { name: 'Guardar pedido vendido', exact: true })).toHaveCount(0);
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect.poll(() => api.writes().length).toBe(1);
  expect(api.writes()[0]).toEqual({ method: 'PUT', path: '/api/orders/saved-ana' });
  expect(api.read()).toHaveLength(1);
  expect(api.errors).toEqual([]);
});

test('permite corregir regalos antiguos sin inventar precios individuales y explica la revisión del cobro', async ({ page }) => {
  const oldOrder: SoldOrder = { ...editableOrder, revenue: 3500, items: editableOrder.items?.map(({ evaluatedPrice: _price, ...item }) => item) };
  const api = await setup(page, [oldOrder]);
  await openProfits(page);
  const article = page.getByRole('article', { name: 'Ana registrada', exact: true });
  await article.locator('.profit-group-summary').click();
  await article.getByRole('button', { name: 'Editar pedido: Ana registrada', exact: true }).click();
  const form = page.getByRole('form', { name: 'Registrar pedido vendido', exact: true });
  await form.getByRole('button', { name: 'Regalo para el cálculo 2: Cookies', exact: true }).click();
  await expect(form.getByLabel('Total cobrado (ARS)', { exact: true })).toHaveValue('3500');
  await expect(form).toContainText('Revisá el importe final después de agregar, quitar o regalar productos.');
  await form.getByLabel('Total cobrado (ARS)', { exact: true }).fill('2000');
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect.poll(() => api.read()[0].items?.[1].isGift).toBe(true);
  expect(api.read()[0].items?.[0].evaluatedPrice).toBeUndefined();
  expect(api.read()[0].revenue).toBe(2000);
  expect(api.read()[0].id).toBe(editableOrder.id);
  expect(api.errors).toEqual([]);
});
