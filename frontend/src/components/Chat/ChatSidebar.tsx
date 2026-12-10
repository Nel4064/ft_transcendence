import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { getFriends } from '../../api/friends';
import { getMyRsvpScreenings, type Screening } from '../../api/screenings';
import Avatar from '../Avatar/Avatar';
import Button from '../button/Button';
import ScreeningThumb from '../ScreeningThumb/ScreeningThumb';
import Alert from '../Alert/Alert';
import OnlineStatusDot from './OnlineStatusDot';
import { normalizeTitle } from '../../utils/normalizeTitle';

type Friend = {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
};

export type ChatTab = 'groups' | 'friends';

interface ChatSidebarProps {
    activeTab: ChatTab;
    setActiveTab: (tab: ChatTab) => void;
    activeFriendId?: string;
    activeScreeningId?: string;
    unreadCounts: Record<string, number>;
    onlineUserIds: ReadonlySet<string>;
    presenceReady: boolean;
    className?: string;
}

function formatBadgeCount(count: number): string {
    return count > 99 ? '99+' : String(count);
}

export default function ChatSidebar({
    activeTab,
    setActiveTab,
    activeFriendId,
    activeScreeningId,
    unreadCounts,
    onlineUserIds,
    presenceReady,
    className = '',
}: ChatSidebarProps) {
    const { apiFetch } = useAuth();
    const navigate = useNavigate();
    const { t } = useTranslation();
    const [friends, setFriends] = useState<Friend[]>([]);
    const [friendsLoading, setFriendsLoading] = useState(true);
    const [friendsFailed, setFriendsFailed] = useState(false);

    const [eventGroups, setEventGroups] = useState<Screening[]>([]);
    const [groupLoading, setGroupLoading] = useState(true);
    const [groupsFailed, setGroupsFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        async function loadFriends() {
            setFriendsLoading(true);
            setFriendsFailed(false);
            try {
                const friendsData = await getFriends(apiFetch);
                if (!cancelled) setFriends(friendsData);
            } catch {
                if (!cancelled) setFriendsFailed(true);
            } finally {
                if (!cancelled) setFriendsLoading(false);
            }
        }
        void loadFriends();
        return () => { cancelled = true; };
    }, [apiFetch]);

    useEffect(() => {
        let cancelled = false;
        async function loadEventGroups() {
            setGroupLoading(true);
            setGroupsFailed(false);
            try {
                const eventData = await getMyRsvpScreenings(apiFetch);
                if (!cancelled) setEventGroups(eventData.filter(s => s.isGoing));
            } catch {
                if (!cancelled) setGroupsFailed(true);
            } finally {
                if (!cancelled) setGroupLoading(false);
            }
        }
        void loadEventGroups();
        return () => { cancelled = true; };
    }, [apiFetch]);

    const hasUnreadGroups = eventGroups.some((group) => (unreadCounts[group.id] ?? 0) > 0);
    const hasUnreadFriends = friends.some((friend) => (unreadCounts[friend.id] ?? 0) > 0);

    return (
        <aside className={`flex min-h-0 w-full flex-1 flex-col bg-surface md:h-full md:w-80 md:flex-none md:border-r md:border-border ${className}`}>
            <div className="grid grid-cols-2 gap-2 p-3">
                <Button
                    variant={activeTab === 'groups' ? 'primary' : 'secondary'}
                    aria-pressed={activeTab === 'groups'}
                    onClick={() => setActiveTab('groups')}
                    className="relative"
                >
                    <span>{t('chat.sidebar.tabs.groups')}</span>
                    <Alert show={hasUnreadGroups} />
                </Button>
                <Button
                    variant={activeTab === 'friends' ? 'primary' : 'secondary'}
                    aria-pressed={activeTab === 'friends'}
                    onClick={() => setActiveTab('friends')}
                    className="relative"
                >
                    <span>{t('chat.sidebar.tabs.friends')}</span>
                    <Alert show={hasUnreadFriends} />
                </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <div>
                    {activeTab === 'groups' && (
                        groupLoading ? (
                            <p className="text-center text-sm text-text-muted">{t('chat.sidebar.loadingGroups')}</p>
                        ) : groupsFailed ? (
                            <p className="text-center text-sm text-text-muted">{t('chat.sidebar.groupsLoadFailed')}</p>
                        ) : eventGroups.length === 0 ? (
                            <p className="text-center text-sm text-text-muted">{t('chat.sidebar.groupsEmpty')}</p>
                        ) : (
                            <div className="space-y-2">
                                {eventGroups.map((group) => {
                                    const unreadCount = unreadCounts[group.id] ?? 0;
                                    const hasUnread = unreadCount > 0;
                                    return (
                                        <button
                                            key={group.id}
                                            type="button"
                                            onClick={() => navigate(`/chat/group/${group.id}`)}
                                            className={`w-full flex items-center gap-3 rounded-lg p-3 text-left transition-colors 
                                                ${activeScreeningId === group.id ? 'bg-bg text-text' : 'text-text-muted hover:bg-bg hover:text-text'}
                                            `}
                                        >
                                            <ScreeningThumb
                                                src={group.posterUrl}
                                                title={group.filmTitle}
                                                height={84}
                                            />
                                            <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                                                <span className="truncate font-medium">
                                                    {normalizeTitle(group.filmTitle)}
                                                </span>
                                                {hasUnread && (
                                                    <span
                                                        aria-label={t('chat.sidebar.unreadCount', { count: unreadCount })}
                                                        className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-semibold text-white tabular-nums"
                                                    >
                                                        {formatBadgeCount(unreadCount)}
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )
                    )}
                    {activeTab === 'friends' && (
                        friendsLoading ? (
                            <p className="text-center text-sm text-text-muted">{t('chat.sidebar.loading')}</p>
                        ) : friendsFailed ? (
                            <p className="text-center text-sm text-text-muted">{t('chat.sidebar.loadFailed')}</p>
                        ) : friends.length === 0 ? (
                            <p className="text-center text-sm text-text-muted">{t('chat.sidebar.noFriends')}</p>
                        ) : (
                            <div className="space-y-2">
                                {friends.map((f) => {
                                    const name = f.displayName || f.username;
                                    const unreadCount = unreadCounts[f.id] ?? 0;
                                    const hasUnread = unreadCount > 0;
                                    const isOnline = onlineUserIds.has(f.id);
                                    return (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => navigate(`/chat/${f.id}`)}
                                            className={`w-full flex items-center gap-3 rounded-lg p-3 text-left transition-colors 
                                                ${activeFriendId === f.id ? 'bg-bg text-text' : 'text-text-muted hover:bg-bg hover:text-text'}
                                            `}
                                        >
                                            <span className="relative shrink-0">
                                                <Avatar
                                                    src={f?.avatarUrl}
                                                    name={name}
                                                    size={56}
                                                />
                                                {presenceReady && <OnlineStatusDot isOnline={isOnline} />}
                                            </span>
                                            <span className="min-w-0 flex-1 flex items-center justify-between gap-2">
                                                <span className="truncate font-medium">
                                                    {name}
                                                </span>
                                                {hasUnread && (
                                                    <span
                                                        aria-label={t('chat.sidebar.unreadCount', { count: unreadCount })}
                                                        className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-semibold text-white tabular-nums"
                                                    >
                                                        {formatBadgeCount(unreadCount)}
                                                    </span>
                                                )}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )
                    )}
                </div>
            </div>
        </aside>
    );
}