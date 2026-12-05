# Pedidos vendidos y ganancias

La sección **Ganancias** registra ventas realizadas, permite corregirlas o eliminarlas y muestra los resultados por pedido, día, semana o mes. No administra presupuestos pendientes ni estados de entrega.

## Registrar una venta

1. En **Packaging → Calcular una venta**, elegí receta, presentación y cantidad y calculá el costo. El botón **Nuevo pedido** de **Ganancias** abre esta misma calculadora.
2. Usá **Agregar como pedido vendido** junto al resultado. Solo se habilita cuando los costos están completos.
3. Confirmá el nombre del pedido o cliente, la fecha de venta y el total cobrado por todo el pedido. No se vuelven a cargar los gastos ni la remuneración: aparecen como un resumen de solo lectura, tomados del cálculo que acabás de hacer.
4. Revisá la ganancia y guardá el pedido vendido. Los importes quedan registrados para los resúmenes de **Ganancias**.

Si antes evaluaste un precio manual o sugerido, también podés usar su opción **Registrar venta**: el importe cobrado se completa con ese precio. Si partís directamente del costo, el cobro queda vacío para que ingreses el importe real. El traspaso prepara un borrador protegido contra cambios de sección: la venta se persiste al guardar el pedido.

Al editar un pedido guardado se pueden corregir su nombre, fecha, cobro y contenido: agregar productos, quitarlos y cambiar regalos. Los costos de cada producto existente conservan sus valores históricos; los productos nuevos se calculan con los precios actuales. Los gastos y el trabajo se obtienen de esas líneas y no son campos manuales. Los registros anteriores sin detalle por producto conservan la edición de metadatos y sus costos históricos, incluido el trabajo pendiente.

El alcance de los costos es el de la calculadora actual: ingredientes, energía, packaging y trabajo propio, para venta directa. El registro no agrega automáticamente comisiones, impuestos ni envíos.

## Un pedido con varios sabores

Un cálculo representa una variedad, cantidad y presentación, no un pedido independiente. Por ejemplo, 5 cookies de triple choco, 8 de chips y 3 de pistacho pueden formar una sola venta al mismo cliente:

1. Calculá la primera variedad y usá **Agregar como pedido vendido**.
2. En el borrador, completá el cliente y la fecha y elegí **Agregar otro sabor**.
3. En la calculadora verás el pedido en preparación y su costo acumulado. Calculá la siguiente variedad y usá **Agregar al pedido en preparación**. También podés agregarla desde un precio manual o sugerido.
4. Repetí hasta completar el pedido. Cada línea conserva receta, cantidad, presentación, gastos y remuneración calculados.
5. Confirmá el **total cobrado por todo el pedido** y guardá una sola vez. Los resúmenes cuentan una venta, independientemente de la cantidad de líneas.

Al pasar entre borrador y calculadora se conservan los datos ingresados, aunque todavía estén incompletos. **Volver al pedido** permite regresar sin agregar otro cálculo; si hay una simulación sin agregar, se pide confirmación antes de descartarla y se conserva el pedido en preparación.

Los gastos y la remuneración totales son la suma de los cálculos agregados. Cada línea puede usar una presentación propia o incluirse en una caja ya calculada en otra línea. Antes de guardar se puede quitar una línea y se actualizan los totales; el pedido debe conservar al menos una y admite hasta 100 cálculos.

Si todos los cálculos tienen un precio evaluado, el cobro se completa con la suma de esos precios. Si falta alguno, queda vacío para ingresar el total real. Un cobro total personalizado se conserva al agregar o quitar variedades. Los precios individuales sirven para preparar ese cobro, mientras que la venta guarda un único importe final.

El pedido permanece como borrador durante esta composición. Los costos históricos de cada variedad se guardan junto con la venta, y pueden consultarse después de recargar la aplicación. Las ventas anteriores sin desglose siguen siendo compatibles.

## Corregir un pedido guardado

1. Desplegá el pedido en **Ganancias** y tocá **Editar**.
2. En **Contenido del pedido**, usá **Quitar** o **Regalo** para corregir los ítems. **Agregar otro sabor** abre la calculadora y permite sumar productos al mismo pedido guardado, incluso con packaging compartido.
3. Al volver, se conservan el cliente, la fecha, el identificador y los cambios pendientes. Revisá la composición y el total cobrado.
4. Tocá **Guardar cambios** para actualizar esa venta. No se crea un pedido adicional. Los resúmenes se actualizan después de guardar.

