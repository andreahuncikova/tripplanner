import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  // Hides the label visually but keeps it for screen readers (inputs with a placeholder only).
  hideLabel?: boolean
  error?: string
  hint?: string
  // success: the hint turns green, e.g. when the password is long enough
  hintTone?: 'muted' | 'success'
  // Shown right under the field, over what follows, e.g. the destination suggestions (PlaceSuggestions.tsx)
  popup?: ReactNode
}

// A text field with its label above it, as in the log-in and add-expense mockups.
export function Input({ label, hideLabel, error, hint, hintTone = 'muted', popup, id, className, ...props }: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const noteId = `${inputId}-note`

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className={cn('text-sm font-bold', hideLabel && 'sr-only')}>{label}</label>
      <div className="relative">
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? noteId : undefined}
        className={cn(
          'w-full min-w-0 rounded-md border bg-white px-4 py-3 text-base text-roche placeholder:text-faint lg:py-2.5 lg:text-base',
          'focus:border-sommet focus:outline-none focus:ring-1 focus:ring-sommet',
          error ? 'border-danger' : 'border-line-strong',
          className,
        )}
        {...props}
      />
      {popup}
      </div>
      {/* An error in normal size; an explanation smaller, so it does not compete with the field */}
      {(error || hint) && (
        <p id={noteId} className={cn(error ? 'text-sm text-danger' : hintTone === 'success' ? 'text-xs font-semibold text-success' : 'text-xs text-muted')}>{error ?? hint}</p>
      )}
    </div>
  )
}
