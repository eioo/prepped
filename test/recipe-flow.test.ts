import { expect, test } from "bun:test";
import {
  flowCacheOutcome,
  validateRecipeFlow,
  type FlowRecipe,
  type RecipeFlow,
} from "../src/lib/recipe-flow";
import { recipeFlowFingerprint } from "../src/lib/recipe-flow-fingerprint";
import { generateRecipeFlow, RecipeFlowGenerationError } from "../src/lib/recipe-flow-generator";
import { isRecipeFlowPending, runRecipeFlowJob } from "../src/lib/recipe-flow-jobs";
import { isSameOrigin } from "../src/lib/origin";
import { canReadRecipe } from "../src/lib/recipe-access";

test("private recipe flows stay with their owner; published flows can be read", () => {
  expect(canReadRecipe({ createdBy: "owner", isPublished: false })).toBe(false);
  expect(canReadRecipe({ createdBy: "owner", isPublished: false }, "other")).toBe(false);
  expect(canReadRecipe({ createdBy: "owner", isPublished: false }, "owner")).toBe(true);
  expect(canReadRecipe({ createdBy: "owner", isPublished: true })).toBe(true);
});

test("same-origin generation works behind HTTPS proxies and rejects cross-site calls", () => {
  const proxied = new Request("http://prepped.localhost/api/recipes/1/flow", {
    headers: {
      origin: "https://prepped.localhost",
      "x-forwarded-proto": "https",
      "sec-fetch-site": "same-origin",
    },
  });
  expect(isSameOrigin(proxied)).toBe(true);
  expect(
    isSameOrigin(
      new Request(proxied, {
        headers: { origin: "https://other.example", "x-forwarded-proto": "https" },
      }),
    ),
  ).toBe(false);
  expect(isSameOrigin(new Request(proxied, { headers: { "sec-fetch-site": "cross-site" } }))).toBe(
    false,
  );
});

test("cache treats a verified flow as ready and a failed flow as cooling down", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  expect(flowCacheOutcome(null, now)).toBe("missing");
  expect(flowCacheOutcome({ flow: null, retryAfter: null }, now)).toBe("missing");
  expect(flowCacheOutcome({ flow: flow, retryAfter: null }, now)).toBe("ready");
  expect(flowCacheOutcome({ flow: null, retryAfter: new Date(now + 60_000) }, now)).toBe(
    "cooling-down",
  );
  expect(flowCacheOutcome({ flow: null, retryAfter: new Date(now - 60_000) }, now)).toBe("retry");
});

const recipe: FlowRecipe = {
  title: "Baked potatoes",
  servings: 2,
  ingredients: [
    { name: "potatoes", amount: "200", unit: "g" },
    { name: "parsley", amount: "5", unit: "g" },
  ],
  steps: [
    {
      order: 1,
      instruction: "Bake potatoes at 200°C for 30 minutes. Garnish with parsley.",
      duration: 30,
    },
  ],
};
const flow: RecipeFlow = {
  nodes: [
    {
      id: "n1",
      label: "Bake potatoes",
      sourceStep: 1,
      sourceText: "Bake potatoes at 200°C for 30 minutes.",
      kind: "heat",
      inputs: [{ ref: "i1", portion: "all" }],
      ingredientIds: [1],
    },
    {
      id: "n2",
      label: "Garnish",
      sourceStep: 1,
      sourceText: "Garnish with parsley.",
      kind: "finish",
      inputs: [
        { ref: "n1", portion: "all" },
        { ref: "i2", portion: "all" },
      ],
      ingredientIds: [2],
    },
  ],
  warnings: [],
};

test("accepts complete source-backed actions and rejects changed cooking facts", () => {
  expect(validateRecipeFlow(recipe, flow).flow).toBeTruthy();
  const changed = structuredClone(flow);
  changed.nodes[0].sourceText = changed.nodes[0].sourceText.replace("200°C", "250°C");
  expect(validateRecipeFlow(recipe, changed).flow).toBeNull();
});

test("catches missing sub-actions even when their source step is covered", () => {
  const missing = { ...flow, nodes: flow.nodes.slice(0, 1) };
  const errors = validateRecipeFlow(recipe, missing).errors;
  expect(errors.some((error) => error.includes("uncovered source text"))).toBe(true);
  expect(errors.some((error) => error.includes("Ingredient i2"))).toBe(true);
});

test("rejects garnish as an oven input in a combined bake-and-finish action", () => {
  const merged = structuredClone(flow);
  merged.nodes = [
    {
      ...merged.nodes[0],
      sourceText: recipe.steps[0].instruction,
      inputs: [
        { ref: "i1", portion: "all" },
        { ref: "i2", portion: "all" },
      ],
      ingredientIds: [1, 2],
    },
  ];
  expect(
    validateRecipeFlow(recipe, merged).errors.some((error) => error.includes("split baking")),
  ).toBe(true);
});

