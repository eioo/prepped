import { expect, test } from "bun:test";
import { scaleAmount } from "../src/lib/scale-amount";

test("preserves written quantities at the original serving count", () => {
  for (const amount of ["1,5", "480-600", "1/2", "1 1/2", "a pinch", "1 cup"]) {
    expect(scaleAmount(amount, 1)).toBe(amount);
  }
});

test("scales decimals, ranges and fractions without dropping parts of the quantity", () => {
  expect(scaleAmount("1,5", 2)).toBe("3");
  expect(scaleAmount("1,5", 0.5)).toBe("0,75");
  expect(scaleAmount("480-600", 0.5)).toBe("240-300");
  expect(scaleAmount("1–2", 2)).toBe("2–4");
  expect(scaleAmount("1/2", 2)).toBe("1");
  expect(scaleAmount("1 1/2", 2)).toBe("3");
  expect(scaleAmount("a pinch", 2)).toBe("a pinch");
  expect(scaleAmount("1 cup", 2)).toBe("1 cup");
  expect(scaleAmount("1/0", 2)).toBe("1/0");
});
