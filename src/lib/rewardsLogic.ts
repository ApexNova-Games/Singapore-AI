export const DAILY_AD_REWARD_CAP = 5;
export const DAILY_CHECKIN_XP_BASE = 25;
export const DAILY_CHECKIN_XP_STREAK_BONUS = 5;
export const MAX_STREAK_BONUS_DAYS = 7;

export function getUtcDayString(tsMs: number = Date.now()): string {
  return new Date(tsMs).toISOString().slice(0, 10);
}

export function computeCheckInReward(lastDate: string | null, currentStreak: number, nowMs: number = Date.now()): {
  allowed: boolean;
  today: string;
  newStreak: number;
  xpEarned: number;
} {
  const today = getUtcDayString(nowMs);
  if (lastDate === today) {
    return { allowed: false, today, newStreak: currentStreak, xpEarned: 0 };
  }
  const yesterday = getUtcDayString(nowMs - 24 * 60 * 60 * 1000);
  const newStreak = lastDate === yesterday ? Math.min(365, currentStreak + 1) : 1;
  const bonus = Math.min(MAX_STREAK_BONUS_DAYS, Math.max(0, newStreak - 1)) * DAILY_CHECKIN_XP_STREAK_BONUS;
  return {
    allowed: true,
    today,
    newStreak,
    xpEarned: DAILY_CHECKIN_XP_BASE + bonus,
  };
}

export function isRewardExpired(expiresAt: string | null, nowMs: number = Date.now()): boolean {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  if (Number.isNaN(parsed)) return true;
  return parsed <= nowMs;
}

export function computeExpiryIso(expiresHours: number | null, nowMs: number = Date.now()): string | null {
  if (expiresHours === null || expiresHours <= 0) return null;
  return new Date(nowMs + expiresHours * 3600_000).toISOString();
}

export function canClaimRewardToday(
  dailyClaimsDate: string | null,
  dailyClaimsByReward: Record<string, number>,
  rewardId: string,
  dailyLimit: number,
  nowMs: number = Date.now(),
): { allowed: boolean; usedToday: number; today: string } {
  const today = getUtcDayString(nowMs);
  if (dailyClaimsDate !== today) {
    return { allowed: true, usedToday: 0, today };
  }
  const used = Number(dailyClaimsByReward[rewardId] || 0);
  return { allowed: used < dailyLimit, usedToday: used, today };
}

export function canClaimAdRewardToday(
  adRewardsDate: string | null,
  adRewardsToday: number,
  cap: number = DAILY_AD_REWARD_CAP,
  nowMs: number = Date.now(),
): { allowed: boolean; usedToday: number; remaining: number; today: string } {
  const today = getUtcDayString(nowMs);
  const used = adRewardsDate === today ? adRewardsToday : 0;
  return {
    allowed: used < cap,
    usedToday: used,
    remaining: Math.max(0, cap - used),
    today,
  };
}
