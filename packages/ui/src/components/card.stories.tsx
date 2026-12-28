import type { Meta, StoryObj } from '@storybook/react-vite';

import { Card, CardDescription, CardHeader, CardTitle } from './card';

const meta = {
  title: 'Components/Card',
  component: Card,
  render: () => (
    <Card className="max-w-md space-y-4">
      <CardHeader>
        <CardTitle>Weekly availability</CardTitle>
        <CardDescription>Choose when guests can book a call with you.</CardDescription>
      </CardHeader>
      <p className="text-sm">Monday – Friday, 09:00 – 17:00</p>
    </Card>
  ),
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
