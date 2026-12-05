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
});
