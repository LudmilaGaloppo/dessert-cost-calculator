import test from 'node:test';
import assert from 'node:assert/strict';
import type { SaleQuoteCost, SoldOrder } from '@dessert-cost/shared';
import { appendOrderDraft, captureOrderDraft, filterOrders, groupOrders, orderDraftFromQuote, orderDraftFromSaved, orderInputFromForm, orderIsOnlyGifts, orderToForm, packagingSpaceLeft, removeOrderDraftItem, toggleOrderDraftGift, totalOrders, validateOrderPackaging } from '../src/utils/orders.js';

const order = (id: string, soldOn: string, revenue = 1000, expenses = 400, laborCost: number | null = 200): SoldOrder => ({ id, name: `Pedido ${id}`, soldOn, revenue, expenses, laborCost });

test('ganancia y excedente suman ventas completas, pérdidas y ceros sin confundir trabajo pendiente', () => {
  const orders = [order('a', '2026-12-01'), order('b', '2026-12-02', 100, 300, 50), order('c', '2026-12-02', 0, 0, 0)];
  assert.deepEqual(totalOrders(orders), { count: 3, revenue: 1100, expenses: 700, profit: 400, laborCost: 250, surplus: 150, pendingLabor: 0 });
  assert.deepEqual(totalOrders([order('d', '2026-12-02', 1000, 400, null)]), { count: 1, revenue: 1000, expenses: 400, profit: 600, laborCost: null, surplus: null, pendingLabor: 1 });
  assert.deepEqual(totalOrders([]), { count: 0, revenue: 0, expenses: 0, profit: 0, laborCost: 0, surplus: 0, pendingLabor: 0 });
});

test('agrupa por pedido, día, semana de lunes a domingo y mes atravesando el cambio de año', () => {
  const orders = [order('a', '2026-12-31'), order('b', '2027-01-01'), order('c', '2027-01-03'), order('d', '2027-01-04'), order('e', '2027-01-04')];
  const original = structuredClone(orders);
  assert.equal(groupOrders(orders, 'order').length, 5);
  assert.deepEqual(groupOrders(orders, 'day').map(({ key, count }) => [key, count]), [['2027-01-04', 2], ['2027-01-03', 1], ['2027-01-01', 1], ['2026-12-31', 1]]);
  assert.deepEqual(groupOrders(orders, 'week').map(({ key, count, profit }) => [key, count, profit]), [['2027-01-04', 2, 1200], ['2026-12-28', 3, 1800]]);
  assert.deepEqual(groupOrders(orders, 'month').map(({ key, count }) => [key, count]), [['2027-01', 4], ['2026-12', 1]]);
  assert.deepEqual(orders, original);
});

test('incluye ambos extremos del rango y agrupa solo los pedidos filtrados, incluso en una semana parcial', () => {
  const orders = [order('a', '2026-11-30'), order('b', '2026-12-01'), order('c', '2026-12-06'), order('d', '2026-12-07')];
  const filtered = filterOrders(orders, '2026-12-01', '2026-12-06');
  assert.deepEqual(filtered.map(({ id }) => id), ['c', 'b']);
  assert.equal(groupOrders(filtered, 'week')[0].count, 2);
  assert.equal(groupOrders(filtered, 'week')[0].key, '2026-11-30');
  assert.equal(filterOrders(orders, '', '2026-12-01').length, 2);
  assert.equal(filterOrders(orders, '2026-12-06', '').length, 2);
  assert.equal(filterOrders(orders, '2026-12-02', '2026-12-02').length, 0);
  assert.equal(groupOrders([order('leap', '2024-02-29')], 'week')[0].key, '2024-02-26');
});

