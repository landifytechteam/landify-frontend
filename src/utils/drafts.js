// ---------------------------------------------------------------------------
// Unsent form drafts, kept in this browser so typing isn't lost when a session
// expires, the page reloads, or a submit fails. Rules:
//   - one entry per form and per signed-in person (guests share "guest");
//   - a draft is removed after the form is submitted successfully;
//   - all of a person's drafts are removed when they log out on purpose
//     (a session that merely expires keeps them, so work survives a re-login);
//   - drafts older than 7 days are ignored;
//   - passwords, OTP codes and files are never saved (forms leave them out).
// ---------------------------------------------------------------------------

const PREFIX = "landify:draft:";
const MAX_AGE_MS = 7 * 86400000;

export const draftOwner = (user) => String(user?.id ?? user?._id ?? user?.email ?? "guest");
export const draftStorageKey = (owner, key) => `${PREFIX}${owner}:${key}`;

export function readDraft(storageKey) {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey));
    if (!raw || Date.now() - raw.at > MAX_AGE_MS) return undefined;
    return raw.value;
  } catch {
    return undefined;
  }
}

export function writeDraft(storageKey, value) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // storage full or blocked (private mode): the form still works, just without a draft
  }
}

export function removeDraft(storageKey) {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // nothing to remove
  }
}

/** Remove every draft belonging to `owner` (used on a deliberate logout). */
export function clearDrafts(owner) {
  try {
    const start = `${PREFIX}${owner}:`;
    Object.keys(localStorage).filter((k) => k.startsWith(start)).forEach((k) => localStorage.removeItem(k));
  } catch {
    // storage blocked
  }
}
