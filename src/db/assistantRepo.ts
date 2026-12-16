import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  assistantMessages,
  assistantTodos,
  dailyReports,
  khataEntries,
  khataParties,
  submittedBills,
  users,
} from './schema.ts';

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function updateUserLanguage(uid: string, email: string, preferredLanguage: string) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [updated] = await db
      .update(users)
      .set({ preferredLanguage })
      .where(eq(users.id, user.id))
      .returning();
    return updated;
  } catch (error) {
    console.error('Database language update failed:', error);
    throw new Error('Failed to save language preference.', { cause: error });
  }
}

export async function getAssistantWorkspace(uid: string, email: string) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [todos, parties, entries, messages, bills, reports] = await Promise.all([
      db
        .select()
        .from(assistantTodos)
        .where(eq(assistantTodos.userId, user.id))
        .orderBy(desc(assistantTodos.createdAt))
        .limit(100),
      db
        .select()
        .from(khataParties)
        .where(eq(khataParties.userId, user.id))
        .orderBy(desc(khataParties.createdAt))
        .limit(100),
      db
        .select()
        .from(khataEntries)
        .where(eq(khataEntries.userId, user.id))
        .orderBy(desc(khataEntries.createdAt))
        .limit(250),
      db
        .select()
        .from(assistantMessages)
        .where(eq(assistantMessages.userId, user.id))
        .orderBy(desc(assistantMessages.createdAt))
        .limit(40),
      db
        .select()
        .from(submittedBills)
        .where(eq(submittedBills.userId, user.id))
        .orderBy(desc(submittedBills.createdAt))
        .limit(150),
      db
        .select()
        .from(dailyReports)
        .where(eq(dailyReports.userId, user.id))
        .orderBy(desc(dailyReports.createdAt))
        .limit(90),
    ]);

    const parsedMeta = (() => {
      try {
        return JSON.parse(user.connectedAppsJson || '{}') as Record<string, unknown>;
      } catch {
        return {};
      }
    })();

    return {
      preferredLanguage: user.preferredLanguage,
      accountProfile: {
        accountEmail: user.email,
        phoneNumber: user.phoneNumber,
        firmName: user.firmName,
        businessDomain: user.businessDomain,
        businessField: user.businessField,
        primaryProducts: user.primaryProducts,
        currentPricingNotes: typeof parsedMeta._pricingNotes === 'string' ? parsedMeta._pricingNotes : '',
        connectedApps: {
          gmail: Boolean(parsedMeta.gmail),
          googleDrive: Boolean(parsedMeta.googleDrive),
          googleTasks: Boolean(parsedMeta.googleTasks),
          voiceAssistant: parsedMeta.voiceAssistant !== false,
        },
        hideTrialPopup: user.hideTrialPopup,
      },
      todos,
      parties,
      entries,
      messages: messages.reverse(),
      bills,
      reports,
    };
  } catch (error) {
    console.error('Database fetch assistant workspace failed:', error);
    throw new Error('Failed to load assistant records.', { cause: error });
  }
}

