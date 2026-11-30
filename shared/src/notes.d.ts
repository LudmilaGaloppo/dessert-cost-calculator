export type NoteColor = 'cream' | 'rose' | 'sage' | 'blue';

// La fecha es un día del calendario local (YYYY-MM-DD), sin hora ni conversión a UTC.
export interface CalendarNoteInput {
  title: string;
  content: string;
  date: string | null;
  color: NoteColor;
  pinned: boolean;
}

export interface CalendarNote extends CalendarNoteInput {
  id: string;
}
