import type { SaleQuoteCost, SoldOrder, SoldOrderInput } from '@dessert-cost/shared';
import { calendarDateKey, isCalendarDate, parseCalendarDate, shiftCalendarDay } from './calendar.js';
import { parseDecimal, validateDecimalField } from './ingredient-form.js';

export type ProfitPeriod = 'order' | 'day' | 'week' | 'month';
export interface OrderFormValues { name: string; soldOn: string; revenue: string }
export type OrderCostSnapshot = Pick<SoldOrderInput, 'expenses' | 'laborCost'>;
/** El importe cobrado puede completarse después de calcular el costo de la venta. */
export interface SoldOrderDraft extends Omit<SoldOrderInput, 'revenue'> { revenue: number | null }
export interface OrderTotals { count: number; revenue: number; expenses: number; profit: number; laborCost: number | null; surplus: number | null; pendingLabor: number }
export interface ProfitGroup extends OrderTotals { key: string; orders: SoldOrder[] }

export function emptyOrderForm(): OrderFormValues {
  return { name: '', soldOn: calendarDateKey(new Date()), revenue: '' };
}

export function orderToForm(order: SoldOrderDraft): OrderFormValues {
  return { name: order.name, soldOn: order.soldOn, revenue: order.revenue === null ? '' : String(order.revenue) };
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
  return { name, soldOn: values.soldOn, revenue: parseDecimal(values.revenue, 'el importe cobrado'), expenses: costs.expenses, laborCost: costs.laborCost };
}

/** Transfiere una cotización completa sin redondear ni volver a pedir sus costos. */
export function orderDraftFromQuote(cost: SaleQuoteCost, name: string, revenue: number | null = null): SoldOrderDraft {
  if (cost.isPartial || cost.laborCost === null) throw new Error('Completá los costos de la venta antes de agregarla como pedido.');
  return { name: name.slice(0, 120), soldOn: calendarDateKey(new Date()), revenue, expenses: cost.quotedCost - cost.laborCost, laborCost: cost.laborCost };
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
