import 'dotenv/config';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import { requireFirebaseAuth, type AuthenticatedRequest } from './src/server/middleware/auth.ts';
import {
  analyzeUserLimiter,
  apiIpLimiter,
  dailyQuotaGuard,
  liveAngleUserLimiter,
  liveDailyQuotaGuard,
  poseExplainLimiter,
} from './src/server/middleware/rateLimit.ts';
import { analyzeRequestSchema, liveAngleRequestSchema } from './src/server/schemas/analyzeSchema.ts';
import {
  groupIdeasRequestSchema,
  poseExplainRequestSchema,
  poseLensRequestSchema,
  poseSearchQuerySchema,
} from './src/server/schemas/poseGallerySchema.ts';
import {
  analyzePhotographsWithGemini,
  analyzePoseForLensWithGemini,
  explainPoseWithGemini,
  generateGroupSizeIdeasWithGemini,
  isGeminiConfigured,
  suggestLiveCameraAngleWithGemini,
} from './src/server/services/gemini.ts';
import {
  buildGoogleImagesSearchUrl,
  isGoogleCseConfigured,
  searchPoseReferenceImages,
} from './src/server/services/imageSearch.ts';
import { validateAndDecodeImage } from './src/server/utils/magicBytes.ts';
import { fetchSafeExternalImage } from './src/server/utils/safeImageFetch.ts';

const isProduction = process.env.NODE_ENV === 'production';

function resolveServerPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isInteger(cliPort) && cliPort > 0 && cliPort < 65536) {
      return cliPort;
    }
  }
  if (isProduction) {
    return Number(process.env.PORT) || 3000;
  }
  return 3000;
}

const PORT = resolveServerPort();

