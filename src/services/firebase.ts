import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  BusinessProfile,
  ItrFiling,
  LedgerTransaction,
  ResearchReport,
  StrategicMemo,
  VaultDocument,
} from '../types';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-e042c86f-a005-4726-a576-378f3b3d66f5';
export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);

// Combined Google Workspace scopes matching OAuth setup (Gmail + Google Drive + Google Tasks)
export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
];

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}

// Strict in-memory OAuth access token cache — NEVER persisted to localStorage or sessionStorage
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore connectivity verification
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function initAuth(
  onAuthChange: (user: User | null, gmailToken: string | null) => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthChange(user, cachedAccessToken);
      } else if (!isSigningIn) {
        onAuthChange(user, null);
      }
    } else {
      cachedAccessToken = null;
      onAuthChange(null, null);
    }
  });
}

export async function googleSignIn(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGmailAccessToken(): string | null {
  return cachedAccessToken;
}

export async function logout(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

// Defensive ID generator matching ^[a-zA-Z0-9_\-]+$ (<= 128 chars)
export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
}

// --- Firestore CRUD Helpers (all guarded on uid and bounded with limit) ---

export async function fetchWorkspaceData(uid: string): Promise<{
  profile: BusinessProfile | null;
  transactions: LedgerTransaction[];
  itrFilings: ItrFiling[];
  vaultDocuments: VaultDocument[];
  researchReports: ResearchReport[];
  strategicMemos: StrategicMemo[];
}> {
  let profile: BusinessProfile | null = null;
  try {
    const profSnap = await getDoc(doc(db, 'businessProfiles', uid));
    if (profSnap.exists()) {
      const d = profSnap.data();
      profile = {
        companyName: String(d.companyName ?? ''),
        entityType: d.entityType,
        fiscalYear: String(d.fiscalYear ?? 'FY 2026-27'),
        cashReserve: Number(d.cashReserve ?? 0),
        gstRegistered: Boolean(d.gstRegistered),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `businessProfiles/${uid}`);
  }

  const loadList = async <T>(colName: string, mapper: (id: string, data: Record<string, unknown>) => T): Promise<T[]> => {
    try {
      const q = query(collection(db, colName), where('ownerId', '==', uid), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((docSnap) => mapper(docSnap.id, docSnap.data()));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colName);
    }
  };

  const [transactions, itrFilings, vaultDocuments, researchReports, strategicMemos] = await Promise.all([
    loadList<LedgerTransaction>('transactions', (id, d) => ({
      id,
      date: String(d.date ?? ''),
      description: String(d.description ?? ''),
      counterparty: String(d.counterparty ?? ''),
      type: d.type === 'expense' ? 'expense' : 'revenue',
      category: String(d.category ?? 'General'),
      amount: Number(d.amount ?? 0),
      gstRate: Number(d.gstRate ?? 0),
      gstAmount: Number(d.gstAmount ?? 0),
      tdsRate: Number(d.tdsRate ?? 0),
      tdsAmount: Number(d.tdsAmount ?? 0),
      status: (d.status as LedgerTransaction['status']) ?? 'cleared',
      notes: d.notes ? String(d.notes) : '',
    })),
    loadList<ItrFiling>('itrFilings', (id, d) => ({
      id,
      assessmentYear: String(d.assessmentYear ?? 'AY 2026-27'),
      itrForm: (d.itrForm as ItrFiling['itrForm']) ?? 'ITR-6',
      regime: (d.regime as ItrFiling['regime']) ?? 'corporate',
      grossTurnover: Number(d.grossTurnover ?? 0),
      totalExpenses: Number(d.totalExpenses ?? 0),
      deductions: Number(d.deductions ?? 0),
      taxableIncome: Number(d.taxableIncome ?? 0),
      estimatedTax: Number(d.estimatedTax ?? 0),
      dueDate: String(d.dueDate ?? '2026-10-31'),
      status: (d.status as ItrFiling['status']) ?? 'draft',
      acknowledgementNo: d.acknowledgementNo ? String(d.acknowledgementNo) : '',
      caNotes: d.caNotes ? String(d.caNotes) : '',
    })),
    loadList<VaultDocument>('vaultDocuments', (id, d) => ({
      id,
      fileName: String(d.fileName ?? ''),
      mimeType: String(d.mimeType ?? 'application/pdf'),
      fileSizeBytes: Number(d.fileSizeBytes ?? 0),
      category: (d.category as VaultDocument['category']) ?? 'financial_statement',
      summary: String(d.summary ?? ''),
      keyMetrics: Array.isArray(d.keyMetrics) ? d.keyMetrics.map(String) : [],
      riskFlags: Array.isArray(d.riskFlags) ? d.riskFlags.map(String) : [],
      extractedContent: String(d.extractedContent ?? ''),
      uploadedAt: new Date().toISOString().slice(0, 10),
    })),
    loadList<ResearchReport>('researchReports', (id, d) => ({
      id,
      topic: String(d.topic ?? ''),
      interactionId: String(d.interactionId ?? ''),
      status: d.status === 'failed' ? 'failed' : 'completed',
      reportMarkdown: String(d.reportMarkdown ?? ''),
      createdAt: new Date().toISOString().slice(0, 10),
    })),
    loadList<StrategicMemo>('strategicMemos', (id, d) => ({
      id,
      title: String(d.title ?? ''),
      roleMode: (d.roleMode as StrategicMemo['roleMode']) ?? 'dual',
      prompt: String(d.prompt ?? ''),
      responseMarkdown: String(d.responseMarkdown ?? ''),
      createdAt: new Date().toISOString().slice(0, 10),
    })),
  ]);

  return { profile, transactions, itrFilings, vaultDocuments, researchReports, strategicMemos };
}

export async function saveBusinessProfile(uid: string, profile: BusinessProfile, existsAlready: boolean): Promise<void> {
  const path = `businessProfiles/${uid}`;
  try {
    const ref = doc(db, 'businessProfiles', uid);
    if (existsAlready) {
      await updateDoc(ref, {
        companyName: profile.companyName.trim().slice(0, 120),
        entityType: profile.entityType,
        fiscalYear: profile.fiscalYear.trim().slice(0, 20),
        cashReserve: Math.max(0, Number(profile.cashReserve) || 0),
        gstRegistered: Boolean(profile.gstRegistered),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        companyName: profile.companyName.trim().slice(0, 120),
        entityType: profile.entityType,
        fiscalYear: profile.fiscalYear.trim().slice(0, 20),
        cashReserve: Math.max(0, Number(profile.cashReserve) || 0),
        gstRegistered: Boolean(profile.gstRegistered),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function createTransactionDoc(uid: string, tx: LedgerTransaction): Promise<void> {
  const path = `transactions/${tx.id}`;
  try {
    await setDoc(doc(db, 'transactions', tx.id), {
      ownerId: uid,
      date: tx.date,
      description: tx.description.trim().slice(0, 200),
      counterparty: tx.counterparty.trim().slice(0, 120),
      type: tx.type,
      category: tx.category.trim().slice(0, 60),
      amount: Number(tx.amount),
      gstRate: Number(tx.gstRate),
      gstAmount: Number(tx.gstAmount),
      tdsRate: Number(tx.tdsRate),
      tdsAmount: Number(tx.tdsAmount),
      status: tx.status,
      notes: (tx.notes ?? '').slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteTransactionDoc(txId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'transactions', txId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `transactions/${txId}`);
  }
}

export async function createItrFilingDoc(uid: string, filing: ItrFiling): Promise<void> {
  const path = `itrFilings/${filing.id}`;
  try {
    await setDoc(doc(db, 'itrFilings', filing.id), {
      ownerId: uid,
      assessmentYear: filing.assessmentYear.slice(0, 20),
      itrForm: filing.itrForm,
      regime: filing.regime,
      grossTurnover: Math.max(0, Number(filing.grossTurnover)),
      totalExpenses: Math.max(0, Number(filing.totalExpenses)),
      deductions: Math.max(0, Number(filing.deductions)),
      taxableIncome: Math.max(0, Number(filing.taxableIncome)),
      estimatedTax: Math.max(0, Number(filing.estimatedTax)),
      dueDate: filing.dueDate,
      status: filing.status,
      acknowledgementNo: (filing.acknowledgementNo ?? '').slice(0, 64),
      caNotes: (filing.caNotes ?? '').slice(0, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateItrFilingStatusDoc(
  filingId: string,
  status: ItrFiling['status'],
  acknowledgementNo: string,
  caNotes: string
): Promise<void> {
  const path = `itrFilings/${filingId}`;
  try {
    await updateDoc(doc(db, 'itrFilings', filingId), {
      status,
      acknowledgementNo: acknowledgementNo.slice(0, 64),
      caNotes: caNotes.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createVaultDocumentDoc(uid: string, vdoc: VaultDocument): Promise<void> {
  const path = `vaultDocuments/${vdoc.id}`;
  try {
    await setDoc(doc(db, 'vaultDocuments', vdoc.id), {
      ownerId: uid,
      fileName: vdoc.fileName.slice(0, 180),
      mimeType: vdoc.mimeType.slice(0, 120),
      fileSizeBytes: Math.max(0, Math.min(52428800, Number(vdoc.fileSizeBytes))),
      category: vdoc.category,
      summary: vdoc.summary.slice(0, 2000),
      keyMetrics: vdoc.keyMetrics.slice(0, 15).map((m) => String(m).slice(0, 300)),
      riskFlags: vdoc.riskFlags.slice(0, 15).map((f) => String(f).slice(0, 300)),
      extractedContent: vdoc.extractedContent.slice(0, 12000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteVaultDocumentDoc(docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'vaultDocuments', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `vaultDocuments/${docId}`);
  }
}

export async function createResearchReportDoc(uid: string, report: ResearchReport): Promise<void> {
  const path = `researchReports/${report.id}`;
  try {
    await setDoc(doc(db, 'researchReports', report.id), {
      ownerId: uid,
      topic: report.topic.slice(0, 240),
      interactionId: report.interactionId.slice(0, 160),
      status: report.status,
      reportMarkdown: report.reportMarkdown.slice(0, 40000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createStrategicMemoDoc(uid: string, memo: StrategicMemo): Promise<void> {
  const path = `strategicMemos/${memo.id}`;
  try {
    await setDoc(doc(db, 'strategicMemos', memo.id), {
      ownerId: uid,
      title: memo.title.slice(0, 180),
      roleMode: memo.roleMode,
      prompt: memo.prompt.slice(0, 2000),
      responseMarkdown: memo.responseMarkdown.slice(0, 20000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
