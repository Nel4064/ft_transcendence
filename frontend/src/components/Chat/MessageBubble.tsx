import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Message } from './ChatWindow';
import AvatarLink from '../Avatar/AvatarLink';
import { formatMessageTime } from '../../utils/formatMessageTime';
import { getDateLocale } from '../../utils/formatRelativeTime';

interface MessageBubbleProps {
	msg: Message;
	isMe: boolean;
	isGrouped: boolean;
}

function MessageBubble({ msg, isMe, isGrouped }: MessageBubbleProps) {
	const { t, i18n } = useTranslation();
	const time = formatMessageTime(msg.createdAt, t, getDateLocale(i18n.language));

	return (
		<div className={`flex ${isMe ? 'justify-end' : 'justify-start items-start gap-2.5'}`}>
			{/* sender avatar */}
			{!isMe && (
				!isGrouped ? (
					<AvatarLink
						userId={msg.sender.id}
						src={msg.sender.avatarUrl}
						name={msg.sender.displayName || msg.sender.username}
						size={32}
						className="self-end"
					/>
				) : (
					<div aria-hidden="true" className="w-8 flex-shrink-0" />
				)
			)}

			{/* message container */}
			<div className={`flex min-w-0 max-w-[70%] flex-col ${isMe ? 'items-end' : 'items-start'}`}>
				{/* name and time */}
				{!isGrouped && (
					isMe ? (
						<time dateTime={msg.createdAt} className="mb-1 px-1 text-[11px] text-text-muted">
							{time}
						</time>
					) : (
						<div className="mb-1 flex items-baseline gap-2 px-1">
							<span className="text-xs font-semibold text-text">
								{msg.sender.displayName || msg.sender.username}
							</span>
							<time dateTime={msg.createdAt} className="text-[11px] text-text-muted">
								{time}
							</time>
						</div>
					)
				)}

				{/* message bubble */}
				<div
					className={`max-w-full px-4 py-2.5 text-sm leading-relaxed wrap-anywhere break-words ${
						isMe
							? 'rounded-l-2xl rounded-br-2xl bg-brand text-white'
							: 'rounded-r-2xl rounded-bl-2xl bg-bg border border-border text-text'
					}`}
				>
					{msg.content}
				</div>
			</div>
		</div>
	);
}

export default memo(MessageBubble);
