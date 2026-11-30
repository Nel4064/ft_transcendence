import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { io, type Socket } from 'socket.io-client';
import BackButton from '../../components/BackButton/BackButton';
import Heading from '../../components/Heading/Heading';
import ChatWindow, { type Message } from '../../components/Chat/ChatWindow';
import ChatSidebar, { type ChatTab } from '../../components/Chat/ChatSidebar';
import { useAuth } from '../../context/AuthContext';

export default function ChatPage() {
    const { friendId, screeningId } = useParams();
    const { user } = useAuth();
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState<ChatTab>(screeningId ? 'groups' : 'friends');
    const [chatSocket, setChatSocket] = useState<Socket | null>(null);
    const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
    
    const activeConversationRef = useRef<{ tab: ChatTab; id?: string }>({
        tab: activeTab,
        id: screeningId || friendId,
    });

    useEffect(() => {
        if (screeningId) {
            setActiveTab('groups');
        } else if (friendId) {
            setActiveTab('friends');
        }
    }, [screeningId, friendId]);


    useEffect(() => {
        activeConversationRef.current = {
            tab: activeTab,
            id: activeTab === 'friends' ? friendId : screeningId,
        };
    }, [activeTab, friendId, screeningId]);

    useEffect(() => {
        if (!user?.id) {
            setChatSocket(null);
            return;
        }

        const token = localStorage.getItem('token');
        const socket = io('/chat', {
            auth: { token: `Bearer ${token}` },
        });

        const handleNewMessage = (message: Message) => {
            if (message.senderId === user?.id) return;
            const isEvent = message.type === 'EVENT' || !!message.screeningId;
            const targetId = isEvent ? message.screeningId : message.senderId;
            const targetTab: ChatTab = isEvent ? 'groups' : 'friends';
            const current = activeConversationRef.current;
            if (!targetId || (current.tab === targetTab && current.id === targetId)) {
                return;
            }
            setUnreadCounts((curr) => ({
            ...curr,
            [targetId]: (curr[targetId] ?? 0) + 1,
            }));
        };

        socket.on('newMessage', handleNewMessage);
        socket.on('newGroupMessage', handleNewMessage);
    
        setChatSocket(socket);
        return () => {
            socket.off('newMessage', handleNewMessage);
            socket.off('newGroupMessage', handleNewMessage);
            socket.disconnect();
        };

    }, [user?.id]);

    useEffect(() => {
        const currentActiveId = activeTab === 'friends' ? friendId : screeningId;
        if (!currentActiveId) return;

        setUnreadCounts((curr) => {
            if (!curr[currentActiveId]) return curr;
            const updated = { ...curr };
            delete updated[currentActiveId];
            return updated;
        });
    }, [activeTab, friendId, screeningId]);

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
                    unreadCounts={unreadCounts}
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