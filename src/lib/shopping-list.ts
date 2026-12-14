import { t } from "./i18n";
import { scaleAmount } from "./scale-amount";

interface RecipeShoppingListItem {
  type: "recipe";
  recipeId: number;
  servings: number;
}

export interface ManualShoppingListItem {
  type: "manual";
  id: string;
  name: string;
  amount: string;
  unit: string;
}

export type ShoppingListItem = RecipeShoppingListItem | ManualShoppingListItem;

export interface OrganizedCategory {
  name: string;
  items: { amount: string; unit: string; name: string }[];
}

export interface ShoppingListIngredient {
  amount: string;
  unit: string;
  name: string;
  group?: string;
}

/** Recipe fields the merged list needs. Callers may pass richer recipe objects. */
export interface ShoppingListRecipe {
  id: number;
  servings: number | null;
  ingredients: ShoppingListIngredient[];
}

export interface MergedIngredient {
  amount: string;
  unit: string;
  name: string;
}

export interface OrganizedForMetadata {
  recipeSignature: string | null;
  manualItemIds: string[] | null;
}

export interface ShoppingListState {
  items: ShoppingListItem[];
  organized: OrganizedCategory[] | null;
  organizedFor: string | null;
  checked: string[];
}

export function createEmptyShoppingListState(): ShoppingListState {
  return {
    items: [],
    organized: null,
    organizedFor: null,
    checked: [],
  };
}

export function normalizeServings(servings: number): number {
  return Math.max(1, Math.round(servings));
}

function normalizeRecipeItem(raw: Record<string, unknown>): RecipeShoppingListItem | null {
  const recipeId = typeof raw.recipeId === "number" ? raw.recipeId : NaN;
  const servings = typeof raw.servings === "number" ? raw.servings : NaN;

  if (!Number.isFinite(recipeId) || !Number.isFinite(servings)) {
    return null;
  }

  return {
    type: "recipe",
    recipeId,
    servings: normalizeServings(servings),
  };
}

function normalizeManualItem(raw: Record<string, unknown>): ManualShoppingListItem | null {
  const id = typeof raw.id === "string" ? raw.id : "";
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  const amount = typeof raw.amount === "string" ? raw.amount.trim() : "";
  const unit = typeof raw.unit === "string" ? raw.unit.trim() : "";

  if (!id || !name) {
    return null;
  }

  return {
    type: "manual",
    id,
    name,
    amount,
    unit,
  };
}

function normalizeShoppingListItems(raw: unknown): ShoppingListItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.flatMap<ShoppingListItem>((item): ShoppingListItem[] => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const record = item as Record<string, unknown>;
    if (record.type === "manual") {
      const normalized = normalizeManualItem(record);
      return normalized ? [normalized] : [];
    }

    const normalized = normalizeRecipeItem(record);
    return normalized ? [normalized] : [];
  });
}

function normalizeOrganizedCategories(raw: unknown): OrganizedCategory[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }

  const categories = raw.flatMap((category) => {
    if (!category || typeof category !== "object") {
      return [];
    }

    const record = category as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    if (!name || !Array.isArray(record.items)) {
      return [];
    }

    const items = record.items.flatMap((item) => {
      if (!item || typeof item !== "object") {
        return [];
      }

      const itemRecord = item as Record<string, unknown>;
      const itemName = typeof itemRecord.name === "string" ? itemRecord.name.trim() : "";
      const amount = typeof itemRecord.amount === "string" ? itemRecord.amount.trim() : "";
      const unit = typeof itemRecord.unit === "string" ? itemRecord.unit.trim() : "";

      if (!itemName) {
        return [];
      }

      return [{ name: itemName, amount, unit }];
    });

    return items.length > 0 ? [{ name, items }] : [];
  });

  return categories.length > 0 ? categories : null;
}

function normalizeCheckedItems(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.flatMap((item) => {
    if (typeof item !== "string") {
      return [];
    }

    const value = item.trim();
    return value ? [value] : [];
  });
}

export function normalizeShoppingListState(raw: unknown): ShoppingListState {
  if (!raw || typeof raw !== "object") {
    return createEmptyShoppingListState();
  }

  const record = raw as Record<string, unknown>;
  return {
    items: normalizeShoppingListItems(record.items),
    organized: normalizeOrganizedCategories(record.organized),
    organizedFor:
      typeof record.organizedFor === "string" && record.organizedFor.trim()
        ? record.organizedFor
        : null,
    checked: normalizeCheckedItems(record.checked),
  };
}

export function serializeOrganizedFor(
  recipeSignature: string | null,
  manualItems: ManualShoppingListItem[] = [],
): string | null {
  if (recipeSignature === null) {
    return null;
  }

  return JSON.stringify({
    recipeSignature,
    manualItemIds: manualItems.map((item) => item.id),
  });
}

export function parseOrganizedFor(value: string | null | undefined): OrganizedForMetadata {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized) {
    return {
      recipeSignature: null,
      manualItemIds: null,
    };
  }

  if (normalized.startsWith("{")) {
    try {
      const parsed = JSON.parse(normalized) as Record<string, unknown>;
      const recipeSignature =
        typeof parsed.recipeSignature === "string" ? parsed.recipeSignature.trim() : null;
      const manualItemIds = Array.isArray(parsed.manualItemIds)
        ? parsed.manualItemIds.flatMap((item) => {
            if (typeof item !== "string") {
              return [];
            }

            const id = item.trim();
            return id ? [id] : [];
          })
        : null;

      return {
        recipeSignature,
        manualItemIds,
      };
    } catch {
      // Fall back to the legacy plain-string format below.
    }
  }

  return {
    recipeSignature: normalized,
    manualItemIds: null,
  };
}

