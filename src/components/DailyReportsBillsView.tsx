import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Building2,
  CheckCircle2,
  CloudUpload,
  Download,
  FileCheck2,
  FilePlus2,
  FolderOpen,
  HardDrive,
  Loader2,
  Mail,
  Phone,
  Receipt,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import type {
  AccountIdentityProfile,
  AssistantTodo,
  BillSubmissionType,
  DailyReportItem,
  KhataEntry,
  LedgerTransaction,
  SubmittedBill,
} from '../types';
import { formatINR } from '../utils/financeEngine';
import type { KhataBookSummary } from '../utils/assistantEngine';
import {
  aggregateDailyActivity,
  normalizeBillType,
  validateAccountIdentity,
  validateBillInput,
} from '../utils/dailyReportsEngine';
import type { AppLanguage } from '../utils/i18n';
import {
  createDriveFolder,
  listDriveFiles,
  uploadFileToDrive,
} from '../services/googleDrive';

interface Props {
  language: AppLanguage;
  accountIdentity: AccountIdentityProfile;
  onSaveAccountIdentity: (next: AccountIdentityProfile) => Promise<void>;
  bills: SubmittedBill[];
  onAddBill: (bill: Omit<SubmittedBill, 'id'>) => Promise<SubmittedBill>;
  onDeleteBill: (billId: number) => Promise<void>;
  reports: DailyReportItem[];
  onCreateReport: (report: Omit<DailyReportItem, 'id'>) => Promise<DailyReportItem>;
  onLinkReportDrive: (reportId: number, driveFileId: string) => Promise<void>;
  transactions: LedgerTransaction[];
  khataEntries: KhataEntry[];
  khataSummary: KhataBookSummary;
  pendingTodos: AssistantTodo[];
  businessContext: string;
  workspaceToken: string | null;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  isLoggingIn: boolean;
}

type ReportsTab = 'folder' | 'bills' | 'account';

const DRIVE_DAILY_FOLDER_NAME = 'VYAPARI — Daily Reports';

