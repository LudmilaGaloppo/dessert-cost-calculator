import IngredientCalculator from './pages/IngredientCalculator';
import RecipeEditor from './pages/RecipeEditor';
import { useState } from 'react';
import PackagingCalculator from './pages/PackagingCalculator';
import CalendarNotes from './pages/CalendarNotes';
import OrderProfits from './pages/OrderProfits';
import { appendOrderDraft, type SoldOrderDraft } from './utils/orders';
import { Button } from './components/ui/button';
import { useNavigationGuard } from './components/UnsavedChanges';

/** Navega entre las secciones y protege los formularios antes de desmontarlos. */
export default function App() {
  const [page, setPage] = useState<'supplies' | 'recipes' | 'packaging' | 'calendar' | 'profits'>('supplies');
  const [orderDraft, setOrderDraft] = useState<SoldOrderDraft | null>(null);
  const { requestDiscard, busy } = useNavigationGuard();
  /** Cambia de pantalla después de resolver los cambios pendientes y anuncia el nuevo contenido. */
  function navigate(next: typeof page) {
    if (next === page) return;
    requestDiscard(() => { setOrderDraft(null); setPage(next); requestAnimationFrame(() => document.getElementById('main')?.focus()); });
  }
  function openDraft() {
    setPage('profits'); requestAnimationFrame(() => document.getElementById('main')?.focus());
  }
  function addCalculation(addition: SoldOrderDraft) {
    setOrderDraft((current) => current ? appendOrderDraft(current, addition) : addition);
    openDraft();
  }
  return <>
    <a href="#main" className="skip-link">Ir al contenido</a>
    <header className="topbar">
      <a className="brand" href="#main"><span className="brand-mark" aria-hidden="true">dc</span><span>Desserts Cost</span></a>
      <nav className="page-nav" aria-label="Secciones">
        <Button variant="ghost" disabled={busy} aria-current={page === 'supplies' ? 'page' : undefined} onClick={() => navigate('supplies')}>Insumos</Button>
        <Button variant="ghost" disabled={busy} aria-current={page === 'recipes' ? 'page' : undefined} onClick={() => navigate('recipes')}>Recetas</Button>
        <Button variant="ghost" disabled={busy} aria-current={page === 'packaging' ? 'page' : undefined} onClick={() => navigate('packaging')}>Packaging</Button>
        <Button variant="ghost" disabled={busy} aria-current={page === 'calendar' ? 'page' : undefined} onClick={() => navigate('calendar')}>Calendario</Button>
        <Button variant="ghost" disabled={busy} aria-current={page === 'profits' ? 'page' : undefined} onClick={() => navigate('profits')}>Ganancias</Button>
      </nav>
    </header>
    {page === 'supplies' ? <IngredientCalculator /> : page === 'recipes' ? <RecipeEditor /> : page === 'packaging' ? <PackagingCalculator onRecordSale={addCalculation} pendingOrder={orderDraft} onReturnToOrder={openDraft} /> : page === 'calendar' ? <CalendarNotes /> : <OrderProfits initialDraft={orderDraft} onStartOrder={() => navigate('packaging')} onContinueOrder={(draft) => { setOrderDraft(draft); setPage('packaging'); requestAnimationFrame(() => document.getElementById('main')?.focus()); }} onDraftFinished={() => setOrderDraft(null)} />}
  </>;
}
