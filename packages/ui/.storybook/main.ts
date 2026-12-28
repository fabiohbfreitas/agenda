import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-a11y'],
  framework: '@storybook/react-vite',
  core: { disableTelemetry: true },
  viteFinal(viteConfig) {
    // Allow hosting Storybook under a subpath (e.g. GitHub Pages /<repo>/).
    viteConfig.base = process.env.STORYBOOK_BASE ?? './';
    return viteConfig;
  },
};

export default config;
