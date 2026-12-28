import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '../lib/cn';

export type SelectProps = ComponentProps<'select'>;

export function Select({ className, children, ...props }: SelectProps) {
  return (
    <div className="relative w-full">
      <select
        className={cn(
          'flex h-9 w-full cursor-pointer appearance-none rounded-base border border-border bg-surface py-1.5 pr-9 pl-3 text-sm text-foreground',
          'shadow-2xs transition-colors',
          'hover:border-foreground/30',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
    </div>
  );
}
