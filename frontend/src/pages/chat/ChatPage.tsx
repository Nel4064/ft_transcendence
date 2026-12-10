import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '../../components/BackButton/BackButton';
import Heading from '../../components/Heading/Heading';
import ChatWindow from '../../components/Chat/ChatWindow';
import ChatSidebar, { type ChatTab } from '../../components/Chat/ChatSidebar';
import { useChatNotification } from '../../context/ChatNotificationContext';

type PresenceUpdate = {
    userId: string;
    isOnline: boolean;
};

export default function ChatPage() {
    const { friendId, screeningId } = useParams();
    const {
        unreadById,
        socket: chatSocket,
        setActiveChatTarget,
        clearUnreadFor,
    } = useChatNotification();
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState<ChatTab>(screeningId ? 'groups' : 'friends');
    const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
    const [presenceReady, setPresenceReady] = useState(false);

    useEffect(() => {
        if (screeningId) {
            setActiveTab('groups');
        } else if (friendId) {
            setActiveTab('friends');
        }
    }, [screeningId, friendId]);

    useEffect(() => {
        const currentId = activeTab === 'friends' ? friendId : screeningId;
        const currentType = activeTab === 'friends' ? 'DIRECT' : 'EVENT';

        setActiveChatTarget(currentId ? { type: currentType, id: currentId } : null);
        if (currentId) {
            clearUnreadFor(currentId, currentType);
        }
    }, [activeTab, friendId, screeningId, setActiveChatTarget, clearUnreadFor]);

    useEffect(() => {
        return () => {
            setActiveChatTarget(null);
        };
    }, [setActiveChatTarget]);

    useEffect(() => {
        if (!chatSocket) {
            setOnlineUserIds(new Set());
            setPresenceReady(false);
            return;
        }

        let isActive = true;

        const handlePresenceUpdate = ({ userId, isOnline }: PresenceUpdate) => {
            setOnlineUserIds((current) => {
                if (current.has(userId) === isOnline) return current;
                const next = new Set(current);
                if (isOnline) next.add(userId);
                else next.delete(userId);
                return next;
            });
        };

        const requestPresence = () => {
            setPresenceReady(false);
            chatSocket.emit('presence:sync', (res?: { status?: string; onlineUserIds?: string[] }) => {
                if (!isActive || !chatSocket.connected || res?.status !== 'ok' || !Array.isArray(res.onlineUserIds)) {
                    return;
                }
                setOnlineUserIds(new Set(res.onlineUserIds));
                setPresenceReady(true);
            });
        };

        const handleDisconnect = () => setPresenceReady(false);

        chatSocket.on('presence:update', handlePresenceUpdate);
        chatSocket.on('connect', requestPresence);
        chatSocket.on('disconnect', handleDisconnect);

        if (chatSocket.connected) requestPresence();

        return () => {
            isActive = false;
            chatSocket.off('presence:update', handlePresenceUpdate);
            chatSocket.off('connect', requestPresence);
            chatSocket.off('disconnect', handleDisconnect);
        };
    }, [chatSocket]);

    const isFriendsTab = activeTab === 'friends';
    const backPath = isFriendsTab ? '/friends' : '/screenings';
    const backLabel = isFriendsTab ? t('navbar.friends') : t('navbar.screenings');
    // on mobile, a conversation in the URL takes the whole box: the list is hidden
    const hasConversation = Boolean(friendId || screeningId);

    return (
        <main data-full-height className="mx-auto flex h-full w-full max-w-[1200px] min-h-0 flex-col px-4 py-6">
            <div className="mb-4 flex items-center justify-between gap-4">
                <Heading className="tracking-tight">{t('chat.pageTitle')}</Heading>
                <BackButton label={backLabel} onClick={() => navigate(backPath)} />
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface md:flex-row">
                <ChatSidebar
                    className={hasConversation ? 'max-md:hidden' : ''}
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    activeFriendId={friendId}
                    activeScreeningId={screeningId}
                    unreadCounts={unreadById}
                    onlineUserIds={onlineUserIds}
                    presenceReady={presenceReady}
                />

                <section className={`min-h-0 min-w-0 flex-1 ${hasConversation ? '' : 'max-md:hidden'}`}>
                    <ChatWindow
                        key={`${activeTab}:${activeTab === 'friends' ? friendId : screeningId}`}
                        type={activeTab === 'friends' ? 'DIRECT' : 'EVENT'}
                        conversationId={activeTab === 'friends' ? friendId : screeningId}
                        socket={chatSocket}
                        onlineUserIds={onlineUserIds}
                        presenceReady={presenceReady}
                    />
                </section>
            </div>
        </main>
    );
}