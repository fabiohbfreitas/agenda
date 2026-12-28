import { format, type Locale } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ComponentProps } from 'react';
import { DayPicker } from 'react-day-picker';

import { cn } from '../lib/cn';

export type CalendarProps = ComponentProps<typeof DayPicker>;

export function Calendar({ className, classNames, ...props }: CalendarProps) {
  return (
    <DayPicker
      className={cn('p-1', className)}
      classNames={{
        months: 'relative flex flex-col gap-4',
        month: 'space-y-4',
        month_caption: 'flex h-9 items-center justify-center px-10',
        caption_label: 'text-sm font-semibold tracking-tight',
        nav: 'absolute inset-x-0 top-0 flex h-9 items-center justify-between',
        button_previous: cn(
          'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-base',
          'text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          'disabled:pointer-events-none disabled:opacity-40',
        ),
        button_next: cn(
          'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-base',
          'text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          'disabled:pointer-events-none disabled:opacity-40',
        ),
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday: 'w-10 py-1 text-center text-xs font-medium text-muted-foreground',
        week: 'mt-1 flex w-full',
        day: 'relative h-10 w-10 p-0.5 text-center text-sm',
        day_button: cn(
          'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-base font-medium tabular-nums',
          'transition-colors hover:bg-muted',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          'disabled:pointer-events-none disabled:opacity-30',
        ),
        selected:
          '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:font-semibold [&>button]:shadow-xs [&>button]:hover:bg-primary/90',
        today: '[&>button]:ring-1 [&>button]:ring-foreground/30',
        outside: 'text-muted-foreground/40',
        disabled: 'text-muted-foreground/40',
        hidden: 'invisible',
        ...classNames,
      }}
      labels={{
        // Include the visible day number literally so axe label-content-name-mismatch (WCAG 2.5.3) passes.
        labelDayButton: (date) => {
          const fmtLocale =
            props.locale?.formatLong && props.locale.localize
              ? (props.locale as Locale)
              : undefined;
          return format(date, 'd MMMM yyyy', fmtLocale ? { locale: fmtLocale } : undefined);
        },
      }}
      components={{
        Chevron: ({ orientation, ...iconProps }) =>
          orientation === 'left' ? (
            <ChevronLeft className="h-4 w-4" aria-hidden="true" {...iconProps} />
          ) : (
            <ChevronRight className="h-4 w-4" aria-hidden="true" {...iconProps} />
          ),
      }}
      {...props}
    />
  );
}
