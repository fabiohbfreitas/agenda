import type { ComponentProps } from 'react';

import { cn } from '../lib/cn';

export type TextareaProps = ComponentProps<'textarea'>;

export function Textarea({ className, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(
        'flex min-h-20 w-full rounded-base border border-border bg-surface px-3 py-2 text-sm',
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
