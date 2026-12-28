import { useMemo, useRef, useState } from 'react';
import type { Recipe } from '@dessert-cost/shared';
import { Check, LoaderCircle, Star } from 'lucide-react';
import SearchableSelect from './SearchableSelect';
import { recipeColorStyle } from './RecipeColor';
import { Button } from './ui/button';
import { Card } from './ui/card';

interface RecipePickerProps {
  recipes: readonly Recipe[];
  value: string;
  onChange(id: string): void;
  onFavoriteChange(id: string, isFavorite: boolean): Promise<void>;
  disabled: boolean;
  loading: boolean;
  error?: string;
}

const visibleLimit = 6;
const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

/** Selección directa por tarjetas; las favoritas se guardan independientemente de la venta. */
export default function RecipePicker({ recipes, value, onChange, onFavoriteChange, disabled, loading, error }: RecipePickerProps) {
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [savingId, setSavingId] = useState('');
  const [favoriteError, setFavoriteError] = useState('');
  const saving = useRef(false);
  const sorted = useMemo(() => [...recipes].sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)) || a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id)), [recipes]);
  const options = useMemo(() => sorted.map((recipe) => ({ value: recipe.id, label: recipe.name, color: recipe.color })), [sorted]);
  const favorites = sorted.filter((recipe) => recipe.isFavorite);
  const filtered = onlyFavorites ? favorites : sorted;
  const shown = expanded ? filtered : filtered.slice(0, visibleLimit);
  // Una selección desde la búsqueda también queda visible cuando el catálogo está contraído.
  const selected = filtered.find((recipe) => recipe.id === value);
  const visible = selected && !shown.includes(selected) ? [...shown.slice(0, visibleLimit - 1), selected] : shown;

  async function toggleFavorite(recipe: Recipe) {
    if (saving.current || disabled) return;
    saving.current = true; setSavingId(recipe.id); setFavoriteError('');
    try { await onFavoriteChange(recipe.id, !recipe.isFavorite); }
    catch (cause) { setFavoriteError(cause instanceof Error ? cause.message : 'No se pudo guardar la favorita. Volvé a intentar.'); }
    finally { saving.current = false; setSavingId(''); }
  }

  return <fieldset className="sale-recipe-picker" aria-describedby="recipe-picker-help quote-recipe-error">
    <legend>1. Receta</legend>
    <p id="recipe-picker-help" className="section-help">Tocá una receta para elegirla. Marcá con la estrella las que querés tener primero.</p>
    <div className="recipe-picker-filters" role="group" aria-label="Mostrar recetas">
      <Button type="button" variant={onlyFavorites ? 'ghost' : 'secondary'} aria-pressed={!onlyFavorites} disabled={disabled || loading} onClick={() => { setOnlyFavorites(false); setExpanded(false); }}>Todas <span>{recipes.length}</span></Button>
      <Button type="button" variant={onlyFavorites ? 'secondary' : 'ghost'} aria-pressed={onlyFavorites} disabled={disabled || loading} onClick={() => { setOnlyFavorites(true); setExpanded(false); }}><Star aria-hidden="true" />Favoritas <span>{favorites.length}</span></Button>
    </div>
    {loading ? <p className="section-help" role="status">Cargando recetas…</p> : <>
      <div className="recipe-tiles" role="group" aria-label="Recetas para la venta">{visible.map((recipe) => <Card key={recipe.id} className="recipe-tile" style={recipeColorStyle(recipe.color)} data-selected={recipe.id === value || undefined}>
        <Button type="button" variant="ghost" className="recipe-card-choice" aria-label={`Seleccionar receta: ${recipe.name}`} aria-pressed={recipe.id === value} disabled={disabled} onClick={() => onChange(recipe.id)}>
          <span className="recipe-tile-mark"><span className="recipe-color-dot" aria-hidden="true" />{recipe.id === value && <span><Check aria-hidden="true" />Elegida</span>}</span>
          <span className="recipe-tile-name">{recipe.name}</span>
          <span className="recipe-tile-yield">Rinde {decimal.format(recipe.yieldQuantity)} {recipe.yieldUnit === 'unit' ? 'unidades' : recipe.yieldUnit}</span>
        </Button>
        <Button type="button" variant="ghost" className="recipe-favorite-button" aria-label={`${recipe.isFavorite ? 'Quitar de' : 'Agregar a'} favoritas: ${recipe.name}`} aria-pressed={Boolean(recipe.isFavorite)} disabled={disabled || Boolean(savingId)} onClick={() => void toggleFavorite(recipe)}>
          {savingId === recipe.id ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Star aria-hidden="true" />}
        </Button>
      </Card>)}</div>
      {!filtered.length && <p className="recipe-picker-empty">{onlyFavorites ? 'Todavía no tenés favoritas. En «Todas», tocá la estrella de tus recetas más vendidas.' : 'Todavía no hay recetas. Creá la primera en la sección Recetas.'}</p>}
      {filtered.length > visibleLimit && <Button type="button" variant="link" className="recipe-picker-expand" disabled={disabled} aria-expanded={expanded} onClick={() => setExpanded((current) => !current)}>{expanded ? 'Mostrar menos' : `Ver todas las recetas (${filtered.length})`}</Button>}
    </>}
    {favoriteError && <p className="error-message recipe-favorite-error" role="alert">{favoriteError}</p>}
    <label className="field recipe-picker-search" htmlFor="quote-recipe">Buscar en todas tus recetas
      <SearchableSelect id="quote-recipe" value={value} onChange={onChange} options={options} placeholder="Buscá por nombre o color" disabled={disabled || loading} invalid={Boolean(error)} describedBy="quote-recipe-error" />
    </label>
    {error && <span id="quote-recipe-error" className="field-error" role="alert">{error}</span>}
  </fieldset>;
}