export function listSignature(items: ShoppingListItem[]): string {
  return items
    .toSorted((a, b) => {
      if (a.type !== b.type) {
        return a.type.localeCompare(b.type);
      }

      if (a.type === "recipe" && b.type === "recipe") {
        return a.recipeId - b.recipeId;
      }

      if (a.type === "manual" && b.type === "manual") {
        return a.id.localeCompare(b.id);
      }

      return 0;
    })
    .map((item) =>
      item.type === "recipe"
        ? `recipe:${item.recipeId}:${item.servings}`
        : `manual:${item.id}:${item.name}:${item.amount}:${item.unit}`,
    )
    .join("|");
}

/**
 * Merges every selected recipe's scaled ingredients plus the manual items into
 * one list, summing amounts that share a name/unit and keeping non-numeric
 * amounts (e.g. "a pinch") as text after the numeric total.
 */
export function mergeIngredients(
  recipes: ShoppingListRecipe[],
  servingsByRecipeId: Map<number, number>,
  manualItems: ManualShoppingListItem[],
): MergedIngredient[] {
  const merged = new Map<
    string,
    { amount: number; hasNumeric: boolean; nonNumeric: string[]; unit: string; name: string }
  >();

  function mergeIngredient(ingredient: ShoppingListIngredient) {
    const key = `${ingredient.name.toLowerCase()}|${ingredient.unit.toLowerCase()}`;
    const num = parseFloat(ingredient.amount);

    if (!merged.has(key)) {
      merged.set(key, {
        amount: 0,
        hasNumeric: false,
        nonNumeric: [],
        unit: ingredient.unit,
        name: ingredient.name,
      });
    }

    const entry = merged.get(key)!;
    if (!isNaN(num)) {
      entry.amount += num;
      entry.hasNumeric = true;
    } else if (ingredient.amount) {
      entry.nonNumeric.push(ingredient.amount);
    }
  }

  for (const recipe of recipes) {
    const servings = servingsByRecipeId.get(recipe.id);
    if (!servings) continue;

    const defaultServings = recipe.servings || 4;
    const factor = servings / defaultServings;

    for (const ing of recipe.ingredients) {
      const scaledAmount = scaleAmount(ing.amount, factor);
      mergeIngredient({ ...ing, amount: scaledAmount });
    }
  }

  for (const item of manualItems) {
    mergeIngredient({
      amount: item.amount,
      unit: item.unit,
      name: item.name,
    });
  }

  const result: MergedIngredient[] = [];
  for (const entry of merged.values()) {
    let amount: string;
    if (entry.hasNumeric) {
      const rounded = Math.round(entry.amount * 100) / 100;
      amount = rounded === Math.floor(rounded) ? String(rounded) : rounded.toString();
      if (entry.nonNumeric.length > 0) {
        amount += " + " + entry.nonNumeric.join(", ");
      }
    } else {
      amount = entry.nonNumeric.join(", ");
    }
    result.push({ amount, unit: entry.unit, name: entry.name });
  }

  return result;
}

/** Renders the current list as a Markdown checklist for clipboard/export. */
export function formatListAsCheckboxes(
  categories: OrganizedCategory[] | null,
  merged: MergedIngredient[],
  checkedItems: Set<string>,
  pendingManualItems: ManualShoppingListItem[] = [],
): string {
  const lines: string[] = [];

  if (categories) {
    for (const cat of categories) {
      lines.push(`## ${cat.name}`);
      cat.items.forEach((item, i) => {
        const key = `${cat.name}-${i}`;
        const checked = checkedItems.has(key);
        const parts = [item.amount, item.unit, item.name].filter(Boolean);
        lines.push(`- [${checked ? "x" : " "}] ${parts.join(" ")}`);
      });
      lines.push("");
    }

    if (pendingManualItems.length > 0) {
      lines.push(`## ${t("shopping.manualLabel")}`);
      pendingManualItems.forEach((item) => {
        const key = `manual-organized-${item.id}`;
        const checked = checkedItems.has(key);
        const parts = [item.amount, item.unit, item.name].filter(Boolean);
        lines.push(`- [${checked ? "x" : " "}] ${parts.join(" ")}`);
      });
      lines.push("");
    }
  } else {
    merged.forEach((item, i) => {
      const key = `merged-${i}`;
      const checked = checkedItems.has(key);
      const parts = [item.amount, item.unit, item.name].filter(Boolean);
      lines.push(`- [${checked ? "x" : " "}] ${parts.join(" ")}`);
    });
  }

  return lines.join("\n").trim();
}

function normalizeIngredientLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * True when the organized categories already contain the given manual item,
 * either by name or by the full amount/unit/name label.
 */
export function organizedIncludesManualItem(
  categories: OrganizedCategory[],
  item: ManualShoppingListItem,
): boolean {
  const manualName = normalizeIngredientLabel(item.name);
  const manualLabel = normalizeIngredientLabel(
    [item.amount, item.unit, item.name].filter(Boolean).join(" "),
  );

  return categories.some((category) =>
    category.items.some((organizedItem) => {
      const organizedName = normalizeIngredientLabel(organizedItem.name);
      if (organizedName === manualName) {
        return true;
      }

      const organizedLabel = normalizeIngredientLabel(
        [organizedItem.amount, organizedItem.unit, organizedItem.name].filter(Boolean).join(" "),
      );
      return organizedLabel === manualLabel;
    }),
  );
}
