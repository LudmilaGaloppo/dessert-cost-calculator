import { expect, test, type Page } from '@playwright/test';
import type { CalendarNote, CalendarNoteInput } from '@dessert-cost/shared';

test.use({ timezoneId: 'America/Argentina/Buenos_Aires' });

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const captured: string[] = [];
  pageErrors.set(page, captured);
  page.on('pageerror', (error) => captured.push(error.message));
});
test.afterEach(({ page }) => { expect(pageErrors.get(page)).toEqual([]); });

async function mockNotes(page: Page) {
  let notes: CalendarNote[] = [
    { id: 'paste', title: 'Pasta de pistacho', content: 'Preparar 400 g para las cookies del fin de semana.', date: '2026-11-30', color: 'sage', pinned: true },
    { id: 'shopping', title: 'Comprar manteca', content: 'Revisar también el stock de chocolate.', date: '2026-11-30', color: 'cream', pinned: false },
    { id: 'delivery', title: 'Entrega de cookies', content: 'Preparar una caja de 12 unidades.', date: '2026-12-01', color: 'blue', pinned: false },
    { id: 'idea', title: 'Idea para probar', content: 'Cookies de pistacho con chocolate blanco.', date: null, color: 'rose', pinned: false },
  ];
  let sequence = 0;
  let failNextWrite = false;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/notes' && request.method() === 'GET') return route.fulfill({ json: { notes } });
    if (path.startsWith('/api/notes')) {
      const id = path.split('/')[3];
      if (request.method() === 'DELETE') { notes = notes.filter((note) => note.id !== id); return route.fulfill({ status: 204 }); }
      if (failNextWrite) { failNextWrite = false; return route.fulfill({ status: 503, json: { message: 'No se pudo guardar la nota. Reintentá.' } }); }
      const note = { ...request.postDataJSON() as CalendarNoteInput, id: id ?? `new-${++sequence}` };
      notes = [...notes.filter((item) => item.id !== note.id), note];
      return route.fulfill({ json: { note } });
    }
    if (path === '/api/supplies') return route.fulfill({ json: { supplies: [] } });
    if (path === '/api/recipes') return route.fulfill({ json: { recipes: [] } });
    if (path === '/api/settings/costs') return route.fulfill({ json: { settings: { hourlyRate: null, gasDailyAverage: null, electricityDailyAverage: null } } });
    return route.fulfill({ status: 404, json: { message: 'Ruta no simulada.' } });
  });
  return { read: () => structuredClone(notes), failWrite: () => { failNextWrite = true; } };
}

async function openCalendar(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-30T15:00:00Z'));
  const api = await mockNotes(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Calendario', exact: true }).click();
  await expect(page.locator('[data-calendar-date="2026-11-30"]')).toBeEnabled();
  return api;
}

test('muestra notas por día, destaca hoy y permite recorrer el calendario con teclado', async ({ page }, testInfo) => {
  await openCalendar(page);
  const today = page.locator('[data-calendar-date="2026-11-30"]');
  await expect(today).toHaveAttribute('aria-current', 'date');
  await expect(today).toHaveAttribute('aria-pressed', 'true');
  await expect(today).toHaveAccessibleName(/2 notas/);
  await expect(page.locator('.calendar-day-notes article')).toHaveCount(2);
  await expect(page.locator('.calendar-day-notes article').first()).toContainText('Pasta de pistacho');
  await today.focus();
  await today.press('ArrowRight');
  await expect(page.locator('#calendar-month')).toHaveText('diciembre de 2026');
  await expect(page.locator('[data-calendar-date="2026-12-01"]')).toBeFocused();
  await expect(page.locator('.calendar-day-notes')).toContainText('Entrega de cookies');
  await page.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
  await expect(page.locator('#calendar-month')).toHaveText('enero de 2027');
  await page.getByRole('button', { name: 'Mes anterior', exact: true }).click();
  await expect(page.locator('#calendar-month')).toHaveText('diciembre de 2026');
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  await expect(page.locator('#calendar-month')).toHaveText('noviembre de 2026');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('calendario-final.png'), fullPage: true });
  await page.getByRole('button', { name: /Notas sin fecha/ }).click();
  await expect(page.locator('.calendar-day-notes article')).toHaveCount(1);
  await expect(page.locator('.calendar-day-notes')).toContainText('Idea para probar');
});

