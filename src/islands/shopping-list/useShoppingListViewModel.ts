import { useEffect, useMemo, useRef, useState } from "react";
import { getApiErrorMessage } from "@/lib/api-errors";
import { t } from "@/lib/i18n";
import {
  listSignature,
  mergeIngredients,
  organizedIncludesManualItem,
  parseOrganizedFor,
  serializeOrganizedFor,
  type OrganizedCategory,
  type ShoppingListIngredient,
  type ShoppingListItem,
  type ShoppingListState,
} from "@/lib/shopping-list";
import {
  clearList,
  clearOrganized,
  ensureShoppingListLoaded,
  getShoppingListState,
  primeShoppingListState,
  saveChecked,
  saveOrganized,
  type ManualShoppingListItem,
} from "@/lib/shopping-list-store";

export interface ShoppingListRecipe {
  id: number;
  title: string;
  slug: string;
  servings: number | null;
  ingredients: ShoppingListIngredient[];
  imageUrl: string | null;
}

type OrganizeResponse = {
  categories?: Array<{
    name: string;
    items: Array<{ amount: string; unit: string; name: string; checked?: boolean }>;
  }>;
};

interface UseShoppingListViewModelOptions {
  recipes: ShoppingListRecipe[];
  initialState: ShoppingListState;
  searchQuery: string;
}

/**
 * Owns the shopping list's store-backed state, the derived view model and the
 * AI organize request. UI-only state (form inputs, picker, clipboard feedback)
 * stays in the island.
 */
