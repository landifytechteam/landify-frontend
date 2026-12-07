import { useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, LoadingState, Panel } from "../../components/dashboard/ui";
import { SummaryRows } from "../../components/client/PlanPieces";
import { holdingOf, imageOf } from "../../components/client/planInfo";
import { StateBadge } from "../../components/ui/StateBadge";
import { DOCUMENT_STATES, HOLDING_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/**
 * /clients/properties/:planId (GET /plans/:id). Owned (fully paid) shows the
 * ownership record; a plan still being paid shows where it stands.
 */
export default function OwnershipPage() {
  const { planId } = useParams();
  const { user } = useAuth();
  const { data: p, error, reload } = useRequest(clientApi.getPlan, planId);

  const back = <Button icon={ArrowLeft} to="/clients/properties" className="h-9! text-xs!">Back to my properties</Button>;
  if (error && !p) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!p) return <LoadingState label="Loading your property…" />;

  const owned = p.status === "COMPLETED";
  const docs = p.documents ?? [];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl tracking-tight text-ink sm:text-[34px]">{owned ? "Property ownership" : "Property"}</h1>
        <div className="mt-2"><Breadcrumbs items={[{ label: "My properties", to: "/clients/properties" }, { label: [p.propertyName, p.plotRef].filter(Boolean).join(" · ") }]} /></div>
      </div>

      <section className="grid gap-6 rounded-xl border border-line bg-white p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <img src={imageOf(p)} alt="" className="aspect-16/9 w-full rounded-lg object-cover" />
        <div className="py-2">
          <h2 className="text-3xl font-semibold text-ink">{p.propertyName}</h2>
          <p className="mt-2 text-body">{[p.propertyLocation, p.propertyType ?? "Residential plot"].filter(Boolean).join(" · ")}</p>
          <div className="mt-4"><StateBadge states={HOLDING_STATES} value={holdingOf(p)} /></div>
          <dl className="mt-8 grid grid-cols-2 gap-6">
            <div><dt className="text-xs text-body">Plot reference</dt><dd className="mt-1 text-xl font-semibold text-ink">{p.plotRef ?? "Allocated on completion"}</dd></div>
            <div><dt className="text-xs text-body">Plot size</dt><dd className="mt-1 text-xl font-semibold text-ink">{p.plotSize ? `${p.plotSize} sqm` : "–"}</dd></div>
          </dl>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title={owned ? "Your ownership record" : "Where your purchase stands"}>
          <SummaryRows rows={owned ? [
            { label: "Registered owner", value: p.ownerName ?? user?.fullName },
            { label: "Purchase amount", value: naira(p.totalPrice) },
            { label: "Total amount paid", value: naira(p.amountPaid) },
            { label: "Outstanding balance", value: naira(p.balance ?? 0) },
            { label: "Allocation date", value: p.allocatedAt ? fullDate(p.allocatedAt) : "–" },
            { label: "Title document", value: p.titleDocument ?? "–" },
          ] : [
            { label: "Purchase amount", value: naira(p.totalPrice) },
            { label: "Amount paid", value: `${naira(p.amountPaid)} (${Math.round(p.progressPct ?? 0)}%)` },
            { label: "Outstanding balance", value: naira(p.balance ?? 0) },
            { label: "Payment plan", value: p.planLabel ?? (p.termMonths ? `${p.termMonths}-month Flex Plan` : "–") },
            { label: "Title document", value: p.titleDocument ?? "Released after full payment" },
          ]} />
          {!owned && <Button variant="primary" to={`/clients/plans/${p.id}`} className="mt-5">View payment plan</Button>}
        </Panel>

        <Panel title="Property documents" className="self-start">
          {docs.length === 0 ? (
            <p className="text-sm text-body">Documents appear here as your plan progresses.</p>
          ) : (
            <ul className="space-y-4">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className={`flex items-center gap-2 ${d.status === "READY" ? "text-brand-600" : "text-body"}`}>
                    {d.status === "READY" && <Check className="h-4 w-4" aria-hidden />}{d.name}
                  </span>
                  {d.status !== "READY" && <StateBadge states={DOCUMENT_STATES} value={d.status} />}
                </li>
              ))}
            </ul>
          )}
          <Button variant="primary" to="/clients/documents" className="mt-6 w-full">Open document library <ArrowRight className="h-4 w-4" aria-hidden /></Button>
        </Panel>
      </div>

      {owned && (
        <div className="rounded-xl bg-brand-50 px-6 py-5">
          <p className="text-xl font-semibold text-brand-600">A place that's truly yours.</p>
          <p className="mt-1 text-sm text-body">Full payment received and plot allocated. Your ownership documents are ready to view.</p>
        </div>
      )}
    </div>
  );
}
