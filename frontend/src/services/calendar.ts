import type { CalendarNote, CalendarNoteInput } from '@dessert-cost/shared';
import { request } from './request';

export async function listCalendarNotes(signal?: AbortSignal): Promise<CalendarNote[]> {
  return (await request<{ notes: CalendarNote[] }>('/api/notes', { signal })).notes;
}

export async function saveCalendarNote(input: CalendarNoteInput, id?: string): Promise<CalendarNote> {
  return (await request<{ note: CalendarNote }>(id ? `/api/notes/${encodeURIComponent(id)}` : '/api/notes', {
    method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  })).note;
}

export async function deleteCalendarNote(id: string): Promise<void> {
  await request<void>(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
