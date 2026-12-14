import { useState, type SyntheticEvent } from "react";
import { getApiErrorMessage } from "@/lib/api-errors";
import { normalizeImageProvider } from "@/lib/image-provider";
import { t } from "@/lib/i18n";
import {
  toOptionalPositiveNumber,
  toOptionalPositiveStepDuration,
  type IngredientWithId,
  type NumericInputValue,
  type RecipeData,
  type StepWithId,
} from "./types";

export interface RecipeSubmitState {
  initial?: RecipeData;
  title: string;
  description: string;
  ingredients: IngredientWithId[];
  cookingSupplies: string[];
  steps: StepWithId[];
  servings: NumericInputValue;
  prepTime: NumericInputValue;
  cookTime: NumericInputValue;
  difficulty: "easy" | "medium" | "hard";
  imageUrl: string;
  imageProvider: RecipeData["imageProvider"];
  imageAuthorName: string;
  imageAuthorUrl: string;
  imageSourceUrl: string;
  sourceUrl: string;
  videoUrl: string;
  notes: string;
  selectedTags: number[];
  selectedCollections: number[];
}

export function useRecipeSubmit(state: RecipeSubmitState) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isEdit = !!state.initial?.id;

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);

    const validIngredients = state.ingredients
      .filter((i) => i.name.trim())
      .map(({ _dndId, ...rest }) => rest);
    const validCookingSupplies = state.cookingSupplies.map((item) => item.trim()).filter(Boolean);
    const validSteps = state.steps
      .filter((s) => s.instruction.trim())
      .map(({ _dndId, ...rest }, i) => ({
        ...rest,
        duration: toOptionalPositiveStepDuration(rest.duration),
        order: i + 1,
      }));

    if (validIngredients.length === 0) {
      setError(t("form.errorIngredient"));
      setSaving(false);
      return;
    }
    if (validSteps.length === 0) {
      setError(t("form.errorStep"));
      setSaving(false);
      return;
    }

    const payload = {
      title: state.title,
      description: state.description || undefined,
      ingredients: validIngredients,
      cookingSupplies: validCookingSupplies.length ? validCookingSupplies : undefined,
      steps: validSteps,
      servings: toOptionalPositiveNumber(state.servings),
      prepTime: toOptionalPositiveNumber(state.prepTime),
      cookTime: toOptionalPositiveNumber(state.cookTime),
      difficulty: state.difficulty,
      imageUrl: state.imageUrl || undefined,
      imageProvider: state.imageUrl ? normalizeImageProvider(state.imageProvider) : undefined,
      imageAuthorName: state.imageUrl ? state.imageAuthorName || undefined : undefined,
      imageAuthorUrl: state.imageUrl ? state.imageAuthorUrl || undefined : undefined,
      imageSourceUrl: state.imageUrl ? state.imageSourceUrl || undefined : undefined,
      sourceUrl: state.sourceUrl || undefined,
      videoUrl: state.videoUrl || undefined,
      notes: state.notes || undefined,
      tagIds: state.selectedTags.length ? state.selectedTags : undefined,
      collectionIds: state.selectedCollections.length ? state.selectedCollections : undefined,
    };

    try {
      const url = isEdit ? `/api/recipes/${state.initial!.id}` : "/api/recipes";
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(getApiErrorMessage(data, t("form.errorSave")));
        setSaving(false);
        return;
      }

      const recipe = await res.json();
      window.location.href = `/recipes/${recipe.slug}`;
    } catch {
      setError(t("common.error"));
      setSaving(false);
    }
  }

  return { error, saving, handleSubmit };
}
