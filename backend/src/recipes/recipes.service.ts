import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { Recipe as RecipeData, RecipeInput } from '@dessert-cost/shared';
import { Recipe } from './recipe.entity.js';
import { SuppliesService } from '../supplies/supplies.service.js';
import { UNIT_DIMENSIONS } from '../common/units.js';
import type { CreateRecipeDto } from './dto/create-recipe.dto.js';
import type { UpdateRecipeDto } from './dto/update-recipe.dto.js';

/** Traduce la receta persistida al contrato público y conserva los tiempos pendientes. */
function toRecipe(document: Recipe & { _id: { toString(): string } }): RecipeData {
  return { id: document._id.toString(), name: document.name, ...(document.color ? { color: document.color } : {}), yieldQuantity: document.yieldQuantity, yieldUnit: document.yieldUnit,
    ...(document.isFavorite ? { isFavorite: true } : {}),
    workingHours: document.workingHours ?? null, gasOvenMinutes: document.gasOvenMinutes ?? null, electricMixerMinutes: document.electricMixerMinutes ?? null,
    ingredients: document.ingredients.map(({ supplyId, quantity, unit }) => ({ supplyId, quantity, unit })),
    ...(document.subrecipes?.length ? { subrecipes: document.subrecipes.map(({ recipeId, quantity, unit }) => ({ recipeId, quantity, unit })) } : {}) };
}

/** Administra recetas y comprueba sus referencias y unidades contra el catálogo vigente. */
@Injectable()
export class RecipesService {
  /** Recibe el modelo de recetas y el servicio de insumos exportado por su módulo. */
  constructor(@InjectModel(Recipe.name) private readonly recipes: Model<Recipe>, private readonly supplies: SuppliesService) {}

  /** Recupera las recetas ordenadas, sin persistir resultados calculados. */
  async findAll(): Promise<RecipeData[]> { return (await this.recipes.find().sort({ name: 1, _id: 1 }).lean().exec()).map(toRecipe); }

  /** Comprueba existencia de insumos y compatibilidad de unidades; son reglas que necesitan datos guardados. */
  private async validateReferences(input: CreateRecipeDto, editingId?: string): Promise<void> {
    const count = input.ingredients.length + (input.subrecipes?.length ?? 0);
    if (count < 1 || count > 100) throw new BadRequestException('Agregá entre 1 y 100 ingredientes y preparaciones en total.');
    const [supplies, savedRecipes] = await Promise.all([this.supplies.findAll(), this.findAll()]);
    if (editingId && !savedRecipes.some((recipe) => recipe.id === editingId)) throw new NotFoundException('La receta no existe.');
    input.ingredients.forEach((ingredient, index) => {
      const supply = supplies.find((item) => item.id === ingredient.supplyId);
      if (!supply) throw new BadRequestException(`Elegí un insumo del catálogo para el ingrediente ${index + 1}.`);
      if (UNIT_DIMENSIONS[ingredient.unit] !== UNIT_DIMENSIONS[supply.purchaseUnit]) throw new BadRequestException(`La unidad del ingrediente ${index + 1} no es compatible con ${supply.name}.`);
    });
    // Se revisa también a las recetas que usan la editada, por si cambia su unidad de rendimiento.
    const catalog = new Map<string, RecipeInput>(savedRecipes.map((recipe) => [recipe.id, recipe]));
    catalog.set(editingId ?? 'new', input);
    const visiting = new Set<string>();
    const checked = new Set<string>();
    const visit = (id: string): void => {
      const recipe = catalog.get(id)!;
      if (visiting.has(id)) throw new BadRequestException(`Las recetas no pueden formar un ciclo: ${recipe.name}.`);
      if (checked.has(id)) return;
      visiting.add(id);
      for (const component of recipe.subrecipes ?? []) {
        const child = catalog.get(component.recipeId);
        if (!child) throw new BadRequestException('Elegí una receta guardada para cada preparación.');
        if (UNIT_DIMENSIONS[component.unit] !== UNIT_DIMENSIONS[child.yieldUnit]) throw new BadRequestException(`La unidad de la preparación ${child.name} no es compatible con su rendimiento en ${recipe.name}.`);
        visit(component.recipeId);
      }
      visiting.delete(id);
      checked.add(id);
    };
    for (const id of catalog.keys()) visit(id);
  }

  /** Valida las referencias y guarda una receta nueva. */
  async create(input: CreateRecipeDto): Promise<RecipeData> { await this.validateReferences(input); return toRecipe(await this.recipes.create(input)); }

  /** Revalida las referencias y actualiza una receta existente. */
  async update(id: string, input: UpdateRecipeDto): Promise<RecipeData> {
    await this.validateReferences(input, id);
    const document = await this.recipes.findByIdAndUpdate(id, { $set: { ...input, color: input.color ?? null, subrecipes: input.subrecipes ?? [] } }, { returnDocument: 'after', runValidators: true }).lean().exec();
    if (!document) throw new NotFoundException('La receta no existe.');
    return toRecipe(document);
  }

  /** Actualiza solo la preferencia, sin reescribir los datos de elaboración. */
  async setFavorite(id: string, isFavorite: boolean): Promise<RecipeData> {
    const document = await this.recipes.findByIdAndUpdate(id, { $set: { isFavorite } }, { returnDocument: 'after', runValidators: true }).lean().exec();
    if (!document) throw new NotFoundException('La receta no existe.');
    return toRecipe(document);
  }

  /** Elimina la receta y conserva todos sus insumos. */
  async remove(id: string): Promise<void> {
    const references = await this.recipes.find({ 'subrecipes.recipeId': id }).lean().exec();
    if (references.length) throw new ConflictException(`No podés eliminar esta receta porque se usa en: ${references.map((recipe) => recipe.name).join(', ')}.`);
    if (!await this.recipes.findByIdAndDelete(id).lean().exec()) throw new NotFoundException('La receta no existe.');
  }
}
