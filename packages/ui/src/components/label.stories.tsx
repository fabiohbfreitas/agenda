import type { Meta, StoryObj } from '@storybook/react-vite';

import { Input } from './input';
import { Label } from './label';

const meta = {
  title: 'Components/Label',
  component: Label,
  args: { children: 'Start time', htmlFor: 'start-time-story' },
  render: (args) => (
    <div className="space-y-2 max-w-xs">
      <Label {...args} />
      <Input id="start-time-story" type="time" defaultValue="09:00" />
    </div>
  ),
} satisfies Meta<typeof Label>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
