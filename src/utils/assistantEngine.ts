import type { AssistantTodo, KhataEntry, KhataParty } from '../types';

export interface PartyBalanceSummary {
  party: KhataParty;
  totalGave: number;
  totalGot: number;
  /** Positive = party owes you (receivable / lena); Negative = you owe party (payable / dena). For bank_cash, positive = available cash/bank balance. */
  netBalance: number;
  entryCount: number;
  lastEntryDate: string | null;
}

export interface KhataBookSummary {
  totalReceivable: number;
  totalPayable: number;
  netPartyPosition: number;
  cashAndBankBalance: number;
  partySummaries: PartyBalanceSummary[];
}

export function computeKhataBookSummary(
  parties: KhataParty[],
  entries: KhataEntry[]
): KhataBookSummary {
  const byParty = new Map<number, KhataEntry[]>();
  for (const e of entries) {
    const list = byParty.get(e.partyId) ?? [];
    list.push(e);
    byParty.set(e.partyId, list);
  }

  let totalReceivable = 0;
  let totalPayable = 0;
  let cashAndBankBalance = 0;

  const partySummaries: PartyBalanceSummary[] = parties.map((party) => {
    const partyEntries = byParty.get(party.id) ?? [];
    let totalGave = 0;
    let totalGot = 0;
    let lastEntryDate: string | null = null;

    for (const e of partyEntries) {
      const amt = Number.isFinite(e.amount) ? Math.max(0, e.amount) : 0;
      if (e.direction === 'gave') totalGave += amt;
      else totalGot += amt;

      if (!lastEntryDate || e.entryDate > lastEntryDate) {
        lastEntryDate = e.entryDate;
      }
    }

    // For bank/cash accounts: got = deposit/inflow (+), gave = withdrawal/outflow (-)
    // For customer/supplier/staff khata: gave = udhar given (+ receivable), got = payment received (-)
    const netBalance =
      party.accountType === 'bank_cash'
        ? Math.round((party.openingBalance + totalGot - totalGave) * 100) / 100
        : Math.round((party.openingBalance + totalGave - totalGot) * 100) / 100;

    if (party.accountType === 'bank_cash') {
      cashAndBankBalance += netBalance;
    } else if (netBalance > 0) {
      totalReceivable += netBalance;
    } else if (netBalance < 0) {
      totalPayable += Math.abs(netBalance);
    }

    return {
      party,
      totalGave: Math.round(totalGave * 100) / 100,
      totalGot: Math.round(totalGot * 100) / 100,
      netBalance,
      entryCount: partyEntries.length,
      lastEntryDate,
    };
  });

  return {
    totalReceivable: Math.round(totalReceivable * 100) / 100,
    totalPayable: Math.round(totalPayable * 100) / 100,
    netPartyPosition: Math.round((totalReceivable - totalPayable) * 100) / 100,
    cashAndBankBalance: Math.round(cashAndBankBalance * 100) / 100,
    partySummaries,
  };
}

export type ReminderUrgency = 'overdue' | 'due_soon' | 'upcoming' | 'completed';

export function classifyTodoReminder(
  todo: AssistantTodo,
  referenceNowMs: number
): ReminderUrgency {
  if (todo.status === 'done') return 'completed';
  const parsed = Date.parse(todo.dueAt);
  if (Number.isNaN(parsed)) return 'upcoming';
  const diffMinutes = (parsed - referenceNowMs) / (1000 * 60);
  if (diffMinutes <= 0) return 'overdue';
  if (diffMinutes <= 180) return 'due_soon'; // within 3 hours
  return 'upcoming';
}

export function getActiveDueReminders(
  todos: AssistantTodo[],
  referenceNowMs: number
): AssistantTodo[] {
  return todos
    .filter((t) => {
      if (t.status === 'done') return false;
      const urgency = classifyTodoReminder(t, referenceNowMs);
      return urgency === 'overdue' || urgency === 'due_soon';
    })
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

export function computeSnoozedIso(currentDueAt: string, snoozeMinutes: number, referenceNowMs: number): string {
  const base = Math.max(referenceNowMs, Number.isNaN(Date.parse(currentDueAt)) ? referenceNowMs : Date.parse(currentDueAt));
  const next = new Date(base + snoozeMinutes * 60 * 1000);
  // Format YYYY-MM-DDTHH:mm
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
}

export function findPartyByName(parties: KhataParty[], queryName: string): KhataParty | null {
  const needle = queryName.trim().toLowerCase();
  if (!needle) return null;
  const exact = parties.find((p) => p.name.trim().toLowerCase() === needle);
  if (exact) return exact;
  return (
    parties.find(
      (p) =>
        p.name.trim().toLowerCase().includes(needle) ||
        needle.includes(p.name.trim().toLowerCase())
    ) ?? null
  );
}

export function validateTodoInput(input: { title: string; dueAt: string }): string | null {
  if (!input.title.trim()) return 'Task title is required.';
  if (input.title.trim().length > 200) return 'Task title must be 200 characters or fewer.';
  if (!input.dueAt.trim() || Number.isNaN(Date.parse(input.dueAt))) {
    return 'Please select a valid reminder date and time.';
  }
  return null;
}

export function validateKhataPartyInput(input: { name: string; openingBalance: number }): string | null {
  if (!input.name.trim()) return 'Party or account name is required.';
  if (!Number.isFinite(input.openingBalance)) return 'Opening balance must be a valid number.';
  return null;
}

export function validateKhataEntryInput(input: {
  partyId: number;
  amount: number;
  description: string;
}): string | null {
  if (!Number.isFinite(input.partyId) || input.partyId <= 0) return 'Please select a Khata party or account.';
  if (!Number.isFinite(input.amount) || input.amount <= 0) return 'Amount must be greater than zero.';
  if (!input.description.trim()) return 'Please enter a short description or bill reference.';
  return null;
}
