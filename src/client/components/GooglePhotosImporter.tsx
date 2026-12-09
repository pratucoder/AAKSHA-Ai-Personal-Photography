import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  FolderOpen,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import type { GoogleDrivePhotoItem } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import type { ProcessedImagePayload } from '../lib/imageUtils';
import {
  fetchGoogleDrivePreviewUrl,
  GoogleDriveAuthError,
  importGoogleDrivePhotoForStudio,
  listGoogleDrivePhotos,
} from '../services/googleDriveService';

interface GooglePhotosImporterProps {
  onImportForPoseBreakdown: (payload: ProcessedImagePayload, sourceLabel: string) => void;
  onImportToCoach: (payload: ProcessedImagePayload, goal: string, notes: string) => void;
}

export function GooglePhotosImporter({
  onImportForPoseBreakdown,
  onImportToCoach,
}: GooglePhotosImporterProps) {
  const {
    googleDriveConnected,
    googleDriveToken,
    connectGoogleDrive,
    disconnectGoogleDrive,
  } = useAuth();

  const [sourceSpace, setSourceSpace] = useState<'all' | 'photos' | 'drive'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [photos, setPhotos] = useState<GoogleDrivePhotoItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      objectUrlsRef.current = [];
    };
  }, []);

  const loadPhotos = useCallback(
    async (opts: { token: string; query?: string; space: 'all' | 'photos' | 'drive'; pageToken?: string; append?: boolean }) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await listGoogleDrivePhotos({
          accessToken: opts.token,
          query: opts.query,
          sourceSpace: opts.space,
          pageToken: opts.pageToken,
        });

        setNextPageToken(res.nextPageToken);
        setPhotos((prev) => (opts.append ? [...prev, ...res.files] : res.files));

        // Load authenticated preview blobs for each new Drive image
        for (const file of res.files) {
          void fetchGoogleDrivePreviewUrl(opts.token, file)
            .then((blobUrl) => {
              if (!blobUrl) return;
              objectUrlsRef.current.push(blobUrl);
              setPreviewUrls((prev) => ({ ...prev, [file.id]: blobUrl }));
            })
            .catch(() => {});
        }
      } catch (err) {
        if (err instanceof GoogleDriveAuthError) {
          disconnectGoogleDrive();
        }
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load Google photos.');
      } finally {
        setLoading(false);
      }
    },
    [disconnectGoogleDrive],
  );

  useEffect(() => {
    if (!googleDriveToken) return;
    void loadPhotos({ token: googleDriveToken, query: searchTerm, space: sourceSpace });
  }, [googleDriveToken, sourceSpace, loadPhotos]);

  const handleConnect = async () => {
    setErrorMsg(null);
    try {
      const token = await connectGoogleDrive();
      if (token) {
        await loadPhotos({ token, query: searchTerm, space: sourceSpace });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not connect Google Drive & Photos.',
      );
    }
  };

  const handleImportAction = async (
    photo: GoogleDrivePhotoItem,
    action: 'explain' | 'coach',
  ) => {
    if (!googleDriveToken) return;
    setImportingId(photo.id);
    setErrorMsg(null);
    try {
      const payload = await importGoogleDrivePhotoForStudio(googleDriveToken, photo);
      if (action === 'explain') {
        onImportForPoseBreakdown(payload, photo.name);
      } else {
        onImportToCoach(
          payload,
          'portrait',
          `Imported from Google Drive/Photos: ${photo.name}`.slice(0, 260),
        );
      }
    } catch (err) {
      if (err instanceof GoogleDriveAuthError) {
        disconnectGoogleDrive();
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import photo from Google.');
    } finally {
      setImportingId(null);
    }
  };

  if (!googleDriveConnected || !googleDriveToken) {
    return (
      <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
              <FolderOpen className="w-4 h-4" />
              <span>Google Drive &amp; Google Photos</span>
            </div>
            <h2 className="text-lg font-semibold text-zinc-100">
              Import Reference Photos from Google
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              Connect your Google Drive and Google Photos library (with your permission) to pick
              existing shoot references, break down their poses with Gemini, or coach retakes in AI
              Coach.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleConnect()}
            className="h-11 px-4 rounded-lg bg-white text-[#1f1f1f] hover:bg-zinc-100 transition-colors flex items-center justify-center gap-3 text-sm font-medium border border-zinc-300 whitespace-nowrap shrink-0"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 48 48"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>Connect Google Drive &amp; Photos</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-950/50 border border-red-900/70 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-100">
            Your Google Drive &amp; Photos Library
          </h2>
          <p className="text-xs text-zinc-400">
            Select any photograph to analyze its pose with Gemini or load it into AI Coach (EXIF
            stripped automatically).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void loadPhotos({ token: googleDriveToken, query: searchTerm, space: sourceSpace })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:border-amber-500/50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={disconnectGoogleDrive}
            className="px-3 py-1.5 rounded-lg border border-zinc-800 text-xs text-zinc-400 hover:text-zinc-200"
          >
            Disconnect
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadPhotos({ token: googleDriveToken, query: searchTerm, space: sourceSpace });
          }}
          className="flex-1 flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Drive photo filename..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400"
          >
            Filter
          </button>
        </form>

        <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-lg self-start">
          {(['all', 'photos', 'drive'] as const).map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setSourceSpace(sp)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                sourceSpace === sp
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {sp === 'all' ? 'All' : sp === 'photos' ? 'Google Photos' : 'Drive'}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-950/50 border border-red-900/70 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {loading && photos.length === 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="aspect-[4/3] rounded-xl bg-zinc-900 animate-pulse" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <div className="py-10 text-center space-y-2 border border-zinc-800 rounded-xl bg-zinc-950">
          <ImageIcon className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-200">No image files matched</p>
          <p className="text-xs text-zinc-400">
            Try switching between All, Google Photos, or Drive, or clear your filename filter.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {photos.map((photo) => {
              const thumbSrc = previewUrls[photo.id];
              const isImporting = importingId === photo.id;
              return (
                <div
                  key={photo.id}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div className="aspect-[4/3] bg-black flex items-center justify-center overflow-hidden">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={photo.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-7 h-7 text-zinc-700" />
                    )}
                  </div>

                  <div className="p-3 space-y-2.5">
                    <p className="text-xs font-medium text-zinc-200 truncate">{photo.name}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isImporting}
                        onClick={() => void handleImportAction(photo, 'explain')}
                        className="py-1.5 px-2 rounded-md bg-amber-500 text-zinc-950 text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-50 flex items-center justify-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{isImporting ? 'Importing…' : 'Explain Pose'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isImporting}
                        onClick={() => void handleImportAction(photo, 'coach')}
                        className="py-1.5 px-2 rounded-md border border-zinc-700 text-zinc-200 hover:border-amber-500/60 text-[11px] font-medium disabled:opacity-50 flex items-center justify-center gap-1"
                      >
                        <Camera className="w-3 h-3" />
                        <span>AI Coach</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {nextPageToken && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  void loadPhotos({
                    token: googleDriveToken,
                    query: searchTerm,
                    space: sourceSpace,
                    pageToken: nextPageToken,
                    append: true,
                  })
                }
                className="px-4 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:border-amber-500/60"
              >
                {loading ? 'Loading…' : 'Load More Google Photos'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
