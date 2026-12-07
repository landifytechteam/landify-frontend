import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, LoadingState, Notice, Panel, StatCard } from "../../components/dashboard/ui";
import { DataTable } from "../../components/dashboard/DataTable";
import { PaidBar } from "../../components/client/PlanPieces";
import { daysUntil, imageOf } from "../../components/client/planInfo";
import { StateBadge } from "../../components/ui/StateBadge";
import { INSTALMENT_STATES, PLAN_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/** /clients/plans/:planId: Flex Plan details (GET /plans/:id): schedule, next payment, resources. */
export default function FlexPlanDetailPage() {
  const { planId } = useParams();
  const { data: p, error, reload } = useRequest(clientApi.getPlan, planId);

  const back = <Button icon={ArrowLeft} to="/clients/plans" className="h-9! text-xs!">All Flex Plans</Button>;
  if (error && !p) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!p) return <LoadingState label="Loading your plan…" />;

  const instalments = [...(p.instalments ?? [])].sort((a, b) => a.number - b.number);
  const next = instalments.find((i) => i.status !== "PAID" && i.status !== "AWAITING_VERIFICATION");
  const monthly = p.monthly ?? instalments.find((i) => i.number > 0)?.amountDue;
  const last = instalments[instalments.length - 1];
  const agreement = (p.documents ?? []).find((d) => /agreement|contract/i.test(`${d.kind} ${d.name}`));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl tracking-tight text-ink sm:text-[34px]">Flex Plan details</h1>
        <div className="mt-2"><Breadcrumbs items={[{ label: "Flex Plans", to: "/clients/plans" }, { label: [p.propertyName, p.plotRef].filter(Boolean).join(" · ") }]} /></div>
      </div>
      {back}

      {p.defaultCaseId && (
        <Notice tone="gold" icon={AlertTriangle} title="Final notice: action needed">
          A payment on this plan is past the grace period. <Link to={`/clients/default/${p.defaultCaseId}`} className="font-semibold text-brand-600 hover:underline">See your options</Link>
        </Notice>
      )}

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
        <StatCard label="Initial deposit" value={naira(p.deposit ?? 0)} icon={null} />
        <StatCard label="Monthly instalment" value={monthly != null ? naira(monthly) : "–"} icon={null} />
        <StatCard label="Outstanding balance" value={naira(p.balance ?? 0)} icon={null} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel
          title="Your payment schedule"
          subtitle={`Deposit + ${Math.max(0, instalments.length - 1)} monthly instalments${last ? ` · Ends ${fullDate(last.dueDate)}` : ""}`}
          flush
        >
          <DataTable
            minWidth={560}
            rows={instalments}
            empty="No schedule yet. It's created when your deposit is confirmed."
            columns={[
              { key: "label", header: "Instalment", render: (i) => <span className="text-ink">{i.number === 0 ? "Initial deposit" : i.label}</span> },
              { key: "due", header: "Due date", render: (i) => fullDate(i.dueDate) },
              { key: "amount", header: "Amount", render: (i) => naira(i.amountDue) },
              { key: "status", header: "Status", render: (i) => <StateBadge states={INSTALMENT_STATES} value={i.status} /> },
            ]}
          />
        </Panel>

        <div className="space-y-6">
          {next ? (
            <section className="rounded-xl bg-brand-900 p-6 text-white">
              <p className="text-xs font-semibold uppercase tracking-wide text-gold-500">{next.status === "OVERDUE" ? "Overdue payment" : "Next payment"}</p>
              <p className="mt-4 text-4xl font-semibold">{naira(next.amountDue - (next.amountPaid ?? 0))}</p>
              <p className="mt-2 text-lg">{fullDate(next.dueDate)}</p>
              <p className="mt-2 text-sm text-white/70">Due {daysUntil(next.dueDate)}</p>
              <Button variant="primary" to={`/clients/pay/${next.id}`} className="mt-6 w-full">Make payment <ArrowRight className="h-4 w-4" aria-hidden /></Button>
              <p className="mt-4 text-xs text-white/70">Payments are reflected after verification.</p>
            </section>
          ) : (
            <Notice title="Nothing due">{p.status === "COMPLETED" ? "This plan is fully paid." : "Your payments are up to date."}</Notice>
          )}
          <Panel title="Your plan resources">
            <div className="space-y-3">
              <Button to={agreement ? `/clients/documents/${agreement.id}` : "/clients/documents"} className="w-full">View payment agreement <ArrowRight className="h-4 w-4" aria-hidden /></Button>
              <Button to={`/clients/payments?plan=${p.id}`} className="w-full">View transaction history <ArrowRight className="h-4 w-4" aria-hidden /></Button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
