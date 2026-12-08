import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, LoadingState, PageHeader, Panel, StatCard, StatGrid } from "../../components/dashboard/ui";
import { SearchInput, Select } from "../../components/dashboard/controls";
import { PaidBar } from "../../components/client/PlanPieces";
import { holdingOf, imageOf } from "../../components/client/planInfo";
import { Reveal } from "../../components/ui/Reveal";
import { HOLDING_STATES, stateOf } from "../../data/statuses";
import { naira } from "../../utils/format";

/**
 * /clients/properties: everything the client holds, in one list:
 * plans (active, overdue, owned) + reservations still waiting (GET /client/portfolio).
 */
export default function MyPropertiesPage() {
  const { data, error, reload } = useRequest(clientApi.getPortfolio, {});
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [location, setLocation] = useState("");

  // One card shape for plans and reservations
  const items = useMemo(() => {
    if (!data) return [];
    const plans = (data.plans ?? []).map((p) => ({ kind: "plan", id: p.id, state: holdingOf(p), name: p.propertyName, location: p.propertyLocation, plotRef: p.plotRef ?? p.reference, plotSize: p.plotSize, type: p.propertyType ?? "Residential plot", image: imageOf(p), price: p.totalPrice, paid: p.amountPaid ?? 0, balance: p.balance ?? 0, pct: p.progressPct ?? 0 }));
    const waiting = (data.reservations ?? [])
      .filter((r) => ["PENDING_CONFIRMATION", "CONFIRMED"].includes(r.status))
      .map((r) => ({ kind: "reservation", id: r.id, state: r.status === "CONFIRMED" ? "RESERVED" : "PENDING_RESERVATION", name: r.property?.name, location: r.property?.location, plotRef: r.plotNumbers?.length ? `Plot ${r.plotNumbers.join(", ")}` : `Reservation ${r.reference}`, plotSize: r.property?.plotSize, type: r.property?.propertyType ?? "Residential plot", image: imageOf(r.property), price: r.amounts?.total ?? r.property?.price, paid: 0, balance: null, pct: 0 }));
    return [...plans, ...waiting];
  }, [data]);

  const locations = useMemo(() => [...new Set(items.map((i) => i.location).filter(Boolean))].sort(), [items]);
  const shown = items
    .filter((i) => !search.trim() || `${i.name} ${i.plotRef}`.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((i) => !status || i.state === status)
    .filter((i) => !location || i.location === location);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Loading your properties…" />;

  const count = (pred) => items.filter(pred).length;
  return (
    <div className="space-y-6">
      <PageHeader title="My properties" subtitle="Keep track of your land, ownership and reservations." />
      <StatGrid>
        <StatCard label="Total properties" value={items.length} detail="Your property portfolio" icon={null} />
        <StatCard label="Owned properties" value={count((i) => i.state === "COMPLETED")} detail="Fully paid and allocated" icon={null} />
        <StatCard label="Active plans" value={count((i) => i.kind === "plan" && ["ACTIVE", "OVERDUE", "DEFAULT", "RESERVED"].includes(i.state))} detail="On the journey to ownership" icon={null} />
        <StatCard label="Pending reservations" value={count((i) => i.kind === "reservation")} detail="Awaiting confirmation or deposit" icon={null} />
      </StatGrid>

      <Panel>
        <div className="flex flex-col gap-3 lg:flex-row">
          <SearchInput value={search} onChange={setSearch} placeholder="Search estate name or plot reference…" className="flex-1" />
          <Select value={status} onChange={setStatus} options={HOLDING_STATES.map((s) => ({ value: s.value, label: s.label }))} placeholder="All statuses" className="lg:w-48" />
          <Select value={location} onChange={setLocation} options={locations} placeholder="All locations" className="lg:w-48" />
        </div>
      </Panel>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ink">Your properties</h2>
        <p className="text-sm text-body">{shown.length} propert{shown.length === 1 ? "y" : "ies"}</p>
      </div>

      {items.length === 0 ? (
        <Panel><p className="py-6 text-center text-sm text-body">You don't have any properties yet. <Link to="/clients/browse" className="font-semibold text-brand-600 hover:underline">Browse properties</Link></p></Panel>
      ) : shown.length === 0 ? (
        <Panel><p className="py-6 text-center text-sm text-body">No properties match these filters.</p></Panel>
      ) : (
        <div className="reveal-stagger grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((i) => <Reveal key={`${i.kind}-${i.id}`}><HoldingCard item={i} /></Reveal>)}
        </div>
      )}

      <div className="rounded-xl bg-brand-50 px-6 py-5">
        <p className="font-semibold text-brand-600">A clear path to ownership</p>
        <p className="mt-1 text-sm text-body">A reservation holds your place. Your property becomes owned after full payment and allocation.</p>
      </div>
    </div>
  );
}

function HoldingCard({ item: i }) {
  const s = stateOf(HOLDING_STATES, i.state);
  const badge = { green: "bg-white text-brand-600", gold: "bg-[#f6ecc9] text-[#8a6a10]", red: "bg-red-50 text-red-700", grey: "bg-white text-body" }[s.tone] ?? "bg-white text-body";
  const owned = i.state === "COMPLETED";
  const waiting = i.kind === "reservation";
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-white">
      <div className="relative aspect-16/7 overflow-hidden">
        <img src={i.image} alt="" className="h-full w-full object-cover" />
        <span title={s.help} className={`absolute left-3 top-3 rounded-md px-2.5 py-1 text-xs font-medium ${badge}`}>{s.label}</span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl font-semibold text-ink">{i.name}</h3>
        <p className="mt-1 text-sm text-body">{[i.plotRef, i.location].filter(Boolean).join(" · ")}</p>
        <p className="mt-1 text-xs text-body">{[i.plotSize && `${i.plotSize} sqm`, i.type].filter(Boolean).join(" · ")}</p>

        <div className="mt-4 border-t border-line pt-4">
          <p className="text-xs text-body">Purchase amount</p>
          <p className="mt-1 text-2xl font-semibold text-brand-600">{i.price != null ? naira(i.price) : "–"}</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-body">Amount paid</dt><dd className="font-medium text-ink">{naira(i.paid)}</dd></div>
            <div className="flex justify-between"><dt className="text-body">Outstanding</dt><dd className="font-medium text-ink">{waiting ? "Not yet applicable" : naira(i.balance ?? 0)}</dd></div>
          </dl>
          {waiting ? (
            <p className="mt-4 text-xs text-[#8a6a10]">{i.state === "RESERVED" ? "Confirmed. Pay your deposit to start your plan." : "No payment is due until your request is approved."}</p>
          ) : (
            <div className="mt-4 space-y-2">
              <PaidBar pct={i.pct} />
              <p className="text-xs text-brand-600">{Math.round(i.pct)}% complete{owned ? " · Ownership confirmed" : ""}</p>
            </div>
          )}
        </div>

        <div className="mt-auto flex gap-3 pt-5">
          {waiting ? (
            <Button to={`/clients/reservations/${i.id}`} className="flex-1">View reservation</Button>
          ) : (
            <>
              <Button to={`/clients/properties/${i.id}`} className="flex-1">View property</Button>
              {owned
                ? <Button variant="primary" to="/clients/documents" className="flex-1">View documents</Button>
                : <Button variant="primary" to={`/clients/plans/${i.id}`} className="flex-1">View payment plan</Button>}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
