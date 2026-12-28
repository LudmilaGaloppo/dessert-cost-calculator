import type { CSSProperties } from 'react';

export const recipeColors = [
  { value: '#be426c', label: 'Rosa' },
  { value: '#9a632c', label: 'Caramelo' },
  { value: '#d96d28', label: 'Naranja' },
  { value: '#a78413', label: 'Amarillo' },
  { value: '#398154', label: 'Verde' },
  { value: '#23868b', label: 'Turquesa' },
  { value: '#4777bd', label: 'Azul' },
  { value: '#8653b4', label: 'Violeta' },
] as const;

/** Usa tonos suaves en el fondo y mantiene el nombre con buen contraste. */
export function recipeColorStyle(color?: string | null): CSSProperties {
  const safeColor = color && /^#[0-9a-f]{6}$/i.test(color) ? color : '#8a7d85';
  return { '--recipe-color': safeColor, '--recipe-tint': safeColor + '14', '--recipe-outline': safeColor + '55' } as CSSProperties;
}

export function recipeColorLabel(color?: string | null): string {
  return color ? recipeColors.find((item) => item.value === color.toLowerCase())?.label ?? 'Personalizado' : 'Sin color';
}

/** Repite la misma marca visual en la ficha de una receta y en sus selectores. */
export function RecipeColorBadge({ color, name }: { color?: string | null; name: string }) {
  return <span className="recipe-color-badge" style={recipeColorStyle(color)}><span className="recipe-color-dot" aria-hidden="true" />{name}</span>;
}
