import { BadRequestException } from '@nestjs/common';
import type { SoldOrderItem } from '@dessert-cost/shared';

/** Una caja se cobra en su línea de origen y admite el total de cookies, incluidos regalos. */
export function validateOrderPackaging(items: readonly SoldOrderItem[]): void {
  for (const [index, item] of items.entries()) {
    const parent = item.packagingIncludedIn;
    if (parent === undefined) continue;
    if (item.packagingCapacity !== undefined || !Number.isInteger(parent) || parent < 0 || parent >= index) {
      throw new BadRequestException('El packaging incluido debe referenciar una caja propia de un ítem anterior.');
    }
    const owner = items[parent];
    if (owner.packagingCapacity === undefined || owner.packagingIncludedIn !== undefined) {
      throw new BadRequestException('El ítem elegido no tiene una caja propia con capacidad conocida.');
    }
  }
  for (const [index, item] of items.entries()) {
    if (item.packagingCapacity === undefined) continue;
    const used = item.quantity + items.reduce((sum, other) => sum + (other.packagingIncludedIn === index ? other.quantity : 0), 0);
    if (used > item.packagingCapacity) throw new BadRequestException(`La caja “${item.packagingName}” admite ${item.packagingCapacity} cookies y se asignaron ${used}. Elegí otra presentación.`);
  }
}
