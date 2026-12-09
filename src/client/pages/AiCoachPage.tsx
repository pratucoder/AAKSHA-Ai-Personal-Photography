import React, { useEffect, useState } from 'react';
import { Camera, FolderOpen, Sparkles, Upload, Video, X } from 'lucide-react';
import { COACHING_GOALS, type AnalysisReport } from '../../shared/types';
import { AnalysisCardsGrid } from '../components/AnalysisCardsGrid';
import { ConsentModal } from '../components/ConsentModal';
import { GooglePhotosImporter } from '../components/GooglePhotosImporter';
import { LiveCameraAngleCoach } from '../components/LiveCameraAngleCoach';
import { useAuth } from '../context/AuthContext';
import {
  buildDemoAnalysisReport,
  DEMO_SAMPLE_PRESETS,
  renderDemoSampleToPayload,
} from '../lib/demoSamples';
import { processFileForAnalysis, type ProcessedImagePayload } from '../lib/imageUtils';
import { AnalyzeApiError, analyzeFramesWithServer } from '../services/analyzeService';

interface AiCoachPageProps {
  initialGoal?: string;
  initialNotes?: string;
  preloadedFrame?: ProcessedImagePayload | null;
  onClearPreloadedFrame?: () => void;
  onReportGenerated?: (report: AnalysisReport) => void;
}

