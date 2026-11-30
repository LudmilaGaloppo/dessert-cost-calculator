# Preparaciones dentro de otras recetas

Una preparación casera se registra como una receta independiente y puede utilizarse en otras recetas. Por ejemplo, la pasta de pistacho tiene sus ingredientes, trabajo, gas, electricidad y rendimiento final; las cookies incorporan solamente el costo de la cantidad utilizada.

## Cómo cargarla

1. Guardá la pasta como una receta y registrá su rendimiento real, después de pérdidas de elaboración; por ejemplo, 400 g.
2. Abrí o creá la receta de cookies. En «Preparaciones de otras recetas», elegí «Agregar preparación» y buscá la pasta guardada.
3. Indicá la cantidad utilizada y su unidad; por ejemplo, 100 g. Se admiten conversiones entre g/kg y ml/l.
4. Registrá en las cookies únicamente el trabajo y la energía propios de elaborar las cookies. Los de la pasta ya están incluidos proporcionalmente.
5. Guardá o calculá la tanda. El resultado separa los ingredientes directos y las preparaciones utilizadas.

También se admite una receta compuesta solamente por preparaciones: agregá la preparación y quitá la fila de ingrediente vacía.

## Regla de costo

Si 400 g de pasta cuestan $12.000, incluyendo trabajo y energía, usar 100 g cuesta $3.000. El cálculo convierte primero la cantidad usada a la unidad del rendimiento y aplica:

```text
fracción utilizada = cantidad utilizada / rendimiento final
costo utilizado = costo de producción de la preparación × fracción utilizada
costo de la receta = ingredientes directos + trabajo propio de esta receta
                  + energía de esta receta + preparaciones utilizadas
```

Las preparaciones pueden usar otras preparaciones. Los costos se recalculan con los insumos, rendimientos y recetas vigentes al calcular; no se guardan copias de precios. El packaging se agrega únicamente al cotizar la venta.

La remuneración usada para evaluar la ganancia incluye el trabajo de la receta y el de sus preparaciones en la proporción utilizada. Si una preparación tiene datos pendientes, la receta que la usa informa su nombre y los datos faltantes, y conserva el importe como parcial.

## Persistencia y validación

`RecipeInput.subrecipes` es una lista opcional de `{ recipeId, quantity, unit }`. Las recetas anteriores siguen funcionando sin migración. Se permite entre 1 y 100 ingredientes y preparaciones en total. Guardar una edición sin preparaciones elimina las referencias anteriores.

La API comprueba que las recetas referenciadas existan y que las unidades sean compatibles. Rechaza referencias a la misma receta y ciclos indirectos. Impide eliminar una preparación utilizada por otra receta o cambiar su unidad de rendimiento a una dimensión incompatible con sus usos existentes.
