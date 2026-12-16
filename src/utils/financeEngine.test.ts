import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyTrend,
  buildRegulatoryAlerts,
  calculateCorporateOrLlpTax,
  calculateFinancialKPIs,
  calculateNewRegimeTaxFY26,
  calculateOldRegimeTax,
  computeLineTaxes,
  evaluateTaxAndCompliance,
  validateTransactionInput,
} from './financeEngine';
import type { BusinessProfile, LedgerTransaction } from '../types';

test('New Regime FY25-26 applies full Section 87A rebate up to 12L', () => {
  assert.equal(calculateNewRegimeTaxFY26(1200000), 0);
  assert.equal(calculateNewRegimeTaxFY26(950000), 0);
  // Above 12L, marginal relief + cess applies cleanly
  assert.ok(calculateNewRegimeTaxFY26(1210000) > 0);
  assert.ok(calculateNewRegimeTaxFY26(1210000) < 20000);
});

test('Old Regime vs New Regime tax calculation and optimal recommendation', () => {
  const newTax20L = calculateNewRegimeTaxFY26(2000000);
  // 4-8L: 20k, 8-12L: 40k, 12-16L: 60k, 16-20L: 80k = 2,00,000 * 1.04 = 2,08,000
  assert.equal(newTax20L, 208000);

  const oldTax15L = calculateOldRegimeTax(1500000);
  // 2.5-5L: 12.5k, 5-10L: 100k, 10-15L: 150k = 2,62,500 * 1.04 = 2,73,000
  assert.equal(oldTax15L, 273000);

  const comparison = evaluateTaxAndCompliance({
    grossTurnover: 4500000,
    totalExpenses: 2500000,
    deductions80C: 150000,
    deductions80D: 50000,
    otherDeductions: 50000,
    entityType: 'proprietorship',
    gstRegistered: true,
  });

  assert.equal(comparison.netBusinessProfit, 2000000);
  assert.equal(comparison.recommendedRegime, 'new');
  assert.ok(comparison.taxSavings > 0);
  assert.equal(comparison.advanceTaxSchedule.length, 4);
});

test('Corporate tax u/s 115BAA computes 22% + 10% surcharge + 4% cess (25.168%)', () => {
  const tax = calculateCorporateOrLlpTax(10000000, 'pvt_ltd');
  assert.equal(tax, 2516800);
});

test('Financial KPIs and GST/TDS calculations match ledger entries', () => {
  const lineTax = computeLineTaxes(500000, 18, 10);
  assert.equal(lineTax.gstAmount, 90000);
  assert.equal(lineTax.tdsAmount, 50000);

  const txs: LedgerTransaction[] = [
    {
      id: 't1',
      date: '2026-10-10',
      description: 'Retainer',
      counterparty: 'Acme Corp',
      type: 'revenue',
      category: 'Consulting',
      amount: 1000000,
      gstRate: 18,
      gstAmount: 180000,
      tdsRate: 10,
      tdsAmount: 100000,
      status: 'cleared',
    },
    {
      id: 't2',
      date: '2026-11-12',
      description: 'Cloud Hosting',
      counterparty: 'Cloud Vendor',
      type: 'expense',
      category: 'Infrastructure',
      amount: 300000,
      gstRate: 18,
      gstAmount: 54000,
      tdsRate: 2,
      tdsAmount: 6000,
      status: 'reconciled',
    },
  ];

  const kpis = calculateFinancialKPIs(txs, 2000000);
  assert.equal(kpis.totalRevenue, 1000000);
  assert.equal(kpis.totalExpenses, 300000);
  assert.equal(kpis.ebitda, 700000);
  assert.equal(kpis.ebitdaMarginPercent, 70);
  assert.equal(kpis.netGstPayable, 126000);
  assert.equal(kpis.cashBalance, 2700000);

  const trend = buildMonthlyTrend(txs);
  assert.equal(trend.length, 2);
  assert.equal(trend[0].month, 'Oct 26');
});

test('Transaction input validation rejects empty/invalid fields', () => {
  const bad = validateTransactionInput({
    date: 'not-a-date',
    description: '',
    counterparty: '',
    type: 'revenue',
    category: '',
    amount: -50,
    gstRate: 40,
    tdsRate: -1,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.date);
  assert.ok(bad.errors.description);
  assert.ok(bad.errors.amount);
  assert.ok(bad.errors.gstRate);

  const good = validateTransactionInput({
    date: '2026-12-01',
    description: 'Annual Retainer',
    counterparty: 'Meridian Labs',
    type: 'revenue',
    category: 'Advisory',
    amount: 450000,
    gstRate: 18,
    tdsRate: 10,
  });
  assert.equal(good.valid, true);
});

test('Regulatory alerts flag imminent deadlines as critical', () => {
  const profile: BusinessProfile = {
    companyName: 'Aurelia Systems Pvt Ltd',
    entityType: 'pvt_ltd',
    fiscalYear: 'FY 2026-27',
    cashReserve: 4500000,
    gstRegistered: true,
  };
  const kpis = calculateFinancialKPIs([], 4500000);
  const alerts = buildRegulatoryAlerts(profile, kpis, '2026-12-10');
  assert.equal(alerts[0].id, 'adv-tax-q3');
  assert.equal(alerts[0].daysRemaining, 5);
  assert.equal(alerts[0].severity, 'critical');
});
