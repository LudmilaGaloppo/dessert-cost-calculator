import type { SoldOrder, SoldOrderInput } from '@dessert-cost/shared';
import { request } from './request';

export async function listOrders(signal?: AbortSignal): Promise<SoldOrder[]> {
  return (await request<{ orders: SoldOrder[] }>('/api/orders', { signal })).orders;
}

export async function saveOrder(input: SoldOrderInput, id?: string): Promise<SoldOrder> {
  return (await request<{ order: SoldOrder }>(id ? `/api/orders/${encodeURIComponent(id)}` : '/api/orders', {
    method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  })).order;
}

export async function deleteOrder(id: string): Promise<void> {
  await request<void>(`/api/orders/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
