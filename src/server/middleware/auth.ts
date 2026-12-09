import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

export interface AuthenticatedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

let cachedFirebaseApiKey: string | null = null;

function getFirebaseWebApiKey(): string {
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf-8');
  const parsed = JSON.parse(raw) as { apiKey?: string };
  if (!parsed.apiKey) {
    throw new Error('FIREBASE_CONFIG_MISSING_API_KEY');
  }
  cachedFirebaseApiKey = parsed.apiKey;
  return cachedFirebaseApiKey;
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const idToken = match[1].trim();
  if (idToken.length < 40 || idToken.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const apiKey = getFirebaseWebApiKey();
    const lookupUrl = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`;
    const verifyRes = await fetch(lookupUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      signal: AbortSignal.timeout(6000),
    });

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    const data = (await verifyRes.json()) as {
      users?: { localId?: string; email?: string; disabled?: boolean }[];
    };
    const userRecord = data.users?.[0];
    if (!userRecord?.localId || userRecord.disabled) {
      res.status(401).json({ error: 'Account could not be verified.' });
      return;
    }

    req.uid = userRecord.localId;
    req.userEmail = userRecord.email || '';
    next();
  } catch (err) {
    console.error('[AAKSHA Auth] Token lookup failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Unable to verify authentication session.' });
  }
}