Los ítems anteriores conservan nombres, costos, remuneración, regalos y capacidades históricas. Solo los productos que se agregan se calculan con el catálogo vigente. Las reglas de capacidad y de eliminación de una caja utilizada por otros ítems siguen aplicándose.

Los cambios en el contenido también se protegen al cerrar el editor o cambiar de sección. Cancelar o descartar mantiene la venta original; un fallo al guardar conserva la composición corregida para reintentar.

Los precios evaluados por ítem se guardan en `evaluatedPrice` cuando se dispone de ellos. Si el cobro registrado coincide con la suma de los productos cobrados, se recalcula al agregar, quitar o regalar productos. Si había un cobro personalizado o faltan precios individuales en un pedido anterior, se conserva el cobro registrado y se pide revisarlo. No se deducen precios individuales a partir del costo ni se reparte arbitrariamente el cobro anterior. Un pedido compuesto solo por regalos siempre requiere cobro cero.

## Varios sabores en una misma caja

Para un pedido de 3 cookies de pistacho y 2 de chips en una sola caja de cinco:

1. Calculá las 3 de pistacho con la caja elegida y agregalas al pedido. Ese cálculo incluye una caja y sus stickers.
2. Elegí **Agregar otro sabor** y seleccioná las cookies de chips.
3. En **Presentación**, elegí **Incluido en otro packaging del pedido**. En **Packaging del pedido**, elegí la caja de las de pistacho; se indica cuántos lugares quedan libres.
4. Calculá las 2 de chips y agregalas al pedido. Este cálculo incluye producción y trabajo, con cero envases y stickers adicionales.

La opción aparece cuando el borrador tiene una caja propia con capacidad conocida. Si hay varias, se puede elegir cuál usar. Se conserva la capacidad que tenía la caja cuando se calculó, sin releerla del catálogo para modificar pedidos anteriores. Los envases individuales no son cajas compartidas.

La capacidad se comprueba sumando las cookies de la línea original y de todos los ítems incluidos, también los regalos. Si no entran, hay que elegir otra presentación o reducir la cantidad. La API valida la misma restricción al guardar.

En el contenido y el historial se muestra qué ítem aporta la caja y cuántas cookies la ocupan. No se puede quitar la línea que aporta una caja mientras otros ítems la usen: hay que quitar primero esos ítems. Quitar otra línea conserva las referencias de las cajas compartidas.

`SoldOrderItem.packagingCapacity` guarda la capacidad de una caja propia. `packagingIncludedIn` referencia el índice, desde cero, de una línea anterior con caja propia. Una línea incluida no puede aportar otra caja ni apuntar a otra línea que ya esté incluida. Ambos campos son opcionales para conservar compatibilidad con pedidos anteriores.

## Regalos dentro del pedido

En el contenido del borrador, el botón **Regalo**, junto a **Quitar**, marca todas las cookies de esa línea como **Regalo · Sin cargo**. Volver a tocarlo permite cobrarla otra vez. Para regalar solo algunas cookies de un sabor, agregá esa cantidad en una línea separada.

- Los regalos conservan sus gastos, packaging y remuneración de trabajo dentro de los costos. Por eso reducen la ganancia del pedido: el cliente no paga por ellos, pero producirlos tiene un costo.
- El total calculado a partir de precios evaluados excluye las líneas de regalo, aunque su precio todavía esté pendiente. Al desmarcarlas, vuelve a considerar su precio original.
- Un total personalizado de un pedido mixto se conserva, porque puede incluir descuentos u otros ajustes. La interfaz aclara que hay que revisarlo para que corresponda solo a los productos cobrados.
- Si todas las líneas son regalos, el cobro se establece en cero y no es editable. La API también rechaza un cobro positivo para un pedido compuesto únicamente por regalos.
- La marca se conserva al agregar más sabores, guardar y volver a consultar el pedido. En el historial se muestra el estado guardado; al editar se puede activar o desactivar el regalo.

`SoldOrderItem.isGift` es un booleano opcional. La ausencia del campo equivale a una línea de venta, lo que mantiene compatibles los pedidos anteriores. Los totales de gastos y trabajo siguen sumando todas las líneas, incluidos los regalos.

