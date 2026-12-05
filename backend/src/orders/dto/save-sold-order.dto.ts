import { Transform } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsString, MaxLength, Min, ValidateBy, ValidateIf } from 'class-validator';
import type { SoldOrderInput } from '@dessert-cost/shared';
import { trimText } from '../../common/validation.js';
import { isCalendarDate } from '../../calendar/calendar-date.js';

/** POST y PUT reciben todos los importes de la venta, sin recalcular el catálogo. */
export class SaveSoldOrderDto implements SoldOrderInput {
  @Transform(trimText)
  @IsString() @IsNotEmpty() @MaxLength(120)
  name!: string;

  @ValidateBy({ name: 'isCalendarDate', validator: { validate: isCalendarDate } })
  soldOn!: string;

  @IsNumber() @Min(0)
  revenue!: number;

  @IsNumber() @Min(0)
  expenses!: number;

  @ValidateIf((_object, value: unknown) => value !== null)
  @IsNumber() @Min(0)
  laborCost!: number | null;
}
