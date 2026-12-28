import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';

import { Button } from './button';

describe('Button', () => {
  it('renders an accessible button that defaults to type="button"', () => {
    render(<Button>Save</Button>);

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
  });

  it('calls onClick when clicked', async () => {
    const onClick = vi.fn<() => void>();
    render(<Button onClick={onClick}>Save</Button>);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('does not call onClick when disabled', async () => {
    const onClick = vi.fn<() => void>();
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders its child with button styles when asChild is set', () => {
    render(
      <Button asChild variant="secondary">
        <a href="/bookings">Bookings</a>
      </Button>,
    );

    const link = screen.getByRole('link', { name: 'Bookings' });
    expect(link).not.toHaveAttribute('type');
    expect(link.className).toContain('border');
  });
});
