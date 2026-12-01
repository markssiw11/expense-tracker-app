import AsyncStorage from "@react-native-async-storage/async-storage";
import { Expense, ExpenseCategory } from "../types";
import {
  SplitBalance,
  SplitExpense,
  SplitParticipant,
  SplitShare,
  SplitTrip,
} from "../types/splitExpense.types";

const STORAGE_KEY = "@expense_tracker:split_trips";

export function createEqualShares(
  amount: number,
  participantIds: string[],
): SplitShare[] {
  if (participantIds.length === 0) return [];
  const totalCents = Math.round(amount * 100);
  const baseCents = Math.floor(totalCents / participantIds.length);
  const remainder = totalCents - baseCents * participantIds.length;

  return participantIds.map((participantId, index) => ({
    participantId,
    amount: (baseCents + (index < remainder ? 1 : 0)) / 100,
  }));
}

function normalizeShares(
  rawShares: unknown,
  amount: number,
  participantIds: string[],
): SplitShare[] {
  const shares = Array.isArray(rawShares)
    ? rawShares.filter(
        (share): share is SplitShare =>
          !!share &&
          typeof share === "object" &&
          typeof (share as SplitShare).participantId === "string" &&
          Number.isFinite(Number((share as SplitShare).amount)),
      ).map((share) => ({
        participantId: share.participantId,
        amount: Number(share.amount),
      }))
    : [];

  // Old/corrupt expenses may miss shares after schema updates.
  if (shares.length === 0 && amount > 0 && participantIds.length > 0) {
    return createEqualShares(amount, participantIds);
  }
  return shares;
}

function normalizeExpense(
  expense: unknown,
  participantIds: string[],
): SplitExpense | null {
  if (!expense || typeof expense !== "object") return null;
  const item = expense as Partial<SplitExpense>;
  if (typeof item.id !== "string" || !item.id) return null;

  const amount = Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0;
  const paidById = typeof item.paidById === "string" ? item.paidById : "";
  const fallbackParticipants =
    participantIds.length > 0
      ? participantIds
      : paidById
        ? [paidById]
        : [];

  return {
    id: item.id,
    title: typeof item.title === "string" ? item.title : "",
    amount,
    paidById,
    date:
      typeof item.date === "string" && item.date.trim()
        ? item.date
        : new Date().toISOString().slice(0, 10),
    shares: normalizeShares(item.shares, amount, fallbackParticipants),
  };
}

function normalizeParticipants(raw: unknown): SplitParticipant[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const participant = item as Partial<SplitParticipant>;
      if (typeof participant.id !== "string" || !participant.id) return null;
      return {
        id: participant.id,
        name:
          typeof participant.name === "string" && participant.name.trim()
            ? participant.name
            : participant.id,
      };
    })
    .filter((participant): participant is SplitParticipant => participant !== null);
}

export function normalizeSplitTrips(raw: unknown): SplitTrip[] {
  if (!Array.isArray(raw)) return [];

  const trips: SplitTrip[] = [];
  for (const trip of raw) {
    if (!trip || typeof trip !== "object") continue;
    const item = trip as Partial<SplitTrip>;
    if (typeof item.id !== "string" || !item.id) continue;

    const participants = normalizeParticipants(item.participants);
    const participantIds = participants.map((participant) => participant.id);
    const normalized: SplitTrip = {
      id: item.id,
      name:
        typeof item.name === "string" && item.name.trim()
          ? item.name
          : "Trip",
      createdAt:
        typeof item.createdAt === "string" && item.createdAt
          ? item.createdAt
          : new Date().toISOString(),
      includeInPersonalExpenses: Boolean(item.includeInPersonalExpenses),
      participants,
      expenses: Array.isArray(item.expenses)
        ? item.expenses
            .map((expense) => normalizeExpense(expense, participantIds))
            .filter((expense): expense is SplitExpense => expense !== null)
        : [],
    };

    if (
      typeof item.personalParticipantId === "string" &&
      participantIds.includes(item.personalParticipantId)
    ) {
      normalized.personalParticipantId = item.personalParticipantId;
    }

    trips.push(normalized);
  }

  return trips;
}

export function calculateSplitBalances(
  participants: SplitParticipant[] | null | undefined,
  expenses: SplitExpense[] | null | undefined,
): SplitBalance[] {
  const safeParticipants = Array.isArray(participants) ? participants : [];
  const safeExpenses = Array.isArray(expenses) ? expenses : [];

  const balances = new Map(
    safeParticipants.map((participant) => [
      participant.id,
      { participantId: participant.id, paid: 0, share: 0 },
    ]),
  );

  for (const expense of safeExpenses) {
    const amount = Number.isFinite(expense?.amount) ? expense.amount : 0;
    const payer = balances.get(expense?.paidById);
    if (payer) payer.paid += amount;

    for (const share of expense?.shares ?? []) {
      const participant = balances.get(share.participantId);
      if (participant && Number.isFinite(share.amount)) {
        participant.share += share.amount;
      }
    }
  }

  return Array.from(balances.values()).map((balance) => ({
    ...balance,
    balance: Math.round((balance.paid - balance.share) * 100) / 100,
  }));
}

export function buildPersonalSplitExpenses(
  trips: SplitTrip[] | null | undefined,
): Expense[] {
  if (!Array.isArray(trips)) return [];

  return trips.flatMap((trip) => {
    if (!trip?.includeInPersonalExpenses || !trip.personalParticipantId) {
      return [];
    }

    const participants = Array.isArray(trip.participants)
      ? trip.participants
      : [];
    const expenses = Array.isArray(trip.expenses) ? trip.expenses : [];
    const participant = participants.find(
      (item) => item.id === trip.personalParticipantId,
    );
    if (!participant) return [];

    return expenses.flatMap((expense) => {
      const share = (expense?.shares ?? []).find(
        (item) => item.participantId === participant.id,
      );
      if (!share || !Number.isFinite(share.amount) || share.amount <= 0) {
        return [];
      }

      const date =
        typeof expense.date === "string" && expense.date.trim()
          ? expense.date.slice(0, 10)
          : new Date().toISOString().slice(0, 10);
      const timestamp = `${date}T12:00:00.000Z`;
      return [
        {
          id: `split:${trip.id}:${expense.id}`,
          amount: share.amount,
          category: ExpenseCategory.OTHER,
          date: timestamp,
          note: `${trip.name ?? "Trip"}: ${expense.title ?? ""}`,
          splitExpenseSource: { tripId: trip.id, expenseId: expense.id },
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ];
    });
  });
}

export async function loadSplitTrips(): Promise<SplitTrip[]> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    const trips = normalizeSplitTrips(parsed);
    // Rewrite migrated legacy payloads so later loads stay stable.
    if (JSON.stringify(parsed) !== JSON.stringify(trips)) {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
    }
    return trips;
  } catch {
    return [];
  }
}

export async function saveSplitTrips(trips: SplitTrip[]): Promise<void> {
  await AsyncStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(normalizeSplitTrips(trips)),
  );
}
