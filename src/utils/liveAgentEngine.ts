import type {
  AssistantTodo,
  BusinessProfile,
  ComplianceAlert,
  GmailMessageItem,
  VaultDocument,
} from '../types';
import { formatINR, type FinancialKPIs } from './financeEngine';
import type { KhataBookSummary } from './assistantEngine';

export interface LiveAgentTask {
  id: string;
  headline: string;
  detail: string;
  metricBadge: string;
  status: 'active' | 'monitoring' | 'attention';
  promptForAgent: string;
}

export interface WhatIfScenarioInput {
  currentCashBalance: number;
  currentMonthlyBurn: number;
  ytdRevenue: number;
  ytdExpenses: number;
  effectiveTaxRatePercent: number;
  monthlyRevenueDelta: number; // INR / month
  monthlySpendDelta: number; // INR / month
  oneTimeInvestment: number; // INR one-off
}

export interface WhatIfScenarioResult {
  projectedCashAfterInvestment: number;
  projectedMonthlyBurn: number;
  projectedRunwayMonths: number;
  projectedAnnualizedEbitda: number;
  projectedAnnualTax: number;
  reserveFloorSafe: boolean;
}

export function buildCeoLiveTasks(params: {
  profile: BusinessProfile;
  kpis: FinancialKPIs;
  vaultDocuments: VaultDocument[];
  flaggedEmails: GmailMessageItem[];
  khataSummary: KhataBookSummary;
  pendingTodos: AssistantTodo[];
}): LiveAgentTask[] {
  const { profile, kpis, vaultDocuments, flaggedEmails, khataSummary, pendingTodos } = params;
  const boardDoc = vaultDocuments.find((d) => d.category === 'board_deck') ?? vaultDocuments[0];

  const tasks: LiveAgentTask[] = [
    {
      id: 'ceo-runway',
      headline: `Monitoring ${kpis.runwayMonths} mo runway & liquidity floor`,
      detail: `Cash balance ${formatINR(kpis.cashBalance, true)} vs ${formatINR(kpis.monthlyBurnRate, true)}/mo burn (${profile.companyName}).`,
      metricBadge: formatINR(kpis.cashBalance, true),
      status: kpis.runwayMonths < 12 ? 'attention' : 'active',
      promptForAgent:
        'As Virtual CEO, review our current cash runway, monthly burn, and recommend an optimal Q1 capital allocation plan.',
    },
    {
      id: 'ceo-khata',
      headline: `Tracking ${formatINR(khataSummary.totalReceivable, true)} Khata receivables`,
      detail: `${khataSummary.partySummaries.length} active party/bank accounts · Net party balance ${formatINR(khataSummary.netPartyPosition, true)}.`,
      metricBadge: `${formatINR(khataSummary.totalReceivable, true)} Lena`,
      status: khataSummary.totalReceivable > 50000 ? 'attention' : 'monitoring',
      promptForAgent:
        'Review our outstanding Khata receivables and payables and prioritize which parties we should collect from this week.',
    },
    {
      id: 'ceo-margin',
      headline: `Evaluating ${kpis.ebitdaMarginPercent}% EBITDA margin & growth capacity`,
      detail: `YTD revenue ${formatINR(kpis.totalRevenue, true)} with ${formatINR(kpis.ebitda, true)} operating profit.`,
      metricBadge: `${kpis.ebitdaMarginPercent}% Margin`,
      status: 'active',
      promptForAgent:
        'Analyze our current EBITDA margin and advise whether we should accelerate enterprise sales hiring or hold cash reserve.',
    },
  ];

  if (boardDoc) {
    tasks.push({
      id: 'ceo-doc',
      headline: `Cross-checking ${boardDoc.fileName}`,
      detail: boardDoc.riskFlags[0] || boardDoc.summary.slice(0, 90),
      metricBadge: `${vaultDocuments.length} Docs Live`,
      status: boardDoc.riskFlags.length > 0 ? 'attention' : 'monitoring',
      promptForAgent: `Summarize the top strategic risks in ${boardDoc.fileName} and recommend immediate CEO actions.`,
    });
  }

  if (flaggedEmails.length > 0 || pendingTodos.length > 0) {
    tasks.push({
      id: 'ceo-ops',
      headline: `Coordinating ${pendingTodos.length} executive tasks & ${flaggedEmails.length} mail flags`,
      detail: pendingTodos[0]
        ? `Next priority: ${pendingTodos[0].title}`
        : 'Scanning inbox & executive action queue.',
      metricBadge: `${pendingTodos.length} Tasks`,
      status: pendingTodos.length > 0 ? 'monitoring' : 'active',
      promptForAgent:
        'Prioritize my pending To-Do tasks and flagged executive items by business impact for the next 48 hours.',
    });
  }

  return tasks;
}

