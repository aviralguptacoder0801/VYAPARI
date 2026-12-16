import React from 'react';
import { CheckCircle2, Download, KeyRound, Lock, LogOut, ShieldCheck } from 'lucide-react';
import type {
  BusinessProfile,
  ItrFiling,
  LedgerTransaction,
  ResearchReport,
  StrategicMemo,
  VaultDocument,
} from '../types';

interface Props {
  userEmail: string | null;
  gmailConnected: boolean;
  cloudSynced: boolean;
  profile: BusinessProfile;
  transactions: LedgerTransaction[];
  itrFilings: ItrFiling[];
  vaultDocuments: VaultDocument[];
  researchReports: ResearchReport[];
  memos: StrategicMemo[];
  onSignOut: () => Promise<void>;
}

const SAFEGUARDS = [
  {
    title: 'End-to-End Transport & Cloud At-Rest Encryption',
    detail:
      'All browser-to-server traffic, Gmail requests, and Firestore queries travel over TLS 1.3 HTTPS. Persisted records in Google Cloud Firestore are encrypted at rest with AES-256.',
  },
  {
    title: 'RAM-Only Google Workspace Token Isolation',
    detail:
      'Your Gmail, Google Drive, and Google Tasks access token is held strictly in volatile JavaScript memory while the tab is open. It is never written to localStorage, sessionStorage, cookies, or Firestore, and is wiped immediately when you sign out.',
  },
  {
    title: 'Zero Disk Persistence for Uploaded Financial Documents',
    detail:
      'Uploaded PDFs, Excel workbooks, Word contracts, and Google Drive imports are processed strictly in server RAM and discarded immediately after structured extraction—raw binary files are never saved to server disks or public buckets.',
  },
  {
    title: 'Strict Tenant-Isolated Database Security Rules',
    detail:
      'Every Firestore collection enforces verified Google identity (email_verified == true) and ownerId == request.auth.uid matching with default-deny catch-all rules and strict field validation. Blanket queries across users are mathematically blocked.',
  },
  {
    title: 'Human-in-the-Loop Confirmation for External Actions',
    detail:
      'Your Virtual CEO, CA, and Personal Assistant can never silently send emails, upload or trash Google Drive files, or modify Google Tasks. Every mutating Workspace API call requires your explicit confirmation click.',
  },
  {
    title: 'Server-Side AI Credential Boundary',
    detail:
      'All Gemini AI API calls execute strictly on the backend server—API credentials never enter the browser bundle.',
  },
];

export const PrivacySecurityView: React.FC<Props> = ({
  userEmail,
  gmailConnected,
  cloudSynced,
  profile,
  transactions,
  itrFilings,
  vaultDocuments,
  researchReports,
  memos,
  onSignOut,
}) => {
  const handleExportAllData = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      account: userEmail ?? 'Local Preview Session',
      profile,
      transactions,
      itrFilings,
      vaultDocuments,
      researchReports,
      strategicMemos: memos,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyapari-data-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 mb-1.5">
              <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400" />
              <h2 className="text-lg font-semibold">Data Encryption, Privacy &amp; Governance Center</h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Financial ledgers, ITR filings, corporate contracts, and executive correspondence require private-bank grade protection. Below are the active architectural safeguards protecting your data in VYAPARI.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportAllData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export My Data (JSON)
            </button>
            {userEmail && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-800/60 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out &amp; Wipe Token
              </button>
            )}
          </div>
        </div>

        {/* Active Session Posture */}
        <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5">
            <div className="text-slate-500 dark:text-slate-400">Identity &amp; Tenant Isolation</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100 truncate">
              {userEmail ? userEmail : 'Local Demo Mode (Not Signed In)'}
            </div>
            <div className="text-slate-500 dark:text-slate-400 mt-0.5">
              {cloudSynced ? 'Verified Google Auth · Private Firestore Rules Active' : 'Sign in with Google to sync encrypted cloud records'}
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5">
            <div className="text-slate-500 dark:text-slate-400">Workspace Token (Gmail · Drive · Tasks)</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              {gmailConnected ? 'Active in RAM Only' : 'Disconnected (Zero Tokens Held)'}
            </div>
            <div className="text-slate-500 dark:text-slate-400 mt-0.5">Never persisted to localStorage or server DB</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5">
            <div className="text-slate-500 dark:text-slate-400">Document Storage Policy</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              Structured Digest Only
            </div>
            <div className="text-slate-500 dark:text-slate-400 mt-0.5">{vaultDocuments.length} indexed records · 0 raw binaries on disk</div>
          </div>
        </div>
      </section>

      {/* Architectural Safeguards Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SAFEGUARDS.map((item) => (
          <div key={item.title} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">{item.detail}</p>
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};
