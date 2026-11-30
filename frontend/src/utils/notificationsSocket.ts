import { io, Socket } from 'socket.io-client';

// One /notifications socket shared by Navbar, FriendsManager and NotificationsList.
// Components call acquire on mount and release on unmount; the socket closes when nobody uses it.
let notificationsSocket: Socket | null = null;
let refCount = 0;

// Same keys as apiFetch in AuthContext
function getAuthToken(): string | null {
  return localStorage.getItem('token') || localStorage.getItem('jwt_token');
}

export function acquireNotificationsSocket(): Socket {
  if (!notificationsSocket) {
    notificationsSocket = io('/notifications', {
      transports: ['websocket'],
      // A function is called on every (re)connect, so the current token is always sent
      auth: (cb) => cb({ token: getAuthToken() }),
    });
  }
  refCount += 1;
  return notificationsSocket;
}

export function releaseNotificationsSocket(): void {
  if (refCount > 0) refCount -= 1;
  if (refCount === 0 && notificationsSocket) {
    notificationsSocket.disconnect();
    notificationsSocket = null;
  }
}
