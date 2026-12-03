import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import RsvpScreeningCard from '../../components/Screenings/RsvpScreeningCard'
import defaultMovie from '../../assets/default-movie.jpg'
import { useAuth } from '../../context/AuthContext'
import { useDialog } from '../../context/DialogContext'
import { type Screening, getMyRsvpScreenings, rsvp, cancelRsvp } from '../../api/screenings'
import { getLocalizedValue } from '../../utils/localizedValue'
import { useDateLocale } from '../../utils/dateLocale'
import { screeningCalendarEvent } from '../../utils/screeningCalendarEvent'
import Loader from '../../components/Loader/Loader'
import Heading from '../../components/Heading/Heading'
import EmptyState from '../../components/EmptyState/EmptyState'
import Pagination from '../../components/Pagination/Pagination'
import Tabs from '../../components/Tabs/Tabs'

const ITEMS_PER_PAGE = 5

export default function ScreeningsPage() {
    const { t, i18n } = useTranslation()
    const [screenings, setScreenings] = useState<Screening[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [activeTab, setActiveTab] = useState<'upcoming' | 'history'>('upcoming')
    const [currentPage, setCurrentPage] = useState(1)
    const { apiFetch } = useAuth()
    const { alert } = useDialog()

    const dateLocale = useDateLocale()

    useEffect(() => {
        setIsLoading(true)
        getMyRsvpScreenings(apiFetch)
            .then((data) => {
                setScreenings(data)
                setIsLoading(false)
            })
            .catch(() => {
                setScreenings([])
                setIsLoading(false)
            })
    }, [apiFetch])

    const handleRsvp = async (screeningId: string) => {
        const targetScreening = screenings.find(s => s.id === screeningId);
        if (!targetScreening) return;

        const isCurrentlyGoing = targetScreening.isGoing;
        setScreenings(prev => prev.map(s =>
            s.id === screeningId
                ? { ...s, isGoing: !isCurrentlyGoing, totalGoingCount: (s.totalGoingCount || 0) + (isCurrentlyGoing ? -1 : 1) }
                : s
        ));
        try {
            if (isCurrentlyGoing) {
                await cancelRsvp(apiFetch, screeningId);
            } else {
                await rsvp(apiFetch, screeningId);
            }
        } catch (error: any) {
            setScreenings(prev => prev.map(s =>
                s.id === screeningId
                    ? { ...s, isGoing: isCurrentlyGoing, totalGoingCount: (s.totalGoingCount || 0) + (isCurrentlyGoing ? 1 : -1) }
                    : s
            ));
            const errText = String(error?.message || error);
            const isNotFound = error?.status === 404 || errText.includes('404') || errText.includes('Not Found') || errText.includes("La séance n'est plus disponible") || errText.includes("introuvable") || errText.includes("annulée");
            const isBadRequest = error?.status === 400 || errText.includes('passée');
            if (isNotFound) {
                alert(t('myScreenings.errors.notFound'), { tone: 'error' });
                setScreenings(prev => prev.filter(s => s.id !== screeningId));
            } else if (isBadRequest) {
                alert(t('myScreenings.errors.pastSession'), { tone: 'error' });
            } else {
                alert(t('myScreenings.errors.saveFailed'), { tone: 'error' });
            }
        }
    }

    const handleTabChange = (tab: 'upcoming' | 'history') => {
        setActiveTab(tab)
        setCurrentPage(1)
    }

    const now = new Date();
    const upcomingScreenings = screenings.filter(s => s.startsAt && new Date(s.startsAt) >= now);
    const historyScreenings = screenings.filter(s => s.startsAt && new Date(s.startsAt) < now && s.isGoing);
    const displayedScreenings = activeTab === 'upcoming' ? upcomingScreenings : historyScreenings;

    const totalPages = Math.max(1, Math.ceil(displayedScreenings.length / ITEMS_PER_PAGE));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
    const paginatedScreenings = displayedScreenings.slice(startIndex, startIndex + ITEMS_PER_PAGE);

    return (
        <div className="w-full md:w-3/4 max-w-[800px] mx-auto py-6 px-4 md:px-0">
            <div className="mb-6 text-left">
                <Heading className="tracking-tight mb-1">
                    {t('myScreenings.heading')}
                </Heading>
                <p className="text-small text-text-muted mb-6">
                    {t('myScreenings.subtitle')}
                </p>
                <Tabs
                    value={activeTab}
                    onChange={handleTabChange}
                    tabs={[
                        { id: 'upcoming', label: `${t('myScreenings.tabs.upcoming')} (${upcomingScreenings.length})` },
                        { id: 'history', label: `${t('myScreenings.tabs.history')} (${historyScreenings.length})` },
                    ]}
                />
            </div>
            {isLoading ? (
                <Loader text={t('myScreenings.loading')} />
            ) : displayedScreenings.length === 0 ? (
                <EmptyState
                    message={activeTab === 'upcoming'
                        ? t('myScreenings.empty.upcoming')
                        : t('myScreenings.empty.history')}
                />
            ) : (
                <>
                    <div className="flex flex-col gap-3">
                        {paginatedScreenings.map((s) => {
                            let formattedDate = t('myScreenings.dateTbd');
                            if (s.startsAt) {
                                try {
                                    const dateObj = new Date(s.startsAt);
                                    formattedDate = `${dateObj.toLocaleDateString(dateLocale, {
                                        weekday: 'short', day: 'numeric', month: 'short', year: activeTab === 'history' ? 'numeric' : undefined
                                    })}, ${dateObj.toLocaleTimeString(dateLocale, {
                                        hour: '2-digit', minute: '2-digit'
                                    })}`;
                                } catch (e) { }
                            }
                            const localizedTitle = getLocalizedValue(
                                s.titleTranslations,
                                i18n.language,
                                s.filmTitle || t('myScreenings.unknownTitle'),
                            )
                            return (
                                <RsvpScreeningCard
                                    key={s.id}
                                    id={s.id}
                                    movie={localizedTitle}
                                    image={s.posterUrl ?? defaultMovie}
                                    cinema={s.cinemaName || t('myScreenings.unknownCinema')}
                                    dateFormatted={formattedDate}
                                    initialIsGoing={!!s.isGoing}
                                    initialGoingCount={s.totalGoingCount || 0}
                                    disabled={activeTab === 'history'}
                                    onRsvp={handleRsvp}
                                    friendsGoingCount={s.friendsGoingCount ?? s.friendsGoing?.length ?? 0}
                                    calendarEvent={activeTab === 'upcoming' && s.startsAt
                                        ? screeningCalendarEvent(
                                            s,
                                            localizedTitle,
                                            getLocalizedValue(s.synopsisTranslations, i18n.language, s.synopsis ?? '')
                                                || t('screeningDetails.calendar.defaultDescription'),
                                        )
                                        : undefined}
                                />
                            );
                        })}
                    </div>

                    <Pagination
                        page={safePage}
                        totalPages={totalPages}
                        onPageChange={setCurrentPage}
                        className="pt-4 border-t border-gray-200"
                    />

                </>
            )}
        </div>
    )
}