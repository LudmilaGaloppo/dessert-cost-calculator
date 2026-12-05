import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { SoldOrderInput, SoldOrderItem as ItemData } from '@dessert-cost/shared';
import { isCalendarDate } from '../calendar/calendar-date.js';

@Schema({ _id: false })
export class SoldOrderItem implements ItemData {
  @Prop({ type: String, required: true, trim: true, maxlength: 120 })
  recipeName!: string;
  @Prop({ type: String, required: true, trim: true, maxlength: 120 })
  packagingName!: string;
  @Prop({ type: Number, required: true, min: 1, validate: Number.isInteger })
  quantity!: number;
  @Prop({ type: Number, required: true, min: 0 })
  expenses!: number;
  @Prop({ type: Number, required: true, min: 0 })
  laborCost!: number;
  @Prop({ type: Boolean, default: undefined })
  isGift?: boolean;
  @Prop({ type: Number, default: undefined, min: 1, validate: Number.isInteger })
  packagingCapacity?: number;
  @Prop({ type: Number, default: undefined, min: 0, validate: Number.isInteger })
  packagingIncludedIn?: number;
  @Prop({ type: Number, default: undefined, min: 0 })
  evaluatedPrice?: number;
}
const SoldOrderItemSchema = SchemaFactory.createForClass(SoldOrderItem);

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
  @Prop({ type: [SoldOrderItemSchema], default: undefined })
  items?: SoldOrderItem[];
}

export const SoldOrderSchema = SchemaFactory.createForClass(SoldOrder);
