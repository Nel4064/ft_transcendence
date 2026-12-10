import type { ReactNode } from 'react'

export type TabItem<T extends string> = {
    id: T
    label: ReactNode
    badge?: ReactNode   // e.g. <CountBadge count={3} />
}

type TabsProps<T extends string> = {
    tabs: TabItem<T>[]
    value: T
    onChange: (id: T) => void
    ariaLabel?: string
    className?: string
}

// Scrolls sideways instead of wrapping when the tabs don't fit (narrow phones, long FR/ZH labels)
const listClass = "flex overflow-x-auto border-b border-border"
// min-h-11 = 44px: comfortable touch target
const tabClass = "flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-11 px-2 sm:px-4 border-b-2 text-small font-semibold text-center whitespace-normal sm:whitespace-nowrap transition-colors"
const activeClass = "border-brand text-brand"
const inactiveClass = "border-transparent text-text-muted hover:text-text"

// Display only: the parent owns the active tab and renders the matching content
function Tabs<T extends string>({ tabs, value, onChange, ariaLabel, className = '' }: TabsProps<T>) {
    return (
        <div role="tablist" aria-label={ariaLabel} className={`${listClass} ${className}`.trim()}>
            {tabs.map((tab) => {
                const isActive = tab.id === value
                return (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => onChange(tab.id)}
                        className={`${tabClass} ${isActive ? activeClass : inactiveClass}`}
                    >
                        {tab.label}
                        {tab.badge}
                    </button>
                )
            })}
        </div>
    )
}

export default Tabs
