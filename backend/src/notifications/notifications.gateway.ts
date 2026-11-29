import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';

export interface NotificationEventPayload {
  type: string;
  payload: Record<string, string>;
  createdAt: string;
}

@WebSocketGateway({ namespace: '/notifications', cors: { origin: true, credentials: true } })
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() wss: Server;

  private readonly logger = new Logger('NotificationsGateway');

  constructor(private readonly jwtService: JwtService) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token || client.handshake.headers?.authorization;
      if (typeof token !== 'string' || !token) {
        throw new Error('Missing token');
      }

      const rawToken = token.startsWith('Bearer ') ? token.slice(7) : token;
      const payload = this.jwtService.verify(rawToken);
      if (typeof payload.sub !== 'string' || !payload.sub) {
        throw new Error('Missing user id');
      }

      const userId = payload.sub;
      client.data.userId = userId;
      await client.join(`user_${userId}`);
      this.logger.log(`User ${userId} joined notifications room user_${userId}`);
    } catch {
      this.logger.warn('Notifications connection rejected');
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const userId = client.data.userId;
    if (!userId) {
      this.logger.log('Unauthenticated notifications client disconnected');
    } else {
      this.logger.log(`User ${userId} disconnected from notifications`);
    }
  }

  // 全局广播（保留给全站/广播型通知）
  sendToAll(msg: string) {
    this.wss.emit('notificationToClient', { type: 'Notification', message: msg });
  }

  broadcastNotification(notification: NotificationEventPayload) {
    this.wss.emit('notification', notification);
  }

  // 定向推送给指定用户
  sendToUser(userId: string, notification: NotificationEventPayload) {
    this.wss.to(`user_${userId}`).emit('notification', notification);
  }

  // 兼容带目标用户列表的推送；若未传 targetUserIds 则走全局广播
  sendNotification(
    notification: NotificationEventPayload,
    targetUserIds?: string[],
  ) {
    if (targetUserIds && targetUserIds.length > 0) {
      for (const userId of targetUserIds) {
        this.sendToUser(userId, notification);
      }
      return;
    }
    this.wss.emit('notification', notification);
  }
}