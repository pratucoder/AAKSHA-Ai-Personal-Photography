import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  ExternalLink,
  FolderPlus,
  Layers,
  RefreshCw,
  ScanSearch,
  Search,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { PoseExplanation, PoseSearchResult } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { AnalyzeApiError } from '../services/analyzeService';
import {
  buildDemoPoseExplanation,
  requestPoseExplanation,
} from '../services/poseGalleryService';
import { ConsentModal } from './ConsentModal';

interface PoseDetailModalProps {
  pose: PoseSearchResult | null;
  groupSize: string;
  onClose: () => void;
  onSearchSimilar: (query: string) => void;
  onTryPose: (pose: PoseSearchResult, explanation: PoseExplanation | null) => void;
}

function getSafeExternalUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export function PoseDetailModal({
  pose,
  groupSize,
  onClose,
  onSearchSimilar,
  onTryPose,
}: PoseDetailModalProps) {
  const {
    firebaseUser,
    isDemoSession,
    aiAvailable,
    privateAccount,
    savedPoses,
    poseCollections,
    grantAiConsent,
    savePoseReference,
    moveSavedPose,
    removeSavedPose,
    createPoseCollection,
  } = useAuth();

  const [explanation, setExplanation] = useState<PoseExplanation | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [useThumbFallback, setUseThumbFallback] = useState(false);

  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('favorites');
  const [newColName, setNewColName] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);
  const [savingPose, setSavingPose] = useState(false);

  const existingSaved = pose
    ? savedPoses.find((s) => s.imageUrl === pose.imageUrl) || null
    : null;

  useEffect(() => {
    setImgFailed(false);
    setUseThumbFallback(false);
    setExplanation(null);
    setAiError(null);
    setNewColName('');
    setCreatingCol(false);
    if (existingSaved) {
      setSelectedCollectionId(existingSaved.collectionId || 'favorites');
    } else {
      setSelectedCollectionId('favorites');
    }
  }, [pose, existingSaved]);

  useEffect(() => {
    if (!pose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pose, onClose]);

  const runExplanation = useCallback(
    async (targetPose: PoseSearchResult) => {
      setLoadingAi(true);
      setAiError(null);

      try {
        if (isDemoSession || !aiAvailable || !firebaseUser) {
          await new Promise((r) => setTimeout(r, 450));
          setExplanation(
            buildDemoPoseExplanation(targetPose.title, targetPose.category, groupSize),
          );
          return;
        }

        const result = await requestPoseExplanation({
          imageUrl: targetPose.imageUrl,
          title: targetPose.title,
          category: targetPose.category,
          style: targetPose.style,
          groupSize: groupSize === 'any' ? '' : groupSize,
        });
        setExplanation(result);
      } catch (err) {
        if (err instanceof AnalyzeApiError && err.code === 'DEMO_MODE_ONLY') {
          setExplanation(
            buildDemoPoseExplanation(targetPose.title, targetPose.category, groupSize),
          );
        } else {
          setAiError(
            err instanceof Error ? err.message : 'Unable to explain this pose right now.',
          );
        }
      } finally {
        setLoadingAi(false);
      }
    },
    [aiAvailable, firebaseUser, groupSize, isDemoSession],
  );

  useEffect(() => {
    if (!pose) return;
    if (!isDemoSession && aiAvailable && firebaseUser && !privateAccount?.aiConsentGranted) {
      return;
    }
    void runExplanation(pose);
  }, [pose, isDemoSession, aiAvailable, firebaseUser, privateAccount?.aiConsentGranted, runExplanation]);

  if (!pose) return null;

  const safeAttributionHref = getSafeExternalUrl(pose.sourcePageUrl);

  const handleToggleFavorite = async () => {
    if (savingPose) return;
    setSavingPose(true);
    try {
      if (existingSaved) {
        await removeSavedPose(existingSaved.id);
      } else {
        await savePoseReference({
          title: pose.title,
          imageUrl: pose.imageUrl,
          thumbnailUrl: pose.thumbnailUrl,
          sourcePageUrl: pose.sourcePageUrl,
          sourceName: pose.sourceName,
          creator: pose.creator,
          category: pose.category,
          style: pose.style,
          collectionId: selectedCollectionId || 'favorites',
          groupSize: groupSize === 'any' ? '' : groupSize,
          aiSummary: explanation?.positioning || '',
        });
      }
    } finally {
      setSavingPose(false);
    }
  };

  const handleCollectionSelect = async (collectionId: string) => {
    setSelectedCollectionId(collectionId);
    if (existingSaved) {
      await moveSavedPose(
        existingSaved.id,
        collectionId,
        explanation?.positioning || existingSaved.aiSummary,
      );
    } else {
      await savePoseReference({
        title: pose.title,
        imageUrl: pose.imageUrl,
        thumbnailUrl: pose.thumbnailUrl,
        sourcePageUrl: pose.sourcePageUrl,
        sourceName: pose.sourceName,
        creator: pose.creator,
        category: pose.category,
        style: pose.style,
        collectionId,
        groupSize: groupSize === 'any' ? '' : groupSize,
        aiSummary: explanation?.positioning || '',
      });
    }
  };

  const handleCreateCollection = async () => {
    const trimmed = newColName.trim();
    if (!trimmed) return;
    const created = await createPoseCollection(trimmed);
    setNewColName('');
    setCreatingCol(false);
    await handleCollectionSelect(created.id);
  };

  const handleConsentConfirmed = async () => {
    try {
      await grantAiConsent();
      setShowConsentModal(false);
      await runExplanation(pose);
    } catch (err) {
      setShowConsentModal(false);
      setAiError(
        err instanceof Error ? err.message : 'Could not save AI consent. Please retry.',
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={pose.title}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl bg-[#121216] border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-zinc-800 bg-[#0D0D10] shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-zinc-100 truncate">
              {explanation?.poseTitle || pose.title}
            </h2>
            <p className="text-xs text-zinc-400 truncate">
              {pose.category} · {pose.sourceName}
              {pose.creator ? ` · ${pose.creator}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pose modal"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto flex-1">
          <div className="lg:col-span-5 bg-zinc-950 p-5 flex flex-col justify-between gap-4 border-b lg:border-b-0 lg:border-r border-zinc-800">
            <div className="space-y-3">
              <div className="rounded-xl overflow-hidden border border-zinc-800 bg-black flex items-center justify-center min-h-[240px] max-h-[420px]">
                {!imgFailed ? (
                  <img
                    src={useThumbFallback && pose.thumbnailUrl ? pose.thumbnailUrl : pose.imageUrl}
                    alt={pose.title}
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (
                        !useThumbFallback &&
                        pose.thumbnailUrl &&
                        pose.thumbnailUrl !== pose.imageUrl
                      ) {
                        setUseThumbFallback(true);
                      } else {
                        setImgFailed(true);
                      }
                    }}
                    className="w-full max-h-[420px] object-contain"
                  />
                ) : (
                  <div className="p-8 text-center space-y-2">
                    <Camera className="w-8 h-8 text-zinc-600 mx-auto" />
                    <p className="text-xs text-zinc-400">Preview unavailable from source host</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span className="truncate">
                  {pose.creator || pose.sourceName} · {pose.license}
                </span>
                {safeAttributionHref && (
                  <a
                    href={safeAttributionHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Source</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-zinc-800/80">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={savingPose}
                  onClick={() => void handleToggleFavorite()}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    existingSaved
                      ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                      : 'border-zinc-700 text-zinc-200 hover:border-amber-500/50'
                  }`}
                >
                  {existingSaved ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Save Favourite</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onTryPose(pose, explanation)}
                  className="py-2.5 px-3 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Try This Pose</span>
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="pose-collection-select" className="text-xs text-zinc-400">
                    Collection
                  </label>
                  <button
                    type="button"
                    onClick={() => setCreatingCol((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>New Collection</span>
                  </button>
                </div>

                <select
                  id="pose-collection-select"
                  value={selectedCollectionId}
                  onChange={(e) => void handleCollectionSelect(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                >
                  <option value="favorites">Favourites (Default)</option>
                  {(poseCollections || []).map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </select>

                {creatingCol && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      value={newColName}
                      onChange={(e) => setNewColName(e.target.value)}
                      placeholder="e.g., College Farewell Shoot"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCreateCollection()}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 whitespace-nowrap"
                    >
                      Create
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextQuery =
                      explanation?.similarSearchQuery || `${pose.category} ${pose.style} poses`;
                    onClose();
                    onSearchSimilar(nextQuery);
                  }}
                  className="py-2 px-3 rounded-lg border border-zinc-800 text-xs text-zinc-300 hover:text-amber-300 hover:border-amber-500/40 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Similar Poses</span>
                </button>

                {getSafeExternalUrl(pose.imageUrl) && (
                  <a
                    href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(pose.imageUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-3 rounded-lg border border-zinc-800 text-xs text-zinc-300 hover:text-amber-300 hover:border-amber-500/40 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ScanSearch className="w-3.5 h-3.5 text-amber-400" />
                    <span>Google Lens</span>
                    <ExternalLink className="w-3 h-3 text-zinc-500" />
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  AI Pose &amp; Composition Guide
                </h3>
              </div>
              <span className="text-xs text-zinc-400">
                {explanation?.mode === 'gemini'
                  ? 'Analyzed by Gemini'
                  : !isDemoSession && aiAvailable && firebaseUser
                    ? 'Gemini Vision'
                    : 'Demo Guidance'}
              </span>
            </div>

            {!isDemoSession &&
              aiAvailable &&
              firebaseUser &&
              !privateAccount?.aiConsentGranted &&
              !explanation &&
              !loadingAi && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-3">
                  <p className="text-sm font-medium text-zinc-100">
                    Analyze this pose with Gemini AI
                  </p>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Grant one-time AI image inspection permission to let Gemini break down subject
                    positioning, camera angle, framing, and lighting from this reference photo.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowConsentModal(true)}
                    className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                  >
                    Review &amp; Explain Pose
                  </button>
                </div>
              )}

            {loadingAi && (
              <div className="space-y-4 py-4">
                <div className="flex items-center gap-2.5 text-xs text-amber-300">
                  <div className="w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
                  <span>Inspecting posture, camera height, framing, and light direction…</span>
                </div>
                <div className="h-20 rounded-xl bg-zinc-900/70 animate-pulse" />
                <div className="h-28 rounded-xl bg-zinc-900/70 animate-pulse" />
              </div>
            )}

            {aiError && !loadingAi && (
              <div className="p-4 rounded-xl bg-red-950/50 border border-red-900/70 space-y-2.5">
                <p className="text-xs text-red-200 leading-relaxed">{aiError}</p>
                <button
                  type="button"
                  onClick={() => void runExplanation(pose)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-900/60 hover:bg-red-900 text-xs font-medium text-red-100 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Pose Breakdown</span>
                </button>
              </div>
            )}

            {explanation && !loadingAi && (
              <div className="space-y-4">
                <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-amber-400">
                    <Users className="w-3.5 h-3.5" />
                    <span>How People Are Positioned</span>
                  </div>
                  <p className="text-sm text-zinc-200 leading-relaxed">{explanation.positioning}</p>
                </div>

                <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 space-y-2.5">
                  <p className="text-xs font-medium text-amber-400">How to Recreate This Pose</p>
                  <ol className="space-y-2">
                    {(Array.isArray(explanation.howToRecreate) ? explanation.howToRecreate : []).map(
                      (step, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-zinc-200">
                          <span className="font-mono-tabular text-xs font-semibold text-amber-400 mt-0.5 shrink-0">
                            {idx + 1}.
                          </span>
                          <span className="leading-relaxed">{step}</span>
                        </li>
                      ),
                    )}
                  </ol>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                      <Camera className="w-3.5 h-3.5 text-amber-400" />
                      <span>Suitable Camera Angle</span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                      {explanation.cameraAngle}
                    </p>
                  </div>

                  <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      <span>Recommended Framing</span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                      {explanation.recommendedFraming}
                    </p>
                  </div>

                  <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      <span>Lighting Suggestions</span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                      {explanation.lightingSuggestions}
                    </p>
                  </div>

                  <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Background &amp; Composition</span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                      {explanation.backgroundSuggestions} {explanation.compositionTips}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-zinc-500 leading-relaxed">{explanation.disclaimer}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConsentModal
        isOpen={showConsentModal}
        onConfirm={() => void handleConsentConfirmed()}
        onCancel={() => setShowConsentModal(false)}
      />
    </div>
  );
}
