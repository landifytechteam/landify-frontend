import { useState } from "react";
import { useParams } from "react-router-dom";
import { ArrowLeft, Check, CircleX, Clock } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field } from "../../components/dashboard/controls";
import { Modal } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { SummaryRows } from "../../components/client/PlanPieces";
import { BankTransfer } from "../../components/client/BankTransfer";
import { imageOf } from "../../components/client/planInfo";
import { StateBadge } from "../../components/ui/StateBadge";
import { RESERVATION_STATES } from "../../data/statuses";
import { fullDate, fullDateTime, naira } from "../../utils/format";

/**
 * /clients/reservations/:reservationId (GET /reservations/:id). Manual payments, agreed 8 Dec 2026:
 *   AWAITING_PAYMENT → plots held 7 days: the property's bank accounts, instructions and
 *                      the receipt upload; then "being verified" until the company checks it
 *   CONVERTED        → first payment verified; it's a plan now
 *   EXPIRED / CANCELLED → plots released
 */
export default function ReservationPage() {
  const { reservationId } = useParams();
  const { data: r, loading, error, reload } = useRequest(clientApi.getReservation, reservationId);
  const [cancelling, setCancelling] = useState(false);

  const back = <Button icon={ArrowLeft} to="/clients/properties" className="h-9! text-xs!">Back to my properties</Button>;
  if (error && !r) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!r) return <LoadingState label="Loading your purchase…" />;

  const p = r.property ?? {};
  const a = r.amounts ?? {};
  const outright = r.paymentOption === "OUTRIGHT";
  const dueNow = outright ? a.total : a.deposit;
  const plotsLine = `${r.plotsCount} plot${r.plotsCount === 1 ? "" : "s"}${r.plotNumbers.length ? ` (${r.plotNumbers.join(", ")})` : ""}`;
  const planLine = outright ? "Outright payment" : `${r.durationMonths}-month instalment plan`;

  const summary = (
    <SummaryRows rows={[
      { label: "Reference", value: r.reference },
      { label: "Property", value: p.name },
      { label: "Plots", value: plotsLine },
      { label: "Payment plan", value: planLine },
      { label: "Total price", value: naira(a.total) },
      !outright && { label: "Initial deposit", value: naira(a.deposit) },
      !outright && { label: `Balance, within ${r.durationMonths} months`, value: naira(a.balance ?? (a.total ?? 0) - (a.deposit ?? 0)) },
    ]} />
  );

  if (r.status === "AWAITING_PAYMENT") {
    const sub = r.latestSubmission;
    const inReview = sub?.status === "PROCESSING";
    return (
      <div className="space-y-6">
        <PageHeader title={inReview ? "Your payment is being verified" : outright ? "Pay for your plots" : "Pay your initial deposit"} subtitle={`${p.name} · ${r.reference}`} />
        {back}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Panel title={inReview ? "Receipt received" : "Pay by bank transfer"}>
            {inReview ? (
              <div className="space-y-4">
                <Notice tone="gold" icon={Clock} title={`Your receipt for ${naira(sub.amount)} is with ${r.companyName || "the company"}`}>
                  Please don't pay again while it's being checked. Your plots stay held while the company verifies it.
                </Notice>
                <Button variant="primary" loading={loading} onClick={reload}>Check status</Button>
              </div>
            ) : (
              <>
                {sub?.status === "REJECTED" && <div className="mb-5"><Notice tone="gold" icon={CircleX} title="Your last receipt wasn't accepted">{sub.reason || "The company couldn't match it to a payment."} Upload the correct receipt below.</Notice></div>}
                <BankTransfer
                  planId={r.planId}
                  reservationId={r.id}
                  accounts={r.bankAccounts}
                  reference={r.reference}
                  amountDue={dueNow}
                  minAmount={dueNow}
                  maxAmount={a.total}
                  companyName={r.companyName}
                  question={sub?.status === "NEEDS_INFO" ? sub.reason : null}
                  onSent={reload}
                />
              </>
            )}
          </Panel>

          <Panel title="Your purchase" className="self-start">
            <img src={imageOf(p)} alt="" className="aspect-16/7 w-full rounded-lg object-cover" />
            <p className="mt-4 text-sm text-body">{outright ? "Pay in full" : "Initial deposit"}</p>
            <p className="mt-1 text-4xl font-semibold text-brand-600">{naira(dueNow)}</p>
            {r.depositDueBy && <p className="mt-2 text-sm text-[#8a6a10]">By {fullDateTime(r.depositDueBy)}. After that, the plots are released.</p>}
            <div className="mt-4 border-t border-line pt-2">{summary}</div>
            {!outright && <p className="mt-3 text-xs text-body">Once your deposit is verified, pay the balance in any amounts you like, as long as it's all paid within {r.durationMonths} months.</p>}
            <div className="mt-5 border-t border-line pt-4">
              <Button variant="danger" onClick={() => setCancelling(true)}>Cancel purchase</Button>
              <p className="mt-2 text-xs text-body">Free until your payment is verified.</p>
            </div>
          </Panel>
        </div>
        {cancelling && <CancelDialog r={r} onClose={() => setCancelling(false)} onDone={() => { setCancelling(false); reload(); }} />}
      </div>
    );
  }

  if (r.status === "CONVERTED") {
    return (
      <div className="space-y-6">
        <PageHeader title={outright ? "Your purchase is complete" : "Your plan has started"} subtitle={`${p.name} · ${r.reference}`} />
        <Notice icon={Check} title={outright ? "Payment verified" : "Deposit verified"}>
          {outright ? "The company will send your deed of assignment. It will appear in Documents." : `Pay the balance in any amounts before ${r.planEndsAt ? fullDate(r.planEndsAt) : `the end of your ${r.durationMonths} months`}. The company will send your contract agreement; it will appear in Documents.`}
        </Notice>
        <div className="flex flex-wrap gap-3">
          {r.planId && <Button variant="primary" to={outright ? `/clients/properties/${r.planId}` : `/clients/plans/${r.planId}`}>{outright ? "View my property" : "View my plan"}</Button>}
          <Button to="/clients/documents">Documents</Button>
        </div>
      </div>
    );
  }

  // EXPIRED / CANCELLED
  const expired = r.status === "EXPIRED";
  return (
    <div className="space-y-6">
      <PageHeader title={expired ? "Purchase expired" : "Purchase cancelled"} subtitle={`${p.name} · ${r.reference}`} />
      <section className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-line bg-white p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <CircleX className="mt-0.5 h-6 w-6 shrink-0 text-red-600" aria-hidden />
          <div>
            <p className="font-semibold text-ink">{expired ? "No payment was verified within 7 days, so the plots were released." : `You cancelled this purchase${r.cancelledAt ? ` on ${fullDate(r.cancelledAt)}` : ""}.`}</p>
            <p className="mt-1 text-sm text-body">If you paid and it wasn't verified in time, contact {r.companyName || "the company"} with your receipt.</p>
          </div>
        </div>
        <StateBadge states={RESERVATION_STATES} value={r.status} />
        {summary}
        <div className="flex flex-wrap gap-3">
          {p.id && <Button variant="primary" to={`/clients/browse/${p.id}`}>Buy again</Button>}
          <Button to="/clients/browse">Browse properties</Button>
        </div>
      </section>
    </div>
  );
}

function CancelDialog({ r, onClose, onDone }) {
  const toast = useToast();
  const cancel = useAction(clientApi.cancelReservation);
  const [reason, setReason] = useState("");
  const onConfirm = async () => {
    if (await cancel.run(r.id, { reason: reason.trim() || undefined })) {
      toast("Purchase cancelled. The plots are back on sale.");
      onDone();
    }
  };
  return (
    <Modal open onClose={onClose} title="Cancel this purchase?" description={`${r.property?.name ?? "This property"} · ${r.reference}. Your plots are released straight away. If you've already transferred money, contact the company before cancelling.`}>
      <div className="space-y-4">
        <Field label="Why are you cancelling? (optional)" multiline value={reason} onChange={(e) => setReason(e.target.value)} />
        <FormError>{cancel.error}</FormError>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button onClick={onClose}>Keep it</Button>
          <Button variant="danger" loading={cancel.busy} onClick={onConfirm}>Cancel purchase</Button>
        </div>
      </div>
    </Modal>
  );
}
