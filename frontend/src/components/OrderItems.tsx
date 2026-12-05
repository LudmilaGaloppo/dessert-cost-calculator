import type { SoldOrderItem } from '@dessert-cost/shared';
import { Button } from './ui/button';

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

/** Desglose histórico de variedades y presentaciones de una única venta. */
export default function OrderItems({ items, onRemove, disabled = false }: { items: readonly SoldOrderItem[]; onRemove?: (index: number) => void; disabled?: boolean }) {
  return <section className="order-items" aria-label="Composición del pedido"><h3>Contenido del pedido</h3><ul>{items.map((item, index) => <li key={index}>
    <div><strong>{item.quantity} cookies · {item.recipeName}</strong><p>{item.packagingName} · Costo con trabajo: {pesos.format(item.expenses + item.laborCost)}</p></div>
    {onRemove && <Button type="button" variant="ghost" disabled={disabled || items.length === 1} onClick={() => onRemove(index)} aria-label={`Quitar cálculo ${index + 1}: ${item.recipeName}`}>Quitar</Button>}
  </li>)}</ul></section>;
}
