import { defineConfig } from 'vite-plus';

export default defineConfig({
  fmt: {
    singleQuote: true,
    semi: true,
    ignorePatterns: ['pnpm-lock.yaml', 'docs/**'],
  },
  lint: {
    plugins: ['typescript', 'unicorn', 'oxc', 'import'],
    ignorePatterns: ['**/dist/**', '**/storybook-static/**', '**/coverage/**'],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'typescript/no-explicit-any': 'error',
      'typescript/no-floating-promises': 'error',
    },
    overrides: [
      {
        files: ['apps/web/**', 'packages/ui/**'],
        plugins: ['react', 'react-perf', 'jsx-a11y'],
      },
      {
        files: ['apps/api/**', 'scripts/**'],
        env: { node: true },
      },
      {
        files: ['**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts'],
        plugins: ['vitest'],
        rules: { 'vitest/no-disabled-tests': 'error' },
      },
    ],
  },
  staged: {
    '*': 'vp check --fix',
  },
});