export function useShoppingListViewModel({
  recipes,
  initialState,
  searchQuery,
}: UseShoppingListViewModelOptions) {
  const [listItems, setListItems] = useState<ShoppingListItem[]>([]);
  const [organized, setOrganized] = useState<OrganizedCategory[] | null>(null);
  const [organizing, setOrganizing] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Set<string>>(new Set());
  const [organizeError, setOrganizeError] = useState("");
  const [organizedManualIds, setOrganizedManualIds] = useState<string[] | null>(null);

  const initializedRef = useRef(false);
  // Track the recipe-only signature at the time of the last organize, so manual
  // item additions don't invalidate the organized view.
  const organizedForRecipeSig = useRef<string | null>(null);

  useEffect(() => {
    function syncFromStore() {
      const currentState = getShoppingListState();
      // Compare only recipe-based signature so manual item changes don't clear organized
      const recipeOnlySig = listSignature(currentState.items.filter((i) => i.type === "recipe"));
      const organizedMeta = parseOrganizedFor(currentState.organizedFor);
      const hasOrganized = !!(
        currentState.organized && organizedMeta.recipeSignature === recipeOnlySig
      );

      setListItems(currentState.items);
      setOrganized(hasOrganized ? currentState.organized : null);
      setOrganizedManualIds(hasOrganized ? organizedMeta.manualItemIds : null);
      setCheckedItems(new Set(currentState.checked));

      if (hasOrganized) {
        organizedForRecipeSig.current = recipeOnlySig;
      } else {
        organizedForRecipeSig.current = null;
      }
    }

    primeShoppingListState(initialState);
    syncFromStore();
    initializedRef.current = true;
    const handler = () => syncFromStore();
    window.addEventListener("shopping-list-change", handler);
    void ensureShoppingListLoaded().then(() => syncFromStore());
    return () => window.removeEventListener("shopping-list-change", handler);
  }, [initialState]);

  const recipeById = useMemo(
    () => new Map(recipes.map((recipe) => [recipe.id, recipe])),
    [recipes],
  );

  const selectedRecipes = useMemo(
    () =>
      listItems
        .filter(
          (item): item is Extract<ShoppingListItem, { type: "recipe" }> => item.type === "recipe",
        )
        .map((item) => recipeById.get(item.recipeId))
        .filter((recipe): recipe is ShoppingListRecipe => !!recipe),
    [listItems, recipeById],
  );

  const listItemMap = useMemo(
    () =>
      new Map(
        listItems
          .filter(
            (item): item is Extract<ShoppingListItem, { type: "recipe" }> => item.type === "recipe",
          )
          .map((item) => [item.recipeId, item.servings]),
      ),
    [listItems],
  );

  const manualItems = useMemo(
    () => listItems.filter((item): item is ManualShoppingListItem => item.type === "manual"),
    [listItems],
  );

  const inListSet = useMemo(
    () =>
      new Set(
        listItems
          .filter(
            (item): item is Extract<ShoppingListItem, { type: "recipe" }> => item.type === "recipe",
          )
          .map((item) => item.recipeId),
      ),
    [listItems],
  );

  const merged = useMemo(
    () => mergeIngredients(selectedRecipes, listItemMap, manualItems),
    [selectedRecipes, listItemMap, manualItems],
  );

  const pendingManualItems = useMemo(() => {
    if (!organized) {
      return [];
    }

    if (organizedManualIds) {
      const includedIds = new Set(organizedManualIds);
      return manualItems.filter((item) => !includedIds.has(item.id));
    }

    return manualItems.filter((item) => !organizedIncludesManualItem(organized, item));
  }, [manualItems, organized, organizedManualIds]);

  const recipeOnlySignature = useMemo(
    () => listSignature(listItems.filter((i) => i.type === "recipe")),
    [listItems],
  );

  useEffect(() => {
    if (!initializedRef.current) return;
    if (!organized) return;
    if (
      organizedForRecipeSig.current !== null &&
      organizedForRecipeSig.current !== recipeOnlySignature
    ) {
      setOrganized(null);
      setOrganizedManualIds(null);
      setCheckedItems(new Set());
      saveChecked([]);
      clearOrganized();
      organizedForRecipeSig.current = null;
    }
  }, [recipeOnlySignature, organized]);

  const filteredRecipes = useMemo(() => {
    if (!searchQuery) return recipes;
    const q = searchQuery.toLowerCase();
    return recipes.filter((recipe) => recipe.title.toLowerCase().includes(q));
  }, [recipes, searchQuery]);

  async function handleOrganize() {
    if (merged.length === 0) return;
    setOrganizing(true);
    setOrganizeError("");

    // Collect currently checked item names to send to the LLM
    const checkedNames: string[] = [];
    if (organized) {
      for (const cat of organized) {
        cat.items.forEach((item, i) => {
          if (checkedItems.has(`${cat.name}-${i}`)) checkedNames.push(item.name.toLowerCase());
        });
      }
    } else {
      merged.forEach((item, i) => {
        if (checkedItems.has(`merged-${i}`)) checkedNames.push(item.name.toLowerCase());
      });
    }
    pendingManualItems.forEach((item) => {
      if (checkedItems.has(`manual-organized-${item.id}`))
        checkedNames.push(item.name.toLowerCase());
    });

    try {
      const res = await fetch("/api/shopping-list/organize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients: merged, checkedNames }),
      });
      const data = (await res.json().catch(() => null)) as OrganizeResponse | null;
      if (!res.ok) {
        setOrganizeError(getApiErrorMessage(data, t("shopping.organizeError")));
        return;
      }

      if (!Array.isArray(data?.categories) || data.categories.length === 0) {
        setOrganizeError(t("shopping.organizeError"));
        return;
      }

      // Build checked set from the checked field returned by the LLM
      const newChecked = new Set<string>();
      for (const cat of data.categories) {
        cat.items.forEach((item: { name: string; checked?: boolean }, i: number) => {
          if (item.checked) newChecked.add(`${cat.name}-${i}`);
        });
      }
      setOrganized(data.categories);
      setOrganizedManualIds(manualItems.map((item) => item.id));
      setCheckedItems(newChecked);
      saveChecked(Array.from(newChecked));
      saveOrganized(
        data.categories,
        serializeOrganizedFor(recipeOnlySignature ?? undefined, manualItems) ?? undefined,
      );
      organizedForRecipeSig.current = recipeOnlySignature;
    } catch {
      setOrganizeError(t("shopping.organizeError"));
    } finally {
      setOrganizing(false);
    }
  }

  async function handleClear() {
    if (confirm(t("shopping.clearConfirm"))) {
      await clearList();
      setOrganized(null);
      setOrganizedManualIds(null);
      setCheckedItems(new Set());
    }
  }

  function toggleCheck(key: string) {
    setCheckedItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveChecked(Array.from(next));
      return next;
    });
  }

  const hasItems = listItems.length > 0;
  const hasSelectedRecipes = selectedRecipes.length > 0;
  const checkedCount = checkedItems.size;
  const recipeCount = selectedRecipes.length;
  const totalCount = organized
    ? organized.reduce((sum, cat) => sum + cat.items.length, 0) + pendingManualItems.length
    : merged.length;

  return {
    organized,
    organizing,
    organizeError,
    checkedItems,
    selectedRecipes,
    listItemMap,
    inListSet,
    merged,
    pendingManualItems,
    filteredRecipes,
    hasItems,
    hasSelectedRecipes,
    checkedCount,
    recipeCount,
    totalCount,
    handleOrganize,
    handleClear,
    toggleCheck,
  };
}

export type ShoppingListViewModel = ReturnType<typeof useShoppingListViewModel>;
