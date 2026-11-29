import { io, Socket } from 'socket.io-client';

let notificationsSocket: Socket | null = null;
let refCount = 0;

export function acquireNotificationsSocket(): Socket {
  if (!notificationsSocket) {
    notificationsSocket = io('/notifications', {
      transports: ['websocket'],
    });
  }
  refCount += 1;
  return notificationsSocket;
}

export function releaseNotificationsSocket(): void {
  if (refCount > 0) {
    refCount -= 1;
  }
  if (refCount === 0 && notificationsSocket) {
    notificationsSocket.disconnect();
    notificationsSocket = null;
  }
}