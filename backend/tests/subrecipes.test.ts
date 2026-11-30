import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { Recipe, RecipeInput, SupplyInput } from '@dessert-cost/shared';
import { createHttpTestApp } from './helpers/create-test-app.js';
import { createMemoryModel } from './helpers/memory-model.js';

test('la API persiste preparaciones, protege referencias y rechaza ciclos y cambios incompatibles', async (context) => {
  const supplyId = '507f1f77bcf86cd799439011';
  const app = await createHttpTestApp({
    Supply: createMemoryModel<SupplyInput>(supplyId), Recipe: createMemoryModel<RecipeInput>('507f1f77bcf86cd799439020'),
    Packaging: createMemoryModel('507f1f77bcf86cd799439030'), CostSettings: createMemoryModel('507f1f77bcf86cd799439040'), StickerSettings: createMemoryModel('507f1f77bcf86cd799439050'),
  });
  context.after(() => app.close());
  const address = (app.getHttpServer() as Server).address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}/api`;
  const headers = { 'Content-Type': 'application/json' };
  const write = (path: string, body: unknown, method = 'POST') => fetch(`${base}${path}`, { method, headers, body: JSON.stringify(body) });
  await write('/supplies', { name: 'Pistachos', purchaseQuantity: 1, purchaseUnit: 'kg', purchasePrice: 8000 });
  const pasteInput: RecipeInput = { name: 'Pasta', yieldQuantity: 400, yieldUnit: 'g', workingHours: 1, gasOvenMinutes: 0, electricMixerMinutes: 5, ingredients: [{ supplyId, quantity: 400, unit: 'g' }] };
  const created = await write('/recipes', pasteInput);
  assert.equal(created.status, 201);
  const { recipe: paste } = await created.json() as { recipe: Recipe };
  const cookiesInput: RecipeInput = { ...pasteInput, name: 'Cookies', yieldQuantity: 12, yieldUnit: 'unit', ingredients: [], subrecipes: [{ recipeId: paste.id, quantity: 100, unit: 'g' }] };
  const cookiesCreated = await write('/recipes', cookiesInput);
  assert.equal(cookiesCreated.status, 201);
  const { recipe: cookies } = await cookiesCreated.json() as { recipe: Recipe };
  assert.deepEqual(cookies.subrecipes, cookiesInput.subrecipes);
  assert.deepEqual(cookies.ingredients, []);
  assert.deepEqual((await (await fetch(`${base}/recipes`)).json() as { recipes: Recipe[] }).recipes.find((item) => item.id === cookies.id), cookies);

  for (const subrecipes of [null, {}, [{ recipeId: 'invalid', quantity: 100, unit: 'g' }], [{ recipeId: paste.id, quantity: 0, unit: 'g' }], [{ recipeId: paste.id, quantity: 100, unit: 'ml' }], [{ recipeId: '507f1f77bcf86cd799439099', quantity: 100, unit: 'g' }]]) {
    assert.equal((await write('/recipes', { ...cookiesInput, subrecipes })).status, 400);
  }
  assert.equal((await write('/recipes', { ...cookiesInput, subrecipes: [] })).status, 400);
  assert.equal((await write('/recipes', { ...cookiesInput, subrecipes: Array.from({ length: 100 }, () => cookiesInput.subrecipes![0]), ingredients: pasteInput.ingredients })).status, 400);
  assert.equal((await write(`/recipes/${paste.id}`, { ...pasteInput, yieldUnit: 'ml' }, 'PUT')).status, 400);
  assert.equal((await write(`/recipes/${paste.id}`, { ...pasteInput, subrecipes: [{ recipeId: cookies.id, quantity: 1, unit: 'unit' }] }, 'PUT')).status, 400);
  assert.equal((await write(`/recipes/${paste.id}`, { ...pasteInput, subrecipes: [{ recipeId: paste.id, quantity: 1, unit: 'g' }] }, 'PUT')).status, 400);
  const blocked = await fetch(`${base}/recipes/${paste.id}`, { method: 'DELETE' });
  assert.equal(blocked.status, 409);
  assert.match((await blocked.json() as { message: string }).message, /Cookies/);
  const changed = await write(`/recipes/${paste.id}`, { ...pasteInput, yieldQuantity: 500 }, 'PUT');
  assert.equal(changed.status, 200);
  const cleared = await write(`/recipes/${cookies.id}`, { ...pasteInput, name: cookies.name }, 'PUT');
  assert.equal(cleared.status, 200);
  assert.equal((await cleared.json() as { recipe: Recipe }).recipe.subrecipes, undefined);
  assert.equal((await fetch(`${base}/recipes/${paste.id}`, { method: 'DELETE' })).status, 204);
});
