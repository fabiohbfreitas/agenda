import { defineConfig } from 'vite-plus';

export default defineConfig({
  fmt: {
    singleQuote: true,
    semi: true,
    ignorePatterns: ['pnpm-lock.yaml', 'docs/**', '*.sarif'],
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
  run: {
    tasks: {
      dev: {
        command: 'vp run --filter @agenda/web --filter @agenda/api --parallel dev',
        dependsOn: [
          '@agenda/observability#build',
          '@agenda/contracts#build',
          '@agenda/api#build',
          '@agenda/api#migrate',
        ],
        cache: false,
      },
      storybook: {
        command: 'vp run --filter @agenda/ui dev',
        cache: false,
      },
      verify: {
        command: ['vp run -r build', 'vp check', 'vp run -r test'],
        cache: false,
      },
      'verify:full': {
        command: 'sh scripts/verify-full.sh',
        dependsOn: ['verify'],
        cache: false,
      },
      smoke: {
        command: 'pnpm --filter @agenda/e2e test:smoke',
        cache: false,
      },
    },
  },
});
