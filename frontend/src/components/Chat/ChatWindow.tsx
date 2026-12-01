import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { getDirectHistory, getGroupHistory, ChatErrorCode } from '../../api/chat'
import type { Socket } from 'socket.io-client'
import AvatarLink from '../Avatar/AvatarLink'
import FeedbackMessage from '../Message/Message'
import MessageBubble from './MessageBubble'
import ScreeningThumbLink from '../ScreeningThumb/ScreeningThumbLink'
import { isSameDate, getMessageDateLabel } from '../../utils/formatMessageTime'
import { getDateLocale } from '../../utils/formatRelativeTime'
import { mergeMessages, shouldGroupMessage } from '../../utils/groupedMessages'
import { getScreening, type Screening } from '../../api/screenings'

const UUID_REGEX =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getErrorStatus(error: unknown): number | undefined {
	if (typeof error === 'object' && error !== null && 'status' in error) {
		const status = (error as { status?: unknown }).status;
		return typeof status === 'number' ? status : undefined;
	}
	return undefined;
}

export type MessageType = 'DIRECT' | 'EVENT';

export type Message = {
	id: string;
	type: MessageType;
	content: string;
	senderId: string;
	receiverId: string | null;
	screeningId: string | null;
	createdAt: string;
	sender: {
		id: string;
		username: string;
		displayName: string;
		avatarUrl?: string | null;
	};
};

export type FriendUser = {
	id: string;
	username: string;
	displayName: string;
	avatarUrl?: string | null;
};

// Why sending is not allowed, by server error code (values are i18n keys, translated when rendered)
const DISABLED_MESSAGE_KEYS: Record<string, string> = {
	// TODO: ban disabled until implementation decision (add the keys to the locale files when re-enabling)
	// [ChatErrorCode.SENDER_BANNED]: 'chat.disabled.senderBanned',
	// [ChatErrorCode.RECEIVER_BANNED]: 'chat.disabled.receiverBanned',
	[ChatErrorCode.NOT_FRIENDS]: 'chat.notFriendsNotice',
	[ChatErrorCode.NOT_ATTENDING]: 'chat.disabled.notAttending',
	[ChatErrorCode.SCREENING_NOT_FOUND]: 'chat.disabled.screeningNotFound',
};

// Unknown or missing code: fall back to the usual reason for this conversation type
export function getDisabledMessageKey(errorCode: string | undefined, type: MessageType): string {
	return DISABLED_MESSAGE_KEYS[errorCode ?? '']
		?? DISABLED_MESSAGE_KEYS[type === 'DIRECT' ? ChatErrorCode.NOT_FRIENDS : ChatErrorCode.NOT_ATTENDING];
}

interface ChatWindowProps {
	type: MessageType;
    conversationId?: string;
	socket: Socket | null;
}