test('crea una nota, cambia su fecha y color, la recupera y confirma su eliminación', async ({ page }, testInfo) => {
  const api = await openCalendar(page);
  const form = page.getByRole('form', { name: 'Editar nota', exact: true });
  await form.getByRole('textbox', { name: 'Título (opcional)', exact: true }).fill('Hornear cookies');
  await form.getByRole('textbox', { name: 'Nota', exact: true }).fill('Preparar dos tandas para el pedido.');
  await form.getByRole('radio', { name: 'Rosa', exact: true }).check();
  await form.getByRole('checkbox', { name: 'Fijar al principio de la lista' }).check();
  await form.getByRole('button', { name: 'Guardar nota', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Hornear cookies', exact: true })).toHaveAttribute('data-color', 'rose');
  await expect(page.locator('[data-calendar-date="2026-11-30"]')).toHaveAccessibleName(/3 notas/);
  await expect.poll(() => api.read().find((note) => note.title === 'Hornear cookies')?.pinned).toBe(true);
  await form.getByLabel('Fecha (opcional)', { exact: true }).fill('2026-12-03');
  await form.getByRole('button', { name: 'Guardar nota', exact: true }).click();
  await expect(page.locator('[data-calendar-date="2026-12-03"]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.getByRole('button', { name: 'Calendario', exact: true }).click();
  await page.locator('[data-calendar-date="2026-12-03"]').click();
  const note = page.getByRole('article', { name: 'Hornear cookies', exact: true });
  await note.getByRole('button', { name: 'Editar nota: Hornear cookies', exact: true }).click();
  await expect(form.getByRole('textbox', { name: 'Nota', exact: true })).toHaveValue('Preparar dos tandas para el pedido.');
  await form.getByRole('textbox', { name: 'Nota', exact: true }).fill('Preparar tres tandas.');
  await form.getByRole('button', { name: 'Guardar nota', exact: true }).click();
  await expect(note).toContainText('Preparar tres tandas.');
  await page.screenshot({ path: testInfo.outputPath('nota-editada.png'), fullPage: true });
  await note.getByRole('button', { name: 'Eliminar nota: Hornear cookies', exact: true }).click();
  await page.getByRole('button', { name: 'Conservar nota', exact: true }).click();
  await expect(note).toBeVisible();
  await note.getByRole('button', { name: 'Eliminar nota: Hornear cookies', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar nota', exact: true }).click();
  await expect(note).toHaveCount(0);
  await expect(page.locator('.calendar-empty')).toBeVisible();
});

test('protege el borrador al cambiar de día, mes o sección', async ({ page }) => {
  const api = await openCalendar(page);
  const form = page.getByRole('form', { name: 'Editar nota', exact: true });
  await form.getByRole('textbox', { name: 'Nota', exact: true }).fill('Un borrador pendiente.');
  await page.locator('[data-calendar-date="2026-12-01"]').click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Seguir editando', exact: true }).click();
  await expect(form.getByRole('textbox', { name: 'Nota', exact: true })).toHaveValue('Un borrador pendiente.');
  await page.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir editando', exact: true }).click();
  await expect(page.locator('#calendar-month')).toHaveText('noviembre de 2026');
  await page.getByRole('button', { name: 'Recetas', exact: true }).click();
  await page.getByRole('button', { name: 'Descartar cambios', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'El costo de cada tanda.' })).toBeVisible();
  expect(api.read()).toHaveLength(4);
});

test('admite notas generales sin título, permite fijarlas y conserva el texto si falla el guardado', async ({ page }) => {
  const api = await openCalendar(page);
  const form = page.getByRole('form', { name: 'Editar nota', exact: true });
  await form.getByRole('textbox', { name: 'Nota', exact: true }).fill('Probar una nueva receta.');
  await form.getByLabel('Fecha (opcional)', { exact: true }).fill('');
  await form.getByRole('button', { name: 'Guardar nota', exact: true }).click();
  await expect(page.locator('#selected-day-heading')).toHaveText('Notas sin fecha');
  const note = page.getByRole('article', { name: 'Nota sin título', exact: true });
  await note.getByRole('button', { name: 'Fijar nota: Sin título', exact: true }).click();
  await expect(note).toContainText('Fijada');
  await note.getByRole('button', { name: 'Desfijar nota: Sin título', exact: true }).click();
  await expect(note).not.toContainText('Fijada');
  await page.getByRole('button', { name: 'Nueva nota', exact: true }).click();
  await form.getByRole('textbox', { name: 'Nota', exact: true }).fill('Conservar este texto si falla la API.');
  api.failWrite();
  await form.getByRole('button', { name: 'Guardar nota', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Reintentá');
  await expect(form.getByRole('textbox', { name: 'Nota', exact: true })).toHaveValue('Conservar este texto si falla la API.');
  await form.getByRole('button', { name: 'Guardar nota', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.calendar-day-notes')).toContainText('Conservar este texto si falla la API.');
});
