import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { clientApi, planMaths } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, LoadingState, Notice, Panel, StatusBadge } from "../../components/dashboard/ui";
import { SummaryRows } from "../../components/client/PlanPieces";
import { naira } from "../../utils/format";

/**
 * /clients/browse/:propertyId[?ref=partnerId]
 * Property (✅ live: GET /public/properties/:id) + plan options
 * (❌ GET /properties/:id/reservation: deposit %, term lengths, outright allowed).
 */
export default function PropertyDetailsPage() {
  const { propertyId } = useParams();
  const [params] = useSearchParams();
  const { data: p, error, reload } = useRequest(clientApi.getProperty, propertyId);
  const options = useRequest(clientApi.getReservationOptions, propertyId);
  const [active, setActive] = useState(0);

  if (error && !p) return <div className="space-y-4"><Button icon={ArrowLeft} to="/clients/browse">Back to properties</Button><ErrorState message={error} onRetry={reload} /></div>;
  if (!p) return <LoadingState label="Loading property…" />;

  const images = p.images.slice(0, 3);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl tracking-tight text-ink sm:text-[34px]">Property details</h1>
        <div className="mt-2"><Breadcrumbs items={[{ label: "Browse properties", to: "/clients/browse" }, { label: p.name }]} /></div>
      </div>
      <Button icon={ArrowLeft} to="/clients/browse" className="h-9! text-xs!">Back to properties</Button>

      {/* Gallery: one large photo, two smaller ones that swap in when clicked */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="relative overflow-hidden rounded-xl">
          <img src={images[active] ?? images[0]} alt={p.name} className="aspect-16/9 h-full w-full object-cover" />
          <span className="absolute left-3 top-3 rounded-md bg-white px-2.5 py-1 text-xs font-medium text-brand-600">Approved &amp; published</span>
        </div>
        {images.length > 1 && (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
            {images.map((src, i) => i !== active && (
              <button key={src + i} type="button" onClick={() => setActive(i)} className="overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-brand-600" aria-label={`Show photo ${i + 1}`}>
                <img src={src} alt="" className="aspect-16/9 h-full w-full object-cover transition-transform duration-500 hover:scale-105" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold text-ink">{p.name}</h2>
                <p className="mt-1 text-sm text-body">{[p.location, p.propertyType].filter(Boolean).join(" · ")}</p>
              </div>
              {p.plotsAvailable != null && <StatusBadge tone="green">{p.plotsAvailable} plots available</StatusBadge>}
            </div>
            <dl className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
              <div><dt className="text-xs text-body">Plot size</dt><dd className="mt-1 text-lg font-semibold text-ink">{p.plotSize ? `${p.plotSize} sqm` : "–"}</dd></div>
              <div><dt className="text-xs text-body">Title document</dt><dd className="mt-1 text-lg font-semibold text-ink">{p.title ?? "–"}</dd></div>
              <div><dt className="text-xs text-body">Purchase price</dt><dd className="mt-1 text-lg font-semibold text-brand-600">{naira(p.price)}</dd></div>
            </dl>
          </Panel>

          <Panel title="Room for what comes next.">
            <p className="text-sm leading-6 text-body">{p.description || "The company hasn't added a description yet."}</p>
            {p.companyName && <p className="mt-6 text-sm text-brand-600">Offered by {p.companyName}</p>}
          </Panel>

          {p.features.length > 0 && (
            <Panel title="Estate features">
              <ul className="grid gap-3 sm:grid-cols-3">
                {p.features.map((f) => <li key={f} className="flex items-center gap-2 text-sm text-body"><Check className="h-4 w-4 text-brand-600" aria-hidden />{f}</li>)}
              </ul>
            </Panel>
          )}

          <Panel title="Know what you're buying">
            {p.title && <p className="text-sm font-medium text-ink">{p.title} · Deed of assignment on completion</p>}
            <p className="mt-2 text-sm leading-6 text-body">Your offer letter and payment agreement become available after your reservation is confirmed. Ownership documents are released after full payment and allocation.</p>
          </Panel>
        </div>

        <PlanPicker property={p} options={options} partnerRef={params.get("ref")} />
      </div>
    </div>
  );
}

/** "Make it yours, your way": outright or a Flex Plan, with the breakdown and Reserve. */
function PlanPicker({ property: p, options, partnerRef }) {
  const navigate = useNavigate();
  const terms = options.data?.terms;
  const choices = terms ? [...(terms.allowOutright ? ["outright"] : []), ...terms.termOptions.map(String)] : [];
  const [picked, setPicked] = useState(null);
  const choice = picked ?? choices[choices.length - 1] ?? null;
  const m = terms && choice ? planMaths(p.price, terms.depositPct, choice) : null;

  const reserve = () => {
    const q = new URLSearchParams({ plan: choice, ...(partnerRef ? { ref: partnerRef } : {}) });
    navigate(`/clients/reserve/${p.id}?${q}`);
  };

  return (
    <Panel title="Make it yours, your way." subtitle="Choose a Flex Plan" className="self-start">
      {options.loading && !options.data ? (
        <LoadingState label="Loading payment plans…" />
      ) : !terms ? (
        <Notice tone="gold" title="Payment plans can't load yet">{options.error ?? "This company hasn't set its plan options."}</Notice>
      ) : (
        <>
          <fieldset className="space-y-3">
            <legend className="sr-only">Payment plan</legend>
            {choices.map((c) => {
              const x = planMaths(p.price, terms.depositPct, c);
              const selected = c === choice;
              return (
                <label key={c} className={`flex cursor-pointer items-center gap-4 rounded-lg border px-4 py-4 transition-colors ${selected ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-600/50"}`}>
                  <input type="radio" name="plan" value={c} checked={selected} onChange={() => setPicked(c)} className="h-4 w-4 accent-brand-600" />
                  <span>
                    <span className="block font-semibold text-ink">{x.outright ? "Outright purchase" : `${x.months}-month Flex Plan`}</span>
                    <span className="block text-sm text-body">{x.outright ? `${naira(x.total)} once` : `${naira(x.monthly)} / month`}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div className="mt-6 border-t border-line pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-body">{m.outright ? "Outright breakdown" : `${m.months}-month breakdown`}</p>
            <SummaryRows className="mt-2" rows={m.outright ? [
              { label: "Property price", value: naira(p.price) },
              { label: "Paid once, after confirmation", value: naira(m.total) },
            ] : [
              { label: "Property price", value: naira(p.price) },
              { label: `Initial deposit · ${terms.depositPct}%`, value: naira(m.deposit) },
              { label: "Balance after deposit", value: naira(m.balance) },
              { label: `${m.months} monthly instalments`, value: naira(m.monthly) },
            ]} />
            <p className="mt-3 font-semibold text-brand-600">Total payable: {naira(m.total)}</p>
          </div>
          <Button variant="primary" className="mt-5 w-full" onClick={reserve}>Reserve property <ArrowRight className="h-4 w-4" aria-hidden /></Button>
          <p className="mt-3 text-xs text-body">No payment is taken at this step. Your reservation is subject to confirmation.</p>
        </>
      )}
    </Panel>
  );
}
