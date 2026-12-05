import type { ReactNode } from 'react';

const explanations = {
  total: 'Ingredientes + energía + packaging + remuneración por tu trabajo.',
  expenses: 'Ingredientes, energía y packaging. Es el costo total menos la remuneración por tu trabajo.',
  labor: 'Valor de tus horas de trabajo según la tarifa configurada. Este importe ya forma parte del costo total.',
  profit: 'Total cobrado menos los gastos sin tu trabajo. Incluye tu remuneración y el excedente.',
  surplus: 'Total cobrado menos el costo total, incluido tu trabajo. Es lo que queda después de cubrirlo todo; si es negativo, faltan cubrir costos.',
  revenue: 'Importe de la venta antes de descontar los gastos y tu remuneración.',
};

type CostConcept = keyof typeof explanations;

/** Mantiene las mismas definiciones junto a los importes del cálculo y del pedido. */
export default function CostExplanation({ concept }: { concept: CostConcept }) {
  return <small className="cost-explanation">{explanations[concept]}</small>;
}

export function ExplainedCostRow({ label, concept, value, negative = false }: { label: string; concept: CostConcept; value: ReactNode; negative?: boolean }) {
  return <div className="explained-cost-row"><dt>{label}</dt><dd className={negative ? 'profit-loss' : undefined}>{value}</dd><dd className="cost-row-help"><CostExplanation concept={concept} /></dd></div>;
}
