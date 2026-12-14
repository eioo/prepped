import eslintPluginAstro from "eslint-plugin-astro";

export default [
  {
    ignores: ["**/dist/**", "**/.astro/**", "data/**"],
  },
  ...eslintPluginAstro.configs["flat/recommended"],
  {
    files: ["**/*.astro"],
    rules: {
      "astro/no-set-html-directive": "error",
    },
  },
];
