import type { SaleQuoteCost, SoldOrder, SoldOrderInput, SoldOrderItem } from '@dessert-cost/shared';
import { calendarDateKey, isCalendarDate, parseCalendarDate, shiftCalendarDay } from './calendar.js';
import { parseDecimal, validateDecimalField } from './ingredient-form.js';

export type ProfitPeriod = 'order' | 'day' | 'week' | 'month';
export interface OrderFormValues { name: string; soldOn: string; revenue: string }
export type OrderCostSnapshot = Pick<SoldOrderInput, 'expenses' | 'laborCost' | 'items'>;
/** El importe cobrado puede completarse después de calcular el costo de la venta. */
export interface SoldOrderDraft extends Omit<SoldOrderInput, 'revenue'> {
  /** Identifica una edición; se mantiene al agregar cálculos para actualizar la misma venta. */
  orderId?: string;
  revenue: number | null;
  items: readonly SoldOrderItem[];
  /** Precios evaluados por cálculo; el cobro final sigue siendo único y editable. */
  quotePrices: readonly (number | null)[];
  formValues?: OrderFormValues;
  revenueOverridden?: boolean;
}
export interface OrderTotals { count: number; revenue: number; expenses: number; profit: number; laborCost: number | null; surplus: number | null; pendingLabor: number }
export interface ProfitGroup extends OrderTotals { key: string; orders: SoldOrder[] }

export function emptyOrderForm(): OrderFormValues {
  return { name: '', soldOn: calendarDateKey(new Date()), revenue: '' };
}

export function orderToForm(order: Omit<SoldOrderInput, 'revenue'> & { revenue: number | null; formValues?: OrderFormValues }): OrderFormValues {
  if (order.formValues) return { ...order.formValues };
  return { name: order.name, soldOn: order.soldOn, revenue: order.revenue === null ? '' : String(order.revenue) };
}

/** Recupera la composición histórica sin volver a calcular precios o costos del catálogo. */
export function orderDraftFromSaved(order: SoldOrder): SoldOrderDraft | null {
  if (!order.items?.length) return null;
  const items = order.items.map((item) => ({ ...item }));
  const quotePrices = items.map((item) => item.evaluatedPrice ?? null);
  const revenue = sumPaidQuotePrices(items, quotePrices);
  return { orderId: order.id, name: order.name, soldOn: order.soldOn, expenses: order.expenses, laborCost: order.laborCost, items, quotePrices, revenue,
    formValues: orderToForm(order), revenueOverridden: revenue === null || revenue !== order.revenue,
  };
}

/** Conserva los costos calculados o históricos; el formulario solo aporta los datos de la venta. */
export function orderInputFromForm(values: OrderFormValues, costs: OrderCostSnapshot): SoldOrderInput {
  const name = values.name.trim();
  if (!name || name.length > 120) throw new Error('Ingresá un nombre de pedido de entre 1 y 120 caracteres.');
  if (!isCalendarDate(values.soldOn)) throw new Error('Ingresá una fecha de venta válida.');
  const valid = validateDecimalField(values.revenue, 'el importe cobrado');
  if (valid !== true) throw new Error(valid);
  for (const value of [costs.expenses, ...(costs.laborCost === null ? [] : [costs.laborCost])]) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error('El pedido debe conservar costos válidos del cálculo de la venta.');
  }
  const snapshot = costs.items ? orderCostsFromItems(costs.items) : costs;
  if (snapshot.items) validateOrderPackaging(snapshot.items);
  const revenue = parseDecimal(values.revenue, 'el importe cobrado');
  if (orderIsOnlyGifts(snapshot.items) && revenue !== 0) throw new Error('Un pedido compuesto solo por regalos debe tener total cobrado cero.');
  return { name, soldOn: values.soldOn, revenue, expenses: snapshot.expenses, laborCost: snapshot.laborCost, ...(snapshot.items ? { items: snapshot.items.map((item) => ({ ...item })) } : {}) };
}

