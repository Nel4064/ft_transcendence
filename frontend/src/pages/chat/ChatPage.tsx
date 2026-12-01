import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { io, type Socket } from 'socket.io-client';
import BackButton from '../../components/BackButton/BackButton';
import Heading from '../../components/Heading/Heading';
import ChatWindow from '../../components/Chat/ChatWindow';
import ChatSidebar, { type ChatTab } from '../../components/Chat/ChatSidebar';
import { useAuth } from '../../context/AuthContext';
import { useChatNotification } from '../../context/ChatNotificationContext';

export default function ChatPage() {
    const { friendId, screeningId } = useParams();
    const { user } = useAuth();
    const { unreadById, setActiveChatTarget, clearUnreadFor } = useChatNotification();
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState<ChatTab>(screeningId ? 'groups' : 'friends');
    const [chatSocket, setChatSocket] = useState<Socket | null>(null);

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
        if (!user?.id) {
            setChatSocket(null);
            return;
        }

        const token = localStorage.getItem('token') || localStorage.getItem('jwt_token');
        const socket = io('/chat', {
            auth: { token: token ? `Bearer ${token}` : '' },
        });

        setChatSocket(socket);
        return () => {
            socket.disconnect();
            setChatSocket(null);
        };
    }, [user?.id]);

    const isFriendsTab = activeTab === 'friends';
    const backPath = isFriendsTab ? '/friends' : '/screenings';
    const backLabel = isFriendsTab ? t('navbar.friends') : t('navbar.screenings');

    return (
        <main data-full-height className="mx-auto flex h-full w-full max-w-[1200px] min-h-0 flex-col px-4 py-6">
            <div className="mb-4 flex items-center justify-between gap-4">
                <Heading className="tracking-tight">{t('chat.pageTitle')}</Heading>
                <BackButton label={backLabel} onClick={() => navigate(backPath)} />
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface md:flex-row">
                <ChatSidebar
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    activeFriendId={friendId}
                    activeScreeningId={screeningId}
                    unreadCounts={unreadById}
                />

                <section className="min-h-0 min-w-0 flex-1">
                    <ChatWindow
                        key={`${activeTab}:${activeTab === 'friends' ? friendId : screeningId}`}
                        type={activeTab === 'friends' ? 'DIRECT' : 'EVENT'}
                        conversationId={activeTab === 'friends' ? friendId : screeningId}
                        socket={chatSocket}
                    />
                </section>
            </div>
        </main>
    );
}