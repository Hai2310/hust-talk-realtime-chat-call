import { io, type Socket } from 'socket.io-client';
import { api } from './api';
import { backendOrigin } from './backend';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(backendOrigin, {
      autoConnect: false,
      auth: (sendAuth) => sendAuth({ token: api.getToken() }),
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

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

export async function joinConversationRoom(conversationId: string) {
  const result = await getSocket().timeout(5000).emitWithAck('conversation:join', conversationId);
  if (!result?.success) throw new Error(result?.error ?? 'Không vào được phòng chat');
}

export function leaveConversationRoom(conversationId: string) {
  socket?.volatile.emit('typing:stop', { conversationId });
  socket?.emit('conversation:leave', conversationId);
}

export function sendReceipts(conversationId: string, messageIds: string[], kind: 'delivered' | 'read') {
  if (!socket?.connected) return;
  for (let start = 0; start < messageIds.length; start += 50) {
    socket.emit('message:receipt', { conversationId, messageIds: messageIds.slice(start, start + 50), kind });
  }
}
