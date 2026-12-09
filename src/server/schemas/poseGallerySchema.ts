import { z } from 'zod';

export const poseSearchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Please enter a pose search keyword.').max(120),
  category: z.string().trim().max(64).optional().default(''),
  style: z.string().trim().max(48).optional().default(''),
  groupSize: z.string().trim().max(32).optional().default(''),
  page: z.coerce.number().int().min(1).max(10).optional().default(1),
  engine: z.enum(['auto', 'google_cse', 'openverse']).optional().default('auto'),
});

export const poseExplainRequestSchema = z
  .object({
    imageUrl: z.string().trim().url().max(600).optional(),
    imageBase64: z.string().min(16).max(7_200_000).optional(),
    title: z.string().trim().max(160).optional().default('Pose Reference'),
    category: z.string().trim().max(64).optional().default('Portrait'),
    style: z.string().trim().max(48).optional().default(''),
    groupSize: z.string().trim().max(32).optional().default(''),
    consentAcknowledged: z.literal(true, {
      message: 'Explicit AI image processing consent is required.',
    }),
  })
  .refine((val) => Boolean(val.imageUrl || val.imageBase64), {
    message: 'Either an image URL or uploaded image frame is required.',
  });

export const groupIdeasRequestSchema = z.object({
  category: z.string().trim().min(1).max(64),
  style: z.string().trim().max(48).optional().default(''),
  groupSize: z.string().trim().min(1).max(32),
});

export const geminiPoseExplanationOutputSchema = z.object({
  poseTitle: z.string().trim().min(1).max(120),
  positioning: z.string().trim().min(1).max(900),
  howToRecreate: z.array(z.string().trim().min(1).max(260)).min(2).max(7),
  cameraAngle: z.string().trim().min(1).max(600),
  recommendedFraming: z.string().trim().min(1).max(600),
  lightingSuggestions: z.string().trim().min(1).max(600),
  backgroundSuggestions: z.string().trim().min(1).max(600),
  compositionTips: z.string().trim().min(1).max(600),
  similarSearchQuery: z.string().trim().min(2).max(80),
});

export const geminiGroupIdeasOutputSchema = z.object({
  formationName: z.string().trim().min(1).max(100),
  spacingTip: z.string().trim().min(1).max(320),
  cameraHeightTip: z.string().trim().min(1).max(320),
  poseIdeas: z.array(z.string().trim().min(1).max(240)).min(3).max(6),
});

export const poseLensRequestSchema = z
  .object({
    imageUrl: z.string().trim().url().max(600).optional(),
    imageBase64: z.string().min(16).max(7_200_000).optional(),
    category: z.string().trim().max(64).optional().default(''),
    style: z.string().trim().max(48).optional().default(''),
    groupSize: z.string().trim().max(32).optional().default(''),
    consentAcknowledged: z.literal(true, {
      message: 'Explicit AI image processing consent is required.',
    }),
  })
  .refine((val) => Boolean(val.imageUrl || val.imageBase64), {
    message: 'Either an image URL or photo frame is required for Search Lens.',
  });

export const geminiVisualLensOutputSchema = z.object({
  detectedScene: z.string().trim().min(1).max(160),
  subjectCount: z.string().trim().min(1).max(48),
  cameraSetup: z.string().trim().min(1).max(180),
  visualSearchQuery: z.string().trim().min(2).max(100),
  lensTags: z.array(z.string().trim().min(1).max(40)).min(2).max(6),
  googleLensTip: z.string().trim().min(1).max(280),
});

export type GeminiPoseExplanationOutput = z.infer<typeof geminiPoseExplanationOutputSchema>;
export type GeminiGroupIdeasOutput = z.infer<typeof geminiGroupIdeasOutputSchema>;
export type GeminiVisualLensOutput = z.infer<typeof geminiVisualLensOutputSchema>;
