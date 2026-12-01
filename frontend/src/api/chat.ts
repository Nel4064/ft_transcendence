export const ChatErrorCode = {
	// TODO: ban disabled until implementation decision
	// SENDER_BANNED: 'SENDER_BANNED',
	// RECEIVER_BANNED: 'RECEIVER_BANNED',
	NOT_FRIENDS: 'NOT_FRIENDS',
	NOT_ATTENDING: 'NOT_ATTENDING',
	SCREENING_NOT_FOUND: 'SCREENING_NOT_FOUND',
} as const;

export type ChatErrorCode = (typeof ChatErrorCode)[keyof typeof ChatErrorCode];

type ApiFetch = (path: string, options?: RequestInit) => Promise<any>;

export const getDirectHistory = (apiFetch: ApiFetch, friendId: string, limit = 50) =>
	apiFetch(`/chat/direct/${friendId}?limit=${limit}`);

export const getGroupHistory = (apiFetch: ApiFetch, screeningId: string, limit = 50) =>
	apiFetch(`/chat/group/${screeningId}?limit=${limit}`);

export type GroupMember = {
	id: string;
	username: string;
	displayName: string;
	avatarUrl: string | null;
};

export const getGroupMembers = (apiFetch: ApiFetch, screeningId: string): Promise<GroupMember[]> =>
	apiFetch(`/chat/group/${screeningId}/members`);
