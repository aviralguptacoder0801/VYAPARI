import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { GoogleDriveFile, VaultDocument } from '../types';
import {
  createDriveFolder,
  downloadDriveFileForAnalysis,
  listDriveFiles,
  trashDriveFile,
  uploadFileToDrive,
} from '../services/googleDrive';
import {
  formatDriveFileSize,
  getDriveExportConfig,
  isDriveFolder,
} from '../utils/workspaceHelpers';

interface Props {
  workspaceToken: string | null;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  isLoggingIn: boolean;
  onImportDocument: (doc: Omit<VaultDocument, 'id' | 'uploadedAt'>) => Promise<void>;
  onSwitchToVault: () => void;
}

type DriveFilter = 'all' | 'folders' | 'docs' | 'sheets' | 'pdfs';

type PendingDriveMutation =
  | { type: 'upload'; file: File; folderName: string }
  | { type: 'createFolder'; folderName: string; parentName: string }
  | { type: 'trash'; file: GoogleDriveFile };

export const GoogleDriveBrowserPanel: React.FC<Props> = ({
  workspaceToken,
  userEmail,
  onSignIn,
  isLoggingIn,
  onImportDocument,
  onSwitchToVault,
}) => {
  const driveUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<GoogleDriveFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [filter, setFilter] = useState<DriveFilter>('all');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; name: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);

  // New folder inline form
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Mandatory explicit confirmation dialog for all mutating Drive operations
  const [pendingAction, setPendingAction] = useState<PendingDriveMutation | null>(null);
  const [executing, setExecuting] = useState(false);

  const currentFolder = folderStack.length > 0 ? folderStack[folderStack.length - 1] : null;

  const loadFiles = async (
    nextSearch = searchText,
    nextFilter = filter,
    nextFolderId = currentFolder?.id
  ) => {
    if (!workspaceToken) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listDriveFiles(workspaceToken, {
        search: nextSearch,
        filter: nextFilter,
        folderId: nextFolderId,
        pageSize: 30,
      });
      setFiles(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Google Drive files.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (workspaceToken) {
      void loadFiles(searchText, filter, currentFolder?.id);
    }
  }, [workspaceToken, filter, currentFolder?.id]);

  const handleImportAndAnalyze = async (driveFile: GoogleDriveFile) => {
    if (!workspaceToken || importingId) return;
    setImportingId(driveFile.id);
    setError(null);
    setNotice(null);
    try {
      const localFile = await downloadDriveFileForAnalysis(workspaceToken, driveFile);
      const formData = new FormData();
      formData.append('file', localFile);
      formData.append(
        'prompt',
        `Imported from Google Drive (${driveFile.name}). Extract financial metrics, tax compliance implications, and executive risks.`
      );

      const res = await fetch('/api/documents/analyze', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Document analysis failed.');
      }

      await onImportDocument({
        fileName: data.fileName,
        mimeType: data.mimeType,
        fileSizeBytes: data.fileSizeBytes,
        category: data.category,
        summary: data.summary,
        keyMetrics: data.keyMetrics,
        riskFlags: data.riskFlags,
        extractedContent: data.extractedContent,
      });
      setNotice(`Imported & analyzed "${driveFile.name}" into your Sovereign Document Vault.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import Google Drive file.');
    } finally {
      setImportingId(null);
    }
  };

  const handleExecutePendingMutation = async () => {
    if (!pendingAction || !workspaceToken) return;
    setExecuting(true);
    setError(null);
    setNotice(null);
    try {
      if (pendingAction.type === 'upload') {
        const uploaded = await uploadFileToDrive(
          workspaceToken,
          pendingAction.file,
          currentFolder?.id
        );
        setFiles((prev) => [uploaded, ...prev]);
        setNotice(`Uploaded "${uploaded.name}" to Google Drive.`);
      } else if (pendingAction.type === 'createFolder') {
        const created = await createDriveFolder(
          workspaceToken,
          pendingAction.folderName,
          currentFolder?.id
        );
        setFiles((prev) => [created, ...prev]);
        setNewFolderName('');
        setShowNewFolder(false);
        setNotice(`Created folder "${created.name}" in Google Drive.`);
      } else if (pendingAction.type === 'trash') {
        await trashDriveFile(workspaceToken, pendingAction.file.id);
        setFiles((prev) => prev.filter((f) => f.id !== pendingAction.file.id));
        setNotice(`Moved "${pendingAction.file.name}" to Google Drive Trash.`);
      }
      setPendingAction(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Drive action failed.');
      setPendingAction(null);
    } finally {
      setExecuting(false);
    }
  };

  if (!workspaceToken) {
    return (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-7 max-w-2xl">
        <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 mb-2">
          <HardDrive className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          <h2 className="text-base font-semibold">Connect Google Drive to Your Document Vault</h2>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
          Sign in with Google to browse internal folders, import financial statements, contracts, Google Docs, or Google Sheets directly into your Virtual CEO &amp; CA Knowledge Vault, and upload working files back to Drive.
        </p>

        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-4 mb-6 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            Privacy &amp; Confirmation Safeguards
          </div>
          <p>• Your Google Drive access token stays strictly in browser RAM and is cleared on sign-out.</p>
          <p>• Importing a file into the Vault reads only the file you explicitly pick.</p>
          <p>• Uploading files, creating folders, or moving Drive items to Trash always requires your explicit confirmation.</p>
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
      {/* Drive Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadFiles(searchText, filter, currentFolder?.id);
            }}
            className="flex items-center gap-2 flex-1 min-w-[220px]"
          >
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="drive-search-input" className="sr-only">
                Search Google Drive files
              </label>
              <input
                id="drive-search-input"
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search Google Drive (e.g., Balance Sheet, ITR, MSA)..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {userEmail && <span className="text-xs text-slate-500 dark:text-slate-400 hidden xl:inline">{userEmail}</span>}
            <button
              type="button"
              onClick={() => setShowNewFolder((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              New Folder
            </button>
            <input
              ref={driveUploadInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  setPendingAction({
                    type: 'upload',
                    file,
                    folderName: currentFolder?.name ?? 'My Drive (Root)',
                  });
                }
              }}
            />
            <button
              type="button"
              onClick={() => driveUploadInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload to Drive
            </button>
          </div>
        </div>

        {/* Breadcrumbs + Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <button
              type="button"
              onClick={() => setFolderStack([])}
              className={`font-medium ${
                folderStack.length === 0 ? 'text-slate-900 dark:text-slate-100' : 'text-teal-700 dark:text-teal-400 hover:underline'
              }`}
            >
              My Drive
            </button>
            {folderStack.map((crumb, idx) => (
              <React.Fragment key={crumb.id}>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                <button
                  type="button"
                  onClick={() => setFolderStack((prev) => prev.slice(0, idx + 1))}
                  className={`font-medium ${
                    idx === folderStack.length - 1
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'text-teal-700 dark:text-teal-400 hover:underline'
                  }`}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'all', label: 'All Files' },
                { id: 'folders', label: 'Folders' },
                { id: 'pdfs', label: 'PDFs' },
                { id: 'docs', label: 'Docs' },
                { id: 'sheets', label: 'Sheets & CSV' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  filter === chip.id
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {showNewFolder && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newFolderName.trim()) return;
              setPendingAction({
                type: 'createFolder',
                folderName: newFolderName.trim(),
                parentName: currentFolder?.name ?? 'My Drive (Root)',
              });
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3"
          >
            <label htmlFor="drive-new-folder-name" className="sr-only">
              New Google Drive folder name
            </label>
            <input
              id="drive-new-folder-name"
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name (e.g., FY 2026-27 ITR & Audit)"
              className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowNewFolder(false);
                  setNewFolderName('');
                }}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
              >
                Review &amp; Create
              </button>
            </div>
          </form>
        )}
      </section>

      {error && (
        <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-md px-4 py-2.5 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span>{notice}</span>
          {notice.includes('Vault') && (
            <button
              type="button"
              onClick={onSwitchToVault}
              className="font-semibold text-teal-800 dark:text-teal-300 hover:underline whitespace-nowrap"
            >
              View in Indexed Vault →
            </button>
          )}
        </div>
      )}

      {/* Drive File List */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Loading files from Google Drive...
          </div>
        ) : files.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No matching files found in this Drive view. Try clearing filters or uploading a document.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {files.map((file) => {
              const folder = isDriveFolder(file);
              const exportCfg = getDriveExportConfig(file.mimeType);
              const canAnalyze = exportCfg.mode !== 'unsupported';
              const isImporting = importingId === file.id;

              return (
                <div
                  key={file.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {folder ? (
                      <Folder className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <FileText className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      {folder ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFolderStack((prev) => [...prev, { id: file.id, name: file.name }])
                          }
                          className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-teal-700 dark:hover:text-teal-400 text-left truncate block max-w-full"
                        >
                          {file.name}
                        </button>
                      ) : (
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {file.name}
                        </div>
                      )}
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>{exportCfg.label}</span>
                        {!folder && <span>· {formatDriveFileSize(file.size)}</span>}
                        {file.modifiedTime && (
                          <span className="font-mono-num">
                            · Updated {file.modifiedTime.slice(0, 10)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {folder ? (
                      <button
                        type="button"
                        onClick={() =>
                          setFolderStack((prev) => [...prev, { id: file.id, name: file.name }])
                        }
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        Open Folder
                      </button>
                    ) : canAnalyze ? (
                      <button
                        type="button"
                        disabled={Boolean(importingId)}
                        onClick={() => void handleImportAndAnalyze(file)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {isImporting ? 'Analyzing...' : 'Import to Vault'}
                      </button>
                    ) : null}

                    {file.webViewLink && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${file.name} in Google Drive`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => setPendingAction({ type: 'trash', file })}
                      aria-label={`Move ${file.name} to Google Drive Trash`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Trash
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Mandatory Explicit Confirmation Dialog for Mutating Drive Operations */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-confirm-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 id="drive-confirm-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pendingAction.type === 'upload'
                ? 'Confirm Upload to Google Drive'
                : pendingAction.type === 'createFolder'
                ? 'Confirm Creating Google Drive Folder'
                : 'Confirm Moving File to Drive Trash'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {pendingAction.type === 'upload'
                ? `Upload "${pendingAction.file.name}" (${(pendingAction.file.size / 1024).toFixed(
                    1
                  )} KB) into Google Drive folder "${pendingAction.folderName}"?`
                : pendingAction.type === 'createFolder'
                ? `Create a new folder named "${pendingAction.folderName}" inside "${pendingAction.parentName}" in your Google Drive?`
                : `Move "${pendingAction.file.name}" to your Google Drive Trash?`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={executing}
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executing}
                onClick={() => void handleExecutePendingMutation()}
                className={`px-4 py-2 text-sm font-medium text-white rounded-md disabled:opacity-50 ${
                  pendingAction.type === 'trash'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500'
                }`}
              >
                {executing ? 'Working...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
