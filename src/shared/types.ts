export type AppRoute =
  | 'home'
  | 'coach'
  | 'pose'
  | 'gallery'
  | 'camera'
  | 'director'
  | 'analysis'
  | 'learning'
  | 'profile'
  | 'privacy'
  | 'terms';

export interface CoachingGoalOption {
  id: string;
  label: string;
  shortHint: string;
}

export const COACHING_GOALS: CoachingGoalOption[] = [
  { id: 'portrait', label: 'Solo Portrait', shortHint: 'Window light, pose & eye-line' },
  { id: 'group', label: 'Group Photos', shortHint: 'Staggered heights, spacing & lens' },
  { id: 'street', label: 'Street & Travel', shortHint: 'Leading lines & candid timing' },
  { id: 'product', label: 'Tabletop Product', shortHint: 'Rim light & clean backdrop' },
  { id: 'architecture', label: 'Architecture', shortHint: 'Verticals, symmetry & low angle' },
  { id: 'candid', label: 'Couple & Candid', shortHint: 'Natural motion & depth separation' },
];

export interface AnalysisScoreSet {
  composition: number;
  lighting: number;
  framing: number;
  pose: number;
  background: number;
  overall: number;
}

export interface AnalysisReport {
  mode: 'gemini' | 'demo';
  goal: string;
  title: string;
  summary: string;
  scores: AnalysisScoreSet;
  strengths: string[];
  improvements: string[];
  cameraAngleAdvice: string;
  lightingAdvice: string;
  backgroundAdvice: string;
  poseAdvice: string;
  actionPlan: string[];
  disclaimer: string;
}

export interface LiveAngleSuggestion {
  mode: 'gemini' | 'demo';
  goal: string;
  headline: string;
  angleDirection: 'raise' | 'lower' | 'step-left' | 'step-right' | 'step-back' | 'tilt-up' | 'tilt-down' | 'hold-steady';
  cameraAngleInstruction: string;
  framingAdjustment: string;
  lightingTip: string;
  poseMicroTip: string;
  confidenceLabel: 'Ready to Capture' | 'Quick Adjustment Needed' | 'Low Light Caution';
  analyzedAtIso: string;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  preferredStyles: string[];
  photographyInterests: string[];
  completedChallenges: string[];
  sessionsCount: number;
  saveHistoryOptIn: boolean;
}

export interface PrivateAccountRecord {
  uid: string;
  email: string;
  aiConsentGranted: boolean;
  aiConsentTimestamp: string;
}

export interface CoachingSessionRecord {
  id: string;
  uid: string;
  goal: string;
  title: string;
  summary: string;
  overallScore: number;
  scores: AnalysisScoreSet;
  actionPlan: string[];
  analysisMode: 'gemini' | 'demo';
  thumbnailDataUrl: string;
  createdAtIso: string;
}

export const POSE_GALLERY_CATEGORIES = [
  {
    id: 'Group Photos',
    label: 'Group Photos',
    defaultQuery: 'group portrait photography friends standing together',
    goalId: 'group',
    isGroupCategory: true,
    subSuggestions: [
      'Standing group poses',
      'Sitting group poses',
      'Friends group poses',
      'College group poses',
      'Funny group poses',
      'Creative group poses',
      'Outdoor group poses',
      'Aesthetic group poses',
    ],
  },
  {
    id: 'Friends Photos',
    label: 'Friends Photos',
    defaultQuery: 'friends laughing portrait photography outdoor',
    goalId: 'group',
    isGroupCategory: true,
    subSuggestions: [
      'Candid laughing friends',
      'Walking side by side',
      'Cafe hangout group',
      'Sunset silhouette friends',
    ],
  },
  {
    id: 'Solo Portraits',
    label: 'Solo Portraits',
    defaultQuery: 'solo portrait photography natural light pose',
    goalId: 'portrait',
    isGroupCategory: false,
    subSuggestions: [
      'Window light portrait',
      'Over-the-shoulder look',
      'Seated cafe portrait',
      'Editorial leaning wall pose',
    ],
  },
  {
    id: 'Couple Photos',
    label: 'Couple Photos',
    defaultQuery: 'couple portrait photography romantic natural pose',
    goalId: 'candid',
    isGroupCategory: true,
    subSuggestions: [
      'Walking hand in hand',
      'Forehead touch close-up',
      'Golden hour candid couple',
      'Seated coffee date pose',
    ],
  },
  {
    id: 'Family Photos',
    label: 'Family Photos',
    defaultQuery: 'family portrait photography outdoor smiling',
    goalId: 'group',
    isGroupCategory: true,
    subSuggestions: [
      'Staggered seated family',
      'Walking together park',
      'Multi-generation portrait',
      'Warm hug candid moment',
    ],
  },
  {
    id: 'College Photos',
    label: 'College Photos',
    defaultQuery: 'college students friends group portrait campus',
    goalId: 'group',
    isGroupCategory: true,
    subSuggestions: [
      'Campus stairs group pose',
      'Graduation cap celebration',
      'Library study candid',
      'Quad circle overhead shot',
    ],
  },
  {
    id: 'Traditional Photos',
    label: 'Traditional Photos',
    defaultQuery: 'traditional ethnic festive portrait photography pose',
    goalId: 'portrait',
    isGroupCategory: true,
    subSuggestions: [
      'Festive courtyard portrait',
      'Traditional attire full-length pose',
      'Royal staircase posture',
      'Classic heritage doorway frame',
    ],
  },
  {
    id: 'Birthday Photos',
    label: 'Birthday Photos',
    defaultQuery: 'birthday celebration party friends photo pose',
    goalId: 'group',
    isGroupCategory: true,
    subSuggestions: [
      'Candlelight cake moment',
      'Confetti celebration jump',
      'Table toast with friends',
      'Balloon portrait backdrop',
    ],
  },
  {
    id: 'Travel Photography',
    label: 'Travel Photography',
    defaultQuery: 'travel portrait photography scenic viewpoint pose',
    goalId: 'street',
    isGroupCategory: false,
    subSuggestions: [
      'Looking out at scenic horizon',
      'Walking down historic alley',
      'Cafe terrace travel candid',
      'Mountain ridge silhouette',
    ],
  },
  {
    id: 'Professional Photography',
    label: 'Professional Photography',
    defaultQuery: 'corporate headshot studio portrait photography pose',
    goalId: 'portrait',
    isGroupCategory: false,
    subSuggestions: [
      'Confident crossed-arms headshot',
      'Clean studio 45-degree turn',
      'Environmental office portrait',
      'Creative founder seated pose',
    ],
  },
] as const;

