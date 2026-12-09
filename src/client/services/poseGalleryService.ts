import type {
  GroupSizeGuidance,
  PoseExplanation,
  PoseSearchResponse,
  VisualLensResult,
} from '../../shared/types';
import { auth } from '../lib/firebase';
import { AnalyzeApiError } from './analyzeService';

export async function searchPoseReferences(params: {
  q: string;
  category?: string;
  style?: string;
  groupSize?: string;
  page?: number;
  engine?: 'auto' | 'google_cse' | 'openverse';
}): Promise<PoseSearchResponse> {
  const url = new URL('/api/pose-gallery/search', window.location.origin);
  url.searchParams.set('q', params.q);
  if (params.category) url.searchParams.set('category', params.category);
  if (params.style && params.style !== 'All Styles') url.searchParams.set('style', params.style);
  if (params.groupSize && params.groupSize !== 'any') {
    url.searchParams.set('groupSize', params.groupSize);
  }
  url.searchParams.set('page', String(params.page || 1));
  if (params.engine) url.searchParams.set('engine', params.engine);

  const res = await fetch(url.toString(), { method: 'GET' });
  const payload = (await res.json().catch(() => ({}))) as { error?: string } & Partial<PoseSearchResponse>;

  if (!res.ok) {
    throw new AnalyzeApiError(
      payload.error || 'Could not search pose references right now.',
      res.status,
    );
  }

  if (!Array.isArray(payload.results)) {
    throw new AnalyzeApiError('Received an unexpected search response format. Please retry.', 502);
  }

  const fallbackGoogleUrl = `https://www.google.com/search?tbm=isch&safe=active&q=${encodeURIComponent(
    payload.queryUsed || `${params.q} photography pose`,
  )}`;

  return {
    provider: payload.provider || 'openverse',
    googleCseConfigured: Boolean(payload.googleCseConfigured),
    googleSearchUrl:
      typeof payload.googleSearchUrl === 'string' && payload.googleSearchUrl.startsWith('https://')
        ? payload.googleSearchUrl
        : fallbackGoogleUrl,
    fallbackNotice: typeof payload.fallbackNotice === 'string' ? payload.fallbackNotice : undefined,
    queryUsed: payload.queryUsed || params.q,
    totalEstimate:
      typeof payload.totalEstimate === 'number' ? payload.totalEstimate : payload.results.length,
    results: payload.results,
  };
}

