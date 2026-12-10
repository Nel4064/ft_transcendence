import type { TFunction } from 'i18next';

export type MessageItem = {
	id: string;
	senderId: string;
	createdAt: string;
	[key: string]: any;
};

export function isSameDate(date1: Date, date2: Date): boolean {
	return date1.toDateString() === date2.toDateString();
}

// t: translation function from useTranslation(), locale: from getDateLocale(i18n.language)
export function formatMessageTime(dateString: string, t: TFunction, locale: string): string {
	const targetDate = new Date(dateString);
	const timeStr = targetDate.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
	const dateStr = targetDate.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
	const today = new Date();
	const yesterday = new Date(today);
	yesterday.setDate(today.getDate() - 1);

	if (isSameDate(targetDate, today))
		return timeStr;
	else if (isSameDate(targetDate, yesterday))
		return t('chat.time.yesterdayAt', { time: timeStr });
	else
		return `${dateStr} ${timeStr}`;
}

export function getMessageDateLabel(dateString: string, t: TFunction, locale: string): string {
	const date = new Date(dateString);
	const today = new Date();
	if (isSameDate(date, today)) return t('chat.time.today');

	const yesterday = new Date(today);
	yesterday.setDate(yesterday.getDate() - 1);
	if (isSameDate(date, yesterday)) return t('chat.time.yesterday');

	return date.toLocaleDateString(locale, {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
	});
}
