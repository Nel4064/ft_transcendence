import { useTranslation } from 'react-i18next'

const LOCALE_MAP: Record<string, string> = {
	en: 'en-GB',
	fr: 'fr-FR',
	zh: 'zh-CN',
}

// i18next language ("fr", "zh-CN", ...) -> locale for Intl / toLocale*String ("fr-FR", ...)
export function toDateLocale(language = 'en'): string {
	return LOCALE_MAP[language.toLowerCase().slice(0, 2)] ?? 'en-GB'
}

// Hook version: the component re-renders when the language changes
export function useDateLocale(): string {
	const { i18n } = useTranslation()
	return toDateLocale(i18n.language)
}

// Date -> "2026-12-01" in the viewer's time zone (toISOString() would use UTC and can shift the day)
export function toDayKey(date: string | Date): string {
	const d = new Date(date)
	const mm = String(d.getMonth() + 1).padStart(2, '0')
	const dd = String(d.getDate()).padStart(2, '0')
	return `${d.getFullYear()}-${mm}-${dd}`
}

// Midnight of today, tomorrow, ... (count days)
export function nextDays(count: number, from = new Date()): Date[] {
	return Array.from({ length: count }, (_, i) =>
		new Date(from.getFullYear(), from.getMonth(), from.getDate() + i))
}
