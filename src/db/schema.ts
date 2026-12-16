import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  phoneNumber: text('phone_number').notNull().default(''),
  firmName: text('firm_name').notNull().default(''),
  businessDomain: text('business_domain').notNull().default(''),
  businessField: text('business_field').notNull().default(''),
  primaryProducts: text('primary_products').notNull().default(''),
  connectedAppsJson: text('connected_apps_json').notNull().default('{}'),
  hideTrialPopup: boolean('hide_trial_popup').notNull().default(false),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const assistantTodos = pgTable('assistant_todos', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  notes: text('notes').notNull().default(''),
  dueAt: text('due_at').notNull(),
  priority: text('priority').notNull().default('medium'),
  status: text('status').notNull().default('pending'),
  reminded: boolean('reminded').notNull().default(false),
  source: text('source').notNull().default('manual'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const khataParties = pgTable('khata_parties', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  accountType: text('account_type').notNull().default('customer'),
  openingBalance: doublePrecision('opening_balance').notNull().default(0),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const khataEntries = pgTable('khata_entries', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  partyId: integer('party_id')
    .references(() => khataParties.id, { onDelete: 'cascade' })
    .notNull(),
  direction: text('direction').notNull(), // 'gave' (you gave / udhar) | 'got' (you got / received)
  amount: doublePrecision('amount').notNull(),
  description: text('description').notNull(),
  entryDate: text('entry_date').notNull(),
  source: text('source').notNull().default('manual'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const assistantMessages = pgTable('assistant_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  language: text('language').notNull().default('en'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const submittedBills = pgTable('submitted_bills', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  billDate: text('bill_date').notNull(),
  vendorName: text('vendor_name').notNull(),
  billType: text('bill_type').notNull().default('bill'), // 'bill' | 'receipt' | 'invoice'
  invoiceNumber: text('invoice_number').notNull().default(''),
  category: text('category').notNull().default('General Expense'),
  amount: doublePrecision('amount').notNull(),
  gstAmount: doublePrecision('gst_amount').notNull().default(0),
  paymentStatus: text('payment_status').notNull().default('paid'), // 'paid' | 'pending'
  notes: text('notes').notNull().default(''),
  fileName: text('file_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const dailyReports = pgTable('daily_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  reportDate: text('report_date').notNull(),
  folderName: text('folder_name').notNull().default('Daily Reports'),
  title: text('title').notNull(),
  totalInflow: doublePrecision('total_inflow').notNull().default(0),
  totalOutflow: doublePrecision('total_outflow').notNull().default(0),
  billsCount: integer('bills_count').notNull().default(0),
  summaryMarkdown: text('summary_markdown').notNull(),
  driveFileId: text('drive_file_id').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  todos: many(assistantTodos),
  khataParties: many(khataParties),
  khataEntries: many(khataEntries),
  assistantMessages: many(assistantMessages),
  submittedBills: many(submittedBills),
  dailyReports: many(dailyReports),
}));

export const assistantTodosRelations = relations(assistantTodos, ({ one }) => ({
  user: one(users, {
    fields: [assistantTodos.userId],
    references: [users.id],
  }),
}));

export const khataPartiesRelations = relations(khataParties, ({ one, many }) => ({
  user: one(users, {
    fields: [khataParties.userId],
    references: [users.id],
  }),
  entries: many(khataEntries),
}));

export const khataEntriesRelations = relations(khataEntries, ({ one }) => ({
  user: one(users, {
    fields: [khataEntries.userId],
    references: [users.id],
  }),
  party: one(khataParties, {
    fields: [khataEntries.partyId],
    references: [khataParties.id],
  }),
}));

export const assistantMessagesRelations = relations(assistantMessages, ({ one }) => ({
  user: one(users, {
    fields: [assistantMessages.userId],
    references: [users.id],
  }),
}));

export const submittedBillsRelations = relations(submittedBills, ({ one }) => ({
  user: one(users, {
    fields: [submittedBills.userId],
    references: [users.id],
  }),
}));

export const dailyReportsRelations = relations(dailyReports, ({ one }) => ({
  user: one(users, {
    fields: [dailyReports.userId],
    references: [users.id],
  }),
}));
