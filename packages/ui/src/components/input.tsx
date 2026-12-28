import type { ComponentProps } from 'react';

import { cn } from '../lib/cn';

export type InputProps = ComponentProps<'input'>;

export function Input({ className, type = 'text', ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-9 w-full rounded-base border border-border bg-surface px-3 py-1.5 text-sm tabular-nums',
        'shadow-2xs transition-colors',
        'placeholder:text-muted-foreground',
        'hover:border-foreground/30',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
