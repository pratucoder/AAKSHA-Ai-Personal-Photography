import type { NextFunction, Response } from 'express';
import rateLimit from 'express-rate-limit';
import type { AuthenticatedRequest } from './auth.ts';

export const apiIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this network. Please pause briefly and try again.' },
});

export const analyzeUserLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 25,
  keyGenerator: (req: AuthenticatedRequest) => req.uid || req.ip || 'anon',
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Photo analysis rate limit reached. Please wait a few minutes.' },
});

export const liveAngleUserLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 45,
  keyGenerator: (req: AuthenticatedRequest) => req.uid || req.ip || 'anon',
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Live camera angle rate limit reached. Pause briefly before resuming.' },
});

export const poseExplainLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  keyGenerator: (req: AuthenticatedRequest) => req.uid || req.ip || 'anon',
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Pose explanation rate limit reached. Please try again shortly.' },
});

const dailyAnalysisCounts = new Map<string, { day: string; count: number }>();
const dailyLiveCounts = new Map<string, { day: string; count: number }>();

function getUtcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export function dailyQuotaGuard(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const uid = req.uid || 'unknown';
  const today = getUtcDay();
  const entry = dailyAnalysisCounts.get(uid);
  if (!entry || entry.day !== today) {
    dailyAnalysisCounts.set(uid, { day: today, count: 1 });
    next();
    return;
  }
  if (entry.count >= 120) {
    res.status(429).json({
      error: 'Daily coaching quota reached for this account. Please continue tomorrow.',
    });
    return;
  }
  entry.count += 1;
  next();
}

export function liveDailyQuotaGuard(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const uid = req.uid || 'unknown';
  const today = getUtcDay();
  const entry = dailyLiveCounts.get(uid);
  if (!entry || entry.day !== today) {
    dailyLiveCounts.set(uid, { day: today, count: 1 });
    next();
    return;
  }
  if (entry.count >= 300) {
    res.status(429).json({
      error: 'Daily live camera coaching quota reached. Please continue tomorrow.',
    });
    return;
  }
  entry.count += 1;
  next();
}
