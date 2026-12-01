type CountBadgeProps = {
    count: number
    max?: number        // above it, shows "99+" so the width stays small
    className?: string
}

// Solid (unlike <Badge>'s soft tones): it has to catch the eye next to a link or tab
const base = "inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-danger text-white text-small font-semibold leading-none tabular-nums"

// Renders nothing when count is 0, so callers don't need their own `count > 0 &&`
function CountBadge({ count, max = 99, className = '' }: CountBadgeProps) {
    if (count <= 0) return null
    return (
        <span className={`${base} ${className}`.trim()}>
            {count > max ? `${max}+` : count}
        </span>
    )
}

export default CountBadge
