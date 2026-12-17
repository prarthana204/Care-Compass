import type { ReactNode } from 'react'

const controlClass =
  'w-full min-h-14 rounded-2xl border-2 bg-surface px-4 py-3 text-[1.12rem] text-ink ' +
  'placeholder:text-muted/70 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary'

function controlTone(error?: string): string {
  return error ? 'border-danger' : 'border-line'
}

interface FieldShellProps {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
  children: ReactNode
}

export function Field({ id, label, error, hint, required, children }: FieldShellProps) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(' ')
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[1.08rem] font-bold text-ink">
        {label}
        {required && (
          <span className="ml-1 font-medium text-danger" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-[1rem] text-muted">
          {hint}
        </p>
      )}
      <div aria-describedby={describedBy || undefined}>{children}</div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[1.02rem] font-bold text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

interface TextFieldProps {
  id: string
  label: string
  value: string
  onValueChange: (value: string) => void
  type?: string
  error?: string
  hint?: string
  required?: boolean
  placeholder?: string
  inputMode?: 'text' | 'tel' | 'email' | 'numeric'
  /** Optional field name (helps browser autofill identify the input). */
  name?: string
  /** Autofill hint, e.g. `current-password` on the sign-in form. */
  autoComplete?: string
}

export function TextField({
  id,
  label,
  value,
  onValueChange,
  type = 'text',
  error,
  hint,
  required,
  placeholder,
  inputMode,
  name,
  autoComplete,
}: TextFieldProps) {
  return (
    <Field id={id} label={label} error={error} hint={hint} required={required}>
      <input
        id={id}
        type={type}
        value={value}
        inputMode={inputMode}
        name={name}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onValueChange(event.target.value)}
        className={`${controlClass} ${controlTone(error)}`}
      />
    </Field>
  )
}

interface TextAreaFieldProps extends Omit<TextFieldProps, 'type' | 'inputMode'> {
  rows?: number
}

export function TextAreaField({
  id,
  label,
  value,
  onValueChange,
  error,
  hint,
  required,
  placeholder,
  rows = 3,
}: TextAreaFieldProps) {
  return (
    <Field id={id} label={label} error={error} hint={hint} required={required}>
      <textarea
        id={id}
        value={value}
        rows={rows}
        placeholder={placeholder}
        required={required}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onValueChange(event.target.value)}
        className={`${controlClass} min-h-0 resize-y ${controlTone(error)}`}
      />
    </Field>
  )
}

interface SelectFieldProps {
  id: string
  label: string
  value: string
  onValueChange: (value: string) => void
  options: { value: string; label: string }[]
  error?: string
  hint?: string
  required?: boolean
}

export function SelectField({
  id,
  label,
  value,
  onValueChange,
  options,
  error,
  hint,
  required,
}: SelectFieldProps) {
  return (
    <Field id={id} label={label} error={error} hint={hint} required={required}>
      <select
        id={id}
        value={value}
        required={required}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onValueChange(event.target.value)}
        className={`${controlClass} ${controlTone(error)} appearance-auto`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

/** Small read-only row used on summary screens. */
export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line py-3 last:border-b-0 sm:flex-row sm:gap-4">
      <dt className="text-[1.02rem] font-bold text-muted sm:w-52 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 text-[1.08rem] wrap-anywhere text-ink">{value}</dd>
    </div>
  )
}
