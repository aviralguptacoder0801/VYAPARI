import type {
  BusinessProfile,
  ComplianceAlert,
  EntityType,
  LedgerTransaction,
  TaxComparisonResult,
  TaxRegime,
  TransactionType,
} from '../types';

export interface FinancialKPIs {
  totalRevenue: number;
  totalExpenses: number;
  ebitda: number;
  ebitdaMarginPercent: number;
  monthlyBurnRate: number;
  runwayMonths: number;
  gstCollected: number;
  gstInputCredit: number;
  netGstPayable: number;
  tdsDeducted: number;
  tdsReceivable: number;
  cashBalance: number;
}

export interface MonthlyTrendPoint {
  month: string;
  revenue: number;
  expenses: number;
  netProfit: number;
}

export interface TransactionValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

/**
 * Formats an amount in Indian Rupee (INR) notation with clean lakhs/crores grouping.
 */
export function formatINR(amount: number, compact = false): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (compact) {
    if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
    if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

/**
 * Computes GST and TDS amounts cleanly for a transaction.
 */
export function computeLineTaxes(amount: number, gstRate: number, tdsRate: number): {
  gstAmount: number;
  tdsAmount: number;
} {
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const safeGst = Number.isFinite(gstRate) && gstRate >= 0 ? Math.min(gstRate, 28) : 0;
  const safeTds = Number.isFinite(tdsRate) && tdsRate >= 0 ? Math.min(tdsRate, 30) : 0;
  return {
    gstAmount: Math.round((safeAmount * safeGst) / 100),
    tdsAmount: Math.round((safeAmount * safeTds) / 100),
  };
}

/**
 * Validates a new or edited ledger transaction against firebase-blueprint.json constraints.
 */
export function validateTransactionInput(input: {
  date: string;
  description: string;
  counterparty: string;
  type: TransactionType;
  category: string;
  amount: number;
  gstRate: number;
  tdsRate: number;
  notes?: string;
}): TransactionValidationResult {
  const errors: Record<string, string> = {};
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.date.trim())) {
    errors.date = 'Enter a valid date in YYYY-MM-DD format.';
  }
  if (!input.description.trim() || input.description.trim().length > 200) {
    errors.description = 'Description is required (1–200 characters).';
  }
  if (!input.counterparty.trim() || input.counterparty.trim().length > 120) {
    errors.counterparty = 'Client or vendor name is required (1–120 characters).';
  }
  if (!input.category.trim() || input.category.trim().length > 60) {
    errors.category = 'Category is required.';
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 1e11) {
    errors.amount = 'Enter a positive amount.';
  }
  if (!Number.isFinite(input.gstRate) || input.gstRate < 0 || input.gstRate > 28) {
    errors.gstRate = 'GST rate must be between 0% and 28%.';
  }
  if (!Number.isFinite(input.tdsRate) || input.tdsRate < 0 || input.tdsRate > 30) {
    errors.tdsRate = 'TDS rate must be between 0% and 30%.';
  }
  if (input.notes && input.notes.length > 500) {
    errors.notes = 'Notes cannot exceed 500 characters.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Computes core CFO/CA metrics from transactions and current cash reserve.
 */
export function calculateFinancialKPIs(
  transactions: LedgerTransaction[],
  cashReserve: number
): FinancialKPIs {
  let totalRevenue = 0;
  let totalExpenses = 0;
  let gstCollected = 0;
  let gstInputCredit = 0;
  let tdsDeducted = 0;
  let tdsReceivable = 0;

  const uniqueMonths = new Set<string>();

  for (const tx of transactions) {
    const monthKey = tx.date.slice(0, 7);
    if (monthKey.length === 7) uniqueMonths.add(monthKey);

    if (tx.type === 'revenue') {
      totalRevenue += tx.amount;
      gstCollected += tx.gstAmount;
      tdsReceivable += tx.tdsAmount;
    } else {
      totalExpenses += tx.amount;
      gstInputCredit += tx.gstAmount;
      tdsDeducted += tx.tdsAmount;
    }
  }

  const ebitda = totalRevenue - totalExpenses;
  const ebitdaMarginPercent =
    totalRevenue > 0 ? Number(((ebitda / totalRevenue) * 100).toFixed(1)) : 0;

  const activeMonths = Math.max(uniqueMonths.size, 1);
  const monthlyBurnRate = Math.round(totalExpenses / activeMonths);
  const netMonthlyCashflow = (totalRevenue - totalExpenses) / activeMonths;

  const cashBalance = Math.max(0, cashReserve + ebitda);
  // If business is cash-flow positive, show strong runway based on operating reserve coverage
  const runwayMonths =
    monthlyBurnRate <= 0
      ? 36
      : netMonthlyCashflow < 0
      ? Number((cashBalance / Math.abs(netMonthlyCashflow)).toFixed(1))
      : Number((cashBalance / monthlyBurnRate).toFixed(1));

  const netGstPayable = Math.max(0, gstCollected - gstInputCredit);

  return {
    totalRevenue,
    totalExpenses,
    ebitda,
    ebitdaMarginPercent,
    monthlyBurnRate,
    runwayMonths,
    gstCollected,
    gstInputCredit,
    netGstPayable,
    tdsDeducted,
    tdsReceivable,
    cashBalance,
  };
}

/**
 * Aggregates ledger transactions into sorted monthly cashflow series.
 */
export function buildMonthlyTrend(transactions: LedgerTransaction[]): MonthlyTrendPoint[] {
  const buckets = new Map<string, { revenue: number; expenses: number }>();

  for (const tx of transactions) {
    const key = tx.date.slice(0, 7);
    if (!key) continue;
    const entry = buckets.get(key) ?? { revenue: 0, expenses: 0 };
    if (tx.type === 'revenue') entry.revenue += tx.amount;
    else entry.expenses += tx.amount;
    buckets.set(key, entry);
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, vals]) => {
      const [year, mStr] = ym.split('-');
      const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
      return {
        month: `${monthNames[mIdx]} ${year.slice(2)}`,
        revenue: vals.revenue,
        expenses: vals.expenses,
        netProfit: vals.revenue - vals.expenses,
      };
    });
}

