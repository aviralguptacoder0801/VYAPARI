import type {
  AccountIdentityProfile,
  AssistantTodo,
  BusinessProfile,
  DailyReportItem,
  ItrFiling,
  KhataEntry,
  KhataParty,
  LedgerTransaction,
  StrategicMemo,
  SubmittedBill,
  VaultDocument,
} from '../types';

export const SEED_PROFILE: BusinessProfile = {
  companyName: 'Aurelia Dynamics Pvt. Ltd.',
  entityType: 'pvt_ltd',
  fiscalYear: 'FY 2026-27',
  cashReserve: 4850000,
  gstRegistered: true,
};

export const SEED_TRANSACTIONS: LedgerTransaction[] = [
  {
    id: 'tx_seed_1',
    date: '2026-07-14',
    description: 'Enterprise SaaS Annual Subscription — Q2 Cohort',
    counterparty: 'Vanguard Logistics India Ltd.',
    type: 'revenue',
    category: 'SaaS Revenue',
    amount: 1450000,
    gstRate: 18,
    gstAmount: 261000,
    tdsRate: 10,
    tdsAmount: 145000,
    status: 'reconciled',
    notes: 'Invoice #AD-2026-041 settled via NEFT; Form 26AS TDS credit verified.',
  },
  {
    id: 'tx_seed_2',
    date: '2026-07-28',
    description: 'Engineering & Product Payroll — July',
    counterparty: 'Payroll Disbursement',
    type: 'expense',
    category: 'Payroll & Benefits',
    amount: 680000,
    gstRate: 0,
    gstAmount: 0,
    tdsRate: 10,
    tdsAmount: 68000,
    status: 'reconciled',
    notes: 'TDS u/s 192 deposited under Challan 281.',
  },
  {
    id: 'tx_seed_3',
    date: '2026-08-19',
    description: 'Strategic Implementation Retainer',
    counterparty: 'Kaveri Manufacturing Group',
    type: 'revenue',
    category: 'Enterprise Consulting',
    amount: 1180000,
    gstRate: 18,
    gstAmount: 212400,
    tdsRate: 10,
    tdsAmount: 118000,
    status: 'reconciled',
    notes: 'Milestone 1 & 2 invoiced under SAC 998314.',
  },
  {
    id: 'tx_seed_4',
    date: '2026-08-29',
    description: 'Cloud Compute & Managed Database Infrastructure',
    counterparty: 'CloudScale India Pvt. Ltd.',
    type: 'expense',
    category: 'Cloud Infrastructure',
    amount: 245000,
    gstRate: 18,
    gstAmount: 44100,
    tdsRate: 2,
    tdsAmount: 4900,
    status: 'reconciled',
    notes: 'GSTR-2B ITC verified and eligible.',
  },
  {
    id: 'tx_seed_5',
    date: '2026-09-16',
    description: 'Multi-Site License Expansion',
    counterparty: 'Deccan Precision Exports',
    type: 'revenue',
    category: 'SaaS Revenue',
    amount: 1620000,
    gstRate: 18,
    gstAmount: 291600,
    tdsRate: 10,
    tdsAmount: 162000,
    status: 'cleared',
    notes: '12-month upfront license with 18% IGST.',
  },
  {
    id: 'tx_seed_6',
    date: '2026-09-25',
    description: 'Statutory Audit & Legal Counsel Retainer',
    counterparty: 'Mehta & Rao Chartered Accountants',
    type: 'expense',
    category: 'Legal & Professional',
    amount: 195000,
    gstRate: 18,
    gstAmount: 35100,
    tdsRate: 10,
    tdsAmount: 19500,
    status: 'reconciled',
    notes: 'Section 194J TDS deducted at 10%.',
  },
  {
    id: 'tx_seed_7',
    date: '2026-10-12',
    description: 'Enterprise Analytics Platform Renewal',
    counterparty: 'Narmada FinServe Ltd.',
    type: 'revenue',
    category: 'SaaS Revenue',
    amount: 1890000,
    gstRate: 18,
    gstAmount: 340200,
    tdsRate: 10,
    tdsAmount: 189000,
    status: 'cleared',
    notes: 'Annual renewal with 14% price uplift.',
  },
  {
    id: 'tx_seed_8',
    date: '2026-10-28',
    description: 'Engineering, Sales & Executive Payroll — Oct',
    counterparty: 'Payroll Disbursement',
    type: 'expense',
    category: 'Payroll & Benefits',
    amount: 740000,
    gstRate: 0,
    gstAmount: 0,
    tdsRate: 10,
    tdsAmount: 74000,
    status: 'reconciled',
    notes: 'Includes 2 new senior engineers hired in Q3.',
  },
  {
    id: 'tx_seed_9',
    date: '2026-11-18',
    description: 'Custom AI Workflow Integration Contract',
    counterparty: 'Indus MedTech Solutions',
    type: 'revenue',
    category: 'Enterprise Consulting',
    amount: 2150000,
    gstRate: 18,
    gstAmount: 387000,
    tdsRate: 10,
    tdsAmount: 215000,
    status: 'pending',
    notes: 'Net-30 invoice due Dec 18; advance milestone cleared.',
  },
  {
    id: 'tx_seed_10',
    date: '2026-11-29',
    description: 'Bengaluru HQ Lease & Office Operations',
    counterparty: 'Prestige Commercial Spaces',
    type: 'expense',
    category: 'Office & Facilities',
    amount: 310000,
    gstRate: 18,
    gstAmount: 55800,
    tdsRate: 10,
    tdsAmount: 31000,
    status: 'cleared',
    notes: 'TDS u/s 194-I deducted at 10%.',
  },
];

