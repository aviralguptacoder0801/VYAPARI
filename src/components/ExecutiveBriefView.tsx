import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BookmarkCheck,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  Pencil,
  Play,
  Radar,
  Receipt,
  RefreshCw,
  RotateCcw,
  Scale,
  Send,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import type {
  AccountIdentityProfile,
  AdvisorRoleMode,
  AssistantTodo,
  BusinessProfile,
  ComplianceAlert,
  GmailMessageItem,
  GroundingSource,
  NavSection,
  StrategicMemo,
  VaultDocument,
} from '../types';
import { formatINR, type FinancialKPIs } from '../utils/financeEngine';
import type { KhataBookSummary } from '../utils/assistantEngine';
import {
  buildCaLiveTasks,
  buildCeoLiveTasks,
  simulateWhatIfScenario,
} from '../utils/liveAgentEngine';
import type { AppLanguage } from '../utils/i18n';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  roleMode: AdvisorRoleMode;
  sources?: GroundingSource[];
  notice?: string;
  timestamp: string;
}

type DashboardTab = 'chat' | 'ca_rules' | 'ceo_rates' | 'simulator';

interface Props {
  profile: BusinessProfile;
  kpis: FinancialKPIs;
  estimatedTax: number;
  effectiveTaxRatePercent: number;
  alerts: ComplianceAlert[];
  vaultDocuments: VaultDocument[];
  flaggedEmails: GmailMessageItem[];
  khataSummary: KhataBookSummary;
  pendingTodos: AssistantTodo[];
  memos: StrategicMemo[];
  businessContext: string;
  onSaveMemo: (memo: Omit<StrategicMemo, 'id' | 'createdAt'>) => Promise<void>;
  onNavigate: (section: NavSection) => void;
  onOpenVoiceAdvisor?: () => void;
  language: AppLanguage;
  preferredRoleMode?: AdvisorRoleMode;
  onRoleModeChange?: (mode: AdvisorRoleMode) => void;
  liveCeoTick: number;
  liveCaTick: number;
  accountIdentity: AccountIdentityProfile;
  onSaveAccountIdentity: (next: AccountIdentityProfile) => Promise<void>;
  onOpenEditFirm: () => void;
  userEmail: string | null;
  needsBusinessSetup?: boolean;
}

const QUICK_QUESTIONS = [
  'How much safe cash can I spend this month after taxes?',
  'Which tax or GST deadline needs my attention first?',
  'Check my Khata receivables and suggest who to follow up with.',
];

