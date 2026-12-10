// Export an event to external calendars: Google Calendar link and .ics file (Apple, Outlook, ...)
// Pure functions, no React: the page builds the CalendarEvent, the component only calls these.

export type CalendarEvent = {
	uid: string          // stable id, so re-importing updates the event instead of duplicating it
	title: string
	start: Date
	end: Date
	description?: string
	location?: string
}

// Date -> "20261108T193000Z" (UTC, the format both Google and .ics expect)
function toUtcStamp(date: Date): string {
	return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
}

// .ics text values: \ ; , and line breaks must be escaped (RFC 5545 §3.3.11)
function escapeIcsText(text: string): string {
	return text
		.replace(/\\/g, '\\\\')
		.replace(/;/g, '\\;')
		.replace(/,/g, '\\,')
		.replace(/\r?\n/g, '\\n')
}

// .ics lines must not exceed 75 bytes; longer ones continue on the next line after a space.
// Counted in UTF-8 bytes and cut between characters, so accents and emoji are never split.
function foldIcsLine(line: string): string {
	const encoder = new TextEncoder()
	const parts: string[] = []
	let current = ''
	let bytes = 0
	for (const char of line) {
		const size = encoder.encode(char).length
		const limit = parts.length === 0 ? 75 : 74   // continuation lines start with a space
		if (bytes + size > limit) {
			parts.push(current)
			current = ''
			bytes = 0
		}
		current += char
		bytes += size
	}
	parts.push(current)
	return parts.join('\r\n ')
}

export function googleCalendarUrl(event: CalendarEvent): string {
	const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title })
	if (event.description) params.set('details', event.description)
	if (event.location) params.set('location', event.location)
	// dates added by hand: URLSearchParams would encode the "/" separator as %2F
	const dates = `${toUtcStamp(event.start)}/${toUtcStamp(event.end)}`
	return `https://calendar.google.com/calendar/render?${params}&dates=${dates}`
}

// reminderText: shown by the calendar app 1 hour before the start
export function buildIcs(event: CalendarEvent, reminderText: string): string {
	const lines = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//CineClub//EN',
		'CALSCALE:GREGORIAN',
		'BEGIN:VEVENT',
		`UID:${event.uid}`,
		`DTSTAMP:${toUtcStamp(new Date())}`,
		`DTSTART:${toUtcStamp(event.start)}`,
		`DTEND:${toUtcStamp(event.end)}`,
		`SUMMARY:${escapeIcsText(event.title)}`,
		...(event.description ? [`DESCRIPTION:${escapeIcsText(event.description)}`] : []),
		...(event.location ? [`LOCATION:${escapeIcsText(event.location)}`] : []),
		'BEGIN:VALARM',
		'TRIGGER:-PT1H',
		'ACTION:DISPLAY',
		`DESCRIPTION:${escapeIcsText(reminderText)}`,
		'END:VALARM',
		'END:VEVENT',
		'END:VCALENDAR',
	]
	return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}

// "🎬 Dune: Part Two" -> "Dune_Part_Two.ics" (emoji and characters forbidden in file names removed)
export function icsFilename(name: string): string {
	const safe = name
		.replace(/[\\/:*?"<>|]/g, '')
		.replace(/\p{Extended_Pictographic}/gu, '')
		.trim()
		.replace(/\s+/g, '_')
	return `${safe || 'event'}.ics`
}

export function downloadIcs(event: CalendarEvent, reminderText: string, filename: string): void {
	const blob = new Blob([buildIcs(event, reminderText)], { type: 'text/calendar;charset=utf-8' })
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')
	link.href = url
	link.download = filename
	document.body.appendChild(link)
	link.click()
	link.remove()
	// free the blob once the browser has started the download
	setTimeout(() => URL.revokeObjectURL(url), 0)
}
