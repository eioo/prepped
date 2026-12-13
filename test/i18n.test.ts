import { expect, test } from "bun:test";
import { runWithLocale } from "../src/lib/i18n-server";
import { getDateLocale, getLocale, resolveLocale, t } from "../src/lib/i18n";

test("resolves only supported locales", () => {
  expect(resolveLocale("fi")).toBe("fi");
  expect(resolveLocale("fi-FI")).toBe("fi");
  expect(resolveLocale("NL_nl")).toBe("nl");
  expect(resolveLocale("de")).toBeUndefined();
  expect(resolveLocale("")).toBeUndefined();
  expect(resolveLocale(null)).toBeUndefined();
});

test("uses a locale scope for translations and dates", () => {
  runWithLocale("fi", () => {
    expect(getLocale()).toBe("fi");
    expect(t("nav.home")).toBe("Etusivu");
    expect(getDateLocale()).toBe("fi-FI");
  });

  expect(getLocale()).toBe("en");
  expect(t("nav.home")).toBe("Home");
});

test("keeps concurrent locale scopes isolated across async work", async () => {
  const translations = await Promise.all([
    runWithLocale("fi", async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return t("nav.recipes");
    }),
    runWithLocale("nl", async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return t("nav.recipes");
    }),
  ]);

  expect(translations).toEqual(["Reseptit", "Recepten"]);
});
