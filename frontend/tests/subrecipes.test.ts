import test from 'node:test';
import assert from 'node:assert/strict';
import type { Recipe, Supply } from '@dessert-cost/shared';
import { calculateProductionCost, calculateSaleQuoteCost } from '../src/domain/costs.js';
import { recipeInputFromForm, recipeToForm } from '../src/utils/recipe-form.js';

const pistachio: Supply = { id: 'pistachio', name: 'Pistacho', purchaseQuantity: 400, purchaseUnit: 'g', purchasePrice: 8000 };
const settings = { hourlyRate: 3000, gasDailyAverage: 12000, electricityDailyAverage: 12000 };
const paste: Recipe = {
  id: 'paste', name: 'Pasta de pistacho', yieldQuantity: 400, yieldUnit: 'g', workingHours: 1, gasOvenMinutes: 60, electricMixerMinutes: 60,
  ingredients: [{ supplyId: pistachio.id, quantity: 400, unit: 'g' }],
};
const cookies: Recipe = {
  id: 'cookies', name: 'Cookies de pistacho', yieldQuantity: 12, yieldUnit: 'unit', workingHours: 2, gasOvenMinutes: 0, electricMixerMinutes: 0,
  ingredients: [], subrecipes: [{ recipeId: paste.id, quantity: 0.1, unit: 'kg' }],
};

test('100 g de una pasta de 400 g trasladan un cuarto de ingredientes, trabajo y energía', () => {
  const cost = calculateProductionCost(cookies, [pistachio], settings, [paste, cookies]);
  assert.equal(cost.subrecipesSubtotal, 3000);
  assert.equal(cost.laborCost, 6000);
  assert.equal(cost.totalLaborCost, 6750);
  assert.equal(cost.productionSubtotal, 9000);
  assert.deepEqual(cost.subrecipeItems, [{ recipeId: 'paste', name: paste.name, quantity: 0.1, unit: 'kg', cost: 3000 }]);
  assert.deepEqual(cost.missingInputs, []);
});

test('la cotización y la ganancia incluyen el trabajo de la pasta sin volver a sumarlo al costo', () => {
  const cost = calculateProductionCost(cookies, [pistachio], settings, [paste]);
  const quote = calculateSaleQuoteCost(cookies, cost, { id: 'bag', name: 'Bolsa', kind: 'individual', purchaseQuantity: 1, purchasePrice: 0, capacity: 1, capacityUnit: 'unit', stickersPerPackage: 0 }, { name: null, purchaseQuantity: null, purchasePrice: null }, 2);
  assert.equal(quote.quotedCost, 1500);
  assert.equal(quote.laborCost, 1125);
  assert.equal(quote.isPartial, false);
});

test('varios niveles y ramas compartidas prorratean cada uso y releen precios y rendimientos', () => {
  const filling: Recipe = { ...paste, id: 'filling', name: 'Relleno', yieldQuantity: 500, workingHours: 0, gasOvenMinutes: 0, electricMixerMinutes: 0, ingredients: [], subrecipes: [{ recipeId: paste.id, quantity: 200, unit: 'g' }] };
  const nested = { ...cookies, subrecipes: [...cookies.subrecipes!, { recipeId: filling.id, quantity: 100, unit: 'g' as const }] };
  const before = structuredClone([nested, filling, paste, pistachio]);
  assert.equal(calculateProductionCost(nested, [pistachio], settings, [paste, filling]).productionSubtotal, 10200);
  assert.deepEqual([nested, filling, paste, pistachio], before);
  assert.equal(calculateProductionCost(cookies, [{ ...pistachio, purchasePrice: 16000 }], settings, [paste]).subrecipesSubtotal, 5000);
  assert.equal(calculateProductionCost(cookies, [pistachio], settings, [{ ...paste, yieldQuantity: 200 }]).subrecipesSubtotal, 6000);
});

test('los datos pendientes de una preparación conservan el costo parcial y su procedencia', () => {
  const cost = calculateProductionCost(cookies, [pistachio], settings, [{ ...paste, workingHours: null, gasOvenMinutes: null }]);
  assert.equal(cost.productionSubtotal, 8125);
  assert.equal(cost.totalLaborCost, null);
  assert.deepEqual(cost.missingInputs, ['Pasta de pistacho: horas de trabajo', 'Pasta de pistacho: minutos de horno']);
});

test('rechaza ciclos, referencias inexistentes, cantidades inválidas y unidades incompatibles', () => {
  assert.throws(() => calculateProductionCost(cookies, [pistachio], settings), /receta guardada/);
  assert.throws(() => calculateProductionCost({ ...cookies, subrecipes: [{ recipeId: 'cookies', quantity: 1, unit: 'unit' }] }, [pistachio], settings, [cookies]), /ciclo/);
  assert.throws(() => calculateProductionCost(cookies, [pistachio], settings, [{ ...paste, subrecipes: [{ recipeId: cookies.id, quantity: 1, unit: 'unit' }] }]), /ciclo/);
  assert.throws(() => calculateProductionCost(cookies, [pistachio], settings, [{ ...paste, yieldUnit: 'ml' }]), /incompatibles/);
  assert.throws(() => calculateProductionCost(cookies, [pistachio], settings, [{ ...paste, yieldQuantity: 0 }]), /rendimiento/);
  for (const quantity of [0, -1, NaN, Infinity]) assert.throws(() => calculateProductionCost({ ...cookies, subrecipes: [{ recipeId: 'paste', quantity, unit: 'g' }] }, [pistachio], settings, [paste]), /cantidad/);
});

test('el formulario permite recetas solo con preparaciones y conserva su edición', () => {
  const form = recipeToForm(cookies);
  const { id, ...expected } = cookies;
  assert.deepEqual(recipeInputFromForm(form, [pistachio], [paste], id), { ...expected, color: null });
  form.subrecipes![0].quantity = '200';
  assert.equal(cookies.subrecipes![0].quantity, 0.1);
  assert.throws(() => recipeInputFromForm({ ...form, subrecipes: [] }, [pistachio], [paste]), /entre 1 y 100/);
  assert.throws(() => recipeInputFromForm(recipeToForm(cookies), [pistachio], [{ ...paste, subrecipes: [{ recipeId: id, quantity: 1, unit: 'unit' }] }], id), /ciclo/);
});
