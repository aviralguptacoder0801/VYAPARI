import type { AssistantTodo, GoogleDriveFile, GoogleTaskItem } from '../types';

export interface DriveExportConfig {
  mode: 'export' | 'media' | 'unsupported';
  targetMimeType: string;
  extension: string;
  label: string;
}

const DIRECT_SUPPORTED_MIMES: Record<string, { ext: string; label: string }> = {
  'application/pdf': { ext: '.pdf', label: 'PDF' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: '.docx',
    label: 'Word (.docx)',
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    ext: '.xlsx',
    label: 'Excel (.xlsx)',
  },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    ext: '.pptx',
    label: 'PowerPoint (.pptx)',
  },
  'text/csv': { ext: '.csv', label: 'CSV' },
  'text/plain': { ext: '.txt', label: 'Text' },
  'image/png': { ext: '.png', label: 'PNG Image' },
  'image/jpeg': { ext: '.jpg', label: 'JPEG Image' },
};

const GOOGLE_EXPORT_MIMES: Record<string, { targetMime: string; ext: string; label: string }> = {
  'application/vnd.google-apps.document': {
    targetMime: 'application/pdf',
    ext: '.pdf',
    label: 'Google Doc',
  },
  'application/vnd.google-apps.spreadsheet': {
    targetMime: 'text/csv',
    ext: '.csv',
    label: 'Google Sheet',
  },
  'application/vnd.google-apps.presentation': {
    targetMime: 'application/pdf',
    ext: '.pdf',
    label: 'Google Slides',
  },
};

export function getDriveExportConfig(mimeType: string): DriveExportConfig {
  if (mimeType === 'application/vnd.google-apps.folder') {
    return { mode: 'unsupported', targetMimeType: '', extension: '', label: 'Folder' };
  }
  const googleMap = GOOGLE_EXPORT_MIMES[mimeType];
  if (googleMap) {
    return {
      mode: 'export',
      targetMimeType: googleMap.targetMime,
      extension: googleMap.ext,
      label: googleMap.label,
    };
  }
  const direct = DIRECT_SUPPORTED_MIMES[mimeType];
  if (direct) {
    return {
      mode: 'media',
      targetMimeType: mimeType,
      extension: direct.ext,
      label: direct.label,
    };
  }
  return {
    mode: 'unsupported',
    targetMimeType: mimeType,
    extension: '',
    label: mimeType.split('/').pop()?.toUpperCase() || 'File',
  };
}

export function buildDriveFileNameWithExt(rawName: string, extension: string): string {
  const cleaned = rawName.trim() || 'drive-document';
  if (!extension) return cleaned;
  return cleaned.toLowerCase().endsWith(extension.toLowerCase()) ? cleaned : `${cleaned}${extension}`;
}

export function buildDriveSearchQuery(searchText: string, filter: 'all' | 'folders' | 'docs' | 'sheets' | 'pdfs'): string {
  const clauses: string[] = ['trashed = false'];
  const escaped = searchText.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  if (escaped) {
    clauses.push(`name contains '${escaped}'`);
  }
  if (filter === 'folders') {
    clauses.push("mimeType = 'application/vnd.google-apps.folder'");
  } else if (filter === 'docs') {
    clauses.push(
      "(mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')"
    );
  } else if (filter === 'sheets') {
    clauses.push(
      "(mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'text/csv')"
    );
  } else if (filter === 'pdfs') {
    clauses.push("mimeType = 'application/pdf'");
  }
  return clauses.join(' and ');
}

export function formatDriveFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isDriveFolder(file: Pick<GoogleDriveFile, 'mimeType'>): boolean {
  return file.mimeType === 'application/vnd.google-apps.folder';
}

export function toGoogleTaskDueRfc3339(localDateOrDateTime: string): string | undefined {
  const trimmed = localDateOrDateTime.trim();
  if (!trimmed) return undefined;
  // Accept YYYY-MM-DD or YYYY-MM-DDTHH:mm
  const dateOnly = trimmed.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return undefined;
  return `${dateOnly}T00:00:00.000Z`;
}

export function fromGoogleTaskDueToLocalInput(rfc3339Due?: string): string {
  if (!rfc3339Due) {
    const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const datePart = rfc3339Due.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return `${datePart}T10:00`;
  }
  return rfc3339Due.slice(0, 16);
}

export function mapGoogleTaskToAssistantTodoInput(
  task: GoogleTaskItem
): Omit<AssistantTodo, 'id' | 'status' | 'reminded'> {
  return {
    title: task.title.trim() || 'Untitled Google Task',
    notes: task.notes?.trim() ? `[Google Tasks] ${task.notes.trim()}` : '[Synced from Google Tasks]',
    dueAt: fromGoogleTaskDueToLocalInput(task.due),
    priority: 'medium',
    source: 'manual',
  };
}