/** Transfiere una cotización completa sin redondear ni volver a pedir sus costos. */
export function orderDraftFromQuote(cost: SaleQuoteCost, recipeName: string, packagingName: string, revenue: number | null = null, packaging: Pick<SoldOrderItem, 'packagingCapacity' | 'packagingIncludedIn'> = {}): SoldOrderDraft {
  if (cost.isPartial || cost.laborCost === null) throw new Error('Completá los costos de la venta antes de agregarla como pedido.');
  const item: SoldOrderItem = { recipeName, packagingName, quantity: cost.requestedUnits, expenses: cost.quotedCost - cost.laborCost, laborCost: cost.laborCost, ...(revenue === null ? {} : { evaluatedPrice: revenue }), ...(packaging.packagingCapacity === undefined ? {} : { packagingCapacity: packaging.packagingCapacity }), ...(packaging.packagingIncludedIn === undefined ? {} : { packagingIncludedIn: packaging.packagingIncludedIn }) };
  return { name: `${cost.requestedUnits} cookies de ${recipeName} · ${packagingName}`.slice(0, 120), soldOn: calendarDateKey(new Date()), revenue, ...orderCostsFromItems([item]), items: [item], quotePrices: [revenue] };
}

export function orderCostsFromItems(items: readonly SoldOrderItem[]): OrderCostSnapshot {
  if (items.length === 0 || items.length > 100) throw new Error('El pedido debe tener entre 1 y 100 cálculos.');
  const expenses = items.reduce((sum, item) => sum + item.expenses, 0);
  const laborCost = items.reduce((sum, item) => sum + item.laborCost, 0);
  if (!Number.isFinite(expenses) || !Number.isFinite(laborCost)) throw new Error('Los costos totales del pedido deben ser finitos.');
  return { expenses, laborCost, items };
}

/** Los regalos también ocupan lugar en la misma caja. */
export function packagingSpaceLeft(items: readonly SoldOrderItem[], index: number): number {
  const owner = items[index];
  if (!owner || owner.packagingIncludedIn !== undefined || owner.packagingCapacity === undefined || !Number.isInteger(owner.packagingCapacity) || owner.packagingCapacity <= 0) {
    throw new Error('Elegí una caja propia de un ítem anterior con capacidad conocida.');
  }
  const used = owner.quantity + items.reduce((sum, item) => sum + (item.packagingIncludedIn === index ? item.quantity : 0), 0);
  return owner.packagingCapacity - used;
}

export function validateOrderPackaging(items: readonly SoldOrderItem[]): void {
  for (const [index, item] of items.entries()) {
    const parent = item.packagingIncludedIn;
    if (parent !== undefined) {
      if (item.packagingCapacity !== undefined || !Number.isInteger(parent) || parent < 0 || parent >= index) throw new Error('El packaging incluido debe referenciar una caja propia de un ítem anterior.');
      packagingSpaceLeft(items, parent);
    }
  }
  for (const [index, item] of items.entries()) {
    if (item.packagingCapacity === undefined) continue;
    const free = packagingSpaceLeft(items, index);
    if (free < 0) throw new Error(`La caja “${item.packagingName}” admite ${item.packagingCapacity} cookies y se asignaron ${item.packagingCapacity - free}. Elegí otra presentación.`);
  }
}

/** Guarda también campos todavía incompletos al volver a la calculadora. */
export function captureOrderDraft(draft: SoldOrderDraft, values: OrderFormValues): SoldOrderDraft {
  return { ...draft, formValues: { ...values }, revenueOverridden: draft.revenueOverridden || values.revenue !== (draft.revenue === null ? '' : String(draft.revenue)) };
}

export function orderIsOnlyGifts(items?: readonly SoldOrderItem[]): boolean {
  return Boolean(items?.length && items.every((item) => item.isGift));
}

function sumPaidQuotePrices(items: readonly SoldOrderItem[], quotePrices: readonly (number | null)[]): number | null {
  const paidPrices = quotePrices.filter((_price, index) => !items[index].isGift);
  return paidPrices.every((price) => price !== null) ? paidPrices.reduce<number>((sum, price) => sum + (price ?? 0), 0) : null;
}