export function buildCaLiveTasks(params: {
  kpis: FinancialKPIs;
  estimatedTax: number;
  alerts: ComplianceAlert[];
  vaultDocuments: VaultDocument[];
}): LiveAgentTask[] {
  const { kpis, estimatedTax, alerts, vaultDocuments } = params;
  const topAlert = alerts[0];
  const taxDoc = vaultDocuments.find((d) => d.category === 'tax_filing');

  const tasks: LiveAgentTask[] = [];

  if (topAlert) {
    tasks.push({
      id: 'ca-deadline',
      headline: `Auditing ${topAlert.title}`,
      detail: `${topAlert.regulation} · Due ${topAlert.dueDate} (${topAlert.daysRemaining}d remaining).`,
      metricBadge: `${topAlert.daysRemaining}d Left`,
      status: topAlert.severity === 'critical' ? 'attention' : 'active',
      promptForAgent: `As Chartered Accountant, give me the exact filing steps, challan calculation, and penalty avoidance checklist for ${topAlert.title} (${topAlert.regulation}).`,
    });
  }

  tasks.push(
    {
      id: 'ca-gst',
      headline: `Reconciling ${formatINR(kpis.netGstPayable, true)} Net GST & GSTR-2B ITC`,
      detail: `Output GST ${formatINR(kpis.gstCollected, true)} less ${formatINR(kpis.gstInputCredit, true)} Input Tax Credit.`,
      metricBadge: `${formatINR(kpis.netGstPayable, true)} GST`,
      status: kpis.netGstPayable > 0 ? 'active' : 'monitoring',
      promptForAgent:
        'Reconcile our Output GST vs Input Tax Credit (GSTR-2B) and flag any ITC reversal risks before filing GSTR-3B.',
    },
    {
      id: 'ca-itr',
      headline: `Verifying ${formatINR(estimatedTax, true)} annual ITR tax liability`,
      detail: `TDS credits tracked: ${formatINR(kpis.tdsReceivable, true)} receivable · ${formatINR(kpis.tdsDeducted, true)} payable.`,
      metricBadge: formatINR(estimatedTax, true),
      status: 'monitoring',
      promptForAgent:
        'Review our estimated annual income tax computation, TDS Form 26AS credits, and suggest legal deductions or regime optimizations.',
    }
  );

  if (taxDoc) {
    tasks.push({
      id: 'ca-26as',
      headline: `Cross-verifying ${taxDoc.fileName}`,
      detail: taxDoc.riskFlags[0] || taxDoc.summary.slice(0, 95),
      metricBadge: '26AS / AIS',
      status: taxDoc.riskFlags.length > 0 ? 'attention' : 'monitoring',
      promptForAgent: `Audit ${taxDoc.fileName} against our current books and list every discrepancy we must clear before filing.`,
    });
  }

  return tasks;
}

export function simulateWhatIfScenario(
  input: WhatIfScenarioInput,
  reserveFloor = 4500000
): WhatIfScenarioResult {
  const projectedCashAfterInvestment = Math.max(
    0,
    Math.round(input.currentCashBalance - Math.max(0, input.oneTimeInvestment))
  );
  const projectedMonthlyBurn = Math.max(
    1,
    Math.round(input.currentMonthlyBurn + input.monthlySpendDelta)
  );
  const projectedRunwayMonths =
    Math.round((projectedCashAfterInvestment / projectedMonthlyBurn) * 10) / 10;

  const baseEbitda = input.ytdRevenue - input.ytdExpenses;
  const projectedAnnualizedEbitda = Math.round(
    baseEbitda + (input.monthlyRevenueDelta - input.monthlySpendDelta) * 12
  );
  const effectiveRate = Math.max(0, Math.min(45, input.effectiveTaxRatePercent)) / 100;
  const projectedAnnualTax =
    projectedAnnualizedEbitda > 0 ? Math.round(projectedAnnualizedEbitda * effectiveRate) : 0;

  return {
    projectedCashAfterInvestment,
    projectedMonthlyBurn,
    projectedRunwayMonths,
    projectedAnnualizedEbitda,
    projectedAnnualTax,
    reserveFloorSafe: projectedCashAfterInvestment >= reserveFloor,
  };
}
