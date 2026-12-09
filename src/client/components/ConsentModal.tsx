import { ShieldCheck, X } from 'lucide-react';

interface ConsentModalProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConsentModal({ isOpen, onConfirm, onCancel }: ConsentModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Image Analysis Consent"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-md bg-[#121216] border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 text-amber-400">
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <h2 className="text-base font-semibold text-zinc-100">
              AI Photography Inspection Permission
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close consent dialog"
            className="p-1 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="space-y-2 text-xs text-zinc-300 leading-relaxed list-disc pl-4">
          <li>
            EXIF, GPS coordinates, and camera serial metadata are stripped in your browser before
            sending frames.
          </li>
          <li>
            Gemini inspects only lighting, framing, camera angle, background, and pose geometry—never
            appearance or personal traits.
          </li>
          <li>
            Raw uploaded photos are processed in-memory and never written permanently to server
            storage.
          </li>
        </ul>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-300 hover:text-zinc-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
          >
            Approve &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}
