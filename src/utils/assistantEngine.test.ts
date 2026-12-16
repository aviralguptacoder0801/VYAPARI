import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTodoReminder,
  computeKhataBookSummary,
  computeSnoozedIso,
  findPartyByName,
  getActiveDueReminders,
  validateKhataEntryInput,
  validateKhataPartyInput,
  validateTodoInput,
} from './assistantEngine';
import type { AssistantTodo, KhataEntry, KhataParty } from '../types';

test('Khata summary computes receivable, payable, net position, and bank/cash balance accurately', () => {
  const parties: KhataParty[] = [
    { id: 1, name: 'Sharma Traders', phone: '', accountType: 'customer', openingBalance: 10000, notes: '' },
    { id: 2, name: 'Patel Metals', phone: '', accountType: 'supplier', openingBalance: -5000, notes: '' },
    { id: 3, name: 'Petty Cash Drawer', phone: '', accountType: 'bank_cash', openingBalance: 50000, notes: '' },
  ];

  const entries: KhataEntry[] = [
    { id: 11, partyId: 1, direction: 'gave', amount: 15000, description: 'Invoice #204', entryDate: '2026-12-08', source: 'voice' },
    { id: 12, partyId: 1, direction: 'got', amount: 5000, description: 'Part UPI', entryDate: '2026-12-09', source: 'manual' },
    { id: 13, partyId: 2, direction: 'got', amount: 10000, description: 'Raw material credit', entryDate: '2026-12-09', source: 'manual' },
    { id: 14, partyId: 3, direction: 'got', amount: 12000, description: 'Cash sales deposit', entryDate: '2026-12-10', source: 'voice' },
    { id: 15, partyId: 3, direction: 'gave', amount: 4000, description: 'Office courier', entryDate: '2026-12-10', source: 'manual' },
  ];

  const summary = computeKhataBookSummary(parties, entries);
  // Sharma: 10000 + 15000 - 5000 = +20000 receivable
  assert.equal(summary.partySummaries[0].netBalance, 20000);
  // Patel: -5000 + 0 - 10000 = -15000 payable
  assert.equal(summary.partySummaries[1].netBalance, -15000);
  // Petty Cash: 50000 + 12000 - 4000 = 58000
  assert.equal(summary.partySummaries[2].netBalance, 58000);

  assert.equal(summary.totalReceivable, 20000);
  assert.equal(summary.totalPayable, 15000);
  assert.equal(summary.netPartyPosition, 5000);
  assert.equal(summary.cashAndBankBalance, 58000);
});

test('Todo reminder classifier detects overdue, due_soon, upcoming, and completed states', () => {
  const now = Date.parse('2026-12-10T10:00');
  const todos: AssistantTodo[] = [
    { id: 1, title: 'Pay GST', notes: '', dueAt: '2026-12-10T09:00', priority: 'high', status: 'pending', reminded: false, source: 'voice' },
    { id: 2, title: 'Call Sharma', notes: '', dueAt: '2026-12-10T11:30', priority: 'medium', status: 'pending', reminded: false, source: 'manual' },
    { id: 3, title: 'Board deck', notes: '', dueAt: '2026-12-12T15:00', priority: 'low', status: 'pending', reminded: false, source: 'manual' },
    { id: 4, title: 'Done item', notes: '', dueAt: '2026-12-10T08:00', priority: 'high', status: 'done', reminded: true, source: 'voice' },
  ];

  assert.equal(classifyTodoReminder(todos[0], now), 'overdue');
  assert.equal(classifyTodoReminder(todos[1], now), 'due_soon');
  assert.equal(classifyTodoReminder(todos[2], now), 'upcoming');
  assert.equal(classifyTodoReminder(todos[3], now), 'completed');

  const active = getActiveDueReminders(todos, now);
  assert.equal(active.length, 2);
  assert.equal(active[0].id, 1);
  assert.equal(active[1].id, 2);

  const snoozed = computeSnoozedIso('2026-12-10T09:00', 30, now);
  assert.equal(snoozed, '2026-12-10T10:30');
});

test('Voice party lookup and input validators behave defensively', () => {
  const parties: KhataParty[] = [
    { id: 1, name: 'Sharma Traders Pvt. Ltd.', phone: '', accountType: 'customer', openingBalance: 0, notes: '' },
    { id: 2, name: 'HDFC Business Current', phone: '', accountType: 'bank_cash', openingBalance: 0, notes: '' },
  ];

  assert.equal(findPartyByName(parties, 'sharma traders')?.id, 1);
  assert.equal(findPartyByName(parties, 'HDFC')?.id, 2);
  assert.equal(findPartyByName(parties, 'Unknown Co'), null);

  assert.ok(validateTodoInput({ title: '', dueAt: '2026-12-10T12:00' }));
  assert.ok(validateTodoInput({ title: 'Call CA', dueAt: 'invalid-date' }));
  assert.equal(validateTodoInput({ title: 'Call CA', dueAt: '2026-12-10T12:00' }), null);

  assert.ok(validateKhataPartyInput({ name: '   ', openingBalance: 0 }));
  assert.equal(validateKhataPartyInput({ name: 'Verma Supplies', openingBalance: 5000 }), null);

  assert.ok(validateKhataEntryInput({ partyId: 1, amount: 0, description: 'Test' }));
  assert.ok(validateKhataEntryInput({ partyId: 1, amount: 500, description: '' }));
  assert.equal(validateKhataEntryInput({ partyId: 1, amount: 500, description: 'Cash paid' }), null);
});