export async function requestPoseExplanation(params: {
  imageUrl?: string;
  imageBase64?: string;
  title: string;
  category: string;
  style?: string;
  groupSize?: string;
}): Promise<PoseExplanation> {
  const user = auth.currentUser;
  if (!user) {
    throw new AnalyzeApiError('Please sign in to generate Gemini AI pose explanations.', 401);
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/pose-gallery/explain', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      imageUrl: params.imageUrl,
      imageBase64: params.imageBase64,
      title: params.title,
      category: params.category,
      style: params.style || '',
      groupSize: params.groupSize || '',
      consentAcknowledged: true,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & Partial<PoseExplanation>;

  if (!res.ok) {
    throw new AnalyzeApiError(
      payload.error || 'Could not explain this pose right now.',
      res.status,
      payload.code,
    );
  }

  if (typeof payload.poseTitle !== 'string' || !Array.isArray(payload.howToRecreate)) {
    throw new AnalyzeApiError('Received an incomplete pose explanation. Please retry.', 502);
  }

  return {
    mode: payload.mode || 'gemini',
    poseTitle: payload.poseTitle,
    positioning: payload.positioning || '',
    howToRecreate: payload.howToRecreate,
    cameraAngle: payload.cameraAngle || '',
    recommendedFraming: payload.recommendedFraming || '',
    lightingSuggestions: payload.lightingSuggestions || '',
    backgroundSuggestions: payload.backgroundSuggestions || '',
    compositionTips: payload.compositionTips || '',
    similarSearchQuery: payload.similarSearchQuery || `${params.category} poses`,
    disclaimer: payload.disclaimer || '',
  };
}

export async function requestGroupSizeIdeas(params: {
  category: string;
  style?: string;
  groupSize: string;
}): Promise<GroupSizeGuidance> {
  const user = auth.currentUser;
  if (!user) {
    throw new AnalyzeApiError('Sign in required for Gemini group recommendations.', 401);
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/pose-gallery/group-ideas', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      category: params.category,
      style: params.style || '',
      groupSize: params.groupSize,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & Partial<GroupSizeGuidance>;

  if (!res.ok) {
    throw new AnalyzeApiError(
      payload.error || 'Could not load group recommendations.',
      res.status,
      payload.code,
    );
  }

  if (typeof payload.formationName !== 'string' || !Array.isArray(payload.poseIdeas)) {
    throw new AnalyzeApiError('Received an incomplete group recommendation payload.', 502);
  }

  return {
    groupSize: payload.groupSize || params.groupSize,
    formationName: payload.formationName,
    spacingTip: payload.spacingTip || '',
    cameraHeightTip: payload.cameraHeightTip || '',
    poseIdeas: payload.poseIdeas,
  };
}

export function buildDemoPoseExplanation(
  title: string,
  category: string,
  groupSize?: string,
): PoseExplanation {
  const isGroup = /group|friends|family|college|couple/i.test(category);
  return {
    mode: 'demo',
    poseTitle: title.slice(0, 64) || `${category} Reference`,
    positioning: isGroup
      ? `Arrange subjects in staggered depths with shoulders angled slightly inward (${groupSize && groupSize !== 'any' ? groupSize : 'group balance'}) so every face has clear space and relaxed posture.`
      : 'Angle shoulders roughly 30–40° away from the camera while turning the chin gently toward the brightest side light.',
    howToRecreate: [
      'Position subjects so the brightest natural window or open sky sits 45° to the side.',
      'Shift body weight onto the back foot to relax the shoulders and avoid stiff straight-on symmetry.',
      'Give hands a natural anchor (pockets, jacket lapel, prop, or relaxed beside the waist).',
      'Leave clear breathing space above heads and align eye lines gently.',
    ],
    cameraAngle: isGroup
      ? 'Chest-to-eye level straight-on so front and back rows stay in clean proportion without distortion.'
      : 'Eye level (or slightly below chin height for taller presence) with the phone/camera held completely level.',
    recommendedFraming: isGroup
      ? 'Medium-wide framing leaving 10–15% room on both sides so outer subjects never warp at lens edges.'
      : 'Waist-up or three-quarter portrait placing eyes along the upper horizontal rule-of-thirds line.',
    lightingSuggestions:
      'Use open shade outdoors or a large side window indoors; avoid harsh overhead noon sun directly above faces.',
    backgroundSuggestions:
      'Step 4–6 feet away from simple walls, greenery, or textured architecture so the background softens naturally.',
    compositionTips:
      'Keep vertical lines straight, remove bright distracting objects behind heads, and shoot a 3-frame burst while subjects move slightly.',
    similarSearchQuery: `${category} ${isGroup ? 'outdoor candid' : 'natural light'} poses`,
    disclaimer:
      'Demo Mode guidance – sign in with Google or Email to analyze this exact photograph with Gemini Vision.',
  };
}

export function buildDemoGroupSizeGuidance(groupSize: string): GroupSizeGuidance {
  switch (groupSize) {
    case '2 people':
      return {
        groupSize,
        formationName: 'Offset Shoulder-to-Shoulder V',
        spacingTip: 'Place one person half a step forward with both shoulders angled gently inward.',
        cameraHeightTip: 'Eye-level 35mm–50mm equivalent; leave subtle breathing room around both heads.',
        poseIdeas: [
          'Walking side-by-side mid-conversation looking at each other.',
          'Back-to-back casual lean with chin turned toward the camera.',
          'One seated on steps while the second leans lightly beside them.',
          'Over-the-shoulder foreground/background depth pair.',
        ],
      };
    case '3–4 people':
      return {
        groupSize,
        formationName: 'Diamond / Triangle Height Stagger',
        spacingTip: 'Vary eye heights by sitting one person or having outer friends lean slightly in.',
        cameraHeightTip: 'Chest height, 2–3 steps back so edges stay free of wide-angle stretch.',
        poseIdeas: [
          'Seated centerpiece with two friends standing slightly behind on left and right.',
          'Tight shoulder-overlap huddle looking down at a low-angle camera.',
          'Diagonal sidewalk walk staggered in depth so every face is clear.',
          'Cafe table lean-in laugh with natural props in foreground.',
        ],
      };
    case '5–6 people':
      return {
        groupSize,
        formationName: 'Two-Tier Layered Arc',
        spacingTip: 'Two seated/crouched in front center, three to four standing staggered in gaps behind.',
        cameraHeightTip: 'Mid-torso height at ~28–35mm; focus on the front-center eyes.',
        poseIdeas: [
          'Classic steps pyramid using 2–3 staircase levels.',
          'Seated bench trio with three standing casually behind the backrest.',
          'Semi-circle candid toast or celebration facing inward.',
          'Split 2+3 clusters angled toward a central leader.',
        ],
      };
    case '7–10 people':
      return {
        groupSize,
        formationName: 'Wide Chevron Two-Row Stagger',
        spacingTip: 'Position taller people in the center back row; stagger heads in window gaps between front shoulders.',
        cameraHeightTip: 'Stand on a slight elevation (curb/step) and use f/4–f/5.6 equivalent depth.',
        poseIdeas: [
          'Four seated/kneeling in front, five standing tightly shoulder-angled behind.',
          'Staircase diagonal cluster grouped in relaxed pairs.',
          'Wide campus walk across a broad walkway holding 2 subtle depth layers.',
          'Elevated bird’s-eye huddle looking up together.',
        ],
      };
    default:
      return {
        groupSize,
        formationName: 'Three-Tier Elevated Arch',
        spacingTip: 'Form three compact rows (seated front, slightly bent middle, standing back) curving gently toward the lens.',
        cameraHeightTip: 'Shoot from a higher vantage point (steps/balcony) at 24–28mm and keep everyone inside the middle 80% of the frame.',
        poseIdeas: [
          'Front row seated cross-legged, middle row seated on chairs/steps, back row standing in gaps.',
          'Elevated stairwell cascade filling vertical steps diagonally.',
          'Wide outdoor lawn crescent curving edges slightly closer to the camera.',
          'Coordinated celebration cheer shot with burst shutter.',
        ],
      };
  }
}

export async function requestVisualPoseLens(params: {
  imageUrl?: string;
  imageBase64?: string;
  category?: string;
  style?: string;
  groupSize?: string;
}): Promise<VisualLensResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new AnalyzeApiError('Please sign in to run Gemini Visual Search Lens.', 401);
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/pose-gallery/lens', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      imageUrl: params.imageUrl,
      imageBase64: params.imageBase64,
      category: params.category || '',
      style: params.style || '',
      groupSize: params.groupSize || '',
      consentAcknowledged: true,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & Partial<VisualLensResult>;

  if (!res.ok) {
    throw new AnalyzeApiError(
      payload.error || 'Could not run Visual Search Lens right now.',
      res.status,
      payload.code,
    );
  }

  if (typeof payload.visualSearchQuery !== 'string' || !Array.isArray(payload.results)) {
    throw new AnalyzeApiError('Received an unexpected Search Lens response.', 502);
  }

  return {
    mode: payload.mode || 'gemini',
    detectedScene: payload.detectedScene || 'Photography Pose Reference',
    subjectCount: payload.subjectCount || 'Pose Subject',
    cameraSetup: payload.cameraSetup || 'Eye-level natural framing',
    visualSearchQuery: payload.visualSearchQuery,
    lensTags: Array.isArray(payload.lensTags) ? payload.lensTags : [],
    googleLensTip: payload.googleLensTip || '',
    googleLensUrl: payload.googleLensUrl || 'https://lens.google.com/',
    googleSearchUrl:
      payload.googleSearchUrl ||
      `https://www.google.com/search?tbm=isch&safe=active&q=${encodeURIComponent(payload.visualSearchQuery)}`,
    provider: payload.provider || 'openverse',
    googleCseConfigured: Boolean(payload.googleCseConfigured),
    results: payload.results,
  };
}

export async function buildDemoVisualLensResult(params: {
  imageUrl?: string;
  category: string;
  style?: string;
  groupSize?: string;
}): Promise<VisualLensResult> {
  const visualSearchQuery = [
    params.category || 'Group Photos',
    params.style && params.style !== 'All Styles' ? params.style : 'natural light',
    params.groupSize && params.groupSize !== 'any' ? params.groupSize : null,
    'photography pose',
  ]
    .filter(Boolean)
    .join(' ');

  const searchRes = await searchPoseReferences({
    q: visualSearchQuery,
    category: params.category,
    style: params.style,
    groupSize: params.groupSize,
    page: 1,
  });

  return {
    mode: 'demo',
    detectedScene: `${params.category || 'Portrait'} framing match`,
    subjectCount: params.groupSize && params.groupSize !== 'any' ? params.groupSize : 'Balanced framing',
    cameraSetup: 'Eye-to-chest height with clean foreground separation',
    visualSearchQuery,
    lensTags: [params.category || 'Portrait', 'Rule of Thirds', 'Soft Light'],
    googleLensTip:
      'Compare shoulder angles and negative space above heads across these matching references.',
    googleLensUrl: params.imageUrl
      ? `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(params.imageUrl)}`
      : 'https://lens.google.com/',
    googleSearchUrl: searchRes.googleSearchUrl,
    provider: searchRes.provider,
    googleCseConfigured: searchRes.googleCseConfigured,
    results: searchRes.results,
  };
}
