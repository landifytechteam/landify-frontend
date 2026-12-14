import { Navigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Clock } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, LoadingState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { SummaryRows } from "../../components/client/PlanPieces";
import { BankTransfer } from "../../components/client/BankTransfer";
import { daysUntil } from "../../components/client/planInfo";
import { fullDate, naira } from "../../utils/format";

/**
 * /clients/plans/:planId/pay: a payment towards a plan's balance (manual payments, 8 Dec 2026).
 * Any amount up to the balance, any time before the plan's deadline. Bank transfer only:
 * the property's accounts (GET /plans/:id → bankAccounts), then the receipt upload.
 * The first payment (deposit / full price) is made on the reservation page instead.
 */
export default function PayPage() {
  const { planId } = useParams();
  const { data: p, error, reload } = useRequest(clientApi.getPlan, planId);

  const back = <Button icon={ArrowLeft} to={`/clients/plans/${planId}`} className="h-9! text-xs!">Back to plan</Button>;
  if (error && !p) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!p) return <LoadingState label="Getting payment details…" />;

  // Before the deposit is verified, payments go through the purchase page
  if (p.status === "RESERVED" && p.reservationId) return <Navigate to={`/clients/reservations/${p.reservationId}`} replace />;

  if (p.balance <= 0 || p.status === "COMPLETED") {
    return (
      <div className="space-y-6">
        <PageHeader title="Make a payment" subtitle={p.propertyName} />
        <Notice icon={CheckCircle2} title="Nothing left to pay">This plan is fully paid. Thank you.</Notice>
        {back}
      </div>
    );
  }

  const inReview = p.latestSubmission?.status === "PROCESSING";
  return (
    <div className="space-y-6">
      <PageHeader title="Make a payment" subtitle={`${p.propertyName} · pay any amount towards your balance`} />
      {back}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Pay by bank transfer">
          {inReview && (
            <div className="mb-5">
              <Notice tone="gold" icon={Clock} title={`A receipt for ${naira(p.latestSubmission.amount)} is being verified`}>
                Your balance updates once it's verified. You can still send another payment if you've made one.
              </Notice>
            </div>
          )}
          <BankTransfer
            planId={p.id}
            accounts={p.bankAccounts}
            reference={p.reference}
            maxAmount={p.balance}
            question={p.latestSubmission?.status === "NEEDS_INFO" ? p.latestSubmission.reason : null}
            onSent={reload}
          />
        </Panel>
        <Panel title="Your plan" className="self-start">
          <p className="text-sm text-body">Balance to pay</p>
          <p className="mt-1 text-4xl font-semibold text-brand-600">{naira(p.balance)}</p>
          {p.endsAt && <p className="mt-2 text-sm text-[#8a6a10]">By {fullDate(p.endsAt)} ({daysUntil(p.endsAt)})</p>}
          <SummaryRows className="mt-4 border-t border-line pt-2" rows={[
            { label: "Plan", value: [p.reference, p.termMonths && `${p.termMonths} months`].filter(Boolean).join(" · ") },
            { label: "Total price", value: naira(p.totalPrice) },
            { label: "Paid and verified", value: naira(p.amountPaid) },
          ]} />
          <p className="mt-4 text-xs text-body">Pay what suits you, as often as you like. The whole balance must be paid by the deadline.</p>
        </Panel>
      </div>
    </div>
  );
}
