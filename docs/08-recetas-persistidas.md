# Gestión y persistencia de recetas

La sección Recetas permite crear, consultar, editar y eliminar recetas con sus ingredientes, rendimiento y tiempos de elaboración.

## Datos persistidos

- Nombre.
- Color opcional (`color`): hexadecimal de seis dígitos, por ejemplo `#398154`.
- Preferencia de favorita (`isFavorite`), independiente de los datos editables de elaboración.
- Rendimiento de la tanda: `yieldQuantity` y `yieldUnit`.
- Horas de trabajo: `workingHours`.
- Minutos de horno a gas: `gasOvenMinutes`.
- Minutos de batidora/mixer: `electricMixerMinutes`.
- Ingredientes con `supplyId`, `quantity` y `unit`.

Los tiempos pueden quedar pendientes mediante `null`. La receta no guarda los precios ni los nombres de los insumos como copias: utiliza sus identificadores para consultar el catálogo.

## Formulario dinámico

React Hook Form administra los campos y `useFieldArray` mantiene las filas de ingredientes. Cada fila tiene un identificador interno estable, distinto del `supplyId` persistido.

El editor permite buscar insumos, indicar cantidades y unidades, y agregar o quitar ingredientes. La API exige entre uno y cien ingredientes por receta.

## Lectura, edición y cálculo

El buscador está arriba del editor. **Nueva receta** prepara otro registro; al seleccionar una receta guardada, sus datos se presentan como texto en modo lectura.

**Editar** habilita los campos y las acciones **Guardar cambios**, **Cancelar** y **Eliminar receta**. Cancelar restaura los valores guardados; una actualización conserva el mismo identificador. Las acciones que descartan modificaciones requieren confirmación.

**Calcular costo de la tanda** está disponible en lectura y edición. El cálculo consulta los insumos vigentes y utiliza la configuración de costos cargada en la pantalla. Calcular no guarda modificaciones de la receta.

## Identificación por color

Al crear o editar una receta, **Color de la receta** ofrece ocho colores y **Sin color**, con una vista previa. Después de guardar, el color aparece en su ficha, en el catálogo de recetas, en el selector de preparaciones y en **Packaging → Calcular una venta → Receta**.

Los selectores se abren con el botón de flecha. Las opciones muestran el nombre, una marca y una franja de color sobre un fondo suave. La receta elegida conserva su marca en el campo. Se puede buscar por nombre o por el nombre del color, además de usar flechas, Enter y Escape.

Las recetas anteriores siguen disponibles sin color y no requieren migración. **Sin color** envía `null` para quitarlo; la API omite el campo en las respuestas sin color. El contrato PUT de receta completa también lo quita si se omite. El color no interviene en los cálculos de costos.

## Recetas favoritas

En **Packaging → Calcular una venta**, la estrella de una tarjeta o del resumen de la receta elegida guarda o quita la receta de favoritas. El buscador incluye todo el catálogo y muestra las favoritas primero, con orden alfabético dentro de cada grupo. **Favoritas a mano** muestra hasta cuatro accesos rápidos y no expande todo el catálogo en tarjetas.

La preferencia se guarda en MongoDB mediante `PATCH /api/recipes/:id/favorite`, con el cuerpo `{ "isFavorite": true }` o `{ "isFavorite": false }`. Esta operación actualiza solo ese campo; no reemplaza el color, los ingredientes ni los tiempos. Editar los demás datos de la receta conserva su preferencia.

Las recetas anteriores se consideran no favoritas. Las respuestas incluyen `isFavorite: true` para las favoritas; ausencia del campo equivale a `false`. No requiere migración y no afecta los cálculos. Un fallo de guardado conserva la selección actual y permite reintentar.

## Validación de referencias

Los DTOs comprueban campos, cantidades, unidades e ingredientes anidados. `RecipesService` consulta `SuppliesService` para verificar que cada insumo exista y que la unidad de uso sea compatible con la compra.

El nombre y el precio del insumo se recuperan del catálogo al calcular. Una modificación del catálogo se refleja al volver a ejecutar el cálculo, sin actualizar cada receta manualmente.

## Rutas

| Método y ruta | Operación |
|---|---|
| `GET /api/recipes` | Listar recetas |
| `POST /api/recipes` | Crear una receta |
| `PUT /api/recipes/:id` | Actualizar la receta completa |
| `PATCH /api/recipes/:id/favorite` | Marcar o quitar de favoritas |
| `DELETE /api/recipes/:id` | Eliminar una receta |

Crear devuelve HTTP 201; eliminar, HTTP 204. Un ID inválido devuelve 400 y una receta inexistente devuelve 404.

Eliminar una receta conserva sus insumos. La aplicación no persiste cotizaciones históricas que deban proteger esa referencia.

## Código relacionado

- [RecipeEditor.tsx](../frontend/src/pages/RecipeEditor.tsx).
- [Adaptación del formulario](../frontend/src/utils/recipe-form.ts).
- [RecipesController](../backend/src/recipes/recipes.controller.ts).
- [RecipesService](../backend/src/recipes/recipes.service.ts).
- [Recipe y su esquema](../backend/src/recipes/recipe.entity.ts).

El [trabajo](09-mano-de-obra.md), la [energía](11-energia-estimada.md) y el [packaging](10-packaging-y-cotizacion.md) completan el cálculo de producción y venta.