function buildAllowedOrigins(): Set<string> {
  const allowed = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (process.env.APP_URL) {
    try {
      allowed.add(new URL(process.env.APP_URL).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  return allowed;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: isProduction
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", "'unsafe-inline'", 'https://apis.google.com'],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
              connectSrc: [
                "'self'",
                'https://identitytoolkit.googleapis.com',
                'https://securetoken.googleapis.com',
                'https://firestore.googleapis.com',
                'https://www.googleapis.com',
                'https://*.googleapis.com',
              ],
              frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
            },
          }
        : false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  const allowedOrigins = buildAllowedOrigins();
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      const isAllowed =
        allowedOrigins.has(origin) ||
        /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.run\.app$/i.test(origin);
      if (!isAllowed) {
        next(new Error('CORS_ORIGIN_NOT_ALLOWED'));
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '8mb' }));
  app.use('/api', apiIpLimiter);

  app.get('/api/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiAvailable: isGeminiConfigured(),
      googleCseConfigured: isGoogleCseConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  app.post(
    '/api/analyze',
    requireFirebaseAuth,
    analyzeUserLimiter,
    dailyQuotaGuard,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!isGeminiConfigured()) {
        res.status(503).json({
          code: 'DEMO_MODE_ONLY',
          error: 'Live Gemini analysis requires a server GEMINI_API_KEY.',
        });
        return;
      }

      const parsedBody = analyzeRequestSchema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({
          error: parsedBody.error.issues[0]?.message || 'Invalid photo analysis request.',
        });
        return;
      }

      let validatedImages;
      try {
        validatedImages = parsedBody.data.images.map((item) =>
          validateAndDecodeImage(item.dataBase64),
        );
      } catch (err) {
        const code = err instanceof Error ? err.message : 'INVALID_IMAGE';
        const message =
          code === 'IMAGE_SIZE_OUT_OF_BOUNDS'
            ? 'Each photograph must be 5 MB or smaller.'
            : 'Unsupported image format. Please provide a valid JPEG, PNG, or WebP photograph.';
        res.status(400).json({ error: message });
        return;
      }

      try {
        const analysis = await analyzePhotographsWithGemini({
          images: validatedImages,
          goal: parsedBody.data.goal,
          notes: parsedBody.data.notes,
        });

        res.json({
          mode: 'gemini',
          goal: parsedBody.data.goal,
          ...analysis,
          disclaimer:
            'AI suggestions are photographic guidance only and evaluate technique rather than appearance.',
        });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
        console.error('[AAKSHA /api/analyze] Analysis error code:', code);

        if (code === 'CONTENT_BLOCKED_SAFETY') {
          res.status(422).json({
            error: 'This image could not be analyzed under responsible content safety guidelines.',
          });
          return;
        }
        if (code.includes('RESOURCE_EXHAUSTED') || code.includes('429')) {
          res.status(429).json({
            error: 'AI service quota is temporarily busy. Please try again in a moment.',
          });
          return;
        }
        res.status(502).json({
          error: 'Unable to complete photo analysis right now. Please retry.',
        });
      }
    },
  );

  app.post(
    '/api/live-angle',
    requireFirebaseAuth,
    liveAngleUserLimiter,
    liveDailyQuotaGuard,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!isGeminiConfigured()) {
        res.status(503).json({
          code: 'DEMO_MODE_ONLY',
          error: 'Live AI angle coaching requires a server Gemini API key.',
        });
        return;
      }

      const parsedBody = liveAngleRequestSchema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({
          error: parsedBody.error.issues[0]?.message || 'Invalid live frame payload.',
        });
        return;
      }

      let validatedImage;
      try {
        validatedImage = validateAndDecodeImage(parsedBody.data.imageBase64);
      } catch {
        res.status(400).json({ error: 'Invalid live video frame encoding.' });
        return;
      }

      try {
        const suggestion = await suggestLiveCameraAngleWithGemini({
          image: validatedImage,
          goal: parsedBody.data.goal,
        });

        res.json({
          mode: 'gemini',
          goal: parsedBody.data.goal,
          ...suggestion,
          analyzedAtIso: new Date().toISOString(),
        });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
        console.error('[AAKSHA /api/live-angle] Error code:', code);
        if (code === 'CONTENT_BLOCKED_SAFETY') {
          res.status(422).json({ error: 'Live frame paused under content safety guidelines.' });
          return;
        }
        res.status(502).json({ error: 'Unable to inspect live frame right now.' });
      }
    },
  );

  app.get('/api/pose-gallery/search', async (req: Request, res: Response) => {
    const parsedQuery = poseSearchQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({
        error: parsedQuery.error.issues[0]?.message || 'Invalid pose search parameters.',
      });
      return;
    }

    try {
      const searchPayload = await searchPoseReferenceImages(parsedQuery.data);
      res.json(searchPayload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SEARCH_FAILED';
      console.error('[AAKSHA /api/pose-gallery/search] Search error:', msg);
      res.status(502).json({
        error: 'Unable to fetch pose reference photographs right now. Please retry.',
      });
    }
  });

  app.post(
    '/api/pose-gallery/explain',
    requireFirebaseAuth,
    poseExplainLimiter,
    dailyQuotaGuard,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!isGeminiConfigured()) {
        res.status(503).json({
          code: 'DEMO_MODE_ONLY',
          error: 'Live AI pose explanation requires a server Gemini API key.',
        });
        return;
      }

      const parsedBody = poseExplainRequestSchema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({
          error: parsedBody.error.issues[0]?.message || 'Invalid pose explanation request.',
        });
        return;
      }

      let validatedImage;
      try {
        if (parsedBody.data.imageBase64) {
          validatedImage = validateAndDecodeImage(parsedBody.data.imageBase64);
        } else if (parsedBody.data.imageUrl) {
          validatedImage = await fetchSafeExternalImage(parsedBody.data.imageUrl);
        } else {
          res.status(400).json({ error: 'No image provided for pose explanation.' });
          return;
        }
      } catch (err) {
        const code = err instanceof Error ? err.message : 'IMAGE_FETCH_FAILED';
        res.status(400).json({
          error:
            code === 'UNSAFE_IMAGE_HOST' || code === 'UNSAFE_IMAGE_URL'
              ? 'This reference image host is not permitted for server inspection.'
              : 'Could not load this reference image cleanly. Try another photograph or upload/import your own.',
        });
        return;
      }

      try {
        const explanation = await explainPoseWithGemini({
          image: validatedImage,
          title: parsedBody.data.title,
          category: parsedBody.data.category,
          style: parsedBody.data.style,
          groupSize: parsedBody.data.groupSize,
        });

        res.json({
          mode: 'gemini',
          ...explanation,
          disclaimer:
            'AI pose explanations focus on positioning, camera angle, framing, lighting, and composition.',
        });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
        console.error('[AAKSHA /api/pose-gallery/explain] Error code:', code);
        if (code === 'CONTENT_BLOCKED_SAFETY') {
          res.status(422).json({
            error: 'This reference photograph could not be analyzed under safety guidelines.',
          });
          return;
        }
        res.status(502).json({
          error: 'Unable to generate pose explanation right now. Please retry.',
        });
      }
    },
  );

  app.post(
    '/api/pose-gallery/group-ideas',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!isGeminiConfigured()) {
        res.status(503).json({
          code: 'DEMO_MODE_ONLY',
          error: 'Live group pose recommendations require a server Gemini API key.',
        });
        return;
      }

      const parsedBody = groupIdeasRequestSchema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({
          error: parsedBody.error.issues[0]?.message || 'Invalid group recommendation request.',
        });
        return;
      }

      try {
        const ideas = await generateGroupSizeIdeasWithGemini(parsedBody.data);
        res.json({
          groupSize: parsedBody.data.groupSize,
          ...ideas,
        });
      } catch (err) {
        console.error('[AAKSHA /api/pose-gallery/group-ideas] Error:', err);
        res.status(502).json({
          error: 'Unable to generate group pose recommendations right now.',
        });
      }
    },
  );

  app.post(
    '/api/pose-gallery/lens',
    requireFirebaseAuth,
    poseExplainLimiter,
    dailyQuotaGuard,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!isGeminiConfigured()) {
        res.status(503).json({
          code: 'DEMO_MODE_ONLY',
          error: 'Visual Search Lens requires a server Gemini API key.',
        });
        return;
      }

      const parsedBody = poseLensRequestSchema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({
          error: parsedBody.error.issues[0]?.message || 'Invalid Search Lens request.',
        });
        return;
      }

      let validatedImage;
      try {
        if (parsedBody.data.imageBase64) {
          validatedImage = validateAndDecodeImage(parsedBody.data.imageBase64);
        } else if (parsedBody.data.imageUrl) {
          validatedImage = await fetchSafeExternalImage(parsedBody.data.imageUrl);
        } else {
          res.status(400).json({ error: 'No photograph provided for Search Lens.' });
          return;
        }
      } catch (err) {
        const code = err instanceof Error ? err.message : 'IMAGE_FETCH_FAILED';
        res.status(400).json({
          error:
            code === 'UNSAFE_IMAGE_HOST' || code === 'UNSAFE_IMAGE_URL'
              ? 'This image URL host is not permitted for server inspection.'
              : 'Could not read this photograph for Search Lens. Try uploading the image directly.',
        });
        return;
      }

      try {
        const lensInsight = await analyzePoseForLensWithGemini({
          image: validatedImage,
          category: parsedBody.data.category,
          style: parsedBody.data.style,
          groupSize: parsedBody.data.groupSize,
        });

        const searchResult = await searchPoseReferenceImages({
          q: lensInsight.visualSearchQuery,
          category: parsedBody.data.category || 'Pose Reference',
          style: parsedBody.data.style || '',
          groupSize: parsedBody.data.groupSize || '',
          page: 1,
        });

        const googleLensUrl = parsedBody.data.imageUrl
          ? `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(parsedBody.data.imageUrl)}`
          : 'https://lens.google.com/';

        res.json({
          mode: 'gemini',
          ...lensInsight,
          googleLensUrl,
          googleSearchUrl:
            searchResult.googleSearchUrl ||
            buildGoogleImagesSearchUrl(lensInsight.visualSearchQuery),
          provider: searchResult.provider,
          googleCseConfigured: searchResult.googleCseConfigured,
          results: searchResult.results,
        });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
        console.error('[AAKSHA /api/pose-gallery/lens] Error code:', code);
        if (code === 'CONTENT_BLOCKED_SAFETY') {
          res.status(422).json({
            error: 'This image could not be scanned under safety guidelines.',
          });
          return;
        }
        res.status(502).json({
          error: 'Unable to run Visual Search Lens right now. Please retry.',
        });
      }
    },
  );

  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err.message === 'CORS_ORIGIN_NOT_ALLOWED') {
      res.status(403).json({ error: 'Origin not permitted.' });
      return;
    }
    if ('type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload exceeds the 8 MB upload limit.' });
      return;
    }
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    next(err);
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AAKSHA server listening on port ${PORT}`);
  });
}

void startServer();
