import type { AnalysisReport, LiveAngleSuggestion } from '../../shared/types';
import type { ProcessedImagePayload } from './imageUtils';

export interface DemoSamplePreset {
  id: string;
  label: string;
  goal: string;
  caption: string;
  themeColors: [string, string, string];
}

export const DEMO_SAMPLE_PRESETS: DemoSamplePreset[] = [
  {
    id: 'cafe-portrait',
    label: 'Window Side-Light Portrait',
    goal: 'portrait',
    caption: 'Natural window key light at 45° with clean cafe background',
    themeColors: ['#1c1917', '#d97706', '#292524'],
  },
  {
    id: 'golden-street',
    label: 'Golden Hour Street Stride',
    goal: 'street',
    caption: 'Diagonal sidewalk leading lines during late afternoon sun',
    themeColors: ['#0f172a', '#f59e0b', '#334155'],
  },
  {
    id: 'studio-product',
    label: 'Minimalist Tabletop Product',
    goal: 'product',
    caption: '45° directional studio key light on matte slate surface',
    themeColors: ['#18181b', '#eab308', '#27272a'],
  },
];

export function renderDemoSampleToPayload(preset: DemoSamplePreset): ProcessedImagePayload {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 960, 720);
  grad.addColorStop(0, preset.themeColors[0]);
  grad.addColorStop(0.55, preset.themeColors[2]);
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 720);

  // Subtle rule-of-thirds composition lines
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
  ctx.lineWidth = 2;
  [320, 640].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 720);
    ctx.stroke();
  });
  [240, 480].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(960, y);
    ctx.stroke();
  });

  // Silhouette subject anchor on power point
  ctx.fillStyle = preset.themeColors[1];
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(320, 240, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(210, 326, 220, 290, 48);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#e4e4e7';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(`AAKSHA Sample · ${preset.label}`, 48, 668);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  return {
    id: `sample_${preset.id}`,
    label: preset.label,
    mediaKind: 'image',
    base64ForApi: dataUrl,
    thumbnailDataUrl: dataUrl,
    previewUrl: dataUrl,
    width: 960,
    height: 720,
  };
}

export function buildDemoAnalysisReport(goal: string, label = 'Studio Sample'): AnalysisReport {
  return {
    mode: 'demo',
    goal,
    title: `Demo Coaching: ${label}`,
    summary:
      'Demo data preview showing how AAKSHA scores framing, directional light, background separation, and camera height before you retake the shot.',
    scores: {
      composition: 79,
      lighting: 84,
      framing: 76,
      pose: 74,
      background: 81,
      overall: 79,
    },
    strengths: [
      'Clean directional light source positioned 45° off-axis gives natural depth.',
      'Subject sits cleanly near the upper-left rule-of-thirds intersection.',
    ],
    improvements: [
      'Lower the camera slightly from chest height toward eye level for stronger presence.',
      'Take one half-step forward to separate the subject cleanly from background lines.',
    ],
    cameraAngleAdvice:
      'Hold the lens at eye level and keep vertical background lines completely parallel to frame edges.',
    lightingAdvice:
      'Turn the subject 15° closer toward the brighter side window to illuminate both eyes evenly.',
    backgroundAdvice:
      'Step 3–4 feet away from the rear wall so ambient depth blurs background distractions naturally.',
    poseAdvice:
      'Angle shoulders 30° from the lens and shift weight onto the rear foot for relaxed posture.',
    actionPlan: [
      'Align camera lens with the subject eye-line and level the horizon.',
      'Turn shoulders 30° toward the main side light and drop the front shoulder slightly.',
      'Leave 10% headroom above the subject and check the upper corners for stray clutter.',
    ],
    disclaimer:
      'DEMO MODE: Demo data – sign in with Google or Email to analyze your real photos with Gemini Vision.',
  };
}

export function buildDemoLiveAngleSuggestion(goal: string): LiveAngleSuggestion {
  return {
    mode: 'demo',
    goal,
    headline: 'Raise camera 4 inches & angle slightly left',
    angleDirection: 'raise',
    cameraAngleInstruction:
      'Bring the camera up to subject eye level and tilt down 3° to remove excess ceiling space.',
    framingAdjustment:
      'Step half a pace right so the subject aligns cleanly along the left vertical thirds guide.',
    lightingTip:
      'Rotate 20° toward the nearest window or open sky so catchlights appear clearly.',
    poseMicroTip:
      'Relax shoulders, angle torso 30°, and leave natural space between arms and waist.',
    confidenceLabel: 'Quick Adjustment Needed',
    analyzedAtIso: new Date().toISOString(),
  };
}
