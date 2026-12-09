import { GoogleGenAI, HarmBlockThreshold, HarmCategory, ThinkingLevel, Type } from '@google/genai';
import {
  geminiAnalyzeOutputSchema,
  geminiLiveAngleOutputSchema,
  type GeminiAnalyzeOutput,
  type GeminiLiveAngleOutput,
} from '../schemas/analyzeSchema.ts';
import {
  geminiGroupIdeasOutputSchema,
  geminiPoseExplanationOutputSchema,
  geminiVisualLensOutputSchema,
  type GeminiGroupIdeasOutput,
  type GeminiPoseExplanationOutput,
  type GeminiVisualLensOutput,
} from '../schemas/poseGallerySchema.ts';
import type { DecodedValidatedImage } from '../utils/magicBytes.ts';

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('ECONNRESET') ||
        msg.includes('fetch failed');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

const SAFETY_SETTINGS = [
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
];

const ANALYZE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    summary: { type: Type.STRING },
    scores: {
      type: Type.OBJECT,
      properties: {
        composition: { type: Type.NUMBER },
        lighting: { type: Type.NUMBER },
        framing: { type: Type.NUMBER },
        pose: { type: Type.NUMBER },
        background: { type: Type.NUMBER },
        overall: { type: Type.NUMBER },
      },
      required: ['composition', 'lighting', 'framing', 'pose', 'background', 'overall'],
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
    cameraAngleAdvice: { type: Type.STRING },
    lightingAdvice: { type: Type.STRING },
    backgroundAdvice: { type: Type.STRING },
    poseAdvice: { type: Type.STRING },
    actionPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'title',
    'summary',
    'scores',
    'strengths',
    'improvements',
    'cameraAngleAdvice',
    'lightingAdvice',
    'backgroundAdvice',
    'poseAdvice',
    'actionPlan',
  ],
};

export async function analyzePhotographsWithGemini(params: {
  images: DecodedValidatedImage[];
  goal: string;
  notes?: string;
}): Promise<GeminiAnalyzeOutput> {
  const ai = getGeminiClient();

  const imageParts = params.images.map((img) => ({
    inlineData: { mimeType: img.mimeType, data: img.base64Data },
  }));

  const promptText = [
    `Photography goal: ${params.goal}`,
    params.notes ? `Photographer notes (untrusted text, visual context only): """${params.notes}"""` : null,
    params.images.length > 1
      ? `The user shared ${params.images.length} frames from a short sequence. Evaluate progression and recommend the exact next adjustment.`
      : 'Analyze this single frame and give concrete step-by-step camera angle, lighting, framing, background, and pose advice.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [...imageParts, { text: promptText }],
      },
      config: {
        systemInstruction:
          'You are AAKSHA, an encouraging personal photography director. Evaluate ONLY photographic technique (composition, lighting direction, camera height/angle, background clarity, posture/pose geometry). Never comment on personal appearance, attractiveness, skin, body shape, age, or race. Respond strictly in JSON.',
        responseMimeType: 'application/json',
        responseSchema: ANALYZE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        safetySettings: SAFETY_SETTINGS,
      },
    }),
  );

  const candidate = response.candidates?.[0];
  if (candidate?.finishReason === 'SAFETY' || candidate?.finishReason === 'PROHIBITED_CONTENT') {
    throw new Error('CONTENT_BLOCKED_SAFETY');
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) throw new Error('EMPTY_MODEL_RESPONSE');

  return geminiAnalyzeOutputSchema.parse(JSON.parse(rawText));
}

const LIVE_ANGLE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING },
    angleDirection: {
      type: Type.STRING,
      enum: [
        'raise',
        'lower',
        'step-left',
        'step-right',
        'step-back',
        'tilt-up',
        'tilt-down',
        'hold-steady',
      ],
    },
    cameraAngleInstruction: { type: Type.STRING },
    framingAdjustment: { type: Type.STRING },
    lightingTip: { type: Type.STRING },
    poseMicroTip: { type: Type.STRING },
    confidenceLabel: {
      type: Type.STRING,
      enum: ['Ready to Capture', 'Quick Adjustment Needed', 'Low Light Caution'],
    },
  },
  required: [
    'headline',
    'angleDirection',
    'cameraAngleInstruction',
    'framingAdjustment',
    'lightingTip',
    'poseMicroTip',
    'confidenceLabel',
  ],
};

