import { History } from "lucide-react";

/** "We kept what you typed" line, shown when useDraft put unsent typing back. */
export function DraftNotice({ draft, className = "" }) {
  if (!draft?.restored) return null;
  return (
    <div role="status" className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-gold-500/40 bg-[#fbf6e6] px-3.5 py-2.5 text-sm text-ink ${className}`}>
      <History className="h-4 w-4 shrink-0 text-[#8a6a10]" aria-hidden />
      <span className="flex-1">We kept what you typed last time. It hasn't been sent yet.</span>
      <button type="button" onClick={draft.discard} className="font-semibold text-brand-600 underline-offset-2 hover:underline">
        Start over
      </button>
    </div>
  );
}
