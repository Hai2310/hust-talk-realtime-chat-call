// Run with node --import tsx scripts/bench-chat.ts. Synthetic data only.
import { createContext } from '../server/context';
import { Server } from 'socket.io';
import type { Database } from '../server/store';
import { benchStore } from './bench-store';
import { performance } from 'node:perf_hooks';
const time = '2026-01-01T00:00:00Z';
const db: Database = {
  users: [], sessions: {}, calls: [], notifications: [],
  conversations: Array.from({length: 100}, (_, i) => ({
    id: String(i), type: 'direct', name: String(i), createdAt: time, updatedAt: time,
    members: ['a','b'].map(userId => ({userId, role: 'member', joinedAt: time})),
  })),
  messages: Array.from({length: 50000}, (_, i) => ({
    id: String(i), conversationId: String(i % 100), senderId: 'b', type: 'text',
    content: 'Test', createdAt: '2026-01-02T00:00:00Z', deliveredTo: ['a'],
  })),
};
const ctx = createContext(new Server(), benchStore(db));
function bench(name: string, run: () => void) {
  const times: number[] = [];
  for (let i = 0; i < 55; i++) {
    const start = performance.now();
    run();
    if (i >= 5) times.push(performance.now() - start);
  }
  times.sort((a,b) => a-b);
  console.log(name, 'median ms', ((times[24]+times[25])/2).toFixed(3), 'p95 ms', times[47].toFixed(3));
}
bench('100 conversations', () => {
  const views = db.conversations.map(c => ctx.viewConversation(c, 'a'));
  if (views.some(v => v.unreadCount !== 500)) throw Error('incorrect unread count');
});
bench('reconnect (already delivered)', () => ctx.deliverPending('a'));