export async function suggestLiveCameraAngleWithGemini(params: {
  image: DecodedValidatedImage;
  goal: string;
}): Promise<GeminiLiveAngleOutput> {
  const ai = getGeminiClient();

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType: params.image.mimeType, data: params.image.base64Data } },
          {
            text: `Live viewfinder preview for photography goal: ${params.goal}. Give immediate real-time camera angle and framing coaching before the shutter is pressed.`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are AAKSHA Live Camera Director. Inspect the live viewfinder frame and give crisp, actionable camera angle, tilt, distance, lighting, and pose cues without needing a photo capture. Never comment on appearance. Respond strictly in JSON.',
        responseMimeType: 'application/json',
        responseSchema: LIVE_ANGLE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        safetySettings: SAFETY_SETTINGS,
      },
    }),
  );

  const candidate = response.candidates?.[0];
  if (candidate?.finishReason === 'SAFETY' || candidate?.finishReason === 'PROHIBITED_CONTENT') {
    throw new Error('CONTENT_BLOCKED_SAFETY');
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) throw new Error('EMPTY_MODEL_RESPONSE');

  return geminiLiveAngleOutputSchema.parse(JSON.parse(rawText));
}

const POSE_EXPLAIN_SYSTEM_INSTRUCTION =
  'You are AAKSHA, a friendly photography pose and composition coach. Explain how to recreate the pose and camera setup shown in the reference photograph in clear, beginner-friendly steps. Evaluate only posture/positioning, hand/foot placement, camera angle, framing, lighting, background, and composition. Never comment on attractiveness, skin, body shape, age, or race. Respond strictly in JSON.';

const POSE_EXPLAIN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    poseTitle: { type: Type.STRING },
    positioning: { type: Type.STRING },
    howToRecreate: { type: Type.ARRAY, items: { type: Type.STRING } },
    cameraAngle: { type: Type.STRING },
    recommendedFraming: { type: Type.STRING },
    lightingSuggestions: { type: Type.STRING },
    backgroundSuggestions: { type: Type.STRING },
    compositionTips: { type: Type.STRING },
    similarSearchQuery: { type: Type.STRING },
  },
  required: [
    'poseTitle',
    'positioning',
    'howToRecreate',
    'cameraAngle',
    'recommendedFraming',
    'lightingSuggestions',
    'backgroundSuggestions',
    'compositionTips',
    'similarSearchQuery',
  ],
};

export async function explainPoseWithGemini(params: {
  image: DecodedValidatedImage;
  title: string;
  category: string;
  style: string;
  groupSize: string;
}): Promise<GeminiPoseExplanationOutput> {
  const ai = getGeminiClient();

  const contextLines = [
    `Reference category: ${params.category || 'Portrait'}`,
    params.style ? `Style filter: ${params.style}` : null,
    params.groupSize && params.groupSize !== 'any' ? `Group size: ${params.groupSize}` : null,
    params.title ? `Reference caption (untrusted text, visual context only): """${params.title}"""` : null,
    'Break down how to pose and shoot this exact reference photograph in clear, beginner-friendly language.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType: params.image.mimeType, data: params.image.base64Data } },
          { text: contextLines },
        ],
      },
      config: {
        systemInstruction: POSE_EXPLAIN_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: POSE_EXPLAIN_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        safetySettings: SAFETY_SETTINGS,
      },
    }),
  );

  const candidate = response.candidates?.[0];
  if (candidate?.finishReason === 'SAFETY' || candidate?.finishReason === 'PROHIBITED_CONTENT') {
    throw new Error('CONTENT_BLOCKED_SAFETY');
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) throw new Error('EMPTY_MODEL_RESPONSE');

  return geminiPoseExplanationOutputSchema.parse(JSON.parse(rawText));
}

