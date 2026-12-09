import { Camera, CheckCircle2, Layers, Lightbulb, Sparkles, Sun, Users } from 'lucide-react';
import type { AnalysisReport } from '../../shared/types';

export function AnalysisCardsGrid({ report }: { report: AnalysisReport }) {
  const scoreMetrics = [
    { label: 'Composition', value: report.scores.composition },
    { label: 'Lighting', value: report.scores.lighting },
    { label: 'Framing', value: report.scores.framing },
    { label: 'Pose', value: report.scores.pose },
    { label: 'Background', value: report.scores.background },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-amber-400">
              {report.mode === 'gemini' ? 'Analyzed by Gemini' : 'Demo Mode Guidance'}
            </p>
            <h2 className="text-lg sm:text-xl font-semibold text-zinc-100">{report.title}</h2>
            <p className="text-sm text-zinc-300 leading-relaxed">{report.summary}</p>
          </div>
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-center shrink-0">
            <p className="text-[11px] text-zinc-400">Technique Score</p>
            <p className="text-2xl font-bold font-mono-tabular text-amber-400">
              {Math.round(report.scores.overall)}
              <span className="text-xs text-zinc-500 font-normal"> / 100</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2">
          {scoreMetrics.map((m) => (
            <div key={m.label} className="bg-zinc-950 border border-zinc-800/80 rounded-lg p-3">
              <p className="text-[11px] text-zinc-400">{m.label}</p>
              <p className="text-base font-semibold font-mono-tabular text-zinc-100 mt-0.5">
                {Math.round(m.value)}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
            <Camera className="w-4 h-4" />
            <span>Camera Angle</span>
          </div>
          <p className="text-sm text-zinc-200 leading-relaxed">{report.cameraAngleAdvice}</p>
        </div>

        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
            <Sun className="w-4 h-4" />
            <span>Lighting</span>
          </div>
          <p className="text-sm text-zinc-200 leading-relaxed">{report.lightingAdvice}</p>
        </div>

        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
            <Users className="w-4 h-4" />
            <span>Pose &amp; Posture</span>
          </div>
          <p className="text-sm text-zinc-200 leading-relaxed">{report.poseAdvice}</p>
        </div>

        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
            <Layers className="w-4 h-4" />
            <span>Background &amp; Depth</span>
          </div>
          <p className="text-sm text-zinc-200 leading-relaxed">{report.backgroundAdvice}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>What Works Well</span>
          </div>
          <ul className="space-y-2">
            {(report.strengths || []).map((item, i) => (
              <li key={i} className="text-sm text-zinc-300 leading-relaxed">
                · {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
            <Lightbulb className="w-4 h-4" />
            <span>Quick Upgrades</span>
          </div>
          <ul className="space-y-2">
            {(report.improvements || []).map((item, i) => (
              <li key={i} className="text-sm text-zinc-300 leading-relaxed">
                · {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="bg-[#121216] border border-zinc-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
          <Sparkles className="w-4 h-4" />
          <span>Step-by-Step Next Shot Plan</span>
        </div>
        <ol className="space-y-2">
          {(report.actionPlan || []).map((step, i) => (
            <li key={i} className="flex items-start gap-2.5 text-sm text-zinc-200">
              <span className="font-mono-tabular text-xs font-semibold text-amber-400 mt-0.5 shrink-0">
                {i + 1}.
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
        <p className="text-[11px] text-zinc-500 pt-1">{report.disclaimer}</p>
      </div>
    </div>
  );
}
