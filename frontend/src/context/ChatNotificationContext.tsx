import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import type { Message } from '../components/Chat/ChatWindow';

type ActiveChatTarget = {
    type: 'DIRECT' | 'EVENT';
    id?: string;
} | null;

type ChatNotificationContextValue = {
    hasUnread: boolean;
    unreadById: Record<string, number>;
    socket: Socket | null;
    setActiveChatTarget: (target: ActiveChatTarget) => void;
    clearUnreadFor: (id?: string) => void;
    clearAllUnread: () => void;
};

const ChatNotificationContext = createContext<ChatNotificationContextValue | null>(null);

export function ChatNotificationProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const [unreadById, setUnreadById] = useState<Record<string, number>>({});
    const [socket, setSocket] = useState<Socket | null>(null);
    const activeTargetRef = useRef<ActiveChatTarget>(null);
    const socketRef = useRef<Socket | null>(null);

    const setActiveChatTarget = useCallback((target: ActiveChatTarget) => {
        activeTargetRef.current = target;
        if (target?.id) {
            setUnreadById((prev) => {
                if (!prev[target.id!]) return prev;
                const next = { ...prev };
                delete next[target.id!];
                return next;
            });
        }
    }, []);

    const clearUnreadFor = useCallback((id?: string) => {
        if (!id) return;
        setUnreadById((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
        });
    }, []);

    const clearAllUnread = useCallback(() => {
        setUnreadById({});
    }, []);

    useEffect(() => {
        if (!user?.id) {
            socketRef.current?.disconnect();
            socketRef.current = null;
            setSocket(null);
            setUnreadById({});
            return;
        }

        const token = localStorage.getItem('token') || localStorage.getItem('jwt_token');
        const socket = io('/chat', {
            auth: { token: token ? `Bearer ${token}` : '' },
        });
        socketRef.current = socket;
        setSocket(socket);

        const handleIncoming = (message: Message) => {
            console.log('[group unread debug]', {
                myId: user?.id,
                senderId: message?.senderId,
                type: message?.type,
                screeningId: message?.screeningId,
                raw: message,
            });
            if (message.senderId === user.id) return;

            const isEvent = message.type === 'EVENT' || Boolean(message.screeningId);
            const targetId = isEvent ? message.screeningId : message.senderId;
            const targetType: 'DIRECT' | 'EVENT' = isEvent ? 'EVENT' : 'DIRECT';
            if (!targetId) return;

            const current = activeTargetRef.current;
            // 用户当前正在看这个会话时，不增加未读红点
            if (current && current.type === targetType && current.id === targetId) {
                return;
            }

            setUnreadById((prev) => ({
                ...prev,
                [targetId]: (prev[targetId] ?? 0) + 1,
            }));
        };

        socket.on('newMessage', handleIncoming);
        socket.on('newGroupMessage', handleIncoming);
        return () => {
            socket.off('newMessage', handleIncoming);
            socket.off('newGroupMessage', handleIncoming);
            socket.disconnect();
            socketRef.current = null;
            setSocket((current) => current === socket ? null : current);
        };
    }, [user?.id]);

    const hasUnread = Object.values(unreadById).some((count) => count > 0);

    return (
        <ChatNotificationContext.Provider
            value={{
                hasUnread,
                unreadById,
                socket,
                setActiveChatTarget,
                clearUnreadFor,
                clearAllUnread,
            }}
        >
            {children}
        </ChatNotificationContext.Provider>
    );
}

export function useChatNotification() {
    const ctx = useContext(ChatNotificationContext);
    if (!ctx) {
        throw new Error('useChatNotification must be used inside ChatNotificationProvider');
    }
    return ctx;
}