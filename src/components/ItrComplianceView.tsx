import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Plus,
} from 'lucide-react';
import type {
  BusinessProfile,
  ComplianceAlert,
  EntityType,
  ItrFiling,
  ItrFormType,
} from '../types';
import {
  evaluateTaxAndCompliance,
  formatINR,
  type FinancialKPIs,
} from '../utils/financeEngine';

interface Props {
  profile: BusinessProfile;
  kpis: FinancialKPIs;
  filings: ItrFiling[];
  alerts: ComplianceAlert[];
  onCreateFiling: (filing: Omit<ItrFiling, 'id'>) => Promise<void>;
  onAdvanceFilingStatus: (filing: ItrFiling) => Promise<void>;
  onUpdateProfile: (profile: BusinessProfile) => Promise<void>;
}

export const ItrComplianceView: React.FC<Props> = ({
  profile,
  kpis,
  filings,
  alerts,
  onCreateFiling,
  onAdvanceFilingStatus,
  onUpdateProfile,
}) => {
  // Interactive ITR & Regime Simulator seeded from live ledger totals
  const [entityType, setEntityType] = useState<EntityType>(profile.entityType);
  const [grossTurnover, setGrossTurnover] = useState<number>(kpis.totalRevenue || 8290000);
  const [totalExpenses, setTotalExpenses] = useState<number>(kpis.totalExpenses || 2170000);
  const [deductions80C, setDeductions80C] = useState<number>(150000);
  const [deductions80D, setDeductions80D] = useState<number>(50000);
  const [otherDeductions, setOtherDeductions] = useState<number>(50000);

  // CA AI Compliance & ITR Draft Review
  const [caReviewLoading, setCaReviewLoading] = useState(false);
  const [caReviewReport, setCaReviewReport] = useState<string>('');
  const [caReviewError, setCaReviewError] = useState<string | null>(null);

  // Quick Create ITR Draft state
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);

  const taxResult = useMemo(
    () =>
      evaluateTaxAndCompliance({
        grossTurnover,
        totalExpenses,
        deductions80C,
        deductions80D,
        otherDeductions,
        entityType,
        gstRegistered: profile.gstRegistered,
      }),
    [grossTurnover, totalExpenses, deductions80C, deductions80D, otherDeductions, entityType, profile.gstRegistered]
  );

  const recommendedForm: ItrFormType =
    entityType === 'pvt_ltd' ? 'ITR-6' : grossTurnover <= 20000000 ? 'ITR-4' : 'ITR-3';

  const activeTax =
    taxResult.recommendedRegime === 'corporate'
      ? taxResult.corporateTax
      : taxResult.recommendedRegime === 'old'
      ? taxResult.oldRegimeTax
      : taxResult.newRegimeTax;

  const activeTaxableIncome =
    taxResult.recommendedRegime === 'old'
      ? taxResult.oldRegimeTaxableIncome
      : taxResult.newRegimeTaxableIncome;

  const handleSyncFromLedger = () => {
    setGrossTurnover(kpis.totalRevenue);
    setTotalExpenses(kpis.totalExpenses);
  };

  const handlePrepareItrDraft = async () => {
    setSavingDraft(true);
    setDraftNotice(null);
    try {
      await onCreateFiling({
        assessmentYear: 'AY 2027-28',
        itrForm: recommendedForm,
        regime: taxResult.recommendedRegime,
        grossTurnover,
        totalExpenses,
        deductions:
          taxResult.recommendedRegime === 'old'
            ? Math.min(deductions80C, 150000) + Math.min(deductions80D, 100000) + otherDeductions
            : 0,
        taxableIncome: activeTaxableIncome,
        estimatedTax: activeTax,
        dueDate: entityType === 'pvt_ltd' ? '2027-10-31' : '2027-07-31',
        status: 'draft',
        acknowledgementNo: '',
        caNotes: `Prepared via VYAPARI Tax Engine (${taxResult.recommendedRegime.toUpperCase()} regime, effective rate ${taxResult.effectiveRatePercent}%).`,
      });
      setDraftNotice(`Draft ${recommendedForm} for AY 2027-28 saved to filing tracker.`);
    } finally {
      setSavingDraft(false);
    }
  };

  const handleRunCaAudit = async () => {
    setCaReviewLoading(true);
    setCaReviewError(null);
    try {
      const res = await fetch('/api/itr/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: { ...profile, entityType },
          taxSummary: taxResult,
          ledgerSummary: kpis,
          alerts,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'CA compliance review failed.');
      setCaReviewReport(data.draftReport || '');
    } catch (err) {
      setCaReviewError(err instanceof Error ? err.message : 'Unable to generate CA review.');
    } finally {
      setCaReviewLoading(false);
    }
  };

  const handleDownloadComputation = () => {
    const payload = {
      company: profile.companyName,
      entityType,
      fiscalYear: profile.fiscalYear,
      recommendedForm,
      taxComparison: taxResult,
      gstAndTdsPosition: {
        gstCollected: kpis.gstCollected,
        gstInputCredit: kpis.gstInputCredit,
        netGstPayable: kpis.netGstPayable,
        tdsReceivable: kpis.tdsReceivable,
        tdsDeducted: kpis.tdsDeducted,
      },
      generatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${recommendedForm}-computation-draft.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Proactive Regulatory Deadline Alerts */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Proactive Regulatory Deadline Alerts
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Statutory calendar monitored against your live GST, TDS, and Advance Tax obligations
            </p>
          </div>
          <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {alerts.filter((a) => a.severity === 'critical').length} Critical ·{' '}
            {alerts.filter((a) => a.severity === 'warning').length} Upcoming
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className={`border rounded-lg p-4 ${
                alert.severity === 'critical'
                  ? 'border-red-200 dark:border-red-800/60 bg-red-50/40 dark:bg-red-950/30'
                  : alert.severity === 'warning'
                  ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className={`font-semibold ${
                    alert.severity === 'critical'
                      ? 'text-red-700 dark:text-red-400'
                      : alert.severity === 'warning'
                      ? 'text-amber-800 dark:text-amber-300'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {alert.severity === 'critical'
                    ? 'Action Urgent'
                    : alert.severity === 'warning'
                    ? 'Due Soon'
                    : 'Scheduled'}
                </span>
                <span className="font-mono-num text-slate-600 dark:text-slate-300">
                  {alert.dueDate} ({alert.daysRemaining}d)
                </span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1.5">{alert.title}</h3>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {alert.regulation} · {alert.relatedForm}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">{alert.recommendation}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Interactive ITR Draft & Regime Optimization Engine */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                ITR Computation &amp; Regime Optimizer (AY 2026-27 / FY 2025-26)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live Income Tax Act slab engine comparing New Regime, Old Regime, and Section 115BAA
              </p>
            </div>
            <button
              type="button"
              onClick={handleSyncFromLedger}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 whitespace-nowrap"
            >
              Sync from Live Ledger
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="itr-entity" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Business Structure
              </label>
              <select
                id="itr-entity"
                value={entityType}
                onChange={(e) => {
                  const next = e.target.value as EntityType;
                  setEntityType(next);
                  void onUpdateProfile({ ...profile, entityType: next });
                }}
                className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
              >
                <option value="pvt_ltd" className="dark:bg-slate-900">Private Limited (ITR-6 · Sec 115BAA)</option>
                <option value="proprietorship" className="dark:bg-slate-900">Sole Proprietorship (ITR-3 / ITR-4)</option>
                <option value="llp" className="dark:bg-slate-900">LLP (Flat 30% + Cess)</option>
                <option value="partnership" className="dark:bg-slate-900">Partnership Firm (Flat 30% + Cess)</option>
              </select>
            </div>

            <div>
              <label htmlFor="itr-turnover" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gross Turnover / Receipts (INR)
              </label>
              <input
                id="itr-turnover"
                type="number"
                value={grossTurnover}
                onChange={(e) => setGrossTurnover(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="itr-expenses" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Allowable Business Expenses (INR)
              </label>
              <input
                id="itr-expenses"
                type="number"
                value={totalExpenses}
                onChange={(e) => setTotalExpenses(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="itr-80c" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Section 80C Deductions (Cap ₹1.5L)
              </label>
              <input
                id="itr-80c"
                type="number"
                value={deductions80C}
                disabled={entityType !== 'proprietorship'}
                onChange={(e) => setDeductions80C(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num disabled:bg-slate-50 dark:disabled:bg-slate-800/40 disabled:text-slate-400 dark:disabled:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="itr-80d" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Section 80D Health Insurance (Cap ₹1L)
              </label>
              <input
                id="itr-80d"
                type="number"
                value={deductions80D}
                disabled={entityType !== 'proprietorship'}
                onChange={(e) => setDeductions80D(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num disabled:bg-slate-50 dark:disabled:bg-slate-800/40 disabled:text-slate-400 dark:disabled:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="itr-other" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Other Chapter VI-A Deductions (INR)
              </label>
              <input
                id="itr-other"
                type="number"
                value={otherDeductions}
                disabled={entityType !== 'proprietorship'}
                onChange={(e) => setOtherDeductions(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num disabled:bg-slate-50 dark:disabled:bg-slate-800/40 disabled:text-slate-400 dark:disabled:text-slate-500"
              />
            </div>
          </div>

          {/* Comparison Readout */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Net Taxable Profit</div>
              <div className="text-lg font-semibold text-slate-900 dark:text-slate-100 font-mono-num mt-1">
                {formatINR(activeTaxableIncome)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Recommended Form: {recommendedForm}</div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {entityType === 'proprietorship' ? 'New vs Old Regime Tax' : 'Corporate / Entity Tax'}
              </div>
              <div className="text-lg font-semibold text-slate-900 dark:text-slate-100 font-mono-num mt-1">
                {formatINR(activeTax)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                {entityType === 'proprietorship'
                  ? `New ${formatINR(taxResult.newRegimeTax, true)} · Old ${formatINR(taxResult.oldRegimeTax, true)}`
                  : `Effective Rate ${taxResult.effectiveRatePercent}%`}
              </div>
            </div>

            <div className="bg-emerald-50/60 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded-md p-3.5">
              <div className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">Optimal Tax Strategy</div>
              <div className="text-lg font-semibold text-emerald-900 dark:text-emerald-200 font-mono-num mt-1 uppercase">
                {taxResult.recommendedRegime} Regime
              </div>
              <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-mono-num mt-0.5">
                Est. Savings {formatINR(taxResult.taxSavings)}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void handlePrepareItrDraft()}
              disabled={savingDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {savingDraft ? 'Preparing...' : `Prepare ${recommendedForm} Draft`}
            </button>

            <button
              type="button"
              onClick={() => void handleRunCaAudit()}
              disabled={caReviewLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              {caReviewLoading ? 'Running CA Review...' : 'Run AI CA Review'}
            </button>

            <button
              type="button"
              onClick={handleDownloadComputation}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>

          {draftNotice && (
            <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded-md px-3.5 py-2">
              {draftNotice}
            </div>
          )}
        </section>

        {/* Right: Statutory Compliance Rule Checks + Advance Tax Schedule */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Automated Regulatory Audit Checks
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {taxResult.complianceChecks.map((chk) => (
                <div key={chk.rule} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5">
                  {chk.status === 'compliant' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{chk.rule}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">{chk.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Advance Tax Installment Schedule (Sec 211)
            </h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 text-left font-medium">Installment</th>
                  <th className="py-2 text-left font-medium">Due</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {taxResult.advanceTaxSchedule.map((row) => (
                  <tr key={row.installment}>
                    <td className="py-2 text-slate-800 dark:text-slate-200">{row.installment}</td>
                    <td className="py-2 font-mono-num text-slate-500 dark:text-slate-400">{row.dueDate}</td>
                    <td className="py-2 text-right font-mono-num font-medium text-slate-900 dark:text-slate-100">
                      {formatINR(row.amountDue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </aside>
      </div>

      {/* AI CA Compliance Memorandum Output */}
      {(caReviewReport || caReviewError) && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center gap-2 mb-3">
            <FileSpreadsheet className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Chartered Accountant Statutory Review &amp; ITR Filing Memorandum
            </h3>
          </div>
          {caReviewError ? (
            <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded p-3">
              {caReviewError}
            </div>
          ) : (
            <div className="executive-prose text-sm">
              <ReactMarkdown>{caReviewReport}</ReactMarkdown>
            </div>
          )}
        </section>
      )}

      {/* Section 3: ITR & Statutory Filing Tracker */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">ITR &amp; Return Filing Register</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Filed returns are locked for audit-trail immutability once e-verified
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-3.5">Form &amp; Period</th>
                <th className="py-2.5 px-3">Regime</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Taxable Income</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Est. Tax</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Due Date</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filings.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                  <td className="py-3 px-3.5 max-w-[260px]">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {f.itrForm} · {f.assessmentYear}
                    </div>
                    {f.caNotes && <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{f.caNotes}</div>}
                  </td>
                  <td className="py-3 px-3 text-xs uppercase text-slate-600 dark:text-slate-300 whitespace-nowrap">{f.regime}</td>
                  <td className="py-3 px-3 text-right font-mono-num text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {formatINR(f.taxableIncome)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatINR(f.estimatedTax)}
                  </td>
                  <td className="py-3 px-3 font-mono-num text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">{f.dueDate}</td>
                  <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                    <span
                      className={
                        f.status === 'filed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : f.status === 'ready'
                          ? 'text-teal-700 dark:text-teal-400'
                          : f.status === 'in_review'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }
                    >
                      {f.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    {f.status === 'filed' ? (
                      <span className="text-xs text-slate-400 dark:text-slate-500">Locked</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onAdvanceFilingStatus(f)}
                        className="text-xs font-medium text-slate-900 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 underline underline-offset-2"
                      >
                        {f.status === 'draft'
                          ? 'CA Review'
                          : f.status === 'in_review'
                          ? 'Mark Ready'
                          : 'Mark Filed'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
