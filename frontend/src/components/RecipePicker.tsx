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

const quickAccessLimit = 4;
const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

/** Busca en todo el catálogo y limita las tarjetas a cuatro favoritas como acceso rápido. */
export default function RecipePicker({ recipes, value, onChange, onFavoriteChange, disabled, loading, error }: RecipePickerProps) {
  const [savingId, setSavingId] = useState('');
  const [favoriteError, setFavoriteError] = useState('');
  const saving = useRef(false);
  const sorted = useMemo(() => [...recipes].sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)) || a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id)), [recipes]);
  const options = useMemo(() => sorted.map((recipe) => ({ value: recipe.id, label: recipe.name, color: recipe.color, isFavorite: recipe.isFavorite })), [sorted]);
  const favorites = sorted.filter((recipe) => recipe.isFavorite);
  const quickFavorites = favorites.slice(0, quickAccessLimit);
  const selected = sorted.find((recipe) => recipe.id === value);

  async function toggleFavorite(recipe: Recipe) {
    if (saving.current || disabled) return;
    saving.current = true; setSavingId(recipe.id); setFavoriteError('');
    try { await onFavoriteChange(recipe.id, !recipe.isFavorite); }
    catch (cause) { setFavoriteError(cause instanceof Error ? cause.message : 'No se pudo guardar la favorita. Volvé a intentar.'); }
    finally { saving.current = false; setSavingId(''); }
  }

  function favoriteButton(recipe: Recipe) {
    return <Button type="button" variant="ghost" className="recipe-favorite-button" aria-label={`${recipe.isFavorite ? 'Quitar de' : 'Agregar a'} favoritas: ${recipe.name}`} aria-pressed={Boolean(recipe.isFavorite)} aria-busy={savingId === recipe.id} disabled={disabled || Boolean(savingId)} onClick={() => void toggleFavorite(recipe)}>
      {savingId === recipe.id ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Star aria-hidden="true" />}
    </Button>;
  }

  return <fieldset className="sale-recipe-picker" aria-describedby="recipe-picker-help quote-recipe-error">
    <legend>1. Receta</legend>
    <p id="recipe-picker-help" className="section-help">Buscá por nombre o color, o tocá una de tus favoritas.</p>
    <div className="recipe-picker-search-heading">
      <label className="field" htmlFor="quote-recipe">Buscar receta</label><span>{recipes.length} guardadas</span>
    </div>
    <SearchableSelect id="quote-recipe" value={value} onChange={onChange} options={options} placeholder="Buscá por nombre o color" disabled={disabled || loading} invalid={Boolean(error)} describedBy="quote-recipe-error" />
    {error && <span id="quote-recipe-error" className="field-error" role="alert">{error}</span>}
    {favoriteError && <p className="error-message recipe-favorite-error" role="alert">{favoriteError}</p>}
    {selected && <Card className="recipe-selected-summary" style={recipeColorStyle(selected.color)} role="group" aria-label="Receta elegida">
      <div><span className="recipe-selected-status"><span className="recipe-color-dot" aria-hidden="true" /><Check aria-hidden="true" />Elegida</span><strong>{selected.name}</strong><span className="recipe-tile-yield">Rinde {decimal.format(selected.yieldQuantity)} {selected.yieldUnit === 'unit' ? 'unidades' : selected.yieldUnit}</span></div>
      {favoriteButton(selected)}
    </Card>}
    {loading ? <p className="section-help" role="status">Cargando recetas…</p> : <>
      {quickFavorites.length > 0 && <div className="recipe-quick-heading"><h3>Favoritas a mano</h3><span>{quickFavorites.length} de {favorites.length}</span></div>}
      <div className="recipe-tiles" role="group" aria-label="Favoritas para acceso rápido">{quickFavorites.map((recipe) => <Card key={recipe.id} className="recipe-tile" style={recipeColorStyle(recipe.color)} data-selected={recipe.id === value || undefined}>
        <Button type="button" variant="ghost" className="recipe-card-choice" aria-label={`Seleccionar receta: ${recipe.name}`} aria-pressed={recipe.id === value} disabled={disabled} onClick={() => onChange(recipe.id)}>
          <span className="recipe-tile-mark"><span className="recipe-color-dot" aria-hidden="true" />{recipe.id === value && <span><Check aria-hidden="true" />Elegida</span>}</span>
          <span className="recipe-tile-name">{recipe.name}</span>
          <span className="recipe-tile-yield">Rinde {decimal.format(recipe.yieldQuantity)} {recipe.yieldUnit === 'unit' ? 'unidades' : recipe.yieldUnit}</span>
        </Button>
        {favoriteButton(recipe)}
      </Card>)}</div>
      {!favorites.length && <p className="recipe-picker-empty">{recipes.length ? 'Elegí una receta en el buscador y tocá su estrella para tenerla a mano.' : 'Todavía no hay recetas. Creá la primera en la sección Recetas.'}</p>}
      {favorites.length > quickAccessLimit && <p className="section-help recipe-quick-help">Las demás favoritas también están en el buscador.</p>}
    </>}
  </fieldset>;
}
