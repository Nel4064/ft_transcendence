import { io, Socket } from 'socket.io-client';

let notificationsSocket: Socket | null = null;
let refCount = 0;

function getAuthToken(): string | null {
  return (
    localStorage.getItem('token') ||
    localStorage.getItem('access_token') ||
    localStorage.getItem('accessToken')
  );
}

export function acquireNotificationsSocket(): Socket {
  if (!notificationsSocket) {
    notificationsSocket = io('/notifications', {
      transports: ['websocket'],
      auth: {
        token: getAuthToken(),
      },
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

export function resetNotificationsSocket(): void {
  if (notificationsSocket) {
    notificationsSocket.disconnect();
    notificationsSocket = null;
  }
  if (refCount > 0) {
    const activeCount = refCount;
    refCount = 0;
    for (let i = 0; i < activeCount; i += 1) {
      acquireNotificationsSocket();
    }
  }
}