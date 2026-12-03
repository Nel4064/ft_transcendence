import { Controller, Post, Get, Param, Body, UseGuards, Request, ParseUUIDPipe, UsePipes, ValidationPipe, Query } from '@nestjs/common';
import { IsEnum, IsUUID } from 'class-validator';
import { ChatService } from './chat.service';
import { SendMessageDto, SendGroupMessageDto } from './dto/chat.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatType } from '@generated/prisma/enums';

export class MarkReadDto {
	@IsEnum(ChatType)
	type!: ChatType;

	@IsUUID()
	targetId!: string;
}

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
	constructor(private readonly chatService: ChatService) { }

	@Post('send')
	@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
	async sendMessage(@Request() req: any, @Body() dto: SendMessageDto) {
		return this.chatService.sendMessage(req.user.userId, dto);
	}

	@Get('direct/:friendId')
	async getDirectHistory(
		@Request() req: any,
		@Param('friendId', ParseUUIDPipe) friendId: string,
		@Query('limit') limit?: string,
	) {
		const parsedLimit = limit ? parseInt(limit, 10) : 50;
		return this.chatService.getDirectHistory(req.user.userId, friendId, parsedLimit);
	}

	@Post('group/send')
	@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
	async sendGroupMessage(@Request() req: any, @Body() dto: SendGroupMessageDto) {
		return this.chatService.sendGroupMessage(req.user.userId, dto);
	}

	@Get('group/:screeningId')
	async getGroupHistory(
		@Request() req: any,
		@Param('screeningId', ParseUUIDPipe) screeningId: string,
		@Query('limit') limit?: string,
	) {
		const parsedLimit = limit ? parseInt(limit, 10) : 50;
		return this.chatService.getGroupHistory(req.user.userId, screeningId, parsedLimit);
	}

	@Get('unread')
	async getUnread(@Request() req: any) {
		const userId = req.user?.userId ?? req.user?.id ?? req.user?.sub;
		const unreadById = await this.chatService.getUnreadById(userId);
		return { unreadById };
	}

	@Post('read')
	@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
	async markRead(
		@Request() req: any,
		@Body() dto: MarkReadDto,
	) {
		const userId = req.user?.userId ?? req.user?.id ?? req.user?.sub;
		await this.chatService.markConversationRead(userId, dto.type, dto.targetId);
		return { ok: true };
	}

	// src/chat/chat.controller.ts
	@Get('group/:screeningId/members')
	async getGroupMembers(
		@Request() req: any,
		@Param('screeningId', ParseUUIDPipe) screeningId: string,
	) {
		const userId = req.user?.userId ?? req.user?.id ?? req.user?.sub;
		return this.chatService.getGroupMembers(userId, screeningId);
	}
}