export type ReceiptKind = 'delivered' | 'read';

export interface ReceiptState {
  status?: 'sending' | 'sent' | ReceiptKind;
  deliveredTo?: string[];
  readBy?: string[];
}

type TrackedMessage = ReceiptState & { senderId: string; type: string };

export function needsReceipt(message: TrackedMessage, userId: string, kind: ReceiptKind) {
  if (message.senderId === userId || message.type === 'system' || message.type === 'call_log') return false;
  // Older demo snapshots used a single read flag for everyone.
  if (message.status === 'read' && !message.readBy) return false;
  if (message.readBy?.includes(userId)) return false;
  return kind === 'read' || !message.deliveredTo?.includes(userId);
}

export function recordReceipt<T extends TrackedMessage>(message: T, userId: string, kind: ReceiptKind): T {
  if (!needsReceipt(message, userId, kind)) return message;
  const deliveredTo = message.deliveredTo ?? [];
  const readBy = message.readBy ?? [];
  return {
    ...message,
    deliveredTo: deliveredTo.includes(userId) ? deliveredTo : [...deliveredTo, userId],
    readBy: kind === 'read' ? [...readBy, userId] : readBy,
    status: kind === 'read' || readBy.length > 0 ? 'read' : 'delivered',
  };
}
