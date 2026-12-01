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

type ChatTargetType = 'DIRECT' | 'EVENT';

type ActiveChatTarget = {
    type: ChatTargetType;
    id?: string;
} | null;

type ChatNotificationContextValue = {
    hasUnread: boolean;
    totalUnread: number;
    unreadById: Record<string, number>;
    socket: Socket | null;
    setActiveChatTarget: (target: ActiveChatTarget) => void;
    clearUnreadFor: (id?: string, type?: ChatTargetType) => void;
    clearAllUnread: () => void;
};

const ChatNotificationContext = createContext<ChatNotificationContextValue | null>(null);

export function ChatNotificationProvider({ children }: { children: ReactNode }) {
    const { user, apiFetch } = useAuth();
    const [unreadById, setUnreadById] = useState<Record<string, number>>({});
    const [socket, setSocket] = useState<Socket | null>(null);
    const activeTargetRef = useRef<ActiveChatTarget>(null);
    const socketRef = useRef<Socket | null>(null);

    const markReadOnServer = useCallback(
        async (targetId: string, type: ChatTargetType) => {
            if (!user?.id || !targetId) return;
            try {
                await apiFetch('/chat/read', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type, targetId }),
                });
            } catch {
                // 网络异常时先保留本地已清状态，下次进入再同步
            }
        },
        [apiFetch, user?.id],
    );

    const clearUnreadFor = useCallback(
        (id?: string, type?: ChatTargetType) => {
            if (!id) return;
            const resolvedType: ChatTargetType =
                type ??
                (activeTargetRef.current?.id === id ? activeTargetRef.current.type : 'DIRECT');

            setUnreadById((prev) => {
                if (!prev[id]) return prev;
                const next = { ...prev };
                delete next[id];
                return next;
            });

            void markReadOnServer(id, resolvedType);
        },
        [markReadOnServer],
    );

    const setActiveChatTarget = useCallback(
        (target: ActiveChatTarget) => {
            activeTargetRef.current = target;
            if (target?.id) {
                clearUnreadFor(target.id, target.type);
            }
        },
        [clearUnreadFor],
    );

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

        let cancelled = false;

        // 1. 登录后拉取离线期间积累的未读计数，并与已收到的实时计数合并
        async function fetchInitialUnread() {
            try {
                const raw = await apiFetch('/chat/unread');
                if (cancelled) return;

                // 兼容两种情况：apiFetch 直接返回解析后的对象，或返回原生 Response
                const data =
                    raw && typeof (raw as Response).json === 'function'
                        ? ((await (raw as Response).json()) as { unreadById?: Record<string, number> })
                        : (raw as { unreadById?: Record<string, number> });

                const serverUnread = data?.unreadById ?? {};
                if (cancelled) return;

                setUnreadById((prev) => {
                    const merged: Record<string, number> = { ...prev };
                    for (const [id, count] of Object.entries(serverUnread)) {
                        if (count > 0 && activeTargetRef.current?.id !== id) {
                            merged[id] = Math.max(merged[id] ?? 0, count);
                        }
                    }
                    return merged;
                });
            } catch {
                // 静默降级，不影响实时 socket
            }
        }
        void fetchInitialUnread();

        // 2. 建立 /chat WebSocket 连接监听实时新消息
        const token = localStorage.getItem('token') || localStorage.getItem('jwt_token');
        const nextSocket = io('/chat', {
            auth: { token: token ? `Bearer ${token}` : '' },
        });
        socketRef.current = nextSocket;
        setSocket(nextSocket);

        const handleIncoming = (message: Message) => {
            if (message.senderId === user.id) return;

            const isEvent = message.type === 'EVENT' || Boolean(message.screeningId);
            const targetId = isEvent ? message.screeningId : message.senderId;
            const targetType: ChatTargetType = isEvent ? 'EVENT' : 'DIRECT';
            if (!targetId) return;

            const current = activeTargetRef.current;
            // 用户当前正在看这个会话时，顺便同步已读且不增加红点
            if (current && current.type === targetType && current.id === targetId) {
                void markReadOnServer(targetId, targetType);
                return;
            }

            setUnreadById((prev) => ({
                ...prev,
                [targetId]: (prev[targetId] ?? 0) + 1,
            }));
        };

        nextSocket.on('newMessage', handleIncoming);
        nextSocket.on('newGroupMessage', handleIncoming);

        return () => {
            cancelled = true;
            nextSocket.off('newMessage', handleIncoming);
            nextSocket.off('newGroupMessage', handleIncoming);
            nextSocket.disconnect();
            socketRef.current = null;
            setSocket((current) => (current === nextSocket ? null : current));
        };
    }, [apiFetch, markReadOnServer, user?.id]);

    const totalUnread = Object.values(unreadById).reduce(
        (sum, count) => sum + (count > 0 ? count : 0),
        0,
    );
    const hasUnread = totalUnread > 0;

    return (
        <ChatNotificationContext.Provider
            value={{
                hasUnread,
                totalUnread,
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