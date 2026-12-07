import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ScanFace } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi, planMaths } from "../../context/client/clientApi";
import { Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Select } from "../../components/dashboard/controls";
import { SummaryRows } from "../../components/client/PlanPieces";
import { StateBadge } from "../../components/ui/StateBadge";
import { KYC_STATES } from "../../data/statuses";
import { naira } from "../../utils/format";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

const STEPS = ["Choose property", "Review reservation", "Confirmation"];

/**
 * /clients/reserve/:propertyId?plan=<months|outright>[&ref=<partnerId>]
 * Review → Submit (POST /reservations). No money moves here: the company
 * confirms first, then the buyer signs the contract and pays the deposit
 * (see ReservationPage). Safeguards kept from the architecture:
 *  - a verified identity check is required before submitting (p.10)
 *  - the company's own subscription questions are answered here
 *  - a partner's ?ref= is sent as leadPartnerId so the sale is credited (p.15)
 */
export default function ReservePage() {
  const { propertyId } = useParams();
  const [params] = useSearchParams();
  const plan = params.get("plan");
  const ref = params.get("ref");
  const property = useRequest(clientApi.getProperty, propertyId);
  const options = useRequest(clientApi.getReservationOptions, propertyId);

  // No plan picked yet (e.g. arriving from a partner's public link): choose one first
  if (!plan) return <Navigate to={`/clients/browse/${propertyId}${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`} replace />;

  const back = <Button icon={ArrowLeft} to={`/clients/browse/${propertyId}${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`} className="h-9! text-xs!">Back to property</Button>;
  if (property.error && !property.data) return <div className="space-y-4">{back}<ErrorState message={property.error} onRetry={property.reload} /></div>;
  if (!property.data || (options.loading && !options.data)) return <LoadingState label="Preparing your reservation…" />;

  return <Review property={property.data} options={options} plan={plan} partnerRef={ref} />;
}