export async function createTodoItem(
  uid: string,
  email: string,
  input: {
    title: string;
    notes?: string;
    dueAt: string;
    priority?: string;
    source?: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [created] = await db
      .insert(assistantTodos)
      .values({
        userId: user.id,
        title: input.title.trim().slice(0, 200),
        notes: (input.notes ?? '').trim().slice(0, 600),
        dueAt: input.dueAt.trim().slice(0, 40),
        priority: ['high', 'medium', 'low'].includes(input.priority ?? '')
          ? (input.priority as string)
          : 'medium',
        status: 'pending',
        reminded: false,
        source: input.source === 'voice' ? 'voice' : 'manual',
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database create todo failed:', error);
    throw new Error('Failed to save to-do item.', { cause: error });
  }
}

export async function updateTodoItem(
  uid: string,
  email: string,
  todoId: number,
  updates: { status?: string; reminded?: boolean; dueAt?: string; title?: string }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const patch: Record<string, unknown> = {};
    if (updates.status === 'pending' || updates.status === 'done') patch.status = updates.status;
    if (typeof updates.reminded === 'boolean') patch.reminded = updates.reminded;
    if (typeof updates.dueAt === 'string' && updates.dueAt.trim()) {
      patch.dueAt = updates.dueAt.trim().slice(0, 40);
    }
    if (typeof updates.title === 'string' && updates.title.trim()) {
      patch.title = updates.title.trim().slice(0, 200);
    }

    const [updated] = await db
      .update(assistantTodos)
      .set(patch)
      .where(and(eq(assistantTodos.id, todoId), eq(assistantTodos.userId, user.id)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Database update todo failed:', error);
    throw new Error('Failed to update to-do item.', { cause: error });
  }
}

export async function deleteTodoItem(uid: string, email: string, todoId: number) {
  try {
    const user = await getOrCreateUser(uid, email);
    const deleted = await db
      .delete(assistantTodos)
      .where(and(eq(assistantTodos.id, todoId), eq(assistantTodos.userId, user.id)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database delete todo failed:', error);
    throw new Error('Failed to delete to-do item.', { cause: error });
  }
}

export async function createKhataParty(
  uid: string,
  email: string,
  input: {
    name: string;
    phone?: string;
    accountType?: string;
    openingBalance?: number;
    notes?: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const validTypes = new Set(['customer', 'supplier', 'bank_cash', 'staff']);
    const [created] = await db
      .insert(khataParties)
      .values({
        userId: user.id,
        name: input.name.trim().slice(0, 120),
        phone: (input.phone ?? '').trim().slice(0, 30),
        accountType: validTypes.has(input.accountType ?? '') ? (input.accountType as string) : 'customer',
        openingBalance: Number.isFinite(Number(input.openingBalance)) ? Number(input.openingBalance) : 0,
        notes: (input.notes ?? '').trim().slice(0, 400),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database create khata party failed:', error);
    throw new Error('Failed to create Khata account.', { cause: error });
  }
}

export async function deleteKhataParty(uid: string, email: string, partyId: number) {
  try {
    const user = await getOrCreateUser(uid, email);
    const deleted = await db
      .delete(khataParties)
      .where(and(eq(khataParties.id, partyId), eq(khataParties.userId, user.id)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database delete khata party failed:', error);
    throw new Error('Failed to delete Khata account.', { cause: error });
  }
}

export async function createKhataEntry(
  uid: string,
  email: string,
  input: {
    partyId: number;
    direction: 'gave' | 'got';
    amount: number;
    description: string;
    entryDate: string;
    source?: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [party] = await db
      .select()
      .from(khataParties)
      .where(and(eq(khataParties.id, input.partyId), eq(khataParties.userId, user.id)));

    if (!party) {
      return null;
    }

    const [created] = await db
      .insert(khataEntries)
      .values({
        userId: user.id,
        partyId: party.id,
        direction: input.direction === 'got' ? 'got' : 'gave',
        amount: Math.max(0.01, Number(input.amount)),
        description: input.description.trim().slice(0, 240),
        entryDate: input.entryDate.trim().slice(0, 20),
        source: input.source === 'voice' ? 'voice' : 'manual',
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database create khata entry failed:', error);
    throw new Error('Failed to record Khata entry.', { cause: error });
  }
}

export async function deleteKhataEntry(uid: string, email: string, entryId: number) {
  try {
    const user = await getOrCreateUser(uid, email);
    const deleted = await db
      .delete(khataEntries)
      .where(and(eq(khataEntries.id, entryId), eq(khataEntries.userId, user.id)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database delete khata entry failed:', error);
    throw new Error('Failed to delete Khata entry.', { cause: error });
  }
}

export async function appendAssistantMessage(
  uid: string,
  email: string,
  role: 'user' | 'assistant',
  content: string,
  language: string
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [created] = await db
      .insert(assistantMessages)
      .values({
        userId: user.id,
        role,
        content: content.slice(0, 6000),
        language: language.slice(0, 16),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database save assistant message failed:', error);
    throw new Error('Failed to save assistant conversation.', { cause: error });
  }
}

export async function updateAccountProfile(
  uid: string,
  email: string,
  input: {
    accountEmail?: string;
    phoneNumber?: string;
    firmName?: string;
    businessDomain?: string;
    businessField?: string;
    primaryProducts?: string;
    currentPricingNotes?: string;
    connectedApps?: {
      gmail?: boolean;
      googleDrive?: boolean;
      googleTasks?: boolean;
      voiceAssistant?: boolean;
    };
    connectedAppsJson?: string;
    hideTrialPopup?: boolean;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const patch: Record<string, unknown> = {};
    if (typeof input.accountEmail === 'string' && input.accountEmail.trim()) {
      patch.email = input.accountEmail.trim().slice(0, 160);
    }
    if (typeof input.phoneNumber === 'string') patch.phoneNumber = input.phoneNumber.trim().slice(0, 40);
    if (typeof input.firmName === 'string') patch.firmName = input.firmName.trim().slice(0, 140);
    if (typeof input.businessDomain === 'string') {
      patch.businessDomain = input.businessDomain.trim().slice(0, 160);
    }
    if (typeof input.businessField === 'string') {
      patch.businessField = input.businessField.trim().slice(0, 160);
    }
    if (typeof input.primaryProducts === 'string') {
      patch.primaryProducts = input.primaryProducts.trim().slice(0, 500);
    }
    if (
      input.connectedApps ||
      typeof input.currentPricingNotes === 'string' ||
      typeof input.connectedAppsJson === 'string'
    ) {
      let existingMeta: Record<string, unknown> = {};
      try {
        existingMeta = JSON.parse(user.connectedAppsJson || '{}') as Record<string, unknown>;
      } catch {
        existingMeta = {};
      }
      if (typeof input.connectedAppsJson === 'string') {
        try {
          existingMeta = { ...existingMeta, ...(JSON.parse(input.connectedAppsJson) as Record<string, unknown>) };
        } catch {
          // ignore malformed JSON
        }
      }
      if (input.connectedApps) {
        existingMeta = {
          ...existingMeta,
          gmail: Boolean(input.connectedApps.gmail),
          googleDrive: Boolean(input.connectedApps.googleDrive),
          googleTasks: Boolean(input.connectedApps.googleTasks),
          voiceAssistant: input.connectedApps.voiceAssistant !== false,
        };
      }
      if (typeof input.currentPricingNotes === 'string') {
        existingMeta._pricingNotes = input.currentPricingNotes.trim().slice(0, 400);
      }
      patch.connectedAppsJson = JSON.stringify(existingMeta).slice(0, 1400);
    }
    if (typeof input.hideTrialPopup === 'boolean') {
      patch.hideTrialPopup = input.hideTrialPopup;
    }

    let updated = user;
    if (Object.keys(patch).length > 0) {
      const rows = await db
        .update(users)
        .set(patch)
        .where(eq(users.id, user.id))
        .returning();
      if (rows[0]) updated = rows[0];
    }

    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(updated.connectedAppsJson || '{}') as Record<string, unknown>;
    } catch {
      meta = {};
    }

    return {
      accountEmail: updated.email,
      phoneNumber: updated.phoneNumber,
      firmName: updated.firmName,
      businessDomain: updated.businessDomain,
      businessField: updated.businessField,
      primaryProducts: updated.primaryProducts,
      currentPricingNotes: typeof meta._pricingNotes === 'string' ? meta._pricingNotes : '',
      connectedApps: {
        gmail: Boolean(meta.gmail),
        googleDrive: Boolean(meta.googleDrive),
        googleTasks: Boolean(meta.googleTasks),
        voiceAssistant: meta.voiceAssistant !== false,
      },
      hideTrialPopup: updated.hideTrialPopup,
    };
  } catch (error) {
    console.error('Database update account profile failed:', error);
    throw new Error('Failed to save account profile.', { cause: error });
  }
}

export async function createSubmittedBill(
  uid: string,
  email: string,
  input: {
    billDate: string;
    vendorName: string;
    billType: string;
    invoiceNumber?: string;
    category?: string;
    amount: number;
    gstAmount?: number;
    paymentStatus?: string;
    notes?: string;
    fileName?: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const validType = ['bill', 'receipt', 'invoice'].includes(input.billType)
      ? input.billType
      : 'bill';
    const [created] = await db
      .insert(submittedBills)
      .values({
        userId: user.id,
        billDate: input.billDate.trim().slice(0, 20),
        vendorName: input.vendorName.trim().slice(0, 160),
        billType: validType,
        invoiceNumber: (input.invoiceNumber ?? '').trim().slice(0, 80),
        category: (input.category ?? 'General Expense').trim().slice(0, 80),
        amount: Math.max(0.01, Number(input.amount)),
        gstAmount: Math.max(0, Number(input.gstAmount) || 0),
        paymentStatus: input.paymentStatus === 'pending' ? 'pending' : 'paid',
        notes: (input.notes ?? '').trim().slice(0, 500),
        fileName: (input.fileName ?? '').trim().slice(0, 180),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database create bill failed:', error);
    throw new Error('Failed to save bill or receipt.', { cause: error });
  }
}

export async function deleteSubmittedBill(uid: string, email: string, billId: number) {
  try {
    const user = await getOrCreateUser(uid, email);
    const deleted = await db
      .delete(submittedBills)
      .where(and(eq(submittedBills.id, billId), eq(submittedBills.userId, user.id)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database delete bill failed:', error);
    throw new Error('Failed to delete bill.', { cause: error });
  }
}

export async function createDailyReportRecord(
  uid: string,
  email: string,
  input: {
    reportDate: string;
    folderName?: string;
    title: string;
    totalInflow: number;
    totalOutflow: number;
    billsCount: number;
    summaryMarkdown: string;
    driveFileId?: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [created] = await db
      .insert(dailyReports)
      .values({
        userId: user.id,
        reportDate: input.reportDate.trim().slice(0, 20),
        folderName: (input.folderName ?? 'Daily Reports').trim().slice(0, 120),
        title: input.title.trim().slice(0, 200),
        totalInflow: Number(input.totalInflow) || 0,
        totalOutflow: Number(input.totalOutflow) || 0,
        billsCount: Math.max(0, Math.floor(Number(input.billsCount) || 0)),
        summaryMarkdown: input.summaryMarkdown.slice(0, 25000),
        driveFileId: (input.driveFileId ?? '').slice(0, 140),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database create daily report failed:', error);
    throw new Error('Failed to save daily report.', { cause: error });
  }
}

export async function updateDailyReportDriveId(
  uid: string,
  email: string,
  reportId: number,
  driveFileId: string
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [updated] = await db
      .update(dailyReports)
      .set({ driveFileId: driveFileId.slice(0, 140) })
      .where(and(eq(dailyReports.id, reportId), eq(dailyReports.userId, user.id)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Database update report driveFileId failed:', error);
    throw new Error('Failed to link Drive report.', { cause: error });
  }
}
