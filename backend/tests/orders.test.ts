import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { SoldOrder, SoldOrderInput } from '@dessert-cost/shared';
import { createHttpTestApp } from './helpers/create-test-app.js';
import { createMemoryModel } from './helpers/memory-model.js';

test('pedidos vendidos: CRUD, importes históricos, pérdidas y validación de fecha y costos completos', async (context) => {
  const app = await createHttpTestApp({
    Supply: createMemoryModel('507f1f77bcf86cd799439011'), Recipe: createMemoryModel('507f1f77bcf86cd799439020'),
    Packaging: createMemoryModel('507f1f77bcf86cd799439030'), CostSettings: createMemoryModel('507f1f77bcf86cd799439040'), StickerSettings: createMemoryModel('507f1f77bcf86cd799439050'),
  });
  context.after(() => app.close());
  const address = (app.getHttpServer() as Server).address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}/api`;
  const url = base + '/orders';
  const headers = { 'Content-Type': 'application/json' };
  const write = (body: unknown, path = '', method = 'POST') => fetch(url + path, { method, headers, body: JSON.stringify(body) });
  const input: SoldOrderInput = { name: ' Caja de Ana ', soldOn: '2026-12-05', revenue: 15000.5, expenses: 6000.25, laborCost: 2500 };
  assert.deepEqual(await (await fetch(url)).json(), { orders: [] });
  const created = await write({ ...input, ignored: true, profit: 999999 });
  assert.equal(created.status, 201);
  const { order } = await created.json() as { order: SoldOrder };
  assert.deepEqual(order, { ...input, name: 'Caja de Ana', id: order.id });
  const settings = await fetch(base + '/settings/costs', { method: 'PUT', headers, body: JSON.stringify({ hourlyRate: 9999 }) });
  assert.equal(settings.status, 200);
  assert.deepEqual(await (await fetch(url)).json(), { orders: [order] });
  for (const invalid of [
    { name: ' ' }, { name: 'x'.repeat(121) }, { soldOn: '2026-02-29' }, { soldOn: '2026-12-05T00:00:00Z' },
    { soldOn: null }, { expenses: null }, { revenue: null }, { expenses: -1 }, { revenue: -1 }, { laborCost: -1 },
    { revenue: '15000' }, { expenses: '6000' }, { laborCost: '2500' },
  ]) assert.equal((await write({ ...input, ...invalid })).status, 400, JSON.stringify(invalid));
  for (const field of ['name', 'soldOn', 'revenue', 'expenses', 'laborCost']) {
    const incomplete = { ...input } as Record<string, unknown>;
    delete incomplete[field];
    assert.equal((await write(incomplete)).status, 400, field);
  }
  assert.equal((await write({ ...input, soldOn: '2024-02-29', revenue: 0, expenses: 0, laborCost: null })).status, 201);
  const editedInput = { ...input, name: 'Venta con pérdida', soldOn: '2026-11-30', revenue: 100, expenses: 300, laborCost: 0 };
  const edited = await write(editedInput, `/${order.id}`, 'PUT');
  assert.equal(edited.status, 200);
  assert.deepEqual((await edited.json() as { order: SoldOrder }).order, { ...editedInput, id: order.id });
  assert.equal((await write({ revenue: 500 }, `/${order.id}`, 'PUT')).status, 400);
  assert.equal((await write(input, '/507f1f77bcf86cd799439099', 'PUT')).status, 404);
  assert.equal((await fetch(url + '/invalid', { method: 'DELETE' })).status, 400);
  assert.equal((await fetch(url + '/' + order.id, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(url + '/' + order.id, { method: 'DELETE' })).status, 404);
  const items = [
    { recipeName: ' Triple choco ', packagingName: 'Bolsa', quantity: 5, expenses: 100, laborCost: 500 },
    { recipeName: 'Chips', packagingName: 'Bolsa', quantity: 8, expenses: 240, laborCost: 800 },
    { recipeName: 'Pistacho', packagingName: 'Bolsa', quantity: 3, expenses: 120, laborCost: 300 },
  ];
  const multiResponse = await write({ ...input, expenses: 0, laborCost: 0, items });
  assert.equal(multiResponse.status, 201);
  const { order: multi } = await multiResponse.json() as { order: SoldOrder };
  assert.equal(multi.expenses, 460);
  assert.equal(multi.laborCost, 1600);
  assert.deepEqual(multi.items, items.map((item) => ({ ...item, recipeName: item.recipeName.trim() })));
  for (const invalidItems of [[], null, [null], ['Chips'], [{ ...items[0], quantity: 0 }], [{ ...items[0], quantity: 1.5 }], [{ ...items[0], expenses: -1 }], [{ ...items[0], laborCost: null }], [{ ...items[0], recipeName: '' }], [{ ...items[0], packagingName: 'x'.repeat(121) }], Array.from({ length: 101 }, () => items[0])]) {
    assert.equal((await write({ ...input, items: invalidItems })).status, 400, JSON.stringify(invalidItems));
  }
  assert.equal((await write({ ...input, items: [{ ...items[0], expenses: 1e308 }, { ...items[0], expenses: 1e308 }] })).status, 400);
  const update = await write({ ...multi, revenue: 20000, expenses: 999, laborCost: 999, items: multi.items?.slice(0, 2) }, `/${multi.id}`, 'PUT');
  assert.equal(update.status, 200);
  const { order: changed } = await update.json() as { order: SoldOrder };
  assert.equal(changed.expenses, 340);
  assert.equal(changed.laborCost, 1300);
  // Un cliente anterior puede editar metadatos sin borrar el desglose existente.
  const oldClientUpdate = await write({ ...input, revenue: 22000 }, `/${multi.id}`, 'PUT');
  assert.equal(oldClientUpdate.status, 200);
  const { order: preserved } = await oldClientUpdate.json() as { order: SoldOrder };
  assert.deepEqual(preserved.items, changed.items);
  assert.equal(preserved.expenses, 340);
  assert.equal(preserved.laborCost, 1300);
  const mixedGiftResponse = await write({ ...input, items: items.map((item, index) => ({ ...item, isGift: index === 2 })) });
  assert.equal(mixedGiftResponse.status, 201);
  const { order: mixedGift } = await mixedGiftResponse.json() as { order: SoldOrder };
  assert.equal(mixedGift.items?.[2].isGift, true);
  assert.equal(mixedGift.items?.[0].isGift, false);
  assert.equal(mixedGift.expenses, 460);
  assert.equal(mixedGift.laborCost, 1600);
  for (const isGift of ['true', 1, null]) assert.equal((await write({ ...input, items: [{ ...items[0], isGift }] })).status, 400);
  const giftItems = items.map((item) => ({ ...item, isGift: true }));
  assert.equal((await write({ ...input, items: giftItems })).status, 400);
  const allGiftResponse = await write({ ...input, revenue: 0, items: giftItems });
  assert.equal(allGiftResponse.status, 201);
  const { order: allGift } = await allGiftResponse.json() as { order: SoldOrder };
  assert.equal(allGift.revenue, 0);
  assert.equal(allGift.expenses, 460);
  assert.equal(allGift.laborCost, 1600);
  assert.equal(allGift.items?.every((item) => item.isGift), true);
  assert.equal((await write({ ...input, revenue: 100 }, `/${allGift.id}`, 'PUT')).status, 400);
  const reread = await (await fetch(url)).json() as { orders: SoldOrder[] };
  assert.equal(reread.orders.find((item) => item.id === mixedGift.id)?.items?.[2].isGift, true);
  const box = { recipeName: 'Pistacho', packagingName: 'Caja de 5', quantity: 3, expenses: 195, laborCost: 300, packagingCapacity: 5 };
  const included = { recipeName: 'Chips', packagingName: 'Caja de 5', quantity: 2, expenses: 40, laborCost: 200, packagingIncludedIn: 0 };
  const sharedResponse = await write({ ...input, items: [box, included] });
  assert.equal(sharedResponse.status, 201);
  const { order: shared } = await sharedResponse.json() as { order: SoldOrder };
  assert.deepEqual(shared.items, [box, included]);
  assert.equal(shared.expenses, 235);
  assert.equal(shared.laborCost, 500);
  for (const invalidItems of [
    [included], [items[0], included], [box, { ...included, quantity: 3 }],
    [box, { ...included, packagingIncludedIn: 1 }], [box, { ...included, packagingIncludedIn: -1 }],
    [box, { ...included, packagingIncludedIn: '0' }], [box, { ...included, packagingIncludedIn: null }],
    [box, { ...included, packagingIncludedIn: 0.5 }], [box, { ...included, packagingCapacity: 5 }],
    [box, included, { ...included, packagingIncludedIn: 1 }], [{ ...box, packagingCapacity: 0 }],
    [{ ...box, packagingCapacity: null }], [{ ...box, packagingCapacity: '5' }],
  ]) assert.equal((await write({ ...input, items: invalidItems })).status, 400, JSON.stringify(invalidItems));
  assert.equal((await write({ ...input, items: [box, { ...included, quantity: 3, isGift: true }] })).status, 400);
  assert.equal((await write({ ...shared, items: [{ ...box, packagingCapacity: 4 }, included] }, `/${shared.id}`, 'PUT')).status, 400);
  assert.equal((await write({ ...shared, items: [included] }, `/${shared.id}`, 'PUT')).status, 400);
  const sharedEdit = await write({ ...input, revenue: 20000 }, `/${shared.id}`, 'PUT');
  assert.equal(sharedEdit.status, 200);
  assert.deepEqual((await sharedEdit.json() as { order: SoldOrder }).order.items, [box, included]);
  const pricedItems = [{ ...box, evaluatedPrice: 1500 }, { ...included, evaluatedPrice: 500 }];
  const pricedResponse = await write({ ...input, revenue: 2000, items: pricedItems });
  assert.equal(pricedResponse.status, 201);
  const { order: priced } = await pricedResponse.json() as { order: SoldOrder };
  assert.deepEqual(priced.items, pricedItems);
  const giftedEdit = await write({ ...priced, revenue: 1500, items: [pricedItems[0], { ...pricedItems[1], isGift: true }] }, `/${priced.id}`, 'PUT');
  assert.equal(giftedEdit.status, 200);
  const { order: editedGift } = await giftedEdit.json() as { order: SoldOrder };
  assert.equal(editedGift.id, priced.id);
  assert.equal(editedGift.items?.[1].evaluatedPrice, 500);
  assert.equal(editedGift.items?.[1].isGift, true);
  assert.equal(editedGift.expenses, 235);
  const removedEdit = await write({ ...editedGift, items: [pricedItems[0]] }, `/${priced.id}`, 'PUT');
  assert.equal(removedEdit.status, 200);
  const { order: removedProduct } = await removedEdit.json() as { order: SoldOrder };
  assert.equal(removedProduct.id, priced.id);
  assert.equal(removedProduct.expenses, 195);
  assert.equal(removedProduct.laborCost, 300);
  for (const evaluatedPrice of [-1, '1500', null]) assert.equal((await write({ ...input, items: [{ ...box, evaluatedPrice }] })).status, 400);
  assert.equal((await write({ ...input, revenue: 0, items: [{ ...box, evaluatedPrice: 0 }] })).status, 201);
});
