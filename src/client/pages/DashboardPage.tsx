import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Circle,
  Clapperboard,
  Compass,
  Image as ImageIcon,
  Sparkles,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import type { AppRoute, CoachingSessionRecord } from '../../shared/types';
import { useAuth } from '../context/AuthContext';

export const PHOTO_CHALLENGES = [
  {
    id: 'rule-of-thirds-window',
    title: '45° Window Key Light Portrait',
    description: 'Position a subject beside a window instead of in front of it and capture at eye level.',
    goal: 'portrait',
  },
  {
    id: 'clean-background-step',
    title: 'Zero-Clutter Background Shift',
    description: 'Take two steps left or right to remove poles, bright doors, or clutter behind your subject.',
    goal: 'street',
  },
  {
    id: 'low-angle-leading',
    title: 'Low-Angle Leading Lines',
    description: 'Drop the lens to waist height to turn floor textures or architecture into strong depth lines.',
    goal: 'architecture',
  },
  {
    id: 'rim-lit-tabletop',
    title: 'Side-Lit Product Separation',
    description: 'Place an everyday object near directional side light with a clean dark or neutral backdrop.',
    goal: 'product',
  },
];

interface DashboardPageProps {
  onNavigate: (route: AppRoute) => void;
  onStartGoalSession: (goal: string) => void;
  onInspectSession: (session: CoachingSessionRecord) => void;
}

export function DashboardPage({
  onNavigate,
  onStartGoalSession,
  onInspectSession,
}: DashboardPageProps) {
  const { profile, sessions, savedPoses, loadingData, toggleChallenge, removeSession } = useAuth();

  const completedIds = profile?.completedChallenges || [];
  const averageScore =
    sessions.length > 0
      ? Math.round(sessions.reduce((sum, s) => sum + s.overallScore, 0) / sessions.length)
      : null;

  return (
    <div className="space-y-8">
      <section className="bg-[#121216] border border-zinc-800 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-amber-400">Studio Workspace</p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-100">
            Welcome back, {profile?.displayName || 'Photographer'}
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Explore poses in Pose Studio, import reference shots from Google Drive &amp; Photos, or
            open your live camera for immediate framing and angle coaching.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('coach')}
          className="inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          <Camera className="w-4 h-4" />
          <span>Start Photography Session</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5">
          <p className="text-xs text-zinc-400">Saved Sessions</p>
          <p className="text-2xl font-semibold text-zinc-100 font-mono-tabular mt-1">
            {sessions.length}
          </p>
        </div>
        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5">
          <p className="text-xs text-zinc-400">Saved Pose Boards</p>
          <p className="text-2xl font-semibold text-zinc-100 font-mono-tabular mt-1">
            {savedPoses.length}
          </p>
        </div>
        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5">
          <p className="text-xs text-zinc-400">Avg Technique Score</p>
          <p className="text-2xl font-semibold text-amber-400 font-mono-tabular mt-1">
            {averageScore !== null ? `${averageScore} / 100` : '—'}
          </p>
        </div>
        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5">
          <p className="text-xs text-zinc-400">Challenges Done</p>
          <p className="text-2xl font-semibold text-zinc-100 font-mono-tabular mt-1">
            {completedIds.length} / {PHOTO_CHALLENGES.length}
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-100">Quick Studio Tools</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <QuickToolButton
            icon={<Sparkles className="w-4 h-4 text-amber-400" />}
            label="AI Coach"
            onClick={() => onNavigate('coach')}
          />
          <QuickToolButton
            icon={<Users className="w-4 h-4 text-amber-400" />}
            label="Pose Studio"
            onClick={() => onNavigate('pose')}
          />
          <QuickToolButton
            icon={<Camera className="w-4 h-4 text-amber-400" />}
            label="Live Camera"
            onClick={() => onNavigate('camera')}
          />
          <QuickToolButton
            icon={<Sun className="w-4 h-4 text-amber-400" />}
            label="Lighting Check"
            onClick={() => onStartGoalSession('portrait')}
          />
          <QuickToolButton
            icon={<Compass className="w-4 h-4 text-amber-400" />}
            label="Composition"
            onClick={() => onStartGoalSession('street')}
          />
          <QuickToolButton
            icon={<Clapperboard className="w-4 h-4 text-amber-400" />}
            label="AI Director"
            onClick={() => onNavigate('director')}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-400" />
              <h2 className="text-base font-semibold text-zinc-100">Photography Challenges</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('learning')}
              className="text-xs text-amber-400 hover:text-amber-300 transition-colors"
            >
              View Hub
            </button>
          </div>

          <div className="divide-y divide-zinc-800/80">
            {PHOTO_CHALLENGES.map((challenge) => {
              const done = completedIds.includes(challenge.id);
              return (
                <div key={challenge.id} className="py-3.5 first:pt-1 last:pb-0 flex items-start gap-3">
                  <button
                    type="button"
                    aria-label={done ? `Mark ${challenge.title} incomplete` : `Complete ${challenge.title}`}
                    onClick={() => void toggleChallenge(challenge.id)}
                    className="mt-0.5 text-zinc-400 hover:text-amber-400 transition-colors shrink-0"
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => onStartGoalSession(challenge.goal)}
                      className={`text-sm font-medium text-left hover:text-amber-300 transition-colors ${
                        done ? 'line-through text-zinc-500' : 'text-zinc-100'
                      }`}
                    >
                      {challenge.title}
                    </button>
                    <p className="text-xs text-zinc-400 leading-relaxed">{challenge.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-7 bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-zinc-100">Recent Sessions</h2>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="text-xs text-amber-400 hover:text-amber-300 transition-colors"
            >
              All Sessions
            </button>
          </div>

          {loadingData ? (
            <div className="space-y-3">
              <div className="h-20 rounded-lg bg-zinc-900/70 animate-pulse" />
              <div className="h-20 rounded-lg bg-zinc-900/70 animate-pulse" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <ImageIcon className="w-8 h-8 text-zinc-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-200">No saved sessions yet</p>
                <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                  Analyze your first photograph or load a sample frame in AI Coach to build your
                  improvement history.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('coach')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 transition-colors"
              >
                Analyze First Photo
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {sessions.slice(0, 5).map((session) => (
                <div
                  key={session.id}
                  className="py-3.5 first:pt-1 last:pb-0 flex items-center justify-between gap-4"
                >
                  <button
                    type="button"
                    onClick={() => onInspectSession(session)}
                    className="flex items-center gap-3.5 min-w-0 text-left group flex-1"
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-zinc-900 border border-zinc-800 shrink-0 flex items-center justify-center">
                      {session.thumbnailDataUrl ? (
                        <img
                          src={session.thumbnailDataUrl}
                          alt={session.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Camera className="w-5 h-5 text-zinc-600" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium text-zinc-100 group-hover:text-amber-300 transition-colors truncate">
                        {session.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        <span className="capitalize">{session.goal}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">Score {session.overallScore}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {session.analysisMode === 'gemini' ? 'Analyzed by Gemini' : 'Demo Data'}
                        </span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void removeSession(session.id)}
                    aria-label={`Delete session ${session.title}`}
                    className="p-2 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-zinc-900 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function QuickToolButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-[#121216] border border-zinc-800 hover:border-amber-500/50 rounded-xl p-4 flex flex-col items-start gap-2.5 text-left transition-colors"
    >
      {icon}
      <span className="text-xs font-medium text-zinc-200 whitespace-nowrap">{label}</span>
    </button>
  );
}
