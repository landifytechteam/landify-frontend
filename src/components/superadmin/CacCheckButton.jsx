import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink } from "lucide-react";
import { useToast } from "../dashboard/useToast";

const CAC_SEARCH_URL = "https://icrp.cac.gov.ng/public-search";
// Long enough to read "Copied", short enough that browsers still treat the
// new tab as part of the click (Chrome allows about 5 seconds).
const OPEN_DELAY_MS = 2000;

/** "RC-1234567" / "rc 1234567" / "BN-1234567" → "1234567": the CAC search finds companies by the number alone. */
const cacSearchNumber = (rc) => String(rc ?? "").replace(/^\s*(RC|BN|IT)[\s\-:#]*/i, "").replace(/[\s-]/g, "");

/**
 * Copies the company's registration number, shows that it was copied, then
 * opens the CAC public search in a new tab two seconds later, so the Super
 * Admin only has to paste. If the browser blocks the delayed tab, a link to
 * open it by hand appears instead.
 */
export function CacCheckButton({ rcNumber, compact = false }) {
  const toast = useToast();
  const number = cacSearchNumber(rcNumber);
  // null → idle · "copied" → waiting to open · "opened" · "blocked" (browser stopped the tab)
  const [phase, setPhase] = useState(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (phase !== "opened") return undefined;
    const t = setTimeout(() => setPhase(null), 4000);
    return () => clearTimeout(t);
  }, [phase]);

  if (!number) {
    return <span className="text-xs font-normal text-body">No registration number to check</span>;
  }

  const start = async (e) => {
    e.preventDefault();
    if (phase === "copied") return; // already on its way
    setPhase("copied");
    let ok = true;
    try {
      await navigator.clipboard.writeText(number);
    } catch {
      ok = false;
    }
    setCopied(ok);
    toast(ok ? `Copied ${number}. The CAC search opens in a new tab: paste it into the search box.` : `Couldn't copy automatically. Type ${number} into the CAC search box.`, ok ? "success" : "error");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const tab = window.open(CAC_SEARCH_URL, "_blank");
      if (tab) {
        tab.opener = null; // the CAC site can't reach back into Landify
        setPhase("opened");
      } else {
        setPhase("blocked");
      }
    }, OPEN_DELAY_MS);
  };

  const base = compact
    ? "inline-flex items-center gap-1 text-sm font-semibold text-brand-600 underline-offset-2 hover:underline"
    : "inline-flex h-11 items-center justify-center gap-2 rounded-md border border-brand-600 bg-white px-4 text-sm font-semibold text-brand-600 transition-colors hover:bg-brand-50";

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <a href={CAC_SEARCH_URL} target="_blank" rel="noopener noreferrer" onClick={start} title={`Copies ${number}, then opens the CAC public search`} className={base}>
        {phase === "copied" ? <Check className="h-4 w-4" aria-hidden /> : <ExternalLink className="h-4 w-4" aria-hidden />}
        {phase === "copied" ? (copied ? `Copied ${number} · opening CAC…` : "Opening CAC…") : "Check on CAC"}
      </a>
      <span role="status" className="text-xs font-normal text-body">
        {phase === "blocked" && (
          <>
            {copied ? `${number} is copied. ` : ""}Your browser blocked the new tab.{" "}
            <a href={CAC_SEARCH_URL} target="_blank" rel="noopener noreferrer" onClick={() => setPhase(null)} className="font-semibold text-brand-600 underline">
              Open the CAC search
            </a>
          </>
        )}
        {phase === "opened" && copied && `Paste ${number} into the CAC search box.`}
      </span>
    </span>
  );
}
