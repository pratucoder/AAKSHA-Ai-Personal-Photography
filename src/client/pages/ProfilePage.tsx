import React, { useState } from 'react';
import { Download, FolderOpen, ShieldCheck, Trash2, User } from 'lucide-react';
import type { AppRoute } from '../../shared/types';
import { useAuth } from '../context/AuthContext';

export function ProfilePage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const {
    profile,
    privateAccount,
    sessions,
    savedPoses,
    poseCollections,
    isDemoSession,
    googleDriveConnected,
    connectGoogleDrive,
    disconnectGoogleDrive,
    saveProfileSettings,
    deleteAllData,
    deleteAccount,
  } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [saveHistoryOptIn, setSaveHistoryOptIn] = useState(profile?.saveHistoryOptIn ?? true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'data' | 'account' | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    await saveProfileSettings({
      displayName: displayName || 'Photographer',
      preferredStyles: profile?.preferredStyles || ['Editorial'],
      photographyInterests: profile?.photographyInterests || ['portrait', 'group'],
      saveHistoryOptIn,
    });
    setSaving(false);
    setStatusMsg('Profile settings saved.');
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      sessionsCount: sessions.length,
      sessions,
      savedPosesCount: savedPoses.length,
      savedPoses,
      poseCollections,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aaksha-studio-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-amber-400 text-xs font-medium">
          <User className="w-4 h-4" />
          <span>Studio Account &amp; Privacy</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-100">My Profile</h1>
      </div>

      {/* Google Drive & Photos Connection */}
      <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-lg">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
            <FolderOpen className="w-4 h-4" />
            <span>Google Drive &amp; Google Photos Access</span>
          </div>
          <p className="text-sm font-medium text-zinc-100">
            {googleDriveConnected
              ? 'Connected for current studio session'
              : 'Not currently connected'}
          </p>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Allows Pose Studio &amp; AI Coach to browse and import your photos read-only with your
            permission. Access stays in browser memory and clears on sign out.
          </p>
        </div>

        {googleDriveConnected ? (
          <button
            type="button"
            onClick={disconnectGoogleDrive}
            className="px-4 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:border-amber-500/60"
          >
            Disconnect Google Photos
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void connectGoogleDrive().catch(() => {})}
            className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400"
          >
            Connect Google Drive &amp; Photos
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-[#121216] border border-zinc-800 rounded-2xl p-6 space-y-4"
      >
        <div className="space-y-1.5">
          <label className="block text-xs text-zinc-400">Display Name</label>
          <input
            type="text"
            value={displayName}
            maxLength={100}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="flex items-center justify-between gap-4 py-2">
          <div>
            <p className="text-sm font-medium text-zinc-200">Save Session History</p>
            <p className="text-xs text-zinc-400">
              Store coaching scores and thumbnails in your private Firestore studio log.
            </p>
          </div>
          <input
            type="checkbox"
            checked={saveHistoryOptIn}
            onChange={(e) => setSaveHistoryOptIn(e.target.checked)}
            className="w-4 h-4 accent-amber-500"
          />
        </div>

        <div className="text-xs text-zinc-400 flex items-center gap-2 pt-1">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            AI Processing Consent:{' '}
            {privateAccount?.aiConsentGranted
              ? `Approved (${privateAccount.aiConsentTimestamp.slice(0, 10)})`
              : 'Pending first analysis'}
          </span>
        </div>

        {statusMsg && <p className="text-xs text-emerald-400">{statusMsg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save Preferences'}
        </button>
      </form>

      <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-zinc-100">Data Controls</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:border-amber-500/60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Studio Data (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmAction('data')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-900/70 text-xs font-medium text-red-300 hover:bg-red-950/40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Saved Data</span>
          </button>

          {!isDemoSession && (
            <button
              type="button"
              onClick={() => setConfirmAction('account')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-900/70 text-xs font-medium text-red-300 hover:bg-red-950/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </button>
          )}
        </div>

        {confirmAction && (
          <div className="p-4 rounded-xl bg-red-950/40 border border-red-900/70 space-y-3">
            <p className="text-xs text-red-200">
              {confirmAction === 'account'
                ? 'Permanently delete your AAKSHA account, coaching sessions, and saved pose collections?'
                : 'Delete all saved coaching sessions and pose boards? Your account remains active.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  if (action === 'account') {
                    await deleteAccount();
                  } else {
                    await deleteAllData();
                    setStatusMsg('All saved sessions and pose collections deleted.');
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-500"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 flex gap-4 text-xs text-zinc-500">
          <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-zinc-200">
            Privacy Policy
          </button>
          <button type="button" onClick={() => onNavigate('terms')} className="hover:text-zinc-200">
            Terms of Use
          </button>
        </div>
      </div>
    </div>
  );
}
