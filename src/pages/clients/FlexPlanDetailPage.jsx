import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, LoadingState, Notice, Panel, StatCard } from "../../components/dashboard/ui";
import { PaidBar } from "../../components/client/PlanPieces";
import { daysUntil, imageOf } from "../../components/client/planInfo";
import { StateBadge } from "../../components/ui/StateBadge";
import { PLAN_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/**
 * /clients/plans/:planId (GET /plans/:id). Flexible plan (8 Dec 2026): after the deposit
 * the buyer pays any amounts, whenever they like, until the balance is cleared by `endsAt`.
 */
export default function FlexPlanDetailPage() {
  const { planId } = useParams();
  const { data: p, error, reload } = useRequest(clientApi.getPlan, planId);

  const back = <Button icon={ArrowLeft} to="/clients/plans" className="h-9! text-xs!">All plans</Button>;
  if (error && !p) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!p) return <LoadingState label="Loading your plan…" />;

  const agreement = (p.documents ?? []).find((d) => /agreement|contract/i.test(`${d.kind} ${d.name}`));
  const owing = p.balance > 0 && !["COMPLETED", "CANCELLED"].includes(p.status);
  const overdue = p.status === "OVERDUE";
  const sub = p.latestSubmission;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl tracking-tight text-ink sm:text-[34px]">Plan details</h1>
        <div className="mt-2"><Breadcrumbs items={[{ label: "Plans", to: "/clients/plans" }, { label: [p.propertyName, p.plotRef].filter(Boolean).join(" · ") }]} /></div>
      </div>
      {back}

      {p.defaultCaseId && (
        <Notice tone="gold" icon={AlertTriangle} title="Final notice: action needed">
          This plan passed its deadline. <Link to={`/clients/default/${p.defaultCaseId}`} className="font-semibold text-brand-600 hover:underline">See your options</Link>
        </Notice>
      )}
      {sub?.status === "PROCESSING" && <Notice tone="gold" title={`A receipt for ${naira(sub.amount)} is being verified`}>Your balance updates once the company verifies it.</Notice>}
      {sub?.status === "REJECTED" && <Notice tone="gold" title="A receipt wasn't accepted">{sub.reason || "The company couldn't match it to a payment."} You can upload the correct receipt from Make a payment.</Notice>}

      <section className="flex flex-col gap-5 rounded-xl border border-line bg-white p-5 md:flex-row md:items-center">
        <img src={imageOf(p)} alt="" className="h-32 w-full rounded-lg object-cover md:w-48" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-ink">{p.propertyName}</h2>
              <p className="mt-1 text-sm text-body">{[p.plotRef, p.plotSize && `${p.plotSize} sqm`, p.propertyLocation].filter(Boolean).join(" · ")}</p>
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-body">Plan {p.reference}</p>
          </div>
          <div className="mt-3"><StateBadge states={PLAN_STATES} value={p.status} /></div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-semibold text-brand-600">{naira(p.amountPaid ?? 0)} paid of {naira(p.totalPrice)}</p>
            <div className="sm:w-1/2"><PaidBar pct={p.progressPct} /></div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Initial deposit" value={p.deposit != null ? naira(p.deposit) : "–"} icon={null} />
        <StatCard label="Outstanding balance" value={naira(p.balance ?? 0)} icon={null} />
        <StatCard label="Pay everything by" value={p.endsAt ? fullDate(p.endsAt) : "–"} detail={p.termMonths ? `${p.termMonths}-month plan` : undefined} icon={null} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="How this plan works">
          <ul className="space-y-3 text-sm text-body">
            <li>Pay any amount, as often as you like, into the company's account shown on the payment page.</li>
            <li>Upload the receipt each time. Your balance goes down once the company verifies it.</li>
            <li>The whole balance must be paid {p.endsAt ? `by ${fullDate(p.endsAt)}` : "before the plan ends"}. After the last payment, the company sends your deed of assignment.</li>
          </ul>
        </Panel>

        <div className="space-y-6">
          {owing ? (
            <section className={`rounded-xl p-6 ${overdue ? "bg-red-700" : "bg-brand-900"} text-white`}>
              <p className="text-xs font-semibold uppercase tracking-wide text-gold-500">{overdue ? "Deadline passed" : "Balance to pay"}</p>
              <p className="mt-4 text-4xl font-semibold">{naira(p.balance)}</p>
              {p.endsAt && <p className="mt-2 text-sm text-white/80">{overdue ? `Was due ${fullDate(p.endsAt)}` : `By ${fullDate(p.endsAt)}, ${daysUntil(p.endsAt)}`}</p>}
              <Button variant="primary" to={`/clients/plans/${p.id}/pay`} className="mt-6 w-full">Make a payment <ArrowRight className="h-4 w-4" aria-hidden /></Button>
            </section>
          ) : (
            <Notice title="Nothing due">{p.status === "COMPLETED" ? "This plan is fully paid." : "Nothing to pay right now."}</Notice>
          )}
          <Panel title="Your plan resources">
            <div className="space-y-3">
              <Button to={agreement ? `/clients/documents/${agreement.id}` : "/clients/documents"} className="w-full">View contract agreement <ArrowRight className="h-4 w-4" aria-hidden /></Button>
              <Button to={`/clients/payments?plan=${p.id}`} className="w-full">View payment history <ArrowRight className="h-4 w-4" aria-hidden /></Button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
