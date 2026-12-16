import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateDailyActivity,
  buildAccountStorageKey,
  normalizeBillType,
  parseConnectedApps,
  validateAccountIdentity,
  validateBillInput,
} from './dailyReportsEngine';
import { LANGUAGE_OPTIONS } from './i18n';
import { getGuideContent, getTrialPopupContent } from './guideContent';

test('validateBillInput enforces vendor, positive amount, and date', () => {
  assert.ok(validateBillInput({ vendorName: '', amount: 500, billDate: '2026-12-10' }));
  assert.ok(validateBillInput({ vendorName: 'Vendor A', amount: 0, billDate: '2026-12-10' }));
  assert.ok(validateBillInput({ vendorName: 'Vendor A', amount: 500, billDate: 'bad-date' }));
  assert.equal(
    validateBillInput({ vendorName: 'Metro Mart', amount: 18500, gstAmount: 3330, billDate: '2026-12-10' }),
    null
  );
});

test('validateAccountIdentity requires email or phone plus firm name', () => {
  assert.ok(validateAccountIdentity({ accountEmail: '', phoneNumber: '', firmName: 'Aurelia' }));
  assert.ok(validateAccountIdentity({ accountEmail: 'bad-email', phoneNumber: '', firmName: 'Aurelia' }));
  assert.equal(
    validateAccountIdentity({ accountEmail: '', phoneNumber: '+91 9820112233', firmName: 'Aurelia Dynamics' }),
    null
  );
  assert.equal(buildAccountStorageKey('Founder@Firm.in', ''), 'sovereign_acct_founder@firm.in');
  assert.equal(buildAccountStorageKey('', '+91 98201-12233'), 'sovereign_acct_+919820112233');
});

test('aggregateDailyActivity sums bills, receipts, invoices, ledger, and Khata entries for reportDate', () => {
  const result = aggregateDailyActivity({
    reportDate: '2026-12-10',
    bills: [
      {
        id: 1,
        billDate: '2026-12-10',
        vendorName: 'Client Alpha',
        billType: 'invoice',
        invoiceNumber: 'INV-101',
        category: 'Sales',
        amount: 50000,
        gstAmount: 9000,
        paymentStatus: 'paid',
        notes: '',
      },
      {
        id: 2,
        billDate: '2026-12-10',
        vendorName: 'Office Supplies Co',
        billType: 'bill',
        invoiceNumber: 'BILL-88',
        category: 'Office',
        amount: 12000,
        gstAmount: 2160,
        paymentStatus: 'paid',
        notes: '',
      },
      {
        id: 3,
        billDate: '2026-12-09',
        vendorName: 'Yesterday Vendor',
        billType: 'receipt',
        invoiceNumber: 'REC-12',
        category: 'Travel',
        amount: 5000,
        gstAmount: 0,
        paymentStatus: 'paid',
        notes: '',
      },
    ],
    transactions: [],
    khataEntries: [
      {
        id: 11,
        partyId: 1,
        direction: 'got',
        amount: 10000,
        description: 'UPI receipt',
        entryDate: '2026-12-10',
        source: 'manual',
      },
    ],
  });

  assert.equal(result.billsForDate.length, 2);
  assert.equal(result.salesInvoicesTotal, 50000);
  assert.equal(result.expenseBillsTotal, 12000);
  assert.equal(result.totalInflow, 60000);
  assert.equal(result.totalOutflow, 12000);
  assert.equal(result.netCashMovement, 48000);
  assert.equal(normalizeBillType('Sales Invoice'), 'invoice');
  assert.equal(parseConnectedApps('{"gmail":true,"googleDrive":true}').googleDrive, true);
});

test('Multilingual guide and trial popup exist for every supported language', () => {
  for (const lang of LANGUAGE_OPTIONS) {
    const trial = getTrialPopupContent(lang.code);
    const guide = getGuideContent(lang.code);
    assert.ok(trial.title.length > 5, `Missing trial title for ${lang.code}`);
    assert.ok(trial.dontShowAgain.length > 3, `Missing checkbox label for ${lang.code}`);
    assert.ok(guide.sections.length >= 6, `Guide should explain all core features for ${lang.code}`);
  }
});
