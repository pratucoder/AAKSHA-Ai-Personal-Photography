# AAKSHA – AI Personal Photography Coach

> *"AAKSHA – Your Personal AI Photography Director. See Better. Frame Better. Capture Better."*

AAKSHA is a full-stack AI photography coaching studio that analyzes photographs or captured frames across lighting, composition, framing, background, camera angle, and subject positioning, returning actionable step-by-step guidance to help users capture a stronger next shot.

## Architecture

```
Browser (React + TS + Tailwind + Canvas EXIF Stripper)
  ├── Firebase Auth (Google Sign-In / Email-Password) ──► Firebase ID Token
  ├── Direct Firestore SDK (Owner-Scoped Rules) ───────► /users/{uid}/sessions & private/account
  └── POST /api/analyze (Bearer ID Token + Base64 Frame)
         │
         ▼
Express Server (server.ts)
  ├── Helmet (CSP) + Strict CORS Allowlist + 8MB Limit
  ├── Firebase Admin verifyIdToken() Auth Middleware
  ├── Per-IP & Per-User Rate Limit + Daily Quota Guard
  ├── Zod Request Validation + Magic-Byte Check (JPEG/PNG/WebP <= 5MB)
  └── @google/genai (gemini-4-hydrogen, responseSchema JSON)
```

## Setup & Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

```
GEMINI_API_KEY=your_server_side_gemini_key
APP_URL=http://localhost:3000
NODE_ENV=development
```

Run locally:

```bash
npm install
npm run dev
```

Build and run production server:

```bash
npm run build
npm start
```

## Security & Privacy Safeguards

- **Server-Only Gemini Key**: `GEMINI_API_KEY` is accessed strictly on the Express server via `process.env` and never bundled into client assets.
- **Authenticated API Routes**: `POST /api/analyze` verifies Firebase ID tokens via `firebase-admin/auth`. Unauthenticated requests return `401`.
- **Owner-Isolated Firestore Rules**: `/users/{uid}`, `/users/{uid}/private/account`, and `/users/{uid}/sessions/{sessionId}` enforce `request.auth.uid == userId` with strict schema validation and PII isolation.
- **EXIF & GPS Stripping**: Client-side Canvas resizing recompresses uploads before transmission, removing EXIF camera and GPS metadata.
- **Magic-Byte Verification**: Server inspects binary headers (JPEG/PNG/WebP) and enforces a 5 MB per-image cap and 6-image max.
- **Explicit Consent & Memory Processing**: Users grant consent before the first image goes to Gemini; images are processed in memory and discarded immediately unless the user opts in to saving history thumbnails.
- **Responsible AI**: Coaching evaluates photographic technique only (never appearance, skin, age, or body) and includes safe-content handling.

## Honest Limitations

- **Capture-and-Analyze Workflow**: Browsers do not stream continuous real-time Gemini video coaching; users capture or upload a frame explicitly for analysis.
- **Browser Camera Hardware**: Most mobile and desktop browsers cannot override manual ISO or shutter speed via Web APIs; guidance focuses on framing, light positioning, and tap-to-expose tips.
- **Pose Guides**: Pose Studio provides visual framing silhouettes rather than live body-tracking telemetry.
- **Demo Mode**: When no `GEMINI_API_KEY` is configured or when using one-click **Try Demo**, AAKSHA displays a persistent Demo Mode banner and never labels sample data as live Gemini output.

## Quick Judge Demo Script (Phase 1)

1. Click **Try Demo** (or sign in with Google) on the landing page.
2. Open **AI Coach** from the dashboard CTA **Start Photography Session**.
3. Pick **Sample Frames → Cafe Portrait (Needs Rescue)** (or upload/capture a photo).
4. Review the 10 structured coaching cards, technique score, and **Step-by-Step Next Shot Action Plan**.
5. Open **AI Director** to walk through the checklist or inspect saved sessions in **Photo Analysis** and **My Profile**.
