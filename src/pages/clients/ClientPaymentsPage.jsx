import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { ErrorState, PageHeader, Panel, StatCard, StatGrid } from "../../components/dashboard/ui";
import { SearchInput, Select } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { StateBadge } from "../../components/ui/StateBadge";
import { PAYMENT_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/**
 * /clients/payments[?plan=<planId>]: totals + every transaction (GET /client/payments).
 * Only COMPLETED payments count towards "Total amount paid".
 */
export default function ClientPaymentsPage() {
  const [params] = useSearchParams();
  const { data, loading, error, reload } = useRequest(clientApi.getPayments, {});
  const [search, setSearch] = useState("");
  const [property, setProperty] = useState("");
  const [status, setStatus] = useState("");
  const planFilter = params.get("plan");

  const txns = useMemo(() => data?.transactions ?? [], [data]);
  const properties = useMemo(() => [...new Set(txns.map((t) => t.propertyName).filter(Boolean))].sort(), [txns]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txns
      .filter((t) => !planFilter || t.planId === planFilter)
      .filter((t) => !q || `${t.reference} ${t.propertyName}`.toLowerCase().includes(q))
      .filter((t) => !property || t.propertyName === property)
      .filter((t) => !status || t.status === status);
  }, [txns, search, property, status, planFilter]);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;

  const s = data?.summary ?? {};
  return (
    <div className="space-y-6">
      <PageHeader title="Payments" subtitle="Your payments, receipts and transaction history." />
      <StatGrid>
        <StatCard label="Total amount paid" value={data ? naira(s.totalPaid ?? 0) : "–"} detail="Verified payments only" icon={null} />
        <StatCard label="Pending payments" value={data ? naira(s.pending ?? 0) : "–"} detail={`${s.pendingCount ?? 0} transaction${s.pendingCount === 1 ? "" : "s"} processing`} icon={null} />
        <StatCard label="Last verified payment" value={s.lastVerified ? fullDate(s.lastVerified.date) : "–"} detail={s.lastVerified ? `${naira(s.lastVerified.amount)} · ${s.lastVerified.propertyName}` : "None yet"} icon={null} />
        <StatCard label="Next instalment due" value={s.nextDue ? fullDate(s.nextDue.dueDate) : "–"} detail={s.nextDue ? `${naira(s.nextDue.amount)} · ${s.nextDue.propertyName}` : "Nothing due"} icon={null} />
      </StatGrid>

      <Panel
        title="Transaction history"
        flush
        action={
          <div className="flex flex-col gap-3 sm:flex-row">
            <SearchInput value={search} onChange={setSearch} placeholder="Search reference…" className="sm:w-52" />
            <Select value={property} onChange={setProperty} options={properties} placeholder="All properties" className="sm:w-44" />
            <Select value={status} onChange={setStatus} options={PAYMENT_STATES.map((x) => ({ value: x.value, label: x.label }))} placeholder="All statuses" className="sm:w-40" />
          </div>
        }
        footer={`Showing ${shown.length} transaction${shown.length === 1 ? "" : "s"}${planFilter ? " for this plan" : ""} · Pending amounts are excluded from verified totals.`}
      >
        <DataTable
          loading={loading}
          minWidth={860}
          rows={shown}
          empty={txns.length ? "No payments match these filters." : "No payments yet."}
          columns={[
            { key: "date", header: "Date", render: (t) => fullDate(t.date ?? t.createdAt) },
            { key: "property", header: "Property / reference", render: (t) => <Stacked main={t.propertyName} sub={<span className="font-mono">{t.reference}</span>} strong={false} /> },
            { key: "amount", header: "Amount", render: (t) => <span className="font-semibold text-ink">{naira(t.amount)}</span> },
            { key: "method", header: "Method", render: (t) => <span className="text-xs text-body">{t.methodLabel ?? (t.method === "CARD" ? "Card" : "Bank transfer")}</span> },
            { key: "status", header: "Status", render: (t) => <StateBadge states={PAYMENT_STATES} value={t.status} /> },
            {
              key: "receipt", header: "Receipt",
              render: (t) => (
                <Link to={String(t.id)} className="inline-flex h-9 items-center gap-1 rounded-md border border-line px-3 text-xs font-semibold text-brand-600 hover:border-brand-600">
                  {t.status === "COMPLETED" ? <>View receipt <ArrowRight className="h-3.5 w-3.5" aria-hidden /></> : "View status"}
                </Link>
              ),
            },
          ]}
        />
      </Panel>
    </div>
  );
}