export const DailyReportsBillsView: React.FC<Props> = ({
  language,
  accountIdentity,
  onSaveAccountIdentity,
  bills,
  onAddBill,
  onDeleteBill,
  reports,
  onCreateReport,
  onLinkReportDrive,
  transactions,
  khataEntries,
  khataSummary,
  pendingTodos,
  businessContext,
  workspaceToken,
  userEmail,
  onSignIn,
  isLoggingIn,
}) => {
  const [activeTab, setActiveTab] = useState<ReportsTab>('folder');
  const [selectedDate, setSelectedDate] = useState('2026-12-10');
  const [selectedReportId, setSelectedReportId] = useState<number | null>(
    reports[0]?.id ?? null
  );

  // Report generation state
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportBanner, setReportBanner] = useState<string | null>(null);

  // Google Drive confirmation modal state (explicit user confirmation required before Drive writes)
  const [driveConfirmReport, setDriveConfirmReport] = useState<DailyReportItem | null>(null);
  const [uploadingToDrive, setUploadingToDrive] = useState(false);

  // Bill / Receipt / Invoice submission state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [billDate, setBillDate] = useState('2026-12-10');
  const [vendorName, setVendorName] = useState('');
  const [billType, setBillType] = useState<BillSubmissionType>('bill');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [category, setCategory] = useState('Office Supplies & Operations');
  const [amount, setAmount] = useState('');
  const [gstAmount, setGstAmount] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid');
  const [notes, setNotes] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parsingBill, setParsingBill] = useState(false);
  const [savingBill, setSavingBill] = useState(false);
  const [billError, setBillError] = useState<string | null>(null);
  const [billSuccess, setBillSuccess] = useState<string | null>(null);

  // Account identity by Email / Phone state
  const [acctEmail, setAcctEmail] = useState(accountIdentity.accountEmail || userEmail || '');
  const [acctPhone, setAcctPhone] = useState(accountIdentity.phoneNumber || '');
  const [acctFirm, setAcctFirm] = useState(accountIdentity.firmName || '');
  const [acctDomain, setAcctDomain] = useState(accountIdentity.businessDomain || '');
  const [acctField, setAcctField] = useState(accountIdentity.businessField || '');
  const [acctProducts, setAcctProducts] = useState(accountIdentity.primaryProducts || '');
  const [acctPricing, setAcctPricing] = useState(accountIdentity.currentPricingNotes || '');
  const [savingAcct, setSavingAcct] = useState(false);
  const [acctError, setAcctError] = useState<string | null>(null);
  const [acctSuccess, setAcctSuccess] = useState<string | null>(null);

  // Keep account form fields synced whenever user logs in or edits firm details from modal/dashboard
  useEffect(() => {
    setAcctEmail(accountIdentity.accountEmail || userEmail || '');
    setAcctPhone(accountIdentity.phoneNumber || '');
    setAcctFirm(accountIdentity.firmName || '');
    setAcctDomain(accountIdentity.businessDomain || '');
    setAcctField(accountIdentity.businessField || '');
    setAcctProducts(accountIdentity.primaryProducts || '');
    setAcctPricing(accountIdentity.currentPricingNotes || '');
  }, [accountIdentity, userEmail]);

  const dailyMetrics = useMemo(
    () =>
      aggregateDailyActivity({
        reportDate: selectedDate,
        bills,
        transactions,
        khataEntries,
      }),
    [selectedDate, bills, transactions, khataEntries]
  );

  const activeReport = useMemo(() => {
    if (selectedReportId != null) {
      const found = reports.find((r) => r.id === selectedReportId);
      if (found) return found;
    }
    return reports[0] ?? null;
  }, [reports, selectedReportId]);

  const handleGenerateDailyReport = async () => {
    if (generatingReport) return;
    setGeneratingReport(true);
    setReportError(null);
    setReportBanner(null);

    try {
      const res = await fetch('/api/reports/daily', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportDate: selectedDate,
          firmName: accountIdentity.firmName || 'Business Firm',
          language,
          dailyMetrics,
          bills: dailyMetrics.billsForDate,
          khataSummary: {
            totalReceivable: khataSummary.totalReceivable,
            totalPayable: khataSummary.totalPayable,
            cashAndBankBalance: khataSummary.cashAndBankBalance,
          },
          pendingTodos: pendingTodos.slice(0, 8),
          businessContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not auto-generate daily report.');
      }

      const saved = await onCreateReport({
        reportDate: selectedDate,
        folderName: 'Daily Reports',
        title: data.title || `Daily Close Report — ${selectedDate}`,
        totalInflow: dailyMetrics.totalInflow,
        totalOutflow: dailyMetrics.totalOutflow,
        billsCount: dailyMetrics.billsForDate.length,
        summaryMarkdown: data.summaryMarkdown || 'Daily report generated.',
      });
      setSelectedReportId(saved.id);
      setReportBanner(
        `Saved "${saved.title}" inside your unified Daily Reports folder.`
      );
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Failed to generate daily report.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleDownloadMarkdown = (report: DailyReportItem) => {
    const blob = new Blob([report.summaryMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Daily_Report_${report.reportDate}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirmDriveUpload = async () => {
    if (!driveConfirmReport || !workspaceToken) return;
    setUploadingToDrive(true);
    setReportError(null);

    try {
      // 1. Locate or create the dedicated Google Drive folder
      const existingFolders = await listDriveFiles(workspaceToken, {
        search: DRIVE_DAILY_FOLDER_NAME,
        filter: 'folders',
        pageSize: 5,
      });
      let folder = existingFolders.find((f) => f.name === DRIVE_DAILY_FOLDER_NAME);
      if (!folder) {
        folder = await createDriveFolder(workspaceToken, DRIVE_DAILY_FOLDER_NAME);
      }

      // 2. Upload the daily report Markdown file inside that folder
      const fileName = `Daily_Report_${driveConfirmReport.reportDate}_${(
        accountIdentity.firmName || 'Firm'
      ).replace(/[^a-zA-Z0-9]+/g, '_')}.md`;
      const mdFile = new File(
        [driveConfirmReport.summaryMarkdown],
        fileName,
        { type: 'text/markdown' }
      );
      const uploaded = await uploadFileToDrive(workspaceToken, mdFile, folder.id);
      await onLinkReportDrive(driveConfirmReport.id, uploaded.id);
      setReportBanner(
        `Saved "${fileName}" to Google Drive folder "${DRIVE_DAILY_FOLDER_NAME}".`
      );
      setDriveConfirmReport(null);
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Failed to upload report to Google Drive.'
      );
      setDriveConfirmReport(null);
    } finally {
      setUploadingToDrive(false);
    }
  };

  const handleParseUploadedBill = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsingBill(true);
    setBillError(null);
    setBillSuccess(null);

    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/bills/parse', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to parse uploaded bill/receipt.');
      }

      setVendorName(data.vendorName || '');
      setBillType(normalizeBillType(String(data.billType || 'bill')));
      setInvoiceNumber(data.invoiceNumber || '');
      setBillDate(data.billDate || selectedDate);
      setCategory(data.category || 'General Expense');
      setAmount(String(data.amount || ''));
      setGstAmount(String(data.gstAmount ?? 0));
      setNotes(data.notes || '');
      setUploadedFileName(data.fileName || file.name);
      setBillSuccess(
        `AI extracted details from "${file.name}". Review the fields below and click Submit Bill / Receipt.`
      );
    } catch (err) {
      setBillError(err instanceof Error ? err.message : 'Failed to parse bill.');
    } finally {
      setParsingBill(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setBillError(null);
    setBillSuccess(null);

    const parsedAmount = Number(amount);
    const parsedGst = gstAmount.trim() === '' ? 0 : Number(gstAmount);
    const validationErr = validateBillInput({
      vendorName,
      amount: parsedAmount,
      gstAmount: parsedGst,
      billDate,
    });
    if (validationErr) {
      setBillError(validationErr);
      return;
    }

    setSavingBill(true);
    try {
      const saved = await onAddBill({
        billDate,
        vendorName: vendorName.trim(),
        billType,
        invoiceNumber: invoiceNumber.trim(),
        category: category.trim() || 'General Expense',
        amount: parsedAmount,
        gstAmount: parsedGst,
        paymentStatus,
        notes: notes.trim(),
        fileName: uploadedFileName || undefined,
      });
      setSelectedDate(saved.billDate);
      setVendorName('');
      setInvoiceNumber('');
      setAmount('');
      setGstAmount('');
      setNotes('');
      setUploadedFileName('');
      setBillSuccess(
        `Submitted ${saved.billType} for ${saved.vendorName} (${formatINR(saved.amount)}). It is now included in your ${saved.billDate} Daily Report.`
      );
    } catch (err) {
      setBillError(err instanceof Error ? err.message : 'Unable to save bill.');
    } finally {
      setSavingBill(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAcctError(null);
    setAcctSuccess(null);

    const validationErr = validateAccountIdentity({
      accountEmail: acctEmail,
      phoneNumber: acctPhone,
      firmName: acctFirm,
    });
    if (validationErr) {
      setAcctError(validationErr);
      return;
    }

    setSavingAcct(true);
    try {
      await onSaveAccountIdentity({
        ...accountIdentity,
        accountEmail: acctEmail.trim(),
        phoneNumber: acctPhone.trim(),
        firmName: acctFirm.trim(),
        businessDomain: acctDomain.trim(),
        businessField: acctField.trim(),
        primaryProducts: acctProducts.trim(),
        currentPricingNotes: acctPricing.trim(),
        connectedApps: {
          gmail: Boolean(workspaceToken),
          googleDrive: Boolean(workspaceToken),
          googleTasks: Boolean(workspaceToken),
          voiceAssistant: true,
        },
      });
      setAcctSuccess(
        `Account saved under ${acctEmail.trim() || acctPhone.trim()} — firm name, business domain, Khatas, bills, and connected apps are synced.`
      );
    } catch (err) {
      setAcctError(err instanceof Error ? err.message : 'Unable to save account profile.');
    } finally {
      setSavingAcct(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + 3-Tab Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Daily Reports Folder, Bills &amp; Account Hub
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Submit daily bills, receipts, and invoices, auto-generate daily reports in one unified folder, and persist firm data by email or phone number.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Daily Reports and Bills sections"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md self-start lg:self-center shrink-0"
        >
          {([
            ['folder', `Daily Reports Folder (${reports.length})`, FolderOpen],
            ['bills', `Submit Bills & Receipts (${bills.length})`, Receipt],
            ['account', 'Account & Connected Apps', UserCheck],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: UNIFIED DAILY REPORTS FOLDER */}
      {activeTab === 'folder' && (
        <div className="space-y-5">
          {/* Auto-Generate Control Bar */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-teal-800 dark:text-teal-400 uppercase tracking-wider">
                  Folder: Daily Reports / {accountIdentity.firmName || 'Workspace'}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Auto-Generate Daily Executive &amp; CA Close Report
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Combines all bills, receipts, sales invoices, ledger entries, and Khata movements for the chosen date into one saved report.
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-2.5 shrink-0">
                <div>
                  <label htmlFor="daily-report-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Report Date
                  </label>
                  <input
                    id="daily-report-date"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
                  />
                </div>
                <button
                  type="button"
                  disabled={generatingReport}
                  onClick={() => void handleGenerateDailyReport()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {generatingReport ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {generatingReport ? 'Generating Report...' : 'Auto-Generate Daily Report'}
                </button>
              </div>
            </div>

            {/* Live Pre-Report Daily Totals Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Bills / Invoices on {selectedDate}</div>
                <div className="text-base font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {dailyMetrics.billsForDate.length} items
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Sales {formatINR(dailyMetrics.salesInvoicesTotal, true)} · Exp {formatINR(dailyMetrics.expenseBillsTotal, true)}
                </div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Daily Inflow</div>
                <div className="text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {formatINR(dailyMetrics.totalInflow, true)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Invoices + Ledger + Khata Got</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Daily Outflow</div>
                <div className="text-base font-bold font-mono-num text-rose-700 dark:text-rose-400 mt-0.5">
                  {formatINR(dailyMetrics.totalOutflow, true)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Bills + Receipts + Khata Gave</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Net Daily Movement</div>
                <div
                  className={`text-base font-bold font-mono-num mt-0.5 ${
                    dailyMetrics.netCashMovement >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {dailyMetrics.netCashMovement >= 0 ? '+' : ''}
                  {formatINR(dailyMetrics.netCashMovement, true)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  GST ITC {formatINR(dailyMetrics.gstInputFromBills, true)}
                </div>
              </div>
            </div>

            {reportBanner && (
              <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded-md px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{reportBanner}</span>
              </div>
            )}
            {reportError && (
              <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded-md px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {reportError}
              </div>
            )}
          </section>

          {/* Split Folder Browser (Left 4 cols) + Report Reader (Right 8 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <FolderOpen className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Daily Reports Folder</span>
                </div>
                <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  {reports.length} files
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
                {reports.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
                    No reports in your folder yet. Click Auto-Generate Daily Report above.
                  </p>
                ) : (
                  reports.map((rep) => {
                    const selected = activeReport?.id === rep.id;
                    return (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => setSelectedReportId(rep.id)}
                        className={`w-full text-left px-4 py-3 transition-colors ${
                          selected
                            ? 'bg-teal-50/70 dark:bg-teal-950/40 border-l-2 border-l-teal-700 dark:border-l-teal-400'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {rep.title}
                          </span>
                          {rep.driveFileId && (
                            <span className="text-[10px] font-medium text-teal-800 dark:text-teal-300 bg-teal-100 dark:bg-teal-950/70 rounded px-1.5 py-0.5 shrink-0">
                              Drive
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                          <span>{rep.reportDate} · {rep.billsCount} bills</span>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            +{formatINR(rep.totalInflow, true)}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden min-w-0">
              {activeReport ? (
                <>
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <FileCheck2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                        <span className="truncate">
                          {activeReport.folderName} / {activeReport.reportDate}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                        {activeReport.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadMarkdown(activeReport)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download .md
                      </button>
                      {workspaceToken ? (
                        <button
                          type="button"
                          onClick={() => setDriveConfirmReport(activeReport)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 whitespace-nowrap"
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          {activeReport.driveFileId ? 'Update in Drive Folder' : 'Save to Google Drive'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onSignIn()}
                          disabled={isLoggingIn}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/60 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/70 whitespace-nowrap"
                        >
                          <HardDrive className="w-3.5 h-3.5" />
                          Connect Google Drive
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="p-5 executive-prose text-sm max-h-[520px] overflow-y-auto overflow-x-auto">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeReport.summaryMarkdown}</ReactMarkdown>
                  </div>
                </>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Select a daily report from the folder or auto-generate today&apos;s report.
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: SUBMIT BILLS, RECEIPTS & INVOICES */}
      {activeTab === 'bills' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Submission & OCR Form (5 cols) */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Submit Bill, Receipt, or Invoice
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Upload an image or PDF for automatic AI extraction, or enter details manually to feed your Daily Reports.
              </p>
            </div>

            {/* AI OCR Upload Box */}
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Auto-Scan Bill / Receipt / Invoice (AI OCR)
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  PDF, PNG, JPG, CSV, or TXT — extracts vendor, invoice #, amount &amp; GST.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt"
                onChange={(e) => void handleParseUploadedBill(e)}
                className="sr-only"
                id="bill-ocr-file-input"
              />
              <label
                htmlFor="bill-ocr-file-input"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                {parsingBill ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {parsingBill ? 'Scanning...' : 'Upload & Scan'}
              </label>
            </div>

            {billError && (
              <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded-md px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {billError}
              </div>
            )}
            {billSuccess && (
              <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded-md px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
                {billSuccess}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmitBill(e)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bill-type-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Document Type
                  </label>
                  <select
                    id="bill-type-select"
                    value={billType}
                    onChange={(e) => setBillType(e.target.value as BillSubmissionType)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="bill" className="dark:bg-slate-900">Purchase Bill (Expense)</option>
                    <option value="receipt" className="dark:bg-slate-900">Cash / Payment Receipt</option>
                    <option value="invoice" className="dark:bg-slate-900">Sales Invoice (Revenue)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="bill-date-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Date
                  </label>
                  <input
                    id="bill-date-input"
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bill-vendor-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Vendor / Party / Customer Name
                </label>
                <input
                  id="bill-vendor-input"
                  type="text"
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="e.g., Metro Paper Mart or Apex Logistics"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bill-amount-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Total Amount (₹)
                  </label>
                  <input
                    id="bill-amount-input"
                    type="number"
                    min="1"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="18500"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label htmlFor="bill-gst-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    GST Included (₹)
                  </label>
                  <input
                    id="bill-gst-input"
                    type="number"
                    min="0"
                    step="any"
                    value={gstAmount}
                    onChange={(e) => setGstAmount(e.target.value)}
                    placeholder="2822"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bill-inv-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Bill / Invoice Number
                  </label>
                  <input
                    id="bill-inv-input"
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="INV-2026-441"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label htmlFor="bill-status-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Status
                  </label>
                  <select
                    id="bill-status-select"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'pending')}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="paid" className="dark:bg-slate-900">Paid / Settled</option>
                    <option value="pending" className="dark:bg-slate-900">Pending Settlement</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="bill-category-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <input
                  id="bill-category-input"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Cloud & Infrastructure, Sales Invoice, Logistics..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div>
                <label htmlFor="bill-notes-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notes (Optional)
                </label>
                <input
                  id="bill-notes-input"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ITC eligible, client milestone, courier proof..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <button
                type="submit"
                disabled={savingBill}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                {savingBill ? 'Saving...' : 'Submit Bill / Receipt'}
              </button>
            </form>
          </section>

          {/* Submitted Bills & Receipts Ledger Table (7 cols) */}
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden min-w-0">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Submitted Bills, Receipts &amp; Invoices
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All entries automatically feed your Daily Reports folder &amp; CA GST audit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('folder')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/60 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/70 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Build Daily Report →
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Party &amp; Type</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">GST</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {bills.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-4 font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {b.billDate}
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{b.vendorName}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span
                            className={`px-1.5 py-0.5 rounded font-medium capitalize ${
                              b.billType === 'invoice'
                                ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                                : b.billType === 'receipt'
                                ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {b.billType}
                          </span>
                          {b.invoiceNumber && <span className="font-mono-num">#{b.invoiceNumber}</span>}
                          <span>· {b.category}</span>
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 font-mono-num font-semibold whitespace-nowrap ${
                          b.billType === 'invoice'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {b.billType === 'invoice' ? '+' : '-'}
                        {formatINR(b.amount)}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatINR(b.gstAmount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteBill(b.id)}
                          aria-label={`Delete ${b.vendorName} ${b.billType}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {bills.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No bills, receipts, or invoices submitted yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: ACCOUNT BY EMAIL OR PHONE + CONNECTED APPS */}
      {activeTab === 'account' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Account Identity Form (7 cols) */}
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Business Account Identity (Email or Phone Number)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Save your Firm Name, Email or Phone Number, Business Domain, Khatas, Daily Reports, and Connected Apps under your account.
              </p>
            </div>

            {acctError && (
              <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded-md px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {acctError}
              </div>
            )}
            {acctSuccess && (
              <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded-md px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{acctSuccess}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveAccount(e)} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="acct-email-input" className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    Account Email
                  </label>
                  <input
                    id="acct-email-input"
                    type="email"
                    value={acctEmail}
                    onChange={(e) => setAcctEmail(e.target.value)}
                    placeholder="founder@yourfirm.in"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label htmlFor="acct-phone-input" className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    Account Phone Number
                  </label>
                  <input
                    id="acct-phone-input"
                    type="tel"
                    value={acctPhone}
                    onChange={(e) => setAcctPhone(e.target.value)}
                    placeholder="+91 98201 44510"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="acct-firm-input" className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  Firm / Business Name
                </label>
                <input
                  id="acct-firm-input"
                  type="text"
                  value={acctFirm}
                  onChange={(e) => setAcctFirm(e.target.value)}
                  placeholder="Meridian Industrial Systems Pvt. Ltd."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="acct-domain-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Working Domain / Industry (for CEO &amp; CA)
                  </label>
                  <input
                    id="acct-domain-input"
                    type="text"
                    value={acctDomain}
                    onChange={(e) => setAcctDomain(e.target.value)}
                    placeholder="e.g., B2B Industrial SaaS, Wholesale Electronics, Textiles"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label htmlFor="acct-field-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Specific Field / Market Segment
                  </label>
                  <input
                    id="acct-field-input"
                    type="text"
                    value={acctField}
                    onChange={(e) => setAcctField(e.target.value)}
                    placeholder="e.g., Factory Telemetry, D2C Retail, GST Consultancy"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="acct-products-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Primary Products / Services (Used for CEO Online Market Rate Checks)
                </label>
                <input
                  id="acct-products-input"
                  type="text"
                  value={acctProducts}
                  onChange={(e) => setAcctProducts(e.target.value)}
                  placeholder="List your top 2-4 products or service packages..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div>
                <label htmlFor="acct-pricing-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Current Rates / Pricing Notes
                </label>
                <input
                  id="acct-pricing-input"
                  type="text"
                  value={acctPricing}
                  onChange={(e) => setAcctPricing(e.target.value)}
                  placeholder="e.g., ₹2.5L/year SaaS retainer, ₹450/unit wholesale"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <button
                type="submit"
                disabled={savingAcct}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 transition-colors"
              >
                <UserCheck className="w-3.5 h-3.5" />
                {savingAcct ? 'Saving Account...' : 'Save Account Profile & Sync'}
              </button>
            </form>
          </section>

          {/* Saved Records & Connected Apps Status (5 cols) */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Saved Under This Account</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md p-3">
                  <div className="text-slate-500 dark:text-slate-400">Khata Parties</div>
                  <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {khataSummary.partySummaries.length}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md p-3">
                  <div className="text-slate-500 dark:text-slate-400">Submitted Bills</div>
                  <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {bills.length}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md p-3">
                  <div className="text-slate-500 dark:text-slate-400">Daily Reports</div>
                  <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {reports.length}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md p-3">
                  <div className="text-slate-500 dark:text-slate-400">Pending Tasks</div>
                  <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {pendingTodos.length}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Connected Apps</h3>
                {!workspaceToken && (
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    disabled={isLoggingIn}
                    className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300"
                  >
                    {isLoggingIn ? 'Connecting...' : 'Connect Google'}
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {[
                  { name: 'Gmail (Executive Mail)', connected: Boolean(workspaceToken) },
                  { name: 'Google Drive (Reports & Vault)', connected: Boolean(workspaceToken) },
                  { name: 'Google Tasks (Reminders Sync)', connected: Boolean(workspaceToken) },
                  { name: 'Always-On Voice & Khata Desk', connected: true },
                ].map((app) => (
                  <div key={app.name} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-800 dark:text-slate-200 font-medium">{app.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        app.connected
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {app.connected ? 'Connected' : 'Not Connected'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Dialog for Saving Daily Report to Google Drive */}
      {driveConfirmReport && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-report-confirm-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 id="drive-report-confirm-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Confirm Upload to Google Drive
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This will create (if needed) the folder{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                &ldquo;{DRIVE_DAILY_FOLDER_NAME}&rdquo;
              </span>{' '}
              in your Google Drive ({userEmail}) and upload{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">{driveConfirmReport.title}</span> as a
              Markdown report file.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={uploadingToDrive}
                onClick={() => setDriveConfirmReport(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uploadingToDrive}
                onClick={() => void handleConfirmDriveUpload()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:opacity-50"
              >
                {uploadingToDrive && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {uploadingToDrive ? 'Uploading...' : 'Confirm & Save to Drive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