function Stepper({ step }) {
  return (
    <ol className="flex flex-col gap-3 rounded-xl bg-brand-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
      {STEPS.map((label, i) => (
        <li key={label} className="flex items-center gap-4" aria-current={i === step ? "step" : undefined}>
          <span className={`text-sm ${i <= step ? "font-semibold text-brand-600" : "text-body"}`}>
            <span className="mr-2 tabular-nums">{String(i + 1).padStart(2, "0")}</span>{label}
          </span>
          {i < STEPS.length - 1 && <ArrowRight className="hidden h-4 w-4 text-brand-600 sm:block" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

function Review({ property: p, options, plan, partnerRef }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const submit = useAction(clientApi.requestReservation);
  // The company's questions are kept until the request goes through. The terms box
  // is not: agreeing has to be a fresh choice each time.
  const [answers, setAnswers, draft] = useDraft(`client:reserve:${p.id}`, {});
  const [answerErrors, setAnswerErrors] = useState({});
  const [agreed, setAgreed] = useState(false);

  const o = options.data;
  const terms = o?.terms;
  const m = terms ? planMaths(p.price, terms.depositPct, plan) : null;
  const kyc = o?.kycStatus;
  const verified = kyc === "VERIFIED";
  const fields = o?.form?.fields ?? [];
  const planLabel = m?.outright ? "Outright purchase" : `${plan}-month Flex Plan`;

  const onSubmit = async () => {
    const next = {};
    fields.forEach((f) => f.required && !String(answers[f.id] ?? "").trim() && (next[f.id] = "Required."));
    setAnswerErrors(next);
    if (Object.keys(next).length) return;
    const res = await submit.run({
      propertyId: p.id,
      planType: m.outright ? "OUTRIGHT" : "FLEX",
      termMonths: m.outright ? undefined : m.months,
      answers,
      leadPartnerId: partnerRef || undefined,
    });
    if (res) draft.clear();
    if (res) navigate(`/clients/reservations/${res.id ?? res._id}`, { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Review reservation" subtitle="Check your property and payment preferences before you reserve." />
      <Stepper step={1} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Your reservation">
            <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center">
              <img src={p.images[0]} alt="" className="h-26 w-full rounded-lg object-cover sm:w-42" />
              <div>
                <h3 className="text-xl font-semibold text-ink">{p.name}</h3>
                <p className="text-sm text-body">{[p.location, p.plotSize && `${p.plotSize} sqm`].filter(Boolean).join(" · ")}</p>
                <span className="mt-2 inline-block rounded-md bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-600">{planLabel}</span>
              </div>
            </div>
            {m ? (
              <SummaryRows className="mt-2 border-b border-line pb-3" rows={m.outright ? [
                { label: "Property price", value: naira(p.price) },
                { label: "Paid once, after confirmation", value: naira(m.total) },
                { label: "Plot allocation", value: "After reservation approval" },
              ] : [
                { label: "Property price", value: naira(p.price) },
                { label: `Initial deposit · ${terms.depositPct}%`, value: naira(m.deposit) },
                { label: "Balance after deposit", value: naira(m.balance) },
                { label: "Monthly instalment", value: `${naira(m.monthly)} × ${m.months}` },
                { label: "Plot allocation", value: "After reservation approval" },
              ]} />
            ) : (
              <div className="mt-4"><Notice tone="gold" title="The price breakdown can't load yet">{options.error ?? "This company hasn't set its plan options."}</Notice></div>
            )}
            <div className="mt-5">
              <h4 className="font-semibold text-ink">Reservation in your name</h4>
              <p className="mt-3 text-ink">{user?.fullName ?? "–"}</p>
              <p className="mt-1 text-xs text-body">{[user?.email, user?.phone].filter(Boolean).join("  ·  ")}</p>
              <Button to="/clients/profile" className="mt-4 h-9! text-xs!">Edit profile</Button>
            </div>
          </Panel>

          {fields.length > 0 && (
            <Panel title={`A few details for ${o.companyName ?? p.companyName ?? "the company"}`} subtitle="Their subscription form. They'll use it to prepare your offer letter.">
              <div className="space-y-4">
                {fields.map((f) => {
                  const label = `${f.label}${f.required ? "" : " (optional)"}`;
                  const onChange = (v) => {
                    setAnswers((a) => ({ ...a, [f.id]: typeof v === "string" ? v : v.target.value }));
                    setAnswerErrors((x) => ({ ...x, [f.id]: undefined }));
                  };
                  return f.type === "select" ? (
                    <div key={f.id}>
                      <Select label={label} value={answers[f.id] ?? ""} onChange={onChange} options={f.options} placeholder="Choose one" />
                      {answerErrors[f.id] && <p className="mt-1.5 text-xs text-red-600">{answerErrors[f.id]}</p>}
                    </div>
                  ) : (
                    <Field key={f.id} label={label} type={f.type === "date" ? "date" : "text"} multiline={f.type === "textarea"} value={answers[f.id] ?? ""} onChange={onChange} error={answerErrors[f.id]} />
                  );
                })}
              </div>
            </Panel>
          )}
        </div>

        <Panel title="Before you reserve" className="self-start">
          <p className="text-2xl font-semibold text-brand-600">No payment due now</p>
          <p className="mt-2 text-sm text-body">{m?.outright ? "You pay the full price" : "Your deposit is payable"} only after the reservation is confirmed.</p>
          <div className="mt-5 border-t border-line pt-5">
            <h3 className="font-semibold text-ink">What happens next?</h3>
            <ol className="mt-3 space-y-3 text-sm text-body">
              <li>1. Submit your reservation request.</li>
              <li>2. Receive a confirmation update.</li>
              <li>3. Sign your contract and pay your {m?.outright ? "purchase price" : "deposit to start your plan"}.</li>
            </ol>
          </div>

          {o && !verified && (
            <div className="mt-5">
              <Notice tone="gold" icon={ScanFace} title={kyc === "PENDING" ? "Your identity check is being reviewed" : "Verify your identity first"}>
                <span className="mb-2 flex items-center gap-2">Status: <StateBadge states={KYC_STATES} value={kyc ?? "NOT_STARTED"} /></span>
                {kyc === "PENDING" ? "You can submit once it's verified. We'll let you know." : "Companies need this before reserving. It takes about 3 minutes and is only needed once."}
              </Notice>
              {kyc !== "PENDING" && <Button variant="primary" to="/clients/kyc" className="mt-3 w-full">Start identity check</Button>}
            </div>
          )}

          <label className="mt-5 flex items-start gap-3 text-sm text-body">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
            I agree to the reservation terms{m && !m.outright ? " and the selected Flex Plan schedule" : ""}.
          </label>
          <div className="mt-4 space-y-3">
            <DraftNotice draft={draft} />
            <FormError>{submit.error}</FormError>
            <Button variant="primary" className="w-full" loading={submit.busy} disabled={!agreed || !m || !verified} onClick={onSubmit}>
              Submit reservation <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
            <Button icon={ArrowLeft} className="w-full" to={`/clients/browse/${p.id}${partnerRef ? `?ref=${encodeURIComponent(partnerRef)}` : ""}`}>Change payment plan</Button>
          </div>
          {partnerRef && <p className="mt-3 text-xs text-brand-600">Referred by a sales partner. They'll be credited for this sale.</p>}
        </Panel>
      </div>
      <p className="text-sm text-body">Your reservation does not transfer ownership. Full payment and allocation are required.</p>
    </div>
  );
}
