import test from 'node:test';
import assert from 'node:assert/strict';
import type { SaleQuoteCost, SoldOrder } from '@dessert-cost/shared';
import { filterOrders, groupOrders, orderDraftFromQuote, orderInputFromForm, orderToForm, totalOrders } from '../src/utils/orders.js';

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
  const draft = orderDraftFromQuote(cost, '6 cookies · Bolsa');
  assert.equal(draft.revenue, null);
  assert.equal(orderToForm(draft).revenue, '');
  assert.deepEqual({ expenses: draft.expenses, laborCost: draft.laborCost }, { expenses: 120, laborCost: 600 });
  const saved = orderInputFromForm({ ...orderToForm(draft), revenue: '2000' }, draft);
  assert.equal(totalOrders([saved]).profit, 1880);
  assert.equal(totalOrders([saved]).surplus, 1280);
  assert.equal(orderDraftFromQuote(cost, 'Pedido', 0).revenue, 0);
  assert.equal(orderDraftFromQuote(cost, 'Pedido', 2000).revenue, 2000);
  const fractional = orderDraftFromQuote({ ...cost, quotedCost: 721.123456 }, 'Pedido');
  assert.equal(fractional.expenses, 721.123456 - 600);
  assert.equal(orderDraftFromQuote({ ...cost, laborCost: 0 }, 'Pedido').expenses, 720);
  assert.throws(() => orderDraftFromQuote({ ...cost, isPartial: true }, 'Pedido'));
  assert.throws(() => orderDraftFromQuote({ ...cost, laborCost: null }, 'Pedido'));
  assert.deepEqual(cost, original);
});
