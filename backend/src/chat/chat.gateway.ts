import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
  WsException
} from '@nestjs/websockets';
import { Socket, Server } from 'socket.io';
import { ForbiddenException, Logger, UnauthorizedException, UsePipes, ValidationPipe, HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChatService } from './chat.service';
import { JoinEventRoomDto, SendMessageDto, SendGroupMessageDto } from './dto/chat.dto';
import { FriendService } from '../friend/friend.service';

@WebSocketGateway({ namespace: '/chat', cors: { origin: true, credentials: true } })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {

  @WebSocketServer() wss: Server;
  constructor(
    private readonly jwtService: JwtService,
    private readonly chatService: ChatService,
    private readonly friendService: FriendService,
  ) {}

  private logger: Logger = new Logger('ChatGateway');
  private readonly activeSocketsByUser = new Map<string, Set<string>>();

  afterInit(server: any) {
    this.logger.log('Initialized!');
  }

  handleConnection(client: Socket): Promise<void> {
    const ready = this.authenticateAndJoinUserRoom(client);
    client.data.ready = ready;
    return this.finishConnection(client, ready);
  }

  private async authenticateAndJoinUserRoom(client: Socket): Promise<void> {
    let userId: string;
    try {
      const token = client.handshake.auth?.token || client.handshake.headers?.authorization;
      if (typeof token !== 'string')
        throw new Error('Missing token');
      const rawToken = token.startsWith('Bearer ') ? token.slice(7) : token;
      const payload = this.jwtService.verify(rawToken);
      if (typeof payload.sub !== 'string' || !payload.sub)
        throw new Error('Missing user id');
      userId = payload.sub;
    }
    catch {
      this.logger.warn(`Connection rejected`);
      client.disconnect(true);
      return;
    }

    try {
      await this.chatService.assertUserCanChat(userId);
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof UnauthorizedException) {
        this.logger.warn(`Connection rejected for user ${userId}: ${error.message}`);
      } else {
        this.logger.error(
          `Failed to verify chat access for user ${userId}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
      client.disconnect(true);
      return;
    }

    if (client.data.connectionClosed) return;

    client.data.userId = userId;
    await client.join(`user_${userId}`);
  }

  private async finishConnection(client: Socket, ready: Promise<void>): Promise<void> {
    await ready;
    const userId = client.data.userId;
    if (!userId || client.data.connectionClosed) return;

    this.logger.log(`User ${userId} connected`);

    const groupRooms = await this.chatService.getUserGroupRoomIds(userId);
    if (client.data.connectionClosed) return;

    for (const room of groupRooms) {
      await client.join(room);
    }
    this.logger.log(`User ${userId} joined ${groupRooms.length} group room(s)`);

    if (client.data.connectionClosed) return;

    const activeSockets = this.activeSocketsByUser.get(userId) ?? new Set<string>();
    const isFirstConnection = activeSockets.size === 0;
    activeSockets.add(client.id);
    this.activeSocketsByUser.set(userId, activeSockets);
    client.data.presenceTracked = true;

    if (isFirstConnection) {
      await this.broadcastPresenceUpdate(userId, true);
    }
  }

  async handleDisconnect(client: Socket) {
    client.data.connectionClosed = true;
    const userId = client.data.userId;
    if (!userId)
      this.logger.log("Unauthenticated client disconnected");
    else {
      this.logger.log(`User ${userId} disconnected`);
      if (!client.data.presenceTracked) return;

      client.data.presenceTracked = false;
      const activeSockets = this.activeSocketsByUser.get(userId);
      if (!activeSockets?.delete(client.id)) return;

      if (activeSockets.size === 0) {
        this.activeSocketsByUser.delete(userId);
        await this.broadcastPresenceUpdate(userId, false);
      }
    }
  }

  @SubscribeMessage('presence:sync')
  async handlePresenceSync(@ConnectedSocket() client: Socket) {
    await client.data.ready;
    const userId = client.data.userId;
    if (typeof userId !== 'string' || !userId) {
      return { status: 'error' };
    }

    try {
      const [friends, groupMemberIds] = await Promise.all([
        this.friendService.getFriends(userId),
        this.chatService.getUserGroupMemberIds(userId),
      ]);
      const relevantIds = new Set([
        ...friends.map((friend) => friend.id),
        ...groupMemberIds,
      ]);
      const onlineUserIds = Array.from(relevantIds).filter(
        (id) => (this.activeSocketsByUser.get(id)?.size ?? 0) > 0,
      );
      return { status: 'ok', onlineUserIds };
    } catch (error) {
      this.logger.error(
        `Failed to synchronize chat presence for user ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );
      return { status: 'error' };
    }
  }

  private async broadcastPresenceUpdate(userId: string, isOnline: boolean): Promise<void> {
    try {
      const [friends, groupRooms] = await Promise.all([
        this.friendService.getFriends(userId),
        this.chatService.getUserGroupRoomIds(userId),
      ]);
      const isCurrentlyOnline = (this.activeSocketsByUser.get(userId)?.size ?? 0) > 0;
      if (isCurrentlyOnline !== isOnline) return;

      const targetRooms = [
        ...friends.map((friend) => `user_${friend.id}`),
        ...groupRooms,
      ];
      if (targetRooms.length > 0) {
        this.wss.to(targetRooms).emit('presence:update', { userId, isOnline });
      }
    } catch (error) {
      this.logger.error(
        `Failed to broadcast presence for user ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => new WsException(errors),
    }),
  )
  @SubscribeMessage('joinEventRoom')
  async handleJoinEventRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: JoinEventRoomDto,
  ) {
    await client.data.ready;
    const userId = client.data.userId;
    if (!userId) {
      throw new WsException('Unauthorized');
    }

    try {
      await this.chatService.assertUserCanAccessGroupChat(userId, dto.screeningId);
      await client.join(`event_${dto.screeningId}`);
      return { status: 'ok' };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to join event chat';
      const code = error instanceof HttpException ? error.getStatus() : 500;
      const response = error instanceof HttpException ? error.getResponse() : null;
      const errorCode =
        typeof response === 'object' && response !== null && 'errorCode' in response
          ? (response as { errorCode?: string }).errorCode
          : undefined;
      return { status: 'error', code, errorCode, message };
    }
  }

  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => new WsException(errors),
    }),
  )
  @SubscribeMessage('sendMessage')
  async handleNewMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: SendMessageDto,
  ) {
    await client.data.ready;
    const senderId = client.data.userId;
    if (!senderId)
      throw new WsException('Unauthorized');
    try {
      const message = await this.chatService.sendMessage(senderId, dto);
      this.wss.to(`user_${dto.receiverId}`).emit('newMessage', message);
      this.wss.to(`user_${senderId}`).emit('newMessage', message);
      return { status: 'ok', data: message };
    }
    catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send message';
      const statusCode = error instanceof HttpException ? error.getStatus() : 500;
      const errorResponse = error instanceof HttpException ? error.getResponse() : null;
      const errorCode = typeof errorResponse === 'object' && errorResponse !== null && 'errorCode' in errorResponse
        ? (errorResponse as any).errorCode
        : undefined;

      client.emit('chatError', { message: errorMessage, errorCode });
      return { status: 'error', code: statusCode, errorCode, message: errorMessage };
    }
  }

  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => new WsException(errors),
    }),
  )
  @SubscribeMessage('sendGroupMessage')
  async handleGroupNewMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: SendGroupMessageDto
  ) {
    await client.data.ready;
    const senderId = client.data.userId;
    if (!senderId)
      throw new WsException('Unauthorized');
    try {
      const groupMessage = await this.chatService.sendGroupMessage(senderId, dto)
      await client.join(`event_${dto.screeningId}`)
      this.wss.to(`event_${dto.screeningId}`).emit('newGroupMessage', groupMessage)
      return { status: 'ok', data: groupMessage };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send message';
      const statusCode = error instanceof HttpException ? error.getStatus() : 500;
      const errorResponse = error instanceof HttpException ? error.getResponse() : null;
      const errorCode = typeof errorResponse === 'object' && errorResponse !== null && 'errorCode' in errorResponse
        ? (errorResponse as any).errorCode
        : undefined;

      client.emit('chatError', { message: errorMessage, errorCode });
      return { status: 'error', code: statusCode, errorCode, message: errorMessage };
    }
  }

  async joinGroupRoomForUser(userId: string, screeningId: string): Promise<void> {
    if (!this.wss || !userId || !screeningId) return;
    const room = `event_${screeningId}`;
    this.wss.in(`user_${userId}`).socketsJoin(room);
    const socketsInRoom = await this.wss.in(room).fetchSockets();
    this.logger.log(
      `User ${userId} synced join ${room} (current room socket count: ${socketsInRoom.length})`,
    );
  }

  async leaveGroupRoomForUser(userId: string, screeningId: string): Promise<void> {
    if (!this.wss || !userId || !screeningId) return;
    const room = `event_${screeningId}`;
    this.wss.in(`user_${userId}`).socketsLeave(room);
    this.logger.log(`User ${userId} synced leave ${room}`);
  }
}