export const SEED_ITR_FILINGS: ItrFiling[] = [
  {
    id: 'itr_seed_1',
    assessmentYear: 'AY 2026-27',
    itrForm: 'ITR-6',
    regime: 'corporate',
    grossTurnover: 8290000,
    totalExpenses: 2170000,
    deductions: 0,
    taxableIncome: 6120000,
    estimatedTax: 1540282,
    dueDate: '2026-10-31',
    status: 'in_review',
    acknowledgementNo: '',
    caNotes: 'Section 115BAA 22% corporate regime selected. Reconciling Form 26AS & AIS credits before final sign-off.',
  },
  {
    id: 'itr_seed_2',
    assessmentYear: 'FY 2026-27',
    itrForm: 'GSTR-3B',
    regime: 'corporate',
    grossTurnover: 2150000,
    totalExpenses: 310000,
    deductions: 55800,
    taxableIncome: 1840000,
    estimatedTax: 331200,
    dueDate: '2026-12-20',
    status: 'draft',
    acknowledgementNo: '',
    caNotes: 'November GSTR-3B output liability ₹3.87L less ₹55.8K verified GSTR-2B ITC.',
  },
  {
    id: 'itr_seed_3',
    assessmentYear: 'AY 2025-26',
    itrForm: 'ITR-6',
    regime: 'corporate',
    grossTurnover: 6140000,
    totalExpenses: 1980000,
    deductions: 0,
    taxableIncome: 4160000,
    estimatedTax: 1046989,
    dueDate: '2025-10-31',
    status: 'filed',
    acknowledgementNo: 'ACK-918472610384920',
    caNotes: 'E-verified via DSC. Refund of ₹42,100 processed via CPC Bengaluru.',
  },
];

