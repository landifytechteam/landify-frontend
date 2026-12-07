import { useState } from "react";
import { ImagePlus, Star, Trash2 } from "lucide-react";
import { getErrorMessage } from "../../utils/apiError";

const MAX_MB = 5;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Photos and designs for a listing or a project: upload several, remove, and
 * pick the cover (the first one is what buyers see on cards).
 *   <ImageUploader value={urls} onChange={setUrls} upload={(file) => Promise<url>} />
 */
export function ImageUploader({ value = [], onChange, upload, max = 10, disabled, label = "Photos and designs", hint }) {
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");

  const onFiles = async (e) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    setError("");
    const room = max - value.length;
    const problems = [];
    const ok = files.filter((f) => {
      if (!TYPES.includes(f.type)) return problems.push(`${f.name} isn't a JPG, PNG or WebP image.`), false;
      if (f.size > MAX_MB * 1024 * 1024) return problems.push(`${f.name} is bigger than ${MAX_MB} MB.`), false;
      return true;
    });
    if (ok.length > room) problems.push(`You can add ${max} images at most, so only the first ${Math.max(room, 0)} were used.`);
    const chosen = ok.slice(0, Math.max(room, 0));
    let next = value;
    for (const file of chosen) {
      setBusy((n) => n + 1);
      try {
        const url = await upload(file);
        next = [...next, url];
        onChange(next);
      } catch (err) {
        problems.push(getErrorMessage(err) || `Couldn't upload ${file.name}.`);
      } finally {
        setBusy((n) => n - 1);
      }
    }
    setError([...new Set(problems)].join(" "));
  };

  const remove = (url) => onChange(value.filter((u) => u !== url));
  const makeCover = (url) => onChange([url, ...value.filter((u) => u !== url)]);

  return (
    <div>
      <span className="mb-1.5 block text-sm text-body">{label}</span>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {value.map((url, i) => (
          <figure key={url} className="group relative overflow-hidden rounded-lg border border-line bg-canvas">
            <img src={url} alt={i === 0 ? "Cover image" : `Image ${i + 1}`} className="aspect-4/3 w-full object-cover" />
            {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">Cover</span>}
            {!disabled && (
              <div className="absolute right-2 top-2 flex gap-1.5">
                {i > 0 && (
                  <button type="button" onClick={() => makeCover(url)} className="rounded-md bg-white/95 p-1.5 text-ink shadow-sm hover:text-brand-600" aria-label={`Use image ${i + 1} as the cover`} title="Use as cover">
                    <Star className="h-4 w-4" />
                  </button>
                )}
                <button type="button" onClick={() => remove(url)} className="rounded-md bg-white/95 p-1.5 text-red-700 shadow-sm hover:bg-red-50" aria-label={`Remove image ${i + 1}`} title="Remove">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </figure>
        ))}
        {!disabled && value.length < max && (
          <label className={`flex aspect-4/3 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-brand-600/50 bg-brand-50/40 p-3 text-center text-sm font-semibold text-brand-600 hover:bg-brand-50 ${busy ? "pointer-events-none opacity-60" : ""}`}>
            <ImagePlus className="h-6 w-6" aria-hidden />
            {busy ? `Uploading ${busy}…` : "Add images"}
            <input type="file" accept={TYPES.join(",")} multiple className="sr-only" onChange={onFiles} disabled={disabled} />
          </label>
        )}
      </div>
      <p className="mt-1.5 text-xs text-body">{hint ?? `JPG, PNG or WebP, up to ${MAX_MB} MB each, ${max} at most. The first image is the cover buyers see.`}</p>
      {error && <p role="alert" className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  );
}
