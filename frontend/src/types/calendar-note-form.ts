import type { NoteColor } from '@dessert-cost/shared';

export interface CalendarNoteFormValues {
  title: string;
  content: string;
  date: string;
  color: NoteColor;
  pinned: boolean;
}