export const SEED_VAULT_DOCUMENTS: VaultDocument[] = [
  {
    id: 'doc_seed_1',
    fileName: 'Q3_FY26_Board_Financial_Pack.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 1842000,
    category: 'board_deck',
    summary:
      'Q3 executive board deck covering ARR growth (+34% YoY to ₹1.18 Cr annualized run-rate), 73.8% EBITDA margin on core software contracts, and Series A readiness roadmap for Q2 2027.',
    keyMetrics: [
      'Annualized Run-Rate: ₹1.18 Cr (+34% YoY)',
      'Net Revenue Retention (NRR): 118%',
      'Average Enterprise ACV: ₹14.8L',
      'Target Cash Runway Buffer: ≥ 18 Months',
    ],
    riskFlags: [
      'Top 3 enterprise accounts represent 54% of Q3 billings (concentration risk).',
      'Indus MedTech receivable of ₹21.5L crosses 30-day DSO window on Dec 18.',
    ],
    extractedContent:
      'Board Financial Pack Q3 FY26: Aurelia Dynamics closed 5 enterprise contracts totaling ₹82.9L YTD revenue with ₹21.7L operating expenses. Planned Q1 2027 expansion allocates ₹18L to enterprise sales and ₹12L to SOC2 Type II + ISO 27001 certification to unlock BFSI banking clients. Board resolution requires maintaining at least ₹45L cash reserve at all times.',
    uploadedAt: '2026-11-30',
  },
  {
    id: 'doc_seed_2',
    fileName: 'Indus_MedTech_MSA_2026.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    fileSizeBytes: 428000,
    category: 'contract',
    summary:
      'Master Services Agreement with Indus MedTech Solutions for ₹21.5L custom AI workflow integration, Net-30 payment terms, 10% TDS deduction u/s 194J, and 12-month auto-renewal clause.',
    keyMetrics: [
      'Contract Value: ₹21,50,000 + 18% GST',
      'Payment Terms: Net-30 from milestone sign-off',
      'Auto-Renewal Notice: 60 days prior to anniversary',
      'Liability Cap: 12 months fees paid',
    ],
    riskFlags: [
      'Clause 9.4 includes a 2% per-week SLA penalty if deployment slips past Jan 15, 2027.',
      'Requires formal written acceptance certificate before final 40% invoice release.',
    ],
    extractedContent:
      'MSA dated Nov 10, 2026 between Aurelia Dynamics Pvt. Ltd. and Indus MedTech Solutions. Total Fees: ₹21,50,000 excluding 18% GST. TDS u/s 194J applicable at 10%. Milestone 2 delivery deadline Jan 15, 2027 with 2% weekly SLA credit cap at 10%. Mutual confidentiality survives 5 years.',
    uploadedAt: '2026-11-18',
  },
  {
    id: 'doc_seed_3',
    fileName: 'Form_26AS_AIS_Reconciliation_FY26.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    fileSizeBytes: 215000,
    category: 'tax_filing',
    summary:
      'Chartered Accountant reconciliation workbook matching books of accounts against Income Tax Portal Form 26AS and AIS for Q1–Q3 FY 2026-27.',
    keyMetrics: [
      'Total TDS Credits in Form 26AS: ₹6,14,000',
      'Pending TDS Credit (Indus MedTech): ₹2,15,000',
      'Advance Tax Paid YTD (Q1 + Q2): ₹6,45,000',
      'Q3 Advance Tax Balance Due Dec 15: ₹5,10,000',
    ],
    riskFlags: [
      '₹48,500 GST ITC mismatch with one CloudScale invoice pending supplier GSTR-1 amendment.',
      'Q3 Advance Tax installment due Dec 15 to avoid Sec 234C interest.',
    ],
    extractedContent:
      'AIS & 26AS Tax Reconciliation FY 2026-27: Confirmed TDS credits ₹6,14,000 from Vanguard Logistics, Kaveri Manufacturing, Deccan Precision, and Narmada FinServe. Advance Tax deposited: ₹2,30,000 (Jun 15) and ₹4,15,000 (Sep 15). Recommended Q3 deposit before Dec 15: ₹5,10,000 to hit 75% statutory threshold u/s 211.',
    uploadedAt: '2026-12-04',
  },
];

export const SEED_MEMOS: StrategicMemo[] = [
  {
    id: 'memo_seed_1',
    title: 'Q3 Cash Allocation & Advance Tax Readiness Brief',
    roleMode: 'dual',
    prompt: 'Review our Q3 liquidity, advance tax obligation before Dec 15, and whether we can afford the ₹12L SOC2 certification spend in Q1.',
    responseMarkdown: `### Executive Summary (CEO & CA Joint Assessment)

Your current cash position (**₹1.09 Cr** combining ₹48.5L opening reserve and ₹61.2L YTD EBITDA) comfortably covers both the **Dec 15 Q3 Advance Tax installment** and the **₹12L SOC2 / ISO 27001 certification** while preserving more than **2.1×** your Board-mandated ₹45L reserve floor.

### Chartered Accountant Tax Directives
1. **Deposit ₹5,10,000 Q3 Advance Tax by Dec 15** via Challan ITNS 280 to reach the 75% cumulative threshold under Section 211 and eliminate Section 234C deferment interest.
2. **Resolve CloudScale GST ITC Mismatch (₹48,500)** prior to filing November GSTR-3B on Dec 20 so Input Tax Credit is not reversed under Rule 36(4).
3. **Track Indus MedTech ₹2.15L TDS Credit** once their Net-30 invoice settles on Dec 18.

### Virtual CEO Strategic Priorities
- **De-risk Revenue Concentration**: Top 3 accounts drive 54% of billings. Greenlight the ₹12L SOC2 Type II spend in January — it unlocks BFSI enterprise procurement cycles and directly diversifies revenue.
- **Protect Indus MedTech SLA**: Assign a senior delivery lead to lock Milestone 2 sign-off by Jan 8 (7 days ahead of the Jan 15 SLA penalty clause).`,
    createdAt: '2026-12-06',
  },
];