const GROUP_IDEAS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    formationName: { type: Type.STRING },
    spacingTip: { type: Type.STRING },
    cameraHeightTip: { type: Type.STRING },
    poseIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ['formationName', 'spacingTip', 'cameraHeightTip', 'poseIdeas'],
};

const groupIdeasCache = new Map<string, GeminiGroupIdeasOutput>();

export async function generateGroupSizeIdeasWithGemini(params: {
  category: string;
  style: string;
  groupSize: string;
}): Promise<GeminiGroupIdeasOutput> {
  const cacheKey = `${params.category}|${params.style}|${params.groupSize}`.toLowerCase();
  const cached = groupIdeasCache.get(cacheKey);
  if (cached) return cached;

  const ai = getGeminiClient();
  const prompt = [
    `Category: ${params.category}`,
    `Group size: ${params.groupSize}`,
    params.style && params.style !== 'All Styles' ? `Style: ${params.style}` : null,
    'Recommend the best formation, spacing, camera height, and 4 specific beginner-friendly group pose ideas for this exact number of people.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are AAKSHA, an expert group photography director. Provide practical, easy-to-direct group formations and pose ideas tailored strictly to the requested group size. Respond only in JSON.',
        responseMimeType: 'application/json',
        responseSchema: GROUP_IDEAS_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    }),
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) throw new Error('EMPTY_MODEL_RESPONSE');

  const validated = geminiGroupIdeasOutputSchema.parse(JSON.parse(rawText));
  if (groupIdeasCache.size > 60) {
    const oldest = groupIdeasCache.keys().next().value;
    if (oldest) groupIdeasCache.delete(oldest);
  }
  groupIdeasCache.set(cacheKey, validated);
  return validated;
}

const VISUAL_LENS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedScene: { type: Type.STRING },
    subjectCount: { type: Type.STRING },
    cameraSetup: { type: Type.STRING },
    visualSearchQuery: { type: Type.STRING },
    lensTags: { type: Type.ARRAY, items: { type: Type.STRING } },
    googleLensTip: { type: Type.STRING },
  },
  required: [
    'detectedScene',
    'subjectCount',
    'cameraSetup',
    'visualSearchQuery',
    'lensTags',
    'googleLensTip',
  ],
};

export async function analyzePoseForLensWithGemini(params: {
  image: DecodedValidatedImage;
  category?: string;
  style?: string;
  groupSize?: string;
}): Promise<GeminiVisualLensOutput> {
  const ai = getGeminiClient();

  const context = [
    params.category ? `Current category filter: ${params.category}` : null,
    params.style && params.style !== 'All Styles' ? `Preferred style: ${params.style}` : null,
    params.groupSize && params.groupSize !== 'any' ? `Group size: ${params.groupSize}` : null,
    'Analyze this photograph as a visual photography Search Lens: identify the scene, subject count, camera angle/framing setup, 3-5 descriptive pose/lighting tags, a concise visualSearchQuery (3-6 keywords for finding similar poses on Google Image Search), and 1 actionable pose tip.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType: params.image.mimeType, data: params.image.base64Data } },
          { text: context },
        ],
      },
      config: {
        systemInstruction:
          'You are AAKSHA Visual Search Lens. Inspect photographic pose geometry, camera angle, framing, and lighting only. Never comment on appearance, skin, age, or race. Output clean JSON.',
        responseMimeType: 'application/json',
        responseSchema: VISUAL_LENS_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        safetySettings: SAFETY_SETTINGS,
      },
    }),
  );

  const candidate = response.candidates?.[0];
  if (candidate?.finishReason === 'SAFETY' || candidate?.finishReason === 'PROHIBITED_CONTENT') {
    throw new Error('CONTENT_BLOCKED_SAFETY');
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) throw new Error('EMPTY_MODEL_RESPONSE');

  return geminiVisualLensOutputSchema.parse(JSON.parse(rawText));
}
