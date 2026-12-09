import type { AnalysisReport, LiveAngleSuggestion } from '../../shared/types';
import { auth } from '../lib/firebase';

export class AnalyzeApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'AnalyzeApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ServerStatus {
  ok: boolean;
  aiAvailable: boolean;
  googleCseConfigured?: boolean;
}

export async function fetchServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) return { ok: false, aiAvailable: false };
    return (await res.json()) as ServerStatus;
  } catch {
    return { ok: false, aiAvailable: false };
  }
}

export async function analyzeFramesWithServer(params: {
  images: { dataBase64: string }[];
  goal: string;
  notes?: string;
}): Promise<AnalysisReport> {
  const user = auth.currentUser;
  if (!user) {
    throw new AnalyzeApiError('Please sign in before analyzing photographs with Gemini.', 401);
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      goal: params.goal,
      notes: params.notes || '',
      consentAcknowledged: true,
      images: params.images,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & Partial<AnalysisReport>;

  if (!res.ok) {
    throw new AnalyzeApiError(
      payload.error || 'Unable to analyze photographs right now.',
      res.status,
      payload.code,
    );
  }

  return payload as AnalysisReport;
}

export async function requestLiveCameraAngle(params: {
  imageBase64: string;
  goal: string;
}): Promise<LiveAngleSuggestion> {
  const user = auth.currentUser;
  if (!user) {
    throw new AnalyzeApiError('Please sign in for live Gemini camera coaching.', 401);
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/live-angle', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      goal: params.goal,
      imageBase64: params.imageBase64,
      consentAcknowledged: true,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & Partial<LiveAngleSuggestion>;

  if (!res.ok) {
    throw new AnalyzeApiError(
      payload.error || 'Unable to inspect live viewfinder frame.',
      res.status,
      payload.code,
    );
  }

  return payload as LiveAngleSuggestion;
}
