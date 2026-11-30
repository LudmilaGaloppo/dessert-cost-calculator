import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useForm } from 'react-hook-form';
import { CalendarDays, ChevronLeft, ChevronRight, NotebookPen, Pencil, Pin, PinOff, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { CalendarNote } from '@dessert-cost/shared';
import type { CalendarNoteFormValues } from '../types/calendar-note-form';
import { calendarDateKey, calendarMonthDays, calendarNoteInputFromForm, calendarNotesForDate, calendarNoteToForm, emptyCalendarNoteForm, isCalendarDate, noteColors, parseCalendarDate, shiftCalendarDay, shiftCalendarMonth } from '../utils/calendar';
import { deleteCalendarNote, listCalendarNotes, saveCalendarNote } from '../services/calendar';
import { useUnsavedChanges } from '../components/UnsavedChanges';
import { EditorStatus } from '../components/RecordDetails';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../components/ui/alert-dialog';

const monthFormatter = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' });
const dayFormatter = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function CalendarNotes() {
  const today = calendarDateKey(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(today);
  const [month, setMonth] = useState(today.slice(0, 7) + '-01');
  const [notes, setNotes] = useState<CalendarNote[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [noteToDelete, setNoteToDelete] = useState<CalendarNote | null>(null);
  const requestInProgress = useRef(false);
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<CalendarNoteFormValues>({ defaultValues: emptyCalendarNoteForm(today) });
  const confirmDiscard = useUnsavedChanges(isDirty, 'Nota', busy);
  const days = calendarMonthDays(month);
  const visibleNotes = calendarNotesForDate(notes, selectedDate);
  const noteCounts = new Map<string, number>();
  for (const note of notes) if (note.date) noteCounts.set(note.date, (noteCounts.get(note.date) ?? 0) + 1);
  const monthLabel = monthFormatter.format(parseCalendarDate(month));
  const scopeLabel = selectedDate ? dayFormatter.format(parseCalendarDate(selectedDate)) : 'Notas sin fecha';
  const focusedDay = selectedDate && days.some((day) => day.date === selectedDate) ? selectedDate : month;

  useEffect(function loadNotes() {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, []);

  function clearFeedback() { setError(''); setMessage(''); }

  async function refresh(signal?: AbortSignal, discardDraft = false) {
    setLoading(true); clearFeedback();
    try {
      const saved = await listCalendarNotes(signal);
      if (signal?.aborted) return;
      setNotes(saved);
      if (discardDraft) { reset(emptyCalendarNoteForm(selectedDate)); setSelectedId(''); }
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las notas.');
    } finally { if (!signal?.aborted) setLoading(false); }
  }

  function selectDay(date: string | null, focusDay = false) {
    confirmDiscard(() => {
      setSelectedDate(date);
      if (date) setMonth(date.slice(0, 7) + '-01');
      setSelectedId(''); reset(emptyCalendarNoteForm(date)); clearFeedback();
      if (focusDay && date) requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-calendar-date="${date}"]`)?.focus());
    });
  }

  function dayKeyDown(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = shiftCalendarDay(date, offset);
    if (isCalendarDate(next)) selectDay(next, true);
  }

  function editNote(note?: CalendarNote) {
    confirmDiscard(() => {
      setSelectedId(note?.id ?? '');
      reset(note ? calendarNoteToForm(note) : emptyCalendarNoteForm(selectedDate));
      clearFeedback();
      requestAnimationFrame(() => document.getElementById('calendar-note-content')?.focus());
    });
  }

  async function save(values: CalendarNoteFormValues) {
    if (requestInProgress.current) return;
    requestInProgress.current = true; setBusy(true); clearFeedback();
    try {
      const input = calendarNoteInputFromForm(values);
      const saved = await saveCalendarNote(input, selectedId || undefined);
      setNotes((current) => [...current.filter((note) => note.id !== saved.id), saved]);
      setSelectedId(saved.id); setSelectedDate(saved.date);
      if (saved.date) setMonth(saved.date.slice(0, 7) + '-01');
      reset(calendarNoteToForm(saved)); setMessage('Nota guardada.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo guardar la nota.'); }
    finally { requestInProgress.current = false; setBusy(false); }
  }

  async function togglePinned(note: CalendarNote) {
    if (requestInProgress.current) return;
    requestInProgress.current = true; setBusy(true); clearFeedback();
    try {
      const saved = await saveCalendarNote({ title: note.title, content: note.content, date: note.date, color: note.color, pinned: !note.pinned }, note.id);
      setNotes((current) => current.map((item) => item.id === saved.id ? saved : item));
      if (selectedId === saved.id) reset(calendarNoteToForm(saved));
      setMessage(saved.pinned ? 'Nota fijada al principio de la lista.' : 'La nota ya no está fijada.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo actualizar la nota.'); }
    finally { requestInProgress.current = false; setBusy(false); }
  }

  async function removeNote() {
    if (!noteToDelete || requestInProgress.current) return;
    requestInProgress.current = true; setBusy(true); clearFeedback();
    try {
      await deleteCalendarNote(noteToDelete.id);
      setNotes((current) => current.filter((note) => note.id !== noteToDelete.id));
      if (selectedId === noteToDelete.id) { setSelectedId(''); reset(emptyCalendarNoteForm(selectedDate)); }
      setNoteToDelete(null); setMessage('Nota eliminada.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo eliminar la nota.'); }
    finally { requestInProgress.current = false; setBusy(false); }
  }

  return <main id="main" tabIndex={-1}>
    <div className="page-heading calendar-heading"><div><p className="eyebrow">CALENDARIO Y NOTAS</p><h1>Tu agenda, a mano.</h1><p>Organizá tus elaboraciones, entregas e ideas. Un día a la vez.</p></div>
      <div className="form-actions"><Button variant="outline" disabled={busy || loading} onClick={() => confirmDiscard(() => void refresh(undefined, true))}><RefreshCw aria-hidden="true" />Actualizar</Button><Button disabled={busy || loading} onClick={() => editNote()}><Plus aria-hidden="true" />Nueva nota</Button></div>
    </div>
    {error && !noteToDelete && <p className="error-message" role="alert">{error}</p>}
    {message && <p className="save-message" role="status">{message}</p>}
    <div className="calendar-layout">
      <div className="calendar-main">
        <section className="catalog-card calendar-card" aria-label="Calendario mensual" aria-busy={loading}>
          <div className="calendar-toolbar"><h2 id="calendar-month" aria-live="polite">{monthLabel}</h2><div className="form-actions">
            <Button variant="ghost" aria-label="Mes anterior" disabled={busy || loading || month === '0001-01-01'} onClick={() => selectDay(shiftCalendarMonth(month, -1))}><ChevronLeft aria-hidden="true" /></Button>
            <Button variant="outline" disabled={busy || loading} onClick={() => selectDay(today)}>Hoy</Button>
            <Button variant="ghost" aria-label="Mes siguiente" disabled={busy || loading || month === '9999-12-01'} onClick={() => selectDay(shiftCalendarMonth(month, 1))}><ChevronRight aria-hidden="true" /></Button>
          </div></div>
          <p className="section-help">Elegí un día para ver o agregar sus notas. Los indicadores muestran cuántas tiene.</p>
          <table className="calendar-grid" aria-labelledby="calendar-month"><thead><tr>{weekdays.map((day) => <th key={day} scope="col">{day}</th>)}</tr></thead><tbody>
            {Array.from({ length: 6 }, (_, week) => <tr key={week}>{days.slice(week * 7, week * 7 + 7).map((day) => {
              const count = noteCounts.get(day.date) ?? 0;
              const valid = isCalendarDate(day.date);
              return <td key={day.date}><button type="button" data-calendar-date={day.date} className={`calendar-day${day.inMonth ? '' : ' calendar-day-outside'}`} aria-label={valid ? `${dayFormatter.format(parseCalendarDate(day.date))}, ${count} ${count === 1 ? 'nota' : 'notas'}` : 'Fecha fuera de rango'} aria-pressed={selectedDate === day.date} aria-current={day.date === today ? 'date' : undefined} tabIndex={focusedDay === day.date ? 0 : -1} disabled={busy || loading || !valid} onClick={() => selectDay(day.date)} onKeyDown={(event) => dayKeyDown(event, day.date)}>
                <span className="calendar-day-number">{day.day}</span>{count > 0 && <span className="calendar-note-count" aria-hidden="true">{count}<span className="calendar-count-word"> {count === 1 ? 'nota' : 'notas'}</span></span>}
              </button></td>;
            })}</tr>)}
          </tbody></table>
          <div className="calendar-footer"><span><span className="calendar-today-dot" />Hoy</span><Button variant={selectedDate === null ? 'secondary' : 'ghost'} aria-pressed={selectedDate === null} disabled={busy || loading} onClick={() => selectDay(null)}><NotebookPen aria-hidden="true" />Notas sin fecha ({notes.filter((note) => note.date === null).length})</Button></div>
        </section>
        <section className="calendar-day-notes" aria-labelledby="selected-day-heading">
          <div className="card-heading"><h2 id="selected-day-heading" className="calendar-date-heading">{scopeLabel}</h2><span className="calendar-total">{visibleNotes.length} {visibleNotes.length === 1 ? 'nota' : 'notas'}</span></div>
          {loading ? <p role="status" className="section-help">Cargando notas…</p> : visibleNotes.length === 0 ? <div className="calendar-empty"><CalendarDays aria-hidden="true" /><h3>{selectedDate ? 'Un día por organizar.' : 'Tus ideas también tienen su lugar.'}</h3><p>{selectedDate ? 'Agregá una nota para recordar una elaboración, una entrega o una compra.' : 'Guardá aquí lo que querés tener a mano, aunque todavía no tenga fecha.'}</p></div> : <div className="calendar-notes-grid">{visibleNotes.map((note) => <article className="calendar-note" data-color={note.color} aria-label={note.title || 'Nota sin título'} key={note.id}>
            {note.pinned && <span className="calendar-pin-label"><Pin aria-hidden="true" />Fijada</span>}
            {note.title && <h3>{note.title}</h3>}<p className="calendar-note-content">{note.content}</p>
            <div className="calendar-note-actions"><Button variant="ghost" disabled={busy || loading} aria-label={`${note.pinned ? 'Desfijar' : 'Fijar'} nota: ${note.title || 'Sin título'}`} onClick={() => selectedId === note.id ? confirmDiscard(() => void togglePinned(note)) : void togglePinned(note)}>{note.pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}</Button>
              <Button variant="ghost" disabled={busy || loading} aria-label={`Editar nota: ${note.title || 'Sin título'}`} onClick={() => editNote(note)}><Pencil aria-hidden="true" />Editar</Button>
              <Button variant="ghost" disabled={busy || loading} aria-label={`Eliminar nota: ${note.title || 'Sin título'}`} onClick={() => { clearFeedback(); setNoteToDelete(note); }}><Trash2 aria-hidden="true" /></Button></div>
          </article>)}</div>}
        </section>
      </div>
      <aside className="calendar-editor"><form className="form-card" aria-label="Editar nota" onSubmit={handleSubmit(save)} onChange={clearFeedback} noValidate><fieldset className="form-controls" disabled={busy || loading}>
        <div className="card-heading"><h2>{selectedId ? 'Editar nota' : 'Nueva nota'}</h2><NotebookPen aria-hidden="true" /></div>
        <EditorStatus editing saved={Boolean(selectedId)} dirty={isDirty} />
        <label className="field">Título (opcional)<Input {...register('title', { maxLength: { value: 120, message: 'Usá hasta 120 caracteres.' } })} placeholder="Preparar pasta de pistacho" aria-invalid={Boolean(errors.title)} aria-describedby="note-title-error" />{errors.title && <span id="note-title-error" role="alert" className="field-error">{errors.title.message}</span>}</label>
        <label className="field price-field" htmlFor="calendar-note-content">Nota<Textarea id="calendar-note-content" {...register('content', { validate: (value) => Boolean(value.trim()) || 'Escribí una nota.', maxLength: { value: 3000, message: 'Usá hasta 3000 caracteres.' } })} rows={6} placeholder="Anotá lo que necesitás recordar…" aria-invalid={Boolean(errors.content)} aria-describedby="note-content-error" />{errors.content && <span id="note-content-error" role="alert" className="field-error">{errors.content.message}</span>}</label>
        <label className="field price-field">Fecha (opcional)<Input type="date" min="0001-01-01" max="9999-12-31" {...register('date', { validate: (value) => value === '' || isCalendarDate(value) || 'Ingresá una fecha válida.' })} aria-invalid={Boolean(errors.date)} aria-describedby="note-date-help note-date-error" />{errors.date && <span id="note-date-error" role="alert" className="field-error">{errors.date.message}</span>}</label>
        <p id="note-date-help" className="section-help">Dejá la fecha vacía para guardarla en «Notas sin fecha».</p>
        <fieldset className="note-color-picker"><legend>Color</legend><div>{noteColors.map((color) => <label key={color.value} data-color={color.value}><input type="radio" value={color.value} {...register('color')} /><span>{color.label}</span></label>)}</div></fieldset>
        <label className="note-pin-field"><input type="checkbox" {...register('pinned')} /><Pin aria-hidden="true" />Fijar al principio de la lista</label>
        <div className="form-actions editor-actions"><Button type="submit">{busy ? 'Guardando…' : 'Guardar nota'}</Button><Button type="button" variant="outline" onClick={() => confirmDiscard(() => {
          const saved = notes.find((note) => note.id === selectedId);
          reset(saved ? calendarNoteToForm(saved) : emptyCalendarNoteForm(selectedDate)); clearFeedback();
        })}>Cancelar</Button></div>
      </fieldset></form></aside>
    </div>
    <AlertDialog open={noteToDelete !== null} onOpenChange={(open) => { if (!open && !busy) { setNoteToDelete(null); setError(''); } }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>¿Eliminar esta nota?</AlertDialogTitle><AlertDialogDescription>Se eliminará «{noteToDelete?.title || 'Nota sin título'}». Esta acción no se puede deshacer.</AlertDialogDescription></AlertDialogHeader>
        {error && <p className="field-error" role="alert">{error}</p>}
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Conservar nota</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={() => void removeNote()}>{busy ? 'Eliminando…' : 'Eliminar nota'}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>;
}
