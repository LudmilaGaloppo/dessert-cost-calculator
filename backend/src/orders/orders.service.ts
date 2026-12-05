import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { SoldOrder as OrderData } from '@dessert-cost/shared';
import { SoldOrder } from './sold-order.entity.js';
import type { SaveSoldOrderDto } from './dto/save-sold-order.dto.js';

function toOrder(document: SoldOrder & { _id: { toString(): string } }): OrderData {
  return { id: document._id.toString(), name: document.name, soldOn: document.soldOn, revenue: document.revenue, expenses: document.expenses, laborCost: document.laborCost ?? null };
}

@Injectable()
export class OrdersService {
  constructor(@InjectModel(SoldOrder.name) private readonly orders: Model<SoldOrder>) {}

  async findAll(): Promise<OrderData[]> {
    return (await this.orders.find().sort({ soldOn: -1, _id: -1 }).lean().exec()).map(toOrder);
  }

  async create(input: SaveSoldOrderDto): Promise<OrderData> {
    return toOrder(await this.orders.create(input));
  }

  async update(id: string, input: SaveSoldOrderDto): Promise<OrderData> {
    const document = await this.orders.findByIdAndUpdate(id, { $set: input }, { returnDocument: 'after', runValidators: true }).lean().exec();
    if (!document) throw new NotFoundException('El pedido no existe.');
    return toOrder(document);
  }

  async remove(id: string): Promise<void> {
    if (!await this.orders.findByIdAndDelete(id).lean().exec()) throw new NotFoundException('El pedido no existe.');
  }
}
