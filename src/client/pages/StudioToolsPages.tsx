import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Circle,
  Clapperboard,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react';
import type { AnalysisReport, AppRoute, CoachingSessionRecord } from '../../shared/types';
import { AnalysisCardsGrid } from '../components/AnalysisCardsGrid';
import { LiveCameraAngleCoach } from '../components/LiveCameraAngleCoach';
import { useAuth } from '../context/AuthContext';
import { buildDemoAnalysisReport } from '../lib/demoSamples';
import type { ProcessedImagePayload } from '../lib/imageUtils';
import { PHOTO_CHALLENGES } from './DashboardPage';

export function CameraStudioView({
  onCapturedToCoach,
}: {
  onCapturedToCoach: (frame: ProcessedImagePayload, goal: string) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-100">
          Camera Studio &amp; Live Angle Coach
        </h1>
        <p className="text-sm text-zinc-400">
          Get live camera angle, framing, and lighting suggestions directly on your video stream
          without clicking to take a photo.
        </p>
      </div>

      <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-5 sm:p-6">
        <LiveCameraAngleCoach onCapturedForFullAnalysis={onCapturedToCoach} />
      </div>
    </div>
  );
}

export function AiDirectorView({
  latestReport,
  onNavigate,
}: {
  latestReport: AnalysisReport | null;
  onNavigate: (route: AppRoute) => void;
}) {
  const activeReport = latestReport || buildDemoAnalysisReport('portrait', 'Window Light Portrait');
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);

  const toggleStep = (idx: number) => {
    setCheckedSteps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-medium">
            <Clapperboard className="w-4 h-4" />
            <span>{latestReport ? 'Active Session Direction' : 'Sample Director Walkthrough'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-100">AI Director Mode</h1>
          <p className="text-sm text-zinc-400">
            Follow each coaching instruction one step at a time, then capture your improved frame.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('coach')}
          className="px-4 py-2.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap"
        >
          Capture Improved Shot
        </button>
      </div>

      <div className="bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <p className="text-xs text-zinc-400">Directing Scene</p>
            <h2 className="text-lg font-semibold text-zinc-100">{activeReport.title}</h2>
          </div>
          <span className="font-mono-tabular text-sm text-amber-400">
            {checkedSteps.length} / {activeReport.actionPlan.length} done
          </span>
        </div>

        <div className="space-y-3">
          {activeReport.actionPlan.map((step, idx) => {
            const done = checkedSteps.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => toggleStep(idx)}
                className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 ${
                  done
                    ? 'bg-emerald-950/20 border-emerald-800/50 text-zinc-400'
                    : 'bg-zinc-900/50 border-zinc-800 hover:border-amber-500/40 text-zinc-100'
                }`}
              >
                {done ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <span className="text-xs font-mono-tabular text-amber-400">Step {idx + 1}</span>
                  <p className={`text-sm leading-relaxed ${done ? 'line-through' : ''}`}>{step}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PhotoAnalysisView({
  selectedSession,
  onSelectSession,
  onNavigate,
}: {
  selectedSession: CoachingSessionRecord | null;
  onSelectSession: (s: CoachingSessionRecord | null) => void;
  onNavigate: (route: AppRoute) => void;
}) {
  const { sessions, removeSession } = useAuth();
  const [goalFilter, setGoalFilter] = useState('all');

  const filtered =
    goalFilter === 'all' ? sessions : sessions.filter((s) => s.goal === goalFilter);

  if (selectedSession) {
    const reconstructedReport: AnalysisReport = {
      mode: selectedSession.analysisMode,
      goal: selectedSession.goal,
      title: selectedSession.title,
      summary: selectedSession.summary,
      scores: selectedSession.scores,
      strengths: ['Saved in your studio feedback log.'],
      improvements: ['Re-open AI Coach to inspect a follow-up retake.'],
      cameraAngleAdvice: 'Review step-by-step action plan below.',
      lightingAdvice: 'Review step-by-step action plan below.',
      backgroundAdvice: 'Review step-by-step action plan below.',
      poseAdvice: 'Review step-by-step action plan below.',
      actionPlan: selectedSession.actionPlan,
      disclaimer:
        selectedSession.analysisMode === 'gemini'
          ? 'Analyzed by Gemini'
          : 'Demo Data session',
    };

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onSelectSession(null)}
          className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Feedback Log</span>
        </button>
        <AnalysisCardsGrid report={reconstructedReport} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-100">Photo Analysis Log</h1>
          <p className="text-sm text-zinc-400">
            Review past coaching scores and step-by-step retake recommendations.
          </p>
        </div>

        <select
          value={goalFilter}
          onChange={(e) => setGoalFilter(e.target.value)}
          aria-label="Filter sessions by goal"
          className="px-3.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100"
        >
          <option value="all">All Goals</option>
          <option value="portrait">Solo Portrait</option>
          <option value="group">Group Photos</option>
          <option value="street">Street &amp; Travel</option>
          <option value="product">Tabletop Product</option>
          <option value="architecture">Architecture</option>
          <option value="candid">Couple &amp; Candid</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-12 text-center space-y-3">
          <ImageIcon className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-200">No analyzed sessions found</p>
          <button
            type="button"
            onClick={() => onNavigate('coach')}
            className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400"
          >
            Analyze a Photo in AI Coach
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="bg-[#121216] border border-zinc-800 rounded-xl p-4 flex items-center justify-between gap-4"
            >
              <button
                type="button"
                onClick={() => onSelectSession(s)}
                className="flex items-center gap-3.5 text-left flex-1 min-w-0 group"
              >
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800 shrink-0 flex items-center justify-center">
                  {s.thumbnailDataUrl ? (
                    <img
                      src={s.thumbnailDataUrl}
                      alt={s.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-5 h-5 text-zinc-600" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium text-zinc-100 truncate group-hover:text-amber-300">
                    {s.title}
                  </p>
                  <p className="text-xs text-zinc-400 font-mono-tabular">
                    {s.goal} · Score {s.overallScore} / 100
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => void removeSession(s.id)}
                aria-label={`Delete ${s.title}`}
                className="p-2 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-zinc-900"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const LEARNING_GUIDES = [
  {
    title: 'Group Depth Staggering',
    goal: 'group',
    body: 'Never line everyone up flat like a wall. Place front subjects seated or angled 25° inward and tuck standing friends in the gaps behind.',
  },
  {
    title: '45° Window Key Lighting',
    goal: 'portrait',
    body: 'Turn off harsh overhead room bulbs and stand beside a natural window at 45°. Catchlights immediately bring portraits to life.',
  },
  {
    title: 'Eye-Level vs Low Angle',
    goal: 'street',
    body: 'Eye level creates natural connection; dropping the lens to waist level adds architectural drama and emphasizes foreground lines.',
  },
  {
    title: 'Clean Background Separation',
    goal: 'product',
    body: 'Step your subject 4–6 feet away from the background so distractions melt naturally and keep corners free of bright clutter.',
  },
];

export function LearningHubView({ onLaunchGoal }: { onLaunchGoal: (goal: string) => void }) {
  const { profile, toggleChallenge } = useAuth();
  const completedIds = profile?.completedChallenges || [];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-amber-400 text-xs font-medium">
          <BookOpen className="w-4 h-4" />
          <span>Photography Fundamentals</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-100">Learning Hub</h1>
        <p className="text-sm text-zinc-400">
          Master composition, group posing, lighting angles, and practical weekly challenges.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {LEARNING_GUIDES.map((guide) => (
          <div
            key={guide.title}
            className="bg-[#121216] border border-zinc-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-zinc-100">{guide.title}</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">{guide.body}</p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchGoal(guide.goal)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300"
            >
              <span>Practice in AI Coach</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-zinc-100">Hands-On Studio Challenges</h2>
        <div className="divide-y divide-zinc-800/80">
          {PHOTO_CHALLENGES.map((c) => {
            const done = completedIds.includes(c.id);
            return (
              <div key={c.id} className="py-3 flex items-start justify-between gap-4">
                <button
                  type="button"
                  onClick={() => void toggleChallenge(c.id)}
                  className="flex items-start gap-3 text-left"
                >
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-5 h-5 text-zinc-500 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className={`text-sm font-medium ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>
                      {c.title}
                    </p>
                    <p className="text-xs text-zinc-400">{c.description}</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchGoal(c.goal)}
                  className="text-xs text-amber-400 hover:text-amber-300 whitespace-nowrap shrink-0"
                >
                  Try Now
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
