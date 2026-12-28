/// <reference types="vite-plus/client" />
import type { Preview } from '@storybook/react-vite';

import '../src/styles.css';

const preview: Preview = {
  parameters: {
    // Fail the a11y check (and the CI test run) on any accessibility violation.
    a11y: { test: 'error' },
    controls: { expanded: true },
  },
};

export default preview;
