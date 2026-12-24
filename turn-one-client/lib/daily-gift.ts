/** Once per day in UTC, 00:00 to 00:00 (DailyGiftService.cs). */
export const DAILY_GIFT = { coins: 50, xp: 25 };

export const nextGiftAt = (now: Date): Date => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
