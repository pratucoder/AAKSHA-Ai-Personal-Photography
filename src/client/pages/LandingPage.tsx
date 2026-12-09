import { Aperture, ArrowRight, Camera, Compass, ShieldCheck, Sparkles, Users } from 'lucide-react';
import type { AppRoute } from '../../shared/types';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onTryDemo: () => void;
  onNavigateLegal: (route: Extract<AppRoute, 'privacy' | 'terms'>) => void;
}

export function LandingPage({ onOpenAuth, onTryDemo, onNavigateLegal }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 bg-[#09090B]/95 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Aperture className="w-5 h-5 text-amber-400" />
            <span className="text-lg font-bold tracking-tight whitespace-nowrap">AAKSHA</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 transition-colors whitespace-nowrap"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onTryDemo}
              className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              Try Studio Demo
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-medium text-amber-400">
              AI Personal Photography Director
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-100 leading-[1.1]">
              See Better. Frame Better. Capture Better.
            </h1>
            <p className="text-base sm:text-lg text-zinc-400 leading-relaxed max-w-2xl">
              Don&apos;t just capture a photograph—learn how to capture it cleanly. AAKSHA guides
              your live camera angle, analyzes framing and lighting, and connects Pose Studio
              inspiration with your own Google Photos library.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
              >
                <span>Get Started Free</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onTryDemo}
                className="px-5 py-3 rounded-lg border border-zinc-700 hover:border-amber-500/60 text-sm font-medium text-zinc-200 transition-colors"
              >
                Explore Demo Mode
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#121216] border border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-zinc-400 border-b border-zinc-800 pb-3">
              <span>Live Director Snapshot</span>
              <span className="text-amber-400 font-mono-tabular">Score 88 / 100</span>
            </div>
            <div className="space-y-3 text-xs text-zinc-300">
              <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                <p className="text-amber-400 font-medium">Camera Angle</p>
                <p>Raise lens to eye-line and step half a pace left to clear background clutter.</p>
              </div>
              <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                <p className="text-amber-400 font-medium">Pose &amp; Group Stagger</p>
                <p>Angle shoulders 35° toward window light and stagger eye heights cleanly.</p>
              </div>
              <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                <p className="text-amber-400 font-medium">Privacy Promise</p>
                <p>EXIF and GPS location metadata are stripped in-browser before AI coaching.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-8 pb-20 grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-2.5">
            <Camera className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-semibold">Live Angle Coach</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Get real-time camera height, tilt, and framing instructions straight from your live
              viewfinder without needing to snap a test photo first.
            </p>
          </div>
          <div className="bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-2.5">
            <Users className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-semibold">Pose Studio &amp; Google Import</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Search pose references by category and group size, import your own photos from Google
              Drive &amp; Google Photos, and save curated shoot boards.
            </p>
          </div>
          <div className="bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-semibold">Responsible &amp; Private</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Evaluates technique—composition, light, angle, and posture geometry—never personal
              appearance. Explicit consent is required before AI inspection.
            </p>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-8 pb-16">
          <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
                <Compass className="w-4 h-4" />
                <span>3-Step Studio Workflow</span>
              </div>
              <p className="text-sm text-zinc-300">
                1. Pick a pose or import a reference · 2. Line up your live camera angle · 3.
                Capture with step-by-step Gemini direction.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Open Studio</span>
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80 py-6 px-4 sm:px-8 text-xs text-zinc-500">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>AAKSHA – Personal AI Photography Director</span>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => onNavigateLegal('privacy')} className="hover:text-zinc-200">
              Privacy Policy
            </button>
            <button type="button" onClick={() => onNavigateLegal('terms')} className="hover:text-zinc-200">
              Terms of Use
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
