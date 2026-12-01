import {
	Injectable,
	BadRequestException,
	ForbiddenException,
	UnauthorizedException,
	NotFoundException
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ChatType } from '../generated/prisma/client.js';
import { SendGroupMessageDto, SendMessageDto, ChatErrorCode } from './dto/chat.dto';

@Injectable()
export class ChatService {
	constructor(private readonly prisma: PrismaService) { }

	async assertUserCanChat(
		userId: string,
		// TODO: ban disabled until implementation decision
		// bannedMessage = 'Your account has been banned.',
		// errorCode: ChatErrorCode = ChatErrorCode.SENDER_BANNED,
	): Promise<void> {
		const user = await this.prisma.user.findUnique({
			where: { id: userId },
			select: { id: true }, // TODO: was { isBanned: true }, ban disabled
		});

		if (!user)
			throw new UnauthorizedException('User not found');
		// TODO: ban disabled until implementation decision
		// if (user.isBanned)
		// 	throw new ForbiddenException({
		// 		errorCode,
		// 		message: bannedMessage,
		// 	});
	}

	private async checkFriendship(senderId: string, receiverId: string): Promise<boolean> {
		const friendship = await this.prisma.friendship.findUnique({
			where: {
				userId_friendId: {
					userId: senderId,
					friendId: receiverId,
				},
			},
		});
		return (!!friendship);
	}

	private getSafeLimit(limit: number): number {
		const validLimit = Number.isFinite(limit) ? Math.trunc(limit) : 50;
		return Math.min(Math.max(validLimit, 1), 100);
	}

	private readonly senderSelect = {
		sender: {
			select: { id: true, username: true, displayName: true, avatarUrl: true },
		},
	};

	async sendMessage(senderId: string, dto: SendMessageDto) {
		const { receiverId, content } = dto;
		const cleanContent = content.trim();

		await this.assertUserCanChat(senderId); // TODO: ban disabled, was (senderId, 'Your account has been banned.', ChatErrorCode.SENDER_BANNED)

		if (receiverId === senderId)
			throw new BadRequestException('Message cannot be sent to yourself');

		const isFriend = await this.checkFriendship(senderId, receiverId);
		if (!isFriend)
			throw new ForbiddenException({
				errorCode: ChatErrorCode.NOT_FRIENDS,
				message: 'You are not friends yet',
			});

		await this.assertUserCanChat(receiverId); // TODO: ban disabled, was (receiverId, 'This user is unavailable for messaging.', ChatErrorCode.RECEIVER_BANNED)

		return this.prisma.message.create({
			data: {
				content: cleanContent,
				type: ChatType.DIRECT,
				senderId: senderId,
				receiverId: receiverId,
			},
			include: this.senderSelect,
		});
	}

	async getDirectHistory(userId: string, friendId: string, limit: number = 50,) {
		const isFriend = await this.checkFriendship(userId, friendId);
		if (!isFriend)
			throw new ForbiddenException({
				errorCode: ChatErrorCode.NOT_FRIENDS,
				message: 'You are not friends yet',
			});
		const safeLimit = this.getSafeLimit(limit);
		const messages = await this.prisma.message.findMany({
			where: {
				type: ChatType.DIRECT,
				OR: [{
					senderId: userId,
					receiverId: friendId,
				},
				{
					senderId: friendId,
					receiverId: userId,
				},
				],
			},
			orderBy: {
				createdAt: 'desc',
			},
			take: safeLimit,
			include: this.senderSelect,
		});
		return messages.reverse();
	}

	private async assertUserIsAttending(userId: string, screeningId: string):
		Promise<void> {
		const screening = await this.prisma.screening.findUnique({
			where: { id: screeningId },
		});
		if (!screening)
			throw new NotFoundException({
				errorCode: ChatErrorCode.SCREENING_NOT_FOUND,
				message: 'Screening not found',
			});

		const rsvp = await this.prisma.rsvp.findUnique({
			where: {
				userId_screeningId: {
					userId: userId,
					screeningId: screeningId,
				},
			},
		});
		if (!rsvp)
			throw new ForbiddenException({
				errorCode: ChatErrorCode.NOT_ATTENDING,
				message: 'User will not attend this screening',
			});
	}

	async assertUserCanAccessGroupChat(userId: string, screeningId: string): Promise<void> {
		await this.assertUserCanChat(userId); // TODO: ban disabled until implementation decision
		await this.assertUserIsAttending(userId, screeningId);
	}

	async sendGroupMessage(senderId: string, dto: SendGroupMessageDto){
		const { screeningId, content } = dto;
		const cleanContent = content.trim();
		await this.assertUserCanAccessGroupChat(senderId, screeningId);
		return this.prisma.message.create({
			data: {
				content: cleanContent,
				type: ChatType.EVENT,
				senderId: senderId,
				screeningId: screeningId
			},
			include: this.senderSelect,
		});
	}