/**
 * Indian Income Tax Slab Engine — FY 2025-26 / AY 2026-27 (Finance Act 2025)
 * New Tax Regime slabs:
 *   0 - 4L: 0%
 *   4L - 8L: 5%
 *   8L - 12L: 10%
 *   12L - 16L: 15%
 *   16L - 20L: 20%
 *   20L - 24L: 25%
 *   > 24L: 30%
 *   Section 87A rebate up to ₹60,000 for taxable income <= ₹12,00,000
 *   + 4% Health & Education Cess
 */
export function calculateNewRegimeTaxFY26(taxableIncome: number): number {
  const income = Math.max(0, taxableIncome);
  let tax = 0;

  const slabs: [number, number, number][] = [
    [400000, 800000, 0.05],
    [800000, 1200000, 0.1],
    [1200000, 1600000, 0.15],
    [1600000, 2000000, 0.2],
    [2000000, 2400000, 0.25],
    [2400000, Infinity, 0.3],
  ];

  for (const [low, high, rate] of slabs) {
    if (income > low) {
      tax += (Math.min(income, high) - low) * rate;
    }
  }

  // Section 87A Rebate under FY 2025-26 New Regime (income <= 12L -> zero tax)
  if (income <= 1200000) {
    tax = 0;
  } else {
    // Marginal relief just above 12L
    const excessOver12L = income - 1200000;
    if (tax > excessOver12L) {
      tax = excessOver12L;
    }
  }

  // Surcharge for high incomes
  let surchargeRate = 0;
  if (income > 20000000) surchargeRate = 0.25;
  else if (income > 10000000) surchargeRate = 0.15;
  else if (income > 5000000) surchargeRate = 0.1;

  const taxWithSurcharge = tax * (1 + surchargeRate);
  return Math.round(taxWithSurcharge * 1.04); // 4% Health & Education Cess
}

/**
 * Indian Income Tax — Old Regime Slabs (Individual / Proprietorship)
 *   0 - 2.5L: 0%
 *   2.5L - 5L: 5%
 *   5L - 10L: 20%
 *   > 10L: 30%
 *   Section 87A rebate for income <= 5L
 *   + 4% Health & Education Cess
 */
export function calculateOldRegimeTax(taxableIncome: number): number {
  const income = Math.max(0, taxableIncome);
  let tax = 0;

  if (income > 250000) tax += (Math.min(income, 500000) - 250000) * 0.05;
  if (income > 500000) tax += (Math.min(income, 1000000) - 500000) * 0.2;
  if (income > 1000000) tax += (income - 1000000) * 0.3;

  if (income <= 500000) {
    tax = 0;
  }

  let surchargeRate = 0;
  if (income > 20000000) surchargeRate = 0.25;
  else if (income > 10000000) surchargeRate = 0.15;
  else if (income > 5000000) surchargeRate = 0.1;

  const taxWithSurcharge = tax * (1 + surchargeRate);
  return Math.round(taxWithSurcharge * 1.04);
}

/**
 * Domestic Corporate Tax u/s 115BAA (ITR-6): 22% base + 10% mandatory surcharge + 4% cess = 25.168%
 * Partnership / LLP flat 30% + 4% cess (12% surcharge if income > 1 Cr)
 */
