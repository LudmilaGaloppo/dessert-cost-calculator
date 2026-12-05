import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { SoldOrder as OrderData } from '@dessert-cost/shared';
import { SoldOrder } from './sold-order.entity.js';
import type { SaveSoldOrderDto } from './dto/save-sold-order.dto.js';
import { validateOrderPackaging } from './order-packaging.js';

function toOrder(document: SoldOrder & { _id: { toString(): string } }): OrderData {
  return { id: document._id.toString(), name: document.name, soldOn: document.soldOn, revenue: document.revenue, expenses: document.expenses, laborCost: document.laborCost ?? null,
    ...(document.items ? { items: document.items.map(({ recipeName, packagingName, quantity, expenses, laborCost, isGift, packagingCapacity, packagingIncludedIn, evaluatedPrice }) => ({ recipeName, packagingName, quantity, expenses, laborCost, ...(isGift === undefined ? {} : { isGift }), ...(packagingCapacity === undefined ? {} : { packagingCapacity }), ...(packagingIncludedIn === undefined ? {} : { packagingIncludedIn }), ...(evaluatedPrice === undefined ? {} : { evaluatedPrice }) })) } : {}),
  };
}

/** Los totales del pedido se obtienen de sus líneas, sin consultar precios actuales. */
function withItemTotals(input: SaveSoldOrderDto): SaveSoldOrderDto {
  if (!input.items) return input;
  validateOrderPackaging(input.items);
  if (input.items.every((item) => item.isGift) && input.revenue !== 0) throw new BadRequestException('Un pedido compuesto solo por regalos debe tener total cobrado cero.');
  const expenses = input.items.reduce((sum, item) => sum + item.expenses, 0);
  const laborCost = input.items.reduce((sum, item) => sum + item.laborCost, 0);
  if (!Number.isFinite(expenses) || !Number.isFinite(laborCost)) throw new BadRequestException('Los costos totales del pedido deben ser finitos.');
  return { ...input, expenses, laborCost };
}

@Injectable()
export class OrdersService {
  constructor(@InjectModel(SoldOrder.name) private readonly orders: Model<SoldOrder>) {}

  async findAll(): Promise<OrderData[]> {
    return (await this.orders.find().sort({ soldOn: -1, _id: -1 }).lean().exec()).map(toOrder);
  }

  async create(input: SaveSoldOrderDto): Promise<OrderData> {
    return toOrder(await this.orders.create(withItemTotals(input)));
  }

  async update(id: string, input: SaveSoldOrderDto): Promise<OrderData> {
    let completeInput = input;
    if (input.items === undefined) {
      const previous = await this.orders.findOne({ _id: id }).lean().exec();
      if (!previous) throw new NotFoundException('El pedido no existe.');
      if (previous.items) completeInput = { ...input, items: previous.items };
    }
    const document = await this.orders.findByIdAndUpdate(id, { $set: withItemTotals(completeInput) }, { returnDocument: 'after', runValidators: true }).lean().exec();
    if (!document) throw new NotFoundException('El pedido no existe.');
    return toOrder(document);
  }

  async remove(id: string): Promise<void> {
    if (!await this.orders.findByIdAndDelete(id).lean().exec()) throw new NotFoundException('El pedido no existe.');
  }
}