export const POSE_STYLE_FILTERS = [
  'All Styles',
  'Aesthetic',
  'Candid',
  'Standing',
  'Sitting',
  'Outdoor',
  'Studio',
  'Creative',
  'Funny',
  'Cinematic',
] as const;

export const GROUP_SIZE_OPTIONS = [
  { id: 'any', label: 'Any Size' },
  { id: '2 people', label: '2 people' },
  { id: '3–4 people', label: '3–4 people' },
  { id: '5–6 people', label: '5–6 people' },
  { id: '7–10 people', label: '7–10 people' },
  { id: '10+ people', label: '10+ people' },
] as const;

export type ImageSearchProvider = 'google_cse' | 'pexels' | 'openverse' | 'wikimedia';

export interface PoseSearchResult {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl: string;
  sourcePageUrl: string;
  sourceName: string;
  creator: string;
  license: string;
  width: number;
  height: number;
  aspectRatio: number;
  category: string;
  style: string;
}

export interface PoseSearchResponse {
  provider: ImageSearchProvider;
  googleCseConfigured: boolean;
  googleSearchUrl: string;
  fallbackNotice?: string;
  queryUsed: string;
  totalEstimate: number;
  results: PoseSearchResult[];
}

export interface GroupSizeGuidance {
  groupSize: string;
  formationName: string;
  spacingTip: string;
  cameraHeightTip: string;
  poseIdeas: string[];
}

export interface PoseExplanation {
  mode: 'gemini' | 'demo';
  poseTitle: string;
  positioning: string;
  howToRecreate: string[];
  cameraAngle: string;
  recommendedFraming: string;
  lightingSuggestions: string;
  backgroundSuggestions: string;
  compositionTips: string;
  similarSearchQuery: string;
  disclaimer: string;
}

export interface VisualLensResult {
  mode: 'gemini' | 'demo';
  detectedScene: string;
  subjectCount: string;
  cameraSetup: string;
  visualSearchQuery: string;
  lensTags: string[];
  googleLensTip: string;
  googleLensUrl: string;
  googleSearchUrl: string;
  provider: ImageSearchProvider;
  googleCseConfigured: boolean;
  results: PoseSearchResult[];
}

export interface SavedPoseRecord {
  id: string;
  uid: string;
  title: string;
  imageUrl: string;
  thumbnailUrl: string;
  sourcePageUrl: string;
  sourceName: string;
  creator: string;
  category: string;
  style: string;
  collectionId: string;
  groupSize: string;
  aiSummary: string;
  createdAtIso: string;
}

export interface PoseCollectionRecord {
  id: string;
  uid: string;
  name: string;
  description: string;
  createdAtIso: string;
}

export interface GoogleDrivePhotoItem {
  id: string;
  name: string;
  mimeType: string;
  thumbnailLink?: string;
  webViewLink?: string;
  width?: number;
  height?: number;
  createdTime?: string;
}
