import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist/', '.astro/', '.vercel/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  // An index known to be there is said with `!`, and types already catch undefined names
  { rules: { '@typescript-eslint/no-non-null-assertion': 'off', 'no-undef': 'off' } },
);
