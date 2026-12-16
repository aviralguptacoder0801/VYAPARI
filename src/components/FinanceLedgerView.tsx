import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  BusinessProfile,
  LedgerTransaction,
  TransactionStatus,
  TransactionType,
} from '../types';
import {
  buildMonthlyTrend,
  computeLineTaxes,
  formatINR,
  validateTransactionInput,
  type FinancialKPIs,
} from '../utils/financeEngine';

interface Props {
  profile: BusinessProfile;
  transactions: LedgerTransaction[];
  kpis: FinancialKPIs;
  onAddTransaction: (tx: Omit<LedgerTransaction, 'id'>) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onUpdateProfile: (profile: BusinessProfile) => Promise<void>;
  isDark?: boolean;
}

const CATEGORIES = [
  'SaaS Revenue',
  'Enterprise Consulting',
  'Product Licensing',
  'Payroll & Benefits',
  'Cloud Infrastructure',
  'Legal & Professional',
  'Office & Facilities',
  'Marketing & Growth',
  'Travel & Operations',
];

export const FinanceLedgerView: React.FC<Props> = ({
  profile,
  transactions,
  kpis,
  onAddTransaction,
  onDeleteTransaction,
  onUpdateProfile,
  isDark = false,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [showModal, setShowModal] = useState(false);

  // Add Entry form state
  const [date, setDate] = useState('2026-12-10');
  const [description, setDescription] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [type, setType] = useState<TransactionType>('revenue');
  const [category, setCategory] = useState('SaaS Revenue');
  const [amountStr, setAmountStr] = useState('');
  const [gstRateStr, setGstRateStr] = useState('18');
  const [tdsRateStr, setTdsRateStr] = useState('10');
  const [status, setStatus] = useState<TransactionStatus>('cleared');
  const [notes, setNotes] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Cash reserve inline editor
  const [editingReserve, setEditingReserve] = useState(false);
  const [reserveDraft, setReserveDraft] = useState(String(profile.cashReserve));

  const trend = useMemo(() => buildMonthlyTrend(transactions), [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => (typeFilter === 'all' ? true : tx.type === typeFilter))
      .filter(
        (tx) =>
          !q ||
          tx.description.toLowerCase().includes(q) ||
          tx.counterparty.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, search, typeFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountStr);
    const gstRate = Number(gstRateStr);
    const tdsRate = Number(tdsRateStr);

    const validation = validateTransactionInput({
      date,
      description,
      counterparty,
      type,
      category,
      amount,
      gstRate,
      tdsRate,
      notes,
    });

    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setSaving(true);
    try {
      const { gstAmount, tdsAmount } = computeLineTaxes(amount, gstRate, tdsRate);
      await onAddTransaction({
        date: date.trim(),
        description: description.trim(),
        counterparty: counterparty.trim(),
        type,
        category: category.trim(),
        amount,
        gstRate,
        gstAmount,
        tdsRate,
        tdsAmount,
        status,
        notes: notes.trim(),
      });
      setDescription('');
      setCounterparty('');
      setAmountStr('');
      setNotes('');
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Type',
      'Description',
      'Counterparty',
      'Category',
      'Amount (INR)',
      'GST Rate (%)',
      'GST Amount (INR)',
      'TDS Rate (%)',
      'TDS Amount (INR)',
      'Status',
    ];
    const rows = filtered.map((t) => [
      t.date,
      t.type,
      `"${t.description.replace(/"/g, '""')}"`,
      `"${t.counterparty.replace(/"/g, '""')}"`,
      `"${t.category.replace(/"/g, '""')}"`,
      t.amount,
      t.gstRate,
      t.gstAmount,
      t.tdsRate,
      t.tdsAmount,
      t.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyapari-ledger-${profile.fiscalYear.replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top P&L and GST/TDS Summary Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Opening Cash Reserve</span>
            {!editingReserve ? (
              <button
                type="button"
                onClick={() => {
                  setReserveDraft(String(profile.cashReserve));
                  setEditingReserve(true);
                }}
                className="text-xs text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 font-medium"
              >
                Adjust
              </button>
            ) : null}
          </div>
          {editingReserve ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const val = Number(reserveDraft);
                if (Number.isFinite(val) && val >= 0) {
                  await onUpdateProfile({ ...profile, cashReserve: val });
                }
                setEditingReserve(false);
              }}
              className="mt-2 flex items-center gap-2"
            >
              <input
                type="number"
                aria-label="Opening cash reserve in INR"
                value={reserveDraft}
                onChange={(e) => setReserveDraft(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded"
              >
                Save
              </button>
            </form>
          ) : (
            <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
              {formatINR(profile.cashReserve)}
            </div>
          )}
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            Live Treasury Balance: {formatINR(kpis.cashBalance)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">GST Ledger Position</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
            {formatINR(kpis.netGstPayable)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            Output {formatINR(kpis.gstCollected, true)} − ITC {formatINR(kpis.gstInputCredit, true)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">TDS Credits &amp; Payables</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
            {formatINR(kpis.tdsReceivable)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            26AS Credit Receivable · Vendor TDS Payable {formatINR(kpis.tdsDeducted, true)}
          </div>
        </div>
      </div>

      {/* Monthly Cashflow Visualization */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Monthly Revenue vs. Operating Expense</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Accrual basis ledger summary ({profile.fiscalYear}) — figures in INR
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-900 dark:bg-sky-400 rounded-xs inline-block" />
              Revenue
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-teal-600 dark:bg-teal-400 rounded-xs inline-block" />
              Expense
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1E293B' : '#E2E8F0'} vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(0)}L`}
              />
              <Tooltip
                formatter={(value) => formatINR(Number(value))}
                contentStyle={{
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#CBD5E1',
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="revenue" name="Revenue" fill={isDark ? '#38BDF8' : '#0F172A'} radius={[3, 3, 0, 0]} maxBarSize={36} />
              <Bar dataKey="expenses" name="Expense" fill={isDark ? '#2DD4BF' : '#0D9488'} radius={[3, 3, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Financial Ledger Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="ledger-search" className="sr-only">
                Search ledger transactions
              </label>
              <input
                id="ledger-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description, counterparty..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
              {(['all', 'revenue', 'expense'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTypeFilter(tab)}
                  className={`px-3 py-1 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === tab
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All Entries' : tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setFormErrors({});
                setShowModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Entry
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Description &amp; Counterparty</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4 text-right">GST / TDS</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No ledger transactions match your current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{tx.description}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{tx.counterparty}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-medium whitespace-nowrap ${
                        tx.type === 'revenue'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {tx.type === 'revenue' ? '+' : '−'}
                      {formatINR(tx.amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      GST {formatINR(tx.gstAmount, true)} · TDS {formatINR(tx.tdsAmount, true)}
                    </td>
                    <td className="py-3 px-4 text-xs capitalize text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {tx.status}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteTransaction(tx.id)}
                        aria-label={`Delete entry '${tx.description}'`}
                        className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Ledger Entry Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-entry-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 id="add-entry-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Record Ledger Transaction
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tx-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Type
                  </label>
                  <select
                    id="tx-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as TransactionType)}
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
                  >
                    <option value="revenue" className="dark:bg-slate-900">Revenue (Inflow)</option>
                    <option value="expense" className="dark:bg-slate-900">Expense (Outflow)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tx-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Date
                  </label>
                  <input
                    id="tx-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num"
                  />
                  {formErrors.date && <p className="text-xs text-red-700 dark:text-red-400 mt-1">{formErrors.date}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="tx-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  id="tx-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Enterprise Advisory Retainer"
                  className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
                />
                {formErrors.description && (
                  <p className="text-xs text-red-700 dark:text-red-400 mt-1">{formErrors.description}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tx-party" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client / Vendor
                  </label>
                  <input
                    id="tx-party"
                    type="text"
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder="e.g., Meridian Labs Pvt. Ltd."
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
                  />
                  {formErrors.counterparty && (
                    <p className="text-xs text-red-700 dark:text-red-400 mt-1">{formErrors.counterparty}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="tx-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    id="tx-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c} className="dark:bg-slate-900">
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Amount (INR)
                  </label>
                  <input
                    id="tx-amount"
                    type="number"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="450000"
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num"
                  />
                  {formErrors.amount && <p className="text-xs text-red-700 dark:text-red-400 mt-1">{formErrors.amount}</p>}
                </div>
                <div>
                  <label htmlFor="tx-gst" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    GST (%)
                  </label>
                  <input
                    id="tx-gst"
                    type="number"
                    value={gstRateStr}
                    onChange={(e) => setGstRateStr(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num"
                  />
                  {formErrors.gstRate && <p className="text-xs text-red-700 dark:text-red-400 mt-1">{formErrors.gstRate}</p>}
                </div>
                <div>
                  <label htmlFor="tx-tds" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    TDS (%)
                  </label>
                  <input
                    id="tx-tds"
                    type="number"
                    value={tdsRateStr}
                    onChange={(e) => setTdsRateStr(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm font-mono-num"
                  />
                  {formErrors.tdsRate && <p className="text-xs text-red-700 dark:text-red-400 mt-1">{formErrors.tdsRate}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tx-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Reconciliation Status
                  </label>
                  <select
                    id="tx-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
                  >
                    <option value="cleared" className="dark:bg-slate-900">Cleared</option>
                    <option value="pending" className="dark:bg-slate-900">Pending</option>
                    <option value="reconciled" className="dark:bg-slate-900">Reconciled</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tx-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Audit Note (Optional)
                  </label>
                  <input
                    id="tx-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Invoice # or Challan ref"
                    className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
