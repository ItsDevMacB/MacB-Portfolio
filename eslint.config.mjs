import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  {
    ignores: [
      'dist/',
      '.astro/',
      'node_modules/',
      'worker/',
      'docs/',
      'public/',
      '.agents/',
      '.claude/',
      '.codex/',
      '.cursor/',
      'scratch/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs['flat/recommended'],
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      // Los try/catch vacíos son intencionales (localStorage/sessionStorage pueden fallar en modo privado).
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-unused-vars': ['error', { caughtErrors: 'none' }],
    },
  },
  {
    // Scripts inline (is:inline) que corren antes del primer pintado: van en ES5 a propósito.
    files: ['**/*.astro', '**/*.astro/*.js', '**/*.astro/*.ts'],
    rules: { 'no-var': 'off' },
  },
  // Siempre al final: apaga las reglas de estilo que chocan con Prettier.
  prettier,
];
