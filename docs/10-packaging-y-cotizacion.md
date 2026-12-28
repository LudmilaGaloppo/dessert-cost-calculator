# Packaging y costo de una venta

Packaging separa **Calcular una venta** de **Envases y stickers**. El catálogo conserva las compras de envases y la configuración compartida de stickers; la cotización calcula el costo de la cantidad elegida.

## Catálogo de envases

Cada envase guarda nombre, tipo, cantidad comprada, precio total, capacidad y stickers por envase.

El buscador y **Nuevo envase** están arriba del editor. Los registros guardados se muestran como texto; **Editar** permite modificar sus campos. **Guardar cambios** conserva el identificador y **Cancelar** restaura los valores previos. Eliminar requiere confirmación.

La compra de stickers se administra por separado para reutilizarla en todos los envases. Su costo unitario se recalcula a partir de la cantidad y el precio registrados.

## Reglas de presentación

| Tipo | Envases necesarios | Capacidad |
|---|---|---|
| Individual | Uno por unidad vendida | Exactamente una unidad por envase |
| Caja | Una caja por cotización | La cantidad no puede superar su capacidad |
| Sin packaging / recipiente prestado | Ninguno; tampoco agrega stickers | No utiliza la capacidad de una caja del catálogo |

La cantidad de stickers se calcula como envases necesarios × stickers por envase. Puede ser cero.

La cotización actual requiere un rendimiento de receta expresado en `unit` y una cantidad entera positiva. No distribuye automáticamente una venta entre varias cajas cuando se supera la capacidad.

### Venta sin packaging

En **Calcular una venta → Presentación**, **Sin packaging / recipiente prestado** está disponible incluso si el catálogo de envases está vacío. También se encuentra al buscar «tupper» o «sin envase». Permite entregar en un recipiente prestado o del cliente sin crear un envase ficticio en el catálogo.

Esta presentación conserva el costo proporcional de los productos, energía y trabajo, con cero envases y stickers y costo de packaging $0. No necesita configurar stickers. Si falta valorar la producción o el trabajo, la cotización sigue siendo parcial y no se habilita su registro como venta completa.

La presentación queda guardada en el detalle del pedido como `packagingName`, junto con los costos históricos. Puede combinarse con otras presentaciones en un pedido y se conserva al consultar o editar la venta. No utiliza `packagingCapacity` ni `packagingIncludedIn` y no ocupa lugar en una caja compartida.

## Fórmulas

```text
Costo de los productos = costo de la tanda ÷ rendimiento × unidades vendidas
Costo unitario del envase = precio de compra ÷ cantidad comprada
Costo de envases = costo unitario × envases necesarios
Costo de stickers = precio de compra ÷ cantidad comprada × stickers necesarios
Costo cotizado = productos + envases + stickers
```

La remuneración de trabajo propio se distribuye en la misma proporción que los productos, para mostrar su participación en la ganancia de esa venta.

## Ejemplo ilustrativo

Una tanda de doce unidades tiene un costo de producción de $6.000. Una venta de cinco unidades requiere productos por $2.500.

Si una compra de diez cajas cuesta $8.000 y cada caja utiliza un sticker de una compra de cien por $10.000:

- Caja: $800.
- Sticker: $100.
- Packaging: $900.
- Costo de la venta: $3.400.

La caja debe admitir al menos cinco unidades. Los valores ilustran el cálculo y no son datos precargados ni precios recomendados.

## Recorrido en pantalla

1. Tocar la tarjeta de una receta guardada o usar la búsqueda por nombre o color.
2. Seleccionar un envase.
3. Indicar la cantidad de unidades.
4. Calcular el costo de la venta.
5. Evaluar un precio en [precio y ganancia](12-precio-de-venta.md).

Los paneles conservan sus formularios al alternarlos. Consultar un envase no borra la simulación; guardar cambios que afectan sus costos retira el resultado para recalcularlo.

La búsqueda aparece primero y permite encontrar recetas por nombre o color en todo el catálogo. Las opciones muestran su color y una estrella si son favoritas; estas se presentan primero.

**Favoritas a mano** muestra como máximo cuatro tarjetas con color, nombre completo, rendimiento y marca de selección. No existe una expansión a la grilla completa: incluso con 80 recetas favoritas, la pantalla conserva cuatro accesos rápidos y el buscador presenta una lista desplazable. Sin favoritas, se invita a buscar una receta y marcar su estrella.

La receta elegida mantiene un resumen compacto con su nombre, color, rendimiento y estrella, aunque no esté entre los cuatro accesos rápidos. La estrella se guarda en MongoDB sin modificar la cotización. Los botones admiten Tab, Enter y Espacio, y la búsqueda conserva flechas, Enter y Escape.

La interfaz reutiliza los componentes shadcn/ui existentes sobre Base UI, con Tailwind CSS e iconos de Lucide. No necesita dependencias adicionales.

Si faltan datos relevantes de producción o stickers, el costo se identifica como parcial y los precios derivados como provisorios.

## API

- `GET /api/packaging`: listar envases.
- `POST /api/packaging`: crear un envase.
- `PUT /api/packaging/:id`: actualizar sus datos completos.
- `DELETE /api/packaging/:id`: eliminar un envase.
- `GET /api/settings/stickers`: recuperar la compra compartida de stickers.
- `PUT /api/settings/stickers`: actualizar esa compra.

Los datos se guardan en `packaging` y `sticker_settings`. Las simulaciones de venta se mantienen en pantalla y no se persisten como presupuestos.
