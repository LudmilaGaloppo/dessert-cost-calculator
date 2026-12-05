/** Venta realizada. Los importes totales quedan congelados, sin referencias al catálogo. */
export interface SoldOrderInput {
  name: string;
  soldOn: string;
  revenue: number;
  /** Ingredientes, energía, packaging, comisiones y otros gastos; excluye trabajo propio. */
  expenses: number;
  /** null indica que todavía falta valorar el trabajo propio. */
  laborCost: number | null;
}

export interface SoldOrder extends SoldOrderInput {
  id: string;
}
