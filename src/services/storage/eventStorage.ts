import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n from "../../i18n";
import { Event } from "../../types/event.types";
import { normalizeEvents } from "./normalizeStoredData";

const STORAGE_KEY = "@expense_tracker:events";
const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1000;

class EventStorageService {
  /**
   * Retry helper function for storage operations
   */
  private async retryOperation<T>(
    operation: () => Promise<T>,
    attempts: number = MAX_RETRY_ATTEMPTS,
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let i = 0; i < attempts; i++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.warn(
          `Storage operation failed (attempt ${i + 1}/${attempts}):`,
          lastError.message,
        );

        // Wait before retrying (except on last attempt)
        if (i < attempts - 1) {
          await new Promise((resolve) =>
            setTimeout(resolve, RETRY_DELAY_MS * (i + 1)),
          );
        }
      }
    }

    throw lastError || new Error("Operation failed after retries");
  }

  /**
   * Sanitize and migrate events array from older app versions.
   */
  private sanitizeEvents(data: any): Event[] {
    return normalizeEvents(data);
  }

  /**
   * Save events array to AsyncStorage with retry mechanism
   */
  async saveEvents(events: Event[]): Promise<void> {
    try {
      await this.retryOperation(async () => {
        const jsonValue = JSON.stringify(events);
        await AsyncStorage.setItem(STORAGE_KEY, jsonValue);
      });
    } catch (error) {
      console.error("Error saving events after retries:", error);
      throw new Error(i18n.t("storageErrors.saveEvent"));
    }
  }

  /**
   * Load events from AsyncStorage with retry mechanism and data validation
   */
  async loadEvents(): Promise<Event[]> {
    try {
      return await this.retryOperation(async () => {
        const jsonValue = await AsyncStorage.getItem(STORAGE_KEY);

        if (jsonValue === null) {
          return [];
        }

        try {
          const parsedData = JSON.parse(jsonValue);
          const events = this.sanitizeEvents(parsedData);
          if (JSON.stringify(parsedData) !== JSON.stringify(events)) {
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(events));
          }
          return events;
        } catch (parseError) {
          console.error("Error parsing events data:", parseError);
          // Corrupted data - backup and clear
          await this.backupCorruptedData(jsonValue);
          await AsyncStorage.removeItem(STORAGE_KEY);
          return [];
        }
      });
    } catch (error) {
      console.error("Error loading events after retries:", error);
      return [];
    }
  }

  /**
   * Backup corrupted data for debugging
   */
  private async backupCorruptedData(corruptedData: string): Promise<void> {
    try {
      const backupKey = `${STORAGE_KEY}_corrupted_${Date.now()}`;
      await AsyncStorage.setItem(backupKey, corruptedData);
      console.log("Corrupted data backed up to:", backupKey);
    } catch (error) {
      console.error("Failed to backup corrupted data:", error);
    }
  }

  /**
   * Clear all events from AsyncStorage with retry mechanism
   */
  async clearEvents(): Promise<void> {
    try {
      await this.retryOperation(async () => {
        await AsyncStorage.removeItem(STORAGE_KEY);
      });
    } catch (error) {
      console.error("Error clearing events after retries:", error);
      throw new Error(i18n.t("storageErrors.deleteEvent"));
    }
  }
}

export default new EventStorageService();