test("rejects cycles, dangling preparations, and invented ingredients", () => {
  const cycle = structuredClone(flow);
  cycle.nodes[0].inputs.push({ ref: "n2", portion: "all" });
  expect(validateRecipeFlow(recipe, cycle).errors.some((error) => error.includes("forward"))).toBe(
    true,
  );
  const disconnected = structuredClone(flow);
  disconnected.nodes[1].inputs = [{ ref: "i2", portion: "all" }];
  expect(
    validateRecipeFlow(recipe, disconnected).errors.some((error) => error.includes("Disconnected")),
  ).toBe(true);
  disconnected.nodes[1].ingredientIds.push(99);
  expect(
    validateRecipeFlow(recipe, disconnected).errors.some((error) =>
      error.includes("unknown ingredient"),
    ),
  ).toBe(true);
});

test("fingerprints invalidate edited recipes while tolerating top-level property order", () => {
  const original = recipeFlowFingerprint(recipe);
  expect(original).toBe(
    recipeFlowFingerprint({
      steps: recipe.steps,
      ingredients: recipe.ingredients,
      title: recipe.title,
      servings: recipe.servings,
    }),
  );
  expect(original).not.toBe(recipeFlowFingerprint({ ...recipe, servings: 4 }));
  expect(original).not.toBe(
    recipeFlowFingerprint({ ...recipe, steps: [{ order: 1, instruction: "Different recipe" }] }),
  );
});

test("retries invalid generation once and never accepts an unverified graph", async () => {
  let calls = 0;
  const efforts: string[] = [];
  const broken = { ...flow, nodes: flow.nodes.slice(0, 1) };
  const fakeFetch = async (_url: string | URL | Request, options?: RequestInit) => {
    calls++;
    efforts.push(JSON.parse(String(options?.body)).reasoning.effort);
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(calls === 1 ? broken : flow) } }],
      }),
    );
  };
  const result = await generateRecipeFlow(recipe, {
    apiKey: "test",
    baseUrl: "https://example.invalid",
    fetch: fakeFetch,
  });
  expect(calls).toBe(2);
  expect(efforts).toEqual(["low", "medium"]);
  expect(result.attempts[0].errors.length > 0).toBe(true);
  expect(result.flow).toEqual(flow);
  let invalidCalls = 0;
  await expect(
    generateRecipeFlow(recipe, {
      apiKey: "test",
      baseUrl: "https://example.invalid",
      fetch: async () => {
        invalidCalls++;
        return new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(broken) } }] }),
        );
      },
    }),
  ).rejects.toThrow(RecipeFlowGenerationError);
  expect(invalidCalls).toBe(2);
});

test("concurrent requests share one generation, and failures release their job", async () => {
  let calls = 0;
  let release!: (flow: RecipeFlow) => void;
  const generate = () => {
    calls++;
    return new Promise<RecipeFlow>((resolve) => {
      release = resolve;
    });
  };
  const first = runRecipeFlowJob("test:dedupe", generate);
  const second = runRecipeFlowJob("test:dedupe", generate);
  await Promise.resolve();
  release(flow);
  expect(await first).toEqual(await second);
  expect(calls).toBe(1);
  await expect(
    runRecipeFlowJob("test:failure", async () => {
      throw new Error("test");
    }),
  ).rejects.toThrow();
  expect(await runRecipeFlowJob("test:failure", async () => flow)).toEqual(flow);
});

test("burst saves queue after three active generations and share queued work", async () => {
  const started: number[] = [];
  const release: Array<() => void> = [];
  const jobs = Array.from({ length: 5 }, (_, index) =>
    runRecipeFlowJob(`test:queue:${index}`, async () => {
      started.push(index);
      await new Promise<void>((resolve) => {
        release[index] = resolve;
      });
      if (index === 0) throw new Error("provider failed");
      return flow;
    }),
  );
  const failed = jobs[0].then(
    () => {
      throw new Error("expected the first job to fail");
    },
    (error: Error) => {
      expect(error.message).toMatch(/provider failed/);
    },
  );
  const shared = runRecipeFlowJob("test:queue:3", async () => {
    throw new Error("duplicate generation");
  });
  expect(shared).toBe(jobs[3]);
  expect(isRecipeFlowPending("test:queue:4")).toBe(true);
  await Promise.resolve();
  expect(started).toEqual([0, 1, 2]);
  release[0]();
  await failed;
  expect(started).toEqual([0, 1, 2, 3]);
  release[1]();
  await jobs[1];
  expect(started).toEqual([0, 1, 2, 3, 4]);
  for (const index of [2, 3, 4]) release[index]();
  await Promise.all(jobs.slice(1));
  expect(isRecipeFlowPending("test:queue:4")).toBe(false);
});