export const SAMPLE_BOARDROOM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <g id="layer-background" data-layer-name="Canvas Background">
    <rect x="0" y="0" width="960" height="540" fill="#0F172A" rx="16" />
    <rect x="24" y="24" width="912" height="492" fill="#1E293B" rx="12" stroke="#334155" stroke-width="1" />
  </g>
  <g id="layer-header" data-layer-name="Executive Header">
    <text x="64" y="84" fill="#F8FAFC" font-family="Plus Jakarta Sans, sans-serif" font-size="28" font-weight="700">FY 2026-27 Capital Allocation &amp; Tax Shield</text>
    <text x="64" y="114" fill="#94A3B8" font-family="DM Sans, sans-serif" font-size="15">Aurelia Dynamics Pvt. Ltd. — Board Strategy &amp; Section 115BAA Summary</text>
    <line x1="64" y1="136" x2="896" y2="136" stroke="#334155" stroke-width="1" />
  </g>
  <g id="layer-kpi-cards" data-layer-name="Financial Pillar Blocks">
    <rect x="64" y="164" width="256" height="140" rx="10" fill="#0F172A" stroke="#0F766E" stroke-width="1.5" />
    <text x="86" y="200" fill="#5EEAD4" font-family="DM Sans, sans-serif" font-size="13" font-weight="600">YTD GROSS REVENUE</text>
    <text x="86" y="246" fill="#FFFFFF" font-family="IBM Plex Mono, monospace" font-size="30" font-weight="700">₹82.90 L</text>
    <text x="86" y="278" fill="#94A3B8" font-family="DM Sans, sans-serif" font-size="13">+34% YoY Enterprise Growth</text>

    <rect x="352" y="164" width="256" height="140" rx="10" fill="#0F172A" stroke="#334155" stroke-width="1.5" />
    <text x="374" y="200" fill="#CBD5E1" font-family="DM Sans, sans-serif" font-size="13" font-weight="600">NET EBITDA MARGIN</text>
    <text x="374" y="246" fill="#FFFFFF" font-family="IBM Plex Mono, monospace" font-size="30" font-weight="700">73.8%</text>
    <text x="374" y="278" fill="#94A3B8" font-family="DM Sans, sans-serif" font-size="13">₹61.20 L Operating Profit</text>

    <rect x="640" y="164" width="256" height="140" rx="10" fill="#0F172A" stroke="#D97706" stroke-width="1.5" />
    <text x="662" y="200" fill="#FCD34D" font-family="DM Sans, sans-serif" font-size="13" font-weight="600">EFFECTIVE TAX (115BAA)</text>
    <text x="662" y="246" fill="#FFFFFF" font-family="IBM Plex Mono, monospace" font-size="30" font-weight="700">25.17%</text>
    <text x="662" y="278" fill="#94A3B8" font-family="DM Sans, sans-serif" font-size="13">₹15.40 L Est. Annual Liability</text>
  </g>
  <g id="layer-roadmap" data-layer-name="Q4 Capital Flow Bar">
    <text x="64" y="352" fill="#E2E8F0" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="600">Q4 Treasury Deployment Allocation</text>
    <rect x="64" y="372" width="460" height="44" rx="6" fill="#0F766E" />
    <text x="84" y="399" fill="#FFFFFF" font-family="DM Sans, sans-serif" font-size="14" font-weight="600">Board Reserve Floor (55%)</text>
    <rect x="532" y="372" width="190" height="44" rx="6" fill="#2563EB" />
    <text x="548" y="399" fill="#FFFFFF" font-family="DM Sans, sans-serif" font-size="14" font-weight="600">Growth &amp; SOC2 (25%)</text>
    <rect x="730" y="372" width="166" height="44" rx="6" fill="#D97706" />
    <text x="746" y="399" fill="#FFFFFF" font-family="DM Sans, sans-serif" font-size="14" font-weight="600">Tax Reserve (20%)</text>
  </g>
  <g id="layer-footer" data-layer-name="Governance Footer">
    <text x="64" y="476" fill="#64748B" font-family="IBM Plex Mono, monospace" font-size="12">PREPARED BY SOVEREIGN LEDGER · VIRTUAL CEO &amp; CHARTERED ACCOUNTANT SUITE</text>
  </g>
