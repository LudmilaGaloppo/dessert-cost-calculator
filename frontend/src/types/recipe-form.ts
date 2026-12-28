export interface RecipeFormValues {
  name: string;
  color?: string;
  yieldQuantity: string;
  yieldUnit: string;
  workingHours: string;
  gasOvenMinutes: string;
  electricMixerMinutes: string;
  ingredients: { supplyId: string; quantity: string; unit: string }[];
  subrecipes?: { recipeId: string; quantity: string; unit: string }[];
}
