import type { Screening } from '../api/screenings'
import type { CalendarEvent } from './calendarEvent'

const DEFAULT_RUNTIME_MINUTES = 120

// Screening -> event for <AddToCalendar>. Title and description come already translated from the page.
export function screeningCalendarEvent(screening: Screening, title: string, description: string): CalendarEvent {
	const start = new Date(screening.startsAt)
	const runtime = screening.runtimeMinutes ?? DEFAULT_RUNTIME_MINUTES
	return {
		uid: `screening-${screening.id}@cineclub`,
		title: `🎬 ${title}`,
		start,
		end: new Date(start.getTime() + runtime * 60_000),
		description,
		// skips missing parts, so "undefined" never shows up in the address
		location: [screening.cinemaName, screening.cinemaAddress, screening.cinemaCity].filter(Boolean).join(', '),
	}
}
