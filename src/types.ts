export type EntityType = 'proprietorship' | 'llp' | 'pvt_ltd' | 'partnership';
export type TransactionType = 'revenue' | 'expense';
export type TransactionStatus = 'cleared' | 'pending' | 'reconciled';
export type ItrFormType = 'ITR-3' | 'ITR-4' | 'ITR-6' | 'GSTR-3B' | 'TDS-26Q';
export type TaxRegime = 'new' | 'old' | 'corporate';
export type FilingStatus = 'draft' | 'in_review' | 'ready' | 'filed';
export type DocumentCategory =
  | 'financial_statement'
  | 'tax_filing'
  | 'contract'
  | 'board_deck'
  | 'invoice'
  | 'policy';
export type AdvisorRoleMode = 'dual' | 'ceo' | 'ca';

export type NavSection =
  | 'executive'
  | 'reports'
  | 'assistant'
  | 'finance'
  | 'itr'
  | 'vault'
  | 'mail'
  | 'research'
  | 'studio'
  | 'privacy';

export interface BusinessProfile {
  companyName: string;
  entityType: EntityType;
  fiscalYear: string;
  cashReserve: number;
  gstRegistered: boolean;
}

export interface LedgerTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  counterparty: string;
  type: TransactionType;
  category: string;
  amount: number;
  gstRate: number;
  gstAmount: number;
  tdsRate: number;
  tdsAmount: number;
  status: TransactionStatus;
  notes?: string;
}

export interface ItrFiling {
  id: string;
  assessmentYear: string;
  itrForm: ItrFormType;
  regime: TaxRegime;
  grossTurnover: number;
  totalExpenses: number;
  deductions: number;
  taxableIncome: number;
  estimatedTax: number;
  dueDate: string; // YYYY-MM-DD
  status: FilingStatus;
  acknowledgementNo?: string;
  caNotes?: string;
}

export interface VaultDocument {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  category: DocumentCategory;
  summary: string;
  keyMetrics: string[];
  riskFlags: string[];
  extractedContent: string;
  uploadedAt: string;
}

export interface ResearchReport {
  id: string;
  topic: string;
  interactionId: string;
  status: 'completed' | 'failed';
  reportMarkdown: string;
  createdAt: string;
}

export interface StrategicMemo {
  id: string;
  title: string;
  roleMode: AdvisorRoleMode;
  prompt: string;
  responseMarkdown: string;
  createdAt: string;
}

export interface GmailMessageItem {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  body: string;
  unread: boolean;
  labels: string[];
  triage?: MailTriageResult;
}

export interface MailTriageResult {
  category:
    | 'Tax Notice'
    | 'Investor / Board'
    | 'Invoice / Payable'
    | 'Client Contract'
    | 'Banking / Treasury'
    | 'General';
  priority: 'Urgent CEO Flag' | 'CA Action Required' | 'Standard';
  executiveSummary: string;
  suggestedAction: string;
  detectedAmount?: string;
  detectedDeadline?: string;
}

export interface ComplianceAlert {
  id: string;
  title: string;
  regulation: string;
  dueDate: string;
  daysRemaining: number;
  severity: 'critical' | 'warning' | 'info';
  recommendation: string;
  relatedForm: string;
}

export interface TaxComparisonResult {
  grossTurnover: number;
  totalExpenses: number;
  netBusinessProfit: number;
  oldRegimeTaxableIncome: number;
  oldRegimeTax: number;
  newRegimeTaxableIncome: number;
  newRegimeTax: number;
  corporateTax: number;
  recommendedRegime: TaxRegime;
  taxSavings: number;
  effectiveRatePercent: number;
  advanceTaxSchedule: {
    installment: string;
    dueDate: string;
    cumulativePercent: number;
    amountDue: number;
  }[];
  complianceChecks: {
    rule: string;
    status: 'compliant' | 'attention' | 'required';
    detail: string;
  }[];
}

export type TodoPriority = 'high' | 'medium' | 'low';
export type TodoStatus = 'pending' | 'done';
export type KhataAccountType = 'customer' | 'supplier' | 'bank_cash' | 'staff';
export type KhataDirection = 'gave' | 'got';

export interface AssistantTodo {
  id: number;
  title: string;
  notes: string;
  dueAt: string; // YYYY-MM-DDTHH:mm
  priority: TodoPriority;
  status: TodoStatus;
  reminded: boolean;
  source: 'voice' | 'manual';
}

export interface KhataParty {
  id: number;
  name: string;
  phone: string;
  accountType: KhataAccountType;
  openingBalance: number;
  notes: string;
}

export interface KhataEntry {
  id: number;
  partyId: number;
  direction: KhataDirection;
  amount: number;
  description: string;
  entryDate: string; // YYYY-MM-DD
  source: 'voice' | 'manual';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: string;
  actionsApplied?: string[];
  sources?: GroundingSource[];
  notice?: string;
  timestamp: string;
}

export interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  owners?: Array<{ displayName?: string; emailAddress?: string }>;
}

export interface GoogleTaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  due?: string;
  status: 'needsAction' | 'completed';
  updated?: string;
  completed?: string;
}

export type BillSubmissionType = 'bill' | 'receipt' | 'invoice';

export interface SubmittedBill {
  id: number;
  billDate: string; // YYYY-MM-DD
  vendorName: string;
  billType: BillSubmissionType;
  invoiceNumber: string;
  category: string;
  amount: number;
  gstAmount: number;
  paymentStatus: 'paid' | 'pending';
  notes: string;
  fileName?: string;
}

export interface DailyReportItem {
  id: number;
  reportDate: string; // YYYY-MM-DD
  folderName: string;
  title: string;
  totalInflow: number;
  totalOutflow: number;
  billsCount: number;
  summaryMarkdown: string;
  driveFileId?: string;
}

export interface AccountIdentityProfile {
  accountEmail: string;
  phoneNumber: string;
  firmName: string;
  businessDomain: string;
  businessField: string;
  primaryProducts: string;
  currentPricingNotes: string;
  connectedApps: {
    gmail: boolean;
    googleDrive: boolean;
    googleTasks: boolean;
    voiceAssistant: boolean;
  };
  hideTrialPopup: boolean;
}

export interface RegulatoryUpdateAlert {
  title: string;
  authority: string;
  effectiveDate: string;
  urgency: 'urgent' | 'watch' | 'info';
  summary: string;
  actionRequired: string;
}

export interface MarketBenchmarkResult {
  domain: string;
  field: string;
  generatedAt: string;
  analysisMarkdown: string;
  sources: GroundingSource[];
}