export function AiCoachPage({
  initialGoal = 'portrait',
  initialNotes = '',
  preloadedFrame,
  onClearPreloadedFrame,
  onReportGenerated,
}: AiCoachPageProps) {
  const {
    firebaseUser,
    isDemoSession,
    aiAvailable,
    privateAccount,
    grantAiConsent,
    persistSession,
  } = useAuth();

  const [mode, setMode] = useState<'upload' | 'live' | 'google'>('upload');
  const [goal, setGoal] = useState(initialGoal);
  const [notes, setNotes] = useState(initialNotes);
  const [frames, setFrames] = useState<ProcessedImagePayload[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisPhaseText, setAnalysisPhaseText] = useState('Analyzing lighting & composition…');
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConsent, setShowConsent] = useState(false);

  useEffect(() => {
    setGoal(initialGoal);
  }, [initialGoal]);

  useEffect(() => {
    setNotes(initialNotes);
  }, [initialNotes]);

  useEffect(() => {
    if (preloadedFrame) {
      setMode('upload');
      setFrames([preloadedFrame]);
      setReport(null);
      onClearPreloadedFrame?.();
    }
  }, [preloadedFrame, onClearPreloadedFrame]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []).slice(0, 4);
    e.target.value = '';
    if (selected.length === 0) return;
    setErrorMsg(null);
    try {
      const processed = await Promise.all(selected.map((f) => processFileForAnalysis(f)));
      setFrames((prev) => [...prev, ...processed].slice(0, 4));
      setReport(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process selected media.');
    }
  };

  const runAnalysis = async () => {
    if (frames.length === 0) return;
    setAnalyzing(true);
    setErrorMsg(null);

    const phases = [
      'Inspecting key light direction…',
      'Checking horizon, headroom & thirds…',
      'Evaluating subject pose & camera angle…',
    ];
    let pIdx = 0;
    setAnalysisPhaseText(phases[0]);
    const interval = window.setInterval(() => {
      pIdx = (pIdx + 1) % phases.length;
      setAnalysisPhaseText(phases[pIdx]);
    }, 1100);

    try {
      let result: AnalysisReport;
      if (isDemoSession || !aiAvailable || !firebaseUser) {
        await new Promise((r) => setTimeout(r, 850));
        result = buildDemoAnalysisReport(goal, frames[0]?.label || 'Sample Frame');
      } else {
        result = await analyzeFramesWithServer({
          goal,
          notes,
          images: frames.map((f) => ({ dataBase64: f.base64ForApi })),
        });
      }

      setReport(result);
      onReportGenerated?.(result);

      await persistSession({
        goal,
        title: result.title,
        summary: result.summary,
        overallScore: result.scores.overall,
        scores: result.scores,
        actionPlan: result.actionPlan,
        analysisMode: result.mode,
        thumbnailDataUrl: frames[0]?.thumbnailDataUrl || '',
      }).catch(() => {});
    } catch (err) {
      if (err instanceof AnalyzeApiError && err.code === 'DEMO_MODE_ONLY') {
        const demo = buildDemoAnalysisReport(goal, frames[0]?.label || 'Studio Frame');
        setReport(demo);
        onReportGenerated?.(demo);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Analysis failed. Please retry.');
      }
    } finally {
      window.clearInterval(interval);
      setAnalyzing(false);
    }
  };

  const handleAnalyzeClick = () => {
    if (frames.length === 0) return;
    if (!isDemoSession && aiAvailable && firebaseUser && !privateAccount?.aiConsentGranted) {
      setShowConsent(true);
      return;
    }
    void runAnalysis();
  };

  const handleConsentConfirm = async () => {
    await grantAiConsent();
    setShowConsent(false);
    void runAnalysis();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-100">AI Photography Coach</h1>
          <p className="text-sm text-zinc-400">
            Upload a photograph, pick one from Google Drive &amp; Photos, or stream your live
            viewfinder for direct angle coaching.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'upload' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Upload Photo / Video
          </button>
          <button
            type="button"
            onClick={() => setMode('google')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'google' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>Google Photos</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'live' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Video className="w-3.5 h-3.5 text-amber-400" />
            <span>Live Camera</span>
          </button>
        </div>
      </div>

      {mode === 'live' && (
        <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-5 sm:p-6">
          <LiveCameraAngleCoach
            initialGoal={goal}
            onCapturedForFullAnalysis={(frame, g) => {
              setGoal(g);
              setFrames([frame]);
              setMode('upload');
              setReport(null);
            }}
          />
        </div>
      )}

      {mode === 'google' && (
        <GooglePhotosImporter
          onImportForPoseBreakdown={(payload, name) => {
            setFrames([payload]);
            setNotes((prev) => prev || `Imported pose check: ${name}`.slice(0, 260));
            setMode('upload');
            setReport(null);
          }}
          onImportToCoach={(payload, nextGoal, nextNotes) => {
            setGoal(nextGoal);
            setNotes(nextNotes);
            setFrames([payload]);
            setMode('upload');
            setReport(null);
          }}
        />
      )}

      {mode === 'upload' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-[#121216] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="space-y-2">
              <label className="block text-xs text-zinc-400">Photography Goal</label>
              <div className="grid grid-cols-2 gap-2">
                {COACHING_GOALS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGoal(g.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      goal === g.id
                        ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <p className="text-xs font-semibold">{g.label}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{g.shortHint}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="coach-notes" className="block text-xs text-zinc-400">
                Pose or Scene Notes (optional)
              </label>
              <textarea
                id="coach-notes"
                rows={2}
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Recreating a 4-person college stairwell pose..."
                className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <label className="block border border-dashed border-zinc-700 hover:border-amber-500/60 rounded-xl p-5 text-center cursor-pointer bg-zinc-950 transition-colors">
              <input
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
              />
              <Upload className="w-6 h-6 text-amber-400 mx-auto mb-1.5" />
              <p className="text-xs font-medium text-zinc-200">
                Upload photo or short video clip
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">EXIF stripped automatically</p>
            </label>

            {frames.length === 0 && (
              <div className="space-y-2">
                <p className="text-[11px] text-zinc-400">Or load a quick studio sample:</p>
                <div className="flex flex-wrap gap-1.5">
                  {DEMO_SAMPLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setGoal(preset.goal);
                        setFrames([renderDemoSampleToPayload(preset)]);
                        setReport(null);
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 text-[11px] text-zinc-300"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {frames.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5">
                {frames.map((frame) => (
                  <div
                    key={frame.id}
                    className="relative rounded-lg overflow-hidden border border-zinc-800 bg-black aspect-[4/3]"
                  >
                    <img
                      src={frame.previewUrl}
                      alt={frame.label}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setFrames((prev) => prev.filter((f) => f.id !== frame.id))}
                      aria-label={`Remove ${frame.label}`}
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/75 text-zinc-200 hover:text-red-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-950/50 border border-red-900/70 text-xs text-red-200">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={frames.length === 0 || analyzing}
              onClick={handleAnalyzeClick}
              className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>{analyzing ? 'Coaching Frame…' : 'Analyze & Coach Shot'}</span>
            </button>
          </div>

          <div className="lg:col-span-7">
            {analyzing ? (
              <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-8 space-y-4">
                <div className="relative h-40 rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden flex items-center justify-center">
                  <div className="absolute inset-x-0 h-8 bg-gradient-to-b from-amber-500/20 to-transparent animate-aaksha-scan" />
                  <p className="text-xs font-medium text-amber-300 z-10">{analysisPhaseText}</p>
                </div>
                <div className="h-24 rounded-xl bg-zinc-900/60 animate-pulse" />
              </div>
            ) : report ? (
              <AnalysisCardsGrid report={report} />
            ) : (
              <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-12 text-center space-y-3">
                <Camera className="w-9 h-9 text-zinc-600 mx-auto" />
                <p className="text-sm font-medium text-zinc-200">
                  Ready for Photographic Direction
                </p>
                <p className="text-xs text-zinc-400 max-w-md mx-auto">
                  Select a frame, import one from Google Photos, or switch to Live Camera to see
                  camera angle, lighting, framing, and pose suggestions.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConsentModal
        isOpen={showConsent}
        onConfirm={() => void handleConsentConfirm()}
        onCancel={() => setShowConsent(false)}
      />
    </div>
  );
}
