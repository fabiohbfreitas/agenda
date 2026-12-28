import type { Meta, StoryObj } from '@storybook/react-vite';

import { Select } from './select';

const meta = {
  title: 'Components/Select',
  component: Select,
  args: {
    'aria-label': 'Timezone',
    defaultValue: 'America/Sao_Paulo',
    children: (
      <>
        <option value="America/Sao_Paulo">America/Sao Paulo</option>
        <option value="America/New_York">America/New York</option>
        <option value="Europe/London">Europe/London</option>
        <option value="UTC">UTC</option>
      </>
    ),
  },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = {
  args: { disabled: true },
};