export const ExecutiveBriefView: React.FC<Props> = ({
  profile,
  kpis,
  estimatedTax,
  effectiveTaxRatePercent,
  alerts,
  vaultDocuments,
  flaggedEmails,
  khataSummary,
  pendingTodos,
  memos,
  businessContext,
  onSaveMemo,
  onNavigate,
  onOpenVoiceAdvisor,
  language,
  preferredRoleMode = 'dual',
  onRoleModeChange,
  liveCeoTick,
  liveCaTick,
  accountIdentity,
  onSaveAccountIdentity,
  onOpenEditFirm,
  userEmail,
  needsBusinessSetup = false,
}) => {
  const [activeTab, setActiveTab] = useState<DashboardTab>('chat');
  const [roleMode, setRoleMode] = useState<AdvisorRoleMode>(preferredRoleMode);
  const [useGoogleSearch, setUseGoogleSearch] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastPromptRef = useRef<{ text: string; role: AdvisorRoleMode } | null>(null);

  // Live agent activity controls
  const [ceoExpanded, setCeoExpanded] = useState(false);
  const [caExpanded, setCaExpanded] = useState(false);
  const [ceoManualOffset, setCeoManualOffset] = useState(0);
  const [caManualOffset, setCaManualOffset] = useState(0);
  const [expandedMemoId, setExpandedMemoId] = useState<string | null>(null);

  // Cash What-If Calculator sliders
  const [monthlyRevDelta, setMonthlyRevDelta] = useState(150000);
  const [monthlySpendDelta, setMonthlySpendDelta] = useState(100000);
  const [oneTimeInvestment, setOneTimeInvestment] = useState(1200000);

  // CA Live Govt Rules Radar state
  const [caWatchLoading, setCaWatchLoading] = useState(false);
  const [caWatchError, setCaWatchError] = useState<string | null>(null);
  const [caWatchResult, setCaWatchResult] = useState<{
    briefMarkdown: string;
    sources: GroundingSource[];
    checkedAt: string;
    notice?: string;
  } | null>(null);

  // CEO Domain & Online Market Rate Comparison state
  const [domainInput, setDomainInput] = useState(accountIdentity.businessDomain || '');
  const [fieldInput, setFieldInput] = useState(accountIdentity.businessField || '');
  const [productsInput, setProductsInput] = useState(accountIdentity.primaryProducts || '');
  const [pricingInput, setPricingInput] = useState(accountIdentity.currentPricingNotes || '');
  const [domainSaving, setDomainSaving] = useState(false);
  const [domainSavedMsg, setDomainSavedMsg] = useState<string | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [marketResult, setMarketResult] = useState<{
    analysisMarkdown: string;
    sources: GroundingSource[];
    generatedAt: string;
    notice?: string;
  } | null>(null);

  useEffect(() => {
    setDomainInput(accountIdentity.businessDomain || '');
    setFieldInput(accountIdentity.businessField || '');
    setProductsInput(accountIdentity.primaryProducts || '');
    setPricingInput(accountIdentity.currentPricingNotes || '');
  }, [
    accountIdentity.businessDomain,
    accountIdentity.businessField,
    accountIdentity.primaryProducts,
    accountIdentity.currentPricingNotes,
  ]);

  useEffect(() => {
    setRoleMode(preferredRoleMode);
  }, [preferredRoleMode]);

  const changeRoleMode = (mode: AdvisorRoleMode) => {
    setRoleMode(mode);
    onRoleModeChange?.(mode);
  };

  const ceoTasks = useMemo(
    () =>
      buildCeoLiveTasks({
        profile,
        kpis,
        vaultDocuments,
        flaggedEmails,
        khataSummary,
        pendingTodos,
      }),
    [profile, kpis, vaultDocuments, flaggedEmails, khataSummary, pendingTodos]
  );

  const caTasks = useMemo(
    () =>
      buildCaLiveTasks({
        kpis,
        estimatedTax,
        alerts,
        vaultDocuments,
      }),
    [kpis, estimatedTax, alerts, vaultDocuments]
  );

  const activeCeoIdx = ceoTasks.length > 0 ? (liveCeoTick + ceoManualOffset) % ceoTasks.length : 0;
  const activeCaIdx = caTasks.length > 0 ? (liveCaTick + caManualOffset) % caTasks.length : 0;
  const currentCeoTask = ceoTasks[activeCeoIdx] ?? ceoTasks[0];
  const currentCaTask = caTasks[activeCaIdx] ?? caTasks[0];

  const whatIf = useMemo(
    () =>
      simulateWhatIfScenario({
        currentCashBalance: kpis.cashBalance,
        currentMonthlyBurn: kpis.monthlyBurnRate,
        ytdRevenue: kpis.totalRevenue,
        ytdExpenses: kpis.totalExpenses,
        effectiveTaxRatePercent,
        monthlyRevenueDelta: monthlyRevDelta,
        monthlySpendDelta: monthlySpendDelta,
        oneTimeInvestment,
      }),
    [
      kpis.cashBalance,
      kpis.monthlyBurnRate,
      kpis.totalRevenue,
      kpis.totalExpenses,
      effectiveTaxRatePercent,
      monthlyRevDelta,
      monthlySpendDelta,
      oneTimeInvestment,
    ]
  );

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-brief',
      role: 'model',
      roleMode: 'dual',
      timestamp: 'Ready',
      content: `### Welcome to your VYAPARI Desk — ${profile.companyName}

Your Virtual CEO and Chartered Accountant are synced with your live cash ledger, Khata book, and upcoming Indian tax deadlines.

- **Cash in Hand**: ${formatINR(kpis.cashBalance)} (${kpis.runwayMonths} months runway)
- **Next Statutory Priority**: ${alerts[0] ? `${alerts[0].title} due ${alerts[0].dueDate}` : 'All deadlines clear'}

Pick a quick question below or ask anything about cash, profits, GST, or hiring.`,
    },
  ]);

  useEffect(() => {
    if ((messages.length > 1 || loading) && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages.length, loading]);

  const urgentAlerts = alerts.filter((a) => a.severity === 'critical' || a.severity === 'warning').slice(0, 3);

  const handleSend = async (customPrompt?: string, overrideRole?: AdvisorRoleMode, skipUserBubble = false) => {
    const text = (customPrompt ?? prompt).trim();
    if (!text || loading) return;

    const effectiveRole = overrideRole ?? roleMode;
    if (overrideRole && overrideRole !== roleMode) {
      changeRoleMode(overrideRole);
    }
    setActiveTab('chat');
    lastPromptRef.current = { text, role: effectiveRole };

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
      roleMode: effectiveRole,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextMessages = skipUserBubble ? messages : [...messages, userMsg];
    if (!skipUserBubble) {
      setMessages(nextMessages);
    }
    if (!customPrompt) setPrompt('');
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/advisor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          roleMode: effectiveRole,
          language,
          useGoogleSearch,
          history: nextMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          businessContext: businessContext.slice(0, 14000),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Advisor request failed.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          content: data.text || 'No response generated.',
          roleMode: effectiveRole,
          sources: Array.isArray(data.sources) && data.sources.length > 0 ? data.sources : undefined,
          notice: typeof data.notice === 'string' && data.notice.trim() ? data.notice.trim() : undefined,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach advisor service.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckCaGovtRules = async () => {
    if (caWatchLoading) return;
    setCaWatchLoading(true);
    setCaWatchError(null);
    try {
      const res = await fetch('/api/ca/regulatory-watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firmName: accountIdentity.firmName || profile.companyName,
          entityType: profile.entityType,
          businessDomain: domainInput || accountIdentity.businessDomain,
          gstRegistered: profile.gstRegistered,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to check live government regulatory updates.');
      }
      setCaWatchResult({
        briefMarkdown: data.briefMarkdown || 'No updates returned.',
        sources: Array.isArray(data.sources) ? data.sources : [],
        checkedAt: data.checkedAt || new Date().toISOString(),
        notice: typeof data.notice === 'string' && data.notice.trim() ? data.notice.trim() : undefined,
      });
    } catch (err) {
      setCaWatchError(err instanceof Error ? err.message : 'Regulatory check failed.');
    } finally {
      setCaWatchLoading(false);
    }
  };

  const handleSaveBusinessDomain = async () => {
    setDomainSavedMsg(null);
    setMarketError(null);
    setDomainSaving(true);
    try {
      await onSaveAccountIdentity({
        ...accountIdentity,
        accountEmail: accountIdentity.accountEmail || userEmail || '',
        firmName: accountIdentity.firmName || profile.companyName,
        businessDomain: domainInput.trim(),
        businessField: fieldInput.trim(),
        primaryProducts: productsInput.trim(),
        currentPricingNotes: pricingInput.trim(),
      });
      setDomainSavedMsg('Business domain & pricing saved to your account.');
    } catch (err) {
      setMarketError(err instanceof Error ? err.message : 'Unable to save business domain.');
    } finally {
      setDomainSaving(false);
    }
  };

  const runMarketComparison = async () => {
    if (marketLoading) return;
    if (!domainInput.trim() && !productsInput.trim()) {
      setMarketError('Enter your working domain or products so your CEO can compare online rates.');
      return;
    }

    setMarketLoading(true);
    setMarketError(null);
    setDomainSavedMsg(null);
    try {
      await onSaveAccountIdentity({
        ...accountIdentity,
        accountEmail: accountIdentity.accountEmail || userEmail || '',
        firmName: accountIdentity.firmName || profile.companyName,
        businessDomain: domainInput.trim(),
        businessField: fieldInput.trim(),
        primaryProducts: productsInput.trim(),
        currentPricingNotes: pricingInput.trim(),
      });

      const res = await fetch('/api/ceo/market-compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firmName: accountIdentity.firmName || profile.companyName,
          businessDomain: domainInput.trim(),
          businessField: fieldInput.trim(),
          primaryProducts: productsInput.trim(),
          currentPricingNotes: pricingInput.trim(),
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to compare online market rates.');
      }
      setMarketResult({
        analysisMarkdown: data.analysisMarkdown || 'No market comparison returned.',
        sources: Array.isArray(data.sources) ? data.sources : [],
        generatedAt: data.generatedAt || new Date().toISOString(),
        notice: typeof data.notice === 'string' && data.notice.trim() ? data.notice.trim() : undefined,
      });
    } catch (err) {
      setMarketError(err instanceof Error ? err.message : 'Market rate comparison failed.');
    } finally {
      setMarketLoading(false);
    }
  };

  const handleCompareOnlineMarkets = async (e: React.FormEvent) => {
    e.preventDefault();
    await runMarketComparison();
  };

  const handlePinMemo = async (msgIndex: number) => {
    const modelMsg = messages[msgIndex];
    const prevUser = messages[msgIndex - 1];
    if (!modelMsg || modelMsg.role !== 'model') return;
    await onSaveMemo({
      title: (prevUser?.content || 'Executive Advisory Brief').slice(0, 120),
      roleMode: modelMsg.roleMode,
      prompt: prevUser?.content || 'Executive inquiry',
      responseMarkdown: modelMsg.content,
    });
  };

  const ceoWorking = loading && (roleMode === 'ceo' || roleMode === 'dual');
  const caWorking = loading && (roleMode === 'ca' || roleMode === 'dual');

  return (
    <div className="space-y-5">
      {/* 1. YOUR BUSINESS STRIP — Always-visible Firm Name, Domain & 1-Click Edit Button */}
      <section
        aria-label="Your Business Profile Summary"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {profile.companyName}
              </h2>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                · {profile.entityType.replace('_', ' ').toUpperCase()}
              </span>
              {profile.gstRegistered && (
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  · GST Active
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {accountIdentity.businessDomain
                ? `${accountIdentity.businessDomain}${accountIdentity.businessField ? ` · ${accountIdentity.businessField}` : ''}`
                : 'No working domain set yet — add your industry & products for market rate checks.'}
            </p>
            {needsBusinessSetup && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400 mt-1">
                New login detected — click Edit Firm &amp; Domain to set your own company name &amp; industry.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenEditFirm}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          Edit Firm &amp; Domain
        </button>
      </section>

      {/* QUICK CONVENIENCE ACTION DOCK */}
      <section aria-label="Quick Actions" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500 dark:hover:border-teal-500 text-left transition-colors group"
        >
          <span className="w-8 h-8 rounded-md bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">AI Helper &amp; Khata</span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">Voice, Udhar &amp; Tasks</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => (onOpenVoiceAdvisor ? onOpenVoiceAdvisor() : onNavigate('assistant'))}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500 dark:hover:border-teal-500 text-left transition-colors group"
        >
          <span className="w-8 h-8 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <Mic className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">Voice Advisor</span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">Speak in 6 languages</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500 dark:hover:border-teal-500 text-left transition-colors group"
        >
          <span className="w-8 h-8 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">Submit Bill / Receipt</span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">Scan photo or invoice</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500 dark:hover:border-teal-500 text-left transition-colors group"
        >
          <span className="w-8 h-8 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">Daily Reports</span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">Auto-saved folder</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('itr')}
          className="col-span-2 sm:col-span-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500 dark:hover:border-teal-500 text-left transition-colors group"
        >
          <span className="w-8 h-8 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">ITR &amp; GST Filing</span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">Tax &amp; compliance check</span>
          </span>
        </button>
      </section>

      {/* 2. FOUR PLAIN-ENGLISH BUSINESS NUMBERS */}
      <section aria-label="Key Business Numbers" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 rounded-lg p-4 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Cash in Hand</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
            {formatINR(kpis.cashBalance, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {kpis.runwayMonths} months runway left
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 rounded-lg p-4 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Sales &amp; Profit</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
            {formatINR(kpis.totalRevenue, true)}
          </div>
          <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            Profit {formatINR(kpis.ebitda, true)} ({kpis.ebitdaMarginPercent}%)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('itr')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 rounded-lg p-4 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Tax &amp; GST Due</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-400" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
            {formatINR(estimatedTax, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Net GST due {formatINR(kpis.netGstPayable, true)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 rounded-lg p-4 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Khata to Collect</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
            {formatINR(khataSummary.totalReceivable, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {pendingTodos.length} pending tasks
          </div>
        </button>
      </section>

      {/* 3. LIVE VIRTUAL CEO & CHARTERED ACCOUNTANT CARDS (COMPACT & CLEAR) */}
      <section aria-label="Live Virtual CEO and Chartered Accountant" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Virtual CEO Card */}
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-10 h-10 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-700 text-amber-300 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Virtual CEO</h3>
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    · {ceoWorking ? 'Working' : 'Live'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Watches cash, profits &amp; online market prices
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setCeoManualOffset((v) => v + 1)}
                aria-label="Next CEO live check"
                title="Next live check"
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCeoExpanded((v) => !v)}
                aria-expanded={ceoExpanded}
                aria-label="Toggle CEO activity queue"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <Activity className="w-3 h-3" />
                {ceoExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {currentCeoTask && (
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-md px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                {ceoWorking ? 'Preparing CEO advice...' : currentCeoTask.headline}
              </span>
              <span className="text-[11px] font-mono-num font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 shrink-0">
                {currentCeoTask.metricBadge}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => currentCeoTask && void handleSend(currentCeoTask.promptForAgent, 'ceo')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              Ask CEO
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ceo_rates')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Compare Market Rates
            </button>
          </div>

          {ceoExpanded && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1.5">
              {ceoTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSend(task.promptForAgent, 'ceo')}
                  className="w-full text-left px-3 py-2 rounded border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{task.headline}</span>
                  <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 shrink-0">Ask →</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Chartered Accountant Card */}
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-10 h-10 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Scale className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Chartered Accountant (CA)</h3>
                  <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap shrink-0">
                    · {caWorking ? 'Auditing' : 'Live'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Watches GST, ITR, TDS &amp; new govt rule alerts
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setCaManualOffset((v) => v + 1)}
                aria-label="Next CA live check"
                title="Next live audit check"
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCaExpanded((v) => !v)}
                aria-expanded={caExpanded}
                aria-label="Toggle CA audit queue"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <Activity className="w-3 h-3" />
                {caExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {currentCaTask && (
            <div className="bg-teal-50/50 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-800/70 rounded-md px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                {caWorking ? 'Auditing tax & compliance rules...' : currentCaTask.headline}
              </span>
              <span className="text-[11px] font-mono-num font-semibold text-teal-900 dark:text-teal-200 bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 rounded px-2 py-0.5 shrink-0">
                {currentCaTask.metricBadge}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => currentCaTask && void handleSend(currentCaTask.promptForAgent, 'ca')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 dark:bg-teal-600 text-white rounded-md hover:bg-teal-800 dark:hover:bg-teal-500 disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              Ask CA
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ca_rules')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/60"
            >
              <Radar className="w-3.5 h-3.5" />
              Check Govt Rules
            </button>
          </div>

          {caExpanded && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1.5">
              {caTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSend(task.promptForAgent, 'ca')}
                  className="w-full text-left px-3 py-2 rounded border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{task.headline}</span>
                  <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 shrink-0">Audit →</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. CLEAN 4-TAB WORKSPACE (ONE FOCUSED TASK AT A TIME) */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Dashboard Workspace Tools"
          className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5"
        >
          {([
            ['chat', 'Ask CEO & CA', MessageSquare],
            ['ca_rules', 'CA Govt Rules Radar', Radar],
            ['ceo_rates', 'CEO Market Rate Compare', TrendingUp],
            ['simulator', 'Cash What-If Calculator', SlidersHorizontal],
          ] as const).map(([tabId, label, Icon]) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={activeTab === tabId}
              onClick={() => setActiveTab(tabId)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === tabId
                  ? 'bg-slate-900 dark:bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: ASK CEO & CA (DEFAULT) */}
        {activeTab === 'chat' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Advisor Chat Console (8 cols) */}
            <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden min-w-0">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ask Your CEO &amp; CA</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Answers use your real cash, Khata, bills, and tax data.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex bg-slate-100 dark:bg-slate-800 rounded-md p-0.5 text-xs">
                    {([
                      ['dual', 'Both'],
                      ['ceo', 'CEO'],
                      ['ca', 'CA'],
                    ] as const).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => changeRoleMode(m)}
                        className={`px-2.5 py-1 rounded font-medium transition-colors ${
                          roleMode === m
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useGoogleSearch}
                      onChange={(e) => setUseGoogleSearch(e.target.checked)}
                      className="rounded accent-teal-600"
                    />
                    <span>Web Search</span>
                  </label>
                </div>
              </div>

              <div ref={chatContainerRef} className="p-4 sm:p-5 space-y-4 max-h-[430px] overflow-y-auto bg-[#FAFAF8] dark:bg-slate-950/70">
                {messages.map((msg, idx) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg p-4 border ${
                      msg.role === 'user'
                        ? 'bg-slate-900 dark:bg-teal-700 text-white border-slate-900 dark:border-teal-600 ml-6 sm:ml-14'
                        : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px]">
                      <span className={msg.role === 'user' ? 'text-slate-300 dark:text-teal-100' : 'text-slate-500 dark:text-slate-400 font-medium'}>
                        {msg.role === 'user'
                          ? 'You'
                          : msg.roleMode === 'ca'
                          ? 'Chartered Accountant (CA)'
                          : msg.roleMode === 'ceo'
                          ? 'Virtual CEO'
                          : 'Virtual CEO + CA'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 dark:text-slate-500">
                          {msg.timestamp}
                        </span>
                        {msg.role === 'model' && idx > 0 && (
                          <button
                            type="button"
                            onClick={() => void handlePinMemo(idx)}
                            title="Save to Board Memos"
                            className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {msg.role === 'user' ? (
                      <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <div className="executive-prose text-sm overflow-x-auto">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                      </div>
                    )}

                    {msg.notice && (
                      <div className="mt-2.5 px-2.5 py-1.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300">
                        {msg.notice}
                      </div>
                    )}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
                        {msg.sources.slice(0, 4).map((s, sIdx) => (
                          <a
                            key={sIdx}
                            href={s.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded px-2 py-0.5 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[180px]">{s.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {loading && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 rounded-lg p-3.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                  >
                    <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                    <span>Preparing your business brief...</span>
                  </div>
                )}

                {error && (
                  <div className="bg-red-50 dark:bg-rose-950/60 border border-red-200 dark:border-rose-800 rounded-lg p-3 text-xs text-red-700 dark:text-rose-300 flex items-center justify-between gap-2">
                    <span className="min-w-0">{error}</span>
                    {lastPromptRef.current && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          const prev = lastPromptRef.current;
                          if (prev) void handleSend(prev.text, prev.role, true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-rose-700 text-white rounded hover:bg-rose-800 shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Retry
                      </button>
                    )}
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={loading}
                      onClick={() => void handleSend(q)}
                      className="text-[11px] px-2.5 py-1 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-md transition-colors text-left"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ask about cash, GST, taxes, bills, or strategy..."
                    className="flex-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="submit"
                    disabled={loading || !prompt.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </form>
              </div>
            </section>

            {/* Right Rail: Upcoming Deadlines & Saved Memos (4 cols) */}
            <aside className="lg:col-span-4 space-y-4 min-w-0">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Upcoming Deadlines</h3>
                  <button
                    type="button"
                    onClick={() => onNavigate('itr')}
                    className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Open ITR →
                  </button>
                </div>
                <div className="space-y-2.5">
                  {urgentAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="p-3 rounded-md bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{alert.title}</span>
                        <span className="text-[11px] font-mono-num font-semibold text-amber-800 dark:text-amber-300 shrink-0">
                          {alert.daysRemaining}d left
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Due {alert.dueDate} · {alert.recommendation}
                      </p>
                    </div>
                  ))}
                  {urgentAlerts.length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">All upcoming compliance deadlines look good.</p>
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Saved Advisory Memos</h3>
                <div className="space-y-2">
                  {memos.slice(0, 4).map((memo) => {
                    const isOpen = expandedMemoId === memo.id;
                    return (
                      <div key={memo.id} className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setExpandedMemoId(isOpen ? null : memo.id)}
                          className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{memo.title}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{memo.createdAt}</div>
                          </div>
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                        </button>
                        {isOpen && (
                          <div className="px-3 pb-3 pt-1 border-t border-slate-100 dark:border-slate-800 executive-prose text-xs overflow-x-auto">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{memo.responseMarkdown}</ReactMarkdown>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2: CA GOVT RULES RADAR */}
        {activeTab === 'ca_rules' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  CA Live Government Rules &amp; Circulars Radar
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Scans live Indian GST Council, CBDT Income Tax, TDS, MSME 43B(h), and MCA updates tailored to{' '}
                  <strong className="text-slate-900 dark:text-slate-200">{profile.companyName}</strong> ({accountIdentity.businessDomain || 'General Business'}).
                </p>
              </div>
              <button
                type="button"
                disabled={caWatchLoading}
                onClick={() => void handleCheckCaGovtRules()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 dark:bg-teal-600 text-white rounded-md hover:bg-teal-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap self-start sm:self-center"
              >
                {caWatchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                {caWatchLoading ? 'Scanning Govt Updates...' : 'Scan Live Govt Rules Now'}
              </button>
            </div>

            {caWatchError && (
              <div className="bg-red-50 dark:bg-rose-950/60 border border-red-200 dark:border-rose-800 rounded-md px-3.5 py-2.5 text-xs text-red-700 dark:text-rose-300 flex items-center justify-between gap-2">
                <span>{caWatchError}</span>
                <button
                  type="button"
                  disabled={caWatchLoading}
                  onClick={() => void handleCheckCaGovtRules()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-rose-700 text-white rounded hover:bg-rose-800 shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retry
                </button>
              </div>
            )}

            {caWatchResult ? (
              <div className="bg-teal-50/40 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/70 rounded-lg p-4 space-y-3">
                {caWatchResult.notice && (
                  <div className="px-2.5 py-1.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                    {caWatchResult.notice}
                  </div>
                )}
                <div className="executive-prose text-sm overflow-x-auto">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{caWatchResult.briefMarkdown}</ReactMarkdown>
                </div>
                {caWatchResult.sources.length > 0 && (
                  <div className="pt-2 border-t border-teal-200/60 dark:border-teal-800/60 flex flex-wrap gap-2">
                    {caWatchResult.sources.slice(0, 5).map((src, idx) => (
                      <a
                        key={idx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-teal-800 dark:text-teal-300 hover:underline bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 rounded px-2.5 py-1"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[220px]">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {alerts.slice(0, 3).map((alert) => (
                  <div key={alert.id} className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>{alert.title}</span>
                    </div>
                    <div className="text-[11px] font-mono-num text-teal-800 dark:text-teal-300">
                      Due {alert.dueDate} ({alert.daysRemaining} days left)
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{alert.recommendation}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: CEO MARKET RATE COMPARE */}
        {activeTab === 'ceo_rates' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Virtual CEO · Compare Your Rates in Online Markets
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Update your working domain, products, and current rates — your CEO will benchmark live Indian online pricing.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenEditFirm}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline self-start sm:self-center"
              >
                Edit full firm profile →
              </button>
            </div>

            <form onSubmit={(e) => void handleCompareOnlineMarkets(e)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ceo-domain-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Working Domain / Industry
                  </label>
                  <input
                    id="ceo-domain-input"
                    type="text"
                    value={domainInput}
                    onChange={(e) => setDomainInput(e.target.value)}
                    placeholder="e.g., Wholesale Textiles, Electronics, B2B SaaS"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ceo-field-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Specific Field / Market
                  </label>
                  <input
                    id="ceo-field-input"
                    type="text"
                    value={fieldInput}
                    onChange={(e) => setFieldInput(e.target.value)}
                    placeholder="e.g., Retail Distribution, D2C Apparel"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ceo-products-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Products / Services
                  </label>
                  <input
                    id="ceo-products-input"
                    type="text"
                    value={productsInput}
                    onChange={(e) => setProductsInput(e.target.value)}
                    placeholder="e.g., Cotton Shirts, LED Panels, Annual AMC"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ceo-pricing-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Your Current Rates
                  </label>
                  <input
                    id="ceo-pricing-input"
                    type="text"
                    value={pricingInput}
                    onChange={(e) => setPricingInput(e.target.value)}
                    placeholder="e.g., ₹450/unit wholesale or ₹25,000/mo"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={marketLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50"
                >
                  {marketLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <TrendingUp className="w-3.5 h-3.5" />}
                  {marketLoading ? 'Comparing Live Online Rates...' : 'Compare Online Market Rates'}
                </button>
                <button
                  type="button"
                  disabled={domainSaving}
                  onClick={() => void handleSaveBusinessDomain()}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
                >
                  {domainSaving ? 'Saving...' : 'Save Domain Only'}
                </button>
              </div>
            </form>

            {domainSavedMsg && (
              <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{domainSavedMsg}</span>
              </div>
            )}
            {marketError && (
              <div className="bg-red-50 dark:bg-rose-950/60 border border-red-200 dark:border-rose-800 rounded-md px-3.5 py-2 text-xs text-red-700 dark:text-rose-300 flex items-center justify-between gap-2">
                <span>{marketError}</span>
                <button
                  type="button"
                  disabled={marketLoading}
                  onClick={() => void runMarketComparison()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-rose-700 text-white rounded hover:bg-rose-800 shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retry
                </button>
              </div>
            )}

            {marketResult && (
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-3">
                {marketResult.notice && (
                  <div className="px-2.5 py-1.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                    {marketResult.notice}
                  </div>
                )}
                <div className="executive-prose text-sm overflow-x-auto">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{marketResult.analysisMarkdown}</ReactMarkdown>
                </div>
                {marketResult.sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap gap-2">
                    {marketResult.sources.slice(0, 5).map((src, idx) => (
                      <a
                        key={idx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-teal-300 hover:underline bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[220px]">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: CASH WHAT-IF CALCULATOR */}
        {activeTab === 'simulator' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Cash &amp; Tax What-If Calculator</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Move the sliders to test hiring, extra sales, or a big purchase before you spend money.
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  void handleSend(
                    `Review my What-If plan: +${formatINR(monthlyRevDelta)}/mo extra sales, +${formatINR(monthlySpendDelta)}/mo extra spending, and ${formatINR(oneTimeInvestment)} one-time purchase. Projected cash is ${formatINR(whatIf.projectedCashAfterInvestment)} (${whatIf.projectedRunwayMonths} months runway). Should I go ahead?`,
                    'dual'
                  )
                }
                className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap self-start sm:self-center"
              >
                Ask CEO + CA About This Plan
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="sim-rev-slider" className="font-medium text-slate-700 dark:text-slate-300">
                    Extra Monthly Sales
                  </label>
                  <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                    +{formatINR(monthlyRevDelta, true)}/mo
                  </span>
                </div>
                <input
                  id="sim-rev-slider"
                  type="range"
                  min={0}
                  max={1000000}
                  step={25000}
                  value={monthlyRevDelta}
                  onChange={(e) => setMonthlyRevDelta(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="sim-spend-slider" className="font-medium text-slate-700 dark:text-slate-300">
                    Extra Monthly Hiring / Costs
                  </label>
                  <span className="font-mono-num font-semibold text-rose-700 dark:text-rose-400">
                    +{formatINR(monthlySpendDelta, true)}/mo
                  </span>
                </div>
                <input
                  id="sim-spend-slider"
                  type="range"
                  min={0}
                  max={800000}
                  step={25000}
                  value={monthlySpendDelta}
                  onChange={(e) => setMonthlySpendDelta(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="sim-capex-slider" className="font-medium text-slate-700 dark:text-slate-300">
                    One-Time Purchase / Investment
                  </label>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                    {formatINR(oneTimeInvestment, true)}
                  </span>
                </div>
                <input
                  id="sim-capex-slider"
                  type="range"
                  min={0}
                  max={7500000}
                  step={100000}
                  value={oneTimeInvestment}
                  onChange={(e) => setOneTimeInvestment(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="bg-slate-50 dark:bg-slate-800/70 rounded-md p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Cash Left After Purchase</div>
                <div className="text-base font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatINR(whatIf.projectedCashAfterInvestment, true)}
                </div>
                <div className={`text-[11px] font-medium mt-0.5 ${whatIf.reserveFloorSafe ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                  {whatIf.reserveFloorSafe ? 'Safe reserve level' : 'Below ₹45L safe reserve'}
                </div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/70 rounded-md p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">New Cash Runway</div>
                <div className="text-base font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {whatIf.projectedRunwayMonths} months
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Spend {formatINR(whatIf.projectedMonthlyBurn, true)}/mo
                </div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/70 rounded-md p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Estimated Yearly Profit</div>
                <div className="text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {formatINR(whatIf.projectedAnnualizedEbitda, true)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Next 12 months</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/70 rounded-md p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Estimated Yearly Tax</div>
                <div className="text-base font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatINR(whatIf.projectedAnnualTax, true)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  ~{effectiveTaxRatePercent}% effective rate
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
