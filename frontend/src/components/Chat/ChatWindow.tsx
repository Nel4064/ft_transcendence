import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../../context/AuthContext'
import { getDirectHistory, getGroupHistory, ChatErrorCode } from '../../api/chat'
import type { Socket } from 'socket.io-client'
import AvatarLink from '../Avatar/AvatarLink'
import FeedbackMessage from '../Message/Message'
import MessageBubble from './MessageBubble'
import ScreeningThumbLink from '../ScreeningThumb/ScreeningThumbLink'
import { isSameDate, getMessageDateLabel } from '../../utils/formatMessageTime'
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

// Why sending is not allowed, by server error code
const DISABLED_MESSAGES: Record<string, string> = {
	// TODO: ban disabled until implementation decision
	// [ChatErrorCode.SENDER_BANNED]: 'Your account has been banned from messaging.',
	// [ChatErrorCode.RECEIVER_BANNED]: 'This user is unavailable for messaging.',
	[ChatErrorCode.NOT_FRIENDS]: 'You cannot send messages because you are not friends.',
	[ChatErrorCode.NOT_ATTENDING]: 'You must RSVP to this screening to chat in this group.',
	[ChatErrorCode.SCREENING_NOT_FOUND]: 'This screening event no longer exists.',
};

// Unknown or missing code: fall back to the usual reason for this conversation type
export function getDisabledMessage(errorCode: string | undefined, type: MessageType): string {
	return DISABLED_MESSAGES[errorCode ?? '']
		?? DISABLED_MESSAGES[type === 'DIRECT' ? ChatErrorCode.NOT_FRIENDS : ChatErrorCode.NOT_ATTENDING];
}

interface ChatWindowProps {
	type: MessageType;
    conversationId?: string;
	socket: Socket | null;
}

export default function ChatWindow({ type, conversationId, socket }: ChatWindowProps) {
	const { user, apiFetch } = useAuth();
	const bottomRef = useRef<HTMLDivElement | null>(null);
	const conversationKey = `${type}:${conversationId}`;
	const activeConversationRef = useRef(conversationKey);

	const [loading, setLoading] = useState(true);
	const [messages, setMessages] = useState<Message[]>([]);
	const [input, setInput] = useState('');
	const [isSending, setIsSending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [transientError, setTransientError] = useState<string | null>(null);
	const [friendUser, setFriendUser] = useState<FriendUser | null>(null);
	const [screeningInfo, setScreeningInfo] = useState<Screening | null>(null);
	const [disabledMessage, setDisabledMessage] = useState<string | null>(null);
	// get history + friend info
	useEffect(() => {
		const currentKey = `${type}:${conversationId}`;
		activeConversationRef.current = currentKey;
	
		setDisabledMessage(null);
		setInput('');
		setIsSending(false);
		setTransientError(null);
		setMessages([]);
		setFriendUser(null);
		setScreeningInfo(null);
	
		if (!conversationId){
			setLoading(false);
			return;
		}
		if (!UUID_REGEX.test(conversationId)) {
			setError("This conversation doesn't exist.");
			setLoading(false);
			return;
		}

		let isCancelled = false;
		setLoading(true);
		setError(null);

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
				setError(
					status === 404 || status === 400
						? "This conversation doesn't exist."
						: 'Unable to load this conversation. Please try again.',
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
					setDisabledMessage(getDisabledMessage(errorCode, type));
				} else if (status === 404 || status === 400) {
					setError("This conversation doesn't exist.");
				} else {
					setError('Unable to load this conversation. Please try again.');
				}
			}

			setLoading(false);
		};
		void fetchData();
		return () => { isCancelled = true; };
	}, [type, conversationId, apiFetch]);

	// listen to the page-scoped websocket connection
	useEffect(() => {
		if (!socket || !conversationId) return;

		const handleIncomingMessage = (msg: Message) => {
			const isCurrent = 
				type === 'DIRECT' 
				? msg.senderId === conversationId || msg.receiverId === conversationId
				: msg.screeningId === conversationId;
			if (isCurrent) {
				setMessages((current) => mergeMessages(current,  [msg]));
			}
		};

		socket.on('newMessage', handleIncomingMessage);
		socket.on('newGroupMessage', handleIncomingMessage);
		return () => {
			socket.off('newMessage', handleIncomingMessage);
			socket.off('newGroupMessage', handleIncomingMessage);
		};
	}, [type, conversationId, socket]);

	// auto scroll to bottom
	useEffect(() => {
		bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
	}, [messages]);

	function handleSend() {
		const text = input.trim();
		const currentTarget = conversationId;
		if (!text || disabledMessage || isSending || !currentTarget || !socket) return;

		setIsSending(true);
		setTransientError(null);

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
					setTransientError('Message could not be sent. Please check your connection.');
					return;
				}

				if (response?.status !== 'ok') {
					if (response?.code === 403 || response?.errorCode === ChatErrorCode.SCREENING_NOT_FOUND) {
						setTransientError(null);
						setDisabledMessage(getDisabledMessage(response.errorCode, type));
						return;
					}
					setTransientError(response?.message || 'Message could not be sent. Please try again.');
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
				{type === 'DIRECT'
					? 'Select a friend to start chatting.'
					: 'Select an event group to join the chat.'}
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
									: error ? 'Conversation unavailable' : 'Loading...'}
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
								{screeningInfo?.filmTitle || (error ? 'Event unavailable' : 'Loading...')}
							</h2>
							{screeningInfo && (
								<>
									<p className="truncate text-xs text-text-muted">
										{new Date(screeningInfo.startsAt).toLocaleString('en-GB', {
											weekday: 'short',
											day: 'numeric',
											month: 'short',
											hour: '2-digit',
											minute: '2-digit',
										})}
									</p>
									<p className="truncate text-xs text-text-muted">
										{screeningInfo.cinemaName || 'Cinema Event'}
										{screeningInfo.totalGoingCount !== undefined &&
											` • ${screeningInfo.totalGoingCount} going`}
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
					<p className="text-center text-text-muted text-sm py-8">Loading...</p>
				)}

				{/* error */}
				{!loading && error && (
					<div className="flex justify-center py-8">
						<FeedbackMessage tone="danger">{error}</FeedbackMessage>
					</div>
				)}

				{/* empty */}
				{!loading && !error && messages.length === 0 && (
					<p className="text-center text-text-muted text-sm py-8">
						{!disabledMessage ? "No messages yet. Say hello!" : "No conversation history available."}
					</p>
				)}

				{/* messages */}
				{!loading && !error && messages.map((msg, index) => {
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
										{getMessageDateLabel(msg.createdAt)}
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
			{!error && (
				<>
					{(transientError || disabledMessage) && (
						<div className="mx-4 mt-3 mb-3">
							<FeedbackMessage tone="danger">{transientError || disabledMessage}</FeedbackMessage>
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
								if (transientError) setTransientError(null);
							}}
							placeholder={type === 'DIRECT' ? 'Type a message...' : 'Message the group attendees...'}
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
						disabled={!input.trim() || isSending || !!disabledMessage}
						className="px-5 py-2.5 bg-brand hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-full text-sm font-bold transition-colors"
					>
						Send
					</button>
				</form>
				</>
			)}
		</div>
	);
}