test('el formulario solo pide datos de venta y conserva los costos de origen al crear y editar', () => {
  const values = { name: ' Pedido Ana ', soldOn: '2026-12-05', revenue: '1200,50' };
  const costs = { expenses: 400.25, laborCost: null };
  const input = orderInputFromForm(values, costs);
  assert.deepEqual(input, { name: 'Pedido Ana', soldOn: '2026-12-05', revenue: 1200.5, expenses: 400.25, laborCost: null });
  assert.deepEqual(orderInputFromForm(orderToForm(input), costs), input);
  assert.equal(orderInputFromForm(values, { ...costs, laborCost: 0 }).laborCost, 0);
  assert.equal(orderInputFromForm({ ...values, revenue: '0' }, costs).revenue, 0);
  for (const invalid of [{ revenue: '' }, { revenue: '-1' }, { soldOn: '2026-02-29' }, { soldOn: '' }, { name: ' ' }, { name: 'x'.repeat(121) }, { revenue: '1.200,50' }, { revenue: 'Infinity' }]) assert.throws(() => orderInputFromForm({ ...values, ...invalid }, costs));
  for (const invalid of [{ expenses: -1 }, { expenses: NaN }, { laborCost: -1 }, { laborCost: Infinity }]) assert.throws(() => orderInputFromForm(values, { ...costs, ...invalid }));
  assert.deepEqual(costs, { expenses: 400.25, laborCost: null });
});

test('el pedido reutiliza costos de la cotización sin duplicar trabajo ni redondear y exige costos completos', () => {
  const cost: SaleQuoteCost = { requestedUnits: 6, packageCount: 6, unitProductionCost: 110, productsCost: 660, laborCost: 600, unitPackagingCost: 10, containersCost: 60, stickerCount: 0, stickerCost: 0, packagingCost: 60, quotedCost: 720, isPartial: false, missingInputs: [] };
  const original = structuredClone(cost);
  const draft = orderDraftFromQuote(cost, 'Cookies', 'Bolsa');
  assert.equal(draft.revenue, null);
  assert.equal(orderToForm(draft).revenue, '');
  assert.deepEqual({ expenses: draft.expenses, laborCost: draft.laborCost }, { expenses: 120, laborCost: 600 });
  const saved = orderInputFromForm({ ...orderToForm(draft), revenue: '2000' }, draft);
  assert.equal(totalOrders([saved]).profit, 1880);
  assert.equal(totalOrders([saved]).surplus, 1280);
  assert.equal(orderDraftFromQuote(cost, 'Cookies', 'Bolsa', 0).revenue, 0);
  assert.equal(orderDraftFromQuote(cost, 'Cookies', 'Bolsa', 2000).revenue, 2000);
  const fractional = orderDraftFromQuote({ ...cost, quotedCost: 721.123456 }, 'Cookies', 'Bolsa');
  assert.equal(fractional.expenses, 721.123456 - 600);
  assert.equal(orderDraftFromQuote({ ...cost, laborCost: 0 }, 'Cookies', 'Bolsa').expenses, 720);
  assert.throws(() => orderDraftFromQuote({ ...cost, isPartial: true }, 'Cookies', 'Bolsa'));
  assert.throws(() => orderDraftFromQuote({ ...cost, laborCost: null }, 'Cookies', 'Bolsa'));
  assert.deepEqual(cost, original);
});

test('suma tres sabores en un pedido, conserva cliente y fecha, y permite quitar cálculos', () => {
  const cost: SaleQuoteCost = { requestedUnits: 5, packageCount: 5, unitProductionCost: 110, productsCost: 550, laborCost: 500, unitPackagingCost: 10, containersCost: 50, stickerCount: 0, stickerCost: 0, packagingCost: 50, quotedCost: 600, isPartial: false, missingInputs: [] };
  const first = orderDraftFromQuote(cost, 'Triple choco', 'Bolsa', 1500);
  const captured = captureOrderDraft(first, { name: 'Ana', soldOn: '2026-12-01', revenue: '1500' });
  const second = orderDraftFromQuote({ ...cost, requestedUnits: 8, quotedCost: 960, laborCost: 800 }, 'Chips', 'Bolsa', 2400);
  const third = orderDraftFromQuote({ ...cost, requestedUnits: 3, quotedCost: 360, laborCost: 300 }, 'Pistacho', 'Bolsa', 900);
  const original = structuredClone(captured);
  const combined = appendOrderDraft(appendOrderDraft(captured, second), third);
  assert.equal(combined.items.length, 3);
  assert.deepEqual(combined.items.map(({ quantity }) => quantity), [5, 8, 3]);
  assert.equal(combined.expenses, 320);
  assert.equal(combined.laborCost, 1600);
  assert.deepEqual(orderToForm(combined), { name: 'Ana', soldOn: '2026-12-01', revenue: '4800' });
  const saved = orderInputFromForm(orderToForm(combined), combined);
  assert.equal(totalOrders([saved]).count, 1);
  assert.equal(totalOrders([saved]).profit, 4480);
  assert.equal(totalOrders([saved]).surplus, 2880);
  const removed = removeOrderDraftItem(combined, 1);
  assert.equal(removed.expenses, 160);
  assert.equal(removed.laborCost, 800);
  assert.equal(orderToForm(removed).revenue, '2400');
  assert.deepEqual(captured, original);
  assert.throws(() => removeOrderDraftItem(first, 0));
  assert.throws(() => removeOrderDraftItem(combined, 5));
  assert.throws(() => appendOrderDraft({ ...first, items: Array.from({ length: 100 }, () => first.items[0]) }, second));
});

