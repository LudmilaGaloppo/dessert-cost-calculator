import type { CalendarNote, CalendarNoteInput, NoteColor } from '@dessert-cost/shared';
import type { CalendarNoteFormValues } from '../types/calendar-note-form.js';

export const noteColors: readonly { value: NoteColor; label: string }[] = [
  { value: 'cream', label: 'Crema' }, { value: 'rose', label: 'Rosa' },
  { value: 'sage', label: 'Verde' }, { value: 'blue', label: 'Celeste' },
];

export function isCalendarDate(value: string): boolean {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Usa el día local en lugar de toISOString(), que puede cambiarlo al convertirlo a UTC. */
export function calendarDateKey(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseCalendarDate(value: string): Date {
  if (!isCalendarDate(value)) throw new Error('Ingresá una fecha válida.');
  return new Date(`${value}T12:00:00`);
}

export function shiftCalendarDay(value: string, days: number): string {
  const date = parseCalendarDate(value);
  date.setDate(date.getDate() + days);
  return calendarDateKey(date);
}

export function shiftCalendarMonth(value: string, months: number): string {
  const date = parseCalendarDate(value.slice(0, 7) + '-01');
  date.setMonth(date.getMonth() + months);
  return calendarDateKey(date);
}

/** Seis semanas, desde el lunes; conserva las fechas de los días de meses vecinos. */
export function calendarMonthDays(value: string): { date: string; day: number; inMonth: boolean }[] {
  const first = parseCalendarDate(value.slice(0, 7) + '-01');
  const month = first.getMonth();
  first.setDate(1 - (first.getDay() + 6) % 7);
  return Array.from({ length: 42 }, () => {
    const item = { date: calendarDateKey(first), day: first.getDate(), inMonth: first.getMonth() === month };
    first.setDate(first.getDate() + 1);
    return item;
  });
}

export function emptyCalendarNoteForm(date: string | null): CalendarNoteFormValues {
  return { title: '', content: '', date: date ?? '', color: 'cream', pinned: false };
}

export function calendarNoteToForm(note: CalendarNoteInput): CalendarNoteFormValues {
  return { title: note.title, content: note.content, date: note.date ?? '', color: note.color, pinned: note.pinned };
}

export function calendarNoteInputFromForm(values: CalendarNoteFormValues): CalendarNoteInput {
  const title = values.title.trim();
  const content = values.content.trim();
  if (title.length > 120) throw new Error('El título admite hasta 120 caracteres.');
  if (!content || content.length > 3000) throw new Error('Escribí una nota de entre 1 y 3000 caracteres.');
  const date = values.date === '' ? null : values.date;
  if (date !== null && !isCalendarDate(date)) throw new Error('Ingresá una fecha válida.');
  if (!noteColors.some((item) => item.value === values.color)) throw new Error('Elegí un color válido.');
  if (typeof values.pinned !== 'boolean') throw new Error('Indicá si querés fijar la nota.');
  return { title, content, date, color: values.color, pinned: values.pinned };
}

/** Devuelve una copia ordenada, sin mezclar las notas generales con las del día. */
export function calendarNotesForDate(notes: readonly CalendarNote[], date: string | null): CalendarNote[] {
  return notes.filter((note) => note.date === date).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.title.localeCompare(b.title, 'es') || a.id.localeCompare(b.id));
}
