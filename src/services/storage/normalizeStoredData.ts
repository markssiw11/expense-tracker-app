import { Expense } from "../../types/expense.types";
import { Event } from "../../types/event.types";
import { Income, IncomeCategory } from "../../types/income.types";
import { Note } from "../../types";
import {
  RecurrenceFrequency,
  RecurringExpense,
} from "../../types/recurringExpense.types";
export interface StoredFamilyMember {
  id: string;
  name: string;
  icon: string;
  color: string;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function fallbackTimestamp(...candidates: unknown[]): string {
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate;
  }
  return new Date().toISOString();
}

export function normalizeExpense(raw: unknown): Expense | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = asString(item.id);
  if (!id) return null;

  const date = fallbackTimestamp(item.date, item.createdAt);
  const createdAt = fallbackTimestamp(item.createdAt, item.date);
  const updatedAt = fallbackTimestamp(item.updatedAt, item.createdAt, item.date);

  return {
    id,
    amount: asNumber(item.amount),
    category: asString(item.category, "other") || "other",
    date,
    note: typeof item.note === "string" ? item.note : undefined,
    spender: typeof item.spender === "string" ? item.spender : undefined,
    splitExpenseSource:
      item.splitExpenseSource &&
      typeof item.splitExpenseSource === "object" &&
      typeof (item.splitExpenseSource as { tripId?: unknown }).tripId ===
        "string" &&
      typeof (item.splitExpenseSource as { expenseId?: unknown }).expenseId ===
        "string"
        ? {
            tripId: (item.splitExpenseSource as { tripId: string }).tripId,
            expenseId: (item.splitExpenseSource as { expenseId: string })
              .expenseId,
          }
        : undefined,
    createdAt,
    updatedAt,
  };
}

export function normalizeExpenses(raw: unknown): Expense[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeExpense)
    .filter((expense): expense is Expense => expense !== null);
}

export function normalizeIncome(raw: unknown): Income | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = asString(item.id);
  if (!id) return null;

  const categoryValue = asString(item.category, IncomeCategory.OTHER);
  const category = Object.values(IncomeCategory).includes(
    categoryValue as IncomeCategory,
  )
    ? (categoryValue as IncomeCategory)
    : IncomeCategory.OTHER;

  const date = fallbackTimestamp(item.date, item.createdAt);
  const createdAt = fallbackTimestamp(item.createdAt, item.date);
  const updatedAt = fallbackTimestamp(item.updatedAt, item.createdAt, item.date);

  return {
    id,
    amount: asNumber(item.amount),
    category,
    date,
    note: typeof item.note === "string" ? item.note : undefined,
    earner: typeof item.earner === "string" ? item.earner : undefined,
    createdAt,
    updatedAt,
  };
}

export function normalizeIncomes(raw: unknown): Income[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeIncome)
    .filter((income): income is Income => income !== null);
}

export function normalizeNote(raw: unknown): Note | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = asString(item.id);
  if (!id) return null;

  const date = fallbackTimestamp(item.date, item.createdAt);
  const createdAt = fallbackTimestamp(item.createdAt, item.date);
  const updatedAt = fallbackTimestamp(item.updatedAt, item.createdAt, item.date);

  return {
    id,
    title: asString(item.title),
    content: asString(item.content),
    category: (asString(item.category, "other") || "other") as Note["category"],
    date,
    amount: item.amount === undefined ? undefined : asNumber(item.amount),
    tags: Array.isArray(item.tags)
      ? item.tags.filter((tag): tag is string => typeof tag === "string")
      : undefined,
    isPinned: asBoolean(item.isPinned, false),
    createdAt,
    updatedAt,
  };
}

export function normalizeNotes(raw: unknown): Note[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeNote)
    .filter((note): note is Note => note !== null);
}

export function normalizeEvent(raw: unknown): Event | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = asString(item.id);
  const title = asString(item.title);
  const date = asString(item.date);
  const time = asString(item.time);
  if (!id || !title || !date || !time) return null;

  const reminderMinutesRaw = asNumber(item.reminderMinutes, 15);
  const reminderMinutes = (
    [5, 10, 15, 30, 60, 1440] as const
  ).includes(reminderMinutesRaw as 5 | 10 | 15 | 30 | 60 | 1440)
    ? (reminderMinutesRaw as 5 | 10 | 15 | 30 | 60 | 1440)
    : 15;

  return {
    id,
    title,
    description:
      typeof item.description === "string" ? item.description : undefined,
    date,
    time,
    location: typeof item.location === "string" ? item.location : undefined,
    category: (asString(item.category, "Other") || "Other") as Event["category"],
    reminderEnabled: asBoolean(item.reminderEnabled, false),
    reminderMinutes,
    notificationId:
      typeof item.notificationId === "string" ? item.notificationId : undefined,
    createdAt: fallbackTimestamp(item.createdAt, item.date),
    updatedAt: fallbackTimestamp(item.updatedAt, item.createdAt, item.date),
  };
}

export function normalizeEvents(raw: unknown): Event[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeEvent)
    .filter((event): event is Event => event !== null);
}

export function normalizeRecurringExpense(
  raw: unknown,
): RecurringExpense | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = asString(item.id);
  if (!id) return null;

  const frequencyValue = asString(item.frequency, RecurrenceFrequency.MONTHLY);
  const frequency = Object.values(RecurrenceFrequency).includes(
    frequencyValue as RecurrenceFrequency,
  )
    ? (frequencyValue as RecurrenceFrequency)
    : RecurrenceFrequency.MONTHLY;

  return {
    id,
    amount: asNumber(item.amount),
    category: asString(item.category, "other") || "other",
    note: typeof item.note === "string" ? item.note : undefined,
    spender: typeof item.spender === "string" ? item.spender : undefined,
    frequency,
    startDate: fallbackTimestamp(item.startDate, item.createdAt),
    lastGeneratedDate:
      typeof item.lastGeneratedDate === "string" || item.lastGeneratedDate === null
        ? (item.lastGeneratedDate as string | null)
        : null,
    enabled: asBoolean(item.enabled, true),
    createdAt: fallbackTimestamp(item.createdAt, item.startDate),
    updatedAt: fallbackTimestamp(item.updatedAt, item.createdAt, item.startDate),
  };
}

export function normalizeRecurringExpenses(raw: unknown): RecurringExpense[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeRecurringExpense)
    .filter((rule): rule is RecurringExpense => rule !== null);
}

export function normalizeFamilyMembers(
  raw: unknown,
  fallback: StoredFamilyMember[],
): StoredFamilyMember[] {
  if (!Array.isArray(raw)) return fallback;
  const members = raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const member = item as Record<string, unknown>;
      const id = asString(member.id);
      if (!id) return null;
      return {
        id,
        name: asString(member.name, id),
        icon: asString(member.icon, "people"),
        color: asString(member.color, "#9C27B0"),
      } satisfies StoredFamilyMember;
    })
    .filter((member): member is StoredFamilyMember => member !== null);

  return members.length > 0 ? members : fallback;
}
