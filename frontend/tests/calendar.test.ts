import test from 'node:test';
import assert from 'node:assert/strict';
import type { CalendarNote } from '@dessert-cost/shared';
import { calendarDateKey, calendarMonthDays, calendarNoteInputFromForm, calendarNotesForDate, calendarNoteToForm, emptyCalendarNoteForm, isCalendarDate, shiftCalendarDay, shiftCalendarMonth } from '../src/utils/calendar.js';

test('el calendario empieza en lunes y cubre seis semanas con días de meses vecinos', () => {
  const days = calendarMonthDays('2026-11-30');
  assert.equal(days.length, 42);
  assert.deepEqual(days[0], { date: '2026-10-26', day: 26, inMonth: false });
  assert.deepEqual(days[41], { date: '2026-12-06', day: 6, inMonth: false });
  assert.equal(days.filter((day) => day.inMonth).length, 30);
  assert.equal(new Set(days.map((day) => day.date)).size, 42);
});

test('maneja años bisiestos y rechaza fechas normalizadas, horas y formatos ambiguos', () => {
  assert.equal(isCalendarDate('2024-02-29'), true);
  assert.equal(calendarMonthDays('2024-02-01').filter((day) => day.inMonth).length, 29);
  for (const date of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-00-01', '2026-1-01', '2026-11-30T00:00:00Z', '0000-01-01', '30/11/2026', '']) assert.equal(isCalendarDate(date), false, date);
});

test('la navegación cruza meses y años sin saltar febrero ni convertir el día local a UTC', () => {
  assert.equal(shiftCalendarMonth('2026-01-31', 1), '2026-02-01');
  assert.equal(shiftCalendarMonth('2026-12-30', 1), '2027-01-01');
  assert.equal(shiftCalendarMonth('2026-01-30', -1), '2025-12-01');
  assert.equal(shiftCalendarDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftCalendarDay('2024-03-01', -1), '2024-02-29');
  assert.equal(calendarDateKey(new Date(2026, 10, 30, 23, 59)), '2026-11-30');
});

test('el formulario conserva fechas como texto y permite notas generales sin título', () => {
  const form = { ...emptyCalendarNoteForm('2026-11-30'), title: ' Entregas ', content: ' Preparar 12 cookies. ' };
  const note = calendarNoteInputFromForm(form);
  assert.deepEqual(note, { title: 'Entregas', content: 'Preparar 12 cookies.', date: '2026-11-30', color: 'cream', pinned: false });
  assert.equal(calendarNoteToForm(note).date, '2026-11-30');
  assert.equal(calendarNoteInputFromForm({ ...form, date: '', title: '' }).date, null);
  assert.equal(calendarNoteToForm({ ...note, date: null }).date, '');
});

test('el formulario rechaza notas vacías, textos excesivos y fechas imposibles', () => {
  const form = { ...emptyCalendarNoteForm(null), content: 'Comprar pistachos.' };
  assert.throws(() => calendarNoteInputFromForm({ ...form, content: '  ' }), /nota/);
  assert.throws(() => calendarNoteInputFromForm({ ...form, content: 'x'.repeat(3001) }), /3000/);
  assert.throws(() => calendarNoteInputFromForm({ ...form, title: 'x'.repeat(121) }), /120/);
  assert.throws(() => calendarNoteInputFromForm({ ...form, date: '2026-02-31' }), /fecha/);
});

test('filtra por día, separa las notas generales y pone las fijadas primero sin mutar datos', () => {
  const base = { title: 'Entrega', content: 'Cookies', date: '2026-11-30', color: 'cream' as const, pinned: false };
  const notes: CalendarNote[] = [{ ...base, id: '1' }, { ...base, id: '2', title: 'Preparar', pinned: true }, { ...base, id: '3', date: null }, { ...base, id: '4', date: '2026-12-01' }];
  const before = structuredClone(notes);
  assert.deepEqual(calendarNotesForDate(notes, '2026-11-30').map((note) => note.id), ['2', '1']);
  assert.deepEqual(calendarNotesForDate(notes, null).map((note) => note.id), ['3']);
  assert.deepEqual(calendarNotesForDate(notes, '2027-01-01'), []);
  assert.deepEqual(notes, before);
});
