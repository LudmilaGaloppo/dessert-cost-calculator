/** Un cálculo de una variedad y presentación, conservado con los precios de la venta. */
export interface SoldOrderItem {
  recipeName: string;
  packagingName: string;
  quantity: number;
  expenses: number;
  laborCost: number;
}

/** Venta realizada. Los importes totales quedan congelados, sin referencias al catálogo. */
export interface SoldOrderInput {
  name: string;
  soldOn: string;
  revenue: number;
  /** Ingredientes, energía, packaging, comisiones y otros gastos; excluye trabajo propio. */
  expenses: number;
  /** null indica que todavía falta valorar el trabajo propio. */
  laborCost: number | null;
  /** Ausente en pedidos anteriores que solo conservan los totales. */
  items?: readonly SoldOrderItem[];
}

export interface SoldOrder extends SoldOrderInput {
  id: string;
}