test('conserva el cobro total personalizado al agregar, volver o quitar; no inventa precios de líneas pendientes', () => {
  const cost: SaleQuoteCost = { requestedUnits: 1, packageCount: 1, unitProductionCost: 10, productsCost: 10, laborCost: 0, unitPackagingCost: 0, containersCost: 0, stickerCount: 0, stickerCost: 0, packagingCost: 0, quotedCost: 10, isPartial: false, missingInputs: [] };
  const first = orderDraftFromQuote(cost, 'Chips', 'Bolsa', 100);
  const custom = captureOrderDraft(first, { name: 'Ana', soldOn: '', revenue: '5000,50' });
  const addition = orderDraftFromQuote(cost, 'Pistacho', 'Bolsa');
  const combined = appendOrderDraft(custom, addition);
  assert.deepEqual(orderToForm(combined), custom.formValues);
  assert.equal(orderToForm(removeOrderDraftItem(combined, 1)).revenue, '5000,50');
  const auto = appendOrderDraft(first, addition);
  assert.equal(orderToForm(auto).revenue, '');
  assert.equal(orderToForm(captureOrderDraft(first, { ...orderToForm(first), revenue: '0' })).revenue, '0');
});

const giftQuote: SaleQuoteCost = { requestedUnits: 1, packageCount: 1, unitProductionCost: 100, productsCost: 100, laborCost: 80, unitPackagingCost: 10, containersCost: 10, stickerCount: 0, stickerCost: 0, packagingCost: 10, quotedCost: 110, isPartial: false, missingInputs: [] };

test('un regalo excluye su precio del cobro, conserva gastos y trabajo y permite volver a cobrarlo', () => {
  const first = orderDraftFromQuote(giftQuote, 'Chips', 'Bolsa', 1000);
  const second = orderDraftFromQuote(giftQuote, 'Pistacho', 'Bolsa', 500);
  const combined = appendOrderDraft(first, second);
  const original = structuredClone(combined);
  const gifted = toggleOrderDraftGift(captureOrderDraft(combined, { ...orderToForm(combined), name: 'Ana', soldOn: '2026-12-03' }), 1);
  assert.equal(orderToForm(gifted).revenue, '1000');
  assert.equal(orderToForm(gifted).name, 'Ana');
  assert.equal(orderToForm(gifted).soldOn, '2026-12-03');
  assert.equal(gifted.expenses, 60);
  assert.equal(gifted.laborCost, 160);
  assert.equal(gifted.items[1].isGift, true);
  assert.deepEqual(gifted.quotePrices, [1000, 500]);
  const saved = orderInputFromForm(orderToForm(gifted), gifted);
  assert.equal(totalOrders([saved]).profit, 940);
  assert.equal(totalOrders([saved]).surplus, 780);
  assert.equal(saved.items?.[1].isGift, true);
  const restored = toggleOrderDraftGift(gifted, 1);
  assert.equal(orderToForm(restored).revenue, '1500');
  assert.equal(restored.items[1].isGift, false);
  assert.equal(removeOrderDraftItem(gifted, 1).expenses, 30);
  assert.deepEqual(combined, original);
  assert.throws(() => toggleOrderDraftGift(first, 4));
});

