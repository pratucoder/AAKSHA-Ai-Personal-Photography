import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Compass,
  Play,
  RefreshCw,
  Square,
  Sun,
  Users,
  Video,
  Volume2,
} from 'lucide-react';
import { COACHING_GOALS, type LiveAngleSuggestion } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { buildDemoLiveAngleSuggestion } from '../lib/demoSamples';
import { captureVideoFrameForLiveAngle, type ProcessedImagePayload } from '../lib/imageUtils';
import { AnalyzeApiError, requestLiveCameraAngle } from '../services/analyzeService';
import { ConsentModal } from './ConsentModal';

interface LiveCameraAngleCoachProps {
  initialGoal?: string;
  onCapturedForFullAnalysis?: (frame: ProcessedImagePayload, goal: string) => void;
}

export function LiveCameraAngleCoach({
  initialGoal = 'portrait',
  onCapturedForFullAnalysis,
}: LiveCameraAngleCoachProps) {
  const { firebaseUser, isDemoSession, aiAvailable, privateAccount, grantAiConsent } = useAuth();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const [goal, setGoal] = useState(initialGoal);
  const [cameraActive, setCameraActive] = useState(false);
  const [autoCoaching, setAutoCoaching] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [loadingSuggestion, setLoadingSuggestion] = useState(false);
  const [suggestion, setSuggestion] = useState<LiveAngleSuggestion | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConsent, setShowConsent] = useState(false);

  const stopCamera = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setAutoCoaching(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setErrorMsg(null);
      try {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Camera unavailable: ${err.message}`
            : 'Unable to access device camera. Check browser camera permissions.',
        );
      }
    },
    [facingMode],
  );

  const speakCue = useCallback(
    (text: string) => {
      if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    },
    [voiceEnabled],
  );

  const inspectCurrentFrame = useCallback(async () => {
    const videoEl = videoRef.current;
    if (!videoEl || !cameraActive) return;

    setLoadingSuggestion(true);
    setErrorMsg(null);

    try {
      const { base64ForApi } = captureVideoFrameForLiveAngle(videoEl);
      let nextSuggestion: LiveAngleSuggestion;

      if (isDemoSession || !aiAvailable || !firebaseUser) {
        nextSuggestion = buildDemoLiveAngleSuggestion(goal);
      } else {
        nextSuggestion = await requestLiveCameraAngle({
          imageBase64: base64ForApi,
          goal,
        });
      }

      setSuggestion(nextSuggestion);
      speakCue(`${nextSuggestion.headline}. ${nextSuggestion.cameraAngleInstruction}`);
    } catch (err) {
      if (err instanceof AnalyzeApiError && err.code === 'DEMO_MODE_ONLY') {
        const fallback = buildDemoLiveAngleSuggestion(goal);
        setSuggestion(fallback);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to analyze live camera angle right now.',
        );
      }
    } finally {
      setLoadingSuggestion(false);
    }
  }, [aiAvailable, cameraActive, firebaseUser, goal, isDemoSession, speakCue]);

  const handleToggleAutoCoach = () => {
    if (autoCoaching) {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setAutoCoaching(false);
      return;
    }

    if (!isDemoSession && aiAvailable && firebaseUser && !privateAccount?.aiConsentGranted) {
      setShowConsent(true);
      return;
    }

    setAutoCoaching(true);
    void inspectCurrentFrame();
    timerRef.current = window.setInterval(() => {
      void inspectCurrentFrame();
    }, 5500);
  };

  const handleConsentConfirm = async () => {
    await grantAiConsent();
    setShowConsent(false);
    setAutoCoaching(true);
    void inspectCurrentFrame();
    timerRef.current = window.setInterval(() => {
      void inspectCurrentFrame();
    }, 5500);
  };

  const handleCaptureToCoach = () => {
    if (!videoRef.current || !cameraActive || !onCapturedForFullAnalysis) return;
    const { previewPayload } = captureVideoFrameForLiveAngle(videoRef.current);
    onCapturedForFullAnalysis(previewPayload, goal);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            aria-label="Live camera coaching goal"
            className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
          >
            {COACHING_GOALS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`px-3 py-2 rounded-lg border text-xs transition-colors ${
              showGrid
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                : 'border-zinc-800 text-zinc-400'
            }`}
          >
            Thirds Grid
          </button>

          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs transition-colors ${
              voiceEnabled
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                : 'border-zinc-800 text-zinc-400'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Voice Cues</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!cameraActive ? (
            <button
              type="button"
              onClick={() => void startCamera(facingMode)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Start Live Viewfinder</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  void startCamera(next);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:border-amber-500/50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:border-red-500/60 hover:text-red-300"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-900/70 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 relative rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />

          {!cameraActive && (
            <div className="p-8 text-center space-y-2.5">
              <Camera className="w-9 h-9 text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-zinc-200">
                Live Camera Angle Director
              </p>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                Start your camera to receive direct camera height, angle, lighting, and pose
                adjustments in real time without taking a photo first.
              </p>
            </div>
          )}

          {cameraActive && showGrid && (
            <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-amber-400/20" />
              ))}
            </div>
          )}

          {cameraActive && suggestion && (
            <div className="absolute bottom-3 inset-x-3 bg-black/80 backdrop-blur border border-amber-500/40 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-300 truncate">
                  {suggestion.headline}
                </p>
                <p className="text-[11px] text-zinc-300 truncate">
                  {suggestion.cameraAngleInstruction}
                </p>
              </div>
              <span className="text-[11px] text-zinc-300 shrink-0 whitespace-nowrap">
                {suggestion.confidenceLabel}
              </span>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!cameraActive}
              onClick={handleToggleAutoCoach}
              className={`flex-1 py-2.5 px-3.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                autoCoaching
                  ? 'bg-red-500/20 border border-red-500/60 text-red-200'
                  : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{autoCoaching ? 'Pause Auto Angle Coach' : 'Auto Suggest Angles'}</span>
            </button>

            <button
              type="button"
              disabled={!cameraActive || loadingSuggestion}
              onClick={() => void inspectCurrentFrame()}
              className="py-2.5 px-3.5 rounded-lg border border-zinc-700 hover:border-amber-500/50 text-xs font-medium text-zinc-200 disabled:opacity-50"
            >
              {loadingSuggestion ? 'Checking…' : 'Check Now'}
            </button>
          </div>

          {suggestion ? (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-[#121216] border border-zinc-800 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-400 font-medium">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Camera Angle</span>
                </div>
                <p className="text-zinc-200 leading-relaxed">
                  {suggestion.cameraAngleInstruction}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-[#121216] border border-zinc-800 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-400 font-medium">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Framing &amp; Position</span>
                </div>
                <p className="text-zinc-200 leading-relaxed">{suggestion.framingAdjustment}</p>
              </div>

              <div className="p-3 rounded-lg bg-[#121216] border border-zinc-800 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-400 font-medium">
                  <Sun className="w-3.5 h-3.5" />
                  <span>Lighting &amp; Pose</span>
                </div>
                <p className="text-zinc-200 leading-relaxed">
                  {suggestion.lightingTip} {suggestion.poseMicroTip}
                </p>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center space-y-2">
              <Users className="w-7 h-7 text-zinc-600 mx-auto" />
              <p className="text-xs text-zinc-400">
                Point your live camera and tap &ldquo;Auto Suggest Angles&rdquo; or &ldquo;Check
                Now&rdquo; to get instant framing cues without clicking a shutter.
              </p>
            </div>
          )}

          {onCapturedForFullAnalysis && (
            <button
              type="button"
              disabled={!cameraActive}
              onClick={handleCaptureToCoach}
              className="w-full py-2.5 px-4 rounded-lg border border-zinc-700 hover:border-amber-500 text-xs font-semibold text-zinc-200 hover:text-amber-300 transition-colors disabled:opacity-50"
            >
              Send Frame to Full AI Coach Breakdown
            </button>
          )}
        </div>
      </div>

      <ConsentModal
        isOpen={showConsent}
        onConfirm={() => void handleConsentConfirm()}
        onCancel={() => setShowConsent(false)}
      />
    </div>
  );
}
