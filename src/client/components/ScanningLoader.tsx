import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

const ANALYSIS_STEPS = [
  'Stripping EXIF metadata & normalizing frame…',
  'Analyzing lighting direction and exposure balance…',
  'Inspecting framing, rule of thirds, and background…',
  'Evaluating camera angle and subject positioning…',
  'Composing your step-by-step action plan…',
];

export function ScanningLoader({ previewUrl }: { previewUrl?: string | null }) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % ANALYSIS_STEPS.length);
    }, 1800);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-5">
      <div className="relative overflow-hidden rounded-lg aspect-video max-h-72 w-full bg-zinc-950 border border-zinc-800/80">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Frame currently under studio analysis"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-45"
          />
        )}

        {/* Rule of thirds viewfinder grid */}
        <div
          aria-hidden="true"
          className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none"
        >
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="border border-zinc-200/10" />
          ))}
        </div>

        {/* Scanning amber line */}
        <motion.div
          aria-hidden="true"
          className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_16px_rgba(245,158,11,0.7)]"
          initial={{ top: '5%' }}
          animate={{ top: ['5%', '92%', '5%'] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        />

        <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent">
          <p className="text-sm font-medium text-amber-300">{ANALYSIS_STEPS[stepIndex]}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-24 rounded-lg bg-zinc-900/70 animate-pulse" />
        <div className="h-24 rounded-lg bg-zinc-900/70 animate-pulse" />
      </div>
    </div>
  );
}
