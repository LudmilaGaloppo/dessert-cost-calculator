import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { CalendarNoteInput, NoteColor } from '@dessert-cost/shared';
import { isCalendarDate } from './calendar-date.js';

@Schema({ collection: 'calendar_notes', timestamps: true, versionKey: false, bufferCommands: false })
export class CalendarNote implements CalendarNoteInput {
  @Prop({ type: String, default: '', trim: true, maxlength: 120 })
  title!: string;
  @Prop({ type: String, required: true, trim: true, maxlength: 3000 })
  content!: string;
  @Prop({ type: String, default: null, validate: (value: unknown) => value === null || isCalendarDate(value) })
  date!: string | null;
  @Prop({ type: String, required: true, enum: ['cream', 'rose', 'sage', 'blue'], default: 'cream' })
  color!: NoteColor;
  @Prop({ type: Boolean, required: true, default: false })
  pinned!: boolean;
}

export const CalendarNoteSchema = SchemaFactory.createForClass(CalendarNote);
