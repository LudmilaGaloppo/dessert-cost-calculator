import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import type { CalendarNote, CalendarNoteInput } from '@dessert-cost/shared';
import { createDatabaseTestApp } from '../helpers/create-test-app.js';
import { CalendarNote as NoteEntity, CalendarNoteSchema } from '../../src/calendar/calendar-note.entity.js';
import { CalendarService } from '../../src/calendar/calendar.service.js';

test('MongoDB conserva fecha, color y fijado y permite releer las notas desde otra conexión', async (context) => {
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
  const url = `http://127.0.0.1:${address.port}/api/notes`;
  const headers = { 'Content-Type': 'application/json' };
  const input: CalendarNoteInput = { title: 'Entrega', content: '12 cookies de pistacho.', date: '2026-11-30', color: 'rose', pinned: true };
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(input) });
  assert.equal(response.status, 201);
  const { note } = await response.json() as { note: CalendarNote };
  const secondConnection = await mongoose.createConnection(uri, { dbName, serverSelectionTimeoutMS: 5000 }).asPromise();
  try {
    const service = new CalendarService(secondConnection.model<NoteEntity>(NoteEntity.name, CalendarNoteSchema));
    assert.deepEqual(await service.findAll(), [note]);
  } finally { await secondConnection.close(); }
  assert.equal((await fetch(url + '/' + note.id, { method: 'PUT', headers, body: JSON.stringify({ ...input, date: null, pinned: false }) })).status, 200);
  const stored = await connection.collection('calendar_notes').findOne({ title: 'Entrega' });
  assert.equal(stored?.date, null);
  assert.equal(stored?.pinned, false);
  assert.equal((await fetch(url + '/' + note.id, { method: 'DELETE' })).status, 204);
  assert.deepEqual(await (await fetch(url)).json(), { notes: [] });
});
