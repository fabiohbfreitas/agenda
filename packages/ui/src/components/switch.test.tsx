import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';

import { Switch } from './switch';

describe('Switch', () => {
  it('toggles checked state and calls onCheckedChange', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn<(checked: boolean) => void>();
    render(<Switch aria-label="Enable Monday" onCheckedChange={onCheckedChange} />);

    const toggle = screen.getByRole('switch', { name: 'Enable Monday' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });
});
