import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';

import { Select } from './select';

describe('Select', () => {
  it('renders options and fires onChange when selection changes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<() => void>();
    render(
      <Select aria-label="Timezone" defaultValue="UTC" onChange={onChange}>
        <option value="UTC">UTC</option>
        <option value="America/Sao_Paulo">America/Sao Paulo</option>
      </Select>,
    );

    const select = screen.getByRole('combobox', { name: 'Timezone' });
    await user.selectOptions(select, 'America/Sao_Paulo');
    expect(select).toHaveValue('America/Sao_Paulo');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('respects disabled state', () => {
    render(
      <Select aria-label="Timezone" disabled>
        <option value="UTC">UTC</option>
      </Select>,
    );
    expect(screen.getByRole('combobox', { name: 'Timezone' })).toBeDisabled();
  });
});
