import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsString, MaxLength, ValidateBy, ValidateIf } from 'class-validator';
import type { CalendarNoteInput, NoteColor } from '@dessert-cost/shared';
import { trimText } from '../../common/validation.js';
import { isCalendarDate } from '../calendar-date.js';

/** POST y PUT reciben la nota completa; una fecha null significa una nota general. */
export class SaveCalendarNoteDto implements CalendarNoteInput {
  @Transform(trimText)
  @IsString() @MaxLength(120)
  title = '';

  @Transform(trimText)
  @IsString() @IsNotEmpty() @MaxLength(3000)
  content!: string;

  @ValidateIf((_object, value: unknown) => value !== null)
  @ValidateBy({ name: 'isCalendarDate', validator: { validate: isCalendarDate } })
  date: string | null = null;

  @IsIn(['cream', 'rose', 'sage', 'blue'])
  color: NoteColor = 'cream';

  @IsBoolean()
  pinned = false;
}
