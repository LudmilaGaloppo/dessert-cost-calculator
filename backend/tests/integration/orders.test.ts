import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import type { SoldOrder, SoldOrderInput } from '@dessert-cost/shared';
import { createDatabaseTestApp } from '../helpers/create-test-app.js';
import { SoldOrder as OrderEntity, SoldOrderSchema } from '../../src/orders/sold-order.entity.js';
import { OrdersService } from '../../src/orders/orders.service.js';

test('MongoDB conserva los importes históricos y permite recuperar, editar y eliminar pedidos vendidos', async (context) => {
  const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/dessert_cost_calculator';
  const dbName = `dessert_cost_test_${randomUUID().replaceAll('-', '')}`;
  const connection = await mongoose.createConnection(uri, { dbName, serverSelectionTimeoutMS: 5000 }).asPromise();
  context.after(async () => {
    try { assert.match(connection.name, /^dessert_cost_test_[a-f0-9]{32}$/); await connection.dropDatabase(); }
    finally { await connection.close(); }
  });
  const app = await createDatabaseTestApp(uri, dbName);
  context.after(() => app.close());
  const address = (app.getHttpServer() as Server).address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api/orders`;
  const headers = { 'Content-Type': 'application/json' };
  const input: SoldOrderInput = { name: 'Caja de Ana', soldOn: '2026-12-05', revenue: 15000.5, expenses: 6000.25, laborCost: null };
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(input) });
  assert.equal(response.status, 201);
  const { order } = await response.json() as { order: SoldOrder };
  const second = await mongoose.createConnection(uri, { dbName, serverSelectionTimeoutMS: 5000 }).asPromise();
  try {
    const service = new OrdersService(second.model<OrderEntity>(OrderEntity.name, SoldOrderSchema));
    assert.deepEqual(await service.findAll(), [order]);
  } finally { await second.close(); }
  assert.equal((await fetch(url + '/' + order.id, { method: 'PUT', headers, body: JSON.stringify({ ...input, laborCost: 2000, soldOn: '2026-12-01' }) })).status, 200);
  const stored = await connection.collection('sold_orders').findOne({ name: input.name });
  assert.equal(stored?.laborCost, 2000);
  assert.equal(stored?.expenses, input.expenses);
  assert.equal(stored?.soldOn, '2026-12-01');
  assert.equal((await fetch(url + '/' + order.id, { method: 'DELETE' })).status, 204);
  assert.deepEqual(await (await fetch(url)).json(), { orders: [] });
  const items = [
    { recipeName: 'Triple choco', packagingName: 'Bolsa', quantity: 5, expenses: 100.25, laborCost: 500 },
    { recipeName: 'Chips', packagingName: 'Bolsa', quantity: 8, expenses: 240.5, laborCost: 800 },
    { recipeName: 'Pistacho', packagingName: 'Sin packaging / recipiente prestado', quantity: 3, expenses: 120.75, laborCost: 300, isGift: true },
  ];
  const multiResponse = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ ...input, items }) });
  assert.equal(multiResponse.status, 201);
  const { order: multi } = await multiResponse.json() as { order: SoldOrder };
  assert.equal(multi.expenses, 461.5);
  assert.equal(multi.laborCost, 1600);
  assert.deepEqual(multi.items, items);
  const third = await mongoose.createConnection(uri, { dbName, serverSelectionTimeoutMS: 5000 }).asPromise();
  try {
    const service = new OrdersService(third.model<OrderEntity>(OrderEntity.name, SoldOrderSchema));
    assert.deepEqual(await service.findAll(), [multi]);
  } finally { await third.close(); }
  assert.equal((await fetch(url + '/' + multi.id, { method: 'PUT', headers, body: JSON.stringify({ ...multi, name: 'Ana · pedido mixto', revenue: 20000 }) })).status, 200);
  const persisted = await connection.collection('sold_orders').findOne({ name: 'Ana · pedido mixto' });
  assert.deepEqual(persisted?.items, items);
  assert.equal(persisted?.expenses, 461.5);
  assert.equal(persisted?.laborCost, 1600);
  const sharedItems = [
    { recipeName: 'Pistacho', packagingName: 'Caja de 5', quantity: 3, expenses: 195, laborCost: 300, packagingCapacity: 5, evaluatedPrice: 1500 },
    { recipeName: 'Chips', packagingName: 'Caja de 5', quantity: 2, expenses: 40, laborCost: 200, packagingIncludedIn: 0, evaluatedPrice: 500 },
  ];
  const sharedResponse = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ ...input, items: sharedItems }) });
  assert.equal(sharedResponse.status, 201);
  const { order: shared } = await sharedResponse.json() as { order: SoldOrder };
  const fourth = await mongoose.createConnection(uri, { dbName, serverSelectionTimeoutMS: 5000 }).asPromise();
  try {
    const service = new OrdersService(fourth.model<OrderEntity>(OrderEntity.name, SoldOrderSchema));
    assert.deepEqual((await service.findAll()).find((order) => order.id === shared.id)?.items, sharedItems);
  } finally { await fourth.close(); }
  const sharedStored = await connection.collection('sold_orders').findOne({ _id: new mongoose.Types.ObjectId(shared.id) });
  assert.equal(sharedStored?.expenses, 235);
  assert.equal(sharedStored?.items[0].packagingCapacity, 5);
  assert.equal(sharedStored?.items[1].packagingIncludedIn, 0);
  assert.equal(sharedStored?.items[1].evaluatedPrice, 500);
  const giftEditResponse = await fetch(url + '/' + shared.id, { method: 'PUT', headers, body: JSON.stringify({ ...shared, revenue: 1500, items: [sharedItems[0], { ...sharedItems[1], isGift: true }] }) });
  assert.equal(giftEditResponse.status, 200);
  const { order: giftEdit } = await giftEditResponse.json() as { order: SoldOrder };
  assert.equal(giftEdit.id, shared.id);
  assert.equal(giftEdit.expenses, 235);
  const giftStored = await connection.collection('sold_orders').findOne({ _id: new mongoose.Types.ObjectId(shared.id) });
  assert.equal(giftStored?.items[1].isGift, true);
  assert.equal(giftStored?.items[1].evaluatedPrice, 500);
});
