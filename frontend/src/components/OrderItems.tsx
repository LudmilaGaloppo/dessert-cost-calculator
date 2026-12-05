import type { SoldOrderItem } from '@dessert-cost/shared';
import { Button } from './ui/button';
import { Gift } from 'lucide-react';

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

/** Desglose histórico de variedades y presentaciones de una única venta. */
export default function OrderItems({ items, onRemove, onToggleGift, disabled = false }: { items: readonly SoldOrderItem[]; onRemove?: (index: number) => void; onToggleGift?: (index: number) => void; disabled?: boolean }) {
  return <section className="order-items" aria-label="Composición del pedido"><h3>Contenido del pedido</h3><ul>{items.map((item, index) => <li key={index}>
    <div><strong>{item.quantity} cookies · {item.recipeName}</strong>{item.isGift && <span className="order-gift-badge"><Gift aria-hidden="true" />Regalo · Sin cargo</span>}<p>{item.packagingIncludedIn === undefined ? item.packagingName : `Incluido en ${item.packagingName} de ${items[item.packagingIncludedIn]?.recipeName ?? 'otro ítem'} (sin envase adicional)`} · Costo con trabajo: {pesos.format(item.expenses + item.laborCost)} · Costo sin trabajo: {pesos.format(item.expenses)}</p>
      {item.packagingCapacity !== undefined && <p>Capacidad de la caja: {item.quantity + items.reduce((sum, other) => sum + (other.packagingIncludedIn === index ? other.quantity : 0), 0)} / {item.packagingCapacity} cookies.</p>}
      {onRemove && items.some((other) => other.packagingIncludedIn === index) && <p>Otros ítems usan esta caja. Quitá primero los ítems incluidos para poder quitarla.</p>}
    </div>
    {(onRemove || onToggleGift) && <div className="order-item-actions">
      {onToggleGift && <Button type="button" variant={item.isGift ? 'default' : 'outline'} disabled={disabled} onClick={() => onToggleGift(index)} aria-pressed={Boolean(item.isGift)} aria-label={`Regalo para el cálculo ${index + 1}: ${item.recipeName}`}><Gift aria-hidden="true" />Regalo</Button>}
      {onRemove && <Button type="button" variant="ghost" disabled={disabled || items.length === 1 || items.some((other) => other.packagingIncludedIn === index)} onClick={() => onRemove(index)} aria-label={`Quitar cálculo ${index + 1}: ${item.recipeName}`}>Quitar</Button>}
    </div>}
  </li>)}</ul>{onToggleGift && <p className="section-help order-gift-help">Regalo marca todas las cookies de ese ítem como sin cargo. Sus costos y tu trabajo siguen incluidos en el pedido.</p>}</section>;
}
