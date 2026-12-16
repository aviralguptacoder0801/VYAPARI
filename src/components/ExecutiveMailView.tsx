import React, { useEffect, useState } from 'react';
import {
  Archive,
  AlertCircle,
  Lock,
  Mail,
  PenSquare,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { GmailMessageItem, MailTriageResult } from '../types';
import {
  archiveGmailMessage,
  fetchGmailMessages,
  sendGmailMessage,
  trashGmailMessage,
} from '../services/gmail';

interface Props {
  gmailToken: string | null;
  userEmail: string | null;
  businessContext: string;
  emails: GmailMessageItem[];
  onEmailsChange: (emails: GmailMessageItem[]) => void;
  onSignIn: () => Promise<void>;
  isLoggingIn: boolean;
}

type PendingAction =
  | { type: 'send'; to: string; subject: string; body: string; threadId?: string }
  | { type: 'archive'; message: GmailMessageItem }
  | { type: 'trash'; message: GmailMessageItem };

export const ExecutiveMailView: React.FC<Props> = ({
  gmailToken,
  userEmail,
  businessContext,
  emails,
  onEmailsChange,
  onSignIn,
  isLoggingIn,
}) => {
  const [selectedId, setSelectedId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [triaging, setTriaging] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Compose / Reply drawer state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeThreadId, setComposeThreadId] = useState<string | undefined>(undefined);
  const [replyInstruction, setReplyInstruction] = useState('');

  // Mandatory explicit confirmation dialog for all mutating Gmail actions
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [executingAction, setExecutingAction] = useState(false);

  const selectedMail = emails.find((e) => e.id === selectedId) ?? emails[0] ?? null;

  const loadInbox = async (q = searchQuery) => {
    if (!gmailToken) return;
    setLoadingInbox(true);
    setError(null);
    setNotice(null);
    try {
      const list = await fetchGmailMessages(gmailToken, q, 15);
      onEmailsChange(list);
      if (list.length > 0) setSelectedId(list[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch Gmail messages.');
    } finally {
      setLoadingInbox(false);
    }
  };

  useEffect(() => {
    if (gmailToken && emails.length === 0) {
      void loadInbox('');
    }
  }, [gmailToken]);

  const handleRunTriage = async () => {
    if (emails.length === 0 || triaging) return;
    setTriaging(true);
    setError(null);
    try {
      const res = await fetch('/api/mail/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emails: emails.map((m) => ({
            id: m.id,
            from: m.from,
            subject: m.subject,
            snippet: m.snippet,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Mail triage failed.');

      const map = new Map<string, MailTriageResult>();
      for (const item of data.results ?? []) {
        map.set(item.id, item);
      }

      const updated = emails.map((m) => ({
        ...m,
        triage: map.get(m.id) ?? m.triage,
      }));
      onEmailsChange(updated);
      setNotice('Executive Mail Triage complete — urgent CEO and CA items are flagged.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to triage emails.');
    } finally {
      setTriaging(false);
    }
  };

  const handleDraftReply = async (mail: GmailMessageItem) => {
    setDrafting(true);
    setError(null);
    try {
      const res = await fetch('/api/mail/draft-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: {
            from: mail.from,
            subject: mail.subject,
            body: mail.body,
            snippet: mail.snippet,
          },
          instruction: replyInstruction,
          businessContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to draft reply.');

      // Extract sender address cleanly
      const match = mail.from.match(/<([^>]+)>/);
      setComposeTo(match ? match[1] : mail.from);
      setComposeSubject(mail.subject.startsWith('Re:') ? mail.subject : `Re: ${mail.subject}`);
      setComposeBody(data.draftBody || '');
      setComposeThreadId(mail.threadId);
      setComposeOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to draft executive reply.');
    } finally {
      setDrafting(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction || !gmailToken) return;
    setExecutingAction(true);
    setError(null);
    try {
      if (pendingAction.type === 'send') {
        await sendGmailMessage(gmailToken, {
          to: pendingAction.to,
          subject: pendingAction.subject,
          body: pendingAction.body,
          threadId: pendingAction.threadId,
        });
        setComposeOpen(false);
        setComposeTo('');
        setComposeSubject('');
        setComposeBody('');
        setComposeThreadId(undefined);
        setNotice(`Email sent to ${pendingAction.to}.`);
      } else if (pendingAction.type === 'archive') {
        await archiveGmailMessage(gmailToken, pendingAction.message.id);
        onEmailsChange(emails.filter((m) => m.id !== pendingAction.message.id));
        setNotice(`Archived "${pendingAction.message.subject}".`);
      } else if (pendingAction.type === 'trash') {
        await trashGmailMessage(gmailToken, pendingAction.message.id);
        onEmailsChange(emails.filter((m) => m.id !== pendingAction.message.id));
        setNotice(`Moved "${pendingAction.message.subject}" to Gmail Trash.`);
      }
      setPendingAction(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gmail action failed.');
      setPendingAction(null);
    } finally {
      setExecutingAction(false);
    }
  };

  if (!gmailToken) {
    return (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 max-w-2xl">
        <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 mb-2">
          <Mail className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          <h2 className="text-lg font-semibold">Connect Gmail for Executive Mail Management</h2>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
          Sign in with your Google account to read business correspondence, run automated Virtual CEO &amp; Chartered Accountant triage (flagging tax notices, investor requests, and invoices), and draft grounded replies.
        </p>

        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-4 mb-6 space-y-2 text-xs text-slate-700 dark:text-slate-300">
          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            Privacy &amp; Access Guarantees
          </div>
          <p>• Your Gmail access token stays strictly in browser memory and is never saved to disk or local storage.</p>
          <p>• Every send, archive, or delete operation requires your explicit confirmation before executing.</p>
          <p>• Sign out at any time to clear your session token immediately.</p>
        </div>

        <button
          type="button"
          onClick={() => void onSignIn()}
          disabled={isLoggingIn}
          className="gsi-material-button"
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
              {isLoggingIn ? 'Connecting Google...' : 'Sign in with Google'}
            </span>
          </div>
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* Mail Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadInbox(searchQuery);
          }}
          className="flex items-center gap-2 flex-1 min-w-[240px]"
        >
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="gmail-search" className="sr-only">
              Search Gmail inbox
            </label>
            <input
              id="gmail-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Gmail (e.g., invoice, ITR, GST, investor)..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
            />
          </div>
          <button
            type="submit"
            disabled={loadingInbox}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingInbox ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </form>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400 hidden xl:inline">{userEmail}</span>
          <button
            type="button"
            onClick={() => void handleRunTriage()}
            disabled={triaging || emails.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/60 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/70 disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {triaging ? 'Triaging Inbox...' : 'Auto-Triage for CEO & CA'}
          </button>
          <button
            type="button"
            onClick={() => {
              setComposeTo('');
              setComposeSubject('');
              setComposeBody('');
              setComposeThreadId(undefined);
              setComposeOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <PenSquare className="w-3.5 h-3.5" />
            Compose
          </button>
        </div>
      </div>

      {error && (
        <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded-md px-4 py-2.5 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded-md px-4 py-2.5">
          {notice}
        </div>
      )}

      {/* Split Inbox & Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
          {loadingInbox ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400">Loading Gmail messages...</div>
          ) : emails.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400">No emails found for this query.</div>
          ) : (
            emails.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`w-full text-left p-4 transition-colors ${
                  selectedMail?.id === m.id
                    ? 'bg-slate-50 dark:bg-slate-800/80'
                    : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs truncate ${
                      m.unread
                        ? 'font-bold text-slate-900 dark:text-slate-100'
                        : 'font-medium text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.from}
                  </span>
                  {m.triage && (
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        m.triage.priority === 'Urgent CEO Flag'
                          ? 'text-red-700 dark:text-red-400'
                          : m.triage.priority === 'CA Action Required'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {m.triage.category}
                    </span>
                  )}
                </div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">{m.subject}</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">{m.snippet}</p>
                {m.triage && m.triage.priority !== 'Standard' && (
                  <div className="mt-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    {m.triage.priority} · {m.triage.suggestedAction}
                  </div>
                )}
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          {!selectedMail ? (
            <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400">
              Select an email to inspect its full body and draft an executive reply.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{selectedMail.subject}</h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    From: {selectedMail.from} · {selectedMail.date}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPendingAction({ type: 'archive', message: selectedMail })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Archive
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingAction({ type: 'trash', message: selectedMail })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/60 rounded hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Trash
                  </button>
                </div>
              </div>

              {selectedMail.triage && (
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5 text-xs space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    AI Triage: {selectedMail.triage.priority} · {selectedMail.triage.category}
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{selectedMail.triage.executiveSummary}</p>
                  <p className="text-teal-800 dark:text-teal-400 font-medium">
                    Recommended Action: {selectedMail.triage.suggestedAction}
                  </p>
                </div>
              )}

              <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[300px] overflow-y-auto border-b border-slate-100 dark:border-slate-800 pb-4">
                {selectedMail.body || selectedMail.snippet}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <label htmlFor="reply-instruction" className="sr-only">
                  Reply instruction for AI drafter
                </label>
                <input
                  id="reply-instruction"
                  type="text"
                  value={replyInstruction}
                  onChange={(e) => setReplyInstruction(e.target.value)}
                  placeholder="Optional reply guidance (e.g., confirm TDS deduction and Net-30 terms)"
                  className="flex-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={drafting}
                  onClick={() => void handleDraftReply(selectedMail)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {drafting ? 'Drafting...' : 'Draft Executive Reply'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compose / Reply Modal */}
      {composeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="compose-mail-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="compose-mail-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Review &amp; Send Business Email
              </h3>
              <button
                type="button"
                aria-label="Close composer"
                onClick={() => setComposeOpen(false)}
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="mail-to" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Recipient
                </label>
                <input
                  id="mail-to"
                  type="email"
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="recipient@company.com"
                  className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="mail-subject" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <input
                  id="mail-subject"
                  type="text"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="mail-body" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Message Body
                </label>
                <textarea
                  id="mail-body"
                  rows={8}
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm leading-relaxed"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!composeTo.trim() || !composeSubject.trim() || !composeBody.trim()}
                onClick={() =>
                  setPendingAction({
                    type: 'send',
                    to: composeTo.trim(),
                    subject: composeSubject.trim(),
                    body: composeBody,
                    threadId: composeThreadId,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                Review Before Sending
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Dialog for Gmail Mutations */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 id="gmail-confirm-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pendingAction.type === 'send'
                ? 'Confirm Sending Email'
                : pendingAction.type === 'archive'
                ? 'Confirm Archiving Email'
                : 'Confirm Moving Email to Trash'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {pendingAction.type === 'send'
                ? `Send "${pendingAction.subject}" to ${pendingAction.to} from your Gmail account?`
                : pendingAction.type === 'archive'
                ? `Remove "${pendingAction.message.subject}" from your Gmail Inbox?`
                : `Move "${pendingAction.message.subject}" from ${pendingAction.message.from} to Gmail Trash?`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={executingAction}
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executingAction}
                onClick={() => void handleConfirmAction()}
                className={`px-4 py-2 text-sm font-medium text-white rounded-md disabled:opacity-50 ${
                  pendingAction.type === 'trash'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500'
                }`}
              >
                {executingAction ? 'Executing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
