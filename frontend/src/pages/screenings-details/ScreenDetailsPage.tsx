import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link} from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import defaultMovie from '../../assets/default-movie.jpg'
import { useAuth } from '../../context/AuthContext'
import { useDialog } from '../../context/DialogContext'
import Button, { buttonClass } from '../../components/button/Button'
import BackButton from '../../components/BackButton/BackButton'
import AvatarLink from '../../components/Avatar/AvatarLink'
import Icon from '../../components/Icon/Icon'
import type { Screening } from '../../api/screenings'
import { getScreening, rsvp, cancelRsvp, removeScreening } from '../../api/screenings'
import Loader from '../../components/Loader/Loader'
import Heading from '../../components/Heading/Heading'
import { useDateLocale } from '../../utils/dateLocale'
import ScreeningFilesManager from '../../components/ScreeningFiles/ScreeningFilesManager'
import AddToCalendar from '../../components/AddToCalendar/AddToCalendar'
import { screeningCalendarEvent } from '../../utils/screeningCalendarEvent'

const posterClass = "w-64 shrink-0 self-start rounded-md shadow-card"
const synopsisClass = "text-body text-text-muted"
const boxClass = "p-4 bg-surface border border-border rounded-lg shadow-card"

// 118 -> "1h58"
function formatRuntime(minutes: number) {
    const h = Math.floor(minutes / 60)
    const m = String(minutes % 60).padStart(2, '0')
    return `${h}h${m}`
}

