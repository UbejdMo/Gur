import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/.turbo/**',
      '**/.expo/**',
      '**/expo-env.d.ts',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['apps/client/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat.recommended,
  },
  {
    files: ['apps/client/__tests__/**'],
    languageOptions: { globals: globals.jest },
  },
  {
    files: ['apps/client/src/**/*.tsx'],
    ignores: ['apps/client/src/components/Text.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          name: 'react-native',
          importNames: ['Text', 'TextInput'],
          message:
            "Import it from '@/components/Text': that one follows a phone's larger text as far as there is room.",
        },
      ],
    },
  },
  {
    files: ['apps/client/e2e/**/*.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          name: '@playwright/test',
          importNames: ['test'],
          message: "Import it from './helpers': that one closes the browsers a test opened.",
        },
      ],
    },
  },
  {
    files: ['apps/client/e2e/**/*.mjs', 'apps/client/scripts/**/*.mjs', 'apps/server/scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['apps/client/public/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  prettier,
);
