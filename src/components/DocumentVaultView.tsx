import React, { useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  AlertTriangle,
  FileText,
  FolderLock,
  HardDrive,
  Lock,
  Search,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DocumentCategory, VaultDocument } from '../types';
import { GoogleDriveBrowserPanel } from './GoogleDriveBrowserPanel';

interface Props {
  documents: VaultDocument[];
  onAddDocument: (doc: Omit<VaultDocument, 'id' | 'uploadedAt'>) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
  workspaceToken: string | null;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  isLoggingIn: boolean;
}

const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  financial_statement: 'Financial Statement',
  tax_filing: 'Tax & ITR Filing',
  contract: 'Contract / MSA',
  board_deck: 'Board Deck',
  invoice: 'Invoice / Payable',
  policy: 'Internal Policy',
};

export const DocumentVaultView: React.FC<Props> = ({
  documents,
  onAddDocument,
  onDeleteDocument,
  workspaceToken,
  userEmail,
  onSignIn,
  isLoggingIn,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<'vault' | 'drive'>('vault');
  const [selectedDocId, setSelectedDocId] = useState<string>(documents[0]?.id ?? '');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DocumentCategory>('all');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [focusPrompt, setFocusPrompt] = useState('');

  // Grounded Vault Q&A
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaAnswer, setQaAnswer] = useState<string>('');
  const [qaError, setQaError] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents
      .filter((d) => (categoryFilter === 'all' ? true : d.category === categoryFilter))
      .filter(
        (d) =>
          !q ||
          d.fileName.toLowerCase().includes(q) ||
          d.summary.toLowerCase().includes(q)
      );
  }, [documents, categoryFilter, search]);

  const activeDoc =
    documents.find((d) => d.id === selectedDocId) ?? filteredDocs[0] ?? documents[0] ?? null;

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (focusPrompt.trim()) {
        formData.append('prompt', focusPrompt.trim());
      }

      const res = await fetch('/api/documents/analyze', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Document analysis failed.');
      }

      await onAddDocument({
        fileName: data.fileName,
        mimeType: data.mimeType,
        fileSizeBytes: data.fileSizeBytes,
        category: data.category,
        summary: data.summary,
        keyMetrics: data.keyMetrics,
        riskFlags: data.riskFlags,
        extractedContent: data.extractedContent,
      });
      setFocusPrompt('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse document.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAskVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || asking || documents.length === 0) return;

    setAsking(true);
    setQaError(null);
    try {
      const res = await fetch('/api/documents/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          documents: documents.map((d) => ({
            fileName: d.fileName,
            category: d.category,
            summary: d.summary,
            extractedContent: d.extractedContent,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Document Q&A failed.');
      setQaAnswer(data.answer || '');
    } catch (err) {
      setQaError(err instanceof Error ? err.message : 'Unable to query document vault.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Vault / Google Drive Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-0">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setActiveTab('vault')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'vault'
                ? 'border-slate-900 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FolderLock className="w-4 h-4" />
            Indexed Vault
            <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500">({documents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('drive')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'drive'
                ? 'border-slate-900 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <HardDrive className="w-4 h-4" />
            Google Drive
            {workspaceToken && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {activeTab === 'drive' ? (
        <GoogleDriveBrowserPanel
          workspaceToken={workspaceToken}
          userEmail={userEmail}
          onSignIn={onSignIn}
          isLoggingIn={isLoggingIn}
          onImportDocument={onAddDocument}
          onSwitchToVault={() => setActiveTab('vault')}
        />
      ) : (
        <>
          {/* Ingestion Pipeline Bar */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Internal Document Parsing Pipeline
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Upload PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), or CSV files. Gemini automatically classifies each file, extracts financial figures &amp; risk flags, and indexes structured insights for your Virtual CEO &amp; CA.
            </p>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>Files are analyzed in-memory over encrypted TLS; raw binary files are never written to disk.</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <label htmlFor="doc-focus-prompt" className="sr-only">
              Optional extraction instruction
            </label>
            <input
              id="doc-focus-prompt"
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Optional focus (e.g., check SLA & TDS)"
              className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs w-full sm:w-56"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Parsing Document...' : 'Upload & Analyze File'}
            </button>
          </div>
        </div>

        {uploadError && (
          <div className="mt-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded-md px-3.5 py-2">
            {uploadError}
          </div>
        )}
      </section>

      {/* Master-Detail Document Knowledge Vault */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List (5 cols) */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="vault-search" className="sr-only">
                Search internal documents
              </label>
              <input
                id="vault-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter vault documents..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(['all', 'board_deck', 'financial_statement', 'tax_filing', 'contract', 'invoice'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-slate-900 dark:bg-teal-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cat === 'all' ? 'All' : CATEGORY_LABELS[cat]}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
            {filteredDocs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No documents match this filter. Upload a PDF, DOCX, XLSX, or PPTX above.
              </div>
            ) : (
              filteredDocs.map((docItem) => {
                const isActive = activeDoc?.id === docItem.id;
                return (
                  <div
                    key={docItem.id}
                    className={`p-4 transition-colors ${
                      isActive
                        ? 'bg-slate-50 dark:bg-slate-800/80'
                        : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedDocId(docItem.id)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {docItem.fileName}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {CATEGORY_LABELS[docItem.category]} · {(docItem.fileSizeBytes / 1024).toFixed(0)} KB · {docItem.uploadedAt}
                        </div>
                        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{docItem.summary}</p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete document '${docItem.fileName}'`}
                        onClick={() => void onDeleteDocument(docItem.id)}
                        className="p-1 text-slate-400 hover:text-red-700 dark:hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right Detail & Grounded Q&A (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {activeDoc ? (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{activeDoc.fileName}</h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {CATEGORY_LABELS[activeDoc.category]} · Indexed {activeDoc.uploadedAt} · Active in CEO &amp; CA Context
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Executive Summary</h4>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{activeDoc.summary}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">Extracted Metrics &amp; Facts</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {activeDoc.keyMetrics.map((m, i) => (
                      <li key={i} className="leading-snug">
                        • {m}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-amber-50/40 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-md p-3.5">
                  <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-300 mb-2 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    Compliance &amp; Commercial Risk Flags
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {activeDoc.riskFlags.length === 0 ? (
                      <li>No material risks flagged.</li>
                    ) : (
                      activeDoc.riskFlags.map((r, i) => (
                        <li key={i} className="leading-snug">
                          • {r}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>
            </section>
          ) : null}

          {/* Grounded Multi-Document Q&A */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ask Across All Internal Documents ({documents.length} indexed)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Answers are strictly grounded in your uploaded contracts, statements, and tax filings
              </p>
            </div>

            <form onSubmit={(e) => void handleAskVault(e)} className="flex items-center gap-2">
              <label htmlFor="vault-qa-input" className="sr-only">
                Ask a question grounded in your internal documents
              </label>
              <input
                id="vault-qa-input"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g., What is the SLA penalty clause in Indus MedTech's contract and our Board reserve floor?"
                className="flex-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {asking ? 'Querying...' : 'Query Vault'}
              </button>
            </form>

            {qaError && (
              <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded p-3">
                {qaError}
              </div>
            )}

            {qaAnswer && (
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-4 executive-prose text-sm">
                <ReactMarkdown>{qaAnswer}</ReactMarkdown>
              </div>
            )}
          </section>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
