import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ChevronDown, Pencil, Plus, RefreshCw, Trash2, TrendingUp } from 'lucide-react';
import type { SoldOrder } from '@dessert-cost/shared';
import { deleteOrder, listOrders, saveOrder } from '../services/orders';
import { captureOrderDraft, emptyOrderForm, filterOrders, groupOrders, orderDraftFromSaved, orderInputFromForm, orderIsOnlyGifts, orderToForm, removeOrderDraftItem, toggleOrderDraftGift, totalOrders, type OrderCostSnapshot, type OrderFormValues, type ProfitPeriod, type SoldOrderDraft } from '../utils/orders';
import OrderItems from '../components/OrderItems';
import CostExplanation, { ExplainedCostRow } from '../components/CostExplanation';
import { isCalendarDate, parseCalendarDate, shiftCalendarDay } from '../utils/calendar';
import { validateDecimalField } from '../utils/ingredient-form';
import { useUnsavedChanges } from '../components/UnsavedChanges';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../components/ui/alert-dialog';

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const dayFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFormat = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' });
const periods: { value: ProfitPeriod; label: string }[] = [
  { value: 'order', label: 'Por pedido' }, { value: 'day', label: 'Por día' },
  { value: 'week', label: 'Por semana' }, { value: 'month', label: 'Por mes' },
];

function periodLabel(key: string, period: ProfitPeriod): string {
  if (period === 'month') return monthFormat.format(parseCalendarDate(key + '-01'));
  if (period === 'week') {
    const end = shiftCalendarDay(key, 6);
    return `${dayFormat.format(parseCalendarDate(key))} al ${dayFormat.format(parseCalendarDate(isCalendarDate(end) ? end : '9999-12-31'))}`;
  }
  return dayFormat.format(parseCalendarDate(key));
}