export default function ChatWindow({ type, conversationId, socket }: ChatWindowProps) {
	const { user, apiFetch } = useAuth();
	const { t, i18n } = useTranslation();
	const dateLocale = getDateLocale(i18n.language);
	const bottomRef = useRef<HTMLDivElement | null>(null);
	const conversationKey = `${type}:${conversationId}`;
	const activeConversationRef = useRef(conversationKey);

	const [loading, setLoading] = useState(true);
	const [messages, setMessages] = useState<Message[]>([]);
	const [input, setInput] = useState('');
	const [isSending, setIsSending] = useState(false);
	// the three error states hold i18n keys, not text: t() translates them when rendering
	const [errorKey, setErrorKey] = useState<string | null>(null);
	const [transientErrorKey, setTransientErrorKey] = useState<string | null>(null);
	const [friendUser, setFriendUser] = useState<FriendUser | null>(null);
	const [screeningInfo, setScreeningInfo] = useState<Screening | null>(null);
	const [disabledKey, setDisabledKey] = useState<string | null>(null);
	// get history + friend info
	useEffect(() => {
		const currentKey = `${type}:${conversationId}`;
		activeConversationRef.current = currentKey;
	
		setDisabledKey(null);
		setInput('');
		setIsSending(false);
		setTransientErrorKey(null);
		setMessages([]);
		setFriendUser(null);
		setScreeningInfo(null);
	
		if (!conversationId){
			setLoading(false);
			return;
		}
		if (!UUID_REGEX.test(conversationId)) {
			setErrorKey('chat.errors.notFound');
			setLoading(false);
			return;
		}

		let isCancelled = false;
		setLoading(true);
		setErrorKey(null);

		const fetchData = async () => {
			// ---- test status 500 ----
			// const [historyResult, profileResult] = await Promise.allSettled([
    		// 	Promise.reject(
        	// 		Object.assign(new Error('Test error'), { status: 500 })
    		// 	),
    		// 	apiFetch(`/users/${friendId}`),
			// ]);
			const fetchHistoryResult = 
				type === 'DIRECT'
					? getDirectHistory(apiFetch, conversationId)
					: getGroupHistory(apiFetch, conversationId);
			
			const fetchConversationInfo =
				type == 'DIRECT'
					? apiFetch(`/users/${conversationId}`)
					: getScreening(apiFetch, conversationId);
		
			const [historyResult, conversationInfo] = await Promise.allSettled([
				fetchHistoryResult,
				fetchConversationInfo,
			]);

			if (isCancelled) return;

			if (conversationInfo.status === 'rejected') {
				const status = getErrorStatus(conversationInfo.reason);
				setErrorKey(
					status === 404 || status === 400
						? 'chat.errors.notFound'
						: 'chat.errors.loadFailed',
				);
				setLoading(false);
				return;
			}
			
			if (type === 'DIRECT'){
				setFriendUser(conversationInfo.value);
			} else {
				setScreeningInfo(conversationInfo.value);
			}

			if (historyResult.status === 'fulfilled') {
				setMessages((currentMessages) => mergeMessages(currentMessages, historyResult.value));
			} else {
				const status = getErrorStatus(historyResult.reason);
				const errData = (historyResult.reason as any)?.data;
				const errorCode = errData?.errorCode;
				if (status === 403) {
					setDisabledKey(getDisabledMessageKey(errorCode, type));
				} else if (status === 404 || status === 400) {
					setErrorKey('chat.errors.notFound');
				} else {
					setErrorKey('chat.errors.loadFailed');
				}
			}

			setLoading(false);
		};
		void fetchData();
		return () => { isCancelled = true; };
	}, [type, conversationId, apiFetch]);

	// Listen to the shared chat socket.
	useEffect(() => {
		if (!socket || !conversationId) return;
		let isActive = true;

		const handleIncomingMessage = (msg: Message) => {
			const isCurrent = 
				type === 'DIRECT' 
				? msg.senderId === conversationId || msg.receiverId === conversationId
				: msg.screeningId === conversationId;
			if (isCurrent) {
				setMessages((current) => mergeMessages(current,  [msg]));
			}
		};

		const requestRoomJoin = () => {
			socket.timeout(10000).emit(
				'joinEventRoom',
				{ screeningId: conversationId },
				(
					timeoutError: Error | null,
					response?: { status?: string; code?: number; errorCode?: string },
				) => {
					if (!isActive) return;
					if (timeoutError) {
						setTransientErrorKey('chat.errors.connectionFailed');
						return;
					}
					if (response?.status !== 'ok') {
						if (response?.code === 403 || response?.errorCode === ChatErrorCode.SCREENING_NOT_FOUND) {
							setTransientErrorKey(null);
							setDisabledKey(getDisabledMessageKey(response.errorCode, type));
							return;
						}
						setTransientErrorKey('chat.errors.connectionFailed');
						return;
					}
					setTransientErrorKey(null);
				},
			);
		};

		socket.on('newMessage', handleIncomingMessage);
		socket.on('newGroupMessage', handleIncomingMessage);

		const shouldJoinEventRoom = type === 'EVENT' && UUID_REGEX.test(conversationId);
		if (shouldJoinEventRoom) {
			socket.on('connect', requestRoomJoin);
			if (socket.connected) requestRoomJoin();
		}

		return () => {
			isActive = false;
			socket.off('newMessage', handleIncomingMessage);
			socket.off('newGroupMessage', handleIncomingMessage);
			if (shouldJoinEventRoom) {
				socket.off('connect', requestRoomJoin);
			}
		};
	}, [type, conversationId, socket]);

	// auto scroll to bottom
	useEffect(() => {
		bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
	}, [messages]);

	function handleSend() {
		const text = input.trim();
		const currentTarget = conversationId;
		if (!text || disabledKey || isSending || !currentTarget || !socket) return;

		setIsSending(true);
		setTransientErrorKey(null);

		const eventName = type === 'DIRECT' ? 'sendMessage' : 'sendGroupMessage';
		const payload =
			type === 'DIRECT'
				? { receiverId: currentTarget, content: text }
				: { screeningId: currentTarget, content: text };
		socket.timeout(10000).emit(
			eventName,
			payload,
			(
				timeoutError: Error | null,
				response?: { status?: string; code?: number; errorCode?: string; message?: string },
			) => {
				if (activeConversationRef.current !== `${type}:${currentTarget}`) return;
				setIsSending(false);

				if (timeoutError) {
					setTransientErrorKey('chat.errors.connectionFailed');
					return;
				}

				if (response?.status !== 'ok') {
					if (response?.code === 403 || response?.errorCode === ChatErrorCode.SCREENING_NOT_FOUND) {
						setTransientErrorKey(null);
						setDisabledKey(getDisabledMessageKey(response.errorCode, type));
						return;
					}
					setTransientErrorKey('chat.errors.sendFailed');
					return;
				}

				setInput((curr) => (curr === text ? '' : curr));
			},
		);
	}
	// if select no conversation
	if (!conversationId) {
		return (
			<div className="flex h-full items-center justify-center p-6 text-center text-sm text-text-muted">
				{type === 'DIRECT' ? t('chat.selectFriend') : t('chat.selectGroup')}
			</div>
		);
	}
 
	return (
		<div className="flex-1 flex flex-col h-full">

			{/* HEADER */}
			<div className="flex items-center gap-4 px-6 py-4 border-b border-border bg-surface">

				{type === 'DIRECT' ? (
					//friend DM: avatar & friend name
					<div className="flex items-center gap-3">
						{friendUser && (
							<AvatarLink
								userId={friendUser.id}
								src={friendUser.avatarUrl}
								name={friendUser.displayName || friendUser.username}
								size={56}
							/>
						)}
						<div className="flex flex-col">
							<h2 className="font-bold text-text text-base leading-snug">
								{friendUser
									? friendUser.displayName || friendUser.username
									: errorKey ? t('chat.unavailable') : t('chat.loading')}
							</h2>
							{friendUser?.username && (
								<p className="text-xs text-text-muted">@{friendUser.username}</p>
							)}
						</div>
					</div>
				):(
					// Event group chat header
					<div className="flex min-w-0 items-center gap-3">
						{screeningInfo && (
							<ScreeningThumbLink
								screeningId={screeningInfo.id}
								src={screeningInfo.posterUrl}
								title={screeningInfo.filmTitle}
								height={84}
							/>
						)}
						<div className="flex min-w-0 flex-col">
							<h2 className="truncate text-base font-bold leading-snug text-text">
								{screeningInfo?.filmTitle || (errorKey ? t('chat.eventUnavailable') : t('chat.loading'))}
							</h2>
							{screeningInfo && (
								<>
									<p className="truncate text-xs text-text-muted">
										{new Date(screeningInfo.startsAt).toLocaleString(dateLocale, {
											weekday: 'short',
											day: 'numeric',
											month: 'short',
											hour: '2-digit',
											minute: '2-digit',
										})}
									</p>
									<p className="truncate text-xs text-text-muted">
										{screeningInfo.cinemaName || t('chat.defaultCinema')}
										{screeningInfo.totalGoingCount !== undefined &&
											` • ${t('screeningDetails.goingCount', { count: screeningInfo.totalGoingCount })}`}
									</p>
								</>
							)}
						</div>
					</div>
				)}
		</div>
			{/* MESSAGE LIST */}
			<div className="flex-1 overflow-y-auto p-6">

				{/* loading */}
				{loading && (
					<p className="text-center text-text-muted text-sm py-8">{t('chat.loading')}</p>
				)}

				{/* error */}
				{!loading && errorKey && (
					<div className="flex justify-center py-8">
						<FeedbackMessage tone="danger">{t(errorKey)}</FeedbackMessage>
					</div>
				)}

				{/* empty */}
				{!loading && !errorKey && messages.length === 0 && (
					<p className="text-center text-text-muted text-sm py-8">
						{!disabledKey ? t('chat.emptyWithFriend') : t('chat.emptyNoHistory')}
					</p>
				)}

				{/* messages */}
				{!loading && !errorKey && messages.map((msg, index) => {
					const isMe = msg.senderId === user?.id;
					const previousMessage = messages[index - 1];
					const nextMessage = messages[index + 1];
					const showDateSeparator = !previousMessage
						|| !isSameDate(
							new Date(previousMessage.createdAt), 
							new Date(msg.createdAt));
					const isGrouped = shouldGroupMessage(previousMessage, msg);
					const groupsWithNext = nextMessage !== undefined && shouldGroupMessage(msg, nextMessage);
					return (
						<div key={msg.id} className={groupsWithNext ? 'mb-1' : 'mb-4'}>
							{showDateSeparator && (
								<div className="mb-4 flex items-center gap-3 py-1">
									<div className="h-px flex-1 bg-border" />
									<span className="text-xs font-medium text-text-muted">
										{getMessageDateLabel(msg.createdAt, t, dateLocale)}
									</span>
									<div className="h-px flex-1 bg-border" />
								</div>
							)}
 							<MessageBubble 
								msg={msg}
								isMe={isMe}
								isGrouped={isGrouped}
							/>
						</div>
					);
				})}

				{/* scroll anchor */}
				<div ref={bottomRef} />
			</div>

			{/* INPUT FORM */}
			{!errorKey && (
				<>
					{(transientErrorKey || disabledKey) && (
						<div className="mx-4 mt-3 mb-3">
							<FeedbackMessage tone="danger">{t((transientErrorKey || disabledKey)!)}</FeedbackMessage>
						</div>
					)}
				<form
					onSubmit={(e) => {
						e.preventDefault();
						handleSend();
					}}
					className="p-4 border-t border-border bg-surface flex items-center gap-3"
				>
					<div className="relative flex-1">
						<input
							type="text"
							value={input}
							maxLength={500}
							onChange={(e) => {
								setInput(e.target.value);
								if (transientErrorKey) setTransientErrorKey(null);
							}}
							placeholder={type === 'DIRECT' ? t('chat.inputPlaceholder') : t('chat.groupInputPlaceholder')}
							className="w-full py-2.5 px-6 bg-bg border border-border rounded-full text-sm focus:outline-none focus:border-brand transition-colors"
						/>
						{input.length > 400 && (
							<span className="absolute right-3 bottom-3.5 text-xs text-text-muted">
								{500 - input.length}
							</span>
						)}
					</div>
					{/* send button */}
					<button
						type="submit"
						disabled={!input.trim() || isSending || !!disabledKey}
						className="px-5 py-2.5 bg-brand hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-full text-sm font-bold transition-colors"
					>
						{t('chat.sendButton')}
					</button>
				</form>
				</>
			)}
		</div>
	);
}
