# Calendario y notas

La sección «Calendario» reúne una agenda mensual y un editor de notas con colores y notas fijadas.

## Recorrido de uso

1. Abrí «Calendario». Se selecciona el día actual según el calendario local del navegador.
2. Elegí un día para consultar sus notas. Cada celda indica cuántas notas tiene. Las semanas comienzan en lunes.
3. Escribí una nota en el formulario. El título es opcional y el contenido es obligatorio. Podés elegir un color y fijarla al principio de la lista de ese día.
4. Guardá la nota. Si cambiás su fecha, la agenda pasa al día de destino.
5. Para ideas generales, dejá la fecha vacía. Se consultan desde «Notas sin fecha».

Las flechas superiores cambian de mes y «Hoy» vuelve al día actual. Las flechas del teclado recorren los días cuando el calendario tiene el foco. Las notas se pueden editar, fijar, desfijar y eliminar. Eliminar requiere confirmación.

Cambiar de día, de mes, de nota o de sección con un borrador pendiente requiere confirmar que se descarten los cambios. Si falla una escritura, el formulario conserva el texto para reintentar. Las notas guardadas se recuperan desde MongoDB al volver a la sección o usar «Actualizar».

## Datos y reglas

El contrato se define en `shared/src/notes.d.ts` y se exporta desde el paquete compartido.

| Campo | Regla |
|---|---|
| `title` | Texto opcional de hasta 120 caracteres; se guarda vacío si no hay título |
| `content` | Texto obligatorio de hasta 3000 caracteres; se recortan espacios de los extremos |
| `date` | Día real en formato `YYYY-MM-DD` o `null` para notas generales |
| `color` | `cream`, `rose`, `sage` o `blue` |
| `pinned` | Booleano; las fijadas aparecen primero dentro de su día o del grupo sin fecha |

La fecha se guarda como texto sin hora. No se convierte a UTC al consultar un día, por lo que una nota del 30 de noviembre sigue perteneciendo a ese día. Se validan meses, días reales y años bisiestos tanto en frontend como en backend.

El color es una ayuda visual y no representa un estado o categoría. Fijar una nota cambia su orden en su lista; no la muestra en todos los días. Las notas no modifican los costos ni las recetas.

## API y persistencia

El módulo `backend/src/calendar` registra la colección `calendar_notes` en MongoDB.

| Método y ruta | Resultado |
|---|---|
| `GET /api/notes` | `{ notes }` con las notas guardadas |
| `POST /api/notes` | `{ note }` con identificador generado por MongoDB |
| `PUT /api/notes/:id` | Reemplaza los datos editables de la nota y devuelve `{ note }` |
| `DELETE /api/notes/:id` | Elimina la nota y responde HTTP 204 |

Los valores omitidos al crear una nota se completan con título vacío, fecha `null`, color crema y `pinned: false`. El contenido sigue siendo obligatorio. Una edición envía los datos completos; no usa un PATCH parcial.

Las notas son recordatorios escritos: no generan notificaciones, pedidos, reservas ni eventos recurrentes.

## Verificación

- `frontend/tests/calendar.test.ts`: fechas, cambio de mes/año, años bisiestos, formulario y orden de notas.
- `backend/tests/calendar.test.ts`: contrato HTTP, validación y CRUD.
- `backend/tests/integration/calendar.test.ts`: persistencia y lectura desde una segunda conexión, en una base temporal.
- `frontend/e2e/calendar.spec.ts`: navegación por teclado, creación, edición, cambio de fecha, eliminación, borradores y reintento de escrituras en escritorio y móvil.

