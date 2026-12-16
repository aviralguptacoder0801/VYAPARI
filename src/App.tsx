import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  Bot,
  Briefcase,
  Compass,
  Crown,
  FileCheck2,
  FileSpreadsheet,
  FolderLock,
  Globe,
  HelpCircle,
  Landmark,
  Layers,
  LogOut,
  Mail,
  Menu,
  Mic,
  Moon,
  Pencil,
  Scale,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import type {
  AccountIdentityProfile,
  AdvisorRoleMode,
  AssistantChatMessage,
  AssistantTodo,
  BusinessProfile,
  DailyReportItem,
  GmailMessageItem,
  ItrFiling,
  KhataEntry,
  KhataParty,
  LedgerTransaction,
  NavSection,
  ResearchReport,
  StrategicMemo,
  SubmittedBill,
  VaultDocument,
} from './types';
import {
  SEED_ACCOUNT_IDENTITY,
  SEED_ASSISTANT_TODOS,
  SEED_DAILY_REPORTS,
  SEED_ITR_FILINGS,
  SEED_KHATA_ENTRIES,
  SEED_KHATA_PARTIES,
  SEED_MEMOS,
  SEED_PROFILE,
  SEED_SUBMITTED_BILLS,
  SEED_TRANSACTIONS,
  SEED_VAULT_DOCUMENTS,
} from './data/seedData';
import {
  buildRegulatoryAlerts,
  calculateFinancialKPIs,
  evaluateTaxAndCompliance,
  formatINR,
} from './utils/financeEngine';
import { computeKhataBookSummary, getActiveDueReminders } from './utils/assistantEngine';
import { buildCaLiveTasks, buildCeoLiveTasks } from './utils/liveAgentEngine';
import { buildAccountStorageKey } from './utils/dailyReportsEngine';
import { getGuideContent } from './utils/guideContent';
import {
  getDictionary,
  LANGUAGE_OPTIONS,
  type AppLanguage,
} from './utils/i18n';
import {
  authFetch,
  createItrFilingDoc,
  createResearchReportDoc,
  createStrategicMemoDoc,
  createTransactionDoc,
  createVaultDocumentDoc,
  deleteTransactionDoc,
  deleteVaultDocumentDoc,
  fetchWorkspaceData,
  googleSignIn,
  initAuth,
  logout,
  makeSafeDocId,
  saveBusinessProfile,
  updateItrFilingStatusDoc,
} from './services/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExecutiveBriefView } from './components/ExecutiveBriefView';
import { DailyReportsBillsView } from './components/DailyReportsBillsView';
import { PersonalAssistantView } from './components/PersonalAssistantView';
import { FinanceLedgerView } from './components/FinanceLedgerView';
import { ItrComplianceView } from './components/ItrComplianceView';
import { DocumentVaultView } from './components/DocumentVaultView';
import { ExecutiveMailView } from './components/ExecutiveMailView';
import { DeepResearchView } from './components/DeepResearchView';
import { VisualStudioView } from './components/VisualStudioView';
import { LiveVoiceModal } from './components/LiveVoiceModal';
import { PrivacySecurityView } from './components/PrivacySecurityView';
import { TrialWelcomeModal } from './components/TrialWelcomeModal';
import { AppGuideModal } from './components/AppGuideModal';
import { BusinessProfileModal } from './components/BusinessProfileModal';
import vyapariLogo from './assets/images/vyapari_app_logo_1796923685693.jpg';

const NAV_ICONS: { id: NavSection; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'executive', icon: Briefcase },
  { id: 'reports', icon: FileCheck2 },
  { id: 'assistant', icon: Bot },
  { id: 'finance', icon: Landmark },
  { id: 'itr', icon: FileSpreadsheet },
  { id: 'vault', icon: FolderLock },
  { id: 'mail', icon: Mail },
  { id: 'research', icon: Compass },
  { id: 'studio', icon: Layers },
  { id: 'privacy', icon: ShieldCheck },
];

