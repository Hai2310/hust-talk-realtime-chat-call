import { io, type Socket } from 'socket.io-client';
import { session } from './api';

export const socket: Socket = io({
  autoConnect: false,
  auth: (cb) => cb({ token: session.token }),
});

/** Emit and wait for the server acknowledgement. */
export const ask = <T,>(event: string, payload: unknown): Promise<T & { error?: string }> =>
  socket
    .timeout(8000)
    .emitWithAck(event, payload)
    .catch(() => ({ error: 'network' }));
