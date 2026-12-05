import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { SoldOrderInput } from '@dessert-cost/shared';
import { isCalendarDate } from '../calendar/calendar-date.js';

@Schema({ collection: 'sold_orders', timestamps: true, versionKey: false, bufferCommands: false })
export class SoldOrder implements SoldOrderInput {
  @Prop({ type: String, required: true, trim: true, maxlength: 120 })
  name!: string;
  @Prop({ type: String, required: true, validate: isCalendarDate, index: true })
  soldOn!: string;
  @Prop({ type: Number, required: true, min: 0 })
  revenue!: number;
  @Prop({ type: Number, required: true, min: 0 })
  expenses!: number;
  @Prop({ type: Number, default: null, min: 0 })
  laborCost!: number | null;
}

export const SoldOrderSchema = SchemaFactory.createForClass(SoldOrder);
