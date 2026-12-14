import { expect, test } from "bun:test";
import {
  formatListAsCheckboxes,
  mergeIngredients,
  normalizeServings,
  organizedIncludesManualItem,
  type ManualShoppingListItem,
  type OrganizedCategory,
  type ShoppingListRecipe,
} from "../src/lib/shopping-list";

function manualItem(overrides: Partial<ManualShoppingListItem> = {}): ManualShoppingListItem {
  return {
    type: "manual",
    id: "manual-1",
    name: "Milk",
    amount: "",
    unit: "",
    ...overrides,
  };
}

test("mergeIngredients scales selected recipes and sums matching units", () => {
  const recipes: ShoppingListRecipe[] = [
    { id: 1, servings: 2, ingredients: [{ amount: "2", unit: "g", name: "Salt" }] },
    {
      id: 2,
      servings: 4,
      ingredients: [
        { amount: "1", unit: "g", name: "salt" },
        { amount: "a pinch", unit: "", name: "Pepper" },
      ],
    },
  ];
  // Recipe 1 is cooked for 4 servings, recipe 2 is not on the list.
  const servings = new Map([[1, 4]]);

  expect(
    mergeIngredients(recipes, servings, [manualItem({ name: "Salt", amount: "1", unit: "g" })]),
  ).toEqual([{ amount: "5", unit: "g", name: "Salt" }]);
});

test("mergeIngredients falls back to 4 servings and keeps written quantities", () => {
  const recipes: ShoppingListRecipe[] = [
    { id: 1, servings: null, ingredients: [{ amount: "1/2", unit: "cup", name: "Cream" }] },
  ];

  expect(mergeIngredients(recipes, new Map([[1, 8]]), [])).toEqual([
    { amount: "1", unit: "cup", name: "Cream" },
  ]);
});

test("mergeIngredients appends non-numeric amounts to the numeric total", () => {
  const recipes: ShoppingListRecipe[] = [
    { id: 1, servings: 4, ingredients: [{ amount: "2", unit: "", name: "Lemon" }] },
  ];

  expect(
    mergeIngredients(recipes, new Map([[1, 4]]), [
      manualItem({ name: "Lemon", amount: "a squeeze", unit: "" }),
    ]),
  ).toEqual([{ amount: "2 + a squeeze", unit: "", name: "Lemon" }]);
});

test("mergeIngredients skips recipes that are not selected", () => {
  const recipes: ShoppingListRecipe[] = [
    { id: 1, servings: 4, ingredients: [{ amount: "1", unit: "kg", name: "Potatoes" }] },
  ];

  expect(mergeIngredients(recipes, new Map(), [])).toEqual([]);
});

test("formatListAsCheckboxes renders organized categories, checks and pending manual items", () => {
  const categories: OrganizedCategory[] = [
    {
      name: "Produce",
      items: [
        { amount: "2", unit: "", name: "Onions" },
        { amount: "1", unit: "kg", name: "Apples" },
      ],
    },
  ];
  const checked = new Set(["Produce-1", "manual-organized-manual-1"]);

  expect(
    formatListAsCheckboxes(categories, [], checked, [manualItem({ name: "Milk", amount: "3" })]),
  ).toBe(
    [
      "## Produce",
      "- [ ] 2 Onions",
      "- [x] 1 kg Apples",
      "",
      "## Custom ingredient",
      "- [x] 3 Milk",
    ].join("\n"),
  );
});

test("formatListAsCheckboxes renders the merged list when nothing is organized", () => {
  const checked = new Set(["merged-0"]);

  expect(
    formatListAsCheckboxes(
      null,
      [
        { amount: "", unit: "", name: "Milk" },
        { amount: "2", unit: "g", name: "Salt" },
      ],
      checked,
    ),
  ).toBe(["- [x] Milk", "- [ ] 2 g Salt"].join("\n"));
});

test("organizedIncludesManualItem matches by name or by the full label", () => {
  const categories: OrganizedCategory[] = [
    {
      name: "Dairy",
      items: [
        { amount: "1", unit: "l", name: "Milk" },
        { amount: "2", unit: "tbsp", name: "Olive oil" },
      ],
    },
  ];

  expect(organizedIncludesManualItem(categories, manualItem({ name: " milk " }))).toBe(true);
  // Same written label, different amount/unit/name split.
  expect(
    organizedIncludesManualItem(
      categories,
      manualItem({ name: "Oil", amount: "2 tbsp olive", unit: "" }),
    ),
  ).toBe(true);
  expect(organizedIncludesManualItem(categories, manualItem({ name: "Butter" }))).toBe(false);
});

test("normalizeServings clamps to whole positive servings", () => {
  expect(normalizeServings(0)).toBe(1);
  expect(normalizeServings(-3)).toBe(1);
  expect(normalizeServings(2.4)).toBe(2);
  expect(normalizeServings(2.5)).toBe(3);
  expect(normalizeServings(3)).toBe(3);
});