function SovereignLedgerApp() {
  const [activeNav, setActiveNav] = useState<NavSection>('executive');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [editFirmModalOpen, setEditFirmModalOpen] = useState(false);
  const [needsBusinessSetup, setNeedsBusinessSetup] = useState(false);
  const [trialPopupOpen, setTrialPopupOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sovereign_hide_trial_popup') !== 'true';
    } catch {
      return true;
    }
  });
  const [advisorRoleMode, setAdvisorRoleMode] = useState<AdvisorRoleMode>('dual');
  const [liveCeoTick, setLiveCeoTick] = useState(0);
  const [liveCaTick, setLiveCaTick] = useState(0);
  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('sovereign_language');
      if (saved && ['en', 'hi', 'hinglish', 'mr', 'gu', 'ta'].includes(saved)) {
        return saved as AppLanguage;
      }
    } catch {
      // ignore storage errors
    }
    return 'en';
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('vyapari_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('vyapari_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Auth & Workspace Sync state
  const [user, setUser] = useState<User | null>(null);
  const [gmailToken, setGmailToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [hasCloudProfile, setHasCloudProfile] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Account Identity (Email/Phone), Bills & Daily Reports State
  const [accountIdentity, setAccountIdentity] = useState<AccountIdentityProfile>(() => {
    try {
      const activeKey = localStorage.getItem('sovereign_active_account_key');
      if (activeKey) {
        const raw = localStorage.getItem(activeKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<AccountIdentityProfile>;
          return { ...SEED_ACCOUNT_IDENTITY, ...parsed };
        }
      }
    } catch {
      // ignore local storage errors
    }
    return SEED_ACCOUNT_IDENTITY;
  });
  const [submittedBills, setSubmittedBills] = useState<SubmittedBill[]>(SEED_SUBMITTED_BILLS);
  const [dailyReports, setDailyReports] = useState<DailyReportItem[]>(SEED_DAILY_REPORTS);

  // Domain State (seeded deterministically for immediate usability before sign-in)
  const [profile, setProfile] = useState<BusinessProfile>(() => ({
    ...SEED_PROFILE,
    companyName: accountIdentity.firmName || SEED_PROFILE.companyName,
  }));
  const [transactions, setTransactions] = useState<LedgerTransaction[]>(SEED_TRANSACTIONS);
  const [itrFilings, setItrFilings] = useState<ItrFiling[]>(SEED_ITR_FILINGS);
  const [vaultDocuments, setVaultDocuments] = useState<VaultDocument[]>(SEED_VAULT_DOCUMENTS);
  const [researchReports, setResearchReports] = useState<ResearchReport[]>([]);
  const [memos, setMemos] = useState<StrategicMemo[]>(SEED_MEMOS);
  const [emails, setEmails] = useState<GmailMessageItem[]>([]);

  // Personal Assistant, To-Do Reminders & Khata Book State (backed by Cloud SQL PostgreSQL when signed in)
  const [assistantTodos, setAssistantTodos] = useState<AssistantTodo[]>(SEED_ASSISTANT_TODOS);
  const [khataParties, setKhataParties] = useState<KhataParty[]>(SEED_KHATA_PARTIES);
  const [khataEntries, setKhataEntries] = useState<KhataEntry[]>(SEED_KHATA_ENTRIES);
  const [assistantMessages, setAssistantMessages] = useState<AssistantChatMessage[]>([
    {
      id: 'welcome-assistant',
      role: 'assistant',
      language: 'en',
      timestamp: 'Ready',
      content:
        'I am always ready to listen. Tap **Start Listening** to speak commands in English, Hindi, Hinglish, Marathi, Gujarati, or Tamil — I can add To-Do reminders, record **You Gave / You Got** Khata entries, check party balances, or look up live updates on Google Search.',
    },
  ]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = initAuth((authUser, token) => {
      setUser(authUser);
      setGmailToken(token);
    });
    return unsubscribe;
  }, []);

  // Ensure each view starts scrolled to the top cleanly
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeNav]);

  // Independent real-time heartbeat for Virtual CEO & Chartered Accountant live activity monitors
  useEffect(() => {
    const ceoTimer = setInterval(() => setLiveCeoTick((t) => t + 1), 4800);
    const caTimer = setInterval(() => setLiveCaTick((t) => t + 1), 5600);
    return () => {
      clearInterval(ceoTimer);
      clearInterval(caTimer);
    };
  }, []);

  // Load persisted Firestore + Cloud SQL PostgreSQL + UID-scoped localStorage data when signed in
  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      setHasCloudProfile(false);
      setNeedsBusinessSetup(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setSyncError(null);

        // Read UID-specific cached profile first as immediate fallback
        let cachedUidAccount: Partial<AccountIdentityProfile> | null = null;
        let cachedUidProfile: Partial<BusinessProfile> | null = null;
        try {
          const rawUid = localStorage.getItem(`vyapari_uid_${uid}`);
          if (rawUid) {
            const parsed = JSON.parse(rawUid) as {
              account?: Partial<AccountIdentityProfile>;
              profile?: Partial<BusinessProfile>;
            };
            cachedUidAccount = parsed.account ?? null;
            cachedUidProfile = parsed.profile ?? null;
          }
        } catch {
          // ignore local storage read errors
        }

        const [cloud, sqlRes] = await Promise.all([
          fetchWorkspaceData(uid).catch(() => ({
            profile: null,
            transactions: [],
            itrFilings: [],
            vaultDocuments: [],
            researchReports: [],
            strategicMemos: [],
          })),
          authFetch('/api/sql/workspace').catch(() => null),
        ]);
        if (cancelled) return;

        let cloudFirmName = '';
        if (cloud.profile) {
          cloudFirmName = cloud.profile.companyName || '';
          setProfile(cloud.profile);
          setHasCloudProfile(true);
        } else if (cachedUidProfile) {
          setProfile((prev) => ({ ...prev, ...cachedUidProfile }));
        }

        if (cloud.transactions.length > 0) setTransactions(cloud.transactions);
        if (cloud.itrFilings.length > 0) setItrFilings(cloud.itrFilings);
        if (cloud.vaultDocuments.length > 0) setVaultDocuments(cloud.vaultDocuments);
        if (cloud.researchReports.length > 0) setResearchReports(cloud.researchReports);
        if (cloud.strategicMemos.length > 0) setMemos(cloud.strategicMemos);

        let sqlAccount: AccountIdentityProfile | null = null;
        if (sqlRes && sqlRes.ok) {
          const sqlData = await sqlRes.json();
          if (cancelled) return;
          if (
            typeof sqlData.preferredLanguage === 'string' &&
            ['en', 'hi', 'hinglish', 'mr', 'gu', 'ta'].includes(sqlData.preferredLanguage)
          ) {
            setLanguage(sqlData.preferredLanguage as AppLanguage);
          }
          if (Array.isArray(sqlData.todos) && sqlData.todos.length > 0) {
            setAssistantTodos(sqlData.todos);
          }
          if (Array.isArray(sqlData.parties) && sqlData.parties.length > 0) {
            setKhataParties(sqlData.parties);
          }
          if (Array.isArray(sqlData.entries) && sqlData.entries.length > 0) {
            setKhataEntries(sqlData.entries);
          }
          if (Array.isArray(sqlData.messages) && sqlData.messages.length > 0) {
            setAssistantMessages(
              sqlData.messages.map((m: { id: number; role: string; content: string; language: string }) => ({
                id: `sql_${m.id}`,
                role: m.role === 'user' ? 'user' : 'assistant',
                content: m.content,
                language: m.language || 'en',
                timestamp: 'Synced',
              }))
            );
          }
          if (sqlData.accountProfile) {
            sqlAccount = sqlData.accountProfile as AccountIdentityProfile;
          }
          if (Array.isArray(sqlData.bills) && sqlData.bills.length > 0) {
            setSubmittedBills(sqlData.bills);
          }
          if (Array.isArray(sqlData.reports) && sqlData.reports.length > 0) {
            setDailyReports(sqlData.reports);
          }
        }

        const resolvedFirm =
          sqlAccount?.firmName?.trim() ||
          cachedUidAccount?.firmName?.trim() ||
          cloudFirmName.trim() ||
          '';
        const resolvedDomain =
          sqlAccount?.businessDomain?.trim() ||
          cachedUidAccount?.businessDomain?.trim() ||
          '';
        const resolvedField =
          sqlAccount?.businessField?.trim() ||
          cachedUidAccount?.businessField?.trim() ||
          '';
        const resolvedProducts =
          sqlAccount?.primaryProducts?.trim() ||
          cachedUidAccount?.primaryProducts?.trim() ||
          '';
        const resolvedPricing =
          sqlAccount?.currentPricingNotes?.trim() ||
          cachedUidAccount?.currentPricingNotes?.trim() ||
          '';
        const resolvedPhone =
          sqlAccount?.phoneNumber?.trim() ||
          cachedUidAccount?.phoneNumber?.trim() ||
          '';
        const resolvedEmail =
          sqlAccount?.accountEmail?.trim() ||
          cachedUidAccount?.accountEmail?.trim() ||
          user.email ||
          '';

        const isBrandNewAccount = !resolvedFirm && !resolvedDomain;
        setNeedsBusinessSetup(isBrandNewAccount);

        setAccountIdentity((prev) => ({
          ...prev,
          ...(cachedUidAccount ?? {}),
          ...(sqlAccount ?? {}),
          accountEmail: resolvedEmail,
          phoneNumber: resolvedPhone,
          firmName: resolvedFirm || prev.firmName,
          businessDomain: resolvedDomain,
          businessField: resolvedField,
          primaryProducts: resolvedProducts,
          currentPricingNotes: resolvedPricing,
        }));

        if (resolvedFirm) {
          setProfile((prev) => ({ ...prev, companyName: resolvedFirm }));
        }

        if (sqlAccount?.hideTrialPopup) {
          try {
            localStorage.setItem('sovereign_hide_trial_popup', 'true');
          } catch {
            // ignore storage errors
          }
          setTrialPopupOpen(false);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncError(err instanceof Error ? err.message : 'Unable to sync cloud workspace.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setSyncError(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setGmailToken(result.accessToken);
      const hiddenLocally = (() => {
        try {
          return localStorage.getItem('sovereign_hide_trial_popup') === 'true';
        } catch {
          return false;
        }
      })();
      if (!hiddenLocally && !accountIdentity.hideTrialPopup) {
        setTrialPopupOpen(true);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setGmailToken(null);
    setEmails([]);
  };

  // Live financial & compliance derivations
  const kpis = useMemo(
    () => calculateFinancialKPIs(transactions, profile.cashReserve),
    [transactions, profile.cashReserve]
  );

  const taxEvaluation = useMemo(
    () =>
      evaluateTaxAndCompliance({
        grossTurnover: kpis.totalRevenue,
        totalExpenses: kpis.totalExpenses,
        deductions80C: 150000,
        deductions80D: 50000,
        otherDeductions: 50000,
        entityType: profile.entityType,
        gstRegistered: profile.gstRegistered,
      }),
    [kpis.totalRevenue, kpis.totalExpenses, profile.entityType, profile.gstRegistered]
  );

  const estimatedAnnualTax =
    taxEvaluation.recommendedRegime === 'corporate'
      ? taxEvaluation.corporateTax
      : taxEvaluation.recommendedRegime === 'old'
      ? taxEvaluation.oldRegimeTax
      : taxEvaluation.newRegimeTax;

  const alerts = useMemo(
    () => buildRegulatoryAlerts(profile, kpis, '2026-12-10'),
    [profile, kpis]
  );

  const flaggedEmails = useMemo(
    () => emails.filter((m) => m.triage && m.triage.priority !== 'Standard'),
    [emails]
  );

  const khataSummary = useMemo(
    () => computeKhataBookSummary(khataParties, khataEntries),
    [khataParties, khataEntries]
  );

  const pendingTodos = useMemo(
    () => assistantTodos.filter((t) => t.status === 'pending'),
    [assistantTodos]
  );

  const dueReminderCount = useMemo(
    () => getActiveDueReminders(assistantTodos, Date.now()).length,
    [assistantTodos]
  );

  const liveCeoStatusText = useMemo(() => {
    const tasks = buildCeoLiveTasks({
      profile,
      kpis,
      vaultDocuments,
      flaggedEmails,
      khataSummary,
      pendingTodos,
    });
    return tasks.length > 0 ? tasks[liveCeoTick % tasks.length].headline : 'Monitoring strategy';
  }, [profile, kpis, vaultDocuments, flaggedEmails, khataSummary, pendingTodos, liveCeoTick]);

  const liveCaStatusText = useMemo(() => {
    const tasks = buildCaLiveTasks({
      kpis,
      estimatedTax: estimatedAnnualTax,
      alerts,
      vaultDocuments,
    });
    return tasks.length > 0 ? tasks[liveCaTick % tasks.length].headline : 'Auditing compliance';
  }, [kpis, estimatedAnnualTax, alerts, vaultDocuments, liveCaTick]);

  // Unified real-time context injected into Virtual CEO/CA Chat, Personal Assistant, Live Voice, Reply Drafter, and Deep Research
  const businessContext = useMemo(() => {
    const docLines = vaultDocuments
      .map(
        (d) =>
          `- [${d.fileName}] (${d.category}): ${d.summary}\n  Metrics: ${d.keyMetrics.join('; ')}\n  Risks: ${d.riskFlags.join('; ')}\n  Excerpt: ${d.extractedContent.slice(0, 1200)}`
      )
      .join('\n');

    const alertLines = alerts
      .map((a) => `- ${a.title} (${a.regulation}) due ${a.dueDate} (${a.daysRemaining}d left): ${a.recommendation}`)
      .join('\n');

    const mailLines =
      flaggedEmails.length > 0
        ? flaggedEmails
            .map(
              (m) =>
                `- [${m.triage?.priority} / ${m.triage?.category}] From: ${m.from} | Subject: ${m.subject} | Summary: ${m.triage?.executiveSummary}`
            )
            .join('\n')
        : 'No flagged Gmail items synced yet.';

    const khataLines = khataSummary.partySummaries
      .map((s) => `- ${s.party.name} (${s.party.accountType}): Net Balance ${formatINR(s.netBalance)}`)
      .join('\n');

    const todoLines = assistantTodos
      .filter((t) => t.status === 'pending')
      .slice(0, 10)
      .map((t) => `- ${t.title} (Due ${t.dueAt}, Priority: ${t.priority})`)
      .join('\n');

    const billsLines = submittedBills
      .slice(0, 12)
      .map(
        (b) =>
          `- [${b.billDate}] ${b.billType.toUpperCase()} · ${b.vendorName} (${b.category}): ${formatINR(b.amount)} (GST ${formatINR(b.gstAmount)})`
      )
      .join('\n');

    return `Company: ${profile.companyName} (${profile.entityType}, ${profile.fiscalYear}, GST Registered: ${profile.gstRegistered})
Business Domain: ${accountIdentity.businessDomain || 'Not specified'} | Field: ${accountIdentity.businessField || 'Not specified'} | Products: ${accountIdentity.primaryProducts || 'Not specified'} | Current Rates: ${accountIdentity.currentPricingNotes || 'Not specified'}
Cash Balance: ${formatINR(kpis.cashBalance)} | Opening Reserve: ${formatINR(profile.cashReserve)} | Monthly Burn: ${formatINR(kpis.monthlyBurnRate)} | Runway: ${kpis.runwayMonths} months
YTD Revenue: ${formatINR(kpis.totalRevenue)} | YTD Expenses: ${formatINR(kpis.totalExpenses)} | EBITDA: ${formatINR(kpis.ebitda)} (${kpis.ebitdaMarginPercent}%)
GST Output: ${formatINR(kpis.gstCollected)} | GST ITC: ${formatINR(kpis.gstInputCredit)} | Net GST Payable: ${formatINR(kpis.netGstPayable)}
TDS Receivable (26AS): ${formatINR(kpis.tdsReceivable)} | Vendor TDS Payable: ${formatINR(kpis.tdsDeducted)}
Estimated Annual Tax (${taxEvaluation.recommendedRegime.toUpperCase()}): ${formatINR(estimatedAnnualTax)} (Effective Rate: ${taxEvaluation.effectiveRatePercent}%)

RECENT SUBMITTED BILLS, RECEIPTS & INVOICES (${submittedBills.length} TOTAL):
${billsLines || 'None'}

KHATA BOOK SUMMARY (Receivable: ${formatINR(khataSummary.totalReceivable)}, Payable: ${formatINR(khataSummary.totalPayable)}, Cash/Bank: ${formatINR(khataSummary.cashAndBankBalance)}):
${khataLines}

PENDING PERSONAL ASSISTANT TO-DOS:
${todoLines || 'None'}

UPCOMING REGULATORY DEADLINES:
${alertLines}

INTERNAL DOCUMENT VAULT (${vaultDocuments.length} DOCUMENTS):
${docLines}

FLAGGED EXECUTIVE EMAILS:
${mailLines}`;
  }, [
    profile,
    accountIdentity,
    submittedBills,
    kpis,
    taxEvaluation,
    estimatedAnnualTax,
    alerts,
    vaultDocuments,
    flaggedEmails,
    khataSummary,
    assistantTodos,
  ]);

  // --- State + Firestore Mutation Handlers ---
  const handleUpdateProfile = async (next: BusinessProfile) => {
    setProfile(next);
    if (user?.uid) {
      await saveBusinessProfile(user.uid, next, hasCloudProfile);
      setHasCloudProfile(true);
    }
  };

  const handleAddTransaction = async (txInput: Omit<LedgerTransaction, 'id'>) => {
    const newTx: LedgerTransaction = { ...txInput, id: makeSafeDocId('tx') };
    setTransactions((prev) => [newTx, ...prev]);
    if (user?.uid) {
      await createTransactionDoc(user.uid, newTx);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    if (user?.uid && !id.startsWith('tx_seed_')) {
      await deleteTransactionDoc(id);
    }
  };

  const handleCreateFiling = async (filingInput: Omit<ItrFiling, 'id'>) => {
    const newFiling: ItrFiling = { ...filingInput, id: makeSafeDocId('itr') };
    setItrFilings((prev) => [newFiling, ...prev]);
    if (user?.uid) {
      await createItrFilingDoc(user.uid, newFiling);
    }
  };

  const handleAdvanceFilingStatus = async (filing: ItrFiling) => {
    const nextStatus: ItrFiling['status'] =
      filing.status === 'draft'
        ? 'in_review'
        : filing.status === 'in_review'
        ? 'ready'
        : 'filed';
    const ackNo =
      nextStatus === 'filed'
        ? `ACK-${Math.floor(100000000000 + Math.random() * 899999999999)}`
        : filing.acknowledgementNo ?? '';

    setItrFilings((prev) =>
      prev.map((f) =>
        f.id === filing.id ? { ...f, status: nextStatus, acknowledgementNo: ackNo } : f
      )
    );

    if (user?.uid && !filing.id.startsWith('itr_seed_')) {
      await updateItrFilingStatusDoc(filing.id, nextStatus, ackNo, filing.caNotes ?? '');
    }
  };

  const handleAddVaultDoc = async (docInput: Omit<VaultDocument, 'id' | 'uploadedAt'>) => {
    const newDoc: VaultDocument = {
      ...docInput,
      id: makeSafeDocId('doc'),
      uploadedAt: new Date().toISOString().slice(0, 10),
    };
    setVaultDocuments((prev) => [newDoc, ...prev]);
    if (user?.uid) {
      await createVaultDocumentDoc(user.uid, newDoc);
    }
  };

  const handleDeleteVaultDoc = async (id: string) => {
    setVaultDocuments((prev) => prev.filter((d) => d.id !== id));
    if (user?.uid && !id.startsWith('doc_seed_')) {
      await deleteVaultDocumentDoc(id);
    }
  };

  const handleSaveReport = async (repInput: Omit<ResearchReport, 'id' | 'createdAt'>) => {
    const newRep: ResearchReport = {
      ...repInput,
      id: makeSafeDocId('rep'),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setResearchReports((prev) => [newRep, ...prev]);
    if (user?.uid) {
      await createResearchReportDoc(user.uid, newRep);
    }
  };

  const handleSaveMemo = async (memoInput: Omit<StrategicMemo, 'id' | 'createdAt'>) => {
    const newMemo: StrategicMemo = {
      ...memoInput,
      id: makeSafeDocId('memo'),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setMemos((prev) => [newMemo, ...prev]);
    if (user?.uid) {
      await createStrategicMemoDoc(user.uid, newMemo);
    }
  };

  // --- Language Shifter & Cloud SQL Personal Assistant Handlers ---
  const handleChangeLanguage = async (nextLang: AppLanguage) => {
    setLanguage(nextLang);
    try {
      localStorage.setItem('sovereign_language', nextLang);
    } catch {
      // ignore storage restrictions
    }
    if (user?.uid) {
      try {
        await authFetch('/api/sql/language', {
          method: 'PUT',
          body: JSON.stringify({ language: nextLang }),
        });
      } catch {
        // non-blocking
      }
    }
  };

  const handleAddTodo = async (
    input: Omit<AssistantTodo, 'id' | 'status' | 'reminded'>
  ): Promise<AssistantTodo> => {
    let created: AssistantTodo = {
      ...input,
      id: Date.now() + Math.floor(Math.random() * 1000),
      status: 'pending',
      reminded: false,
    };
    if (user?.uid) {
      try {
        const res = await authFetch('/api/sql/todos', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.todo) created = data.todo;
        }
      } catch {
        // fallback to local state
      }
    }
    setAssistantTodos((prev) => [created, ...prev]);
    return created;
  };

  const handleToggleTodo = async (todo: AssistantTodo) => {
    const nextStatus = todo.status === 'done' ? 'pending' : 'done';
    setAssistantTodos((prev) =>
      prev.map((t) => (t.id === todo.id ? { ...t, status: nextStatus, reminded: nextStatus === 'done' } : t))
    );
    if (user?.uid && todo.id < 9000) {
      await authFetch(`/api/sql/todos/${todo.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, reminded: nextStatus === 'done' }),
      }).catch(() => {});
    }
  };

  const handleSnoozeTodo = async (todo: AssistantTodo, nextDueAt: string) => {
    setAssistantTodos((prev) =>
      prev.map((t) => (t.id === todo.id ? { ...t, dueAt: nextDueAt, reminded: false } : t))
    );
    if (user?.uid && todo.id < 9000) {
      await authFetch(`/api/sql/todos/${todo.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ dueAt: nextDueAt, reminded: false }),
      }).catch(() => {});
    }
  };

  const handleDeleteTodo = async (todoId: number) => {
    setAssistantTodos((prev) => prev.filter((t) => t.id !== todoId));
    if (user?.uid && todoId < 9000) {
      await authFetch(`/api/sql/todos/${todoId}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const handleAddKhataParty = async (input: Omit<KhataParty, 'id'>): Promise<KhataParty> => {
    let created: KhataParty = {
      ...input,
      id: Date.now() + Math.floor(Math.random() * 1000),
    };
    if (user?.uid) {
      try {
        const res = await authFetch('/api/sql/khata/parties', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.party) created = data.party;
        }
      } catch {
        // fallback to local state
      }
    }
    setKhataParties((prev) => [created, ...prev]);
    return created;
  };

  const handleDeleteKhataParty = async (partyId: number) => {
    setKhataParties((prev) => prev.filter((p) => p.id !== partyId));
    setKhataEntries((prev) => prev.filter((e) => e.partyId !== partyId));
    if (user?.uid && partyId < 8000) {
      await authFetch(`/api/sql/khata/parties/${partyId}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const handleAddKhataEntry = async (input: Omit<KhataEntry, 'id'>): Promise<KhataEntry> => {
    let created: KhataEntry = {
      ...input,
      id: Date.now() + Math.floor(Math.random() * 1000),
    };
    if (user?.uid && input.partyId < 8000) {
      try {
        const res = await authFetch('/api/sql/khata/entries', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.entry) created = data.entry;
        }
      } catch {
        // fallback to local state
      }
    }
    setKhataEntries((prev) => [created, ...prev]);
    return created;
  };

  const handleDeleteKhataEntry = async (entryId: number) => {
    setKhataEntries((prev) => prev.filter((e) => e.id !== entryId));
    if (user?.uid && entryId < 7000) {
      await authFetch(`/api/sql/khata/entries/${entryId}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const handleAppendAssistantMessage = async (
    msgInput: Omit<AssistantChatMessage, 'id' | 'timestamp'>
  ) => {
    const newMsg: AssistantChatMessage = {
      ...msgInput,
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setAssistantMessages((prev) => [...prev, newMsg]);
    if (user?.uid) {
      await authFetch('/api/sql/messages', {
        method: 'POST',
        body: JSON.stringify({
          role: msgInput.role,
          content: msgInput.content,
          language: msgInput.language,
        }),
      }).catch(() => {});
    }
  };

  // --- Account Identity (Email/Phone), Firm Details, Bills, Daily Reports & Trial Popup Handlers ---
  const persistAccountAndProfile = async (
    nextAccount: AccountIdentityProfile,
    nextProfile: BusinessProfile
  ) => {
    setAccountIdentity(nextAccount);
    setProfile(nextProfile);
    setNeedsBusinessSetup(false);

    try {
      const storageKey = buildAccountStorageKey(
        nextAccount.accountEmail,
        nextAccount.phoneNumber
      );
      localStorage.setItem('sovereign_active_account_key', storageKey);
      localStorage.setItem(storageKey, JSON.stringify(nextAccount));
      if (user?.uid) {
        localStorage.setItem(
          `vyapari_uid_${user.uid}`,
          JSON.stringify({ account: nextAccount, profile: nextProfile })
        );
      }
      if (nextAccount.hideTrialPopup) {
        localStorage.setItem('sovereign_hide_trial_popup', 'true');
      }
    } catch {
      // ignore storage errors
    }

    if (user?.uid) {
      const sqlRes = await authFetch('/api/sql/account-profile', {
        method: 'PUT',
        body: JSON.stringify(nextAccount),
      });
      if (!sqlRes.ok) {
        const errData = await sqlRes.json().catch(() => ({}));
        throw new Error(
          errData.error || 'Could not sync account details to cloud database.'
        );
      }
      try {
        await saveBusinessProfile(user.uid, nextProfile, hasCloudProfile);
        setHasCloudProfile(true);
      } catch {
        // Cloud SQL & localStorage already saved cleanly
      }
    }
  };

  const handleSaveAccountIdentity = async (next: AccountIdentityProfile) => {
    const nextProfile: BusinessProfile = {
      ...profile,
      companyName: next.firmName.trim() || profile.companyName,
    };
    await persistAccountAndProfile(next, nextProfile);
  };

  const handleSaveFirmAndAccount = async (
    nextAccount: AccountIdentityProfile,
    nextProfile: BusinessProfile
  ) => {
    await persistAccountAndProfile(nextAccount, nextProfile);
  };

  const handleDismissTrialPopup = (dontShowAgain: boolean, openGuideAfter = false) => {
    setTrialPopupOpen(false);
    if (openGuideAfter) {
      setGuideModalOpen(true);
    }
    if (dontShowAgain) {
      try {
        localStorage.setItem('sovereign_hide_trial_popup', 'true');
      } catch {
        // ignore storage errors
      }
      const updated = { ...accountIdentity, hideTrialPopup: true };
      setAccountIdentity(updated);
      if (user?.uid) {
        void authFetch('/api/sql/account-profile', {
          method: 'PUT',
          body: JSON.stringify({ hideTrialPopup: true }),
        }).catch(() => {});
      }
    }
  };

  const handleAddSubmittedBill = async (
    billInput: Omit<SubmittedBill, 'id'>
  ): Promise<SubmittedBill> => {
    let created: SubmittedBill = {
      ...billInput,
      id: Date.now() + Math.floor(Math.random() * 1000),
    };
    if (user?.uid) {
      try {
        const res = await authFetch('/api/sql/bills', {
          method: 'POST',
          body: JSON.stringify(billInput),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.bill) created = data.bill;
        }
      } catch {
        // fallback to local state
      }
    }
    setSubmittedBills((prev) => [created, ...prev]);
    return created;
  };

  const handleDeleteSubmittedBill = async (billId: number) => {
    setSubmittedBills((prev) => prev.filter((b) => b.id !== billId));
    if (user?.uid && billId < 6000) {
      await authFetch(`/api/sql/bills/${billId}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const handleCreateDailyReport = async (
    reportInput: Omit<DailyReportItem, 'id'>
  ): Promise<DailyReportItem> => {
    let created: DailyReportItem = {
      ...reportInput,
      id: Date.now() + Math.floor(Math.random() * 1000),
    };
    if (user?.uid) {
      try {
        const res = await authFetch('/api/sql/reports', {
          method: 'POST',
          body: JSON.stringify(reportInput),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.report) created = data.report;
        }
      } catch {
        // fallback to local state
      }
    }
    setDailyReports((prev) => [created, ...prev]);
    return created;
  };

  const handleLinkReportDrive = async (reportId: number, driveFileId: string) => {
    setDailyReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, driveFileId } : r))
    );
    if (user?.uid && reportId < 5000) {
      await authFetch(`/api/sql/reports/${reportId}/drive`, {
        method: 'PATCH',
        body: JSON.stringify({ driveFileId }),
      }).catch(() => {});
    }
  };

  const dict = getDictionary(language);
  const guideCopy = getGuideContent(language);
  const navItems = NAV_ICONS.map((item) => ({
    ...item,
    label: dict.nav[item.id],
  }));
  const activeNavMeta = navItems.find((n) => n.id === activeNav) ?? navItems[0];

  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex overflow-x-clip transition-colors">
      {/* Desktop Sidebar Navigation (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30">
        <div className="h-16 px-4 flex items-center border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveNav('executive')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap group"
          >
            <img
              src={vyapariLogo}
              alt="Vyapari Logo"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <span className="flex flex-col leading-tight">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">VYAPARI</span>
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Virtual CEO &amp; CA Desk</span>
            </span>
          </button>
        </div>

        <nav aria-label="Workspace Navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'assistant' && dueReminderCount > 0 && (
                  <span
                    className={`text-[10px] font-mono-num font-semibold px-1.5 py-0.5 rounded ${
                      active
                        ? 'bg-amber-400 text-slate-900'
                        : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {dueReminderCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-start justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{profile.companyName}</div>
              <div className="text-slate-500 dark:text-slate-400 font-mono-num mt-0.5 truncate">
                {accountIdentity.businessDomain || profile.fiscalYear}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditFirmModalOpen(true)}
              title="Edit Firm Name & Business Domain"
              aria-label="Edit Firm Name and Domain"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded hover:bg-teal-100 dark:hover:bg-teal-900/60 shrink-0"
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>Edit</span>
            </button>
          </div>
          {user ? (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate">{user.email}</span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label="Sign out"
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={isLoggingIn}
              className="gsi-material-button w-full"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn ? dict.signingIn : dict.signInGoogle}
                </span>
              </div>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative bg-white dark:bg-slate-900 w-72 max-w-[85vw] h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <img
                  src={vyapariLogo}
                  alt="Vyapari Logo"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">VYAPARI</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-600 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile Navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-md ${
                      active
                        ? 'bg-slate-900 dark:bg-teal-600 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean Top Bar: Breadcrumb on left, Live CEO/CA + Guide + Language + Theme + Voice CTA on right */}
        <header className="h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden 2xl:inline max-w-[140px] truncate">
                {profile.companyName}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden 2xl:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate sm:whitespace-nowrap sm:shrink-0">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Separate Live Virtual CEO & CA Status Icons (Desktop xl+) */}
            <div className="hidden xl:flex items-center gap-1.5 mr-1">
              <button
                type="button"
                onClick={() => {
                  setAdvisorRoleMode('ceo');
                  setActiveNav('executive');
                }}
                title={`Virtual CEO Live: ${liveCeoStatusText}`}
                aria-label={`Virtual CEO Live: ${liveCeoStatusText}`}
                className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-slate-400 dark:hover:border-slate-500 text-xs transition-colors max-w-[200px]"
              >
                <span className="relative w-5 h-5 rounded bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center shrink-0">
                  <Crown className="w-3 h-3 text-amber-300" aria-hidden="true" />
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 shrink-0">CEO</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{liveCeoStatusText}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAdvisorRoleMode('ca');
                  setActiveNav('executive');
                }}
                title={`Chartered Accountant Live: ${liveCaStatusText}`}
                aria-label={`Chartered Accountant Live: ${liveCaStatusText}`}
                className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-md border border-teal-200/80 dark:border-teal-800/80 bg-teal-50/50 dark:bg-teal-950/50 hover:border-teal-500 text-xs transition-colors max-w-[200px]"
              >
                <span className="relative w-5 h-5 rounded bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <Scale className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="font-semibold text-teal-900 dark:text-teal-200 shrink-0">CA</span>
                <span className="text-[11px] text-teal-800/80 dark:text-teal-300/80 truncate">{liveCaStatusText}</span>
              </button>
            </div>

            {dueReminderCount > 0 && activeNav !== 'assistant' && (
              <button
                type="button"
                onClick={() => setActiveNav('assistant')}
                aria-label={`${dueReminderCount} active reminders`}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/60 whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="font-mono-num">{dueReminderCount}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setGuideModalOpen(true)}
              aria-label="Open App Guide"
              title={guideCopy.title}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{guideCopy.buttonLabel}</span>
            </button>

            <div className="inline-flex items-center gap-1 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded-md px-2 py-1.5 shrink-0">
              <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
              <label htmlFor="global-language-shifter" className="sr-only">
                {dict.languageLabel}
              </label>
              <select
                id="global-language-shifter"
                value={language}
                onChange={(e) => void handleChangeLanguage(e.target.value as AppLanguage)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer pr-1"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center justify-center p-2 text-slate-600 dark:text-amber-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setVoiceModalOpen(true)}
              aria-label={dict.voiceAdvisor}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{dict.voiceAdvisor}</span>
            </button>
          </div>
        </header>

        {syncError && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 text-xs text-red-700 dark:text-rose-300 bg-red-50 dark:bg-rose-950/60 border border-red-200 dark:border-rose-800 rounded-md px-4 py-2.5">
            {syncError}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeNav === 'executive' && (
            <ExecutiveBriefView
              profile={profile}
              kpis={kpis}
              estimatedTax={estimatedAnnualTax}
              effectiveTaxRatePercent={taxEvaluation.effectiveRatePercent}
              alerts={alerts}
              vaultDocuments={vaultDocuments}
              flaggedEmails={flaggedEmails}
              khataSummary={khataSummary}
              pendingTodos={pendingTodos}
              memos={memos}
              businessContext={businessContext}
              onSaveMemo={handleSaveMemo}
              onNavigate={setActiveNav}
              onOpenVoiceAdvisor={() => setVoiceModalOpen(true)}
              language={language}
              preferredRoleMode={advisorRoleMode}
              onRoleModeChange={setAdvisorRoleMode}
              liveCeoTick={liveCeoTick}
              liveCaTick={liveCaTick}
              accountIdentity={accountIdentity}
              onSaveAccountIdentity={handleSaveAccountIdentity}
              onOpenEditFirm={() => setEditFirmModalOpen(true)}
              userEmail={user?.email ?? null}
              needsBusinessSetup={needsBusinessSetup}
            />
          )}

          {activeNav === 'reports' && (
            <DailyReportsBillsView
              language={language}
              accountIdentity={accountIdentity}
              onSaveAccountIdentity={handleSaveAccountIdentity}
              bills={submittedBills}
              onAddBill={handleAddSubmittedBill}
              onDeleteBill={handleDeleteSubmittedBill}
              reports={dailyReports}
              onCreateReport={handleCreateDailyReport}
              onLinkReportDrive={handleLinkReportDrive}
              transactions={transactions}
              khataEntries={khataEntries}
              khataSummary={khataSummary}
              pendingTodos={pendingTodos}
              businessContext={businessContext}
              workspaceToken={gmailToken}
              userEmail={user?.email ?? null}
              onSignIn={handleSignIn}
              isLoggingIn={isLoggingIn}
            />
          )}

          {activeNav === 'assistant' && (
            <PersonalAssistantView
              language={language}
              todos={assistantTodos}
              parties={khataParties}
              entries={khataEntries}
              messages={assistantMessages}
              businessContext={businessContext}
              onAddTodo={handleAddTodo}
              onToggleTodo={handleToggleTodo}
              onSnoozeTodo={handleSnoozeTodo}
              onDeleteTodo={handleDeleteTodo}
              onAddParty={handleAddKhataParty}
              onDeleteParty={handleDeleteKhataParty}
              onAddEntry={handleAddKhataEntry}
              onDeleteEntry={handleDeleteKhataEntry}
              onAppendMessage={handleAppendAssistantMessage}
              workspaceToken={gmailToken}
              userEmail={user?.email ?? null}
              onSignIn={handleSignIn}
              isLoggingIn={isLoggingIn}
            />
          )}

          {activeNav === 'finance' && (
            <FinanceLedgerView
              profile={profile}
              transactions={transactions}
              kpis={kpis}
              onAddTransaction={handleAddTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onUpdateProfile={handleUpdateProfile}
              isDark={theme === 'dark'}
            />
          )}

          {activeNav === 'itr' && (
            <ItrComplianceView
              profile={profile}
              kpis={kpis}
              filings={itrFilings}
              alerts={alerts}
              onCreateFiling={handleCreateFiling}
              onAdvanceFilingStatus={handleAdvanceFilingStatus}
              onUpdateProfile={handleUpdateProfile}
            />
          )}

          {activeNav === 'vault' && (
            <DocumentVaultView
              documents={vaultDocuments}
              onAddDocument={handleAddVaultDoc}
              onDeleteDocument={handleDeleteVaultDoc}
              workspaceToken={gmailToken}
              userEmail={user?.email ?? null}
              onSignIn={handleSignIn}
              isLoggingIn={isLoggingIn}
            />
          )}

          {activeNav === 'mail' && (
            <ExecutiveMailView
              gmailToken={gmailToken}
              userEmail={user?.email ?? null}
              businessContext={businessContext}
              emails={emails}
              onEmailsChange={setEmails}
              onSignIn={handleSignIn}
              isLoggingIn={isLoggingIn}
            />
          )}

          {activeNav === 'research' && (
            <DeepResearchView
              businessContext={businessContext}
              savedReports={researchReports}
              onSaveReport={handleSaveReport}
            />
          )}

          {activeNav === 'studio' && <VisualStudioView />}

          {activeNav === 'privacy' && (
            <PrivacySecurityView
              userEmail={user?.email ?? null}
              gmailConnected={Boolean(gmailToken)}
              cloudSynced={Boolean(user)}
              profile={profile}
              transactions={transactions}
              itrFilings={itrFilings}
              vaultDocuments={vaultDocuments}
              researchReports={researchReports}
              memos={memos}
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>

      <LiveVoiceModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        contextSummary={businessContext}
        language={language}
      />

      <TrialWelcomeModal
        open={trialPopupOpen}
        language={language}
        onChangeLanguage={(lang) => void handleChangeLanguage(lang)}
        onDismiss={(dontShow) => handleDismissTrialPopup(dontShow, false)}
        onOpenGuide={(dontShow) => handleDismissTrialPopup(dontShow, true)}
      />

      <AppGuideModal
        open={guideModalOpen}
        language={language}
        onChangeLanguage={(lang) => void handleChangeLanguage(lang)}
        onClose={() => setGuideModalOpen(false)}
      />

      <BusinessProfileModal
        open={editFirmModalOpen}
        onClose={() => setEditFirmModalOpen(false)}
        profile={profile}
        accountIdentity={accountIdentity}
        userEmail={user?.email ?? null}
        onSaveAll={handleSaveFirmAndAccount}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SovereignLedgerApp />
    </ErrorBoundary>
  );
}
