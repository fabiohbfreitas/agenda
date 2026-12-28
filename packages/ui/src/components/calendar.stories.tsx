import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Calendar } from './calendar';
import { Card } from './card';

function CalendarDemo() {
  const [selected, setSelected] = useState<Date | undefined>(new Date(2026, 4, 15));
  return (
    <Card className="w-fit p-4">
      <Calendar mode="single" selected={selected} onSelect={setSelected} />
    </Card>
  );
}

const meta = {
  title: 'Components/Calendar',
  component: Calendar,
  render: () => <CalendarDemo />,
} satisfies Meta<typeof Calendar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