</svg>`;

export const SEED_ASSISTANT_TODOS: AssistantTodo[] = [
  {
    id: 9001,
    title: 'Deposit Q3 Advance Tax Challan (₹5,10,000) before Dec 15',
    notes: 'Verify Form 26AS TDS credits and pay via ITNS 280.',
    dueAt: '2026-12-10T09:30',
    priority: 'high',
    status: 'pending',
    reminded: false,
    source: 'voice',
  },
  {
    id: 9002,
    title: 'Follow up with Sharma Traders on ₹45,000 balance payment',
    notes: 'Promised NEFT transfer before 4 PM today.',
    dueAt: '2026-12-10T16:00',
    priority: 'high',
    status: 'pending',
    reminded: false,
    source: 'voice',
  },
  {
    id: 9003,
    title: 'Approve December vendor payout batch for Patel Hardware',
    notes: 'Check GST invoice copy before releasing payment.',
    dueAt: '2026-12-11T11:00',
    priority: 'medium',
    status: 'pending',
    reminded: false,
    source: 'manual',
  },
  {
    id: 9004,
    title: 'Share November payroll sheet with Chartered Accountant',
    notes: 'Uploaded to Document Vault.',
    dueAt: '2026-12-09T18:00',
    priority: 'low',
    status: 'done',
    reminded: true,
    source: 'manual',
  },
];

export const SEED_KHATA_PARTIES: KhataParty[] = [
  {
    id: 8001,
    name: 'Sharma Traders',
    phone: '+91 98201 44120',
    accountType: 'customer',
    openingBalance: 25000,
    notes: 'Wholesale distributor — Net-15 credit cycle.',
  },
  {
    id: 8002,
    name: 'Patel Hardware & Metals',
    phone: '+91 98790 22814',
    accountType: 'supplier',
    openingBalance: -18000,
    notes: 'Primary component vendor.',
  },
  {
    id: 8003,
    name: 'Mehta Logistics',
    phone: '+91 99104 61209',
    accountType: 'customer',
    openingBalance: 12000,
    notes: 'Monthly freight retainer account.',
  },
  {
    id: 8004,
    name: 'Office Petty Cash & HDFC Account',
    phone: '',
    accountType: 'bank_cash',
    openingBalance: 245000,
    notes: 'Daily operational cash drawer + linked current account.',
  },
];

export const SEED_KHATA_ENTRIES: KhataEntry[] = [
  {
    id: 7001,
    partyId: 8001,
    direction: 'gave',
    amount: 35000,
    description: 'Order #ST-412 goods supplied on credit',
    entryDate: '2026-12-04',
    source: 'voice',
  },
  {
    id: 7002,
    partyId: 8001,
    direction: 'got',
    amount: 15000,
    description: 'Part payment via UPI',
    entryDate: '2026-12-07',
    source: 'manual',
  },
  {
    id: 7003,
    partyId: 8002,
    direction: 'got',
    amount: 22000,
    description: 'Spare parts batch #PH-88 received on credit',
    entryDate: '2026-12-05',
    source: 'manual',
  },
  {
    id: 7004,
    partyId: 8002,
    direction: 'gave',
    amount: 10000,
    description: 'Advance settlement via IMPS',
    entryDate: '2026-12-08',
    source: 'voice',
  },
  {
    id: 7005,
    partyId: 8003,
    direction: 'gave',
    amount: 18500,
    description: 'November dispatch invoice',
    entryDate: '2026-12-06',
    source: 'manual',
  },
  {
    id: 7006,
    partyId: 8004,
    direction: 'got',
    amount: 15000,
    description: 'Sharma Traders UPI receipt deposited',
    entryDate: '2026-12-07',
    source: 'manual',
  },
  {
    id: 7007,
    partyId: 8004,
    direction: 'gave',
    amount: 6500,
    description: 'Courier, printing, and staff tea/travel petty cash',
    entryDate: '2026-12-09',
    source: 'voice',
  },
];

export const SEED_ACCOUNT_IDENTITY: AccountIdentityProfile = {
  accountEmail: '',
  phoneNumber: '',
  firmName: 'Aurelia Dynamics Pvt. Ltd.',
  businessDomain: 'B2B Enterprise SaaS & AI Workflow Automation',
  businessField: 'Logistics & Manufacturing ERP Automation (India)',
  primaryProducts: 'Enterprise Annual Licenses, Custom AI Integration Retainers',
  currentPricingNotes: '₹14.8L average ACV, ₹2.2L/month retainer tier',
  connectedApps: {
    gmail: false,
    googleDrive: false,
    googleTasks: false,
    voiceAssistant: true,
  },
  hideTrialPopup: false,
};

export const SEED_SUBMITTED_BILLS: SubmittedBill[] = [
  {
    id: 6001,
    billDate: '2026-12-10',
    vendorName: 'CloudScale AWS India Pvt. Ltd.',
    billType: 'bill',
    invoiceNumber: 'AWS-IN-2026-9042',
    category: 'Cloud & Infrastructure',
    amount: 42500,
    gstAmount: 7650,
    paymentStatus: 'paid',
    notes: 'Production cluster hosting & Cloud SQL backup storage.',
    fileName: 'aws_dec_bill.pdf',
  },
  {
    id: 6002,
    billDate: '2026-12-10',
    vendorName: 'Kaveri Manufacturing Ltd.',
    billType: 'invoice',
    invoiceNumber: 'INV-AD-2026-118',
    category: 'Enterprise Software License',
    amount: 185000,
    gstAmount: 33300,
    paymentStatus: 'paid',
    notes: 'Monthly SLA support & analytics add-on.',
    fileName: 'kaveri_inv_118.pdf',
  },
  {
    id: 6003,
    billDate: '2026-12-10',
    vendorName: 'BlueDart Express Courier',
    billType: 'receipt',
    invoiceNumber: 'BD-883412',
    category: 'Office & Dispatch',
    amount: 2450,
    gstAmount: 441,
    paymentStatus: 'paid',
    notes: 'Signed MSA hardcopy dispatch to Indus MedTech.',
    fileName: 'bluedart_receipt.jpg',
  },
];

export const SEED_DAILY_REPORTS: DailyReportItem[] = [
  {
    id: 5001,
    reportDate: '2026-12-09',
    folderName: 'Daily Reports',
    title: 'Daily Close Report — 2026-12-09 (Aurelia Dynamics Pvt. Ltd.)',
    totalInflow: 215000,
    totalOutflow: 48500,
    billsCount: 3,
    summaryMarkdown: `### Daily Financial & Operational Close — 2026-12-09

| Metric | Amount (INR) | Notes |
| --- | ---: | --- |
| **Total Daily Inflow** | ₹2,15,000 | Enterprise milestone billing + Khata receipts |
| **Total Daily Outflow** | ₹48,500 | Vendor bills & office petty cash |
| **Net Daily Cash Flow** | **+₹1,66,500** | Positive liquidity contribution |
| **Bills & Receipts Logged** | 3 items | All GST tax invoices verified for ITC |

#### Chartered Accountant (CA) Check
- Verify **Q3 Advance Tax (₹5,10,000)** deposit before **Dec 15** to prevent Section 234C deferment interest.
- Confirm supplier GSTR-1 upload for CloudScale ITC eligibility.

#### Virtual CEO Action Items
- Follow up with **Sharma Traders** on ₹45,000 Khata receivable before 4 PM.
- Lock **Indus MedTech** Milestone 2 technical acceptance ahead of Jan 15 SLA date.`,
    driveFileId: '',
  },
];


