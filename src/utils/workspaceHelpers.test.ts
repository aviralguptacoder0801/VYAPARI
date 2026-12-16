import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveFileNameWithExt,
  buildDriveSearchQuery,
  formatDriveFileSize,
  fromGoogleTaskDueToLocalInput,
  getDriveExportConfig,
  mapGoogleTaskToAssistantTodoInput,
  toGoogleTaskDueRfc3339,
} from './workspaceHelpers';

test('getDriveExportConfig resolves Google Docs/Sheets/Slides export and native PDFs', () => {
  const docCfg = getDriveExportConfig('application/vnd.google-apps.document');
  assert.equal(docCfg.mode, 'export');
  assert.equal(docCfg.targetMimeType, 'application/pdf');
  assert.equal(docCfg.extension, '.pdf');

  const sheetCfg = getDriveExportConfig('application/vnd.google-apps.spreadsheet');
  assert.equal(sheetCfg.mode, 'export');
  assert.equal(sheetCfg.targetMimeType, 'text/csv');

  const pdfCfg = getDriveExportConfig('application/pdf');
  assert.equal(pdfCfg.mode, 'media');
  assert.equal(pdfCfg.label, 'PDF');

  const folderCfg = getDriveExportConfig('application/vnd.google-apps.folder');
  assert.equal(folderCfg.mode, 'unsupported');
});

test('buildDriveSearchQuery escapes quotes and applies type filter', () => {
  const q = buildDriveSearchQuery("Q3'26 ITR", 'pdfs');
  assert.ok(q.includes('trashed = false'));
  assert.ok(q.includes("name contains 'Q3\\'26 ITR'"));
  assert.ok(q.includes("mimeType = 'application/pdf'"));
});

test('buildDriveFileNameWithExt and formatDriveFileSize format outputs cleanly', () => {
  assert.equal(buildDriveFileNameWithExt('FY26 Balance Sheet', '.pdf'), 'FY26 Balance Sheet.pdf');
  assert.equal(buildDriveFileNameWithExt('audit.pdf', '.pdf'), 'audit.pdf');
  assert.equal(formatDriveFileSize('2048'), '2.0 KB');
  assert.equal(formatDriveFileSize(undefined), '—');
});

test('Google Tasks date conversion and AssistantTodo mapping round-trip cleanly', () => {
  assert.equal(toGoogleTaskDueRfc3339('2026-12-15T17:30'), '2026-12-15T00:00:00.000Z');
  assert.equal(fromGoogleTaskDueToLocalInput('2026-12-15T00:00:00.000Z'), '2026-12-15T10:00');

  const mapped = mapGoogleTaskToAssistantTodoInput({
    id: 't1',
    title: 'File Q3 Advance Tax Challan',
    notes: 'Verify Section 211 computation',
    due: '2026-12-15T00:00:00.000Z',
    status: 'needsAction',
  });
  assert.equal(mapped.title, 'File Q3 Advance Tax Challan');
  assert.equal(mapped.dueAt, '2026-12-15T10:00');
  assert.ok(mapped.notes.includes('[Google Tasks]'));
});
