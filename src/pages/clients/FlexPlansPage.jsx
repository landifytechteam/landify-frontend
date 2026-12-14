import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, PageHeader, Panel, StatCard, StatGrid } from "../../components/dashboard/ui";
import { Select } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { PaidBar } from "../../components/client/PlanPieces";
import { daysUntil } from "../../components/client/planInfo";
import { StateBadge } from "../../components/ui/StateBadge";
import { PLAN_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/** /clients/plans: every Flex Plan (outright purchases aren't plans) from GET /client/portfolio. */
export default function FlexPlansPage() {
  const { data, loading, error, reload } = useRequest(clientApi.getPortfolio, {});
  const [status, setStatus] = useState("");
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;

  const plans = (data?.plans ?? []).filter((p) => p.type !== "OUTRIGHT");
  const shown = plans.filter((p) => !status || p.status === status);
  const active = plans.filter((p) => ["ACTIVE", "OVERDUE", "DEFAULT"].includes(p.status));
  const next = data?.nextPayment;
  const sum = (key, list = plans) => list.reduce((t, p) => t + (p[key] ?? 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Flex Plans" subtitle="A clearer view of every step towards ownership." />
      <StatGrid>
        <StatCard label="Total plans" value={data ? plans.length : "–"} detail="Across your portfolio" icon={null} />
        <StatCard label="Active plans" value={data ? active.length : "–"} detail={active.map((p) => p.propertyName).join(", ") || "None right now"} icon={null} />
        <StatCard label="Amount paid" value={data ? naira(sum("amountPaid")) : "–"} detail="Includes completed plans" icon={null} />
        <StatCard label="Outstanding balance" value={data ? naira(sum("balance", active)) : "–"} detail="Remaining on active plans" icon={null} />
      </StatGrid>

      {next && (
        <div className={`flex flex-col gap-4 rounded-xl px-6 py-5 sm:flex-row sm:items-center sm:justify-between ${next.status === "OVERDUE" ? "bg-red-50" : "bg-[#fbf6e6]"}`}>
          <div>
            <p className="text-lg font-semibold text-ink">{next.status === "OVERDUE" ? "A plan's deadline has passed" : next.dueDate ? `Finish paying ${daysUntil(next.dueDate)}` : "You have a balance to pay"}</p>
            <p className="mt-1 text-sm text-[#8a6a10]">{next.propertyName} · {naira(next.amountDue - (next.amountPaid ?? 0))} left{next.dueDate ? `, by ${fullDate(next.dueDate)}` : ""}. Pay any amount.</p>
          </div>
          <Button variant="primary" to={`/clients/plans/${next.planId}/pay`}>Make a payment <ArrowRight className="h-4 w-4" aria-hidden /></Button>
        </div>
      )}

      <Panel
        title="Your Flex Plans"
        flush
        action={<Select value={status} onChange={setStatus} options={PLAN_STATES.map((s) => ({ value: s.value, label: s.label }))} placeholder="All plans" className="sm:w-44" />}
      >
        <DataTable
          loading={loading}
          minWidth={900}
          rows={shown}
          empty={plans.length ? "No plans match this filter." : "You don't have any Flex Plans yet."}
          columns={[
            { key: "property", header: "Property", render: (p) => <Stacked main={p.propertyName} sub={[p.plotRef ?? p.reference, p.plotSize && `${p.plotSize} sqm`].filter(Boolean).join(" · ")} /> },
            { key: "price", header: "Purchase amount", render: (p) => naira(p.totalPrice) },
            { key: "paid", header: "Amount paid", render: (p) => naira(p.amountPaid ?? 0) },
            { key: "balance", header: "Outstanding", render: (p) => <span className="text-brand-600">{naira(p.balance ?? 0)}</span> },
            { key: "progress", header: "Progress", render: (p) => <div className="w-24 space-y-1.5"><p className="text-xs text-body">{Math.round(p.progressPct ?? 0)}%</p><PaidBar pct={p.progressPct} /></div> },
            { key: "status", header: "Status", render: (p) => <StateBadge states={PLAN_STATES} value={p.status} /> },
            { key: "action", header: "Action", render: (p) => <Link to={p.id} className="inline-flex h-9 items-center gap-1 rounded-md border border-line px-3 text-xs font-semibold text-brand-600 hover:border-brand-600">View plan <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link> },
          ]}
        />
      </Panel>

      <Panel title="Small steps. Real ownership.">
        <p className="text-sm text-body">Keep your instalments on track, review your schedule and access your payment history at any time.</p>
        <Button to="/clients/payments" className="mt-4">View payment history <ArrowRight className="h-4 w-4" aria-hidden /></Button>
      </Panel>
    </div>
  );
}
