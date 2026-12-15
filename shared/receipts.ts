// Delivery receipts. "Seen" is tracked separately through each member's lastReadAt.
export interface Deliverable {
  senderId: string;
  type: string;
  deliveredTo?: string[];
}

/** True when `userId` should be recorded as having received this message. */
export function needsDelivery(message: Deliverable, userId: string): boolean {
  if (message.senderId === userId) return false;
  if (message.type === 'system' || message.type === 'call') return false;
  return !message.deliveredTo?.includes(userId);
}

/** Returns the same object when nothing changes, so callers can cheaply skip saving. */
export function recordDelivery<T extends Deliverable>(message: T, userId: string): T {
  if (!needsDelivery(message, userId)) return message;
  return { ...message, deliveredTo: [...(message.deliveredTo ?? []), userId] };
}

/** A message counts as delivered once every recipient has it. */
export function isDelivered(message: Deliverable, recipientIds: string[]): boolean {
  const others = recipientIds.filter((id) => id !== message.senderId);
  return others.length > 0 && others.every((id) => message.deliveredTo?.includes(id));
}
