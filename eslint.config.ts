/*
 * What the code is held to: typescript-eslint's strictest type-aware rules, and Astro's own for the
 * components, with a few more of our own on top (below). `npm run lint` runs it; `npm run check` and the
 * build run it too, after the type check.
 */
import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist/', '.astro/', '.vercel/'] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: ['.astro'],
      },
    },
  },
  {
    rules: {
      // Types are said, never asserted: no `as` (but `as const`) and no `!`, so a wrong guess can't hide
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      // A switch over a closed set handles every member of it
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      // A name means one thing in a scope: one hiding another has been a bug here before
      'no-shadow': 'off',
      '@typescript-eslint/no-shadow': 'error',
      eqeqeq: ['error', 'always'],
      // A callback that returns nothing may hand back a call that returns nothing: `() => go(1)` for a
      // listener says what it does. Anywhere else, returning nothing as if it were something is an error
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreVoidReturningFunctions: true }],
    },
  },
  // What a module offers the rest is typed where it's offered, and the site logs nothing
  {
    files: ['src/**/*.ts'],
    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      'no-console': 'error',
    },
  },
  astro.configs.recommended,
  // A component's frontmatter and template are linted with their types too, through the TS project (the
  // Astro parser doesn't take the project service). The one thing it can't type is the markup itself, so
  // a .map() that returns elements looks like it returns something unknown: that's checked by `astro
  // check` instead, which types the templates
  {
    files: ['**/*.astro'],
    languageOptions: { parserOptions: { projectService: false, project: true } },
    rules: { '@typescript-eslint/no-unsafe-return': 'off' },
  },
  // A component's <script> is linted as a file of its own, without its types: its one job here is to
  // import a module (scripts/site.ts), which is linted with them
  {
    files: ['**/*.astro/*.ts'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