export default function OrderProfits({ initialDraft, onStartOrder, onContinueOrder, onDraftFinished }: { initialDraft?: SoldOrderDraft | null; onStartOrder: () => void; onContinueOrder: (draft: SoldOrderDraft) => void; onDraftFinished: () => void }) {
  const [orders, setOrders] = useState<SoldOrder[]>([]);
  const [selectedId, setSelectedId] = useState(initialDraft?.orderId ?? '');
  const [period, setPeriod] = useState<ProfitPeriod>('order');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [importPending, setImportPending] = useState(Boolean(initialDraft));
  const [costs, setCosts] = useState<OrderCostSnapshot | null>(initialDraft ? { expenses: initialDraft.expenses, laborCost: initialDraft.laborCost, items: initialDraft.items } : null);
  const [draft, setDraft] = useState(initialDraft ?? null);
  const [orderToDelete, setOrderToDelete] = useState<SoldOrder | null>(null);
  const requestInProgress = useRef(false);
  const focusDraftOnLoad = useRef(Boolean(initialDraft));
  const form = useForm<OrderFormValues>({ defaultValues: initialDraft ? orderToForm(initialDraft) : emptyOrderForm() });
  const { register, handleSubmit, reset, watch, formState: { errors, isDirty } } = form;
  const confirmDiscard = useUnsavedChanges(isDirty || importPending, 'Pedido vendido', busy);
  const invalidRange = Boolean((from && !isCalendarDate(from)) || (to && !isCalendarDate(to)) || (from && to && from > to));
  const visible = invalidRange ? [] : filterOrders(orders, from, to);
  const totals = totalOrders(visible);
  const groups = groupOrders(visible, period);
  const onlyGifts = orderIsOnlyGifts(costs?.items);
  const hasGifts = Boolean(costs?.items?.some((item) => item.isGift));
  let preview: ReturnType<typeof totalOrders> | null = null;
  try { if (costs) preview = totalOrders([orderInputFromForm(watch(), costs)]); } catch { /* El resultado aparece al completar los datos de la venta. */ }

  useEffect(function loadOrders() {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(function focusImportedOrder() {
    if (loading || !loaded || !focusDraftOnLoad.current) return;
    focusDraftOnLoad.current = false;
    document.getElementById('order-name')?.focus();
  }, [loading, loaded]);

  async function refresh(signal?: AbortSignal) {
    setLoading(true); setError('');
    try {
      const saved = await listOrders(signal);
      if (!signal?.aborted) { setOrders(saved); setLoaded(true); }
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los pedidos.');
    } finally { if (!signal?.aborted) setLoading(false); }
  }

  function edit(order?: SoldOrder) {
    confirmDiscard(() => {
      setSelectedId(order?.id ?? ''); reset(order ? orderToForm(order) : emptyOrderForm());
      setCosts(order ? { expenses: order.expenses, laborCost: order.laborCost, items: order.items } : null);
      setDraft(order ? orderDraftFromSaved(order) : null); onDraftFinished();
      setImportPending(false); setError(''); setMessage('');
      requestAnimationFrame(() => document.getElementById('order-name')?.focus());
    });
  }

  async function save(values: OrderFormValues) {
    if (requestInProgress.current || !costs) return;
    requestInProgress.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const saved = await saveOrder(orderInputFromForm(values, costs), selectedId || undefined);
      setOrders((current) => [...current.filter((order) => order.id !== saved.id), saved]);
      setSelectedId(saved.id); reset(orderToForm(saved)); setImportPending(false);
      setCosts({ expenses: saved.expenses, laborCost: saved.laborCost, items: saved.items }); setDraft(orderDraftFromSaved(saved)); onDraftFinished();
      setMessage('Pedido guardado. Las ganancias ya están actualizadas.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo guardar el pedido.'); }
    finally { requestInProgress.current = false; setBusy(false); }
  }

  function updateComposition(next: SoldOrderDraft) {
    setDraft(next); setCosts({ expenses: next.expenses, laborCost: next.laborCost, items: next.items });
    reset(orderToForm(next)); setImportPending(true); setError(''); setMessage('');
  }

  function removeCalculation(index: number) {
    if (!draft) return;
    try { updateComposition(removeOrderDraftItem(captureOrderDraft(draft, form.getValues()), index)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo quitar el cálculo del pedido.'); }
  }

  function toggleGift(index: number) {
    if (draft) updateComposition(toggleOrderDraftGift(captureOrderDraft(draft, form.getValues()), index));
  }

  async function remove() {
    if (!orderToDelete || requestInProgress.current) return;
    requestInProgress.current = true; setBusy(true); setError(''); setMessage('');
    try {
      await deleteOrder(orderToDelete.id);
      setOrders((current) => current.filter((order) => order.id !== orderToDelete.id));
      if (selectedId === orderToDelete.id) { setSelectedId(''); reset(emptyOrderForm()); setImportPending(false); setCosts(null); setDraft(null); onDraftFinished(); }
      setOrderToDelete(null); setMessage('Pedido eliminado. Las ganancias ya están actualizadas.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo eliminar el pedido.'); }
    finally { requestInProgress.current = false; setBusy(false); }
  }

  function orderActions(order: SoldOrder) {
    return <div className="form-actions">
      <Button variant="ghost" disabled={busy || loading} aria-label={`Editar pedido: ${order.name}`} onClick={() => edit(order)}><Pencil aria-hidden="true" /></Button>
      <Button variant="ghost" disabled={busy || loading} aria-label={`Eliminar pedido: ${order.name}`} onClick={() => {
        const open = () => { setError(''); setOrderToDelete(order); };
        if (selectedId === order.id) confirmDiscard(open); else open();
      }}><Trash2 aria-hidden="true" /></Button>
    </div>;
  }

  return <main id="main" tabIndex={-1}>
    <div className="page-heading calendar-heading"><div><p className="eyebrow">PEDIDOS VENDIDOS</p><h1>Lo que ganás, a la vista.</h1><p>Registrá tus ventas y consultá cuánto te queda por pedido y por período.</p></div>
      <div className="form-actions"><Button variant="outline" disabled={busy || loading} onClick={() => void refresh()}><RefreshCw aria-hidden="true" />Actualizar</Button><Button disabled={busy || loading} onClick={onStartOrder}><Plus aria-hidden="true" />Nuevo pedido</Button></div>
    </div>
    {error && !orderToDelete && <p className="error-message" role="alert">{error}</p>}
    {message && <p className="save-message" role="status">{message}</p>}
    <div className="profits-layout">
      <section className="profits-report" aria-label="Ganancias de pedidos vendidos" aria-busy={loading}>
        <div className="catalog-card profits-filters">
          <div className="card-heading"><h2>Ganancias</h2><Button variant="ghost" onClick={() => { setFrom(''); setTo(''); }}>Todo el historial</Button></div>
          <div className="field-row"><label className="field">Desde<Input type="date" min="0001-01-01" max="9999-12-31" value={from} onChange={(event) => setFrom(event.target.value)} aria-invalid={invalidRange} aria-describedby="profit-range-help" /></label>
            <label className="field">Hasta<Input type="date" min="0001-01-01" max="9999-12-31" value={to} onChange={(event) => setTo(event.target.value)} aria-invalid={invalidRange} aria-describedby="profit-range-help" /></label></div>
          <p id="profit-range-help" className={invalidRange ? 'field-error' : 'decimal-help'} role={invalidRange ? 'alert' : undefined}>{invalidRange ? 'Revisá las fechas: «Desde» debe ser anterior o igual a «Hasta».' : 'Se usa la fecha de venta. Ambos días se incluyen; las semanas van de lunes a domingo.'}</p>
          <div className="profit-periods" role="group" aria-label="Agrupar ganancias">{periods.map((item) => <Button key={item.value} variant={period === item.value ? 'default' : 'outline'} aria-pressed={period === item.value} onClick={() => setPeriod(item.value)}>{item.label}</Button>)}</div>
        </div>
        {loading ? <p className="decimal-help" role="status">Cargando pedidos…</p> : loaded && !invalidRange && <>
          <dl className="profit-summary" aria-label="Totales del período">
            <div className="profit-summary-main"><dt>Ganancia total para vos<CostExplanation concept="profit" /></dt><dd className={totals.profit < 0 ? 'profit-loss' : ''}>{pesos.format(totals.profit)}</dd><small>{totals.count} {totals.count === 1 ? 'pedido vendido' : 'pedidos vendidos'}</small></div>
            <div><dt>Total cobrado<CostExplanation concept="revenue" /></dt><dd>{pesos.format(totals.revenue)}</dd></div>
            <div><dt>Gastos sin tu trabajo<CostExplanation concept="expenses" /></dt><dd>{pesos.format(totals.expenses)}</dd></div>
            <div><dt>Excedente después de remunerarte<CostExplanation concept="surplus" /></dt><dd className={totals.surplus !== null && totals.surplus < 0 ? 'profit-loss' : ''}>{totals.surplus === null ? 'Pendiente' : pesos.format(totals.surplus)}</dd></div>
          </dl>
          {totals.pendingLabor > 0 && <p className="section-help">Falta valorar tu trabajo en {totals.pendingLabor} {totals.pendingLabor === 1 ? 'pedido' : 'pedidos'}. La ganancia total ya puede verse; el excedente del período queda pendiente.</p>}
          {(from || to) && <p className="section-help">Los totales y cada grupo incluyen únicamente ventas dentro del rango elegido.</p>}
          {groups.length === 0 ? <div className="calendar-empty"><TrendingUp aria-hidden="true" /><h3>{orders.length ? 'No hay ventas en estas fechas.' : 'Tu primera venta empieza acá.'}</h3><p>{orders.length ? 'Ampliá el rango para consultar otros pedidos.' : 'Calculá el costo de una venta y agregala como pedido vendido para empezar a ver tus ganancias.'}</p></div> :
            <div className="profit-groups">{groups.map((group) => <article key={`${period}-${group.key}`} className="catalog-card profit-group" aria-label={period === 'order' ? group.orders[0].name : periodLabel(group.key, period)}>
              <details className="profit-group-details"><summary className="profit-group-summary">
                <div className="profit-group-heading"><div><h3>{period === 'order' ? group.orders[0].name : periodLabel(group.key, period)}</h3><p>{period === 'order' ? dayFormat.format(parseCalendarDate(group.orders[0].soldOn)) : `${group.count} ${group.count === 1 ? 'pedido' : 'pedidos'}`}</p></div>
                  <div className="profit-group-amount"><span>{group.profit < 0 ? 'Pérdida' : 'Ganancia total'}</span><strong className={group.profit < 0 ? 'profit-loss' : ''}>{pesos.format(group.profit)}</strong></div><ChevronDown className="profit-group-chevron" aria-hidden="true" /></div>
              </summary><div className="profit-group-content">
              <CostExplanation concept="profit" />
              <dl className="result-breakdown">
                <ExplainedCostRow label="Cobrado" concept="revenue" value={pesos.format(group.revenue)} />
                <ExplainedCostRow label="Gastos sin tu trabajo" concept="expenses" value={pesos.format(group.expenses)} />
                <ExplainedCostRow label="Tu remuneración (incluida en la ganancia)" concept="labor" value={group.laborCost === null ? 'Pendiente' : pesos.format(group.laborCost)} />
                <ExplainedCostRow label="Excedente después de remunerarte" concept="surplus" value={group.surplus === null ? 'Pendiente' : pesos.format(group.surplus)} negative={group.surplus !== null && group.surplus < 0} />
              </dl>
              {period === 'order' && group.orders[0].items && <OrderItems items={group.orders[0].items} />}
              {period === 'order' ? orderActions(group.orders[0]) : <details className="profit-order-details"><summary>Ver pedidos ({group.count})</summary>{group.orders.map((order) => <div key={order.id} className="profit-order-row"><div><strong>{order.name}</strong><p>{dayFormat.format(parseCalendarDate(order.soldOn))} · Ganancia: {pesos.format(order.revenue - order.expenses)}</p></div>{orderActions(order)}</div>)}</details>}
              </div></details>
            </article>)}</div>}
        </>}
      </section>
      {costs ? <form className="form-card profit-editor" aria-label="Registrar pedido vendido" onSubmit={handleSubmit(save)} onChange={() => { setError(''); setMessage(''); }} noValidate>
        <fieldset className="form-controls" disabled={busy || loading || !loaded}>
          <div className="card-heading"><h2>{selectedId ? 'Editar pedido vendido' : 'Registrar pedido vendido'}</h2></div>
          <p className="section-help">{selectedId ? draft ? 'Podés agregar o quitar productos y cambiar los regalos. Los productos existentes conservan sus costos históricos; los nuevos se calculan con los precios actuales.' : 'Podés corregir el nombre, la fecha y el cobro manteniendo los costos históricos de esta venta.' : 'El costo y tu remuneración ya vienen del cálculo de la venta. Solo confirmá el pedido, la fecha y cuánto cobraste.'}</p>
          {selectedId && !costs.items?.length && <p className="section-help">Este registro anterior no conserva el detalle por producto. Podés corregir nombre, fecha y cobro manteniendo sus costos históricos.</p>}
          {costs.items && <OrderItems items={costs.items} disabled={busy || loading} onRemove={draft ? removeCalculation : undefined} onToggleGift={draft ? toggleGift : undefined} />}
          {draft && <div className="order-add-calculation"><Button type="button" variant="outline" disabled={draft.items.length >= 100} onClick={() => onContinueOrder(captureOrderDraft(draft, form.getValues()))}><Plus aria-hidden="true" />Agregar otro sabor</Button><p className="section-help">Podés elegir una presentación propia o incluir el siguiente sabor en una caja de este pedido. Los envases y stickers compartidos se cuentan una sola vez.</p></div>}
          <label className="field">Pedido o cliente<Input id="order-name" {...register('name', { validate: (value) => (value.trim().length > 0 && value.trim().length <= 120) || 'Ingresá un nombre de entre 1 y 120 caracteres.' })} aria-invalid={Boolean(errors.name)} aria-describedby="order-name-error" placeholder="Por ejemplo, caja de cookies · Ana" /></label>
          {errors.name && <span id="order-name-error" className="field-error" role="alert">{errors.name.message}</span>}
          <label className="field price-field">Fecha de venta<Input type="date" min="0001-01-01" max="9999-12-31" {...register('soldOn', { validate: (value) => isCalendarDate(value) || 'Ingresá una fecha de venta válida.' })} aria-invalid={Boolean(errors.soldOn)} aria-describedby="order-date-error" /></label>
          {errors.soldOn && <span id="order-date-error" className="field-error" role="alert">{errors.soldOn.message}</span>}
          <label className="field price-field">Total cobrado (ARS)<Input {...register('revenue', { validate: (value) => validateDecimalField(value, 'el importe cobrado') })} readOnly={onlyGifts} inputMode="decimal" aria-invalid={Boolean(errors.revenue)} aria-describedby={`order-revenue-error${selectedId && draft ? ' order-edit-revenue-help' : ''}${hasGifts ? ' order-gifts-help' : ''}`} /></label>
          {selectedId && draft && <p id="order-edit-revenue-help" className="section-help profit-field-help">{draft.revenueOverridden ? 'Se conserva el cobro total registrado porque fue personalizado o no hay precios evaluados por producto. Revisá el importe final después de agregar, quitar o regalar productos.' : 'El cobro se actualiza con los precios evaluados de los productos que cobrás. Podés ajustarlo manualmente antes de guardar.'}</p>}
          {hasGifts && <p id="order-gifts-help" className="section-help profit-field-help">{onlyGifts ? 'Todo el pedido es un regalo: el cobro es $0. Sus gastos y tu trabajo siguen incluidos en los costos.' : 'Los regalos son sin cargo y sus costos siguen incluidos. Se excluyen de la suma de precios evaluados. Si ingresaste un total manual, revisá que corresponda únicamente a los productos que cobrás.'}</p>}
          {costs.items && costs.items.length > 1 && <p className="section-help profit-field-help">Importe final por todo el pedido, con sus {costs.items.length} cálculos.</p>}
          {errors.revenue && <span id="order-revenue-error" className="field-error" role="alert">{errors.revenue.message}</span>}
          <p className="decimal-help">Podés usar coma o punto decimal, sin separador de miles.</p>
          <section className="order-saved-costs" aria-label={selectedId ? 'Costos guardados del pedido' : 'Costos calculados de la venta'}><h3>{selectedId ? 'Costos de esta venta' : 'Ya calculado para este pedido'}</h3>
            <dl className="result-breakdown">
              <ExplainedCostRow label="Costo total, incluido tu trabajo" concept="total" value={costs.laborCost === null ? 'Parcial' : pesos.format(costs.expenses + costs.laborCost)} />
              <ExplainedCostRow label="Gastos sin tu trabajo" concept="expenses" value={pesos.format(costs.expenses)} />
              <ExplainedCostRow label="Tu remuneración (incluida en el costo)" concept="labor" value={costs.laborCost === null ? 'Pendiente' : pesos.format(costs.laborCost)} />
            </dl>
            <p className="section-help">Estos importes se conservan al guardar, aunque después cambien tus precios.</p>
          </section>
          {preview && <div className="profit-preview" aria-live="polite"><p>Ganancia de este pedido</p><CostExplanation concept="profit" /><strong className={preview.profit < 0 ? 'profit-loss' : ''}>{pesos.format(preview.profit)}</strong>
            <div className="profit-preview-surplus"><p>Excedente después de remunerarte</p><CostExplanation concept="surplus" /><strong className={preview.surplus !== null && preview.surplus < 0 ? 'profit-loss' : ''}>{preview.surplus === null ? 'Pendiente de valorar tu trabajo' : pesos.format(preview.surplus)}</strong></div>
          </div>}
          <div className="form-actions editor-actions"><Button type="submit">{busy ? 'Guardando…' : selectedId ? 'Guardar cambios' : 'Guardar pedido vendido'}</Button><Button type="button" variant="outline" onClick={() => edit()}>Cerrar</Button></div>
        </fieldset>
      </form> : <aside className="catalog-card profit-editor"><h2>Del cálculo al pedido</h2><p className="section-help">Usá la misma calculadora de venta: elegí receta, presentación y cantidad. Después, agregá el resultado como pedido vendido.</p><p className="section-help">Los gastos y tu remuneración se completan automáticamente. Solo confirmás la fecha y el importe cobrado.</p><Button disabled={busy || loading} onClick={onStartOrder}>Calcular una venta</Button></aside>}
    </div>
    <section className="scope-note"><h2>Cómo se calcula tu ganancia</h2><p>Ganancia total para vos = total cobrado − gastos sin tu trabajo. El excedente descuenta también tu remuneración. Registrá aquí únicamente ventas realizadas, con sus costos completos, para que cada período refleje tus pedidos vendidos.</p></section>
    <AlertDialog open={orderToDelete !== null} onOpenChange={(open) => { if (!open && !busy) { setOrderToDelete(null); setError(''); } }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>¿Eliminar el pedido vendido?</AlertDialogTitle><AlertDialogDescription>Se eliminará «{orderToDelete?.name}» y se descontarán sus importes de todos los resúmenes. Esta acción no se puede deshacer.</AlertDialogDescription></AlertDialogHeader>
        {error && <p className="error-message" role="alert">{error}</p>}
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Conservar pedido</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(event) => { event.preventDefault(); void remove(); }}>Eliminar pedido</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>;
}