export function calculateCorporateOrLlpTax(taxableIncome: number, entityType: EntityType): number {
  const income = Math.max(0, taxableIncome);
  if (entityType === 'pvt_ltd') {
    const base = income * 0.22;
    const surcharge = base * 0.1;
    return Math.round((base + surcharge) * 1.04);
  }
  // LLP or Partnership
  const base = income * 0.3;
  const surcharge = income > 10000000 ? base * 0.12 : 0;
  return Math.round((base + surcharge) * 1.04);
}

/**
 * Runs a full CA Tax & Compliance comparison and statutory check suite.
 */
export function evaluateTaxAndCompliance(params: {
  grossTurnover: number;
  totalExpenses: number;
  deductions80C: number;
  deductions80D: number;
  otherDeductions: number;
  entityType: EntityType;
  gstRegistered: boolean;
}): TaxComparisonResult {
  const grossTurnover = Math.max(0, params.grossTurnover);
  const totalExpenses = Math.max(0, params.totalExpenses);
  const netBusinessProfit = Math.max(0, grossTurnover - totalExpenses);

  // Statutory caps for Old Regime deductions
  const capped80C = Math.min(Math.max(0, params.deductions80C), 150000);
  const capped80D = Math.min(Math.max(0, params.deductions80D), 100000);
  const otherDed = Math.max(0, params.otherDeductions);
  const totalOldDeductions = capped80C + capped80D + otherDed;

  const oldRegimeTaxableIncome = Math.max(0, netBusinessProfit - totalOldDeductions);
  const newRegimeTaxableIncome = netBusinessProfit;

  const oldRegimeTax = calculateOldRegimeTax(oldRegimeTaxableIncome);
  const newRegimeTax = calculateNewRegimeTaxFY26(newRegimeTaxableIncome);
  const corporateTax = calculateCorporateOrLlpTax(netBusinessProfit, params.entityType);

  let recommendedRegime: TaxRegime = 'new';
  let activeTax = newRegimeTax;
  let taxSavings = 0;

  if (params.entityType === 'pvt_ltd' || params.entityType === 'llp' || params.entityType === 'partnership') {
    recommendedRegime = 'corporate';
    activeTax = corporateTax;
    taxSavings = Math.max(0, Math.round(netBusinessProfit * 0.312) - corporateTax);
  } else {
    if (oldRegimeTax < newRegimeTax) {
      recommendedRegime = 'old';
      activeTax = oldRegimeTax;
      taxSavings = newRegimeTax - oldRegimeTax;
    } else {
      recommendedRegime = 'new';
      activeTax = newRegimeTax;
      taxSavings = oldRegimeTax - newRegimeTax;
    }
  }

  const effectiveRatePercent =
    netBusinessProfit > 0 ? Number(((activeTax / netBusinessProfit) * 100).toFixed(1)) : 0;

  const advanceTaxSchedule = [
    { installment: 'Q1 Advance Tax (15%)', dueDate: '15 Jun', cumulativePercent: 15, amountDue: Math.round(activeTax * 0.15) },
    { installment: 'Q2 Advance Tax (45%)', dueDate: '15 Sep', cumulativePercent: 45, amountDue: Math.round(activeTax * 0.30) },
    { installment: 'Q3 Advance Tax (75%)', dueDate: '15 Dec', cumulativePercent: 75, amountDue: Math.round(activeTax * 0.30) },
    { installment: 'Q4 Advance Tax (100%)', dueDate: '15 Mar', cumulativePercent: 100, amountDue: Math.round(activeTax * 0.25) },
  ];

  const complianceChecks: TaxComparisonResult['complianceChecks'] = [];

  // 1. Tax Audit u/s 44AB check
  if (grossTurnover > 10000000) {
    complianceChecks.push({
      rule: 'Section 44AB Tax Audit',
      status: grossTurnover > 100000000 ? 'required' : 'attention',
      detail:
        grossTurnover > 100000000
          ? 'Turnover exceeds ₹10 Cr digital threshold — statutory CA Tax Audit (Form 3CD) is mandatory.'
          : 'Turnover exceeds ₹1 Cr — Tax Audit applies unless ≥95% receipts and payments are digital (limit ₹10 Cr).',
    });
  } else {
    complianceChecks.push({
      rule: 'Section 44AB Tax Audit',
      status: 'compliant',
      detail: 'Turnover is within the ₹1 Cr standard threshold; eligible for Section 44AD/44ADA presumptive review.',
    });
  }

  // 2. GST Registration & Reconciliation check
  if (grossTurnover > 2000000 && !params.gstRegistered) {
    complianceChecks.push({
      rule: 'GST Threshold (Section 22)',
      status: 'required',
      detail: 'Annual turnover exceeds ₹20 Lakh service threshold — GST registration and monthly GSTR-1/3B filing required.',
    });
  } else {
    complianceChecks.push({
      rule: 'GST Compliance & ITC Match',
      status: 'compliant',
      detail: params.gstRegistered
        ? 'GST registered — reconcile purchase invoices with GSTR-2B before claiming monthly Input Tax Credit.'
        : 'Below mandatory ₹20 Lakh GST registration threshold.',
    });
  }

  // 3. Advance Tax u/s 208
  if (activeTax >= 10000) {
    complianceChecks.push({
      rule: 'Advance Tax Obligation (Sec 208)',
      status: 'attention',
      detail: `Estimated annual tax (${formatINR(activeTax)}) exceeds ₹10,000. Pay quarterly installments to avoid Sec 234B/234C interest.`,
    });
  } else {
    complianceChecks.push({
      rule: 'Advance Tax Obligation (Sec 208)',
      status: 'compliant',
      detail: 'Estimated tax liability is below ₹10,000; no quarterly advance tax penalty applies.',
    });
  }

  // 4. Entity ITR Form Verification
  complianceChecks.push({
    rule: 'Applicable Return Form',
    status: 'compliant',
    detail:
      params.entityType === 'pvt_ltd'
        ? 'Private Limited company files ITR-6 with Section 115BAA 22% corporate option (Form 10-IC).'
        : params.entityType === 'proprietorship'
        ? 'Proprietorship business files ITR-3 (regular books) or ITR-4 (presumptive u/s 44AD/44ADA).'
        : 'LLP / Partnership firm files ITR-5 (or ITR-3 for partner remuneration reconciliation).',
  });

  return {
    grossTurnover,
    totalExpenses,
    netBusinessProfit,
    oldRegimeTaxableIncome,
    oldRegimeTax,
    newRegimeTaxableIncome,
    newRegimeTax,
    corporateTax,
    recommendedRegime,
    taxSavings,
    effectiveRatePercent,
    advanceTaxSchedule,
    complianceChecks,
  };
}

