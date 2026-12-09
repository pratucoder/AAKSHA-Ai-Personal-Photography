import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  RefreshCw,
  ScanSearch,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  GROUP_SIZE_OPTIONS,
  POSE_GALLERY_CATEGORIES,
  POSE_STYLE_FILTERS,
  type GroupSizeGuidance,
  type PoseExplanation,
  type PoseSearchResponse,
  type PoseSearchResult,
  type SavedPoseRecord,
  type VisualLensResult,
} from '../../shared/types';
import { ConsentModal } from '../components/ConsentModal';
import { GooglePhotosImporter } from '../components/GooglePhotosImporter';
import { PoseDetailModal } from '../components/PoseDetailModal';
import { useAuth } from '../context/AuthContext';
import { processFileForAnalysis, type ProcessedImagePayload } from '../lib/imageUtils';
import { AnalyzeApiError } from '../services/analyzeService';
import {
  buildDemoGroupSizeGuidance,
  buildDemoPoseExplanation,
  buildDemoVisualLensResult,
  requestGroupSizeIdeas,
  requestPoseExplanation,
  requestVisualPoseLens,
  searchPoseReferences,
} from '../services/poseGalleryService';

interface PoseGalleryPageProps {
  onTryPoseInCoach: (params: {
    goal: string;
    notes: string;
    uploadedFrame?: ProcessedImagePayload | null;
  }) => void;
}

const FRAMING_SILHOUETTE_CARDS = [
  {
    id: 'solo-window',
    category: 'Solo Portrait',
    goal: 'portrait',
    tip: 'Angle shoulders 35° toward the softest side light, relax the hands naturally, and leave gentle breathing space above the head.',
    svgKind: 'portrait',
  },
  {
    id: 'group-stagger',
    category: 'Group Stagger (3–6)',
    goal: 'group',
    tip: 'Stagger head heights across two subtle depth layers and step back 3 paces so edge subjects avoid wide-angle distortion.',
    svgKind: 'group',
  },
  {
    id: 'street-stride',
    category: 'Travel & Street',
    goal: 'street',
    tip: 'Place the walking subject along the left or right vertical rule-of-thirds line facing into open space.',
    svgKind: 'street',
  },
  {
    id: 'product-triangle',
    category: 'Tabletop Product',
    goal: 'product',
    tip: 'Shoot from a 30° three-quarter angle with warm side rim light and a clean matte surface.',
    svgKind: 'product',
  },
] as const;

function getSafeExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function PoseGalleryPage({ onTryPoseInCoach }: PoseGalleryPageProps) {
  const {
    firebaseUser,
    isDemoSession,
    aiAvailable,
    privateAccount,
    savedPoses,
    poseCollections,
    grantAiConsent,
    savePoseReference,
    removeSavedPose,
    createPoseCollection,
    removePoseCollection,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'explore' | 'import' | 'silhouettes' | 'saved'>('explore');

  // Search & filter states
  const [selectedCategory, setSelectedCategory] = useState<string>('Group Photos');
  const [selectedStyle, setSelectedStyle] = useState<string>('All Styles');
  const [groupSize, setGroupSize] = useState<string>('any');
  const [searchInput, setSearchInput] = useState<string>('Group Photos');
  const [activeQuery, setActiveQuery] = useState<string>('Group Photos');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [page, setPage] = useState(1);

  // Results states
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchMeta, setSearchMeta] = useState<Omit<PoseSearchResponse, 'results'> | null>(null);
  const [results, setResults] = useState<PoseSearchResult[]>([]);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());
  const [showSetupInfo, setShowSetupInfo] = useState(false);

  // Smart Group Size AI Guidance
  const [groupGuidance, setGroupGuidance] = useState<GroupSizeGuidance | null>(null);
  const [loadingGroupGuidance, setLoadingGroupGuidance] = useState(false);

  // Selected pose modal
  const [inspectedPose, setInspectedPose] = useState<PoseSearchResult | null>(null);

  // Saved & collections states
  const [activeCollectionFilter, setActiveCollectionFilter] = useState<string>('all');
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [showNewColForm, setShowNewColForm] = useState(false);

  // Custom reference upload / Google Drive import / pasted Google URL breakdown states
  const [uploadedRef, setUploadedRef] = useState<ProcessedImagePayload | null>(null);
  const [pastedImageUrl, setPastedImageUrl] = useState<string>('');
  const [activeExternalRefUrl, setActiveExternalRefUrl] = useState<string | null>(null);
  const [uploadCategory, setUploadCategory] = useState<string>('Group Photos');
  const [uploadExplanation, setUploadExplanation] = useState<PoseExplanation | null>(null);
  const [analyzingUpload, setAnalyzingUpload] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showUploadConsent, setShowUploadConsent] = useState(false);
  const [savedImportedUrl, setSavedImportedUrl] = useState(false);

  // Visual Search Lens (Google Lens + AI Pose Matching) states
  const [showLensPanel, setShowLensPanel] = useState(false);
  const [lensUrlInput, setLensUrlInput] = useState('');
  const [lensLoading, setLensLoading] = useState(false);
  const [lensError, setLensError] = useState<string | null>(null);
  const [lensResult, setLensResult] = useState<VisualLensResult | null>(null);
  const [lensPreviewSrc, setLensPreviewSrc] = useState<string | null>(null);
  const [pendingLensArgs, setPendingLensArgs] = useState<{
    payload?: ProcessedImagePayload | null;
    imageUrl?: string;
    preview?: string;
  } | null>(null);
  const [showLensConsent, setShowLensConsent] = useState(false);

  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  const currentCategoryObj = useMemo(
    () =>
      POSE_GALLERY_CATEGORIES.find((c) => c.id === selectedCategory) || POSE_GALLERY_CATEGORIES[0],
    [selectedCategory],
  );

  const isGroupContext = useMemo(
    () =>
      currentCategoryObj.isGroupCategory ||
      /group|friends|family|college|couple|birthday/i.test(activeQuery),
    [activeQuery, currentCategoryObj.isGroupCategory],
  );

  const suggestionItems = useMemo(() => {
    const typed = searchInput.trim().toLowerCase();
    const pool = [
      ...currentCategoryObj.subSuggestions,
      ...POSE_GALLERY_CATEGORIES.map((c) => c.label),
    ];
    const unique = Array.from(new Set(pool));
    if (!typed || typed === selectedCategory.toLowerCase()) {
      return unique.slice(0, 10);
    }
    const matched = unique.filter((s) => s.toLowerCase().includes(typed));
    return (matched.length > 0 ? matched : unique).slice(0, 8);
  }, [currentCategoryObj.subSuggestions, searchInput, selectedCategory]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const executeSearch = useCallback(
    async (opts: {
      q: string;
      category: string;
      style: string;
      groupSize: string;
      pageNum: number;
      append?: boolean;
    }) => {
      if (opts.append) {
        setLoadingMore(true);
      } else {
        setLoadingSearch(true);
        setSearchError(null);
        setBrokenIds(new Set());
      }

      try {
        const res = await searchPoseReferences({
          q: opts.q,
          category: opts.category,
          style: opts.style,
          groupSize: opts.groupSize,
          page: opts.pageNum,
        });

        setSearchMeta({
          provider: res.provider,
          googleCseConfigured: res.googleCseConfigured,
          googleSearchUrl: res.googleSearchUrl,
          fallbackNotice: res.fallbackNotice,
          queryUsed: res.queryUsed,
          totalEstimate: res.totalEstimate,
        });

        const incomingResults = Array.isArray(res.results) ? res.results : [];
        if (opts.append) {
          setResults((prev) => {
            const safePrev = Array.isArray(prev) ? prev : [];
            const seen = new Set(safePrev.map((p) => p.imageUrl));
            const fresh = incomingResults.filter((item) => !seen.has(item.imageUrl));
            return [...safePrev, ...fresh];
          });
        } else {
          setResults(incomingResults);
        }
      } catch (err) {
        setSearchError(
          err instanceof Error
            ? err.message
            : 'Unable to load pose reference photographs right now.',
        );
      } finally {
        setLoadingSearch(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  const executeVisualLens = useCallback(
    async (args: { payload?: ProcessedImagePayload | null; imageUrl?: string; preview?: string }) => {
      setActiveTab('explore');
      setShowLensPanel(true);
      setLensLoading(true);
      setLensError(null);
      setSearchError(null);
      if (args.preview) setLensPreviewSrc(args.preview);

      try {
        let res: VisualLensResult;
        if (isDemoSession || !aiAvailable || !firebaseUser) {
          res = await buildDemoVisualLensResult({
            imageUrl: args.imageUrl,
            category: selectedCategory,
            style: selectedStyle,
            groupSize,
          });
        } else {
          res = await requestVisualPoseLens({
            ...(args.payload
              ? { imageBase64: args.payload.base64ForApi }
              : { imageUrl: args.imageUrl }),
            category: selectedCategory,
            style: selectedStyle === 'All Styles' ? '' : selectedStyle,
            groupSize: groupSize === 'any' ? '' : groupSize,
          });
        }

        setLensResult(res);
        setSearchInput(res.visualSearchQuery);
        setActiveQuery(res.visualSearchQuery);
        setBrokenIds(new Set());
        setResults(Array.isArray(res.results) ? res.results : []);
        setSearchMeta({
          provider: res.provider,
          googleCseConfigured: res.googleCseConfigured,
          googleSearchUrl: res.googleSearchUrl,
          queryUsed: res.visualSearchQuery,
          totalEstimate: res.results.length,
        });
      } catch (err) {
        if (err instanceof AnalyzeApiError && err.code === 'DEMO_MODE_ONLY') {
          const fallback = await buildDemoVisualLensResult({
            imageUrl: args.imageUrl,
            category: selectedCategory,
            style: selectedStyle,
            groupSize,
          });
          setLensResult(fallback);
          setResults(fallback.results);
        } else {
          setLensError(
            err instanceof Error ? err.message : 'Unable to run Search Lens on this photo.',
          );
        }
      } finally {
        setLensLoading(false);
      }
    },
    [aiAvailable, firebaseUser, groupSize, isDemoSession, selectedCategory, selectedStyle],
  );

  const triggerVisualLens = useCallback(
    (args: { payload?: ProcessedImagePayload | null; imageUrl?: string; preview?: string }) => {
      if (!isDemoSession && aiAvailable && firebaseUser && !privateAccount?.aiConsentGranted) {
        setPendingLensArgs(args);
        setShowLensConsent(true);
        return;
      }
      void executeVisualLens(args);
    },
    [aiAvailable, executeVisualLens, firebaseUser, isDemoSession, privateAccount?.aiConsentGranted],
  );

  const handleLensFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLensError(null);
    try {
      const processed = await processFileForAnalysis(file);
      if (processed.mediaKind === 'video') {
        setLensError('Please select a photograph (JPEG, PNG, or WebP) for Search Lens.');
        return;
      }
      triggerVisualLens({ payload: processed, preview: processed.previewUrl });
    } catch (err) {
      setLensError(err instanceof Error ? err.message : 'Could not load image for Search Lens.');
    }
  };

  const handleLensUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLensError(null);
    const safe = getSafeExternalUrl(lensUrlInput.trim());
    if (!safe) {
      setLensError('Please enter a valid https:// image URL to scan with Search Lens.');
      return;
    }
    triggerVisualLens({ imageUrl: safe, preview: safe });
  };

  const handleLensConsentConfirmed = async () => {
    try {
      await grantAiConsent();
      setShowLensConsent(false);
      if (pendingLensArgs) {
        const args = pendingLensArgs;
        setPendingLensArgs(null);
        await executeVisualLens(args);
      }
    } catch (err) {
      setShowLensConsent(false);
      setLensError(err instanceof Error ? err.message : 'Could not record AI consent.');
    }
  };

  useEffect(() => {
    void executeSearch({
      q: 'Group Photos',
      category: 'Group Photos',
      style: 'All Styles',
      groupSize: 'any',
      pageNum: 1,
    });
  }, [executeSearch]);

  useEffect(() => {
    if (groupSize === 'any') {
      setGroupGuidance(null);
      return;
    }

    let cancelled = false;
    const loadIdeas = async () => {
      setLoadingGroupGuidance(true);
      try {
        if (isDemoSession || !aiAvailable || !firebaseUser) {
          if (!cancelled) setGroupGuidance(buildDemoGroupSizeGuidance(groupSize));
          return;
        }
        const ideas = await requestGroupSizeIdeas({
          category: selectedCategory,
          style: selectedStyle,
          groupSize,
        });
        if (!cancelled) setGroupGuidance(ideas);
      } catch {
        if (!cancelled) setGroupGuidance(buildDemoGroupSizeGuidance(groupSize));
      } finally {
        if (!cancelled) setLoadingGroupGuidance(false);
      }
    };

    void loadIdeas();
    return () => {
      cancelled = true;
    };
  }, [aiAvailable, firebaseUser, groupSize, isDemoSession, selectedCategory, selectedStyle]);

  const handleTriggerSearch = (
    nextQ: string,
    nextCategory = selectedCategory,
    nextStyle = selectedStyle,
    nextGroupSize = groupSize,
  ) => {
    const cleanQ = nextQ.trim() || nextCategory;
    setActiveTab('explore');
    setSearchInput(cleanQ);
    setActiveQuery(cleanQ);
    setShowSuggestions(false);
    setPage(1);
    void executeSearch({
      q: cleanQ,
      category: nextCategory,
      style: nextStyle,
      groupSize: nextGroupSize,
      pageNum: 1,
    });
  };

  const handleCategorySelect = (catId: string) => {
    setSelectedCategory(catId);
    const cat = POSE_GALLERY_CATEGORIES.find((c) => c.id === catId);
    const nextGroupSize = cat?.isGroupCategory ? groupSize : 'any';
    if (!cat?.isGroupCategory) setGroupSize('any');
    handleTriggerSearch(catId, catId, selectedStyle, nextGroupSize);
  };

  const handleStyleSelect = (style: string) => {
    setSelectedStyle(style);
    handleTriggerSearch(activeQuery, selectedCategory, style, groupSize);
  };

  const handleGroupSizeSelect = (sizeId: string) => {
    setGroupSize(sizeId);
    handleTriggerSearch(activeQuery, selectedCategory, selectedStyle, sizeId);
  };

  const handleToggleQuickSave = async (e: React.MouseEvent, pose: PoseSearchResult) => {
    e.stopPropagation();
    const existing = savedPoses.find((s) => s.imageUrl === pose.imageUrl);
    if (existing) {
      await removeSavedPose(existing.id);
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
        collectionId: 'favorites',
        groupSize: groupSize === 'any' ? '' : groupSize,
        aiSummary: '',
      });
    }
  };

  const handleTryPose = (pose: PoseSearchResult, explanation: PoseExplanation | null) => {
    const matchedCat = POSE_GALLERY_CATEGORIES.find((c) => c.id === pose.category);
    const goal = matchedCat?.goalId || 'portrait';
    const notesParts = [
      `Recreating pose reference: ${explanation?.poseTitle || pose.title}`,
      explanation?.cameraAngle ? `Angle: ${explanation.cameraAngle}` : null,
      explanation?.positioning ? `Pose: ${explanation.positioning}` : null,
    ].filter(Boolean);

    setInspectedPose(null);
    onTryPoseInCoach({
      goal,
      notes: notesParts.join(' | ').slice(0, 300),
    });
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploadExplanation(null);
    setActiveExternalRefUrl(null);
    setSavedImportedUrl(false);

    try {
      const processed = await processFileForAnalysis(file);
      if (processed.mediaKind === 'video') {
        setUploadError('Please upload a reference photograph (JPEG, PNG, or WebP).');
        return;
      }
      setUploadedRef(processed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not load reference photograph.');
    }
  };

  const runUploadedRefExplanation = async (
    targetPayload = uploadedRef,
    targetExternalUrl = activeExternalRefUrl,
  ) => {
    if (!targetPayload && !targetExternalUrl) return;
    setAnalyzingUpload(true);
    setUploadError(null);
    setSavedImportedUrl(false);

    try {
      if (isDemoSession || !aiAvailable || !firebaseUser) {
        await new Promise((r) => setTimeout(r, 700));
        setUploadExplanation(
          buildDemoPoseExplanation(
            targetPayload?.label || 'Google Search Pose Reference',
            uploadCategory,
            groupSize,
          ),
        );
        return;
      }

      const result = await requestPoseExplanation({
        ...(targetPayload
          ? { imageBase64: targetPayload.base64ForApi }
          : { imageUrl: targetExternalUrl! }),
        title: targetPayload?.label || 'Google Search Pose Reference',
        category: uploadCategory,
        style: selectedStyle === 'All Styles' ? '' : selectedStyle,
        groupSize: groupSize === 'any' ? '' : groupSize,
      });
      setUploadExplanation(result);
    } catch (err) {
      if (err instanceof AnalyzeApiError && err.code === 'DEMO_MODE_ONLY') {
        setUploadExplanation(
          buildDemoPoseExplanation(
            targetPayload?.label || 'Google Search Pose Reference',
            uploadCategory,
            groupSize,
          ),
        );
      } else {
        setUploadError(err instanceof Error ? err.message : 'Could not analyze reference photo.');
      }
    } finally {
      setAnalyzingUpload(false);
    }
  };

  const handleAnalyzeUploadClick = () => {
    if (!uploadedRef && !activeExternalRefUrl) return;
    if (!isDemoSession && aiAvailable && firebaseUser && !privateAccount?.aiConsentGranted) {
      setShowUploadConsent(true);
      return;
    }
    void runUploadedRefExplanation(uploadedRef, activeExternalRefUrl);
  };

  const handleAnalyzePastedUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadExplanation(null);
    setSavedImportedUrl(false);

    const safeUrl = getSafeExternalUrl(pastedImageUrl.trim());
    if (!safeUrl) {
      setUploadError('Please paste a valid https:// image URL (for example, copied from Google Images).');
      return;
    }

    setUploadedRef(null);
    setActiveExternalRefUrl(safeUrl);
    if (!isDemoSession && aiAvailable && firebaseUser && !privateAccount?.aiConsentGranted) {
      setShowUploadConsent(true);
      return;
    }
    void runUploadedRefExplanation(null, safeUrl);
  };

  const handleUploadConsentConfirmed = async () => {
    try {
      await grantAiConsent();
      setShowUploadConsent(false);
      await runUploadedRefExplanation(uploadedRef, activeExternalRefUrl);
    } catch (err) {
      setShowUploadConsent(false);
      setUploadError(err instanceof Error ? err.message : 'Could not record AI consent.');
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    await createPoseCollection(newColName.trim(), newColDesc.trim());
    setNewColName('');
    setNewColDesc('');
    setShowNewColForm(false);
  };

  const visibleResults = useMemo(
    () => (Array.isArray(results) ? results : []).filter((item) => !brokenIds.has(item.id)),
    [results, brokenIds],
  );

  const filteredSavedPoses = useMemo(() => {
    if (activeCollectionFilter === 'all') return savedPoses;
    return savedPoses.filter((p) => p.collectionId === activeCollectionFilter);
  }, [activeCollectionFilter, savedPoses]);

  const savedToSearchResult = (s: SavedPoseRecord): PoseSearchResult => ({
    id: s.id,
    title: s.title,
    imageUrl: s.imageUrl,
    thumbnailUrl: s.thumbnailUrl,
    sourcePageUrl: s.sourcePageUrl,
    sourceName: s.sourceName,
    creator: s.creator,
    license: 'Saved Reference',
    width: 800,
    height: 1000,
    aspectRatio: 0.8,
    category: s.category,
    style: s.style,
  });

  const providerDisplayName =
    searchMeta?.provider === 'google_cse'
      ? 'Google Programmable Search Engine'
      : searchMeta?.provider === 'pexels'
        ? 'Pexels Photography API'
        : searchMeta?.provider === 'wikimedia'
          ? 'Wikimedia Commons Photography'
          : 'Openverse Creative Commons Photography';

  const liveGoogleImagesHref = useMemo(() => {
    if (searchMeta?.googleSearchUrl && searchInput.trim() === activeQuery.trim()) {
      return searchMeta.googleSearchUrl;
    }
    const qParts = [
      searchInput.trim() || selectedCategory,
      selectedStyle !== 'All Styles' ? selectedStyle : null,
      groupSize !== 'any' ? groupSize : null,
      'photography pose',
    ].filter(Boolean);
    return `https://www.google.com/search?tbm=isch&safe=active&q=${encodeURIComponent(qParts.join(' '))}`;
  }, [activeQuery, groupSize, searchInput, searchMeta?.googleSearchUrl, selectedCategory, selectedStyle]);

  return (
    <div className="space-y-6">
      {/* Unified Header & Logical Pose Studio Workflow Tabs */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-100">
            Pose Studio &amp; Inspiration Gallery
          </h1>
          <p className="text-sm text-zinc-400">
            Discover poses by group size and style, import your own photos from Google Drive &amp;
            Photos, study framing guides, and organize shoot boards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg self-start xl:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'explore' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Explore Poses
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              activeTab === 'import' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>Add from Google / Upload</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('silhouettes')}
            className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'silhouettes'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Framing Guides
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              activeTab === 'saved' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span>Saved Boards</span>
            <span className="font-mono-tabular text-amber-400">{savedPoses.length}</span>
          </button>
        </div>
      </div>

      {/* TAB 1: EXPLORE POSES */}
      {activeTab === 'explore' && (
        <div className="space-y-5">
          <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div ref={searchWrapRef} className="relative">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleTriggerSearch(searchInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInput}
                    onFocus={() => setShowSuggestions(true)}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder="Search poses (e.g., Group Photos, College group poses, Solo window portrait)..."
                    aria-label="Search photography poses"
                    className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput('')}
                      aria-label="Clear search query"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
                  >
                    <Search className="w-4 h-4" />
                    <span>Search</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowLensPanel((v) => !v)}
                    className={`px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                      showLensPanel
                        ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                        : 'border-zinc-700 bg-zinc-900 hover:border-amber-500/60 text-zinc-100 hover:text-amber-300'
                    }`}
                    title="Scan a photo with Visual Search Lens / Google Lens to find matching poses"
                  >
                    <ScanSearch className="w-4 h-4 text-amber-400" />
                    <span>Search Lens</span>
                  </button>

                  <a
                    href={liveGoogleImagesHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-amber-500/60 text-zinc-100 hover:text-amber-300 text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
                    title="Open this pose search directly on Google Images"
                  >
                    <Globe className="w-4 h-4 text-amber-400" />
                    <span>Google Images</span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                  </a>
                </div>
              </form>

              {showSuggestions && suggestionItems.length > 0 && (
                <div className="absolute left-0 right-0 sm:right-28 top-full mt-2 z-30 bg-[#141419] border border-zinc-700 rounded-xl shadow-2xl overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-zinc-800 text-[11px] text-zinc-400">
                    Suggested pose searches
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 divide-zinc-800/60">
                    {suggestionItems.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => handleTriggerSearch(item)}
                        className="px-3.5 py-2.5 text-left text-xs text-zinc-200 hover:bg-zinc-800/80 hover:text-amber-300 flex items-center gap-2 transition-colors"
                      >
                        <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        <span className="truncate">{item}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {showLensPanel && (
              <div className="rounded-xl bg-zinc-950 border border-amber-500/40 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ScanSearch className="w-4 h-4 text-amber-400" />
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-100">
                        Visual Search Lens &amp; Google Lens
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Upload any pose photo or paste an image URL to match similar poses, framing,
                        and lighting—or launch Google Lens directly.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={lensResult?.googleLensUrl || 'https://lens.google.com/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 hover:border-amber-500/60 text-xs font-medium text-zinc-200 hover:text-amber-300 transition-colors"
                    >
                      <ScanSearch className="w-3.5 h-3.5 text-amber-400" />
                      <span>Open Google Lens</span>
                      <ExternalLink className="w-3 h-3 text-zinc-400" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowLensPanel(false)}
                      aria-label="Close Search Lens panel"
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center">
                  <label className="lg:col-span-5 flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-dashed border-zinc-700 hover:border-amber-500/70 bg-[#121216] cursor-pointer text-xs font-medium text-zinc-200 transition-colors">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleLensFileUpload(e)}
                      className="sr-only"
                    />
                    <Upload className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Upload Photo for Visual Pose Lens</span>
                  </label>

                  <form onSubmit={handleLensUrlSubmit} className="lg:col-span-7 flex gap-2">
                    <input
                      type="url"
                      value={lensUrlInput}
                      onChange={(e) => setLensUrlInput(e.target.value)}
                      placeholder="Paste https:// image URL to match visually..."
                      className="flex-1 px-3.5 py-2 rounded-lg bg-[#121216] border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={lensLoading || !lensUrlInput.trim()}
                      className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      {lensLoading ? 'Scanning…' : 'Scan URL'}
                    </button>
                  </form>
                </div>

                {lensError && (
                  <div className="p-3 rounded-lg bg-red-950/50 border border-red-900/70 text-xs text-red-200">
                    {lensError}
                  </div>
                )}

                {lensLoading && (
                  <div className="flex items-center gap-2.5 text-xs text-amber-300">
                    <div className="w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
                    <span>Scanning pose geometry, framing, and light to match references…</span>
                  </div>
                )}

                {lensResult && !lensLoading && (
                  <div className="rounded-xl bg-[#121216] border border-zinc-800 p-4 flex flex-col sm:flex-row gap-4 items-start">
                    {lensPreviewSrc && (
                      <img
                        src={lensPreviewSrc}
                        alt="Scanned Search Lens reference"
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-lg object-cover border border-zinc-700 shrink-0 bg-black"
                      />
                    )}
                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-zinc-100">
                          {lensResult.detectedScene}
                        </p>
                        <span className="text-[11px] text-amber-400 font-medium">
                          {lensResult.subjectCount} · {lensResult.cameraSetup}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400">{lensResult.googleLensTip}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {(Array.isArray(lensResult.lensTags) ? lensResult.lensTags : []).map(
                          (tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => handleTriggerSearch(tag)}
                              className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 hover:border-amber-500/60 text-[11px] text-zinc-300 hover:text-amber-300 transition-colors"
                            >
                              {tag}
                            </button>
                          ),
                        )}
                        <a
                          href={lensResult.googleSearchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300"
                        >
                          <span>See Visual Matches on Google Images</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs text-zinc-400">Popular Categories</div>
              <div className="flex flex-wrap gap-2">
                {POSE_GALLERY_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleCategorySelect(cat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                          : 'bg-zinc-900/70 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-zinc-800/80">
              <div className="lg:col-span-6 space-y-2">
                <div className="text-xs text-zinc-400">{selectedCategory} Ideas</div>
                <div className="flex flex-wrap gap-1.5">
                  {currentCategoryObj.subSuggestions.map((sub) => {
                    const active = activeQuery.toLowerCase() === sub.toLowerCase();
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => handleTriggerSearch(sub)}
                        className={`px-2.5 py-1 rounded-md text-xs border transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-amber-500/70 bg-amber-500/10 text-amber-300'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100 hover:border-zinc-700'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-2">
                <div className="text-xs text-zinc-400">Photography Style</div>
                <div className="flex flex-wrap gap-1.5">
                  {POSE_STYLE_FILTERS.map((style) => {
                    const active = selectedStyle === style;
                    return (
                      <button
                        key={style}
                        type="button"
                        onClick={() => handleStyleSelect(style)}
                        className={`px-2.5 py-1 rounded-md text-xs border transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-amber-500 bg-zinc-800 text-amber-300'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100 hover:border-zinc-700'
                        }`}
                      >
                        {style}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {isGroupContext && (
              <div className="pt-3 border-t border-zinc-800/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-zinc-300 font-medium">
                    <Users className="w-4 h-4 text-amber-400" />
                    <span>Group Size Recommendations</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {GROUP_SIZE_OPTIONS.map((opt) => {
                      const active = groupSize === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleGroupSizeSelect(opt.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-amber-500 text-zinc-950 border-amber-500'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-amber-500/50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {groupSize !== 'any' && (
                  <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
                    {loadingGroupGuidance ? (
                      <p className="text-xs text-amber-300">
                        Generating {groupSize} formation recommendations…
                      </p>
                    ) : groupGuidance ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs text-amber-400 font-medium">
                              Recommended Formation for {groupGuidance.groupSize}
                            </p>
                            <h2 className="text-sm sm:text-base font-semibold text-zinc-100">
                              {groupGuidance.formationName}
                            </h2>
                          </div>
                          <span className="text-xs text-zinc-500">
                            {isDemoSession || !aiAvailable ? 'Studio Guide' : 'Gemini Director'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-zinc-300 leading-relaxed">
                          <div>
                            <span className="text-zinc-500 font-medium">Spacing: </span>
                            {groupGuidance.spacingTip}
                          </div>
                          <div>
                            <span className="text-zinc-500 font-medium">Camera Height: </span>
                            {groupGuidance.cameraHeightTip}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {(Array.isArray(groupGuidance.poseIdeas) ? groupGuidance.poseIdeas : []).map(
                            (idea, idx) => (
                              <div
                                key={idx}
                                className="p-2.5 rounded-lg bg-[#121216] border border-zinc-800/80 text-xs text-zinc-200 flex items-start gap-2"
                              >
                                <span className="font-mono-tabular text-amber-400 font-semibold shrink-0">
                                  0{idx + 1}
                                </span>
                                <span>{idea}</span>
                              </div>
                            ),
                          )}
                        </div>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            )}
          </div>

          {searchMeta && (
            <div className="bg-[#121216] border border-zinc-800 rounded-xl px-4 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Search Engine: <strong className="text-zinc-200">{providerDisplayName}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Query: <span className="text-zinc-300">{searchMeta.queryUsed}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{visibleResults.length} shown</span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('import')}
                    className="text-xs text-zinc-300 hover:text-amber-300 transition-colors whitespace-nowrap"
                  >
                    + Paste Google Image URL / Photos
                  </button>
                  {!searchMeta.googleCseConfigured && (
                    <button
                      type="button"
                      onClick={() => setShowSetupInfo((v) => !v)}
                      className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap"
                    >
                      <span>Enable In-App Google Search</span>
                      {showSetupInfo ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {searchMeta.fallbackNotice && (
                <p className="text-xs text-amber-300/90 pt-1 border-t border-zinc-800/70">
                  {searchMeta.fallbackNotice}
                </p>
              )}

              {!searchMeta.googleCseConfigured && (
                <div className="pt-2 border-t border-zinc-800/80 text-xs text-zinc-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    In-app <strong className="text-zinc-100">Google Programmable Search Engine</strong>{' '}
                    activates automatically when{' '}
                    <code className="font-mono-tabular text-amber-300">GOOGLE_CSE_API_KEY</code> and{' '}
                    <code className="font-mono-tabular text-amber-300">GOOGLE_CSE_CX</code> are set
                    in <strong className="text-zinc-100">Settings &gt; Secrets</strong>. Until then,{' '}
                    <strong className="text-zinc-100">Google Images</strong> &amp;{' '}
                    <strong className="text-zinc-100">Google Lens</strong> open directly while
                    Openverse populates this grid.
                  </span>
                </div>
              )}

              {showSetupInfo && !searchMeta.googleCseConfigured && (
                <div className="pt-2 text-xs text-zinc-400 space-y-1 leading-relaxed">
                  <p>
                    1. Create a Programmable Search Engine at Google with <em>Image search</em>{' '}
                    enabled and copy its Search Engine ID (<code className="text-amber-300">GOOGLE_CSE_CX</code>).{' '}
                    2. Enable the Custom Search JSON API in Google Cloud and copy the API key (
                    <code className="text-amber-300">GOOGLE_CSE_API_KEY</code>) into{' '}
                    <strong className="text-zinc-200">Settings &gt; Secrets</strong>.
                  </p>
                </div>
              )}
            </div>
          )}

          {searchError && !loadingSearch && (
            <div className="bg-red-950/40 border border-red-900/70 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-2.5 text-sm text-red-200">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <span>{searchError}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  void executeSearch({
                    q: activeQuery,
                    category: selectedCategory,
                    style: selectedStyle,
                    groupSize,
                    pageNum: 1,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-900/70 hover:bg-red-900 text-xs font-semibold text-red-100 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Search</span>
              </button>
            </div>
          )}

          {loadingSearch && (
            <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4">
              {[280, 340, 240, 320, 300, 260, 360, 290].map((h, i) => (
                <div
                  key={i}
                  style={{ height: `${h}px` }}
                  className="break-inside-avoid mb-4 rounded-xl bg-[#121216] border border-zinc-800 animate-pulse"
                />
              ))}
            </div>
          )}

          {!loadingSearch && !searchError && visibleResults.length === 0 && (
            <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-12 text-center space-y-3">
              <ImageIcon className="w-9 h-9 text-zinc-600 mx-auto" />
              <p className="text-base font-medium text-zinc-200">
                No matching pose references found
              </p>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                Try a broader keyword like &ldquo;Group Photos&rdquo; or reset your style filter to
                explore more pose ideas.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedStyle('All Styles');
                  setGroupSize('any');
                  handleTriggerSearch(selectedCategory, selectedCategory, 'All Styles', 'any');
                }}
                className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
              >
                Reset Filters
              </button>
            </div>
          )}

          {!loadingSearch && visibleResults.length > 0 && (
            <>
              <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4">
                {visibleResults.map((pose) => {
                  const isSaved = savedPoses.some((s) => s.imageUrl === pose.imageUrl);
                  const safeHref = getSafeExternalUrl(pose.sourcePageUrl);
                  return (
                    <article
                      key={pose.id}
                      onClick={() => setInspectedPose(pose)}
                      className="break-inside-avoid mb-4 group bg-[#121216] border border-zinc-800 hover:border-amber-500/60 rounded-xl overflow-hidden cursor-pointer transition-colors"
                    >
                      <div className="relative overflow-hidden bg-zinc-950">
                        <img
                          src={pose.thumbnailUrl}
                          alt={pose.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenIds((prev) => {
                              const next = new Set(prev);
                              next.add(pose.id);
                              return next;
                            })
                          }
                          className="w-full h-auto object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />

                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none" />

                        <button
                          type="button"
                          aria-label={isSaved ? `Remove ${pose.title} from favourites` : `Save ${pose.title}`}
                          onClick={(e) => void handleToggleQuickSave(e, pose)}
                          className={`absolute top-2.5 right-2.5 p-2 rounded-lg backdrop-blur border text-xs transition-colors ${
                            isSaved
                              ? 'bg-amber-500 text-zinc-950 border-amber-400'
                              : 'bg-black/70 text-zinc-100 border-zinc-700/80 hover:border-amber-400'
                          }`}
                        >
                          {isSaved ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Bookmark className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
                          <span className="text-xs font-medium text-zinc-100 truncate">
                            {pose.title}
                          </span>
                          <span className="text-[11px] text-amber-300 whitespace-nowrap shrink-0 flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            <span>Explain</span>
                          </span>
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-zinc-400">
                        <span className="truncate">
                          {pose.creator || pose.sourceName} · {pose.license}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerVisualLens({
                                imageUrl: pose.imageUrl,
                                preview: pose.thumbnailUrl,
                              });
                            }}
                            title="Find visually similar poses with Search Lens"
                            aria-label={`Search Lens match for ${pose.title}`}
                            className="text-zinc-400 hover:text-amber-300 transition-colors"
                          >
                            <ScanSearch className="w-3.5 h-3.5" />
                          </button>
                          {getSafeExternalUrl(pose.imageUrl) && (
                            <a
                              href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(pose.imageUrl)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="Open this photo in Google Lens"
                              aria-label={`Open ${pose.title} in Google Lens`}
                              className="text-zinc-400 hover:text-amber-300 transition-colors"
                            >
                              <Globe className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {safeHref && (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Open original source for ${pose.title}`}
                              className="text-zinc-400 hover:text-amber-300 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => {
                    const nextPage = page + 1;
                    setPage(nextPage);
                    void executeSearch({
                      q: activeQuery,
                      category: selectedCategory,
                      style: selectedStyle,
                      groupSize,
                      pageNum: nextPage,
                      append: true,
                    });
                  }}
                  className="px-5 py-2.5 rounded-lg border border-zinc-700 hover:border-amber-500/60 text-xs font-semibold text-zinc-200 hover:text-amber-300 transition-colors disabled:opacity-50"
                >
                  {loadingMore ? 'Loading More Poses…' : 'Load More Pose References'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: ADD FROM GOOGLE DRIVE & PHOTOS OR LOCAL UPLOAD */}
      {activeTab === 'import' && (
        <div className="space-y-6">
          <GooglePhotosImporter
            onImportForPoseBreakdown={(payload) => {
              setActiveExternalRefUrl(null);
              setSavedImportedUrl(false);
              setUploadedRef(payload);
              setUploadExplanation(null);
              if (!isDemoSession && aiAvailable && firebaseUser && !privateAccount?.aiConsentGranted) {
                setShowUploadConsent(true);
              } else {
                void runUploadedRefExplanation(payload, null);
              }
            }}
            onImportToCoach={(payload, nextGoal, nextNotes) =>
              onTryPoseInCoach({ goal: nextGoal, notes: nextNotes, uploadedFrame: payload })
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-[#121216] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
              {/* Paste Google Image Search URL */}
              <form onSubmit={handleAnalyzePastedUrl} className="space-y-2.5 pb-4 border-b border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="paste-google-img-url" className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-amber-400" />
                    <span>Paste Image URL from Google Search</span>
                  </label>
                  <a
                    href={liveGoogleImagesHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-amber-400 hover:text-amber-300 inline-flex items-center gap-1"
                  >
                    <span>Open Google Images</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="flex gap-2">
                  <input
                    id="paste-google-img-url"
                    type="url"
                    value={pastedImageUrl}
                    onChange={(e) => setPastedImageUrl(e.target.value)}
                    placeholder="https://... (Right-click -> Copy image address)"
                    className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={analyzingUpload || !pastedImageUrl.trim()}
                    className="px-3.5 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    Inspect URL
                  </button>
                </div>
              </form>

              <div className="space-y-1">
                <h2 className="text-base font-semibold text-zinc-100">
                  Or Upload a Local Reference Photo
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  EXIF and GPS location metadata are stripped in your browser before Gemini inspects
                  pose geometry, framing, and lighting.
                </p>
              </div>

              <label className="block border border-dashed border-zinc-700 hover:border-amber-500/60 rounded-xl p-6 text-center cursor-pointer transition-colors bg-zinc-950">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUploadFile(e)}
                  className="sr-only"
                />
                <Upload className="w-7 h-7 text-amber-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-zinc-200">Select reference photograph</p>
                <p className="text-xs text-zinc-500 mt-1">JPEG, PNG, or WebP · Not stored on server</p>
              </label>

              {(uploadedRef || activeExternalRefUrl) && (
                <div className="rounded-xl overflow-hidden border border-zinc-800 bg-black max-h-72 flex items-center justify-center">
                  <img
                    src={uploadedRef?.previewUrl || activeExternalRefUrl || ''}
                    alt="Selected pose reference preview"
                    referrerPolicy="no-referrer"
                    className="max-h-72 w-auto object-contain"
                  />
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="upload-pose-category" className="block text-xs text-zinc-400">
                  Reference Category
                </label>
                <select
                  id="upload-pose-category"
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                >
                  {POSE_GALLERY_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {uploadError && (
                <div className="p-3 rounded-lg bg-red-950/50 border border-red-900/70 text-xs text-red-200">
                  {uploadError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={(!uploadedRef && !activeExternalRefUrl) || analyzingUpload}
                  onClick={handleAnalyzeUploadClick}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-zinc-950 text-xs sm:text-sm font-semibold hover:bg-amber-400 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{analyzingUpload ? 'Analyzing…' : 'Explain Pose & Framing'}</span>
                </button>

                <button
                  type="button"
                  disabled={(!uploadedRef && !activeExternalRefUrl) || lensLoading}
                  onClick={() =>
                    triggerVisualLens({
                      payload: uploadedRef,
                      imageUrl: activeExternalRefUrl || undefined,
                      preview: uploadedRef?.previewUrl || activeExternalRefUrl || undefined,
                    })
                  }
                  className="w-full py-2.5 px-4 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-amber-500/60 text-zinc-100 hover:text-amber-300 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <ScanSearch className="w-4 h-4 text-amber-400" />
                  <span>Search Lens Matches</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#121216] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
              {!uploadExplanation && !analyzingUpload && (
                <div className="py-12 text-center space-y-2.5">
                  <Sparkles className="w-8 h-8 text-zinc-600 mx-auto" />
                  <p className="text-sm font-medium text-zinc-200">
                    Pick a Google Photo above or upload one to inspect the pose
                  </p>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto">
                    Gemini will explain subject positioning, camera height, framing, lighting, and
                    step-by-step directions so you can recreate it accurately.
                  </p>
                </div>
              )}

              {analyzingUpload && (
                <div className="space-y-3 py-6">
                  <div className="flex items-center gap-2 text-xs text-amber-300">
                    <div className="w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
                    <span>Mapping posture, camera angle, lighting, and background depth…</span>
                  </div>
                  <div className="h-24 rounded-xl bg-zinc-900/70 animate-pulse" />
                  <div className="h-28 rounded-xl bg-zinc-900/70 animate-pulse" />
                </div>
              )}

              {uploadExplanation && !analyzingUpload && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3.5">
                    <div>
                      <h3 className="text-lg font-semibold text-zinc-100">
                        {uploadExplanation.poseTitle}
                      </h3>
                      <p className="text-xs text-zinc-400">
                        {uploadExplanation.mode === 'gemini'
                          ? 'Analyzed by Gemini'
                          : 'Demo Mode Guidance'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeExternalRefUrl && (
                        <button
                          type="button"
                          disabled={savedImportedUrl}
                          onClick={() => {
                            void savePoseReference({
                              title: uploadExplanation.poseTitle || 'Google Search Pose Reference',
                              imageUrl: activeExternalRefUrl,
                              thumbnailUrl: activeExternalRefUrl,
                              sourcePageUrl: activeExternalRefUrl,
                              sourceName: 'Google Search Reference',
                              creator: '',
                              category: uploadCategory,
                              style: selectedStyle === 'All Styles' ? 'Photography' : selectedStyle,
                              collectionId: 'favorites',
                              groupSize: groupSize === 'any' ? '' : groupSize,
                              aiSummary: uploadExplanation.positioning.slice(0, 580),
                            }).then(() => setSavedImportedUrl(true));
                          }}
                          className="px-3.5 py-2 rounded-lg border border-zinc-700 hover:border-amber-500/60 text-xs font-medium text-zinc-100 transition-colors flex items-center gap-1.5 disabled:opacity-60"
                        >
                          {savedImportedUrl ? (
                            <Check className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Bookmark className="w-3.5 h-3.5 text-amber-400" />
                          )}
                          <span>{savedImportedUrl ? 'Saved to Board' : 'Save to Board'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const matched = POSE_GALLERY_CATEGORIES.find((c) => c.id === uploadCategory);
                          onTryPoseInCoach({
                            goal: matched?.goalId || 'portrait',
                            notes: `Recreating pose: ${uploadExplanation.poseTitle} | ${uploadExplanation.cameraAngle}`.slice(
                              0,
                              300,
                            ),
                            uploadedFrame: uploadedRef,
                          });
                        }}
                        className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Try This Pose in AI Coach</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 space-y-1.5">
                    <p className="text-xs font-medium text-amber-400">How People Are Positioned</p>
                    <p className="text-sm text-zinc-200 leading-relaxed">
                      {uploadExplanation.positioning}
                    </p>
                  </div>

                  <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-medium text-amber-400">How to Recreate</p>
                    <ol className="space-y-1.5">
                      {(Array.isArray(uploadExplanation.howToRecreate)
                        ? uploadExplanation.howToRecreate
                        : []
                      ).map((step, i) => (
                        <li key={i} className="text-sm text-zinc-200 flex items-start gap-2">
                          <span className="font-mono-tabular text-xs text-amber-400 mt-0.5 shrink-0">
                            {i + 1}.
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                        <Camera className="w-3.5 h-3.5 text-amber-400" />
                        <span>Camera Angle</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {uploadExplanation.cameraAngle}
                      </p>
                    </div>

                    <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                        <Layers className="w-3.5 h-3.5 text-amber-400" />
                        <span>Framing &amp; Crop</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {uploadExplanation.recommendedFraming}
                      </p>
                    </div>

                    <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                        <Sun className="w-3.5 h-3.5 text-amber-400" />
                        <span>Lighting Suggestions</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {uploadExplanation.lightingSuggestions}
                      </p>
                    </div>

                    <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Background &amp; Composition</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {uploadExplanation.backgroundSuggestions}{' '}
                        {uploadExplanation.compositionTips}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FRAMING SILHOUETTE GUIDES */}
      {activeTab === 'silhouettes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {FRAMING_SILHOUETTE_CARDS.map((card) => (
            <div
              key={card.id}
              className="bg-[#121216] border border-zinc-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="aspect-[4/3] rounded-lg bg-zinc-950 border border-zinc-800/80 flex items-center justify-center p-4">
                  <svg viewBox="0 0 160 120" className="w-full h-full text-amber-400/80" aria-hidden="true">
                    <line x1="53" y1="0" x2="53" y2="120" stroke="currentColor" strokeOpacity="0.18" strokeDasharray="3 3" />
                    <line x1="106" y1="0" x2="106" y2="120" stroke="currentColor" strokeOpacity="0.18" strokeDasharray="3 3" />
                    <line x1="0" y1="40" x2="160" y2="40" stroke="currentColor" strokeOpacity="0.18" strokeDasharray="3 3" />
                    <line x1="0" y1="80" x2="160" y2="80" stroke="currentColor" strokeOpacity="0.18" strokeDasharray="3 3" />
                    {card.svgKind === 'portrait' && (
                      <g fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="58" cy="40" r="14" />
                        <path d="M32 112 C34 74 82 74 84 112" />
                      </g>
                    )}
                    {card.svgKind === 'group' && (
                      <g fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="52" cy="44" r="10" />
                        <circle cx="80" cy="36" r="10" />
                        <circle cx="108" cy="46" r="10" />
                        <path d="M36 112 C38 82 66 82 68 112 M64 112 C66 74 94 74 96 112 M92 112 C94 84 122 84 124 112" />
                      </g>
                    )}
                    {card.svgKind === 'street' && (
                      <g fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M10 115 L75 48 M150 115 L85 48" strokeOpacity="0.4" />
                        <circle cx="106" cy="52" r="8" />
                        <path d="M98 64 L106 86 L98 108 M106 86 L114 108" />
                      </g>
                    )}
                    {card.svgKind === 'product' && (
                      <g fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="52" y="42" width="56" height="40" rx="6" />
                        <circle cx="80" cy="62" r="12" />
                        <line x1="18" y1="92" x2="142" y2="92" strokeOpacity="0.4" />
                      </g>
                    )}
                  </svg>
                </div>
                <h2 className="text-base font-semibold text-zinc-100">{card.category}</h2>
                <p className="text-xs text-zinc-400 leading-relaxed">{card.tip}</p>
              </div>

              <button
                type="button"
                onClick={() =>
                  onTryPoseInCoach({
                    goal: card.goal,
                    notes: `Framing guide: ${card.category} | ${card.tip}`.slice(0, 260),
                  })
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-zinc-700 hover:border-amber-500/60 text-xs font-medium text-zinc-200 hover:text-amber-300 transition-colors"
              >
                <span>Practice in AI Coach</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: SAVED & PERSONAL COLLECTIONS */}
      {activeTab === 'saved' && (
        <div className="space-y-6">
          <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-amber-400" />
                <h2 className="text-base font-semibold text-zinc-100">
                  Personal Pose Collections
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowNewColForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Create Collection</span>
              </button>
            </div>

            {showNewColForm && (
              <form
                onSubmit={(e) => void handleCreateCollection(e)}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-zinc-800"
              >
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="Collection name (e.g., Sunset Group Trip)"
                  className="sm:col-span-5 px-3.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  maxLength={240}
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                  placeholder="Optional shoot notes..."
                  className="sm:col-span-5 px-3.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 px-4 py-2 rounded-lg bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white transition-colors"
                >
                  Save Board
                </button>
              </form>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveCollectionFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  activeCollectionFilter === 'all'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                }`}
              >
                All Saved ({savedPoses.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveCollectionFilter('favorites')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  activeCollectionFilter === 'favorites'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                }`}
              >
                Favourites ({savedPoses.filter((p) => p.collectionId === 'favorites').length})
              </button>
              {(poseCollections || []).map((col) => {
                const count = savedPoses.filter((p) => p.collectionId === col.id).length;
                const active = activeCollectionFilter === col.id;
                return (
                  <div key={col.id} className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveCollectionFilter(col.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      {col.name} ({count})
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete collection ${col.name}`}
                      onClick={() => {
                        if (activeCollectionFilter === col.id) {
                          setActiveCollectionFilter('all');
                        }
                        void removePoseCollection(col.id);
                      }}
                      className="p-1.5 text-zinc-500 hover:text-red-400 rounded-md hover:bg-zinc-900"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {filteredSavedPoses.length === 0 ? (
            <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-12 text-center space-y-3">
              <Bookmark className="w-8 h-8 text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-zinc-200">No saved poses in this board yet</p>
              <p className="text-xs text-zinc-400">
                Explore pose references and click the bookmark icon or open a pose to save it here.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('explore')}
                className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
              >
                Explore Pose Gallery
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredSavedPoses.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#121216] border border-zinc-800 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <button
                    type="button"
                    onClick={() => setInspectedPose(savedToSearchResult(item))}
                    className="text-left group"
                  >
                    <div className="aspect-[4/3] bg-zinc-950 overflow-hidden">
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    </div>
                    <div className="p-4 space-y-1">
                      <p className="text-sm font-medium text-zinc-100 truncate group-hover:text-amber-300">
                        {item.title}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        {item.category} · {item.sourceName}
                      </p>
                      {item.aiSummary && (
                        <p className="text-xs text-zinc-400 line-clamp-2 pt-1">
                          {item.aiSummary}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="px-4 pb-3.5 pt-2 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleTryPose(savedToSearchResult(item), null)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Try This Pose</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeSavedPose(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="p-1.5 text-zinc-500 hover:text-red-400 rounded-md hover:bg-zinc-900"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <PoseDetailModal
        pose={inspectedPose}
        groupSize={groupSize}
        onClose={() => setInspectedPose(null)}
        onSearchSimilar={(similarQ) => {
          setSelectedStyle('All Styles');
          handleTriggerSearch(similarQ, selectedCategory, 'All Styles', groupSize);
        }}
        onTryPose={handleTryPose}
      />

      <ConsentModal
        isOpen={showUploadConsent}
        onConfirm={() => void handleUploadConsentConfirmed()}
        onCancel={() => setShowUploadConsent(false)}
      />

      <ConsentModal
        isOpen={showLensConsent}
        onConfirm={() => void handleLensConsentConfirmed()}
        onCancel={() => {
          setShowLensConsent(false);
          setPendingLensArgs(null);
        }}
      />
    </div>
  );
}
