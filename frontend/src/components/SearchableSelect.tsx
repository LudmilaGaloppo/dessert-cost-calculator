import { useId } from 'react';
import { Star } from 'lucide-react';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from './ui/combobox';
import { InputGroupAddon } from './ui/input-group';
import { recipeColorLabel, recipeColorStyle } from './RecipeColor';

export interface SearchableOption { value: string; label: string; searchText?: string; color?: string | null; isFavorite?: boolean }
interface SearchableSelectProps {
  value: string; options: readonly SearchableOption[]; onChange(value: string): void;
  placeholder: string; emptyOption?: string; disabled?: boolean;
  invalid?: boolean; describedBy?: string; id?: string;
}

/** Normaliza mayúsculas y tildes para buscar nombres y detalles del catálogo. */
function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
}

/** Reutiliza el combobox de shadcn: flechas, Enter, Escape, foco y selección accesibles. */
export default function SearchableSelect({ value, options, onChange, placeholder, emptyOption, disabled = false, invalid = false, describedBy, id }: SearchableSelectProps) {
  const generatedId = useId();
  const items = emptyOption ? [{ value: '', label: emptyOption }, ...options] : [...options];
  const selected = items.find((item) => item.value === value) ?? null;
  const hasColors = options.some((item) => Boolean(item.color));
  return <div className="searchable-select" style={recipeColorStyle(selected?.color)} data-colored={Boolean(selected?.color) || undefined}>
    <Combobox<SearchableOption> items={items} value={selected}
    itemToStringLabel={(item) => item.label}
    onValueChange={(item) => { if (item) onChange(item.value); }}
    isItemEqualToValue={(item, selected) => item.value === selected.value}
    filter={(item, query) => normalizeSearch(item.label + ' ' + (item.searchText ?? '') + ' ' + (item.color ? recipeColorLabel(item.color) : '')).includes(normalizeSearch(query.trim()))}
    disabled={disabled}>
    <ComboboxInput id={id ?? generatedId} placeholder={placeholder} aria-invalid={invalid} aria-describedby={describedBy} disabled={disabled}>
      {selected?.color && <InputGroupAddon align="inline-start"><span className="recipe-color-dot" title={recipeColorLabel(selected.color)} aria-hidden="true" /></InputGroupAddon>}
    </ComboboxInput>
    <ComboboxContent><ComboboxEmpty>No encontramos coincidencias.</ComboboxEmpty>
      <ComboboxList>{(item: SearchableOption) => <ComboboxItem key={item.value} value={item} className={hasColors ? 'recipe-option' : undefined} style={hasColors ? recipeColorStyle(item.color) : undefined}>
        {hasColors && <span className="recipe-color-dot" title={recipeColorLabel(item.color)} aria-hidden="true" />}<span className="searchable-option-label">{item.label}</span>
        {item.isFavorite && <Star className="searchable-option-favorite" aria-hidden="true"><title>Favorita</title></Star>}
      </ComboboxItem>}</ComboboxList>
    </ComboboxContent>
  </Combobox></div>;
}
