import type { CSSProperties, ReactNode } from 'react'

interface ReviewFieldProps {
  label: string
  /** The id of the control the label names. Omit for a group of controls (the label is then plain text). */
  htmlFor?: string
  flagged: boolean
  confirmed: boolean
  onConfirmChange: (checked: boolean) => void
  /** Text beside the confirm checkbox, e.g. "Confirm name". */
  confirmLabel: string
  style?: CSSProperties
  children: ReactNode
}

/**
 * One reviewable field of a medicine row. A field the extraction flagged is tinted amber,
 * says so in words, and needs its own confirmation before the plan can be generated.
 */
export function ReviewField({
  label,
  htmlFor,
  flagged,
  confirmed,
  onConfirmChange,
  confirmLabel,
  style,
  children,
}: ReviewFieldProps) {
  const labelText = flagged ? `${label} (Flagged)` : label
  return (
    <div className={`field ${flagged ? 'field--review' : ''}`} style={style}>
      {htmlFor ? (
        <label className="field-label" htmlFor={htmlFor}>
          {labelText}
        </label>
      ) : (
        <span className="field-label">{labelText}</span>
      )}
      {children}
      {flagged && (
        <label className="confirm-check">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => onConfirmChange(e.target.checked)}
          />
          {confirmLabel}
        </label>
      )}
    </div>
  )
}
