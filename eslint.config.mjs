import eslintPluginAstro from 'eslint-plugin-astro';

const astroFiles = ['**/*.astro'];

export default [
  {
    ignores: [
      '**/*.js',
      '**/*.mjs',
      '**/*.cjs',
      '**/*.jsx',
      '**/*.ts',
      '**/*.mts',
      '**/*.cts',
      '**/*.tsx',
      '**/*.vue',
      '**/*.svelte',
      '**/*.md',
      '**/*.mdx',
      '**/*.json',
      '**/*.css',
      'dist/**',
      'node_modules/**',
      '.astro/**',
      'data/**',
    ],
  },
  ...eslintPluginAstro.configs['flat/recommended'].map((config) => ({
    ...config,
    files: config.files ?? astroFiles,
  })),
  {
    files: astroFiles,
    rules: {
      'astro/no-set-html-directive': 'error',
    },
  },
];
