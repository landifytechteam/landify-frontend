import { useCallback, useEffect, useRef, useState } from "react";
import useAuth from "./useAuth";
import { draftOwner, draftStorageKey, readDraft, removeDraft, writeDraft } from "../utils/drafts";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const without = (value, omit) =>
  omit.length && value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(([k]) => !omit.includes(k)))
    : value;

// Saved values are laid over the form's starting values, so a field added to a
// form later still gets its default, and a field that was removed is dropped.
function restore(base, saved) {
  if (saved === undefined) return base;
  if (base && typeof base === "object" && !Array.isArray(base) && saved && typeof saved === "object") {
    return Object.fromEntries(Object.keys(base).map((k) => [k, k in saved ? saved[k] : base[k]]));
  }
  return saved;
}

/**
 * useState that keeps an unsent copy in this browser (see utils/drafts.js).
 *
 *   const [form, setForm, draft] = useDraft("admin:property:new", EMPTY, { omit: ["password"] });
 *   ...on a successful submit: draft.clear();
 *   draft.restored → true when saved typing was put back; draft.discard() resets to `initial`.
 *   <DraftNotice draft={draft} /> shows that, with a "Start over" link.
 *
 * `key` names the form (add the record's id when editing one). A null key turns saving off.
 * `omit` lists fields that must never be stored (passwords, codes). Files can't be stored.
 */
export function useDraft(key, initial, { omit = [] } = {}) {
  const { user } = useAuth() ?? {};
  const storageKey = key ? draftStorageKey(draftOwner(user), key) : null;
  const omitKey = omit.join("|");

  // Everything is worked out once, when the form opens
  const [start] = useState(() => {
    const base = typeof initial === "function" ? initial() : initial;
    const value = restore(base, storageKey ? readDraft(storageKey) : undefined);
    const fields = omitKey ? omitKey.split("|") : [];
    return { base, value, restored: !same(without(value, fields), without(base, fields)) };
  });
  const [state, setState] = useState(start.value);
  const [restored, setRestored] = useState(start.restored);
  // What "nothing to keep" looks like: the starting values, or what was last submitted
  const unchanged = useRef(start.base);
  const latest = useRef(start.value);

  useEffect(() => {
    latest.current = state;
    if (!storageKey) return;
    const fields = omitKey ? omitKey.split("|") : [];
    if (same(without(state, fields), without(unchanged.current, fields))) removeDraft(storageKey);
    else writeDraft(storageKey, without(state, fields));
  }, [state, storageKey, omitKey]);

  /** Call after a successful submit: forgets the draft (the form may keep showing its values). */
  const clear = useCallback(() => {
    if (storageKey) removeDraft(storageKey);
    unchanged.current = latest.current;
    setRestored(false);
  }, [storageKey]);

  /** Throw the saved typing away and go back to the starting values. */
  const discard = useCallback(() => {
    if (storageKey) removeDraft(storageKey);
    unchanged.current = start.base;
    setState(start.base);
    setRestored(false);
  }, [storageKey, start]);

  return [state, setState, { clear, discard, restored }];
}
