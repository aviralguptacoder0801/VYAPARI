import type { GoogleDriveFile } from '../types';
import {
  buildDriveFileNameWithExt,
  buildDriveSearchQuery,
  getDriveExportConfig,
} from '../utils/workspaceHelpers';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export async function listDriveFiles(
  accessToken: string,
  options: {
    search?: string;
    filter?: 'all' | 'folders' | 'docs' | 'sheets' | 'pdfs';
    folderId?: string;
    pageSize?: number;
  } = {}
): Promise<GoogleDriveFile[]> {
  const baseQuery = buildDriveSearchQuery(options.search ?? '', options.filter ?? 'all');
  const fullQuery = options.folderId
    ? `${baseQuery} and '${options.folderId.replace(/'/g, "\\'")}' in parents`
    : baseQuery;

  const params = new URLSearchParams({
    q: fullQuery,
    pageSize: String(options.pageSize ?? 25),
    orderBy: 'folder,modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,owners(displayName,emailAddress))',
  });

  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { files?: GoogleDriveFile[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function downloadDriveFileForAnalysis(
  accessToken: string,
  file: GoogleDriveFile
): Promise<File> {
  const cfg = getDriveExportConfig(file.mimeType);
  if (cfg.mode === 'unsupported') {
    throw new Error(
      `"${file.name}" (${cfg.label}) cannot be parsed directly. Select a PDF, Google Doc/Sheet/Slide, DOCX, XLSX, PPTX, CSV, TXT, or image.`
    );
  }

  const url =
    cfg.mode === 'export'
      ? `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(
          cfg.targetMimeType
        )}`
      : `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Unable to download "${file.name}" from Drive (${res.status}): ${errText.slice(0, 180)}`);
  }

  const blob = await res.blob();
  const safeFileName = buildDriveFileNameWithExt(file.name, cfg.extension);
  return new File([blob], safeFileName, { type: cfg.targetMimeType || blob.type });
}

export async function uploadFileToDrive(
  accessToken: string,
  file: File,
  parentFolderId?: string
): Promise<GoogleDriveFile> {
  const metadata: Record<string, unknown> = {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
  };
  if (parentFolderId) {
    metadata.parents = [parentFolderId];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', file);

  const res = await fetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive upload failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as GoogleDriveFile;
}

export async function createDriveFolder(
  accessToken: string,
  folderName: string,
  parentFolderId?: string
): Promise<GoogleDriveFile> {
  const body: Record<string, unknown> = {
    name: folderName.trim(),
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentFolderId) {
    body.parents = [parentFolderId];
  }

  const res = await fetch(
    `${DRIVE_API_BASE}/files?fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Drive folder (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as GoogleDriveFile;
}

export async function trashDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ trashed: true }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to move Drive file to Trash (${res.status}): ${errText.slice(0, 200)}`);
  }
}
