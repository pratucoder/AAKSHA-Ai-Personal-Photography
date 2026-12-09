import { z } from 'zod';

const ALLOWED_GOALS = new Set([
  'portrait',
  'group',
  'street',
  'product',
  'architecture',
  'candid',
]);

export const analyzeRequestSchema = z.object({
  goal: z
    .string()
    .trim()
    .refine((v) => ALLOWED_GOALS.has(v), 'Unsupported coaching goal.'),
  notes: z.string().trim().max(300).optional().default(''),
  consentAcknowledged: z.literal(true, {
    message: 'Explicit AI processing consent is required.',
  }),
  images: z
    .array(
      z.object({
        dataBase64: z.string().min(16).max(7_200_000),
      }),
    )
    .min(1, 'At least one photo or video frame is required.')
    .max(5, 'Up to 5 frames can be analyzed per coaching pass.'),
});

export const liveAngleRequestSchema = z.object({
  goal: z
    .string()
    .trim()
    .refine((v) => ALLOWED_GOALS.has(v), 'Unsupported coaching goal.'),
  consentAcknowledged: z.literal(true, {
    message: 'Explicit AI live coaching consent is required.',
  }),
  imageBase64: z.string().min(16).max(3_200_000),
});

export const geminiAnalyzeOutputSchema = z.object({
  title: z.string().trim().min(1).max(140),
  summary: z.string().trim().min(1).max(750),
  scores: z.object({
    composition: z.number().min(0).max(100),
    lighting: z.number().min(0).max(100),
    framing: z.number().min(0).max(100),
    pose: z.number().min(0).max(100),
    background: z.number().min(0).max(100),
    overall: z.number().min(0).max(100),
  }),
  strengths: z.array(z.string().trim().min(1).max(260)).min(1).max(6),
  improvements: z.array(z.string().trim().min(1).max(260)).min(1).max(6),
  cameraAngleAdvice: z.string().trim().min(1).max(500),
  lightingAdvice: z.string().trim().min(1).max(500),
  backgroundAdvice: z.string().trim().min(1).max(500),
  poseAdvice: z.string().trim().min(1).max(500),
  actionPlan: z.array(z.string().trim().min(1).max(260)).min(2).max(6),
});

export const geminiLiveAngleOutputSchema = z.object({
  headline: z.string().trim().min(1).max(110),
  angleDirection: z.enum([
    'raise',
    'lower',
    'step-left',
    'step-right',
    'step-back',
    'tilt-up',
    'tilt-down',
    'hold-steady',
  ]),
  cameraAngleInstruction: z.string().trim().min(1).max(300),
  framingAdjustment: z.string().trim().min(1).max(300),
  lightingTip: z.string().trim().min(1).max(260),
  poseMicroTip: z.string().trim().min(1).max(260),
  confidenceLabel: z.enum(['Ready to Capture', 'Quick Adjustment Needed', 'Low Light Caution']),
});

export type GeminiAnalyzeOutput = z.infer<typeof geminiAnalyzeOutputSchema>;
export type GeminiLiveAngleOutput = z.infer<typeof geminiLiveAngleOutputSchema>;
