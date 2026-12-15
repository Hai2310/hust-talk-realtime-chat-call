import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDelivered, needsDelivery, recordDelivery } from '../shared/receipts';

const sent: { senderId: string; type: string; deliveredTo?: string[] } = { senderId: 'an', type: 'text' };

test('a recipient is recorded once and repeats change nothing', () => {
  const first = recordDelivery(sent, 'binh');
  assert.deepEqual(first.deliveredTo, ['binh']);
  assert.equal(recordDelivery(first, 'binh'), first);
  assert.equal(sent.deliveredTo, undefined);
});

test('senders, system events and call logs never need delivery', () => {
  assert.equal(needsDelivery(sent, 'an'), false);
  for (const type of ['system', 'call']) assert.equal(needsDelivery({ ...sent, type }, 'binh'), false);
});

test('a group message is delivered only when every recipient has it', () => {
  const members = ['an', 'binh', 'chi'];
  const one = recordDelivery(sent, 'binh');
  assert.equal(isDelivered(one, members), false);
  assert.equal(isDelivered(recordDelivery(one, 'chi'), members), true);
  assert.equal(isDelivered(sent, ['an']), false);
});