test('regalar un ítem sin precio permite cobrar los demás y un pedido solo de regalos exige cobro cero', () => {
  const first = orderDraftFromQuote(giftQuote, 'Chips', 'Bolsa', 1000);
  const unpriced = orderDraftFromQuote(giftQuote, 'Pistacho', 'Bolsa');
  const combined = appendOrderDraft(first, unpriced);
  assert.equal(orderToForm(combined).revenue, '');
  const gifted = toggleOrderDraftGift(combined, 1);
  assert.equal(orderToForm(gifted).revenue, '1000');
  const allGifts = toggleOrderDraftGift(gifted, 0);
  assert.equal(orderIsOnlyGifts(allGifts.items), true);
  assert.equal(orderToForm(allGifts).revenue, '0');
  assert.equal(totalOrders([orderInputFromForm(orderToForm(allGifts), allGifts)]).surplus, -220);
  assert.throws(() => orderInputFromForm({ ...orderToForm(allGifts), revenue: '1' }, allGifts));
  assert.equal(orderToForm(toggleOrderDraftGift(allGifts, 1)).revenue, '');
  assert.equal(orderIsOnlyGifts(undefined), false);
  assert.equal(orderIsOnlyGifts([]), false);
  const appended = appendOrderDraft(allGifts, first);
  assert.equal(orderToForm(appended).revenue, '1000');
  assert.equal(appended.items.filter((item) => item.isGift).length, 2);
});

test('un regalo en un pedido mixto respeta el cobro manual, mientras que regalar todo lo lleva a cero', () => {
  const combined = appendOrderDraft(orderDraftFromQuote(giftQuote, 'Chips', 'Bolsa', 1000), orderDraftFromQuote(giftQuote, 'Pistacho', 'Bolsa', 500));
  const custom = captureOrderDraft(combined, { ...orderToForm(combined), revenue: '1300,50' });
  const gifted = toggleOrderDraftGift(custom, 1);
  assert.equal(orderToForm(gifted).revenue, '1300,50');
  assert.equal(gifted.revenueOverridden, true);
  const allGifts = toggleOrderDraftGift(gifted, 0);
  assert.equal(orderToForm(allGifts).revenue, '0');
  assert.equal(allGifts.revenueOverridden, false);
  assert.equal(allGifts.expenses, 60);
});

test('varios sabores comparten capacidad sin duplicar packaging y los regalos también ocupan lugar', () => {
  const owner = orderDraftFromQuote({ ...giftQuote, requestedUnits: 3, quotedCost: 500, laborCost: 300 }, 'Pistacho', 'Caja', 1000, { packagingCapacity: 5 });
  const included = orderDraftFromQuote({ ...giftQuote, requestedUnits: 2, quotedCost: 220, laborCost: 200 }, 'Chips', 'Caja', 500, { packagingIncludedIn: 0 });
  const combined = appendOrderDraft(owner, included);
  assert.equal(combined.expenses, 220);
  assert.equal(combined.laborCost, 500);
  assert.equal(combined.items[0].packagingCapacity, 5);
  assert.equal(combined.items[1].packagingIncludedIn, 0);
  assert.equal(packagingSpaceLeft(combined.items, 0), 0);
  assert.equal(packagingSpaceLeft(toggleOrderDraftGift(combined, 1).items, 0), 0);
  assert.throws(() => appendOrderDraft(combined, included), /admite 5/);
  assert.throws(() => removeOrderDraftItem(combined, 0), /contiene otros ítems/);
  assert.equal(packagingSpaceLeft(removeOrderDraftItem(combined, 1).items, 0), 2);
  const saved = orderInputFromForm({ ...orderToForm(combined), revenue: '1500' }, combined);
  assert.equal(saved.items?.[1].packagingIncludedIn, 0);
  assert.equal(saved.items?.[0].packagingCapacity, 5);
  assert.throws(() => orderInputFromForm(orderToForm(included), included), /ítem anterior/);
});

test('al quitar otro ítem se conservan las referencias a la caja y se rechazan destinos inválidos', () => {
  const unrelated = orderDraftFromQuote(giftQuote, 'Otros', 'Bolsa', 100);
  const owner = orderDraftFromQuote({ ...giftQuote, requestedUnits: 3 }, 'Pistacho', 'Caja', 1000, { packagingCapacity: 5 });
  const included = orderDraftFromQuote({ ...giftQuote, requestedUnits: 2 }, 'Chips', 'Caja', 500, { packagingIncludedIn: 1 });
  const combined = appendOrderDraft(appendOrderDraft(unrelated, owner), included);
  const removed = removeOrderDraftItem(combined, 0);
  assert.equal(removed.items[1].packagingIncludedIn, 0);
  assert.equal(packagingSpaceLeft(removed.items, 0), 0);
  assert.equal(combined.items[2].packagingIncludedIn, 1);
  const plain = unrelated.items[0];
  for (const items of [
    [{ ...plain, packagingIncludedIn: 0 }],
    [plain, { ...plain, packagingIncludedIn: 0 }],
    [{ ...plain, packagingCapacity: 5 }, { ...plain, packagingIncludedIn: 1 }],
    [{ ...plain, packagingCapacity: 5 }, { ...plain, packagingIncludedIn: 0, packagingCapacity: 5 }],
    [{ ...plain, packagingCapacity: 5 }, { ...plain, packagingIncludedIn: 0 }, { ...plain, packagingIncludedIn: 1 }],
    [{ ...plain, packagingCapacity: 0 }],
  ]) assert.throws(() => validateOrderPackaging(items));
});

