import { useState } from "react";
import { useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, CircleX } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field } from "../../components/dashboard/controls";
import { Modal } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { StepStrip, SummaryRows, WaitingCard } from "../../components/client/PlanPieces";
import { imageOf } from "../../components/client/planInfo";
import { StateBadge } from "../../components/ui/StateBadge";
import { RESERVATION_STATES } from "../../data/statuses";
import { fullDate, fullDateTime, naira } from "../../utils/format";

/**
 * /clients/reservations/:reservationId (GET /reservations/:id). Agreed 7 Dec 2026:
 *   PENDING_CONFIRMATION → plots held, the company has 48 h; the buyer can cancel
 *   CONFIRMED            → plot numbers assigned; pay within 7 days by bank transfer; can cancel
 *   DECLINED / EXPIRED / CANCELLED → why, and back to browsing (plots released)
 *   CONVERTED            → deposit verified; it's a plan now, documents follow
 * Nothing is signed here: the contract agreement / deed of assignment come after payment.
 */
export default function ReservationPage() {
  const { reservationId } = useParams();
  const { data: r, loading, error, reload } = useRequest(clientApi.getReservation, reservationId);
  const [cancelling, setCancelling] = useState(false);

  const back = <Button icon={ArrowLeft} to="/clients/properties" className="h-9! text-xs!">Back to my properties</Button>;
  if (error && !r) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!r) return <LoadingState label="Loading your reservation…" />;

  const p = r.property ?? {};
  const a = r.amounts ?? {};
  const outright = r.paymentOption === "OUTRIGHT";
  const dueNow = outright ? a.total : a.deposit;
  const plotsLine = `${r.plotsCount} plot${r.plotsCount === 1 ? "" : "s"}${r.plotNumbers.length ? ` (${r.plotNumbers.join(", ")})` : ""}`;
  const optionLine = outright ? `Outright · ${naira(a.total)}` : `${r.durationMonths}-month plan · ${naira(a.monthly)} / month`;
  const canCancel = r.status === "PENDING_CONFIRMATION" || r.status === "CONFIRMED";

  const details = (
    <SummaryRows rows={[
      { label: "Reservation reference", value: r.reference },
      { label: "Property", value: [p.name, p.plotSize && `${p.plotSize} sqm per plot`].filter(Boolean).join(" · ") },
      { label: "Plots", value: plotsLine },
      { label: "Payment option", value: optionLine },
      { label: outright ? "Payment after confirmation" : "Deposit after confirmation", value: naira(dueNow) },
    ]} />
  );
  const cancelButton = canCancel && <Button variant="danger" onClick={() => setCancelling(true)}>Cancel reservation</Button>;
  const cancelDialog = cancelling && <CancelDialog r={r} onClose={() => setCancelling(false)} onDone={() => { setCancelling(false); reload(); }} />;

  if (r.status === "CONFIRMED") {
    return (
      <div className="space-y-6">
        <PageHeader title="Reservation confirmed" subtitle={`${p.name} · ${r.reference}`} />
        <Notice icon={Check} title={`${r.plotsCount === 1 ? "Your plot is" : "Your plots are"} reserved`}>
          {r.depositDueBy ? `Pay ${outright ? "the full price" : "your deposit"} by ${fullDateTime(r.depositDueBy)} to keep ${r.plotsCount === 1 ? "it" : "them"}. After that, the reservation expires and the plots go back on sale.` : `Pay ${outright ? "the full price" : "your deposit"} within 7 days to keep your reservation.`}
        </Notice>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel>
            <img src={imageOf(p)} alt="" className="aspect-16/6 w-full rounded-lg object-cover" />
            <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold text-ink">{p.name}</h2>
                <p className="mt-1 text-sm text-body">{[p.location, r.companyName].filter(Boolean).join(" · ")}</p>
              </div>
              <StateBadge states={RESERVATION_STATES} value="CONFIRMED" />
            </div>
            <SummaryRows className="mt-4 border-t border-line pt-2" rows={[
              { label: "Reservation reference", value: r.reference },
              { label: "Your plots", value: plotsLine },
              { label: "Payment option", value: outright ? "Outright purchase" : `${r.durationMonths}-month instalment plan` },
              { label: "Total purchase amount", value: naira(a.total) },
              !outright && { label: "Balance after deposit", value: naira((a.total ?? 0) - (a.deposit ?? 0)) },
              !outright && { label: "Monthly instalments", value: a.lastMonthly && a.lastMonthly !== a.monthly ? `${naira(a.monthly)} × ${r.durationMonths - 1}, then ${naira(a.lastMonthly)}` : `${naira(a.monthly)} × ${r.durationMonths}` },
              r.confirmedAt && { label: "Confirmed", value: fullDate(r.confirmedAt) },
            ]} />
            <p className="mt-4 text-xs text-body">A reservation is not proof of ownership.</p>
          </Panel>

          <Panel title={outright ? "Complete your purchase" : "Pay your deposit"} className="self-start">
            <p className="text-xs font-semibold uppercase tracking-wide text-body">{outright ? "Full payment" : "Initial deposit"}</p>
            <p className="mt-2 text-4xl font-semibold text-brand-600">{naira(dueNow)}</p>
            {r.depositDueBy && <p className="mt-2 text-sm text-[#8a6a10]">Pay before {fullDateTime(r.depositDueBy)}</p>}
            <Button variant="primary" className="mt-5 w-full" to={r.depositInstalmentId ? `/clients/pay/${r.depositInstalmentId}` : undefined} disabled={!r.depositInstalmentId}>
              Pay by bank transfer <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
            {!r.depositInstalmentId && <p className="mt-2 text-xs text-[#8a6a10]">The payment details aren't ready yet. Check again shortly.</p>}
            <p className="mt-4 text-xs text-body">Transfer to the company's account, then upload your receipt. {outright ? "When it's verified, you receive your deed of assignment." : "When it's verified, your plan starts and you receive your contract agreement."}</p>
            <div className="mt-5 border-t border-line pt-4">{cancelButton}<p className="mt-2 text-xs text-body">Free until your payment is verified.</p></div>
          </Panel>
        </div>
        <Button icon={ArrowLeft} to={p.id ? `/clients/browse/${p.id}` : "/clients/browse"}>Back to property details</Button>
        {cancelDialog}
      </div>
    );
  }

  if (r.status === "DECLINED" || r.status === "EXPIRED" || r.status === "CANCELLED") {
    const headline = {
      DECLINED: ["Reservation declined", "The company couldn't confirm this reservation."],
      EXPIRED: ["Reservation expired", r.expiredReason === "NO_RESPONSE" ? "The company didn't answer within 48 hours, so your request lapsed." : r.expiredReason === "DEPOSIT_NOT_PAID" ? "The payment deadline passed, so the plots were released." : "The time ran out, so the plots were released."],
      CANCELLED: ["Reservation cancelled", `You cancelled this reservation${r.cancelledAt ? ` on ${fullDate(r.cancelledAt)}` : ""}.`],
    }[r.status];
    return (
      <div className="space-y-6">
        <PageHeader title={headline[0]} subtitle={`${p.name} · ${r.reference}`} />
        <section className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-line bg-white p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CircleX className="mt-0.5 h-6 w-6 shrink-0 text-red-600" aria-hidden />
            <div>
              <p className="font-semibold text-ink">{headline[1]}</p>
              {r.declineReason && <p className="mt-1 text-sm text-body">Reason: {r.declineReason}</p>}
              <p className="mt-1 text-sm text-body">No payment was taken.</p>
            </div>
          </div>
          {details}
          <div className="flex flex-wrap gap-3">
            {p.id && <Button variant="primary" to={`/clients/browse/${p.id}`}>Reserve again</Button>}
            <Button to="/clients/browse">Browse properties</Button>
            {back}
          </div>
        </section>
      </div>
    );
  }

  if (r.status === "CONVERTED") {
    return (
      <div className="space-y-6">
        <PageHeader title={outright ? "Your purchase is complete" : "Your plan has started"} subtitle={`${p.name} · ${r.reference}`} />
        <Notice icon={Check} title={outright ? "Payment verified" : "Deposit verified"}>
          {outright ? "The company will send your deed of assignment. It will appear in Documents." : "This reservation is now a payment plan. The company will send your contract agreement; it will appear in Documents."}
        </Notice>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" to={r.planId ? `/clients/plans/${r.planId}` : "/clients/properties"}>{outright ? "View my property" : "View payment plan"}</Button>
          <Button to="/clients/documents">Documents</Button>
        </div>
      </div>
    );
  }

  // PENDING_CONFIRMATION
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl tracking-tight text-ink sm:text-[34px]">{p.name} reservation</h1>
        <div className="mt-2"><Breadcrumbs items={[{ label: "My properties", to: "/clients/properties" }, { label: `${p.name} · ${r.reference}` }]} /></div>
      </div>
      <WaitingCard
        title="Your request is with the company"
        badge={<StateBadge states={RESERVATION_STATES} value={r.status} />}
        footer={
          <>
            {details}
            <p className="mt-4 border-t border-line pt-5 text-center text-sm text-[#8a6a10]">No payment has been taken. Your plots are held while the company decides.</p>
            <div className="mx-auto mt-5 flex max-w-md flex-col gap-3">
              <Button variant="primary" loading={loading} onClick={reload}>Check reservation status</Button>
              {cancelButton}
            </div>
          </>
        }
      >
        {r.companyName || "The company"} has until {r.respondBy ? fullDateTime(r.respondBy) : "48 hours after your request"} to confirm. If they don't answer in time, the request lapses and the plots are released.
      </WaitingCard>
      <div className="mx-auto max-w-3xl">
        <StepStrip steps={[
          { label: "Request sent", detail: r.submittedAt ? fullDate(r.submittedAt) : "", state: "done" },
          { label: "Company confirms", detail: "Within 48 hours", state: "current" },
          { label: outright ? "Pay in full" : "Pay deposit", detail: "Within 7 days of confirmation", state: "todo" },
        ]} />
      </div>
      {cancelDialog}
    </div>
  );
}

function CancelDialog({ r, onClose, onDone }) {
  const toast = useToast();
  const cancel = useAction(clientApi.cancelReservation);
  const [reason, setReason] = useState("");
  const onConfirm = async () => {
    if (await cancel.run(r.id, { reason: reason.trim() || undefined })) {
      toast("Reservation cancelled. The plots are back on sale.");
      onDone();
    }
  };
  return (
    <Modal open onClose={onClose} title="Cancel this reservation?" description={`${r.property?.name ?? "This property"} · ${r.reference}. Your plots are released straight away. Nothing has been paid, so there's no charge.`}>
      <div className="space-y-4">
        <Field label="Why are you cancelling? (optional)" multiline value={reason} onChange={(e) => setReason(e.target.value)} />
        <FormError>{cancel.error}</FormError>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button onClick={onClose}>Keep reservation</Button>
          <Button variant="danger" loading={cancel.busy} onClick={onConfirm}>Cancel reservation</Button>
        </div>
      </div>
    </Modal>
  );
}
