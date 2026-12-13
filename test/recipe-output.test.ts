import { expect, test } from "bun:test";
import { z } from "zod";
import { normalizeRecipeOutput, recipeOutputSchema } from "../src/lib/recipe-output";

type JsonObjectSchema = {
  properties: Record<string, unknown>;
  required: string[];
};

function expectAllPropertiesRequired(schema: JsonObjectSchema) {
  expect(schema.required.toSorted()).toEqual(Object.keys(schema.properties).toSorted());
}

test("recipe AI schema requires every structured output property", () => {
  const schema = z.toJSONSchema(recipeOutputSchema) as unknown as JsonObjectSchema & {
    properties: {
      ingredients: { items: JsonObjectSchema };
      steps: { items: JsonObjectSchema };
    };
  };

  expectAllPropertiesRequired(schema);
  expectAllPropertiesRequired(schema.properties.ingredients.items);
  expectAllPropertiesRequired(schema.properties.steps.items);
});

test("describes extracted time fields in minutes", () => {
  const schema = z.toJSONSchema(recipeOutputSchema) as unknown as {
    properties: {
      prepTime: { description?: string };
      cookTime: { description?: string };
      steps: {
        items: {
          properties: {
            duration: { description?: string };
          };
        };
      };
    };
  };

  const stepDuration = schema.properties.steps.items.properties.duration.description ?? "";
  expect(stepDuration).toMatch(/minutes/i);
  expect(stepDuration).toMatch(/upper bound/i);
  expect(schema.properties.prepTime.description ?? "").toMatch(/minutes/i);
  expect(schema.properties.cookTime.description ?? "").toMatch(/minutes/i);
});

test("normalizes nullable AI values to application optionals", () => {
  const output = recipeOutputSchema.parse({
    title: "Lasagne Wraps",
    description: null,
    ingredients: [{ amount: "", unit: "", name: "wrap", group: null }],
    cookingSupplies: null,
    steps: [{ order: 1, instruction: "Fill the wrap.", duration: null }],
    servings: null,
    prepTime: null,
    cookTime: null,
    difficulty: null,
    notes: null,
    tags: null,
    collections: null,
  });

  expect(normalizeRecipeOutput(output)).toEqual({
    title: "Lasagne Wraps",
    description: undefined,
    ingredients: [{ amount: "", unit: "", name: "wrap", group: undefined }],
    cookingSupplies: undefined,
    steps: [{ order: 1, instruction: "Fill the wrap.", duration: undefined }],
    servings: undefined,
    prepTime: undefined,
    cookTime: undefined,
    difficulty: undefined,
    notes: undefined,
    tags: undefined,
    collections: undefined,
  });
});
