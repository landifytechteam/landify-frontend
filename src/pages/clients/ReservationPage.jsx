import { useState } from "react";
import { useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, CircleX, PenLine } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field } from "../../components/dashboard/controls";
import { StepStrip, SummaryRows, WaitingCard } from "../../components/client/PlanPieces";
import { imageOf } from "../../components/client/planInfo";
import { StateBadge } from "../../components/ui/StateBadge";
import { RESERVATION_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/**
 * /clients/reservations/:reservationId (GET /reservations/:id)
 *   PENDING_CONFIRMATION → "under review", no money taken
 *   CONFIRMED            → sign the contract of sale, then pay the deposit by the deadline
 *   DECLINED / EXPIRED   → why, and back to browsing
 *   CONVERTED            → deposit paid; it's a plan now
 */
export default function ReservationPage() {
  const { reservationId } = useParams();
  const { data: r, loading, error, reload } = useRequest(clientApi.getReservation, reservationId);

  const back = <Button icon={ArrowLeft} to="/clients/properties" className="h-9! text-xs!">Back to my properties</Button>;
  if (error && !r) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!r) return <LoadingState label="Loading your reservation…" />;

  const p = r.property ?? {};
  const plan = r.plan ?? {};
  const planLabel = plan.type === "OUTRIGHT" ? "Outright purchase" : `${plan.termMonths}-month Flex Plan`;
  const planLine = plan.type === "OUTRIGHT" ? `Outright · ${naira(plan.total)}` : `${plan.termMonths} months · ${naira(plan.monthly)} / month`;
  const dueNow = plan.type === "OUTRIGHT" ? plan.total : plan.deposit;

  if (r.status === "CONFIRMED") return <Confirmed r={r} p={p} plan={plan} planLabel={planLabel} dueNow={dueNow} onSigned={reload} />;

  const details = (
    <SummaryRows rows={[
      { label: "Reservation reference", value: r.reference },
      { label: "Property", value: [p.name, p.plotSize && `${p.plotSize} sqm`].filter(Boolean).join(" · ") },
      { label: "Selected plan", value: planLine },
      { label: plan.type === "OUTRIGHT" ? "Payment after confirmation" : "Deposit after confirmation", value: naira(dueNow) },
    ]} />
  );

  if (r.status === "DECLINED" || r.status === "EXPIRED") {
    return (
      <div className="space-y-6">
        <PageHeader title={r.status === "DECLINED" ? "Reservation declined" : "Reservation expired"} subtitle={`${p.name} · ${r.reference}`} />
        <section className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-line bg-white p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CircleX className="mt-0.5 h-6 w-6 shrink-0 text-red-600" aria-hidden />
            <div>
              <p className="font-semibold text-ink">{r.status === "DECLINED" ? "The company couldn't confirm this reservation." : "The deposit deadline passed, so the plot was released."}</p>
              {r.declineReason && <p className="mt-1 text-sm text-body">Reason: {r.declineReason}</p>}
              <p className="mt-1 text-sm text-body">No payment was taken.</p>
            </div>
          </div>
          {details}
          <div className="flex flex-wrap gap-3"><Button variant="primary" to="/clients/browse">Browse properties</Button>{back}</div>
        </section>
      </div>
    );
  }

  if (r.status === "CONVERTED") {
    return (
      <div className="space-y-6">
        <PageHeader title="Your plan has started" subtitle={`${p.name} · ${r.reference}`} />
        <Notice icon={Check} title="Deposit received">This reservation is now a payment plan.</Notice>
        <Button variant="primary" to={r.planId ? `/clients/plans/${r.planId}` : "/clients/plans"}>View payment plan</Button>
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
        title="Your reservation is under review"
        badge={<StateBadge states={RESERVATION_STATES} value={r.status} />}
        footer={
          <>
            {details}
            <p className="mt-4 border-t border-line pt-5 text-center text-sm text-[#8a6a10]">No payment has been taken. This is not yet a confirmed reservation.</p>
            <div className="mx-auto mt-5 flex max-w-md flex-col gap-3">
              <Button variant="primary" loading={loading} onClick={reload}>Check reservation status</Button>
              <Button to="/clients/browse">Back to browse</Button>
            </div>
          </>
        }
      >
        Your request for {p.name} has been received. We'll notify you as soon as your reservation is confirmed.
      </WaitingCard>
      <div className="mx-auto max-w-3xl">
        <StepStrip steps={[
          { label: "Request submitted", detail: r.submittedAt ? fullDate(r.submittedAt) : "", state: "done" },
          { label: "Confirmation", detail: "Awaiting review", state: "current" },
          { label: plan.type === "OUTRIGHT" ? "Payment" : "Deposit payment", detail: "Available after confirmation", state: "todo" },
        ]} />
      </div>
    </div>
  );
}

/** Confirmed: contract first (kept from the architecture), then "Activate your Flex Plan". */
function Confirmed({ r, p, plan, planLabel, dueNow, onSigned }) {
  const { user } = useAuth();
  const sign = useAction(clientApi.signReservationContract);
  const [signature, setSignature] = useState("");
  const [agreed, setAgreed] = useState(false);
  const signed = Boolean(r.contract?.signed);
  const nameMatches = signature.trim().toLowerCase() === (user?.fullName ?? "").trim().toLowerCase();
  const outright = plan.type === "OUTRIGHT";

  const onSign = async () => {
    if (await sign.run(r.id, { signature: signature.trim() })) onSigned();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Reservation confirmed" subtitle="Your next chapter is one step closer." />
      <Notice icon={Check} title="Your reservation is confirmed">
        {p.name} is reserved for you. {r.depositDueBy ? `Pay your ${outright ? "purchase price" : "deposit"} by ${fullDate(r.depositDueBy)} to keep your reservation.` : ""}
      </Notice>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel>
          <img src={imageOf(p)} alt="" className="aspect-16/6 w-full rounded-lg object-cover" />
          <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-ink">{p.name}</h2>
              <p className="mt-1 text-sm text-body">{[p.location, p.plotSize && `${p.plotSize} sqm`].filter(Boolean).join(" · ")}</p>
            </div>
            <StateBadge states={RESERVATION_STATES} value="CONFIRMED" />
          </div>
          <SummaryRows className="mt-4 border-t border-line pt-2" rows={[
            { label: "Reservation reference", value: r.reference },
            { label: "Payment plan", value: planLabel },
            { label: "Total purchase amount", value: naira(plan.total) },
            !outright && { label: "Balance after deposit", value: naira(plan.balance) },
            !outright && { label: "Monthly instalment", value: `${naira(plan.monthly)} × ${plan.termMonths}` },
          ]} />
          <p className="mt-4 text-xs text-body">Reservation confirmation is not proof of ownership.</p>
        </Panel>

        <Panel title={signed ? (outright ? "Complete your purchase" : "Activate your Flex Plan") : "Sign your contract of sale"} className="self-start">
          {!signed ? (
            <div className="space-y-4">
              <p className="text-sm text-body">Read it, then type your full name to sign. You'll pay straight after.</p>
              <div className="max-h-56 space-y-3 overflow-y-auto rounded-lg border border-line bg-canvas p-4 text-sm leading-6 text-ink">
                {r.contract?.text ? (
                  r.contract.text.split("\n\n").map((para, i) => <p key={i}>{para}</p>)
                ) : (
                  <>
                    <p><strong>Contract of Sale (summary)</strong></p>
                    <p>The buyer, {user?.fullName ?? "the buyer"}, agrees to buy one plot{p.plotSize ? ` of ${p.plotSize} sqm` : ""} at {p.name}{p.location ? `, ${p.location}` : ""}, for {naira(plan.total)}.</p>
                    <p>{outright ? `The full price of ${naira(plan.total)}` : `A deposit of ${naira(plan.deposit)}`} is due{r.depositDueBy ? ` by ${fullDate(r.depositDueBy)}` : ""}{outright ? "." : `, then ${plan.termMonths} monthly instalments of ${naira(plan.monthly)}.`}</p>
                    <p>Title documents are released once the full price is paid. If payments stop, the company's default process applies.</p>
                  </>
                )}
              </div>
              <Field label="Type your full name to sign" value={signature} onChange={(e) => setSignature(e.target.value)} error={signature && !nameMatches ? `Type your name as on your account: ${user?.fullName ?? ""}` : undefined} />
              <label className="flex items-start gap-2 text-sm text-ink">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
                I've read the contract and agree to its terms.
              </label>
              <FormError>{sign.error}</FormError>
              <Button variant="primary" icon={PenLine} className="w-full" loading={sign.busy} disabled={!agreed || !nameMatches} onClick={onSign}>Sign contract</Button>
            </div>
          ) : (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-body">{outright ? "Full payment" : `Initial deposit${plan.depositPct ? ` · ${plan.depositPct}%` : ""}`}</p>
              <p className="mt-2 text-4xl font-semibold text-brand-600">{naira(dueNow)}</p>
              {r.depositDueBy && <p className="mt-2 text-sm text-[#8a6a10]">Pay before {fullDate(r.depositDueBy)}</p>}
              <p className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-sm text-brand-600"><Check className="h-4 w-4" aria-hidden />Contract signed{r.contract?.signedAt ? ` ${fullDate(r.contract.signedAt)}` : ""}</p>
              <Button variant="primary" className="mt-5 w-full" to={r.depositInstalmentId ? `/clients/pay/${r.depositInstalmentId}` : undefined} disabled={!r.depositInstalmentId}>
                Continue to pay {naira(dueNow)} <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
              <p className="mt-4 text-xs text-body">{outright ? "Your plot is allocated after payment verification." : "Your deposit counts towards your total purchase price. Your plan starts after payment verification."}</p>
            </div>
          )}
        </Panel>
      </div>
      <Button icon={ArrowLeft} to={p.id ? `/clients/browse/${p.id}` : "/clients/browse"}>Back to property details</Button>
    </div>
  );
}
