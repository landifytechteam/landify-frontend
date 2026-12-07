import { StatusBadge } from "../dashboard/ui";
import { stateOf } from "../../data/statuses";

/**
 * Status badge for any list in data/statuses.js, with its explanation as a
 * tooltip (Architecture p.17). The `help` text is also read by screen readers.
 *
 *   <StateBadge states={LISTING_STATES} value={p.lifecycleState} />
 */
export function StateBadge({ states, value }) {
  const s = stateOf(states, value);
  return (
    <span title={s.help} className="inline-flex cursor-help">
      <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
      {s.help && <span className="sr-only">: {s.help}</span>}
    </span>
  );
}
