import { useState } from "react";
import { Star } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, FormError, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Select } from "../../components/dashboard/controls";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { FEEDBACK_CHANNELS, stateOf } from "../../data/statuses";
import { timeAgo } from "../../utils/format";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

/** /clients/feedback: the four channels, each telling the sender exactly who will see it (p.15). */
export default function ClientFeedbackPage() {
  const toast = useToast();
  const portfolio = useRequest(clientApi.getPortfolio, {});
  const mine = useRequest(clientApi.getMyFeedback, {});
  const send = useAction(clientApi.submitFeedback);
  const [form, setForm, draft] = useDraft("client:feedback", { channel: "PRIVATE", target: "", rating: 0, body: "" });
  const { channel, target, rating, body } = form;
  const field = (k) => (v) => setForm((f) => ({ ...f, [k]: typeof v === "function" ? v(f[k]) : v }));
  const setChannel = field("channel");
  const setTarget = field("target");
  const setRating = field("rating");
  const setBody = field("body");
  const [touched, setTouched] = useState(false);

  const plans = portfolio.data?.plans ?? [];
  const needsRating = channel === "PUBLIC_REVIEW" || channel === "PARTNER";
  const needsListing = channel === "PUBLIC_REVIEW" || channel === "SUGGESTION";
  const partnerName = plans.find((p) => p.partnerName)?.partnerName;

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (body.trim().length < 5 || (needsRating && !rating) || (needsListing && !target)) return;
    const targetName = needsListing ? plans.find((p) => p.propertyId === target)?.propertyName : channel === "PARTNER" ? partnerName : "The company";
    if (await send.run({ channel, targetType: needsListing ? "property" : channel === "PARTNER" ? "partner" : "company", targetId: target || null, targetName, rating: needsRating ? rating : null, body: body.trim() })) {
      toast("Thank you. Your message was sent.");
      setForm((f) => ({ ...f, body: "", rating: 0 }));
      draft.clear();
      setTouched(false);
      mine.reload();
    }
  };

  const channels = FEEDBACK_CHANNELS.filter((c) => c.value !== "PARTNER" || partnerName);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Feedback" subtitle="Tell the company how it's going, review your estate, or point out something wrong on a listing." />
      <Panel>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Select label="What would you like to do?" value={channel} onChange={(v) => { setChannel(v); setTarget(""); setRating(0); }} options={channels.map((c) => ({ value: c.value, label: c.label }))} />
          <p className="-mt-2 text-xs text-body">Who sees this: <strong className="font-medium text-ink">{stateOf(FEEDBACK_CHANNELS, channel).help}</strong></p>
          {needsListing && (
            <div>
              <Select label="Which listing?" value={target} onChange={setTarget} options={plans.map((p) => ({ value: p.propertyId, label: p.propertyName }))} placeholder="Choose a listing" />
              {touched && !target && <p className="mt-1.5 text-xs text-red-600">Choose a listing.</p>}
            </div>
          )}
          {channel === "PARTNER" && <p className="text-sm text-ink">About your sales partner: <strong>{partnerName}</strong></p>}
          {needsRating && (
            <fieldset>
              <legend className="mb-1.5 text-sm text-body">Rating</legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} star${n === 1 ? "" : "s"}`} aria-pressed={rating === n} className="rounded p-1 hover:bg-canvas">
                    <Star className={`h-6 w-6 ${n <= rating ? "fill-gold-500 text-gold-500" : "text-line"}`} aria-hidden />
                  </button>
                ))}
              </div>
              {touched && !rating && <p className="mt-1.5 text-xs text-red-600">Choose a rating.</p>}
            </fieldset>
          )}
          <Field label="Your message" multiline value={body} onChange={(e) => setBody(e.target.value)} error={touched && body.trim().length < 5 ? "Write a little more." : undefined} />
          <DraftNotice draft={draft} />
          <FormError>{send.error}</FormError>
          <Button type="submit" variant="primary" loading={send.busy}>Send</Button>
        </form>
      </Panel>
      {mine.data?.length > 0 && (
        <Panel title="What you've sent">
          <ul className="divide-y divide-line">
            {mine.data.map((f) => (
              <li key={f.id} className="py-3">
                <div className="flex items-center gap-2"><StateBadge states={FEEDBACK_CHANNELS} value={f.channel} /><span className="text-xs text-body">{timeAgo(f.createdAt)} · {f.targetName}</span></div>
                <p className="mt-1.5 text-sm text-ink">{f.body}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
