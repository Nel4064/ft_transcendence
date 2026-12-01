import { useTranslation } from 'react-i18next'
import Button, { buttonClass } from '../button/Button'
import { downloadIcs, googleCalendarUrl, icsFilename, type CalendarEvent } from '../../utils/calendarEvent'

type AddToCalendarProps = {
    event: CalendarEvent
    filename?: string       // .ics file name, defaults to one built from the title
    className?: string
}

// flex-wrap: on a narrow phone the second button goes to the next line instead of overflowing
const wrapperClass = "flex flex-wrap gap-2"

// Display only: the parent builds the event (title, dates, place)
function AddToCalendar({ event, filename, className = '' }: AddToCalendarProps) {
    const { t } = useTranslation()

    return (
        <div className={`${wrapperClass} ${className}`.trim()}>
            {/* Google: navigation to another site, so a real link */}
            <a
                href={googleCalendarUrl(event)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass('calendar', 'sm')}
            >
                {t('screeningDetails.calendar.google')}
            </a>
            {/* .ics: an action (file download), so a button */}
            <Button
                variant="calendar"
                size="sm"
                onClick={() => downloadIcs(event, t('screeningDetails.calendar.reminder'), filename ?? icsFilename(event.title))}
            >
                {t('screeningDetails.calendar.ics')}
            </Button>
        </div>
    )
}

export default AddToCalendar