## Cálculos

```text
Ganancia total para vos = total cobrado − gastos sin trabajo propio
Excedente después de remunerarte = ganancia total − remuneración por tu trabajo
```

La ganancia total incluye el dinero destinado a remunerar el trabajo propio, siguiendo la convención de la [simulación de precios](12-precio-de-venta.md). Un resultado negativo representa una pérdida. Si falta valorar el trabajo de algún pedido, la ganancia total sigue visible y el excedente de ese grupo o período queda pendiente.

Las pantallas de cálculo y ganancias explican estos conceptos debajo de sus títulos:

- **Costo total:** ingredientes, energía, packaging y remuneración por trabajo propio.
- **Gastos sin tu trabajo:** el costo total menos el valor monetario de tu trabajo; incluye también el packaging.
- **Tu remuneración:** el valor de las horas dedicadas, según la tarifa configurada, ya incluido en el costo total.
- **Ganancia total para vos:** lo cobrado menos los gastos sin trabajo propio; incluye tu remuneración y el excedente.
- **Excedente:** lo cobrado menos el costo total, incluido tu trabajo. Si es positivo, queda por encima de todos los costos; si es negativo, el precio no alcanza a cubrirlos.

Por ejemplo, con una venta de $60.000, gastos de $18.655,35 y remuneración de $19.545,45, el costo total es $38.200,80. La ganancia total para vos es $41.344,65 y contiene tu remuneración más un excedente de $21.799,20.

Los resúmenes suman los importes de las ventas incluidas. Los cálculos mantienen la precisión y los importes se presentan en ARS con dos decimales.

## Fechas y períodos

- Se usa la fecha de venta ingresada, conservada como texto `AAAA-MM-DD`, sin convertirla a UTC.
- La vista inicial incluye todo el historial. Los filtros **Desde** y **Hasta** incluyen ambos extremos y admiten dejar uno abierto.
- Cada semana abarca de lunes a domingo, incluso cuando atraviesa un cambio de mes o año.
- Los meses corresponden al mes calendario de la fecha de venta.
- Al filtrar, cada grupo incluye solamente los pedidos dentro del rango, aunque el rango cubra una parte de la semana o del mes.
- Las agrupaciones permiten desplegar los pedidos y acceder a su edición o eliminación.
- Los pedidos y grupos comienzan colapsados: solo muestran cliente o período, fecha o cantidad de pedidos y ganancia o pérdida total. Al tocar el encabezado o usar Enter/Espacio se despliegan el desglose, los ítems y las acciones. Se pueden abrir varios a la vez; cambiar la agrupación vuelve a mostrarlos colapsados.

## Persistencia y API

El contrato `SoldOrderInput` contiene `name`, `soldOn`, `revenue`, `expenses`, `laborCost` (número no negativo o `null`) e `items` opcional para compatibilidad con ventas anteriores. Cada `SoldOrderItem` contiene `recipeName`, `packagingName`, `quantity`, `expenses` y `laborCost`. `SoldOrder` agrega `id`. Los importes y nombres se guardan como valores independientes de las recetas, insumos, envases y configuración. Actualizar sus precios no modifica ventas anteriores. Una corrección explícita del pedido sí actualiza los resúmenes.

La colección MongoDB es `sold_orders`. La API expone:

| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/api/orders` | `{ orders }`, por fecha descendente |
| POST | `/api/orders` | `{ order }` creado |
| PUT | `/api/orders/:id` | `{ order }` actualizado; requiere todos sus campos |
| DELETE | `/api/orders/:id` | `204` |

El servidor valida fechas reales, nombre de hasta 120 caracteres e importes numéricos no negativos. Si hay líneas, valida entre 1 y 100, con nombres de hasta 120 caracteres y cantidades enteras positivas, y obtiene los gastos y el trabajo totales de esas líneas. Un PUT sin `items` conserva el desglose de un pedido que ya lo tenga. No acepta costos obligatorios faltantes ni convierte textos numéricos automáticamente. Las ganancias se derivan de los importes, no se aceptan como un campo calculado enviado por el cliente.

Las pruebas cubren pérdidas, trabajo pendiente y cero, rangos inclusivos, semanas entre años, CRUD HTTP, persistencia entre conexiones MongoDB y los recorridos de interfaz en escritorio y móvil.
