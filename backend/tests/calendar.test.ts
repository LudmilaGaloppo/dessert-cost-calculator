import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { CalendarNote, CalendarNoteInput } from '@dessert-cost/shared';
import { createHttpTestApp } from './helpers/create-test-app.js';
import { createMemoryModel } from './helpers/memory-model.js';

test('la agenda valida días reales y permite crear, editar, fijar, mover y eliminar notas', async (context) => {
  const app = await createHttpTestApp({
    CalendarNote: createMemoryModel<CalendarNoteInput>('507f1f77bcf86cd799439090'),
    Supply: createMemoryModel('507f1f77bcf86cd799439011'), Recipe: createMemoryModel('507f1f77bcf86cd799439020'),
    Packaging: createMemoryModel('507f1f77bcf86cd799439030'), CostSettings: createMemoryModel('507f1f77bcf86cd799439040'), StickerSettings: createMemoryModel('507f1f77bcf86cd799439050'),
  });
  context.after(() => app.close());
  const address = (app.getHttpServer() as Server).address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api/notes`;
  const headers = { 'Content-Type': 'application/json' };
  const write = (body: unknown, path = '', method = 'POST') => fetch(url + path, { method, headers, body: JSON.stringify(body) });
  assert.deepEqual(await (await fetch(url)).json(), { notes: [] });
  const input: CalendarNoteInput = { title: ' Pasta de pistacho ', content: ' Preparar 400 g. ', date: '2026-11-30', color: 'sage', pinned: true };
  const created = await write({ ...input, ignored: 'extra' });
  assert.equal(created.status, 201);
  const { note } = await created.json() as { note: CalendarNote };
  assert.deepEqual(note, { ...input, title: 'Pasta de pistacho', content: 'Preparar 400 g.', id: '507f1f77bcf86cd799439090' });
  assert.deepEqual(await (await fetch(url)).json(), { notes: [note] });
  for (const date of ['2026-02-29', '2026-04-31', '2026-11-30T00:00:00Z', '0000-01-01', '', 20261130]) assert.equal((await write({ ...input, date })).status, 400);
  for (const invalid of [{ content: ' ' }, { content: 'x'.repeat(3001) }, { title: 'x'.repeat(121) }, { color: '#ffffff' }, { pinned: 'true' }, { content: null }, { color: null }, { pinned: null }]) assert.equal((await write({ ...input, ...invalid })).status, 400);
  assert.equal((await write({ ...input, date: '2024-02-29' })).status, 201);
  const generalResponse = await write({ content: 'Idea para una receta.' });
  assert.equal(generalResponse.status, 201);
  const { note: general } = await generalResponse.json() as { note: CalendarNote };
  assert.deepEqual(general, { id: general.id, title: '', content: 'Idea para una receta.', date: null, color: 'cream', pinned: false });
  const edited = await write({ ...note, date: null, color: 'blue', pinned: false }, `/${note.id}`, 'PUT');
  assert.equal(edited.status, 200);
  assert.deepEqual((await edited.json() as { note: CalendarNote }).note, { ...note, date: null, color: 'blue', pinned: false });
  assert.equal((await write({ pinned: true }, `/${note.id}`, 'PUT')).status, 400);
  assert.equal((await write(input, '/507f1f77bcf86cd799439099', 'PUT')).status, 404);
  assert.equal((await fetch(`${url}/invalid`, { method: 'DELETE' })).status, 400);
  assert.equal((await fetch(`${url}/${note.id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(`${url}/${note.id}`, { method: 'DELETE' })).status, 404);
});