function updateDraftItems(draft: SoldOrderDraft, items: readonly SoldOrderItem[], quotePrices: readonly (number | null)[]): SoldOrderDraft {
  const revenue = sumPaidQuotePrices(items, quotePrices);
  const revenueOverridden = !orderIsOnlyGifts(items) && draft.revenueOverridden;
  const formValues = draft.formValues ? { ...draft.formValues, revenue: revenueOverridden ? draft.formValues.revenue : revenue === null ? '' : String(revenue) } : undefined;
  return { ...draft, ...orderCostsFromItems(items), items, quotePrices, revenue, revenueOverridden, ...(formValues ? { formValues } : {}) };
}

/** Suma cálculos a una única venta, conservando cliente, fecha y cobro final personalizado. */
export function appendOrderDraft(draft: SoldOrderDraft, addition: SoldOrderDraft): SoldOrderDraft {
  const next = updateDraftItems(draft, [...draft.items, ...addition.items], [...draft.quotePrices, ...addition.quotePrices]);
  validateOrderPackaging(next.items);
  const name = draft.orderId ? draft.name : 'Pedido de cookies';
  return { ...next, name, ...(next.formValues ? { formValues: { ...next.formValues, name: next.formValues.name === draft.name ? name : next.formValues.name } } : {}) };
}

export function removeOrderDraftItem(draft: SoldOrderDraft, index: number): SoldOrderDraft {
  if (!Number.isInteger(index) || index < 0 || index >= draft.items.length) throw new Error('El cálculo no existe.');
  if (draft.items.some((item) => item.packagingIncludedIn === index)) throw new Error('Este packaging contiene otros ítems. Quitá primero los ítems incluidos en él.');
  const items = draft.items.filter((_item, position) => position !== index).map((item) => item.packagingIncludedIn !== undefined && item.packagingIncludedIn > index ? { ...item, packagingIncludedIn: item.packagingIncludedIn - 1 } : item);
  const next = updateDraftItems(draft, items, draft.quotePrices.filter((_price, position) => position !== index));
  validateOrderPackaging(next.items);
  return next;
}

/** Regalar elimina el precio de venta de la suma, pero conserva ingredientes, packaging y trabajo. */
export function toggleOrderDraftGift(draft: SoldOrderDraft, index: number): SoldOrderDraft {
  if (!Number.isInteger(index) || index < 0 || index >= draft.items.length) throw new Error('El cálculo no existe.');
  return updateDraftItems(draft, draft.items.map((item, position) => position === index ? { ...item, isGift: !item.isGift } : item), draft.quotePrices);
}

/** La ganancia incluye el trabajo propio; si falta valorarlo, el excedente permanece pendiente. */
export function totalOrders(orders: readonly SoldOrderInput[]): OrderTotals {
  const revenue = orders.reduce((sum, order) => sum + order.revenue, 0);
  const expenses = orders.reduce((sum, order) => sum + order.expenses, 0);
  const pendingLabor = orders.filter((order) => order.laborCost === null).length;
  const laborCost = pendingLabor ? null : orders.reduce((sum, order) => sum + (order.laborCost ?? 0), 0);
  const profit = revenue - expenses;
  return { count: orders.length, revenue, expenses, profit, laborCost, surplus: laborCost === null ? null : profit - laborCost, pendingLabor };
}

export function filterOrders(orders: readonly SoldOrder[], from: string, to: string): SoldOrder[] {
  return orders.filter((order) => (!from || order.soldOn >= from) && (!to || order.soldOn <= to))
    .sort((a, b) => b.soldOn.localeCompare(a.soldOn) || b.id.localeCompare(a.id));
}

/** Agrupa por fecha civil, sin convertir la venta a UTC. Cada semana empieza el lunes. */
export function groupOrders(orders: readonly SoldOrder[], period: ProfitPeriod): ProfitGroup[] {
  const groups = new Map<string, SoldOrder[]>();
  for (const order of filterOrders(orders, '', '')) {
    const key = period === 'order' ? order.id : period === 'month' ? order.soldOn.slice(0, 7) : period === 'week'
      ? shiftCalendarDay(order.soldOn, -(parseCalendarDate(order.soldOn).getDay() + 6) % 7) : order.soldOn;
    groups.set(key, [...(groups.get(key) ?? []), order]);
  }
  return [...groups].map(([key, items]) => ({ key, orders: items, ...totalOrders(items) }));
}
