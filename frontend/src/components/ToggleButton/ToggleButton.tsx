import type { ReactNode } from 'react'

type ToggleButtonProps = {
    pressed: boolean        // on (e.g. "Going ✓") or off (e.g. "RSVP")
    onLabel: ReactNode
    offLabel: ReactNode
    busyLabel?: ReactNode   // shown while busy (e.g. "..."); defaults to the current label
    onClick: () => void
    disabled?: boolean      // not available (e.g. past screening): dimmed
    busy?: boolean          // request in progress: clicks ignored, look unchanged
    className?: string      // layout only (margins, shrink-0), not colors
}

// On/off button, separate from <Button>: its look is its state, not a variant
// inline-grid: every label sits in the same cell (row 1 / col 1), so the widest one
// sets the width and the button keeps the same size and position when toggled
const base = "inline-grid place-items-center px-6 py-2 text-small font-semibold rounded-lg transition-colors"
const onClass = "bg-success-light text-success-dark border border-transparent"
const offClass = "bg-surface border border-border text-text-muted hover:bg-bg"
const disabledClass = "opacity-50 cursor-not-allowed"
const cellClass = "col-start-1 row-start-1"

// Display only: the parent owns the state and does the request
function ToggleButton({
    pressed, onLabel, offLabel, busyLabel, onClick,
    disabled = false, busy = false, className = '',
}: ToggleButtonProps) {
    const current = busy && busyLabel !== undefined ? busyLabel : (pressed ? onLabel : offLabel)

    return (
        <button
            type="button"
            aria-pressed={pressed}     // screen readers announce it as a toggle, "pressed" or "not pressed"
            aria-busy={busy || undefined}
            onClick={onClick}
            disabled={disabled || busy}
            className={`${base} ${pressed ? onClass : offClass} ${disabled ? disabledClass : ''} ${className}`.trim()}
        >
            {/* invisible copies only reserve the width; screen readers skip them */}
            <span aria-hidden="true" className={`${cellClass} invisible`}>{onLabel}</span>
            <span aria-hidden="true" className={`${cellClass} invisible`}>{offLabel}</span>
            <span className={cellClass}>{current}</span>
        </button>
    )
}

export default ToggleButton
