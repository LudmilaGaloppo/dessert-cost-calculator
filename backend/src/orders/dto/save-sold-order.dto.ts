import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsNotEmpty, IsNumber, IsPositive, IsString, MaxLength, Min, ValidateBy, ValidateIf, ValidateNested } from 'class-validator';
import type { SoldOrderInput, SoldOrderItem } from '@dessert-cost/shared';
import { trimText } from '../../common/validation.js';
import { isCalendarDate } from '../../calendar/calendar-date.js';

export class SoldOrderItemDto implements SoldOrderItem {
  @Transform(trimText)
  @IsString() @IsNotEmpty() @MaxLength(120)
  recipeName!: string;
  @Transform(trimText)
  @IsString() @IsNotEmpty() @MaxLength(120)
  packagingName!: string;
  @IsInt() @IsPositive()
  quantity!: number;
  @IsNumber() @Min(0)
  expenses!: number;
  @IsNumber() @Min(0)
  laborCost!: number;
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isGift?: boolean;
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt() @IsPositive()
  packagingCapacity?: number;
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt() @Min(0)
  packagingIncludedIn?: number;
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsNumber() @Min(0)
  evaluatedPrice?: number;
}

/** Los cálculos de cada variedad comparten un único pedido, cobro y fecha. */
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

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => SoldOrderItemDto)
  items?: SoldOrderItemDto[];
}
