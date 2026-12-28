import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createHttpTestApp } from './helpers/create-test-app.js';
import { createMemoryModel } from './helpers/memory-model.js';
import type { Packaging, PackagingInput, Recipe, RecipeInput, SupplyInput } from '@dessert-cost/shared';
import type { CostSettings } from '../src/settings/cost-settings.entity.js';
import type { StickerSettings } from '../src/stickers/sticker-settings.entity.js';

const id = '507f1f77bcf86cd799439011';
const recipeId = '507f1f77bcf86cd799439012';
const input = { name: 'Harina', purchaseQuantity: 2.5, purchaseUnit: 'kg', purchasePrice: 6000 };

test('las favoritas se guardan independientemente y editar una receta conserva su preferencia', async (context) => {
  const supplyModel = createMemoryModel<SupplyInput>(id);
  const recipeModel = createMemoryModel<RecipeInput & Pick<Recipe, 'isFavorite'>>(recipeId);
  await supplyModel.create(input as SupplyInput);
  const recipe: RecipeInput = { name: 'Cookies', color: '#398154', yieldQuantity: 12, yieldUnit: 'unit', workingHours: null, gasOvenMinutes: null, electricMixerMinutes: null, ingredients: [{ supplyId: id, quantity: 100, unit: 'g' }] };
  await recipeModel.create(recipe);
  const app = await createHttpTestApp({ Supply: supplyModel, Recipe: recipeModel, Packaging: createMemoryModel<PackagingInput>(id), CostSettings: createMemoryModel<CostSettings>(id), StickerSettings: createMemoryModel<StickerSettings>(id) });
  context.after(() => app.close());
  const address = (app.getHttpServer() as Server).address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api/recipes`;
  const headers = { 'Content-Type': 'application/json' };
  for (const isFavorite of [undefined, null, 1, 'true', 'false']) {
    assert.equal((await fetch(`${url}/${recipeId}/favorite`, { method: 'PATCH', headers, body: JSON.stringify({ isFavorite }) })).status, 400);
  }
  assert.equal((await fetch(`${url}/invalid/favorite`, { method: 'PATCH', headers, body: JSON.stringify({ isFavorite: true }) })).status, 400);
  assert.equal((await fetch(`${url}/507f1f77bcf86cd799439099/favorite`, { method: 'PATCH', headers, body: JSON.stringify({ isFavorite: true }) })).status, 404);
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(`${url}/${recipeId}/favorite`, { method: 'PATCH', headers, body: JSON.stringify({ isFavorite: true, name: 'No reemplazar', ingredients: [] }) });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { recipe: { ...recipe, id: recipeId, isFavorite: true } });
  }
  const update = await fetch(`${url}/${recipeId}`, { method: 'PUT', headers, body: JSON.stringify({ ...recipe, name: 'Cookies editadas' }) });
  assert.equal(update.status, 200);
  assert.deepEqual(await (await fetch(url)).json(), { recipes: [{ ...recipe, name: 'Cookies editadas', id: recipeId, isFavorite: true }] });
  const removed = await fetch(`${url}/${recipeId}/favorite`, { method: 'PATCH', headers, body: JSON.stringify({ isFavorite: false }) });
  assert.equal(removed.status, 200);
  assert.equal(((await removed.json()) as { recipe: Recipe }).recipe.isFavorite, undefined);
  assert.equal(recipeModel.documents[0].isFavorite, false);
});

test('Nest conserva el contrato HTTP, valida DTOs y aplica las reglas de sus servicios', async (context) => {
  const supplyModel = createMemoryModel<SupplyInput>(id);
  const recipeModel = createMemoryModel<RecipeInput>(recipeId);
  const packagingModel = createMemoryModel<PackagingInput>(recipeId);
  const settingsModel = createMemoryModel<CostSettings>(id);
  const stickerModel = createMemoryModel<StickerSettings>(id);
  const app = await createHttpTestApp({ Supply: supplyModel, Recipe: recipeModel, Packaging: packagingModel, CostSettings: settingsModel, StickerSettings: stickerModel });
  context.after(() => app.close());
  const server = app.getHttpServer() as Server;
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api/supplies`;
  const headers = { 'Content-Type': 'application/json' };
  assert.equal((await fetch(`http://127.0.0.1:${address.port}/api/missing`)).status, 404);
  assert.equal((await fetch(url, { method: 'POST', headers, body: JSON.stringify({ ...input, name: 'x'.repeat(17000) }) })).status, 413);
  assert.equal((await fetch(url, { method: 'POST', headers, body: JSON.stringify({ ...input, purchaseQuantity: 0 }) })).status, 400);
  assert.equal((await fetch(url, { method: 'POST', headers, body: '{' })).status, 400);
  assert.equal((await fetch(url, { method: 'POST', body: 'text' })).status, 415);
  const created = await fetch(url, { method: 'POST', headers, body: JSON.stringify(input) });
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), { supply: { ...input, id } });
  assert.deepEqual(await (await fetch(url)).json(), { supplies: [{ ...input, id }] });
  const partialUpdate = await fetch(`${url}/${id}`, { method: 'PUT', headers, body: JSON.stringify({ purchasePrice: 8000 }) });
  assert.equal(partialUpdate.status, 400);
  assert.match(((await partialUpdate.json()) as { message: string }).message, /nombre|cantidad|unidad/i);
  const recipeInput = { name: 'Cookies', color: '#be426c', yieldQuantity: 12, yieldUnit: 'unit', workingHours: 3, gasOvenMinutes: 90, electricMixerMinutes: 5, ingredients: [{ supplyId: id, quantity: 375, unit: 'g' }] };
  const recipesUrl = `http://127.0.0.1:${address.port}/api/recipes`;
  const recipeCreated = await fetch(recipesUrl, { method: 'POST', headers, body: JSON.stringify(recipeInput) });
  assert.equal(recipeCreated.status, 201);
  assert.deepEqual(await recipeCreated.json(), { recipe: { ...recipeInput, id: recipeId } });
  assert.deepEqual(await (await fetch(recipesUrl)).json(), { recipes: [{ ...recipeInput, id: recipeId }] });
  for (const color of ['red', '#fff', '#gggggg', 123, {}, 'url(example)']) {
    assert.equal((await fetch(recipesUrl, { method: 'POST', headers, body: JSON.stringify({ ...recipeInput, color }) })).status, 400);
    assert.equal((await fetch(`${recipesUrl}/${recipeId}`, { method: 'PUT', headers, body: JSON.stringify({ ...recipeInput, color }) })).status, 400);
  }
  const recolored = await fetch(`${recipesUrl}/${recipeId}`, { method: 'PUT', headers, body: JSON.stringify({ ...recipeInput, color: '#398154' }) });
  assert.equal(recolored.status, 200);
  assert.deepEqual(await (await fetch(recipesUrl)).json(), { recipes: [{ ...recipeInput, color: '#398154', id: recipeId }] });
  const cleared = await fetch(`${recipesUrl}/${recipeId}`, { method: 'PUT', headers, body: JSON.stringify({ ...recipeInput, color: null }) });
  assert.equal(cleared.status, 200);
  assert.equal(((await cleared.json()) as { recipe: RecipeInput }).recipe.color, undefined);
  assert.equal((await fetch(recipesUrl, { method: 'POST', headers, body: JSON.stringify({ ...recipeInput, ingredients: [{ ...recipeInput.ingredients[0], supplyId: '507f1f77bcf86cd799439099' }] }) })).status, 400);
  const pendingRecipe = await fetch(`${recipesUrl}/${recipeId}`, { method: 'PUT', headers, body: JSON.stringify({ name: 'Cookies', yieldQuantity: 12, yieldUnit: 'unit', ingredients: [{ ...recipeInput.ingredients[0], ignored: 'extra' }] }) });
  assert.equal(pendingRecipe.status, 200);
  const normalized = (await pendingRecipe.json()) as { recipe: { workingHours: number | null; gasOvenMinutes: number | null; electricMixerMinutes: number | null; ingredients: object[] } };
  assert.equal(normalized.recipe.workingHours, null);
  assert.equal(normalized.recipe.gasOvenMinutes, null);
  assert.equal(normalized.recipe.electricMixerMinutes, null);
  assert.deepEqual(normalized.recipe.ingredients, recipeInput.ingredients);
  const referencedDelete = await fetch(`${url}/${id}`, { method: 'DELETE' });
  assert.equal(referencedDelete.status, 409);
  assert.match(((await referencedDelete.json()) as { message: string }).message, /Cookies/);
  assert.equal((await fetch(recipesUrl, { method: 'POST', headers, body: JSON.stringify({ ...recipeInput, ingredients: [{ ...recipeInput.ingredients[0], unit: 'ml' }] }) })).status, 400);
  const settingsUrl = `http://127.0.0.1:${address.port}/api/settings/costs`;
  assert.deepEqual(await (await fetch(settingsUrl)).json(), { settings: { hourlyRate: null, gasDailyAverage: null, electricityDailyAverage: null } });
  for (const hourlyRate of [-1, null, '', '0']) {
    assert.equal((await fetch(settingsUrl, { method: 'PUT', headers, body: JSON.stringify({ hourlyRate }) })).status, 400);
  }
  assert.deepEqual(await (await fetch(settingsUrl)).json(), { settings: { hourlyRate: null, gasDailyAverage: null, electricityDailyAverage: null } });
  assert.equal((await fetch(settingsUrl, { method: 'PUT', headers, body: JSON.stringify({ hourlyRate: 0 }) })).status, 200);
  assert.deepEqual(await (await fetch(settingsUrl)).json(), { settings: { hourlyRate: 0, gasDailyAverage: null, electricityDailyAverage: null } });
  assert.deepEqual(await (await fetch(settingsUrl, { method: 'PUT', headers, body: JSON.stringify({ hourlyRate: 5000 }) })).json(), { settings: { hourlyRate: 5000, gasDailyAverage: null, electricityDailyAverage: null } });
  assert.deepEqual(await (await fetch(`http://127.0.0.1:${address.port}/api/settings/energy`, { method: 'PUT', headers, body: JSON.stringify({ gasDailyAverage: 3000, electricityDailyAverage: 2850 }) })).json(), { settings: { hourlyRate: 5000, gasDailyAverage: 3000, electricityDailyAverage: 2850 } });
  const packagingUrl = `http://127.0.0.1:${address.port}/api/packaging`;
  const boxInput = { name: 'Caja', kind: 'box', purchaseQuantity: 4, purchasePrice: 4800, capacity: 12, capacityUnit: 'unit', stickersPerPackage: 1 };
  assert.equal((await fetch(packagingUrl, { method: 'POST', headers, body: JSON.stringify({ ...boxInput, capacity: 0 }) })).status, 400);
  assert.equal((await fetch(packagingUrl, { method: 'POST', headers, body: JSON.stringify({ ...boxInput, kind: 'individual', capacity: 2 }) })).status, 400);
  assert.equal((await fetch(packagingUrl, { method: 'POST', headers, body: JSON.stringify(boxInput) })).status, 201);
  assert.equal((await (await fetch(packagingUrl)).json() as { packaging: Packaging[] }).packaging.length, 1);
  assert.equal((await fetch(`${packagingUrl}/invalid`, { method: 'DELETE' })).status, 400);
  assert.equal((await fetch(`${packagingUrl}/${recipeId}`, { method: 'DELETE' })).status, 204);
  assert.deepEqual(await (await fetch(packagingUrl)).json(), { packaging: [] });
  assert.equal((await fetch(`${packagingUrl}/${recipeId}`, { method: 'DELETE' })).status, 404);
  const stickerUrl = `http://127.0.0.1:${address.port}/api/settings/stickers`;
  assert.equal((await fetch(stickerUrl, { method: 'PUT', headers, body: JSON.stringify({ name: 'Sticker', purchaseQuantity: 80, purchasePrice: 28000 }) })).status, 200);
  assert.deepEqual(await (await fetch(stickerUrl)).json(), { stickers: { name: 'Sticker', purchaseQuantity: 80, purchasePrice: 28000 } });
  assert.equal((await fetch(`${url}/invalid`, { method: 'PUT', headers, body: JSON.stringify(input) })).status, 400);
  assert.equal((await fetch(`${url}/${id}`, { method: 'PUT', headers, body: JSON.stringify(input) })).status, 200);
  assert.equal((await fetch(`${url}/507f1f77bcf86cd799439099`, { method: 'PUT', headers, body: JSON.stringify(input) })).status, 404);
  assert.equal((await fetch(`${recipesUrl}/invalid`, { method: 'DELETE' })).status, 400);
  assert.equal((await fetch(`${recipesUrl}/${recipeId}`, { method: 'DELETE' })).status, 204);
  assert.deepEqual(await (await fetch(recipesUrl)).json(), { recipes: [] });
  assert.equal((await fetch(`${recipesUrl}/${recipeId}`, { method: 'DELETE' })).status, 404);
  assert.equal((await fetch(`${url}/${id}`, { method: 'DELETE' })).status, 204);
  assert.deepEqual(await (await fetch(url)).json(), { supplies: [] });
  assert.equal((await fetch(`${url}/${id}`, { method: 'DELETE' })).status, 404);
  assert.equal((await fetch(`${url}/invalid`, { method: 'DELETE' })).status, 400);
  /** Simula la caída de MongoDB para verificar que no se filtren detalles internos. */
  supplyModel.find = function unavailable() { throw new Error('detalle interno privado'); };
  const unavailable = await fetch(url);
  assert.equal(unavailable.status, 503);
  assert.ok(!JSON.stringify(await unavailable.json()).includes('detalle interno privado'));
});
