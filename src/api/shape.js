// ---------------------------------------------------------------------------
// Small helpers for reading backend responses. The backend wraps most answers
// as { success, data } or { success, count, data: [...] }, documents only some
// of the fields, and uses Mongo's `_id`. These keep every mapper short and
// forgiving, so a renamed field shows "–" instead of crashing a page.
// ---------------------------------------------------------------------------

/** Axios response → its `data` (unwrapping { success, data }). */
export const unwrap = (res) => res.data?.data ?? res.data;

/** Run a request and unwrap it. */
export const data = (request) => request.then(unwrap);

/** The array in a body: [..], { data: [..] }, { items: [..] }, or the first array under `keys`. */
export function listOf(body, ...keys) {
  if (Array.isArray(body)) return body;
  for (const k of [...keys, "items", "data", "results", "docs"]) if (Array.isArray(body?.[k])) return body[k];
  return [];
}

/** Mongo `_id`, `id`, or the value itself when it's already an id string. */
export const idOf = (x) => (x && typeof x === "object" ? x._id ?? x.id ?? null : x ?? null);

/** The readable name of a populated reference, or `fallback`. */
export const nameOf = (x, fallback = "") =>
  (x && typeof x === "object" ? x.fullName ?? x.name ?? x.title ?? x.email : null) ?? fallback;

/** "Pending approval" / "pending-approval" / "PENDING" → "PENDING_APPROVAL" style. */
export const upper = (v) => String(v ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");

/** First value that isn't null/undefined. */
export const first = (...values) => values.find((v) => v !== undefined && v !== null);

/** Number or null (so the page shows "–" rather than 0 for something unknown). */
export const num = (v) => (v === undefined || v === null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

/** "Lekki, Lagos" or { address, city, state } → { address, city, state, text }. */
export function placeOf(loc) {
  if (!loc) return { address: "", city: "", state: "", text: "" };
  if (typeof loc === "string") {
    const [city = "", state = ""] = loc.split(",").map((s) => s.trim());
    return { address: "", city, state, text: loc };
  }
  const text = [loc.city, loc.state].filter(Boolean).join(", ") || loc.address || "";
  return { address: loc.address ?? "", city: loc.city ?? "", state: loc.state ?? "", text };
}

/** Client-side paging, in the shape the list pages use: { items, total, page, pageSize }. */
export function paginate(items, { page = 1, pageSize = 10 } = {}) {
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize };
}

/** Case-insensitive "does any of these fields contain the search text". */
export const matches = (search, ...fields) => !search?.trim() || fields.some((f) => String(f ?? "").toLowerCase().includes(search.trim().toLowerCase()));

/** A rejected promise that reads like the backend's "route missing" answer, for features with no route yet. */
export function notOnServer(what) {
  const error = new Error(`${what} isn't on the server yet.`);
  error.response = { status: 501, data: { message: error.message } };
  return Promise.reject(error);
}
