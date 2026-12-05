# Pedidos vendidos y ganancias

La sección **Ganancias** registra ventas realizadas, permite corregirlas o eliminarlas y muestra los resultados por pedido, día, semana o mes. No administra presupuestos pendientes ni estados de entrega.

## Registrar una venta

1. En **Packaging → Calcular una venta**, elegí receta, presentación y cantidad y calculá el costo. El botón **Nuevo pedido** de **Ganancias** abre esta misma calculadora.
2. Usá **Agregar como pedido vendido** junto al resultado. Solo se habilita cuando los costos están completos.
3. Confirmá el nombre del pedido o cliente, la fecha de venta y el total cobrado por todo el pedido. No se vuelven a cargar los gastos ni la remuneración: aparecen como un resumen de solo lectura, tomados del cálculo que acabás de hacer.
4. Revisá la ganancia y guardá el pedido vendido. Los importes quedan registrados para los resúmenes de **Ganancias**.

Si antes evaluaste un precio manual o sugerido, también podés usar su opción **Registrar venta**: el importe cobrado se completa con ese precio. Si partís directamente del costo, el cobro queda vacío para que ingreses el importe real. El traspaso prepara un borrador protegido contra cambios de sección: la venta se persiste al guardar el pedido.

Al editar un pedido guardado se pueden corregir su nombre, fecha y cobro. Los gastos y el trabajo conservan los valores históricos y no son campos editables. Los pedidos registrados anteriormente con trabajo pendiente mantienen ese dato pendiente, sin convertirlo en cero.

El alcance de los costos es el de la calculadora actual: ingredientes, energía, packaging y trabajo propio, para venta directa. El registro no agrega automáticamente comisiones, impuestos ni envíos.

## Cálculos

```text
Ganancia total para vos = total cobrado − gastos sin trabajo propio
Excedente después de remunerarte = ganancia total − remuneración por tu trabajo
```

La ganancia total incluye el dinero destinado a remunerar el trabajo propio, siguiendo la convención de la [simulación de precios](12-precio-de-venta.md). Un resultado negativo representa una pérdida. Si falta valorar el trabajo de algún pedido, la ganancia total sigue visible y el excedente de ese grupo o período queda pendiente.

Los resúmenes suman los importes de las ventas incluidas. Los cálculos mantienen la precisión y los importes se presentan en ARS con dos decimales.

## Fechas y períodos

- Se usa la fecha de venta ingresada, conservada como texto `AAAA-MM-DD`, sin convertirla a UTC.
- La vista inicial incluye todo el historial. Los filtros **Desde** y **Hasta** incluyen ambos extremos y admiten dejar uno abierto.
- Cada semana abarca de lunes a domingo, incluso cuando atraviesa un cambio de mes o año.
- Los meses corresponden al mes calendario de la fecha de venta.
- Al filtrar, cada grupo incluye solamente los pedidos dentro del rango, aunque el rango cubra una parte de la semana o del mes.
- Las agrupaciones permiten desplegar los pedidos y acceder a su edición o eliminación.

## Persistencia y API

El contrato `SoldOrderInput` contiene `name`, `soldOn`, `revenue`, `expenses` y `laborCost` (número no negativo o `null`). `SoldOrder` agrega `id`. Los importes se guardan como valores independientes de las recetas, insumos, envases y configuración. Actualizar sus precios no modifica ventas anteriores. Una corrección explícita del pedido sí actualiza los resúmenes.

La colección MongoDB es `sold_orders`. La API expone:

| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/api/orders` | `{ orders }`, por fecha descendente |
| POST | `/api/orders` | `{ order }` creado |
| PUT | `/api/orders/:id` | `{ order }` actualizado; requiere todos sus campos |
| DELETE | `/api/orders/:id` | `204` |

El servidor valida fechas reales, nombre de hasta 120 caracteres e importes numéricos no negativos. No acepta costos obligatorios faltantes ni convierte textos numéricos automáticamente. Las ganancias se derivan de los importes, no se aceptan como un campo calculado enviado por el cliente.

Las pruebas cubren pérdidas, trabajo pendiente y cero, rangos inclusivos, semanas entre años, CRUD HTTP, persistencia entre conexiones MongoDB y los recorridos de interfaz en escritorio y móvil.