/**
 * Generates proactive regulatory deadline alerts relative to a reference date.
 */
export function buildRegulatoryAlerts(
  profile: BusinessProfile,
  kpis: FinancialKPIs,
  referenceDateIso: string
): ComplianceAlert[] {
  const refTime = new Date(referenceDateIso).getTime();
  const msPerDay = 86400000;

  const rawDeadlines: Omit<ComplianceAlert, 'daysRemaining' | 'severity'>[] = [
    {
      id: 'adv-tax-q3',
      title: 'Q3 Advance Tax Installment (75% Cumulative)',
      regulation: 'Income Tax Act — Section 211 / 234C',
      dueDate: '2026-12-15',
      recommendation: `Verify cumulative advance tax deposit for ${profile.companyName} before Dec 15 to avoid 1% monthly Sec 234C deferment interest.`,
      relatedForm: 'Challan ITNS 280',
    },
    {
      id: 'gstr-3b-nov',
      title: 'Monthly GSTR-3B Return & ITC Offset',
      regulation: 'CGST Act — Section 39',
      dueDate: '2026-12-20',
      recommendation: `Reconcile ${formatINR(kpis.gstInputCredit)} input tax credit against GSTR-2B and settle net GST payable of ${formatINR(kpis.netGstPayable)}.`,
      relatedForm: 'GSTR-3B',
    },
    {
      id: 'tds-deposit-dec',
      title: 'Monthly TDS Challan Deposit (Sec 194C / 194J)',
      regulation: 'Income Tax Act — Section 200',
      dueDate: '2027-01-07',
      recommendation: `Remit deducted vendor TDS (${formatINR(kpis.tdsDeducted)} tracked in ledger) via Challan 281 to avoid 1.5%/month interest.`,
      relatedForm: 'Challan 281',
    },
    {
      id: 'tds-q3-return',
      title: 'Q3 Quarterly TDS Statement Filing',
      regulation: 'Income Tax Rules — Rule 31A',
      dueDate: '2027-01-31',
      recommendation: 'File Form 26Q for non-salary vendor deductions and issue Form 16A certificates.',
      relatedForm: 'TDS-26Q',
    },
    {
      id: 'adv-tax-q4',
      title: 'Q4 Final Advance Tax Installment (100%)',
      regulation: 'Income Tax Act — Section 211',
      dueDate: '2027-03-15',
      recommendation: 'True-up full year FY profit projections and deposit balance tax liability to prevent Sec 234B interest.',
      relatedForm: 'Challan ITNS 280',
    },
  ];

  return rawDeadlines
    .map((item) => {
      const dueTime = new Date(item.dueDate).getTime();
      const daysRemaining = Math.ceil((dueTime - refTime) / msPerDay);
      const severity: ComplianceAlert['severity'] =
        daysRemaining <= 7 ? 'critical' : daysRemaining <= 25 ? 'warning' : 'info';
      return {
        ...item,
        daysRemaining,
        severity,
      };
    })
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}
