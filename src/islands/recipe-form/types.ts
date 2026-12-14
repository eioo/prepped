export interface Ingredient {
  amount: string;
  unit: string;
  name: string;
  group?: string;
}

export type IngredientWithId = Ingredient & { _dndId: string };

export interface Step {
  order: number;
  instruction: string;
  duration?: number;
}

export type StepWithId = Step & { _dndId: string };

export interface RecipeData {
  id?: number;
  title: string;
  description?: string;
  ingredients: Ingredient[];
  cookingSupplies?: string[];
  steps: Step[];
  servings?: number;
  prepTime?: number;
  cookTime?: number;
  difficulty?: "easy" | "medium" | "hard";
  imageUrl?: string;
  imageProvider?: "upload" | "unsplash";
  imageAuthorName?: string;
  imageAuthorUrl?: string;
  imageSourceUrl?: string;
  sourceUrl?: string;
  videoUrl?: string;
  notes?: string;
  tagIds?: number[];
  collectionIds?: number[];
}

export interface UnsplashPhotoResult {
  id: string;
  alt: string;
  smallUrl: string;
  regularUrl: string;
  authorName: string;
  authorUrl: string;
  photoUrl: string;
  downloadLocation: string;
}

export interface NamedOption {
  id: number;
  name: string;
}

export type NumericInputValue = number | "";

let nextId = 0;

export function withDndId(ing: Ingredient): IngredientWithId {
  return { ...ing, _dndId: `ing-${++nextId}` };
}

export function withStepDndId(step: Step): StepWithId {
  return { ...step, _dndId: `step-${++nextId}` };
}

export const emptyIngredient: Ingredient = { amount: "", unit: "", name: "" };
export const emptyStep = (order: number): Step => ({ order, instruction: "" });
export const emptyCookingSupply = "";

export function parseNumericInput(value: string): NumericInputValue {
  return value === "" ? "" : Number(value);
}

export function toOptionalPositiveNumber(value: NumericInputValue) {
  return typeof value === "number" && value > 0 ? value : undefined;
}

export function toOptionalPositiveStepDuration(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.ceil(value)
    : undefined;
}