	async getGroupHistory(userId: string, screeningId: string, limit: number = 50){
		await this.assertUserCanAccessGroupChat(userId, screeningId);
		const safeLimit = this.getSafeLimit(limit);
		const messages = await this.prisma.message.findMany({
			where: {
				type: ChatType.EVENT,
				screeningId: screeningId
			},
			orderBy: {
				createdAt: 'desc'
			},
			take: safeLimit,
			include: this.senderSelect,
		});
		return messages.reverse();
	}

	async getUserGroupRoomIds(userId: string): Promise<string[]> {
		const rsvps = await this.prisma.rsvp.findMany({
			where: { userId },
			select: { screeningId: true },
		});
		return rsvps.map(r => `event_${r.screeningId}`);
	}

	async getUserGroupMemberIds(userId: string): Promise<string[]> {
		const members = await this.prisma.rsvp.findMany({
			where: { screening: { rsvps: { some: { userId } } } },
			select: { userId: true },
			distinct: ['userId'],
		});
		return members.map((m) => m.userId);
	}

	async getUnreadById(userId: string): Promise<Record<string, number>> {
		await this.assertUserCanChat(userId);

		const [friendships, rsvps, readStates] = await Promise.all([
			this.prisma.friendship.findMany({
				where: {
					OR: [{ userId }, { friendId: userId }],
				},
				select: { userId: true, friendId: true },
			}),
			this.prisma.rsvp.findMany({
				where: { userId },
				select: { screeningId: true },
			}),
			this.prisma.chatReadState.findMany({
				where: { userId },
				select: { targetType: true, targetId: true, lastReadAt: true },
			}),
		]);

		const friendIds = Array.from(
			new Set(
				friendships.map((f) => (f.userId === userId ? f.friendId : f.userId)),
			),
		);
		const screeningIds = rsvps.map((r) => r.screeningId);

		const readMap = new Map<string, Date>();
		for (const state of readStates) {
			readMap.set(`${state.targetType}:${state.targetId}`, state.lastReadAt);
		}

		const epoch = new Date(0);
		const unreadById: Record<string, number> = {};

		if (friendIds.length > 0) {
			const directMessages = await this.prisma.message.findMany({
				where: {
					type: ChatType.DIRECT,
					receiverId: userId,
					senderId: { in: friendIds },
				},
				select: { senderId: true, createdAt: true },
			});

			for (const msg of directMessages) {
				const lastReadAt = readMap.get(`${ChatType.DIRECT}:${msg.senderId}`) ?? epoch;
				if (msg.createdAt > lastReadAt) {
					unreadById[msg.senderId] = (unreadById[msg.senderId] ?? 0) + 1;
				}
			}
		}

		if (screeningIds.length > 0) {
			const groupMessages = await this.prisma.message.findMany({
				where: {
					type: ChatType.EVENT,
					screeningId: { in: screeningIds },
					senderId: { not: userId },
				},
				select: { screeningId: true, createdAt: true },
			});

			for (const msg of groupMessages) {
				if (!msg.screeningId) continue;
				const lastReadAt = readMap.get(`${ChatType.EVENT}:${msg.screeningId}`) ?? epoch;
				if (msg.createdAt > lastReadAt) {
					unreadById[msg.screeningId] = (unreadById[msg.screeningId] ?? 0) + 1;
				}
			}
		}

		return unreadById;
	}

	async markConversationRead(
		userId: string,
		targetType: ChatType,
		targetId: string,
	): Promise<void> {
		await this.assertUserCanChat(userId);
		if (!targetId) return;

		if (targetType === ChatType.DIRECT) {
			const isFriend = await this.checkFriendship(userId, targetId);
			if (!isFriend) return;
		} else if (targetType === ChatType.EVENT) {
			const rsvp = await this.prisma.rsvp.findUnique({
				where: {
					userId_screeningId: {
						userId,
						screeningId: targetId,
					},
				},
			});
			if (!rsvp) return;
		}

		await this.prisma.chatReadState.upsert({
			where: {
				userId_targetType_targetId: {
					userId,
					targetType,
					targetId,
				},
			},
			update: { lastReadAt: new Date() },
			create: {
				userId,
				targetType,
				targetId,
				lastReadAt: new Date(),
			},
		});
	}

	// src/chat/chat.service.ts
	async getGroupMembers(userId: string, screeningId: string) {
		await this.assertUserCanChat(userId);
		// 复用现有校验：确认 screening 存在且当前用户已参加（或为发起人）
		await this.assertUserIsAttending(userId, screeningId);

		const rsvps = await this.prisma.rsvp.findMany({
			where: {
				screeningId,
				// 如果你们的 Rsvp 模型有 status 字段（例如 status: 'GOING'），可在此加上过滤
			},
			select: {
				user: {
					select: {
						id: true,
						username: true,
						displayName: true,
						avatarUrl: true,
					},
				},
			},
			orderBy: { createdAt: 'asc' },
		});

		return rsvps.map((r) => r.user);
	}
}

