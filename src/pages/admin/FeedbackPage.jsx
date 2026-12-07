import { useState } from "react";
import { Star } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { useRefreshBadges } from "../../context/superadmin/useRefreshBadges";
import { ErrorState, LoadingState, PageHeader, Panel, StatusBadge } from "../../components/dashboard/ui";
import { Tabs } from "../../components/dashboard/controls";
import { StateBadge } from "../../components/ui/StateBadge";
import { Reveal } from "../../components/ui/Reveal";
import { FEEDBACK_CHANNELS, stateOf } from "../../data/statuses";
import { timeAgo } from "../../utils/format";

/** /admin/feedback: the four feedback channels, each with its fixed audience (Architecture p.15). */
export default function FeedbackPage() {
  const [channel, setChannel] = useState("");
  const { data, error, reload } = useRequest(adminApi.getFeedback, { channel });
  const refreshBadges = useRefreshBadges();
  const [readIds, setReadIds] = useState(() => new Set());

  const markRead = async (f) => {
    if (f.read || readIds.has(f.id)) return;
    setReadIds((s) => new Set(s).add(f.id));
    await adminApi.markFeedbackRead(f.id).catch(() => {});
    refreshBadges();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Feedback and suggestions" subtitle="What clients and partners tell you. Private feedback and partner reviews are for you only; public reviews appear on your listings." />
      <Tabs value={channel} onChange={setChannel} tabs={[{ value: "", label: "All" }, ...FEEDBACK_CHANNELS.map((c) => ({ value: c.value, label: c.label }))]} />
      {channel && <p className="text-sm text-body">Visible to: {stateOf(FEEDBACK_CHANNELS, channel).help}</p>}
      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <LoadingState />
      ) : data.length === 0 ? (
        <Panel><p className="py-6 text-center text-sm text-body">Nothing here yet.</p></Panel>
      ) : (
        <ul className="reveal-stagger space-y-3">
          {data.map((f) => {
            const unread = !f.read && !readIds.has(f.id);
            return (
              <Reveal as="li" key={f.id}>
                <button type="button" onClick={() => markRead(f)} className={`w-full rounded-xl border bg-white p-5 text-left transition-colors ${unread ? "border-gold-500/60" : "border-line"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StateBadge states={FEEDBACK_CHANNELS} value={f.channel} />
                    {unread && <StatusBadge tone="gold">New</StatusBadge>}
                    <span className="ml-auto text-xs text-body">{timeAgo(f.createdAt)}</span>
                  </div>
                  <p className="mt-3 text-[15px] text-ink">{f.body}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-body">
                    <span>{f.authorName} → {f.targetName}</span>
                    {f.rating && (
                      <span className="flex items-center gap-0.5" aria-label={`${f.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }, (_, i) => <Star key={i} className={`h-3.5 w-3.5 ${i < f.rating ? "fill-gold-500 text-gold-500" : "text-line"}`} aria-hidden />)}
                      </span>
                    )}
                  </p>
                </button>
              </Reveal>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-body">Who can remove an abusive or false public review is still being decided (open item 12).</p>
    </div>
  );
}
