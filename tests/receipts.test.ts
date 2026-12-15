import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsReceipt, recordReceipt, type ReceiptState } from '../shared/receipts';

const sent: ReceiptState & { senderId: string; type: string } = {
  senderId: 'an', type: 'text', status: 'sent',
};

test('delivery and read are separate, and repeated receipts are harmless', () => {
  const delivered = recordReceipt(sent, 'binh', 'delivered');
  assert.equal(delivered.status, 'delivered');
  assert.ok(needsReceipt(delivered, 'binh', 'read'));
  assert.equal(recordReceipt(delivered, 'binh', 'delivered'), delivered);
  const read = recordReceipt(delivered, 'binh', 'read');
  assert.equal(read.status, 'read');
  assert.deepEqual(read.readBy, ['binh']);
  assert.equal(recordReceipt(read, 'binh', 'delivered'), read);
  assert.equal(recordReceipt(read, 'binh', 'read'), read);
  assert.equal(sent.status, 'sent');
});

test('read implies delivery, but counts each group recipient separately', () => {
  const read = recordReceipt(sent, 'binh', 'read');
  const group = recordReceipt(read, 'chi', 'delivered');
  assert.equal(group.status, 'read');
  assert.deepEqual(group.deliveredTo, ['binh', 'chi']);
  assert.deepEqual(group.readBy, ['binh']);
  assert.ok(needsReceipt(group, 'chi', 'read'));
  assert.deepEqual(recordReceipt(group, 'chi', 'read').readBy, ['binh', 'chi']);
});

test('senders, system events and legacy read messages never create receipts', () => {
  assert.equal(recordReceipt(sent, 'an', 'read'), sent);
  for (const type of ['system', 'call_log']) {
    assert.equal(needsReceipt({ ...sent, type }, 'binh', 'read'), false);
  }
  assert.equal(needsReceipt({ ...sent, status: 'read' }, 'binh', 'delivered'), false);
});
