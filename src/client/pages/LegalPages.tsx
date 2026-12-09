import { ArrowLeft, ShieldCheck } from 'lucide-react';

export function PrivacyPolicyPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="max-w-3xl mx-auto py-8 px-4 space-y-6 text-zinc-300">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back</span>
      </button>

      <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 text-amber-400">
          <ShieldCheck className="w-5 h-5" />
          <h1 className="text-xl font-semibold text-zinc-100">AAKSHA Privacy &amp; Responsible AI</h1>
        </div>
        <p className="text-sm leading-relaxed">
          Before any image leaves your browser, AAKSHA re-renders frames via HTML Canvas to strip
          EXIF camera serials, timestamps, and GPS location metadata.
        </p>
        <p className="text-sm leading-relaxed">
          When you connect Google Drive and Google Photos, AAKSHA requests read-only photo access
          strictly with your explicit permission, keeps your session access token in memory only,
          and never modifies or deletes files in your Google account.
        </p>
        <p className="text-sm leading-relaxed">
          Coaching prompts evaluate only photographic technique (lighting, framing, camera angle,
          background clarity, and pose geometry) and never judge personal appearance. You can export
          or permanently delete your saved sessions and pose collections anytime from My Profile.
        </p>
      </div>
    </div>
  );
}

export function TermsPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="max-w-3xl mx-auto py-8 px-4 space-y-6 text-zinc-300">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back</span>
      </button>

      <div className="bg-[#121216] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4">
        <h1 className="text-xl font-semibold text-zinc-100">AAKSHA Terms of Use</h1>
        <p className="text-sm leading-relaxed">
          AAKSHA provides educational photography framing, lighting, camera angle, and pose
          inspiration guidance. External reference photographs displayed in Pose Studio remain the
          property of their respective creators and link back to their original source pages.
        </p>
      </div>
    </div>
  );
}
