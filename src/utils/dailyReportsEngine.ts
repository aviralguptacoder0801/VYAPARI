import type {
  AccountIdentityProfile,
  BillSubmissionType,
  KhataEntry,
  LedgerTransaction,
  SubmittedBill,
} from '../types';

export interface DailySummaryMetrics {
  reportDate: string;
  billsForDate: SubmittedBill[];
  salesInvoicesTotal: number;
  expenseBillsTotal: number;
  gstInputFromBills: number;
  gstOutputFromInvoices: number;
  ledgerInflow: number;
  ledgerOutflow: number;
  khataGot: number;
  khataGave: number;
  totalInflow: number;
  totalOutflow: number;
  netCashMovement: number;
}

export function validateBillInput(input: {
  vendorName: string;
  amount: number;
  gstAmount?: number;
  billDate: string;
}): string | null {
  if (!input.vendorName.trim()) {
    return 'Vendor or customer name is required.';
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return 'Bill amount must be greater than ₹0.';
  }
  if (input.gstAmount !== undefined && (!Number.isFinite(input.gstAmount) || input.gstAmount < 0)) {
    return 'GST amount cannot be negative.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.billDate.trim())) {
    return 'Please select a valid bill date (YYYY-MM-DD).';
  }
  return null;
}

export function validateAccountIdentity(input: {
  accountEmail: string;
  phoneNumber: string;
  firmName: string;
}): string | null {
  const email = input.accountEmail.trim();
  const phone = input.phoneNumber.trim();
  if (!email && !phone) {
    return 'Provide at least an email address or phone number to save your account profile.';
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
  if (phone && phone.replace(/[^0-9+]/g, '').length < 8) {
    return 'Enter a valid phone number (at least 8 digits).';
  }
  if (!input.firmName.trim()) {
    return 'Firm or company name is required.';
  }
  return null;
}

export function buildAccountStorageKey(email: string, phoneNumber: string): string {
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail) return `sovereign_acct_${cleanEmail}`;
  const cleanPhone = phoneNumber.replace(/[^0-9+]/g, '');
  if (cleanPhone) return `sovereign_acct_${cleanPhone}`;
  return 'sovereign_acct_default';
}

export function aggregateDailyActivity(params: {
  reportDate: string;
  bills: SubmittedBill[];
  transactions: LedgerTransaction[];
  khataEntries: KhataEntry[];
}): DailySummaryMetrics {
  const { reportDate, bills, transactions, khataEntries } = params;
  const billsForDate = bills.filter((b) => b.billDate === reportDate);

  let salesInvoicesTotal = 0;
  let expenseBillsTotal = 0;
  let gstInputFromBills = 0;
  let gstOutputFromInvoices = 0;

  for (const b of billsForDate) {
    const gross = Number(b.amount) || 0;
    const gst = Number(b.gstAmount) || 0;
    if (b.billType === 'invoice') {
      salesInvoicesTotal += gross;
      gstOutputFromInvoices += gst;
    } else {
      expenseBillsTotal += gross;
      gstInputFromBills += gst;
    }
  }

  let ledgerInflow = 0;
  let ledgerOutflow = 0;
  for (const tx of transactions) {
    if (tx.date === reportDate) {
      if (tx.type === 'revenue') ledgerInflow += Number(tx.amount) || 0;
      else ledgerOutflow += Number(tx.amount) || 0;
    }
  }

  let khataGot = 0;
  let khataGave = 0;
  for (const ke of khataEntries) {
    if (ke.entryDate === reportDate) {
      if (ke.direction === 'got') khataGot += Number(ke.amount) || 0;
      else khataGave += Number(ke.amount) || 0;
    }
  }

  const totalInflow = salesInvoicesTotal + ledgerInflow + khataGot;
  const totalOutflow = expenseBillsTotal + ledgerOutflow + khataGave;

  return {
    reportDate,
    billsForDate,
    salesInvoicesTotal,
    expenseBillsTotal,
    gstInputFromBills,
    gstOutputFromInvoices,
    ledgerInflow,
    ledgerOutflow,
    khataGot,
    khataGave,
    totalInflow,
    totalOutflow,
    netCashMovement: totalInflow - totalOutflow,
  };
}

export function normalizeBillType(raw: string): BillSubmissionType {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('invoice') || lower.includes('sales')) return 'invoice';
  if (lower.includes('receipt') || lower.includes('voucher')) return 'receipt';
  return 'bill';
}

export function serializeConnectedApps(apps: AccountIdentityProfile['connectedApps']): string {
  return JSON.stringify(apps);
}

export function parseConnectedApps(
  raw: string | undefined | null
): AccountIdentityProfile['connectedApps'] {
  const fallback = {
    gmail: false,
    googleDrive: false,
    googleTasks: false,
    voiceAssistant: true,
  };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return {
      gmail: Boolean(parsed.gmail),
      googleDrive: Boolean(parsed.googleDrive),
      googleTasks: Boolean(parsed.googleTasks),
      voiceAssistant: parsed.voiceAssistant !== false,
    };
  } catch {
    return fallback;
  }
}