function ScreenDetailsPage() {
    const { t, i18n } = useTranslation()
    const { id } = useParams()
    const navigate = useNavigate()

    const { user, apiFetch } = useAuth()
    const { alert } = useDialog()
    const [screening, setScreening] = useState<Screening | null>(null)
    const [isLoading, setIsLoading] = useState(true)

    const currentLang = i18n.language?.split('-')[0] || 'en'
    const dateLocale = useDateLocale()

    const pickLang = (map?: Record<string, string> | null) =>
        map?.[currentLang] || (currentLang === 'zh' ? map?.zh : undefined)

    const displayTitle = screening
        ? (pickLang(screening.titleTranslations) || screening.filmTitle)
        : ''
    const displaySynopsis = screening
        ? (pickLang(screening.synopsisTranslations) || screening.synopsis)
        : null

    useEffect(() => {
        if (!id) return
        setIsLoading(true)
        getScreening(apiFetch, id)
            .then((data: Screening) => {
                setScreening(data)
            })
            .catch((error) => {
                console.error(error)
                setScreening(null)
            })
            .finally(() => {
                setIsLoading(false)
            })
    }, [id, apiFetch])

    const isPast = screening ? new Date(screening.startsAt) < new Date() : false

    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1)
        } else {
            navigate('/screenings')
        }
    }

    const handleRsvpClick = async () => {
        if (!screening || isPast) return

        const newIsGoing = !screening.isGoing
        const currentCount = screening.totalGoingCount || 0

        setScreening({
            ...screening,
            isGoing: newIsGoing,
            totalGoingCount: newIsGoing ? currentCount + 1 : currentCount - 1
        })

        try {
            if (screening.isGoing) {
                await cancelRsvp(apiFetch, screening.id)
            } else {
                await rsvp(apiFetch, screening.id)
            }
        } catch (error: any) {
            setScreening({
                ...screening,
                isGoing: !newIsGoing,
                totalGoingCount: newIsGoing ? currentCount - 1 : currentCount + 1
            })

            const errText = String(error?.message || error)
            const isNotFound = error?.status === 404 || errText.includes('404') || errText.includes('Not Found') || errText.includes("La séance n'est plus disponible")
            const isBadRequest = error?.status === 400 || errText.includes('passée')

            if (isNotFound) {
                await alert(t('screeningDetails.errors.notFound'), { tone: 'error' })
                navigate('/screenings')
            } else if (isBadRequest) {
                alert(t('screeningDetails.errors.pastSession'), { tone: 'error' })
            } else {
                alert(t('screeningDetails.errors.saveFailed'), { tone: 'error' })
            }
        }
    }

    async function handleRemove() {
        if (!screening || isPast || !screening.externalCinemaId || !screening.externalShowId) return
        await removeScreening(apiFetch, screening.externalCinemaId, screening.externalShowId)
        navigate('/screenings')
    }

    if (isLoading) {
        return <main className="py-12 px-10"><Loader /></main>
    }

    if (!screening) {
        return (
            <main className="py-12 px-10 flex flex-col items-center justify-center text-center">
                <h2 className="text-xl font-bold text-text mb-2">{t('screeningDetails.unavailable.heading')}</h2>
                <p className="text-text-muted mb-4">{t('screeningDetails.unavailable.message')}</p>
                <Button variant="primary" onClick={() => navigate('/screenings')}>
                    {t('screeningDetails.unavailable.backButton')}
                </Button>
            </main>
        )
    }

    const start = new Date(screening.startsAt)
    const date = start.toLocaleDateString(dateLocale, { weekday: 'long', day: 'numeric', month: 'long' })
    const time = start.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })
    const friendsList = screening.friendsGoing || []
    const totalGoing = screening.totalGoingCount || 0
    const friendsGoingCount = screening.friendsGoingCount ?? friendsList.length

    const calendarEvent = screeningCalendarEvent(
        screening,
        displayTitle,
        displaySynopsis || t('screeningDetails.calendar.defaultDescription'),
    )

    return (
        <main className="max-w-[1000px] mx-auto py-12 px-10">
            <div className="mb-6">
                <BackButton label={t('screeningDetails.back', 'Back')} onClick={handleBack} />
            </div>

            <section className="flex flex-col md:flex-row gap-8 mb-12">
                <img src={screening.posterUrl ?? defaultMovie} alt={displayTitle} className={posterClass} />
                <div>
                    <Heading className="mb-4">{displayTitle}</Heading>
                    <dl className="mb-4 flex flex-col gap-1 text-body">
                        {screening.director && (
                            <div>
                                <dt className="inline font-bold text-text">{t('screeningDetails.director')} </dt>
                                <dd className="inline text-text-muted">{screening.director}</dd>
                            </div>
                        )}
                        {screening.cast && (
                            <div>
                                <dt className="inline font-bold text-text">{t('screeningDetails.cast')} </dt>
                                <dd className="inline text-text-muted">{screening.cast}</dd>
                            </div>
                        )}
                        {screening.runtimeMinutes && (
                            <div>
                                <dt className="inline font-bold text-text">{t('screeningDetails.duration')} </dt>
                                <dd className="inline text-text-muted">{formatRuntime(screening.runtimeMinutes)}</dd>
                            </div>
                        )}
                    </dl>
                    <p className={synopsisClass}>{displaySynopsis ?? t('screeningDetails.noSynopsis')}</p>
                    {screening.attachments && screening.attachments.length > 0 && (
                        <div className="mt-4 text-body flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="font-bold text-text">
                                {t('screeningDetails.moreInformation')}
                            </span>
                            {screening.attachments.map((item) => (
                                <a
                                    key={item.url}
                                    href={item.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-brand underline"
                                >
                                    {item.name}
                                </a>
                            ))}
                        </div>
                    )}
                    {screening.trailerUrl && (
                        <section className="mt-6">
                            <Heading level="section" className="mb-4">{t('screeningDetails.trailer')}</Heading>
                            <div className={boxClass}>
                                <video src={screening.trailerUrl} controls className="w-full rounded-md" />
                            </div>
                        </section>
                    )}
                </div>
            </section>
            <ul className="flex flex-col gap-4 mt-6">
                <li key={screening.id} className="flex items-center justify-between p-4 bg-surface border border-border rounded-lg text-body text-text-muted">
                    <div>
                        <p className="flex gap-2 items-center text-body text-text font-medium">
                            <Icon name="calendar-event" />
                            {t('screeningDetails.dateAtTime', { date, time })}{screening.version && ` · ${screening.version}`}
                        </p>
                        <p className="flex gap-2 items-center text-body text-text-muted mt-1 mb-3">
                            <Icon name="map-pin" />
                            {screening.cinemaName} - {screening.cinemaAddress}, {screening.cinemaCity}
                        </p>
                        {screening.isGoing && !isPast && (
                            <AddToCalendar
                                event={calendarEvent}
                                className="ml-6 mb-2"
                            />
                        )}
                    </div>
                    <button
                        onClick={handleRsvpClick}
                        disabled={isPast}
                        className={`ml-4 px-6 py-2 text-[14px] font-semibold rounded-xl transition-colors shrink-0
                            ${isPast ? 'opacity-50 cursor-not-allowed ' : ''}
                            ${screening.isGoing
                                ? 'bg-green-100 text-green-800 border border-transparent'
                                : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                            }`}
                    >
                        {screening.isGoing ? t('screeningDetails.actions.going') : t('screeningDetails.actions.rsvp')}
                    </button>
                </li>

                <li className="flex items-center justify-between p-4 bg-surface border border-border rounded-lg text-body text-text-muted ">
                    <div>
                        {/* single going line for the page: total, plus how many of them are friends */}
                        <p className="text-body text-text font-medium">
                            {friendsGoingCount > 0
                                // count drives the plural ("1 friend" / "2 friends"), total is the overall number
                                ? t('screeningDetails.goingCountWithFriends', { total: totalGoing, count: friendsGoingCount })
                                : t('screeningDetails.goingCount', { count: totalGoing })}
                        </p>
                        {friendsList.length > 0 && (
                            <ul className="flex flex-wrap gap-2 mt-3">
                                {friendsList.map((friend) => (
                                    <li key={friend.id} title={friend.username}>
                                        <AvatarLink
                                            userId={friend.id}
                                            name={friend.displayName || friend.username}
                                            src={friend.avatarUrl}
                                            size={40}
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </li>

                <div className={`${boxClass} flex items-center justify-between gap-4`}>
                    <div>
                        <p className="text-body font-medium text-text">{t('screeningDetails.groupChat.title')}</p>
                        <p className="text-sm text-text-muted">{t('screeningDetails.groupChat.description')}</p>
                    </div>
                    <Link
                        to={`/chat/group/${screening.id}`}
                        className={buttonClass('primary')}
                    >
                        {t('screeningDetails.groupChat.open')}
                    </Link>
                </div>
            </ul>

            {user?.role === 'ADMIN' && (
                <>
                    <ScreeningFilesManager
                        screening={screening}
                        isPast={isPast}
                        onUpdated={(updated) => setScreening(updated)}
                    />
                    {screening.externalCinemaId != null && screening.externalShowId && !isPast && (
                        <div className="mt-6 flex justify-end">
                            <Button variant="admin" size="lg" onClick={handleRemove}>
                                {t('screeningDetails.actions.removeEvent')}
                            </Button>
                        </div>
                    )}
                </>
            )}
        </main>
    )
}

export default ScreenDetailsPage