import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { getDirectHistory, getGroupHistory, ChatErrorCode } from '../../api/chat'
import type { Socket } from 'socket.io-client'
import Avatar from '../../components/Avatar/Avatar'
import Button from '../../components/button/Button'
import MessageBubble from './MessageBubble'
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

export type DisabledInfo = {
	message: string;
	actionLabel?: string;
	actionPath?: string;
};

export function getDisabledInfo(
	errorCode: string | undefined,
	type: MessageType,
	conversationId?: string,
): DisabledInfo {
	switch (errorCode) {
		case ChatErrorCode.SENDER_BANNED:
			return {
				message: 'Your account has been banned from messaging.',
			};
		case ChatErrorCode.RECEIVER_BANNED:
			return {
				message: 'This user is unavailable for messaging.',
			};
		case ChatErrorCode.NOT_FRIENDS:
			return {
				message: 'You cannot send messages because you are not friends.',
				actionLabel: 'Go to Friends',
				actionPath: '/friends',
			};
		case ChatErrorCode.NOT_ATTENDING:
			return {
				message: 'You must RSVP to this screening to chat in this group.',
				actionLabel: 'View Screening',
				actionPath: `/screenings/${conversationId}`,
			};
		case ChatErrorCode.SCREENING_NOT_FOUND:
			return {
				message: 'This screening event no longer exists.',
				actionLabel: 'Back to Screenings',
				actionPath: '/screenings',
			};
		default:
			return type === 'DIRECT'
				? {
						message: 'You cannot send messages because you are not friends.',
						actionLabel: 'Go to Friends',
						actionPath: '/friends',
				  }
				: {
						message: 'You must RSVP to this screening to chat in this group.',
						actionLabel: 'View Screening',
						actionPath: `/screenings/${conversationId}`,
				  };
	}
}

interface ChatWindowProps {
	type: MessageType;
    conversationId?: string;
	socket: Socket | null;
}

export default function ChatWindow({ type, conversationId, socket }: ChatWindowProps) {
	const { user, apiFetch } = useAuth();
	const navigate = useNavigate();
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
	const [disabledInfo, setDisabledInfo] = useState<DisabledInfo | null>(null);
	// get history + friend info
	useEffect(() => {
		const currentKey = `${type}:${conversationId}`;
		activeConversationRef.current = currentKey;
	
		setDisabledInfo(null);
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
					setDisabledInfo(getDisabledInfo(errorCode, type, conversationId));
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
		if (!text || disabledInfo || isSending || !currentTarget || !socket) return;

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
						setDisabledInfo(getDisabledInfo(response.errorCode, type, currentTarget));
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
				{/* back to friends page */}
				<button
					type="button"
					onClick={() => navigate(type === 'DIRECT' ? '/friends' : '/screenings')}
					className="py-1 px-2 text-sm text-text-muted hover:text-text hover:bg-surface rounded-md transition-colors cursor-pointer"
					title="Back to Friends"
				>
					{type === 'DIRECT' ? '← Friends' : '← Screenings'}
				</button>

				{type === 'DIRECT' ? (
					//friend DM: avatar & friend name
					<div
						className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
						onClick={() => friendUser && navigate(`/users/${friendUser.id}`)}
						title="Click to view profile"
					>
						{friendUser && (
							<Avatar
								src={friendUser.avatarUrl}
								name={friendUser.displayName || friendUser.username}
								size={42}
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
					<div
						className="flex min-w-0 cursor-pointer items-center gap-3 transition-opacity hover:opacity-80"
						onClick={() => screeningInfo && navigate(`/screenings/${screeningInfo.id}`)}
						title="Click to view screening details"
					>
						{
							screeningInfo?.posterUrl ? (
								<img
									src={screeningInfo.posterUrl}
									alt={screeningInfo.filmTitle}
									className="h-10 w-10 rounded-md object-cover border border-border"
								/>
							) : (
							<Avatar name={screeningInfo?.filmTitle || 'Screening'} size={40} />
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
					<div className="flex flex-col items-center gap-3 py-8 text-center">
						<p role="alert" className="py-2 px-3 rounded-md bg-danger/10 text-danger text-body font-bold text-center">
							{error}
						</p>
						<Button 
							variant="secondary" 
							onClick={() => navigate(type === 'DIRECT' ? '/friends' : '/screenings')}
						>
							{type === 'DIRECT' ? 'Back to Friends' : 'Back to Screenings'}
						</Button>
					</div>
				)}

				{/* empty */}
				{!loading && !error && messages.length === 0 && (
					<p className="text-center text-text-muted text-sm py-8">
						{!disabledInfo ? "No messages yet. Say hello!" : "No conversation history available."}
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
					{(transientError || disabledInfo) && (
						<div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-md bg-danger/10 px-3 py-2 text-danger">
							<p role="alert" className="text-body font-bold">
								{transientError || disabledInfo?.message}
							</p>
							{disabledInfo?.actionLabel && disabledInfo.actionPath && (
								<Button
									variant="secondary"
									size="md"
									onClick={() => navigate(disabledInfo.actionPath!)}
									className="shrink-0 text-xs !py-1.5 !px-3"
								>
									{disabledInfo.actionLabel}
								</Button>
							)}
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
						disabled={!input.trim() || isSending || !!disabledInfo}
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
