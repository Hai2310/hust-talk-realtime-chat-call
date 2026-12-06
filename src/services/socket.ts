import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      upgrade: true,
      reconnection: true,
      reconnectionAttempts: 20,
      reconnectionDelay: 500,
      reconnectionDelayMax: 2000,
      timeout: 10000,
    });

    socket.on('connect', () => {
      console.log('[HustMess Socket] Connected with id:', socket?.id);
    });

    socket.on('disconnect', (reason) => {
      console.log('[HustMess Socket] Disconnected:', reason);
    });
  }
  return socket;
}

export function joinUserSocket(userId: string) {
  const s = getSocket();
  s.emit('auth:join', { userId });
}

export function joinConversationRoom(conversationId: string) {
  const s = getSocket();
  s.emit('conversation:join', conversationId);
}

export function leaveConversationRoom(conversationId: string) {
  const s = getSocket();
  s.emit('conversation:leave', conversationId);
}
