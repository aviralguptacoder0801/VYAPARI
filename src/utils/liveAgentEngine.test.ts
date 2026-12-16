import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCaLiveTasks,
  buildCeoLiveTasks,
  simulateWhatIfScenario,
} from './liveAgentEngine';
import {
  SEED_ASSISTANT_TODOS,
  SEED_KHATA_ENTRIES,
  SEED_KHATA_PARTIES,
  SEED_PROFILE,
  SEED_TRANSACTIONS,
  SEED_VAULT_DOCUMENTS,
} from '../data/seedData';
import { buildRegulatoryAlerts, calculateFinancialKPIs } from './financeEngine';
import { computeKhataBookSummary } from './assistantEngine';

test('Live CEO and CA task generators produce grounded role-specific streams', () => {
  const kpis = calculateFinancialKPIs(SEED_TRANSACTIONS, SEED_PROFILE.cashReserve);
  const alerts = buildRegulatoryAlerts(SEED_PROFILE, kpis, '2026-12-10');
  const khataSummary = computeKhataBookSummary(SEED_KHATA_PARTIES, SEED_KHATA_ENTRIES);

  const ceoTasks = buildCeoLiveTasks({
    profile: SEED_PROFILE,
    kpis,
    vaultDocuments: SEED_VAULT_DOCUMENTS,
    flaggedEmails: [],
    khataSummary,
    pendingTodos: SEED_ASSISTANT_TODOS.filter((t) => t.status === 'pending'),
  });

  const caTasks = buildCaLiveTasks({
    kpis,
    estimatedTax: 1540282,
    alerts,
    vaultDocuments: SEED_VAULT_DOCUMENTS,
  });

  assert.ok(ceoTasks.length >= 4);
  assert.ok(ceoTasks.some((t) => t.id === 'ceo-runway'));
  assert.ok(ceoTasks.some((t) => t.id === 'ceo-khata'));

  assert.ok(caTasks.length >= 3);
  assert.ok(caTasks.some((t) => t.id === 'ca-deadline'));
  assert.ok(caTasks.some((t) => t.id === 'ca-gst'));
});

test('What-If scenario simulator recalculates runway, EBITDA, tax, and reserve safety accurately', () => {
  const res = simulateWhatIfScenario(
    {
      currentCashBalance: 10970000,
      currentMonthlyBurn: 434000,
      ytdRevenue: 8290000,
      ytdExpenses: 2170000,
      effectiveTaxRatePercent: 25.17,
      monthlyRevenueDelta: 200000,
      monthlySpendDelta: 100000,
      oneTimeInvestment: 1200000,
    },
    4500000
  );

  assert.equal(res.projectedCashAfterInvestment, 9770000);
  assert.equal(res.projectedMonthlyBurn, 534000);
  assert.equal(res.projectedRunwayMonths, 18.3);
  assert.equal(res.projectedAnnualizedEbitda, 7320000);
  assert.equal(res.reserveFloorSafe, true);

  const risky = simulateWhatIfScenario(
    {
      currentCashBalance: 5000000,
      currentMonthlyBurn: 400000,
      ytdRevenue: 3000000,
      ytdExpenses: 2000000,
      effectiveTaxRatePercent: 25,
      monthlyRevenueDelta: 0,
      monthlySpendDelta: 0,
      oneTimeInvestment: 1000000,
    },
    4500000
  );
  assert.equal(risky.reserveFloorSafe, false);
});