test('editar un pedido conserva su identidad, su nombre y los costos históricos al agregar y quitar productos', () => {
  const originalDraft = appendOrderDraft(orderDraftFromQuote(giftQuote, 'Pistacho', 'Bolsa', 1000), orderDraftFromQuote(giftQuote, 'Chips', 'Bolsa', 500));
  const saved: SoldOrder = { ...orderInputFromForm({ name: 'Ana', soldOn: '2026-11-30', revenue: '1500' }, originalDraft), id: 'existing-order' };
  const original = structuredClone(saved);
  const editable = orderDraftFromSaved(saved);
  assert.ok(editable);
  assert.equal(editable.orderId, saved.id);
  assert.deepEqual(editable.quotePrices, [1000, 500]);
  assert.equal(editable.revenueOverridden, false);
  const expanded = appendOrderDraft(editable, orderDraftFromQuote({ ...giftQuote, quotedCost: 500, laborCost: 300 }, 'Otra cookie', 'Bolsa', 2000));
  assert.equal(expanded.orderId, saved.id);
  assert.equal(expanded.name, 'Ana');
  assert.deepEqual(orderToForm(expanded), { name: 'Ana', soldOn: '2026-11-30', revenue: '3500' });
  assert.deepEqual(expanded.items.slice(0, 2), saved.items);
  const gifted = toggleOrderDraftGift(expanded, 2);
  assert.equal(orderToForm(gifted).revenue, '1500');
  assert.equal(gifted.items[2].evaluatedPrice, 2000);
  const removed = removeOrderDraftItem(gifted, 1);
  assert.equal(orderToForm(removed).revenue, '1000');
  assert.equal(removed.orderId, saved.id);
  const input = orderInputFromForm(orderToForm(removed), removed);
  assert.equal(input.items?.[1].isGift, true);
  assert.equal(input.items?.[1].evaluatedPrice, 2000);
  assert.equal('orderId' in input, false);
  assert.deepEqual(saved, original);
});

test('editar conserva cobros personalizados y pedidos sin precios por producto sin inventarlos', () => {
  const historical: SoldOrder = { id: 'old', name: 'Cliente', soldOn: '2026-12-01', revenue: 2000, expenses: 60, laborCost: 160, items: [
    { recipeName: 'Chips', packagingName: 'Bolsa', quantity: 1, expenses: 30, laborCost: 80 },
    { recipeName: 'Pistacho', packagingName: 'Bolsa', quantity: 1, expenses: 30, laborCost: 80 },
  ] };
  const draft = orderDraftFromSaved(historical);
  assert.ok(draft);
  assert.equal(draft.revenueOverridden, true);
  assert.deepEqual(draft.quotePrices, [null, null]);
  const gifted = toggleOrderDraftGift(draft, 1);
  assert.equal(orderToForm(gifted).revenue, '2000');
  assert.equal(orderInputFromForm(orderToForm(gifted), gifted).items?.[0].evaluatedPrice, undefined);
  assert.equal(orderToForm(removeOrderDraftItem(gifted, 1)).revenue, '2000');
  const allGift = toggleOrderDraftGift(gifted, 0);
  assert.equal(orderToForm(allGift).revenue, '0');
  const priced: SoldOrder = { ...historical, items: historical.items?.map((item) => ({ ...item, evaluatedPrice: 1500 })) };
  const custom = orderDraftFromSaved(priced);
  assert.ok(custom);
  assert.equal(custom.revenueOverridden, true);
  assert.equal(orderToForm(toggleOrderDraftGift(custom, 1)).revenue, '2000');
  assert.equal(orderDraftFromSaved({ ...historical, items: undefined }), null);
});
