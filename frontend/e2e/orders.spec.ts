import { expect, test, type Page } from '@playwright/test';
import type { SoldOrder, SoldOrderInput } from '@dessert-cost/shared';

test.use({ timezoneId: 'America/Argentina/Buenos_Aires' });
const pesos = (value: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(value);

async function setup(page: Page, seed: SoldOrder[] = []) {
  let orders = structuredClone(seed);
  let sequence = 0;
  let failWrite = false;
  let failRead = false;
  let hourlyRate: number | null = 1200;
  const errors: string[] = [];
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
      if (failWrite) { failWrite = false; return route.fulfill({ status: 503, json: { message: 'No se pudo guardar el pedido. Reintentá.' } }); }
      const id = path.split('/')[3];
      if (request.method() === 'DELETE') { orders = orders.filter((order) => order.id !== id); return route.fulfill({ status: 204 }); }
      const order = { ...request.postDataJSON() as SoldOrderInput, id: id ?? `new-${++sequence}` };
      orders = [...orders.filter((item) => item.id !== order.id), order];
      return route.fulfill({ json: { order } });
    }
    if (path === '/api/supplies') return route.fulfill({ json: { supplies: [{ id: 'flour', name: 'Harina', purchaseQuantity: 1, purchaseUnit: 'kg', purchasePrice: 1000 }] } });
    if (path === '/api/recipes') return route.fulfill({ json: { recipes: [{ id: 'cookies', name: 'Cookies', yieldQuantity: 12, yieldUnit: 'unit', workingHours: 1, gasOvenMinutes: 0, electricMixerMinutes: 0, ingredients: [{ supplyId: 'flour', quantity: 120, unit: 'g' }] }] } });
    if (path === '/api/packaging') return route.fulfill({ json: { packaging: [{ id: 'bag', name: 'Bolsa', kind: 'individual', purchaseQuantity: 100, purchasePrice: 1000, capacity: 1, capacityUnit: 'unit', stickersPerPackage: 0 }] } });
    if (path === '/api/settings/costs') return route.fulfill({ json: { settings: { hourlyRate, gasDailyAverage: 0, electricityDailyAverage: 0 } } });
    if (path === '/api/settings/stickers') return route.fulfill({ json: { stickers: { name: null, purchaseQuantity: null, purchasePrice: null } } });
    return route.fulfill({ status: 404, json: { message: 'Ruta no simulada.' } });
  });
  await page.goto('/');
  return { read: () => structuredClone(orders), failWrite: () => { failWrite = true; }, failRead: () => { failRead = true; }, rate: (value: number | null) => { hourlyRate = value; }, errors };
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
  await page.locator('.profit-group').last().locator('summary').click();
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

async function quote(page: Page, salePrice?: number) {
  await page.getByRole('button', { name: 'Packaging', exact: true }).click();
  for (const [id, query] of [['quote-recipe', 'Cookies'], ['quote-packaging', 'Bolsa']]) {
    const input = page.locator('#' + id);
    await input.fill(query);
    await expect(page.getByRole('option').first()).toBeVisible();
    await input.press('ArrowDown'); await input.press('Enter');
  }
  await page.getByLabel('3. Cantidad de cookies', { exact: true }).fill('6');
  await page.getByRole('button', { name: 'Calcular costo de la venta', exact: true }).click();
  if (salePrice !== undefined) {
    await page.getByLabel('Precio manual por toda la cotización (ARS)', { exact: true }).fill(String(salePrice));
    await page.getByRole('button', { name: 'Calcular ganancia', exact: true }).click();
  }
}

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
