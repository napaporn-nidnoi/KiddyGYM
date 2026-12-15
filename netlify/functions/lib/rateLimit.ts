export interface RateLimitResult {
  allowed: boolean;
  remainingPerMinute: number;
  remainingDailyGlobal: number;
  retryAfterSec: number;
  isDistributed: boolean;
  reason?: 'USER_RATE_LIMIT' | 'DAILY_GLOBAL_BUDGET';
}

const userMinuteWindows = new Map<string, number[]>();
let dailyCounter: { dayKey: string; count: number } = {
  dayKey: '',
  count: 0,
};

function getBangkokDayKey(nowMs: number): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(nowMs));
}

export function resetRateLimiterForTests(): void {
  userMinuteWindows.clear();
  dailyCounter = { dayKey: '', count: 0 };
}

export function checkAndConsumeRateLimit(
  uid: string,
  options?: {
    perMinuteLimit?: number;
    dailyGlobalLimit?: number;
    nowMs?: number;
  }
): RateLimitResult {
  const nowMs = options?.nowMs ?? Date.now();
  const perMinuteLimit = options?.perMinuteLimit ?? 5;
  const parsedBudget = Number(process.env.AI_DAILY_GLOBAL_BUDGET || '200');
  const dailyGlobalLimit =
    options?.dailyGlobalLimit ??
    (Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : 200);

  const dayKey = getBangkokDayKey(nowMs);
  if (dailyCounter.dayKey !== dayKey) {
    dailyCounter = { dayKey, count: 0 };
  }

  if (dailyCounter.count >= dailyGlobalLimit) {
    return {
      allowed: false,
      remainingPerMinute: 0,
      remainingDailyGlobal: 0,
      retryAfterSec: 3600,
      isDistributed: false,
      reason: 'DAILY_GLOBAL_BUDGET',
    };
  }

  const windowStart = nowMs - 60_000;
  const history = (userMinuteWindows.get(uid) ?? []).filter((ts) => ts > windowStart);
  if (history.length >= perMinuteLimit) {
    const oldest = history[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + 60_000 - nowMs) / 1000));
    userMinuteWindows.set(uid, history);
    return {
      allowed: false,
      remainingPerMinute: 0,
      remainingDailyGlobal: Math.max(0, dailyGlobalLimit - dailyCounter.count),
      retryAfterSec,
      isDistributed: false,
      reason: 'USER_RATE_LIMIT',
    };
  }

  history.push(nowMs);
  userMinuteWindows.set(uid, history);
  dailyCounter.count += 1;

  return {
    allowed: true,
    remainingPerMinute: Math.max(0, perMinuteLimit - history.length),
    remainingDailyGlobal: Math.max(0, dailyGlobalLimit - dailyCounter.count),
    retryAfterSec: 0,
    isDistributed: false,
  };
}
